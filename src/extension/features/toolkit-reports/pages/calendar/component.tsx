import * as React from 'react';
import moment from 'moment';
import classnames from 'classnames';
import { formatCurrency } from 'toolkit/extension/utils/currency';
import { getToday } from 'toolkit/extension/utils/date';
import { l10nMonth } from 'toolkit/extension/utils/toolkit';
import { toUTCMoment } from 'toolkit/extension/utils/ynab';
import { ReportContextType } from '../../common/components/report-context';
import { showTransactionModal } from '../../utils/show-transaction-modal';
import {
  aggregateDailyTotals,
  buildCalendarWeeks,
  clampYearMonth,
  compareYearMonths,
  dateKeyFromUTCTime,
  initialViewedMonth,
  shiftYearMonth,
  sumMonthTotals,
  yearMonthFromUTCTime,
  CalendarDay,
  YearMonth,
} from './utils';
import './styles.scss';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getTodayKey(): string {
  try {
    return dateKeyFromUTCTime(toUTCMoment(getToday()).valueOf()) ?? '';
  } catch (e) {
    // YNAB's date helpers are not available (yet) on this page.
    return dateKeyFromUTCTime(Date.now()) ?? '';
  }
}

function formatDayTitle(day: CalendarDay): string {
  return moment.utc(day.dateKey, 'YYYY-MM-DD').format('dddd, MMMM D, YYYY');
}

