import { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, RefreshCw, Trophy, WifiOff } from 'lucide-react';
import { formatDuration, formatShortDate } from '../utils/dailySeed';
import {
  fetchTodayLeaderboard,
  fetchWeeklyLeaderboard,
  isLeaderboardConfigured,
  type LeaderboardRow,
  type WeeklyLeaderRow,
} from '../utils/leaderboardApi';
import { getDaysAgoKey } from '../utils/storage';

type BoardTab = 'today' | 'week';

interface LeaderboardPanelProps {
  playerId: string;
  todayKey: string;
}

export function LeaderboardPanel({ playerId, todayKey }: LeaderboardPanelProps) {
  const configured = isLeaderboardConfigured();
  const [boardTab, setBoardTab] = useState<BoardTab>('today');
  const [isOffline, setIsOffline] = useState<boolean>(() => !navigator.onLine);
  const [todayRows, setTodayRows] = useState<LeaderboardRow[]>([]);
  const [weeklyRows, setWeeklyRows] = useState<WeeklyLeaderRow[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const loadBoard = useCallback(
    async (tab: BoardTab) => {
      if (!configured || !navigator.onLine) return;
      setLoading(true);
      setError(null);
      if (tab === 'today') {
        const res = await fetchTodayLeaderboard(todayKey);
        if (res.ok) setTodayRows(res.rows);
        else setError(res.error || 'Could not load today’s board.');
      } else {
        const sinceKey = getDaysAgoKey(todayKey, 6);
        const res = await fetchWeeklyLeaderboard(sinceKey);
        if (res.ok) setWeeklyRows(res.rows);
        else setError(res.error || 'Could not load this week’s board.');
      }
      setLoading(false);
    },
    [configured, todayKey],
  );

  useEffect(() => {
    if (!configured || isOffline) return;
    void loadBoard(boardTab);
  }, [boardTab, configured, isOffline, loadBoard]);

  if (!configured) {
    return (
      <div className="empty-state panel-enter">
        <span className="empty-icon" aria-hidden="true">
          <Trophy size={22} strokeWidth={2} />
        </span>
        <h3 className="empty-title">Community Board Coming Soon</h3>
        <p className="empty-copy">
          The shared leaderboard isn’t connected in this build yet. Your daily scores and streaks are safely saved on this device.
        </p>
      </div>
    );
  }

  return (
    <div className="board-shell panel-enter">
      <div className="board-head-row">
        <span className="section-caption tabular-nums">
          {boardTab === 'today' ? `Morning Quiz · ${formatShortDate(todayKey)}` : 'Last 7 days'}
        </span>
        <button
          type="button"
          className="board-refresh-btn"
          onClick={() => void loadBoard(boardTab)}
          disabled={loading || isOffline}
          aria-label="Refresh leaderboard"
        >
          <RefreshCw size={13} strokeWidth={2.2} className={loading ? 'spin-icon' : undefined} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="segmented-control board-subtabs" role="tablist" aria-label="Leaderboard view">
        <span
          className="segment-thumb"
          aria-hidden="true"
          style={{ transform: `translateX(${boardTab === 'week' ? '100%' : '0%'})` }}
        />
        <button
          type="button"
          role="tab"
          aria-selected={boardTab === 'today'}
          className={`segment-btn${boardTab === 'today' ? ' segment-btn--active' : ''}`}
          onClick={() => setBoardTab('today')}
        >
          <span>Today</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={boardTab === 'week'}
          className={`segment-btn${boardTab === 'week' ? ' segment-btn--active' : ''}`}
          onClick={() => setBoardTab('week')}
        >
          <span>This Week</span>
        </button>
      </div>

      {isOffline ? (
        <div className="empty-state">
          <span className="empty-icon" aria-hidden="true">
            <WifiOff size={20} strokeWidth={2} />
          </span>
          <h3 className="empty-title">You’re offline</h3>
          <p className="empty-copy">Reconnect to see today’s rankings and this week’s board.</p>
        </div>
      ) : loading ? (
        <div className="feed-card board-status-card" role="status">
          <p className="empty-copy">Loading {boardTab === 'today' ? 'today’s board' : 'this week’s board'}…</p>
        </div>
      ) : error ? (
        <div className="empty-state">
          <p className="empty-copy">{error}</p>
          <button type="button" className="btn-secondary" onClick={() => void loadBoard(boardTab)}>
            <RefreshCw size={15} strokeWidth={2} />
            <span>Try again</span>
          </button>
        </div>
      ) : boardTab === 'today' ? (
        todayRows.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden="true">
              <Trophy size={22} strokeWidth={2} />
            </span>
            <h3 className="empty-title">No scores posted yet today</h3>
            <p className="empty-copy">Finish Today’s Quiz and claim the first spot on the board.</p>
          </div>
        ) : (
          <ol key="today-list" className="board-list panel-enter" aria-label="Today's top scores">
            {todayRows.map((row, idx) => {
              const isYou = row.player_id === playerId;
              return (
                <li key={row.id} className={`board-row${isYou ? ' board-row--you' : ''}`}>
                  <span className={`board-rank tabular-nums${idx < 3 ? ' board-rank--top' : ''}`}>
                    {idx === 0 ? <Trophy size={13} strokeWidth={2.4} aria-label="Rank 1" /> : idx + 1}
                  </span>
                  <div className="board-name-wrap">
                    <span className="board-name">{row.nickname}</span>
                    {isYou && <span className="board-you-tag">You</span>}
                  </div>
                  <div className="board-stats tabular-nums">
                    <strong className="board-score">
                      {row.score}/{row.total}
                    </strong>
                    <span className="board-sub">
                      <Clock size={11} strokeWidth={2} aria-hidden="true" />
                      {formatDuration(row.duration_sec)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )
      ) : weeklyRows.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon" aria-hidden="true">
            <Calendar size={22} strokeWidth={2} />
          </span>
          <h3 className="empty-title">No weekly scores yet</h3>
          <p className="empty-copy">Complete daily sprints this week to climb the weekly board.</p>
        </div>
      ) : (
        <ol key="weekly-list" className="board-list panel-enter" aria-label="This week's top scores">
          {weeklyRows.map((row, idx) => {
            const isYou = row.playerId === playerId;
            return (
              <li key={row.playerId} className={`board-row${isYou ? ' board-row--you' : ''}`}>
                <span className={`board-rank tabular-nums${idx < 3 ? ' board-rank--top' : ''}`}>
                  {idx === 0 ? <Trophy size={13} strokeWidth={2.4} aria-label="Rank 1" /> : idx + 1}
                </span>
                <div className="board-name-wrap">
                  <span className="board-name">{row.nickname}</span>
                  {isYou && <span className="board-you-tag">You</span>}
                </div>
                <div className="board-stats tabular-nums">
                  <strong className="board-score">
                    {row.totalScore}/{row.totalPossible}
                  </strong>
                  <span className="board-sub">
                    <Calendar size={11} strokeWidth={2} aria-hidden="true" />
                    {row.daysPlayed}d · <Clock size={11} strokeWidth={2} aria-hidden="true" />
                    avg {formatDuration(row.avgDurationSec)}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
