import { useCallback, useEffect, useMemo, useState } from 'react';
import { BottomNav, type NavTab } from './components/BottomNav';
import { DailySprintView } from './components/DailySprintView';
import { FeedView } from './components/FeedView';
import { ReviseView } from './components/ReviseView';
import { TopBar } from './components/TopBar';
import { STARTER_DECK } from './data/starterDeck';
import type { DailyResult, FeedItem, TopicTag, UserState } from './types/content';
import { fetchLatestNews, loadCachedNews, type NewsPayload } from './utils/newsLoader';
import {
  advanceFuzzy,
  boostTopic,
  loadState,
  markDateSubmitted,
  markFuzzy,
  recordAnswer,
  recordDailySprint,
  saveState,
  setNickname,
  toggleBookmark,
} from './utils/storage';

export function App() {
  const [state, setState] = useState<UserState>(() => loadState());
  const [activeTab, setActiveTab] = useState<NavTab>('feed');
  const [boostedCardIds, setBoostedCardIds] = useState<string[]>([]);
  const [newsPayload, setNewsPayload] = useState<NewsPayload | null>(() => loadCachedNews());

  useEffect(() => {
    saveState(state);
  }, [state]);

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

  const handleToggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const handleAnswer = useCallback((item: FeedItem, optionIndex: number) => {
    setState((prev) => recordAnswer(prev, item, optionIndex));
  }, []);

  const handleToggleBookmark = useCallback((id: string) => {
    setState((prev) => toggleBookmark(prev, id));
  }, []);

  const handleMarkFuzzy = useCallback((id: string) => {
    setState((prev) => markFuzzy(prev, id));
  }, []);

  const handleAdvanceFuzzy = useCallback((id: string) => {
    setState((prev) => advanceFuzzy(prev, id));
  }, []);

  const handleBoostTopic = useCallback((topic: TopicTag, id: string) => {
    setState((prev) => boostTopic(prev, topic));
    setBoostedCardIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const handleCompleteSprint = useCallback((result: DailyResult) => {
    setState((prev) => recordDailySprint(prev, result));
  }, []);

  const handleSetNickname = useCallback((name: string) => {
    setState((prev) => setNickname(prev, name));
  }, []);

  const handleMarkDateSubmitted = useCallback((dateKey: string) => {
    setState((prev) => markDateSubmitted(prev, dateKey));
  }, []);

  const fuzzyCount = useMemo(
    () => mergedDeck.filter((item) => Boolean(state.fuzzy[item.id])).length,
    [mergedDeck, state.fuzzy],
  );

  return (
    <div className="app-shell">
      <TopBar
        theme={state.theme}
        onToggleTheme={handleToggleTheme}
      />

      <main className="app-main">
        {activeTab === 'feed' && (
          <FeedView
            deck={mergedDeck}
            state={state}
            boostedCardIds={boostedCardIds}
            newsUpdatedAt={newsPayload?.updatedAt ?? null}
            onAnswer={handleAnswer}
            onToggleBookmark={handleToggleBookmark}
            onMarkFuzzy={handleMarkFuzzy}
            onBoostTopic={handleBoostTopic}
          />
        )}

        {activeTab === 'daily' && (
          <DailySprintView
            deck={mergedDeck}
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

        {activeTab === 'revise' && (
          <ReviseView
            deck={mergedDeck}
            state={state}
            boostedCardIds={boostedCardIds}
            onAnswer={handleAnswer}
            onToggleBookmark={handleToggleBookmark}
            onMarkFuzzy={handleMarkFuzzy}
            onAdvanceFuzzy={handleAdvanceFuzzy}
            onBoostTopic={handleBoostTopic}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} fuzzyCount={fuzzyCount} onSelectTab={setActiveTab} />
    </div>
  );
}

export default App;
