export type GesturePointerType = 'mouse' | 'touch' | 'pen';

export interface ActivePointerEntry {
  pointerId: number;
  pointerType: GesturePointerType;
  button: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  downAtMs: number;
}

export interface TouchGestureOptions {
  touchTapSlopPx: number;
  mouseTapSlopPx: number;
  multiTouchCooldownMs: number;
  longPressMs: number;
}

export const DEFAULT_GESTURE_OPTIONS: TouchGestureOptions = {
  touchTapSlopPx: 14,
  mouseTapSlopPx: 8,
  multiTouchCooldownMs: 220,
  longPressMs: 460,
};

export type PointerUpGestureResult =
  | { kind: 'tap'; button: number; clientX: number; clientY: number }
  | { kind: 'ignore'; reason: 'moved' | 'multitouch' | 'long_press_consumed' | 'unknown_pointer' };

/**
 * Pure multi-pointer gesture tracker that reliably separates:
 * - Single-finger taps (with touch-appropriate slop)
 * - 1-finger camera pan drags
 * - 2-finger pinch zoom (suppressing accidental taps when fingers lift)
 * - Stationary long-press (tile inspection on touch devices)
 */
export class TacticalGestureTracker {
  private pointers = new Map<number, ActivePointerEntry>();
  private hadMultiTouch = false;
  private movedBeyondSlop = false;
  private longPressConsumed = false;
  private lastMultiTouchEndMs = -Infinity;
  private opts: TouchGestureOptions;

  constructor(options?: Partial<TouchGestureOptions>) {
    this.opts = { ...DEFAULT_GESTURE_OPTIONS, ...options };
  }

  public get activeCount(): number {
    return this.pointers.size;
  }

  public isMultiTouchActive(): boolean {
    return this.pointers.size >= 2 || this.hadMultiTouch;
  }

  public getPrimaryPointer(): ActivePointerEntry | null {
    if (this.pointers.size !== 1) return null;
    const first = this.pointers.values().next().value;
    return first ?? null;
  }

  public onPointerDown(
    pointerId: number,
    pointerType: string,
    button: number,
    clientX: number,
    clientY: number,
    nowMs: number,
  ): { startLongPressCandidate: boolean } {
    const normalizedType: GesturePointerType =
      pointerType === 'touch' || pointerType === 'pen' ? pointerType : 'mouse';

    if (this.pointers.size === 0) {
      this.hadMultiTouch = false;
      this.movedBeyondSlop = false;
      this.longPressConsumed = false;
    }

    this.pointers.set(pointerId, {
      pointerId,
      pointerType: normalizedType,
      button,
      startX: clientX,
      startY: clientY,
      lastX: clientX,
      lastY: clientY,
      downAtMs: nowMs,
    });

    if (this.pointers.size >= 2) {
      this.hadMultiTouch = true;
      return { startLongPressCandidate: false };
    }

    const inCooldown = nowMs - this.lastMultiTouchEndMs < this.opts.multiTouchCooldownMs;
    return {
      startLongPressCandidate: normalizedType === 'touch' && !inCooldown,
    };
  }

  public onPointerMove(
    pointerId: number,
    clientX: number,
    clientY: number,
  ): { movedBeyondSlop: boolean } {
    const entry = this.pointers.get(pointerId);
    if (!entry) return { movedBeyondSlop: this.movedBeyondSlop };

    entry.lastX = clientX;
    entry.lastY = clientY;

    const slop =
      entry.pointerType === 'touch' ? this.opts.touchTapSlopPx : this.opts.mouseTapSlopPx;
    const dist = Math.hypot(clientX - entry.startX, clientY - entry.startY);
    if (dist > slop) {
      this.movedBeyondSlop = true;
    }
    return { movedBeyondSlop: this.movedBeyondSlop };
  }

  public tryTriggerLongPress(
    pointerId: number,
    nowMs: number,
  ): { triggered: boolean; clientX: number; clientY: number } {
    if (this.hadMultiTouch || this.movedBeyondSlop || this.longPressConsumed) {
      return { triggered: false, clientX: 0, clientY: 0 };
    }
    if (this.pointers.size !== 1) {
      return { triggered: false, clientX: 0, clientY: 0 };
    }
    const entry = this.pointers.get(pointerId);
    if (!entry || entry.pointerType !== 'touch') {
      return { triggered: false, clientX: 0, clientY: 0 };
    }
    if (nowMs - entry.downAtMs < this.opts.longPressMs) {
      return { triggered: false, clientX: 0, clientY: 0 };
    }
    this.longPressConsumed = true;
    return { triggered: true, clientX: entry.lastX, clientY: entry.lastY };
  }

  public onPointerUp(
    pointerId: number,
    clientX: number,
    clientY: number,
    nowMs: number,
  ): PointerUpGestureResult {
    const entry = this.pointers.get(pointerId);
    if (!entry) {
      return { kind: 'ignore', reason: 'unknown_pointer' };
    }

    const slop =
      entry.pointerType === 'touch' ? this.opts.touchTapSlopPx : this.opts.mouseTapSlopPx;
    const dist = Math.hypot(clientX - entry.startX, clientY - entry.startY);
    if (dist > slop) {
      this.movedBeyondSlop = true;
    }

    this.pointers.delete(pointerId);

    const wasMultiTouch = this.hadMultiTouch;
    const wasMoved = this.movedBeyondSlop;
    const wasLongPress = this.longPressConsumed;

    if (wasMultiTouch && this.pointers.size === 0) {
      this.lastMultiTouchEndMs = nowMs;
      this.hadMultiTouch = false;
      this.movedBeyondSlop = false;
      this.longPressConsumed = false;
      return { kind: 'ignore', reason: 'multitouch' };
    }

    if (wasMultiTouch) {
      return { kind: 'ignore', reason: 'multitouch' };
    }

    if (this.pointers.size === 0) {
      this.movedBeyondSlop = false;
      this.longPressConsumed = false;
    }

    if (wasLongPress) {
      return { kind: 'ignore', reason: 'long_press_consumed' };
    }

    if (nowMs - this.lastMultiTouchEndMs < this.opts.multiTouchCooldownMs) {
      return { kind: 'ignore', reason: 'multitouch' };
    }

    if (wasMoved) {
      return { kind: 'ignore', reason: 'moved' };
    }

    return {
      kind: 'tap',
      button: entry.pointerType === 'touch' ? 0 : entry.button,
      clientX,
      clientY,
    };
  }

  public onPointerCancel(pointerId?: number): void {
    if (pointerId !== undefined) {
      this.pointers.delete(pointerId);
    } else {
      this.pointers.clear();
    }
    if (this.pointers.size === 0) {
      this.hadMultiTouch = false;
      this.movedBeyondSlop = false;
      this.longPressConsumed = false;
    }
  }

  public reset(): void {
    this.pointers.clear();
    this.hadMultiTouch = false;
    this.movedBeyondSlop = false;
    this.longPressConsumed = false;
    this.lastMultiTouchEndMs = -Infinity;
  }
}
