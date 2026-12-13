import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Compass,
  Droplets,
  Edit3,
  Eye,
  FastForward,
  Play,
  Radio,
  Shield,
  Target,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  buildSituationalAwarenessSnapshot,
  CERTAINTY_META,
  ensureCommandState,
  getCommandCenterSummary,
  ORDER_CATALOG,
  PRIORITY_CATALOG,
  PRIORITY_LIST,
  TIMELINE_CATEGORY_LABEL,
} from '../game/command';
import { getExecutableActiveOrders } from '../game/commandExecution';
import { getRoomById } from '../game/map';
import { SUPPORT_RESOURCE_CATALOG, SUPPORT_RESOURCE_ORDER } from '../game/operations';
import {
  GridPos,
  InformationCertainty,
  OperationalOrderKind,
  OperationalPriorityId,
  OrderScope,
  SupportResourceKind,
  TacticalGameState,
} from '../game/types';

export type OpsDrawerTab = 'command' | 'orders' | 'radio' | 'recon' | 'timeline' | 'supports';
export type MobileSheetSnap = 'half' | 'full';

const ORDER_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'Pendente',
    badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-500/45',
  },
  in_progress: {
    label: 'Em andamento',
    badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-500/45',
  },
  completed: {
    label: 'Concluída',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/45',
  },
  blocked: {
    label: 'Impedida',
    badgeClass: 'bg-red-500/20 text-red-200 border-red-500/50',
  },
  cancelled: {
    label: 'Cancelada',
    badgeClass: 'bg-slate-700/60 text-slate-400 border-slate-600/60',
  },
};

