import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Clock,
  Droplets,
  HelpCircle,
  MapPin,
  Package,
  PhoneCall,
  Radio,
  ShieldAlert,
  Truck,
  Users,
} from 'lucide-react';
import {
  CampaignState,
  getDispatchCandidateRoster,
  hasStationUpgrade,
  STATION_UPGRADE_CATALOG,
} from '../game/campaign';
import { createEquipmentForClass, FIREFIGHTER_CLASSES, FIREFIGHTER_CLASS_LIST } from '../game/classes';
import {
  buildInitialSupportsForMission,
  canAssignExtraEquipmentToMember,
  computeDispatchPrestigeCost,
  createDefaultPreparationPlan,
  EXTRA_FIREFIGHTER_PRESTIGE_COST,
  getAbtLockerInventory,
  getDispatchReportForMission,
  getRemainingAbtLocker,
  MAX_DISPATCH_CREW,
  PRE_SUPPORT_PRESTIGE_COST,
  SUPPORT_RESOURCE_CATALOG,
  SUPPORT_RESOURCE_ORDER,
  validatePreparationPlan,
} from '../game/operations';
import { FOAM_CONFIG } from '../game/tacticalDepth';
import {
  EquipmentKind,
  FirefighterClassId,
  MissionConfig,
  MissionPreparationPlan,
  SquadGroup,
  SupportResourceKind,
} from '../game/types';
import { WATER_CONFIG } from '../game/water';

interface DispatchPrepScreenProps {
  mission: MissionConfig;
  campaign: CampaignState;
  proceduralSeed?: number;
  onStartOperation: (plan: MissionPreparationPlan) => void;
  onBackToStation: () => void;
}

