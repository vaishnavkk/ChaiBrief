import { useEffect, useState } from 'react';
import { Bookmark, Check, ExternalLink, RotateCcw, Share2, ThumbsUp, X } from 'lucide-react';
import type { FeedItem, TopicTag } from '../types/content';
import { getCardImage, getFallbackCardImage } from '../utils/cardImage';
import { hapticSoftError, hapticSuccess, hapticTap } from '../utils/haptics';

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

  useEffect(() => {
    setImgSrc(getCardImage(item));
  }, [item]);

  return (
    <article
      className={`feed-card${isSnap ? ' feed-card--snap' : ''}${hasQuiz ? ' feed-card--quiz' : ' feed-card--brief'}`}
      aria-labelledby={`card-title-${item.id}`}
    >
      {showImages ? (
        <div className={`card-media${hasQuiz ? ' card-media--quiz' : ' card-media--hero'}`}>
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
            }}
          />
          <div className="card-media-overlay">
            <span className="pill-tag pill-tag--glass">{item.topic}</span>
            <span className="card-date card-date--glass">{item.date}</span>
          </div>
        </div>
      ) : (
        <div className="card-meta-row">
          <div className="card-badges">
            <span className="pill-tag pill-tag--topic">{item.topic}</span>
          </div>
          <span className="card-date">{item.date}</span>
        </div>
      )}

      <div className="card-content-body">
        <h2 id={`card-title-${item.id}`} className="card-title">
          {item.title}
        </h2>

        <p className={`card-body${isSnap && hasQuiz ? ' card-body--clamp' : ''}`}>{item.body}</p>

        {!hasQuiz && item.takeaway && (
          <p className="card-takeaway">{item.takeaway}</p>
        )}

        {(item.source || item.sourceUrl || (item.kind === 'brief' && onShareBrief)) && (
          <div className="card-source-row">
            {item.source ? <p className="card-source">{item.source}</p> : <span />}
            <div className="card-source-actions">
              {item.kind === 'brief' && onShareBrief && (
                <button
                  type="button"
                  className="source-share-btn"
                  onClick={() => {
                    hapticTap();
                    onShareBrief(item);
                  }}
                  aria-label={`Share ${item.title}`}
                >
                  <Share2 size={12} strokeWidth={2} aria-hidden="true" />
                  <span>Share</span>
                </button>
              )}
              {item.sourceUrl && (
                <a
                  className="source-link"
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onReadSource?.(item)}
                >
                  <span>Read</span>
                  <ExternalLink size={12} strokeWidth={2} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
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
          <span>{isFuzzy ? 'In Review' : 'Review'}</span>
        </button>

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
          <span>More like this</span>
        </button>
      </div>
    </article>
  );
}
