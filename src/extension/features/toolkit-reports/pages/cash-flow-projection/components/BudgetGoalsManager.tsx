import React from 'react';
import { YnabCategoryGoal, GoalDistribution, ProjectionSettings } from '../types';
import { formatCurrency, interpretYnabGoalCadence } from '../projectionEngine';
import { Target, ShieldCheck, ToggleLeft, ToggleRight, Sparkles, Clock, RotateCcw } from './Icons';

interface BudgetGoalsManagerProps {
  goals: YnabCategoryGoal[];
  settings: ProjectionSettings;
  onUpdateSettings: (newSettings: Partial<ProjectionSettings>) => void;
  onToggleGoal: (id: string) => void;
  onUpdateGoalDistribution: (id: string, dist: GoalDistribution) => void;
  onUpdateGoalTarget: (id: string, newTarget: number) => void;
  onSetAllGoalsToYnabCadence?: () => void;
}

const DISTRIBUTION_LABELS: Record<GoalDistribution, string> = {
  ynab_cadence: 'Take Cadence from YNAB',
  due_date: 'On Due / Target Date',
  end_of_month: 'End of Month (Lump Sum)',
  spread_weekly: 'Weekly (4 Installments)',
  spread_daily: 'Daily Even Spread',
};

const GOAL_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  NEED: { label: 'Needed for Spending', color: 'bg-blue-950 text-blue-300 border-blue-800' },
  TB: { label: 'Target Balance', color: 'bg-purple-950 text-purple-300 border-purple-800' },
  TBD: { label: 'Target by Date', color: 'bg-teal-950 text-teal-300 border-teal-800' },
  MF: {
    label: 'Monthly Savings Builder',
    color: 'bg-emerald-950 text-emerald-300 border-emerald-800',
  },
  DEBT: { label: 'Debt Payment', color: 'bg-rose-950 text-rose-300 border-rose-800' },
};