export const DispatchPrepScreen: React.FC<DispatchPrepScreenProps> = ({
  mission,
  campaign,
  proceduralSeed,
  onStartOperation,
  onBackToStation,
}) => {
  const [mobileTab, setMobileTab] = useState<'dispatch' | 'prep'>('dispatch');
  const [plan, setPlan] = useState<MissionPreparationPlan>(() => ({
    ...createDefaultPreparationPlan(mission, campaign),
    proceduralSeed,
  }));

  const candidateRoster = useMemo(() => getDispatchCandidateRoster(campaign), [campaign]);
  const ownsLockerPlus = hasStationUpgrade(campaign, 'abt_locker_plus');
  const hasLockerPlus = ownsLockerPlus || Boolean(plan.purchaseAbtLockerPlus);
  const lockerInventory = useMemo(() => getAbtLockerInventory(hasLockerPlus), [hasLockerPlus]);

  const dispatch = useMemo(() => getDispatchReportForMission(mission), [mission]);
  const scenarioSupports = useMemo(() => buildInitialSupportsForMission(mission), [mission]);
  const remainingLocker = useMemo(
    () => getRemainingAbtLocker(plan, hasLockerPlus),
    [plan, hasLockerPlus],
  );
  const costBreakdown = useMemo(
    () => computeDispatchPrestigeCost(plan, mission, campaign),
    [plan, mission, campaign],
  );
  const validation = useMemo(
    () => validatePreparationPlan(plan, mission, campaign),
    [plan, mission, campaign],
  );

  const abtWaterLiters =
    mission.truckWaterCapacityLiters ?? WATER_CONFIG.truckInitialWaterLiters;
  const foamCapacityLiters = hasLockerPlus
    ? FOAM_CONFIG.expandedTankLiters
    : FOAM_CONFIG.defaultTankLiters;
  const hydrantCount = mission.hydrants?.length ?? 0;

  const toggleRosterMember = (ffId: string) => {
    const member = candidateRoster.find((r) => r.id === ffId);
    setPlan((prev) => {
      const exists = prev.selectedRosterIds.includes(ffId);
      if (exists) {
        if (prev.selectedRosterIds.length <= 2) return prev;
        return {
          ...prev,
          selectedRosterIds: prev.selectedRosterIds.filter((id) => id !== ffId),
          extraEquipmentByFf: { ...prev.extraEquipmentByFf, [ffId]: null },
        };
      }
      if (prev.selectedRosterIds.length >= MAX_DISPATCH_CREW) return prev;
      return {
        ...prev,
        selectedRosterIds: [...prev.selectedRosterIds, ffId],
        classOverrides: {
          ...prev.classOverrides,
          [ffId]: prev.classOverrides[ffId] ?? member?.classId ?? 'combatente',
        },
        squadOverrides: {
          ...prev.squadOverrides,
          [ffId]: prev.squadOverrides[ffId] ?? member?.preferredSquad ?? 'alfa',
        },
        extraEquipmentByFf: {
          ...prev.extraEquipmentByFf,
          [ffId]: prev.extraEquipmentByFf[ffId] ?? null,
        },
      };
    });
  };

  const handleClassChange = (ffId: string, classId: FirefighterClassId) => {
    const member = candidateRoster.find((r) => r.id === ffId);
    setPlan((prev) => {
      const currentExtra = prev.extraEquipmentByFf[ffId];
      let nextExtra = currentExtra ?? null;
      if (nextExtra && member) {
        const check = canAssignExtraEquipmentToMember(
          classId,
          nextExtra,
          member.number,
          member.perks,
        );
        if (!check.ok) nextExtra = null;
      }
      return {
        ...prev,
        classOverrides: { ...prev.classOverrides, [ffId]: classId },
        extraEquipmentByFf: { ...prev.extraEquipmentByFf, [ffId]: nextExtra },
      };
    });
  };

  const handleSquadChange = (ffId: string, squad: SquadGroup) => {
    setPlan((prev) => ({
      ...prev,
      squadOverrides: { ...prev.squadOverrides, [ffId]: squad },
    }));
  };

  const handleExtraEquipmentChange = (ffId: string, kind: EquipmentKind | null) => {
    setPlan((prev) => ({
      ...prev,
      extraEquipmentByFf: { ...prev.extraEquipmentByFf, [ffId]: kind },
    }));
  };

  const togglePreSupport = (kind: SupportResourceKind) => {
    if (!scenarioSupports[kind]?.availableInScenario) return;
    setPlan((prev) => {
      const exists = prev.preRequestedSupports.includes(kind);
      return {
        ...prev,
        preRequestedSupports: exists
          ? prev.preRequestedSupports.filter((k) => k !== kind)
          : [...prev.preRequestedSupports, kind],
      };
    });
  };

  const togglePurchaseLockerPlus = () => {
    if (ownsLockerPlus) return;
    setPlan((prev) => ({
      ...prev,
      purchaseAbtLockerPlus: !prev.purchaseAbtLockerPlus,
    }));
  };

  return (
    <div
      data-testid="dispatch-prep-screen"
      className="fixed inset-0 z-20 bg-[#0B1016]/98 text-slate-100 flex flex-col overflow-hidden animate-panel-in"
    >
      {/* Top Command Header */}
      <header className="shrink-0 px-4 sm:px-6 lg:px-8 py-3 bg-[#111720] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            data-testid="dispatch-back-btn"
            onClick={onBackToStation}
            className="h-9 px-3 rounded-md bg-[#161F2B] hover:bg-[#1E2A3A] border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quartel</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-tabular">
              <span className="text-amber-400 font-semibold">{dispatch.occurrenceCode}</span>
              <span aria-hidden="true">·</span>
              <span>Chamado {dispatch.callTime}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline truncate">{dispatch.address}</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-100 leading-tight truncate">
              DESPACHO &amp; PREPARAÇÃO — {mission.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 font-mono-tabular mr-1">
            <span>
              {plan.selectedRosterIds.length}/{MAX_DISPATCH_CREW} militares
            </span>
            <span aria-hidden="true">·</span>
            <span>ABT {abtWaterLiters} L · LGE {foamCapacityLiters} L</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                !costBreakdown.affordable
                  ? 'text-red-400 font-bold'
                  : costBreakdown.totalCost > 0
                    ? 'text-amber-300 font-bold'
                    : 'text-emerald-300 font-semibold'
              }
            >
              {costBreakdown.totalCost > 0
                ? `-${costBreakdown.totalCost} prestígio`
                : 'Despacho padrão (0)'}
            </span>
          </div>
          <button
            type="button"
            data-testid="dispatch-start-op-btn"
            disabled={!validation.ok}
            onClick={() => onStartOperation({ ...plan, proceduralSeed })}
            className={`px-4 sm:px-5 py-2.5 rounded-md font-display text-base sm:text-lg font-bold tracking-wide flex items-center gap-2 transition-colors whitespace-nowrap min-h-[44px] ${
              validation.ok
                ? 'bg-[#E5482E] hover:bg-[#DC3A20] text-white cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <span>Iniciar Deslocamento</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Stage Switcher (< lg) */}
      <div className="lg:hidden shrink-0 px-4 py-2 bg-[#0F151E] border-b border-slate-800 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setMobileTab('dispatch')}
          className={`flex-1 py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            mobileTab === 'dispatch'
              ? 'bg-[#1B2635] text-white border border-sky-400/70'
              : 'bg-[#131A24] text-slate-400 border border-slate-800'
          }`}
        >
          1. Despacho 193
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('prep')}
          className={`flex-1 py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            mobileTab === 'prep'
              ? 'bg-[#1B2635] text-white border border-sky-400/70'
              : 'bg-[#131A24] text-slate-400 border border-slate-800'
          }`}
        >
          2. Preparar Guarnição ({plan.selectedRosterIds.length})
        </button>
      </div>

      {/* Main Split Operational Desk */}
      <main className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden tactical-scroll px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
        <div className="max-w-[1440px] mx-auto lg:h-full grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
          {/* LEFT COLUMN: 1. COMUNICAÇÃO DE DESPACHO (193) + APOIO ANTECIPADO */}
          <section
            aria-label="Comunicação de despacho 193"
            className={`lg:col-span-5 lg:h-full lg:overflow-y-auto tactical-scroll lg:pr-2 space-y-4 ${
              mobileTab === 'dispatch' ? 'block' : 'hidden lg:block'
            }`}
          >
            {/* Dispatch Card */}
            <div className="bg-[#111822] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-800/90 pb-3">
                <div>
                  <div className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Comunicação de Despacho · CO-193</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-100 mt-1">
                    {dispatch.occurrenceType}
                  </h2>
                </div>
                <div className="text-right font-mono-tabular text-xs text-slate-400 shrink-0">
                  <div className="flex items-center justify-end gap-1 text-slate-200 font-semibold">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>{dispatch.callTime}</span>
                  </div>
                  <div className="mt-0.5">{dispatch.occurrenceCode}</div>
                </div>
              </div>

              {/* Structured Metadata (Clean Unboxed Grid) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-500 mb-0.5 flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    <span>Endereço / Local</span>
                  </div>
                  <div className="text-slate-200 font-medium">{dispatch.address}</div>
                </div>
                <div>
                  <div className="text-slate-500 mb-0.5">Origem da Solicitação</div>
                  <div className="text-slate-200 font-medium">{dispatch.callerOrigin}</div>
                </div>
              </div>

              {/* Caller Statement */}
              <div className="bg-[#0D131C] border border-slate-800/90 rounded-md p-3.5">
                <div className="text-[11px] font-semibold text-slate-400 mb-1">
                  Relato do Solicitante (não verificado em campo)
                </div>
                <p
                  data-testid="dispatch-caller-statement"
                  className="text-sm text-slate-100 leading-relaxed"
                >
                  {dispatch.callerStatement}
                </p>
              </div>

              {/* Preliminary Victims Info */}
              <div className="bg-[#161C24] border border-amber-500/30 rounded-md p-3">
                <div className="text-[11px] font-semibold text-amber-300 mb-1 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>Informações Preliminares sobre Pessoas em Risco</span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {dispatch.preliminaryVictims}
                </p>
              </div>

              {/* Known Risks vs Unconfirmed Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="text-[11px] font-semibold text-orange-300 mb-1.5 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Riscos Inicialmente Conhecidos</span>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {dispatch.knownRisks.map((risk, idx) => (
                      <li key={idx} className="leading-snug">
                        • {risk}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-sky-300 mb-1.5 flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Ainda Não Confirmado</span>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-400">
                    {dispatch.unconfirmedInfo.map((item, idx) => (
                      <li key={idx} className="leading-snug">
                        • {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Dispatched Resources & Water Verification */}
              <div className="pt-3 border-t border-slate-800/90 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-sky-400" />
                    <span>Recursos já Acionados &amp; Abastecimento</span>
                  </span>
                  <span className="font-mono-tabular text-sky-300 font-semibold flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5" />
                    <span>
                      {abtWaterLiters} L · {WATER_CONFIG.truckFlowRateLpm} L/min
                    </span>
                  </span>
                </div>
                <div className="text-slate-400 leading-snug">
                  {dispatch.dispatchedResources.join(' · ')}
                  {hydrantCount > 0 && (
                    <span className="text-cyan-300">
                      {' '}
                      · {hydrantCount} ponto(s) de captação/hidrante no entorno
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Optional Early Support Dispatch via Radio */}
            <div className="bg-[#111822] border border-slate-800 rounded-lg p-4 space-y-3">
              <div>
                <div className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5" />
                  <span>Apoio Externo Antecipado (opcional)</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Acione apoios já no deslocamento para iniciar a contagem de chegada antes da evolução do incêndio. Você também poderá solicitá-los pelo rádio durante a operação.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUPPORT_RESOURCE_ORDER.map((kind) => {
                  const def = SUPPORT_RESOURCE_CATALOG[kind];
                  const stateSup = scenarioSupports[kind];
                  const selected = plan.preRequestedSupports.includes(kind);
                  const unavailable = !stateSup.availableInScenario;

                  return (
                    <button
                      key={kind}
                      type="button"
                      data-testid={`prep-support-${kind}`}
                      disabled={unavailable}
                      onClick={() => togglePreSupport(kind)}
                      className={`text-left p-2.5 rounded-md border transition-colors ${
                        unavailable
                          ? 'bg-[#0D131B] border-slate-800/70 text-slate-500 cursor-not-allowed opacity-65'
                          : selected
                            ? 'bg-sky-500/15 border-sky-400/80 text-slate-100 cursor-pointer'
                            : 'bg-[#141C27] border-slate-800 text-slate-200 hover:border-slate-600 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                        <span className="truncate">{def.shortName}</span>
                        <span className="font-mono-tabular text-[10px] text-sky-300 shrink-0">
                          {unavailable
                            ? 'Indisp.'
                            : selected
                              ? `Acionado · ${def.etaTurns}T (-${PRE_SUPPORT_PRESTIGE_COST})`
                              : `ETA ${def.etaTurns}T · -${PRE_SUPPORT_PRESTIGE_COST}`}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                        {unavailable ? stateSup.unavailableReason : def.operationalEffect}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN: 2. PREPARAÇÃO DA GUARNIÇÃO & INVENTÁRIO DA ABT-04 */}
          <section
            aria-label="Preparação da guarnição e equipamentos da ABT"
            className={`lg:col-span-7 lg:h-full lg:overflow-y-auto tactical-scroll lg:pr-1 space-y-4 ${
              mobileTab === 'prep' ? 'block' : 'hidden lg:block'
            }`}
          >
            {/* Live Prestige Cost Preview & Dispatch Budget */}
            <div
              data-testid="dispatch-prestige-cost"
              className={`rounded-lg border p-3.5 sm:p-4 space-y-2 ${
                costBreakdown.affordable
                  ? 'bg-[#111822] border-slate-800'
                  : 'bg-red-950/30 border-red-500/70'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Prévia de Custo em Prestígio</span>
                </div>
                <div className="flex items-center gap-2 font-mono-tabular text-xs">
                  <span className="text-slate-400">
                    Saldo: <strong className="text-slate-100">{costBreakdown.currentReputation}</strong>
                  </span>
                  <span aria-hidden="true" className="text-slate-700">·</span>
                  <span
                    data-testid="dispatch-cost-total"
                    className={
                      costBreakdown.totalCost > 0
                        ? 'text-amber-300 font-bold'
                        : 'text-emerald-300 font-semibold'
                    }
                  >
                    Custo: -{costBreakdown.totalCost}
                  </span>
                  <span aria-hidden="true" className="text-slate-700">·</span>
                  <span
                    data-testid="dispatch-cost-remaining"
                    className={
                      costBreakdown.affordable
                        ? 'text-sky-300 font-bold'
                        : 'text-red-400 font-bold'
                    }
                  >
                    Restante: {costBreakdown.remainingReputation}
                  </span>
                </div>
              </div>

              {costBreakdown.items.length > 0 ? (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300 font-mono-tabular pt-1 border-t border-slate-800/80">
                  {costBreakdown.items.map((item, idx) => (
                    <span key={idx}>
                      {item.label}: <strong className="text-amber-300">-{item.cost}</strong>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Guarnição titular (até 4 militares) sem custo extra. Escale reservas (+{EXTRA_FIREFIGHTER_PRESTIGE_COST} cada), apoios antecipados (+{PRE_SUPPORT_PRESTIGE_COST}) ou amplie o armário ABT+.
                </p>
              )}
            </div>

            {/* ABT-04 Physical Locker Reserve & abt_locker_plus Upgrade */}
            <div className="bg-[#111822] border border-slate-800 rounded-lg p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-amber-400" />
                  <span>Compartimentos da Viatura ABT-04 (Estoque Reserva)</span>
                </div>
                <div className="flex items-center gap-2">
                  {ownsLockerPlus ? (
                    <span
                      data-testid="dispatch-locker-plus-active"
                      className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>ABT+ Instalado (+1 estoque · 180 L LGE)</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-testid="dispatch-locker-plus-toggle"
                      aria-pressed={Boolean(plan.purchaseAbtLockerPlus)}
                      onClick={togglePurchaseLockerPlus}
                      className={`px-2.5 py-1 rounded border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        plan.purchaseAbtLockerPlus
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-[#17202C] border-slate-700 text-slate-300 hover:border-amber-400/70'
                      }`}
                    >
                      {plan.purchaseAbtLockerPlus
                        ? `ABT+ Selecionado (-${STATION_UPGRADE_CATALOG.abt_locker_plus.cost})`
                        : `Ativar Estoque Extra ABT+ (-${STATION_UPGRADE_CATALOG.abt_locker_plus.cost})`}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {lockerInventory.map((item) => {
                  const left = remainingLocker[item.kind];
                  return (
                    <div
                      key={item.kind}
                      data-testid={`abt-locker-${item.kind}`}
                      title={item.description}
                      className={`px-2.5 py-2 rounded-md border text-xs ${
                        left > 0
                          ? 'bg-[#141D28] border-slate-800 text-slate-200'
                          : 'bg-[#0E141C] border-slate-800/70 text-slate-500'
                      }`}
                    >
                      <div className="font-semibold truncate">{item.shortName}</div>
                      <div className="font-mono-tabular text-[11px] mt-0.5 text-amber-300">
                        {left}/{item.quantity} disp.
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Validation Errors & Operational Warnings */}
            {(validation.errors.length > 0 || validation.warnings.length > 0) && (
              <div
                data-testid="prep-validation-box"
                className={`rounded-lg border p-3 text-xs space-y-1 ${
                  validation.errors.length > 0
                    ? 'bg-red-950/35 border-red-500/60 text-red-200'
                    : 'bg-amber-950/25 border-amber-500/45 text-amber-200'
                }`}
              >
                {validation.errors.map((err, i) => (
                  <div key={`e_${i}`} className="flex items-start gap-1.5 font-semibold">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-400" />
                    <span>{err}</span>
                  </div>
                ))}
                {validation.warnings.map((warn, i) => (
                  <div key={`w_${i}`} className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                    <span>{warn}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Squad Member Preparation Cards (Up to 8 firefighters: 4 Titulares + 4 Reserva) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400 px-0.5">
                <span className="font-semibold text-slate-200">
                  Efetivo Disponível ({plan.selectedRosterIds.length}/{MAX_DISPATCH_CREW} escalados)
                </span>
                <span>4 titulares inclusos · reservas +15 prestígio cada</span>
              </div>
              {candidateRoster.map((member) => {
                const isReserve = member.number > 4;
                const isSelected = plan.selectedRosterIds.includes(member.id);
                const chosenClassId = plan.classOverrides[member.id] ?? member.classId;
                const chosenClass = FIREFIGHTER_CLASSES[chosenClassId];
                const chosenSquad = plan.squadOverrides[member.id] ?? member.preferredSquad;
                const chosenExtra = plan.extraEquipmentByFf[member.id] ?? null;
                const baseEquipment = createEquipmentForClass(
                  chosenClassId,
                  member.number,
                  member.perks,
                );
                const isInjured = member.injuryMissionsRemaining > 0;
                const canDeselect = plan.selectedRosterIds.length > 2;

                return (
                  <div
                    key={member.id}
                    data-testid={`prep-member-${member.id}`}
                    className={`rounded-lg border p-3.5 sm:p-4 transition-colors ${
                      member.kia
                        ? 'bg-[#0E131B] border-red-900/50 opacity-60'
                        : isSelected
                          ? 'bg-[#121A25] border-slate-700/90'
                          : 'bg-[#0E141D] border-slate-800/80 opacity-75'
                    }`}
                  >
                    {/* Top Row: Identity, Limitations, Squad & Embark Toggle */}
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-800/80">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: member.accentColor }}
                            aria-hidden="true"
                          />
                          <h3 className="font-display text-lg font-bold text-slate-100 leading-none">
                            {member.name}
                          </h3>
                          <span className="font-mono-tabular text-xs text-slate-400">
                            Nv. {member.level}
                          </span>
                          {isReserve && (
                            <span className="font-mono-tabular text-[10px] font-semibold text-amber-300">
                              · Reserva (+{EXTRA_FIREFIGHTER_PRESTIGE_COST})
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          {member.archetype}
                          {member.kia && (
                            <span className="text-red-400 font-semibold">
                              {' '}
                              · Indisponível (baixa em serviço)
                            </span>
                          )}
                          {!member.kia && isInjured && (
                            <span className="text-amber-300 font-semibold">
                              {' '}
                              · Ferido (-1 PA e 70% vigor nesta ocorrência)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isSelected && !member.kia && (
                          <div
                            className="flex items-center rounded-md border border-slate-700/80 bg-[#0D131C] p-0.5 text-[11px]"
                            role="group"
                            aria-label={`Equipe de ${member.name}`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSquadChange(member.id, 'alfa')}
                              className={`px-2 py-1 rounded font-semibold cursor-pointer transition-colors ${
                                chosenSquad === 'alfa'
                                  ? 'bg-sky-500/25 text-sky-200'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              Alfa
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSquadChange(member.id, 'bravo')}
                              className={`px-2 py-1 rounded font-semibold cursor-pointer transition-colors ${
                                chosenSquad === 'bravo'
                                  ? 'bg-amber-500/25 text-amber-200'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              Bravo
                            </button>
                          </div>
                        )}

                        {!member.kia && (
                          <button
                            type="button"
                            data-testid={`prep-toggle-${member.id}`}
                            disabled={isSelected && !canDeselect}
                            onClick={() => toggleRosterMember(member.id)}
                            className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                              isSelected
                                ? canDeselect
                                  ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 cursor-pointer'
                                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300/80 cursor-not-allowed'
                                : 'border-slate-700 bg-[#161F2B] text-slate-300 hover:border-slate-500 cursor-pointer'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                            <span>{isSelected ? 'Escalado' : 'Escalar'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Class Selector & Extra Equipment from ABT */}
                    {isSelected && !member.kia && (
                      <div className="pt-3 grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                        {/* Specialization Selector */}
                        <div className="sm:col-span-7 space-y-1.5">
                          <label
                            htmlFor={`class-select-${member.id}`}
                            className="block text-[11px] font-semibold text-slate-400"
                          >
                            Classe Operacional
                          </label>
                          <select
                            id={`class-select-${member.id}`}
                            data-testid={`prep-class-${member.id}`}
                            value={chosenClassId}
                            onChange={(e) =>
                              handleClassChange(member.id, e.target.value as FirefighterClassId)
                            }
                            className="w-full px-2.5 py-2 rounded-md bg-[#0D131C] border border-slate-700 text-slate-100 text-xs font-semibold focus:outline-none focus:border-sky-400 cursor-pointer"
                          >
                            {FIREFIGHTER_CLASS_LIST.map((cls) => (
                              <option key={cls.id} value={cls.id}>
                                {cls.name} — {cls.loadoutLabel}
                              </option>
                            ))}
                          </select>
                          <div className="text-[11px] text-slate-400 leading-snug">
                            Kit padrão:{' '}
                            <span className="text-slate-200">
                              {baseEquipment
                                .map((e) =>
                                  e.charges !== undefined
                                    ? `${e.shortName} (${e.charges})`
                                    : e.shortName,
                                )
                                .join(' · ')}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 leading-snug">
                            {chosenClass.description}
                          </div>
                        </div>

                        {/* Extra Equipment from ABT Locker */}
                        <div className="sm:col-span-5 space-y-1.5">
                          <label
                            htmlFor={`extra-eq-${member.id}`}
                            className="block text-[11px] font-semibold text-slate-400"
                          >
                            Equipamento Extra (ABT-04)
                          </label>
                          <select
                            id={`extra-eq-${member.id}`}
                            data-testid={`prep-extra-${member.id}`}
                            value={chosenExtra ?? ''}
                            onChange={(e) =>
                              handleExtraEquipmentChange(
                                member.id,
                                e.target.value ? (e.target.value as EquipmentKind) : null,
                              )
                            }
                            className="w-full px-2.5 py-2 rounded-md bg-[#0D131C] border border-slate-700 text-slate-100 text-xs font-medium focus:outline-none focus:border-amber-400 cursor-pointer"
                          >
                            <option value="">Nenhum item extra</option>
                            {lockerInventory.map((item) => {
                              const isCurrent = chosenExtra === item.kind;
                              const stockLeft = remainingLocker[item.kind] + (isCurrent ? 1 : 0);
                              const compat = canAssignExtraEquipmentToMember(
                                chosenClassId,
                                item.kind,
                                member.number,
                                member.perks,
                              );
                              const disabled = stockLeft <= 0 || !compat.ok;
                              return (
                                <option
                                  key={item.kind}
                                  value={item.kind}
                                  disabled={disabled}
                                >
                                  {item.shortName} ({stockLeft} disp.)
                                  {!compat.ok ? ' — já possui' : ''}
                                </option>
                              );
                            })}
                          </select>
                          <p className="text-[11px] text-slate-400 leading-snug">
                            {chosenExtra
                              ? lockerInventory.find((i) => i.kind === chosenExtra)?.description
                              : 'Retire um item reserva da ABT para cobrir lacunas da equipe.'}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
