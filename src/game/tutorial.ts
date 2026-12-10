import { getSelectedFirefighter, hasEquipment } from './actions';
import { isResupplyTile, manhattan } from './map';
import { ActionMode, TacticalGameState } from './types';
import { canHydrantSupplyTruck, getFirefighterHoseLine } from './water';

export type TutorialStepId =
  | 'select_firefighter'
  | 'move_and_ap'
  | 'use_extinguisher'
  | 'use_hose_line'
  | 'connect_hydrant'
  | 'isolate_hazard'
  | 'locate_victim'
  | 'aph_and_scba'
  | 'rescue_evacuate'
  | 'end_turn'
  | 'complete_operation'
  | 'campaign_report';

export interface TutorialStepDefinition {
  id: TutorialStepId;
  order: number;
  title: string;
  shortObjective: string;
  instruction: string;
  whyItMatters: string;
  /** Selector or testid hint for UI visual highlight (never blocks free play) */
  highlightTarget:
    | 'squad'
    | 'action-move'
    | 'action-extinguisher'
    | 'action-hose_line'
    | 'action-hose'
    | 'action-isolate'
    | 'action-inspect'
    | 'action-first_aid'
    | 'action-carry'
    | 'selected-scba-btn'
    | 'end-turn-btn'
    | 'outcome-station';
  recommendedMode?: ActionMode;
  moduleId: string;
}

export interface TutorialProgress {
  active: boolean;
  skipped: boolean;
  minimized: boolean;
  completedStepIds: TutorialStepId[];
  currentStepId: TutorialStepId | null;
  completedAll: boolean;
  /** Optional last failure explanation shown inline inside the guide */
  lastFeedback?: string | null;
}

export type TutorialEventKind =
  | 'select_firefighter'
  | 'move'
  | 'extinguisher'
  | 'hose_line'
  | 'hose'
  | 'hydrant_connected'
  | 'truck_refilled'
  | 'isolate'
  | 'protect'
  | 'inspect_victim'
  | 'thermal_victim'
  | 'first_aid'
  | 'toggle_scba'
  | 'carry_or_escort'
  | 'victim_rescued'
  | 'end_turn'
  | 'mission_completed'
  | 'opened_station';

export interface TutorialEvent {
  kind: TutorialEventKind;
  ok?: boolean;
  reason?: string;
}

export interface ContextualTutorialGuidance {
  step: TutorialStepDefinition;
  stepNumber: number;
  totalSteps: number;
  dynamicInstruction: string;
  highlightTarget: TutorialStepDefinition['highlightTarget'];
  recommendedMode?: ActionMode;
  unavailableReason: string | null;
}

export const TUTORIAL_STORAGE_KEY = 'comando_incendio_tutorial_v1';

