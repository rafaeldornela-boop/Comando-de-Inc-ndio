import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Droplets,
  Flame,
  GraduationCap,
  HeartPulse,
  LifeBuoy,
  Play,
  RotateCcw,
  Shield,
  Users,
  Wind,
  X,
} from 'lucide-react';
import { TRAINING_MODULES, TrainingIconKey, TrainingModule } from '../game/trainingModules';
import { TUTORIAL_STEPS, TutorialProgress } from '../game/tutorial';

interface TrainingCenterModalProps {
  initialModuleId?: string;
  tutorialProgress: TutorialProgress;
  onClose: () => void;
  onStartGuidedMission: () => void;
  onRestartTutorial: () => void;
}

const TONE_CLASS: Record<TrainingModule['visualLegend'][number]['tone'], string> = {
  sky: 'border-sky-500/60 bg-sky-500/15 text-sky-200',
  amber: 'border-amber-500/60 bg-amber-500/15 text-amber-200',
  emerald: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200',
  red: 'border-red-500/60 bg-red-500/15 text-red-200',
  orange: 'border-orange-500/60 bg-orange-500/15 text-orange-200',
  cyan: 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200',
  violet: 'border-violet-500/60 bg-violet-500/15 text-violet-200',
  slate: 'border-slate-600 bg-slate-800/80 text-slate-300',
};

function renderModuleIcon(key: TrainingIconKey, className = 'w-4 h-4'): React.ReactNode {
  switch (key) {
    case 'users':
      return <Users className={className} />;
    case 'move':
      return <Activity className={className} />;
    case 'classes':
      return <Shield className={className} />;
    case 'extinguisher':
      return <Flame className={className} />;
    case 'water':
      return <Droplets className={className} />;
    case 'hazard':
      return <AlertTriangle className={className} />;
    case 'rescue':
      return <LifeBuoy className={className} />;
    case 'aph':
      return <HeartPulse className={className} />;
    case 'scba':
      return <Wind className={className} />;
    case 'finish':
      return <CheckCircle2 className={className} />;
    case 'campaign':
      return <Award className={className} />;
  }
}

