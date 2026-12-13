import React, { useState } from 'react';
import { AudioSettings } from '../audio/soundEngine';
import { CommandGrade, MissionOutcome } from '../game/types';
import { SceneVisualOptions } from '../scene3d/visualOptions';

interface PauseModalProps {
  audioSettings?: AudioSettings;
  visualOptions?: SceneVisualOptions;
  onChangeAudioSettings?: (next: AudioSettings) => void;
  onChangeVisualOptions?: (next: SceneVisualOptions) => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenTrainingCenter: () => void;
  onRestartTutorial: () => void;
  onReturnStation: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  audioSettings,
  visualOptions,
  onChangeAudioSettings,
  onChangeVisualOptions,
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
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 animate-panel-in overflow-y-auto"
    >
      <div className="w-full max-w-sm bg-[#131A24] border border-slate-700 rounded-lg p-6 shadow-2xl my-auto">
        <h2
          id="pause-title"
          className="font-display text-3xl font-extrabold tracking-tight text-slate-100 mb-1"
        >
          Ocorrência Pausada
        </h2>
        <p className="text-sm text-slate-400 mb-4">
          O tempo tático está suspenso. Ajuste áudio/visual ou retome o comando.
        </p>

        {audioSettings && onChangeAudioSettings && (
          <div className="mb-4 p-3 rounded-md bg-[#0E141D] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
              <span>Mixer de Áudio</span>
              <button
                type="button"
                onClick={() =>
                  onChangeAudioSettings({ ...audioSettings, muted: !audioSettings.muted })
                }
                className="text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                {audioSettings.muted ? 'Ativar Som' : 'Silenciar'}
              </button>
            </div>
            {(
              [
                { key: 'masterVolume', label: 'Geral' },
                { key: 'sfxVolume', label: 'Efeitos' },
                { key: 'ambienceVolume', label: 'Ambiente' },
                { key: 'radioVolume', label: 'Rádio' },
              ] as const
            ).map(({ key, label }) => {
              const pct = Math.round(audioSettings[key] * 100);
              return (
                <label key={key} className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="w-16 shrink-0">{label}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={pct}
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
        )}

        {visualOptions && onChangeVisualOptions && (
          <div className="mb-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={visualOptions.showThreatOverlay}
              onClick={() =>
                onChangeVisualOptions({
                  ...visualOptions,
                  showThreatOverlay: !visualOptions.showThreatOverlay,
                })
              }
              className={`min-h-[38px] px-2.5 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                visualOptions.showThreatOverlay
                  ? 'bg-orange-500/20 border-orange-400 text-orange-100'
                  : 'bg-[#17212E] border-slate-700/80 text-slate-300'
              }`}
            >
              Ameaças: {visualOptions.showThreatOverlay ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              aria-pressed={visualOptions.colorblindMode}
              onClick={() =>
                onChangeVisualOptions({
                  ...visualOptions,
                  colorblindMode: !visualOptions.colorblindMode,
                })
              }
              className={`min-h-[38px] px-2.5 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                visualOptions.colorblindMode
                  ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                  : 'bg-[#17212E] border-slate-700/80 text-slate-300'
              }`}
            >
              Daltonismo: {visualOptions.colorblindMode ? 'ON' : 'OFF'}
            </button>
          </div>
        )}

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
              className="mb-4 bg-[#0E141D] border border-amber-500/35 rounded-md p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                  Relatório de Rastreabilidade Operacional
                </div>
                <span className="font-mono-tabular text-[10px] text-slate-400">
                  Chamado {tr.dispatchSummary.callTime} · {tr.radioCount} msgs rádio
                </span>
              </div>

              {/* 1. Informações do Despacho */}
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

              {/* Summary KPIs */}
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

              {/* 2. Descobertas do Reconhecimento */}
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

              {/* 3. Informações Iniciais Confirmadas ou Contraditadas */}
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

              {/* 4. Apoios Solicitados e Chegadas */}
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

              {/* 5. Equipamentos Adicionais & Preparação */}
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

              {/* 6. Cronologia das Decisões e Alterações do Cenário */}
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

        {outcome.commandEvaluation && (
          <div
            data-testid="command-evaluation-section"
            className="mb-4 bg-[#0E141D] border border-sky-500/35 rounded-md p-3 space-y-2.5"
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