export const TUTORIAL_STEPS: TutorialStepDefinition[] = [
  {
    id: 'select_firefighter',
    order: 1,
    title: 'Seleção da Guarnição',
    shortObjective: 'Selecione outro bombeiro da equipe',
    instruction:
      'Clique em outro integrante na barra da guarnição (ou use as teclas 1 a 4) para assumir o comando individual.',
    whyItMatters:
      'Cada bombeiro tem classe, equipamentos e 4 Pontos de Ação (PA) próprios para coordenar a operação.',
    highlightTarget: 'squad',
    moduleId: 'interface_selecao',
  },
  {
    id: 'move_and_ap',
    order: 2,
    title: 'Movimentação e Pontos de Ação',
    shortObjective: 'Desloque o bombeiro para uma célula azul',
    instruction:
      'Com o modo Mover [Q] ativo, clique em uma célula destacada em azul no mapa. Cada deslocamento consome Pontos de Ação (PA).',
    whyItMatters:
      'Os blocos coloridos no cartão do bombeiro indicam quantos PA restam no turno atual.',
    highlightTarget: 'action-move',
    recommendedMode: 'move',
    moduleId: 'movimentacao_pa',
  },
  {
    id: 'use_extinguisher',
    order: 3,
    title: 'Combate com Extintor Portátil',
    shortObjective: 'Use o Extintor [E] contra um foco próximo',
    instruction:
      'Aproxime-se de um foco de chamas e use Extintor [E] (1 PA). Ele funciona mesmo sem mangueira ou água da viatura.',
    whyItMatters:
      'Extintores têm cargas limitadas (recarregáveis na ABT), ideais para conter focos rápidos antes da linha pesada.',
    highlightTarget: 'action-extinguisher',
    recommendedMode: 'extinguisher',
    moduleId: 'equipamentos_combate',
  },
  {
    id: 'use_hose_line',
    order: 4,
    title: 'Linha de Mangueira e Pressurização',
    shortObjective: 'Estenda uma linha [H] e combata com Mangueira [W]',
    instruction:
      'Selecione um Combatente (Marcos), clique em Linha [H] e selecione a ABT-04 ou um Hidrante para estender a mangueira (até 8 células), depois use Mangueira [W].',
    whyItMatters:
      'A mangueira tem maior alcance e poder de supressão, mas exige linha conectada e consome água do reservatório.',
    highlightTarget: 'action-hose_line',
    recommendedMode: 'hose_line',
    moduleId: 'mangueiras_hidrantes',
  },
  {
    id: 'connect_hydrant',
    order: 5,
    title: 'Hidrantes e Abastecimento da ABT',
    shortObjective: 'Conecte um hidrante [H] para abastecimento contínuo',
    instruction:
      'Aproxime qualquer bombeiro de um hidrante na calçada e use Linha/Hidrante [H] (1 PA). Com ele conectado, puxe a adutora para reabastecer o tanque da ABT.',
    whyItMatters:
      'A ABT começa com 1.500 L. Hidrantes oferecem fluxo contínuo sem esgotar a reserva embarcada.',
    highlightTarget: 'action-hose_line',
    recommendedMode: 'hose_line',
    moduleId: 'mangueiras_hidrantes',
  },
  {
    id: 'isolate_hazard',
    order: 6,
    title: 'Riscos Ambientais e Contenção',
    shortObjective: 'Isole um risco [J] ou crie linha de contenção [Z]',
    instruction:
      'Aproxime-se de um quadro elétrico energizado, registro de gás ou inflamável e acione Isolar [J] (ou use Proteger [Z] para conter o avanço do fogo).',
    whyItMatters:
      'Água em piso energizado causa choques e vazamentos de gás podem explodir ao contato com chamas.',
    highlightTarget: 'action-isolate',
    recommendedMode: 'isolate',
    moduleId: 'riscos_ambientais',
  },
  {
    id: 'locate_victim',
    order: 7,
    title: 'Busca e Localização de Vítimas',
    shortObjective: 'Investigue um ponto suspeito (?) com Buscar [I] ou Térmica [T]',
    instruction:
      'Aproxime-se de um marcador "?" no interior e use Buscar [I] (ou Câmera Térmica [T] com Helena) para revelar o estado da vítima.',
    whyItMatters:
      'Alguns sinais são alarmes falsos; inspecionar confirma comportamento, condição aparente e necessidades reais.',
    highlightTarget: 'action-inspect',
    recommendedMode: 'inspect',
    moduleId: 'busca_salvamento',
  },
  {
    id: 'aph_and_scba',
    order: 8,
    title: 'Triagem APH e Proteção Respiratória (EPR)',
    shortObjective: 'Realize Triagem/APH [F] ou gerencie o EPR em fumaça',
    instruction:
      'Com um bombeiro próximo à vítima revelada, use APH [F] para triagem, controle de hemorragia e estabilização. Acompanhe o botão de EPR ao atuar sob fumaça.',
    whyItMatters:
      'Especialistas em APH (Beatriz) estabilizam mais rápido e preparam a vítima para transporte com custo reduzido.',
    highlightTarget: 'action-first_aid',
    recommendedMode: 'first_aid',
    moduleId: 'aph_triagem',
  },
  {
    id: 'rescue_evacuate',
    order: 9,
    title: 'Resgate, Condução e Evacuação',
    shortObjective: 'Conduza ou carregue uma vítima [C] até a Zona Segura',
    instruction:
      'Use Evacuar [C] junto a uma vítima revelada para conduzi-la a pé (se cooperativa) ou carregá-la (se incapacitada) até a Zona Segura / Triagem APH.',
    whyItMatters:
      'Vítimas presas em escombros precisam de desencarceramento [B] antes; abandonar vítimas em fumaça agrava seu quadro.',
    highlightTarget: 'action-carry',
    recommendedMode: 'carry',
    moduleId: 'busca_salvamento',
  },
  {
    id: 'end_turn',
    order: 10,
    title: 'Encerrar Turno e Evolução do Ambiente',
    shortObjective: 'Encerre o turno [Espaço] e observe a evolução',
    instruction:
      'Quando distribuir os PA da guarnição, clique em Encerrar Turno (ou pressione Espaço). Fogo, fumaça, calor e vítimas evoluem a cada ciclo.',
    whyItMatters:
      'No turno seguinte os PA são restaurados conforme a condição operacional e fadiga de cada bombeiro.',
    highlightTarget: 'end-turn-btn',
    moduleId: 'encerramento_ocorrencias',
  },
  {
    id: 'complete_operation',
    order: 11,
    title: 'Controle Total da Ocorrência',
    shortObjective: 'Salve todas as vítimas e extinga todos os focos ativos',
    instruction:
      'Coordene combate, isolamento de riscos e evacuação até que todos os focos estejam extintos e todas as vítimas estejam na Zona Segura.',
    whyItMatters:
      'A operação só termina quando não há mais chamas ativas nem vítimas pendentes no interior.',
    highlightTarget: 'end-turn-btn',
    moduleId: 'encerramento_ocorrencias',
  },
  {
    id: 'campaign_report',
    order: 12,
    title: 'Relatório Final e Progressão da Campanha',
    shortObjective: 'Analise o relatório final e acesse o Quartel (Estação 01)',
    instruction:
      'Ao concluir a ocorrência, confira a nota de comando, XP individual e consequências humanas, e clique em Voltar ao Quartel para evoluir classes e habilidades.',
    whyItMatters:
      'Decisões em campo geram XP, reputação e necessidade de tratamento médico entre os chamados.',
    highlightTarget: 'outcome-station',
    moduleId: 'campanha_progressao',
  },
];

