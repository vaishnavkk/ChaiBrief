import { Newspaper, Sparkles, User } from 'lucide-react';
import { hapticTap } from '../utils/haptics';

export type NavTab = 'feed' | 'quiz' | 'you';

const TAB_INDEX: Record<NavTab, number> = {
  feed: 0,
  quiz: 1,
  you: 2,
};

interface BottomNavProps {
  activeTab: NavTab;
  fuzzyCount: number;
  onSelectTab: (tab: NavTab) => void;
}

export function BottomNav({ activeTab, fuzzyCount, onSelectTab }: BottomNavProps) {
  const activeIdx = TAB_INDEX[activeTab];

  const handleTabPress = (tab: NavTab) => {
    hapticTap();
    if (tab === activeTab) {
      const reducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
      return;
    }
    onSelectTab(tab);
  };

  return (
    <div className="bottom-nav-outer">
      <nav className="bottom-nav" aria-label="Primary navigation">
        <div
          className="nav-indicator"
          aria-hidden="true"
          style={{ transform: `translateX(${activeIdx * 100}%)` }}
        />

        <button
          type="button"
          className={`nav-item${activeTab === 'feed' ? ' nav-item--active' : ''}`}
          onClick={() => handleTabPress('feed')}
          aria-current={activeTab === 'feed' ? 'page' : undefined}
        >
          <span className="nav-icon-wrap">
            <Newspaper size={20} strokeWidth={activeTab === 'feed' ? 2.25 : 1.9} />
          </span>
          <span>Feed</span>
        </button>

        <button
          type="button"
          className={`nav-item${activeTab === 'quiz' ? ' nav-item--active' : ''}`}
          onClick={() => handleTabPress('quiz')}
          aria-current={activeTab === 'quiz' ? 'page' : undefined}
        >
          <span className="nav-icon-wrap">
            <Sparkles size={20} strokeWidth={activeTab === 'quiz' ? 2.25 : 1.9} />
          </span>
          <span>Quiz</span>
        </button>

        <button
          type="button"
          className={`nav-item${activeTab === 'you' ? ' nav-item--active' : ''}`}
          onClick={() => handleTabPress('you')}
          aria-current={activeTab === 'you' ? 'page' : undefined}
        >
          <span className="nav-icon-wrap">
            <User size={20} strokeWidth={activeTab === 'you' ? 2.25 : 1.9} />
            {fuzzyCount > 0 && (
              <span key={fuzzyCount} className="nav-badge" aria-label={`${fuzzyCount} cards to review`}>
                {fuzzyCount > 99 ? '99+' : fuzzyCount}
              </span>
            )}
          </span>
          <span>You</span>
        </button>
      </nav>
    </div>
  );
}
