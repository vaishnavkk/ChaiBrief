import { useState } from 'react';
import { Bookmark, CheckCircle2, RotateCcw } from 'lucide-react';
import type { FeedItem, TopicTag, UserState } from '../types/content';
import { STAGE_DAYS } from '../utils/storage';
import { FeedCard } from './FeedCard';

type ReviseTab = 'fuzzy' | 'saved';

interface ReviseViewProps {
  deck: FeedItem[];
  state: UserState;
  boostedCardIds: string[];
  onAnswer: (item: FeedItem, optionIndex: number) => void;
  onToggleBookmark: (id: string) => void;
  onMarkFuzzy: (id: string) => void;
  onAdvanceFuzzy: (id: string) => void;
  onBoostTopic: (topic: TopicTag, id: string) => void;
  onShareBrief?: (item: FeedItem) => void;
}

export function ReviseView({
  deck,
  state,
  boostedCardIds,
  onAnswer,
  onToggleBookmark,
  onMarkFuzzy,
  onAdvanceFuzzy,
  onBoostTopic,
  onShareBrief,
}: ReviseViewProps) {
  const [subTab, setSubTab] = useState<ReviseTab>('fuzzy');

  const fuzzyItems = deck
    .filter((item) => Boolean(state.fuzzy[item.id]))
    .sort((a, b) => state.fuzzy[a.id].stage - state.fuzzy[b.id].stage);

  const savedItems = deck.filter((item) => state.bookmarks.includes(item.id));

  return (
    <section className="view-enter" aria-label="Revision queue">
      <div className="revise-header">
        <h2 className="section-heading">Revise Queue</h2>
        <span className="section-caption tabular-nums">
          {subTab === 'fuzzy' ? `${fuzzyItems.length} to review` : `${savedItems.length} saved`}
        </span>
      </div>

      <div className="segmented-control" role="tablist" aria-label="Revision sections">
        <span
          className="segment-thumb"
          aria-hidden="true"
          style={{ transform: `translateX(${subTab === 'saved' ? '100%' : '0%'})` }}
        />
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'fuzzy'}
          className={`segment-btn${subTab === 'fuzzy' ? ' segment-btn--active' : ''}`}
          onClick={() => setSubTab('fuzzy')}
        >
          <span>To Review</span>
          <span className="segment-count">{fuzzyItems.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'saved'}
          className={`segment-btn${subTab === 'saved' ? ' segment-btn--active' : ''}`}
          onClick={() => setSubTab('saved')}
        >
          <span>Saved</span>
          <span className="segment-count">{savedItems.length}</span>
        </button>
      </div>

      {subTab === 'fuzzy' && (
        <div key="fuzzy" className="card-stack panel-enter">
          <p className="review-helper">Cards you marked to revisit or missed in quizzes</p>
          {fuzzyItems.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">
                <RotateCcw size={22} strokeWidth={2} />
              </span>
              <h3 className="empty-title">All caught up for now</h3>
              <p className="empty-copy">
                Cards you mark to review or miss in quizzes land here on a calm 1d, 3d, 7d rhythm.
              </p>
            </div>
          ) : (
            fuzzyItems.map((item) => {
              const entry = state.fuzzy[item.id];
              const intervalLabel = `${STAGE_DAYS[entry.stage]}d`;
              const buttonLabel = entry.stage === 2 ? 'Got it — Master' : 'Got it';

              return (
                <div key={item.id} className="card-stack">
                  <div className="fuzzy-meta-strip">
                    <span className="fuzzy-stage-label">
                      Next: <span className="stage-pill">{intervalLabel}</span>
                    </span>
                    <button
                      type="button"
                      className="got-it-btn"
                      onClick={() => onAdvanceFuzzy(item.id)}
                    >
                      <CheckCircle2 size={14} strokeWidth={2.2} />
                      <span>{buttonLabel}</span>
                    </button>
                  </div>
                  <FeedCard
                    item={item}
                    selectedOption={state.answered[item.id]}
                    isBookmarked={state.bookmarks.includes(item.id)}
                    isFuzzy={true}
                    isBoosted={boostedCardIds.includes(item.id)}
                    onAnswer={onAnswer}
                    onToggleBookmark={onToggleBookmark}
                    onMarkFuzzy={onMarkFuzzy}
                    onBoostTopic={onBoostTopic}
                    onShareBrief={onShareBrief}
                  />
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'saved' && (
        <div key="saved" className="card-stack panel-enter">
          {savedItems.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">
                <Bookmark size={22} strokeWidth={2} />
              </span>
              <h3 className="empty-title">Your reading shelf is open</h3>
              <p className="empty-copy">
                Tap Save on any brief or quiz card in the Feed to keep it handy for quick metro revision.
              </p>
            </div>
          ) : (
            savedItems.map((item) => (
              <FeedCard
                key={item.id}
                item={item}
                selectedOption={state.answered[item.id]}
                isBookmarked={true}
                isFuzzy={Boolean(state.fuzzy[item.id])}
                isBoosted={boostedCardIds.includes(item.id)}
                onAnswer={onAnswer}
                onToggleBookmark={onToggleBookmark}
                onMarkFuzzy={onMarkFuzzy}
                onBoostTopic={onBoostTopic}
                onShareBrief={onShareBrief}
              />
            ))
          )}
        </div>
      )}
    </section>
  );
}
