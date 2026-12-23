import { useEffect, useState } from 'react';
import { Coffee, Moon, Sun, WifiOff } from 'lucide-react';

interface TopBarProps {
  readCount: number;
  dailyGoal?: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function TopBar({ readCount, dailyGoal = 10, theme, onToggleTheme }: TopBarProps) {
  const [isOffline, setIsOffline] = useState<boolean>(() => !navigator.onLine);
  const displayCount = Math.min(readCount, dailyGoal);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <header className="top-bar">
      <div className="brand-group">
        <span className="brand-mark" aria-hidden="true">
          <Coffee size={17} strokeWidth={2} />
        </span>
        <h1 className="brand-title">ChaiBrief</h1>
      </div>

      <div className="top-bar-actions">
        {isOffline && (
          <span className="offline-pill" role="status" aria-live="polite">
            <WifiOff size={12} strokeWidth={2.2} aria-hidden="true" />
            <span>Offline</span>
          </span>
        )}

        <span className="progress-pill tabular-nums" aria-label={`${displayCount} of ${dailyGoal} read today`}>
          <span className="progress-pill-dot" aria-hidden="true" />
          {displayCount}/{dailyGoal} today
        </span>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to Warm Paper light theme' : 'Switch to Evening Chai dark theme'}
          title={theme === 'dark' ? 'Warm Paper (Light)' : 'Evening Chai (Dark)'}
        >
          {theme === 'dark' ? <Sun size={18} strokeWidth={2} /> : <Moon size={18} strokeWidth={2} />}
        </button>
      </div>
    </header>
  );
}
