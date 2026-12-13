import { TacticalGameState, TurnSpeedSetting } from './types';

/* =========================================================================
   1. ERGONOMICS SETTINGS (TURN SPEED & SMART CLICK PREFERENCE)
   ========================================================================= */

export interface ErgonomicsSettings {
  turnSpeed: TurnSpeedSetting;
  smartClickEnabled: boolean;
}

export const DEFAULT_ERGONOMICS_SETTINGS: ErgonomicsSettings = {
  turnSpeed: 'normal',
  smartClickEnabled: true,
};

export const TURN_SPEED_OPTIONS: Array<{
  id: TurnSpeedSetting;
  label: string;
  description: string;
  durationMs: number;
}> = [
  {
    id: 'normal',
    label: 'Normal',
    description: 'Animação tática completa (1,25s)',
    durationMs: 1250,
  },
  {
    id: 'rapido',
    label: 'Rápido',
    description: 'Ciclo acelerado (0,55s)',
    durationMs: 550,
  },
  {
    id: 'instantaneo',
    label: 'Instantâneo',
    description: 'Transição imediata (0,12s)',
    durationMs: 120,
  },
];

export function getTurnAnimationDurationMs(speed: TurnSpeedSetting): number {
  const found = TURN_SPEED_OPTIONS.find((o) => o.id === speed);
  return found ? found.durationMs : 1250;
}

const ERGONOMICS_STORAGE_KEY = 'comando_incendio_ergonomics_v1';

export function normalizeErgonomicsSettings(
  partial?: Partial<ErgonomicsSettings> | null,
): ErgonomicsSettings {
  const turnSpeed: TurnSpeedSetting =
    partial?.turnSpeed === 'normal' ||
    partial?.turnSpeed === 'rapido' ||
    partial?.turnSpeed === 'instantaneo'
      ? partial.turnSpeed
      : DEFAULT_ERGONOMICS_SETTINGS.turnSpeed;
  return {
    turnSpeed,
    smartClickEnabled:
      typeof partial?.smartClickEnabled === 'boolean'
        ? partial.smartClickEnabled
        : DEFAULT_ERGONOMICS_SETTINGS.smartClickEnabled,
  };
}

export function loadErgonomicsSettings(): ErgonomicsSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_ERGONOMICS_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(ERGONOMICS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ERGONOMICS_SETTINGS };
    return normalizeErgonomicsSettings(JSON.parse(raw) as Partial<ErgonomicsSettings>);
  } catch {
    return { ...DEFAULT_ERGONOMICS_SETTINGS };
  }
}

export function saveErgonomicsSettings(settings: ErgonomicsSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      ERGONOMICS_STORAGE_KEY,
      JSON.stringify(normalizeErgonomicsSettings(settings)),
    );
  } catch {
    // Ignore quota / privacy errors
  }
}

/* =========================================================================
   2. ACTIVE MISSION AUTOSAVE ("RETOMAR MISSÃO")
   ========================================================================= */

export interface SavedMissionAutosave {
  version: 1;
  savedAt: string;
  missionId: string;
  missionTitle: string;
  occurrenceCode: string;
  turn: number;
  victimsRescued: number;
  victimsTotal: number;
  structuralIntegrityPct: number;
  activeFires: number;
  state: TacticalGameState;
}

export const AUTOSAVE_STORAGE_KEY = 'comando_incendio_active_mission_autosave_v1';

export function createMissionAutosavePayload(state: TacticalGameState): SavedMissionAutosave | null {
  if (state.phase !== 'playing' && state.phase !== 'paused') {
    return null;
  }
  if (!state.mission?.id || !Array.isArray(state.tiles) || !Array.isArray(state.firefighters)) {
    return null;
  }

  const victims = state.pois.filter((p) => p.kind === 'victim');
  const victimsRescued = victims.filter((v) => v.rescued).length;
  let activeFires = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (state.tiles[y]?.[x]?.fire > 0) activeFires += 1;
    }
  }
  const structuralIntegrityPct = Math.max(
    0,
    Math.min(
      100,
      Math.round((state.structuralIntegrity / Math.max(1, state.maxStructuralIntegrity)) * 100),
    ),
  );

  // Always normalize saved phase to 'playing' so resuming jumps straight into active play
  const normalizedState: TacticalGameState = {
    ...state,
    phase: 'playing',
    activeMode: 'move',
    outcome: null,
  };

  return {
    version: 1,
    savedAt: new Date().toISOString(),
    missionId: state.mission.id,
    missionTitle: state.mission.title,
    occurrenceCode: state.mission.occurrenceCode ?? 'OC',
    turn: state.turn,
    victimsRescued,
    victimsTotal: victims.length,
    structuralIntegrityPct,
    activeFires,
    state: normalizedState,
  };
}