export const CommandCenterDrawer: React.FC<{
  state: TacticalGameState;
  isTurnAnimating: boolean;
  activeTab: OpsDrawerTab;
  onChangeTab: (tab: OpsDrawerTab) => void;
  onClose: () => void;
  onSelectFirefighter: (id: string) => void;
  onRequestSupport: (kind: SupportResourceKind) => void;
  onSetPriorities: (priorities: OperationalPriorityId[]) => void;
  onIssueOrder: (params: {
    kind: OperationalOrderKind;
    scope: OrderScope;
    assigneeId?: string;
    targetPos?: GridPos;
    targetLabel?: string;
  }) => void;
  onUpdateOrder: (orderId: string, kind: OperationalOrderKind, targetPos?: GridPos) => void;
  onCancelOrder: (orderId: string) => void;
  onExecuteOrderStep: (orderId: string) => void;
  onExecuteOrdersBatch: () => void;
}> = ({
  state,
  isTurnAnimating,
  activeTab,
  onChangeTab,
  onClose,
  onSelectFirefighter,
  onRequestSupport,
  onSetPriorities,
  onIssueOrder,
  onUpdateOrder,
  onCancelOrder,
  onExecuteOrderStep,
  onExecuteOrdersBatch,
}) => {
  const commandSummary = useMemo(() => getCommandCenterSummary(state), [state]);
  const awareness = useMemo(() => buildSituationalAwarenessSnapshot(state), [state]);
  const cmdState = useMemo(() => ensureCommandState(state), [state]);
  const executableOrdersCount = useMemo(
    () => getExecutableActiveOrders(state).length,
    [state],
  );

  const [orderScope, setOrderScope] = useState<OrderScope>('individual');
  const [orderKind, setOrderKind] = useState<OperationalOrderKind>('resgatar_vitima');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editingKind, setEditingKind] = useState<OperationalOrderKind>('combater_incendio');
  const [mobileSnap, setMobileSnap] = useState<MobileSheetSnap>('half');
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const dragStartYRef = useRef<number | null>(null);

  const selectedFf = state.firefighters.find((f) => f.id === state.selectedFirefighterId);
  const inspectedRoom = state.inspectedTile
    ? getRoomById(
        state,
        state.tiles[state.inspectedTile.y]?.[state.inspectedTile.x]?.roomId ?? '',
      )
    : undefined;

  const handleTogglePriority = (prioId: OperationalPriorityId) => {
    const current = commandSummary.priorities;
    if (current.includes(prioId)) {
      if (current.length <= 1) return;
      onSetPriorities(current.filter((p) => p !== prioId));
    } else {
      const next = [...current, prioId].slice(-3);
      onSetPriorities(next);
    }
  };

  const handleSubmitOrder = () => {
    onIssueOrder({
      kind: orderKind,
      scope: orderScope,
      assigneeId: orderScope === 'individual' ? selectedFf?.id : undefined,
      targetPos: state.inspectedTile ?? undefined,
      targetLabel: inspectedRoom?.name,
    });
  };

  // Vertical touch drag handlers on the mobile bottom-sheet handle bar
  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
    setDragOffsetY(0);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = e.clientY - dragStartYRef.current;
    // Clamp upward stretch to -90px, allow downward slide freely
    setDragOffsetY(Math.max(-90, dy));
  };

  const handleSheetPointerEnd = () => {
    if (dragStartYRef.current === null) return;
    const dy = dragOffsetY;
    dragStartYRef.current = null;
    setDragOffsetY(0);

    if (mobileSnap === 'half') {
      if (dy > 64) {
        onClose();
      } else if (dy < -42) {
        setMobileSnap('full');
      }
    } else {
      if (dy > 150) {
        onClose();
      } else if (dy > 52) {
        setMobileSnap('half');
      }
    }
  };

  const radioCount = state.operations?.radioMessages.length ?? 0;
  const activeOrdersCount = commandSummary.orderCounts.active + commandSummary.orderCounts.blocked;
  const timelineEntries = useMemo(
    () => [...cmdState.timeline].reverse(),
    [cmdState.timeline],
  );

  const certaintyOrder: InformationCertainty[] = [
    'observada',
    'confirmada',
    'relatada',
    'suspeita',
    'nao_investigada',
  ];

  const mobileHeightClass =
    mobileSnap === 'full'
      ? 'h-[62dvh] max-h-[540px]'
      : 'h-[35dvh] min-h-[225px] max-h-[295px]';

  return (
    <aside
      aria-label="Central de Comando, Ordens, Rádio, Consciência Situacional e Apoios"
      data-testid="radio-ops-drawer"
      data-sheet-snap={mobileSnap}
      style={
        dragOffsetY !== 0
          ? { transform: `translateY(${Math.max(0, dragOffsetY)}px)` }
          : undefined
      }
      className={`bg-[#101721]/98 border-t border-x md:border border-slate-700/90 rounded-t-2xl md:rounded-lg px-3 pt-1.5 pb-2.5 md:p-3 text-xs text-slate-300 shadow-2xl flex flex-col animate-panel-in transition-[height] duration-200 ${mobileHeightClass} md:h-auto md:min-h-0 md:max-h-[calc(100dvh-215px)] w-full md:w-[345px] lg:w-[368px] safe-inset-x`}
    >
      {/* Mobile Touch Drag Handle (swipe up to expand, down to halve or close) */}
      <div
        data-testid="command-sheet-handle"
        onPointerDown={handleSheetPointerDown}
        onPointerMove={handleSheetPointerMove}
        onPointerUp={handleSheetPointerEnd}
        onPointerCancel={handleSheetPointerEnd}
        className="md:hidden flex flex-col items-center justify-center py-1.5 -mt-0.5 mb-1 cursor-grab active:cursor-grabbing touch-none shrink-0"
      >
        <span className="w-11 h-1.5 rounded-full bg-slate-500/80" aria-hidden="true" />
      </div>

      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-4 h-4 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-sm sm:text-base font-bold text-slate-100 leading-none truncate">
              Central de Comando
            </div>
            {inspectedRoom && (
              <div className="md:hidden text-[10px] text-amber-300 truncate mt-0.5">
                Setor alvo: {inspectedRoom.name}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="command-sheet-snap-btn"
            onClick={() => setMobileSnap((prev) => (prev === 'half' ? 'full' : 'half'))}
            aria-label={mobileSnap === 'half' ? 'Expandir Central de Comando' : 'Reduzir Central de Comando para ver o mapa'}
            title={mobileSnap === 'half' ? 'Expandir painel' : 'Reduzir painel para ver mais do mapa'}
            className="md:hidden w-11 h-11 rounded-md bg-[#16202D] border border-slate-700/80 flex items-center justify-center text-slate-300 hover:text-white active:scale-95 cursor-pointer"
          >
            {mobileSnap === 'half' ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            data-testid="command-drawer-close-btn"
            onClick={onClose}
            aria-label="Fechar central de comando"
            className="w-11 h-11 md:w-8 md:h-8 rounded-md bg-[#16202D] md:bg-transparent border border-slate-700/80 md:border-transparent hover:bg-slate-800 flex items-center justify-center text-slate-300 hover:text-white active:scale-95 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Responsive Segmented Tabs: Single-row touch scroller on mobile, 2x3 grid on tablet/desktop */}
      <div className="flex md:grid md:grid-cols-3 gap-1.5 md:gap-1 p-1 rounded-md bg-[#0B1017] border border-slate-800 mb-2 shrink-0 overflow-x-auto touch-scroll-x">
        <button
          type="button"
          data-testid="ops-tab-command"
          onClick={() => onChangeTab('command')}
          className={`min-h-[42px] md:min-h-[32px] px-3 md:px-1.5 py-1.5 rounded text-xs md:text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 md:gap-1 transition-colors ${
            activeTab === 'command'
              ? 'bg-[#1B2635] text-white border-sky-400/70'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" />
          <span>Comando</span>
        </button>
        <button
          type="button"
          data-testid="ops-tab-orders"
          onClick={() => onChangeTab('orders')}
          className={`min-h-[42px] md:min-h-[32px] px-3 md:px-1.5 py-1.5 rounded text-xs md:text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 md:gap-1 transition-colors ${
            activeTab === 'orders'
              ? 'bg-[#1B2635] text-white border-sky-400/70'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" />
          <span>Ordens{activeOrdersCount > 0 ? ` (${activeOrdersCount})` : ''}</span>
        </button>
        <button
          type="button"
          data-testid="ops-tab-radio"
          onClick={() => onChangeTab('radio')}
          className={`min-h-[42px] md:min-h-[32px] px-3 md:px-1.5 py-1.5 rounded text-xs md:text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 md:gap-1 transition-colors ${
            activeTab === 'radio'
              ? 'bg-[#1B2635] text-white border-sky-400/70'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Radio className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" />
          <span>Rádio ({radioCount})</span>
        </button>
        <button
          type="button"
          data-testid="ops-tab-recon"
          onClick={() => onChangeTab('recon')}
          className={`min-h-[42px] md:min-h-[32px] px-3 md:px-1.5 py-1.5 rounded text-xs md:text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 md:gap-1 transition-colors ${
            activeTab === 'recon'
              ? 'bg-[#1B2635] text-white border-sky-400/70'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Eye className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" />
          <span>Recon ({awareness.exploredRoomCount}/{awareness.totalInteriorRoomCount})</span>
        </button>
        <button
          type="button"
          data-testid="ops-tab-timeline"
          onClick={() => onChangeTab('timeline')}
          className={`min-h-[42px] md:min-h-[32px] px-3 md:px-1.5 py-1.5 rounded text-xs md:text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 md:gap-1 transition-colors ${
            activeTab === 'timeline'
              ? 'bg-[#1B2635] text-white border-sky-400/70'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Clock className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" />
          <span>Histórico</span>
        </button>
        <button
          type="button"
          data-testid="ops-tab-supports"
          onClick={() => onChangeTab('supports')}
          className={`min-h-[42px] md:min-h-[32px] px-3 md:px-1.5 py-1.5 rounded text-xs md:text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 md:gap-1 transition-colors ${
            activeTab === 'supports'
              ? 'bg-[#1B2635] text-white border-sky-400/70'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Compass className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" />
          <span>Apoios</span>
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll space-y-2.5 pr-0.5 pb-1">
        {/* ==================== TAB 1: COMANDO ==================== */}
        {activeTab === 'command' && (
          <div data-testid="command-center-panel" className="space-y-2.5">
            {/* Operational Priorities */}
            <div className="rounded-md border border-slate-800 bg-[#0D131C] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-sky-300">
                  Prioridades Operacionais (até 3)
                </span>
                <span className="text-[10px] text-slate-400 hidden sm:inline">Orienta ordens</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRIORITY_LIST.map((prioId) => {
                  const def = PRIORITY_CATALOG[prioId];
                  const rank = commandSummary.priorities.indexOf(prioId);
                  const active = rank >= 0;
                  return (
                    <button
                      key={prioId}
                      type="button"
                      data-testid={`priority-toggle-${prioId}`}
                      disabled={isTurnAnimating}
                      onClick={() => handleTogglePriority(prioId)}
                      title={def.description}
                      className={`min-h-[40px] md:min-h-[30px] px-3 md:px-2 py-1.5 md:py-1 rounded border text-xs md:text-[10px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-500/20 border-sky-400/80 text-sky-100'
                          : 'bg-[#111822] border-slate-700/80 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {active ? `${rank + 1}º ` : ''}
                      {def.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Logistics & Live Alerts */}
            <div className="rounded-md border border-slate-800 bg-[#0D131C] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs md:text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <Droplets className="w-3.5 h-3.5 text-sky-400" />
                  Logística Hídrica
                </span>
                <span className="font-mono-tabular text-sky-300 font-semibold">
                  ABT {commandSummary.logistics.truckWaterLiters}L ({commandSummary.logistics.truckWaterPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] md:text-[10px] text-slate-400">
                <span>
                  Linhas ativas: <strong className="text-slate-200">{commandSummary.logistics.activeHoseLines}</strong>
                  {commandSummary.logistics.impairedHoseLines > 0 && (
                    <span className="text-amber-300">
                      {' '}· {commandSummary.logistics.impairedHoseLines} interrompida(s)
                    </span>
                  )}
                </span>
                <span>
                  Hidrantes: {commandSummary.logistics.connectedHydrants}/{commandSummary.logistics.totalHydrants}
                </span>
              </div>

              {commandSummary.alerts.length > 0 && (
                <div className="pt-1.5 border-t border-slate-800/90 space-y-1.5">
                  {commandSummary.alerts.map((al) => (
                    <div
                      key={al.id}
                      className={`flex items-start gap-1.5 rounded px-2.5 py-1.5 text-[11px] md:text-[10px] leading-snug ${
                        al.severity === 'critical'
                          ? 'bg-red-950/40 text-red-200 border border-red-500/40'
                          : 'bg-amber-950/30 text-amber-200 border border-amber-500/35'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{al.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Batch Orders Execution when active orders are ready */}
            {executableOrdersCount > 0 && (
              <button
                type="button"
                data-testid="command-exec-orders-batch-btn"
                disabled={isTurnAnimating}
                onClick={onExecuteOrdersBatch}
                className="w-full min-h-[42px] md:min-h-[36px] px-3 py-2 rounded-md border border-emerald-400/75 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FastForward className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>Executar ordens ativas (lote · {executableOrdersCount})</span>
              </button>
            )}

            {/* Crew Operational Board */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400">
                  Guarnição ({commandSummary.crew.length} militares)
                </span>
                <span className="text-[10px] text-slate-400">
                  {commandSummary.orderCounts.active} em curso · {commandSummary.orderCounts.completed} concluída(s)
                </span>
              </div>
              {commandSummary.crew.map((member) => {
                const isSelected = member.id === state.selectedFirefighterId;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => onSelectFirefighter(member.id)}
                    className={`w-full text-left rounded-md border p-2.5 transition-colors cursor-pointer min-h-[60px] ${
                      isSelected
                        ? 'bg-[#162232] border-sky-500/75'
                        : 'bg-[#0D131C] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100 text-xs md:text-[11px] truncate">
                        {member.callsign} · Eq. {member.squad === 'bravo' ? 'Bravo' : 'Alfa'}
                      </span>
                      <span
                        className={`text-[11px] md:text-[10px] font-mono-tabular font-semibold shrink-0 ${
                          member.status === 'incapacitated'
                            ? 'text-red-400'
                            : member.ap === 0
                              ? 'text-slate-500'
                              : 'text-emerald-300'
                        }`}
                      >
                        {member.status === 'incapacitated'
                          ? 'Incapacitado'
                          : `${member.ap}/${member.maxAp} PA`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] md:text-[10px] text-slate-400 mt-1">
                      <span className="truncate">{member.specialtyLabel} · {member.roomName}</span>
                      <span
                        className={`shrink-0 ml-2 ${
                          member.air <= 30
                            ? 'text-red-300 font-semibold'
                            : 'text-slate-300'
                        }`}
                      >
                        {member.conditionLabel} · EPR {member.air}%
                      </span>
                    </div>

                    <div className="text-[11px] md:text-[10px] text-slate-400 mt-1 truncate">
                      Kit: {member.equipmentShort.join(', ')}
                      {member.hoseStatus !== 'Sem mangueira' ? ` · Linha: ${member.hoseStatus}` : ''}
                    </div>

                    {member.activeOrder ? (
                      <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                        <span className="text-[11px] md:text-[10px] text-sky-200 truncate">
                          Ordem: <strong>{ORDER_CATALOG[member.activeOrder.kind].shortLabel}</strong>
                          {member.activeOrder.targetLabel ? ` (${member.activeOrder.targetLabel})` : ''}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                            ORDER_STATUS_META[member.activeOrder.status]?.badgeClass ?? ''
                          }`}
                        >
                          {ORDER_STATUS_META[member.activeOrder.status]?.label ?? member.activeOrder.status}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-1 text-[10px] text-slate-500">
                        Sem ordem ativa — aguardando diretriz
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: ORDENS ==================== */}
        {activeTab === 'orders' && (
          <div data-testid="orders-panel" className="space-y-2.5">
            {/* Issue New Order Form */}
            <div className="rounded-md border border-slate-800 bg-[#0D131C] p-2.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-sky-300">
                  Emitir Ordem Operacional
                </span>
                {inspectedRoom && (
                  <span className="text-[11px] text-amber-300 flex items-center gap-1">
                    <Target className="w-3 h-3" />
                    {inspectedRoom.name}
                  </span>
                )}
              </div>

              {/* Scope Selector */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'individual', label: selectedFf?.callsign ?? 'Militar' },
                    { id: 'alfa', label: 'Eq. Alfa' },
                    { id: 'bravo', label: 'Eq. Bravo' },
                    { id: 'all', label: 'Todos' },
                  ] as Array<{ id: OrderScope; label: string }>
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    data-testid={`order-scope-${s.id}`}
                    onClick={() => setOrderScope(s.id)}
                    className={`min-h-[42px] md:min-h-[30px] px-2 py-1.5 md:py-1 rounded border text-xs md:text-[10px] font-semibold truncate cursor-pointer ${
                      orderScope === s.id
                        ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                        : 'bg-[#111822] border-slate-700/80 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Order Kind Selector (Priority-ranked first!) */}
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">
                  Diretriz (ordenadas pelas prioridades atuais)
                </span>
                <select
                  data-testid="order-kind-select"
                  value={orderKind}
                  onChange={(e) => setOrderKind(e.target.value as OperationalOrderKind)}
                  className="w-full min-h-[44px] md:min-h-[34px] rounded border border-slate-700 bg-[#111822] text-slate-100 text-xs md:text-[11px] px-2.5 py-2 md:py-1.5 focus:outline-none focus:border-sky-400"
                >
                  {commandSummary.rankedOrders.map((k) => {
                    const entry = ORDER_CATALOG[k];
                    const isPriorityMatch = commandSummary.priorities.some((p) =>
                      entry.alignedPriorities.includes(p),
                    );
                    return (
                      <option key={k} value={k}>
                        {isPriorityMatch ? '★ ' : ''}
                        {entry.label}
                      </option>
                    );
                  })}
                </select>
              </label>

              <p className="text-[11px] md:text-[10px] text-slate-400 leading-snug">
                {ORDER_CATALOG[orderKind].description}
              </p>

              <button
                type="button"
                data-testid="issue-order-btn"
                disabled={isTurnAnimating}
                onClick={handleSubmitOrder}
                className="w-full min-h-[44px] md:min-h-[36px] py-2 px-3 rounded-md border border-sky-400/80 bg-sky-500/20 hover:bg-sky-500/30 text-sky-100 text-xs font-semibold transition-colors cursor-pointer"
              >
                Emitir Ordem
                {orderScope === 'individual' && selectedFf
                  ? ` para ${selectedFf.callsign}`
                  : orderScope === 'alfa'
                    ? ' Coletiva (Eq. Alfa)'
                    : orderScope === 'bravo'
                      ? ' Coletiva (Eq. Bravo)'
                      : ' para Toda Guarnição'}
              </button>
            </div>

            {/* Batch Execution Button */}
            <button
              type="button"
              data-testid="exec-orders-batch-btn"
              disabled={isTurnAnimating || executableOrdersCount === 0}
              onClick={onExecuteOrdersBatch}
              title="Executa 1 passo simultâneo para cada ordem ativa cuja guarnição ainda tenha PA"
              className={`w-full min-h-[44px] md:min-h-[38px] px-3 py-2 rounded-md border text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                executableOrdersCount > 0 && !isTurnAnimating
                  ? 'border-emerald-400/80 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 cursor-pointer'
                  : 'border-slate-800 bg-[#0D131C] text-slate-500 cursor-not-allowed'
              }`}
            >
              <FastForward className="w-3.5 h-3.5 shrink-0" />
              <span>
                Executar ordens ativas (lote)
                {executableOrdersCount > 0 ? ` · ${executableOrdersCount}` : ''}
              </span>
            </button>

            {/* Issued Orders List */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-400">
                Ordens Registradas ({cmdState.orders.length})
              </div>
              {cmdState.orders.length === 0 ? (
                <p className="text-xs text-slate-400 leading-snug">
                  Nenhuma ordem emitida ainda. Selecione um bombeiro ou equipe acima para distribuir tarefas.
                </p>
              ) : (
                cmdState.orders.map((ord) => {
                  const statusMeta = ORDER_STATUS_META[ord.status];
                  const isActive =
                    ord.status === 'pending' ||
                    ord.status === 'in_progress' ||
                    ord.status === 'blocked';
                  const isEditing = editingOrderId === ord.id;

                  return (
                    <div
                      key={ord.id}
                      data-testid={`order-card-${ord.id}`}
                      className="rounded-md border border-slate-800 bg-[#0D131C] p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-xs md:text-[11px] text-slate-100 truncate">
                            {ord.assigneeCallsign} · {ORDER_CATALOG[ord.kind].shortLabel}
                          </div>
                          <div className="text-[11px] md:text-[10px] text-slate-400">
                            {ord.targetLabel ? `Alvo: ${ord.targetLabel} · ` : ''}
                            T{String(ord.issuedTurn).padStart(2, '0')}
                            {ord.alignedPriority && (
                              <span className="text-sky-300">
                                {' '}· {PRIORITY_CATALOG[ord.alignedPriority].shortLabel}
                              </span>
                            )}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      {ord.statusReason && (
                        <div
                          className={`text-[11px] md:text-[10px] leading-snug ${
                            ord.status === 'blocked' ? 'text-red-300' : 'text-slate-300'
                          }`}
                        >
                          {ord.statusReason}
                        </div>
                      )}

                      {isEditing && (
                        <div className="flex items-center gap-1.5 pt-1">
                          <select
                            aria-label="Nova diretriz da ordem"
                            value={editingKind}
                            onChange={(e) => setEditingKind(e.target.value as OperationalOrderKind)}
                            className="flex-1 min-h-[42px] md:min-h-[32px] rounded border border-slate-700 bg-[#111822] text-slate-100 text-xs md:text-[10px] px-2 py-1"
                          >
                            {commandSummary.rankedOrders.map((k) => (
                              <option key={k} value={k}>
                                {ORDER_CATALOG[k].label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            data-testid={`confirm-edit-order-${ord.id}`}
                            onClick={() => {
                              onUpdateOrder(ord.id, editingKind, state.inspectedTile ?? ord.targetPos);
                              setEditingOrderId(null);
                            }}
                            className="min-h-[42px] md:min-h-[32px] px-3 py-1 rounded bg-sky-500/25 border border-sky-400/70 text-sky-100 text-xs md:text-[10px] font-semibold cursor-pointer"
                          >
                            Salvar
                          </button>
                        </div>
                      )}

                      {isActive && (
                        <div className="flex items-center gap-1.5 pt-1.5 border-t border-slate-800/80">
                          <button
                            type="button"
                            data-testid={`exec-order-step-${ord.id}`}
                            disabled={isTurnAnimating}
                            onClick={() => onExecuteOrderStep(ord.id)}
                            title="Executa 1 passo real respeitando PA, equipamentos, água e obstáculos"
                            className="flex-1 min-h-[44px] md:min-h-[32px] py-1.5 px-2.5 rounded border border-emerald-500/60 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-xs md:text-[10px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 md:w-3 md:h-3" />
                            <span>Executar passo</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`edit-order-btn-${ord.id}`}
                            disabled={isTurnAnimating}
                            onClick={() => {
                              setEditingOrderId(isEditing ? null : ord.id);
                              setEditingKind(ord.kind);
                            }}
                            className="min-h-[44px] md:min-h-[32px] py-1.5 px-3 md:px-2 rounded border border-slate-700 bg-[#111822] hover:border-slate-500 text-slate-300 text-xs md:text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 md:w-3 md:h-3" />
                            <span>Alterar</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`cancel-order-btn-${ord.id}`}
                            disabled={isTurnAnimating}
                            onClick={() => onCancelOrder(ord.id)}
                            aria-label={`Cancelar ordem de ${ord.assigneeCallsign}`}
                            className="min-h-[44px] min-w-[44px] md:min-h-[32px] md:min-w-[32px] rounded border border-red-500/40 bg-red-950/25 hover:bg-red-950/45 text-red-300 flex items-center justify-center cursor-pointer"
                          >
                            <XCircle className="w-4 h-4 md:w-3.5 md:h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: RÁDIO ==================== */}
        {activeTab === 'radio' && (
          <div className="space-y-2">
            {(state.operations?.radioMessages ?? []).length === 0 ? (
              <p className="text-slate-400 py-2">Nenhuma transmissão de rádio registrada.</p>
            ) : (
              state.operations!.radioMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-md border p-2.5 leading-snug ${
                    msg.severity === 'critical'
                      ? 'bg-red-950/30 border-red-500/50 text-red-100'
                      : msg.severity === 'warning'
                        ? 'bg-amber-950/25 border-amber-500/45 text-amber-100'
                        : 'bg-[#0D131C] border-slate-800/90 text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] md:text-[10px] mb-1">
                    <span className="font-semibold text-sky-300 truncate">{msg.senderLabel}</span>
                    <span className="font-mono-tabular text-slate-400 shrink-0">
                      {msg.timestamp} · T{String(msg.turn).padStart(2, '0')}
                    </span>
                  </div>
                  <p className="text-xs md:text-[11px] leading-snug">{msg.text}</p>
                </div>
              ))
            )}
          </div>
        )}

        {/* ==================== TAB 4: RECON / CONSCIÊNCIA SITUACIONAL ==================== */}
        {activeTab === 'recon' && state.operations && (
          <div data-testid="situational-awareness-panel" className="space-y-2.5">
            <div className="rounded border border-slate-800 bg-[#0D131C] p-2.5 text-[11px] md:text-[10px] text-slate-300 flex items-center justify-between">
              <span>Consciência Situacional (percepção real)</span>
              <span className="font-mono-tabular font-semibold text-sky-300">
                {awareness.exploredRoomCount}/{awareness.totalInteriorRoomCount} setores
              </span>
            </div>

            {certaintyOrder.map((cert) => {
              const items = awareness[cert];
              const meta = CERTAINTY_META[cert];
              return (
                <div key={cert} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] md:text-[10px] font-semibold px-2 py-0.5 rounded border ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    <span className="font-mono-tabular text-[11px] md:text-[10px] text-slate-400">{items.length}</span>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-[11px] md:text-[10px] text-slate-500 pl-1">Nenhum registro nesta categoria.</p>
                  ) : (
                    items.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        className="rounded border border-slate-800/90 bg-[#0D131C] p-2.5 text-xs md:text-[11px] leading-snug"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-100">{item.title}</span>
                          {item.source && (
                            <span className="text-[10px] text-slate-400 shrink-0">{item.source}</span>
                          )}
                        </div>
                        <p className="text-slate-300 mt-0.5 text-[11px] md:text-[10px]">{item.detail}</p>
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== TAB 5: HISTÓRICO OPERACIONAL ==================== */}
        {activeTab === 'timeline' && (
          <div data-testid="operational-timeline-panel" className="space-y-2">
            <p className="text-[11px] md:text-[10px] text-slate-400 leading-snug">
              Registro cronológico dos marcos reais da ocorrência (chegada, descobertas, ordens, propagação e apoios).
            </p>
            {timelineEntries.length === 0 ? (
              <p className="text-slate-400 py-2">Nenhum marco registrado ainda.</p>
            ) : (
              timelineEntries.map((ev) => (
                <div
                  key={ev.id}
                  className={`rounded-md border p-2.5 leading-snug ${
                    ev.severity === 'critical'
                      ? 'bg-red-950/30 border-red-500/45 text-red-100'
                      : ev.severity === 'warning'
                        ? 'bg-amber-950/25 border-amber-500/40 text-amber-100'
                        : 'bg-[#0D131C] border-slate-800/90 text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] md:text-[10px] mb-0.5">
                    <span className="font-semibold text-sky-300">
                      {TIMELINE_CATEGORY_LABEL[ev.category]}
                      {ev.actor ? ` · ${ev.actor}` : ''}
                    </span>
                    <span className="font-mono-tabular text-slate-400 shrink-0">
                      {ev.timestamp} · T{String(ev.turn).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="font-semibold text-xs md:text-[11px]">{ev.title}</div>
                  <p className="text-[11px] md:text-[10px] text-slate-300 mt-0.5">{ev.detail}</p>
                </div>
              ))
            )}
          </div>
        )}

        {/* ==================== TAB 6: APOIOS ==================== */}
        {activeTab === 'supports' && state.operations && (
          <div className="space-y-2">
            <p className="text-xs md:text-[11px] text-slate-400 leading-snug">
              Apoios solicitados levam turnos para chegar e geram efeitos concretos na ocorrência.
            </p>
            {SUPPORT_RESOURCE_ORDER.map((kind) => {
              const sup = state.operations!.supports[kind];
              const def = SUPPORT_RESOURCE_CATALOG[kind];
              const canRequest = sup.status === 'available' && !isTurnAnimating;

              return (
                <div
                  key={kind}
                  className="rounded border border-slate-800 bg-[#0D131C] p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100 text-xs md:text-[11px]">{sup.name}</span>
                    <span
                      className={`font-mono-tabular text-[11px] md:text-[10px] font-semibold shrink-0 ${
                        sup.status === 'on_scene'
                          ? 'text-emerald-300'
                          : sup.status === 'en_route'
                            ? 'text-amber-300'
                            : sup.status === 'unavailable'
                              ? 'text-slate-500'
                              : 'text-sky-300'
                      }`}
                    >
                      {sup.status === 'on_scene'
                        ? 'No local'
                        : sup.status === 'en_route'
                          ? `A caminho · ${sup.etaTurnsRemaining}T`
                          : sup.status === 'unavailable'
                            ? 'Indisponível'
                            : `ETA ${kind === 'bombeiros' && state.turn >= 2 ? 1 : def.etaTurns}T`}
                    </span>
                  </div>
                  <p className="text-xs md:text-[11px] text-slate-400 leading-snug">
                    {sup.status === 'unavailable' ? sup.unavailableReason : def.operationalEffect}
                  </p>
                  {sup.status === 'available' && (
                    <button
                      type="button"
                      data-testid={`request-support-${kind}`}
                      disabled={!canRequest}
                      onClick={() => onRequestSupport(kind)}
                      className="w-full min-h-[44px] md:min-h-[34px] py-2 px-3 rounded border border-sky-400/70 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100 text-xs md:text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      Solicitar via Rádio
                    </button>
                  )}
                  {sup.status === 'on_scene' && (
                    <div className="flex items-center gap-1.5 text-[11px] md:text-[10px] text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Em operação no cenário</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