export const TrainingCenterModal: React.FC<TrainingCenterModalProps> = ({
  initialModuleId,
  tutorialProgress,
  onClose,
  onStartGuidedMission,
  onRestartTutorial,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    initialModuleId ?? TRAINING_MODULES[0].id,
  );

  const activeModule = useMemo(
    () => TRAINING_MODULES.find((m) => m.id === selectedId) ?? TRAINING_MODULES[0],
    [selectedId],
  );

  const completedCount = tutorialProgress.completedStepIds.length;
  const totalTutorialSteps = TUTORIAL_STEPS.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="training-center-title"
      data-testid="training-center-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-[2px] p-2 sm:p-5 animate-panel-in"
    >
      <div className="w-full max-w-5xl h-[92vh] sm:h-[86vh] bg-[#0F151E] border border-slate-700/90 rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <header className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#131B26] border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-amber-500/15 border border-amber-500/50 flex items-center justify-center text-amber-300 shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="training-center-title"
                className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-100 leading-none truncate"
              >
                Central de Treinamento
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                Manual operacional interativo · {TRAINING_MODULES.length} módulos · Tutorial{' '}
                <span className="font-mono-tabular text-sky-300">
                  {completedCount}/{totalTutorialSteps}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="training-start-guided-btn"
              onClick={onStartGuidedMission}
              className="px-3 py-2 rounded-md bg-[#E5482E] hover:bg-[#DC3A20] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {completedCount > 0 && !tutorialProgress.completedAll
                  ? 'Continuar Operação Guiada'
                  : 'Iniciar Operação Guiada'}
              </span>
              <span className="sm:hidden">Guiada</span>
            </button>
            <button
              type="button"
              data-testid="training-restart-tutorial-btn"
              onClick={onRestartTutorial}
              title="Reiniciar progresso do tutorial progressivo"
              className="px-2.5 py-2 rounded-md bg-[#1A2432] hover:bg-[#233144] border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Reiniciar Tutorial</span>
            </button>
            <button
              type="button"
              data-testid="training-close-btn"
              onClick={onClose}
              aria-label="Fechar Central de Treinamento"
              className="w-9 h-9 rounded-md bg-[#1A2432] hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body: Left Module Navigation + Right Interactive Module View */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Mobile Horizontal Module Picker + Desktop Sidebar */}
          <nav
            aria-label="Módulos de treinamento"
            className="shrink-0 md:w-64 lg:w-72 bg-[#111822] border-b md:border-b-0 md:border-r border-slate-800 overflow-x-auto md:overflow-y-auto tactical-scroll p-2.5 sm:p-3 flex md:flex-col gap-1.5"
          >
            {TRAINING_MODULES.map((mod) => {
              const selected = mod.id === activeModule.id;
              const relatedDone =
                mod.relatedTutorialStepIds.length > 0 &&
                mod.relatedTutorialStepIds.every((sid) =>
                  tutorialProgress.completedStepIds.includes(sid as never),
                );
              return (
                <button
                  key={mod.id}
                  type="button"
                  data-testid={`training-module-${mod.id}`}
                  onClick={() => setSelectedId(mod.id)}
                  className={`text-left px-3 py-2.5 rounded-md border transition-colors cursor-pointer flex items-center gap-2.5 shrink-0 md:shrink min-h-[44px] ${
                    selected
                      ? 'bg-[#1B2737] border-sky-400/75 text-white'
                      : 'bg-transparent border-transparent text-slate-300 hover:bg-[#17202C] hover:text-white'
                  }`}
                >
                  <span
                    className={`shrink-0 ${selected ? 'text-sky-300' : 'text-slate-400'}`}
                    aria-hidden="true"
                  >
                    {renderModuleIcon(mod.icon, 'w-4 h-4')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold leading-tight whitespace-nowrap md:whitespace-normal truncate">
                      {String(mod.order).padStart(2, '0')}. {mod.shortTitle}
                    </div>
                  </div>
                  {relatedDone && (
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-emerald-400 shrink-0 hidden md:block"
                      aria-label="Praticado no tutorial"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Module Content Area */}
          <main className="flex-1 min-h-0 overflow-y-auto tactical-scroll p-4 sm:p-6 space-y-6">
            {/* Title & Summary */}
            <section className="border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2 text-xs text-sky-300 mb-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>
                  Módulo {String(activeModule.order).padStart(2, '0')} de {TRAINING_MODULES.length}
                </span>
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight leading-tight">
                {activeModule.title}
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed mt-2 max-w-3xl">
                {activeModule.summary}
              </p>
            </section>

            {/* Interactive Step-by-Step Usage Demonstration */}
            <section>
              <h4 className="font-display text-lg font-bold text-slate-100 mb-3">
                Como operar em campo
              </h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {activeModule.howToUse.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-[#141C27] border border-slate-800 rounded-md p-3.5 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-100 leading-snug">
                        {item.label}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono-tabular text-[11px]">
                        {item.keyHint && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200">
                            {item.keyHint}
                          </span>
                        )}
                        {item.cost && (
                          <span className="text-amber-300 font-semibold">{item.cost}</span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.outcome}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Visual Reference Symbols from Real Interface */}
            <section>
              <h4 className="font-display text-lg font-bold text-slate-100 mb-3">
                Leitura visual na interface
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeModule.visualLegend.map((entry, idx) => (
                  <div
                    key={idx}
                    className="bg-[#121923] border border-slate-800/90 rounded-md px-3.5 py-2.5 flex items-center gap-3"
                  >
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-semibold font-mono-tabular whitespace-nowrap shrink-0 ${
                        TONE_CLASS[entry.tone]
                      }`}
                    >
                      {entry.badge}
                    </span>
                    <span className="text-xs text-slate-300 leading-snug">{entry.meaning}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Real Limitations & Conditions */}
            <section className="bg-[#1A1612] border border-amber-500/40 rounded-md p-4">
              <div className="flex items-center gap-2 text-amber-300 font-display text-base font-bold mb-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Condições e Limitações Reais</span>
              </div>
              <ul className="space-y-1.5 text-xs text-amber-100/90 leading-relaxed">
                {activeModule.limitations.map((lim, idx) => (
                  <li key={idx}>• {lim}</li>
                ))}
              </ul>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
};
