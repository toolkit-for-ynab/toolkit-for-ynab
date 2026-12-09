export type FeatureSetting = boolean | string;

interface FeatureSettingBaseConfig {
  name: FeatureName;
  section: 'general' | 'accounts' | 'budget' | 'reports' | 'advanced' | 'toolkitReports' | 'system';
  title: string;
  description: string;
  default: FeatureSetting;
  hidden?: boolean;
  /** Settings-only feature: `generateFeatureIndex` emits no import, so it needs no Feature class. */
  isSubFeature?: boolean;
}

interface FeatureSettingSelectOption {
  name: string;
  value: string;
}

interface FeatureSettingSelectConfig extends FeatureSettingBaseConfig {
  type: 'select';
  options: FeatureSettingSelectOption[];
}

interface FeatureSettingToggleConfig extends FeatureSettingBaseConfig {
  type: 'checkbox';
}

interface FeatureSettingColorConfig extends FeatureSettingBaseConfig {
  type: 'color';
}

interface FeatureSettingSystemConfig extends FeatureSettingBaseConfig {
  type: 'system';
}

export type FeatureSettingConfig =
  | FeatureSettingToggleConfig
  | FeatureSettingSelectConfig
  | FeatureSettingColorConfig
  | FeatureSettingSystemConfig;
