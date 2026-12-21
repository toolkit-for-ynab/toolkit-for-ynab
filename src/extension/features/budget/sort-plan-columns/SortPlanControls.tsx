import * as React from 'react';
import { SortColumn, SortConfig } from './sort';

const COLUMNS: { value: SortColumn; label: string }[] = [
  { value: 'none', label: 'Default order' },
  { value: 'name', label: 'Name' },
  { value: 'budgeted', label: 'Assigned' },
  { value: 'activity', label: 'Activity' },
  { value: 'available', label: 'Available' },
];

interface Props {
  initialConfig: SortConfig;
  onChange: (config: SortConfig) => void;
}

export function SortPlanControls({ initialConfig, onChange }: Props) {
  const [config, setConfig] = React.useState(initialConfig);

  const update = (patch: Partial<SortConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    onChange(next);
  };

  const isSorting = config.column !== 'none';

  return (
    <div id="tk-sort-plan-columns" className="tk-sort-plan">
      <select
        className="tk-sort-plan__select"
        title="Sort categories by column"
        value={config.column}
        onChange={(event) => update({ column: event.target.value as SortColumn })}
      >
        {COLUMNS.map(({ value, label }) => (
          <option key={value} value={value}>
            {value === 'none' ? label : `Sort: ${label}`}
          </option>
        ))}
      </select>

      {isSorting && (
        <>
          <button
            type="button"
            className="tk-sort-plan__button"
            title={config.direction === 'asc' ? 'Ascending' : 'Descending'}
            onClick={() => update({ direction: config.direction === 'asc' ? 'desc' : 'asc' })}
          >
            {config.direction === 'asc' ? '↑ Asc' : '↓ Desc'}
          </button>

          <div className="tk-sort-plan__segmented" role="group" aria-label="Sort mode">
            <button
              type="button"
              className={`tk-sort-plan__button ${config.mode === 'within' ? 'is-active' : ''}`}
              aria-pressed={config.mode === 'within'}
              title="Sort categories inside each category group"
              onClick={() => update({ mode: 'within' })}
            >
              Within groups
            </button>
            <button
              type="button"
              className={`tk-sort-plan__button ${config.mode === 'flatten' ? 'is-active' : ''}`}
              aria-pressed={config.mode === 'flatten'}
              title="Hide category groups and sort all categories together"
              onClick={() => update({ mode: 'flatten' })}
            >
              Flatten
            </button>
          </div>

          {config.mode === 'within' && (
            <label
              className="tk-sort-plan__checkbox"
              title="Also order the category groups by their totals (or names)"
            >
              <input
                type="checkbox"
                checked={config.sortGroups}
                onChange={(event) => update({ sortGroups: event.target.checked })}
              />
              Sort groups
            </label>
          )}
        </>
      )}
    </div>
  );
}
