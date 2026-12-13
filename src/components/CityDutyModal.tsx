import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Building2,
  Clock,
  Compass,
  MapPin,
  RefreshCw,
  Shield,
  Wind,
  X,
} from 'lucide-react';
import { CityDutyCall, DutyUrgency, generateCityDutyBoard } from '../game/cityDuty';
import { CampaignState } from '../game/campaign';

interface CityDutyModalProps {
  campaign: CampaignState;
  shiftSeed: number;
  hasUnfilledKia: boolean;
  onRerollShift: () => void;
  onSelectCall: (call: CityDutyCall) => void;
  onClose: () => void;
}

const URGENCY_META: Record<
  DutyUrgency,
  { label: string; color: string; stroke: string; badge: string }
> = {
  critica: {
    label: 'Crítica',
    color: '#EF4444',
    stroke: '#FCA5A5',
    badge: 'text-red-300 border-red-500/70 bg-red-950/50',
  },
  alta: {
    label: 'Alta',
    color: '#F59E0B',
    stroke: '#FDE68A',
    badge: 'text-amber-300 border-amber-500/70 bg-amber-950/40',
  },
  moderada: {
    label: 'Moderada',
    color: '#38BDF8',
    stroke: '#BAE6FD',
    badge: 'text-sky-300 border-sky-500/70 bg-sky-950/40',
  },
};

