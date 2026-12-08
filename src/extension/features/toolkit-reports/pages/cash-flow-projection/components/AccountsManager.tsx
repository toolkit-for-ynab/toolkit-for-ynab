import React, { useState } from 'react';
import { YnabAccount, AccountType } from '../types';
import { formatCurrency } from '../projectionEngine';
import {
  Building,
  CreditCard,
  Wallet,
  PiggyBank,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Sliders,
  DollarSign,
} from 'lucide-react';

interface AccountsManagerProps {
  accounts: YnabAccount[];
  onToggleAccount: (id: string) => void;
  onUpdateAccountBalance: (id: string, newBalance: number) => void;
  onAddAccount: (account: Omit<YnabAccount, 'id'>) => void;
}

const ACCOUNT_ICONS: Record<AccountType, React.ReactNode> = {
  checking: <Building className="w-4 h-4 text-blue-400" />,
  savings: <PiggyBank className="w-4 h-4 text-emerald-400" />,
  creditCard: <CreditCard className="w-4 h-4 text-rose-400" />,
  cash: <Wallet className="w-4 h-4 text-amber-400" />,
  other: <Building className="w-4 h-4 text-slate-400" />,
};

export const AccountsManager: React.FC<AccountsManagerProps> = ({
  accounts,
  onToggleAccount,
  onUpdateAccountBalance,
  onAddAccount,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<AccountType>('checking');
  const [newBalance, setNewBalance] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName) return;
    const bal = parseFloat(newBalance) || 0;

    onAddAccount({
      name: newName,
      type: newType,
      balance: bal,
      cleared_balance: bal,
      uncleared_balance: 0,
      closed: false,
      on_budget: true,
      includedInProjection: true,
    });

    setNewName('');
    setNewBalance('');
    setShowAddModal(false);
  };

  const includedTotal = accounts
    .filter((a) => a.includedInProjection)
    .reduce((sum, a) => sum + a.balance, 0);

  const totalAllAccounts = accounts.reduce((sum, a) => sum + a.balance, 0);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white tracking-tight">
            Accounts & Starting Balances
          </h3>
          <p className="text-xs text-slate-400">
            Select which liquid accounts are used as the starting cash baseline for your runway
            projection
          </p>
        </div>
      </div>

      {/* Summary Banner */}
      <div className="px-5 py-3 bg-slate-950/70 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <span className="text-slate-400">Included Liquid Cash: </span>
          <span className="text-base font-bold text-teal-400 ml-1">
            {formatCurrency(includedTotal)}
          </span>
          <span className="text-slate-500 text-[11px] ml-2">
            ({accounts.filter((a) => a.includedInProjection).length} of {accounts.length} accounts
            included)
          </span>
        </div>

        <div className="text-slate-400 text-xs">
          Net Across All Accounts:{' '}
          <strong className="text-white">{formatCurrency(totalAllAccounts)}</strong>
        </div>
      </div>

      {/* Accounts List */}
      <div className="divide-y divide-slate-800/80">
        {accounts.map((acc) => (
          <div
            key={acc.id}
            className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
              acc.includedInProjection
                ? 'bg-slate-900/40 hover:bg-slate-800/40'
                : 'bg-slate-950/20 opacity-60'
            }`}
          >
            {/* Left: Checkbox & Name */}
            <div className="flex items-center space-x-3">
              <input
                type="checkbox"
                id={`chk-acc-${acc.id}`}
                checked={acc.includedInProjection}
                onChange={() => onToggleAccount(acc.id)}
                className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-teal-500 focus:ring-teal-500"
              />

              <div className="p-2 rounded-lg bg-slate-800 border border-slate-700/80">
                {ACCOUNT_ICONS[acc.type] || ACCOUNT_ICONS.other}
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white text-sm">{acc.name}</span>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                    {acc.type}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {acc.includedInProjection ? (
                    <span className="text-teal-400 flex items-center gap-1 font-medium text-[11px]">
                      <CheckCircle2 className="w-3 h-3" /> Included in Cash Flow Runway
                    </span>
                  ) : acc.type === 'creditCard' ? (
                    <span className="text-amber-400/90 text-[11px] font-medium flex items-center gap-1">
                      <span>•</span> Credit Card Float (settles on scheduled payment date)
                    </span>
                  ) : (
                    <span className="text-slate-500 text-[11px]">
                      Excluded from runway baseline
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Editable Balance */}
            <div className="flex items-center justify-between sm:justify-end gap-3 pl-9 sm:pl-0">
              <div className="text-right">
                <div className="text-xs text-slate-400 mb-0.5">Starting Balance:</div>
                <div className="flex items-center gap-1">
                  <span className="text-slate-500 text-xs">$</span>
                  <input
                    type="number"
                    step="0.01"
                    value={acc.balance}
                    onChange={(e) =>
                      onUpdateAccountBalance(acc.id, parseFloat(e.target.value) || 0)
                    }
                    className="w-28 text-right px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-white font-semibold text-xs focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-sm w-full p-5 shadow-2xl">
            <h4 className="text-base font-bold text-white mb-3">Add Custom Account</h4>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Account Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Primary Savings, Business Checking"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Account Type</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as AccountType)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                >
                  <option value="checking">Checking</option>
                  <option value="savings">Savings</option>
                  <option value="creditCard">Credit Card</option>
                  <option value="cash">Cash</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Starting Balance ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={newBalance}
                  onChange={(e) => setNewBalance(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded-lg"
                >
                  Add Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
