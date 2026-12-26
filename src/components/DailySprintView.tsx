import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Clock, X } from 'lucide-react';
import type { DailyResult, FeedItem, StreakState } from '../types/content';
import { formatDuration, getDailySprintDeck } from '../utils/dailySeed';
import { hapticSoftError, hapticSuccess } from '../utils/haptics';
import { submitDailyScore } from '../utils/leaderboardApi';
import { getTodayKey } from '../utils/storage';
import { LeaderboardPanel } from './LeaderboardPanel';
import { SprintIntro } from './SprintIntro';
import { SprintSummary } from './SprintSummary';

type SprintPhase = 'intro' | 'active' | 'summary';
type DailyTab = 'sprint' | 'board';
const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;

interface DailySprintViewProps {
  deck: FeedItem[];
  dailyHistory: Record<string, DailyResult>;
  streak: StreakState;
  playerId: string;
  nickname: string;
  submittedDates: string[];
  onCompleteSprint: (result: DailyResult) => void;
  onSetNickname: (name: string) => void;
  onMarkDateSubmitted: (dateKey: string) => void;
  onBackToFeed: () => void;
}

export function DailySprintView({
  deck,
  dailyHistory,
  streak,
  playerId,
  nickname,
  submittedDates,
  onCompleteSprint,
  onSetNickname,
  onMarkDateSubmitted,
  onBackToFeed,
}: DailySprintViewProps) {
  const todayKey = getTodayKey();
  const sprintDeck = useMemo(() => getDailySprintDeck(deck, todayKey, 10), [deck, todayKey]);
  const officialToday = dailyHistory[todayKey];

  const [dailyTab, setDailyTab] = useState<DailyTab>('sprint');
  const [phase, setPhase] = useState<SprintPhase>('intro');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [lastResult, setLastResult] = useState<DailyResult | null>(null);
  const [isPracticeRun, setIsPracticeRun] = useState(false);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (phase !== 'active' || dailyTab !== 'sprint') return undefined;
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [phase, dailyTab]);

  const startSprint = () => {
    setIsPracticeRun(Boolean(officialToday));
    setCurrentIndex(0);
    setSelectedOption(null);
    setAnswers({});
    setElapsedSec(0);
    startedAtRef.current = Date.now();
    setPhase('active');
    setDailyTab('sprint');
  };

  const currentItem = sprintDeck[currentIndex];
  const total = sprintDeck.length;
  const isLast = currentIndex === total - 1;
  const isLocked = selectedOption !== null;

  const handleSelectOption = (optionIndex: number) => {
    if (isLocked || !currentItem) return;
    if (optionIndex === currentItem.answerIndex) hapticSuccess();
    else hapticSoftError();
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

    hapticSuccess();
    const result: DailyResult = { date: todayKey, score, total, durationSec, missedIds };
    onCompleteSprint(result);
    setLastResult(result);
    setPhase('summary');
  };

  const handlePostScore = async (chosenName: string) => {
    if (!lastResult) return { ok: false, error: 'No completed sprint to post.' };
    const res = await submitDailyScore({
      dateKey: lastResult.date,
      playerId,
      nickname: chosenName,
      score: lastResult.score,
      total: lastResult.total,
      durationSec: lastResult.durationSec,
      streak: streak.current > 0 ? streak.current : 1,
    });
    if (res.ok) {
      onSetNickname(chosenName);
      onMarkDateSubmitted(lastResult.date);
    }
    return res;
  };

  const progressRatio = total > 0 ? (currentIndex + (isLocked ? 1 : 0)) / total : 0;

  return (
    <section className="view-enter sprint-shell" aria-label="Daily 10 and leaderboard">
      <div className="segmented-control daily-top-switcher" role="tablist" aria-label="Daily sections">
        <span
          className="segment-thumb"
          aria-hidden="true"
          style={{ transform: `translateX(${dailyTab === 'board' ? '100%' : '0%'})` }}
        />
        <button
          type="button"
          role="tab"
          aria-selected={dailyTab === 'sprint'}
          className={`segment-btn${dailyTab === 'sprint' ? ' segment-btn--active' : ''}`}
          onClick={() => setDailyTab('sprint')}
        >
          <span>Today’s Sprint</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={dailyTab === 'board'}
          className={`segment-btn${dailyTab === 'board' ? ' segment-btn--active' : ''}`}
          onClick={() => setDailyTab('board')}
        >
          <span>Leaderboard</span>
        </button>
      </div>

      {dailyTab === 'board' ? (
        <LeaderboardPanel playerId={playerId} todayKey={todayKey} />
      ) : phase === 'summary' && lastResult ? (
        <SprintSummary
          result={lastResult}
          sprintDeck={sprintDeck}
          streak={streak}
          isPracticeRun={isPracticeRun}
          nickname={nickname}
          isAlreadySubmitted={submittedDates.includes(lastResult.date)}
          onSubmitScore={handlePostScore}
          onViewBoard={() => setDailyTab('board')}
          onPracticeAgain={startSprint}
          onBackToFeed={onBackToFeed}
        />
      ) : phase === 'intro' ? (
        <SprintIntro
          todayKey={todayKey}
          totalQuestions={total}
          officialToday={officialToday}
          streak={streak}
          onStart={startSprint}
        />
      ) : (
        <div className="sprint-shell panel-enter">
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
        </div>
      )}
    </section>
  );
}
