import { ArrowLeft, Award, CheckCircle2, Flame, RotateCcw } from 'lucide-react';
import type { DailyResult, FeedItem, StreakState } from '../types/content';
import { formatDuration } from '../utils/dailySeed';

interface SprintSummaryProps {
  result: DailyResult;
  sprintDeck: FeedItem[];
  streak: StreakState;
  isPracticeRun: boolean;
  onPracticeAgain: () => void;
  onBackToFeed: () => void;
}

export function SprintSummary({
  result,
  sprintDeck,
  streak,
  isPracticeRun,
  onPracticeAgain,
  onBackToFeed,
}: SprintSummaryProps) {
  const accuracy = result.total > 0 ? Math.round((result.score / result.total) * 100) : 0;
  const missedItems = sprintDeck.filter((item) => result.missedIds.includes(item.id));

  return (
    <section className="view-enter sprint-shell" aria-label="Daily sprint summary">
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

        {missedItems.length > 0 ? (
          <div className="missed-section">
            <p className="missed-heading">
              Added to <strong>Revise → Fuzzy</strong> ({missedItems.length})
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