export function getTutorialStepById(id: TutorialStepId | null): TutorialStepDefinition | null {
  if (!id) return null;
  return TUTORIAL_STEPS.find((s) => s.id === id) ?? null;
}

export function findNextIncompleteStepId(completed: TutorialStepId[]): TutorialStepId | null {
  const doneSet = new Set(completed);
  for (const step of TUTORIAL_STEPS) {
    if (!doneSet.has(step.id)) return step.id;
  }
  return null;
}

export function createInitialTutorialProgress(startActive = true): TutorialProgress {
  return {
    active: startActive,
    skipped: false,
    minimized: false,
    completedStepIds: [],
    currentStepId: TUTORIAL_STEPS[0].id,
    completedAll: false,
    lastFeedback: null,
  };
}

export function loadTutorialProgress(): TutorialProgress {
  const fallback = createInitialTutorialProgress(true);
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<TutorialProgress>;
    const validIds = new Set(TUTORIAL_STEPS.map((s) => s.id));
    const completed = Array.isArray(parsed.completedStepIds)
      ? parsed.completedStepIds.filter((id): id is TutorialStepId => validIds.has(id as TutorialStepId))
      : [];
    const nextStep = findNextIncompleteStepId(completed);
    const completedAll = nextStep === null || Boolean(parsed.completedAll);
    return {
      active: Boolean(parsed.active) && !parsed.skipped && !completedAll,
      skipped: Boolean(parsed.skipped),
      minimized: Boolean(parsed.minimized),
      completedStepIds: completed,
      currentStepId: completedAll ? null : nextStep,
      completedAll,
      lastFeedback: null,
    };
  } catch {
    return fallback;
  }
}

