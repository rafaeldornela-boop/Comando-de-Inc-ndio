import { computeFirefighterOperationalCondition, FF_CONDITION_LABEL } from './humanFactors';
import { getEdge, inBounds, isSafeZoneTile, manhattan, posEqual } from './map';
import {
  ActionResult,
  CommandCenterState,
  EquipmentKind,
  Firefighter,
  GridPos,
  InformationCertainty,
  MissionConfig,
  OperationalOrder,
  OperationalOrderKind,
  OperationalPriorityId,
  OperationalTimelineEntry,
  OperationsState,
  OrderScope,
  PostOperationCommandEvaluation,
  PriorityEvaluationItem,
  RadioMessage,
  RadioSender,
  SituationalAwarenessSnapshot,
  SituationalIntelItem,
  TacticalGameState,
  TimelineEventCategory,
  TraceabilityDecision,
  TurnEvent,
} from './types';
import { getFirefighterHoseLine, validateHoseWaterDelivery, WATER_CONFIG } from './water';

/* =========================================================================
   1. CATALOGS — ORDERS, PRIORITIES, EPISTEMIC CERTAINTY & TIMELINE LABELS
   ========================================================================= */

export interface OrderCatalogEntry {
  kind: OperationalOrderKind;
  label: string;
  shortLabel: string;
  description: string;
  alignedPriorities: OperationalPriorityId[];
  radioAck: string;
}

export const ORDER_CATALOG: Record<OperationalOrderKind, OrderCatalogEntry> = {
  avancar: {
    kind: 'avancar',
    label: 'Avançar para posição',
    shortLabel: 'Avançar',
    description: 'Deslocar militar ou equipe até a posição/setor designado respeitando acessos e PA.',
    alignedPriorities: ['salvamento_vitimas', 'contencao_propagacao'],
    radioAck: 'Ciente, Comandante. Avançando para o setor designado.',
  },
  investigar: {
    kind: 'investigar',
    label: 'Investigar ambiente / ocorrência',
    shortLabel: 'Investigar',
    description: 'Reconhecer setor não verificado, usar câmera térmica ou checar pontos de interesse.',
    alignedPriorities: ['salvamento_vitimas', 'controle_riscos'],
    radioAck: 'Positivo, Comandante. Iniciando reconhecimento do ambiente.',
  },
  combater_incendio: {
    kind: 'combater_incendio',
    label: 'Combater incêndio',
    shortLabel: 'Combater fogo',
    description: 'Atacar focos ativos com linha de mangueira pressurizada ou extintor portátil.',
    alignedPriorities: ['contencao_propagacao', 'protecao_vizinhos'],
    radioAck: 'Entendido, Comandante. Engajando no combate direto às chamas.',
  },
  ventilar: {
    kind: 'ventilar',
    label: 'Ventilar ambiente',
    shortLabel: 'Ventilar',
    description: 'Abrir janelas ou portas táticas para dissipar fumaça e reduzir acúmulo térmico.',
    alignedPriorities: ['protecao_equipe', 'salvamento_vitimas'],
    radioAck: 'Ciente, Comandante. Preparando abertura para ventilação tática.',
  },
  resgatar_vitima: {
    kind: 'resgatar_vitima',
    label: 'Resgatar vítima',
    shortLabel: 'Resgatar',
    description: 'Aproximar-se, estabilizar, conduzir ou transportar vítima localizada até a Zona Segura.',
    alignedPriorities: ['salvamento_vitimas'],
    radioAck: 'Positivo, Comandante. Prioridade total na busca e retirada de vítima.',
  },
  isolar_risco: {
    kind: 'isolar_risco',
    label: 'Isolar área de risco',
    shortLabel: 'Isolar risco',
    description: 'Desligar quadro elétrico, fechar válvula de gás/combustível ou neutralizar inflamável.',
    alignedPriorities: ['controle_riscos', 'protecao_equipe'],
    radioAck: 'Ciente, Comandante. Deslocando para isolamento do risco secundário.',
  },
  montar_linha: {
    kind: 'montar_linha',
    label: 'Montar / reposicionar linha de mangueira',
    shortLabel: 'Montar linha',
    description: 'Acoplar hidrante, estabelecer ou reconectar linha de ataque ligada à ABT ou hidrante.',
    alignedPriorities: ['contencao_propagacao', 'protecao_vizinhos'],
    radioAck: 'Entendido, Comandante. Estabelecendo linha de mangueira e suprimento.',
  },
  proteger_exposicao: {
    kind: 'proteger_exposicao',
    label: 'Proteger exposição',
    shortLabel: 'Proteger exp.',
    description: 'Criar cortina/linha de contenção em passagens ou divisas para proteger estruturas e vizinhos.',
    alignedPriorities: ['protecao_vizinhos', 'contencao_propagacao'],
    radioAck: 'Positivo, Comandante. Estabelecendo linha de proteção contra propagação.',
  },
  recuar_evacuar: {
    kind: 'recuar_evacuar',
    label: 'Recuar / evacuar',
    shortLabel: 'Recuar',
    description: 'Retornar à Zona Segura para recomposição de EPR, atendimento ou saída de zona crítica.',
    alignedPriorities: ['protecao_equipe'],
    radioAck: 'Ciente, Comandante. Iniciando recuo controlado para a Zona Segura.',
  },
  aguardar: {
    kind: 'aguardar',
    label: 'Aguardar instruções',
    shortLabel: 'Aguardar',
    description: 'Manter posição atual em prontidão aguardando nova determinação do comando.',
    alignedPriorities: ['protecao_equipe'],
    radioAck: 'QSL, Comandante. Mantendo posição em prontidão.',
  },
};

export const ORDER_KIND_LIST: OperationalOrderKind[] = [
  'resgatar_vitima',
  'combater_incendio',
  'montar_linha',
  'investigar',
  'isolar_risco',
  'proteger_exposicao',
  'ventilar',
  'avancar',
  'recuar_evacuar',
  'aguardar',
];

export interface PriorityCatalogEntry {
  id: OperationalPriorityId;
  label: string;
  shortLabel: string;
  description: string;
  recommendedOrders: OperationalOrderKind[];
}

export const PRIORITY_CATALOG: Record<OperationalPriorityId, PriorityCatalogEntry> = {
  salvamento_vitimas: {
    id: 'salvamento_vitimas',
    label: 'Salvamento de vítimas',
    shortLabel: 'Salvamento',
    description: 'Priorizar busca ativa, triagem APH e evacuação segura de pessoas em risco.',
    recommendedOrders: ['resgatar_vitima', 'investigar', 'ventilar', 'avancar'],
  },
  protecao_equipe: {
    id: 'protecao_equipe',
    label: 'Proteção de vidas e equipes',
    shortLabel: 'Seg. Equipe',
    description: 'Preservar integridade da guarnição, monitorar EPR, calor extremo e evacuação preventiva.',
    recommendedOrders: ['recuar_evacuar', 'ventilar', 'isolar_risco', 'aguardar'],
  },
  contencao_propagacao: {
    id: 'contencao_propagacao',
    label: 'Contenção da propagação',
    shortLabel: 'Contenção',
    description: 'Estabelecer linhas pressurizadas e conter o avanço das chamas entre compartimentos.',
    recommendedOrders: ['montar_linha', 'combater_incendio', 'proteger_exposicao', 'avancar'],
  },
  protecao_vizinhos: {
    id: 'protecao_vizinhos',
    label: 'Proteção de imóveis vizinhos',
    shortLabel: 'Vizinhos',
    description: 'Blindar divisas e fachadas adjacentes contra radiação térmica e propagação lateral.',
    recommendedOrders: ['proteger_exposicao', 'montar_linha', 'combater_incendio'],
  },
  controle_riscos: {
    id: 'controle_riscos',
    label: 'Controle de riscos secundários',
    shortLabel: 'Riscos Sec.',
    description: 'Isolar energia elétrica, registros de gás e inflamáveis antes de ignição ou explosão.',
    recommendedOrders: ['isolar_risco', 'investigar', 'ventilar'],
  },
};

export const PRIORITY_LIST: OperationalPriorityId[] = [
  'salvamento_vitimas',
  'protecao_equipe',
  'contencao_propagacao',
  'protecao_vizinhos',
  'controle_riscos',
];

export const CERTAINTY_META: Record<
  InformationCertainty,
  { label: string; shortLabel: string; badgeClass: string; description: string }
> = {
  observada: {
    label: 'Informação observada diretamente',
    shortLabel: 'Observada',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    description: 'Dentro da linha de visão atual de um bombeiro operacional.',
  },
  confirmada: {
    label: 'Informação confirmada',
    shortLabel: 'Confirmada',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    description: 'Verificada em campo pela guarnição (confirmando ou desmentindo o despacho).',
  },
  relatada: {
    label: 'Informação relatada por bombeiro',
    shortLabel: 'Relatada',
    badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    description: 'Detectada por câmera térmica, detector multigás ou setor já inspecionado fora da visão atual.',
  },
  suspeita: {
    label: 'Suspeita ainda não confirmada',
    shortLabel: 'Suspeita',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    description: 'Relato preliminar do despacho ou testemunha ainda pendente de verificação em campo.',
  },
  nao_investigada: {
    label: 'Área não investigada',
    shortLabel: 'Não investigada',
    badgeClass: 'bg-slate-700/60 text-slate-300 border-slate-600/60',
    description: 'Ambiente ainda sem contato visual ou varredura técnica da guarnição.',
  },
};

export const TIMELINE_CATEGORY_LABEL: Record<TimelineEventCategory, string> = {
  chegada: 'Chegada',
  foco_identificado: 'Foco Identificado',
  vitima_localizada: 'Vítima Localizada',
  ordem_iniciada: 'Ordem Emitida',
  ordem_concluida: 'Ordem Concluída',
  propagacao: 'Propagação / Fogo',
  acidente_ferimento: 'Ferimento / Risco',
  colapso: 'Colapso / Desabamento',
  reforco: 'Apoio / Reforço',
  incendio_controlado: 'Fogo Controlado',
  encerramento: 'Encerramento',
};

