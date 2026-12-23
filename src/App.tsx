import { useCallback, useEffect, useState } from 'react';
import { BottomNav, type NavTab } from './components/BottomNav';
import { DailySprintView } from './components/DailySprintView';
import { FeedView } from './components/FeedView';
import { ReviseView } from './components/ReviseView';
import { TopBar } from './components/TopBar';
import { STARTER_DECK } from './data/starterDeck';
import type { DailyResult, FeedItem, TopicTag, UserState } from './types/content';
import {
  advanceFuzzy,
  boostTopic,
  loadState,
  markFuzzy,
  recordAnswer,
  recordDailySprint,
  saveState,
  toggleBookmark,
} from './utils/storage';

export function App() {
  const [state, setState] = useState<UserState>(() => loadState());
  const [activeTab, setActiveTab] = useState<NavTab>('feed');
  const [boostedCardIds, setBoostedCardIds] = useState<string[]>([]);

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.theme === 'dark' ? '#191512' : '#F6F1E7');
    }
  }, [state.theme]);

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

  const fuzzyCount = Object.keys(state.fuzzy).length;

  return (
    <div className="app-shell">
      <TopBar
        readCount={state.readTodayIds.length}
        theme={state.theme}
        onToggleTheme={handleToggleTheme}
      />

      <main className="app-main">
        {activeTab === 'feed' && (
          <FeedView
            deck={STARTER_DECK}
            state={state}
            boostedCardIds={boostedCardIds}
            onAnswer={handleAnswer}
            onToggleBookmark={handleToggleBookmark}
            onMarkFuzzy={handleMarkFuzzy}
            onBoostTopic={handleBoostTopic}
          />
        )}

        {activeTab === 'daily' && (
          <DailySprintView
            deck={STARTER_DECK}
            dailyHistory={state.dailyHistory}
            streak={state.streak}
            onCompleteSprint={handleCompleteSprint}
            onBackToFeed={() => setActiveTab('feed')}
          />
        )}

        {activeTab === 'revise' && (
          <ReviseView
            deck={STARTER_DECK}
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