export function saveTutorialProgress(progress: TutorialProgress): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const { lastFeedback: _omit, ...persistable } = progress;
    window.localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(persistable));
  } catch {
    // Ignore storage quota errors
  }
}

export function skipTutorial(progress: TutorialProgress): TutorialProgress {
  return {
    ...progress,
    active: false,
    skipped: true,
    lastFeedback: null,
  };
}

export function restartTutorial(): TutorialProgress {
  return createInitialTutorialProgress(true);
}

export function resumeTutorial(progress: TutorialProgress): TutorialProgress {
  const next = findNextIncompleteStepId(progress.completedStepIds);
  if (!next) {
    return restartTutorial();
  }
  return {
    ...progress,
    active: true,
    skipped: false,
    minimized: false,
    currentStepId: next,
    completedAll: false,
    lastFeedback: null,
  };
}

export function toggleTutorialMinimized(progress: TutorialProgress): TutorialProgress {
  return {
    ...progress,
    minimized: !progress.minimized,
  };
}

function stepMatchesEvent(stepId: TutorialStepId, event: TutorialEvent, state?: TacticalGameState): boolean {
  switch (stepId) {
    case 'select_firefighter':
      return event.kind === 'select_firefighter';
    case 'move_and_ap':
      return event.kind === 'move' && event.ok !== false;
    case 'use_extinguisher':
      return event.kind === 'extinguisher' && event.ok !== false;
    case 'use_hose_line':
      return (event.kind === 'hose' || event.kind === 'hose_line') && event.ok !== false;
    case 'connect_hydrant':
      return (
        (event.kind === 'hydrant_connected' || event.kind === 'truck_refilled') &&
        event.ok !== false
      );
    case 'isolate_hazard':
      return (event.kind === 'isolate' || event.kind === 'protect') && event.ok !== false;
    case 'locate_victim':
      return (event.kind === 'inspect_victim' || event.kind === 'thermal_victim') && event.ok !== false;
    case 'aph_and_scba':
      return (event.kind === 'first_aid' || event.kind === 'toggle_scba') && event.ok !== false;
    case 'rescue_evacuate':
      return (event.kind === 'carry_or_escort' || event.kind === 'victim_rescued') && event.ok !== false;
    case 'end_turn':
      return event.kind === 'end_turn';
    case 'complete_operation':
      return (
        event.kind === 'mission_completed' ||
        state?.phase === 'victory' ||
        state?.phase === 'defeat'
      );
    case 'campaign_report':
      return event.kind === 'opened_station';
  }
}

/**
 * Evaluates a real player event against the tutorial progress.
 * - Never repeats already-completed steps.
 * - Can also credit milestones achieved organically while playing freely.
 * - Records clear explanation when an attempted action fails during the active step.
 */