/* =========================================================================
   2. PURE INTERNAL HELPERS (NO CIRCULAR IMPORTS)
   ========================================================================= */

export function formatCommandClock(baseCallTime: string, turn: number): string {
  const parts = baseCallTime.split(':').map((n) => Number(n));
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return `T${String(turn).padStart(2, '0')}`;
  }
  const totalMinutes = parts[0] * 60 + parts[1] + Math.max(0, turn) * 2;
  const hh = Math.floor((totalMinutes / 60) % 24);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function pushCommandRadio(
  ops: OperationsState,
  turn: number,
  sender: RadioSender,
  senderLabel: string,
  text: string,
  severity: RadioMessage['severity'] = 'info',
  pos?: GridPos,
): OperationsState {
  if (ops.radioMessages.some((m) => m.turn === turn && m.sender === sender && m.text === text)) {
    return ops;
  }
  const msg: RadioMessage = {
    id: `rad_cmd_${turn}_${ops.radioMessages.length + 1}_${sender}`,
    turn,
    timestamp: formatCommandClock(ops.dispatch.callTime, turn),
    sender,
    senderLabel,
    text,
    severity,
    pos,
    unread: true,
  };
  return {
    ...ops,
    radioMessages: [msg, ...ops.radioMessages].slice(0, 50),
  };
}

function pushCommandDecision(
  ops: OperationsState,
  turn: number,
  category: TraceabilityDecision['category'],
  summary: string,
): OperationsState {
  if (ops.decisionsLog.some((d) => d.turn === turn && d.summary === summary)) {
    return ops;
  }
  const entry: TraceabilityDecision = {
    id: `dec_cmd_${turn}_${ops.decisionsLog.length + 1}`,
    turn,
    category,
    summary,
  };
  return {
    ...ops,
    decisionsLog: [...ops.decisionsLog, entry].slice(-60),
  };
}

function ffHasEquipment(ff: Firefighter, kind: EquipmentKind): boolean {
  return ff.equipment.some((e) => e.kind === kind && (e.charges === undefined || e.charges > 0));
}

function getRoomName(mission: MissionConfig, roomId: string): string {
  return mission.rooms.find((r) => r.id === roomId)?.name ?? roomId;
}

export function ensureCommandState(state: TacticalGameState): CommandCenterState {
  if (state.operations?.command) {
    return state.operations.command;
  }
  return createInitialCommandState(
    state.mission,
    state.firefighters,
    state.operations?.dispatch.callTime ?? '19:30',
  );
}

export function createInitialCommandState(
  mission: MissionConfig,
  firefighters: Firefighter[],
  callTime: string,
): CommandCenterState {
  const defaultPriorities: OperationalPriorityId[] = mission.hasNeighborExposure
    ? ['salvamento_vitimas', 'protecao_vizinhos', 'protecao_equipe']
    : ['salvamento_vitimas', 'protecao_equipe'];

  const arrivalEntry: OperationalTimelineEntry = {
    id: 'tl_arrival_0',
    turn: 1,
    timestamp: formatCommandClock(callTime, 1),
    category: 'chegada',
    title: 'Chegada da guarnição ao local',
    detail: `ABT-04 e ${firefighters.length} bombeiros (${firefighters.map((f) => f.callsign).join(', ')}) posicionados na Zona Segura.`,
    severity: 'info',
    actor: 'Comando',
    dedupeKey: 'arrival_initial',
  };

  return {
    orders: [],
    priorities: defaultPriorities,
    timeline: [arrivalEntry],
    orderSeq: 0,
    firstFireIdentified: false,
    fireControlRecorded: false,
    priorityAlignedActions: 0,
    priorityDecisionsCount: 0,
  };
}

export function appendTimelineEntry(
  ops: OperationsState,
  entry: Omit<OperationalTimelineEntry, 'id' | 'timestamp'>,
): OperationsState {
  const currentCmd = ops.command ?? {
    orders: [],
    priorities: ['salvamento_vitimas', 'protecao_equipe'] as OperationalPriorityId[],
    timeline: [],
    orderSeq: 0,
    firstFireIdentified: false,
    fireControlRecorded: false,
    priorityAlignedActions: 0,
    priorityDecisionsCount: 0,
  };

  if (currentCmd.timeline.some((t) => t.dedupeKey === entry.dedupeKey)) {
    return ops;
  }

  const fullEntry: OperationalTimelineEntry = {
    ...entry,
    id: `tl_${entry.turn}_${currentCmd.timeline.length + 1}_${entry.category}`,
    timestamp: formatCommandClock(ops.dispatch.callTime, entry.turn),
  };

  return {
    ...ops,
    command: {
      ...currentCmd,
      timeline: [...currentCmd.timeline, fullEntry].slice(-80),
    },
  };
}

/* =========================================================================
   3. OPERATIONAL PRIORITIES
   ========================================================================= */

export function setOperationalPriorities(
  state: TacticalGameState,
  priorities: OperationalPriorityId[],
): ActionResult {
  if (!state.operations) {
    return { state, ok: false, message: 'Central de comando indisponível.' };
  }
  const unique = Array.from(new Set(priorities)).filter((p) => Boolean(PRIORITY_CATALOG[p]));
  if (unique.length === 0) {
    return { state, ok: false, message: 'Defina pelo menos uma prioridade operacional.' };
  }
  const clamped = unique.slice(0, 3);
  const cmd = ensureCommandState(state);
  const labels = clamped.map((p, idx) => `${idx + 1}º ${PRIORITY_CATALOG[p].shortLabel}`).join(' · ');

  let nextOps: OperationsState = {
    ...state.operations,
    command: {
      ...cmd,
      priorities: clamped,
      priorityDecisionsCount: cmd.priorityDecisionsCount + 1,
      orders: cmd.orders.map((ord) => ({
        ...ord,
        alignedPriority: findAlignedPriority(ord.kind, clamped),
      })),
    },
  };

  const msg = `Prioridades operacionais atualizadas: ${labels}.`;
  nextOps = pushCommandDecision(nextOps, state.turn, 'tatica', msg);
  nextOps = pushCommandRadio(
    nextOps,
    state.turn,
    'guarnicao',
    'Comando · Diretriz',
    `Atenção guarnição, prioridades definidas: ${labels}.`,
    'info',
  );

  return {
    state: {
      ...state,
      operations: nextOps,
      actionLog: [msg, ...state.actionLog].slice(0, 18),
    },
    ok: true,
    message: msg,
    sound: 'support',
  };
}

export function findAlignedPriority(
  kind: OperationalOrderKind,
  priorities: OperationalPriorityId[],
): OperationalPriorityId | undefined {
  const entry = ORDER_CATALOG[kind];
  for (const prio of priorities) {
    if (entry.alignedPriorities.includes(prio)) return prio;
  }
  return undefined;
}

export function getPriorityRankedOrderKinds(
  priorities: OperationalPriorityId[],
): OperationalOrderKind[] {
  const scored = ORDER_KIND_LIST.map((kind, baseIdx) => {
    const entry = ORDER_CATALOG[kind];
    let bestRank = 99;
    let bestSubRank = 99;
    priorities.forEach((p, idx) => {
      const recIdx = PRIORITY_CATALOG[p].recommendedOrders.indexOf(kind);
      if (recIdx >= 0 || entry.alignedPriorities.includes(p)) {
        const sub = recIdx >= 0 ? recIdx : 50;
        if (idx < bestRank || (idx === bestRank && sub < bestSubRank)) {
          bestRank = idx;
          bestSubRank = sub;
        }
      }
    });
    return { kind, bestRank, bestSubRank, baseIdx };
  });
  scored.sort(
    (a, b) => a.bestRank - b.bestRank || a.bestSubRank - b.bestSubRank || a.baseIdx - b.baseIdx,
  );
  return scored.map((s) => s.kind);
}

/* =========================================================================
   4. ORDER VALIDATION, ISSUANCE, MODIFICATION & CANCELLATION
   ========================================================================= */

export interface OrderValidationResult {
  canIssue: boolean;
  initialStatus: 'pending' | 'blocked';
  reason?: string;
}

/**
 * Validates an order against REAL firefighter status, equipment, water supply,
 * and perceived environment — without leaking hidden unperceived information!
 */
export function validateOrderForFirefighter(
  state: TacticalGameState,
  ff: Firefighter,
  kind: OperationalOrderKind,
  targetPos?: GridPos,
): OrderValidationResult {
  if (ff.status === 'incapacitated') {
    return {
      canIssue: false,
      initialStatus: 'blocked',
      reason: `${ff.callsign} está incapacitado e não pode receber ordens operacionais.`,
    };
  }

  if (targetPos && !inBounds(state, targetPos.x, targetPos.y)) {
    return {
      canIssue: false,
      initialStatus: 'blocked',
      reason: 'Posição alvo fora dos limites do cenário.',
    };
  }

  if (kind === 'montar_linha') {
    if (!ffHasEquipment(ff, 'hose')) {
      return {
        canIssue: false,
        initialStatus: 'blocked',
        reason: `${ff.callsign} não possui mangueira equipada para montar ou reposicionar linha.`,
      };
    }
  }

  if (kind === 'combater_incendio') {
    const hasHose = ffHasEquipment(ff, 'hose');
    const hasExt = ffHasEquipment(ff, 'extinguisher');
    if (!hasHose && !hasExt) {
      return {
        canIssue: false,
        initialStatus: 'blocked',
        reason: `${ff.callsign} não possui mangueira nem extintor com cargas para combater incêndio.`,
      };
    }
    if (hasHose && !hasExt) {
      const delivery = validateHoseWaterDelivery(
        state,
        ff.id,
        WATER_CONFIG.hoseAttackWaterLiters,
        WATER_CONFIG.hoseAttackFlowDemandLpm,
      );
      if (!delivery.ok) {
        return {
          canIssue: true,
          initialStatus: 'blocked',
          reason: `Linha indisponível: ${delivery.reason}`,
        };
      }
    }
  }

  if (kind === 'proteger_exposicao') {
    const hasHose = ffHasEquipment(ff, 'hose');
    const hasExt = ffHasEquipment(ff, 'extinguisher');
    if (!hasHose && !hasExt) {
      return {
        canIssue: false,
        initialStatus: 'blocked',
        reason: `${ff.callsign} precisa de mangueira ou extintor para proteger exposição.`,
      };
    }
  }

  if (kind === 'avancar' && targetPos) {
    const tile = state.tiles[targetPos.y][targetPos.x];
    if (tile.explored && tile.rubble) {
      return {
        canIssue: true,
        initialStatus: 'blocked',
        reason: 'Destino bloqueado por escombros — requer desobstrução prévia.',
      };
    }
  }

  if (ff.ap <= 0 && kind !== 'aguardar') {
    return {
      canIssue: true,
      initialStatus: 'pending',
      reason: `${ff.callsign} sem PA neste turno — ordem agendada para o próximo ciclo.`,
    };
  }

  return { canIssue: true, initialStatus: 'pending' };
}

