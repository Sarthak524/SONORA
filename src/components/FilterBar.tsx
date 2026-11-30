import {
  EventSource,
  PriorityLevel,
  SOUND_CATEGORIES,
  SoundCategory,
} from '../types/sonora';

import { MemoryDateFilter } from '../services/environmentalMemoryService';

export type PriorityFilter = 'all' | PriorityLevel;
export type CategoryFilter = 'all' | SoundCategory;
export type DateFilter = MemoryDateFilter;
export type SourceFilter = 'all' | EventSource;

interface FilterBarProps {
  priority: PriorityFilter;
  onPriorityChange: (value: PriorityFilter) => void;
  source?: SourceFilter;
  onSourceChange?: (value: SourceFilter) => void;
  category?: CategoryFilter;
  onCategoryChange?: (value: CategoryFilter) => void;
  dateRange?: DateFilter;
  onDateRangeChange?: (value: DateFilter) => void;
  onResetFilters?: () => void;
  hasActiveFilters?: boolean;
}

const PRIORITY_OPTIONS: { value: PriorityFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const SOURCE_OPTIONS: { value: SourceFilter; label: string }[] = [
  { value: 'all', label: 'All Sources' },
  { value: 'microphone', label: 'Real Microphone' },
  { value: 'demo', label: 'Demo Events' },
];

const DATE_OPTIONS: { value: DateFilter; label: string }[] = [
  { value: 'last30m', label: 'Last 30 Min' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7days', label: 'Last 7 Days' },
  { value: 'all', label: 'All Time' },
  { value: 'custom', label: 'Date / Time' },
];

export function FilterBar({
  priority,
  onPriorityChange,
  source,
  onSourceChange,
  category,
  onCategoryChange,
  dateRange,
  onDateRangeChange,
  onResetFilters,
  hasActiveFilters = false,
}: FilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {/* Source Segmented Filter */}
      {source !== undefined && onSourceChange && (
        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg border"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
          }}
          role="group"
          aria-label="Filter by event source"
        >
          {SOURCE_OPTIONS.map((opt) => {
            const isActive = source === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSourceChange(opt.value)}
                aria-pressed={isActive}
                className="px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                style={{
                  backgroundColor: isActive
                    ? 'var(--accent-secondary)'
                    : 'transparent',
                  color: isActive
                    ? 'var(--accent-primary-fg)'
                    : 'var(--text-secondary)',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Priority Segmented Filter */}
      <div
        className="inline-flex items-center gap-1 p-1 rounded-lg border"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border-subtle)',
        }}
        role="group"
        aria-label="Filter by priority"
      >
        {PRIORITY_OPTIONS.map((opt) => {
          const isActive = priority === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onPriorityChange(opt.value)}
              aria-pressed={isActive}
              className="px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              style={{
                backgroundColor: isActive
                  ? 'var(--accent-primary)'
                  : 'transparent',
                color: isActive
                  ? 'var(--accent-primary-fg)'
                  : 'var(--text-secondary)',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Category Select */}
      {category !== undefined && onCategoryChange && (
        <div className="shrink-0">
          <label htmlFor="sonora-category-filter" className="sr-only">
            Filter by sound category
          </label>
          <select
            id="sonora-category-filter"
            value={category}
            onChange={(e) => onCategoryChange(e.target.value as CategoryFilter)}
            className="px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="all">All Categories</option>
            {SOUND_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Date Range Segmented Filter */}
      {dateRange !== undefined && onDateRangeChange && (
        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg border"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
          }}
          role="group"
          aria-label="Filter by date range"
        >
          {DATE_OPTIONS.map((opt) => {
            const isActive = dateRange === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onDateRangeChange(opt.value)}
                aria-pressed={isActive}
                className="px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                style={{
                  backgroundColor: isActive
                    ? 'var(--bg-elevated)'
                    : 'transparent',
                  color: isActive
                    ? 'var(--text-primary)'
                    : 'var(--text-secondary)',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {hasActiveFilters && onResetFilters && (
        <button
          type="button"
          onClick={onResetFilters}
          className="px-3 py-2 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          Reset Filters
        </button>
      )}
    </div>
  );
}
