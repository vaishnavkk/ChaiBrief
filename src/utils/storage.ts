import type { DailyResult, FeedItem, FuzzyEntry, StreakState, TopicTag, UserState } from '../types/content';

const STORAGE_KEY = 'chaibrief_v1_state';
const DAY_MS = 24 * 60 * 60 * 1000;
export const STAGE_DAYS: Record<0 | 1 | 2, number> = { 0: 1, 1: 3, 2: 7 };

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d - 1);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function generatePlayerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 18);
}

export function createDefaultState(): UserState {
  return {
    theme: 'light',
    showImages: true,
    hapticsEnabled: true,
    bookmarks: [],
    fuzzy: {},
    answered: {},
    topicWeights: {
      News: 0,
      Defence: 0,
      'Static GK': 0,
      Reasoning: 0,
      English: 0,
    },
    readTodayIds: [],
    lastReadDate: getTodayKey(),
    dailyHistory: {},
    streak: {
      current: 0,
      best: 0,
      lastCompletedDate: null,
    },
    playerId: generatePlayerId(),
    nickname: '',
    submittedDates: [],
  };
}

function normalizeStreak(raw: unknown): StreakState {
  if (!raw || typeof raw !== 'object') {
    return { current: 0, best: 0, lastCompletedDate: null };
  }
  const candidate = raw as Partial<StreakState>;
  const current = typeof candidate.current === 'number' && Number.isFinite(candidate.current) ? Math.max(0, candidate.current) : 0;
  const best = typeof candidate.best === 'number' && Number.isFinite(candidate.best) ? Math.max(current, candidate.best) : current;
  const lastCompletedDate = typeof candidate.lastCompletedDate === 'string' ? candidate.lastCompletedDate : null;
  return { current, best, lastCompletedDate };
}

export function loadState(): UserState {
  const fallback = createDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UserState>;
    const today = getTodayKey();
    const isSameDay = parsed.lastReadDate === today;
    const playerId =
      typeof parsed.playerId === 'string' && parsed.playerId.trim().length > 0
        ? parsed.playerId.trim()
        : fallback.playerId;

    const boardResetFlag = 'chaibrief_board_reset_v2';
    let needsBoardReset = false;
    try {
      if (!window.localStorage.getItem(boardResetFlag)) {
        needsBoardReset = true;
        window.localStorage.setItem(boardResetFlag, '1');
      }
    } catch {
      // Ignore storage access errors.
    }

    return {
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      showImages: typeof parsed.showImages === 'boolean' ? parsed.showImages : true,
      hapticsEnabled: typeof parsed.hapticsEnabled === 'boolean' ? parsed.hapticsEnabled : true,
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks.filter((id) => typeof id === 'string') : [],
      fuzzy: parsed.fuzzy && typeof parsed.fuzzy === 'object' ? (parsed.fuzzy as Record<string, FuzzyEntry>) : {},
      answered:
        parsed.answered && typeof parsed.answered === 'object' ? (parsed.answered as Record<string, number>) : {},
      topicWeights: {
        ...fallback.topicWeights,
        ...(parsed.topicWeights && typeof parsed.topicWeights === 'object' ? parsed.topicWeights : {}),
      },
      readTodayIds: isSameDay && Array.isArray(parsed.readTodayIds) ? parsed.readTodayIds : [],
      lastReadDate: today,
      dailyHistory: needsBoardReset
        ? {}
        : parsed.dailyHistory && typeof parsed.dailyHistory === 'object'
          ? (parsed.dailyHistory as Record<string, DailyResult>)
          : {},
      streak: needsBoardReset ? { current: 0, best: 0, lastCompletedDate: null } : normalizeStreak(parsed.streak),
      playerId,
      nickname: normalizeNickname(parsed.nickname),
      submittedDates: needsBoardReset
        ? []
        : Array.isArray(parsed.submittedDates)
          ? parsed.submittedDates.filter((d) => typeof d === 'string')
          : [],
    };
  } catch {
    return fallback;
  }
}

export function saveState(state: UserState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy mode errors gracefully.
  }
}

function addReadToday(state: UserState, id: string): Pick<UserState, 'readTodayIds' | 'lastReadDate'> {
  const today = getTodayKey();
  const base = state.lastReadDate === today ? state.readTodayIds : [];
  if (base.includes(id)) {
    return { readTodayIds: base, lastReadDate: today };
  }
  return { readTodayIds: [...base, id], lastReadDate: today };
}

