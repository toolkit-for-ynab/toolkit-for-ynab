import Highcharts from 'highcharts';
import * as React from 'react';
import { formatCurrency } from 'toolkit/extension/utils/currency';
import { localizedMonthAndYear, sortByDate } from 'toolkit/extension/utils/date';
import { getToolkitStorageKey, l10n, setToolkitStorageKey } from 'toolkit/extension/utils/toolkit';
import { LabeledCheckbox } from 'toolkit/extension/features/toolkit-reports/common/components/labeled-checkbox';
import { Legend } from './components/legend';
import { SummaryRow } from './components/summary-row';
import { ReportContextType } from '../../common/components/report-context';
import { YNABTransaction } from 'toolkit/types/ynab/data/transaction';
import { DateWithoutTime } from 'toolkit/types/ynab/window/ynab-utilities';
import {
  aggregateMonthlyFlows,
  calculateNets,
  calculateSavingsRates,
  fillMissingMonths,
} from './utils';
import './styles.scss';

const STORAGE_KEYS = {
  flipOutflows: 'inflow-outflow-flip-outflows',
};

const COLOR_INFLOW = 'rgba(142,208,223,1)';
const COLOR_OUTFLOW = 'rgba(234,106,81,1)';
const COLOR_NET_POSITIVE = '#16a336';
const COLOR_NET_NEGATIVE = '#d33c2d';
const COLOR_ZERO_LINE = 'rgba(136,136,136,0.5)';

type InflowOutflowState = {
  chart?: Highcharts.Chart;
  flipOutflows: boolean;
  hoveredData?: {
    label: string;
    inflows: number;
    outflows: number;
    diffs: number;
    savings: number;
  };
  reportData: {
    inflows: number[];
    outflows: number[];
    diffs: number[];
    savings: number[];
    labels: string[];
  };
};

export class InflowOutflowComponent extends React.Component<
  Pick<ReportContextType, 'filters' | 'filteredTransactions'>,
  InflowOutflowState
