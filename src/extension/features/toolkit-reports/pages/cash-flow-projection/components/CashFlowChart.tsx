import React, { useState, useMemo, useEffect, useRef } from 'react';
import Highcharts from 'highcharts';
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
} from './Icons';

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

function isoToUtcMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getEventBadgeAndAmount(ev: ProjectedEvent): {
  badge: string | null;
  badgeClass: string;
  amountText: string;
  amountClass: string;
  amountHex: string;
  subtitle: string | null;
} {
  if (ev.isCreditCardAccrual) {
    return {
      badge: 'CC Float',
      badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-800',
      amountText: '-' + formatCurrency(Math.abs(ev.amount)),
      amountClass: 'text-amber-300',
      amountHex: '#fcd34d',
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
      amountHex: '#67e8f9',
      subtitle: 'Transfer ' + formatCurrency(xferAmt) + ' (Net $0.00)',
    };
  }
  if (ev.isCreditCardPayment) {
    return {
      badge: 'CC Settlement',
      badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-800',
      amountText: (ev.amount > 0 ? '+' : '') + formatCurrency(ev.amount),
      amountClass: ev.amount > 0 ? 'text-emerald-400' : 'text-rose-400',
      amountHex: ev.amount > 0 ? '#34d399' : '#fb7185',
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
    amountHex: ev.amount > 0 ? '#34d399' : '#fb7185',
    subtitle: [ev.accountName, ev.categoryName].filter(Boolean).join(' • ') || null,
  };
}

function buildTooltipHtml(point: ChartPoint, mode: ChartMode): string {
  const events = point.events || [];
  const previewLimit = 5;
  const previewEvents = events.slice(0, previewLimit);

  let metricsHtml = '';
  if (mode === 'balance') {
    const balColor = point.endingBalance >= 0 ? '#5eead4' : '#fb7185';
    const netColor = point.netFlow >= 0 ? '#34d399' : '#fb7185';
    const netText = (point.netFlow > 0 ? '+' : '') + formatCurrency(point.netFlow);
    metricsHtml =
      '<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:4px;">' +
      '<span style="color:#94a3b8;">Closing Balance:</span>' +
      '<strong style="font-family:monospace;color:' +
      balColor +
      ';">' +
      formatCurrency(point.endingBalance) +
      '</strong></div>' +
      '<div style="display:flex;justify-content:space-between;gap:12px;font-size:11px;margin-bottom:8px;">' +
      '<span style="color:#94a3b8;">Daily Net:</span>' +
      '<strong style="font-family:monospace;color:' +
      netColor +
      ';">' +
      netText +
      '</strong></div>';
  } else if (mode === 'net_flow') {
    const netColor = point.netFlow >= 0 ? '#34d399' : '#fb7185';
    const netText = (point.netFlow > 0 ? '+' : '') + formatCurrency(point.netFlow);
    metricsHtml =
      '<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:4px;">' +
      '<span style="color:#94a3b8;">Daily Net Flow:</span>' +
      '<strong style="font-family:monospace;color:' +
      netColor +
      ';">' +
      netText +
      '</strong></div>' +
      '<div style="display:flex;justify-content:space-between;gap:12px;font-size:11px;margin-bottom:8px;">' +
      '<span style="color:#94a3b8;">Closing Balance:</span>' +
      '<span style="font-family:monospace;color:#e2e8f0;">' +
      formatCurrency(point.endingBalance) +
      '</span></div>';
  } else {
    metricsHtml =
      '<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:4px;">' +
      '<span style="color:#6ee7b7;">Cash Inflows:</span>' +
      '<strong style="font-family:monospace;color:#34d399;">+' +
      formatCurrency(point.inflow) +
      '</strong></div>' +
      '<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:8px;">' +
      '<span style="color:#fda4af;">Cash Outflows:</span>' +
      '<strong style="font-family:monospace;color:#fb7185;">-' +
      formatCurrency(point.outflow) +
      '</strong></div>';
  }

  let eventsHtml =
    '<div style="border-top:1px solid #1e293b;padding-top:6px;font-size:11px;color:#64748b;">No transactions on this day</div>';
  if (previewEvents.length > 0) {
    const rows = previewEvents
      .map((ev) => {
        const info = getEventBadgeAndAmount(ev);
        return (
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-top:4px;">' +
          '<span style="color:#e2e8f0;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
          escapeHtml(ev.title) +
          '</span>' +
          '<strong style="font-family:monospace;color:' +
          info.amountHex +
          ';white-space:nowrap;">' +
          info.amountText +
          '</strong></div>'
        );
      })
      .join('');

    const footerHint =
      events.length > previewLimit
        ? '+' +
          (events.length - previewLimit) +
          ' more — click day to pin &amp; scroll all ' +
          events.length
        : 'Click day on chart to pin &amp; inspect';

    eventsHtml =
      '<div style="border-top:1px solid #1e293b;padding-top:6px;">' +
      '<div style="font-size:10px;text-transform:uppercase;letter-spacing:0.05em;color:#94a3b8;font-weight:600;margin-bottom:2px;">Transactions (' +
      events.length +
      ')</div>' +
      rows +
      '<div style="border-top:1px solid rgba(30,41,59,0.8);margin-top:6px;padding-top:5px;font-size:11px;font-weight:600;color:#5eead4;">' +
      footerHint +
      '</div></div>';
  }

  return (
    '<div class="tk-cfp-chart-tooltip text-xs" style="min-width:240px;max-width:320px;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1e293b;padding-bottom:6px;margin-bottom:8px;">' +
    '<strong style="color:#ffffff;">' +
    escapeHtml(point.displayDate) +
    '</strong>' +
    '<span style="font-family:monospace;font-size:11px;color:#94a3b8;">' +
    escapeHtml(point.date) +
    '</span></div>' +
    metricsHtml +
    eventsHtml +
    '</div>'
  );
}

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
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const onPointClickRef = useRef<(dateStr: string) => void>(() => {});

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

  const chartPointByDate = useMemo(() => {
    const map = new Map<string, ChartPoint>();
    chartData.forEach((pt) => map.set(pt.date, pt));
    return map;
  }, [chartData]);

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

  onPointClickRef.current = (dateStr: string) => {
    setPinnedDate((prev) => (prev === dateStr ? null : dateStr));
  };

  useEffect(() => {
    if (!chartContainerRef.current) return;

    const yAxisPlotLines: Highcharts.YAxisPlotLinesOptions[] = [
      {
        value: 0,
        color: '#475569',
        dashStyle: chartMode === 'balance' ? 'Dash' : 'Solid',
        width: 1,
        zIndex: 3,
      },
    ];

    if (chartMode === 'balance' && safetyBuffer > 0) {
      yAxisPlotLines.push({
        value: safetyBuffer,
        color: '#f59e0b',
        dashStyle: 'ShortDash',
        width: 1.5,
        zIndex: 4,
        label: {
          text: 'Buffer ' + formatCurrency(safetyBuffer),
          align: 'right',
          x: -6,
          y: -5,
          style: { color: '#fbbf24', fontSize: '10px' },
        },
      });
    }

    const xAxisPlotLines: Highcharts.XAxisPlotLinesOptions[] = pinnedPoint
      ? [
          {
            value: isoToUtcMs(pinnedPoint.date),
            color: '#2dd4bf',
            width: 1.5,
            dashStyle: 'Dash',
            zIndex: 5,
          },
        ]
      : [];

    const series: Highcharts.SeriesOptionsType[] =
      chartMode === 'balance'
        ? [
            {
              type: 'area',
              name: 'Closing Balance',
              color: '#14b8a6',
              lineWidth: 2.5,
              fillColor: {
                linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 },
                stops: [
                  [0, 'rgba(20, 184, 166, 0.35)'],
                  [1, 'rgba(20, 184, 166, 0.02)'],
                ],
              },
              marker: {
                enabled: false,
                states: {
                  hover: {
                    enabled: true,
                    radius: 5,
                    fillColor: '#2dd4bf',
                    lineColor: '#0f172a',
                    lineWidth: 2,
                  },
                },
              },
              data: chartData.map((d) => ({
                x: isoToUtcMs(d.date),
                y: d.endingBalance,
                custom: { dateStr: d.date },
              })),
            },
          ]
        : chartMode === 'net_flow'
        ? [
            {
              type: 'column',
              name: 'Daily Net Flow',
              color: '#10b981',
              negativeColor: '#f43f5e',
              borderWidth: 0,
              borderRadius: 3,
              data: chartData.map((d) => ({
                x: isoToUtcMs(d.date),
                y: d.netFlow,
                custom: { dateStr: d.date },
              })),
            },
          ]
        : [
            {
              type: 'column',
              name: 'Cash Inflows',
              color: '#10b981',
              borderWidth: 0,
              borderRadius: 3,
              data: chartData.map((d) => ({
                x: isoToUtcMs(d.date),
                y: d.inflow,
                custom: { dateStr: d.date },
              })),
            },
            {
              type: 'column',
              name: 'Cash Outflows',
              color: '#f43f5e',
              borderWidth: 0,
              borderRadius: 3,
              data: chartData.map((d) => ({
                x: isoToUtcMs(d.date),
                y: d.outflow,
                custom: { dateStr: d.date },
              })),
            },
          ];

    const chart = Highcharts.chart(chartContainerRef.current, {
      chart: {
        backgroundColor: 'transparent',
        style: { fontFamily: 'inherit' },
        spacingTop: 12,
        spacingRight: 16,
        spacingLeft: 4,
        spacingBottom: 8,
      },
      title: { text: undefined },
      credits: { enabled: false },
      legend: {
        enabled: chartMode === 'in_out',
        itemStyle: { color: '#cbd5e1', fontSize: '11px' },
        itemHoverStyle: { color: '#ffffff' },
      },
      xAxis: {
        type: 'datetime',
        lineColor: '#334155',
        tickColor: '#334155',
        dateTimeLabelFormats: {
          day: '%b %d',
          week: '%b %d',
          month: '%b %Y',
        },
        labels: { style: { color: '#94a3b8', fontSize: '11px' } },
        plotLines: xAxisPlotLines,
      },
      yAxis: {
        title: { text: undefined },
        min: chartMode === 'balance' ? yMin : undefined,
        max: chartMode === 'balance' ? yMax : undefined,
        gridLineColor: '#1e293b',
        gridLineDashStyle: 'Dash',
        labels: {
          style: { color: '#94a3b8', fontSize: '11px' },
          formatter: function () {
            const val = Number(this.value || 0);
            return '$' + (Math.abs(val) >= 1000 ? (val / 1000).toFixed(1) + 'k' : String(val));
          },
        },
        plotLines: yAxisPlotLines,
      },
      tooltip: {
        useHTML: true,
        shared: chartMode === 'in_out',
        backgroundColor: 'transparent',
        borderWidth: 0,
        padding: 0,
        shadow: false,
        formatter: function () {
          const ctx = this as unknown as {
            point?: { options?: { custom?: { dateStr?: string } } };
            points?: Array<{ point?: { options?: { custom?: { dateStr?: string } } } }>;
          };
          const dateStr =
            ctx.point?.options?.custom?.dateStr || ctx.points?.[0]?.point?.options?.custom?.dateStr;
          if (!dateStr) return false;
          const pt = chartPointByDate.get(dateStr);
          if (!pt) return false;
          return buildTooltipHtml(pt, chartMode);
        },
      },
      plotOptions: {
        series: {
          turboThreshold: 0,
          cursor: 'pointer',
          point: {
            events: {
              click: function () {
                const pt = this as unknown as { options?: { custom?: { dateStr?: string } } };
                const dateStr = pt.options?.custom?.dateStr;
                if (dateStr) {
                  onPointClickRef.current(dateStr);
                }
              },
            },
          },
          states: {
            inactive: { enabled: false },
          },
        },
      },
      series,
    });

    return () => {
      chart.destroy();
    };
  }, [chartData, chartPointByDate, chartMode, safetyBuffer, yMin, yMax, pinnedPoint]);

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
        <div ref={chartContainerRef} className="w-full h-full" />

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
