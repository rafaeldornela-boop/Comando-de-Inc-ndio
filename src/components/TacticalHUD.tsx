import React from 'react';
import {
  Activity,
  AlertTriangle,
  Axe,
  DoorOpen,
  Eye,
  Flame,
  HeartPulse,
  Info,
  Pause,
  Radio,
  RefreshCw,
  RotateCcw,
  Scan,
  Shield,
  ShieldAlert,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
  ZapOff,
} from 'lucide-react';
import { getBreachCost, getSelectedFirefighter, hasEquipment } from '../game/actions';
import {
  countActiveEmbers,
  countActiveFires,
  countActiveGas,
  getVictimStats,
} from '../game/engine';
import { getRoomById, isResupplyTile, posEqual } from '../game/map';
import { ActionMode, TacticalGameState } from '../game/types';

interface TacticalHUDProps {
  state: TacticalGameState;
  muted: boolean;
  isTurnAnimating: boolean;
  feedbackText: string;
  showLogDrawer: boolean;
  onSelectFirefighter: (id: string) => void;
  onSelectMode: (mode: ActionMode) => void;
  onResupply: () => void;
  onToggleScba: () => void;
  onToggleSquad: () => void;
  onCallReinforcement: () => void;
  onDismissFieldAlert: () => void;
  onEndTurn: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleLogDrawer: () => void;
  onInspectCurrentTile: () => void;
  onCloseInspector: () => void;
}

const COMBUSTIBLE_LABEL: Record<string, string> = {
  none: 'Não combustível',
  low: 'Carga baixa',
  medium: 'Madeira / Mobília',
  high: 'Alta inflamabilidade',
  hazardous: 'Inflamável perigoso',
};

const FIRE_LABEL = ['Sem chamas', 'Foco inicial (Nv.1)', 'Chamas ativas (Nv.2)', 'Incêndio intenso (Nv.3)'];
const SMOKE_LABEL = ['Ar limpo', 'Fumaça leve', 'Fumaça densa', 'Fumaça crítica'];
const GAS_LABEL = ['Sem gás', 'Vazamento leve', 'Gás explosivo!'];