export interface IssueOrderParams {
  kind: OperationalOrderKind;
  scope: OrderScope;
  assigneeId?: string;
  targetPos?: GridPos;
  targetLabel?: string;
  note?: string;
}

export function issueOperationalOrder(
  state: TacticalGameState,
  params: IssueOrderParams,
): ActionResult {
  if (!state.operations) {
    return { state, ok: false, message: 'Central de comando indisponível.' };
  }

  const targets: Firefighter[] =
    params.scope === 'individual'
      ? state.firefighters.filter((f) => f.id === (params.assigneeId ?? state.selectedFirefighterId))
      : params.scope === 'alfa'
        ? state.firefighters.filter((f) => (f.squad ?? 'alfa') === 'alfa' && f.status !== 'incapacitated')
        : params.scope === 'bravo'
          ? state.firefighters.filter((f) => f.squad === 'bravo' && f.status !== 'incapacitated')
          : state.firefighters.filter((f) => f.status !== 'incapacitated');

  if (targets.length === 0) {
    return {
      state,
      ok: false,
      message: 'Nenhum bombeiro operacional disponível no escopo selecionado para receber a ordem.',
      sound: 'error',
    };
  }

  const cmd = ensureCommandState(state);
  const catalog = ORDER_CATALOG[params.kind];
  const targetRoomId =
    params.targetPos && inBounds(state, params.targetPos.x, params.targetPos.y)
      ? state.tiles[params.targetPos.y][params.targetPos.x].roomId
      : undefined;
  const derivedTargetLabel =
    params.targetLabel ??
    (targetRoomId ? getRoomName(state.mission, targetRoomId) : undefined);

  let seq = cmd.orderSeq;
  const groupId = params.scope !== 'individual' ? `grp_${state.turn}_${seq + 1}` : undefined;
  const createdOrders: OperationalOrder[] = [];
  const rejectedReasons: string[] = [];

  for (const ff of targets) {
    const check = validateOrderForFirefighter(state, ff, params.kind, params.targetPos);
    if (!check.canIssue) {
      rejectedReasons.push(check.reason ?? `${ff.callsign}: ordem incompatível.`);
      continue;
    }
    seq += 1;
    const alignedPriority = findAlignedPriority(params.kind, cmd.priorities);
    const order: OperationalOrder = {
      id: `ord_${state.turn}_${seq}`,
      kind: params.kind,
      label: catalog.label,
      scope: params.scope,
      groupId,
      assigneeId: ff.id,
      assigneeCallsign: ff.callsign,
      squad: ff.squad ?? 'alfa',
      targetPos: params.targetPos ? { ...params.targetPos } : undefined,
      targetRoomId,
      targetLabel: derivedTargetLabel,
      note: params.note,
      status: params.kind === 'aguardar' ? 'in_progress' : check.initialStatus,
      statusReason: check.reason,
      issuedTurn: state.turn,
      updatedTurn: state.turn,
      alignedPriority,
      stepsExecuted: 0,
    };
    createdOrders.push(order);
  }

  if (createdOrders.length === 0) {
    return {
      state,
      ok: false,
      message: rejectedReasons[0] ?? 'Ordem não pôde ser emitida pelas restrições atuais.',
      sound: 'error',
    };
  }

  // Replace any still-active orders for the exact same assignees (clean reassignment!)
  const assignedIds = new Set(createdOrders.map((o) => o.assigneeId));
  const updatedExisting = cmd.orders.map((ord) => {
    if (
      assignedIds.has(ord.assigneeId) &&
      (ord.status === 'pending' || ord.status === 'in_progress' || ord.status === 'blocked')
    ) {
      return {
        ...ord,
        status: 'cancelled' as const,
        statusReason: `Substituída por nova ordem: ${catalog.shortLabel}.`,
        updatedTurn: state.turn,
      };
    }
    return ord;
  });

  const alignedCount = createdOrders.filter((o) => Boolean(o.alignedPriority)).length;
  let nextOps: OperationsState = {
    ...state.operations,
    command: {
      ...cmd,
      orderSeq: seq,
      orders: [...createdOrders, ...updatedExisting].slice(0, 40),
      priorityAlignedActions: cmd.priorityAlignedActions + alignedCount,
    },
  };

  const scopeDesc =
    params.scope === 'individual'
      ? createdOrders[0].assigneeCallsign
      : params.scope === 'alfa'
        ? `Equipe Alfa (${createdOrders.map((o) => o.assigneeCallsign).join(', ')})`
        : params.scope === 'bravo'
          ? `Equipe Bravo (${createdOrders.map((o) => o.assigneeCallsign).join(', ')})`
          : `Toda a Guarnição (${createdOrders.length} militares)`;
  const targetSuffix = derivedTargetLabel ? ` · Alvo: ${derivedTargetLabel}` : '';
  const summary = `Ordem emitida para ${scopeDesc}: ${catalog.label}${targetSuffix}.`;

  nextOps = appendTimelineEntry(nextOps, {
    turn: state.turn,
    category: 'ordem_iniciada',
    title: `${catalog.shortLabel} → ${scopeDesc}`,
    detail: `${catalog.label}${targetSuffix}.${
      createdOrders.some((o) => o.status === 'blocked')
        ? ` Aviso: ${createdOrders.find((o) => o.status === 'blocked')?.statusReason}`
        : ''
    }`,
    severity: createdOrders.some((o) => o.status === 'blocked') ? 'warning' : 'info',
    actor: scopeDesc,
    pos: params.targetPos,
    dedupeKey: `ord_init_${createdOrders[0].id}`,
  });

  const lead = createdOrders[0];
  const radioText =
    lead.status === 'blocked'
      ? `Comandante, ordem "${catalog.shortLabel}" com impedimento: ${lead.statusReason}`
      : `${catalog.radioAck}${derivedTargetLabel ? ` (${derivedTargetLabel})` : ''}`;

  nextOps = pushCommandRadio(
    nextOps,
    state.turn,
    'guarnicao',
    params.scope === 'individual' ? lead.assigneeCallsign : `${scopeDesc} · Rádio`,
    radioText,
    lead.status === 'blocked' ? 'warning' : 'info',
    params.targetPos,
  );
  nextOps = pushCommandDecision(nextOps, state.turn, 'tatica', summary);

  const partialWarn =
    rejectedReasons.length > 0 ? ` (${rejectedReasons.length} militar(es) incompatível(is)).` : '';

  return {
    state: {
      ...state,
      operations: nextOps,
      actionLog: [`${summary}${partialWarn}`, ...state.actionLog].slice(0, 18),
    },
    ok: true,
    message: `${summary}${partialWarn}`,
    sound: lead.status === 'blocked' ? 'alarm' : 'support',
    fxPos: params.targetPos,
  };
}

export function updateOperationalOrder(
  state: TacticalGameState,
  orderId: string,
  patch: { kind?: OperationalOrderKind; targetPos?: GridPos; targetLabel?: string; note?: string },
): ActionResult {
  if (!state.operations?.command) {
    return { state, ok: false, message: 'Ordem não encontrada.' };
  }
  const cmd = state.operations.command;
  const existing = cmd.orders.find((o) => o.id === orderId);
  if (!existing) {
    return { state, ok: false, message: 'Ordem não encontrada.' };
  }
  if (existing.status === 'completed' || existing.status === 'cancelled') {
    return { state, ok: false, message: 'Não é possível alterar uma ordem já encerrada.' };
  }

  const ff = state.firefighters.find((f) => f.id === existing.assigneeId);
  if (!ff) return { state, ok: false, message: 'Bombeiro designado não encontrado.' };

  const nextKind = patch.kind ?? existing.kind;
  const nextTargetPos = patch.targetPos ?? existing.targetPos;
  const check = validateOrderForFirefighter(state, ff, nextKind, nextTargetPos);
  if (!check.canIssue) {
    return { state, ok: false, message: check.reason ?? 'Alteração incompatível com o militar.', sound: 'error' };
  }

  const catalog = ORDER_CATALOG[nextKind];
  const nextRoomId =
    nextTargetPos && inBounds(state, nextTargetPos.x, nextTargetPos.y)
      ? state.tiles[nextTargetPos.y][nextTargetPos.x].roomId
      : existing.targetRoomId;
  const nextTargetLabel =
    patch.targetLabel ??
    (nextRoomId ? getRoomName(state.mission, nextRoomId) : existing.targetLabel);

  const updatedOrder: OperationalOrder = {
    ...existing,
    kind: nextKind,
    label: catalog.label,
    targetPos: nextTargetPos ? { ...nextTargetPos } : undefined,
    targetRoomId: nextRoomId,
    targetLabel: nextTargetLabel,
    note: patch.note ?? existing.note,
    status: nextKind === 'aguardar' ? 'in_progress' : check.initialStatus,
    statusReason: check.reason,
    updatedTurn: state.turn,
    alignedPriority: findAlignedPriority(nextKind, cmd.priorities),
  };

  let nextOps: OperationsState = {
    ...state.operations,
    command: {
      ...cmd,
      orders: cmd.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    },
  };

  const msg = `Ordem de ${ff.callsign} alterada para ${catalog.label}${
    nextTargetLabel ? ` (${nextTargetLabel})` : ''
  }.`;
  nextOps = pushCommandRadio(
    nextOps,
    state.turn,
    'guarnicao',
    ff.callsign,
    `Ciente da alteração, Comandante. Nova diretriz: ${catalog.shortLabel}${
      nextTargetLabel ? ` em ${nextTargetLabel}` : ''
    }.`,
    'info',
    nextTargetPos,
  );
  nextOps = pushCommandDecision(nextOps, state.turn, 'tatica', msg);

  return {
    state: {
      ...state,
      operations: nextOps,
      actionLog: [msg, ...state.actionLog].slice(0, 18),
    },
    ok: true,
    message: msg,
    sound: 'support',
  };
}

