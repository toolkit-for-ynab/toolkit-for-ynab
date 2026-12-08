import React, { useState, useMemo, useRef, useEffect } from 'react';
import { DailyProjection, ProjectedEvent, ProjectionSettings, YnabAccount } from '../types';
import { formatCurrency, formatDisplayDate } from '../projectionEngine';
import {
  Calendar,
  Filter,
  Search,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  Plus,
  ChevronDown,
  ChevronUp,
  Tag,
  Building,
  ArrowRightLeft,
  CreditCard,
} from 'lucide-react';

interface LedgerTimelineProps {
  data: DailyProjection[];
  settings: ProjectionSettings;
  accounts?: YnabAccount[];
  selectedAccountId?: string;
  onSelectAccount?: (accountId: string) => void;
  selectedDate?: string | null;
  onSelectDate?: (dateStr: string | null) => void;
  onAddWhatIfOnDate?: (dateStr: string) => void;
}

export const LedgerTimeline: React.FC<LedgerTimelineProps> = ({
  data,
  settings,
  accounts = [],
  selectedAccountId = 'all',
  onSelectAccount,
  selectedDate,
  onSelectDate,
  onAddWhatIfOnDate,
}) => {
  const [filterType, setFilterType] = useState<'all' | 'activity_only' | 'caution_only'>(
    'activity_only',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDates, setExpandedDates] = useState<Set<string>>(new Set());
  const selectedRowRef = useRef<HTMLDivElement | null>(null);

  const includedAccounts = useMemo(() => {
    return accounts.filter((a) => a.includedInProjection);
  }, [accounts]);

  const totalLiquidCash = useMemo(() => {
    return includedAccounts.reduce((sum, a) => sum + a.balance, 0);
  }, [includedAccounts]);

  const matchesAccount = (ev: ProjectedEvent): boolean => {
    if (selectedAccountId === 'all') return true;
    return (
      ev.accountId === selectedAccountId ||
      ev.transferDetails?.sourceAccountId === selectedAccountId ||
      ev.transferDetails?.targetAccountId === selectedAccountId
    );
  };

  // Auto-expand and scroll to selected date when chart point is clicked
  useEffect(() => {
    if (selectedDate) {
      setExpandedDates((prev) => new Set([...prev, selectedDate]));
      setTimeout(() => {
        selectedRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
  }, [selectedDate]);

  const toggleExpand = (date: string) => {
    setExpandedDates((prev) => {
      const next = new Set(prev);
      if (next.has(date)) {
        next.delete(date);
      } else {
        next.add(date);
      }
      return next;
    });
  };

  const filteredData = useMemo(() => {
    return data.filter((day) => {
      // Filter by account when specified
      if (selectedAccountId !== 'all') {
        const hasAccountActivity = day.events.some(matchesAccount);
        if (filterType === 'activity_only' && !hasAccountActivity) {
          return false;
        }
      } else {
        // Filter by type
        if (filterType === 'activity_only' && day.events.length === 0) {
          return false;
        }
      }

      if (filterType === 'caution_only' && !day.isBelowBuffer && !day.isNegative) {
        return false;
      }

      // Filter by search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const dateMatch =
          day.date.toLowerCase().includes(q) || day.displayDate.toLowerCase().includes(q);
        const eventMatch = day.events.some(
          (e) =>
            e.title.toLowerCase().includes(q) ||
            (e.categoryName && e.categoryName.toLowerCase().includes(q)) ||
            (e.accountName && e.accountName.toLowerCase().includes(q)),
        );
        if (!dateMatch && !eventMatch) return false;
      }

      return true;
    });
  }, [data, filterType, searchQuery, selectedAccountId]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      {/* Header controls */}
      <div className="p-4 sm:p-5 border-b border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
            <span>Projection Ledger</span>
            <span className="text-xs font-normal text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
              Showing {filteredData.length} of {data.length} days
            </span>
          </h3>
          <p className="text-xs text-slate-400">
            Day-by-day chronological breakdown of anticipated balances, scheduled payees, and goal
            allocations
          </p>
        </div>

        {/* Filters and search */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Account Filter (Included Accounts as per Current Liquid Cash) */}
          {includedAccounts.length > 0 && (
            <div className="flex items-center bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs">
              <Building className="w-3.5 h-3.5 text-teal-400 mr-1.5 shrink-0" />
              <span className="text-slate-400 text-[11px] mr-1 hidden sm:inline">Account:</span>
              <select
                id="select-ledger-account-filter"
                value={selectedAccountId}
                onChange={(e) => onSelectAccount?.(e.target.value)}
                className="bg-transparent text-slate-200 text-xs font-medium focus:outline-none cursor-pointer pr-1"
                title="Filter ledger events by account. Daily projected runway maintains Current Liquid Cash balance."
              >
                <option value="all" className="bg-slate-900 text-slate-200">
                  All Included Accounts ({includedAccounts.length})
                </option>
                {includedAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id} className="bg-slate-900 text-slate-200">
                    {acc.name} ({formatCurrency(acc.balance)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Search box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              id="input-ledger-search"
              type="text"
              placeholder="Search payee, target..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-teal-500 w-44 sm:w-52"
            />
          </div>

          {/* Filter tabs */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              onClick={() => setFilterType('activity_only')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterType === 'activity_only'
                  ? 'bg-slate-800 text-teal-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Activity Only
            </button>
            <button
              onClick={() => setFilterType('all')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterType === 'all'
                  ? 'bg-slate-800 text-teal-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All Days
            </button>
            <button
              onClick={() => setFilterType('caution_only')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterType === 'caution_only'
                  ? 'bg-amber-950/80 text-amber-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Caution Days
            </button>
          </div>
        </div>
      </div>

      {/* Table / List representation */}
      <div className="divide-y divide-slate-800/80 max-h-[600px] overflow-y-auto">
        {filteredData.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">
            No matching dates or transactions found for current filter.
          </div>
        ) : (
          filteredData.map((day) => {
            const isSelected = selectedDate === day.date;
            const isExpanded = expandedDates.has(day.date) || day.events.length > 0;

            return (
              <div
                key={day.date}
                ref={isSelected ? selectedRowRef : null}
                className={`transition-colors ${
                  isSelected
                    ? 'bg-teal-950/30 border-l-4 border-l-teal-500'
                    : day.isNegative
                    ? 'bg-rose-950/20 hover:bg-rose-950/30'
                    : day.isBelowBuffer
                    ? 'bg-amber-950/15 hover:bg-amber-950/25'
                    : 'hover:bg-slate-800/40'
                }`}
              >
                {/* Main Row summary */}
                <div
                  className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer select-none"
                  onClick={() => toggleExpand(day.date)}
                >
                  {/* Left: Date and Status */}
                  <div className="flex items-center space-x-3">
                    <div className="flex flex-col items-center justify-center w-12 h-11 rounded-lg bg-slate-800 border border-slate-700/80 text-center shrink-0">
                      <span className="text-[10px] uppercase font-semibold text-slate-400 leading-none">
                        {day.dayOfWeek}
                      </span>
                      <span className="text-sm font-bold text-white leading-tight">
                        {day.date.split('-')[2]}
                      </span>
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">{day.displayDate}</span>
                        {day.isLowestPoint && (
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-900/60 text-rose-300 border border-rose-700/60 px-1.5 py-0.5 rounded">
                            Lowest Point
                          </span>
                        )}
                        {day.isNegative ? (
                          <span className="text-[10px] font-semibold bg-rose-950 text-rose-400 border border-rose-800 px-1.5 py-0.5 rounded flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Deficit
                          </span>
                        ) : day.isBelowBuffer ? (
                          <span className="text-[10px] font-semibold bg-amber-950 text-amber-400 border border-amber-800 px-1.5 py-0.5 rounded flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Buffer Alert
                          </span>
                        ) : null}
                      </div>

                      <div className="text-xs text-slate-400 mt-0.5">
                        {day.events.length === 0 ? (
                          <span className="text-slate-500 italic">No scheduled events</span>
                        ) : (
                          <span>
                            {day.events.length} event{day.events.length !== 1 ? 's' : ''} (
                            {day.events.filter((e) => e.type === 'scheduled').length} scheduled,{' '}
                            {day.events.filter((e) => e.type === 'goal').length} target allocations)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Cash Flows and Ending Balance */}
                  <div className="flex items-center justify-between sm:justify-end gap-5 pl-14 sm:pl-0">
                    {/* Inflows & Outflows */}
                    <div className="text-right">
                      {day.netChange !== 0 ? (
                        <div
                          className={`text-xs font-semibold flex items-center justify-end gap-0.5 ${
                            day.netChange > 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {day.netChange > 0 ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {day.netChange > 0 ? '+' : ''}
                            {formatCurrency(day.netChange)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                      <div className="text-[11px] text-slate-400">
                        {day.inflows > 0 && (
                          <span className="text-emerald-400/80 mr-1.5">
                            +{formatCurrency(day.inflows)}
                          </span>
                        )}
                        {day.outflows > 0 && (
                          <span className="text-rose-400/80">-{formatCurrency(day.outflows)}</span>
                        )}
                      </div>
                    </div>

                    {/* Ending Balance */}
                    <div className="text-right min-w-[100px]">
                      <div
                        className={`text-sm font-bold ${
                          day.endingBalance < 0
                            ? 'text-rose-400'
                            : day.endingBalance < settings.safetyBuffer
                            ? 'text-amber-400'
                            : 'text-teal-400'
                        }`}
                      >
                        {formatCurrency(day.endingBalance)}
                      </div>
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                        Balance
                      </div>
                    </div>

                    {/* Expand/Collapse arrow */}
                    <div className="text-slate-500">
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Expanded Details: Transaction Cards & Quick Add */}
                {isExpanded && (
                  <div className="px-5 pb-4 pt-1 bg-slate-950/40 border-t border-slate-800/60 pl-16">
                    {day.events.length > 0 ? (
                      <div className="space-y-2 mb-3">
                        {day.events.map((ev, idx) => {
                          const isSelectedAccount =
                            selectedAccountId !== 'all' && matchesAccount(ev);

                          return (
                            <div
                              key={idx}
                              className={`flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-lg border text-xs gap-2 transition-colors ${
                                isSelectedAccount
                                  ? 'bg-slate-900 border-teal-700/60 ring-1 ring-teal-500/30'
                                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center space-x-2.5">
                                {isSelectedAccount && (
                                  <span className="text-[9px] bg-teal-950 text-teal-300 border border-teal-800 px-1 py-0.2 rounded font-bold uppercase tracking-wider">
                                    Focus
                                  </span>
                                )}
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider flex items-center gap-1 ${
                                    ev.isCreditCardAccrual
                                      ? 'bg-amber-950 text-amber-300 border border-amber-800'
                                      : ev.isCreditCardPayment
                                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                      : ev.isInternalTransfer
                                      ? 'bg-cyan-950 text-cyan-300 border border-cyan-800'
                                      : ev.type === 'scheduled'
                                      ? 'bg-indigo-950 text-indigo-300 border border-indigo-800'
                                      : ev.type === 'goal'
                                      ? 'bg-amber-950 text-amber-300 border border-amber-800'
                                      : 'bg-purple-950 text-purple-300 border border-purple-800'
                                  }`}
                                >
                                  {ev.isCreditCardAccrual ? (
                                    <>
                                      <CreditCard className="w-2.5 h-2.5" />
                                      <span>Card Accrual</span>
                                    </>
                                  ) : ev.isCreditCardPayment ? (
                                    <>
                                      <CreditCard className="w-2.5 h-2.5" />
                                      <span>Card Payment</span>
                                    </>
                                  ) : ev.isInternalTransfer ? (
                                    <>
                                      <ArrowRightLeft className="w-2.5 h-2.5" />
                                      <span>Transfer</span>
                                    </>
                                  ) : ev.type === 'scheduled' ? (
                                    'Scheduled'
                                  ) : ev.type === 'goal' ? (
                                    'Budget Target'
                                  ) : (
                                    'What-If'
                                  )}
                                </span>
                                <span className="font-medium text-slate-200">{ev.title}</span>
                              </div>

                              <div className="flex items-center justify-between sm:justify-end gap-3 text-slate-400">
                                {ev.categoryName && (
                                  <span className="flex items-center gap-1 text-[11px] text-slate-400">
                                    <Tag className="w-3 h-3 text-slate-500" />
                                    {ev.categoryName}
                                  </span>
                                )}
                                {ev.accountName && (
                                  <span className="hidden md:flex items-center gap-1 text-[11px] text-slate-400">
                                    <Building className="w-3 h-3 text-slate-500" />
                                    {ev.accountName}
                                  </span>
                                )}
                                {ev.isCreditCardAccrual ? (
                                  <div className="text-right">
                                    <span className="font-bold text-xs text-amber-300">
                                      -{formatCurrency(Math.abs(ev.amount))}
                                    </span>
                                    <span className="ml-1 text-[10px] font-normal text-amber-400/80">
                                      (Deferred)
                                    </span>
                                  </div>
                                ) : ev.isCreditCardPayment ? (
                                  <div className="text-right">
                                    <span className="font-bold text-xs text-rose-400">
                                      -{formatCurrency(Math.abs(ev.amount))}
                                    </span>
                                    <span className="ml-1 text-[10px] font-normal text-emerald-400/80">
                                      (Settlement)
                                    </span>
                                  </div>
                                ) : ev.isInternalTransfer ? (
                                  <div className="text-right">
                                    <span className="font-bold text-xs text-cyan-400">
                                      $0.00{' '}
                                      <span className="text-[10px] font-normal text-cyan-300/80">
                                        (Net)
                                      </span>
                                    </span>
                                    {ev.transferDetails && (
                                      <span className="hidden lg:inline-block ml-1.5 text-[10px] text-slate-500">
                                        [{formatCurrency(ev.transferDetails.transferAmount)}]
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span
                                    className={`font-bold text-xs ${
                                      ev.amount > 0 ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {ev.amount > 0 ? '+' : ''}
                                    {formatCurrency(ev.amount)}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 italic mb-2">
                        No transactions or budget goal deductions occurring on this date.
                      </div>
                    )}

                    {/* Quick Add What-If Button */}
                    <button
                      onClick={() => onAddWhatIfOnDate?.(day.date)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 hover:text-amber-300 bg-amber-950/40 hover:bg-amber-950/70 border border-amber-800/60 px-2 py-1 rounded transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      Add What-If Transaction on {day.displayDate}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