export const TacticalTopBar: React.FC<{
  state: TacticalGameState;
  muted: boolean;
  isTurnAnimating: boolean;
  showLogDrawer: boolean;
  onCallReinforcement: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleLogDrawer: () => void;
  onInspectCurrentTile: () => void;
}> = ({
  state,
  muted,
  isTurnAnimating,
  showLogDrawer,
  onCallReinforcement,
  onToggleMute,
  onTogglePause,
  onRestart,
  onToggleLogDrawer,
  onInspectCurrentTile,
}) => {
  const victimStats = getVictimStats(state);
  const activeFires = countActiveFires(state);
  const activeEmbers = countActiveEmbers(state);
  const activeGas = countActiveGas(state);
  const integrityPct = Math.round((state.structuralIntegrity / state.maxStructuralIntegrity) * 100);
  const canCallReinforcement =
    !state.reinforcementCalled && state.turn >= 2 && !isTurnAnimating;

  return (
    <header className="shrink-0 z-20 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-5 py-2 bg-[#111720] border-b border-slate-800/90">
      {/* Left: Mission Title & Turn */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <span className="hidden md:inline font-display text-lg lg:text-xl font-bold tracking-tight text-slate-100 whitespace-nowrap truncate">
          {state.mission.title}
        </span>
        <span aria-hidden="true" className="text-slate-600 hidden md:inline">·</span>
        <span
          data-testid="turn-counter"
          className="font-mono-tabular text-xs sm:text-sm font-semibold text-amber-400 whitespace-nowrap"
        >
          Turno {String(state.turn).padStart(2, '0')}
        </span>
      </div>

      {/* Center: Clean Tabular Objective & Hazard Readouts */}
      <div className="flex items-center gap-2 sm:gap-4 text-xs sm:text-sm">
        <div className="flex items-center gap-1 whitespace-nowrap">
          <span className="text-slate-400">Vítimas</span>
          <span
            data-testid="victims-counter"
            className={`font-mono-tabular font-bold ${victimStats.rescued === victimStats.total ? 'text-emerald-400' : 'text-amber-300'}`}
          >
            {victimStats.rescued}/{victimStats.total}
          </span>
        </div>

        <span aria-hidden="true" className="text-slate-700">·</span>

        <div className="flex items-center gap-1 whitespace-nowrap">
          <span className="text-slate-400">Focos</span>
          <span
            data-testid="fires-counter"
            className={`font-mono-tabular font-bold ${activeFires === 0 ? 'text-emerald-400' : 'text-[#F87171]'}`}
          >
            {activeFires}
            {activeEmbers > 0 ? `+${activeEmbers}` : ''}
          </span>
        </div>

        {activeGas > 0 && (
          <>
            <span aria-hidden="true" className="text-slate-700 hidden sm:inline">·</span>
            <div className="hidden sm:flex items-center gap-1 whitespace-nowrap">
              <span className="text-slate-400">Gás</span>
              <span
                data-testid="gas-counter"
                className="font-mono-tabular font-bold text-emerald-400"
              >
                {activeGas}
              </span>
            </div>
          </>
        )}

        <span aria-hidden="true" className="text-slate-700 hidden sm:inline">·</span>

        <div className="hidden sm:flex items-center gap-1 whitespace-nowrap">
          <span className="text-slate-400">Estrutura</span>
          <span
            data-testid="structure-counter"
            className={`font-mono-tabular font-bold ${integrityPct <= 35 ? 'text-red-400' : integrityPct <= 65 ? 'text-amber-300' : 'text-slate-100'}`}
          >
            {integrityPct}%
          </span>
        </div>

        {state.neighborDamaged && (
          <span className="hidden lg:inline font-mono-tabular text-xs font-bold text-orange-400 whitespace-nowrap">
            · Vizinho atingido!
          </span>
        )}
      </div>

      {/* Right: Tactical Support & Utility Controls */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {!state.reinforcementCalled && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="reinforce-btn"
            disabled={!canCallReinforcement}
            onClick={(e) => {
              e.currentTarget.blur();
              onCallReinforcement();
            }}
            title={
              state.turn < 2
                ? 'Solicitar reforço disponível a partir do Turno 02'
                : 'Despachar 5º bombeiro de reforço para a Zona Segura'
            }
            className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-md border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              canCallReinforcement
                ? 'bg-sky-600/25 border-sky-400/80 text-sky-200 hover:bg-sky-600/40 cursor-pointer'
                : 'bg-[#151C26] border-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reforço</span>
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onInspectCurrentTile();
          }}
          aria-label="Inspecionar setor do bombeiro"
          title="Inspecionar setor atual"
          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
            state.inspectedTile
              ? 'bg-slate-700/80 border-slate-500 text-slate-100'
              : 'bg-[#18202C] border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500'
          }`}
        >
          <Info className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleLogDrawer();
          }}
          aria-label="Alternar relatório tático"
          title="Relatório de ocorrências [L]"
          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
            showLogDrawer
              ? 'bg-slate-700/80 border-slate-500 text-slate-100'
              : 'bg-[#18202C] border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500'
          }`}
        >
          <Radio className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Ativar som' : 'Silenciar som'}
          title="Som [M]"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#18202C] border border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500 flex items-center justify-center transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onTogglePause();
          }}
          aria-label="Pausar jogo"
          title="Pausar [P]"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#18202C] border border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Pause className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          aria-label="Reiniciar ocorrência"
          title="Reiniciar [R]"
          className="hidden sm:flex w-9 h-9 rounded-md bg-[#18202C] border border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500 items-center justify-center transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};