export function cancelOperationalOrder(
  state: TacticalGameState,
  orderId: string,
  reason = 'Cancelada pelo comandante.',
): ActionResult {
  if (!state.operations?.command) {
    return { state, ok: false, message: 'Ordem não encontrada.' };
  }
  const cmd = state.operations.command;
  const existing = cmd.orders.find((o) => o.id === orderId);
  if (!existing) return { state, ok: false, message: 'Ordem não encontrada.' };
  if (existing.status === 'completed' || existing.status === 'cancelled') {
    return { state, ok: false, message: 'Ordem já está encerrada.' };
  }

  let nextOps: OperationsState = {
    ...state.operations,
    command: {
      ...cmd,
      orders: cmd.orders.map((o) =>
        o.id === orderId
          ? { ...o, status: 'cancelled' as const, statusReason: reason, updatedTurn: state.turn }
          : o,
      ),
    },
  };

  const msg = `Ordem "${existing.label}" de ${existing.assigneeCallsign} cancelada.`;
  nextOps = pushCommandRadio(
    nextOps,
    state.turn,
    'guarnicao',
    existing.assigneeCallsign,
    `QSL, Comandante. Abortando ordem anterior (${ORDER_CATALOG[existing.kind].shortLabel}) e aguardando novas instruções.`,
    'info',
  );
  nextOps = pushCommandDecision(nextOps, state.turn, 'tatica', msg);

  return {
    state: {
      ...state,
      operations: nextOps,
      actionLog: [msg, ...state.actionLog].slice(0, 18),
    },
    ok: true,
    message: msg,
    sound: 'door',
  };
}

/* =========================================================================
   5. CONTEXTUAL RADIO, ORDER SYNC & TIMELINE TRACKING (REAL EVENTS ONLY!)
   ========================================================================= */

export type ActionSyncKind =
  | 'move'
  | 'fight_fire'
  | 'protect'
  | 'isolate'
  | 'toggle_edge'
  | 'breach'
  | 'inspect'
  | 'thermal'
  | 'first_aid'
  | 'carry'
  | 'hose_line'
  | 'resupply';

/**
 * Synchronizes active orders, contextual operational radio, and the chronological timeline
 * strictly after a real, rule-validated firefighter action succeeds.
 */
export function syncOrdersAndRadioAfterAction(
  prevState: TacticalGameState,
  nextState: TacticalGameState,
  ffId: string,
  actionKind: ActionSyncKind,
  targetPos?: GridPos,
): TacticalGameState {
  if (!nextState.operations) return nextState;

  const ff = nextState.firefighters.find((f) => f.id === ffId);
  if (!ff) return nextState;

  let ops: OperationsState = {
    ...nextState.operations,
    command: ensureCommandState(nextState),
  };

  // A. Contextual radio when hose line becomes pressurized & ready
  if (actionKind === 'hose_line') {
    const line = getFirefighterHoseLine(nextState, ffId);
    if (line && line.status === 'connected') {
      const sourceText =
        line.sourceKind === 'hydrant'
          ? nextState.waterSystem.hydrants.find((h) => h.id === line.sourceId)?.name ?? 'hidrante'
          : 'Viatura ABT-04';
      ops = pushCommandRadio(
        ops,
        nextState.turn,
        'guarnicao',
        ff.callsign,
        `Linha pressurizada e pronta (${sourceText}).`,
        'info',
        ff.pos,
      );
    }
  }

  // B. Contextual radio & timeline when a victim is newly revealed/located
  for (const poi of nextState.pois) {
    if (poi.kind !== 'victim' || !poi.revealed || poi.rescued || poi.lost) continue;
    const prevPoi = prevState.pois.find((p) => p.id === poi.id);
    if (prevPoi && !prevPoi.revealed) {
      const roomName = getRoomName(nextState.mission, nextState.tiles[poi.pos.y][poi.pos.x].roomId);
      ops = pushCommandRadio(
        ops,
        nextState.turn,
        'guarnicao',
        ff.callsign,
        `Comandante, encontramos uma vítima em ${roomName} (${poi.name}).`,
        'warning',
        poi.pos,
      );
      ops = appendTimelineEntry(ops, {
        turn: nextState.turn,
        category: 'vitima_localizada',
        title: `Vítima localizada: ${poi.name}`,
        detail: `${ff.callsign} localizou ${poi.name} em ${roomName}.`,
        severity: 'warning',
        actor: ff.callsign,
        pos: poi.pos,
        dedupeKey: `victim_loc_${poi.id}`,
      });
    }
  }

  // C. Contextual radio & timeline when a victim is newly rescued
  for (const poi of nextState.pois) {
    if (poi.kind !== 'victim' || !poi.rescued) continue;
    const prevPoi = prevState.pois.find((p) => p.id === poi.id);
    if (prevPoi && !prevPoi.rescued) {
      ops = appendTimelineEntry(ops, {
        turn: nextState.turn,
        category: 'ordem_concluida',
        title: `Vítima evacuada: ${poi.name}`,
        detail: `${ff.callsign} conduziu ${poi.name} com segurança até a Zona Segura.`,
        severity: 'info',
        actor: ff.callsign,
        pos: ff.pos,
        dedupeKey: `victim_resc_${poi.id}`,
      });
    }
  }

  // D. Contextual radio if firefighter enters severe heat (>= 65 or adjacent Nv.3 fire)
  if (actionKind === 'move') {
    const curTile = nextState.tiles[ff.pos.y][ff.pos.x];
    let adjLv3Fire = false;
    for (const d of [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ]) {
      const nx = ff.pos.x + d.x;
      const ny = ff.pos.y + d.y;
      if (inBounds(nextState, nx, ny) && nextState.tiles[ny][nx].fire >= 3) {
        adjLv3Fire = true;
      }
    }
    if (ff.heat >= 65 || adjLv3Fire || curTile.fire >= 2) {
      const roomName = getRoomName(nextState.mission, curTile.roomId);
      ops = pushCommandRadio(
        ops,
        nextState.turn,
        'alerta_risco',
        ff.callsign,
        `Temperatura muito elevada neste ambiente (${roomName}).`,
        'warning',
        ff.pos,
      );
    }
  }

  // E. First visible active fire identification milestone
  if (ops.command && !ops.command.firstFireIdentified) {
    let foundFirePos: GridPos | null = null;
    for (let y = 0; y < nextState.height && !foundFirePos; y++) {
      for (let x = 0; x < nextState.width; x++) {
        if (nextState.tiles[y][x].visible && nextState.tiles[y][x].fire > 0) {
          foundFirePos = { x, y };
          break;
        }
      }
    }
    if (foundFirePos) {
      const rName = getRoomName(
        nextState.mission,
        nextState.tiles[foundFirePos.y][foundFirePos.x].roomId,
      );
      ops = {
        ...ops,
        command: { ...ops.command, firstFireIdentified: true },
      };
      ops = appendTimelineEntry(ops, {
        turn: nextState.turn,
        category: 'foco_identificado',
        title: `Foco inicial confirmado em ${rName}`,
        detail: `${ff.callsign} obteve confirmação visual das chamas em ${rName}.`,
        severity: 'warning',
        actor: ff.callsign,
        pos: foundFirePos,
        dedupeKey: 'first_fire_identified',
      });
    }
  }

  // F. Fire controlled milestone (all active fires extinguished!)
  let activeFiresNow = 0;
  for (let y = 0; y < nextState.height; y++) {
    for (let x = 0; x < nextState.width; x++) {
      if (nextState.tiles[y][x].fire > 0) activeFiresNow += 1;
    }
  }
  if (activeFiresNow === 0 && ops.command && !ops.command.fireControlRecorded) {
    ops = {
      ...ops,
      command: { ...ops.command, fireControlRecorded: true },
    };
    ops = appendTimelineEntry(ops, {
      turn: nextState.turn,
      category: 'incendio_controlado',
      title: 'Incêndio controlado',
      detail: `Chamas principais extintas após ação de ${ff.callsign}. Mantenha vigilância de rescaldo.`,
      severity: 'info',
      actor: ff.callsign,
      pos: targetPos ?? ff.pos,
      dedupeKey: 'fire_controlled_milestone',
    });
    ops = pushCommandRadio(
      ops,
      nextState.turn,
      'guarnicao',
      ff.callsign,
      'Comandante, focos ativos extintos! Incêndio sob controle no momento.',
      'info',
      targetPos ?? ff.pos,
    );
  }

  // G. Update matching active order status for this firefighter
  if (ops.command) {
    const activeOrder = ops.command.orders.find(
      (o) =>
        o.assigneeId === ffId &&
        (o.status === 'pending' || o.status === 'in_progress' || o.status === 'blocked'),
    );
    if (activeOrder) {
      let nextStatus = activeOrder.status;
      let nextReason: string | undefined = activeOrder.statusReason;
      let completedNow = false;

      if (activeOrder.kind === 'avancar' && actionKind === 'move') {
        const reachedPos = activeOrder.targetPos ? posEqual(ff.pos, activeOrder.targetPos) : false;
        const reachedRoom =
          activeOrder.targetRoomId &&
          nextState.tiles[ff.pos.y][ff.pos.x].roomId === activeOrder.targetRoomId;
        if (reachedPos || reachedRoom) {
          nextStatus = 'completed';
          nextReason = 'Posição alcançada.';
          completedNow = true;
        } else {
          nextStatus = 'in_progress';
          nextReason = undefined;
        }
      } else if (activeOrder.kind === 'investigar' && (actionKind === 'inspect' || actionKind === 'thermal')) {
        nextStatus = 'completed';
        nextReason = 'Reconhecimento técnico realizado.';
        completedNow = true;
      } else if (activeOrder.kind === 'investigar' && actionKind === 'move') {
        nextStatus = 'in_progress';
        nextReason = undefined;
      } else if (activeOrder.kind === 'combater_incendio' && actionKind === 'fight_fire') {
        const targetClear =
          activeOrder.targetPos &&
          nextState.tiles[activeOrder.targetPos.y][activeOrder.targetPos.x].fire === 0 &&
          !nextState.tiles[activeOrder.targetPos.y][activeOrder.targetPos.x].ember;
        if (targetClear || activeFiresNow === 0) {
          nextStatus = 'completed';
          nextReason = 'Foco combatido e neutralizado.';
          completedNow = true;
        } else {
          nextStatus = 'in_progress';
          nextReason = 'Combate em andamento.';
        }
      } else if (activeOrder.kind === 'ventilar' && (actionKind === 'toggle_edge' || actionKind === 'breach')) {
        nextStatus = 'completed';
        nextReason = 'Abertura tática executada.';
        completedNow = true;
      } else if (activeOrder.kind === 'resgatar_vitima') {
        const rescuedThisAction = nextState.pois.some((p) => {
          const prev = prevState.pois.find((x) => x.id === p.id);
          return p.kind === 'victim' && p.rescued && prev && !prev.rescued;
        });
        if (rescuedThisAction) {
          nextStatus = 'completed';
          nextReason = 'Vítima entregue na Zona Segura.';
          completedNow = true;
        } else if (actionKind === 'carry' || actionKind === 'first_aid' || actionKind === 'move') {
          nextStatus = 'in_progress';
          nextReason = ff.carryingId || ff.escortingVictimId ? 'Evacuando vítima para a Zona Segura.' : undefined;
        }
      } else if (activeOrder.kind === 'isolar_risco' && actionKind === 'isolate') {
        nextStatus = 'completed';
        nextReason = 'Risco secundário isolado com segurança.';
        completedNow = true;
      } else if (activeOrder.kind === 'montar_linha' && actionKind === 'hose_line') {
        const line = getFirefighterHoseLine(nextState, ffId);
        if (line && line.status === 'connected') {
          nextStatus = 'completed';
          nextReason = 'Linha de mangueira pressurizada e operacional.';
          completedNow = true;
        } else {
          nextStatus = 'in_progress';
        }
      } else if (activeOrder.kind === 'proteger_exposicao' && actionKind === 'protect') {
        nextStatus = 'completed';
        nextReason = 'Linha de proteção estabelecida.';
        completedNow = true;
      } else if (activeOrder.kind === 'recuar_evacuar' && (actionKind === 'move' || actionKind === 'resupply')) {
        if (isSafeZoneTile(nextState, ff.pos)) {
          nextStatus = 'completed';
          nextReason = 'Guarnição recuada para a Zona Segura.';
          completedNow = true;
        } else {
          nextStatus = 'in_progress';
        }
      }

      if (nextStatus !== activeOrder.status || nextReason !== activeOrder.statusReason) {
        ops = {
          ...ops,
          command: {
            ...ops.command,
            orders: ops.command.orders.map((o) =>
              o.id === activeOrder.id
                ? {
                    ...o,
                    status: nextStatus,
                    statusReason: nextReason,
                    updatedTurn: nextState.turn,
                    completedTurn: completedNow ? nextState.turn : o.completedTurn,
                    stepsExecuted: o.stepsExecuted + 1,
                  }
                : o,
            ),
          },
        };
        if (completedNow) {
          ops = appendTimelineEntry(ops, {
            turn: nextState.turn,
            category: 'ordem_concluida',
            title: `Ordem concluída: ${ORDER_CATALOG[activeOrder.kind].shortLabel}`,
            detail: `${ff.callsign} concluiu "${activeOrder.label}"${
              activeOrder.targetLabel ? ` (${activeOrder.targetLabel})` : ''
            }.`,
            severity: 'info',
            actor: ff.callsign,
            pos: targetPos ?? ff.pos,
            dedupeKey: `ord_done_${activeOrder.id}`,
          });
          ops = pushCommandRadio(
            ops,
            nextState.turn,
            'guarnicao',
            ff.callsign,
            `Comandante, ordem cumprida: ${ORDER_CATALOG[activeOrder.kind].shortLabel}. ${nextReason ?? ''}`.trim(),
            'info',
            ff.pos,
          );
        }
      }
    }
  }

  return {
    ...nextState,
    operations: ops,
  };
}

