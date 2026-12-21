import {
  ReportContextType,
  withReportContext,
} from 'toolkit/extension/features/toolkit-reports/common/components/report-context';
import { CashFlowProjectionComponent } from './CashFlowProjection';

export const CashFlowProjection = withReportContext((ctx: ReportContextType) => ({
  allScheduledTransactions: ctx.allScheduledTransactions,
}))(CashFlowProjectionComponent);
