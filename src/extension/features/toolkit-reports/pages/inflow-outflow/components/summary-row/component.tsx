import * as React from 'react';
import classnames from 'classnames';
import { Currency } from 'toolkit/extension/features/toolkit-reports/common/components/currency';
import './styles.scss';

type SummaryRowProps = {
  inflows: number[];
  outflows: number[];
  diffs: number[];
};

const SummaryItem = ({
  label,
  value,
  colorize,
}: {
  label: string;
  value: number;
  colorize?: boolean;
}) => (
  <div className="tk-inflow-outflow-summary__item tk-mg-05 tk-pd-r-1 tk-border-r">
    <div className="tk-inflow-outflow-summary__label">{label}</div>
    <div
      className={classnames({
        'tk-inflow-outflow-summary__value--positive': colorize && value > 0,
        'tk-inflow-outflow-summary__value--negative': colorize && value < 0,
      })}
    >
      <Currency value={value} />
    </div>
  </div>
);

export const SummaryRow = ({ inflows, outflows, diffs }: SummaryRowProps) => {
  const monthCount = diffs.length;
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const totalInflows = sum(inflows);
  const totalOutflows = sum(outflows);
  const totalNet = sum(diffs);
  const average = (total: number) => (monthCount ? total / monthCount : 0);

  return (
    <div className="tk-inflow-outflow-summary tk-flex">
      <SummaryItem label="Avg. Inflows" value={average(totalInflows)} />
      <SummaryItem label="Avg. Outflows" value={average(totalOutflows)} />
      <SummaryItem label="Avg. Net" value={average(totalNet)} colorize />
      <SummaryItem label="Total Inflows" value={totalInflows} />
      <SummaryItem label="Total Outflows" value={totalOutflows} />
      <SummaryItem label="Total Net" value={totalNet} colorize />
    </div>
  );
};
