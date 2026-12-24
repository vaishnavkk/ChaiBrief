import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Clock, X } from 'lucide-react';
import type { DailyResult, FeedItem, StreakState } from '../types/content';
import { formatDuration, getDailySprintDeck } from '../utils/dailySeed';
import { getTodayKey } from '../utils/storage';
import { SprintIntro } from './SprintIntro';
import { SprintSummary } from './SprintSummary';

type SprintPhase = 'intro' | 'active' | 'summary';
const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;

interface DailySprintViewProps {
  deck: FeedItem[];
  dailyHistory: Record<string, DailyResult>;
  streak: StreakState;
  onCompleteSprint: (result: DailyResult) => void;
  onBackToFeed: () => void;
}

export function DailySprintView({
  deck,
  dailyHistory,
  streak,
  onCompleteSprint,
  onBackToFeed,
}: DailySprintViewProps) {
  const todayKey = getTodayKey();
  const sprintDeck = useMemo(() => getDailySprintDeck(deck, todayKey, 10), [deck, todayKey]);
  const officialToday = dailyHistory[todayKey];

  const [phase, setPhase] = useState<SprintPhase>('intro');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [lastResult, setLastResult] = useState<DailyResult | null>(null);
  const [isPracticeRun, setIsPracticeRun] = useState(false);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (phase !== 'active') return undefined;
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [phase]);

  const startSprint = () => {
    setIsPracticeRun(Boolean(officialToday));
    setCurrentIndex(0);
    setSelectedOption(null);
    setAnswers({});
    setElapsedSec(0);
    startedAtRef.current = Date.now();
    setPhase('active');
  };

  const currentItem = sprintDeck[currentIndex];
  const total = sprintDeck.length;
  const isLast = currentIndex === total - 1;
  const isLocked = selectedOption !== null;

  const handleSelectOption = (optionIndex: number) => {
    if (isLocked || !currentItem) return;
    setSelectedOption(optionIndex);
    setAnswers((prev) => ({ ...prev, [currentItem.id]: optionIndex }));
  };

  const handleNext = () => {
    if (!isLocked) return;
    if (!isLast) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
      return;
    }

    const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    let score = 0;
    const missedIds: string[] = [];

    for (const item of sprintDeck) {
      const picked = answers[item.id];
      if (picked === item.answerIndex) score += 1;
      else missedIds.push(item.id);
    }

    const result: DailyResult = { date: todayKey, score, total, durationSec, missedIds };
    onCompleteSprint(result);
    setLastResult(result);
    setPhase('summary');
  };

  if (phase === 'summary' && lastResult) {
    return (
      <SprintSummary
        result={lastResult}
        sprintDeck={sprintDeck}
        streak={streak}
        isPracticeRun={isPracticeRun}
        onPracticeAgain={startSprint}
        onBackToFeed={onBackToFeed}
      />
    );
  }

  if (phase === 'intro') {
    return (
      <SprintIntro
        todayKey={todayKey}
        totalQuestions={total}
        officialToday={officialToday}
        streak={streak}
        onStart={startSprint}
      />
    );
  }

  const progressRatio = total > 0 ? (currentIndex + (isLocked ? 1 : 0)) / total : 0;

  return (
    <section className="view-enter sprint-shell" aria-label="Active daily sprint">
      <div className="sprint-status-bar">
        <span className="sprint-step-label tabular-nums">
          {currentIndex + 1} / {total}
        </span>
        <span className="sprint-timer tabular-nums" aria-label="Elapsed time">
          <Clock size={14} strokeWidth={2} aria-hidden="true" />
          {formatDuration(elapsedSec)}
        </span>
      </div>

      <div
        className="sprint-progress-track"
        role="progressbar"
        aria-valuenow={currentIndex + 1}
        aria-valuemin={1}
        aria-valuemax={total}
      >
        <div className="sprint-progress-fill" style={{ transform: `scaleX(${progressRatio})` }} />
      </div>

      {currentItem && currentItem.options && (
        <article className="feed-card card-step-enter" key={currentItem.id}>
          <div className="card-meta-row">
            <div className="card-badges">
              <span className="pill-tag pill-tag--topic">{currentItem.topic}</span>
              <span className="pill-tag pill-tag--exam">{currentItem.exam}</span>
            </div>
            <span className="card-date">{isPracticeRun ? 'Practice' : 'Daily 10'}</span>
          </div>

          <h2 className="card-title">{currentItem.title}</h2>
          <p className="quiz-question">{currentItem.question}</p>

          <div className="quiz-options">
            {currentItem.options.map((opt, idx) => {
              const isCorrect = idx === currentItem.answerIndex;
              const isPicked = selectedOption === idx;
              let stateClass = '';
              if (isLocked) {
                if (isCorrect) stateClass = ' option-btn--correct';
                else if (isPicked) stateClass = ' option-btn--wrong';
                else stateClass = ' option-btn--muted';
              }

              return (
                <button
                  key={`${currentItem.id}-sopt-${idx}`}
                  type="button"
                  className={`option-btn${stateClass}`}
                  onClick={() => handleSelectOption(idx)}
                  disabled={isLocked}
                >
                  <span className="option-key">{OPTION_KEYS[idx]}</span>
                  <span className="option-label">{opt}</span>
                  {isLocked && isCorrect && (
                    <span className="option-status-icon" aria-label="Correct">
                      <Check size={16} strokeWidth={2.5} />
                    </span>
                  )}
                  {isLocked && isPicked && !isCorrect && (
                    <span className="option-status-icon" aria-label="Incorrect">
                      <X size={16} strokeWidth={2.5} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className={`accordion${isLocked ? ' accordion--open' : ''}`} aria-hidden={!isLocked}>
            <div className="accordion-inner">
              <div className="explanation-box">
                <span className="explanation-heading">
                  {selectedOption === currentItem.answerIndex ? 'Correct — takeaway' : 'Quick note'}
                </span>
                <p className="explanation-text">{currentItem.explanation}</p>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-primary btn-full sprint-next-btn"
            onClick={handleNext}
            disabled={!isLocked}
          >
            <span>{isLast ? 'Finish Sprint' : 'Next Question'}</span>
            <ArrowRight size={16} strokeWidth={2.2} />
          </button>
        </article>
      )}
    </section>
  );
}