> {
  state: InflowOutflowState = {
    flipOutflows: getToolkitStorageKey(STORAGE_KEYS.flipOutflows, false),
    reportData: {
      inflows: [],
      outflows: [],
      diffs: [],
      savings: [],
      labels: [],
    },
  };

  componentDidMount() {
    this._calculateData();
  }

  componentDidUpdate(prevProps: Pick<ReportContextType, 'filters' | 'filteredTransactions'>) {
    if (
      this.props.filters !== prevProps.filters ||
      this.props.filteredTransactions !== prevProps.filteredTransactions
    ) {
      this._calculateData();
    }
  }

  render() {
    const isEnhanced = !!ynabToolKit.options.EnhancedInflowOutflow;
    const { reportData, flipOutflows } = this.state;

    return (
      <div className="tk-flex tk-flex-column tk-flex-grow">
        {isEnhanced && (
          <div className="tk-inflow-outflow__header tk-flex tk-align-items-center tk-justify-content-between tk-mg-x-1">
            <SummaryRow
              inflows={reportData.inflows}
              outflows={reportData.outflows}
              diffs={reportData.diffs}
            />
            <LabeledCheckbox
              id="tk-inflow-outflow-flip-outflows"
              checked={flipOutflows}
              label="Flip Outflows"
              onChange={this._handleFlipOutflowsChanged}
            />
          </div>
        )}
        <div className="tk-flex tk-justify-content-end">
          {this.state.hoveredData && (
            <Legend
              label={this.state.hoveredData.label}
              inflows={this.state.hoveredData.inflows}
              outflows={this.state.hoveredData.outflows}
              diffs={this.state.hoveredData.diffs}
              savings={this.state.hoveredData.savings}
            />
          )}
        </div>
        <div className="tk-highcharts-report-container" id="tk-inflow-outflow-chart" />
      </div>
    );
  }

  _handleFlipOutflowsChanged = (event: React.ChangeEvent<HTMLInputElement>) => {
    const flipOutflows = event.target.checked;
    setToolkitStorageKey(STORAGE_KEYS.flipOutflows, flipOutflows);
    this.setState({ flipOutflows }, this._renderReport);
  };

  _renderReport = () => {
    const _this = this;
    const { inflows, outflows, diffs, savings, labels } = this.state.reportData;
    const isEnhanced = !!ynabToolKit.options.EnhancedInflowOutflow;
    const { flipOutflows } = this.state;

    const pointHover = {
      events: {
        mouseOver: function (this: Highcharts.Point) {
          _this.setState({
            hoveredData: {
              label: labels[this.index],
              inflows: inflows[this.index],
              outflows: outflows[this.index],
              diffs: diffs[this.index],
              savings: savings[this.index],
            },
          });
        },
      },
    };

    let series: Highcharts.SeriesOptionsType[];
    if (isEnhanced) {
      series = [
        {
          id: 'inflows',
          type: 'column',
          name: l10n('toolkit.inflows', 'Inflows'),
          color: COLOR_INFLOW,
          data: inflows,
          pointPadding: 0,
          point: pointHover,
        },
        {
          id: 'outflows',
          type: 'column',
          name: l10n('toolkit.outflows', 'Outflows'),
          color: COLOR_OUTFLOW,
          data: flipOutflows ? outflows : outflows.map(Math.abs),
          pointPadding: 0,
          point: pointHover,
        },
        {
          id: 'diffs',
          type: 'line',
          name: l10n('toolkit.net', 'Net'),
          color: COLOR_NET_POSITIVE,
          negativeColor: COLOR_NET_NEGATIVE,
          data: diffs,
          point: pointHover,
        },
      ];
    } else {
      series = [
        {
          id: 'inflows',
          type: 'column',
          name: l10n('toolkit.inflows', 'Inflows'),
          color: COLOR_INFLOW,
          data: inflows,
          pointPadding: 0,
          point: pointHover,
        },
        {
          id: 'outflows',
          type: 'column',
          name: l10n('toolkit.outflows', 'Outflows'),
          color: COLOR_OUTFLOW,
          data: outflows,
          pointPadding: 0,
          point: pointHover,
        },
        {
          id: 'diffs',
          type: 'area',
          name: l10n('toolkit.diff', 'Difference'),
          fillColor: 'rgba(244,248,226,0.5)',
          negativeFillColor: 'rgba(247, 220, 218, 0.5)',
          data: diffs,
          point: pointHover,
        },
      ];
    }

    // Highcharts leaks the previous instance and its container listeners unless destroyed.
    this.state.chart?.destroy();
    const chart = new Highcharts.Chart({
      credits: { enabled: false },
      chart: {
        backgroundColor: 'transparent',
        renderTo: 'tk-inflow-outflow-chart',
      },
      legend: {
        enabled: isEnhanced,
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
        plotLines: isEnhanced ? [{ value: 0, width: 1, color: COLOR_ZERO_LINE, zIndex: 2 }] : [],
      },
      plotOptions: {
        column: {
          grouping: isEnhanced,
        },
        series: {
          states: {
            inactive: {
              enabled: false,
            },
          },
        },
      },
      series,
    });

    this.setState({ chart });
  };

  /** Every month the chart can show, so months with no activity still get a slot. */
  _monthsInRange(earliestTransaction: YNABTransaction | undefined, toDate: DateWithoutTime) {
    if (!earliestTransaction) {
      return [];
    }

    const months = [];
    const cursor = earliestTransaction.date.clone().startOfMonth();
    const lastFilterMonth = toDate.clone().addMonths(1).startOfMonth();
    while (cursor.isBefore(lastFilterMonth)) {
      months.push(cursor.clone());
      cursor.addMonths(1);
    }

    return months;
  }

  _calculateData() {
    if (!this.props.filters) {
      return;
    }

    const transactions = this.props.filteredTransactions.slice().sort(sortByDate);
    const { fromDate, toDate } = this.props.filters.dateFilter;

    const [earliestTransaction] = transactions;
    const monthDates = this._monthsInRange(earliestTransaction, toDate);

    const flows = fillMissingMonths(
      aggregateMonthlyFlows(transactions),
      monthDates.map((month) => month.toISOString()),
    );
    const labels = monthDates.map((month) => localizedMonthAndYear(month));
    const { inflows, outflows } = flows;

    let startIndex = labels.findIndex((label) => label === localizedMonthAndYear(fromDate));
    startIndex = startIndex === -1 ? 0 : startIndex;
    let endIndex = labels.findIndex((label) => label === localizedMonthAndYear(toDate));
    endIndex = endIndex === -1 ? labels.length + 1 : endIndex + 1;

    const filteredLabels = labels.slice(startIndex, endIndex);
    const filteredOutflows = outflows.slice(startIndex, endIndex);
    const filteredInflows = inflows.slice(startIndex, endIndex);
    const filteredFlows = {
      monthKeys: flows.monthKeys.slice(startIndex, endIndex),
      inflows: filteredInflows,
      outflows: filteredOutflows,
    };
    const filteredDiffs = calculateNets(filteredFlows);
    const filteredSavings = calculateSavingsRates(filteredFlows);

    const lastMonthInRange = filteredLabels.length - 1;

    this.setState(
      {
        hoveredData: {
          label: filteredLabels[lastMonthInRange] || '',
          inflows: filteredInflows[lastMonthInRange] || 0,
          outflows: filteredOutflows[lastMonthInRange] || 0,
          diffs: filteredDiffs[lastMonthInRange] || 0,
          savings: filteredSavings[lastMonthInRange] || 0,
        },
        reportData: {
          labels: filteredLabels,
          outflows: filteredOutflows,
          inflows: filteredInflows,
          diffs: filteredDiffs,
          savings: filteredSavings,
        },
      },
      this._renderReport,
    );
  }
}
