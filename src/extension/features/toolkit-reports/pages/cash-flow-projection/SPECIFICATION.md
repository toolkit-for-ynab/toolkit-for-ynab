# Cash Flow Projection — Functional & Technical Specification

## 1. Purpose & Scope

The Cash Flow Projection report models future liquid cash availability over a configurable day horizon (`startDate` through `startDate + horizonDays`). All calculations in `projectionEngine.ts` are pure and deterministic given the inputs from `ynabDataAdapter.ts`, user overrides, and `ProjectionSettings`.

## 2. Inputs & Data Mapping (`ynabDataAdapter.ts`)

### 2.1 Liquid Accounts vs. Credit Cards

- **Included Liquid Accounts**: Open on-budget `checking`, `savings`, and `cash` accounts (configurable per account or `primaryAccountOnly`). Starting cash equals the sum of included liquid account balances.
- **Credit Cards**: Open `creditCard` accounts are tracked for float/statement settlements and scheduled charge deductions, but their negative balance is not double-counted as an immediate checking withdrawal.

### 2.2 Scheduled Transactions & Splits

- Reads upcoming scheduled transactions from `ynab.YNABSharedLib` entity manager.
- Populates `split_categories` from `subTransactions` so split bills can offset multiple budget targets accurately.
- Normalizes YNAB `DateWithoutTime` / `_internalUTCMoment` values into `YYYY-MM-DD` ISO date strings (`dateLikeToISO`).

### 2.3 Budget Goals & Multi-Month Allocations

- Reads active, non-hidden, non-tombstone subcategories with a `goalType` (`NEED`, `MF`, `TBD`) as well as targetless spending categories that have current or future **Assigned** (`budgeted > 0`) amounts (excluding internal/Credit Card Payment categories and unfunded rollover-only buckets).
- **Target Date Resolution**: Reads `sc.goalTargetDate` (`__goalTargetDate._internalUTCMoment`) and `sc.goalCreatedOn` (`__goalCreatedOn._internalUTCMoment`).
- **Repeating Cycle vs. Hard Target Date**:
  - `isRepeatingCycle = true` when `goalCadence === 13` (yearly/custom repeating) or `(goalCadence === 1 && goalCadenceFrequency > 1)`. These roll continuously across cycles and are not terminated by an initial historical cycle date.
  - Otherwise, if a target date is present (`TBD` or `goalCadence === 0`), the goal is treated as having a hard end date (`goal_target_month`).
  - If `goalDay` is unset and the target date's day-of-month is `> 1`, the target day-of-month is extracted so the final installment lands on the exact target date.
- **Multi-Month Allocation Lookup**:
  - Indexes `allBudgetMonthsViewModel.monthlySubCategoryBudgetCalculationsCollection` by `(subCategoryId, YYYY-MM)`.
  - Captures user-allocated `budgeted` amounts for current and future months (`monthlyAllocated`).

## 3. Core Projection Rules (`projectionEngine.ts`)

### 3.1 Multi-Month Apportionment Formula

For apportioned goals with a `goal_total_target` and `goal_target_month`:

1. Each month from the start month up to `goal_target_month` (inclusive) is checked for an explicit user allocation in `monthlyAllocated[YYYY-MM]`.
2. Let `To-Go = goal_to_go` (remaining funding needed across unallocated months up to target date).
3. Let `remainingUnallocatedMonths` be the count of months up to `goal_target_month` without an explicit future allocation override.
4. Months with explicit allocations emit their `monthlyAllocated[YYYY-MM]` amount; unallocated months emit `To-Go / remainingUnallocatedMonths`.
5. No goal cash-flow events are emitted after `goalTargetMonthPrefix` / `goalHorizonEndStr` for non-repeating target-date goals.

### 3.1.1 Current-Month Activity & Available Balance

In the current month (`isCurrentMonth`), already-recorded spending (`activity < 0`) has already reduced starting account balances (or accrued onto credit cards), so `effectiveMonthTarget = max(0, baseMonthTarget - abs(min(0, activity)))`. For targetless Assigned categories (`goal_type === null`), this is also capped at `max(0, balance)` so funds moved away are not projected, and future unallocated months (`budgeted = 0`) emit `$0`.

### 3.2 Double-Counting Prevention

When `deductScheduledFromGoals` is enabled:

- Scheduled outflows (including checking outflows, credit card scheduled charges, and `split_categories` child amounts) that match a goal by `category_id` (with category name fallback) reduce that goal's projected cash-flow requirement for the corresponding month/period so the expense is not counted twice.

### 3.3 Credit Card Float & Settlements

- Scheduled purchases on a credit card accrue to the card's tracked float rather than immediately reducing liquid checking cash.
- Transfers from an included liquid checking account to a credit card account reduce liquid checking balance on the payment date (and reduce outstanding card float).

### 3.4 Internal Transfers

- Scheduled transfers where both source (`account_id`) and destination (`transfer_account_id`) are included liquid accounts are flagged `isInternalTransfer = true` with a net liquid cash impact of `$0.00`.
- Transfers between an included liquid account and an excluded/off-budget/investment account affect liquid cash by the signed transfer amount.

### 3.5 What-If Items

- User-defined What-If inflows/outflows are overlaid onto the daily timeline according to their date/frequency without altering underlying YNAB state.

## 4. Test Coverage Matrix (`projectionEngine.test.ts`)

| Requirement                                        | Verified Behavior                                                                                                     |
| :------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| Multi-month To-Go apportionment & cutoff           | Respects `Dec`/`Jan` explicit allocations, apportions `To-Go` over remaining months, emits 0 events past target month |
| Non-repeating target day vs. repeating annual goal | Stops `Gifts` (`NEED`, `goalCadence=0`) on `2027-01-08`; keeps `RP Insurance` (`goalCadence=13`) rolling 12 months    |
| Credit card scheduled deduction                    | Deducts matching scheduled CC charge from `Internet` goal without double counting                                     |
| Internal liquid transfers                          | Marks checking-to-savings transfer `isInternalTransfer=true` with `$0.00` net balance impact                          |
