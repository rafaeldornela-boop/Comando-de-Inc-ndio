import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Check,
  Flame,
  GraduationCap,
  Hammer,
  HeartPulse,
  Lock,
  Map,
  Package,
  RadioTower,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  Shuffle,
  Sparkles,
  UserPlus,
  Users,
  Radiation,
} from 'lucide-react';
import {
  CampaignState,
  hasStationUpgrade,
  STATION_UPGRADE_CATALOG,
  StationUpgradeId,
} from '../game/campaign';
import {
  canUnlockSkill,
  FIREFIGHTER_CLASS_LIST,
  FIREFIGHTER_CLASSES,
  getClassSkillTree,
  getGeneralSkills,
  SKILL_CATALOG,
} from '../game/classes';
import { MISSIONS } from '../game/missions';
import { CommandGrade, FirefighterClassId, FirefighterPerkId, ScenarioType } from '../game/types';
import imgResidencia from '../assets/images/mission_residencia_almeida_1796935555919.jpg';
import imgPadaria from '../assets/images/mission_padaria_central_1796935556700.jpg';
import imgDeposito from '../assets/images/mission_deposito_vertice_1796935557898.jpg';
import imgCondominio from '../assets/images/mission_condominio_acacias_1796935559084.jpg';
import imgPosto from '../assets/images/mission_posto_horizonte_1796935560002.jpg';
import imgSitio from '../assets/images/mission_sitio_boa_vista_1796935560761.jpg';

const MISSION_ILLUSTRATIONS: Record<string, string> = {
  residencia_almeida: imgResidencia,
  padaria_central: imgPadaria,
  deposito_vertice: imgDeposito,
  condominio_acacias: imgCondominio,
  posto_horizonte: imgPosto,
  sitio_boa_vista: imgSitio,
  sobrado_aurora: imgResidencia,
};

const SCENARIO_TYPE_LABELS: Record<ScenarioType, string> = {
  residencia: 'Residencial',
  comercial: 'Comercial',
  industrial: 'Industrial',
  apartamento: 'Edifício Residencial',
  posto: 'Posto de Combustíveis',
  rural: 'Incêndio Rural',
  galpao: 'Galpão',
  gas: 'Vazamento de Gás',
  sobrado: 'Sobrado 2 Pavimentos',
};

interface StationScreenProps {
  campaign: CampaignState;
  activeMissionId: string;
  proceduralVariantEnabled: boolean;
  proceduralSeed: number;
  onDispatchMission: (missionId: string) => void;
  onOpenCityDuty: () => void;
  onToggleProceduralVariant: () => void;
  onRerollProceduralSeed: () => void;
  onPurchaseUpgrade: (upgradeId: StationUpgradeId) => void;
  onToggleHardcore: () => void;
  onTreat: (ffId: string) => void;
  onTrain: (ffId: string) => void;
  onChangeClass: (ffId: string, classId: FirefighterClassId) => void;
  onUnlockPerk: (ffId: string, perkId: FirefighterPerkId) => void;
  onRecruitKia: (ffId: string) => void;
  onOpenTrainingCenter: () => void;
  onResetCampaign: () => void;
  onReturnTitle: () => void;
}

const GRADE_STYLE: Record<CommandGrade, string> = {
  S: 'border-amber-400/80 bg-amber-500/15 text-amber-300',
  A: 'border-emerald-400/80 bg-emerald-500/15 text-emerald-300',
  B: 'border-sky-400/80 bg-sky-500/15 text-sky-300',
  C: 'border-orange-400/80 bg-orange-500/15 text-orange-300',
  F: 'border-red-500/80 bg-red-500/15 text-red-300',
};

const DIFFICULTY_STYLE: Record<string, string> = {
  Moderada: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
  Alta: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
  Crítica: 'text-red-300 border-red-500/40 bg-red-500/10',
};

