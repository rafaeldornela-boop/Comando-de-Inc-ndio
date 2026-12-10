import React, { useState } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { PendingConfirmation } from '../game/contextualAdvisor';

interface ConfirmActionDialogProps {
  confirmation: PendingConfirmation;
  onConfirm: (suppressForMission: boolean) => void;
  onCancel: () => void;
}

export const ConfirmActionDialog: React.FC<ConfirmActionDialogProps> = ({
  confirmation,
  onConfirm,
  onCancel,
}) => {
  const [suppress, setSuppress] = useState(false);
  const isDanger = confirmation.severity === 'danger';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-action-title"
      aria-describedby="confirm-action-desc"
      data-testid="confirm-action-dialog"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-[2px] p-4 animate-panel-in"
    >
      <div className="w-full max-w-md bg-[#121923] border border-slate-700 rounded-lg p-5 shadow-2xl">
        <div className="flex items-start gap-3 mb-3">
          <div
            className={`w-10 h-10 rounded-md border flex items-center justify-center shrink-0 ${
              isDanger
                ? 'bg-red-500/15 border-red-500/60 text-red-300'
                : 'bg-amber-500/15 border-amber-500/60 text-amber-300'
            }`}
          >
            {isDanger ? <ShieldAlert className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <h2
              id="confirm-action-title"
              className="font-display text-2xl font-bold text-slate-100 leading-tight"
            >
              {confirmation.title}
            </h2>
            <p id="confirm-action-desc" className="text-sm text-slate-300 leading-relaxed mt-1">
              {confirmation.message}
            </p>
          </div>
        </div>

        <div
          className={`text-xs rounded-md px-3 py-2 mb-4 border ${
            isDanger
              ? 'bg-red-950/35 border-red-500/40 text-red-200'
              : 'bg-amber-950/30 border-amber-500/40 text-amber-200'
          }`}
        >
          <strong>Consequência:</strong> {confirmation.consequence}
        </div>

        {confirmation.allowSuppressForMission && (
          <label className="flex items-center gap-2 text-xs text-slate-400 mb-4 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={suppress}
              onChange={(e) => setSuppress(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 accent-amber-500"
            />
            <span>Não perguntar novamente nesta ocorrência</span>
          </label>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            data-testid="confirm-cancel-btn"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-md bg-[#1A2432] hover:bg-[#243144] border border-slate-700 text-slate-200 text-sm font-semibold transition-colors cursor-pointer min-h-[44px]"
          >
            Cancelar
          </button>
          <button
            type="button"
            data-testid="confirm-proceed-btn"
            onClick={() => onConfirm(suppress)}
            className={`px-4 py-2.5 rounded-md text-sm font-bold transition-colors cursor-pointer min-h-[44px] ${
              isDanger
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            }`}
          >
            {confirmation.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
