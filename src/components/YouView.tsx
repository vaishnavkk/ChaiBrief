import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bookmark,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Moon,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  User,
  Vibrate,
} from 'lucide-react';
import type { FeedItem, TopicTag, UserState } from '../types/content';
import { getTasteSummary } from '../utils/aiEngine';
import { hapticTap } from '../utils/haptics';
import { STAGE_DAYS } from '../utils/storage';
import { FeedCard } from './FeedCard';

type YouTab = 'saved' | 'review' | 'settings';

const TAB_INDEX: Record<YouTab, number> = {
  saved: 0,
  review: 1,
  settings: 2,
};

interface YouViewProps {
  deck: FeedItem[];
  state: UserState;
  boostedCardIds: string[];
  tasteRevision?: number;
  onAnswer: (item: FeedItem, optionIndex: number) => void;
  onToggleBookmark: (id: string) => void;
  onMarkFuzzy: (id: string) => void;
  onAdvanceFuzzy: (id: string) => void;
  onBoostTopic: (topic: TopicTag, id: string) => void;
  onShareBrief?: (item: FeedItem) => void;
  onReadSource?: (item: FeedItem) => void;
  onToggleTheme: () => void;
  onToggleImages: () => void;
  onToggleHaptics: () => void;
  onSetNickname: (name: string) => void;
  onRefreshNews: () => Promise<void>;
  onResetTaste: () => void;
  onResetProgress: () => void;
}

