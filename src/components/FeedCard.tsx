import { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ExternalLink,
  RotateCcw,
  Share2,
  ThumbsUp,
  TrendingUp,
  X,
} from 'lucide-react';
import type { FeedItem, TopicTag } from '../types/content';
import { getCardImage, getFallbackCardImage } from '../utils/cardImage';
import { hapticSoftError, hapticSuccess, hapticTap } from '../utils/haptics';
import { formatRelativeTime } from '../utils/time';

const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;

interface FeedCardProps {
  item: FeedItem;
  variant?: 'snap' | 'compact';
  showImages?: boolean;
  selectedOption?: number;
  isBookmarked: boolean;
  isFuzzy: boolean;
  isBoosted: boolean;
  onAnswer: (item: FeedItem, optionIndex: number) => void;
  onToggleBookmark: (id: string) => void;
  onMarkFuzzy: (id: string) => void;
  onBoostTopic: (topic: TopicTag, id: string) => void;
  onShareBrief?: (item: FeedItem) => void;
  onReadSource?: (item: FeedItem) => void;
}

export function FeedCard({
  item,
  variant = 'compact',
  showImages = true,
  selectedOption,
  isBookmarked,
  isFuzzy,
  isBoosted,
  onAnswer,
  onToggleBookmark,
  onMarkFuzzy,
  onBoostTopic,
  onShareBrief,
  onReadSource,
}: FeedCardProps) {
  const hasAnswered = typeof selectedOption === 'number';
  const hasQuiz = Array.isArray(item.options) && item.options.length === 4 && Boolean(item.question);
  const isSnap = variant === 'snap';
  const [imgSrc, setImgSrc] = useState(() => getCardImage(item));
  const [imgFailed, setImgFailed] = useState(false);
  const timeLabel = formatRelativeTime(item.publishedAt, item.date);

  useEffect(() => {
    setImgSrc(getCardImage(item));
    setImgFailed(false);
  }, [item]);

  return (
    <article
      className={[
        'feed-card',
        isSnap ? 'feed-card--snap' : '',
        hasQuiz ? 'feed-card--quiz' : 'feed-card--brief',
        !showImages ? 'feed-card--text-only' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-labelledby={`card-title-${item.id}`}
    >
      {showImages ? (
        <div className={`card-media${hasQuiz ? ' card-media--quiz' : ' card-media--hero'}${imgFailed ? ' card-media--fallback' : ''}`}>
          {!imgFailed && (
            <img
              src={imgSrc}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy={/^https?:\/\//i.test(imgSrc) ? 'no-referrer' : undefined}
              className="card-media-img"
              onError={() => {
                const fallback = getFallbackCardImage(item);
                if (imgSrc !== fallback) setImgSrc(fallback);
                else setImgFailed(true);
              }}
            />
          )}
          <div className="card-media-scrim" aria-hidden="true" />
          <div className="card-media-overlay">
            <div className="card-badges">
              <span className="pill-tag pill-tag--glass">{item.topic}</span>
              {item.trending && (
                <span className="pill-tag pill-tag--trending">
                  <TrendingUp size={11} strokeWidth={2.4} aria-hidden="true" />
                  <span>Trending</span>
                </span>
              )}
            </div>
            <span className="card-date card-date--glass tabular-nums">{timeLabel}</span>
          </div>
        </div>
      ) : (
        <div className="card-meta-row">
          <div className="card-badges">
            <span className="pill-tag pill-tag--topic">{item.topic}</span>
            {item.trending && (
              <span className="pill-tag pill-tag--trending-solid">
                <TrendingUp size={11} strokeWidth={2.4} aria-hidden="true" />
                <span>Trending</span>
              </span>
            )}
          </div>
          <span className="card-date tabular-nums">{timeLabel}</span>
        </div>
      )}

      <div className={`card-content-body${isSnap && showImages && !hasQuiz ? ' card-sheet' : ''}`}>
        <h2 id={`card-title-${item.id}`} className="card-title">
          {item.title}
        </h2>

        <p className={`card-body${isSnap && hasQuiz ? ' card-body--clamp' : ''}`}>{item.body}</p>

        {!hasQuiz && (item.source || item.publishedAt) && (
          <p className="card-byline tabular-nums">
            {item.source ? `short by ${item.source}` : 'ChaiBrief'}
            {timeLabel ? ` · ${timeLabel}` : ''}
          </p>
        )}

        {!hasQuiz && item.takeaway && (
          <div className="card-takeaway-wrap">
            <p className="card-takeaway">{item.takeaway}</p>
            {item.sourceUrl && (
              <a
                className="card-read-bar"
                href={item.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onReadSource?.(item)}
              >
                <span>Read full story at {item.source || 'source'}</span>
                <ExternalLink size={13} strokeWidth={2.2} aria-hidden="true" />
              </a>
            )}
          </div>
        )}

        {!hasQuiz && !item.takeaway && item.sourceUrl && (
          <a
            className="card-read-bar"
            href={item.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onReadSource?.(item)}
          >
            <span>Read full story at {item.source || 'source'}</span>
            <ExternalLink size={13} strokeWidth={2.2} aria-hidden="true" />
          </a>
        )}

        {hasQuiz && item.options && (
          <div className="quiz-block">
            <p className="quiz-question">{item.question}</p>
            <div className="quiz-options">
              {item.options.map((opt, idx) => {
                const isCorrectChoice = idx === item.answerIndex;
                const isSelectedChoice = selectedOption === idx;

                let stateClass = '';
                if (hasAnswered) {
                  if (isCorrectChoice) stateClass = ' option-btn--correct';
                  else if (isSelectedChoice) stateClass = ' option-btn--wrong';
                  else stateClass = ' option-btn--muted';
                }

                return (
                  <button
                    key={`${item.id}-opt-${idx}`}
                    type="button"
                    className={`option-btn${stateClass}`}
                    onClick={() => {
                      if (idx === item.answerIndex) hapticSuccess();
                      else hapticSoftError();
                      onAnswer(item, idx);
                    }}
                    aria-pressed={isSelectedChoice}
                  >
                    <span className="option-key">{OPTION_KEYS[idx]}</span>
                    <span className="option-label">{opt}</span>
                    {hasAnswered && isCorrectChoice && (
                      <span className="option-status-icon" aria-label="Correct answer">
                        <Check size={16} strokeWidth={2.5} />
                      </span>
                    )}
                    {hasAnswered && isSelectedChoice && !isCorrectChoice && (
                      <span className="option-status-icon" aria-label="Your incorrect choice">
                        <X size={16} strokeWidth={2.5} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div
              className={`accordion${hasAnswered ? ' accordion--open' : ''}`}
              aria-hidden={!hasAnswered}
            >
              <div className="accordion-inner">
                <div className="explanation-box">
                  <span className="explanation-heading">
                    {selectedOption === item.answerIndex ? 'Spot on — takeaway' : 'Quick note'}
                  </span>
                  <p className="explanation-text">{item.explanation}</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="card-actions">
        <button
          type="button"
          className={`action-btn${isBookmarked ? ' action-btn--active' : ''}`}
          onClick={() => {
            hapticTap();
            onToggleBookmark(item.id);
          }}
          aria-pressed={isBookmarked}
        >
          <Bookmark size={15} strokeWidth={2} fill={isBookmarked ? 'currentColor' : 'none'} />
          <span>{isBookmarked ? 'Saved' : 'Save'}</span>
        </button>

        <button
          type="button"
          className={`action-btn${isFuzzy ? ' action-btn--fuzzy-active' : ''}`}
          onClick={() => {
            hapticTap();
            onMarkFuzzy(item.id);
          }}
          aria-pressed={isFuzzy}
        >
          <RotateCcw size={15} strokeWidth={2} />
          <span>{isFuzzy ? 'Reviewing' : 'Review'}</span>
        </button>

        {!hasQuiz && onShareBrief && (
          <button
            type="button"
            className="action-btn"
            onClick={() => {
              hapticTap();
              onShareBrief(item);
            }}
            aria-label={`Share ${item.title}`}
          >
            <Share2 size={15} strokeWidth={2} />
            <span>Share</span>
          </button>
        )}

        <button
          type="button"
          className={`action-btn${isBoosted ? ' action-btn--boosted' : ''}`}
          onClick={() => {
            hapticTap();
            onBoostTopic(item.topic, item.id);
          }}
          aria-pressed={isBoosted}
        >
          <ThumbsUp size={15} strokeWidth={2} fill={isBoosted ? 'currentColor' : 'none'} />
          <span>{hasQuiz ? 'More like this' : 'More'}</span>
        </button>
      </div>
    </article>
  );
}
