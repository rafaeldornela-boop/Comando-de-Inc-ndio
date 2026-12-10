import React from 'react';
import {
  AlertTriangle,
  Award,
  Flame,
  HeartPulse,
  Shield,
  ShieldAlert,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { CampaignState, PERK_CATALOG } from '../game/campaign';
import { MISSIONS } from '../game/missions';
import { CommandGrade, FirefighterPerkId } from '../game/types';

interface StationScreenProps {
  campaign: CampaignState;
  activeMissionId: string;
  onDispatchMission: (missionId: string) => void;
  onToggleHardcore: () => void;
  onTreat: (ffId: string) => void;
  onTrain: (ffId: string) => void;
  onUnlockPerk: (ffId: string, perkId: FirefighterPerkId) => void;
  onRecruitKia: (ffId: string) => void;
  onReturnTitle: () => void;
}

const ALL_PERK_IDS: FirefighterPerkId[] = [
  'veteran_hose',
  'iron_lungs',
  'risk_sense',
  'fast_extract',
  'rapid_breach',
  'tactical_ap',
];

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

export const StationScreen: React.FC<StationScreenProps> = ({
  campaign,
  activeMissionId,
  onDispatchMission,
  onToggleHardcore,
  onTreat,
  onTrain,
  onUnlockPerk,
  onRecruitKia,
  onReturnTitle,
}) => {
  const hasUnfilledKia = campaign.roster.some((m) => m.kia);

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
              Central de despacho, gestão de guarnição e progressão operacional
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
            onClick={onReturnTitle}
            className="px-3 py-1.5 rounded bg-[#1A2330] hover:bg-[#232F40] border border-slate-700 text-slate-300 hover:text-white font-medium transition-colors cursor-pointer"
          >
            Tela Inicial
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll px-4 sm:px-6 lg:px-8 py-5">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Quadro de Ocorrências (Despacho) */}
          <section className="lg:col-span-7 flex flex-col gap-4" aria-label="Quadro de ocorrências">
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-2">
              <div>
                <h2 className="font-display text-xl font-bold tracking-wide text-slate-100 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[#E5482E]" />
                  <span>QUADRO DE OCORRÊNCIAS ATIVAS</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cada chamado traz riscos próprios e informações preliminares incompletas.
                </p>
              </div>
              <span className="font-mono-tabular text-xs text-slate-400">
                {MISSIONS.length} ocorrências
              </span>
            </div>

            {hasUnfilledKia && (
              <div className="px-3.5 py-2.5 rounded-md bg-red-950/60 border border-red-600/70 text-xs text-red-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                <span>
                  Há baixa definitiva na guarnição. Recrute um substituto no painel ao lado antes de despachar a viatura.
                </span>
              </div>
            )}

            <div className="flex flex-col gap-3.5">
              {MISSIONS.map((blueprint) => {
                const { config } = blueprint;
                const hist = campaign.completedMissions[config.id];
                const isSelected = config.id === activeMissionId;
                const victimCount = blueprint.createPois().filter((p) => p.kind === 'victim').length;

                return (
                  <article
                    key={config.id}
                    className={`rounded-lg border p-4 sm:p-5 transition-colors ${
                      isSelected
                        ? 'bg-[#141D29] border-slate-500/90'
                        : 'bg-[#111822] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono-tabular text-[11px] font-bold text-amber-400">
                            {config.occurrenceCode ?? 'OC'}
                          </span>
                          {config.difficulty && (
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                DIFFICULTY_STYLE[config.difficulty] ?? 'border-slate-700 text-slate-300'
                              }`}
                            >
                              {config.difficulty}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 font-mono-tabular">
                            {victimCount} vítimas estimadas
                          </span>
                        </div>
                        <h3 className="font-display text-2xl font-bold tracking-tight text-slate-100 leading-tight">
                          {config.title}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">{config.subtitle}</p>
                      </div>

                      {hist && (
                        <div
                          className={`px-2.5 py-1 rounded border text-right ${GRADE_STYLE[hist.bestGrade]}`}
                        >
                          <div className="font-mono-tabular text-xs font-extrabold leading-none">
                            Nota {hist.bestGrade}
                          </div>
                          <div className="font-mono-tabular text-[10px] opacity-85 mt-0.5">
                            {hist.bestScore} pts
                          </div>
                        </div>
                      )}
                    </div>

                    <p className="text-sm text-slate-300 leading-relaxed mb-3">
                      {config.briefing}
                    </p>

                    {config.knownRisks && config.knownRisks.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-3">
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
                      <div className="text-xs text-amber-300/90 bg-amber-950/30 border border-amber-700/40 rounded px-3 py-2 mb-4 flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                        <span>{config.uncertaintyHint}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                      <span className="text-xs text-slate-400">
                        {config.hasNeighborExposure
                          ? 'Atenção: imóvel vizinho contíguo sob risco'
                          : 'Perímetro isolado na quadra'}
                      </span>
                      <button
                        type="button"
                        data-testid={`dispatch-${config.id}`}
                        disabled={hasUnfilledKia}
                        onClick={() => onDispatchMission(config.id)}
                        className={`px-5 py-2.5 rounded-md font-display text-base font-bold tracking-wide transition-colors whitespace-nowrap ${
                          hasUnfilledKia
                            ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            : 'bg-[#E5482E] hover:bg-[#DC3A20] text-white cursor-pointer'
                        }`}
                      >
                        Despachar Guarnição
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* RIGHT: Guarnição da Estação 01 + Diário */}
          <section className="lg:col-span-5 flex flex-col gap-4" aria-label="Guarnição da estação">
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-2">
              <div>
                <h2 className="font-display text-xl font-bold tracking-wide text-slate-100 flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-400" />
                  <span>GUARNIÇÃO DA ESTAÇÃO 01</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Evolução de experiência, especializações e recuperação médica entre missões.
                </p>
              </div>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                {campaign.trainingUsedThisCycle ? 'Treino usado hoje' : '1 treino disponível'}
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {campaign.roster.map((member) => {
                const xpTarget = member.level * 100;
                const xpPct = Math.min(100, Math.round((member.xp / xpTarget) * 100));
                const availablePerks = ALL_PERK_IDS.filter((p) => !member.perks.includes(p));

                return (
                  <div
                    key={member.id}
                    data-testid={`roster-${member.id}`}
                    className={`rounded-lg border p-3.5 ${
                      member.kia
                        ? 'bg-red-950/30 border-red-800/70'
                        : member.injuryMissionsRemaining > 0
                          ? 'bg-[#171B22] border-amber-700/60'
                          : 'bg-[#121923] border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-9 rounded-xs shrink-0 mt-0.5"
                          style={{ backgroundColor: member.kia ? '#EF4444' : member.accentColor }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display text-lg font-bold text-slate-100 leading-tight">
                              {member.name}
                            </h3>
                            <span className="font-mono-tabular text-[11px] font-semibold text-sky-300">
                              Nv.{member.level}
                            </span>
                            <span className="font-mono-tabular text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                              {member.preferredSquad === 'alfa' ? 'Eq. Alfa' : 'Eq. Bravo'}
                            </span>
                          </div>
                          <div className="text-xs text-amber-300/90 font-medium">
                            {member.archetype} · {member.specialtyLabel}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {member.kia ? (
                          <span className="text-[11px] font-bold text-red-400">BAIXA (KIA)</span>
                        ) : member.injuryMissionsRemaining > 0 ? (
                          <span className="text-[11px] font-bold text-amber-300">
                            Ferido ({member.injuryMissionsRemaining}m)
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-400">Apto</span>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 leading-snug mt-2">{member.bio}</p>

                    {/* XP Progress Bar */}
                    {!member.kia && (
                      <div className="mt-2.5">
                        <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-400 mb-1">
                          <span data-testid={`xp-${member.id}`}>
                            XP {member.xp}/{xpTarget}
                          </span>
                          <span>
                            {member.missionsCompleted} missões · {member.victimsRescued} resgates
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

                    {/* Unlocked Perks */}
                    {member.perks.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {member.perks.map((perkId) => (
                          <span
                            key={perkId}
                            title={PERK_CATALOG[perkId].description}
                            className="text-[11px] px-2 py-0.5 rounded bg-sky-950/50 border border-sky-700/60 text-sky-200"
                          >
                            {PERK_CATALOG[perkId].name}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Skill Point Perk Picker */}
                    {!member.kia && member.skillPoints > 0 && availablePerks.length > 0 && (
                      <div className="mt-2.5 pt-2.5 border-t border-slate-800/80">
                        <div className="text-[11px] font-semibold text-amber-300 mb-1.5 flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>
                            {member.skillPoints} ponto(s) de especialização — escolha uma habilidade:
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {availablePerks.slice(0, 3).map((perkId) => (
                            <button
                              key={perkId}
                              type="button"
                              onClick={() => onUnlockPerk(member.id, perkId)}
                              title={PERK_CATALOG[perkId].description}
                              className="text-[11px] px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/60 text-amber-200 font-medium cursor-pointer transition-colors"
                            >
                              + {PERK_CATALOG[perkId].name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Station Actions for this Firefighter */}
                    <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center gap-2">
                      {member.kia ? (
                        <button
                          type="button"
                          onClick={() => onRecruitKia(member.id)}
                          className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Recrutar substituto</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            data-testid={`train-${member.id}`}
                            disabled={campaign.trainingUsedThisCycle}
                            onClick={() => onTrain(member.id)}
                            className={`px-2.5 py-1 rounded border text-xs font-semibold transition-colors ${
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
                              className={`px-2.5 py-1 rounded border text-xs font-semibold flex items-center gap-1 transition-colors ${
                                campaign.reputation < 20
                                  ? 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'
                                  : 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-500/70 text-emerald-200 cursor-pointer'
                              }`}
                            >
                              <HeartPulse className="w-3.5 h-3.5" />
                              <span>Tratar (-20 prestígio)</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Diário de Operações */}
            <div className="rounded-lg border border-slate-800 bg-[#101620] p-3.5">
              <h3 className="font-display text-sm font-bold tracking-wide text-slate-200 mb-2">
                DIÁRIO DE OPERAÇÕES
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-400 max-h-36 overflow-y-auto tactical-scroll">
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