export function YouView({
  deck,
  state,
  boostedCardIds,
  tasteRevision = 0,
  onAnswer,
  onToggleBookmark,
  onMarkFuzzy,
  onAdvanceFuzzy,
  onBoostTopic,
  onShareBrief,
  onReadSource,
  onToggleTheme,
  onToggleImages,
  onToggleHaptics,
  onSetNickname,
  onRefreshNews,
  onResetTaste,
  onResetProgress,
}: YouViewProps) {
  const [subTab, setSubTab] = useState<YouTab>('saved');
  const [draftName, setDraftName] = useState(state.nickname);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const tasteSummary = useMemo(() => {
    void subTab;
    void tasteRevision;
    return getTasteSummary();
  }, [subTab, tasteRevision]);

  useEffect(() => {
    setDraftName(state.nickname);
  }, [state.nickname]);

  const savedItems = deck.filter((item) => state.bookmarks.includes(item.id));
  const fuzzyItems = deck
    .filter((item) => Boolean(state.fuzzy[item.id]))
    .sort((a, b) => state.fuzzy[a.id].stage - state.fuzzy[b.id].stage);

  const initials = state.nickname
    ? state.nickname
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : '';

  const handleSaveName = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = draftName.replace(/\s+/g, ' ').trim();
    if (cleaned.length < 2 || cleaned.length > 18) return;
    hapticTap();
    onSetNickname(cleaned);
  };

  const handleManualRefresh = async () => {
    if (refreshing) return;
    hapticTap();
    setRefreshing(true);
    try {
      await onRefreshNews();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <section className="view-enter focus-column card-stack" aria-label="You — Saved, To Review, and Settings">
      <div className="feed-card profile-hero">
        <div className="profile-top">
          <span className="profile-avatar" aria-hidden="true">
            {initials || <User size={24} strokeWidth={2} />}
          </span>
          <div className="profile-meta">
            <h2 className="profile-name">{state.nickname || 'You'}</h2>
          </div>
        </div>

        <div className="profile-stats-row">
          <div className="profile-stat">
            <strong className="profile-stat-value tabular-nums">{savedItems.length}</strong>
            <span className="profile-stat-label">Saved</span>
          </div>
          <div className="profile-stat">
            <strong className="profile-stat-value tabular-nums">{fuzzyItems.length}</strong>
            <span className="profile-stat-label">To Review</span>
          </div>
          <div className="profile-stat">
            <strong className="profile-stat-value tabular-nums">{state.streak.current}d</strong>
            <span className="profile-stat-label">Streak</span>
          </div>
        </div>
      </div>

      <div className="segmented-control segmented-control--three" role="tablist" aria-label="Account sections">
        <span
          className="segment-thumb"
          aria-hidden="true"
          style={{ transform: `translateX(${TAB_INDEX[subTab] * 100}%)` }}
        />
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'saved'}
          className={`segment-btn${subTab === 'saved' ? ' segment-btn--active' : ''}`}
          onClick={() => {
            hapticTap();
            setSubTab('saved');
          }}
        >
          <span>Saved</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'review'}
          className={`segment-btn${subTab === 'review' ? ' segment-btn--active' : ''}`}
          onClick={() => {
            hapticTap();
            setSubTab('review');
          }}
        >
          <span>To Review</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'settings'}
          className={`segment-btn${subTab === 'settings' ? ' segment-btn--active' : ''}`}
          onClick={() => {
            hapticTap();
            setSubTab('settings');
          }}
        >
          <span>Settings</span>
        </button>
      </div>

      {subTab === 'saved' && (
        <div key="saved" className="card-stack panel-enter">
          {savedItems.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">
                <Bookmark size={22} strokeWidth={2} />
              </span>
              <h3 className="empty-title">Your reading shelf is open</h3>
              <p className="empty-copy">
                Tap Save on any brief or quiz card in the Feed to keep it here for quick reading.
              </p>
            </div>
          ) : (
            savedItems.map((item) => (
              <FeedCard
                key={item.id}
                item={item}
                showImages={state.showImages}
                selectedOption={state.answered[item.id]}
                isBookmarked={true}
                isFuzzy={Boolean(state.fuzzy[item.id])}
                isBoosted={boostedCardIds.includes(item.id)}
                onAnswer={onAnswer}
                onToggleBookmark={onToggleBookmark}
                onMarkFuzzy={onMarkFuzzy}
                onBoostTopic={onBoostTopic}
                onShareBrief={onShareBrief}
                onReadSource={onReadSource}
              />
            ))
          )}
        </div>
      )}

      {subTab === 'review' && (
        <div key="review" className="card-stack panel-enter">
          {fuzzyItems.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">
                <RotateCcw size={22} strokeWidth={2} />
              </span>
              <h3 className="empty-title">All caught up</h3>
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
                      onClick={() => {
                        hapticTap();
                        onAdvanceFuzzy(item.id);
                      }}
                    >
                      <CheckCircle2 size={14} strokeWidth={2.2} />
                      <span>{buttonLabel}</span>
                    </button>
                  </div>
                  <FeedCard
                    item={item}
                    showImages={state.showImages}
                    selectedOption={state.answered[item.id]}
                    isBookmarked={state.bookmarks.includes(item.id)}
                    isFuzzy={true}
                    isBoosted={boostedCardIds.includes(item.id)}
                    onAnswer={onAnswer}
                    onToggleBookmark={onToggleBookmark}
                    onMarkFuzzy={onMarkFuzzy}
                    onBoostTopic={onBoostTopic}
                    onShareBrief={onShareBrief}
                onReadSource={onReadSource}
                  />
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'settings' && (
        <div key="settings" className="feed-card settings-group panel-enter">
          <div className="settings-row">
            <span className="settings-row-label">
              {state.theme === 'dark' ? <Moon size={16} strokeWidth={2.1} /> : <Sun size={16} strokeWidth={2.1} />}
              <span>Theme</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={state.theme === 'dark'}
              aria-label="Toggle dark theme"
              className={`glass-switch${state.theme === 'dark' ? ' glass-switch--on' : ''}`}
              onClick={() => {
                hapticTap();
                onToggleTheme();
              }}
            >
              <span className="glass-switch-thumb" />
            </button>
          </div>

          <div className="settings-row">
            <span className="settings-row-label">
              <ImageIcon size={16} strokeWidth={2.1} />
              <span>Card images</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={state.showImages}
              aria-label="Toggle card images"
              className={`glass-switch${state.showImages ? ' glass-switch--on' : ''}`}
              onClick={() => {
                hapticTap();
                onToggleImages();
              }}
            >
              <span className="glass-switch-thumb" />
            </button>
          </div>

          <div className="settings-row">
            <span className="settings-row-label">
              <Vibrate size={16} strokeWidth={2.1} />
              <span>Haptics</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={state.hapticsEnabled}
              aria-label="Toggle haptics"
              className={`glass-switch${state.hapticsEnabled ? ' glass-switch--on' : ''}`}
              onClick={() => {
                onToggleHaptics();
              }}
            >
              <span className="glass-switch-thumb" />
            </button>
          </div>

          <form className="settings-stack" onSubmit={handleSaveName}>
            <span className="settings-row-label">
              <User size={16} strokeWidth={2.1} />
              <span>Nickname</span>
            </span>
            <div className="join-board-form">
              <input
                type="text"
                className="nickname-input"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Nickname"
                maxLength={18}
                aria-label="Leaderboard nickname"
                autoComplete="nickname"
              />
              <button
                type="submit"
                className="btn-primary btn-compact"
                disabled={draftName.replace(/\s+/g, ' ').trim().length < 2}
              >
                <Check size={14} strokeWidth={2.4} />
                <span>Save</span>
              </button>
            </div>
          </form>

          <div className="settings-row">
            <span className="settings-row-label">
              <RefreshCw size={16} strokeWidth={2.1} />
              <span>Refresh</span>
            </span>
            <button
              type="button"
              className="btn-secondary btn-compact"
              onClick={() => void handleManualRefresh()}
              disabled={refreshing}
            >
              <RefreshCw size={14} strokeWidth={2.2} className={refreshing ? 'spin-icon' : undefined} />
              <span>{refreshing ? 'Updating…' : 'Update'}</span>
            </button>
          </div>

          <div className="settings-stack" aria-label="Feed Taste">
            <div className="feed-taste-head">
              <span className="settings-row-label">
                <Sparkles size={16} strokeWidth={2.1} />
                <span>Feed Taste</span>
              </span>
              <button
                type="button"
                className="btn-secondary btn-compact"
                onClick={() => {
                  hapticTap();
                  onResetTaste();
                }}
              >
                Reset
              </button>
            </div>
            {tasteSummary.totalSignals < 3 ? (
              <p className="feed-taste-empty">Learning as you scroll</p>
            ) : (
              <div className="feed-taste-list">
                {tasteSummary.topTopics.map((entry) => (
                  <div key={entry.topic} className="feed-taste-item">
                    <div className="feed-taste-meta">
                      <span>{entry.topic}</span>
                      <span className="feed-taste-pct">{entry.percent}%</span>
                    </div>
                    <div className="feed-taste-track" aria-hidden="true">
                      <div
                        className="feed-taste-fill"
                        style={{ transform: `scaleX(${Math.max(0.04, entry.percent / 100)})` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="settings-row">
            <span className="settings-row-label">
              <Trash2 size={16} strokeWidth={2.1} />
              <span>Reset</span>
            </span>
            {confirmReset ? (
              <div className="card-source-actions">
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => {
                    hapticTap();
                    setConfirmReset(false);
                    onResetProgress();
                  }}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-compact"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="danger-btn"
                onClick={() => {
                  hapticTap();
                  setConfirmReset(true);
                }}
              >
                Reset
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
