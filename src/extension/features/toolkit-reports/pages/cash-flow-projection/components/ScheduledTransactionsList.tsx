import React, { useState, useMemo } from 'react';
import {
  YnabScheduledTransaction,
  YnabAccount,
  RecurrenceFrequency,
  ProjectionSettings,
} from '../types';
import {
  formatCurrency,
  resolveTransferInfo,
  isCreditCardAccount,
  isCreditCardName,
  detectCreditCardPayment,
  generateOccurrencesForScheduledTx,
  formatDateISO,
  parseDateISO,
  addDays,
} from '../projectionEngine';
import {
  Plus,
  Trash2,
  Edit3,
  Calendar,
  Repeat,
  DollarSign,
  Building,
  Tag,
  Check,
  X,
  ToggleLeft,
  ToggleRight,
  Filter,
  ArrowRightLeft,
  CreditCard,
  Layers,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface ScheduledTransactionsListProps {
  transactions: YnabScheduledTransaction[];
  accounts: YnabAccount[];
  settings?: ProjectionSettings;
  onToggleTransaction: (id: string) => void;
  onAddTransaction: (tx: Omit<YnabScheduledTransaction, 'id'>) => void;
  onDeleteTransaction: (id: string) => void;
  onUpdateTransaction: (id: string, updates: Partial<YnabScheduledTransaction>) => void;
}

const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  never: 'One-off (Never)',
  daily: 'Daily',
  weekly: 'Weekly',
  everyOtherWeek: 'Every 2 Weeks',
  twiceAMonth: 'Twice a Month',
  every4Weeks: 'Every 4 Weeks',
  monthly: 'Monthly',
  everyOtherMonth: 'Every 2 Months',
  every3Months: 'Every 3 Months',
  every4Months: 'Every 4 Months',
  twiceAYear: 'Twice a Year',
  yearly: 'Yearly',
  everyOtherYear: 'Every 2 Years',
};