export function validateMissionAutosave(raw: unknown): SavedMissionAutosave | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<SavedMissionAutosave>;
  if (candidate.version !== 1) return null;
  if (!candidate.missionId || typeof candidate.missionId !== 'string') return null;
  if (!candidate.state || typeof candidate.state !== 'object') return null;
  const st = candidate.state;
  if (
    !st.mission?.id ||
    !Array.isArray(st.tiles) ||
    st.tiles.length === 0 ||
    !Array.isArray(st.firefighters) ||
    st.firefighters.length === 0 ||
    typeof st.turn !== 'number' ||
    st.turn < 1 ||
    !st.waterSystem
  ) {
    return null;
  }
  return {
    version: 1,
    savedAt: typeof candidate.savedAt === 'string' ? candidate.savedAt : new Date().toISOString(),
    missionId: candidate.missionId,
    missionTitle:
      typeof candidate.missionTitle === 'string' ? candidate.missionTitle : st.mission.title,
    occurrenceCode:
      typeof candidate.occurrenceCode === 'string'
        ? candidate.occurrenceCode
        : (st.mission.occurrenceCode ?? 'OC'),
    turn: st.turn,
    victimsRescued: typeof candidate.victimsRescued === 'number' ? candidate.victimsRescued : 0,
    victimsTotal: typeof candidate.victimsTotal === 'number' ? candidate.victimsTotal : 0,
    structuralIntegrityPct:
      typeof candidate.structuralIntegrityPct === 'number'
        ? candidate.structuralIntegrityPct
        : 100,
    activeFires: typeof candidate.activeFires === 'number' ? candidate.activeFires : 0,
    state: {
      ...st,
      phase: 'playing',
      activeMode: 'move',
      outcome: null,
    },
  };
}

export function saveActiveMissionAutosave(state: TacticalGameState): SavedMissionAutosave | null {
  const payload = createMissionAutosavePayload(state);
  if (!payload) return null;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Fallback: if storage quota is exceeded because of many replay frames, trim older frames and retry
      try {
        const trimmed: SavedMissionAutosave = {
          ...payload,
          state: {
            ...payload.state,
            replayFrames: payload.state.replayFrames?.slice(-12),
          },
        };
        window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(trimmed));
      } catch {
        // Ignore unrecoverable storage quota errors
      }
    }
  }
  return payload;
}

export function loadActiveMissionAutosave(): SavedMissionAutosave | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return null;
    return validateMissionAutosave(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function clearActiveMissionAutosave(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/* =========================================================================
   3. IN-TURN UNDO STACK (CTRL+Z)
   ========================================================================= */

export const MAX_UNDO_DEPTH = 25;

export interface UndoEntry {
  state: TacticalGameState;
  label: string;
}

export function cloneStateForUndo(state: TacticalGameState): TacticalGameState {
  if (typeof structuredClone === 'function') {
    return structuredClone(state);
  }
  return JSON.parse(JSON.stringify(state)) as TacticalGameState;
}

export function pushUndoEntry(
  stack: UndoEntry[],
  previousState: TacticalGameState,
  label: string,
  maxDepth = MAX_UNDO_DEPTH,
): UndoEntry[] {
  const snapshot = cloneStateForUndo(previousState);
  const next = [...stack, { state: snapshot, label }];
  if (next.length > maxDepth) {
    return next.slice(next.length - maxDepth);
  }
  return next;
}

export function popUndoEntry(
  stack: UndoEntry[],
): { entry: UndoEntry | null; remaining: UndoEntry[] } {
  if (stack.length === 0) {
    return { entry: null, remaining: stack };
  }
  const entry = stack[stack.length - 1];
  return {
    entry,
    remaining: stack.slice(0, -1),
  };
}
