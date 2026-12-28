import { useEffect, useState } from 'react';
import { Coffee, RefreshCw, WifiOff } from 'lucide-react';
import { hapticTap } from '../utils/haptics';

interface TopBarProps {
  variant?: 'pill' | 'inline';
  refreshing?: boolean;
  onRefresh?: () => void;
}

export function TopBar({ variant = 'pill', refreshing = false, onRefresh }: TopBarProps) {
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

  if (variant === 'inline') {
    return (
      <header className="top-bar-inline">
        <div className="brand-group">
          <span className="brand-mark" aria-hidden="true">
            <Coffee size={17} strokeWidth={2.1} />
          </span>
          <h1 className="brand-title">ChaiBrief</h1>
        </div>
        {isOffline && (
          <span className="offline-pill" role="status" aria-live="polite">
            <WifiOff size={12} strokeWidth={2.2} aria-hidden="true" />
            <span>Offline</span>
          </span>
        )}
      </header>
    );
  }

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

          {onRefresh && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                hapticTap();
                onRefresh();
              }}
              disabled={refreshing}
              aria-label="Refresh latest news"
              title="Refresh news"
            >
              <RefreshCw
                size={16}
                strokeWidth={2.1}
                className={refreshing ? 'spin-icon' : undefined}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </header>
    </div>
  );
}