export const CityDutyModal: React.FC<CityDutyModalProps> = ({
  campaign,
  shiftSeed,
  hasUnfilledKia,
  onRerollShift,
  onSelectCall,
  onClose,
}) => {
  const board = useMemo(
    () => generateCityDutyBoard(campaign.day, shiftSeed, campaign.completedMissions),
    [campaign.day, shiftSeed, campaign.completedMissions],
  );
  const [selectedCallId, setSelectedCallId] = useState<string>(() => board.calls[0]?.id ?? '');

  const selectedCall =
    board.calls.find((c) => c.id === selectedCallId) ?? board.calls[0] ?? null;

  return (
    <div
      data-testid="city-duty-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Mapa de Plantão da Cidade"
      className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-2 sm:p-4 lg:p-6 animate-panel-in"
    >
      <div className="w-full max-w-6xl max-h-[92dvh] rounded-xl border border-slate-700/90 bg-[#0D131C] text-slate-100 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <header className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#121A26] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-sky-500/15 border border-sky-400/60 flex items-center justify-center text-sky-300 shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono-tabular text-[11px] text-amber-300 font-semibold">
                {board.shiftLabel} · CO-193 METROPOLITANO
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-100 leading-tight truncate">
                MAPA DE PLANTÃO DA CIDADE
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-300 mr-2">
              <Wind className="w-3.5 h-3.5 text-cyan-300" />
              <span>{board.weatherSummary}</span>
            </span>

            <button
              type="button"
              data-testid="city-duty-reroll-btn"
              onClick={onRerollShift}
              className="min-h-[40px] px-3 py-1.5 rounded-md border border-slate-700 bg-[#172130] hover:border-sky-400 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Novo Plantão</span>
            </button>

            <button
              type="button"
              data-testid="city-duty-close-btn"
              onClick={onClose}
              aria-label="Fechar Mapa de Plantão"
              className="w-10 h-10 rounded-md border border-slate-700 bg-[#172130] hover:border-slate-500 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Tactical Split */}
        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden tactical-scroll p-4 sm:p-5">
          <div className="lg:h-full grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
            {/* LEFT: Interactive Vector Tactical City Map */}
            <div className="lg:col-span-7 flex flex-col gap-2.5 min-h-[280px] sm:min-h-[340px]">
              <div className="relative flex-1 min-h-[260px] rounded-lg border border-slate-800 bg-[#090E15] overflow-hidden">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="xMidYMid slice"
                  className="w-full h-full block"
                  aria-label="Mapa tático de chamados da cidade"
                >
                  {/* Subtle Grid Lines */}
                  {[15, 30, 45, 60, 75, 90].map((v) => (
                    <g key={v} opacity="0.18">
                      <line x1={v} y1="0" x2={v} y2="100" stroke="#334155" strokeWidth="0.25" />
                      <line x1="0" y1={v} x2="100" y2={v} stroke="#334155" strokeWidth="0.25" />
                    </g>
                  ))}

                  {/* River / Canal */}
                  <path
                    d="M -2 84 C 18 76, 30 82, 48 72 S 78 52, 102 44"
                    fill="none"
                    stroke="#0C4A6E"
                    strokeWidth="4.2"
                    opacity="0.55"
                  />
                  <path
                    d="M -2 84 C 18 76, 30 82, 48 72 S 78 52, 102 44"
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth="0.45"
                    opacity="0.35"
                  />

                  {/* Major Arterial Roads & Ring Highway */}
                  <path
                    d="M 8 22 L 92 22 M 12 48 L 90 48 M 14 72 L 88 72 M 26 8 L 26 92 M 50 6 L 50 94 M 74 10 L 74 90"
                    fill="none"
                    stroke="#1E293B"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M 10 16 L 88 86"
                    fill="none"
                    stroke="#334155"
                    strokeWidth="0.7"
                    strokeDasharray="1.8 1.2"
                  />

                  {/* District Zones */}
                  <rect x="13" y="16" width="22" height="22" rx="1.5" fill="#131C2B" opacity="0.55" />
                  <rect x="39" y="34" width="22" height="20" rx="1.5" fill="#172030" opacity="0.65" />
                  <rect x="66" y="16" width="24" height="22" rx="1.5" fill="#1B1926" opacity="0.55" />
                  <rect x="10" y="52" width="32" height="24" rx="1.5" fill="#131C2B" opacity="0.55" />
                  <rect x="56" y="52" width="36" height="32" rx="1.5" fill="#12211C" opacity="0.45" />

                  {/* District Labels */}
                  <text x="14.5" y="19.5" fill="#64748B" fontSize="2.1" fontWeight="700" opacity="0.85">
                    JARDIM PAULISTA
                  </text>
                  <text x="59.5" y="37" textAnchor="end" fill="#64748B" fontSize="2.1" fontWeight="700" opacity="0.85">
                    CENTRO
                  </text>
                  <text x="88.5" y="19.5" textAnchor="end" fill="#64748B" fontSize="2.1" fontWeight="700" opacity="0.85">
                    DISTRITO VÉRTICE
                  </text>
                  <text x="11.5" y="74.5" fill="#64748B" fontSize="2.1" fontWeight="700" opacity="0.85">
                    BELA VISTA / ACÁCIAS
                  </text>
                  <text x="62" y="82.5" fill="#64748B" fontSize="2.1" fontWeight="700" opacity="0.85">
                    PERIMETRAL / RURAL
                  </text>

                  {/* Dispatch Route Vector from Station 01 HQ to Selected Call */}
                  {selectedCall && (
                    <line
                      x1="50"
                      y1="50"
                      x2={selectedCall.xPct}
                      y2={selectedCall.yPct}
                      stroke={URGENCY_META[selectedCall.urgency].color}
                      strokeWidth="0.7"
                      strokeDasharray="1.6 1.2"
                      opacity="0.9"
                    />
                  )}

                  {/* Estação 01 HQ Marker */}
                  <g transform="translate(50, 50)">
                    <rect
                      x="-3.2"
                      y="-3.2"
                      width="6.4"
                      height="6.4"
                      rx="1.2"
                      fill="#0F172A"
                      stroke="#38BDF8"
                      strokeWidth="0.7"
                    />
                    <text
                      x="0"
                      y="1"
                      textAnchor="middle"
                      fill="#E0F2FE"
                      fontSize="2.5"
                      fontWeight="800"
                    >
                      E1
                    </text>
                    <text
                      x="0"
                      y="6.4"
                      textAnchor="middle"
                      fill="#7DD3FC"
                      fontSize="2.1"
                      fontWeight="700"
                    >
                      ESTAÇÃO 01
                    </text>
                  </g>

                  {/* Interactive Incident Call Pins */}
                  {board.calls.map((call) => {
                    const isSelected = selectedCall?.id === call.id;
                    const meta = URGENCY_META[call.urgency];
                    return (
                      <g
                        key={call.id}
                        data-testid={`city-duty-pin-${call.missionId}`}
                        transform={`translate(${call.xPct}, ${call.yPct})`}
                        onClick={() => setSelectedCallId(call.id)}
                        style={{ cursor: 'pointer' }}
                        role="button"
                        tabIndex={0}
                        aria-label={`Selecionar chamado ${call.occurrenceCode} ${call.title} em ${call.district}`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedCallId(call.id);
                          }
                        }}
                      >
                        {isSelected && (
                          <circle
                            r="5.6"
                            fill="none"
                            stroke={meta.stroke}
                            strokeWidth="0.7"
                            opacity="0.95"
                          />
                        )}
                        <circle
                          r={isSelected ? '3.9' : '3.1'}
                          fill={meta.color}
                          stroke="#0B1016"
                          strokeWidth="0.8"
                        />
                        <text
                          x="0"
                          y="1.05"
                          textAnchor="middle"
                          fill="#0B1016"
                          fontSize="2.2"
                          fontWeight="900"
                        >
                          {call.occurrenceCode.replace('OC-', '')}
                        </text>
                        <text
                          x="0"
                          y="-4.8"
                          textAnchor="middle"
                          fill={isSelected ? '#F8FAFC' : '#CBD5E1'}
                          fontSize="2.2"
                          fontWeight={isSelected ? '800' : '600'}
                        >
                          {call.occurrenceCode}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Bottom Map Legend */}
                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-md bg-[#0B1016]/90 border border-slate-800 text-[11px] text-slate-300">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                      Crítica
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
                      Alta
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" />
                      Moderada
                    </span>
                  </div>
                  <span className="font-mono-tabular text-slate-400">
                    {board.calls.length} chamados ativos no plantão
                  </span>
                </div>
              </div>
            </div>

            {/* RIGHT: Active Call List + Selected Dossier */}
            <div className="lg:col-span-5 lg:h-full flex flex-col gap-3 min-h-0">
              {/* Compact Active Calls Queue */}
              <div className="space-y-1.5 max-h-[210px] lg:max-h-[235px] overflow-y-auto tactical-scroll pr-1">
                {board.calls.map((call) => {
                  const isSelected = selectedCall?.id === call.id;
                  const meta = URGENCY_META[call.urgency];
                  return (
                    <button
                      key={call.id}
                      type="button"
                      data-testid={`city-duty-row-${call.missionId}`}
                      onClick={() => setSelectedCallId(call.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#172334] border-sky-400/90 text-white'
                          : 'bg-[#111822] border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-tabular text-[11px] font-bold text-amber-300 shrink-0">
                            {call.occurrenceCode}
                          </span>
                          <span className="font-display text-sm font-bold truncate">
                            {call.title}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mt-1 font-mono-tabular">
                        <span className="truncate">{call.district}</span>
                        <span className="shrink-0">{call.windLabel}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Call Dossier */}
              {selectedCall && (
                <div
                  data-testid="city-duty-dossier"
                  className="flex-1 rounded-lg border border-slate-700/90 bg-[#121A25] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono-tabular text-[11px] text-amber-300 font-semibold flex items-center gap-1.5">
                          <span>{selectedCall.occurrenceCode}</span>
                          <span>·</span>
                          <span>VAR-{String(selectedCall.proceduralSeed).padStart(4, '0')}</span>
                          {selectedCall.hasSecondFloor && (
                            <>
                              <span>·</span>
                              <span className="text-sky-300">2 Pavimentos</span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display text-xl font-extrabold text-slate-100 leading-tight mt-0.5">
                          {selectedCall.title}
                        </h3>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                          URGENCY_META[selectedCall.urgency].badge
                        }`}
                      >
                        Urgência {URGENCY_META[selectedCall.urgency].label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span className="truncate">{selectedCall.address}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono-tabular">
                        <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>Chamado {selectedCall.callTime}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono-tabular">
                        <Wind className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                        <span>Vento {selectedCall.windLabel}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono-tabular text-amber-300">
                        <Award className="w-3.5 h-3.5 shrink-0" />
                        <span>Bônus +{selectedCall.prestigeBonus} prestígio</span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed bg-[#0C121B] border border-slate-800 rounded-md p-2.5">
                      {selectedCall.summary}
                    </p>

                    {hasUnfilledKia && (
                      <div className="text-xs text-red-300 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Recrute um substituto na Estação 01 antes de despachar.</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                      {selectedCall.hasSecondFloor ? (
                        <Building2 className="w-3.5 h-3.5 text-sky-400" />
                      ) : (
                        <Shield className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      <span>
                        {selectedCall.previouslyCompleted
                          ? 'Setor já atendido anteriormente'
                          : 'Nova ocorrência no plantão'}
                      </span>
                    </div>

                    <button
                      type="button"
                      data-testid="city-duty-dispatch-btn"
                      disabled={hasUnfilledKia}
                      onClick={() => onSelectCall(selectedCall)}
                      className={`min-h-[42px] px-4 py-2 rounded-md font-display text-base font-bold tracking-wide flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        hasUnfilledKia
                          ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          : 'bg-[#E5482E] hover:bg-[#DC3A20] text-white cursor-pointer'
                      }`}
                    >
                      <span>Atender Chamado</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
