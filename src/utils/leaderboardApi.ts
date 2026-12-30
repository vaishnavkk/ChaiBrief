const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL?.trim() || '')
  .replace(/\/+$/, '')
  .replace(/\/rest\/v1$/i, '')
  .replace(/\/+$/, '');
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
const REQUEST_TIMEOUT_MS = 8000;
const LEADERBOARD_RESET_AFTER = '2026-12-30T18:20:00Z';

export function isLeaderboardConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

export interface LeaderboardRow {
  id: string;
  date_key: string;
  player_id: string;
  nickname: string;
  score: number;
  total: number;
  duration_sec: number;
  streak: number;
  created_at: string;
}

export interface WeeklyLeaderRow {
  playerId: string;
  nickname: string;
  totalScore: number;
  totalPossible: number;
  daysPlayed: number;
  avgDurationSec: number;
}

export interface SubmitScoreInput {
  dateKey: string;
  playerId: string;
  nickname: string;
  score: number;
  total: number;
  durationSec: number;
  streak: number;
}

export interface SubmitScoreResult {
  ok: boolean;
  alreadySubmitted?: boolean;
  error?: string;
}

export interface FetchBoardResult<T> {
  ok: boolean;
  rows: T[];
  error?: string;
}

function getHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_KEY,
    ...extra,
  };
  if (SUPABASE_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  }
  return headers;
}

