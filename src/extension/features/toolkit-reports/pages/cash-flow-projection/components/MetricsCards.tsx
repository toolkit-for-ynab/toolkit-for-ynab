import React from 'react';
import {
  Wallet,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import { ProjectionSummary, ProjectionSettings, YnabAccount } from '../types';
import { formatCurrency, formatDisplayDate } from '../projectionEngine';

interface MetricsCardsProps {
  summary: ProjectionSummary;
  settings: ProjectionSettings;
  accounts: YnabAccount[];
}

export const MetricsCards: React.FC<MetricsCardsProps> = ({ summary, settings, accounts }) => {
  const activeAccountsCount = accounts.filter((a) => a.includedInProjection).length;
  const isLowestBelowBuffer = summary.lowestBalance < settings.safetyBuffer;
  const isLowestNegative = summary.lowestBalance < 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      {/* 1. Starting Liquid Cash */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-sm relative overflow-hidden">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-medium uppercase tracking-wider">Current Liquid Cash</span>
          <div className="p-1.5 rounded-md bg-teal-500/10 text-teal-400">
            <Wallet className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-bold tracking-tight text-white">
          {formatCurrency(summary.startingBalance)}
        </div>
        <div className="mt-1 flex items-center text-xs text-slate-400">
          <span>
            {activeAccountsCount} included account{activeAccountsCount !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* 2. Lowest Point in Projection */}
      <div
        className={`border rounded-xl p-4 shadow-sm relative overflow-hidden transition-all ${
          isLowestNegative
            ? 'bg-rose-950/40 border-rose-800/80 text-rose-100'
            : isLowestBelowBuffer
            ? 'bg-amber-950/40 border-amber-800/70 text-amber-100'
            : 'bg-slate-900/90 border-slate-800 text-white'
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Lowest Projected Point
          </span>
          <div
            className={`p-1.5 rounded-md ${
              isLowestNegative
                ? 'bg-rose-500/20 text-rose-400'
                : isLowestBelowBuffer
                ? 'bg-amber-500/20 text-amber-400'
                : 'bg-emerald-500/10 text-emerald-400'
            }`}
          >
            {isLowestNegative ? (
              <AlertTriangle className="w-4 h-4" />
            ) : isLowestBelowBuffer ? (
              <AlertTriangle className="w-4 h-4" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
          </div>
        </div>
        <div
          className={`text-2xl font-bold tracking-tight ${
            isLowestNegative
              ? 'text-rose-400'
              : isLowestBelowBuffer
              ? 'text-amber-400'
              : 'text-emerald-400'
          }`}
        >
          {formatCurrency(summary.lowestBalance)}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
          <Calendar className="w-3.5 h-3.5 text-slate-500" />
          <span>Occurs on {formatDisplayDate(summary.lowestDate)}</span>
          {isLowestNegative ? (
            <span className="ml-auto font-semibold text-rose-400 text-[11px] bg-rose-950 px-1.5 py-0.5 rounded border border-rose-800">
              Deficit
            </span>
          ) : isLowestBelowBuffer ? (
            <span className="ml-auto font-semibold text-amber-400 text-[11px] bg-amber-950 px-1.5 py-0.5 rounded border border-amber-800">
              Below Buffer
            </span>
          ) : (
            <span className="ml-auto font-medium text-emerald-400 text-[11px]">Buffer OK</span>
          )}
        </div>
      </div>

      {/* 3. Projected Total Inflows */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-sm relative overflow-hidden">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-medium uppercase tracking-wider">Total Inflows</span>
          <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-400">
            <ArrowUpRight className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-bold tracking-tight text-emerald-400">
          +{formatCurrency(summary.totalInflows)}
        </div>
        <div className="mt-1 text-xs text-slate-400">Scheduled deposits & paydays</div>
      </div>

      {/* 4. Projected Total Outflows */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-sm relative overflow-hidden">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-medium uppercase tracking-wider">Total Outflows</span>
          <div className="p-1.5 rounded-md bg-rose-500/10 text-rose-400">
            <ArrowDownRight className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-bold tracking-tight text-slate-200">
          -{formatCurrency(summary.totalOutflows)}
        </div>
        <div className="mt-1 text-xs text-slate-400">Scheduled bills & target spending</div>
      </div>

      {/* 5. Net Cash Runway Trend */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-sm relative overflow-hidden">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-medium uppercase tracking-wider">Net Runway Change</span>
          <div
            className={`p-1.5 rounded-md ${
              summary.netChange >= 0
                ? 'bg-teal-500/10 text-teal-400'
                : 'bg-amber-500/10 text-amber-400'
            }`}
          >
            {summary.netChange >= 0 ? (
              <TrendingUp className="w-4 h-4" />
            ) : (
              <TrendingDown className="w-4 h-4" />
            )}
          </div>
        </div>
        <div
          className={`text-2xl font-bold tracking-tight ${
            summary.netChange >= 0 ? 'text-teal-400' : 'text-amber-400'
          }`}
        >
          {summary.netChange >= 0 ? '+' : ''}
          {formatCurrency(summary.netChange)}
        </div>
        <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
          <span>Final: {formatCurrency(summary.endingBalance)}</span>
          {summary.daysNegative > 0 ? (
            <span className="text-rose-400 font-medium">{summary.daysNegative}d negative</span>
          ) : summary.daysBelowBuffer > 0 ? (
            <span className="text-amber-400 font-medium">
              {summary.daysBelowBuffer}d below buffer
            </span>
          ) : (
            <span className="text-emerald-400 font-medium flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Solid Runway
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
