import Highcharts from 'highcharts';
import * as React from 'react';
import classnames from 'classnames';
import { formatCurrency } from 'toolkit/extension/utils/currency';
import { localizedMonthAndYear } from 'toolkit/extension/utils/date';
import { getToolkitStorageKey, l10n, setToolkitStorageKey } from 'toolkit/extension/utils/toolkit';
import { Currency } from 'toolkit/extension/features/toolkit-reports/common/components/currency';
import { LabeledCheckbox } from 'toolkit/extension/features/toolkit-reports/common/components/labeled-checkbox';
import { NormalizedExpenses, NormalizedIncomes } from '../../types';
import { buildChartData } from './utils';
import './styles.scss';

// colors chosen to echo YNAB's built-in Net Worth report
const COLOR_INCOME = '#4c5ce8';
const COLOR_EXPENSE = '#d15b5b';
const COLOR_NET_POSITIVE = '#16a336';
const COLOR_NET_NEGATIVE = '#d33c2d';
const COLOR_ZERO_LINE = 'rgba(136,136,136,0.5)';
const CHART_CONTAINER_ID = 'tk-income-expense-chart';
const FLIP_EXPENSES_STORAGE_KEY = 'income-vs-expense-chart-flip-expenses';
const HIDDEN_SERIES_STORAGE_KEY = 'income-vs-expense-chart-hidden-series';

type IncomeExpenseChartProps = {
  incomes: NormalizedIncomes;
  expenses: NormalizedExpenses;
};

