import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Compass,
  Eye,
  Layers,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { GridPos, TacticalGameState, TurnEvent } from '../game/types';
import { GraphicsQualityPreference, GraphicsQualityTier } from './graphicsQuality';
import {
  CameraViewMode,
  FloorViewFilter,
  SceneActionFx,
  SceneVisualOptions,
  TacticalScene3D,
} from './TacticalScene3D';

interface TacticalViewport3DProps {
  state: TacticalGameState;
  latestFx: SceneActionFx | null;
  turnAnimEvents: TurnEvent[];
  turnAnimNonce: number;
  turnAnimDurationMs: number;
  isTitleShowcase: boolean;
  qualityPreference: GraphicsQualityPreference;
  floorView: FloorViewFilter;
  visualOptions: SceneVisualOptions;
  onChangeFloorView: (next: FloorViewFilter) => void;
  onChangeVisualOptions: React.Dispatch<React.SetStateAction<SceneVisualOptions>>;
  onActiveQualityTierChange?: (tier: GraphicsQualityTier) => void;
  onTileClick: (pos: GridPos) => void;
  onTileRightClick: (pos: GridPos) => void;
}

const FLOOR_FILTER_OPTIONS: Array<{ id: FloorViewFilter; label: string; aria: string }> = [
  { id: 'all', label: 'Todos', aria: 'Mostrar todos os pavimentos' },
  { id: 1, label: '1º', aria: 'Isolar 1º pavimento' },
  { id: 2, label: '2º', aria: 'Destacar 2º pavimento' },
];