export const BudgetGoalsManager: React.FC<BudgetGoalsManagerProps> = ({
  goals,
  settings,
  onUpdateSettings,
  onToggleGoal,
  onUpdateGoalDistribution,
  onUpdateGoalTarget,
  onSetAllGoalsToYnabCadence,
}) => {
  const activeGoals = goals.filter((g) => g.enabled && g.includeAsCashFlow);
  const totalMonthlyTargetOutflow = activeGoals.reduce(
    (sum, g) => sum + (g.goal_type === null ? g.budgeted : g.goal_target),
    0,
  );

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>Budget Item Goals & Targets</span>
              <Target className="w-4 h-4 text-teal-400" />
            </h3>
            <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full font-medium">
              {goals.length} categories ({activeGoals.length} in projection)
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            YNAB targets model anticipated spending and funding obligations using their native
            recurring cadence
          </p>
        </div>

        {/* Global Master Goal Toggles */}
        <div className="flex items-center gap-3">
          {onSetAllGoalsToYnabCadence && (
            <button
              onClick={onSetAllGoalsToYnabCadence}
              title="Reset all categories to follow their native YNAB flow cadence"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-800/80 bg-teal-950/50 hover:bg-teal-900/60 text-teal-300 text-xs font-semibold transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-teal-400" />
              <span>Use YNAB Cadence for All</span>
            </button>
          )}

          <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
            <span className="text-xs text-slate-300 font-medium">Include Goals in Flow:</span>
            <button
              onClick={() =>
                onUpdateSettings({ includeGoalsInCashFlow: !settings.includeGoalsInCashFlow })
              }
              className="text-slate-400 hover:text-white"
            >
              {settings.includeGoalsInCashFlow ? (
                <ToggleRight className="w-6 h-6 text-teal-400" />
              ) : (
                <ToggleLeft className="w-6 h-6 text-slate-600" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Smart Double-Counting Protection Feature Callout */}
      <div className="p-4 bg-slate-950/70 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start space-x-3">
          <div className="p-1.5 rounded-md bg-teal-500/20 text-teal-400 mt-0.5">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white">
                Deduct Scheduled Transactions from Category Goals
              </span>
              <span className="text-[10px] bg-teal-900/60 text-teal-300 border border-teal-700/60 px-1.5 py-0.5 rounded font-semibold uppercase">
                Recommended
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Prevents double counting. For example, if you have a Rent target of $1,850 and also a
              scheduled Rent check of $1,850, the projection only deducts once.
            </p>
          </div>
        </div>

        <button
          onClick={() =>
            onUpdateSettings({
              deductScheduledFromGoals: !settings.deductScheduledFromGoals,
            })
          }
          className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all ${
            settings.deductScheduledFromGoals
              ? 'bg-teal-950 text-teal-300 border-teal-700/80 shadow-inner'
              : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
          }`}
        >
          <span>
            {settings.deductScheduledFromGoals ? 'Active (Smart Deduction)' : 'Disabled (Sum Both)'}
          </span>
          {settings.deductScheduledFromGoals ? (
            <ToggleRight className="w-5 h-5 text-teal-400" />
          ) : (
            <ToggleLeft className="w-5 h-5 text-slate-500" />
          )}
        </button>
      </div>

      {/* Summary strip */}
      <div className="px-5 py-2.5 bg-slate-950/40 border-b border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2">
        <div>
          Active Target Outflows:{' '}
          <strong className="text-white">
            {formatCurrency(totalMonthlyTargetOutflow)} / month
          </strong>
        </div>
        <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-teal-400" />
          <span>
            YNAB Flow Cadence automatically projects weekly grocery runs, monthly bills, and target
            dates.
          </span>
        </div>
      </div>

      {/* Goal Items List */}
      <div className="divide-y divide-slate-800/80 max-h-[550px] overflow-y-auto">
        {goals.map((goal) => {
          const isAssignedOnly = goal.goal_type === null;
          const typeInfo = (goal.goal_type && GOAL_TYPE_LABELS[goal.goal_type]) || {
            label: isAssignedOnly ? 'Assigned' : 'Target',
            color: isAssignedOnly
              ? 'bg-amber-950/60 text-amber-300 border-amber-800/60'
              : 'bg-slate-800 text-slate-300 border-slate-700',
          };

          const cadenceInfo = interpretYnabGoalCadence(goal);
          const isYnabNative = goal.distributionMode === 'ynab_cadence';

          return (
            <div
              key={goal.id}
              className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors ${
                !goal.includeAsCashFlow || !settings.includeGoalsInCashFlow
                  ? 'opacity-50 bg-slate-950/20'
                  : 'hover:bg-slate-800/30'
              }`}
            >
              {/* Left Info */}
              <div className="flex items-start space-x-3">
                <button
                  onClick={() => onToggleGoal(goal.id)}
                  title={goal.includeAsCashFlow ? 'Exclude from cash flow' : 'Include in cash flow'}
                  className="mt-0.5 text-slate-400 hover:text-white"
                >
                  {goal.includeAsCashFlow && settings.includeGoalsInCashFlow ? (
                    <ToggleRight className="w-6 h-6 text-teal-400" />
                  ) : (
                    <ToggleLeft className="w-6 h-6 text-slate-600" />
                  )}
                </button>

                <div>
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="font-semibold text-white text-sm">{goal.name}</span>
                    <span
                      className={`text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded border ${typeInfo.color}`}
                    >
                      {typeInfo.label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-teal-300 bg-teal-950/80 border border-teal-800/70 px-2 py-0.5 rounded font-medium">
                      <Sparkles className="w-2.5 h-2.5 text-teal-400" />
                      YNAB: {cadenceInfo.label}
                    </span>
                    {goal.goal_target_month && cadenceInfo.type !== 'yearly' && (
                      <span className="text-[10px] text-amber-300 bg-amber-950/60 border border-amber-800/60 px-2 py-0.5 rounded font-medium">
                        Target Date: {goal.goal_target_month.slice(0, 7)}
                      </span>
                    )}
                    <span className="text-xs text-slate-500">({goal.category_group_name})</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
                    {!isAssignedOnly && (
                      <span>
                        {goal.isApportioned ? 'Apportioned:' : 'Target:'}{' '}
                        <strong className="text-slate-200">
                          {formatCurrency(goal.goal_target)}/mo
                        </strong>
                      </span>
                    )}
                    {goal.isApportioned && typeof goal.goal_total_target === 'number' && (
                      <span>
                        Total Goal:{' '}
                        <strong className="text-slate-300">
                          {formatCurrency(goal.goal_total_target)}
                        </strong>
                      </span>
                    )}
                    {goal.isApportioned && typeof goal.goal_to_go === 'number' && (
                      <span>
                        To-Go:{' '}
                        <strong className="text-amber-300">
                          {formatCurrency(goal.goal_to_go)}
                        </strong>
                      </span>
                    )}
                    <span>
                      Allocated:{' '}
                      <strong className="text-teal-300">{formatCurrency(goal.budgeted)}</strong>
                    </span>
                    <span>
                      Available in YNAB:{' '}
                      <strong className="text-slate-300">{formatCurrency(goal.balance)}</strong>
                    </span>
                    {goal.goal_target_month && (
                      <span>
                        Target Date:{' '}
                        <strong className="text-teal-300">
                          {goal.goal_target_month.slice(0, 7)}
                          {goal.goal_day && goal.goal_day > 1
                            ? `-${String(goal.goal_day).padStart(2, '0')}`
                            : ''}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Distribution Modeling Mode */}
              <div className="flex items-center justify-between md:justify-end gap-3 pl-9 md:pl-0">
                <div className="flex items-center space-x-2 text-xs">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-500" /> Flow Cadence:
                  </span>
                  <select
                    value={goal.distributionMode}
                    onChange={(e) =>
                      onUpdateGoalDistribution(goal.id, e.target.value as GoalDistribution)
                    }
                    className={`px-2.5 py-1 bg-slate-950 border rounded-lg text-xs focus:outline-none ${
                      isYnabNative
                        ? 'border-teal-700/80 text-teal-300 font-medium'
                        : 'border-slate-700 text-slate-200'
                    }`}
                  >
                    <option value="ynab_cadence">✨ YNAB Cadence ({cadenceInfo.shortLabel})</option>
                    <option value="due_date">
                      Due Date ({goal.goal_day ? `Day ${goal.goal_day}` : 'Target Day'})
                    </option>
                    <option value="end_of_month">End of Month (Lump Sum)</option>
                    <option value="spread_weekly">Weekly (4 Installments)</option>
                    <option value="spread_daily">Daily Even Spread</option>
                  </select>

                  {!isYnabNative && (
                    <button
                      onClick={() => onUpdateGoalDistribution(goal.id, 'ynab_cadence')}
                      title="Reset to native YNAB Cadence"
                      className="p-1 rounded text-slate-500 hover:text-teal-400 hover:bg-slate-800 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Edit Target Amount Quick Input */}
                <div className="w-24 text-right">
                  {isAssignedOnly ? (
                    <span
                      title="Projected from monthly Assigned amounts in YNAB"
                      className="inline-block w-full text-right px-2 py-1 bg-slate-950/50 border border-slate-800 rounded-lg text-slate-300 text-xs"
                    >
                      {formatCurrency(goal.budgeted)}
                    </span>
                  ) : (
                    <input
                      type="number"
                      value={goal.goal_target}
                      onChange={(e) => onUpdateGoalTarget(goal.id, parseFloat(e.target.value) || 0)}
                      className="w-full text-right px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs focus:outline-none focus:border-teal-500"
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