async function logSupabaseError(action: string, response: Response): Promise<void> {
  try {
    const raw = (await response.text()).trim();
    if (!raw) {
      console.warn(`[ChaiBrief leaderboard] ${action} failed (HTTP ${response.status})`);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as { message?: string; hint?: string; code?: string };
      console.warn(
        `[ChaiBrief leaderboard] ${action} failed (HTTP ${response.status}):`,
        parsed.message || raw,
        parsed.hint ? `(${parsed.hint})` : '',
      );
    } catch {
      console.warn(`[ChaiBrief leaderboard] ${action} failed (HTTP ${response.status}):`, raw);
    }
  } catch {
    console.warn(`[ChaiBrief leaderboard] ${action} failed (HTTP ${response.status})`);
  }
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function submitDailyScore(input: SubmitScoreInput): Promise<SubmitScoreResult> {
  if (!isLeaderboardConfigured()) {
    return { ok: false, error: 'Leaderboard is not configured yet.' };
  }

  const trimmedName = input.nickname.replace(/\s+/g, ' ').trim().slice(0, 18);
  if (trimmedName.length < 2) {
    return { ok: false, error: 'Nickname must be 2–18 characters.' };
  }

  try {
    const response = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/daily_scores`, {
      method: 'POST',
      headers: getHeaders({
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      }),
      body: JSON.stringify({
        date_key: input.dateKey,
        player_id: input.playerId,
        nickname: trimmedName,
        score: input.score,
        total: input.total,
        duration_sec: input.durationSec,
        streak: input.streak,
      }),
    });

    if (response.status === 409) {
      return { ok: true, alreadySubmitted: true };
    }

    if (!response.ok) {
      await logSupabaseError('submitDailyScore', response);
      return { ok: false, error: `Could not post score (HTTP ${response.status}).` };
    }

    return { ok: true };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort ? 'Request timed out. Please try again.' : 'Could not reach the leaderboard.',
    };
  }
}

function isValidRow(raw: unknown): raw is LeaderboardRow {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Partial<LeaderboardRow>;
  return (
    typeof r.id === 'string' &&
    typeof r.date_key === 'string' &&
    typeof r.player_id === 'string' &&
    typeof r.nickname === 'string' &&
    typeof r.score === 'number' &&
    typeof r.total === 'number' &&
    typeof r.duration_sec === 'number' &&
    typeof r.streak === 'number' &&
    typeof r.created_at === 'string'
  );
}

export async function fetchTodayLeaderboard(
  dateKey: string,
): Promise<FetchBoardResult<LeaderboardRow>> {
  if (!isLeaderboardConfigured()) {
    return { ok: false, rows: [], error: 'Leaderboard is not configured yet.' };
  }

  try {
    const url =
      `${SUPABASE_URL}/rest/v1/daily_scores` +
      `?date_key=eq.${encodeURIComponent(dateKey)}` +
      `&created_at=gte.${encodeURIComponent(LEADERBOARD_RESET_AFTER)}` +
      `&order=score.desc,duration_sec.asc,created_at.asc&limit=30`;
    const response = await fetchWithTimeout(url, { headers: getHeaders() });

    if (!response.ok) {
      await logSupabaseError('fetchTodayLeaderboard', response);
      return { ok: false, rows: [], error: `Could not load board (HTTP ${response.status}).` };
    }

    const data: unknown = await response.json();
    const rows = Array.isArray(data) ? data.filter(isValidRow) : [];
    return { ok: true, rows };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      rows: [],
      error: isAbort ? 'Request timed out. Tap refresh to retry.' : 'Could not reach the leaderboard.',
    };
  }
}

export async function fetchWeeklyLeaderboard(
  sinceDateKey: string,
): Promise<FetchBoardResult<WeeklyLeaderRow>> {
  if (!isLeaderboardConfigured()) {
    return { ok: false, rows: [], error: 'Leaderboard is not configured yet.' };
  }

  try {
    const url =
      `${SUPABASE_URL}/rest/v1/daily_scores` +
      `?date_key=gte.${encodeURIComponent(sinceDateKey)}` +
      `&created_at=gte.${encodeURIComponent(LEADERBOARD_RESET_AFTER)}` +
      `&order=date_key.desc,score.desc,duration_sec.asc&limit=200`;
    const response = await fetchWithTimeout(url, { headers: getHeaders() });

    if (!response.ok) {
      await logSupabaseError('fetchWeeklyLeaderboard', response);
      return { ok: false, rows: [], error: `Could not load weekly board (HTTP ${response.status}).` };
    }

    const data: unknown = await response.json();
    const rawRows = Array.isArray(data) ? data.filter(isValidRow) : [];

    const grouped = new Map<
      string,
      {
        playerId: string;
        nickname: string;
        latestKey: string;
        totalScore: number;
        totalPossible: number;
        totalDuration: number;
        dates: Set<string>;
      }
    >();

    for (const row of rawRows) {
      const existing = grouped.get(row.player_id);
      const rowKey = `${row.date_key}#${row.created_at}`;

      if (!existing) {
        grouped.set(row.player_id, {
          playerId: row.player_id,
          nickname: row.nickname,
          latestKey: rowKey,
          totalScore: row.score,
          totalPossible: row.total,
          totalDuration: row.duration_sec,
          dates: new Set([row.date_key]),
        });
        continue;
      }

      if (rowKey > existing.latestKey) {
        existing.latestKey = rowKey;
        existing.nickname = row.nickname;
      }

      // Count at most 1 row per date_key per player (query already orders best score & fastest time first).
      if (existing.dates.has(row.date_key)) continue;
      existing.dates.add(row.date_key);
      existing.totalScore += row.score;
      existing.totalPossible += row.total;
      existing.totalDuration += row.duration_sec;
    }

    const leaders: WeeklyLeaderRow[] = Array.from(grouped.values())
      .map((entry) => {
        const daysPlayed = entry.dates.size;
        return {
          playerId: entry.playerId,
          nickname: entry.nickname,
          totalScore: entry.totalScore,
          totalPossible: entry.totalPossible,
          daysPlayed,
          avgDurationSec: Math.round(entry.totalDuration / Math.max(1, daysPlayed)),
        };
      })
      .sort((a, b) => {
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        if (a.avgDurationSec !== b.avgDurationSec) return a.avgDurationSec - b.avgDurationSec;
        return b.daysPlayed - a.daysPlayed;
      })
      .slice(0, 20);

    return { ok: true, rows: leaders };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      rows: [],
      error: isAbort ? 'Request timed out. Tap refresh to retry.' : 'Could not reach the leaderboard.',
    };
  }
}
