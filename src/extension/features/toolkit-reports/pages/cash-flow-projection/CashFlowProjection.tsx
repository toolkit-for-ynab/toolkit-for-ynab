import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { CheckCircle2, AlertCircle, X } from './components/Icons';
import type { YNABTransaction } from 'toolkit/types/ynab/data/transaction';
import type {
  YnabAccount,
  YnabScheduledTransaction,
  YnabCategoryGoal,
  WhatIfTransaction,
  ProjectionSettings,
} from './types';
import {
  runCashFlowProjection,
  computeCreditCardObligations,
  formatDateISO,
} from './projectionEngine';
import { getActiveBudgetMeta, readLiveYnabBudgetData } from './ynabDataAdapter';
import { Header } from './components/Header';
import { MetricsCards } from './components/MetricsCards';
import { CashFlowChart } from './components/CashFlowChart';
import { CreditCardFloatCard } from './components/CreditCardFloatCard';
import { LedgerTimeline } from './components/LedgerTimeline';
import { ScheduledTransactionsList } from './components/ScheduledTransactionsList';
import { BudgetGoalsManager } from './components/BudgetGoalsManager';
import { AccountsManager } from './components/AccountsManager';
import { WhatIfPlanner } from './components/WhatIfPlanner';
import { SettingsModal } from './components/SettingsModal';
import './styles.scss';

interface StoredOverrides {
  accountIncluded: Record<string, boolean>;
  customAccounts: YnabAccount[];
  txOverrides: Record<string, Partial<YnabScheduledTransaction>>;
  customTxs: YnabScheduledTransaction[];
  deletedTxIds: string[];
  goalOverrides: Record<string, Partial<YnabCategoryGoal>>;
}
const DEFAULT_OVERRIDES: StoredOverrides = {
  accountIncluded: {},
  customAccounts: [],
  txOverrides: {},
  customTxs: [],
  deletedTxIds: [],
  goalOverrides: {},
};
const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const r = localStorage.getItem(key);
    return r ? (JSON.parse(r) as T) : fallback;
  } catch {
    return fallback;
  }
};

