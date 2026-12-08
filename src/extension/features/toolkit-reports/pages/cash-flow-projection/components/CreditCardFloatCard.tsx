import React, { useState } from 'react';
import {
  CreditCard,
  Calendar,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Receipt,
  ShieldCheck,
  Zap,
  Info,
  Layers,
  PlusCircle,
} from 'lucide-react';
import { CreditCardObligation, YnabAccount } from '../types';

interface CreditCardFloatCardProps {
  obligations: CreditCardObligation[];
  accounts: YnabAccount[];
  onUpdatePaymentAmount: (txId: string, newAmount: number) => void;
  onCreateScheduledPayment?: (
    cardId: string,
    cardName: string,
    amount: number,
    dateNext: string,
  ) => void;
  onNavigateToScheduled?: () => void;
}

export const CreditCardFloatCard: React.FC<CreditCardFloatCardProps> = ({
  obligations,
  accounts,
  onUpdatePaymentAmount,
  onCreateScheduledPayment,
  onNavigateToScheduled,
}) => {
  const [selectedCardId, setSelectedCardId] = useState<string>(
    obligations[0]?.cardAccount.id || '',
  );
  const [showChargesList, setShowChargesList] = useState(false);
  const [showSettlementsList, setShowSettlementsList] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);

  if (obligations.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-slate-400">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-slate-800 text-slate-400 rounded-lg">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-200">
              Credit Card Float & Settlements
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              No credit card accounts detected in current budget. When credit cards are connected,
              daily accruals and statement payments will be tracked separately here.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Active obligation
  const activeObligation =
    obligations.find((o) => o.cardAccount.id === selectedCardId) || obligations[0];

  const {
    cardAccount,
    currentBalance,
    scheduledPaymentTx,
    sourceCheckingAccount,
    nextPaymentDate,
    scheduledPaymentAmount,
    accumulatedChargesBeforePayment,
    projectedStatementPayoff,
    variance,
    upcomingCardCharges,
    projectedCheckingBalanceOnDueDate,
    isFullyCovered,
  } = activeObligation;

  const handleSyncPayment = async () => {
    if (!scheduledPaymentTx) return;
    setIsSyncing(true);
    try {
      // Payment from checking is stored as a negative number (-projectedStatementPayoff)
      onUpdatePaymentAmount(scheduledPaymentTx.id, -projectedStatementPayoff);
    } finally {
      setTimeout(() => setIsSyncing(false), 400);
    }
  };

  const handleCreateDefaultPayment = () => {
    if (onCreateScheduledPayment) {
      // Default to 15 days out or today + 15
      const d = new Date();
      d.setDate(d.getDate() + 15);
      const defaultDate = d.toISOString().split('T')[0];
      onCreateScheduledPayment(
        cardAccount.id,
        cardAccount.name,
        projectedStatementPayoff,
        defaultDate,
      );
    }
  };

  return (
    <section
      aria-label="Credit Card Float & Statement Settlements"
      className="bg-slate-900 border border-slate-800/90 rounded-2xl p-5 shadow-lg space-y-5"
    >
      {/* Top Header & Card Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-500/15 border border-amber-500/30 text-amber-400 rounded-xl shadow-inner">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-100 tracking-tight">
                Credit Card Float & Statement Settlement
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Expenses charged to cards stay on float without reducing liquid cash until statement
              payment clears.
            </p>
          </div>
        </div>

        {/* Card Tabs if multiple cards */}
        {obligations.length > 1 && (
          <div className="flex items-center gap-1.5 p-1 bg-slate-950 border border-slate-800 rounded-lg shrink-0 overflow-x-auto">
            {obligations.map((ob) => (
              <button
                key={ob.cardAccount.id}
                onClick={() => setSelectedCardId(ob.cardAccount.id)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all whitespace-nowrap ${
                  selectedCardId === ob.cardAccount.id
                    ? 'bg-amber-500 text-slate-950 shadow-sm font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {ob.cardAccount.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Card Analytics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Metric 1: Current Statement / Balance Owed */}
        <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium uppercase tracking-wider">Current Card Debt</span>
            <Receipt className="w-4 h-4 text-slate-500" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-slate-100 font-mono">
              ${currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Current balance on {cardAccount.name}
            </div>
          </div>
        </div>

        {/* Metric 2: Accruing Charges before Settlement */}
        <div className="bg-slate-950/70 border border-amber-900/30 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-amber-300">
            <span className="text-xs font-medium uppercase tracking-wider">
              Accruing Card Expenses
            </span>
            <Layers className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-amber-300 font-mono">
              +$
              {accumulatedChargesBeforePayment.toLocaleString('en-US', {
                minimumFractionDigits: 2,
              })}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {upcomingCardCharges.length} scheduled charge
              {upcomingCardCharges.length === 1 ? '' : 's'} on float
            </div>
          </div>
        </div>

        {/* Metric 3: Projected Full Statement Payoff */}
        <div className="bg-slate-950/70 border border-indigo-900/30 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-indigo-300">
            <span className="text-xs font-medium uppercase tracking-wider">
              Projected Statement Total
            </span>
            <Zap className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-indigo-200 font-mono">
              ${projectedStatementPayoff.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Current debt + upcoming charges</div>
          </div>
        </div>

        {/* Metric 4: Scheduled Payment in Chequing */}
        <div className="bg-slate-950/70 border border-emerald-900/30 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-emerald-300">
            <span className="text-xs font-medium uppercase tracking-wider">
              Scheduled in Chequing
            </span>
            <Calendar className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-emerald-300 font-mono">
              ${scheduledPaymentAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {nextPaymentDate ? (
                <>
                  <span>
                    Next: <strong className="text-slate-200">{nextPaymentDate}</strong>
                  </span>
                  {activeObligation.upcomingPaymentOccurrences &&
                    activeObligation.upcomingPaymentOccurrences.length > 1 && (
                      <span className="text-emerald-400/90 font-medium ml-1">
                        • {activeObligation.upcomingPaymentOccurrences.length} cycles projected
                      </span>
                    )}
                </>
              ) : (
                'No scheduled date set'
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Statement Reconciliation & Payment Synchronization Banner */}
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        {scheduledPaymentTx ? (
          <>
            <div className="flex items-start gap-3">
              {Math.abs(variance) < 0.01 ? (
                <div className="p-2 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 rounded-lg shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              ) : (
                <div className="p-2 bg-amber-500/15 border border-amber-500/30 text-amber-400 rounded-lg shrink-0 mt-0.5">
                  <AlertCircle className="w-4 h-4" />
                </div>
              )}
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-200">
                    {Math.abs(variance) < 0.01
                      ? 'Scheduled Payment Matches Statement Total'
                      : variance > 0
                      ? `Statement Variance: +$${variance.toFixed(2)} in Pending Card Charges`
                      : `Scheduled Payment Exceeds Projected Total by $${Math.abs(variance).toFixed(
                          2,
                        )}`}
                  </span>
                  {nextPaymentDate && (
                    <span className="text-xs font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                      Payment due {nextPaymentDate}
                    </span>
                  )}
                  {scheduledPaymentTx.frequency && scheduledPaymentTx.frequency !== 'never' && (
                    <span className="text-[11px] font-medium text-cyan-300 bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-800">
                      Repeats {scheduledPaymentTx.frequency}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  {Math.abs(variance) < 0.01 ? (
                    <>
                      Scheduled settlement payment is aligned at{' '}
                      <strong className="text-emerald-300">
                        ${scheduledPaymentAmount.toFixed(2)}
                      </strong>
                      .
                      {activeObligation.upcomingPaymentOccurrences &&
                      activeObligation.upcomingPaymentOccurrences.length > 1 ? (
                        <>
                          {' '}
                          Repeats {scheduledPaymentTx.frequency || 'monthly'} across your cash flow
                          runway: settlements are projected on{' '}
                          <strong className="text-slate-200">
                            {activeObligation.upcomingPaymentOccurrences
                              .map((o) => o.date)
                              .slice(0, 4)
                              .join(', ')}
                          </strong>
                          {activeObligation.upcomingPaymentOccurrences.length > 4 ? '...' : ''}.
                        </>
                      ) : (
                        <>
                          {' '}
                          Cash flow projection will deduct this settlement on{' '}
                          <strong className="text-slate-200">{nextPaymentDate}</strong>.
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      Your scheduled settlement payment is{' '}
                      <strong className="text-slate-200">
                        ${scheduledPaymentAmount.toFixed(2)}
                      </strong>
                      , but accumulated statement debt is projected to be{' '}
                      <strong className="text-amber-300">
                        ${projectedStatementPayoff.toFixed(2)}
                      </strong>
                      .
                    </>
                  )}
                </p>
              </div>
            </div>

            {Math.abs(variance) >= 0.01 && (
              <button
                onClick={handleSyncPayment}
                disabled={isSyncing}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors shadow-sm disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Sync Payment to ${projectedStatementPayoff.toFixed(2)}</span>
              </button>
            )}
          </>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-amber-500/15 border border-amber-500/30 text-amber-400 rounded-lg shrink-0 mt-0.5">
                <AlertCircle className="w-4 h-4" />
              </div>
              <div>
                <span className="text-sm font-semibold text-slate-200">
                  No Scheduled Settlement Payment Found for {cardAccount.name}
                </span>
                <p className="text-xs text-slate-400 mt-0.5">
                  A scheduled transaction is needed to model recurring credit card settlements
                  leaving your liquid cash.
                </p>
              </div>
            </div>
            {onCreateScheduledPayment && (
              <button
                onClick={handleCreateDefaultPayment}
                className="inline-flex items-center gap-2 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Add Scheduled Payment (${projectedStatementPayoff.toFixed(2)})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Chequing Liquidity Coverage Strip */}
      <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <ShieldCheck
            className={`w-4 h-4 ${isFullyCovered ? 'text-emerald-400' : 'text-rose-400'}`}
          />
          <span className="text-slate-300">Chequing Cash Coverage on Due Date:</span>
          <span className="font-mono font-bold text-slate-100">
            {projectedCheckingBalanceOnDueDate !== undefined
              ? `$${projectedCheckingBalanceOnDueDate.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                })}`
              : 'N/A'}
          </span>
          <span
            className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
              isFullyCovered
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
            }`}
          >
            {isFullyCovered ? 'Covered' : 'Low Buffer Warning'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-slate-400">
          <span>
            Source:{' '}
            <strong className="text-slate-300">
              {sourceCheckingAccount?.name || 'Primary Checking'}
            </strong>
          </span>
          {activeObligation.upcomingPaymentOccurrences &&
            activeObligation.upcomingPaymentOccurrences.length > 0 && (
              <button
                onClick={() => setShowSettlementsList((prev) => !prev)}
                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-semibold transition-colors"
              >
                <span>
                  {showSettlementsList ? 'Hide' : 'View'}{' '}
                  {activeObligation.upcomingPaymentOccurrences.length} Projected Settlement
                  {activeObligation.upcomingPaymentOccurrences.length === 1 ? '' : 's'}
                </span>
                {showSettlementsList ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          <button
            onClick={() => setShowChargesList((prev) => !prev)}
            className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-semibold transition-colors"
          >
            <span>
              {showChargesList ? 'Hide' : 'View'} {upcomingCardCharges.length} Pending Card Expense
              {upcomingCardCharges.length === 1 ? '' : 's'}
            </span>
            {showChargesList ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Upcoming Settlement Cycles List */}
      {showSettlementsList &&
        activeObligation.upcomingPaymentOccurrences &&
        activeObligation.upcomingPaymentOccurrences.length > 0 && (
          <div className="bg-slate-950 border border-slate-800/90 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-400" />
                <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Projected Recurring Card Settlements for {cardAccount.name}
                </h4>
              </div>
              <span className="text-xs text-slate-400">
                {activeObligation.upcomingPaymentOccurrences.length} repeated settlement cycle
                {activeObligation.upcomingPaymentOccurrences.length !== 1 ? 's' : ''} projected
                across cash flow horizon
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800/80 pb-2">
                    <th className="py-2 px-3 font-semibold">Payment Cycle</th>
                    <th className="py-2 px-3 font-semibold">Scheduled Date</th>
                    <th className="py-2 px-3 font-semibold">Paying Account</th>
                    <th className="py-2 px-3 font-semibold text-right">Settlement Amount</th>
                    <th className="py-2 px-3 font-semibold text-right">Chequing Balance on Date</th>
                    <th className="py-2 px-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {activeObligation.upcomingPaymentOccurrences.map((occ) => (
                    <tr
                      key={occ.cycleNumber + '-' + occ.date}
                      className="hover:bg-slate-900/50 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-medium text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-emerald-950 border border-emerald-800 text-emerald-300 text-[10px] font-bold flex items-center justify-center">
                            {occ.cycleNumber}
                          </span>
                          Cycle #{occ.cycleNumber}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-200 font-semibold">
                        {occ.date}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400">{occ.sourceAccountName}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-400">
                        -${occ.amount.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-300">
                        {occ.projectedBankBalanceOnDueDate !== undefined
                          ? `$${occ.projectedBankBalanceOnDueDate.toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                            })}`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                            occ.isCovered
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          {occ.isCovered ? 'Covered' : 'Low Buffer'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

      {/* Collapsible Upcoming Charges List */}
      {showChargesList && (
        <div className="bg-slate-950 border border-slate-800/90 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-amber-400" />
              <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                Recurring Card Expenses Accumulating on {cardAccount.name}
              </h4>
            </div>
            <span className="text-xs text-slate-400">
              Total accumulating before settlement:{' '}
              <strong className="text-amber-300 font-mono">
                +${accumulatedChargesBeforePayment.toFixed(2)}
              </strong>
            </span>
          </div>

          {upcomingCardCharges.length === 0 ? (
            <p className="text-xs text-slate-500 py-2 italic">
              No upcoming scheduled charges detected for this card before the payment due date.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800/80 pb-2">
                    <th className="py-2 px-3 font-semibold">Date</th>
                    <th className="py-2 px-3 font-semibold">Payee</th>
                    <th className="py-2 px-3 font-semibold">Category</th>
                    <th className="py-2 px-3 font-semibold">Recurrence</th>
                    <th className="py-2 px-3 font-semibold text-right">Card Charge</th>
                    <th className="py-2 px-3 font-semibold text-right">Cash Flow Effect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {upcomingCardCharges.map((charge) => (
                    <tr key={charge.id} className="hover:bg-slate-900/50 transition-colors">
                      <td className="py-2.5 px-3 font-mono text-slate-300 font-medium">
                        {charge.date}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-200">{charge.payee}</td>
                      <td className="py-2.5 px-3 text-slate-400">
                        {charge.category || 'Uncategorized'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 capitalize">
                        {charge.frequency || 'Monthly'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-300">
                        -${charge.amount.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-slate-800 text-slate-300 rounded border border-slate-700">
                          Deferred ($0 today)
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="bg-slate-900/60 rounded-lg p-3 text-[11px] text-slate-400 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <span>
              <strong>Float Architecture:</strong> These expenses stay on the card float during your
              billing period. They do not decrease your liquid Chequing cash balance until your
              scheduled auto-pay transaction clears on{' '}
              <strong className="text-slate-200">
                {nextPaymentDate || 'the statement due date'}
              </strong>
              .
            </span>
          </div>
        </div>
      )}
    </section>
  );
};