export function evaluateTutorialEvent(
  progress: TutorialProgress,
  event: TutorialEvent,
  state?: TacticalGameState,
): TutorialProgress {
  if (progress.completedAll) return progress;

  // If the attempted action failed, inform the player inside the guide without advancing
  if (event.ok === false) {
    if (!progress.active) return progress;
    return {
      ...progress,
      lastFeedback: event.reason ?? 'Ação indisponível nesta posição ou sem PA suficientes.',
    };
  }

  const completedSet = new Set<TutorialStepId>(progress.completedStepIds);
  let changed = false;

  // Credit any step whose real condition was fulfilled (so completed mechanics never repeat)
  for (const step of TUTORIAL_STEPS) {
    if (completedSet.has(step.id)) continue;
    // Only auto-credit out-of-order gameplay steps once active or during free play,
    // except 'select_firefighter' & 'move_and_ap' which are core early steps.
    if (stepMatchesEvent(step.id, event, state)) {
      // Keep select_firefighter and move_and_ap strictly accurate, and credit any mechanic performed for real
      if (step.id === progress.currentStepId || step.order >= 3) {
        completedSet.add(step.id);
        changed = true;
      } else if (!progress.active) {
        completedSet.add(step.id);
        changed = true;
      }
    }
  }

  if (!changed) {
    return progress.lastFeedback ? { ...progress, lastFeedback: null } : progress;
  }

  const orderedCompleted = TUTORIAL_STEPS.map((s) => s.id).filter((id) => completedSet.has(id));
  const nextStep = findNextIncompleteStepId(orderedCompleted);
  const completedAll = nextStep === null;

  return {
    ...progress,
    completedStepIds: orderedCompleted,
    currentStepId: nextStep,
    completedAll,
    active: completedAll ? false : progress.active,
    lastFeedback: null,
  };
}

/**
 * Computes state-aware guidance for the current tutorial step so the guide NEVER
 * instructs an action that is currently impossible for the selected firefighter.
 */
