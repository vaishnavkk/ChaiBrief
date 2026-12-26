import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { FeedItem, TopicTag, UserState } from '../types/content';
import { formatSyncStamp } from '../utils/newsLoader';
import { FeedCard } from './FeedCard';
import { FilterBar, type FilterOption } from './FilterBar';

const QUIZ_TOPIC_ORDER: TopicTag[] = ['Defence', 'Static GK', 'Reasoning', 'English', 'News'];

function interleaveFeed(deck: FeedItem[], weights: Record<TopicTag, number>): FeedItem[] {
  const briefs = deck
    .map((card, index) => ({ card, index, weight: weights[card.topic] ?? 0 }))
    .filter((entry) => entry.card.kind === 'brief')
    .sort((a, b) => (b.weight !== a.weight ? b.weight - a.weight : a.index - b.index))
    .map((entry) => entry.card);

  // Round-robin quizzes across topics (prioritizing higher boosted weights) for varied scroll rhythm.
  const orderedTopics = [...QUIZ_TOPIC_ORDER].sort(
    (a, b) => (weights[b] ?? 0) - (weights[a] ?? 0),
  );
  const buckets = orderedTopics
    .map((topic) => deck.filter((card) => card.kind === 'quiz' && card.topic === topic))
    .filter((bucket) => bucket.length > 0);

  const quizzes: FeedItem[] = [];
  const maxBucket = Math.max(0, ...buckets.map((bucket) => bucket.length));
  for (let i = 0; i < maxBucket; i += 1) {
    for (const bucket of buckets) {
      if (bucket[i]) quizzes.push(bucket[i]);
    }
  }

  // Natural 2 news -> 1 quiz rhythm.
  const merged: FeedItem[] = [];
  let bi = 0;
  let qi = 0;
  while (bi < briefs.length || qi < quizzes.length) {
    for (let k = 0; k < 2 && bi < briefs.length; k += 1) {
      merged.push(briefs[bi]);
      bi += 1;
    }
    if (qi < quizzes.length) {
      merged.push(quizzes[qi]);
      qi += 1;
    }
  }

  return merged;
}

interface FeedViewProps {
  deck: FeedItem[];
  state: UserState;
  boostedCardIds: string[];
  newsUpdatedAt?: string | null;
  onAnswer: (item: FeedItem, optionIndex: number) => void;
  onToggleBookmark: (id: string) => void;
  onMarkFuzzy: (id: string) => void;
  onBoostTopic: (topic: TopicTag, id: string) => void;
  onShareBrief?: (item: FeedItem) => void;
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
  onShareBrief,
}: FeedViewProps) {
  const [filter, setFilter] = useState<FilterOption>('All');
  // Snapshot topic weights at session mount so tapping "More like this" won't jump cards mid-scroll.
  const [initialWeights] = useState<Record<TopicTag, number>>(() => ({ ...state.topicWeights }));

  const items = useMemo(() => {
    if (filter !== 'All') {
      return deck.filter((card) => card.topic === filter);
    }
    return interleaveFeed(deck, initialWeights);
  }, [deck, filter, initialWeights]);

  return (
    <section className="view-enter" aria-label="Study feed">
      <FilterBar selected={filter} onSelect={setFilter} />

      <div className="feed-intro">
        <p className="feed-intro-text">
          {filter === 'All' ? 'Your warm morning mix of news & quick checks' : `${filter} essentials`}
        </p>
        <span className="feed-count tabular-nums">{items.length} cards</span>
      </div>

      {newsUpdatedAt && (
        <p className="sync-stamp">
          <RefreshCw size={12} strokeWidth={2} aria-hidden="true" />
          <span>{formatSyncStamp(newsUpdatedAt)}</span>
        </p>
      )}

      <div key={filter} className="card-stack card-stack--stagger">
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
            onShareBrief={onShareBrief}
          />
        ))}
      </div>
    </section>
  );
}
