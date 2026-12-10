import React from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  SkipForward,
} from 'lucide-react';
import { ContextualTutorialGuidance, TutorialProgress } from '../game/tutorial';
import { ActionMode } from '../game/types';

interface TutorialOverlayProps {
  progress: TutorialProgress;
  guidance: ContextualTutorialGuidance;
  onSkip: () => void;
  onToggleMinimize: () => void;
  onOpenTrainingModule: (moduleId: string) => void;
  onSelectMode: (mode: ActionMode) => void;
}

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  progress,
  guidance,
  onSkip,
  onToggleMinimize,
  onOpenTrainingModule,
  onSelectMode,
}) => {
  const { step, stepNumber, totalSteps, dynamicInstruction, unavailableReason, recommendedMode } =
    guidance;

  const pct = Math.round((progress.completedStepIds.length / totalSteps) * 100);

  if (progress.minimized) {
    return (
      <div
        data-testid="tutorial-minimized-bar"
        className="bg-[#101823]/95 border border-sky-400/70 rounded-md px-3 py-2 shadow-xl flex items-center gap-2.5 animate-panel-in max-w-xs"
      >
        <GraduationCap className="w-4 h-4 text-sky-300 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold text-sky-200 truncate">
            Guia {stepNumber}/{totalSteps} · {step.title}
          </div>
        </div>
        <button
          type="button"
          data-testid="tutorial-expand-btn"
          onClick={onToggleMinimize}
          aria-label="Expandir instrução do tutorial"
          className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <span>Ver</span>
          <ChevronDown className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Tutorial progressivo em campo"
      data-testid="tutorial-guide-card"
      className="bg-[#101823]/96 border border-sky-400/75 rounded-lg p-3 sm:p-3.5 shadow-2xl max-w-[330px] sm:max-w-[360px] animate-panel-in"
    >
      {/* Top Progress Row */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 text-sky-300 text-xs font-semibold">
          <GraduationCap className="w-4 h-4 shrink-0" />
          <span className="font-mono-tabular">
            Operação Guiada · {stepNumber}/{totalSteps}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="tutorial-manual-btn"
            onClick={() => onOpenTrainingModule(step.moduleId)}
            title="Abrir explicação completa na Central de Treinamento"
            className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-sky-200 transition-colors cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="tutorial-minimize-btn"
            onClick={onToggleMinimize}
            title="Recolher guia para ampliar visão do mapa"
            aria-label="Recolher guia"
            className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="tutorial-skip-btn"
            onClick={onSkip}
            title="Pular tutorial e jogar livremente"
            className="px-2 py-1 rounded hover:bg-slate-800 text-[11px] text-slate-400 hover:text-amber-300 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <SkipForward className="w-3 h-3" />
            <span>Pular</span>
          </button>
        </div>
      </div>

      {/* Slim progress bar */}
      <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden mb-2.5" aria-hidden="true">
        <div
          className="h-full bg-sky-400 transition-all duration-200"
          style={{ width: `${Math.max(8, pct)}%` }}
        />
      </div>

      <h3 className="font-display text-lg font-bold text-slate-100 leading-tight">
        {step.title}
      </h3>
      <p className="text-xs text-slate-200 leading-relaxed mt-1">
        {dynamicInstruction}
      </p>
      <p className="text-[11px] text-slate-400 leading-snug mt-1.5">
        {step.whyItMatters}
      </p>

      {/* Unavailable State Explanation or Action Failure Reason */}
      {(unavailableReason || progress.lastFeedback) && (
        <div
          data-testid="tutorial-unavailable-notice"
          className="mt-2 rounded bg-amber-950/50 border border-amber-500/50 px-2.5 py-1.5 text-[11px] text-amber-200 flex items-start gap-1.5 leading-snug"
        >
          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>{unavailableReason ?? progress.lastFeedback}</span>
        </div>
      )}

      {/* Optional direct quick-select mode button when applicable & not blocked */}
      {recommendedMode && !unavailableReason && (
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] text-sky-300/90 font-medium truncate">
            Meta: {step.shortObjective}
          </span>
          <button
            type="button"
            data-testid="tutorial-focus-mode-btn"
            onClick={() => onSelectMode(recommendedMode)}
            className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/60 text-sky-100 text-[11px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            Ativar ação
          </button>
        </div>
      )}
    </section>
  );
};
