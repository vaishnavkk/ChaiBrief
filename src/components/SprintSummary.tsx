import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Award, CheckCircle2, Flame, RotateCcw, Send, Trophy } from 'lucide-react';
import type { DailyResult, FeedItem, StreakState } from '../types/content';
import { formatDuration } from '../utils/dailySeed';
import { hapticSuccess } from '../utils/haptics';
import { isLeaderboardConfigured } from '../utils/leaderboardApi';

interface SprintSummaryProps {
  result: DailyResult;
  sprintDeck: FeedItem[];
  streak: StreakState;
  isPracticeRun: boolean;
  nickname: string;
  isAlreadySubmitted: boolean;
  onSubmitScore: (nickname: string) => Promise<{ ok: boolean; error?: string }>;
  onViewBoard: () => void;
  onPracticeAgain: () => void;
  onBackToFeed: () => void;
}

export function SprintSummary({
  result,
  sprintDeck,
  streak,
  isPracticeRun,
  nickname,
  isAlreadySubmitted,
  onSubmitScore,
  onViewBoard,
  onPracticeAgain,
  onBackToFeed,
}: SprintSummaryProps) {
  const [draftName, setDraftName] = useState(nickname);
  const [isOffline, setIsOffline] = useState<boolean>(() => !navigator.onLine);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const configured = isLeaderboardConfigured();

  useEffect(() => {
    setDraftName(nickname);
  }, [nickname]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const accuracy = result.total > 0 ? Math.round((result.score / result.total) * 100) : 0;
  const missedItems = sprintDeck.filter((item) => result.missedIds.includes(item.id));
  const cleanedName = draftName.replace(/\s+/g, ' ').trim();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (cleanedName.length < 2 || cleanedName.length > 18) {
      setPostError('Enter a nickname between 2 and 18 characters.');
      return;
    }
    setPosting(true);
    setPostError(null);
    const res = await onSubmitScore(cleanedName);
    setPosting(false);
    if (res.ok) hapticSuccess();
    else setPostError(res.error || 'Could not post score. Please try again.');
  };

  return (
    <section className="panel-enter sprint-shell" aria-label="Daily sprint summary">
      <div className="feed-card sprint-summary-card">
        <div className="sprint-summary-head">
          <span className="pill-tag pill-tag--topic">
            {isPracticeRun ? 'Practice Complete' : 'Sprint Complete'}
          </span>
          <h2 className="sprint-hero-score tabular-nums">
            {result.score} / {result.total}
          </h2>
          <p className="empty-copy">
            {isPracticeRun
              ? 'Warm-up logged. Your official score for today remains untouched.'
              : accuracy >= 80
                ? 'Sharp commute session — strong recall across today’s mix.'
                : 'Steady progress. Missed items are queued for gentle revision.'}
          </p>
        </div>

        <div className="sprint-metrics-grid">
          <div className="sprint-metric">
            <span className="sprint-metric-label">Accuracy</span>
            <strong className="sprint-metric-value tabular-nums">{accuracy}%</strong>
          </div>
          <div className="sprint-metric">
            <span className="sprint-metric-label">Time</span>
            <strong className="sprint-metric-value tabular-nums">{formatDuration(result.durationSec)}</strong>
          </div>
          <div className="sprint-metric">
            <span className="sprint-metric-label">
              <Flame size={13} strokeWidth={2.2} aria-hidden="true" /> Streak
            </span>
            <strong className="sprint-metric-value tabular-nums">{streak.current}d</strong>
          </div>
          <div className="sprint-metric">
            <span className="sprint-metric-label">
              <Award size={13} strokeWidth={2.2} aria-hidden="true" /> Best
            </span>
            <strong className="sprint-metric-value tabular-nums">{streak.best}d</strong>
          </div>
        </div>

        {!isPracticeRun && (
          <div className="join-board-card">
            <div className="join-board-head">
              <Trophy size={15} strokeWidth={2.1} aria-hidden="true" />
              <span>Join Today’s Board</span>
            </div>

            {isAlreadySubmitted ? (
              <div className="posted-confirmation">
                <span className="posted-copy">
                  <CheckCircle2 size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>Posted as <strong>{nickname || cleanedName}</strong></span>
                </span>
                <button type="button" className="btn-secondary btn-compact" onClick={onViewBoard}>
                  View Board
                </button>
              </div>
            ) : !configured ? (
              <p className="join-board-note">
                Community leaderboard isn’t connected in this build yet — your score and streak are saved on this device.
              </p>
            ) : isOffline ? (
              <p className="join-board-note">
                You’re offline right now. Reconnect later to post today’s score.
              </p>
            ) : (
              <form className="join-board-form" onSubmit={(e) => void handleSubmit(e)}>
                <input
                  type="text"
                  className="nickname-input"
                  value={draftName}
                  onChange={(e) => {
                    setDraftName(e.target.value);
                    if (postError) setPostError(null);
                  }}
                  placeholder="Your nickname (2–18 chars)"
                  maxLength={18}
                  aria-label="Nickname for daily leaderboard"
                  autoComplete="nickname"
                />
                <button
                  type="submit"
                  className="btn-primary btn-compact"
                  disabled={posting || cleanedName.length < 2}
                >
                  <Send size={14} strokeWidth={2.2} />
                  <span>{posting ? 'Posting…' : 'Post Score'}</span>
                </button>
                {postError && <p className="join-board-error">{postError}</p>}
              </form>
            )}
          </div>
        )}

        {missedItems.length > 0 ? (
          <div className="missed-section">
            <p className="missed-heading">
              Added to <strong>Revise → To Review</strong> ({missedItems.length})
            </p>
            <ul className="missed-list">
              {missedItems.map((item) => {
                const correctText =
                  typeof item.answerIndex === 'number' && item.options
                    ? item.options[item.answerIndex]
                    : '';
                return (
                  <li key={item.id} className="missed-item">
                    <span className="missed-item-title">{item.title}</span>
                    <span className="missed-item-answer">Answer: {correctText}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className="perfect-banner">
            <CheckCircle2 size={18} strokeWidth={2.2} aria-hidden="true" />
            <span>Clean sweep — zero questions missed.</span>
          </div>
        )}

        <div className="sprint-actions">
          <button type="button" className="btn-primary" onClick={onPracticeAgain}>
            <RotateCcw size={16} strokeWidth={2.2} />
            <span>Practice Again</span>
          </button>
          <button type="button" className="btn-secondary" onClick={onBackToFeed}>
            <ArrowLeft size={16} strokeWidth={2} />
            <span>Back to Feed</span>
          </button>
        </div>
      </div>
    </section>
  );
}
