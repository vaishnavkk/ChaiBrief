import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { FeedItem, TopicTag, UserState } from '../types/content';
import { rankFeedWithAI, recordSignal } from '../utils/aiEngine';
import { hapticTap } from '../utils/haptics';
import { formatUpdatedAgo } from '../utils/time';
import { FeedCard } from './FeedCard';
import { FilterBar, type FilterOption } from './FilterBar';

const PTR_THRESHOLD_PX = 56;
const PTR_MAX_PX = 84;
const FAST_SKIP_MS = 1500;
const DWELL_READ_MS = 4000;
const RERANK_EVERY_SIGNALS = 3;

interface ActiveCardState {
  id: string;
  item: FeedItem;
  enterAt: number;
  interacted: boolean;
}

interface FeedViewProps {
  deck: FeedItem[];
  state: UserState;
  boostedCardIds: string[];
  tasteRevision?: number;
  newsUpdatedAt?: string;
  chromeHidden?: boolean;
  onChromeHiddenChange?: (hidden: boolean) => void;
  onPullRefresh?: () => Promise<void>;
  onSignalRecorded?: () => void;
  onAnswer: (item: FeedItem, optionIndex: number) => void;
  onToggleBookmark: (id: string) => void;
  onMarkFuzzy: (id: string) => void;
  onBoostTopic: (topic: TopicTag, id: string) => void;
  onShareBrief?: (item: FeedItem) => void;
  onReadSource?: (item: FeedItem) => void;
}

