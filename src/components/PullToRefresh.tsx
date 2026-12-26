import { useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { RefreshCw } from 'lucide-react';
import { hapticTap } from '../utils/haptics';

const PULL_THRESHOLD = 66;
const MAX_PULL = 112;

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: ReactNode;
}

export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const startYRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (refreshing || window.scrollY > 2) return;
    startYRef.current = event.touches[0]?.clientY ?? null;
    pullingRef.current = false;
  };

  const handleTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    if (refreshing || startYRef.current === null) return;
    if (window.scrollY > 2) {
      startYRef.current = null;
      if (pullDistance > 0) setPullDistance(0);
      return;
    }

    const currentY = event.touches[0]?.clientY ?? startYRef.current;
    const rawDelta = currentY - startYRef.current;
    if (rawDelta <= 0) {
      if (pullDistance > 0) setPullDistance(0);
      return;
    }

    pullingRef.current = true;
    const damped = Math.min(MAX_PULL, rawDelta * 0.52);
    setPullDistance(damped);
  };

  const handleTouchEnd = () => {
    if (!pullingRef.current) {
      startYRef.current = null;
      return;
    }
    const reachedThreshold = pullDistance >= PULL_THRESHOLD;
    startYRef.current = null;
    pullingRef.current = false;

    if (!reachedThreshold || refreshing) {
      setPullDistance(0);
      return;
    }

    hapticTap();
    setRefreshing(true);
    setPullDistance(52);
    void onRefresh().finally(() => {
      window.setTimeout(() => {
        setRefreshing(false);
        setPullDistance(0);
      }, 360);
    });
  };

  const isVisible = refreshing || pullDistance > 8;
  const readyToRelease = pullDistance >= PULL_THRESHOLD;
  const rotation = refreshing ? 0 : Math.min(270, pullDistance * 3.2);

  return (
    <div
      className="ptr-container"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <div
        className={`ptr-indicator-wrap${isVisible ? ' ptr-indicator-wrap--active' : ''}`}
        aria-live="polite"
      >
        <div
          className="ptr-pill"
          style={{
            transform: `translateY(${isVisible ? 0 : -14}px) scale(${readyToRelease || refreshing ? 1 : 0.92})`,
          }}
        >
          <RefreshCw
            size={14}
            strokeWidth={2.3}
            className={refreshing ? 'spin-icon' : undefined}
            style={refreshing ? undefined : { transform: `rotate(${rotation}deg)` }}
            aria-hidden="true"
          />
          <span>
            {refreshing ? 'Refreshing…' : readyToRelease ? 'Release to update' : 'Pull to update'}
          </span>
        </div>
      </div>

      {children}
    </div>
  );
}
