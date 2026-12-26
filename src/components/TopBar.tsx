import { useEffect, useState } from 'react';
import { Coffee, Moon, Sun, WifiOff } from 'lucide-react';
import { hapticTap } from '../utils/haptics';

interface TopBarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function TopBar({ theme, onToggleTheme }: TopBarProps) {
  const [isOffline, setIsOffline] = useState<boolean>(() => !navigator.onLine);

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
    <div className="top-bar-outer">
      <header className="top-bar">
        <div className="brand-group">
          <span className="brand-mark" aria-hidden="true">
            <Coffee size={17} strokeWidth={2.1} />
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

          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              hapticTap();
              onToggleTheme();
            }}
            aria-label={theme === 'dark' ? 'Switch to Warm Paper light theme' : 'Switch to Evening Chai dark theme'}
            title={theme === 'dark' ? 'Warm Paper (Light)' : 'Evening Chai (Dark)'}
          >
            <span key={theme} className="theme-icon-enter" aria-hidden="true">
              {theme === 'dark' ? <Sun size={18} strokeWidth={2} /> : <Moon size={18} strokeWidth={2} />}
            </span>
          </button>
        </div>
      </header>
    </div>
  );
}
