import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowUp,
  ArrowUpDown,
  Axe,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  DoorOpen,
  Droplets,
  Eye,
  Flame,
  GraduationCap,
  HeartPulse,
  Info,
  Link2,
  MoreHorizontal,
  Pause,
  Radio,
  RefreshCw,
  RotateCcw,
  Scan,
  Settings,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Truck,
  Undo2,
  Unlink2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  X,
  ZapOff,
} from 'lucide-react';
import { AudioSettings } from '../audio/soundEngine';
import {
  GRAPHICS_QUALITY_PRESETS,
  GraphicsQualityPreference,
  GraphicsQualityTier,
} from '../scene3d/graphicsQuality';
import { SceneVisualOptions } from '../scene3d/visualOptions';
import { getSelectedFirefighter } from '../game/actions';
import {
  ActionAvailability,
  buildSituationalPrompts,
  evaluateFirefighterActions,
  getFirefighterTurnBadge,
  SituationalPrompt,
} from '../game/contextualAdvisor';
import {
  countActiveEmbers,
  countActiveFires,
  countActiveGas,
  getVictimStats,
} from '../game/engine';
import {
  computeFirefighterOperationalCondition,
  deriveVictimClinicalCondition,
  FF_CONDITION_LABEL,
  getFirefighterExposureSummary,
  getFirefighterInjurySummary,
  getScbaStatusLevel,
  getVictimCareNeeds,
  getVictimMobilityLabel,
  getVictimMobilityMode,
  SCBA_STATUS_LABEL,
  TRIAGE_PRIORITY_SHORT,
  VICTIM_BEHAVIOR_LABEL,
  VICTIM_CLINICAL_LABEL,
} from '../game/humanFactors';
import { CERTAINTY_META, getTileCertainty } from '../game/command';
import { getRoomById, isResupplyTile, manhattan, posEqual } from '../game/map';
import { SUPPORT_RESOURCE_ORDER } from '../game/operations';
import { classifyTileFire, FIRE_CLASS_CATALOG } from '../game/tacticalDepth';
import { ContextualTutorialGuidance, TutorialProgress } from '../game/tutorial';
import {
  ActionMode,
  EquipmentItem,
  FirefighterOperationalCondition,
  GridPos,
  OperationalOrderKind,
  OperationalPriorityId,
  OrderScope,
  SupportResourceKind,
  TacticalGameState,
  TriagePriority,
  VictimClinicalCondition,
} from '../game/types';
import {
  canHydrantSupplyTruck,
  getFirefighterHoseLine,
  getHoseLineLength,
  getHoseLinesCrossingTile,
  getHydrantAt,
  getSourceFlowCapacity,
  getSourceLabel,
  getSourceRemainingFlow,
  getTruckWaterPct,
  isTruckAnchorTile,
  TRUCK_SOURCE_ID,
} from '../game/water';
import { CommandCenterDrawer, OpsDrawerTab } from './CommandCenterDrawer';
import { TutorialOverlay } from './TutorialOverlay';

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

const CLINICAL_COLOR_CLASS: Record<VictimClinicalCondition, string> = {
  estavel: 'text-emerald-300',
  atencao: 'text-amber-300',
  grave: 'text-orange-400',
  critico: 'text-red-400',
};

const TRIAGE_BADGE_CLASS: Record<TriagePriority, string> = {
  imediata: 'border-red-500/80 bg-red-500/15 text-red-200',
  urgente: 'border-amber-500/80 bg-amber-500/15 text-amber-200',
  estavel: 'border-emerald-500/80 bg-emerald-500/15 text-emerald-200',
};

const FF_COND_BADGE_CLASS: Record<FirefighterOperationalCondition, string> = {
  normal: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300',
  cansado: 'border-amber-500/60 bg-amber-500/15 text-amber-200',
  exposto: 'border-orange-500/70 bg-orange-500/15 text-orange-200',
  ferido: 'border-red-500/70 bg-red-500/15 text-red-200',
  incapacitado: 'border-red-600 bg-red-950/80 text-red-200',
};

const ACTION_ACCENT_CLASS: Record<ActionMode, string> = {
  move: 'border-sky-400 bg-sky-500/20 text-sky-100',
  hose_line: 'border-cyan-400 bg-cyan-500/25 text-cyan-100',
  hose: 'border-sky-400 bg-sky-500/20 text-sky-100',
  foam: 'border-teal-300 bg-teal-500/25 text-teal-100',
  extinguisher: 'border-cyan-400 bg-cyan-500/20 text-cyan-100',
  protect: 'border-sky-300 bg-sky-500/25 text-sky-100',
  isolate: 'border-emerald-400 bg-emerald-500/20 text-emerald-100',
  thermal: 'border-cyan-300 bg-cyan-500/20 text-cyan-100',
  door: 'border-amber-400 bg-amber-500/20 text-amber-100',
  ladder: 'border-amber-300 bg-amber-500/25 text-amber-100',
  breach: 'border-orange-400 bg-orange-500/20 text-orange-100',
  inspect: 'border-amber-300 bg-amber-500/20 text-amber-100',
  first_aid: 'border-emerald-400 bg-emerald-500/20 text-emerald-100',
  carry: 'border-yellow-400 bg-yellow-500/20 text-yellow-100',
  trade: 'border-violet-400 bg-violet-500/20 text-violet-100',
  support: 'border-violet-400 bg-violet-500/20 text-violet-100',
  truck_pos: 'border-amber-400 bg-amber-500/20 text-amber-100',
};

function renderActionIcon(mode: ActionMode, className = 'w-3.5 h-3.5'): React.ReactNode {
  switch (mode) {
    case 'move':
      return <Activity className={className} />;
    case 'hose_line':
      return <Link2 className={className} />;
    case 'hose':
      return <Flame className={className} />;
    case 'foam':
      return <Droplets className={className} />;
    case 'extinguisher':
      return <Wind className={className} />;
    case 'protect':
      return <Shield className={className} />;
    case 'isolate':
      return <ZapOff className={className} />;
    case 'thermal':
      return <Scan className={className} />;
    case 'door':
      return <DoorOpen className={className} />;
    case 'ladder':
      return <ArrowUpDown className={className} />;
    case 'breach':
      return <Axe className={className} />;
    case 'inspect':
      return <Eye className={className} />;
    case 'first_aid':
      return <HeartPulse className={className} />;
    case 'carry':
      return <ShieldAlert className={className} />;
    case 'trade':
      return <RefreshCw className={className} />;
    case 'support':
      return <Users className={className} />;
    case 'truck_pos':
      return <Truck className={className} />;
  }
}

function renderEquipmentIcon(item: EquipmentItem): React.ReactNode {
  switch (item.kind) {
    case 'hose':
      return <Droplets className="w-3 h-3 text-sky-300" />;
    case 'extinguisher':
      return <Wind className="w-3 h-3 text-cyan-300" />;
    case 'thermal_camera':
      return <Scan className="w-3 h-3 text-amber-300" />;
    case 'axe':
      return <Axe className="w-3 h-3 text-orange-300" />;
    case 'halligan':
      return <Wrench className="w-3 h-3 text-amber-200" />;
    case 'medkit':
      return <HeartPulse className="w-3 h-3 text-emerald-300" />;
    case 'gas_detector':
      return <AlertTriangle className="w-3 h-3 text-violet-300" />;
    case 'scba':
      return <Shield className="w-3 h-3 text-emerald-300" />;
  }
}

/* =========================================================================
   1. SLIM TOP COMMAND BAR
   ========================================================================= */