/**
 * Called strictly ONCE per turn (inside advanceOperationsTurn).
 * Translates real turn events & post-turn firefighter/environment state into:
 * - Contextual crew radio callouts (low air, high heat, rubble collapse, neighbor fire)
 * - Chronological operational timeline milestones (zero duplicates!)
 * - Re-validated active orders against the evolved environment
 */
export function syncCommandAfterTurn(
  state: TacticalGameState,
  turnEvents: TurnEvent[],
): TacticalGameState {
  if (!state.operations) return state;

  let ops: OperationsState = {
    ...state.operations,
    command: ensureCommandState(state),
  };

  // 1. Real turn events -> Contextual Radio + Timeline
  for (const ev of turnEvents) {
    if (ev.kind === 'rubble_fall') {
      const roomName = ev.pos
        ? getRoomName(state.mission, state.tiles[ev.pos.y][ev.pos.x].roomId)
        : 'interior';
      ops = pushCommandRadio(
        ops,
        state.turn,
        'alerta_risco',
        'Guarnição · Estrutura',
        `Acesso bloqueado por desabamento em ${roomName}.`,
        'critical',
        ev.pos,
      );
      ops = appendTimelineEntry(ops, {
        turn: state.turn,
        category: 'colapso',
        title: `Desabamento parcial em ${roomName}`,
        detail: ev.detail,
        severity: 'critical',
        pos: ev.pos,
        dedupeKey: `collapse_t${state.turn}_${ev.pos?.x ?? 0}_${ev.pos?.y ?? 0}`,
      });
    } else if (ev.kind === 'neighbor_spread') {
      ops = pushCommandRadio(
        ops,
        state.turn,
        'alerta_risco',
        'Guarnição · Divisa',
        'Fogo avançando para o imóvel vizinho! Requer contenção imediata na parede leste.',
        'critical',
        ev.pos,
      );
      ops = appendTimelineEntry(ops, {
        turn: state.turn,
        category: 'propagacao',
        title: 'Fogo avançando para imóvel vizinho',
        detail: ev.detail,
        severity: 'critical',
        pos: ev.pos,
        dedupeKey: `neighbor_spread_t${state.turn}`,
      });
    } else if (ev.kind === 'flashover' || ev.kind === 'gas_explosion' || ev.kind === 'ventilation_surge') {
      ops = appendTimelineEntry(ops, {
        turn: state.turn,
        category: 'propagacao',
        title: ev.label,
        detail: ev.detail,
        severity: ev.severity,
        pos: ev.pos,
        dedupeKey: `spread_${ev.kind}_t${state.turn}_${ev.pos?.x ?? 0}_${ev.pos?.y ?? 0}`,
      });
    } else if (ev.kind === 'scba_low') {
      ops = pushCommandRadio(
        ops,
        state.turn,
        'alerta_risco',
        ev.label,
        'Reserva de ar baixa. Solicitando substituição ou recuo para troca de cilindro.',
        'critical',
        ev.pos,
      );
    } else if (
      ev.kind === 'firefighter_down' ||
      ev.kind === 'victim_lost' ||
      (ev.kind === 'firefighter_hazard' && ev.severity !== 'info')
    ) {
      ops = appendTimelineEntry(ops, {
        turn: state.turn,
        category: 'acidente_ferimento',
        title: ev.label,
        detail: ev.detail,
        severity: ev.severity,
        pos: ev.pos,
        dedupeKey: `inj_${ev.kind}_t${state.turn}_${ev.label}`,
      });
    } else if (ev.kind === 'hose_damaged') {
      ops = appendTimelineEntry(ops, {
        turn: state.turn,
        category: 'colapso',
        title: 'Linha de mangueira comprometida',
        detail: ev.detail,
        severity: 'warning',
        pos: ev.pos,
        dedupeKey: `hose_dmg_t${state.turn}_${ev.pos?.x ?? 0}_${ev.pos?.y ?? 0}`,
      });
    }
  }

  // 2. Check individual firefighter environmental telemetry (low air, severe heat)
  for (const ff of state.firefighters) {
    if (ff.status === 'incapacitated') continue;
    const tile = state.tiles[ff.pos.y][ff.pos.x];
    const roomName = getRoomName(state.mission, tile.roomId);

    if (ff.air <= 30) {
      ops = pushCommandRadio(
        ops,
        state.turn,
        'alerta_risco',
        ff.callsign,
        `Reserva de ar baixa (${Math.round(ff.air)}%). Solicitando substituição.`,
        'critical',
        ff.pos,
      );
    }
    if (ff.heat >= 70 && !isSafeZoneTile(state, ff.pos)) {
      ops = pushCommandRadio(
        ops,
        state.turn,
        'alerta_risco',
        ff.callsign,
        `Temperatura muito elevada neste ambiente (${roomName}).`,
        'warning',
        ff.pos,
      );
    }
  }

  // 3. Revalidate active orders against evolved conditions (incapacitation, rubble, burned out fire)
  if (ops.command) {
    const updatedOrders = ops.command.orders.map((ord) => {
      if (ord.status !== 'pending' && ord.status !== 'in_progress' && ord.status !== 'blocked') {
        return ord;
      }
      const ff = state.firefighters.find((f) => f.id === ord.assigneeId);
      if (!ff || ff.status === 'incapacitated') {
        return {
          ...ord,
          status: 'blocked' as const,
          statusReason: 'Militar incapacitado — reatribua a ordem.',
          updatedTurn: state.turn,
        };
      }
      if (ord.targetPos && state.tiles[ord.targetPos.y][ord.targetPos.x].rubble && ord.kind === 'avancar') {
        return {
          ...ord,
          status: 'blocked' as const,
          statusReason: 'Acesso ao destino bloqueado por desabamento.',
          updatedTurn: state.turn,
        };
      }
      // Clear previous turn's "sem PA" note when AP refreshes on new turn
      if (ord.status === 'pending' && ord.statusReason?.includes('sem PA') && ff.ap > 0) {
        return { ...ord, statusReason: undefined, updatedTurn: state.turn };
      }
      return ord;
    });

    ops = {
      ...ops,
      command: {
        ...ops.command,
        orders: updatedOrders,
      },
    };
  }

  return {
    ...state,
    operations: ops,
  };
}

