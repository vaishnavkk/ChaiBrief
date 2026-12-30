import type { TopicTag } from '../types/content';
import { hapticTap } from '../utils/haptics';

export type FilterOption = 'All' | 'Trending' | TopicTag;

const FILTER_OPTIONS: FilterOption[] = [
  'All',
  'Trending',
  'News',
  'Defence',
  'Static GK',
  'Reasoning',
  'English',
];

interface FilterBarProps {
  selected: FilterOption;
  onSelect: (filter: FilterOption) => void;
}

export function FilterBar({ selected, onSelect }: FilterBarProps) {
  return (
    <div className="filter-bar-wrap">
      <div className="filter-bar" role="tablist" aria-label="Filter cards by topic">
        {FILTER_OPTIONS.map((option) => {
          const isActive = selected === option;
          return (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`filter-pill${isActive ? ' filter-pill--active' : ''}`}
              onClick={() => {
                hapticTap();
                onSelect(option);
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}