export const TacticalTopBar: React.FC<{
  state: TacticalGameState;
  muted: boolean;
  audioSettings: AudioSettings;
  visualOptions: SceneVisualOptions;
  isTurnAnimating: boolean;
  showLogDrawer: boolean;
  tutorialActive: boolean;
  qualityPreference: GraphicsQualityPreference;
  activeQualityTier: GraphicsQualityTier;
  canUndo: boolean;
  undoCount: number;
  onUndo: () => void;
  onOpenSettings: () => void;
  onChangeAudioSettings: (next: AudioSettings) => void;
  onChangeVisualOptions: (next: SceneVisualOptions) => void;
  onChangeQualityPreference: (pref: GraphicsQualityPreference) => void;
  onCallReinforcement: () => void;
  onTogglePositionTruck: () => void;
  onOpenTrainingCenter: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleLogDrawer: () => void;
  onOpenCommandCenter: () => void;
  onInspectCurrentTile: () => void;
}> = ({
  state,
  muted,
  audioSettings,
  visualOptions,
  isTurnAnimating,
  showLogDrawer,
  tutorialActive,
  qualityPreference,
  activeQualityTier,
  canUndo,
  undoCount,
  onUndo,
  onOpenSettings,
  onChangeAudioSettings,
  onChangeVisualOptions,
  onChangeQualityPreference,
  onCallReinforcement,
  onTogglePositionTruck,
  onOpenTrainingCenter,
  onToggleMute,
  onTogglePause,
  onRestart,
  onToggleLogDrawer,
  onOpenCommandCenter,
  onInspectCurrentTile,
}) => {
  const [utilityMenuOpen, setUtilityMenuOpen] = useState(false);

  const victimStats = getVictimStats(state);
  const activeFires = countActiveFires(state);
  const activeEmbers = countActiveEmbers(state);
  const activeGas = countActiveGas(state);
  const integrityPct = Math.round((state.structuralIntegrity / state.maxStructuralIntegrity) * 100);
  const waterPct = getTruckWaterPct(state.waterSystem);
  const connectedHydrants = state.waterSystem.hydrants.filter((h) => h.connected);
  const supplyingHydrant = connectedHydrants.find((h) => h.supplyingTruck);
  const bombeirosSup = state.operations?.supports.bombeiros;
  const reinforcementEnRoute = bombeirosSup?.status === 'en_route';
  const reinforcementOnScene =
    Boolean(state.reinforcementCalled) || bombeirosSup?.status === 'on_scene';
  const canCallReinforcement =
    !reinforcementOnScene && !reinforcementEnRoute && !isTurnAnimating;
  const unreadRadioCount =
    state.operations?.radioMessages.filter((m) => m.unread).length ?? 0;
  const enRouteSupportCount = state.operations
    ? SUPPORT_RESOURCE_ORDER.filter((k) => state.operations?.supports[k]?.status === 'en_route').length
    : 0;

  const situationStatus =
    integrityPct <= 35 || activeFires >= 6 || state.neighborDamaged
      ? { label: 'Crítica', cls: 'text-red-300' }
      : activeFires === 0 && victimStats.rescued === victimStats.total
        ? { label: 'Controlada', cls: 'text-emerald-300' }
        : activeFires <= 2
          ? { label: 'Em contenção', cls: 'text-sky-300' }
          : { label: 'Ativa', cls: 'text-amber-300' };

  const qualityOptions: Array<{ id: GraphicsQualityPreference; label: string }> = [
    { id: 'auto', label: 'Auto' },
    { id: 'low', label: 'Baixa' },
    { id: 'medium', label: 'Média' },
    { id: 'high', label: 'Alta' },
  ];

  return (
    <header className="relative shrink-0 z-30 flex items-center justify-between gap-1.5 sm:gap-2 safe-pt pb-1.5 sm:py-2 safe-px sm:px-4 bg-[#0F151E]/98 border-b border-slate-800/90">
      {/* Zone 1: Occurrence Identity, Turn & Situation */}
      <div className="flex items-center gap-1 sm:gap-2 min-w-0 shrink">
        <span className="hidden md:inline font-display text-sm lg:text-base font-bold tracking-tight text-slate-100 whitespace-nowrap truncate max-w-[130px] lg:max-w-[170px] 2xl:max-w-[230px]">
          {state.mission.title}
        </span>
        <span aria-hidden="true" className="text-slate-700 hidden md:inline">·</span>
        <span
          data-testid="turn-counter"
          className="font-mono-tabular text-xs sm:text-sm font-bold text-amber-400 whitespace-nowrap shrink-0"
        >
          T{String(state.turn).padStart(2, '0')}
        </span>
        <span aria-hidden="true" className="text-slate-700 hidden 2xl:inline">·</span>
        <span className={`hidden 2xl:inline text-xs font-medium whitespace-nowrap ${situationStatus.cls}`}>
          {situationStatus.label}
        </span>
      </div>

      {/* Zone 2: Essential Operational Readouts (Icon + Tabular Value — crisp spacing from 360px to 1440px+) */}
      <div className="flex items-center gap-1 sm:gap-2 lg:gap-2.5 text-[11px] sm:text-xs lg:text-[13px] min-w-0 shrink overflow-hidden">
        <div
          className="flex items-center gap-0.5 sm:gap-1 whitespace-nowrap shrink-0"
          title={`Vítimas evacuadas para Zona Segura: ${victimStats.rescued} de ${victimStats.total}`}
        >
          <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          <span className="text-slate-400 hidden 2xl:inline">Vítimas</span>
          <span
            data-testid="victims-counter"
            className={`font-mono-tabular font-bold ${
              victimStats.rescued === victimStats.total ? 'text-emerald-400' : 'text-amber-200'
            }`}
          >
            {victimStats.rescued}/{victimStats.total}
          </span>
        </div>

        <span aria-hidden="true" className="text-slate-700 shrink-0">·</span>

        <div
          className="flex items-center gap-0.5 sm:gap-1 whitespace-nowrap shrink-0"
          title={`Focos ativos: ${activeFires}${activeEmbers > 0 ? ` · Brasas com risco de reignição: ${activeEmbers}` : ''}`}
        >
          <Flame
            className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${activeFires === 0 ? 'text-emerald-400' : 'text-orange-400'}`}
            aria-hidden="true"
          />
          <span className="text-slate-400 hidden 2xl:inline">Focos</span>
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
            <span aria-hidden="true" className="text-slate-700 hidden lg:inline shrink-0">·</span>
            <div
              className="hidden lg:flex items-center gap-1 whitespace-nowrap shrink-0"
              title="Risco ativo de vazamento de gás ou combustível"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="text-slate-400 hidden 2xl:inline">
                {state.mission.scenarioType === 'posto' ? 'Comb.' : 'Gás'}
              </span>
              <span
                data-testid="gas-counter"
                className={`font-mono-tabular font-bold ${
                  state.mission.scenarioType === 'posto' ? 'text-amber-300' : 'text-emerald-300'
                }`}
              >
                {activeGas}
              </span>
            </div>
          </>
        )}

        <span aria-hidden="true" className="text-slate-700 hidden sm:inline shrink-0">·</span>

        <div
          className="hidden sm:flex items-center gap-1 whitespace-nowrap shrink-0"
          title={`Integridade estrutural do cenário: ${integrityPct}%`}
        >
          <Building2
            className={`w-3.5 h-3.5 shrink-0 ${
              integrityPct <= 35 ? 'text-red-400' : integrityPct <= 65 ? 'text-amber-300' : 'text-slate-400'
            }`}
            aria-hidden="true"
          />
          <span className="text-slate-400 hidden 2xl:inline">Estrutura</span>
          <span
            data-testid="structure-counter"
            className={`font-mono-tabular font-bold ${
              integrityPct <= 35 ? 'text-red-400' : integrityPct <= 65 ? 'text-amber-300' : 'text-slate-100'
            }`}
          >
            {integrityPct}%
          </span>
        </div>

        <span aria-hidden="true" className="text-slate-700 shrink-0">·</span>

        <div
          className="flex items-center gap-0.5 sm:gap-1 whitespace-nowrap shrink-0"
          title={`Reservatório da Viatura ABT-04: ${state.waterSystem.truckWaterLiters}/${state.waterSystem.truckMaxWaterLiters} L (${waterPct}%) · Espuma LGE: ${state.waterSystem.foamLiters ?? 120}/${state.waterSystem.maxFoamLiters ?? 120} L · Bomba ${state.waterSystem.truckFlowRateLpm} L/min`}
        >
          <Droplets
            className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${
              state.waterSystem.truckWaterLiters === 0
                ? 'text-red-400'
                : waterPct <= 35
                  ? 'text-amber-300'
                  : 'text-sky-400'
            }`}
            aria-hidden="true"
          />
          <span className="text-slate-400 hidden 2xl:inline">ABT</span>
          <span
            data-testid="water-counter"
            className={`font-mono-tabular font-bold ${
              state.waterSystem.truckWaterLiters === 0
                ? 'text-red-400'
                : waterPct <= 35
                  ? 'text-amber-300'
                  : 'text-sky-300'
            }`}
          >
            {state.waterSystem.truckWaterLiters}L
          </span>
          {connectedHydrants.length > 0 && (
            <span
              data-testid="hydrant-status-indicator"
              className={`hidden 2xl:inline font-mono-tabular text-[11px] font-semibold ${
                supplyingHydrant ? 'text-emerald-300' : 'text-cyan-300'
              }`}
            >
              · {supplyingHydrant ? 'Adutora' : `Hidrante (${connectedHydrants.length})`}
            </span>
          )}
        </div>

        {state.wind && (
          <>
            <span aria-hidden="true" className="text-slate-700 shrink-0">·</span>
            <div
              data-testid="topbar-wind-indicator"
              className="flex items-center gap-0.5 sm:gap-1 whitespace-nowrap shrink-0"
              title={`Vento ${state.wind.label} (${state.wind.intensity === 'forte' ? 'Forte — favorece propagação rápida' : state.wind.intensity === 'moderado' ? 'Moderado — empurra fumaça e chamas' : 'Fraco'})`}
            >
              <ArrowUp
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 transition-transform duration-300 ${
                  state.wind.intensity === 'forte'
                    ? 'text-orange-400'
                    : state.wind.intensity === 'moderado'
                      ? 'text-cyan-300'
                      : 'text-slate-400'
                }`}
                style={{ transform: `rotate(${state.wind.angleDeg}deg)` }}
                aria-hidden="true"
              />
              <span className="font-mono-tabular font-bold text-slate-200">
                {state.wind.direction}
              </span>
              <span className="hidden md:inline font-mono-tabular text-[11px] text-slate-400">
                {state.wind.speedKmh}km/h
              </span>
            </div>
          </>
        )}

        {state.neighborDamaged && (
          <span className="hidden 2xl:inline font-mono-tabular text-xs font-bold text-orange-400 whitespace-nowrap shrink-0">
            · Vizinho atingido!
          </span>
        )}
      </div>

      {/* Zone 3: Tactical Controls (Compact 44px trio on mobile <md, full bar on tablet/desktop md:) */}
      <div className="flex items-center gap-1.5 sm:gap-1 shrink-0">
        {/* Undo Last Action [Ctrl+Z] */}
        <button
          type="button"
          tabIndex={-1}
          data-testid="undo-action-btn"
          disabled={!canUndo || isTurnAnimating}
          onClick={(e) => {
            e.currentTarget.blur();
            onUndo();
          }}
          aria-label="Desfazer última ação (Ctrl+Z)"
          title={
            canUndo
              ? `Desfazer última ação [Ctrl+Z] (${undoCount} no histórico do turno)`
              : 'Nenhuma ação para desfazer neste turno [Ctrl+Z]'
          }
          className={`hidden sm:flex h-9 px-2 rounded-md border text-xs font-semibold items-center gap-1.5 transition-colors whitespace-nowrap ${
            canUndo && !isTurnAnimating
              ? 'bg-[#17202C] border-slate-600 text-slate-100 hover:text-white hover:border-sky-400 cursor-pointer'
              : 'bg-[#121821] border-slate-800 text-slate-600 cursor-not-allowed'
          }`}
        >
          <Undo2 className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden 2xl:inline">Desfazer</span>
          {undoCount > 0 && (
            <span className="font-mono-tabular text-[11px] text-sky-300">{undoCount}</span>
          )}
        </button>

        {/* Top Bar Tactical Threat Overlay Toggle */}
        <button
          type="button"
          tabIndex={-1}
          data-testid="topbar-threats-btn"
          aria-pressed={visualOptions.showThreatOverlay}
          onClick={(e) => {
            e.currentTarget.blur();
            onChangeVisualOptions({
              ...visualOptions,
              showThreatOverlay: !visualOptions.showThreatOverlay,
            });
          }}
          aria-label={
            visualOptions.showThreatOverlay
              ? 'Ocultar camada de ameaças no mapa'
              : 'Mostrar camada de ameaças no mapa'
          }
          title="Alternar sobreposição tática de ameaças (fogo, radiação térmica, gás, elétrico e estrutura)"
          className={`hidden sm:flex h-9 px-2 rounded-md border text-xs font-semibold items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
            visualOptions.showThreatOverlay
              ? 'bg-orange-500/25 border-orange-400 text-orange-100'
              : 'bg-[#17202C] border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500'
          }`}
        >
          <AlertTriangle
            className={`w-3.5 h-3.5 shrink-0 ${
              visualOptions.showThreatOverlay ? 'text-orange-300' : 'text-slate-400'
            }`}
          />
          <span className="hidden xl:inline">Ameaças</span>
        </button>

        {/* Desktop & Tablet direct controls */}
        <button
          type="button"
          tabIndex={-1}
          data-testid="position-truck-btn"
          disabled={isTurnAnimating}
          onClick={(e) => {
            e.currentTarget.blur();
            onTogglePositionTruck();
          }}
          title="Posicionar Viatura ABT-04 na via [K] (0 PA)"
          className={`hidden md:flex h-9 px-2 rounded-md border text-xs font-semibold items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
            state.activeMode === 'truck_pos'
              ? 'bg-amber-500/25 border-amber-400 text-amber-200'
              : 'bg-[#17202C] border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500'
          }`}
        >
          <Truck className="w-3.5 h-3.5" />
          <span className="hidden 2xl:inline">ABT [K]</span>
        </button>

        {!reinforcementOnScene && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="reinforce-btn"
            disabled={isTurnAnimating}
            aria-disabled={!canCallReinforcement}
            onClick={(e) => {
              e.currentTarget.blur();
              onCallReinforcement();
            }}
            aria-label={
              reinforcementEnRoute
                ? `Reforço a caminho: chega em ${bombeirosSup?.etaTurnsRemaining ?? 1} turno(s)`
                : 'Solicitar reforço: despachar Sd. Lucas Nogueira para a Zona Segura'
            }
            title={
              reinforcementEnRoute
                ? `Reforço de Bombeiros a caminho — chegada em ${bombeirosSup?.etaTurnsRemaining ?? 1} turno(s)`
                : 'Solicitar 5º bombeiro de reforço (Sd. Lucas Nogueira) via rádio'
            }
            className={`hidden md:flex h-9 px-2 rounded-md border text-xs font-semibold items-center gap-1.5 transition-colors whitespace-nowrap ${
              reinforcementEnRoute
                ? 'bg-amber-500/15 border-amber-400/70 text-amber-200 cursor-pointer'
                : canCallReinforcement
                  ? 'bg-sky-600/25 border-sky-400/80 text-sky-200 hover:bg-sky-600/40 cursor-pointer'
                  : 'bg-[#141B24] border-slate-700/70 text-slate-400 cursor-pointer'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline font-mono-tabular">
              {reinforcementEnRoute
                ? `Reforço (${bombeirosSup?.etaTurnsRemaining ?? 1}T)`
                : 'Reforço'}
            </span>
          </button>
        )}

        {/* Command Center Primary Toggle (Always visible — 44x44px on mobile) */}
        <button
          type="button"
          tabIndex={-1}
          data-testid="topbar-command-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            setUtilityMenuOpen(false);
            onOpenCommandCenter();
          }}
          aria-label="Abrir Central de Comando e Ordens"
          title="Central de Comando: Guarnição, Prioridades, Ordens e Histórico"
          className={`relative flex h-11 min-w-[44px] md:h-9 md:min-w-[36px] px-2.5 md:px-2 rounded-md border text-xs font-semibold items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer active:scale-95 ${
            showLogDrawer
              ? 'bg-sky-500/25 border-sky-400 text-sky-100'
              : unreadRadioCount > 0 || enRouteSupportCount > 0
                ? 'bg-[#172334] border-amber-400/70 text-amber-100 md:bg-[#17202C] md:border-slate-700/80 md:text-slate-300'
                : 'bg-[#17202C] border-slate-700/80 text-slate-200 hover:text-white hover:border-slate-500'
          }`}
        >
          <Shield className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0 text-sky-400" />
          <span className="hidden lg:inline">Comando</span>
          {unreadRadioCount > 0 && (
            <span
              data-testid="mobile-command-unread-badge"
              className="md:hidden font-mono-tabular text-[10px] font-bold text-amber-300"
            >
              {unreadRadioCount}
            </span>
          )}
        </button>

        {/* Desktop & Tablet Radio / Training / Inspect / Mute / Restart */}
        <button
          type="button"
          tabIndex={-1}
          data-testid="topbar-radio-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleLogDrawer();
          }}
          aria-label="Abrir Rádio, Reconhecimento e Apoios"
          title="Rádio Operacional, Reconhecimento e Apoios Externos [L]"
          className={`hidden md:flex h-9 px-2 rounded-md border text-xs font-semibold items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
            showLogDrawer
              ? 'bg-sky-500/25 border-sky-400 text-sky-100'
              : unreadRadioCount > 0 || enRouteSupportCount > 0
                ? 'bg-[#172334] border-amber-400/70 text-amber-200 hover:border-amber-300'
                : 'bg-[#17202C] border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500'
          }`}
        >
          <Radio className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden xl:inline">Rádio</span>
          {unreadRadioCount > 0 && (
            <span
              data-testid="radio-unread-count"
              className="font-mono-tabular text-[11px] font-bold text-amber-300"
            >
              ({unreadRadioCount})
            </span>
          )}
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-testid="topbar-training-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenTrainingCenter();
          }}
          aria-label="Abrir Central de Treinamento"
          title="Central de Treinamento e Manual Operacional"
          className={`hidden lg:flex h-9 px-2 rounded-md border text-xs font-semibold items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
            tutorialActive
              ? 'bg-sky-500/20 border-sky-400/75 text-sky-200 hover:bg-sky-500/30'
              : 'bg-[#17202C] border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span className="hidden 2xl:inline">Manual</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onInspectCurrentTile();
          }}
          aria-label="Inspecionar setor do bombeiro"
          title="Inspecionar setor atual"
          className={`hidden lg:flex w-9 h-9 rounded-md border items-center justify-center transition-colors cursor-pointer ${
            state.inspectedTile
              ? 'bg-slate-700/80 border-slate-400 text-slate-100'
              : 'bg-[#17202C] border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500'
          }`}
        >
          <Info className="w-4 h-4" />
        </button>

        {/* Utility / Graphics Popover Trigger (Mobile "⋯" menu & Desktop quality/options menu) */}
        <button
          type="button"
          tabIndex={-1}
          data-testid="mobile-topbar-menu-btn"
          aria-expanded={utilityMenuOpen}
          onClick={(e) => {
            e.currentTarget.blur();
            setUtilityMenuOpen((v) => !v);
          }}
          aria-label="Mais opções operacionais e qualidade gráfica"
          title={`Opções e Qualidade Gráfica (${GRAPHICS_QUALITY_PRESETS[activeQualityTier].label})`}
          className={`w-11 h-11 md:w-9 md:h-9 rounded-md border flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
            utilityMenuOpen
              ? 'bg-sky-500/25 border-sky-400 text-sky-100'
              : 'bg-[#17202C] border-slate-700/80 text-slate-200 hover:text-white hover:border-slate-500'
          }`}
        >
          <MoreHorizontal className="w-5 h-5 md:hidden" />
          <SlidersHorizontal className="w-4 h-4 hidden md:block" />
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
          className="hidden lg:flex w-9 h-9 rounded-md bg-[#17202C] border border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500 items-center justify-center transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            setUtilityMenuOpen(false);
            onTogglePause();
          }}
          aria-label="Pausar jogo"
          title="Pausar [P]"
          className="w-11 h-11 md:w-9 md:h-9 rounded-md bg-[#17202C] border border-slate-700/80 text-slate-200 hover:text-white hover:border-slate-500 flex items-center justify-center transition-colors cursor-pointer active:scale-95"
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
          className="hidden lg:flex w-9 h-9 rounded-md bg-[#17202C] border border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500 items-center justify-center transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Tactical Overflow & Graphics Quality Menu Popover */}
      {utilityMenuOpen && (
        <div
          data-testid="topbar-utility-menu"
          className="absolute right-2 sm:right-4 top-full mt-1.5 z-50 w-[min(310px,calc(100vw-16px))] rounded-xl border border-slate-700/90 bg-[#101721]/98 p-3 shadow-2xl space-y-2.5 animate-panel-in"
          style={{ marginRight: 'var(--safe-right)' }}
        >
          {/* Occurrence Status Summary (crucial on narrow phones where title/structure are compact) */}
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800">
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-slate-100 truncate">
                {state.mission.title}
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
                <span className={situationStatus.cls}>{situationStatus.label}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">Estrutura {integrityPct}%</span>
                {activeGas > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-emerald-300">
                      {state.mission.scenarioType === 'posto' ? 'Comb.' : 'Gás'} {activeGas}
                    </span>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setUtilityMenuOpen(false)}
              aria-label="Fechar menu operacional"
              className="w-9 h-9 rounded-md hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile & Compact Tablet Quick Actions Grid (hidden on lg: where all buttons are directly in the bar) */}
          <div className="lg:hidden grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={isTurnAnimating}
              onClick={() => {
                setUtilityMenuOpen(false);
                onTogglePositionTruck();
              }}
              className={`min-h-[44px] px-2.5 py-2 rounded-md border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                state.activeMode === 'truck_pos'
                  ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                  : 'bg-[#17202C] border-slate-700/80 text-slate-200'
              }`}
            >
              <Truck className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">Mover ABT</span>
            </button>

            {!reinforcementOnScene && (
              <button
                type="button"
                disabled={isTurnAnimating}
                onClick={() => {
                  setUtilityMenuOpen(false);
                  onCallReinforcement();
                }}
                className="min-h-[44px] px-2.5 py-2 rounded-md border border-sky-400/75 bg-sky-500/15 text-sky-100 text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {reinforcementEnRoute
                    ? `Reforço (${bombeirosSup?.etaTurnsRemaining ?? 1}T)`
                    : 'Reforço'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setUtilityMenuOpen(false);
                onToggleLogDrawer();
              }}
              className="min-h-[44px] px-2.5 py-2 rounded-md border border-slate-700/80 bg-[#17202C] text-slate-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Radio className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">
                Rádio{unreadRadioCount > 0 ? ` (${unreadRadioCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUtilityMenuOpen(false);
                onInspectCurrentTile();
              }}
              className="min-h-[44px] px-2.5 py-2 rounded-md border border-slate-700/80 bg-[#17202C] text-slate-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Info className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="truncate">Inspecionar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUtilityMenuOpen(false);
                onOpenTrainingCenter();
              }}
              className="min-h-[44px] px-2.5 py-2 rounded-md border border-slate-700/80 bg-[#17202C] text-slate-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="truncate">Manual</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleMute()}
              className="min-h-[44px] px-2.5 py-2 rounded-md border border-slate-700/80 bg-[#17202C] text-slate-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span className="truncate">{muted ? 'Som Off' : 'Som On'}</span>
            </button>

            <button
              type="button"
              disabled={!canUndo || isTurnAnimating}
              onClick={() => {
                setUtilityMenuOpen(false);
                onUndo();
              }}
              className={`min-h-[44px] px-2.5 py-2 rounded-md border text-xs font-semibold flex items-center gap-2 ${
                canUndo && !isTurnAnimating
                  ? 'border-slate-700/80 bg-[#17202C] text-slate-200 cursor-pointer'
                  : 'border-slate-800 bg-[#121821] text-slate-500 cursor-not-allowed'
              }`}
            >
              <Undo2 className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="truncate">Desfazer{undoCount > 0 ? ` (${undoCount})` : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUtilityMenuOpen(false);
                onRestart();
              }}
              className="min-h-[44px] px-2.5 py-2 rounded-md border border-slate-700/80 bg-[#17202C] text-slate-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">Reiniciar</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="topbar-open-settings-btn"
            onClick={() => {
              setUtilityMenuOpen(false);
              onOpenSettings();
            }}
            className="w-full min-h-[40px] md:min-h-[34px] px-3 py-1.5 rounded-md border border-sky-500/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <span>Configurações Completas...</span>
          </button>

          {/* Adaptive Graphics Quality Selector */}
          <div className="pt-1 md:pt-0 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-200">Qualidade Gráfica 3D</span>
              <span className="font-mono-tabular text-sky-300">
                Ativa: {GRAPHICS_QUALITY_PRESETS[activeQualityTier].label}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1" role="group" aria-label="Qualidade gráfica 3D">
              {qualityOptions.map((opt) => {
                const selected = qualityPreference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`quality-opt-${opt.id}`}
                    aria-pressed={selected}
                    onClick={() => onChangeQualityPreference(opt.id)}
                    className={`min-h-[40px] md:min-h-[32px] px-1.5 rounded border text-xs md:text-[11px] font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                        : 'bg-[#17202C] border-slate-700/80 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3D Visual Accessibility & Threat Overlay Toggles */}
          <div className="pt-2 border-t border-slate-800 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-200">Visualização Tática 3D</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="menu-toggle-threats-btn"
                aria-pressed={visualOptions.showThreatOverlay}
                onClick={() =>
                  onChangeVisualOptions({
                    ...visualOptions,
                    showThreatOverlay: !visualOptions.showThreatOverlay,
                  })
                }
                className={`min-h-[38px] px-2 rounded border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  visualOptions.showThreatOverlay
                    ? 'bg-orange-500/25 border-orange-400 text-orange-100'
                    : 'bg-[#17202C] border-slate-700/80 text-slate-300 hover:text-white'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>Ameaças</span>
              </button>
              <button
                type="button"
                data-testid="menu-toggle-colorblind-btn"
                aria-pressed={visualOptions.colorblindMode}
                onClick={() =>
                  onChangeVisualOptions({
                    ...visualOptions,
                    colorblindMode: !visualOptions.colorblindMode,
                  })
                }
                className={`min-h-[38px] px-2 rounded border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  visualOptions.colorblindMode
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                    : 'bg-[#17202C] border-slate-700/80 text-slate-300 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Daltonismo</span>
              </button>
            </div>
          </div>

          {/* Audio Mixer (Master / SFX / Ambience / Radio) */}
          <div data-testid="audio-mixer-panel" className="pt-2 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-200">Mixer de Áudio</span>
              <button
                type="button"
                onClick={onToggleMute}
                className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                {muted ? 'Ativar Som' : 'Silenciar'}
              </button>
            </div>
            {(
              [
                { key: 'masterVolume', testKey: 'master', label: 'Geral' },
                { key: 'sfxVolume', testKey: 'sfx', label: 'Efeitos' },
                { key: 'ambienceVolume', testKey: 'ambience', label: 'Ambiente' },
                { key: 'radioVolume', testKey: 'radio', label: 'Rádio' },
              ] as const
            ).map(({ key, testKey, label }) => {
              const pct = Math.round(audioSettings[key] * 100);
              return (
                <label key={key} className="flex items-center gap-2 text-[11px] text-slate-300">
                  <span className="w-16 shrink-0">{label}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={pct}
                    data-testid={`audio-slider-${testKey}`}
                    aria-label={`Volume ${label}`}
                    onChange={(e) =>
                      onChangeAudioSettings({
                        ...audioSettings,
                        muted: false,
                        [key]: Number(e.target.value) / 100,
                      })
                    }
                    className="flex-1 accent-sky-400 cursor-pointer h-1.5"
                  />
                  <span className="w-8 text-right font-mono-tabular text-slate-400">{pct}%</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
};

/* =========================================================================
   2. LAYERED MAP OVERLAYS (TUTORIAL, ALERTS, CONTEXTUAL SIDE INSPECTOR)
   ========================================================================= */

export const TacticalOverlays: React.FC<{
  state: TacticalGameState;
  isTurnAnimating: boolean;
  showLogDrawer: boolean;
  opsTab: OpsDrawerTab;
  onChangeOpsTab: (tab: OpsDrawerTab) => void;
  tutorialProgress: TutorialProgress;
  tutorialGuidance: ContextualTutorialGuidance | null;
  onToggleLogDrawer: () => void;
  onCloseInspector: () => void;
  onDismissFieldAlert: () => void;
  onSelectFirefighter: (id: string) => void;
  onSelectMode: (mode: ActionMode) => void;
  onRefillTruck: () => void;
  onResupply: () => void;
  onSkipTutorial: () => void;
  onToggleTutorialMinimize: () => void;
  onOpenTrainingModule: (moduleId: string) => void;
  onRequestSupport: (kind: SupportResourceKind) => void;
  onSetPriorities: (priorities: OperationalPriorityId[]) => void;
  onIssueOrder: (params: {
    kind: OperationalOrderKind;
    scope: OrderScope;
    assigneeId?: string;
    targetPos?: GridPos;
    targetLabel?: string;
  }) => void;
  onUpdateOrder: (orderId: string, kind: OperationalOrderKind, targetPos?: GridPos) => void;
  onCancelOrder: (orderId: string) => void;
  onExecuteOrderStep: (orderId: string) => void;
  onExecuteOrdersBatch: () => void;
}> = ({
  state,
  isTurnAnimating,
  showLogDrawer,
  opsTab,
  onChangeOpsTab,
  tutorialProgress,
  tutorialGuidance,
  onToggleLogDrawer,
  onCloseInspector,
  onDismissFieldAlert,
  onSelectFirefighter,
  onSelectMode,
  onRefillTruck,
  onResupply,
  onSkipTutorial,
  onToggleTutorialMinimize,
  onOpenTrainingModule,
  onRequestSupport,
  onSetPriorities,
  onIssueOrder,
  onUpdateOrder,
  onCancelOrder,
  onExecuteOrderStep,
  onExecuteOrdersBatch,
}) => {
  const selectedFf = getSelectedFirefighter(state) ?? state.firefighters[0];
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
  const inspectedHydrant = state.inspectedTile
    ? getHydrantAt(state, state.inspectedTile)
    : undefined;
  const inspectedIsTruck = state.inspectedTile
    ? isTruckAnchorTile(state, state.inspectedTile)
    : false;
  const inspectedHoseLines = state.inspectedTile
    ? getHoseLinesCrossingTile(state, state.inspectedTile)
    : [];

  return (
    <div className="absolute inset-0 z-10 pointer-events-none p-2 sm:p-4 safe-inset-x flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2 sm:gap-3 flex-1 min-h-0">
        {/* Left Stack: Progressive Tutorial + Turn / Field Alerts (clears camera + floor/visual bars above) */}
        <div
          className={`flex flex-col gap-2 max-w-[calc(100vw-16px)] sm:max-w-sm pointer-events-auto ${
            state.mission.hasSecondFloor ? 'mt-[106px] sm:mt-11' : 'mt-24 sm:mt-11'
          } ${showLogDrawer ? 'hidden md:flex' : 'flex'}`}
        >
          {tutorialGuidance && (
            <TutorialOverlay
              progress={tutorialProgress}
              guidance={tutorialGuidance}
              onSkip={onSkipTutorial}
              onToggleMinimize={onToggleTutorialMinimize}
              onOpenTrainingModule={onOpenTrainingModule}
              onSelectMode={onSelectMode}
            />
          )}

          {isTurnAnimating && (
            <div className="bg-[#111822]/96 border border-amber-500/75 rounded-md px-3 py-2 text-xs sm:text-sm font-semibold text-amber-200 shadow-lg flex items-center gap-2 animate-panel-in">
              <Flame className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Evolução ambiental em andamento...</span>
            </div>
          )}

          {state.fieldAlert && (
            <div
              data-testid="field-alert-banner"
              className="bg-[#1B140E]/96 border border-amber-500/80 rounded-md px-3 py-2 text-xs text-amber-100 shadow-xl flex items-start gap-2 animate-panel-in"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1 leading-snug">
                <div className="font-display text-xs font-bold tracking-wide text-amber-300 mb-0.5">
                  Alerta de Campo
                </div>
                <p>{state.fieldAlert}</p>
              </div>
              <button
                type="button"
                onClick={onDismissFieldAlert}
                aria-label="Dispensar alerta de campo"
                className="w-10 h-10 md:w-7 md:h-7 -mr-1 -mt-1 rounded-md hover:bg-amber-900/50 flex items-center justify-center text-amber-300 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4 md:w-3.5 md:h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Right Stack (Tablet/Desktop) or Bottom Docked Sheet (Mobile <md): Contextual Inspector & Command Center */}
        {(inspectedTileObj || showLogDrawer) && (
          <div
            className={`${
              showLogDrawer
                ? 'absolute inset-x-0 bottom-0 md:static md:inset-auto md:ml-auto z-30 w-full md:w-[345px] lg:w-[368px]'
                : 'absolute inset-x-2 bottom-2 md:static md:inset-auto md:ml-auto z-20 w-auto md:w-[345px] lg:w-[368px]'
            } flex flex-col gap-2 pointer-events-auto md:max-h-[calc(100dvh-215px)] md:overflow-y-auto tactical-scroll`}
          >
          {inspectedTileObj && (
            <aside
              aria-label="Detalhes do local selecionado"
              data-testid="contextual-inspector-panel"
              className={`${
                showLogDrawer ? 'hidden md:block' : 'block'
              } bg-[#111822]/96 border border-slate-700/90 rounded-xl md:rounded-lg p-3 sm:p-3.5 text-xs text-slate-200 shadow-2xl max-h-[42dvh] md:max-h-none overflow-y-auto tactical-scroll animate-panel-in`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-slate-100 leading-tight truncate">
                    {inspectedRoom?.name ?? 'Setor'}
                  </h3>
                  <div className="font-mono-tabular text-[11px] text-slate-400">
                    Grade {String.fromCharCode(65 + inspectedTileObj.x)}
                    {inspectedTileObj.y + 1}
                    {inspectedTileObj.explored || inspectedTileObj.thermalRevealed
                      ? ` · ${COMBUSTIBLE_LABEL[inspectedTileObj.combustible]}`
                      : ''}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {state.inspectedTile && (() => {
                      const cert = getTileCertainty(state, state.inspectedTile);
                      const meta = CERTAINTY_META[cert];
                      return (
                        <span
                          data-testid="tile-certainty-badge"
                          className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      );
                    })()}
                    {(inspectedTileObj.explored || inspectedTileObj.thermalRevealed) && (() => {
                      const fc = classifyTileFire(inspectedTileObj);
                      if (!fc) return null;
                      const def = FIRE_CLASS_CATALOG[fc];
                      return (
                        <span
                          data-testid="tile-fire-class-badge"
                          title={def.tacticalHint}
                          className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded border ${def.badgeClass}`}
                        >
                          {def.label}
                        </span>
                      );
                    })()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseInspector}
                  aria-label="Fechar inspeção"
                  className="w-11 h-11 md:w-8 md:h-8 -mr-1 -mt-1 rounded-md hover:bg-slate-800 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4 md:w-3.5 md:h-3.5" />
                </button>
              </div>

              {!inspectedTileObj.explored && !inspectedTileObj.thermalRevealed ? (
                <p className="text-slate-400 leading-relaxed">
                  Área não investigada. Aproxime a guarnição ou use a Câmera Térmica [T].
                </p>
              ) : (
                <div className="space-y-1.5 border-t border-slate-800 pt-2">
                  {(() => {
                    const fc = classifyTileFire(inspectedTileObj);
                    if (!fc) return null;
                    const def = FIRE_CLASS_CATALOG[fc];
                    return (
                      <div className="text-[11px] leading-snug text-slate-300 bg-[#151E2A] border border-slate-700/80 rounded px-2 py-1.5">
                        <div className="font-semibold text-slate-100">
                          {def.label}
                        </div>
                        <div className="text-slate-300 mt-0.5">{def.description}</div>
                        <div className="text-slate-400 mt-0.5">{def.tacticalHint}</div>
                      </div>
                    );
                  })()}
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Incêndio</span>
                    <span
                      className={
                        inspectedTileObj.fire > 0
                          ? 'text-orange-300 font-semibold'
                          : inspectedTileObj.ember
                            ? 'text-amber-300 font-semibold'
                            : (inspectedTileObj.foamBlanketTurns ?? 0) > 0
                              ? 'text-teal-300 font-semibold'
                              : (inspectedTileObj.protectedTurns ?? 0) > 0 || (inspectedTileObj.cooledTurns ?? 0) > 0
                                ? 'text-cyan-300 font-semibold'
                                : 'text-slate-300'
                      }
                    >
                      {inspectedTileObj.fire > 0
                        ? `${FIRE_LABEL[inspectedTileObj.fire]}${(inspectedTileObj.cooledTurns ?? 0) > 0 ? ' · resfriando' : ''}`
                        : inspectedTileObj.ember
                          ? 'Brasa residual (risco de reignição)'
                          : (inspectedTileObj.foamBlanketTurns ?? 0) > 0
                            ? `Manta Espuma LGE (${inspectedTileObj.foamBlanketTurns}T)`
                            : (inspectedTileObj.protectedTurns ?? 0) > 0
                              ? `Contenção ativa (${inspectedTileObj.protectedTurns}T)`
                              : (inspectedTileObj.cooledTurns ?? 0) > 0
                                ? `Área resfriada e estabilizada (${inspectedTileObj.cooledTurns}T)`
                                : 'Sem chamas'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Fumaça</span>
                    <span className={inspectedTileObj.smoke >= 2 ? 'text-amber-300 font-semibold' : 'text-slate-300'}>
                      {SMOKE_LABEL[inspectedTileObj.smoke]}
                    </span>
                  </div>
                  {(inspectedTileObj.gas ?? 0) > 0 && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">
                        {inspectedTileObj.gasSourceKind === 'fuel' ? 'Combustível' : 'Gás'}
                      </span>
                      <span className="text-emerald-300 font-semibold">
                        {inspectedTileObj.gasSourceKind === 'fuel'
                          ? (inspectedTileObj.gas ?? 0) >= 2
                            ? 'Vazamento crítico (ignição!)'
                            : 'Derramamento / vapor'
                          : GAS_LABEL[inspectedTileObj.gas ?? 0]}
                      </span>
                    </div>
                  )}
                  {inspectedTileObj.electricalPanel && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Quadro Elétrico</span>
                      <span className={inspectedTileObj.electricalShutoff ? 'text-emerald-400' : 'text-yellow-300 font-semibold'}>
                        {inspectedTileObj.electricalShutoff ? 'Desligado' : 'Energizado'}
                      </span>
                    </div>
                  )}
                  {inspectedTileObj.gasValve && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">
                        {inspectedTileObj.gasSourceKind === 'fuel' ? 'Válvula' : 'Registro de Gás'}
                      </span>
                      <span className={inspectedTileObj.gasValveClosed ? 'text-emerald-400' : 'text-emerald-300 font-semibold'}>
                        {inspectedTileObj.gasValveClosed ? 'Fechado' : 'Aberto'}
                      </span>
                    </div>
                  )}

                  {/* Contextual hazard quick-actions */}
                  {((inspectedTileObj.electricalPanel && !inspectedTileObj.electricalShutoff) ||
                    (inspectedTileObj.gasValve && !inspectedTileObj.gasValveClosed) ||
                    inspectedTileObj.hazardFuel ||
                    inspectedTileObj.fire > 0 ||
                    inspectedTileObj.rubble) && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(inspectedTileObj.fire > 0 || inspectedTileObj.hazardFuel) &&
                        !inspectedTileObj.electrified && (
                          <button
                            type="button"
                            onClick={() => onSelectMode('foam')}
                            className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-teal-400/75 bg-teal-500/15 text-teal-200 hover:bg-teal-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                          >
                            Espuma LGE <span className="hidden md:inline">[Y]</span> · 1 PA
                          </button>
                        )}
                      {((inspectedTileObj.electricalPanel && !inspectedTileObj.electricalShutoff) ||
                        (inspectedTileObj.gasValve && !inspectedTileObj.gasValveClosed) ||
                        inspectedTileObj.hazardFuel) && (
                        <button
                          type="button"
                          onClick={() => onSelectMode('isolate')}
                          className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-emerald-500/70 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                        >
                          Isolar risco <span className="hidden md:inline">[J]</span> · 1 PA
                        </button>
                      )}
                      {inspectedTileObj.rubble && (
                        <button
                          type="button"
                          onClick={() => onSelectMode('breach')}
                          className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-orange-500/70 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                        >
                          Remover escombros <span className="hidden md:inline">[B]</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Contextual Victim Card */}
              {inspectedPoi && (
                <div
                  data-testid="victim-inspector-card"
                  className="mt-2.5 pt-2.5 border-t border-slate-800 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-amber-300 leading-tight">
                      {inspectedPoi.revealed
                        ? inspectedPoi.name
                        : inspectedPoi.thermalIdentified
                          ? 'Sinal térmico de vítima'
                          : 'Ponto suspeito (?)'}
                    </div>
                    {inspectedPoi.revealed &&
                      inspectedPoi.kind === 'victim' &&
                      inspectedPoi.triageEvaluated &&
                      inspectedPoi.triagePriority && (
                        <span
                          data-testid="victim-triage-badge"
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                            TRIAGE_BADGE_CLASS[inspectedPoi.triagePriority]
                          }`}
                        >
                          {TRIAGE_PRIORITY_SHORT[inspectedPoi.triagePriority]}
                        </span>
                      )}
                  </div>

                  {!inspectedPoi.revealed ? (
                    <div className="space-y-2">
                      <p className="text-slate-400 leading-snug">
                        Aproxime um bombeiro e investigue para confirmar se há vítima e avaliar seu estado.
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectMode('inspect')}
                        className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-amber-400/70 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                      >
                        Buscar <span className="hidden md:inline">[I]</span> · 1 PA
                      </button>
                    </div>
                  ) : inspectedPoi.kind === 'false_alarm' ? (
                    <p className="text-slate-400 leading-snug">{inspectedPoi.description}</p>
                  ) : (
                    (() => {
                      const clinical =
                        inspectedPoi.clinicalCondition ?? deriveVictimClinicalCondition(inspectedPoi);
                      const behavior = inspectedPoi.behaviorState
                        ? VICTIM_BEHAVIOR_LABEL[inspectedPoi.behaviorState]
                        : 'Observada';
                      const mobilityLabel = getVictimMobilityLabel(inspectedPoi);
                      const mobilityMode = getVictimMobilityMode(inspectedPoi);
                      const careNeeds = getVictimCareNeeds(inspectedPoi);
                      return (
                        <>
                          <div className="space-y-1 text-[11px]">
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400">Comportamento</span>
                              <span data-testid="victim-behavior-label" className="text-slate-100 font-medium text-right">
                                {behavior}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400">Condição aparente</span>
                              <span
                                data-testid="victim-clinical-label"
                                className={`font-semibold text-right ${CLINICAL_COLOR_CLASS[clinical]}`}
                              >
                                {VICTIM_CLINICAL_LABEL[clinical]}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400">Mobilidade</span>
                              <span className="text-slate-200 text-right leading-snug">{mobilityLabel}</span>
                            </div>
                          </div>

                          <div className="pt-1 border-t border-slate-800/80">
                            <div className="text-[10px] text-slate-400 mb-1">Necessidades observadas</div>
                            <ul className="space-y-0.5 text-[11px] text-slate-300">
                              {careNeeds.slice(0, 3).map((need, idx) => (
                                <li key={idx}>• {need}</li>
                              ))}
                            </ul>
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {mobilityMode === 'trapped' && (
                              <button
                                type="button"
                                onClick={() => onSelectMode('breach')}
                                className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-orange-500/70 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                              >
                                Desencarcerar <span className="hidden md:inline">[B]</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectMode('first_aid')}
                              className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-emerald-500/70 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                            >
                              {inspectedPoi.triageEvaluated ? 'APH' : 'Triagem / APH'} <span className="hidden md:inline">[F]</span>
                            </button>
                            {mobilityMode !== 'trapped' && (
                              <button
                                type="button"
                                onClick={() => onSelectMode('carry')}
                                className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-amber-500/70 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                              >
                                {mobilityMode === 'must_carry' ? 'Carregar' : 'Conduzir'} <span className="hidden md:inline">[C]</span>
                              </button>
                            )}
                          </div>
                        </>
                      );
                    })()
                  )}
                </div>
              )}

              {/* Contextual Hydrant Card */}
              {inspectedHydrant && (
                <div
                  data-testid="hydrant-inspector-card"
                  className="mt-2.5 pt-2.5 border-t border-slate-800 space-y-1.5"
                >
                  <div className="font-semibold text-cyan-300 flex items-center justify-between">
                    <span>{inspectedHydrant.name}</span>
                    <span className="font-mono-tabular text-[11px]">{inspectedHydrant.flowRateLpm} L/min</span>
                  </div>
                  <div className="text-slate-300">
                    Estado:{' '}
                    <span className={inspectedHydrant.connected ? 'text-emerald-300 font-semibold' : 'text-amber-300'}>
                      {inspectedHydrant.connected
                        ? inspectedHydrant.supplyingTruck
                          ? 'Conectado · Adutora na ABT'
                          : 'Conectado (fluxo contínuo)'
                        : 'Fechado'}
                    </span>
                  </div>
                  {inspectedHydrant.connected && (
                    <div className="font-mono-tabular text-[11px] text-slate-400">
                      Vazão restante: {getSourceRemainingFlow(state, 'hydrant', inspectedHydrant.id)}/
                      {inspectedHydrant.flowRateLpm} L/min
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectMode('hose_line')}
                      className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-cyan-400/75 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                    >
                      {inspectedHydrant.connected ? 'Acoplar mangueira' : 'Conectar hidrante'} <span className="hidden md:inline">[H]</span>
                    </button>
                    {inspectedHydrant.connected &&
                      canHydrantSupplyTruck(state, inspectedHydrant) &&
                      selectedFf &&
                      manhattan(selectedFf.pos, inspectedHydrant.pos) <= 1 && (
                        <button
                          type="button"
                          onClick={onRefillTruck}
                          className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-emerald-400/75 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                        >
                          Abastecer ABT · 1 PA
                        </button>
                      )}
                  </div>
                </div>
              )}

              {/* Contextual ABT Vehicle Card */}
              {inspectedIsTruck && (
                <div
                  data-testid="truck-inspector-card"
                  className="mt-2.5 pt-2.5 border-t border-slate-800 space-y-1.5"
                >
                  <div className="font-semibold text-sky-300 flex items-center justify-between">
                    <span>Viatura ABT-04 (Bomba)</span>
                    <span className="font-mono-tabular text-[11px]">{getTruckWaterPct(state.waterSystem)}%</span>
                  </div>
                  <div className="font-mono-tabular text-[11px] text-slate-300">
                    Reservatório: {state.waterSystem.truckWaterLiters}/{state.waterSystem.truckMaxWaterLiters} L
                  </div>
                  <div className="font-mono-tabular text-[11px] text-slate-400">
                    Vazão restante: {getSourceRemainingFlow(state, 'truck', TRUCK_SOURCE_ID)}/
                    {state.waterSystem.truckFlowRateLpm} L/min
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectMode('hose_line')}
                      className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-cyan-400/75 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                    >
                      Estender linha <span className="hidden md:inline">[H]</span>
                    </button>
                    {selectedFf && isResupplyTile(state, selectedFf.pos) && (
                      <button
                        type="button"
                        onClick={onResupply}
                        className="min-h-[42px] md:min-h-[30px] px-3 md:px-2.5 py-1.5 rounded-md md:rounded border border-emerald-400/75 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 text-xs md:text-[11px] font-semibold cursor-pointer"
                      >
                        Reabastecer <span className="hidden md:inline">[U]</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Hose Line Readout */}
              {inspectedHoseLines.length > 0 && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-800 space-y-1">
                  <div className="font-semibold text-amber-300">Linha de Mangueira</div>
                  {inspectedHoseLines.map((line) => {
                    const owner = state.firefighters.find((f) => f.id === line.firefighterId);
                    const len = getHoseLineLength(line);
                    const src = getSourceLabel(state, line.sourceKind, line.sourceId);
                    const statusLabel =
                      line.status === 'connected'
                        ? 'Pressurizada'
                        : line.status === 'no_water'
                          ? 'Sem água'
                          : line.status === 'damaged'
                            ? 'Danificada'
                            : 'Desconectada';
                    return (
                      <div key={line.id} className="text-[11px] text-slate-300 leading-snug">
                        <div>
                          <strong>{owner?.callsign ?? 'Bombeiro'}</strong> · {src} ·{' '}
                          <span className="font-mono-tabular">
                            {len}/{line.maxLength} cél.
                          </span>
                        </div>
                        <div className={line.status === 'connected' ? 'text-emerald-300' : 'text-red-300 font-medium'}>
                          {statusLabel}
                          {line.statusReason ? ` — ${line.statusReason}` : ''}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Contextual Firefighter Card */}
              {inspectedFf && (() => {
                const ffCond =
                  inspectedFf.operationalCondition ?? computeFirefighterOperationalCondition(inspectedFf);
                const ffScba = inspectedFf.equipment.find((e) => e.kind === 'scba');
                const ffScbaLevel = getScbaStatusLevel(inspectedFf);
                return (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-800 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100">
                        {inspectedFf.name} · Eq. {inspectedFf.squad === 'bravo' ? 'Bravo' : 'Alfa'}
                      </span>
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${FF_COND_BADGE_CLASS[ffCond]}`}>
                        {FF_CONDITION_LABEL[ffCond]}
                      </span>
                    </div>
                    <div className="text-slate-400">{inspectedFf.specialtyLabel}</div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Exposição</span>
                      <span className="text-slate-200 text-right">{getFirefighterExposureSummary(inspectedFf)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">EPR</span>
                      <span className="text-slate-200">
                        {ffScba && ffScba.active !== false
                          ? `Ativo · ${SCBA_STATUS_LABEL[ffScbaLevel]}`
                          : `Inativo · ${SCBA_STATUS_LABEL[ffScbaLevel]}`}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Ferimentos</span>
                      <span className="text-slate-200">{getFirefighterInjurySummary(inspectedFf)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Capacidade</span>
                      <span className="font-mono-tabular text-slate-100">
                        {inspectedFf.ap}/{inspectedFf.maxAp} PA
                      </span>
                    </div>
                  </div>
                );
              })()}
            </aside>
          )}

          {showLogDrawer && (
            <CommandCenterDrawer
              state={state}
              isTurnAnimating={isTurnAnimating}
              activeTab={opsTab}
              onChangeTab={onChangeOpsTab}
              onClose={onToggleLogDrawer}
              onSelectFirefighter={onSelectFirefighter}
              onRequestSupport={onRequestSupport}
              onSetPriorities={onSetPriorities}
              onIssueOrder={onIssueOrder}
              onUpdateOrder={onUpdateOrder}
              onCancelOrder={onCancelOrder}
              onExecuteOrderStep={onExecuteOrderStep}
              onExecuteOrdersBatch={onExecuteOrdersBatch}
            />
          )}
          </div>
        )}
      </div>

      {/* Discreet Map Legend (Wide Desktop only) */}
      <div className="hidden xl:flex items-center gap-3 text-[11px] text-slate-400/90 self-start bg-[#0C1118]/80 px-2.5 py-1 rounded border border-slate-800/75">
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
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" aria-hidden="true" />
          Hidrante/Linha
        </span>
      </div>
    </div>
  );
};

/* =========================================================================
   3. ADAPTIVE CONTEXTUAL BOTTOM COMMAND DOCK
   ========================================================================= */

export const TacticalBottomDock: React.FC<{
  state: TacticalGameState;
  isTurnAnimating: boolean;
  feedbackText: string;
  tutorialGuidance: ContextualTutorialGuidance | null;
  onSelectFirefighter: (id: string) => void;
  onSelectMode: (mode: ActionMode) => void;
  onNotifyDisabledAction: (reason: string) => void;
  onResupply: () => void;
  onRefillTruck: () => void;
  onQuickReconnectHose: () => void;
  onDisconnectHose: () => void;
  onToggleScba: () => void;
  onToggleSquad: () => void;
  onEndTurn: () => void;
}> = ({
  state,
  isTurnAnimating,
  feedbackText,
  tutorialGuidance,
  onSelectFirefighter,
  onSelectMode,
  onNotifyDisabledAction,
  onResupply,
  onRefillTruck,
  onQuickReconnectHose,
  onDisconnectHose,
  onToggleScba,
  onToggleSquad,
  onEndTurn,
}) => {
  const [showAllActions, setShowAllActions] = useState(false);
  const [hoveredAction, setHoveredAction] = useState<ActionAvailability | null>(null);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [mobileDockCollapsed, setMobileDockCollapsed] = useState(false);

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
  const scbaLevel = getScbaStatusLevel(selectedFf);
  const activeHoseLine = getFirefighterHoseLine(state, selectedFf.id);
  const hasHose = selectedFf.equipment.some((e) => e.kind === 'hose');
  const squadIsBravo = selectedFf.squad === 'bravo';
  const cond =
    selectedFf.operationalCondition ?? computeFirefighterOperationalCondition(selectedFf);
  const exposureText = getFirefighterExposureSummary(selectedFf);

  const canRefillTruckHere =
    selectedFf.status !== 'incapacitated' &&
    selectedFf.ap >= 1 &&
    state.waterSystem.hydrants.some(
      (h) =>
        h.operational &&
        h.connected &&
        canHydrantSupplyTruck(state, h) &&
        (manhattan(selectedFf.pos, h.pos) <= 1 || isResupplyTile(state, selectedFf.pos)) &&
        (!h.supplyingTruck ||
          state.waterSystem.truckWaterLiters < state.waterSystem.truckMaxWaterLiters),
    );

  const hoseLineLength = activeHoseLine ? getHoseLineLength(activeHoseLine) : 0;
  const hoseLineFlowCap = activeHoseLine
    ? getSourceFlowCapacity(state, activeHoseLine.sourceKind, activeHoseLine.sourceId)
    : 0;
  const hoseLineSourceShort = activeHoseLine
    ? activeHoseLine.sourceKind === 'truck'
      ? 'ABT'
      : 'Hidrante'
    : '';

  const evaluatedActions = useMemo(
    () => evaluateFirefighterActions(state, selectedFf),
    [state, selectedFf],
  );
  const situationalPrompts = useMemo(() => buildSituationalPrompts(state), [state]);
  const topPrompt: SituationalPrompt | null = situationalPrompts[0] ?? null;

  // Partition actions into Context-Prioritized Primary (shown directly) vs Secondary (in "Mais ações")
  const { primaryActions, secondaryActions } = useMemo(() => {
    const tutorialMode = tutorialGuidance?.recommendedMode;
    const primary: ActionAvailability[] = [];
    const secondary: ActionAvailability[] = [];

    for (const act of evaluatedActions) {
      const hasTacticalTarget = act.validTargetCount > 0 && act.category !== 'equipe';
      const mustShow =
        act.mode === 'move' ||
        act.mode === 'foam' ||
        act.mode === 'ladder' ||
        act.mode === state.activeMode ||
        act.mode === tutorialMode ||
        act.contextRelevant ||
        hasTacticalTarget;
      if (mustShow) {
        primary.push(act);
      } else {
        secondary.push(act);
      }
    }

    // Ensure at least 4 core actions show cleanly even at mission start
    while (primary.length < 4 && secondary.length > 0) {
      primary.push(secondary.shift()!);
    }

    return { primaryActions: primary, secondaryActions: secondary };
  }, [evaluatedActions, state.activeMode, tutorialGuidance?.recommendedMode]);

  const activeActionInfo =
    hoveredAction ?? evaluatedActions.find((a) => a.mode === state.activeMode) ?? null;

  const handleQuickPromptAction = (prompt: SituationalPrompt) => {
    if (prompt.quickAction === 'reconnect_hose') {
      onQuickReconnectHose();
      return;
    }
    if (prompt.recommendedMode) {
      onSelectMode(prompt.recommendedMode);
      return;
    }
    if (prompt.quickAction === 'toggle_scba') {
      onToggleScba();
    } else if (prompt.quickAction === 'resupply') {
      onResupply();
    } else if (prompt.quickAction === 'refill_truck') {
      onRefillTruck();
    } else if (prompt.quickAction === 'end_turn') {
      onEndTurn();
    } else if (prompt.quickAction === 'select_next_ff') {
      const next = state.firefighters.find(
        (f) => f.id !== selectedFf.id && f.status !== 'incapacitated' && f.ap > 0,
      ) ?? state.firefighters.find((f) => f.id !== selectedFf.id && f.status !== 'incapacitated');
      if (next) onSelectFirefighter(next.id);
    }
  };

  const renderActionButton = (btn: ActionAvailability) => {
    const active = state.activeMode === btn.mode && !btn.disabled;
    const isTutorialHighlighted = tutorialGuidance?.highlightTarget === `action-${btn.mode}`;
    const apAfter = Math.max(0, selectedFf.ap - btn.apCost);
    return (
      <button
        key={btn.mode}
        type="button"
        data-testid={`action-${btn.mode}`}
        aria-disabled={btn.disabled || isTurnAnimating}
        aria-pressed={active}
        onMouseEnter={() => setHoveredAction(btn)}
        onMouseLeave={() => setHoveredAction(null)}
        onFocus={() => setHoveredAction(btn)}
        onBlur={() => setHoveredAction(null)}
        onClick={() => {
          if (isTurnAnimating) return;
          if (btn.disabled) {
            onNotifyDisabledAction(btn.disabledReason ?? `${btn.label} indisponível neste momento.`);
            return;
          }
          onSelectMode(btn.mode);
        }}
        title={
          btn.disabled && btn.disabledReason
            ? `${btn.label} — Indisponível: ${btn.disabledReason}`
            : `${btn.label} [${btn.keyHint}] (${btn.costLabel}) — ${btn.shortDescription}`
        }
        className={`flex flex-col items-start justify-center px-3 md:px-2.5 py-1.5 rounded-lg md:rounded-md border min-h-[48px] md:min-h-[44px] whitespace-nowrap shrink-0 transition-colors active:scale-[0.98] ${
          isTutorialHighlighted ? 'tutorial-highlight-ring' : ''
        } ${
          btn.disabled || isTurnAnimating
            ? 'bg-[#121820] border-slate-800/80 text-slate-500 cursor-not-allowed opacity-75'
            : active
              ? `${ACTION_ACCENT_CLASS[btn.mode]} cursor-pointer`
              : 'bg-[#17202C] border-slate-700/85 text-slate-200 hover:border-slate-500 cursor-pointer'
        }`}
      >
        <span className="flex items-center gap-1.5 text-xs font-semibold leading-none">
          {renderActionIcon(btn.mode, 'w-4 h-4 md:w-3.5 md:h-3.5 shrink-0')}
          <span>{btn.label}</span>
          {!btn.disabled && btn.validTargetCount > 0 && btn.mode !== 'move' && (
            <span className="font-mono-tabular text-[10px] text-sky-300">({btn.validTargetCount})</span>
          )}
        </span>
        <span className="font-mono-tabular text-[10px] opacity-85 mt-1 leading-none">
          <span className="hidden md:inline">[{btn.keyHint}] · </span>
          {btn.costLabel}
          {!btn.disabled && active ? ` → ${apAfter}` : ''}
        </span>
      </button>
    );
  };

  const unitCount = state.firefighters.length;
  const visibleEquipment = selectedFf.equipment.filter((e) => e.kind !== 'scba');
  const squadHighlighted = tutorialGuidance?.highlightTarget === 'squad';
  const endTurnHighlighted = tutorialGuidance?.highlightTarget === 'end-turn-btn';
  const selectedFirstName = selectedFf.name.split(' ')[1] ?? selectedFf.name;

  return (
    <div
      data-testid="tactical-bottom-dock"
      data-mobile-collapsed={mobileDockCollapsed ? 'true' : 'false'}
      className="shrink-0 z-20 bg-[#0F151E] border-t border-slate-800/90 relative safe-pb safe-inset-x"
    >
      {/* Mobile Ultra-Compact Collapsed Bar (gives ~86% of screen height to the 3D battlefield!) */}
      {mobileDockCollapsed && (
        <div className="md:hidden px-2.5 py-1.5 flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="expand-mobile-dock-btn"
            onClick={() => setMobileDockCollapsed(false)}
            className="flex-1 min-w-0 min-h-[44px] px-2.5 rounded-lg bg-[#16202E] border border-slate-700/85 flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.99]"
            aria-label="Expandir controles da guarnição e ações"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: selectedFf.accentColor }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-100 truncate leading-tight">
                  {selectedFirstName} · {selectedFf.ap}/{selectedFf.maxAp} PA
                </div>
                <div className="text-[10px] text-sky-300 truncate leading-tight">
                  {activeActionInfo?.label ?? 'Mover'} · Toque para abrir controles
                </div>
              </div>
            </div>
            <ChevronUp className="w-4 h-4 text-slate-300 shrink-0" />
          </button>

          <button
            type="button"
            data-testid="mobile-collapsed-end-turn-btn"
            disabled={isTurnAnimating}
            onClick={onEndTurn}
            className={`min-h-[44px] px-3.5 rounded-lg font-display text-sm font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1 shrink-0 active:scale-95 ${
              endTurnHighlighted ? 'tutorial-highlight-ring' : ''
            } ${
              isTurnAnimating
                ? 'bg-slate-700 text-slate-400 cursor-wait'
                : totalRemainingAp === 0
                  ? 'bg-[#E5482E] text-white'
                  : 'bg-amber-600 text-slate-950'
            }`}
          >
            <span>{isTurnAnimating ? '...' : 'Turno'}</span>
            {!isTurnAnimating && (
              <span className="font-mono-tabular text-[11px] opacity-90">({totalRemainingAp})</span>
            )}
          </button>
        </div>
      )}

      {/* Full Responsive Dock (Always visible on md:, toggleable on mobile <md) */}
      <div className={mobileDockCollapsed ? 'hidden md:block' : 'block'}>
        {/* Expandable Secondary Actions Tray ("Mais ações") */}
        {showAllActions && secondaryActions.length > 0 && (
          <div
            data-testid="secondary-actions-tray"
            className="px-2.5 sm:px-5 py-2 bg-[#131B26] border-b border-slate-800 flex items-center gap-2 overflow-x-auto touch-scroll-x tactical-scroll animate-panel-in"
          >
            <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap mr-0.5">
              Outras ações:
            </span>
            {secondaryActions.map(renderActionButton)}
          </div>
        )}

        {/* Mobile Collapsible Firefighter Equipment & Vitals Drawer */}
        {mobileDetailsOpen && (
          <div className="md:hidden px-2.5 py-2 bg-[#131B26] border-b border-slate-800 space-y-2 text-xs animate-panel-in">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 truncate">
                <strong className="text-slate-100">{selectedFf.name}</strong>
                <span className="text-sky-300"> · {selectedFf.specialtyLabel}</span>
              </div>
              <span className={`px-1.5 py-0.5 rounded border text-[11px] font-semibold shrink-0 ${FF_COND_BADGE_CLASS[cond]}`}>
                {FF_CONDITION_LABEL[cond]}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
              {visibleEquipment.map((eq) => (
                <span key={eq.id} className="inline-flex items-center gap-1 text-slate-200">
                  {renderEquipmentIcon(eq)}
                  <span>
                    {eq.shortName}
                    {eq.charges !== undefined ? ` (${eq.charges})` : ''}
                  </span>
                </span>
              ))}
              {(hasHose || activeHoseLine) && (
                <span
                  data-testid="mobile-selected-hose-status"
                  className={`font-mono-tabular font-semibold ${
                    activeHoseLine?.status === 'connected' ? 'text-cyan-300' : 'text-amber-300'
                  }`}
                >
                  ·{' '}
                  {activeHoseLine
                    ? activeHoseLine.status === 'connected'
                      ? `${hoseLineSourceShort} ${hoseLineLength}/${activeHoseLine.maxLength}`
                      : activeHoseLine.status === 'no_water'
                        ? 'Sem água'
                        : 'Linha interrompida'
                    : 'Sem linha'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleSquad}
                className={`min-h-[42px] px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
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
                  className={`min-h-[42px] px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                    scba.active !== false
                      ? scbaLevel === 'esgotado' || scbaLevel === 'critico'
                        ? 'border-red-500/80 bg-red-500/15 text-red-300'
                        : 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-600 bg-slate-800 text-slate-400'
                  }`}
                >
                  EPR: {scba.active !== false ? SCBA_STATUS_LABEL[scbaLevel] : 'Desligado'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Row 1: Self-Teaching Situational Guidance + Firefighter Kit / Mobile Map-Focus Toggle */}
        <div className="px-2.5 sm:px-5 py-1 md:py-1.5 border-b border-slate-800/80 flex items-center justify-between gap-1.5 sm:gap-2.5 text-xs">
          {/* Left: Live Contextual Prompt OR Action Cost Preview / Feedback */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            {hoveredAction ? (
              <p data-testid="action-preview-bar" className="text-slate-200 truncate">
                <strong className="text-sky-300">
                  {hoveredAction.label} ({hoveredAction.costLabel})
                </strong>
                {' — '}
                {hoveredAction.disabled && hoveredAction.disabledReason ? (
                  <span className="text-amber-300">{hoveredAction.disabledReason}</span>
                ) : (
                  <span>
                    {hoveredAction.shortDescription} (Restarão{' '}
                    <span className="font-mono-tabular font-semibold text-amber-300">
                      {Math.max(0, selectedFf.ap - hoveredAction.apCost)} PA
                    </span>
                    )
                  </span>
                )}
              </p>
            ) : topPrompt && (topPrompt.severity === 'critical' || topPrompt.severity === 'warning' || topPrompt.severity === 'action') ? (
              <div
                data-testid="situational-prompt-bar"
                className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1"
              >
                {topPrompt.severity === 'critical' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                ) : topPrompt.severity === 'warning' ? (
                  <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                )}
                <p className="truncate text-slate-200 text-[11px] sm:text-xs">
                  <strong
                    className={
                      topPrompt.severity === 'critical'
                        ? 'text-red-300'
                        : topPrompt.severity === 'warning'
                          ? 'text-amber-300'
                          : 'text-sky-300'
                    }
                  >
                    {topPrompt.title}:
                  </strong>{' '}
                  <span className="text-slate-300">{topPrompt.detail}</span>
                </p>
                {topPrompt.actionLabel && (
                  <button
                    type="button"
                    data-testid="situational-quick-btn"
                    onClick={() => handleQuickPromptAction(topPrompt)}
                    className={`min-h-[34px] md:min-h-[26px] px-2.5 md:px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      topPrompt.severity === 'critical'
                        ? 'border-red-400/80 bg-red-500/20 text-red-100 hover:bg-red-500/30'
                        : topPrompt.severity === 'warning'
                          ? 'border-amber-400/80 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                          : 'border-sky-400/75 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
                    }`}
                  >
                    {topPrompt.actionLabel}
                  </button>
                )}
              </div>
            ) : (
              <p data-testid="feedback-banner" className="text-slate-300 text-[11px] sm:text-xs truncate">
                {feedbackText}
                {activeActionInfo && !activeActionInfo.disabled && activeActionInfo.mode !== 'move' && (
                  <span className="hidden lg:inline text-slate-400 ml-2">
                    · Custo: {activeActionInfo.costLabel}
                  </span>
                )}
              </p>
            )}
          </div>

          {/* Mobile Compact Controls: Firefighter Kit Toggle + Collapse Dock for Maximum Battlefield */}
          <div className="md:hidden flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="mobile-ff-details-btn"
              onClick={() => setMobileDetailsOpen((v) => !v)}
              aria-expanded={mobileDetailsOpen}
              aria-label={`Ver equipamento e EPR de ${selectedFf.name}`}
              className={`min-h-[40px] px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer ${
                mobileDetailsOpen
                  ? 'border-sky-400/80 bg-sky-500/20 text-sky-100'
                  : 'border-slate-700 bg-[#17202C] text-slate-200'
              }`}
            >
              <span>Kit</span>
              {mobileDetailsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              data-testid="toggle-mobile-dock-btn"
              onClick={() => {
                setMobileDetailsOpen(false);
                setShowAllActions(false);
                setMobileDockCollapsed(true);
              }}
              aria-label="Recolher painel inferior para ampliar o mapa"
              title="Ampliar mapa"
              className="min-h-[40px] min-w-[44px] px-2 rounded-md border border-slate-700 bg-[#17202C] text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {/* Desktop: Selected Firefighter Identity, Equipment & EPR */}
          <div className="hidden md:flex items-center gap-2 text-slate-400 whitespace-nowrap shrink-0">
            <span>
              <strong className="text-slate-100">{selectedFf.name}</strong>
              <span className="text-sky-300/90"> · {selectedFf.specialtyLabel}</span>
            </span>

            <span
              data-testid="selected-ff-condition"
              className={`px-1.5 py-0.5 rounded border text-[11px] font-semibold ${FF_COND_BADGE_CLASS[cond]}`}
            >
              {FF_CONDITION_LABEL[cond]}
            </span>

            {exposureText !== 'Sem exposição ativa' && (
              <span className="hidden xl:inline text-[11px] text-amber-300">{exposureText}</span>
            )}

            {/* Compact Equipment Loadout */}
            <div
              data-testid="selected-ff-equipment"
              className="hidden xl:flex items-center gap-2 pl-1.5 border-l border-slate-800 text-[11px] text-slate-300"
            >
              {visibleEquipment.slice(0, 3).map((eq) => (
                <span
                  key={eq.id}
                  title={eq.name}
                  className="inline-flex items-center gap-1"
                >
                  {renderEquipmentIcon(eq)}
                  <span>
                    {eq.shortName}
                    {eq.charges !== undefined ? `(${eq.charges})` : ''}
                  </span>
                </span>
              ))}
            </div>

            {(hasHose || activeHoseLine) && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  data-testid="selected-hose-status"
                  className={`font-mono-tabular font-semibold ${
                    activeHoseLine?.status === 'connected'
                      ? activeHoseLine.sourceKind === 'hydrant'
                        ? 'text-cyan-300'
                        : 'text-amber-300'
                      : activeHoseLine
                        ? 'text-red-400'
                        : 'text-amber-400/90'
                  }`}
                >
                  {activeHoseLine
                    ? activeHoseLine.status === 'connected'
                      ? `${hoseLineSourceShort} ${hoseLineLength}/${activeHoseLine.maxLength} · ${hoseLineFlowCap}L/m`
                      : activeHoseLine.status === 'no_water'
                        ? 'Sem água'
                        : 'Linha interrompida'
                    : 'Sem linha [H]'}
                </span>
              </>
            )}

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
                data-testid="selected-scba-btn"
                onClick={onToggleScba}
                title={`Proteção respiratória (EPR) — reserva ${SCBA_STATUS_LABEL[scbaLevel]}. Clique para alternar.`}
                className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                  tutorialGuidance?.highlightTarget === 'selected-scba-btn'
                    ? 'tutorial-highlight-ring'
                    : ''
                } ${
                  scba.active !== false
                    ? scbaLevel === 'esgotado' || scbaLevel === 'critico'
                      ? 'border-red-500/80 bg-red-500/15 text-red-300'
                      : scbaLevel === 'atencao'
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                        : 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-600 bg-slate-800 text-slate-400'
                }`}
              >
                EPR: {scba.active !== false ? SCBA_STATUS_LABEL[scbaLevel] : 'Off'}
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Squad Selector | Contextual Action Bar + Pinned Thumb End Turn */}
        <div className="px-2 sm:px-5 py-1.5 md:py-2 flex flex-col xl:flex-row xl:items-center gap-1.5 sm:gap-2">
          {/* Squad Roster Strip (Touch-safe horizontal grid/scroll on narrow phones) */}
          <div
            className={`shrink-0 rounded-md ${
              squadHighlighted ? 'tutorial-highlight-ring p-0.5' : ''
            } ${
              unitCount >= 5
                ? 'flex overflow-x-auto touch-scroll-x tactical-scroll gap-1.5 xl:max-w-[520px]'
                : 'grid grid-cols-4 gap-1.5 xl:w-[416px]'
            }`}
            role="group"
            aria-label="Guarnição de bombeiros"
          >
            {state.firefighters.map((ff) => {
              const isSelected = ff.id === selectedFf.id;
              const isDown = ff.status === 'incapacitated';
              const firstName = ff.name.split(' ')[1] ?? ff.name;
              const squadChar = ff.squad === 'bravo' ? 'B' : 'A';
              const ffCond = ff.operationalCondition ?? computeFirefighterOperationalCondition(ff);
              const turnBadge = getFirefighterTurnBadge(ff);
              const scbaShortMap: Record<ReturnType<typeof getScbaStatusLevel>, string> = {
                cheio: 'Cheio',
                adequado: 'Adeq',
                atencao: 'Baixo',
                critico: 'Crít',
                esgotado: 'Zero',
              };
              const scbaShort = scbaShortMap[getScbaStatusLevel(ff)];
              return (
                <button
                  key={ff.id}
                  type="button"
                  data-testid={`unit-${ff.id}`}
                  onClick={() => onSelectFirefighter(ff.id)}
                  aria-pressed={isSelected}
                  aria-label={`Selecionar ${ff.name}, ${ff.ap} de ${ff.maxAp} pontos de ação, condição ${FF_CONDITION_LABEL[ffCond]}`}
                  className={`text-left px-1.5 sm:px-2 py-1.5 rounded-lg md:rounded-md border transition-colors cursor-pointer min-h-[46px] md:min-h-[44px] ${
                    unitCount >= 5 ? 'min-w-[84px] shrink-0' : 'min-w-0'
                  } overflow-hidden active:scale-[0.98] ${
                    isSelected
                      ? 'bg-[#1C2838] border-sky-300/90 text-white'
                      : isDown
                        ? 'bg-red-950/50 border-red-700/70 text-red-200'
                        : turnBadge.kind === 'done'
                          ? 'bg-[#121821] border-slate-800/80 text-slate-400 hover:border-slate-600'
                          : 'bg-[#151D28] border-slate-800 text-slate-200 hover:border-slate-600'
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
                    <span className="font-mono-tabular text-[10px] sm:text-[11px] font-bold shrink-0 flex items-center gap-0.5">
                      {isDown ? (
                        <span className="text-red-300">KO</span>
                      ) : turnBadge.kind === 'done' ? (
                        <span className="text-slate-400 inline-flex items-center gap-0.5">
                          <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                          0<span className="hidden sm:inline">/{ff.maxAp}</span>
                        </span>
                      ) : (
                        <span className="text-slate-100">
                          {ff.ap}<span className="hidden sm:inline">/{ff.maxAp}</span>
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1 mt-1.5">
                    <div className="flex items-center gap-0.5 shrink-0" aria-hidden="true">
                      {Array.from({ length: Math.max(4, ff.maxAp) }).map((_, idx) => (
                        <span
                          key={idx}
                          className="w-1.5 h-1.5 rounded-[1px]"
                          style={{
                            backgroundColor:
                              idx < ff.ap ? ff.accentColor : 'rgba(148, 163, 184, 0.22)',
                          }}
                        />
                      ))}
                    </div>
                    <span className="font-mono-tabular text-[9px] sm:text-[10px] text-slate-400 whitespace-nowrap">
                      {ff.carryingId
                        ? 'CARG'
                        : ff.escortingVictimId
                          ? 'COND'
                          : turnBadge.kind === 'done'
                            ? 'Agiu'
                            : ffCond === 'ferido'
                              ? 'FER'
                              : ffCond === 'exposto'
                                ? 'EXP'
                                : ffCond === 'cansado'
                                  ? 'CAN'
                                  : unitCount >= 5
                                    ? scbaShort
                                    : `${squadChar}·${scbaShort}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Combined Actions Carousel + Pinned Right-Thumb End Turn CTA (Saves an entire row on mobile!) */}
          <div className="flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2">
            {/* Context-Adaptive Action Dock */}
            <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto touch-scroll-x tactical-scroll py-0.5">
              {canRefillTruckHere && (
                <button
                  type="button"
                  data-testid="refill-truck-btn"
                  disabled={isTurnAnimating}
                  onClick={onRefillTruck}
                  title="Puxar linha adutora do hidrante conectado para abastecer a Viatura ABT-04 (+600 L e reabastecimento contínuo)"
                  className="flex flex-col items-start justify-center px-3 md:px-2.5 py-1.5 rounded-lg md:rounded-md border border-cyan-400/85 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30 min-h-[48px] md:min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-1 text-xs font-semibold leading-none">
                    <Droplets className="w-4 h-4 md:w-3.5 md:h-3.5" />
                    <span>Abast. ABT</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] opacity-85 mt-1 leading-none">
                    Adutora · 1 PA
                  </span>
                </button>
              )}

              {primaryActions.map(renderActionButton)}

              {hasHose &&
                activeHoseLine &&
                activeHoseLine.status !== 'connected' &&
                selectedFf.status !== 'incapacitated' && (
                  <button
                    type="button"
                    data-testid="quick-reconnect-hose-btn"
                    disabled={isTurnAnimating}
                    onClick={onQuickReconnectHose}
                    title="Reconectar linha de mangueira imediatamente à ABT-04 ou hidrante ao alcance (1 PA)"
                    className="flex flex-col items-start justify-center px-3 md:px-2.5 py-1.5 rounded-lg md:rounded-md border border-cyan-400/90 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30 min-h-[48px] md:min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-1 text-xs font-semibold leading-none">
                      <Link2 className="w-4 h-4 md:w-3.5 md:h-3.5" />
                      <span>Reconectar</span>
                    </span>
                    <span className="font-mono-tabular text-[10px] opacity-85 mt-1 leading-none">
                      Rápido · 1 PA
                    </span>
                  </button>
                )}

              {activeHoseLine && (
                <button
                  type="button"
                  data-testid="disconnect-hose-btn"
                  disabled={isTurnAnimating}
                  onClick={onDisconnectHose}
                  title="Soltar linha de mangueira atual para avançar livremente (0 PA)"
                  className="flex flex-col items-start justify-center px-3 md:px-2.5 py-1.5 rounded-lg md:rounded-md border border-slate-600/80 bg-[#17202C] text-slate-300 hover:border-amber-400 hover:text-amber-200 min-h-[48px] md:min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-1 text-xs font-semibold leading-none">
                    <Unlink2 className="w-4 h-4 md:w-3.5 md:h-3.5" />
                    <span>Soltar Linha</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] opacity-75 mt-1 leading-none">
                    0 PA
                  </span>
                </button>
              )}

              {canResupplyHere && (
                <button
                  type="button"
                  data-testid="resupply-abt-btn"
                  disabled={isTurnAnimating}
                  onClick={onResupply}
                  className="flex flex-col items-start justify-center px-3 md:px-2.5 py-1.5 rounded-lg md:rounded-md border border-emerald-500/80 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 min-h-[48px] md:min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <span className="text-xs font-semibold leading-none">ABT Reabast.</span>
                  <span className="font-mono-tabular text-[10px] opacity-85 mt-1 leading-none">
                    <span className="hidden md:inline">[U] · </span>1 PA
                  </span>
                </button>
              )}

              {secondaryActions.length > 0 && (
                <button
                  type="button"
                  data-testid="toggle-all-actions-btn"
                  aria-expanded={showAllActions}
                  onClick={() => setShowAllActions((v) => !v)}
                  title="Mostrar ou recolher demais ações táticas disponíveis"
                  className={`flex flex-col items-start justify-center px-3 md:px-2.5 py-1.5 rounded-lg md:rounded-md border min-h-[48px] md:min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    showAllActions
                      ? 'border-sky-400/75 bg-sky-500/15 text-sky-100'
                      : 'border-slate-700/80 bg-[#141C27] text-slate-300 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-1 text-xs font-semibold leading-none">
                    <MoreHorizontal className="w-4 h-4 md:w-3.5 md:h-3.5" />
                    <span>{showAllActions ? 'Ocultar' : `Mais (+${secondaryActions.length})`}</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] opacity-75 mt-1 leading-none">
                    {showAllActions ? 'Recolher' : 'Todas ações'}
                  </span>
                </button>
              )}
            </div>

            {/* Primary End Turn CTA (Pinned right thumb anchor on mobile & desktop) */}
            <div className="shrink-0 flex items-center pl-1 border-l border-slate-800/80 md:border-l-0 md:pl-0">
              <button
                type="button"
                data-testid="end-turn-btn"
                disabled={isTurnAnimating}
                onClick={onEndTurn}
                className={`px-3 sm:px-4 py-1.5 min-h-[48px] md:min-h-[44px] rounded-lg md:rounded-md font-display text-sm sm:text-base lg:text-lg font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap flex flex-col sm:flex-row items-center justify-center sm:gap-2 leading-none active:scale-95 ${
                  endTurnHighlighted ? 'tutorial-highlight-ring' : ''
                } ${
                  isTurnAnimating
                    ? 'bg-slate-700 text-slate-400 cursor-wait'
                    : totalRemainingAp === 0
                      ? 'bg-[#E5482E] hover:bg-[#DC3A20] text-white'
                      : 'bg-amber-600 hover:bg-amber-500 text-slate-950'
                }`}
              >
                <span className="sm:hidden">{isTurnAnimating ? '...' : 'Próx. Turno'}</span>
                <span className="hidden sm:inline">
                  {isTurnAnimating ? 'Evoluindo...' : 'Encerrar Turno'}
                </span>
                {!isTurnAnimating && (
                  <span className="font-mono-tabular text-[10px] sm:text-xs opacity-90 mt-0.5 sm:mt-0">
                    ({totalRemainingAp} PA)
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
