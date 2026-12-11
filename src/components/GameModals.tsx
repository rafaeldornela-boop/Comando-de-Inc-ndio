import React, { useState } from 'react';
import { CommandGrade, MissionOutcome } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenTrainingCenter: () => void;
  onRestartTutorial: () => void;
  onReturnStation: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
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
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 animate-panel-in"
    >
      <div className="w-full max-w-sm bg-[#131A24] border border-slate-700 rounded-lg p-6 shadow-2xl">
        <h2
          id="pause-title"
          className="font-display text-3xl font-extrabold tracking-tight text-slate-100 mb-1"
        >
          Ocorrência Pausada
        </h2>
        <p className="text-sm text-slate-400 mb-6">
          O tempo tático está suspenso. Retome o comando ou consulte a Central de Treinamento.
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
            onClick={onOpenTrainingCenter}
            className="w-full py-2.5 px-4 rounded-md bg-[#162332] hover:bg-[#1E3044] border border-sky-500/50 text-sky-200 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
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
  highlightStationForTutorial?: boolean;
  onPlayAgain: () => void;
  onReturnStation: () => void;
  onReturnTitle: () => void;
}

const GRADE_BADGE_STYLE: Record<CommandGrade, string> = {
  S: 'border-amber-400 bg-amber-500/15 text-amber-300',
  A: 'border-emerald-400 bg-emerald-500/15 text-emerald-300',
  B: 'border-sky-400 bg-sky-500/15 text-sky-300',
  C: 'border-orange-400 bg-orange-500/15 text-orange-300',
  F: 'border-red-500 bg-red-500/15 text-red-300',
};

