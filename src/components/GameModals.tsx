import React, { useState } from 'react';
import { BarChart3, FileText, PlayCircle, Settings } from 'lucide-react';
import { CommandGrade, MissionOutcome } from '../game/types';
import { TacticalReplayViewer } from './TacticalReplayViewer';

interface PauseModalProps {
  onResume: () => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onOpenTrainingCenter: () => void;
  onRestartTutorial: () => void;
  onReturnStation: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onOpenSettings,
  onRestart,
  onOpenTrainingCenter,
  onRestartTutorial,
  onReturnStation,
  onReturnTitle,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 animate-panel-in overflow-y-auto"
    >
      <div className="w-full max-w-sm bg-[#131A24] border border-slate-700 rounded-lg p-6 shadow-2xl my-auto">
        <h2
          id="pause-title"
          className="font-display text-3xl font-extrabold tracking-tight text-slate-100 mb-1"
        >
          Ocorrência Pausada
        </h2>
        <p className="text-sm text-slate-400 mb-5">
          O tempo tático está suspenso. Ajuste configurações ou retome o comando.
        </p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 rounded-md bg-[#E5482E] hover:bg-[#DC3A20] text-white font-display text-lg font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            Continuar Ocorrência
          </button>
          <button
            type="button"
            data-testid="pause-open-settings-btn"
            onClick={onOpenSettings}
            className="w-full py-2.5 px-4 rounded-md bg-[#162332] hover:bg-[#1E3044] border border-sky-500/55 text-sky-100 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px] flex items-center justify-center gap-2"
          >
            <Settings className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Configurações</span>
          </button>
          <button
            type="button"
            onClick={onOpenTrainingCenter}
            className="w-full py-2.5 px-4 rounded-md bg-[#17212E] hover:bg-[#202E40] border border-slate-700/80 text-slate-200 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            Central de Treinamento
          </button>
          <button
            type="button"
            onClick={onRestartTutorial}
            className="w-full py-2.5 px-4 rounded-md bg-[#17212E] hover:bg-[#202E40] border border-slate-700/80 text-slate-200 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            Reiniciar Tutorial Guiado
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 rounded-md bg-[#1C2532] hover:bg-[#253142] border border-slate-700 text-slate-100 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            Reiniciar Missão
          </button>
          <button
            type="button"
            onClick={onReturnStation}
            className="w-full py-2.5 px-4 rounded-md bg-[#17212E] hover:bg-[#202E40] border border-slate-700/80 text-slate-200 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            Voltar ao Quartel
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2 px-4 rounded-md bg-transparent hover:bg-slate-800/70 text-slate-400 hover:text-slate-200 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            Tela Inicial
          </button>
        </div>
      </div>
    </div>
  );
};

interface OutcomeModalProps {
  outcome: MissionOutcome;
  colorblindMode?: boolean;
  highlightStationForTutorial?: boolean;
  onPlayAgain: () => void;
  onReturnStation: () => void;
  onReturnTitle: () => void;
}

type OutcomeTab = 'summary' | 'command' | 'replay';

const GRADE_BADGE_STYLE: Record<CommandGrade, string> = {
  S: 'border-amber-400 bg-amber-500/15 text-amber-300',
  A: 'border-emerald-400 bg-emerald-500/15 text-emerald-300',
  B: 'border-sky-400 bg-sky-500/15 text-sky-300',
  C: 'border-orange-400 bg-orange-500/15 text-orange-300',
  F: 'border-red-500 bg-red-500/15 text-red-300',
};

export const OutcomeModal: React.FC<OutcomeModalProps> = ({
  outcome,
  colorblindMode = false,
  highlightStationForTutorial,
  onPlayAgain,
  onReturnStation,
  onReturnTitle,
}) => {
  const [activeTab, setActiveTab] = useState<OutcomeTab>('summary');
  const [showFullTimeline, setShowFullTimeline] = useState(false);
  const isVictory = outcome.result === 'victory';
  const replayFrames = outcome.replayFrames ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-title"
      data-testid="outcome-modal"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] bg-[#131A24] border border-slate-700 rounded-lg shadow-2xl flex flex-col overflow-hidden animate-panel-in">
        {/* Pinned Header */}
        <div className="px-5 pt-5 pb-3.5 border-b border-slate-800 shrink-0">
          <div className="flex items-start justify-between gap-4 mb-2.5">
            <div className="min-w-0">
              <div
                className={`font-mono-tabular text-xs font-semibold mb-1 ${
                  isVictory ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                AVALIAÇÃO DE COMANDO · {outcome.score}/100 PTS
              </div>
              <h2
                id="outcome-title"
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-100 leading-none"
              >
                {outcome.classification}
              </h2>
            </div>

            <div
              className={`w-16 h-16 rounded-lg border-2 flex flex-col items-center justify-center shrink-0 ${
                GRADE_BADGE_STYLE[outcome.grade]
              }`}
            >
              <span className="text-[10px] font-mono-tabular uppercase opacity-80">Nota</span>
              <span className="font-display text-3xl font-black leading-none">{outcome.grade}</span>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            {outcome.reason}
          </p>

          {/* Tab Navigation */}
          <div
            role="tablist"
            aria-label="Seções do resultado da missão"
            className="grid grid-cols-3 gap-1.5 mt-4 p-1 rounded-md bg-[#0B1017] border border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'summary'}
              data-testid="outcome-tab-summary"
              onClick={() => setActiveTab('summary')}
              className={`min-h-[38px] px-2.5 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'summary'
                  ? 'bg-[#1B2635] text-white border-sky-400/75'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>Resumo</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'command'}
              data-testid="outcome-tab-command"
              onClick={() => setActiveTab('command')}
              className={`min-h-[38px] px-2.5 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'command'
                  ? 'bg-[#1B2635] text-white border-sky-400/75'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Comando &amp; Rastreio</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'replay'}
              data-testid="outcome-tab-replay"
              onClick={() => setActiveTab('replay')}
              className={`min-h-[38px] px-2.5 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'replay'
                  ? 'bg-[#1B2635] text-white border-sky-400/75'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <PlayCircle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Replay Tático
                {replayFrames.length > 0 ? ` (${replayFrames.length})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll px-5 py-4 space-y-4">
          {/* ==================== TAB 1: RESUMO ==================== */}
          {activeTab === 'summary' && (
            <div role="tabpanel" data-testid="outcome-panel-summary" className="space-y-4">
              {/* Multi-factor Consequence Grid */}
              <div className="grid grid-cols-3 gap-3 pb-3.5 border-b border-slate-800">
                <div>
                  <div className="text-[11px] text-slate-400">Vítimas Salvas</div>
                  <div className="font-mono-tabular text-lg font-bold text-slate-100 mt-0.5">
                    {outcome.victimsRescued}/{outcome.victimsTotal}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Estrutura</div>
                  <div className="font-mono-tabular text-lg font-bold text-slate-100 mt-0.5">
                    {outcome.structuralIntegrityPct}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Turnos</div>
                  <div className="font-mono-tabular text-lg font-bold text-slate-100 mt-0.5">
                    {outcome.turnsTaken}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Riscos Isolados</div>
                  <div className="font-mono-tabular text-base font-bold text-emerald-300 mt-0.5">
                    {outcome.hazardsIsolated}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Guarnição</div>
                  <div className="font-mono-tabular text-base font-bold text-slate-100 mt-0.5">
                    {outcome.firefightersOperational}/{outcome.firefightersTotal} aptos
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">XP Base</div>
                  <div className="font-mono-tabular text-base font-bold text-sky-300 mt-0.5">
                    +{outcome.xpEarnedPerFirefighter} XP
                  </div>
                </div>
              </div>

              {outcome.individualXp && Object.keys(outcome.individualXp).length > 0 && (
                <div className="bg-[#0E141D] border border-slate-800/90 rounded-md p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-300 mb-2">
                    Evolução Individual da Guarnição
                  </div>
                  <div className="space-y-1.5">
                    {Object.values(outcome.individualXp).map((entry) => (
                      <div
                        key={entry.firefighterId}
                        className="flex items-start justify-between gap-2 text-xs border-b border-slate-800/60 pb-1 last:border-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-200">{entry.name}</span>
                          {entry.highlights.length > 0 && (
                            <div className="text-[11px] text-slate-400 leading-snug">
                              {entry.highlights.join(' · ')}
                            </div>
                          )}
                        </div>
                        <span className="font-mono-tabular font-bold text-sky-300 shrink-0">
                          +{entry.totalXp} XP
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {outcome.waterReport && (
                <div
                  data-testid="water-report-section"
                  className="bg-[#0E141D] border border-slate-800/90 rounded-md p-3"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-cyan-300 mb-2">
                    Logística Hídrica da Ocorrência
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-xs mb-2">
                    <div>
                      <div className="text-[10px] text-slate-400">Água Usada</div>
                      <div className="font-mono-tabular font-bold text-sky-200">
                        {outcome.waterReport.totalWaterUsedLiters} L
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Linhas</div>
                      <div className="font-mono-tabular font-bold text-slate-100">
                        {outcome.waterReport.hoseLinesEstablished}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Abastec.</div>
                      <div className="font-mono-tabular font-bold text-emerald-300">
                        {outcome.waterReport.refillsCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Interrupções</div>
                      <div
                        className={`font-mono-tabular font-bold ${
                          outcome.waterReport.supplyInterruptions > 0 ? 'text-amber-300' : 'text-slate-100'
                        }`}
                      >
                        {outcome.waterReport.supplyInterruptions}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Fontes utilizadas:{' '}
                    <span className="text-slate-200">
                      {outcome.waterReport.sourcesUsed.length > 0
                        ? outcome.waterReport.sourcesUsed.join(', ')
                        : 'Nenhuma linha hidráulica armada'}
                    </span>
                  </div>
                </div>
              )}

              {outcome.humanReport && (
                <div
                  data-testid="human-report-section"
                  className="bg-[#0E141D] border border-slate-800/90 rounded-md p-3"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300 mb-2">
                    Consequências Humanas &amp; APH
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">Estabilizadas</div>
                      <div className="font-mono-tabular font-bold text-emerald-300">
                        {outcome.humanReport.victimsStabilized}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Encaminhadas</div>
                      <div className="font-mono-tabular font-bold text-sky-300">
                        {outcome.humanReport.victimsReferredForCare}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Perdidas</div>
                      <div
                        className={`font-mono-tabular font-bold ${
                          outcome.humanReport.victimsLost > 0 ? 'text-red-400' : 'text-slate-100'
                        }`}
                      >
                        {outcome.humanReport.victimsLost}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Afastados</div>
                      <div
                        className={`font-mono-tabular font-bold ${
                          outcome.humanReport.firefightersSidelined > 0 ? 'text-amber-300' : 'text-slate-100'
                        }`}
                      >
                        {outcome.humanReport.firefightersSidelined}
                      </div>
                    </div>
                  </div>
                  {outcome.humanReport.firefightersNeedTreatment > 0 && (
                    <div className="text-[11px] text-amber-300 mt-1.5">
                      {outcome.humanReport.firefightersNeedTreatment} bombeiro(s) necessitam de tratamento médico no Quartel.
                    </div>
                  )}
                </div>
              )}

              {outcome.decisionsSummary.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-300 bg-[#0E141D] border border-slate-800/90 rounded-md p-3">
                  {outcome.decisionsSummary.map((line, i) => (
                    <li key={i} className="leading-snug">
                      • {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* ==================== TAB 2: COMANDO & RASTREABILIDADE ==================== */}
          {activeTab === 'command' && (
            <div role="tabpanel" data-testid="outcome-panel-command" className="space-y-4">
              {outcome.commandEvaluation && (
                <div
                  data-testid="command-evaluation-section"
                  className="bg-[#0E141D] border border-sky-500/35 rounded-md p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-300">
                      Avaliação Pós-Operação · Qualidade de Comando
                    </div>
                    <span className="font-mono-tabular text-[10px] text-slate-400">
                      {outcome.commandEvaluation.operationDurationTurns} turnos (~{outcome.commandEvaluation.operationDurationMinutes} min)
                    </span>
                  </div>

                  <p className="text-xs text-slate-100 leading-snug bg-[#131C28] border border-slate-800 rounded p-2">
                    {outcome.commandEvaluation.decisionQualityVerdict}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">Vítimas loc./salvas</div>
                      <div className="font-mono-tabular font-bold text-slate-100">
                        {outcome.commandEvaluation.victimsLocated}/{outcome.commandEvaluation.victimsRescued} de{' '}
                        {outcome.commandEvaluation.victimsTotal}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Dano estrutural</div>
                      <div
                        className={`font-mono-tabular font-bold ${
                          outcome.commandEvaluation.structuralDamagePct >= 45 ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {outcome.commandEvaluation.structuralDamagePct}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Ordens cumpridas</div>
                      <div className="font-mono-tabular font-bold text-sky-300">
                        {outcome.commandEvaluation.ordersSummary.completed}/{outcome.commandEvaluation.ordersSummary.totalIssued}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Imóvel vizinho</div>
                      <div
                        className={`font-mono-tabular font-bold ${
                          outcome.commandEvaluation.neighborStatus === 'atingido'
                            ? 'text-red-400'
                            : outcome.commandEvaluation.neighborStatus === 'preservado'
                              ? 'text-emerald-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {outcome.commandEvaluation.neighborStatus === 'atingido'
                          ? 'Atingido'
                          : outcome.commandEvaluation.neighborStatus === 'preservado'
                            ? 'Preservado'
                            : 'N/A'}
                      </div>
                    </div>
                  </div>

                  {outcome.commandEvaluation.priorityEvaluations.length > 0 && (
                    <div className="space-y-1 pt-1.5 border-t border-slate-800">
                      <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                        Coerência com Prioridades Declaradas
                      </div>
                      {outcome.commandEvaluation.priorityEvaluations.map((pe) => (
                        <div
                          key={pe.priorityId}
                          className="flex items-start justify-between gap-2 text-[11px] bg-[#0B1017] border border-slate-800/80 rounded px-2 py-1.5"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-200">{pe.label}:</span>{' '}
                            <span className="text-slate-300">{pe.evidence}</span>
                          </div>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                              pe.outcome === 'atendida'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                : pe.outcome === 'parcial'
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                  : 'bg-red-500/15 text-red-300 border-red-500/40'
                            }`}
                          >
                            {pe.outcome === 'atendida'
                              ? 'Atendida'
                              : pe.outcome === 'parcial'
                                ? 'Parcial'
                                : 'Comprometida'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 border-t border-slate-800 text-[11px]">
                    <div>
                      <div className="text-[10px] font-semibold text-emerald-300 uppercase mb-1">
                        Objetivos Cumpridos
                      </div>
                      <ul className="space-y-0.5 text-slate-300">
                        {outcome.commandEvaluation.objectivesMet.map((item, i) => (
                          <li key={i}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold text-amber-300 uppercase mb-1">
                        Pontos a Aprimorar / Não Cumpridos
                      </div>
                      <ul className="space-y-0.5 text-slate-300">
                        {[
                          ...outcome.commandEvaluation.objectivesUnmet,
                          ...outcome.commandEvaluation.improvements,
                        ]
                          .slice(0, 4)
                          .map((item, i) => (
                            <li key={i}>• {item}</li>
                          ))}
                      </ul>
                    </div>
                  </div>

                  {outcome.commandEvaluation.criticalOccurrences.length > 0 && (
                    <div className="pt-1.5 border-t border-slate-800 text-[11px]">
                      <div className="text-[10px] font-semibold text-red-300 uppercase mb-1">
                        Ocorrências Críticas Registradas
                      </div>
                      <ul className="space-y-0.5 text-slate-300 max-h-24 overflow-y-auto tactical-scroll">
                        {outcome.commandEvaluation.criticalOccurrences.slice(0, 5).map((occ, i) => (
                          <li key={i}>• {occ}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {outcome.traceabilityReport && (() => {
                const tr = outcome.traceabilityReport;
                const confirmedCount = tr.beliefsOutcome.filter((b) => b.status === 'confirmed').length;
                const contradictedCount = tr.beliefsOutcome.filter((b) => b.status === 'contradicted').length;
                const beliefStatusMeta: Record<string, { label: string; cls: string }> = {
                  confirmed: {
                    label: 'Confirmada',
                    cls: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300',
                  },
                  contradicted: {
                    label: 'Contraditada',
                    cls: 'border-amber-500/70 bg-amber-500/15 text-amber-300',
                  },
                  unconfirmed: {
                    label: 'Não confirmada',
                    cls: 'border-slate-600 bg-slate-800/70 text-slate-300',
                  },
                };
                const categoryLabel: Record<string, string> = {
                  despacho: 'Despacho',
                  preparo: 'Preparo',
                  reconhecimento: 'Recon',
                  apoio: 'Apoio',
                  tatica: 'Tática',
                  cenario: 'Cenário',
                };
                return (
                  <div
                    data-testid="traceability-report-section"
                    className="bg-[#0E141D] border border-amber-500/35 rounded-md p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                        Relatório de Rastreabilidade Operacional
                      </div>
                      <span className="font-mono-tabular text-[10px] text-slate-400">
                        Chamado {tr.dispatchSummary.callTime} · {tr.radioCount} msgs rádio
                      </span>
                    </div>

                    <div
                      data-testid="trace-dispatch-block"
                      className="bg-[#121924] border border-slate-800/90 rounded p-2.5 text-[11px] space-y-1"
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        1. Informações do Despacho
                      </div>
                      <div className="text-slate-100 font-semibold">{tr.dispatchSummary.occurrenceType}</div>
                      <div className="text-slate-300">
                        <span className="text-slate-400">Local:</span> {tr.dispatchSummary.address}
                      </div>
                      <div className="text-slate-300">
                        <span className="text-slate-400">Origem do chamado:</span> {tr.dispatchSummary.callerOrigin}
                      </div>
                      <div className="text-slate-300">
                        <span className="text-slate-400">Relato preliminar de vítimas:</span>{' '}
                        {tr.dispatchSummary.preliminaryVictims}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-xs">
                      <div>
                        <div className="text-[10px] text-slate-400">Descobertas</div>
                        <div className="font-mono-tabular font-bold text-sky-200">{tr.discoveries.length}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Confirmadas</div>
                        <div className="font-mono-tabular font-bold text-emerald-300">{confirmedCount}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Contraditadas</div>
                        <div className="font-mono-tabular font-bold text-amber-300">{contradictedCount}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Apoios</div>
                        <div className="font-mono-tabular font-bold text-cyan-300">{tr.supportsRequested.length}</div>
                      </div>
                    </div>

                    <div
                      data-testid="trace-discoveries-block"
                      className="pt-2 border-t border-slate-800/90 space-y-1 text-[11px]"
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-sky-300">
                        2. Descobertas do Reconhecimento ({tr.discoveries.length})
                      </div>
                      {tr.discoveries.length === 0 ? (
                        <p className="text-slate-400">Nenhuma nova descoberta formal registrada durante o reconhecimento.</p>
                      ) : (
                        <ul className="space-y-1 max-h-28 overflow-y-auto tactical-scroll">
                          {tr.discoveries.map((disc) => (
                            <li key={disc.id} className="text-slate-300 leading-snug">
                              <span className="font-mono-tabular text-sky-300">
                                T{String(disc.turn).padStart(2, '0')}
                              </span>{' '}
                              · <strong className="text-slate-100">{disc.title}:</strong> {disc.detail}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div
                      data-testid="trace-beliefs-block"
                      className="pt-2 border-t border-slate-800/90 space-y-1.5 text-[11px]"
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                        3. Informações Iniciais · Confirmadas ou Contraditadas ({tr.beliefsOutcome.length})
                      </div>
                      {tr.beliefsOutcome.length === 0 ? (
                        <p className="text-slate-400">Sem relatos preliminares pendentes para verificação.</p>
                      ) : (
                        <ul className="space-y-1.5 max-h-32 overflow-y-auto tactical-scroll">
                          {tr.beliefsOutcome.map((b) => {
                            const meta = beliefStatusMeta[b.status] ?? beliefStatusMeta.unconfirmed;
                            return (
                              <li
                                key={b.id}
                                className="bg-[#121924] border border-slate-800/80 rounded px-2 py-1.5 space-y-0.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-slate-200 leading-snug">{b.claim}</span>
                                  <span
                                    className={`shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded border ${meta.cls}`}
                                  >
                                    {meta.label}
                                  </span>
                                </div>
                                {b.fieldNote && (
                                  <div className="text-[10px] text-slate-400 leading-snug">
                                    Em campo: {b.fieldNote}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    <div
                      data-testid="trace-supports-block"
                      className="pt-2 border-t border-slate-800/90 space-y-1 text-[11px]"
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                        4. Apoios Solicitados e Chegadas ({tr.supportsRequested.length})
                      </div>
                      {tr.supportsRequested.length === 0 ? (
                        <p className="text-slate-400">Operação conduzida sem acionamento de apoios externos adicionais.</p>
                      ) : (
                        <ul className="space-y-1">
                          {tr.supportsRequested.map((s, idx) => (
                            <li key={`${s.name}_${idx}`} className="text-slate-300 leading-snug">
                              <strong className="text-slate-100">{s.name}</strong>{' '}
                              <span className="font-mono-tabular text-[10px] text-slate-400">
                                (Solic. {s.requestedTurn !== null ? `T${String(s.requestedTurn).padStart(2, '0')}` : 'Preparo'} ·{' '}
                                {s.arrivedTurn !== null
                                  ? `Chegou T${String(s.arrivedTurn).padStart(2, '0')}`
                                  : s.status === 'on_scene'
                                    ? 'No local'
                                    : 'A caminho'}
                                )
                              </span>
                              {s.effectSummary ? ` — ${s.effectSummary}` : ''}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div
                      data-testid="trace-equipment-block"
                      className="pt-2 border-t border-slate-800/90 space-y-1 text-[11px]"
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
                        5. Equipamentos Adicionais e Preparação
                      </div>
                      <div className="text-slate-300">
                        <span className="text-slate-400">Extras da ABT:</span>{' '}
                        {tr.preparation.extraEquipmentAssigned.length > 0
                          ? tr.preparation.extraEquipmentAssigned.join(' · ')
                          : 'Nenhum equipamento extra retirado do compartimento da ABT.'}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono-tabular">
                        ABT-04 configurada: {tr.preparation.abtWaterLiters} L · {tr.preparation.abtFlowRateLpm} L/min
                        {tr.preparation.preRequestedSupports.length > 0
                          ? ` · Pré-acionados: ${tr.preparation.preRequestedSupports.join(', ')}`
                          : ''}
                      </div>
                    </div>

                    <div
                      data-testid="trace-chronology-block"
                      className="pt-2 border-t border-slate-800/90 space-y-1.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                          6. Cronologia das Decisões ({tr.decisionsLog.length})
                        </div>
                        <button
                          type="button"
                          data-testid="toggle-trace-timeline-btn"
                          onClick={() => setShowFullTimeline((v) => !v)}
                          className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 underline underline-offset-2 cursor-pointer"
                        >
                          {showFullTimeline ? 'Recolher cronologia' : 'Expandir tudo'}
                        </button>
                      </div>

                      <ul
                        className={`space-y-1 text-[11px] text-slate-300 overflow-y-auto tactical-scroll ${
                          showFullTimeline ? 'max-h-48' : 'max-h-24'
                        }`}
                      >
                        {(showFullTimeline ? tr.decisionsLog : tr.decisionsLog.slice(0, 5)).map((d) => (
                          <li key={d.id} className="leading-snug">
                            <span className="font-mono-tabular text-slate-400">
                              T{String(d.turn).padStart(2, '0')}
                            </span>{' '}
                            <span className="text-[10px] text-amber-300/90 font-semibold">
                              [{categoryLabel[d.category] ?? d.category}]
                            </span>{' '}
                            {d.summary}
                          </li>
                        ))}
                      </ul>

                      {tr.scenarioChanges.length > 0 && (
                        <div className="pt-1.5 border-t border-slate-800/60 space-y-1">
                          <div className="text-[10px] font-semibold text-orange-300">
                            Alterações críticas do cenário ({tr.scenarioChanges.length})
                          </div>
                          <ul className="space-y-0.5 text-[10px] text-slate-400 max-h-24 overflow-y-auto tactical-scroll">
                            {tr.scenarioChanges.map((sc, idx) => (
                              <li key={idx} className="leading-snug">
                                • {sc}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* ==================== TAB 3: REPLAY TÁTICO ==================== */}
          {activeTab === 'replay' && (
            <div role="tabpanel" data-testid="outcome-panel-replay">
              <TacticalReplayViewer
                frames={replayFrames}
                mapMeta={outcome.replayMapMeta}
                colorblindMode={colorblindMode}
              />
            </div>
          )}
        </div>

        {/* Pinned Footer CTAs */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-[#0F151E] flex flex-col sm:flex-row gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="return-station-btn"
            data-start="true"
            onClick={onReturnStation}
            className={`flex-1 py-2.5 px-5 rounded-md bg-[#E5482E] hover:bg-[#DC3A20] text-white font-display text-lg font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap min-h-[44px] ${
              highlightStationForTutorial ? 'tutorial-highlight-ring' : ''
            }`}
          >
            Voltar ao Quartel
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="py-2.5 px-4 rounded-md bg-[#1C2532] hover:bg-[#253142] border border-slate-700 text-slate-200 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            Repetir
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="py-2.5 px-3 rounded-md bg-transparent hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            Início
          </button>
        </div>
      </div>
    </div>
  );
};