export const CashFlowProjectionComponent: React.FC<{
  allScheduledTransactions: YNABTransaction[];
}> = ({ allScheduledTransactions }) => {
  const { budgetId, budgetName: initialBudgetName } = useMemo(() => getActiveBudgetMeta(), []);
  const prefix = `tk_cfp_${budgetId}_`;
  const [activeBudgetName, setActiveBudgetName] = useState<string>(initialBudgetName);
  const [accounts, setAccounts] = useState<YnabAccount[]>([]);
  const [scheduledTransactions, setScheduledTransactions] = useState<YnabScheduledTransaction[]>(
    [],
  );
  const [categoryGoals, setCategoryGoals] = useState<YnabCategoryGoal[]>([]);
  const [whatIfTransactions, setWhatIfTransactions] = useState<WhatIfTransaction[]>(() =>
    readJson(`${prefix}whatifs`, []),
  );
  const [settings, setSettings] = useState<ProjectionSettings>(() => {
    const s = readJson<Partial<ProjectionSettings>>(`${prefix}settings`, {});
    return {
      horizonDays: s.horizonDays ?? 60,
      startDate: formatDateISO(new Date()),
      safetyBuffer: s.safetyBuffer ?? 1000,
      deductScheduledFromGoals: s.deductScheduledFromGoals ?? true,
      includeGoalsInCashFlow: s.includeGoalsInCashFlow ?? true,
      defaultGoalDistribution: s.defaultGoalDistribution ?? 'ynab_cadence',
      primaryAccountOnly: s.primaryAccountOnly ?? false,
    };
  });
  const [overrides, setOverrides] = useState<StoredOverrides>(() =>
    readJson(`${prefix}overrides`, DEFAULT_OVERRIDES),
  );
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;

  const [activeTab, setActiveTab] = useState<string>('chart');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [chartAccountFilter, setChartAccountFilter] = useState<string>('all');
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(`${prefix}settings`, JSON.stringify(settings));
    } catch {}
  }, [prefix, settings]);
  useEffect(() => {
    try {
      localStorage.setItem(`${prefix}whatifs`, JSON.stringify(whatIfTransactions));
    } catch {}
  }, [prefix, whatIfTransactions]);
  useEffect(() => {
    try {
      localStorage.setItem(`${prefix}overrides`, JSON.stringify(overrides));
    } catch {}
  }, [prefix, overrides]);

  const syncFromLiveYnab = useCallback(
    async (overrideSet?: StoredOverrides) => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        const live = await readLiveYnabBudgetData(allScheduledTransactions);
        const ov = overrideSet || overridesRef.current;
        const deleted = new Set(ov.deletedTxIds);
        setActiveBudgetName(live.budgetName);
        setAccounts([
          ...live.accounts.map((a) => ({
            ...a,
            includedInProjection:
              a.id in ov.accountIncluded ? ov.accountIncluded[a.id] : a.includedInProjection,
          })),
          ...ov.customAccounts,
        ]);
        setScheduledTransactions([
          ...live.scheduledTransactions
            .filter((t) => !deleted.has(t.id))
            .map((t) => ({ ...t, ...(ov.txOverrides[t.id] || {}) })),
          ...ov.customTxs,
        ]);
        setCategoryGoals(
          live.categoryGoals.map((g) => {
            const saved = ov.goalOverrides[g.id] || {};
            return {
              ...g,
              enabled: typeof saved.enabled === 'boolean' ? saved.enabled : g.enabled,
              includeAsCashFlow:
                typeof saved.includeAsCashFlow === 'boolean'
                  ? saved.includeAsCashFlow
                  : g.includeAsCashFlow,
              distributionMode: saved.distributionMode || g.distributionMode,
              goal_target:
                !g.isApportioned && typeof saved.goal_target === 'number'
                  ? saved.goal_target
                  : g.goal_target,
            };
          }),
        );
        setLastSyncTime(new Date());
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Unable to read live YNAB budget data.');
      } finally {
        setIsSyncing(false);
      }
    },
    [allScheduledTransactions],
  );

  useEffect(() => {
    syncFromLiveYnab();
  }, [syncFromLiveYnab]);
  useEffect(() => {
    if (
      chartAccountFilter !== 'all' &&
      !accounts.some((a) => a.id === chartAccountFilter && a.includedInProjection)
    )
      setChartAccountFilter('all');
  }, [accounts, chartAccountFilter]);

  const { daily: globalDaily, summary: globalSummary } = useMemo(
    () =>
      runCashFlowProjection(
        accounts,
        scheduledTransactions,
        categoryGoals,
        whatIfTransactions,
        settings,
        'all',
      ),
    [accounts, scheduledTransactions, categoryGoals, whatIfTransactions, settings],
  );
  const { daily: activeDaily } = useMemo(
    () =>
      chartAccountFilter === 'all'
        ? { daily: globalDaily, summary: globalSummary }
        : runCashFlowProjection(
            accounts,
            scheduledTransactions,
            categoryGoals,
            whatIfTransactions,
            settings,
            chartAccountFilter,
          ),
    [
      accounts,
      scheduledTransactions,
      categoryGoals,
      whatIfTransactions,
      settings,
      chartAccountFilter,
      globalDaily,
      globalSummary,
    ],
  );
  const creditCardObligations = useMemo(
    () =>
      computeCreditCardObligations(
        accounts,
        scheduledTransactions,
        globalDaily,
        settings.startDate,
        settings.horizonDays,
      ),
    [accounts, scheduledTransactions, globalDaily, settings.startDate, settings.horizonDays],
  );

  const handleResetOverrides = () => {
    setOverrides(DEFAULT_OVERRIDES);
    setWhatIfTransactions([]);
    setSettings({
      horizonDays: 60,
      startDate: formatDateISO(new Date()),
      safetyBuffer: 1000,
      deductScheduledFromGoals: true,
      includeGoalsInCashFlow: true,
      defaultGoalDistribution: 'ynab_cadence',
      primaryAccountOnly: false,
    });
    setChartAccountFilter('all');
    setSelectedDate(null);
    syncFromLiveYnab(DEFAULT_OVERRIDES);
    setBannerNotice('Cleared local overrides and reloaded fresh live data from your YNAB budget.');
    setTimeout(() => setBannerNotice(null), 4500);
  };

  const handleToggleAccount = (id: string) =>
    setAccounts((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const next = !a.includedInProjection;
        setOverrides((ov) => ({
          ...ov,
          accountIncluded: { ...ov.accountIncluded, [id]: next },
          customAccounts: ov.customAccounts.map((ca) =>
            ca.id === id ? { ...ca, includedInProjection: next } : ca,
          ),
        }));
        return { ...a, includedInProjection: next };
      }),
    );
  const handleUpdateAccountBalance = (id: string, balance: number) => {
    setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, balance } : a)));
    setOverrides((ov) => ({
      ...ov,
      customAccounts: ov.customAccounts.map((ca) => (ca.id === id ? { ...ca, balance } : ca)),
    }));
  };
  const handleAddAccount = (acc: Omit<YnabAccount, 'id'>) => {
    const newAcc: YnabAccount = { ...acc, id: `acc-custom-${Date.now()}` };
    setAccounts((prev) => [...prev, newAcc]);
    setOverrides((ov) => ({ ...ov, customAccounts: [...ov.customAccounts, newAcc] }));
  };

  const handleToggleScheduledTx = (id: string) =>
    setScheduledTransactions((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const enabled = !t.enabled;
        setOverrides((ov) => ({
          ...ov,
          txOverrides: { ...ov.txOverrides, [id]: { ...(ov.txOverrides[id] || {}), enabled } },
          customTxs: ov.customTxs.map((ct) => (ct.id === id ? { ...ct, enabled } : ct)),
        }));
        return { ...t, enabled };
      }),
    );
  const handleAddScheduledTx = (tx: Omit<YnabScheduledTransaction, 'id'>) => {
    const newTx: YnabScheduledTransaction = { ...tx, id: `sch-custom-${Date.now()}` };
    setScheduledTransactions((prev) => [newTx, ...prev]);
    setOverrides((ov) => ({ ...ov, customTxs: [newTx, ...ov.customTxs] }));
  };
  const handleDeleteScheduledTx = (id: string) => {
    setScheduledTransactions((prev) => prev.filter((t) => t.id !== id));
    setOverrides((ov) => ({
      ...ov,
      customTxs: ov.customTxs.filter((ct) => ct.id !== id),
      deletedTxIds: id.startsWith('sch-custom-')
        ? ov.deletedTxIds
        : Array.from(new Set([...ov.deletedTxIds, id])),
    }));
  };
  const handleUpdateScheduledTx = (id: string, updates: Partial<YnabScheduledTransaction>) => {
    setScheduledTransactions((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
    setOverrides((ov) => ({
      ...ov,
      txOverrides: { ...ov.txOverrides, [id]: { ...(ov.txOverrides[id] || {}), ...updates } },
      customTxs: ov.customTxs.map((ct) => (ct.id === id ? { ...ct, ...updates } : ct)),
    }));
  };
  const handleCreateCardPayment = (
    cardId: string,
    cardName: string,
    amount: number,
    dateNext: string,
  ) => {
    const chk =
      accounts.find((a) => a.includedInProjection && a.type === 'checking') ||
      accounts.find((a) => a.includedInProjection) ||
      accounts[0];
    handleAddScheduledTx({
      date_first: dateNext,
      date_next: dateNext,
      frequency: 'monthly',
      amount: -Math.abs(amount),
      payee_name: `Transfer : ${cardName}`,
      category_id: undefined,
      category_name: 'Credit Card Payment',
      account_id: chk?.id || 'acc-chk-01',
      account_name: chk?.name || 'Primary Checking',
      transfer_account_id: cardId,
      transfer_account_name: cardName,
      memo: `Statement balance auto-pay from ${chk?.name || 'checking'}`,
      enabled: true,
    });
  };

  const handleToggleGoal = (id: string) =>
    setCategoryGoals((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        const includeAsCashFlow = !g.includeAsCashFlow;
        setOverrides((ov) => ({
          ...ov,
          goalOverrides: {
            ...ov.goalOverrides,
            [id]: { ...(ov.goalOverrides[id] || {}), includeAsCashFlow },
          },
        }));
        return { ...g, includeAsCashFlow };
      }),
    );
  const handleUpdateGoalDistribution = (
    id: string,
    distributionMode: YnabCategoryGoal['distributionMode'],
  ) => {
    setCategoryGoals((prev) => prev.map((g) => (g.id === id ? { ...g, distributionMode } : g)));
    setOverrides((ov) => ({
      ...ov,
      goalOverrides: {
        ...ov.goalOverrides,
        [id]: { ...(ov.goalOverrides[id] || {}), distributionMode },
      },
    }));
  };
  const handleUpdateGoalTarget = (id: string, goal_target: number) => {
    setCategoryGoals((prev) => prev.map((g) => (g.id === id ? { ...g, goal_target } : g)));
    setOverrides((ov) => ({
      ...ov,
      goalOverrides: {
        ...ov.goalOverrides,
        [id]: { ...(ov.goalOverrides[id] || {}), goal_target },
      },
    }));
  };
  const handleResetAllGoals = () => {
    setCategoryGoals((prev) => prev.map((g) => ({ ...g, distributionMode: 'ynab_cadence' })));
    setOverrides((ov) => ({
      ...ov,
      goalOverrides: Object.fromEntries(
        Object.entries(ov.goalOverrides).map(([k, v]) => [
          k,
          { ...v, distributionMode: 'ynab_cadence' },
        ]),
      ),
    }));
  };

  return (
    <div className="tk-cash-flow-projection">
      <div className="min-h-full bg-slate-950 text-slate-100 font-sans antialiased flex flex-col">
        <Header
          settings={settings}
          onUpdateSettings={(u) => setSettings((p) => ({ ...p, ...u }))}
          activeBudgetName={activeBudgetName}
          onOpenSettingsModal={() => setIsSettingsModalOpen(true)}
          onResetToDemo={handleResetOverrides}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          activeWhatIfCount={whatIfTransactions.filter((w) => w.enabled).length}
          isSyncing={isSyncing}
          lastSyncTime={lastSyncTime}
          onRefreshFromYnab={() => syncFromLiveYnab()}
        />
        {bannerNotice && (
          <div className="bg-emerald-950/95 border-b border-emerald-800 text-emerald-200 px-4 py-2.5 text-xs flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2 max-w-4xl">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-medium">{bannerNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="p-1 text-emerald-400 hover:text-white rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {syncError && (
          <div className="bg-amber-950/90 border-b border-amber-800 text-amber-200 px-4 py-2.5 text-xs flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-2 max-w-4xl">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>YNAB Sync Note:</strong> {syncError}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => syncFromLiveYnab()}
                className="px-2 py-0.5 bg-amber-500 text-slate-950 font-bold rounded hover:bg-amber-400"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                className="p-1 text-amber-400 hover:text-white rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          <MetricsCards summary={globalSummary} settings={settings} accounts={accounts} />
          {activeTab === 'chart' && (
            <div className="space-y-6">
              <CashFlowChart
                data={activeDaily}
                settings={settings}
                accounts={accounts}
                selectedAccountId={chartAccountFilter}
                onSelectAccount={setChartAccountFilter}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
              />
              <CreditCardFloatCard
                obligations={creditCardObligations}
                accounts={accounts}
                onUpdatePaymentAmount={(id, amt) => handleUpdateScheduledTx(id, { amount: amt })}
                onCreateScheduledPayment={handleCreateCardPayment}
                onNavigateToScheduled={() => setActiveTab('scheduled')}
              />
              <LedgerTimeline
                data={activeDaily}
                settings={settings}
                accounts={accounts}
                selectedAccountId={chartAccountFilter}
                onSelectAccount={setChartAccountFilter}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                onAddWhatIfOnDate={(date) => {
                  setWhatIfTransactions((p) => [
                    {
                      id: `wif-${Date.now()}`,
                      payee_name: 'Planned Discretionary Expense',
                      amount: -250,
                      date,
                      account_id: 'all',
                      category_name: 'Discretionary',
                      memo: 'Quick planned scenario',
                      enabled: true,
                    },
                    ...p,
                  ]);
                  setActiveTab('whatif');
                }}
              />
            </div>
          )}
          {activeTab === 'scheduled' && (
            <ScheduledTransactionsList
              settings={settings}
              transactions={scheduledTransactions}
              accounts={accounts}
              onToggleTransaction={handleToggleScheduledTx}
              onAddTransaction={handleAddScheduledTx}
              onDeleteTransaction={handleDeleteScheduledTx}
              onUpdateTransaction={handleUpdateScheduledTx}
            />
          )}
          {activeTab === 'goals' && (
            <BudgetGoalsManager
              goals={categoryGoals}
              settings={settings}
              onUpdateSettings={(u) => setSettings((p) => ({ ...p, ...u }))}
              onToggleGoal={handleToggleGoal}
              onUpdateGoalDistribution={handleUpdateGoalDistribution}
              onUpdateGoalTarget={handleUpdateGoalTarget}
              onSetAllGoalsToYnabCadence={handleResetAllGoals}
            />
          )}
          {activeTab === 'accounts' && (
            <AccountsManager
              accounts={accounts}
              onToggleAccount={handleToggleAccount}
              onUpdateAccountBalance={handleUpdateAccountBalance}
              onAddAccount={handleAddAccount}
            />
          )}
          {activeTab === 'whatif' && (
            <WhatIfPlanner
              whatIfs={whatIfTransactions}
              accounts={accounts}
              settings={settings}
              onUpdateSettings={(u) => setSettings((p) => ({ ...p, ...u }))}
              onToggleWhatIf={(id) =>
                setWhatIfTransactions((p) =>
                  p.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)),
                )
              }
              onAddWhatIf={(w) =>
                setWhatIfTransactions((p) => [{ ...w, id: `wif-${Date.now()}` }, ...p])
              }
              onDeleteWhatIf={(id) => setWhatIfTransactions((p) => p.filter((w) => w.id !== id))}
              onSwitchToChart={() => setActiveTab('chart')}
            />
          )}
        </main>
        <SettingsModal
          isOpen={isSettingsModalOpen}
          onClose={() => setIsSettingsModalOpen(false)}
          settings={settings}
          onUpdateSettings={(u) => setSettings((p) => ({ ...p, ...u }))}
        />
      </div>
    </div>
  );
};
