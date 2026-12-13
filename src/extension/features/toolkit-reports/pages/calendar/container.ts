import {
  ReportContextType,
  withReportContext,
} from 'toolkit/extension/features/toolkit-reports/common/components/report-context';
import { CalendarComponent } from './Calendar';

const mapReportContextToProps = (context: ReportContextType) => {
  return {
    filters: context.filters,
    allReportableTransactions: context.allReportableTransactions,
    allScheduledTransactions: context.allScheduledTransactions,
  };
};

export const Calendar = withReportContext(mapReportContextToProps)(CalendarComponent);
