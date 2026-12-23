import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { FeedItem, TopicTag, UserState } from '../types/content';
import { formatSyncStamp } from '../utils/newsLoader';
import { FeedCard } from './FeedCard';
import { FilterBar, type FilterOption } from './FilterBar';

interface FeedViewProps {
  deck: FeedItem[];
  state: UserState;
  boostedCardIds: string[];
  newsUpdatedAt?: string | null;
  onAnswer: (item: FeedItem, optionIndex: number) => void;
  onToggleBookmark: (id: string) => void;
  onMarkFuzzy: (id: string) => void;
  onBoostTopic: (topic: TopicTag, id: string) => void;
}

export function FeedView({
  deck,
  state,
  boostedCardIds,
  newsUpdatedAt,
  onAnswer,
  onToggleBookmark,
  onMarkFuzzy,
  onBoostTopic,
}: FeedViewProps) {
  const [filter, setFilter] = useState<FilterOption>('All');
  // Snapshot topic weights at session mount so tapping "More like this" won't jump cards mid-scroll.
  const [initialWeights] = useState<Record<TopicTag, number>>(() => ({ ...state.topicWeights }));

  const items = useMemo(() => {
    if (filter !== 'All') {
      return deck.filter((card) => card.topic === filter);
    }
    return deck
      .map((card, index) => ({ card, index, weight: initialWeights[card.topic] ?? 0 }))
      .sort((a, b) => {
        if (b.weight !== a.weight) return b.weight - a.weight;
        return a.index - b.index;
      })
      .map((entry) => entry.card);
  }, [deck, filter, initialWeights]);

  return (
    <section className="view-enter" aria-label="Study feed">
      <FilterBar selected={filter} onSelect={setFilter} />

      <div className="feed-intro">
        <p className="feed-intro-text">
          {filter === 'All' ? 'Warm morning mix for SSC, RRB & AFCAT' : `${filter} essentials`}
        </p>
        <span className="feed-count tabular-nums">{items.length} cards</span>
      </div>

      {newsUpdatedAt && (
        <p className="sync-stamp">
          <RefreshCw size={12} strokeWidth={2} aria-hidden="true" />
          <span>{formatSyncStamp(newsUpdatedAt)}</span>
        </p>
      )}

      <div className="card-stack">
        {items.map((item) => (
          <FeedCard
            key={item.id}
            item={item}
            selectedOption={state.answered[item.id]}
            isBookmarked={state.bookmarks.includes(item.id)}
            isFuzzy={Boolean(state.fuzzy[item.id])}
            isBoosted={boostedCardIds.includes(item.id)}
            onAnswer={onAnswer}
            onToggleBookmark={onToggleBookmark}
            onMarkFuzzy={onMarkFuzzy}
            onBoostTopic={onBoostTopic}
          />
        ))}
      </div>
    </section>
  );
}
