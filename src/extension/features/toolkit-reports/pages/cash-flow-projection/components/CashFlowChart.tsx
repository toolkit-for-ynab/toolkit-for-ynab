import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
  Cell,
} from 'recharts';
import { DailyProjection, ProjectionSettings, ProjectedEvent, YnabAccount } from '../types';
import { formatCurrency, formatDisplayDate } from '../projectionEngine';
import {
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  ShieldCheck,
  Sparkles,
  Building,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface CashFlowChartProps {
  data: DailyProjection[];
  settings: ProjectionSettings;
  accounts?: YnabAccount[];
  selectedAccountId?: string;
  onSelectAccount?: (accountId: string) => void;
  onSelectDate?: (dateStr: string) => void;
  selectedDate?: string | null;
}

type ChartMode = 'balance' | 'net_flow' | 'in_out';

interface ChartPoint extends DailyProjection {
  displayDate: string;
  inflow: number;
  outflow: number;
  netFlow: number;
}

function getEventBadgeAndAmount(ev: ProjectedEvent): {
  badge: string | null;
  badgeClass: string;
  amountText: string;
  amountClass: string;
  subtitle: string | null;
} {
  if (ev.isCreditCardAccrual) {
    return {
      badge: 'CC Float',
      badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-800',
      amountText: '-' + formatCurrency(Math.abs(ev.amount)),
      amountClass: 'text-amber-300',
      subtitle: 'Deferred on card until settlement',
    };
  }
  if (ev.isInternalTransfer) {
    const xferAmt = ev.transferDetails?.transferAmount ?? Math.abs(ev.amount);
    return {
      badge: 'Internal',
      badgeClass: 'bg-cyan-950/80 text-cyan-300 border-cyan-800',
      amountText: '$0.00',
      amountClass: 'text-cyan-300',
      subtitle: 'Transfer ' + formatCurrency(xferAmt) + ' (Net $0.00)',
    };
  }
  if (ev.isCreditCardPayment) {
    return {
      badge: 'CC Settlement',
      badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-800',
      amountText: (ev.amount > 0 ? '+' : '') + formatCurrency(ev.amount),
      amountClass: ev.amount > 0 ? 'text-emerald-400' : 'text-rose-400',
      subtitle: ev.accountName || null,
    };
  }
  const typeBadge =
    ev.type === 'what_if'
      ? { badge: 'What-If', badgeClass: 'bg-purple-950 text-purple-300 border-purple-800' }
      : ev.type === 'goal'
      ? { badge: 'Goal', badgeClass: 'bg-slate-800 text-slate-300 border-slate-700' }
      : { badge: null, badgeClass: '' };

  return {
    badge: typeBadge.badge,
    badgeClass: typeBadge.badgeClass,
    amountText: (ev.amount > 0 ? '+' : '') + formatCurrency(ev.amount),
    amountClass: ev.amount > 0 ? 'text-emerald-400' : 'text-rose-400',
    subtitle: [ev.accountName, ev.categoryName].filter(Boolean).join(' • ') || null,
  };
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
  mode: ChartMode;
}

const CustomTooltip: React.FC<CustomTooltipProps> = ({ active, payload, mode }) => {
  if (!active || !payload || !payload.length) return null;
  const point = payload[0].payload;
  const events = point.events || [];
  const previewLimit = 5;
  const previewEvents = events.slice(0, previewLimit);

  return (
    <div className="tk-cfp-chart-tooltip text-xs">
      <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2">
        <span className="font-bold text-white">{point.displayDate}</span>
        <span className="font-mono text-[11px] text-slate-400">{point.date}</span>
      </div>

      {mode === 'balance' && (
        <div className="space-y-1 mb-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Closing Balance:</span>
            <span
              className={
                'font-mono font-bold ' +
                (point.endingBalance >= 0 ? 'text-teal-300' : 'text-rose-400')
              }
            >
              {formatCurrency(point.endingBalance)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Daily Net:</span>
            <span
              className={
                'font-mono font-semibold ' +
                (point.netFlow >= 0 ? 'text-emerald-400' : 'text-rose-400')
              }
            >
              {(point.netFlow > 0 ? '+' : '') + formatCurrency(point.netFlow)}
            </span>
          </div>
        </div>
      )}

      {mode === 'net_flow' && (
        <div className="space-y-1 mb-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Daily Net Flow:</span>
            <span
              className={
                'font-mono font-bold ' + (point.netFlow >= 0 ? 'text-emerald-400' : 'text-rose-400')
              }
            >
              {(point.netFlow > 0 ? '+' : '') + formatCurrency(point.netFlow)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Closing Balance:</span>
            <span className="font-mono text-slate-200">{formatCurrency(point.endingBalance)}</span>
          </div>
        </div>
      )}

      {mode === 'in_out' && (
        <div className="space-y-1 mb-2">
          <div className="flex items-center justify-between">
            <span className="text-emerald-300">Cash Inflows:</span>
            <span className="font-mono font-bold text-emerald-400">
              {'+' + formatCurrency(point.inflow)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-rose-300">Cash Outflows:</span>
            <span className="font-mono font-bold text-rose-400">
              {'-' + formatCurrency(point.outflow)}
            </span>
          </div>
        </div>
      )}

      {previewEvents.length > 0 ? (
        <div className="border-t border-slate-800 pt-2 space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
            {'Transactions (' + events.length + ')'}
          </div>
          {previewEvents.map((ev, idx) => {
            const info = getEventBadgeAndAmount(ev);
            return (
              <div
                key={(ev.id || 'ev') + '-' + idx}
                className="flex items-start justify-between gap-2"
              >
                <span className="text-slate-200 truncate">{ev.title}</span>
                <span className={'font-mono font-semibold shrink-0 ' + info.amountClass}>
                  {info.amountText}
                </span>
              </div>
            );
          })}
          <div className="pt-1.5 mt-1 border-t border-slate-800/80 text-[11px] font-semibold text-teal-300">
            {events.length > previewLimit
              ? '+' +
                (events.length - previewLimit) +
                ' more — click day to pin & scroll all ' +
                events.length
              : 'Click day on chart to pin & inspect'}
          </div>
        </div>
      ) : (
        <div className="border-t border-slate-800 pt-1.5 text-[11px] text-slate-500">
          No transactions on this day
        </div>
      )}
    </div>
  );
};

export const CashFlowChart: React.FC<CashFlowChartProps> = ({
  data,
  settings,
  accounts = [],
  selectedAccountId = 'all',
  onSelectAccount,
  onSelectDate,
  selectedDate,
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('balance');
  const [pinnedDate, setPinnedDate] = useState<string | null>(selectedDate || null);

  const includedAccounts = useMemo(() => {
    return accounts.filter((a) => a.includedInProjection);
  }, [accounts]);

  const totalLiquidCash = useMemo(() => {
    return includedAccounts.reduce((sum, a) => sum + a.balance, 0);
  }, [includedAccounts]);

  const selectedAccount = useMemo(() => {
    if (selectedAccountId === 'all') return null;
    return includedAccounts.find((a) => a.id === selectedAccountId) || null;
  }, [selectedAccountId, includedAccounts]);

  const selectedAccountName = selectedAccount?.name || 'All Included Accounts';
  const selectedAccountBalance = selectedAccount?.balance ?? totalLiquidCash;

  const chartData: ChartPoint[] = useMemo(() => {
    return data.map((d) => {
      const cashEvents = (d.events || []).filter(
        (e) => !e.isInternalTransfer && !e.isCreditCardAccrual,
      );
      const inflow = cashEvents.filter((e) => e.amount > 0).reduce((sum, e) => sum + e.amount, 0);
      const outflow = cashEvents
        .filter((e) => e.amount < 0)
        .reduce((sum, e) => sum + Math.abs(e.amount), 0);
      const netFlow = Math.round((d.endingBalance - d.startingBalance) * 100) / 100;
      return {
        ...d,
        displayDate: formatDisplayDate(d.date),
        inflow: Math.round(inflow * 100) / 100,
        outflow: Math.round(outflow * 100) / 100,
        netFlow,
      };
    });
  }, [data]);

  const whatIfEvents = useMemo(() => {
    return data.flatMap((d) => (d.events || []).filter((e) => e.type === 'what_if'));
  }, [data]);

  const netWhatIfInHorizon = useMemo(() => {
    return whatIfEvents.reduce((sum, e) => sum + e.amount, 0);
  }, [whatIfEvents]);

  const safetyBuffer = Number(
    (settings as unknown as Record<string, unknown>).minimumSafetyBuffer ??
      (settings as unknown as Record<string, unknown>).safetyBuffer ??
      (settings as unknown as Record<string, unknown>).lowBalanceThreshold ??
      0,
  );

  const minBalance = chartData.length > 0 ? Math.min(...chartData.map((d) => d.endingBalance)) : 0;
  const maxBalance = chartData.length > 0 ? Math.max(...chartData.map((d) => d.endingBalance)) : 0;
  const yMin = Math.floor(Math.min(minBalance * 0.9, 0) / 500) * 500;
  const yMax = Math.ceil(Math.max(maxBalance * 1.1, safetyBuffer * 1.15, 1000) / 500) * 500;

  const pinnedIndex = useMemo(() => {
    if (!pinnedDate) return -1;
    return chartData.findIndex((d) => d.date === pinnedDate);
  }, [chartData, pinnedDate]);

  const pinnedPoint = pinnedIndex >= 0 ? chartData[pinnedIndex] : null;
  const pinOnLeft = pinnedIndex >= 0 && pinnedIndex >= Math.floor(chartData.length * 0.6);

  const pinDay = (dateStr?: string) => {
    if (!dateStr) return;
    setPinnedDate((prev) => (prev === dateStr ? null : dateStr));
  };

  const handleChartClick = (e: any) => {
    const clickedDate =
      e?.activePayload?.[0]?.payload?.date ||
      (e?.activeLabel ? chartData.find((d) => d.displayDate === e.activeLabel)?.date : undefined);
    if (clickedDate) {
      setPinnedDate(clickedDate);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base font-bold text-white tracking-tight">
              Cash Flow Projection Chart
            </h3>
            {whatIfEvents.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-purple-950 text-purple-300 border border-purple-800 rounded-full">
                <Sparkles className="w-3 h-3" />
                <span>
                  {'What-If Impact: ' +
                    (netWhatIfInHorizon >= 0 ? '+' : '') +
                    formatCurrency(netWhatIfInHorizon)}
                </span>
              </span>
            )}
            {safetyBuffer > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-amber-950/50 text-amber-300 border border-amber-800/60 rounded-full">
                {minBalance < safetyBuffer ? (
                  <AlertTriangle className="w-3 h-3 text-amber-400" />
                ) : (
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                )}
                <span>{'Buffer: ' + formatCurrency(safetyBuffer)}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            {selectedAccountName +
              ' (' +
              formatCurrency(selectedAccountBalance) +
              ') • ' +
              settings.horizonDays +
              '-day projection'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {includedAccounts.length > 1 && onSelectAccount && (
            <div className="flex items-center bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs">
              <Building className="w-3.5 h-3.5 text-teal-400 mr-1.5 shrink-0" />
              <select
                value={selectedAccountId}
                onChange={(e) => onSelectAccount(e.target.value)}
                className="bg-transparent text-slate-200 text-xs font-medium focus:outline-none cursor-pointer pr-1"
                title="Filter chart by included account"
              >
                <option value="all" className="bg-slate-900 text-slate-200">
                  {'All Included (' + includedAccounts.length + ')'}
                </option>
                {includedAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id} className="bg-slate-900 text-slate-200">
                    {acc.name + ' (' + formatCurrency(acc.balance) + ')'}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setChartMode('balance')}
              className={
                'px-2.5 py-1 rounded-md transition-colors flex items-center gap-1 ' +
                (chartMode === 'balance'
                  ? 'bg-teal-950 text-teal-300 font-semibold border border-teal-800'
                  : 'text-slate-400 hover:text-slate-200')
              }
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Projected Cash Runway</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('net_flow')}
              className={
                'px-2.5 py-1 rounded-md transition-colors flex items-center gap-1 ' +
                (chartMode === 'net_flow'
                  ? 'bg-teal-950 text-teal-300 font-semibold border border-teal-800'
                  : 'text-slate-400 hover:text-slate-200')
              }
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Daily Net Flow</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('in_out')}
              className={
                'px-2.5 py-1 rounded-md transition-colors flex items-center gap-1 ' +
                (chartMode === 'in_out'
                  ? 'bg-teal-950 text-teal-300 font-semibold border border-teal-800'
                  : 'text-slate-400 hover:text-slate-200')
              }
            >
              <ArrowDownRight className="w-3.5 h-3.5" />
              <span>In vs Out</span>
            </button>
          </div>
        </div>
      </div>

      <div className="relative w-full h-[360px] sm:h-[400px]">
        <ResponsiveContainer width="100%" height="100%">
          {chartMode === 'balance' ? (
            <AreaChart
              data={chartData}
              margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
              onClick={handleChartClick}
            >
              <defs>
                <linearGradient id="cfpBalanceGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="displayDate"
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                minTickGap={24}
              />
              <YAxis
                domain={[yMin, yMax]}
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickFormatter={(val: number) =>
                  '$' + (Math.abs(val) >= 1000 ? (val / 1000).toFixed(1) + 'k' : String(val))
                }
                width={62}
              />
              <Tooltip content={<CustomTooltip mode="balance" />} />
              <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
              {safetyBuffer > 0 && (
                <ReferenceLine
                  y={safetyBuffer}
                  stroke="#f59e0b"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Buffer ' + formatCurrency(safetyBuffer),
                    position: 'insideTopRight',
                    fill: '#fbbf24',
                    fontSize: 10,
                  }}
                />
              )}
              {pinnedPoint && (
                <ReferenceLine
                  x={pinnedPoint.displayDate}
                  stroke="#2dd4bf"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
              )}
              <Area
                type="monotone"
                dataKey="endingBalance"
                name="Closing Balance"
                stroke="#14b8a6"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#cfpBalanceGradient)"
                activeDot={{
                  r: 6,
                  fill: '#2dd4bf',
                  stroke: '#0f172a',
                  strokeWidth: 2,
                  cursor: 'pointer',
                  onClick: (_ev: any, dotProps: any) => {
                    pinDay(dotProps?.payload?.date);
                  },
                }}
              />
            </AreaChart>
          ) : chartMode === 'net_flow' ? (
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
              onClick={handleChartClick}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="displayDate"
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                minTickGap={24}
              />
              <YAxis
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickFormatter={(val: number) =>
                  '$' + (Math.abs(val) >= 1000 ? (val / 1000).toFixed(1) + 'k' : String(val))
                }
                width={62}
              />
              <Tooltip
                content={<CustomTooltip mode="net_flow" />}
                cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
              />
              <ReferenceLine y={0} stroke="#475569" />
              {pinnedPoint && (
                <ReferenceLine
                  x={pinnedPoint.displayDate}
                  stroke="#2dd4bf"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
              )}
              <Bar
                dataKey="netFlow"
                name="Daily Net Flow"
                radius={[4, 4, 0, 0]}
                cursor="pointer"
                onClick={(barData: any) => {
                  pinDay(barData?.payload?.date || barData?.date);
                }}
              >
                {chartData.map((entry) => (
                  <Cell key={entry.date} fill={entry.netFlow >= 0 ? '#10b981' : '#f43f5e'} />
                ))}
              </Bar>
            </BarChart>
          ) : (
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
              onClick={handleChartClick}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="displayDate"
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                minTickGap={24}
              />
              <YAxis
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickFormatter={(val: number) =>
                  '$' + (Math.abs(val) >= 1000 ? (val / 1000).toFixed(1) + 'k' : String(val))
                }
                width={62}
              />
              <Tooltip
                content={<CustomTooltip mode="in_out" />}
                cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
              />
              <ReferenceLine y={0} stroke="#475569" />
              {pinnedPoint && (
                <ReferenceLine
                  x={pinnedPoint.displayDate}
                  stroke="#2dd4bf"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
              )}
              <Bar
                dataKey="inflow"
                name="Cash Inflows"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
                cursor="pointer"
                onClick={(barData: any) => {
                  pinDay(barData?.payload?.date || barData?.date);
                }}
              />
              <Bar
                dataKey="outflow"
                name="Cash Outflows"
                fill="#f43f5e"
                radius={[4, 4, 0, 0]}
                cursor="pointer"
                onClick={(barData: any) => {
                  pinDay(barData?.payload?.date || barData?.date);
                }}
              />
            </BarChart>
          )}
        </ResponsiveContainer>

        {pinnedPoint && (
          <div
            className={'tk-cfp-pinned-popover ' + (pinOnLeft ? 'tk-cfp-pinned-popover--left' : '')}
            role="dialog"
            aria-label={'Transactions for ' + pinnedPoint.date}
          >
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-800">
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <span>{pinnedPoint.displayDate}</span>
                  <span className="font-mono text-[11px] font-normal text-slate-400">
                    {pinnedPoint.date}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {'Closing: '}
                  <strong
                    className={
                      'font-mono ' +
                      (pinnedPoint.endingBalance >= 0 ? 'text-teal-300' : 'text-rose-400')
                    }
                  >
                    {formatCurrency(pinnedPoint.endingBalance)}
                  </strong>
                  {' • Net: '}
                  <strong
                    className={
                      'font-mono ' +
                      (pinnedPoint.netFlow >= 0 ? 'text-emerald-400' : 'text-rose-400')
                    }
                  >
                    {(pinnedPoint.netFlow > 0 ? '+' : '') + formatCurrency(pinnedPoint.netFlow)}
                  </strong>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={pinnedIndex <= 0}
                  onClick={() => {
                    if (pinnedIndex > 0) setPinnedDate(chartData[pinnedIndex - 1].date);
                  }}
                  title="Previous day"
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white disabled:opacity-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={pinnedIndex >= chartData.length - 1}
                  onClick={() => {
                    if (pinnedIndex < chartData.length - 1) {
                      setPinnedDate(chartData[pinnedIndex + 1].date);
                    }
                  }}
                  title="Next day"
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white disabled:opacity-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPinnedDate(null)}
                  title="Close day breakdown"
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 px-3 py-1.5 bg-slate-950/70 border-b border-slate-800 text-[11px]">
              <div>
                <div className="text-slate-500">Inflows</div>
                <div className="font-mono font-semibold text-emerald-400">
                  {'+' + formatCurrency(pinnedPoint.inflow)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Outflows</div>
                <div className="font-mono font-semibold text-rose-400">
                  {'-' + formatCurrency(pinnedPoint.outflow)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-500">Items</div>
                <div className="font-mono font-semibold text-slate-200">
                  {pinnedPoint.events.length}
                </div>
              </div>
            </div>

            <div className="tk-cfp-pinned-list p-3 space-y-2">
              {pinnedPoint.events.length === 0 ? (
                <div className="text-xs text-slate-500 py-3 text-center">
                  No scheduled transactions, card float charges, or budget goals on this day.
                </div>
              ) : (
                pinnedPoint.events.map((ev, idx) => {
                  const info = getEventBadgeAndAmount(ev);
                  return (
                    <div
                      key={(ev.id || 'pinned-ev') + '-' + idx}
                      className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-medium text-slate-100 truncate">
                            {ev.title}
                          </span>
                          {info.badge && (
                            <span
                              className={
                                'text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ' +
                                info.badgeClass
                              }
                            >
                              {info.badge}
                            </span>
                          )}
                        </div>
                        {info.subtitle && (
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">
                            {info.subtitle}
                          </div>
                        )}
                      </div>
                      <span className={'text-xs font-mono font-bold shrink-0 ' + info.amountClass}>
                        {info.amountText}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {onSelectDate && (
              <div className="px-3 py-2 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">
                  {'Showing all ' + pinnedPoint.events.length + ' items'}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectDate(pinnedPoint.date)}
                  className="text-teal-300 hover:text-teal-200 font-semibold underline underline-offset-2"
                >
                  Open in Ledger
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="text-[11px] text-slate-500 flex items-center justify-between flex-wrap gap-2">
        <span>
          Click any point or bar on Projected Cash Runway, Daily Net Flow, or In vs Out to pin and
          scroll all transactions for that day.
        </span>
      </div>
    </div>
  );
};
