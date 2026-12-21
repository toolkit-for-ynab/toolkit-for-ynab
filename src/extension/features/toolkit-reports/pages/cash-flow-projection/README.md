# Cash Flow Projection Report

A forward-looking liquid cash flow projection report for **Toolkit Reports** (`toolkit-for-ynab`). It combines live YNAB liquid account balances, scheduled transactions, credit card float/settlements, and YNAB budget targets into a day-by-day forecast.

## Overview

Traditional YNAB budget screens show current category availability, while the Cash Flow Projection report answers: **"Will my checking/liquid accounts stay above my safety buffer over the next 30–365 days given upcoming scheduled bills, transfers, credit card payments, and savings/spending targets?"**

## Key Features

- **Daily Liquid Cash Forecast**: Projects daily starting/ending balances, lowest balance date, days below safety buffer, and average burn rate across 30–365 day horizons.
- **Interactive Charts & Ledger**: Supports `Balance`, `Net Flow`, and `Inflows vs Outflows` chart views with click-to-pin daily transaction popovers and a filterable daily ledger.
- **YNAB Target Apportionment & Target Dates**:
  - Reads YNAB `goalTargetDate` (`TBD` and non-repeating `NEED` targets) and stops projecting once the target date is reached.
  - Reads current and future month budget allocations (`budgeted`) from YNAB's `monthlySubCategoryBudgetCalculationsCollection` and apportions the remaining `To-Go` amount evenly across remaining unallocated months.
  - Keeps repeating multi-month and yearly goals (`goalCadence === 13` or `goalCadenceFrequency > 1`) rolling across cycles.
- **Plan Assigned & Current-Month Activity Awareness**: Automatically includes targetless categories with Plan Assigned (`budgeted > 0`) amounts and subtracts already-recorded current-month spending (`activity`) while respecting `Available` balances.
- **Smart Double-Counting Prevention**: Automatically deducts scheduled transactions (including split transaction sub-categories and scheduled credit card charges) from matching category targets.
- **Credit Card Float & Settlement Tracking**: Models scheduled credit card purchases as float accruals without prematurely reducing checking cash, while projecting credit card payment transfers against liquid checking balances.
- **Account Scoping & What-If Modeling**: Allows toggling individual accounts, adjusting target distribution/override settings, and simulating temporary What-If inflows/outflows without modifying the YNAB budget.

## Module Structure

    cash-flow-projection/
    ├── README.md                 # Feature overview and developer guide
    ├── SPECIFICATION.md          # Functional requirements, projection formulas, and edge cases
    ├── index.ts                  # Toolkit report registration entry
    ├── container.ts              # React container bridge for Toolkit Reports
    ├── types.ts                  # Core TypeScript interfaces
    ├── ynabDataAdapter.ts        # Reads accounts, scheduled txns, splits, goals & monthly calcs from YNAB
    ├── projectionEngine.ts       # Pure deterministic daily projection engine
    ├── projectionEngine.test.ts  # Jest unit tests for engine invariants
    ├── CashFlowProjection.tsx    # Main report page, state/override persistence, and tab navigation
    ├── styles.scss               # Scoped report styling
    └── components/
        ├── AccountsManager.tsx
        ├── BudgetGoalsManager.tsx
        ├── CashFlowChart.tsx
        ├── CreditCardFloatCard.tsx
        ├── Header.tsx
        ├── LedgerTimeline.tsx
        ├── MetricsCards.tsx
        ├── ScheduledTransactionsList.tsx
        ├── SettingsModal.tsx
        └── WhatIfPlanner.tsx

## Local Persistence

User report preferences (horizon, safety buffer, account inclusions, goal distribution overrides, and temporary What-If items) are stored locally in browser `localStorage` and never mutate YNAB's underlying budget data.

## Development & Verification

    yarn type-check
    yarn lint
    yarn test src/extension/features/toolkit-reports/pages/cash-flow-projection/projectionEngine.test.ts
    yarn pretty-quick --check
    yarn build:ci-test
