import React, { useMemo, useState } from 'react';
import moment from 'moment';
import classnames from 'classnames';
import { formatCurrency } from 'toolkit/extension/utils/currency';
import { useLocalStorage } from 'toolkit/extension/hooks/useLocalStorage';
import { LabeledCheckbox } from 'toolkit/extension/features/toolkit-reports/common/components/labeled-checkbox';
import { AdditionalReportSettings } from 'toolkit/extension/features/toolkit-reports/common/components/additional-settings';
import { showTransactionModal } from 'toolkit/extension/features/toolkit-reports/utils/show-transaction-modal';
import { ReportContextType } from '../../common/components/report-context';
import {
  CalendarDay,
  buildCalendarWeeks,
  formatMonth,
  getEntryAmount,
  getEntryLabel,
  getEndOfMonthBalance,
  getGridRange,
  getTodayUTC,
  groupEntriesByDay,
  parseMonth,
  summarizeMonth,
} from './utils';
import './styles.scss';

export const CalendarComponent = ({
  allReportableTransactions,
  allScheduledTransactions,
  filters,
}: Pick<
  ReportContextType,
  'allReportableTransactions' | 'allScheduledTransactions' | 'filters'
>) => {
  const [showScheduled, setShowScheduled] = useLocalStorage('calendar-showScheduled', true);
  // The month being viewed, as `YYYY-MM`. Always opens on the current month.
  const [month, setMonth] = useState(() => formatMonth(getTodayUTC()));

  const firstDayOfWeek = moment.localeData().firstDayOfWeek();
  const monthStart = parseMonth(month);

  // Recalculate only when the data, filters, month or checkbox actually change.
  const { weeks, summary, endOfMonth } = useMemo(() => {
    const today = getTodayUTC();
    const excludedAccountIds = filters?.accountFilterIds ?? new Set<string>();
    const { start, end } = getGridRange(monthStart, firstDayOfWeek);
    const entriesByDay = groupEntriesByDay({
      actualTransactions: allReportableTransactions,
      scheduledTransactions: allScheduledTransactions,
      excludedAccountIds,
      excludedCategoryIds: filters?.categoryFilterIds ?? new Set(),
      start,
      end,
      includeScheduled: showScheduled,
    });
    return {
      weeks: buildCalendarWeeks({ monthStart, today, firstDayOfWeek, entriesByDay }),
      summary: summarizeMonth(entriesByDay, monthStart),
      endOfMonth: getEndOfMonthBalance({
        actualTransactions: allReportableTransactions,
        scheduledTransactions: allScheduledTransactions,
        excludedAccountIds,
        monthStart,
        today,
      }),
    };
  }, [allReportableTransactions, allScheduledTransactions, filters, month, showScheduled]);

  // Picks the green/red class for an amount, like YNAB does.
  const amountClass = (amount: number) =>
    classnames('tk-calendar-report__amount', {
      'tk-calendar-report__amount--negative': amount < 0,
      'tk-calendar-report__amount--positive': amount > 0,
    });

  // Weekday headers in the order of the user's locale (e.g. Mon..Sun or Sun..Sat).
  const weekdayNames = moment.weekdaysShort();
  const orderedWeekdays = weekdayNames.map((_, i) => weekdayNames[(firstDayOfWeek + i) % 7]);

  const changeMonth = (delta: number) => {
    setMonth(formatMonth(monthStart.clone().add(delta, 'months')));
  };

  const openDay = (day: CalendarDay) => {
    // The YNAB transactions modal only understands real transactions, not scheduled ones.
    const actual = day.entries.filter((e) => !e.isScheduled).map((e) => e.transaction);
    if (actual.length === 0) return;
    const title = ynab.YNABSharedLib.dateFormatter.formatDate(new Date(day.dateUTC));
    showTransactionModal(title, actual);
  };

  return (
    <div className="tk-flex tk-flex-column tk-flex-grow tk-calendar-report">
      <AdditionalReportSettings>
        <div className="tk-calendar-report__month-nav">
          <button
            className="tk-button tk-button--hollow tk-button--small"
            onClick={() => changeMonth(-1)}
            aria-label="Previous month"
          >
            ‹
          </button>
          <span className="tk-calendar-report__month-title">{monthStart.format('MMMM YYYY')}</span>
          <button
            className="tk-button tk-button--hollow tk-button--small"
            onClick={() => changeMonth(1)}
            aria-label="Next month"
          >
            ›
          </button>
          <button
            className="tk-button tk-button--hollow tk-button--small tk-button--text"
            onClick={() => setMonth(formatMonth(getTodayUTC()))}
          >
            Today
          </button>
        </div>
        <LabeledCheckbox
          id="tk-calendar-scheduled-option"
          checked={showScheduled}
          label="Scheduled Transactions"
          onChange={() => setShowScheduled(!showScheduled)}
        />
      </AdditionalReportSettings>

      <div className="tk-calendar-report__summary">
        <div className="tk-calendar-report__summary-item">
          <span className="tk-calendar-report__summary-label">Income</span>
          <span className="tk-calendar-report__amount tk-calendar-report__amount--positive">
            {formatCurrency(summary.income, false)}
          </span>
        </div>
        <div className="tk-calendar-report__summary-item">
          <span className="tk-calendar-report__summary-label">Expenses</span>
          <span className="tk-calendar-report__amount tk-calendar-report__amount--negative">
            {formatCurrency(-summary.expenses, false)}
          </span>
        </div>
        <div className="tk-calendar-report__summary-item">
          <span className="tk-calendar-report__summary-label">Balance (Income − Expenses)</span>
          <span className={amountClass(summary.net)}>{formatCurrency(summary.net, false)}</span>
        </div>
        <div
          className="tk-calendar-report__summary-item"
          title="Combined balance of the selected accounts at the end of the month. Includes scheduled transactions still due by then. Category filters don't apply."
        >
          <span className="tk-calendar-report__summary-label">
            {endOfMonth.isProjected
              ? 'Projected balance at end of month'
              : 'Balance at end of month'}
          </span>
          <span className={amountClass(endOfMonth.balance)}>
            {formatCurrency(endOfMonth.balance, false)}
          </span>
        </div>
      </div>

      <div className="tk-calendar-report__grid">
        {orderedWeekdays.map((name) => (
          <div key={name} className="tk-calendar-report__weekday">
            {name}
          </div>
        ))}

        {weeks.flat().map((day) => {
          const hasActual = day.entries.some((e) => !e.isScheduled);
          return (
            <div
              key={day.dateUTC}
              className={classnames('tk-calendar-report__day', {
                'tk-calendar-report__day--outside': !day.isCurrentMonth,
                'tk-calendar-report__day--today': day.isToday,
                'tk-calendar-report__day--clickable': hasActual,
              })}
              onClick={() => openDay(day)}
            >
              <div className="tk-calendar-report__day-header">
                <span className="tk-calendar-report__day-number">{day.dayOfMonth}</span>
                {day.entries.length > 0 && (
                  <span
                    className={classnames('tk-calendar-report__amount', {
                      'tk-calendar-report__amount--negative': day.total < 0,
                      'tk-calendar-report__amount--positive': day.total > 0,
                    })}
                  >
                    {formatCurrency(day.total, false)}
                  </span>
                )}
              </div>
              <ul className="tk-calendar-report__entries">
                {day.entries.map((entry, index) => {
                  const { transaction, isScheduled } = entry;
                  const amount = getEntryAmount(transaction);
                  const label = getEntryLabel(entry);
                  return (
                    <li
                      key={`${transaction.entityId}-${index}`}
                      className={classnames('tk-calendar-report__entry', {
                        'tk-calendar-report__entry--scheduled': isScheduled,
                      })}
                      title={[
                        label,
                        transaction.accountName,
                        transaction.memo,
                        isScheduled ? 'Scheduled' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    >
                      <span className="tk-calendar-report__entry-label">{label}</span>
                      <span
                        className={classnames('tk-calendar-report__amount', {
                          'tk-calendar-report__amount--negative': amount < 0,
                          'tk-calendar-report__amount--positive': amount > 0,
                        })}
                      >
                        {formatCurrency(amount, false)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
};