export function toggleBookmark(state: UserState, id: string): UserState {
  const exists = state.bookmarks.includes(id);
  const bookmarks = exists ? state.bookmarks.filter((item) => item !== id) : [...state.bookmarks, id];
  return {
    ...state,
    bookmarks,
    ...addReadToday(state, id),
  };
}

export function markFuzzy(state: UserState, id: string): UserState {
  const nextEntry: FuzzyEntry = {
    id,
    stage: 0,
    nextReviewAt: Date.now() + STAGE_DAYS[0] * DAY_MS,
  };
  return {
    ...state,
    fuzzy: { ...state.fuzzy, [id]: nextEntry },
    ...addReadToday(state, id),
  };
}

export function toggleFuzzy(state: UserState, id: string): UserState {
  if (state.fuzzy[id]) {
    const nextFuzzy = { ...state.fuzzy };
    delete nextFuzzy[id];
    return {
      ...state,
      fuzzy: nextFuzzy,
      ...addReadToday(state, id),
    };
  }
  return markFuzzy(state, id);
}

export function advanceFuzzy(state: UserState, id: string): UserState {
  const current = state.fuzzy[id];
  if (!current) return state;

  if (current.stage === 2) {
    const nextFuzzy = { ...state.fuzzy };
    delete nextFuzzy[id];
    return {
      ...state,
      fuzzy: nextFuzzy,
      ...addReadToday(state, id),
    };
  }

  const nextStage = (current.stage + 1) as 1 | 2;
  return {
    ...state,
    fuzzy: {
      ...state.fuzzy,
      [id]: {
        id,
        stage: nextStage,
        nextReviewAt: Date.now() + STAGE_DAYS[nextStage] * DAY_MS,
      },
    },
    ...addReadToday(state, id),
  };
}

export function recordAnswer(state: UserState, item: FeedItem, optionIndex: number): UserState {
  const isWrong = typeof item.answerIndex === 'number' && optionIndex !== item.answerIndex;
  const baseState: UserState = {
    ...state,
    answered: { ...state.answered, [item.id]: optionIndex },
    ...addReadToday(state, item.id),
  };
  if (isWrong && !state.fuzzy[item.id]) {
    return markFuzzy(baseState, item.id);
  }
  return baseState;
}

export function boostTopic(state: UserState, topic: TopicTag): UserState {
  const current = state.topicWeights[topic] ?? 0;
  return {
    ...state,
    topicWeights: {
      ...state.topicWeights,
      [topic]: current + 1,
    },
  };
}

export function recordDailySprint(state: UserState, result: DailyResult): UserState {
  const nextFuzzy = { ...state.fuzzy };
  const nextReviewAt = Date.now() + STAGE_DAYS[0] * DAY_MS;

  for (const missedId of result.missedIds) {
    if (!nextFuzzy[missedId]) {
      nextFuzzy[missedId] = { id: missedId, stage: 0, nextReviewAt };
    }
  }

  const alreadyCompleted = Boolean(state.dailyHistory[result.date]);
  if (alreadyCompleted) {
    return {
      ...state,
      fuzzy: nextFuzzy,
    };
  }

  const { lastCompletedDate } = state.streak;
  let nextCurrent = 1;
  if (lastCompletedDate === result.date) {
    nextCurrent = state.streak.current > 0 ? state.streak.current : 1;
  } else if (lastCompletedDate === getYesterdayKey(result.date)) {
    nextCurrent = state.streak.current + 1;
  }

  return {
    ...state,
    fuzzy: nextFuzzy,
    dailyHistory: {
      ...state.dailyHistory,
      [result.date]: result,
    },
    streak: {
      current: nextCurrent,
      best: Math.max(state.streak.best, nextCurrent),
      lastCompletedDate: result.date,
    },
  };
}

export function setNickname(state: UserState, name: string): UserState {
  return {
    ...state,
    nickname: normalizeNickname(name),
  };
}

export function markDateSubmitted(state: UserState, dateKey: string): UserState {
  if (state.submittedDates.includes(dateKey)) return state;
  return {
    ...state,
    submittedDates: [...state.submittedDates, dateKey],
  };
}

export function getDaysAgoKey(dateKey: string, daysAgo: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(y, m - 1, d - daysAgo);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}