export function getContextualTutorialGuidance(
  progress: TutorialProgress,
  state: TacticalGameState,
): ContextualTutorialGuidance | null {
  if (!progress.active || progress.skipped || progress.completedAll || !progress.currentStepId) {
    return null;
  }
  const step = getTutorialStepById(progress.currentStepId);
  if (!step) return null;

  const selectedFf = getSelectedFirefighter(state) ?? state.firefighters[0];
  let dynamicInstruction = step.instruction;
  let highlightTarget = step.highlightTarget;
  let recommendedMode = step.recommendedMode;
  let unavailableReason: string | null = null;

  if (state.phase === 'victory' || state.phase === 'defeat') {
    const reportStep = getTutorialStepById('campaign_report')!;
    return {
      step: reportStep,
      stepNumber: reportStep.order,
      totalSteps: TUTORIAL_STEPS.length,
      dynamicInstruction: reportStep.instruction,
      highlightTarget: 'outcome-station',
      unavailableReason: null,
    };
  }

  if (selectedFf && selectedFf.status === 'incapacitated') {
    unavailableReason = `${selectedFf.name} está incapacitado(a). Selecione outro bombeiro ativo (1–4).`;
    highlightTarget = 'squad';
  } else if (selectedFf && selectedFf.ap <= 0 && step.id !== 'end_turn' && step.id !== 'select_firefighter') {
    const otherWithAp = state.firefighters.find(
      (f) => f.id !== selectedFf.id && f.status !== 'incapacitated' && f.ap > 0,
    );
    if (otherWithAp) {
      unavailableReason = `${selectedFf.name} está sem PA neste turno. Selecione ${otherWithAp.name} ou encerre o turno.`;
      highlightTarget = 'squad';
    } else {
      unavailableReason = 'Toda a guarnição gastou os PA. Encerre o turno [Espaço] para restaurar as ações.';
      highlightTarget = 'end-turn-btn';
    }
  } else if (selectedFf) {
    // Step-specific live state awareness
    if (step.id === 'use_extinguisher') {
      const hasExt = hasEquipment(selectedFf, 'extinguisher');
      if (!hasExt) {
        if (isResupplyTile(state, selectedFf.pos)) {
          unavailableReason = `${selectedFf.name} está sem carga de extintor. Reabasteça na ABT [U] ou selecione outro bombeiro.`;
        } else {
          unavailableReason = `${selectedFf.name} está sem carga de extintor. Selecione outro integrante ou reabasteça na ABT.`;
          highlightTarget = 'squad';
        }
      } else {
        const hasAdjacentFire = state.tiles.some((row) =>
          row.some((t) => (t.fire > 0 || t.ember) && manhattan(selectedFf.pos, { x: t.x, y: t.y }) <= 1),
        );
        if (!hasAdjacentFire) {
          dynamicInstruction =
            'Aproxime o bombeiro de um foco de incêndio (Mover [Q]) e, ao lado das chamas, acione Extintor [E] (1 PA).';
          highlightTarget = 'action-move';
          recommendedMode = 'move';
        }
      }
    } else if (step.id === 'use_hose_line') {
      const hasHose = hasEquipment(selectedFf, 'hose');
      const hoseOwner = state.firefighters.find(
        (f) => f.status !== 'incapacitated' && hasEquipment(f, 'hose'),
      );
      if (!hasHose) {
        unavailableReason = hoseOwner
          ? `${selectedFf.name} não porta mangueira. Selecione ${hoseOwner.name} para operar a linha hidráulica.`
          : 'Nenhum bombeiro ativo porta mangueira neste momento.';
        highlightTarget = 'squad';
      } else {
        const line = getFirefighterHoseLine(state, selectedFf.id);
        if (line && line.status === 'connected') {
          dynamicInstruction =
            'Linha pressurizada pronta! Agora selecione Mangueira [W] e clique em um foco em linha reta para combater o incêndio.';
          highlightTarget = 'action-hose';
          recommendedMode = 'hose';
        }
      }
    } else if (step.id === 'connect_hydrant') {
      const nearHydrant = state.waterSystem.hydrants.find(
        (h) => h.operational && manhattan(selectedFf.pos, h.pos) <= 1,
      );
      const connectedCanRefill = state.waterSystem.hydrants.find(
        (h) => h.operational && h.connected && canHydrantSupplyTruck(state, h),
      );
      if (!nearHydrant && !connectedCanRefill) {
        dynamicInstruction =
          'Mova um bombeiro até ficar ao lado de um hidrante amarelo na área externa e então clique em Linha/Hidrante [H].';
        highlightTarget = 'action-move';
        recommendedMode = 'move';
      }
    } else if (step.id === 'locate_victim') {
      const hasThermal = hasEquipment(selectedFf, 'thermal_camera');
      const hasUnrevealedNear = state.pois.some(
        (p) => !p.revealed && !p.rescued && !p.lost && manhattan(selectedFf.pos, p.pos) <= 1,
      );
      if (!hasUnrevealedNear && !hasThermal) {
        dynamicInstruction =
          'Entre no imóvel em direção a um ponto suspeito (?) ou selecione Helena (2) para usar a Câmera Térmica [T].';
        highlightTarget = 'action-move';
        recommendedMode = 'move';
      }
    } else if (step.id === 'aph_and_scba') {
      const hasRevealedVictimNear = state.pois.some(
        (p) =>
          p.kind === 'victim' &&
          p.revealed &&
          !p.rescued &&
          !p.lost &&
          manhattan(selectedFf.pos, p.pos) <= 1,
      );
      if (!hasRevealedVictimNear) {
        dynamicInstruction =
          'Aproxime-se de uma vítima revelada para aplicar APH [F] (preferencialmente com Beatriz), ou clique no botão de EPR para testar a proteção respiratória.';
      }
    } else if (step.id === 'rescue_evacuate') {
      const carryingOrEscorting = Boolean(selectedFf.carryingId || selectedFf.escortingVictimId);
      if (carryingOrEscorting) {
        dynamicInstruction =
          'Vítima sob sua condução! Mova o bombeiro até a Zona Segura / Triagem APH (próximo à viatura) para concluir o resgate.';
        highlightTarget = 'action-move';
        recommendedMode = 'move';
      }
    }
  }

  return {
    step,
    stepNumber: step.order,
    totalSteps: TUTORIAL_STEPS.length,
    dynamicInstruction,
    highlightTarget,
    recommendedMode,
    unavailableReason,
  };
}