export const OutcomeModal: React.FC<OutcomeModalProps> = ({
  outcome,
  highlightStationForTutorial,
  onPlayAgain,
  onReturnStation,
  onReturnTitle,
}) => {
  const [showFullTimeline, setShowFullTimeline] = useState(false);
  const isVictory = outcome.result === 'victory';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-[#131A24] border border-slate-700 rounded-lg p-6 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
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

        <p className="text-sm text-slate-300 leading-relaxed mb-4">
          {outcome.reason}
        </p>

        {/* Multi-factor Consequence Grid */}
        <div className="grid grid-cols-3 gap-3 py-3.5 border-y border-slate-800 mb-4">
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
          <div className="mb-4 bg-[#0E141D] border border-slate-800/90 rounded-md p-3">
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
            className="mb-4 bg-[#0E141D] border border-slate-800/90 rounded-md p-3"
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
            className="mb-4 bg-[#0E141D] border border-slate-800/90 rounded-md p-3"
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

        {outcome.traceabilityReport && (
          <div
            data-testid="traceability-report-section"
            className="mb-4 bg-[#0E141D] border border-slate-800/90 rounded-md p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                Rastreabilidade · Despacho, Recon &amp; Apoios
              </div>
              <span className="font-mono-tabular text-[10px] text-slate-400">
                Chamado {outcome.traceabilityReport.dispatchSummary.callTime}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-[10px] text-slate-400">Descobertas</div>
                <div className="font-mono-tabular font-bold text-sky-200">
                  {outcome.traceabilityReport.discoveries.length}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Desmentidas</div>
                <div className="font-mono-tabular font-bold text-amber-300">
                  {
                    outcome.traceabilityReport.beliefsOutcome.filter(
                      (b) => b.status === 'contradicted',
                    ).length
                  }
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Apoios</div>
                <div className="font-mono-tabular font-bold text-emerald-300">
                  {outcome.traceabilityReport.supportsRequested.length}
                </div>
              </div>
            </div>

            {outcome.traceabilityReport.preparation.extraEquipmentAssigned.length > 0 && (
              <div className="text-[11px] text-slate-300">
                <span className="text-slate-400">Extras da ABT:</span>{' '}
                {outcome.traceabilityReport.preparation.extraEquipmentAssigned.join(' · ')}
              </div>
            )}

            {outcome.traceabilityReport.supportsRequested.length > 0 && (
              <div className="text-[11px] text-slate-300">
                <span className="text-slate-400">Apoios acionados:</span>{' '}
                {outcome.traceabilityReport.supportsRequested
                  .map(
                    (s) =>
                      `${s.name} (${
                        s.arrivedTurn !== null
                          ? `chegou T${String(s.arrivedTurn).padStart(2, '0')}`
                          : 'a caminho'
                      })`,
                  )
                  .join(' · ')}
              </div>
            )}

            <button
              type="button"
              data-testid="toggle-trace-timeline-btn"
              onClick={() => setShowFullTimeline((v) => !v)}
              className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 underline underline-offset-2 cursor-pointer"
            >
              {showFullTimeline
                ? 'Ocultar cronologia operacional'
                : `Ver cronologia operacional (${outcome.traceabilityReport.decisionsLog.length} registros)`}
            </button>

            {showFullTimeline && (
              <ul className="space-y-1 text-[11px] text-slate-300 max-h-36 overflow-y-auto tactical-scroll pt-1.5 border-t border-slate-800">
                {outcome.traceabilityReport.decisionsLog.map((d) => (
                  <li key={d.id} className="leading-snug">
                    <span className="font-mono-tabular text-slate-400">
                      T{String(d.turn).padStart(2, '0')}
                    </span>{' '}
                    · {d.summary}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {outcome.traceabilityReport && (
          <div
            data-testid="traceability-report-section"
            className="mb-4 bg-[#0E141D] border border-slate-800/90 rounded-md p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                Rastreabilidade · Despacho, Recon &amp; Apoios
              </div>
              <span className="font-mono-tabular text-[10px] text-slate-400">
                Chamado {outcome.traceabilityReport.dispatchSummary.callTime}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-[10px] text-slate-400">Descobertas</div>
                <div className="font-mono-tabular font-bold text-sky-200">
                  {outcome.traceabilityReport.discoveries.length}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Desmentidas</div>
                <div className="font-mono-tabular font-bold text-amber-300">
                  {
                    outcome.traceabilityReport.beliefsOutcome.filter(
                      (b) => b.status === 'contradicted',
                    ).length
                  }
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Apoios</div>
                <div className="font-mono-tabular font-bold text-emerald-300">
                  {outcome.traceabilityReport.supportsRequested.length}
                </div>
              </div>
            </div>

            {outcome.traceabilityReport.preparation.extraEquipmentAssigned.length > 0 && (
              <div className="text-[11px] text-slate-300">
                <span className="text-slate-400">Extras da ABT:</span>{' '}
                {outcome.traceabilityReport.preparation.extraEquipmentAssigned.join(' · ')}
              </div>
            )}

            {outcome.traceabilityReport.supportsRequested.length > 0 && (
              <div className="text-[11px] text-slate-300">
                <span className="text-slate-400">Apoios acionados:</span>{' '}
                {outcome.traceabilityReport.supportsRequested
                  .map(
                    (s) =>
                      `${s.name} (${
                        s.arrivedTurn !== null
                          ? `chegou T${String(s.arrivedTurn).padStart(2, '0')}`
                          : 'a caminho'
                      })`,
                  )
                  .join(' · ')}
              </div>
            )}

            <button
              type="button"
              data-testid="toggle-trace-timeline-btn"
              onClick={() => setShowFullTimeline((v) => !v)}
              className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 underline underline-offset-2 cursor-pointer"
            >
              {showFullTimeline
                ? 'Ocultar cronologia operacional'
                : `Ver cronologia operacional (${outcome.traceabilityReport.decisionsLog.length} registros)`}
            </button>

            {showFullTimeline && (
              <ul className="space-y-1 text-[11px] text-slate-300 max-h-36 overflow-y-auto tactical-scroll pt-1.5 border-t border-slate-800">
                {outcome.traceabilityReport.decisionsLog.map((d) => (
                  <li key={d.id} className="leading-snug">
                    <span className="font-mono-tabular text-slate-400">
                      T{String(d.turn).padStart(2, '0')}
                    </span>{' '}
                    · {d.summary}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {outcome.decisionsSummary.length > 0 && (
          <ul className="space-y-1 text-xs text-slate-300 mb-5 bg-[#0E141D] border border-slate-800/90 rounded-md p-3">
            {outcome.decisionsSummary.map((line, i) => (
              <li key={i} className="leading-snug">
                • {line}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            data-testid="return-station-btn"
            data-start="true"
            onClick={onReturnStation}
            className={`flex-1 py-3 px-5 rounded-md bg-[#E5482E] hover:bg-[#DC3A20] text-white font-display text-lg font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
              highlightStationForTutorial ? 'tutorial-highlight-ring' : ''
            }`}
          >
            Voltar ao Quartel
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="py-3 px-4 rounded-md bg-[#1C2532] hover:bg-[#253142] border border-slate-700 text-slate-200 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Repetir
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="py-3 px-3 rounded-md bg-transparent hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            Início
          </button>
        </div>
      </div>
    </div>
  );
};