/* =========================================================================
   6. INCOMPLETE INFORMATION & EPISTEMIC SITUATIONAL AWARENESS
   ========================================================================= */

export function getTileCertainty(state: TacticalGameState, pos: GridPos): InformationCertainty {
  if (!inBounds(state, pos.x, pos.y)) return 'nao_investigada';
  const tile = state.tiles[pos.y][pos.x];
  if (tile.visible) return 'observada';
  if (tile.explored || tile.thermalRevealed) return 'relatada';
  return 'nao_investigada';
}

/**
 * Builds the commander's epistemic situational awareness snapshot strictly from
 * perceived data (visible tiles, explored/thermal tiles, revealed/thermal POIs,
 * confirmed/contradicted discoveries, and unconfirmed dispatch claims).
 * NEVER reveals hidden victims, fires, or hazards inside uninvestigated rooms.
 */
export function buildSituationalAwarenessSnapshot(
  state: TacticalGameState,
): SituationalAwarenessSnapshot {
  const observada: SituationalIntelItem[] = [];
  const relatada: SituationalIntelItem[] = [];
  const confirmada: SituationalIntelItem[] = [];
  const suspeita: SituationalIntelItem[] = [];
  const nao_investigada: SituationalIntelItem[] = [];

  const exteriorTypes = new Set(['exterior', 'safe_zone', 'porch', 'loading_bay', 'forecourt', 'vegetation']);
  const roomStats = new Map<
    string,
    {
      name: string;
      isInterior: boolean;
      visibleTiles: number;
      exploredTiles: number;
      thermalTiles: number;
      visibleFire: number;
      visibleSmoke: number;
      samplePos: GridPos;
    }
  >();

  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const t = state.tiles[y][x];
      const existing = roomStats.get(t.roomId) ?? {
        name: getRoomName(state.mission, t.roomId),
        isInterior: !exteriorTypes.has(t.roomType),
        visibleTiles: 0,
        exploredTiles: 0,
        thermalTiles: 0,
        visibleFire: 0,
        visibleSmoke: 0,
        samplePos: { x, y },
      };
      if (t.visible) {
        existing.visibleTiles += 1;
        if (t.fire > 0) existing.visibleFire += 1;
        if (t.smoke >= 2) existing.visibleSmoke += 1;
        existing.samplePos = { x, y };
      }
      if (t.explored) existing.exploredTiles += 1;
      if (t.thermalRevealed) existing.thermalTiles += 1;
      roomStats.set(t.roomId, existing);
    }
  }

  let exploredRoomCount = 0;
  let totalInteriorRoomCount = 0;

  for (const [roomId, info] of roomStats.entries()) {
    if (!info.isInterior) continue;
    totalInteriorRoomCount += 1;

    if (info.visibleTiles > 0) {
      exploredRoomCount += 1;
      const statusText =
        info.visibleFire > 0
          ? `${info.visibleFire} célula(s) em chamas sob contato visual`
          : info.visibleSmoke > 0
            ? 'fumaça densa observada diretamente'
            : 'setor sob observação direta sem chamas visíveis';
      observada.push({
        id: `obs_room_${roomId}`,
        certainty: 'observada',
        category: info.visibleFire > 0 ? 'fogo' : 'setor',
        title: info.name,
        detail: statusText,
        pos: info.samplePos,
        source: 'Linha de visão atual',
      });
    } else if (info.exploredTiles > 0 || info.thermalTiles > 0) {
      exploredRoomCount += 1;
      relatada.push({
        id: `rel_room_${roomId}`,
        certainty: 'relatada',
        category: 'setor',
        title: info.name,
        detail:
          info.exploredTiles > 0
            ? 'Setor reconhecido anteriormente pela equipe (sem contato visual neste instante).'
            : 'Assinatura térmica registrada por varredura (aguardando confirmação visual).',
        pos: info.samplePos,
        source: info.exploredTiles > 0 ? 'Memória de reconhecimento' : 'Câmera Térmica',
      });
    } else {
      nao_investigada.push({
        id: `uninv_room_${roomId}`,
        certainty: 'nao_investigada',
        category: 'setor',
        title: info.name,
        detail: 'Ambiente ainda não inspecionado — condições internas, riscos e presença humana desconhecidos.',
        pos: info.samplePos,
      });
    }
  }

  // Perceived POIs ONLY (strictly revealed or thermalIdentified)
  for (const poi of state.pois) {
    if (poi.kind !== 'victim' || poi.rescued || poi.lost) continue;
    const tile = state.tiles[poi.pos.y][poi.pos.x];
    const roomName = getRoomName(state.mission, tile.roomId);
    if (poi.revealed && tile.visible) {
      observada.push({
        id: `obs_vic_${poi.id}`,
        certainty: 'observada',
        category: 'vitima',
        title: `Vítima: ${poi.name} (${roomName})`,
        detail: `Contato visual ativo · saúde ${Math.round(poi.health)}%.`,
        pos: poi.pos,
        source: 'Observação direta',
      });
    } else if (poi.revealed) {
      relatada.push({
        id: `rel_vic_${poi.id}`,
        certainty: 'relatada',
        category: 'vitima',
        title: `Vítima relatada: ${poi.name} (${roomName})`,
        detail: 'Localizada anteriormente pela equipe, atualmente fora do campo de visão direto.',
        pos: poi.pos,
        source: 'Relato da guarnição',
      });
    } else if (poi.thermalIdentified) {
      relatada.push({
        id: `rel_therm_${poi.id}`,
        certainty: 'relatada',
        category: 'vitima',
        title: `Assinatura térmica em ${roomName}`,
        detail: 'Calor compatível com vítima detectado pela câmera térmica — confirme presencialmente.',
        pos: poi.pos,
        source: 'Câmera Térmica',
      });
    }
  }

  // Dispatch beliefs & confirmed field discoveries
  if (state.operations) {
    for (const belief of state.operations.recon.beliefs) {
      if (belief.status === 'unconfirmed') {
        suspeita.push({
          id: `susp_${belief.id}`,
          certainty: 'suspeita',
          category: 'relato',
          title: 'Informação preliminar não confirmada',
          detail: belief.claim,
          source: 'Despacho 193',
        });
      } else {
        confirmada.push({
          id: `conf_belief_${belief.id}`,
          certainty: 'confirmada',
          category: 'relato',
          title:
            belief.status === 'contradicted'
              ? 'Relato inicial desmentido em campo'
              : 'Relato inicial confirmado em campo',
          detail: belief.fieldNote ?? belief.claim,
          source: 'Reconhecimento',
        });
      }
    }

    for (const disc of state.operations.recon.discoveries.slice(0, 12)) {
      if (disc.category === 'gas_hazard' || disc.category === 'electrical_hazard' || disc.category === 'neighbor_risk' || disc.category === 'water_source' || disc.category === 'structural_damage') {
        confirmada.push({
          id: `conf_disc_${disc.id}`,
          certainty: 'confirmada',
          category: 'risco',
          title: disc.title,
          detail: disc.detail,
          pos: disc.pos,
          source: disc.discoveredBy ?? 'Guarnição',
        });
      }
    }
  }

  return {
    observada,
    relatada,
    confirmada,
    suspeita,
    nao_investigada,
    exploredRoomCount,
    totalInteriorRoomCount,
  };
}

/* =========================================================================
   7. COMMAND CENTER ACTIONABLE SUMMARY (DECISION-FOCUSED, NON-BLOATED)
   ========================================================================= */

export interface FirefighterCommandSummary {
  id: string;
  callsign: string;
  name: string;
  squad: 'alfa' | 'bravo';
  specialtyLabel: string;
  conditionLabel: string;
  status: Firefighter['status'];
  ap: number;
  maxAp: number;
  health: number;
  air: number;
  heat: number;
  roomName: string;
  equipmentShort: string[];
  hoseStatus: string;
  activeOrder?: OperationalOrder;
}

export interface CommandCenterSummary {
  priorities: OperationalPriorityId[];
  rankedOrders: OperationalOrderKind[];
  crew: FirefighterCommandSummary[];
  orderCounts: {
    active: number;
    blocked: number;
    completed: number;
    cancelled: number;
  };
  logistics: {
    truckWaterLiters: number;
    truckMaxWaterLiters: number;
    truckWaterPct: number;
    connectedHydrants: number;
    totalHydrants: number;
    activeHoseLines: number;
    impairedHoseLines: number;
  };
  alerts: Array<{ id: string; severity: 'warning' | 'critical'; text: string }>;
}