export function CalendarComponent({
  filteredTransactions,
  filters,
}: Pick<ReportContextType, 'filteredTransactions' | 'filters'>) {
  const todayKey = React.useMemo(getTodayKey, []);
  const todayUTCTime = React.useMemo(
    () => moment.utc(todayKey, 'YYYY-MM-DD').valueOf(),
    [todayKey],
  );

  const filterRange = React.useMemo(() => {
    if (!filters?.dateFilter) {
      return { min: null, max: null };
    }

    const { fromDate, toDate } = filters.dateFilter;
    return {
      min: yearMonthFromUTCTime(fromDate.getUTCTime()),
      max: yearMonthFromUTCTime(toDate.getUTCTime()),
    };
  }, [filters]);

  const [viewedMonth, setViewedMonth] = React.useState<YearMonth | null>(() =>
    filters?.dateFilter
      ? initialViewedMonth(
          filters.dateFilter.fromDate.getUTCTime(),
          filters.dateFilter.toDate.getUTCTime(),
          todayUTCTime,
        )
      : null,
  );

  // Keep the viewed month inside the active date-filter range when it changes.
  React.useEffect(() => {
    if (!viewedMonth) {
      if (filters?.dateFilter) {
        setViewedMonth(
          initialViewedMonth(
            filters.dateFilter.fromDate.getUTCTime(),
            filters.dateFilter.toDate.getUTCTime(),
            todayUTCTime,
          ),
        );
      }
      return;
    }

    if (filterRange.min && filterRange.max) {
      const clamped = clampYearMonth(viewedMonth, filterRange.min, filterRange.max);
      if (compareYearMonths(clamped, viewedMonth) !== 0) {
        setViewedMonth(clamped);
      }
    }
  }, [filters, filterRange, viewedMonth, todayUTCTime]);

  const dailyTotals = React.useMemo(
    () => aggregateDailyTotals(filteredTransactions ?? []),
    [filteredTransactions],
  );

  const weeks = React.useMemo(
    () =>
      viewedMonth
        ? buildCalendarWeeks(viewedMonth.year, viewedMonth.month, { dailyTotals, todayKey })
        : [],
    [viewedMonth, dailyTotals, todayKey],
  );

  const monthTotals = React.useMemo(() => sumMonthTotals(weeks), [weeks]);

  if (!viewedMonth) {
    return null;
  }

  const canGoToPrevious = !filterRange.min || compareYearMonths(viewedMonth, filterRange.min) > 0;
  const canGoToNext = !filterRange.max || compareYearMonths(viewedMonth, filterRange.max) < 0;
  const todayMonth = initialViewedMonth(
    filters?.dateFilter.fromDate.getUTCTime() ?? todayUTCTime,
    filters?.dateFilter.toDate.getUTCTime() ?? todayUTCTime,
    todayUTCTime,
  );
  const canGoToToday = !todayMonth || compareYearMonths(viewedMonth, todayMonth) !== 0;

  const goToMonth = (deltaMonths: number) => {
    const shifted = shiftYearMonth(viewedMonth, deltaMonths);
    setViewedMonth(
      filterRange.min && filterRange.max
        ? clampYearMonth(shifted, filterRange.min, filterRange.max)
        : shifted,
    );
  };

  return (
    <div className="tk-calendar tk-flex tk-flex-column tk-flex-grow">
      <div className="tk-calendar__toolbar">
        <div className="tk-calendar__month-nav">
          <button
            type="button"
            className="tk-button tk-button--small tk-button--hollow"
            disabled={!canGoToPrevious}
            onClick={() => goToMonth(-1)}
            aria-label="Previous month"
          >
            Previous
          </button>
          <button
            type="button"
            className="tk-button tk-button--small tk-button--hollow"
            disabled={!canGoToNext}
            onClick={() => goToMonth(1)}
            aria-label="Next month"
          >
            Next
          </button>
          {canGoToToday && todayMonth && (
            <button
              type="button"
              className="tk-button tk-button--small tk-button--text"
              onClick={() => setViewedMonth(todayMonth)}
            >
              Today
            </button>
          )}
        </div>
        <h2 className="tk-calendar__title">
          {l10nMonth(viewedMonth.month - 1)} {viewedMonth.year}
        </h2>
        <div className="tk-calendar__summary">
          <span>
            Income <strong>{formatCurrency(monthTotals.inflow)}</strong>
          </span>
          <span>
            Expense <strong>{formatCurrency(monthTotals.outflow)}</strong>
          </span>
          <span>
            Net{' '}
            <strong
              className={classnames({
                'tk-calendar__net--negative': monthTotals.net < 0,
                'tk-calendar__net--positive': monthTotals.net > 0,
              })}
            >
              {formatCurrency(monthTotals.net)}
            </strong>
          </span>
        </div>
      </div>

      <div className="tk-calendar__grid" role="grid" aria-label="Calendar">
        <div className="tk-calendar__weekday-row" role="row">
          {WEEKDAYS.map((weekday) => (
            <div className="tk-calendar__weekday" role="columnheader" key={weekday}>
              {weekday}
            </div>
          ))}
        </div>
        {weeks.map((week, weekIndex) => (
          <div className="tk-calendar__week" role="row" key={week[0]?.dateKey ?? weekIndex}>
            {week.map((day) => {
              const classes = classnames('tk-calendar__day', {
                'tk-calendar__day--outside-month': !day.inMonth,
                'tk-calendar__day--today': day.isToday,
                'tk-calendar__day--clickable': day.transactions.length > 0,
              });
              const label = `${formatDayTitle(day)}: income ${formatCurrency(
                day.inflow,
              )}, expense ${formatCurrency(day.outflow)}, net ${formatCurrency(day.net)}`;

              const content = (
                <>
                  <span className="tk-calendar__day-number">{day.dayOfMonth}</span>
                  {day.transactions.length > 0 && (
                    <span className="tk-calendar__amounts">
                      {day.inflow !== 0 && (
                        <span className="tk-calendar__inflow">+{formatCurrency(day.inflow)}</span>
                      )}
                      {day.outflow !== 0 && (
                        <span className="tk-calendar__outflow">{formatCurrency(day.outflow)}</span>
                      )}
                      <span
                        className={classnames('tk-calendar__net', {
                          'tk-calendar__net--negative': day.net < 0,
                          'tk-calendar__net--positive': day.net > 0,
                        })}
                      >
                        {formatCurrency(day.net)}
                      </span>
                    </span>
                  )}
                </>
              );

              if (day.transactions.length === 0) {
                return (
                  <div
                    className={classes}
                    role="gridcell"
                    aria-label={label}
                    data-testid={`tk-calendar-day-${day.dateKey}`}
                    key={day.dateKey}
                  >
                    {content}
                  </div>
                );
              }

              return (
                <button
                  type="button"
                  className={classes}
                  role="gridcell"
                  aria-label={`${label}, ${day.transactions.length} transaction${
                    day.transactions.length === 1 ? '' : 's'
                  }. Show transactions.`}
                  data-testid={`tk-calendar-day-${day.dateKey}`}
                  key={day.dateKey}
                  onClick={() => showTransactionModal(formatDayTitle(day), day.transactions)}
                >
                  {content}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
