import React, { useEffect, useRef, useState } from 'react';
import { Compass, Layers, RotateCw } from 'lucide-react';
import { GridPos, TacticalGameState, TurnEvent } from '../game/types';
import { CameraViewMode, SceneActionFx, TacticalScene3D } from './TacticalScene3D';

interface TacticalViewport3DProps {
  state: TacticalGameState;
  latestFx: SceneActionFx | null;
  turnAnimEvents: TurnEvent[];
  turnAnimNonce: number;
  turnAnimDurationMs: number;
  isTitleShowcase: boolean;
  onTileClick: (pos: GridPos) => void;
  onTileRightClick: (pos: GridPos) => void;
}

export const TacticalViewport3D: React.FC<TacticalViewport3DProps> = ({
  state,
  latestFx,
  turnAnimEvents,
  turnAnimNonce,
  turnAnimDurationMs,
  isTitleShowcase,
  onTileClick,
  onTileRightClick,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<TacticalScene3D | null>(null);
  const callbacksRef = useRef({ onTileClick, onTileRightClick });
  const initialStateRef = useRef(state);
  const initialTitleRef = useRef(isTitleShowcase);
  const [viewMode, setViewMode] = useState<CameraViewMode>('isometric');
  const [webglError, setWebglError] = useState(false);

  callbacksRef.current = { onTileClick, onTileRightClick };

  // Mount WebGLRenderer & Three.js Scene ONCE (never torn down on HUD/state updates)
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let controller: TacticalScene3D | null = null;
    try {
      controller = new TacticalScene3D(mount, initialStateRef.current, initialTitleRef.current, {
        onTileClick: (pos) => callbacksRef.current.onTileClick(pos),
        onTileRightClick: (pos) => callbacksRef.current.onTileRightClick(pos),
      });
      controllerRef.current = controller;
    } catch {
      setWebglError(true);
      return;
    }

    const canvas = mount.querySelector('canvas');
    const onLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const onRestored = () => {
      setWebglError(false);
    };
    canvas?.addEventListener('webglcontextlost', onLost);
    canvas?.addEventListener('webglcontextrestored', onRestored);

    return () => {
      canvas?.removeEventListener('webglcontextlost', onLost);
      canvas?.removeEventListener('webglcontextrestored', onRestored);
      controller?.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Push logical state updates to 3D scene
  useEffect(() => {
    controllerRef.current?.syncState(state, isTitleShowcase);
  }, [state, isTitleShowcase]);

  // Spawn 3D action FX
  useEffect(() => {
    if (latestFx) {
      controllerRef.current?.spawnActionFx(latestFx);
    }
  }, [latestFx]);

  // Trigger 3D Turn Evolution Event Callouts
  useEffect(() => {
    if (turnAnimNonce > 0 && turnAnimEvents.length > 0) {
      controllerRef.current?.triggerTurnEvents(turnAnimEvents, turnAnimDurationMs);
    }
  }, [turnAnimNonce, turnAnimEvents, turnAnimDurationMs]);

  // Keyboard shortcut [V] toggles 3D Isometric / Top-Down Blueprint camera
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTitleShowcase || e.repeat) return;
      if (e.key.toLowerCase() === 'v') {
        setViewMode((prev) => {
          const next: CameraViewMode = prev === 'isometric' ? 'top' : 'isometric';
          controllerRef.current?.setCameraViewMode(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isTitleShowcase]);

  const handleToggleView = () => {
    const next: CameraViewMode = viewMode === 'isometric' ? 'top' : 'isometric';
    setViewMode(next);
    controllerRef.current?.setCameraViewMode(next);
  };

  const handleRotate90 = () => {
    controllerRef.current?.rotateCamera90();
  };

  const handleResetCam = () => {
    setViewMode('isometric');
    controllerRef.current?.resetCamera();
  };

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#0c121b]"
      data-testid="tactical-map-container"
    >
      {/* Dedicated isolated WebGL mount div */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Graceful fallback if WebGL context unavailable */}
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0c121b] text-slate-300 p-6 text-center">
          <div className="max-w-sm border border-slate-700 rounded-lg p-5 bg-[#121821]">
            <p className="font-display text-xl font-bold text-slate-100 mb-1">
              Contexto WebGL indisponível
            </p>
            <p className="text-xs text-slate-400">
              Recarregue a página ou ative a aceleração gráfica do navegador para visualizar a cena 3D.
            </p>
          </div>
        </div>
      )}

      {/* Compact 3D Camera Controls (Top-Left of Viewport during active play) */}
      {!isTitleShowcase && !webglError && (
        <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              handleToggleView();
            }}
            aria-label={viewMode === 'isometric' ? 'Alternar para vista superior' : 'Alternar para vista 3D isométrica'}
            title="Alternar vista 3D / Topo [V]"
            className="px-2.5 h-8 rounded-md bg-[#111720]/90 border border-slate-700/85 text-slate-200 hover:text-white hover:border-slate-500 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            <span>{viewMode === 'isometric' ? '3D' : 'Topo'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              handleRotate90();
            }}
            aria-label="Girar câmera 90 graus"
            title="Girar câmera 90° (ou arraste com botão direito)"
            className="w-8 h-8 rounded-md bg-[#111720]/90 border border-slate-700/85 text-slate-200 hover:text-white hover:border-slate-500 flex items-center justify-center cursor-pointer transition-colors"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              handleResetCam();
            }}
            aria-label="Centralizar câmera"
            title="Centralizar câmera 3D"
            className="w-8 h-8 rounded-md bg-[#111720]/90 border border-slate-700/85 text-slate-200 hover:text-white hover:border-slate-500 flex items-center justify-center cursor-pointer transition-colors"
          >
            <Compass className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