export function FeedView({
  deck,
  state,
  boostedCardIds,
  tasteRevision = 0,
  newsUpdatedAt,
  chromeHidden = false,
  onChromeHiddenChange,
  onPullRefresh,
  onSignalRecorded,
  onAnswer,
  onToggleBookmark,
  onMarkFuzzy,
  onBoostTopic,
  onShareBrief,
  onReadSource,
}: FeedViewProps) {
  const [filter, setFilter] = useState<FilterOption>('All');
  const [orderedItems, setOrderedItems] = useState<FeedItem[]>(() =>
    rankFeedWithAI(deck, [], 'All'),
  );
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const cardNodeRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const lastScrollTopRef = useRef(0);
  const chromeHiddenRef = useRef(chromeHidden);
  const scrollReadyRef = useRef(false);
  const touchStartYRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const pullDistanceRef = useRef(0);

  const sessionSeenIdsRef = useRef<Set<string>>(new Set());
  const activeCardRef = useRef<ActiveCardState | null>(null);
  const orderedItemsRef = useRef<FeedItem[]>(orderedItems);
  const activeIndexRef = useRef(0);
  const pendingSignalsRef = useRef(0);
  const filterRef = useRef<FilterOption>(filter);
  const deckRef = useRef<FeedItem[]>(deck);
  const onSignalRecordedRef = useRef(onSignalRecorded);
  const prevTasteRevisionRef = useRef(tasteRevision);
  const prevDeckKeyRef = useRef(deck.map((item) => item.id).join(','));

  useEffect(() => {
    chromeHiddenRef.current = chromeHidden;
  }, [chromeHidden]);

  useEffect(() => {
    orderedItemsRef.current = orderedItems;
  }, [orderedItems]);

  useEffect(() => {
    filterRef.current = filter;
  }, [filter]);

  useEffect(() => {
    deckRef.current = deck;
  }, [deck]);

  useEffect(() => {
    onSignalRecordedRef.current = onSignalRecorded;
  }, [onSignalRecorded]);

  const rerankUpcoming = useCallback(() => {
    const currentList = orderedItemsRef.current;
    const currentIdx = Math.min(Math.max(0, activeIndexRef.current), currentList.length - 1);
    if (currentList.length <= currentIdx + 1) return;

    const locked = currentList.slice(0, currentIdx + 1);
    const lockedIds = new Set(locked.map((item) => item.id));
    const upcomingPool = currentList.slice(currentIdx + 1).filter((item) => !lockedIds.has(item.id));
    const rerankedUpcoming = rankFeedWithAI(
      upcomingPool,
      sessionSeenIdsRef.current,
      filterRef.current,
    );
    const next = [...locked, ...rerankedUpcoming];
    orderedItemsRef.current = next;
    setOrderedItems(next);
  }, []);

  const finalizeActiveDwell = useCallback(() => {
    const active = activeCardRef.current;
    if (!active) return;
    const dwellMs = performance.now() - active.enterAt;
    if (dwellMs < FAST_SKIP_MS && !active.interacted) {
      recordSignal(active.item, 'fast_skip');
      pendingSignalsRef.current += 1;
      onSignalRecordedRef.current?.();
    } else if (dwellMs >= DWELL_READ_MS) {
      recordSignal(active.item, 'dwell_read');
      pendingSignalsRef.current += 1;
      onSignalRecordedRef.current?.();
    }
  }, []);

  const markCardInteracted = useCallback((id: string) => {
    if (activeCardRef.current && activeCardRef.current.id === id) {
      activeCardRef.current.interacted = true;
    }
    pendingSignalsRef.current += 1;
  }, []);

  // Re-rank cleanly on filter switch or explicit Feed Taste reset.
  useEffect(() => {
    const tasteChanged = prevTasteRevisionRef.current !== tasteRevision;
    prevTasteRevisionRef.current = tasteRevision;
    if (tasteChanged) {
      sessionSeenIdsRef.current.clear();
    }
    const next = rankFeedWithAI(deckRef.current, sessionSeenIdsRef.current, filter);
    orderedItemsRef.current = next;
    activeIndexRef.current = 0;
    activeCardRef.current = next[0]
      ? { id: next[0].id, item: next[0], enterAt: performance.now(), interacted: false }
      : null;
    if (next[0]) sessionSeenIdsRef.current.add(next[0].id);
    pendingSignalsRef.current = 0;
    setOrderedItems(next);
  }, [filter, tasteRevision]);

  // Merge newly fetched items smoothly without shifting the active card.
  useEffect(() => {
    const deckKey = deck.map((item) => item.id).join(',');
    if (deckKey === prevDeckKeyRef.current) return;
    prevDeckKeyRef.current = deckKey;

    const currentList = orderedItemsRef.current;
    const currentIdx = Math.min(Math.max(0, activeIndexRef.current), Math.max(0, currentList.length - 1));
    const currentItem = currentList[currentIdx];

    if (!currentItem || lastScrollTopRef.current <= 20) {
      const next = rankFeedWithAI(deck, [], filterRef.current);
      orderedItemsRef.current = next;
      activeIndexRef.current = 0;
      activeCardRef.current = next[0]
        ? { id: next[0].id, item: next[0], enterAt: performance.now(), interacted: false }
        : null;
      setOrderedItems(next);
      return;
    }

    const locked = currentList.slice(0, currentIdx + 1);
    const lockedIds = new Set(locked.map((item) => item.id));
    const remaining = deck.filter((item) => !lockedIds.has(item.id));
    const next = [...locked, ...rankFeedWithAI(remaining, sessionSeenIdsRef.current, filterRef.current)];
    orderedItemsRef.current = next;
    setOrderedItems(next);
  }, [deck]);

  // Observe visible snap card (threshold 0.72) for dwell time & fast skips.
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.72) continue;
          const cardId = (entry.target as HTMLElement).dataset.cardId;
          if (!cardId) continue;

          if (activeCardRef.current?.id === cardId) continue;

          finalizeActiveDwell();

          const idx = orderedItemsRef.current.findIndex((item) => item.id === cardId);
          const item = idx >= 0 ? orderedItemsRef.current[idx] : undefined;
          if (!item) continue;

          activeIndexRef.current = idx;
          sessionSeenIdsRef.current.add(cardId);
          activeCardRef.current = {
            id: cardId,
            item,
            enterAt: performance.now(),
            interacted: false,
          };

          if (pendingSignalsRef.current >= RERANK_EVERY_SIGNALS) {
            pendingSignalsRef.current = 0;
            rerankUpcoming();
          }
        }
      },
      { root, threshold: [0.72] },
    );

    for (const node of cardNodeRefs.current.values()) {
      observer.observe(node);
    }

    return () => {
      observer.disconnect();
    };
  }, [orderedItems, finalizeActiveDwell, rerankUpcoming]);

  // Flush final card dwell when leaving Feed tab.
  useEffect(() => {
    return () => {
      finalizeActiveDwell();
    };
  }, [finalizeActiveDwell]);

  useEffect(() => {
    scrollReadyRef.current = false;
    if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
    lastScrollTopRef.current = 0;
    onChromeHiddenChange?.(false);
    const id = window.setTimeout(() => {
      scrollReadyRef.current = true;
    }, 220);
    return () => window.clearTimeout(id);
  }, [filter, onChromeHiddenChange]);

  const handleScroll = () => {
    if (!scrollReadyRef.current) return;
    const el = scrollerRef.current;
    if (!el || !onChromeHiddenChange) return;
    const top = el.scrollTop;
    const delta = top - lastScrollTopRef.current;
    lastScrollTopRef.current = top;

    if (top <= 40) {
      if (chromeHiddenRef.current) onChromeHiddenChange(false);
    } else if (delta > 14 && !chromeHiddenRef.current) {
      onChromeHiddenChange(true);
    } else if (delta < -14 && chromeHiddenRef.current) {
      onChromeHiddenChange(false);
    }
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (!onPullRefresh || isRefreshing) return;
    const el = scrollerRef.current;
    if (!el || el.scrollTop > 0) return;
    touchStartYRef.current = event.touches[0]?.clientY ?? null;
    pullingRef.current = false;
  };

  const handleTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    if (!onPullRefresh || isRefreshing || touchStartYRef.current === null) return;
    const el = scrollerRef.current;
    if (!el || el.scrollTop > 0) {
      if (pullDistanceRef.current !== 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
      return;
    }
    const currentY = event.touches[0]?.clientY;
    if (typeof currentY !== 'number') return;
    const rawDelta = currentY - touchStartYRef.current;
    if (rawDelta <= 4) {
      if (pullDistanceRef.current !== 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
      return;
    }
    pullingRef.current = true;
    const damped = Math.min(PTR_MAX_PX, Math.round(rawDelta * 0.55));
    pullDistanceRef.current = damped;
    setPullDistance(damped);
  };

  const handleTouchEnd = () => {
    const shouldRefresh = pullingRef.current && pullDistanceRef.current > PTR_THRESHOLD_PX;
    touchStartYRef.current = null;
    pullingRef.current = false;

    if (shouldRefresh && onPullRefresh && !isRefreshing) {
      hapticTap();
      setIsRefreshing(true);
      pullDistanceRef.current = PTR_THRESHOLD_PX;
      setPullDistance(PTR_THRESHOLD_PX);
      void onPullRefresh().finally(() => {
        rerankUpcoming();
        window.setTimeout(() => {
          setIsRefreshing(false);
          pullDistanceRef.current = 0;
          setPullDistance(0);
        }, 320);
      });
      return;
    }

    pullDistanceRef.current = 0;
    setPullDistance(0);
  };

  const handleCanvasClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!onChromeHiddenChange) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, [role="tab"], [role="button"]')) return;
    onChromeHiddenChange(!chromeHiddenRef.current);
  };

  const showPtrPill = isRefreshing || pullDistance > 16;
  const ptrOpacity = isRefreshing ? 1 : Math.min(1, Math.max(0, (pullDistance - 16) / 36));
  const ptrTranslateY = isRefreshing ? 12 : Math.min(20, Math.round(pullDistance * 0.25) - 6);
  const updatedLabel = formatUpdatedAgo(newsUpdatedAt);

  return (
    <section className="feed-snap-shell view-enter" aria-label="Study feed">
      <div
        className={`floating-filter-bar${chromeHidden ? ' floating-filter-bar--hidden' : ''}`}
        aria-hidden={chromeHidden || undefined}
      >
        <FilterBar selected={filter} onSelect={setFilter} />
      </div>

      {!showPtrPill && filter === 'Trending' && onPullRefresh && updatedLabel && (
        <div className="feed-live-wrap">
          <button
            type="button"
            className="feed-live-pill"
            onClick={() => {
              if (isRefreshing) return;
              hapticTap();
              setIsRefreshing(true);
              void onPullRefresh().finally(() => {
                rerankUpcoming();
                window.setTimeout(() => setIsRefreshing(false), 320);
              });
            }}
          >
            <RefreshCw size={12} strokeWidth={2.2} className={isRefreshing ? 'spin-icon' : undefined} aria-hidden="true" />
            <span>{updatedLabel} · Refresh</span>
          </button>
        </div>
      )}

      {showPtrPill && (
        <div
          className="feed-ptr-wrap"
          aria-live="polite"
          style={{ opacity: ptrOpacity, transform: `translateY(${ptrTranslateY}px)` }}
        >
          <div className="feed-ptr-pill">
            <RefreshCw
              size={14}
              strokeWidth={2.2}
              className={isRefreshing || pullDistance > PTR_THRESHOLD_PX ? 'spin-icon' : undefined}
              aria-hidden="true"
            />
            <span>
              {isRefreshing
                ? 'Fetching latest...'
                : pullDistance > PTR_THRESHOLD_PX
                  ? 'Release to refresh'
                  : updatedLabel || 'Pull to refresh'}
            </span>
          </div>
        </div>
      )}

      <div
        ref={scrollerRef}
        key={filter}
        className="feed-snap-scroller"
        onScroll={handleScroll}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClick={handleCanvasClick}
      >
        {orderedItems.map((item) => (
          <div
            key={item.id}
            data-card-id={item.id}
            ref={(el) => {
              if (el) cardNodeRefs.current.set(item.id, el);
              else cardNodeRefs.current.delete(item.id);
            }}
            className="snap-page"
          >
            <FeedCard
              item={item}
              variant="snap"
              showImages={state.showImages}
              selectedOption={state.answered[item.id]}
              isBookmarked={state.bookmarks.includes(item.id)}
              isFuzzy={Boolean(state.fuzzy[item.id])}
              isBoosted={boostedCardIds.includes(item.id)}
              onAnswer={(card, optionIndex) => {
                markCardInteracted(card.id);
                onAnswer(card, optionIndex);
              }}
              onToggleBookmark={(id) => {
                markCardInteracted(id);
                onToggleBookmark(id);
              }}
              onMarkFuzzy={(id) => {
                markCardInteracted(id);
                onMarkFuzzy(id);
              }}
              onBoostTopic={(topic, id) => {
                markCardInteracted(id);
                onBoostTopic(topic, id);
              }}
              onShareBrief={
                onShareBrief
                  ? (card) => {
                      markCardInteracted(card.id);
                      onShareBrief(card);
                    }
                  : undefined
              }
              onReadSource={
                onReadSource
                  ? (card) => {
                      markCardInteracted(card.id);
                      onReadSource(card);
                    }
                  : undefined
              }
            />
          </div>
        ))}
      </div>
    </section>
  );
}