export const TacticalOverlays: React.FC<{
  state: TacticalGameState;
  isTurnAnimating: boolean;
  showLogDrawer: boolean;
  onToggleLogDrawer: () => void;
  onCloseInspector: () => void;
  onDismissFieldAlert: () => void;
}> = ({
  state,
  isTurnAnimating,
  showLogDrawer,
  onToggleLogDrawer,
  onCloseInspector,
  onDismissFieldAlert,
}) => {
  const inspectedTileObj = state.inspectedTile
    ? state.tiles[state.inspectedTile.y][state.inspectedTile.x]
    : null;
  const inspectedRoom = inspectedTileObj ? getRoomById(state, inspectedTileObj.roomId) : null;
  const inspectedPoi = state.inspectedTile
    ? state.pois.find((p) => !p.rescued && !p.lost && !p.carriedBy && posEqual(p.pos, state.inspectedTile!))
    : undefined;
  const inspectedFf = state.inspectedTile
    ? state.firefighters.find((f) => posEqual(f.pos, state.inspectedTile!))
    : undefined;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none p-3 sm:p-4 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-2 max-w-md pointer-events-auto">
          {isTurnAnimating && (
            <div className="bg-[#121821]/95 border border-amber-500/75 rounded-md px-4 py-1.5 text-xs sm:text-sm font-semibold text-amber-200 shadow-lg">
              Evolução ambiental — fogo, fumaça, gás e estrutura em progresso...
            </div>
          )}

          {state.fieldAlert && (
            <div
              data-testid="field-alert-banner"
              className="bg-[#1C140E]/96 border border-amber-500/85 rounded-md px-3.5 py-2.5 text-xs text-amber-100 shadow-xl flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1 leading-snug">
                <div className="font-display text-xs font-bold tracking-wide text-amber-300 uppercase mb-0.5">
                  Descoberta em Campo
                </div>
                <p>{state.fieldAlert}</p>
              </div>
              <button
                type="button"
                onClick={onDismissFieldAlert}
                aria-label="Dispensar alerta de campo"
                className="w-6 h-6 rounded hover:bg-amber-900/50 flex items-center justify-center text-amber-300 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="ml-auto flex flex-col gap-2 max-w-[270px] sm:max-w-[300px] pointer-events-auto">
          {inspectedTileObj && (
            <aside
              aria-label="Detalhes do local selecionado"
              className="bg-[#121821]/96 border border-slate-700/90 rounded-lg p-3.5 text-xs text-slate-200 shadow-xl"
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-100 leading-tight">
                    {inspectedRoom?.name ?? 'Setor'}
                  </h3>
                  <div className="font-mono-tabular text-[11px] text-slate-400">
                    Grade {String.fromCharCode(65 + inspectedTileObj.x)}
                    {inspectedTileObj.y + 1} · {COMBUSTIBLE_LABEL[inspectedTileObj.combustible]}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseInspector}
                  aria-label="Fechar inspeção"
                  className="w-6 h-6 rounded hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {!inspectedTileObj.explored && !inspectedTileObj.thermalRevealed ? (
                <p className="text-slate-400 leading-relaxed">
                  Área não explorada. Aproxime a guarnição ou use a Câmera Térmica.
                </p>
              ) : (
                <div className="space-y-1.5 border-t border-slate-800 pt-2">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Incêndio</span>
                    <span className={inspectedTileObj.fire > 0 ? 'text-orange-400 font-semibold' : 'text-slate-300'}>
                      {inspectedTileObj.fire > 0
                        ? FIRE_LABEL[inspectedTileObj.fire]
                        : inspectedTileObj.ember
                          ? 'Brasas (risco de reignição)'
                          : 'Sem chamas'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Fumaça</span>
                    <span className={inspectedTileObj.smoke >= 2 ? 'text-amber-300 font-semibold' : 'text-slate-300'}>
                      {SMOKE_LABEL[inspectedTileObj.smoke]}
                    </span>
                  </div>
                  {(inspectedTileObj.gas ?? 0) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Gás</span>
                      <span className="text-emerald-400 font-semibold">
                        {GAS_LABEL[inspectedTileObj.gas ?? 0]}
                      </span>
                    </div>
                  )}
                  {inspectedTileObj.electricalPanel && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Quadro Elétrico</span>
                      <span className={inspectedTileObj.electricalShutoff ? 'text-emerald-400' : 'text-yellow-300 font-semibold'}>
                        {inspectedTileObj.electricalShutoff ? 'Desligado' : 'Energizado (use Isolar)'}
                      </span>
                    </div>
                  )}
                  {inspectedTileObj.gasValve && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Registro de Gás</span>
                      <span className={inspectedTileObj.gasValveClosed ? 'text-emerald-400' : 'text-emerald-300 font-semibold'}>
                        {inspectedTileObj.gasValveClosed ? 'Fechado' : 'Aberto (use Isolar)'}
                      </span>
                    </div>
                  )}
                  {inspectedTileObj.electrified && (
                    <div className="text-yellow-300 font-medium pt-1">
                      Perigo: setor energizado! Evite água antes de desligar o quadro.
                    </div>
                  )}
                  {(inspectedTileObj.protectedTurns ?? 0) > 0 && (
                    <div className="text-sky-300 font-medium pt-1">
                      Linha de contenção úmida ativa ({inspectedTileObj.protectedTurns} turno(s)).
                    </div>
                  )}
                  {inspectedTileObj.neighborRisk && (
                    <div className="text-orange-300 font-medium pt-1">
                      Divisa com imóvel vizinho — contenha chamas neste perímetro.
                    </div>
                  )}
                  {inspectedTileObj.rubble && (
                    <div className="text-orange-300 font-medium pt-1">
                      Bloqueado por escombros (remova com Arrombar).
                    </div>
                  )}
                  {inspectedTileObj.hazardFuel && (
                    <div className="text-red-300 font-medium pt-1">
                      Alerta: inflamável/tanque sob risco de explosão (use Isolar).
                    </div>
                  )}
                </div>
              )}

              {inspectedPoi && (
                <div className="mt-2 pt-2 border-t border-slate-800">
                  <div className="font-semibold text-amber-300">
                    {inspectedPoi.revealed
                      ? inspectedPoi.name
                      : inspectedPoi.thermalIdentified
                        ? 'Sinal térmico de vítima'
                        : 'Ponto suspeito (?)'}
                  </div>
                  <p className="text-slate-400 mt-0.5 leading-snug">
                    {inspectedPoi.revealed
                      ? `${inspectedPoi.description} Vitalidade: ${inspectedPoi.health}%${inspectedPoi.stabilized ? ' (Estabilizada)' : ''}.`
                      : 'Envie um bombeiro próximo para investigar.'}
                  </p>
                </div>
              )}

              {inspectedFf && (
                <div className="mt-2 pt-2 border-t border-slate-800">
                  <div className="font-semibold text-slate-100">
                    {inspectedFf.name} · Eq. {inspectedFf.squad === 'bravo' ? 'Bravo' : 'Alfa'}
                  </div>
                  <div className="text-slate-400">
                    {inspectedFf.specialtyLabel}
                    {inspectedFf.archetype ? ` · ${inspectedFf.archetype}` : ''}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-slate-300 mt-1">
                    HP {inspectedFf.health}% · Ar {inspectedFf.air}% · Calor {inspectedFf.heat}%
                  </div>
                </div>
              )}
            </aside>
          )}

          {showLogDrawer && (
            <aside
              aria-label="Relatório de eventos da ocorrência"
              className="bg-[#121821]/96 border border-slate-700/90 rounded-lg p-3.5 text-xs text-slate-300 shadow-xl max-h-52 overflow-y-auto tactical-scroll"
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-display text-sm font-bold text-slate-100">
                  Relatório Tático
                </h3>
                <button
                  type="button"
                  onClick={onToggleLogDrawer}
                  aria-label="Fechar relatório"
                  className="w-6 h-6 rounded hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <ul className="space-y-1.5">
                {state.actionLog.map((line, i) => (
                  <li key={i} className="leading-snug border-b border-slate-800/70 pb-1 last:border-0">
                    {line}
                  </li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      </div>

      {/* Quiet Floorplan Legend (Desktop only, bottom-left corner outside map grid) */}
      <div className="hidden lg:flex items-center gap-3 text-[11px] text-slate-400/90 self-start bg-[#0D1218]/85 px-2.5 py-1 rounded border border-slate-800/80">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-amber-500 inline-block" aria-hidden="true" />
          Porta
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-red-500 inline-block" aria-hidden="true" />
          Trancada
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-sky-400 inline-block" aria-hidden="true" />
          Contenção
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-yellow-400 inline-block" aria-hidden="true" />
          Elétrico
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" aria-hidden="true" />
          Gás
        </span>
      </div>
    </div>
  );
};

export const TacticalBottomDock: React.FC<
  Pick<
    TacticalHUDProps,
    | 'state'
    | 'isTurnAnimating'
    | 'feedbackText'
    | 'onSelectFirefighter'
    | 'onSelectMode'
    | 'onResupply'
    | 'onToggleScba'
    | 'onToggleSquad'
    | 'onEndTurn'
  >
> = ({
  state,
  isTurnAnimating,
  feedbackText,
  onSelectFirefighter,
  onSelectMode,
  onResupply,
  onToggleScba,
  onToggleSquad,
  onEndTurn,
}) => {
  const selectedFf = getSelectedFirefighter(state) ?? state.firefighters[0];
  const totalRemainingAp = state.firefighters.reduce(
    (sum, ff) => sum + (ff.status === 'incapacitated' ? 0 : ff.ap),
    0,
  );
  const canResupplyHere =
    selectedFf.status !== 'incapacitated' &&
    selectedFf.ap >= 1 &&
    isResupplyTile(state, selectedFf.pos);

  const scba = selectedFf.equipment.find((e) => e.kind === 'scba');
  const extinguisher = selectedFf.equipment.find((e) => e.kind === 'extinguisher');
  const thermal = selectedFf.equipment.find((e) => e.kind === 'thermal_camera');
  const hasHose = selectedFf.equipment.some((e) => e.kind === 'hose');
  const hasExtinguisherItem = Boolean(extinguisher);
  const hasThermalItem = Boolean(thermal);
  const canProtect = hasEquipment(selectedFf, 'hose') || hasEquipment(selectedFf, 'extinguisher');
  const breachCost = getBreachCost(selectedFf);
  const carryFast =
    selectedFf.specialty === 'paramedic' ||
    Boolean(selectedFf.perks?.includes('fast_extract')) ||
    Boolean(selectedFf.perks?.includes('aph_rapid_evac'));
  const squadIsBravo = selectedFf.squad === 'bravo';

  const allActionButtons: Array<{
    mode: ActionMode;
    label: string;
    keyHint: string;
    costLabel: string;
    disabled: boolean;
    visible: boolean;
    icon: React.ReactNode;
    accentClass: string;
  }> = [
    {
      mode: 'move',
      label: 'Mover',
      keyHint: 'Q',
      costLabel: selectedFf.carryingId ? (carryFast ? '1 PA' : '2 PA') : '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1,
      visible: true,
      icon: <Activity className="w-3.5 h-3.5" />,
      accentClass: 'border-sky-400 bg-sky-500/20 text-sky-100',
    },
    {
      mode: 'hose',
      label: 'Mangueira',
      keyHint: 'W',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1 || !hasEquipment(selectedFf, 'hose'),
      visible: hasHose,
      icon: <Flame className="w-3.5 h-3.5" />,
      accentClass: 'border-sky-400 bg-sky-500/20 text-sky-100',
    },
    {
      mode: 'extinguisher',
      label: `Extintor (${extinguisher?.charges ?? 0})`,
      keyHint: 'E',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1 || !hasEquipment(selectedFf, 'extinguisher'),
      visible: hasExtinguisherItem,
      icon: <Wind className="w-3.5 h-3.5" />,
      accentClass: 'border-cyan-400 bg-cyan-500/20 text-cyan-100',
    },
    {
      mode: 'protect',
      label: 'Proteger',
      keyHint: 'Z',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1 || !canProtect,
      visible: hasHose || hasExtinguisherItem,
      icon: <Shield className="w-3.5 h-3.5" />,
      accentClass: 'border-sky-300 bg-sky-500/25 text-sky-100',
    },
    {
      mode: 'isolate',
      label: 'Isolar',
      keyHint: 'J',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1,
      visible: true,
      icon: <ZapOff className="w-3.5 h-3.5" />,
      accentClass: 'border-emerald-400 bg-emerald-500/20 text-emerald-100',
    },
    {
      mode: 'thermal',
      label: `Térmica (${thermal?.charges ?? 0})`,
      keyHint: 'T',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1 || !hasEquipment(selectedFf, 'thermal_camera'),
      visible: hasThermalItem,
      icon: <Scan className="w-3.5 h-3.5" />,
      accentClass: 'border-cyan-300 bg-cyan-500/20 text-cyan-100',
    },
    {
      mode: 'door',
      label: 'Porta',
      keyHint: 'D',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1,
      visible: true,
      icon: <DoorOpen className="w-3.5 h-3.5" />,
      accentClass: 'border-amber-400 bg-amber-500/20 text-amber-100',
    },
    {
      mode: 'breach',
      label: 'Arrombar',
      keyHint: 'B',
      costLabel: `${breachCost} PA`,
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < breachCost,
      visible: true,
      icon: <Axe className="w-3.5 h-3.5" />,
      accentClass: 'border-orange-400 bg-orange-500/20 text-orange-100',
    },
    {
      mode: 'inspect',
      label: 'Buscar',
      keyHint: 'I',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1,
      visible: true,
      icon: <Eye className="w-3.5 h-3.5" />,
      accentClass: 'border-amber-300 bg-amber-500/20 text-amber-100',
    },
    {
      mode: 'first_aid',
      label: 'APH',
      keyHint: 'F',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1,
      visible: true,
      icon: <HeartPulse className="w-3.5 h-3.5" />,
      accentClass: 'border-emerald-400 bg-emerald-500/20 text-emerald-100',
    },
    {
      mode: 'carry',
      label: selectedFf.carryingId ? 'Soltar' : 'Carregar',
      keyHint: 'C',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1,
      visible: true,
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
      accentClass: 'border-yellow-400 bg-yellow-500/20 text-yellow-100',
    },
    {
      mode: 'trade',
      label: 'Trocar',
      keyHint: 'X',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1,
      visible: true,
      icon: <RefreshCw className="w-3.5 h-3.5" />,
      accentClass: 'border-violet-400 bg-violet-500/20 text-violet-100',
    },
    {
      mode: 'support',
      label: 'Apoio',
      keyHint: 'G',
      costLabel: '1 PA',
      disabled: selectedFf.status === 'incapacitated' || selectedFf.ap < 1 || selectedFf.usedSupportThisTurn,
      visible: true,
      icon: <Users className="w-3.5 h-3.5" />,
      accentClass: 'border-violet-400 bg-violet-500/20 text-violet-100',
    },
  ];

  const actionButtons = allActionButtons.filter((b) => b.visible);
  const unitCount = state.firefighters.length;

  return (
    <div className="shrink-0 z-20 bg-[#111720] border-t border-slate-800/90">
      {/* Crisp 1-line live contextual status & selected firefighter vitals */}
      <div className="px-3 sm:px-5 py-1.5 border-b border-slate-800/75 flex items-center justify-between gap-3 text-xs">
        <p data-testid="feedback-banner" className="text-slate-300 truncate">
          {feedbackText}
        </p>
        <div className="hidden md:flex items-center gap-2 text-slate-400 whitespace-nowrap shrink-0">
          <span>
            <strong className="text-slate-200">{selectedFf.name}</strong>
            <span className="text-sky-300/90"> · {selectedFf.specialtyLabel}</span>
            {selectedFf.level ? ` · Nv.${selectedFf.level}` : ''}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            HP {selectedFf.health}% · Ar {selectedFf.air}% · Calor {selectedFf.heat}%
          </span>

          <button
            type="button"
            data-testid="toggle-squad-btn"
            onClick={onToggleSquad}
            title="Alternar agrupamento tático (0 PA)"
            className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
              squadIsBravo
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                : 'border-sky-500/60 bg-sky-500/15 text-sky-300'
            }`}
          >
            Eq. {squadIsBravo ? 'BRAVO' : 'ALFA'}
          </button>

          {scba && (
            <button
              type="button"
              onClick={onToggleScba}
              className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                scba.active !== false
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-600 bg-slate-800 text-slate-400'
              }`}
            >
              EPR: {scba.active !== false ? 'Ativo' : 'Off'}
            </button>
          )}
        </div>
      </div>

      {/* Main Command Row: Squad Selector | Action Bar | End Turn */}
      <div className="px-2.5 sm:px-5 py-2 flex flex-col xl:flex-row xl:items-center gap-2">
        {/* 4 or 5 Individual Firefighter Slots */}
        <div
          className={`grid gap-1 sm:gap-1.5 shrink-0 ${
            unitCount >= 5 ? 'grid-cols-5 xl:w-[500px]' : 'grid-cols-4 xl:w-[404px]'
          }`}
          role="group"
          aria-label="Guarnição de bombeiros"
        >
          {state.firefighters.map((ff) => {
            const isSelected = ff.id === selectedFf.id;
            const isDown = ff.status === 'incapacitated';
            const firstName = ff.name.split(' ')[1] ?? ff.name;
            const squadChar = ff.squad === 'bravo' ? 'B' : 'A';
            return (
              <button
                key={ff.id}
                type="button"
                data-testid={`unit-${ff.id}`}
                onClick={() => onSelectFirefighter(ff.id)}
                aria-pressed={isSelected}
                aria-label={`Selecionar ${ff.name}, ${ff.ap} de ${ff.maxAp} pontos de ação, saúde ${ff.health}%`}
                className={`text-left px-1.5 sm:px-2 py-1.5 rounded-md border transition-colors cursor-pointer min-h-[44px] min-w-0 overflow-hidden ${
                  isSelected
                    ? 'bg-[#1B2432] border-slate-300/85 text-white'
                    : isDown
                      ? 'bg-red-950/50 border-red-700/70 text-red-200'
                      : 'bg-[#151C26] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-0.5 sm:gap-1">
                  <span className="flex items-center gap-1 min-w-0">
                    <span
                      className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: isDown ? '#EF4444' : ff.accentColor }}
                      aria-hidden="true"
                    />
                    <span className="font-display text-[11px] sm:text-[13px] font-bold truncate leading-none">
                      {firstName}
                    </span>
                  </span>
                  <span className="font-mono-tabular text-[10px] sm:text-[11px] font-bold text-slate-100 shrink-0">
                    {isDown ? 'KO' : `${ff.ap}/${ff.maxAp}`}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-1 mt-1.5">
                  <div className="flex items-center gap-0.5 shrink-0" aria-hidden="true">
                    {Array.from({ length: Math.max(4, ff.maxAp) }).map((_, idx) => (
                      <span
                        key={idx}
                        className="w-1.5 sm:w-2 h-1.5 rounded-[1px]"
                        style={{
                          backgroundColor:
                            idx < ff.ap ? ff.accentColor : 'rgba(148, 163, 184, 0.22)',
                        }}
                      />
                    ))}
                  </div>
                  <span className="font-mono-tabular text-[9px] sm:text-[10px] text-slate-400 truncate">
                    {ff.carryingId ? 'VÍT' : unitCount >= 5 ? `${ff.air}%` : `${squadChar}·${ff.air}%`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Context-Filtered Actions Bar */}
        <div className="flex-1 flex items-center gap-1.5 overflow-x-auto tactical-scroll">
          {actionButtons.map((btn) => {
            const active = state.activeMode === btn.mode && !btn.disabled;
            return (
              <button
                key={btn.mode}
                type="button"
                data-testid={`action-${btn.mode}`}
                disabled={btn.disabled || isTurnAnimating}
                onClick={() => onSelectMode(btn.mode)}
                aria-pressed={active}
                title={`${btn.label} [${btn.keyHint}] (${btn.costLabel})`}
                className={`flex flex-col items-start justify-center px-2.5 py-1.5 rounded-md border min-h-[44px] whitespace-nowrap shrink-0 transition-colors ${
                  btn.disabled || isTurnAnimating
                    ? 'bg-[#121820] border-slate-800/80 text-slate-600 cursor-not-allowed'
                    : active
                      ? `${btn.accentClass} cursor-pointer`
                      : 'bg-[#17202B] border-slate-700/80 text-slate-200 hover:border-slate-500 cursor-pointer'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold leading-none">
                  {btn.icon}
                  <span>{btn.label}</span>
                </span>
                <span className="font-mono-tabular text-[10px] opacity-75 mt-1 leading-none">
                  [{btn.keyHint}] · {btn.costLabel}
                </span>
              </button>
            );
          })}

          {canResupplyHere && (
            <button
              type="button"
              disabled={isTurnAnimating}
              onClick={onResupply}
              className="flex flex-col items-start justify-center px-2.5 py-1.5 rounded-md border border-emerald-500/80 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <span className="text-xs font-semibold leading-none">ABT Reabast.</span>
              <span className="font-mono-tabular text-[10px] opacity-80 mt-1 leading-none">
                [U] · 1 PA
              </span>
            </button>
          )}
        </div>

        {/* Primary End Turn CTA */}
        <div className="shrink-0 flex items-center">
          <button
            type="button"
            data-testid="end-turn-btn"
            disabled={isTurnAnimating}
            onClick={onEndTurn}
            className={`w-full xl:w-auto px-4 py-2 min-h-[44px] rounded-md font-display text-lg font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2 ${
              isTurnAnimating
                ? 'bg-slate-700 text-slate-400 cursor-wait'
                : totalRemainingAp === 0
                  ? 'bg-[#E5482E] hover:bg-[#DC3A20] text-white'
                  : 'bg-amber-600 hover:bg-amber-500 text-slate-950'
            }`}
          >
            <span>{isTurnAnimating ? 'Evoluindo...' : 'Encerrar Turno'}</span>
            {!isTurnAnimating && (
              <span className="font-mono-tabular text-xs opacity-85">
                ({totalRemainingAp} PA)
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
