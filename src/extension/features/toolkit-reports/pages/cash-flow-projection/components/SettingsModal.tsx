import React from 'react';
import { ProjectionSettings, GoalDistribution } from '../types';
import { Sliders, X, ShieldCheck, Calendar, Layers, Laptop, CheckCircle2 } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ProjectionSettings;
  onUpdateSettings: (newSettings: Partial<ProjectionSettings>) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-lg bg-slate-800 text-teal-400">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Runway & Projection Settings
              </h3>
              <p className="text-xs text-slate-400">
                Configure safety buffers and cash flow modeling behavior
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          {/* Safety Buffer Setting */}
          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Minimum Safety Buffer Floor ($)
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                <input
                  type="number"
                  step="100"
                  value={settings.safetyBuffer}
                  onChange={(e) =>
                    onUpdateSettings({ safetyBuffer: Math.max(0, parseFloat(e.target.value) || 0) })
                  }
                  className="w-full pl-7 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-semibold focus:outline-none focus:border-teal-500"
                />
              </div>
              <div className="flex gap-1">
                {[500, 1000, 2500, 5000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => onUpdateSettings({ safetyBuffer: amt })}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] ${
                      settings.safetyBuffer === amt
                        ? 'bg-teal-500 text-slate-950 font-bold border-teal-400'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    ${amt.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              The chart will draw an alert threshold line and highlight any dates where your
              projected balance dips below this safety reserve.
            </p>
          </div>

          {/* Deduct Scheduled Transactions From Goals */}
          <div className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-400" />
                Deduct Scheduled Transactions from Goals
              </div>
              <input
                type="checkbox"
                checked={settings.deductScheduledFromGoals}
                onChange={(e) => onUpdateSettings({ deductScheduledFromGoals: e.target.checked })}
                className="w-4 h-4 rounded text-teal-500 bg-slate-900 border-slate-700 focus:ring-teal-500"
              />
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              When checked, if a category (such as Rent, Utilities, or Car Loan) has a scheduled
              transaction, its target amount is reduced by the scheduled payment so expenses are not
              double-counted.
            </p>
          </div>

          {/* Default Goal Distribution */}
          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Default Goal Distribution Cadence
            </label>
            <select
              value={settings.defaultGoalDistribution}
              onChange={(e) =>
                onUpdateSettings({
                  defaultGoalDistribution: e.target.value as GoalDistribution,
                })
              }
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-teal-500"
            >
              <option value="ynab_cadence">
                From YNAB (Honor each category's YNAB Target Cadence)
              </option>
              <option value="due_date">Due Date / Target Date (YNAB goal day)</option>
              <option value="end_of_month">End of Month Lump Sum</option>
              <option value="spread_weekly">Spread Weekly (4 installments per month)</option>
              <option value="spread_daily">Spread Daily (linear burn)</option>
            </select>
          </div>

          <div className="p-3 bg-slate-800/40 rounded-xl border border-slate-700/60 text-slate-300 text-[11px] leading-relaxed">
            <div className="font-semibold text-white flex items-center gap-1.5 mb-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
              Direct Live YNAB Integration
            </div>
            <p className="text-slate-400">
              Balances, scheduled transactions, and category targets are read directly from your
              open YNAB budget in this tab. What-If scenarios and toggles stay local in your
              browser.
            </p>
          </div>
        </div>

        <div className="flex justify-end pt-4 mt-4 border-t border-slate-800">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded-lg transition-colors text-xs"
          >
            Apply & Close
          </button>
        </div>
      </div>
    </div>
  );
};
