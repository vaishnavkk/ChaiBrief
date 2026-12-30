import { Layers, Trophy, User } from 'lucide-react';
import { hapticTap } from '../utils/haptics';

export type NavTab = 'feed' | 'arena' | 'you';

const TAB_INDEX: Record<NavTab, number> = {
  feed: 0,
  arena: 1,
  you: 2,
};

interface BottomNavProps {
  activeTab: NavTab;
  fuzzyCount: number;
  hidden?: boolean;
  onSelectTab: (tab: NavTab) => void;
}

export function BottomNav({ activeTab, fuzzyCount, hidden = false, onSelectTab }: BottomNavProps) {
  const activeIdx = TAB_INDEX[activeTab];

  const handleTabPress = (tab: NavTab) => {
    hapticTap();
    if (tab === activeTab) {
      const reducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';
      if (tab === 'feed') {
        const scroller = document.querySelector('.feed-snap-scroller');
        if (scroller) {
          scroller.scrollTo({ top: 0, behavior });
          return;
        }
      }
      window.scrollTo({ top: 0, behavior });
      return;
    }
    onSelectTab(tab);
  };

  return (
    <div className={`bottom-nav-outer${hidden ? ' bottom-nav-outer--hidden' : ''}`} aria-hidden={hidden || undefined}>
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
            <Layers size={17} strokeWidth={activeTab === 'feed' ? 2.25 : 1.9} />
          </span>
          <span>Feed</span>
        </button>

        <button
          type="button"
          className={`nav-item${activeTab === 'arena' ? ' nav-item--active' : ''}`}
          onClick={() => handleTabPress('arena')}
          aria-current={activeTab === 'arena' ? 'page' : undefined}
        >
          <span className="nav-icon-wrap">
            <Trophy size={17} strokeWidth={activeTab === 'arena' ? 2.25 : 1.9} />
          </span>
          <span>Arena</span>
        </button>

        <button
          type="button"
          className={`nav-item${activeTab === 'you' ? ' nav-item--active' : ''}`}
          onClick={() => handleTabPress('you')}
          aria-current={activeTab === 'you' ? 'page' : undefined}
        >
          <span className="nav-icon-wrap">
            <User size={17} strokeWidth={activeTab === 'you' ? 2.25 : 1.9} />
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
