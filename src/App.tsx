import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomNav, type NavTab } from './components/BottomNav';
import { DailySprintView } from './components/DailySprintView';
import { FeedView } from './components/FeedView';
import { InstallBanner } from './components/InstallBanner';
import { Toast } from './components/Toast';
import { TopBar } from './components/TopBar';
import { YouView } from './components/YouView';
import { STARTER_DECK } from './data/starterDeck';
import type { DailyResult, FeedItem, TopicTag, UserState } from './types/content';
import { recordSignal, resetTasteProfile } from './utils/aiEngine';
import { hapticTap, setHapticsEnabled } from './utils/haptics';
import { fetchLatestNews, loadCachedNews, type NewsPayload } from './utils/newsLoader';
import {
  advanceFuzzy,
  boostTopic,
  createDefaultState,
  loadState,
  markDateSubmitted,
  recordAnswer,
  recordDailySprint,
  saveState,
  setNickname,
  toggleBookmark,
  toggleFuzzy,
} from './utils/storage';

const TOAST_DURATION_MS = 1800;

export function App() {
  const [state, setState] = useState<UserState>(() => loadState());
  const stateRef = useRef<UserState>(state);
  const [activeTab, setActiveTab] = useState<NavTab>('feed');
  const [boostedCardIds, setBoostedCardIds] = useState<string[]>([]);
  const [tasteRevision, setTasteRevision] = useState(0);
  const [newsPayload, setNewsPayload] = useState<NewsPayload | null>(() => loadCachedNews());
  const [refreshingNews, setRefreshingNews] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState(false);
  const [chromeHidden, setChromeHidden] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setChromeHidden(false);
  }, [activeTab]);

  useEffect(() => {
    stateRef.current = state;
    saveState(state);
  }, [state]);

  useEffect(() => {
    setHapticsEnabled(state.hapticsEnabled);
  }, [state.hapticsEnabled]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage(message);
    setToastVisible(true);
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
      toastTimerRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  const handleRefreshNews = useCallback(async () => {
    if (refreshingNews) return;
    if (!navigator.onLine) {
      showToast('Offline — showing saved briefs');
      return;
    }
    setRefreshingNews(true);
    try {
      const fresh = await fetchLatestNews(true);
      if (fresh) {
        setNewsPayload((prev) => {
          if (!prev) return fresh;
          const seen = new Set<string>();
          const merged: FeedItem[] = [];
          for (const item of [...fresh.items, ...prev.items]) {
            if (seen.has(item.id)) continue;
            seen.add(item.id);
            merged.push(item);
          }
          return { updatedAt: fresh.updatedAt, items: merged };
        });
        showToast('Brief updated');
      } else {
        showToast('Already up to date');
      }
    } finally {
      window.setTimeout(() => setRefreshingNews(false), 320);
    }
  }, [refreshingNews, showToast]);

  useEffect(() => {
    let active = true;
    fetchLatestNews().then((fresh) => {
      if (active && fresh) {
        setNewsPayload(fresh);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.theme === 'dark' ? '#191512' : '#F6F1E7');
    }
  }, [state.theme]);

  const mergedDeck = useMemo(() => {
    if (!newsPayload?.items.length) return STARTER_DECK;
    const seen = new Set<string>();
    const combined: FeedItem[] = [];
    for (const item of [...newsPayload.items, ...STARTER_DECK]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      combined.push(item);
    }
    return combined;
  }, [newsPayload]);

  const mergedDeckRef = useRef<FeedItem[]>(mergedDeck);
  useEffect(() => {
    mergedDeckRef.current = mergedDeck;
  }, [mergedDeck]);

  const bumpTaste = useCallback(() => {
    setTasteRevision((prev) => prev + 1);
  }, []);

  const handleToggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const handleToggleImages = useCallback(() => {
    setState((prev) => ({
      ...prev,
      showImages: !prev.showImages,
    }));
  }, []);

  const handleToggleHaptics = useCallback(() => {
    const next = !stateRef.current.hapticsEnabled;
    setHapticsEnabled(next);
    if (next) hapticTap();
    setState((prev) => ({
      ...prev,
      hapticsEnabled: next,
    }));
  }, []);

  const handleResetTaste = useCallback(() => {
    resetTasteProfile();
    bumpTaste();
    showToast('Feed taste reset');
  }, [bumpTaste, showToast]);

  const handleResetProgress = useCallback(() => {
    setState((prev) => ({
      ...createDefaultState(),
      theme: prev.theme,
      showImages: prev.showImages,
      hapticsEnabled: prev.hapticsEnabled,
      playerId: prev.playerId,
    }));
    setBoostedCardIds([]);
    showToast('Progress cleared');
  }, [showToast]);

  const handleAnswer = useCallback(
    (item: FeedItem, optionIndex: number) => {
      setState((prev) => recordAnswer(prev, item, optionIndex));
      recordSignal(item, 'quiz_answered', { isWrong: optionIndex !== item.answerIndex });
      bumpTaste();
    },
    [bumpTaste],
  );

  const handleToggleBookmark = useCallback(
    (id: string) => {
      const wasSaved = stateRef.current.bookmarks.includes(id);
      setState((prev) => toggleBookmark(prev, id));
      if (!wasSaved) {
        const item = mergedDeckRef.current.find((card) => card.id === id);
        if (item) {
          recordSignal(item, 'saved');
          bumpTaste();
        }
      }
      showToast(wasSaved ? 'Removed from Saved' : 'Saved');
    },
    [bumpTaste, showToast],
  );

  const handleMarkFuzzy = useCallback(
    (id: string) => {
      const wasInReview = Boolean(stateRef.current.fuzzy[id]);
      setState((prev) => toggleFuzzy(prev, id));
      if (!wasInReview) {
        const item = mergedDeckRef.current.find((card) => card.id === id);
        if (item) {
          recordSignal(item, 'review_added');
          bumpTaste();
        }
      }
      showToast(wasInReview ? 'Removed from Review' : 'Added to Review');
    },
    [bumpTaste, showToast],
  );

  const handleAdvanceFuzzy = useCallback((id: string) => {
    setState((prev) => advanceFuzzy(prev, id));
  }, []);

  const handleBoostTopic = useCallback(
    (topic: TopicTag, id: string) => {
      setState((prev) => boostTopic(prev, topic));
      setBoostedCardIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      const item = mergedDeckRef.current.find((card) => card.id === id);
      if (item) {
        recordSignal(item, 'more_like_this');
        bumpTaste();
      }
      showToast(`Showing more ${topic}`);
    },
    [bumpTaste, showToast],
  );

  const handleReadSource = useCallback(
    (item: FeedItem) => {
      recordSignal(item, 'dwell_read');
      bumpTaste();
    },
    [bumpTaste],
  );

  const handleCompleteSprint = useCallback((result: DailyResult) => {
    setState((prev) => recordDailySprint(prev, result));
  }, []);

  const handleSetNickname = useCallback(
    (name: string) => {
      setState((prev) => setNickname(prev, name));
      showToast('Nickname saved');
    },
    [showToast],
  );

  const handleMarkDateSubmitted = useCallback((dateKey: string) => {
    setState((prev) => markDateSubmitted(prev, dateKey));
  }, []);

  const handleShareBrief = useCallback(
    async (item: FeedItem) => {
      recordSignal(item, 'shared');
      bumpTaste();
      const text = `${item.title}\n\n${item.body}\n\n— via ChaiBrief (${item.source || 'Brief'})\nhttps://vaishnavkk.github.io/ChaiBrief/`;
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: item.title, text });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          showToast('Copied brief');
          return;
        }
      } catch {
        // Fallback below if clipboard API is blocked.
      }
      try {
        const helper = document.createElement('textarea');
        helper.value = text;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        document.body.removeChild(helper);
        showToast('Copied brief');
      } catch {
        showToast('Could not copy brief');
      }
    },
    [bumpTaste, showToast],
  );

  const fuzzyCount = useMemo(
    () => mergedDeck.filter((item) => Boolean(state.fuzzy[item.id])).length,
    [mergedDeck, state.fuzzy],
  );

  return (
    <div className={`app-shell${activeTab === 'feed' ? ' app-shell--snap' : ''}${activeTab === 'arena' ? ' app-shell--bare' : ''}`}>
      {activeTab === 'feed' ? (
        <main className="app-main app-main--snap">
          <FeedView
            deck={mergedDeck}
            state={state}
            boostedCardIds={boostedCardIds}
            tasteRevision={tasteRevision}
            chromeHidden={chromeHidden}
            onChromeHiddenChange={setChromeHidden}
            onPullRefresh={handleRefreshNews}
            onSignalRecorded={bumpTaste}
            onAnswer={handleAnswer}
            onToggleBookmark={handleToggleBookmark}
            onMarkFuzzy={handleMarkFuzzy}
            onBoostTopic={handleBoostTopic}
            onShareBrief={(item) => void handleShareBrief(item)}
            onReadSource={handleReadSource}
          />
        </main>
      ) : (
        <>
          {activeTab === 'you' && (
            <TopBar
              variant="inline"
              refreshing={refreshingNews}
              onRefresh={() => void handleRefreshNews()}
            />
          )}
          <InstallBanner />
          <main className="app-main">
            {activeTab === 'arena' && (
              <DailySprintView
                deck={mergedDeck}
                showImages={state.showImages}
                dailyHistory={state.dailyHistory}
                streak={state.streak}
                playerId={state.playerId}
                nickname={state.nickname}
                submittedDates={state.submittedDates}
                onCompleteSprint={handleCompleteSprint}
                onSetNickname={handleSetNickname}
                onMarkDateSubmitted={handleMarkDateSubmitted}
                onBackToFeed={() => setActiveTab('feed')}
              />
            )}

            {activeTab === 'you' && (
              <YouView
                deck={mergedDeck}
                state={state}
                boostedCardIds={boostedCardIds}
                tasteRevision={tasteRevision}
                onAnswer={handleAnswer}
                onToggleBookmark={handleToggleBookmark}
                onMarkFuzzy={handleMarkFuzzy}
                onAdvanceFuzzy={handleAdvanceFuzzy}
                onBoostTopic={handleBoostTopic}
                onShareBrief={(item) => void handleShareBrief(item)}
                onReadSource={handleReadSource}
                onToggleTheme={handleToggleTheme}
                onToggleImages={handleToggleImages}
                onToggleHaptics={handleToggleHaptics}
                onSetNickname={handleSetNickname}
                onRefreshNews={handleRefreshNews}
                onResetTaste={handleResetTaste}
                onResetProgress={handleResetProgress}
              />
            )}
          </main>
        </>
      )}

      <Toast message={toastMessage} visible={toastVisible} />
      <BottomNav
        activeTab={activeTab}
        fuzzyCount={fuzzyCount}
        onSelectTab={setActiveTab}
      />
    </div>
  );
}

export default App;
