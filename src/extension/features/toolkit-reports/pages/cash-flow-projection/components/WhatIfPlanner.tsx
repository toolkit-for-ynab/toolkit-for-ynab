import React, { useState } from 'react';
import { WhatIfTransaction, YnabAccount, ProjectionSettings, RecurrenceFrequency } from '../types';
import { formatCurrency, formatDisplayDate } from '../projectionEngine';
import {
  Sparkles,
  Plus,
  Trash2,
  Calendar,
  ToggleLeft,
  ToggleRight,
  ArrowUpRight,
  ArrowDownRight,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  Layers,
  Clock,
  Building,
} from 'lucide-react';

interface WhatIfPlannerProps {
  whatIfs: WhatIfTransaction[];
  accounts: YnabAccount[];
  settings: ProjectionSettings;
  onUpdateSettings?: (newSettings: Partial<ProjectionSettings>) => void;
  onToggleWhatIf: (id: string) => void;
  onAddWhatIf: (wif: Omit<WhatIfTransaction, 'id'>) => void;
  onDeleteWhatIf: (id: string) => void;
  onSwitchToChart?: () => void;
}

export const WhatIfPlanner: React.FC<WhatIfPlannerProps> = ({
  whatIfs,
  accounts,
  settings,
  onUpdateSettings,
  onToggleWhatIf,
  onAddWhatIf,
  onDeleteWhatIf,
  onSwitchToChart,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [payee, setPayee] = useState('');
  const [amount, setAmount] = useState('');
  const [isOutflow, setIsOutflow] = useState(true);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('never');
  const [accountId, setAccountId] = useState('all');
  const [date, setDate] = useState(
    new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
  );
  const [category, setCategory] = useState('');
  const [memo, setMemo] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amount) || 0;
    if (!payee || val <= 0) return;

    onAddWhatIf({
      payee_name: payee,
      amount: isOutflow ? -Math.abs(val) : Math.abs(val),
      date,
      frequency,
      category_name: category || 'What-If Scenario',
      account_id: accountId,
      memo,
      enabled: true,
    });

    setPayee('');
    setAmount('');
    setCategory('');
    setMemo('');
    setFrequency('never');
    setShowAddForm(false);
  };

  const activeWhatIfs = whatIfs.filter((w) => w.enabled);
  const totalNetWhatIf = activeWhatIfs.reduce((sum, w) => sum + w.amount, 0);

  // Compute startDate & endDate to check if within horizon
  const todayStr = settings.startDate || new Date().toISOString().split('T')[0];
  const startMs = new Date(todayStr).getTime();
  const endMs = startMs + (settings.horizonDays - 1) * 86400000;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>What-If Scenario Sandbox</span>
              <Sparkles className="w-4 h-4 text-amber-400" />
            </h3>
            <span className="text-xs bg-amber-950/80 text-amber-300 border border-amber-800/60 px-2 py-0.5 rounded-full font-medium">
              {activeWhatIfs.length} Active in Cash Flow
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Test planned one-off discretionary purchases, tax refunds, unexpected emergency repairs,
            or side income. Any enabled scenario immediately adjusts your runway chart.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onSwitchToChart && (
            <button
              onClick={onSwitchToChart}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
            >
              <TrendingUp className="w-3.5 h-3.5 text-teal-400" />
              <span>View On Chart</span>
            </button>
          )}

          <button
            id="btn-add-whatif"
            onClick={() => setShowAddForm(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add What-If Scenario</span>
          </button>
        </div>
      </div>

      {/* Summary Banner */}
      <div className="px-5 py-3 bg-slate-950/70 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-4">
          <span>
            Active Scenarios: <strong className="text-white">{activeWhatIfs.length}</strong>
          </span>
          <span>
            Net Cash Flow Impact:{' '}
            <strong className={totalNetWhatIf >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
              {totalNetWhatIf >= 0 ? '+' : ''}
              {formatCurrency(totalNetWhatIf)}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2 text-slate-400 text-[11px]">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Real-time sync to cash runway curve enabled</span>
        </div>
      </div>

      {/* Add Form Inline */}
      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="p-5 bg-slate-950 border-b border-slate-800 space-y-4 text-xs"
        >
          <div className="font-semibold text-white flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              New Hypothetical Scenario
            </span>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Scenario Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. New Laptop, Tax Refund, Vacation Flight"
                value={payee}
                onChange={(e) => setPayee(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Type & Amount ($) *</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsOutflow(!isOutflow)}
                  className={`px-3 py-1.5 rounded-lg font-bold border transition-colors ${
                    isOutflow
                      ? 'bg-rose-950 text-rose-300 border-rose-800'
                      : 'bg-emerald-950 text-emerald-300 border-emerald-800'
                  }`}
                >
                  {isOutflow ? '- Expense' : '+ Inflow'}
                </button>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white font-semibold focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Hypothetical Date *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Frequency</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
              >
                <option value="never">One-off Transaction</option>
                <option value="weekly">Weekly</option>
                <option value="everyOtherWeek">Every 2 Weeks</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Impacted Account</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
              >
                <option value="all">Liquid Cash Flow (All Included Accounts)</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.includedInProjection ? 'Included' : 'Excluded'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">
                Notes / Category (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Discretionary, Electronics"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg shadow-sm"
            >
              Save & Apply Scenario
            </button>
          </div>
        </form>
      )}

      {/* List */}
      <div className="divide-y divide-slate-800/80">
        {whatIfs.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            No what-if scenarios added yet. Click "+ Add What-If Scenario" to test how a future
            purchase or unexpected inflow changes your runway.
          </div>
        ) : (
          whatIfs.map((wif) => {
            const wifDateMs = new Date(wif.date.split('T')[0]).getTime();
            const isWithinHorizon = wifDateMs >= startMs && wifDateMs <= endMs;
            const diffDays = Math.round((wifDateMs - startMs) / 86400000);

            return (
              <div
                key={wif.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  !wif.enabled ? 'opacity-50 bg-slate-950/20' : 'hover:bg-slate-800/30'
                }`}
              >
                {/* Left */}
                <div className="flex items-start space-x-3">
                  <button
                    onClick={() => onToggleWhatIf(wif.id)}
                    title={
                      wif.enabled ? 'Click to disable in cash flow' : 'Click to enable in cash flow'
                    }
                    className="mt-0.5 text-slate-400 hover:text-white transition-colors"
                  >
                    {wif.enabled ? (
                      <ToggleRight className="w-6 h-6 text-amber-400" />
                    ) : (
                      <ToggleLeft className="w-6 h-6 text-slate-600" />
                    )}
                  </button>

                  <div>
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="font-semibold text-white text-sm">{wif.payee_name}</span>
                      <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800">
                        What-If
                      </span>

                      {wif.enabled && isWithinHorizon && (
                        <span className="text-[10px] bg-emerald-950/70 text-emerald-300 border border-emerald-800/60 px-2 py-0.5 rounded font-medium flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          Reflecting in Flow (Day {diffDays + 1})
                        </span>
                      )}

                      {wif.enabled && !isWithinHorizon && (
                        <span className="text-[10px] bg-amber-950/80 text-amber-300 border border-amber-800/80 px-2 py-0.5 rounded font-medium flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 text-amber-400" />
                          Occurs after Day {settings.horizonDays}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-500" />
                        Planned Date: {formatDisplayDate(wif.date)} ({wif.date})
                      </span>

                      {wif.frequency && wif.frequency !== 'never' && (
                        <span className="flex items-center gap-1 text-slate-300">
                          <Clock className="w-3 h-3 text-slate-500" />
                          Repeats: {wif.frequency}
                        </span>
                      )}

                      {wif.account_id && wif.account_id !== 'all' ? (
                        <span className="flex items-center gap-1 text-slate-400">
                          <Building className="w-3 h-3 text-slate-500" />
                          {accounts.find((a) => a.id === wif.account_id)?.name || 'Account'}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-slate-400">
                          <Building className="w-3 h-3 text-slate-500" />
                          Liquid Cash Flow
                        </span>
                      )}

                      {wif.memo && <span className="italic text-slate-500">"{wif.memo}"</span>}
                    </div>

                    {wif.enabled && !isWithinHorizon && onUpdateSettings && (
                      <div className="mt-1.5">
                        <button
                          onClick={() =>
                            onUpdateSettings({ horizonDays: Math.max(diffDays + 10, 90) })
                          }
                          className="text-[11px] text-teal-400 hover:text-teal-300 font-medium underline"
                        >
                          &rarr; Extend horizon to {Math.max(diffDays + 10, 90)} days to view on
                          chart
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right */}
                <div className="flex items-center justify-between sm:justify-end gap-4 pl-9 sm:pl-0">
                  <div className="text-right">
                    <div
                      className={`text-base font-bold ${
                        wif.amount > 0 ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {wif.amount > 0 ? '+' : ''}
                      {formatCurrency(wif.amount)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {wif.enabled ? 'Active in cash flow' : 'Temporarily toggled off'}
                    </div>
                  </div>

                  <button
                    onClick={() => onDeleteWhatIf(wif.id)}
                    title="Delete what-if scenario"
                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded-md transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
