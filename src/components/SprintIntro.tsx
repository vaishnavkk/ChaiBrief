import { Play, RotateCcw } from 'lucide-react';
import type { DailyResult, StreakState } from '../types/content';
import { QUIZ_INTRO_IMAGE } from '../utils/cardImage';
import { formatDuration, formatShortDate } from '../utils/dailySeed';

interface SprintIntroProps {
  todayKey: string;
  totalQuestions: number;
  showImages?: boolean;
  officialToday?: DailyResult;
  streak: StreakState;
  onStart: () => void;
}

export function SprintIntro({
  todayKey,
  totalQuestions,
  showImages = true,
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
    <section className="view-enter sprint-shell" aria-label="Arena intro">
      <div className="feed-card sprint-intro-card">
        {showImages && (
          <div className="card-media card-media--quiz">
            <img
              src={QUIZ_INTRO_IMAGE}
              alt=""
              loading="eager"
              className="card-media-img"
            />
          </div>
        )}

        <div className="card-meta-row">
          <span className="pill-tag pill-tag--topic">{dateLabel}</span>
          <span className="card-date tabular-nums">
            {totalQuestions} Qs{streak.current > 0 ? ` · ${streak.current}d streak` : ''}
          </span>
        </div>

        <h2 className="sprint-intro-title">
          {officialToday ? 'Sprint complete' : "Today's Sprint"}
        </h2>

        {officialToday && (
          <div className="official-score-box">
            <div>
              <strong className="official-score-value tabular-nums">
                {officialToday.score} / {officialToday.total}
              </strong>
            </div>
            <div className="official-score-meta tabular-nums">
              <span>{officialAccuracy}%</span>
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
          <span>{officialToday ? 'Practice Again' : 'Start'}</span>
        </button>
      </div>
    </section>
  );
}