export const TacticalViewport3D: React.FC<TacticalViewport3DProps> = ({
  state,
  latestFx,
  turnAnimEvents,
  turnAnimNonce,
  turnAnimDurationMs,
  isTitleShowcase,
  qualityPreference,
  floorView,
  visualOptions,
  onChangeFloorView,
  onChangeVisualOptions,
  onActiveQualityTierChange,
  onTileClick,
  onTileRightClick,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<TacticalScene3D | null>(null);
  const callbacksRef = useRef({ onTileClick, onTileRightClick, onActiveQualityTierChange });
  const initialStateRef = useRef(state);
  const initialTitleRef = useRef(isTitleShowcase);
  const initialQualityRef = useRef(qualityPreference);
  const initialFloorRef = useRef(floorView);
  const initialVisualOptsRef = useRef(visualOptions);
  const [viewMode, setViewMode] = useState<CameraViewMode>('isometric');
  const [activeTier, setActiveTier] = useState<GraphicsQualityTier>('high');
  const [webglError, setWebglError] = useState(false);

  callbacksRef.current = { onTileClick, onTileRightClick, onActiveQualityTierChange };

  // Mount WebGLRenderer & Three.js Scene ONCE (never torn down on HUD/state updates)
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let controller: TacticalScene3D | null = null;
    try {
      controller = new TacticalScene3D(
        mount,
        initialStateRef.current,
        initialTitleRef.current,
        {
          onTileClick: (pos) => callbacksRef.current.onTileClick(pos),
          onTileRightClick: (pos) => callbacksRef.current.onTileRightClick(pos),
          onQualityChange: (tier) => {
            setActiveTier(tier);
            callbacksRef.current.onActiveQualityTierChange?.(tier);
          },
        },
        initialQualityRef.current,
      );
      controllerRef.current = controller;
      controller.setVisualOptions(initialVisualOptsRef.current);
      controller.setFloorView(initialFloorRef.current);
      const detectedTier = controller.getQualityTier();
      setActiveTier(detectedTier);
      callbacksRef.current.onActiveQualityTierChange?.(detectedTier);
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

  // Apply floor visibility filter to 3D scene
  useEffect(() => {
    controllerRef.current?.setFloorView(floorView);
  }, [floorView]);

  // Apply threat overlay & colorblind visual options to 3D scene
  useEffect(() => {
    controllerRef.current?.setVisualOptions(visualOptions);
  }, [visualOptions]);

  // Apply adaptive/manual graphics quality preference without remounting WebGL
  useEffect(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const tier = ctrl.setQualityPreference(qualityPreference);
    setActiveTier(tier);
    callbacksRef.current.onActiveQualityTierChange?.(tier);
  }, [qualityPreference]);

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

  const handleZoomIn = () => {
    controllerRef.current?.zoomBy(0.8);
  };

  const handleZoomOut = () => {
    controllerRef.current?.zoomBy(1.25);
  };

  const handleResetCam = () => {
    setViewMode('isometric');
    controllerRef.current?.resetCamera();
  };

  const handleFloorClick = (next: FloorViewFilter) => {
    if (next !== floorView) {
      soundEngine.play('floor_switch');
    }
    onChangeFloorView(next);
  };

  const handleToggleThreats = () => {
    soundEngine.play('select');
    onChangeVisualOptions((prev) => ({
      ...prev,
      showThreatOverlay: !prev.showThreatOverlay,
    }));
  };

  const handleToggleColorblind = () => {
    soundEngine.play('select');
    onChangeVisualOptions((prev) => ({
      ...prev,
      colorblindMode: !prev.colorblindMode,
    }));
  };

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#0c121b]"
      data-testid="tactical-map-container"
      data-quality-tier={activeTier}
      data-floor-view={String(floorView)}
      data-threat-overlay={String(visualOptions.showThreatOverlay)}
      data-colorblind={String(visualOptions.colorblindMode)}
    >
      {/* Dedicated isolated WebGL mount div */}
      <div ref={mountRef} className="w-full h-full touch-none" />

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

      {/* Touch-Friendly 3D Camera, Floor Selector & Visual Option Controls */}
      {!isTitleShowcase && !webglError && (
        <div
          className="absolute top-2 left-2 right-2 sm:top-3 sm:left-3 sm:right-auto z-10 flex flex-wrap items-center gap-1.5 pointer-events-none"
          style={{ marginLeft: 'var(--safe-left)' }}
        >
          <div
            data-testid="camera-controls-bar"
            className="flex items-center gap-1.5 pointer-events-auto"
          >
            <button
              type="button"
              tabIndex={-1}
              data-testid="cam-toggle-view-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                handleToggleView();
              }}
              aria-label={viewMode === 'isometric' ? 'Alternar para vista superior' : 'Alternar para vista 3D isométrica'}
              title="Alternar vista 3D / Topo [V]"
              className="px-2.5 h-11 min-w-[44px] md:h-9 md:min-w-[36px] rounded-md bg-[#111720]/92 border border-slate-700/85 text-slate-200 hover:text-white hover:border-slate-500 active:scale-95 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Layers className="w-4 h-4 md:w-3.5 md:h-3.5 text-sky-400 shrink-0" />
              <span>{viewMode === 'isometric' ? '3D' : 'Topo'}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="cam-rotate-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                handleRotate90();
              }}
              aria-label="Girar câmera 90 graus"
              title="Girar câmera 90° (ou arraste com botão direito)"
              className="w-11 h-11 md:w-9 md:h-9 rounded-md bg-[#111720]/92 border border-slate-700/85 text-slate-200 hover:text-white hover:border-slate-500 active:scale-95 flex items-center justify-center cursor-pointer transition-colors"
            >
              <RotateCw className="w-4 h-4 md:w-3.5 md:h-3.5" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="cam-zoom-in-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                handleZoomIn();
              }}
              aria-label="Aproximar mapa"
              title="Aproximar mapa (ou gesto de pinça)"
              className="w-11 h-11 md:w-9 md:h-9 rounded-md bg-[#111720]/92 border border-slate-700/85 text-slate-200 hover:text-white hover:border-slate-500 active:scale-95 flex items-center justify-center cursor-pointer transition-colors"
            >
              <ZoomIn className="w-4 h-4 md:w-3.5 md:h-3.5" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="cam-zoom-out-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                handleZoomOut();
              }}
              aria-label="Afastar mapa"
              title="Afastar mapa (ou gesto de pinça)"
              className="w-11 h-11 md:w-9 md:h-9 rounded-md bg-[#111720]/92 border border-slate-700/85 text-slate-200 hover:text-white hover:border-slate-500 active:scale-95 flex items-center justify-center cursor-pointer transition-colors"
            >
              <ZoomOut className="w-4 h-4 md:w-3.5 md:h-3.5" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="cam-reset-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                handleResetCam();
              }}
              aria-label="Centralizar câmera"
              title="Centralizar câmera 3D"
              className="w-11 h-11 md:w-9 md:h-9 rounded-md bg-[#111720]/92 border border-slate-700/85 text-slate-200 hover:text-white hover:border-slate-500 active:scale-95 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Compass className="w-4 h-4 md:w-3.5 md:h-3.5" />
            </button>
          </div>

          {/* 2-Floor Tactical Floor Selector (OC-07 Sobrado Aurora) */}
          {state.mission.hasSecondFloor && (
            <div
              data-testid="floor-selector-bar"
              role="group"
              aria-label="Seletor de pavimento"
              className="flex items-center rounded-md bg-[#111720]/94 border border-slate-700/90 p-0.5 gap-0.5 pointer-events-auto"
            >
              <span className="hidden sm:flex items-center gap-1 px-1.5 text-[11px] font-semibold text-slate-400">
                <Building2 className="w-3.5 h-3.5 text-sky-400" />
                Andar
              </span>
              {FLOOR_FILTER_OPTIONS.map((opt) => {
                const active = floorView === opt.id;
                return (
                  <button
                    key={String(opt.id)}
                    type="button"
                    tabIndex={-1}
                    data-testid={`floor-btn-${String(opt.id)}`}
                    aria-pressed={active}
                    aria-label={opt.aria}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleFloorClick(opt.id);
                    }}
                    className={`h-10 min-w-[44px] md:h-8 md:min-w-[38px] px-2 rounded text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-sky-500/25 border border-sky-400 text-sky-100'
                        : 'border border-transparent text-slate-300 hover:text-white hover:bg-slate-800/80'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Direct 3D Visual Toggles: Threat Overlay & Colorblind Palette */}
          <div
            data-testid="visual-options-bar"
            className="flex items-center gap-1 pointer-events-auto"
          >
            <button
              type="button"
              tabIndex={-1}
              data-testid="toggle-threats-btn"
              aria-pressed={visualOptions.showThreatOverlay}
              onClick={(e) => {
                e.currentTarget.blur();
                handleToggleThreats();
              }}
              title="Exibir ou ocultar sobreposição de ameaças (fogo, calor radiante, gás, estrutura)"
              className={`px-2.5 h-11 md:h-9 rounded-md border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap active:scale-95 ${
                visualOptions.showThreatOverlay
                  ? 'bg-orange-500/25 border-orange-400 text-orange-100'
                  : 'bg-[#111720]/92 border-slate-700/85 text-slate-300 hover:text-white hover:border-slate-500'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-orange-400" />
              <span className="hidden sm:inline">Ameaças</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="toggle-colorblind-btn"
              aria-pressed={visualOptions.colorblindMode}
              onClick={(e) => {
                e.currentTarget.blur();
                handleToggleColorblind();
              }}
              title="Alternar paleta de alto contraste para daltonismo (Okabe-Ito)"
              className={`px-2.5 h-11 md:h-9 rounded-md border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap active:scale-95 ${
                visualOptions.colorblindMode
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                  : 'bg-[#111720]/92 border-slate-700/85 text-slate-300 hover:text-white hover:border-slate-500'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0 text-sky-400" />
              <span className="hidden sm:inline">Daltonismo</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