export const ScheduledTransactionsList: React.FC<ScheduledTransactionsListProps> = ({
  transactions,
  accounts,
  settings,
  onToggleTransaction,
  onAddTransaction,
  onDeleteTransaction,
  onUpdateTransaction,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'inflow' | 'outflow' | 'transfer'>('all');
  const [filterAccount, setFilterAccount] = useState<string>('all');
  const [activeViewMode, setActiveViewMode] = useState<'rules' | 'occurrences'>('rules');
  const [expandedTxIds, setExpandedTxIds] = useState<Set<string>>(new Set());

  const horizonStart = settings?.startDate || formatDateISO(new Date());
  const horizonDays = settings?.horizonDays || 90;
  const horizonEnd = useMemo(() => {
    return formatDateISO(addDays(parseDateISO(horizonStart), horizonDays - 1));
  }, [horizonStart, horizonDays]);

  const includedAccountIds = new Set(
    accounts.filter((a) => a.includedInProjection).map((a) => a.id),
  );

  const includedAccounts = useMemo(() => {
    return accounts.filter((a) => a.includedInProjection);
  }, [accounts]);

  const excludedAccounts = useMemo(() => {
    return accounts.filter((a) => !a.includedInProjection);
  }, [accounts]);

  const getTransferInfo = (tx: YnabScheduledTransaction) => {
    const resolved = resolveTransferInfo(tx, accounts);
    const targetAccount =
      resolved.targetAccount ||
      (resolved.transferAccountId
        ? accounts.find((a) => a.id === resolved.transferAccountId)
        : undefined);
    const sourceAccount = accounts.find((a) => a.id === tx.account_id);
    const txSourceName = tx.account_name || sourceAccount?.name || 'Source Account';

    const isExplicitNonCardTransfer = Boolean(
      resolved.isTransfer &&
        ((targetAccount && !isCreditCardAccount(targetAccount)) ||
          (!targetAccount && resolved.targetName && !isCreditCardName(resolved.targetName))),
    );

    if (!isExplicitNonCardTransfer) {
      const cardPayment = detectCreditCardPayment(tx, accounts);
      if (cardPayment.isCreditCardPayment) {
        const isBankIncluded = Boolean(
          cardPayment.bankAccountId && includedAccountIds.has(cardPayment.bankAccountId),
        );
        return {
          isCardPayment: true,
          sourceId: cardPayment.bankAccountId || tx.account_id,
          sourceName: cardPayment.bankAccountName || 'Chequing',
          targetId: cardPayment.cardAccountId || '',
          targetName: cardPayment.cardAccountName || 'Credit Card',
          isSourceIncluded: isBankIncluded,
          isTargetIncluded: Boolean(
            cardPayment.cardAccountId && includedAccountIds.has(cardPayment.cardAccountId),
          ),
          isTargetCreditCard: true,
          isInternal: false,
          paymentAmount: cardPayment.paymentAmount,
        };
      }
    }

    if (!resolved.isTransfer && !resolved.transferAccountId) return null;

    const rawTargetId = resolved.transferAccountId || '';
    const rawTargetName = targetAccount?.name || resolved.targetName;
    const isOutflowOrientation = tx.amount <= 0;

    const senderId = isOutflowOrientation ? tx.account_id : rawTargetId;
    const senderName = isOutflowOrientation ? txSourceName : rawTargetName;
    const receiverId = isOutflowOrientation ? rawTargetId : tx.account_id;
    const receiverName = isOutflowOrientation ? rawTargetName : txSourceName;

    const isSenderIncluded = Boolean(senderId && includedAccountIds.has(senderId));
    const isReceiverIncluded = Boolean(receiverId && includedAccountIds.has(receiverId));
    const receiverAcc = accounts.find((a) => a.id === receiverId);
    const isTargetCreditCard = isCreditCardAccount(receiverAcc) || isCreditCardName(receiverName);
    const isInternal = isSenderIncluded && isReceiverIncluded && !isTargetCreditCard;

    return {
      isCardPayment: false,
      sourceId: senderId,
      sourceName: senderName,
      targetId: receiverId,
      targetName: receiverName,
      isSourceIncluded: isSenderIncluded,
      isTargetIncluded: isReceiverIncluded,
      isTargetCreditCard,
      isInternal,
      paymentAmount: Math.abs(tx.amount),
    };
  };

  type TransferInfo = ReturnType<typeof getTransferInfo>;

  const getEffectiveAmount = (tx: YnabScheduledTransaction, transferInfo: TransferInfo): number => {
    if (!transferInfo) return tx.amount;
    if (transferInfo.isCardPayment) {
      if (
        filterAccount !== 'all' &&
        filterAccount !== 'all_accounts' &&
        filterAccount === transferInfo.targetId
      ) {
        return transferInfo.paymentAmount;
      }
      return -transferInfo.paymentAmount;
    }
    if (filterAccount !== 'all' && filterAccount !== 'all_accounts') {
      if (filterAccount === transferInfo.sourceId) return -Math.abs(tx.amount);
      if (filterAccount === transferInfo.targetId) return Math.abs(tx.amount);
      return tx.amount;
    }
    if (transferInfo.isInternal) return 0;
    if (transferInfo.isSourceIncluded && !transferInfo.isTargetIncluded)
      return -Math.abs(tx.amount);
    if (!transferInfo.isSourceIncluded && transferInfo.isTargetIncluded) return Math.abs(tx.amount);
    return tx.amount;
  };

  const matchesAccountFilter = (
    tx: YnabScheduledTransaction,
    transferInfo: TransferInfo,
  ): boolean => {
    if (filterAccount === 'all') {
      if (!transferInfo) return includedAccountIds.has(tx.account_id);
      if (transferInfo.isCardPayment) {
        const hasBankRecord = Boolean(
          transferInfo.sourceId && accounts.some((a) => a.id === transferInfo.sourceId),
        );
        return transferInfo.isSourceIncluded || !hasBankRecord;
      }
      return transferInfo.isSourceIncluded || transferInfo.isTargetIncluded;
    }
    if (filterAccount === 'all_accounts') return true;
    const matchesSource = tx.account_id === filterAccount;
    const matchesSender = transferInfo?.sourceId === filterAccount;
    const matchesReceiver = transferInfo?.targetId === filterAccount;
    return matchesSource || matchesSender || matchesReceiver;
  };

  // New transaction form state
  const [newPayee, setNewPayee] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [isOutflow, setIsOutflow] = useState(true);
  const [newFrequency, setNewFrequency] = useState<RecurrenceFrequency>('monthly');
  const [newDateNext, setNewDateNext] = useState(new Date().toISOString().split('T')[0]);
  const [newAccountId, setNewAccountId] = useState(accounts[0]?.id || '');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newMemo, setNewMemo] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Math.abs(parseFloat(newAmount) || 0);
    if (!newPayee || parsedAmount <= 0) return;

    const selectedAcc = accounts.find((a) => a.id === newAccountId) || accounts[0];

    const draftTx: YnabScheduledTransaction = {
      id: 'draft',
      payee_name: newPayee,
      amount: isOutflow ? -parsedAmount : parsedAmount,
      frequency: newFrequency,
      date_first: newDateNext,
      date_next: newDateNext,
      account_id: selectedAcc?.id || 'acc-manual',
      account_name: selectedAcc?.name || 'Manual Account',
      category_name: newCategoryName || undefined,
      memo: newMemo || undefined,
      enabled: true,
    };
    const resolved = resolveTransferInfo(draftTx, accounts);

    onAddTransaction({
      payee_name: newPayee,
      amount: isOutflow ? -parsedAmount : parsedAmount,
      frequency: newFrequency,
      date_first: newDateNext,
      date_next: newDateNext,
      account_id: selectedAcc?.id || 'acc-manual',
      account_name: selectedAcc?.name || 'Manual Account',
      category_name: newCategoryName || (resolved.isTransfer ? 'Internal Transfer' : undefined),
      memo: newMemo || undefined,
      transfer_account_id: resolved.transferAccountId,
      transfer_account_name: resolved.transferAccountId ? resolved.targetName : undefined,
      enabled: true,
    });

    // Reset
    setNewPayee('');
    setNewAmount('');
    setNewCategoryName('');
    setNewMemo('');
    setShowAddModal(false);
  };

  const filtered = transactions.filter((tx) => {
    const transferInfo = getTransferInfo(tx);
    if (!matchesAccountFilter(tx, transferInfo)) return false;

    const isCardPayment = Boolean(transferInfo?.isCardPayment);
    const effectiveAmt = getEffectiveAmount(tx, transferInfo);

    if (filterType === 'transfer') {
      return Boolean(transferInfo);
    } else if (filterType === 'inflow') {
      if (transferInfo?.isInternal || isCardPayment) return false;
      return effectiveAmt > 0;
    } else if (filterType === 'outflow') {
      if (transferInfo?.isInternal) return false;
      return effectiveAmt < 0;
    }
    return true;
  });

  const getFrequencyMultiplier = (freq: RecurrenceFrequency) => {
    if (freq === 'weekly') return 4.33;
    if (freq === 'everyOtherWeek') return 2.16;
    if (freq === 'twiceAMonth') return 2;
    if (freq === 'yearly') return 1 / 12;
    return 1;
  };

  const totalMonthlyScheduledOutflow = transactions
    .filter((tx) => {
      if (!tx.enabled) return false;
      const transferInfo = getTransferInfo(tx);
      if (!matchesAccountFilter(tx, transferInfo)) return false;
      if (transferInfo?.isInternal) return false;
      return getEffectiveAmount(tx, transferInfo) < 0;
    })
    .reduce((sum, tx) => {
      const transferInfo = getTransferInfo(tx);
      const amount = Math.abs(getEffectiveAmount(tx, transferInfo));
      return sum + amount * getFrequencyMultiplier(tx.frequency);
    }, 0);

  const totalMonthlyScheduledInflow = transactions
    .filter((tx) => {
      if (!tx.enabled) return false;
      const transferInfo = getTransferInfo(tx);
      if (!matchesAccountFilter(tx, transferInfo)) return false;
      if (transferInfo?.isInternal || transferInfo?.isCardPayment) return false;
      return getEffectiveAmount(tx, transferInfo) > 0;
    })
    .reduce((sum, tx) => {
      const transferInfo = getTransferInfo(tx);
      return sum + getEffectiveAmount(tx, transferInfo) * getFrequencyMultiplier(tx.frequency);
    }, 0);

  const totalMonthlyInternalTransfers = transactions
    .filter((tx) => {
      if (!tx.enabled) return false;
      const transferInfo = getTransferInfo(tx);
      return Boolean(transferInfo?.isInternal);
    })
    .reduce((sum, tx) => {
      return sum + Math.abs(tx.amount) * getFrequencyMultiplier(tx.frequency);
    }, 0);

  const allProjectedOccurrences = useMemo(() => {
    const list: Array<{
      id: string;
      tx: YnabScheduledTransaction;
      date: string;
      cycleNumber: number;
      totalCycles: number;
      transferInfo: TransferInfo;
    }> = [];

    for (const tx of transactions) {
      if (!tx.enabled) continue;
      const transferInfo = getTransferInfo(tx);
      if (!matchesAccountFilter(tx, transferInfo)) continue;

      const effectiveAmt = getEffectiveAmount(tx, transferInfo);

      if (filterType === 'inflow') {
        if (transferInfo?.isInternal || transferInfo?.isCardPayment || effectiveAmt <= 0) continue;
      } else if (filterType === 'outflow') {
        if (transferInfo?.isInternal || effectiveAmt >= 0) continue;
      } else if (filterType === 'transfer') {
        if (!transferInfo) continue;
      }

      const occDates = generateOccurrencesForScheduledTx(tx, horizonStart, horizonEnd);
      occDates.forEach((date, idx) => {
        list.push({
          id: `${tx.id}-${date}`,
          tx,
          date,
          cycleNumber: idx + 1,
          totalCycles: occDates.length,
          transferInfo,
        });
      });
    }

    list.sort((a, b) => a.date.localeCompare(b.date));
    return list;
  }, [transactions, filterAccount, filterType, horizonStart, horizonEnd, includedAccountIds]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-white tracking-tight">
              Scheduled Transactions
            </h3>
            <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full font-medium">
              {transactions.length} total ({transactions.filter((t) => t.enabled).length} enabled)
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Recurring paydays, credit card payments, bills, and internal transfers projected across
            your horizon ({horizonStart} to {horizonEnd})
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center flex-wrap gap-2">
          {/* View Mode Toggle */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              onClick={() => setActiveViewMode('rules')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                activeViewMode === 'rules'
                  ? 'bg-slate-800 text-white font-medium shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Recurring Rules
            </button>
            <button
              onClick={() => setActiveViewMode('occurrences')}
              className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
                activeViewMode === 'occurrences'
                  ? 'bg-teal-950 text-teal-300 font-medium border border-teal-800/80 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Projected Feed</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-300 font-mono">
                {allProjectedOccurrences.length}
              </span>
            </button>
          </div>

          {/* Account Filter (Included accounts as per Current Liquid Cash) */}
          <div className="flex items-center bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs">
            <Building className="w-3.5 h-3.5 text-teal-400 mr-1.5 shrink-0" />
            <select
              id="select-scheduled-account-filter"
              value={filterAccount}
              onChange={(e) => setFilterAccount(e.target.value)}
              className="bg-transparent text-slate-200 text-xs font-medium focus:outline-none cursor-pointer pr-1"
              title="Filter scheduled transactions by account"
            >
              <option value="all" className="bg-slate-900 text-slate-200">
                All Included Accounts ({includedAccounts.length})
              </option>
              {includedAccounts.map((acc) => (
                <option key={acc.id} value={acc.id} className="bg-slate-900 text-slate-200">
                  {acc.name} ({formatCurrency(acc.balance)})
                </option>
              ))}
              {excludedAccounts.length > 0 && (
                <optgroup label="Other Accounts (Excluded from Runway)">
                  <option value="all_accounts" className="bg-slate-900 text-slate-400">
                    All Accounts (Including Excluded)
                  </option>
                  {excludedAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id} className="bg-slate-900 text-slate-400">
                      {acc.name} ({formatCurrency(acc.balance)})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {/* Inflow/Outflow Filter */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              onClick={() => setFilterType('all')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterType === 'all'
                  ? 'bg-slate-800 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilterType('inflow')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterType === 'inflow'
                  ? 'bg-emerald-950/80 text-emerald-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Inflows
            </button>
            <button
              onClick={() => setFilterType('outflow')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterType === 'outflow'
                  ? 'bg-rose-950/80 text-rose-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Outflows
            </button>
            <button
              onClick={() => setFilterType('transfer')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterType === 'transfer'
                  ? 'bg-cyan-950/80 text-cyan-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Transfers
            </button>
          </div>
        </div>
      </div>

      {/* Quick Summary Pill Bar */}
      <div className="px-5 py-2.5 bg-slate-950/60 border-b border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2">
        <div className="flex items-center flex-wrap gap-4">
          <span>
            Est. Monthly Inflow:{' '}
            <strong className="text-emerald-400">
              +{formatCurrency(totalMonthlyScheduledInflow)}
            </strong>
          </span>
          <span>
            Est. Monthly Outflow:{' '}
            <strong className="text-rose-400">
              -{formatCurrency(totalMonthlyScheduledOutflow)}
            </strong>
          </span>
          {totalMonthlyInternalTransfers > 0 && (
            <span className="flex items-center gap-1 bg-cyan-950/50 border border-cyan-800/60 px-2 py-0.5 rounded text-cyan-300 text-[11px]">
              <ArrowRightLeft className="w-3 h-3" />
              <span>
                Internal Transfers:{' '}
                <strong>{formatCurrency(totalMonthlyInternalTransfers)}/mo</strong>{' '}
                <span className="text-cyan-400/80">(Net $0.00)</span>
              </span>
            </span>
          )}
        </div>
        <div className="text-[11px] text-slate-500">
          Toggle individual items to simulate skipping or postponing bills
        </div>
      </div>

      {/* Transaction List or Projected Occurrence Feed */}
      <div className="divide-y divide-slate-800/80 max-h-[580px] overflow-y-auto">
        {activeViewMode === 'occurrences' ? (
          allProjectedOccurrences.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No projected occurrences found in current horizon for selected filters.
            </div>
          ) : (
            allProjectedOccurrences.map((item) => {
              const { tx, date, cycleNumber, totalCycles, transferInfo } = item;
              const effectiveAmt = getEffectiveAmount(tx, transferInfo);
              return (
                <div
                  key={item.id}
                  className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-center shrink-0 w-24">
                      <div className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">
                        {new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
                          weekday: 'short',
                        })}
                      </div>
                      <div className="text-xs font-mono font-bold text-slate-200">{date}</div>
                    </div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-white text-sm">{tx.payee_name}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-950/80 text-teal-300 border border-teal-800">
                          Cycle #{cycleNumber} of {totalCycles} (
                          {FREQUENCY_LABELS[tx.frequency] || tx.frequency})
                        </span>
                        {transferInfo?.isCardPayment ? (
                          <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-800/80 flex items-center gap-1">
                            <CreditCard className="w-2.5 h-2.5 text-amber-400" />
                            <span>Credit Card Payment</span>
                          </span>
                        ) : transferInfo?.isInternal ? (
                          <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800 flex items-center gap-1">
                            <ArrowRightLeft className="w-2.5 h-2.5" />
                            <span>Internal Transfer</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
                        {tx.category_name && !transferInfo?.isInternal && (
                          <span className="flex items-center gap-1">
                            <Tag className="w-3 h-3 text-slate-500" />
                            {tx.category_name}
                          </span>
                        )}
                        {transferInfo ? (
                          <span
                            className={`flex items-center gap-1 font-medium ${
                              transferInfo.isCardPayment ? 'text-amber-300/90' : 'text-cyan-300'
                            }`}
                          >
                            {transferInfo.sourceName} ➔ {transferInfo.targetName}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            <Building className="w-3 h-3 text-slate-500" />
                            {tx.account_name}
                          </span>
                        )}
                        {tx.memo && (
                          <span className="italic text-slate-500 text-[11px]">"{tx.memo}"</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right sm:pl-0 pl-12">
                    {transferInfo?.isCardPayment ? (
                      <>
                        <div className="text-base font-bold text-rose-400 font-mono">
                          -{formatCurrency(transferInfo.paymentAmount)}
                        </div>
                        <div className="text-[10px] text-amber-300/80 font-medium">
                          From {transferInfo.sourceName}
                        </div>
                      </>
                    ) : transferInfo?.isInternal ? (
                      <>
                        <div className="text-base font-bold text-cyan-400 font-mono">
                          $0.00 <span className="text-xs font-normal text-cyan-300/80">(Net)</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Transfer: {formatCurrency(Math.abs(tx.amount))}
                        </div>
                      </>
                    ) : (
                      <>
                        <div
                          className={`text-base font-bold font-mono ${
                            effectiveAmt > 0 ? 'text-emerald-400' : 'text-slate-100'
                          }`}
                        >
                          {effectiveAmt > 0 ? '+' : ''}
                          {formatCurrency(effectiveAmt)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {transferInfo
                            ? effectiveAmt > 0
                              ? 'Transfer In'
                              : 'Transfer Out'
                            : effectiveAmt > 0
                            ? 'Projected Inflow'
                            : 'Projected Outflow'}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            No scheduled transactions found for selected filters.
          </div>
        ) : (
          filtered.map((tx) => {
            const transferInfo = getTransferInfo(tx);
            const effectiveAmt = getEffectiveAmount(tx, transferInfo);
            const occurrences = tx.enabled
              ? generateOccurrencesForScheduledTx(tx, horizonStart, horizonEnd)
              : [];
            const isExpanded = expandedTxIds.has(tx.id);
            const visibleOccurrences = isExpanded ? occurrences : occurrences.slice(0, 4);

            return (
              <div
                key={tx.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  !tx.enabled ? 'opacity-50 bg-slate-950/30' : 'hover:bg-slate-800/30'
                }`}
              >
                {/* Left: Info */}
                <div className="flex items-start space-x-3">
                  {/* On/Off Toggle Button */}
                  <button
                    onClick={() => onToggleTransaction(tx.id)}
                    title={
                      tx.enabled
                        ? 'Click to disable in projection'
                        : 'Click to enable in projection'
                    }
                    className="mt-0.5 text-slate-400 hover:text-white transition-colors"
                  >
                    {tx.enabled ? (
                      <ToggleRight className="w-6 h-6 text-teal-400" />
                    ) : (
                      <ToggleLeft className="w-6 h-6 text-slate-600" />
                    )}
                  </button>

                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-white text-sm">{tx.payee_name}</span>
                      <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        {FREQUENCY_LABELS[tx.frequency] || tx.frequency}
                      </span>
                      {transferInfo?.isCardPayment ? (
                        <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-800/80 flex items-center gap-1">
                          <CreditCard className="w-2.5 h-2.5 text-amber-400" />
                          <span>Credit Card Payment</span>
                        </span>
                      ) : transferInfo?.isInternal ? (
                        <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800 flex items-center gap-1">
                          <ArrowRightLeft className="w-2.5 h-2.5" />
                          <span>Internal Transfer (Net $0.00)</span>
                        </span>
                      ) : transferInfo && !transferInfo.isInternal ? (
                        <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1">
                          <ArrowRightLeft className="w-2.5 h-2.5" />
                          <span>{effectiveAmt > 0 ? 'Transfer In' : 'Transfer Out'}</span>
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-500" />
                        Next: {tx.date_next}
                      </span>
                      {tx.category_name && !transferInfo?.isInternal && (
                        <span className="flex items-center gap-1">
                          <Tag className="w-3 h-3 text-slate-500" />
                          {tx.category_name}
                        </span>
                      )}
                      {transferInfo ? (
                        <span
                          className={`flex items-center gap-1 font-medium ${
                            transferInfo.isCardPayment ? 'text-amber-300/90' : 'text-cyan-300'
                          }`}
                        >
                          {transferInfo.isCardPayment ? (
                            <CreditCard className="w-3 h-3 text-amber-400" />
                          ) : (
                            <Building className="w-3 h-3 text-cyan-400" />
                          )}
                          {transferInfo.sourceName} ➔ {transferInfo.targetName}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Building className="w-3 h-3 text-slate-500" />
                          {tx.account_name}
                        </span>
                      )}
                      {tx.memo && (
                        <span className="italic text-slate-500 text-[11px]">"{tx.memo}"</span>
                      )}
                    </div>

                    {/* Repeated Occurrences in Horizon */}
                    {tx.enabled && tx.frequency !== 'never' && occurrences.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-800/60 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-slate-400 text-[11px] font-medium mr-1">
                          Projected in runway ({occurrences.length} cycles):
                        </span>
                        {visibleOccurrences.map((date, idx) => (
                          <span
                            key={date}
                            className={`font-mono text-[11px] px-2 py-0.5 rounded border ${
                              transferInfo?.isCardPayment
                                ? 'bg-amber-950/50 text-amber-300 border-amber-800/60 font-semibold'
                                : transferInfo?.isInternal
                                ? 'bg-cyan-950/40 text-cyan-300 border-cyan-800/50'
                                : effectiveAmt < 0
                                ? 'bg-rose-950/40 text-rose-300 border-rose-800/50'
                                : 'bg-emerald-950/40 text-emerald-300 border-emerald-800/50'
                            }`}
                          >
                            #{idx + 1} {date}
                          </span>
                        ))}
                        {occurrences.length > 4 && (
                          <button
                            onClick={() => {
                              setExpandedTxIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(tx.id)) next.delete(tx.id);
                                else next.add(tx.id);
                                return next;
                              });
                            }}
                            className="text-[11px] text-teal-400 hover:text-teal-300 font-semibold underline underline-offset-2 ml-1"
                          >
                            {isExpanded ? 'Show less' : `+${occurrences.length - 4} more`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Amount & Actions */}
                <div className="flex items-center justify-between sm:justify-end gap-4 pl-9 sm:pl-0">
                  <div className="text-right">
                    {transferInfo?.isCardPayment ? (
                      <>
                        <div className="text-base font-bold text-rose-400">
                          -{formatCurrency(transferInfo.paymentAmount)}
                        </div>
                        <div className="text-[10px] text-amber-300/80 font-medium">
                          Payment from {transferInfo.sourceName}
                        </div>
                      </>
                    ) : transferInfo?.isInternal ? (
                      <>
                        <div className="text-base font-bold text-cyan-400">
                          $0.00 <span className="text-xs font-normal text-cyan-300/80">(Net)</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Transfer: {formatCurrency(Math.abs(tx.amount))}
                        </div>
                      </>
                    ) : (
                      <>
                        <div
                          className={`text-base font-bold ${
                            effectiveAmt > 0 ? 'text-emerald-400' : 'text-slate-100'
                          }`}
                        >
                          {effectiveAmt > 0 ? '+' : ''}
                          {formatCurrency(effectiveAmt)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {transferInfo
                            ? effectiveAmt > 0
                              ? 'Transfer In'
                              : 'Transfer Out'
                            : effectiveAmt > 0
                            ? 'Projected Inflow'
                            : 'Projected Outflow'}
                        </div>
                      </>
                    )}
                  </div>

                  <button
                    onClick={() => onDeleteTransaction(tx.id)}
                    title="Remove scheduled transaction"
                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded-md hover:bg-slate-800 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <h4 className="text-base font-bold text-white">Add Scheduled Transaction</h4>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
              {/* Payee */}
              <div>
                <label className="block text-slate-300 font-medium mb-1">Payee Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Electric Company, Employer, Car Lease"
                  value={newPayee}
                  onChange={(e) => setNewPayee(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              {/* Amount and Inflow/Outflow */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Type</label>
                  <div className="flex bg-slate-950 p-1 rounded-lg border border-slate-700">
                    <button
                      type="button"
                      onClick={() => setIsOutflow(true)}
                      className={`flex-1 py-1 rounded font-semibold text-center transition-colors ${
                        isOutflow ? 'bg-rose-900/60 text-rose-300' : 'text-slate-400'
                      }`}
                    >
                      Outflow (-)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsOutflow(false)}
                      className={`flex-1 py-1 rounded font-semibold text-center transition-colors ${
                        !isOutflow ? 'bg-emerald-900/60 text-emerald-300' : 'text-slate-400'
                      }`}
                    >
                      Inflow (+)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Amount ($) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Recurrence Frequency & Next Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Frequency</label>
                  <select
                    value={newFrequency}
                    onChange={(e) => setNewFrequency(e.target.value as RecurrenceFrequency)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-teal-500"
                  >
                    {Object.entries(FREQUENCY_LABELS).map(([freq, label]) => (
                      <option key={freq} value={freq}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Next Occurrence</label>
                  <input
                    type="date"
                    required
                    value={newDateNext}
                    onChange={(e) => setNewDateNext(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Account and Category */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Account</label>
                  <select
                    value={newAccountId}
                    onChange={(e) => setNewAccountId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-teal-500"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    Category (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Utilities, Housing"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Memo */}
              <div>
                <label className="block text-slate-300 font-medium mb-1">Memo</label>
                <input
                  type="text"
                  placeholder="Optional memo or notes"
                  value={newMemo}
                  onChange={(e) => setNewMemo(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded-lg transition-colors"
                >
                  Add Scheduled Tx
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
