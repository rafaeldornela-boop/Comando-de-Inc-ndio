import React from 'react';
import { GraduationCap, Play, Settings } from 'lucide-react';
import { SavedMissionAutosave } from '../game/ergonomics';
import { MISSIONS } from '../game/missions';
import { SavedRecord } from '../game/storage';
import { TUTORIAL_STEPS, TutorialProgress } from '../game/tutorial';
import { MissionConfig } from '../game/types';

interface TitleScreenProps {
  mission: MissionConfig;
  record: SavedRecord;
  victimCount: number;
  campaignDay: number;
  tutorialProgress: TutorialProgress;
  activeAutosave: SavedMissionAutosave | null;
  onStart: () => void;
  onResumeMission: () => void;
  onStartGuided: () => void;
  onOpenStation: () => void;
  onOpenTrainingCenter: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  mission,
  record,
  victimCount,
  campaignDay,
  tutorialProgress,
  activeAutosave,
  onStart,
  onResumeMission,
  onStartGuided,
  onOpenStation,
  onOpenTrainingCenter,
  onOpenSettings,
}) => {
  const completedTutorialSteps = tutorialProgress.completedStepIds.length;
  const tutorialInProgress =
    completedTutorialSteps > 0 && !tutorialProgress.completedAll;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Asymmetric dark gradient scrim over left third so typography stays ultra-legible over live 3D cutaway */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#0B1016] via-[#0B1016]/90 to-[#0B1016]/25 md:via-[#0B1016]/78 md:to-transparent"
      />

      {/* Main Left-Third Command Lockup */}
      <main className="relative z-10 flex-1 flex items-center px-5 sm:px-10 md:px-14 lg:px-16 overflow-y-auto py-6">
        <div className="w-full max-w-md pointer-events-auto">
          {/* Bespoke SVG Command Crest + Title Emblem */}
          <div className="flex items-center gap-4 mb-5">
            <svg
              viewBox="0 0 56 56"
              className="w-12 h-12 sm:w-14 sm:h-14 shrink-0"
              aria-hidden="true"
            >
              <path
                d="M28 3L48 11V27C48 39.8 39.4 49.4 28 53C16.6 49.4 8 39.8 8 27V11L28 3Z"
                fill="#161D26"
                stroke="#E5482E"
                strokeWidth="2.5"
              />
              <path
                d="M28 9L42 15V26.5C42 36 35.8 43.2 28 46.2C20.2 43.2 14 36 14 26.5V15L28 9Z"
                fill="#1C2430"
                stroke="#F59E0B"
                strokeWidth="1.2"
                strokeOpacity="0.6"
              />
              <path
                d="M28 16C31.5 21 35 24.4 35 29.5C35 33.6 31.9 37 28 37C24.1 37 21 33.6 21 29.5C21 27.1 22.1 24.8 23.6 23C23.5 25.1 24.6 26.4 25.8 26.8C25.2 23.4 26.3 19.6 28 16Z"
                fill="#E5482E"
              />
              <path
                d="M28 24.5C29.8 26.8 31.2 28.4 31.2 30.8C31.2 32.8 29.8 34.4 28 34.4C26.2 34.4 24.8 32.8 24.8 30.8C24.8 29.2 26 27.2 28 24.5Z"
                fill="#FDE047"
              />
            </svg>
            <div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[0.95] text-[#F8FAFC] text-balance">
                COMANDO DE INCÊNDIO
              </h1>
              <p className="text-sm text-slate-400 mt-1">
                Simulador tático de comando · Estação 01 · Dia {String(campaignDay).padStart(2, '0')}
              </p>
            </div>
          </div>

          {/* Concise Mission Dispatch Card */}
          <div className="bg-[#121821]/95 border border-slate-700/70 rounded-lg p-5 mb-5">
            <div className="flex items-baseline justify-between gap-3 mb-2">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-100">
                {mission.title}
              </h2>
              <span className="font-mono-tabular text-xs text-amber-400 whitespace-nowrap">
                {mission.occurrenceCode ?? 'OC-01'}
              </span>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed mb-4">
              {mission.briefing}
            </p>

            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-800 text-xs">
              <div>
                <div className="text-slate-400">Guarnição</div>
                <div className="font-mono-tabular text-sm font-semibold text-slate-100 mt-0.5">
                  4 Bombeiros
                </div>
              </div>
              <div>
                <div className="text-slate-400">Ocorrências</div>
                <div className="font-mono-tabular text-sm font-semibold text-sky-400 mt-0.5">
                  {MISSIONS.length} Cenários
                </div>
              </div>
              <div>
                <div className="text-slate-400">Vítimas</div>
                <div className="font-mono-tabular text-sm font-semibold text-amber-400 mt-0.5">
                  {victimCount} no interior
                </div>
              </div>
            </div>

            {record.victories > 0 && record.bestTurns !== null && (
              <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-xs text-emerald-400">
                <span>Melhor conclusão</span>
                <span className="font-mono-tabular font-semibold">
                  {record.bestTurns} turnos · Estrutura {record.bestIntegrityPct}%
                </span>
              </div>
            )}
          </div>

          {/* Primary Actions: Resume Autosave + Start + Quartel + Training Center + Settings */}
          <div className="flex flex-col gap-2.5">
            {activeAutosave && (
              <button
                type="button"
                data-testid="resume-mission-btn"
                onClick={onResumeMission}
                className="w-full px-4 py-3 rounded-lg bg-[#112A24] hover:bg-[#173A31] active:scale-[0.99] border border-emerald-400/75 text-left transition-colors cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-display text-lg font-bold tracking-wide text-emerald-200 flex items-center gap-2">
                    <Play className="w-4 h-4 fill-emerald-300 text-emerald-300 shrink-0" />
                    <span>Retomar Missão</span>
                  </div>
                  <div className="text-xs text-emerald-100/80 truncate mt-0.5 font-mono-tabular">
                    {activeAutosave.occurrenceCode} · {activeAutosave.missionTitle} · T
                    {String(activeAutosave.turn).padStart(2, '0')} · Vítimas{' '}
                    {activeAutosave.victimsRescued}/{activeAutosave.victimsTotal}
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-300 whitespace-nowrap shrink-0">
                  Continuar →
                </span>
              </button>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="flex-1 px-5 py-3.5 rounded-lg bg-[#E5482E] hover:bg-[#DC3A20] active:scale-[0.99] text-white font-display text-xl font-bold tracking-wide transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap"
              >
                Iniciar Ocorrência
              </button>
              <button
                type="button"
                data-testid="open-station-btn"
                onClick={onOpenStation}
                className="px-5 py-3.5 rounded-lg bg-[#16202C] hover:bg-[#1E2B3B] border border-slate-600/90 text-slate-100 font-display text-lg font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
              >
                Quartel &amp; Ocorrências
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                data-testid="open-training-center-btn"
                onClick={onOpenTrainingCenter}
                className="flex-1 px-4 py-2.5 rounded-lg bg-[#131D29]/95 hover:bg-[#1B2838] border border-sky-500/45 text-sky-200 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>Central de Treinamento</span>
              </button>

              <button
                type="button"
                data-testid="start-guided-btn"
                onClick={onStartGuided}
                className="px-4 py-2.5 rounded-lg bg-[#131D29]/95 hover:bg-[#1B2838] border border-slate-700 text-slate-200 hover:text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                {tutorialProgress.completedAll
                  ? 'Repetir Operação Guiada'
                  : tutorialInProgress
                    ? `Continuar Guia (${completedTutorialSteps}/${TUTORIAL_STEPS.length})`
                    : 'Operação Guiada'}
              </button>
            </div>

            <button
              type="button"
              data-testid="open-settings-btn"
              onClick={onOpenSettings}
              className="w-full px-4 py-2.5 rounded-lg bg-[#111822]/95 hover:bg-[#192434] border border-slate-700/85 text-slate-200 hover:text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
            >
              <Settings className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Configurações</span>
              <span className="text-xs font-normal text-slate-400 hidden sm:inline">
                · Áudio, Qualidade, Daltonismo e Turno
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* Flat Borderless Control Hints in Safe Bottom Margin */}
      <footer className="relative z-10 px-5 sm:px-10 md:px-14 lg:px-16 pb-4 pt-2">
        <p className="text-xs text-slate-400 tracking-wide">
          Clique inteligente no mapa · Ctrl+Z Desfazer · Botão dir. inspeciona/gira 3D · Scroll zoom · V 3D/Topo · 1–5 Bombeiros · Espaço Turno
        </p>
      </footer>
    </div>
  );
};