export const IncomeExpenseChart = ({ incomes, expenses }: IncomeExpenseChartProps) => {
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);
  const [flipExpenses, setFlipExpenses] = React.useState<boolean>(
    getToolkitStorageKey(FLIP_EXPENSES_STORAGE_KEY, false),
  );
  const chartRef = React.useRef<Highcharts.Chart>();

  const handleFlipExpensesChanged = (event: React.ChangeEvent<HTMLInputElement>) => {
    setToolkitStorageKey(FLIP_EXPENSES_STORAGE_KEY, event.target.checked);
    setFlipExpenses(event.target.checked);
  };

  // Highcharts resets legend toggles on every chart rebuild, so hidden series are remembered.
  const hiddenSeriesRef = React.useRef<string[]>(
    getToolkitStorageKey<string[]>(HIDDEN_SERIES_STORAGE_KEY, []),
  );
  const handleLegendItemClick = (seriesId: string, wasVisible: boolean) => {
    const hiddenSeries = new Set(hiddenSeriesRef.current);
    if (wasVisible) {
      hiddenSeries.add(seriesId);
    } else {
      hiddenSeries.delete(seriesId);
    }

    hiddenSeriesRef.current = [...hiddenSeries];
    setToolkitStorageKey(HIDDEN_SERIES_STORAGE_KEY, hiddenSeriesRef.current);
  };

  const labels = incomes.monthlyTotals.map(({ date }) => localizedMonthAndYear(date));
  const { incomeData, expenseData, netData, totalIncome, totalExpense, totalNet, averageNet } =
    buildChartData(incomes, expenses);

  React.useEffect(() => {
    const pointHover = {
      events: {
        mouseOver: function (this: Highcharts.Point) {
          setHoveredIndex(this.index);
        },
      },
    };

    chartRef.current?.destroy();
    chartRef.current = new Highcharts.Chart({
      credits: { enabled: false },
      chart: {
        backgroundColor: 'transparent',
        renderTo: CHART_CONTAINER_ID,
        height: 300,
      },
      legend: {
        enabled: true,
        itemStyle: { color: 'var(--labelPrimary)' },
        itemHoverStyle: { color: 'var(--labelPrimary)' },
      },
      title: { text: '' },
      tooltip: { enabled: false },
      xAxis: {
        categories: labels,
        labels: {
          style: { color: 'var(--labelPrimary)' },
        },
      },
      yAxis: {
        title: { text: '' },
        labels: {
          formatter: function () {
            return formatCurrency(this.value);
          },
          style: { color: 'var(--labelPrimary)' },
        },
        plotLines: [{ value: 0, width: 1, color: COLOR_ZERO_LINE, zIndex: 2 }],
      },
      plotOptions: {
        series: {
          events: {
            legendItemClick: function (this: Highcharts.Series) {
              handleLegendItemClick(this.options.id!, this.visible);
            },
          },
          states: {
            inactive: {
              enabled: false,
            },
          },
        },
      },
      series: (
        [
          {
            id: 'incomes',
            type: 'column',
            name: l10n('toolkit.income', 'Income'),
            color: COLOR_INCOME,
            data: incomeData,
            pointPadding: 0,
            point: pointHover,
          },
          {
            id: 'expenses',
            type: 'column',
            name: l10n('toolkit.expense', 'Expenses'),
            color: COLOR_EXPENSE,
            data: flipExpenses ? expenseData : expenseData.map(Math.abs),
            pointPadding: 0,
            point: pointHover,
          },
          {
            id: 'net',
            type: 'line',
            name: l10n('toolkit.netIncome', 'Net Income'),
            color: COLOR_NET_POSITIVE,
            negativeColor: COLOR_NET_NEGATIVE,
            marker: {
              enabled: true,
              radius: 4,
              lineWidth: 2,
              lineColor: 'var(--backgroundPrimary)',
            },
            data: netData,
            point: pointHover,
          },
        ] as Highcharts.SeriesOptionsType[]
      ).map((seriesOptions) => ({
        ...seriesOptions,
        visible: !hiddenSeriesRef.current.includes(seriesOptions.id!),
      })),
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomes, expenses, flipExpenses]);

  return (
    <div className="tk-income-expense-chart">
      <div className="tk-mg-y-05">
        <LabeledCheckbox
          id="tk-income-vs-expense-flip-expenses"
          checked={flipExpenses}
          label="Flip Expenses"
          onChange={handleFlipExpensesChanged}
        />
      </div>
      <div className="tk-flex tk-align-items-center tk-justify-content-between tk-income-expense-chart__header">
        <div className="tk-flex tk-align-items-center tk-income-expense-chart__totals">
          <div className="tk-mg-05 tk-pd-r-1 tk-border-r">
            <div className="tk-income-expense-chart__label">Net Income</div>
            <div
              className={classnames('tk-income-expense-chart__headline', {
                'tk-income-expense-chart__headline--positive': totalNet > 0,
                'tk-income-expense-chart__headline--negative': totalNet < 0,
              })}
            >
              <Currency value={totalNet} />
            </div>
          </div>
          <div className="tk-mg-05 tk-pd-r-1 tk-border-r">
            <div className="tk-flex tk-align-items-center tk-income-expense-chart__label">
              <div className="tk-income-expense-chart__swatch tk-income-expense-chart__swatch--income" />
              Income
            </div>
            <Currency value={totalIncome} />
          </div>
          <div className="tk-mg-05 tk-pd-r-1 tk-border-r">
            <div className="tk-flex tk-align-items-center tk-income-expense-chart__label">
              <div className="tk-income-expense-chart__swatch tk-income-expense-chart__swatch--expense" />
              Expenses
            </div>
            <Currency value={totalExpense} />
          </div>
          <div className="tk-mg-05 tk-pd-r-1">
            <div className="tk-income-expense-chart__label">Avg. Net Income / Month</div>
            <div
              className={classnames({
                'tk-income-expense-chart__headline--positive': averageNet > 0,
                'tk-income-expense-chart__headline--negative': averageNet < 0,
              })}
            >
              <Currency value={averageNet} />
            </div>
          </div>
        </div>
        {hoveredIndex !== null && hoveredIndex < netData.length && (
          <div className="tk-flex tk-align-items-center tk-income-expense-chart__hover">
            <div className="tk-mg-05 tk-pd-r-1 tk-border-r">
              <div className="tk-income-expense-chart__label">{labels[hoveredIndex]}</div>
              <Currency value={netData[hoveredIndex]} />
            </div>
            <div className="tk-mg-05 tk-pd-r-1 tk-border-r">
              <div className="tk-income-expense-chart__label">Income</div>
              <Currency value={incomeData[hoveredIndex]} />
            </div>
            <div className="tk-mg-05">
              <div className="tk-income-expense-chart__label">Expenses</div>
              <Currency value={expenseData[hoveredIndex]} />
            </div>
          </div>
        )}
      </div>
      <div id={CHART_CONTAINER_ID} />
    </div>
  );
};
