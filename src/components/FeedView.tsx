import { useEffect, useMemo, useRef, useState } from 'react';
import type { FeedItem, TopicTag, UserState } from '../types/content';
import { FeedCard } from './FeedCard';
import { FilterBar, type FilterOption } from './FilterBar';

const QUIZ_TOPIC_ORDER: TopicTag[] = ['Defence', 'Static GK', 'Reasoning', 'English', 'News'];

function interleaveFeed(deck: FeedItem[], weights: Record<TopicTag, number>): FeedItem[] {
  const briefs = deck
    .map((card, index) => ({ card, index, weight: weights[card.topic] ?? 0 }))
    .filter((entry) => entry.card.kind === 'brief')
    .sort((a, b) => (b.weight !== a.weight ? b.weight - a.weight : a.index - b.index))
    .map((entry) => entry.card);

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
  onAnswer,
  onToggleBookmark,
  onMarkFuzzy,
  onBoostTopic,
  onShareBrief,
}: FeedViewProps) {
  const [filter, setFilter] = useState<FilterOption>('All');
  const [initialWeights] = useState<Record<TopicTag, number>>(() => ({ ...state.topicWeights }));
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [filter]);

  const items = useMemo(() => {
    if (filter !== 'All') {
      return deck.filter((card) => card.topic === filter);
    }
    return interleaveFeed(deck, initialWeights);
  }, [deck, filter, initialWeights]);

  return (
    <section className="feed-snap-shell view-enter" aria-label="Study feed">
      <div className="floating-filter-bar">
        <FilterBar selected={filter} onSelect={setFilter} />
      </div>

      <div ref={scrollerRef} key={filter} className="feed-snap-scroller">
        {items.map((item) => (
          <div key={item.id} className="snap-page">
            <FeedCard
              item={item}
              variant="snap"
              showImages={state.showImages}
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
          </div>
        ))}
      </div>
    </section>
  );
}
