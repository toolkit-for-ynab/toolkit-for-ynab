import {
  ReportContextType,
  withReportContext,
} from 'toolkit/extension/features/toolkit-reports/common/components/report-context';
import { CalendarComponent } from './component';

function mapReportContextToProps(context: ReportContextType) {
  return {
    filteredTransactions: context.filteredTransactions,
    filters: context.filters,
  };
}

export const Calendar = withReportContext(mapReportContextToProps)(CalendarComponent);