function renderClassIcon(classId: FirefighterClassId, className = 'w-4 h-4') {
  switch (classId) {
    case 'combatente':
      return <Flame className={className} />;
    case 'busca_salvamento':
      return <RadioTower className={className} />;
    case 'salvamento_tecnico':
      return <Hammer className={className} />;
    case 'aph':
      return <HeartPulse className={className} />;
    case 'produtos_perigosos':
      return <Radiation className={className} />;
  }
}

export const StationScreen: React.FC<StationScreenProps> = ({
  campaign,
  activeMissionId,
  proceduralVariantEnabled,
  proceduralSeed,
  onDispatchMission,
  onOpenCityDuty,
  onToggleProceduralVariant,
  onRerollProceduralSeed,
  onPurchaseUpgrade,
  onToggleHardcore,
  onTreat,
  onTrain,
  onChangeClass,
  onUnlockPerk,
  onRecruitKia,
  onOpenTrainingCenter,
  onResetCampaign,
  onReturnTitle,
}) => {
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    () => campaign.roster[0]?.id ?? 'ff_1',
  );
  const lockerPlusInstalled = hasStationUpgrade(campaign, 'abt_locker_plus');
  const lockerPlusDef = STATION_UPGRADE_CATALOG.abt_locker_plus;

  const hasUnfilledKia = campaign.roster.some((m) => m.kia);
  const selectedMember =
    campaign.roster.find((m) => m.id === selectedMemberId) ?? campaign.roster[0];
  const selectedClassDef = FIREFIGHTER_CLASSES[selectedMember.classId];
  const classSkillTree = getClassSkillTree(selectedMember.classId);
  const generalSkills = getGeneralSkills();

  const canAffordClassSwitch =
    !campaign.trainingUsedThisCycle || campaign.reputation >= 15;

  return (
    <div
      data-testid="station-screen"
      className="fixed inset-0 z-20 bg-[#0B1016]/96 text-slate-100 flex flex-col overflow-hidden"
    >
      {/* Top Command Header */}
      <header className="shrink-0 px-4 sm:px-6 lg:px-8 py-3 bg-[#111720] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-[#E5482E]/15 border border-[#E5482E]/60 flex items-center justify-center text-[#F87171]">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-none text-slate-100">
              ESTAÇÃO 01 · QUARTEL DE COMANDO
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Central de despacho, especialização por classes e árvores de evolução da guarnição
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 text-xs">
          <div className="px-3 py-1.5 rounded bg-[#161F2B] border border-slate-700/80 flex items-center gap-2">
            <span className="text-slate-400">Turno de Serviço</span>
            <span className="font-mono-tabular font-bold text-slate-100">
              Dia {String(campaign.day).padStart(2, '0')}
            </span>
          </div>

          <div className="px-3 py-1.5 rounded bg-[#161F2B] border border-slate-700/80 flex items-center gap-2">
            <Award className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-slate-400">Prestígio</span>
            <span
              data-testid="campaign-reputation"
              className="font-mono-tabular font-bold text-amber-300"
            >
              {campaign.reputation}
            </span>
          </div>

          <button
            type="button"
            data-testid="hardcore-toggle"
            onClick={onToggleHardcore}
            aria-pressed={campaign.hardcoreMode}
            className={`px-3 py-1.5 rounded border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              campaign.hardcoreMode
                ? 'bg-red-950/70 border-red-500/80 text-red-200'
                : 'bg-[#161F2B] border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Modo Rigoroso: {campaign.hardcoreMode ? 'Ativo' : 'Padrão'}</span>
          </button>

          <button
            type="button"
            data-testid="open-city-duty-btn"
            onClick={onOpenCityDuty}
            className="px-3 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/75 text-amber-200 font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          >
            <Map className="w-3.5 h-3.5" />
            <span>Mapa de Plantão</span>
          </button>

          <button
            type="button"
            data-testid="station-training-btn"
            onClick={onOpenTrainingCenter}
            className="px-3 py-1.5 rounded bg-[#162130] hover:bg-[#1E2E42] border border-sky-500/50 text-sky-200 font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Central de Treinamento</span>
          </button>

          <button
            type="button"
            data-testid="station-reset-campaign-btn"
            onClick={onResetCampaign}
            title="Restaurar guarnição e classes iniciais padrão (Sgt. Marcos como Combatente)"
            className="px-2.5 py-1.5 rounded bg-[#161F2B] hover:bg-[#1E2A3A] border border-slate-700 text-slate-300 hover:text-white font-medium transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar Padrão</span>
          </button>

          <button
            type="button"
            onClick={onReturnTitle}
            className="px-3 py-1.5 rounded bg-[#1A2330] hover:bg-[#232F40] border border-slate-700 text-slate-300 hover:text-white font-medium transition-colors cursor-pointer"
          >
            Tela Inicial
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden tactical-scroll px-4 sm:px-6 lg:px-8 py-5">
        <div className="max-w-[1440px] mx-auto lg:h-full grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Quadro de Ocorrências (Despacho) */}
          <section
            className="lg:col-span-5 lg:h-full lg:overflow-y-auto tactical-scroll lg:pr-2 flex flex-col gap-4"
            aria-label="Quadro de ocorrências"
          >
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-2 shrink-0">
              <div>
                <h2 className="font-display text-xl font-bold tracking-wide text-slate-100 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[#E5482E]" />
                  <span>QUADRO DE OCORRÊNCIAS ATIVAS</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cada chamado possui cenário 3D próprio, riscos operacionais e fontes de água específicas.
                </p>
              </div>
              <span
                data-testid="mission-progress-count"
                className="font-mono-tabular text-xs text-slate-300 shrink-0"
              >
                {Object.keys(campaign.completedMissions).filter((id) =>
                  MISSIONS.some((m) => m.config.id === id),
                ).length}
                /{MISSIONS.length} concluídas
              </span>
            </div>

            {/* Procedural Shift Variation & City Duty Quick Controls */}
            <div
              data-testid="procedural-variation-bar"
              className="rounded-lg border border-slate-800 bg-[#111822] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                  <Shuffle className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Variação Procedural de Plantão</span>
                  {proceduralVariantEnabled && (
                    <span className="font-mono-tabular text-[11px] text-amber-300">
                      · VAR-{String(proceduralSeed % 10000).padStart(4, '0')}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Varia focos secundários, bolsões de fumaça e regime de vento a cada despacho.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {proceduralVariantEnabled && (
                  <button
                    type="button"
                    data-testid="procedural-seed-reroll"
                    onClick={onRerollProceduralSeed}
                    title="Sortear nova variação procedural"
                    className="h-8 px-2 rounded border border-slate-700 bg-[#17202C] hover:border-slate-500 text-slate-300 hover:text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Nova</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="procedural-variation-toggle"
                  aria-pressed={proceduralVariantEnabled}
                  onClick={onToggleProceduralVariant}
                  className={`h-8 px-3 rounded border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    proceduralVariantEnabled
                      ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                      : 'bg-[#17202C] border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {proceduralVariantEnabled ? 'Ativa' : 'Desativada'}
                </button>
              </div>
            </div>

            {hasUnfilledKia && (
              <div className="px-3.5 py-2.5 rounded-md bg-red-950/60 border border-red-600/70 text-xs text-red-200 flex items-center gap-2 shrink-0">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                <span>
                  Há baixa definitiva na guarnição. Recrute um substituto no painel ao lado antes de despachar a viatura.
                </span>
              </div>
            )}

            <div className="flex flex-col gap-3.5 pb-4">
              {MISSIONS.map((blueprint) => {
                const { config } = blueprint;
                const hist = campaign.completedMissions[config.id];
                const isSelected = config.id === activeMissionId;
                const victimCount = blueprint.createPois().filter((p) => p.kind === 'victim').length;
                const hydrantCount = config.hydrants?.length ?? 0;
                const bannerImg = MISSION_ILLUSTRATIONS[config.id];
                const scenarioLabel = SCENARIO_TYPE_LABELS[config.scenarioType] ?? config.scenarioType;

                return (
                  <article
                    key={config.id}
                    data-testid={`mission-card-${config.id}`}
                    className={`rounded-lg border overflow-hidden transition-colors ${
                      isSelected
                        ? 'bg-[#141D29] border-slate-500/90'
                        : 'bg-[#111822] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {/* Scenario Visual Banner */}
                    <div className="relative h-28 w-full bg-[#0D131C] overflow-hidden border-b border-slate-800/80">
                      {bannerImg && (
                        <img
                          src={bannerImg}
                          alt={`Cenário ${config.title}`}
                          className="w-full h-full object-cover object-center opacity-85"
                        />
                      )}
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-[#111822] via-[#111822]/45 to-black/35"
                        aria-hidden="true"
                      />

                      <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-tabular text-[11px] font-extrabold px-2 py-0.5 rounded bg-[#0B1016]/85 border border-amber-500/50 text-amber-300">
                            {config.occurrenceCode ?? 'OC'}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#0B1016]/80 border border-slate-700/80 text-slate-200">
                            {scenarioLabel}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {config.difficulty && (
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded border backdrop-blur-none bg-[#0B1016]/85 ${
                                DIFFICULTY_STYLE[config.difficulty] ?? 'border-slate-700 text-slate-300'
                              }`}
                            >
                              {config.difficulty}
                            </span>
                          )}
                          {hist ? (
                            <span
                              className={`font-mono-tabular text-[11px] font-extrabold px-2 py-0.5 rounded border bg-[#0B1016]/90 ${GRADE_STYLE[hist.bestGrade]}`}
                            >
                              Nota {hist.bestGrade} · {hist.bestScore}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#0B1016]/80 border border-slate-700/80 text-slate-400">
                              Pendente
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="absolute bottom-2 left-3 right-3">
                        <h3 className="font-display text-2xl font-extrabold tracking-tight text-slate-50 leading-none drop-shadow">
                          {config.title}
                        </h3>
                        <p className="text-xs text-slate-300 mt-0.5 truncate">{config.subtitle}</p>
                      </div>
                    </div>

                    <div className="p-3.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tabular text-slate-400 mb-2">
                        <span>{victimCount} vítimas estimadas</span>
                        <span>·</span>
                        <span>
                          {hydrantCount} {hydrantCount === 1 ? 'fonte hídrica' : 'fontes hídricas'}
                        </span>
                        <span>·</span>
                        <span className={config.hasNeighborExposure ? 'text-amber-300/90' : 'text-slate-400'}>
                          {config.hasNeighborExposure ? 'Entorno exposto' : 'Perímetro isolado'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed mb-2.5">
                        {config.briefing}
                      </p>

                      {config.knownRisks && config.knownRisks.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2.5">
                          {config.knownRisks.map((risk) => (
                            <span
                              key={risk}
                              className="text-[11px] px-2 py-0.5 rounded bg-[#192331] border border-slate-700/80 text-slate-300"
                            >
                              {risk}
                            </span>
                          ))}
                        </div>
                      )}

                      {config.uncertaintyHint && (
                        <div className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-700/40 rounded px-2.5 py-1.5 mb-3 flex items-start gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                          <span>{config.uncertaintyHint}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                        <span className="text-[11px] text-slate-400">
                          {hist
                            ? `Concluída (${hist.runs} ${hist.runs === 1 ? 'operação' : 'operações'})`
                            : 'Chamado aguardando despacho'}
                        </span>
                        <button
                          type="button"
                          data-testid={`dispatch-${config.id}`}
                          disabled={hasUnfilledKia}
                          onClick={() => onDispatchMission(config.id)}
                          className={`px-4 py-1.5 rounded-md font-display text-base font-bold tracking-wide transition-colors whitespace-nowrap ${
                            hasUnfilledKia
                              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              : 'bg-[#E5482E] hover:bg-[#DC3A20] text-white cursor-pointer'
                          }`}
                        >
                          Despachar Guarnição
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* RIGHT: Guarnição + Classe & Árvore de Habilidades + Diário */}
          <section
            className="lg:col-span-7 lg:h-full lg:overflow-y-auto tactical-scroll lg:pr-1 flex flex-col gap-4 pb-4"
            aria-label="Guarnição da estação"
          >
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-2">
              <div>
                <h2 className="font-display text-xl font-bold tracking-wide text-slate-100 flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-400" />
                  <span>GUARNIÇÃO DA ESTAÇÃO 01</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Selecione um bombeiro para definir sua classe operacional e evoluir sua árvore de habilidades.
                </p>
              </div>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                {campaign.trainingUsedThisCycle ? 'Treino usado hoje' : '1 treino disponível'}
              </span>
            </div>

            {campaign.humanMetrics && (
              <div
                data-testid="station-human-metrics"
                className="grid grid-cols-2 sm:grid-cols-5 gap-2 px-3 py-2 rounded-lg bg-[#101722] border border-slate-800 text-[11px]"
              >
                <div>
                  <div className="text-slate-400">Vítimas Salvas</div>
                  <div className="font-mono-tabular font-bold text-emerald-300">
                    {campaign.humanMetrics.victimsRescued}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Estabilizadas</div>
                  <div className="font-mono-tabular font-bold text-sky-300">
                    {campaign.humanMetrics.victimsStabilized}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Encaminhadas</div>
                  <div className="font-mono-tabular font-bold text-cyan-300">
                    {campaign.humanMetrics.victimsReferredForCare}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Vítimas Perdidas</div>
                  <div
                    className={`font-mono-tabular font-bold ${
                      campaign.humanMetrics.victimsLost > 0 ? 'text-red-400' : 'text-slate-200'
                    }`}
                  >
                    {campaign.humanMetrics.victimsLost}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Em Tratamento</div>
                  <div
                    className={`font-mono-tabular font-bold ${
                      campaign.roster.some((m) => m.injuryMissionsRemaining > 0 && !m.kia)
                        ? 'text-amber-300'
                        : 'text-slate-200'
                    }`}
                  >
                    {campaign.roster.filter((m) => m.injuryMissionsRemaining > 0 && !m.kia).length}
                  </div>
                </div>
              </div>
            )}

            {/* 2x2 Selectable Roster Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {campaign.roster.map((member) => {
                const xpTarget = member.level * 100;
                const xpPct = Math.min(100, Math.round((member.xp / xpTarget) * 100));
                const isSelected = member.id === selectedMember.id;
                const classDef = FIREFIGHTER_CLASSES[member.classId];

                return (
                  <div
                    key={member.id}
                    data-testid={`roster-${member.id}`}
                    onClick={() => setSelectedMemberId(member.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedMemberId(member.id);
                      }
                    }}
                    className={`rounded-lg border p-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#162131] border-sky-400/90 ring-1 ring-sky-400/35'
                        : member.kia
                          ? 'bg-red-950/30 border-red-800/70 hover:border-red-600'
                          : member.injuryMissionsRemaining > 0
                            ? 'bg-[#171B22] border-amber-700/60 hover:border-amber-500/80'
                            : 'bg-[#121923] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span
                          className="w-2 h-8 rounded-xs shrink-0 mt-0.5"
                          style={{ backgroundColor: member.kia ? '#EF4444' : classDef.accentColor }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="font-display text-base font-bold text-slate-100 leading-tight truncate">
                              {member.name}
                            </h3>
                            <span className="font-mono-tabular text-[11px] font-semibold text-sky-300">
                              Nv.{member.level}
                            </span>
                          </div>
                          <div className="text-[11px] text-amber-300/90 font-medium flex items-center gap-1 mt-0.5">
                            {renderClassIcon(member.classId, 'w-3 h-3 shrink-0')}
                            <span className="truncate">{classDef.name}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 flex flex-col items-end gap-0.5">
                        {member.kia ? (
                          <span className="text-[10px] font-bold text-red-400">BAIXA</span>
                        ) : member.injuryMissionsRemaining > 0 ? (
                          <span className="text-[10px] font-bold text-amber-300">
                            Ferido ({member.injuryMissionsRemaining}m)
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-emerald-400">Apto</span>
                        )}
                        {!member.kia && member.skillPoints > 0 && (
                          <span className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-amber-200">
                            {member.skillPoints} pt(s)
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Compact XP Progress */}
                    {!member.kia && (
                      <div className="mt-2">
                        <div className="flex items-center justify-between text-[10px] font-mono-tabular text-slate-400 mb-1">
                          <span data-testid={`xp-${member.id}`}>
                            XP {member.xp}/{xpTarget}
                          </span>
                          <span>
                            {member.missionsCompleted}m · {member.victimsRescued} resg. · {member.perks.length} hab.
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-sky-400 transition-all"
                            style={{ width: `${xpPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Quick Station Buttons */}
                    <div
                      className="mt-2.5 pt-2 border-t border-slate-800/70 flex flex-wrap items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {member.kia ? (
                        <button
                          type="button"
                          onClick={() => onRecruitKia(member.id)}
                          className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Recrutar substituto</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            data-testid={`train-${member.id}`}
                            disabled={campaign.trainingUsedThisCycle}
                            onClick={() => onTrain(member.id)}
                            className={`px-2 py-1 rounded border text-[11px] font-semibold transition-colors ${
                              campaign.trainingUsedThisCycle
                                ? 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'
                                : 'bg-[#192433] hover:bg-[#223145] border-slate-600 text-slate-100 cursor-pointer'
                            }`}
                          >
                            Treinar (+50 XP)
                          </button>

                          {member.injuryMissionsRemaining > 0 && (
                            <button
                              type="button"
                              disabled={campaign.reputation < 20}
                              onClick={() => onTreat(member.id)}
                              className={`px-2 py-1 rounded border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                                campaign.reputation < 20
                                  ? 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'
                                  : 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-500/70 text-emerald-200 cursor-pointer'
                              }`}
                            >
                              <HeartPulse className="w-3 h-3" />
                              <span>Tratar (-20)</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selected Firefighter Class Picker & Skill Tree Panel */}
            {selectedMember && !selectedMember.kia && (
              <div
                data-testid="progression-panel"
                className="rounded-lg border border-slate-700/90 bg-[#111824] p-4 flex flex-col gap-4"
              >
                {/* Firefighter Identity Header */}
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-xs"
                        style={{ backgroundColor: selectedClassDef.accentColor }}
                        aria-hidden="true"
                      />
                      <h3 className="font-display text-lg font-bold text-slate-100 leading-none">
                        {selectedMember.name} · {selectedClassDef.name}
                      </h3>
                      <span className="font-mono-tabular text-xs font-semibold text-sky-300">
                        Nv.{selectedMember.level}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{selectedMember.bio}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="px-2.5 py-1 rounded bg-[#182334] border border-slate-700 text-xs flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span className="text-slate-300">Pontos:</span>
                      <span
                        data-testid="selected-skill-points"
                        className="font-mono-tabular font-bold text-amber-300"
                      >
                        {selectedMember.skillPoints}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 5-Class Selector */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h4 className="font-display text-sm font-bold tracking-wide text-slate-200 uppercase">
                      Especialização de Classe (5 Funções Operacionais)
                    </h4>
                    <span className="text-[11px] text-slate-400">
                      {campaign.trainingUsedThisCycle
                        ? 'Trocar classe custa 15 prestígio (mantém XP e habilidades)'
                        : 'Trocar classe usa o treino do dia (mantém XP e habilidades)'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    {FIREFIGHTER_CLASS_LIST.map((cls) => {
                      const isActive = selectedMember.classId === cls.id;
                      const disabled = !isActive && !canAffordClassSwitch;

                      return (
                        <button
                          key={cls.id}
                          type="button"
                          data-testid={`class-btn-${cls.id}`}
                          disabled={disabled}
                          onClick={() => !isActive && onChangeClass(selectedMember.id, cls.id)}
                          aria-pressed={isActive}
                          className={`text-left p-2 rounded-md border transition-colors flex flex-col gap-1 ${
                            isActive
                              ? 'bg-[#19283B] border-sky-400 text-white'
                              : disabled
                                ? 'bg-[#0F151F] border-slate-800/80 text-slate-600 cursor-not-allowed'
                                : 'bg-[#151D2B] border-slate-700/80 text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span style={{ color: isActive ? cls.accentColor : undefined }}>
                              {renderClassIcon(cls.id, 'w-3.5 h-3.5')}
                            </span>
                            {isActive && (
                              <span className="text-[9px] font-mono-tabular uppercase font-bold text-sky-300">
                                Ativa
                              </span>
                            )}
                          </div>
                          <span className="font-display text-xs font-bold leading-tight">
                            {cls.shortName}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Class Loadout & Passive Summary */}
                  <div className="mt-2 rounded-md bg-[#0D131D] border border-slate-800/90 px-3 py-2 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                    <div>
                      <span className="font-semibold text-slate-100">{selectedClassDef.name}:</span>{' '}
                      <span>{selectedClassDef.bonuses[0]}</span>
                    </div>
                    <div className="font-mono-tabular text-[11px] text-sky-300/90 shrink-0">
                      Kit: {selectedClassDef.loadoutLabel}
                    </div>
                  </div>
                </div>

                {/* Visual Class Skill Tree (Tier 1 -> Tier 2 -> Tier 3) */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h4 className="font-display text-sm font-bold tracking-wide text-slate-200 uppercase">
                      Árvore de Evolução · {selectedClassDef.name}
                    </h4>
                    <span className="text-[11px] text-slate-400 font-mono-tabular">
                      Nível 1 → Nível 2 → Nível 3
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 relative">
                    {classSkillTree.map((node, index) => {
                      const acquired = selectedMember.perks.includes(node.id);
                      const check = canUnlockSkill(
                        selectedMember.perks,
                        selectedMember.skillPoints,
                        selectedMember.classId,
                        node.id,
                      );

                      return (
                        <div key={node.id} className="relative flex flex-col">
                          <div
                            data-testid={`skill-node-${node.id}`}
                            className={`flex-1 rounded-md border p-3 flex flex-col justify-between gap-2 transition-colors ${
                              acquired
                                ? 'bg-emerald-950/35 border-emerald-500/70'
                                : check.ok
                                  ? 'bg-[#172334] border-amber-500/70'
                                  : 'bg-[#0F1520] border-slate-800/90 opacity-85'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="font-mono-tabular text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Nível {node.tier}
                                </span>
                                <span className="font-mono-tabular text-[10px] text-amber-300 font-semibold">
                                  {node.cost} {node.cost === 1 ? 'pt' : 'pts'}
                                </span>
                              </div>
                              <div className="font-display text-sm font-bold text-slate-100 leading-tight">
                                {node.name}
                              </div>
                              <p className="text-[11px] text-slate-300 leading-snug mt-1">
                                {node.effectSummary}
                              </p>
                            </div>

                            <div className="pt-2 border-t border-slate-800/70">
                              {acquired ? (
                                <span className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1">
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Adquirida</span>
                                </span>
                              ) : check.ok ? (
                                <button
                                  type="button"
                                  data-testid={`skill-btn-${node.id}`}
                                  onClick={() => onUnlockPerk(selectedMember.id, node.id)}
                                  className="w-full py-1 px-2 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/75 text-amber-200 text-[11px] font-bold cursor-pointer transition-colors"
                                >
                                  Desbloquear ({node.cost} pt{node.cost > 1 ? 's' : ''})
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-500 flex items-center gap-1">
                                  <Lock className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{check.reason ?? 'Bloqueada'}</span>
                                </span>
                              )}
                            </div>
                          </div>

                          {index < classSkillTree.length - 1 && (
                            <div
                              aria-hidden="true"
                              className="hidden sm:flex items-center justify-center absolute -right-2.5 top-1/2 -translate-y-1/2 z-10 w-3 text-slate-500"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* General Skills (All 6 Preserved) */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h4 className="font-display text-sm font-bold tracking-wide text-slate-200 uppercase">
                      Habilidades Gerais da Corporação
                    </h4>
                    <span className="text-[11px] text-slate-400">
                      Disponíveis para qualquer classe (1 pt cada)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {generalSkills.map((skill) => {
                      const acquired = selectedMember.perks.includes(skill.id);
                      const check = canUnlockSkill(
                        selectedMember.perks,
                        selectedMember.skillPoints,
                        selectedMember.classId,
                        skill.id,
                      );

                      return (
                        <div
                          key={skill.id}
                          className={`rounded-md border px-2.5 py-2 flex flex-col justify-between gap-1.5 ${
                            acquired
                              ? 'bg-sky-950/35 border-sky-600/60'
                              : check.ok
                                ? 'bg-[#152030] border-slate-600'
                                : 'bg-[#0E141E] border-slate-800/80'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-slate-100 leading-tight">
                                {skill.name}
                              </span>
                              {acquired && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                            </div>
                            <p className="text-[10px] text-slate-400 leading-snug mt-0.5">
                              {skill.effectSummary}
                            </p>
                          </div>

                          {!acquired && check.ok && (
                            <button
                              type="button"
                              data-testid={`skill-btn-${skill.id}`}
                              onClick={() => onUnlockPerk(selectedMember.id, skill.id)}
                              className="w-full py-1 px-2 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/60 text-sky-200 text-[10px] font-bold cursor-pointer transition-colors"
                            >
                              + Adquirir (1 pt)
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Cross-Class Preserved Perks (if firefighter switched class after learning skills from another class) */}
                {selectedMember.perks.some(
                  (p) =>
                    SKILL_CATALOG[p]?.category !== 'general' &&
                    SKILL_CATALOG[p]?.category !== selectedMember.classId,
                ) && (
                  <div className="pt-2 border-t border-slate-800/80">
                    <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                      Habilidades preservadas de especializações anteriores:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedMember.perks
                        .filter(
                          (p) =>
                            SKILL_CATALOG[p]?.category !== 'general' &&
                            SKILL_CATALOG[p]?.category !== selectedMember.classId,
                        )
                        .map((perkId) => (
                          <span
                            key={perkId}
                            title={SKILL_CATALOG[perkId].description}
                            className="text-[11px] px-2 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-slate-200"
                          >
                            {SKILL_CATALOG[perkId].name}
                          </span>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Melhorias da Viatura ABT-04 & Estação */}
            <div className="rounded-lg border border-slate-800 bg-[#111822] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-400 shrink-0" />
                  <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">
                    {lockerPlusDef.name}
                  </h3>
                  <span className="font-mono-tabular text-[11px] text-amber-300 font-semibold">
                    {lockerPlusInstalled ? 'Instalado' : `${lockerPlusDef.cost} prestígio`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                  {lockerPlusDef.effectSummary}
                </p>
              </div>
              {lockerPlusInstalled ? (
                <span
                  data-testid="upgrade-abt_locker_plus-installed"
                  className="px-3 py-1.5 rounded border border-emerald-500/60 bg-emerald-500/15 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Ativo na ABT-04</span>
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="upgrade-abt_locker_plus"
                  disabled={campaign.reputation < lockerPlusDef.cost}
                  onClick={() => onPurchaseUpgrade('abt_locker_plus')}
                  className={`px-3 py-1.5 rounded border text-xs font-semibold transition-colors shrink-0 ${
                    campaign.reputation >= lockerPlusDef.cost
                      ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/80 text-amber-200 cursor-pointer'
                      : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  Equipar (-{lockerPlusDef.cost} prestígio)
                </button>
              )}
            </div>

            {/* Diário de Operações */}
            <div className="rounded-lg border border-slate-800 bg-[#101620] p-3.5">
              <h3 className="font-display text-sm font-bold tracking-wide text-slate-200 mb-2">
                DIÁRIO DE OPERAÇÕES
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-400 max-h-32 overflow-y-auto tactical-scroll">
                {campaign.operationsLog.map((entry, idx) => (
                  <li
                    key={idx}
                    className="leading-snug border-b border-slate-800/60 pb-1 last:border-0"
                  >
                    {entry}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