export function getCommandCenterSummary(state: TacticalGameState): CommandCenterSummary {
  const cmd = ensureCommandState(state);
  const alerts: Array<{ id: string; severity: 'warning' | 'critical'; text: string }> = [];

  const truckPct = Math.round(
    (state.waterSystem.truckWaterLiters / Math.max(1, state.waterSystem.truckMaxWaterLiters)) * 100,
  );
  if (truckPct <= 25) {
    alerts.push({
      id: 'alert_water_low',
      severity: truckPct === 0 ? 'critical' : 'warning',
      text:
        truckPct === 0
          ? 'Reservatório da ABT esgotado (0 L) — conecte hidrante ou acione caminhão-pipa.'
          : `Reservatório da ABT baixo (${state.waterSystem.truckWaterLiters} L · ${truckPct}%).`,
    });
  }

  const impairedLines = state.waterSystem.hoseLines.filter((l) => l.status !== 'connected');
  if (impairedLines.length > 0) {
    alerts.push({
      id: 'alert_hose_impaired',
      severity: 'warning',
      text: `${impairedLines.length} linha(s) de mangueira interrompida(s) ou sem água.`,
    });
  }

  const integrityPct = Math.round((state.structuralIntegrity / state.maxStructuralIntegrity) * 100);
  if (integrityPct <= 55) {
    alerts.push({
      id: 'alert_structure',
      severity: integrityPct <= 35 ? 'critical' : 'warning',
      text: `Integridade estrutural em ${integrityPct}% — risco crescente de desabamento.`,
    });
  }

  const crew: FirefighterCommandSummary[] = state.firefighters.map((ff) => {
    const line = getFirefighterHoseLine(state, ff.id);
    const activeOrder = cmd.orders.find(
      (o) =>
        o.assigneeId === ff.id &&
        (o.status === 'pending' || o.status === 'in_progress' || o.status === 'blocked'),
    );
    const condition = ff.operationalCondition ?? computeFirefighterOperationalCondition(ff);
    const roomName = getRoomName(state.mission, state.tiles[ff.pos.y][ff.pos.x].roomId);

    if (ff.status === 'incapacitated') {
      alerts.push({
        id: `alert_ff_down_${ff.id}`,
        severity: 'critical',
        text: `${ff.callsign} incapacitado em ${roomName} — requer resgate imediato.`,
      });
    } else if (ff.air <= 30) {
      alerts.push({
        id: `alert_ff_air_${ff.id}`,
        severity: 'critical',
        text: `${ff.callsign} com EPR crítico (${Math.round(ff.air)}%) — avalie recuo/revezamento.`,
      });
    } else if (ff.heat >= 70) {
      alerts.push({
        id: `alert_ff_heat_${ff.id}`,
        severity: 'warning',
        text: `${ff.callsign} sob estresse térmico elevado em ${roomName}.`,
      });
    }

    return {
      id: ff.id,
      callsign: ff.callsign,
      name: ff.name,
      squad: ff.squad ?? 'alfa',
      specialtyLabel: ff.specialtyLabel,
      conditionLabel: FF_CONDITION_LABEL[condition],
      status: ff.status,
      ap: ff.ap,
      maxAp: ff.maxAp,
      health: Math.round(ff.health),
      air: Math.round(ff.air),
      heat: Math.round(ff.heat),
      roomName,
      equipmentShort: ff.equipment
        .filter((e) => e.kind !== 'scba')
        .map((e) => (e.charges !== undefined ? `${e.shortName} (${e.charges})` : e.shortName)),
      hoseStatus: !ffHasEquipment(ff, 'hose')
        ? 'Sem mangueira'
        : !line
          ? 'Desacoplada'
          : line.status === 'connected'
            ? 'Pressurizada'
            : line.status === 'no_water'
              ? 'Sem água'
              : 'Interrompida',
      activeOrder,
    };
  });

  const active = cmd.orders.filter((o) => o.status === 'pending' || o.status === 'in_progress').length;
  const blocked = cmd.orders.filter((o) => o.status === 'blocked').length;
  const completed = cmd.orders.filter((o) => o.status === 'completed').length;
  const cancelled = cmd.orders.filter((o) => o.status === 'cancelled').length;

  return {
    priorities: cmd.priorities,
    rankedOrders: getPriorityRankedOrderKinds(cmd.priorities),
    crew,
    orderCounts: { active, blocked, completed, cancelled },
    logistics: {
      truckWaterLiters: state.waterSystem.truckWaterLiters,
      truckMaxWaterLiters: state.waterSystem.truckMaxWaterLiters,
      truckWaterPct: truckPct,
      connectedHydrants: state.waterSystem.hydrants.filter((h) => h.connected).length,
      totalHydrants: state.waterSystem.hydrants.length,
      activeHoseLines: state.waterSystem.hoseLines.filter((l) => l.status === 'connected').length,
      impairedHoseLines: impairedLines.length,
    },
    alerts: alerts.slice(0, 6),
  };
}

/* =========================================================================
   8. QUALITATIVE POST-OPERATION COMMAND EVALUATION
   ========================================================================= */

