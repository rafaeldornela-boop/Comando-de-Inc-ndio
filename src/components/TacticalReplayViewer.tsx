import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Droplets,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Users,
} from 'lucide-react';
import { ReplayMapMeta, RoomType, TacticalReplayFrame } from '../game/types';

interface TacticalReplayViewerProps {
  frames: TacticalReplayFrame[];
  mapMeta?: ReplayMapMeta;
  colorblindMode?: boolean;
}

const CELL = 44;

function getRoomFill(roomType: RoomType, floor?: 1 | 2): string {
  if (floor === 2) return '#1B2534';
  switch (roomType) {
    case 'safe_zone':
      return '#13241D';
    case 'exterior':
    case 'forecourt':
      return '#111822';
    case 'vegetation':
      return '#16211A';
    case 'porch':
    case 'hallway':
    case 'lobby':
      return '#1A222E';
    default:
      return '#171F2B';
  }
}

export const TacticalReplayViewer: React.FC<TacticalReplayViewerProps> = ({
  frames,
  mapMeta,
  colorblindMode = false,
}) => {
  const [frameIndex, setFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<0.5 | 1 | 2>(1);

  const safeIndex = Math.max(0, Math.min(frames.length - 1, frameIndex));
  const currentFrame = frames[safeIndex];
  const prevFrame = safeIndex > 0 ? frames[safeIndex - 1] : null;

  // Reset playback when frames change
  useEffect(() => {
    setFrameIndex(0);
    setIsPlaying(false);
  }, [frames]);

  // Auto-advance timer while playing
  useEffect(() => {
    if (!isPlaying || frames.length <= 1) return;
    if (safeIndex >= frames.length - 1) {
      setIsPlaying(false);
      return;
    }
    const intervalMs = Math.round(1050 / speedMultiplier);
    const id = window.setTimeout(() => {
      setFrameIndex((idx) => {
        if (idx + 1 >= frames.length - 1) {
          setIsPlaying(false);
          return frames.length - 1;
        }
        return idx + 1;
      });
    }, intervalMs);
    return () => window.clearTimeout(id);
  }, [isPlaying, safeIndex, frames.length, speedMultiplier]);

  const dimensions = useMemo(() => {
    if (mapMeta) {
      return { width: mapMeta.width, height: mapMeta.height };
    }
    if (!currentFrame) return { width: 12, height: 8 };
    let maxX = 0;
    let maxY = 0;
    for (const t of currentFrame.tiles) {
      if (t.x > maxX) maxX = t.x;
      if (t.y > maxY) maxY = t.y;
    }
    return { width: maxX + 1, height: maxY + 1 };
  }, [mapMeta, currentFrame]);

  if (!currentFrame || frames.length === 0) {
    return (
      <div
        data-testid="tactical-replay-viewer"
        className="rounded-md border border-slate-800 bg-[#0E141D] p-5 text-center text-xs text-slate-400"
      >
        Nenhum quadro de replay gravado para esta ocorrência.
      </div>
    );
  }

  const fireColors = colorblindMode
    ? ['#E69F00', '#D55E00', '#B83200']
    : ['#F59E0B', '#F97316', '#EF4444'];
  const gasColor = colorblindMode ? '#CC79A7' : '#22C55E';
  const victimActiveColor = colorblindMode ? '#56B4E9' : '#FACC15';
  const victimLostColor = colorblindMode ? '#D55E00' : '#EF4444';
  const doorOpenColor = colorblindMode ? '#56B4E9' : '#22C55E';
  const doorClosedColor = colorblindMode ? '#E69F00' : '#F59E0B';
  const doorLockedColor = colorblindMode ? '#CC79A7' : '#EF4444';

  const svgWidth = dimensions.width * CELL;
  const svgHeight = dimensions.height * CELL;

  const handleTogglePlay = () => {
    if (frames.length <= 1) return;
    if (safeIndex >= frames.length - 1) {
      setFrameIndex(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((p) => !p);
    }
  };

  return (
    <div data-testid="tactical-replay-viewer" className="space-y-3">
      {/* Frame Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-md border border-slate-800 bg-[#0E141D] px-3 py-2 text-xs">
        <div>
          <div className="text-[10px] text-slate-400">Quadro</div>
          <div
            data-testid="replay-frame-label"
            className="font-mono-tabular font-bold text-slate-100 truncate"
          >
            {currentFrame.label}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 flex items-center gap-1">
            <Flame className="w-3 h-3 text-orange-400" />
            <span>Focos</span>
          </div>
          <div className="font-mono-tabular font-bold text-orange-300">
            {currentFrame.activeFires}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 flex items-center gap-1">
            <Shield className="w-3 h-3 text-sky-400" />
            <span>Estrutura</span>
          </div>
          <div className="font-mono-tabular font-bold text-slate-100">
            {currentFrame.structuralIntegrityPct}%
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 flex items-center gap-1">
            <Users className="w-3 h-3 text-emerald-400" />
            <span>Vítimas</span>
          </div>
          <div className="font-mono-tabular font-bold text-emerald-300">
            {currentFrame.victimsRescued}/{currentFrame.victimsTotal}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <div className="text-[10px] text-slate-400 flex items-center gap-1">
            <Droplets className="w-3 h-3 text-cyan-400" />
            <span>Água ABT</span>
          </div>
          <div className="font-mono-tabular font-bold text-cyan-300">
            {currentFrame.truckWaterLiters} L
          </div>
        </div>
      </div>

      {/* 2D Tactical Floorplan SVG Stage */}
      <div className="rounded-md border border-slate-800 bg-[#0B1017] p-2 overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto max-h-[300px] block mx-auto"
          role="img"
          aria-label={`Mapa tático do ${currentFrame.label}: ${currentFrame.activeFires} focos, ${currentFrame.victimsRescued} de ${currentFrame.victimsTotal} vítimas resgatadas`}
        >
          {/* Base Grid Tiles */}
          {currentFrame.tiles.map((t) => {
            const px = t.x * CELL;
            const py = t.y * CELL;
            return (
              <g key={`tile_${t.x}_${t.y}`}>
                <rect
                  x={px}
                  y={py}
                  width={CELL}
                  height={CELL}
                  fill={getRoomFill(t.roomType, t.floor)}
                  stroke="#1E293B"
                  strokeWidth="0.7"
                />

                {/* Foam blanket or wet containment */}
                {t.foamBlanketTurns > 0 && (
                  <rect
                    x={px + 2}
                    y={py + 2}
                    width={CELL - 4}
                    height={CELL - 4}
                    rx="4"
                    fill="#14B8A6"
                    fillOpacity="0.28"
                  />
                )}
                {t.protectedTurns > 0 && t.foamBlanketTurns === 0 && (
                  <rect
                    x={px + 2}
                    y={py + 2}
                    width={CELL - 4}
                    height={CELL - 4}
                    rx="4"
                    fill="#38BDF8"
                    fillOpacity="0.22"
                  />
                )}

                {/* Smoke haze */}
                {t.smoke > 0 && (
                  <rect
                    x={px + 1}
                    y={py + 1}
                    width={CELL - 2}
                    height={CELL - 2}
                    fill="#94A3B8"
                    fillOpacity={t.smoke === 1 ? 0.14 : t.smoke === 2 ? 0.28 : 0.44}
                  />
                )}

                {/* Gas concentration */}
                {t.gas > 0 && (
                  <circle
                    cx={px + CELL / 2}
                    cy={py + CELL / 2}
                    r={t.gas >= 2 ? 15 : 10}
                    fill={gasColor}
                    fillOpacity="0.32"
                  />
                )}

                {/* Rubble marker */}
                {t.rubble && (
                  <path
                    d={`M${px + 8} ${py + CELL - 10} L${px + 16} ${py + 14} L${px + 26} ${py + CELL - 12} L${px + 34} ${py + 18} L${px + CELL - 6} ${py + CELL - 10} Z`}
                    fill="#64748B"
                    fillOpacity="0.65"
                  />
                )}

                {/* Ember / Active fire */}
                {t.fire > 0 ? (
                  <g>
                    <rect
                      x={px + 3}
                      y={py + 3}
                      width={CELL - 6}
                      height={CELL - 6}
                      rx="5"
                      fill={fireColors[Math.min(2, t.fire - 1)]}
                      fillOpacity={0.25 + t.fire * 0.16}
                    />
                    <path
                      d={`M${px + CELL / 2} ${py + 9} C${px + CELL / 2 + 8} ${py + 18} ${px + CELL / 2 + 9} ${py + 31} ${px + CELL / 2} ${py + 34} C${px + CELL / 2 - 9} ${py + 31} ${px + CELL / 2 - 8} ${py + 18} ${px + CELL / 2} ${py + 9} Z`}
                      fill={fireColors[Math.min(2, t.fire - 1)]}
                    />
                    {t.fire >= 2 && (
                      <circle
                        cx={px + CELL / 2}
                        cy={py + 25}
                        r={t.fire === 3 ? 5 : 3.5}
                        fill="#FEF08A"
                      />
                    )}
                  </g>
                ) : t.ember ? (
                  <circle
                    cx={px + CELL / 2}
                    cy={py + CELL / 2}
                    r="5"
                    fill={fireColors[0]}
                    fillOpacity="0.65"
                  />
                ) : null}
              </g>
            );
          })}

          {/* Room Labels */}
          {mapMeta?.rooms
            .filter((r) => r.type !== 'exterior')
            .map((r) => (
              <text
                key={r.id}
                x={r.labelPos.x * CELL + CELL / 2}
                y={r.labelPos.y * CELL + 12}
                textAnchor="middle"
                fill="#94A3B8"
                fillOpacity="0.72"
                fontSize="8.5"
                fontWeight="600"
                fontFamily="var(--font-sans)"
              >
                {r.shortName}
              </text>
            ))}

          {/* Structural Edges (Walls, Doors, Windows) */}
          {currentFrame.edges.map((e) => {
            const isVertical = e.a.y === e.b.y;
            const x1 = isVertical ? Math.max(e.a.x, e.b.x) * CELL : e.a.x * CELL;
            const y1 = isVertical ? e.a.y * CELL : Math.max(e.a.y, e.b.y) * CELL;
            const x2 = isVertical ? x1 : x1 + CELL;
            const y2 = isVertical ? y1 + CELL : y1;

            if (e.kind === 'wall') {
              if (e.wallDamage >= 2) {
                return (
                  <line
                    key={e.key}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#64748B"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                  />
                );
              }
              return (
                <line
                  key={e.key}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={e.isExterior ? '#CBD5E1' : '#94A3B8'}
                  strokeWidth={e.isExterior ? '3.5' : '2.5'}
                  strokeDasharray={e.wallDamage === 1 ? '6 3' : undefined}
                />
              );
            }

            if (e.kind === 'door') {
              const color =
                e.doorState === 'open' || e.doorState === 'breached'
                  ? doorOpenColor
                  : e.doorState === 'locked'
                    ? doorLockedColor
                    : doorClosedColor;
              return (
                <line
                  key={e.key}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={color}
                  strokeWidth="3.5"
                  strokeDasharray={
                    e.doorState === 'open' || e.doorState === 'breached' ? '3 5' : undefined
                  }
                />
              );
            }

            if (e.kind === 'window') {
              const color =
                e.windowState === 'open' || e.windowState === 'broken' ? '#38BDF8' : '#7DD3FC';
              return (
                <line
                  key={e.key}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={color}
                  strokeWidth="2.5"
                  strokeDasharray={
                    e.windowState === 'open' || e.windowState === 'broken' ? '2 4' : undefined
                  }
                />
              );
            }
            return null;
          })}

          {/* ABT Truck Marker */}
          <g>
            <rect
              x={currentFrame.truckPos.x * CELL + 5}
              y={currentFrame.truckPos.y * CELL + 8}
              width={CELL - 10}
              height={CELL - 16}
              rx="4"
              fill="#B91C1C"
              stroke="#FCA5A5"
              strokeWidth="1.5"
            />
            <text
              x={currentFrame.truckPos.x * CELL + CELL / 2}
              y={currentFrame.truckPos.y * CELL + CELL / 2 + 3.5}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="9"
              fontWeight="800"
              fontFamily="var(--font-mono)"
            >
              ABT
            </text>
          </g>

          {/* Firefighter Movement Trails from Previous Turn */}
          {prevFrame &&
            currentFrame.firefighters.map((ff) => {
              const prevFf = prevFrame.firefighters.find((p) => p.id === ff.id);
              if (!prevFf || (prevFf.x === ff.x && prevFf.y === ff.y)) return null;
              return (
                <line
                  key={`trail_${ff.id}`}
                  x1={prevFf.x * CELL + CELL / 2}
                  y1={prevFf.y * CELL + CELL / 2}
                  x2={ff.x * CELL + CELL / 2}
                  y2={ff.y * CELL + CELL / 2}
                  stroke={ff.accentColor}
                  strokeWidth="2"
                  strokeDasharray="4 3"
                  strokeOpacity="0.7"
                />
              );
            })}

          {/* Victims */}
          {currentFrame.victims
            .filter((v) => !v.rescued && !v.carriedBy)
            .map((v) => {
              const cx = v.x * CELL + CELL / 2;
              const cy = v.y * CELL + CELL / 2;
              const fill = v.lost
                ? victimLostColor
                : v.revealed || v.thermalIdentified
                  ? victimActiveColor
                  : '#64748B';
              return (
                <g key={v.id}>
                  <polygon
                    points={`${cx},${cy - 10} ${cx + 10},${cy} ${cx},${cy + 10} ${cx - 10},${cy}`}
                    fill={fill}
                    stroke="#0B1017"
                    strokeWidth="1.5"
                  />
                  <text
                    x={cx}
                    y={cy + 3.5}
                    textAnchor="middle"
                    fill="#0B1017"
                    fontSize="9.5"
                    fontWeight="800"
                    fontFamily="var(--font-mono)"
                  >
                    {v.lost ? 'X' : v.revealed ? 'V' : '?'}
                  </text>
                </g>
              );
            })}

          {/* Firefighters */}
          {currentFrame.firefighters.map((ff) => {
            const cx = ff.x * CELL + CELL / 2;
            const cy = ff.y * CELL + CELL / 2;
            const fill = ff.status === 'incapacitated' ? '#DC2626' : ff.accentColor;
            return (
              <g key={ff.id}>
                {(ff.carrying || ff.escorting) && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="14"
                    fill="none"
                    stroke={victimActiveColor}
                    strokeWidth="2"
                    strokeDasharray="3 2"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r="10.5"
                  fill={fill}
                  stroke="#0B1017"
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={cy + 3.5}
                  textAnchor="middle"
                  fill="#0B1017"
                  fontSize="10.5"
                  fontWeight="800"
                  fontFamily="var(--font-mono)"
                >
                  {ff.number}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Playback Controls & Scrubber */}
      <div className="rounded-md border border-slate-800 bg-[#0E141D] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="replay-reset-btn"
              onClick={() => {
                setIsPlaying(false);
                setFrameIndex(0);
              }}
              aria-label="Voltar ao início do replay"
              className="w-9 h-9 rounded border border-slate-700 bg-[#17212E] hover:bg-[#202E40] text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="replay-prev-btn"
              disabled={safeIndex <= 0}
              onClick={() => {
                setIsPlaying(false);
                setFrameIndex((i) => Math.max(0, i - 1));
              }}
              aria-label="Turno anterior"
              className="w-9 h-9 rounded border border-slate-700 bg-[#17212E] hover:bg-[#202E40] disabled:opacity-40 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="replay-play-btn"
              disabled={frames.length <= 1}
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pausar replay' : 'Reproduzir replay'}
              className="h-9 px-3.5 rounded bg-[#E5482E] hover:bg-[#DC3A20] disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pausar' : 'Reproduzir'}</span>
            </button>
            <button
              type="button"
              data-testid="replay-next-btn"
              disabled={safeIndex >= frames.length - 1}
              onClick={() => {
                setIsPlaying(false);
                setFrameIndex((i) => Math.min(frames.length - 1, i + 1));
              }}
              aria-label="Próximo turno"
              className="w-9 h-9 rounded border border-slate-700 bg-[#17212E] hover:bg-[#202E40] disabled:opacity-40 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1" role="group" aria-label="Velocidade do replay">
            {([0.5, 1, 2] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                aria-pressed={speedMultiplier === sp}
                onClick={() => setSpeedMultiplier(sp)}
                className={`h-8 px-2.5 rounded border text-xs font-mono-tabular font-semibold cursor-pointer ${
                  speedMultiplier === sp
                    ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                    : 'bg-[#131C28] border-slate-700/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>

        {/* Scrubber Slider */}
        <label className="flex items-center gap-3 text-xs text-slate-400">
          <span className="font-mono-tabular shrink-0">
            {safeIndex + 1}/{frames.length}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            step={1}
            value={safeIndex}
            data-testid="replay-scrubber"
            aria-label="Linha do tempo do replay tático"
            onChange={(e) => {
              setIsPlaying(false);
              setFrameIndex(Number(e.target.value));
            }}
            className="flex-1 accent-sky-400 cursor-pointer h-1.5"
          />
          <span className="font-mono-tabular shrink-0 text-slate-300">
            T{String(currentFrame.turn).padStart(2, '0')}
          </span>
        </label>

        {/* Events of Selected Turn */}
        <div className="pt-2 border-t border-slate-800/90 space-y-1 text-[11px]">
          <div className="text-[10px] font-semibold text-slate-400">
            Eventos do quadro · {currentFrame.windLabel ? `Vento: ${currentFrame.windLabel}` : 'Registro tático'}
          </div>
          <ul className="space-y-0.5 text-slate-300">
            {currentFrame.eventsSummary.map((line, idx) => (
              <li key={idx} className="leading-snug">
                • {line}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Compact Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 px-1">
        <span>1–5 Bombeiros (tracejado = trajeto)</span>
        <span aria-hidden="true">·</span>
        <span>Losango = Vítima (V / ?)</span>
        <span aria-hidden="true">·</span>
        <span>ABT = Viatura</span>
        <span aria-hidden="true">·</span>
        <span>Chamas / Fumaça / Espuma</span>
      </div>
    </div>
  );
};
