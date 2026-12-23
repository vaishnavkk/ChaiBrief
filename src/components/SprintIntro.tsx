import { Award, Flame, Play, RotateCcw } from 'lucide-react';
import type { DailyResult, StreakState } from '../types/content';
import { formatDuration, formatShortDate } from '../utils/dailySeed';

interface SprintIntroProps {
  todayKey: string;
  totalQuestions: number;
  officialToday?: DailyResult;
  streak: StreakState;
  onStart: () => void;
}

export function SprintIntro({
  todayKey,
  totalQuestions,
  officialToday,
  streak,
  onStart,
}: SprintIntroProps) {
  const dateLabel = formatShortDate(todayKey);
  const officialAccuracy =
    officialToday && officialToday.total > 0
      ? Math.round((officialToday.score / officialToday.total) * 100)
      : 0;

  return (
    <section className="view-enter sprint-shell" aria-label="Daily 10 sprint intro">
      <div className="feed-card sprint-intro-card">
        <div className="card-meta-row">
          <span className="pill-tag pill-tag--topic">Daily 10 · {dateLabel}</span>
          <span className="card-date">{totalQuestions} questions</span>
        </div>

        <h2 className="sprint-intro-title">
          {officialToday ? 'Today’s sprint is done' : 'Your calm commute drill'}
        </h2>
        <p className="card-body">
          {officialToday
            ? 'Official score saved for today. Run a warm-up anytime — practice tries won’t overwrite your record.'
            : 'Same 10 questions for every aspirant today. Answer at your pace; any missed cards go straight to Revise → Fuzzy.'}
        </p>

        <div className="sprint-streak-row">
          <div className="streak-chip">
            <Flame size={16} strokeWidth={2.2} aria-hidden="true" />
            <span className="tabular-nums">
              <strong>{streak.current}</strong> day streak
            </span>
          </div>
          <div className="streak-chip">
            <Award size={16} strokeWidth={2.2} aria-hidden="true" />
            <span className="tabular-nums">
              Best <strong>{streak.best}</strong>
            </span>
          </div>
        </div>

        {officialToday && (
          <div className="official-score-box">
            <div>
              <span className="sprint-metric-label">Today’s official score</span>
              <strong className="official-score-value tabular-nums">
                {officialToday.score} / {officialToday.total}
              </strong>
            </div>
            <div className="official-score-meta tabular-nums">
              <span>{officialAccuracy}% accuracy</span>
              <span>{formatDuration(officialToday.durationSec)}</span>
            </div>
          </div>
        )}

        <button
          type="button"
          className={officialToday ? 'btn-secondary btn-full' : 'btn-primary btn-full'}
          onClick={onStart}
          disabled={totalQuestions === 0}
        >
          {officialToday ? <RotateCcw size={16} strokeWidth={2.2} /> : <Play size={16} strokeWidth={2.2} />}
          <span>{officialToday ? 'Practice Again' : 'Start Today’s 10'}</span>
        </button>
      </div>
    </section>
  );
}