export function buildPostOperationCommandEvaluation(
  state: TacticalGameState,
  result: 'victory' | 'defeat',
  reason: string,
): PostOperationCommandEvaluation {
  const cmd = ensureCommandState(state);
  const victims = state.pois.filter((p) => p.kind === 'victim');
  const victimsLocated = victims.filter((v) => v.revealed || v.thermalIdentified || v.rescued).length;
  const victimsRescued = victims.filter((v) => v.rescued).length;
  const victimsLost = victims.filter((v) => v.lost).length;
  const victimsTotal = victims.length;

  const firefightersInjured = state.firefighters.filter((f) => f.status === 'injured').length;
  const firefightersIncapacitated = state.firefighters.filter((f) => f.status === 'incapacitated').length;
  const structuralIntegrityPct = Math.round(
    (state.structuralIntegrity / Math.max(1, state.maxStructuralIntegrity)) * 100,
  );
  const structuralDamagePct = Math.max(0, 100 - structuralIntegrityPct);

  const neighborApplicable = Boolean(state.mission.hasNeighborExposure);
  const neighborStatus: PostOperationCommandEvaluation['neighborStatus'] = !neighborApplicable
    ? 'nao_aplicavel'
    : state.neighborDamaged
      ? 'atingido'
      : 'preservado';

  let activeFiresRemaining = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (state.tiles[y][x].fire > 0) activeFiresRemaining += 1;
    }
  }

  let extinguisherUses = 0;
  let thermalScans = 0;
  for (const ff of state.firefighters) {
    thermalScans += ff.actionMetrics?.thermalScans ?? 0;
    for (const eq of ff.equipment) {
      if (eq.kind === 'extinguisher' && eq.maxCharges !== undefined && eq.charges !== undefined) {
        extinguisherUses += Math.max(0, eq.maxCharges - eq.charges);
      }
    }
  }

  const supportsRequested: string[] = [];
  const supportsArrived: string[] = [];
  if (state.operations) {
    for (const sup of Object.values(state.operations.supports)) {
      if (sup.requestedTurn !== null) supportsRequested.push(sup.shortName);
      if (sup.status === 'on_scene') supportsArrived.push(sup.shortName);
    }
  }

  const ordersSummary = {
    totalIssued: cmd.orders.length,
    completed: cmd.orders.filter((o) => o.status === 'completed').length,
    inProgress: cmd.orders.filter((o) => o.status === 'pending' || o.status === 'in_progress').length,
    blocked: cmd.orders.filter((o) => o.status === 'blocked').length,
    cancelled: cmd.orders.filter((o) => o.status === 'cancelled').length,
    collectiveOrders: new Set(cmd.orders.filter((o) => o.groupId).map((o) => o.groupId)).size,
  };

  // Evaluate each declared priority against REAL mission evidence
  const priorityEvaluations: PriorityEvaluationItem[] = cmd.priorities.map((prioId) => {
    const label = PRIORITY_CATALOG[prioId].label;
    if (prioId === 'salvamento_vitimas') {
      if (victimsRescued === victimsTotal && victimsLost === 0) {
        return {
          priorityId: prioId,
          label,
          outcome: 'atendida',
          evidence: `Todas as ${victimsRescued}/${victimsTotal} vítimas foram localizadas e evacuadas com vida.`,
        };
      }
      if (victimsRescued > 0 && victimsLost === 0) {
        return {
          priorityId: prioId,
          label,
          outcome: 'parcial',
          evidence: `${victimsRescued}/${victimsTotal} vítimas evacuadas até o encerramento (${victimsLocated} localizadas).`,
        };
      }
      return {
        priorityId: prioId,
        label,
        outcome: 'comprometida',
        evidence: `${victimsLost} vítima(s) perdida(s) e ${victimsRescued}/${victimsTotal} resgatadas.`,
      };
    }

    if (prioId === 'protecao_equipe') {
      if (firefightersIncapacitated === 0 && firefightersInjured === 0) {
        return {
          priorityId: prioId,
          label,
          outcome: 'atendida',
          evidence: 'Toda a guarnição concluiu a operação sem baixas ou ferimentos.',
        };
      }
      if (firefightersIncapacitated === 0) {
        return {
          priorityId: prioId,
          label,
          outcome: 'parcial',
          evidence: `${firefightersInjured} bombeiro(s) sofreram ferimentos controláveis durante a exposição.`,
        };
      }
      return {
        priorityId: prioId,
        label,
        outcome: 'comprometida',
        evidence: `${firefightersIncapacitated} bombeiro(s) ficaram incapacitados em serviço.`,
      };
    }

    if (prioId === 'contencao_propagacao') {
      if (activeFiresRemaining === 0 && structuralIntegrityPct >= 65) {
        return {
          priorityId: prioId,
          label,
          outcome: 'atendida',
          evidence: `Incêndio totalmente extinto com ${structuralIntegrityPct}% de integridade estrutural preservada.`,
        };
      }
      if (activeFiresRemaining === 0 || structuralIntegrityPct >= 50) {
        return {
          priorityId: prioId,
          label,
          outcome: 'parcial',
          evidence: `Dano estrutural de ${structuralDamagePct}% e ${activeFiresRemaining} foco(s) restante(s).`,
        };
      }
      return {
        priorityId: prioId,
        label,
        outcome: 'comprometida',
        evidence: `Propagação causou ${structuralDamagePct}% de dano estrutural com ${activeFiresRemaining} foco(s) ativos.`,
      };
    }

    if (prioId === 'protecao_vizinhos') {
      if (!neighborApplicable) {
        return {
          priorityId: prioId,
          label,
          outcome: 'atendida',
          evidence: 'Cenário sem edificação contígua diretamente exposta.',
        };
      }
      return neighborStatus === 'preservado'
        ? {
            priorityId: prioId,
            label,
            outcome: 'atendida',
            evidence: 'Imóvel vizinho protegido sem propagação lateral.',
          }
        : {
            priorityId: prioId,
            label,
            outcome: 'comprometida',
            evidence: 'As chamas atingiram o imóvel vizinho na divisa leste.',
          };
    }

    // controle_riscos
    const isolated = state.hazardsIsolated ?? 0;
    const hadGasBlast = (state.operations?.scenarioChanges ?? []).some((s) =>
      s.toLowerCase().includes('explos'),
    );
    if (!hadGasBlast && isolated > 0) {
      return {
        priorityId: prioId,
        label,
        outcome: 'atendida',
        evidence: `${isolated} risco(s) secundário(s) isolado(s) sem ignição explosiva.`,
      };
    }
    if (!hadGasBlast) {
      return {
        priorityId: prioId,
        label,
        outcome: 'parcial',
        evidence: 'Nenhum risco secundário foi isolado diretamente pela equipe, sem ocorrência de explosão.',
      };
    }
    return {
      priorityId: prioId,
      label,
      outcome: 'comprometida',
      evidence: 'Ocorreu ignição/explosão de risco secundário durante a ocorrência.',
    };
  });

  // Objectives met vs. unmet
  const objectivesMet: string[] = [];
  const objectivesUnmet: string[] = [];

  if (victimsRescued === victimsTotal && victimsTotal > 0) {
    objectivesMet.push(`Evacuação integral das vítimas (${victimsRescued}/${victimsTotal}).`);
  } else if (victimsTotal > 0) {
    objectivesUnmet.push(
      `Evacuação incompleta: ${victimsRescued}/${victimsTotal} salvas (${victimsLost} perdida(s)).`,
    );
  }

  if (activeFiresRemaining === 0) {
    objectivesMet.push('Extinção completa dos focos ativos de incêndio.');
  } else {
    objectivesUnmet.push(`${activeFiresRemaining} foco(s) de incêndio permaneceram ativos.`);
  }

  if (structuralIntegrityPct > 0) {
    if (structuralIntegrityPct >= 60) {
      objectivesMet.push(`Estabilidade estrutural mantida (${structuralIntegrityPct}%).`);
    } else {
      objectivesUnmet.push(`Comprometimento estrutural severo (${structuralDamagePct}% de dano).`);
    }
  } else {
    objectivesUnmet.push('Colapso estrutural total da edificação.');
  }

  if (neighborApplicable) {
    if (neighborStatus === 'preservado') {
      objectivesMet.push('Imóvel vizinho preservado contra propagação lateral.');
    } else {
      objectivesUnmet.push('Propagação lateral atingiu o imóvel vizinho.');
    }
  }

  if (firefightersIncapacitated === 0) {
    objectivesMet.push('Nenhuma baixa incapacitante na guarnição.');
  } else {
    objectivesUnmet.push(`${firefightersIncapacitated} bombeiro(s) incapacitado(s) durante o combate.`);
  }

  // Qualitative strengths & improvements derived from real telemetry
  const strengths: string[] = [];
  const improvements: string[] = [];

  if (victimsRescued === victimsTotal && victimsTotal > 0) {
    strengths.push('Busca, localização e evacuação das vítimas concluídas sem perdas.');
  }
  if (firefightersIncapacitated === 0 && firefightersInjured === 0) {
    strengths.push('Gestão segura da exposição térmica, EPR e rotatividade da guarnição.');
  }
  if ((state.hazardsIsolated ?? 0) > 0) {
    strengths.push(`Isolamento proativo de ${state.hazardsIsolated} risco(s) secundário(s) (energia/gás/inflamável).`);
  }
  if (ordersSummary.completed > 0) {
    strengths.push(`Coordenação estruturada: ${ordersSummary.completed}/${ordersSummary.totalIssued} ordem(ns) cumprida(s).`);
  }
  if (state.waterSystem.telemetry.refillsCount > 0 || state.waterSystem.hydrants.some((h) => h.connected)) {
    strengths.push('Sustentação logística do abastecimento hídrico via hidrante ou reabastecimento.');
  }

  if (victimsLost > 0) {
    improvements.push('Priorizar varredura rápida, ventilação de rotas e APH precoce para evitar perda de vítimas.');
  }
  if (firefightersIncapacitated > 0 || firefightersInjured > 0) {
    improvements.push('Monitorar nível de EPR e estresse térmico, ordenando recuo preventivo antes de baixas.');
  }
  if (neighborApplicable && neighborStatus === 'atingido') {
    improvements.push('Estabelecer linha de proteção na divisa leste antes que as chamas avancem para o vizinho.');
  }
  if (state.waterSystem.telemetry.supplyInterruptions > 0) {
    improvements.push(
      `Houve ${state.waterSystem.telemetry.supplyInterruptions} interrupção(ões) de linha de mangueira — proteger rotas de mangueira e conectar hidrantes mais cedo.`,
    );
  }
  if (structuralDamagePct >= 40) {
    improvements.push('Acelerar o combate aos focos de maior intensidade para reduzir fadiga estrutural.');
  }
  if (strengths.length === 0) {
    strengths.push('Resposta inicial estabelecida com posicionamento da viatura ABT na Zona Segura.');
  }
  if (improvements.length === 0) {
    improvements.push('Manter o padrão de reconhecimento prévio, coordenação de ordens e controle hídrico.');
  }

  // Qualitative Decision Quality Verdict
  const metPriorities = priorityEvaluations.filter((p) => p.outcome === 'atendida').length;
  const compromisedPriorities = priorityEvaluations.filter((p) => p.outcome === 'comprometida').length;

  let decisionQualityVerdict: string;
  if (result === 'victory' && compromisedPriorities === 0 && firefightersIncapacitated === 0) {
    decisionQualityVerdict =
      'Comando técnico consistente: as decisões sustentaram as prioridades definidas, equilibrando salvamento, segurança da guarnição e contenção do incêndio.';
  } else if (result === 'victory' && compromisedPriorities > 0) {
    decisionQualityVerdict =
      'Operação concluída com ressalvas táticas: o objetivo final foi alcançado, porém parte das prioridades operacionais sofreu impacto durante a evolução da ocorrência.';
  } else if (victimsRescued > 0 && metPriorities > 0) {
    decisionQualityVerdict =
      'Comando parcialmente efetivo sob alta pressão: houve preservação parcial de objetivos, mas a escalada ambiental superou o ritmo de contenção.';
  } else {
    decisionQualityVerdict =
      'Comando sobrecarregado pela evolução do sinistro: a sequência de reconhecimento, isolamento de riscos e distribuição de tarefas precisa ser antecipada.';
  }

  const keyDecisions = (state.operations?.decisionsLog ?? []).slice(-12).map(
    (d) => `[T${String(d.turn).padStart(2, '0')}] ${d.summary}`,
  );

  const criticalOccurrences = [
    ...(state.operations?.scenarioChanges ?? []),
    ...cmd.timeline
      .filter((t) => t.severity === 'critical')
      .map((t) => `[${t.timestamp}] ${t.title}: ${t.detail}`),
  ].filter((v, idx, arr) => arr.indexOf(v) === idx).slice(0, 12);

  const closureEntry: OperationalTimelineEntry = {
    id: `tl_close_${state.turn}`,
    turn: state.turn,
    timestamp: formatCommandClock(state.operations?.dispatch.callTime ?? '19:30', state.turn),
    category: 'encerramento',
    title: result === 'victory' ? 'Operação encerrada com sucesso' : 'Operação encerrada por condição crítica',
    detail: reason,
    severity: result === 'victory' ? 'info' : 'critical',
    actor: 'Comando',
    dedupeKey: `closure_${result}`,
  };

  const finalTimeline = cmd.timeline.some((t) => t.category === 'encerramento')
    ? [...cmd.timeline]
    : [...cmd.timeline, closureEntry];

  return {
    victimsLocated,
    victimsRescued,
    victimsTotal,
    victimsLost,
    firefightersInjured,
    firefightersIncapacitated,
    structuralDamagePct,
    structuralIntegrityPct,
    neighborApplicable,
    neighborStatus,
    resourcesConsumed: {
      waterLiters: state.waterSystem.telemetry.totalWaterUsedLiters,
      hoseLinesEstablished: state.waterSystem.telemetry.hoseLinesEstablished,
      refillsCount: state.waterSystem.telemetry.refillsCount,
      waterSourcesUsed: [...state.waterSystem.telemetry.sourcesUsed],
      supportsRequested,
      supportsArrived,
      extinguisherUses,
      thermalScans,
      hazardsIsolated: state.hazardsIsolated ?? 0,
    },
    operationDurationTurns: state.turn,
    operationDurationMinutes: Math.max(2, state.turn * 2),
    prioritiesDeclared: [...cmd.priorities],
    priorityEvaluations,
    ordersSummary,
    keyDecisions,
    criticalOccurrences,
    objectivesMet,
    objectivesUnmet,
    decisionQualityVerdict,
    strengths,
    improvements,
    timeline: finalTimeline,
  };
}
