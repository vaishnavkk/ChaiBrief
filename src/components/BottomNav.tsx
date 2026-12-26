import { BookmarkCheck, Newspaper, Zap } from 'lucide-react';
import { hapticTap } from '../utils/haptics';

export type NavTab = 'feed' | 'daily' | 'revise';

const TAB_INDEX: Record<NavTab, number> = {
  feed: 0,
  daily: 1,
  revise: 2,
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
    <nav className="bottom-nav" aria-label="Primary navigation">
      <div
        className="nav-indicator"
        aria-hidden="true"
        style={{ transform: `translateX(${activeIdx * 100}%)` }}
      >
        <span className="nav-indicator-pill" />
      </div>

      <button
        type="button"
        className={`nav-item${activeTab === 'feed' ? ' nav-item--active' : ''}`}
        onClick={() => handleTabPress('feed')}
        aria-current={activeTab === 'feed' ? 'page' : undefined}
      >
        <span className="nav-icon-wrap">
          <Newspaper size={20} strokeWidth={activeTab === 'feed' ? 2.2 : 1.9} />
        </span>
        <span>Feed</span>
      </button>

      <button
        type="button"
        className={`nav-item${activeTab === 'daily' ? ' nav-item--active' : ''}`}
        onClick={() => handleTabPress('daily')}
        aria-current={activeTab === 'daily' ? 'page' : undefined}
      >
        <span className="nav-icon-wrap">
          <Zap size={20} strokeWidth={activeTab === 'daily' ? 2.2 : 1.9} />
        </span>
        <span>Daily 10</span>
      </button>

      <button
        type="button"
        className={`nav-item${activeTab === 'revise' ? ' nav-item--active' : ''}`}
        onClick={() => handleTabPress('revise')}
        aria-current={activeTab === 'revise' ? 'page' : undefined}
      >
        <span className="nav-icon-wrap">
          <BookmarkCheck size={20} strokeWidth={activeTab === 'revise' ? 2.2 : 1.9} />
          {fuzzyCount > 0 && (
            <span key={fuzzyCount} className="nav-badge" aria-label={`${fuzzyCount} cards to review`}>
              {fuzzyCount > 99 ? '99+' : fuzzyCount}
            </span>
          )}
        </span>
        <span>Revise</span>
      </button>
    </nav>
  );
}
