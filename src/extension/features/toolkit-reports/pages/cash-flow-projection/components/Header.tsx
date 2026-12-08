import React from 'react';
import {
  TrendingUp,
  Link2,
  RefreshCw,
  Sliders,
  Calendar,
  Layers,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { ProjectionSettings } from '../types';

interface HeaderProps {
  settings: ProjectionSettings;
  onUpdateSettings: (newSettings: Partial<ProjectionSettings>) => void;
  activeBudgetName: string | null;
  onOpenSettingsModal: () => void;
  onResetToDemo: () => void;
  activeTab: string;
  onSelectTab: (tab: string) => void;
  activeWhatIfCount?: number;
  isSyncing?: boolean;
  lastSyncTime?: Date | null;
  onRefreshFromYnab: () => void;
}

const formatSyncTime = (date: Date): string => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const isPacific =
      /Pacific|PST8PDT|America\/(Vancouver|Los_Angeles|Dawson|Whitehorse|Fort_Nelson|Tijuana)/i.test(
        tz,
      );
    if (isPacific && date.getTimezoneOffset() === 480) {
      return date.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Etc/GMT+7',
      });
    }
  } catch {
    // fallback to browser locale
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};
export const Header: React.FC<HeaderProps> = ({
  settings,
  onUpdateSettings,
  activeBudgetName,
  onOpenSettingsModal,
  onResetToDemo,
  activeTab,
  onSelectTab,
  activeWhatIfCount = 0,
  isSyncing = false,
  lastSyncTime = null,
  onRefreshFromYnab,
}) => {
  const horizonOptions = [
    { label: '30 Days', days: 30 },
    { label: '60 Days', days: 60 },
    { label: '90 Days', days: 90 },
    { label: '6 Months', days: 180 },
    { label: '1 Year', days: 365 },
  ];

  return (
    <header className="bg-slate-900 border-b border-slate-800 text-white sticky top-0 z-30 shadow-md">
      {/* Top utility bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          {/* Logo & Title */}
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-lg bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shadow-inner">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
                  YNAB Cash Flow Projection
                </h1>
                <span className="text-[11px] font-semibold uppercase tracking-wider bg-teal-900/60 text-teal-300 border border-teal-700/50 px-2 py-0.5 rounded-full">
                  Toolkit Edition
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Runway simulation modeled with scheduled transactions & budget item goals
              </p>
            </div>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center flex-wrap gap-2">
            <div className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border bg-emerald-950/70 border-emerald-700/60 text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>{activeBudgetName || 'Live YNAB Budget'}</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            </div>
            <button
              id="btn-ynab-quick-refresh"
              type="button"
              onClick={onRefreshFromYnab}
              disabled={isSyncing}
              title="Re-read latest balances, targets & scheduled transactions from live YNAB"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-teal-700/70 bg-teal-950/70 text-teal-300 hover:bg-teal-900/80 transition-all shadow-sm"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-teal-400 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>{isSyncing ? 'Syncing...' : 'Sync Live'}</span>
              {lastSyncTime && !isSyncing && (
                <span className="text-[10px] text-teal-400/80 font-normal hidden sm:inline">
                  ({formatSyncTime(lastSyncTime)})
                </span>
              )}
            </button>
            <button
              id="btn-reload-demo"
              type="button"
              onClick={onResetToDemo}
              title="Clear local overrides and reload fresh live data from YNAB"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-300 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
              <span>Reset Overrides</span>
            </button>
            {/* Settings & Parameters */}
            <button
              id="btn-open-settings"
              onClick={onOpenSettingsModal}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-300 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors"
            >
              <Sliders className="w-3.5 h-3.5 text-slate-400" />
              <span>Buffer: ${settings.safetyBuffer.toLocaleString()}</span>
            </button>
          </div>
        </div>

        {/* Secondary Subnav: Time Horizon & Views */}
        <div className="mt-3 pt-3 border-t border-slate-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Horizon Pills */}
          <div className="flex items-center space-x-1 overflow-x-auto pb-1 sm:pb-0">
            <span className="text-xs text-slate-400 font-medium mr-2 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-slate-500" /> Horizon:
            </span>
            {horizonOptions.map((opt) => (
              <button
                key={opt.days}
                id={`btn-horizon-${opt.days}`}
                onClick={() => onUpdateSettings({ horizonDays: opt.days })}
                className={`px-2.5 py-1 text-xs rounded-md font-medium transition-all ${
                  settings.horizonDays === opt.days
                    ? 'bg-teal-500 text-slate-950 shadow-sm font-semibold'
                    : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700 border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Module Navigation Tabs */}
          <div className="flex items-center space-x-1 bg-slate-950/60 p-1 rounded-lg border border-slate-800">
            <button
              id="tab-chart"
              onClick={() => onSelectTab('chart')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                activeTab === 'chart'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Chart & Ledger
            </button>
            <button
              id="tab-scheduled"
              onClick={() => onSelectTab('scheduled')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                activeTab === 'scheduled'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Scheduled Txs
            </button>
            <button
              id="tab-goals"
              onClick={() => onSelectTab('goals')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                activeTab === 'goals'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Category Targets
            </button>
            <button
              id="tab-accounts"
              onClick={() => onSelectTab('accounts')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                activeTab === 'accounts'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Accounts
            </button>
            <button
              id="tab-whatif"
              onClick={() => onSelectTab('whatif')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === 'whatif'
                  ? 'bg-amber-950/80 text-amber-200 border border-amber-800/60 shadow-sm'
                  : 'text-amber-400/90 hover:text-amber-300'
              }`}
            >
              <span>What-If Scenarios</span>
              {activeWhatIfCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950">
                  {activeWhatIfCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
