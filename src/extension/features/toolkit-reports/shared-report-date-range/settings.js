module.exports = {
  name: 'SharedReportDateRange',
  isSubFeature: true,
  section: 'toolkitReports',
  default: false,
  type: 'checkbox',
  title: 'Share Date Range Across Reports',
  description:
    'Use a single date range for every Toolkit report instead of each report remembering its own. Changing the range on one report changes it everywhere. Turning this back off restores the range each report was last using on its own.',
};
