import type { FeedItem, TopicTag } from '../types/content';

export const AI_PROFILE_KEY = 'chaibrief_ai_profile_v1';
const DECAY_PER_DAY = 0.94;
const MS_PER_DAY = 86_400_000;
const MAX_KEYWORDS = 60;
const MIN_KEYWORD_ABS = 0.05;
const MIN_TOPIC_SCORE = -12;
const MAX_TOPIC_SCORE = 60;
const MIN_KEYWORD_SCORE = -8;
const MAX_KEYWORD_SCORE = 40;

export const ALL_TOPICS: TopicTag[] = ['News', 'Defence', 'Static GK', 'Reasoning', 'English'];

export type SignalType =
  | 'fast_skip'
  | 'dwell_read'
  | 'quiz_answered'
  | 'saved'
  | 'review_added'
  | 'shared'
  | 'more_like_this';

export interface SignalMeta {
  isWrong?: boolean;
}

export interface AIProfile {
  version: 1;
  topicScores: Record<TopicTag, number>;
  keywordScores: Record<string, number>;
  totalSignals: number;
  lastUpdatedAt: number;
}

export interface TasteTopic {
  topic: TopicTag;
  percent: number;
  score: number;
}

export interface TasteSummary {
  totalSignals: number;
  topTopics: TasteTopic[];
}

export interface RankOptions {
  jitter?: boolean;
  nowMs?: number;
}

const SIGNAL_WEIGHTS: Record<SignalType, number> = {
  fast_skip: -0.6,
  dwell_read: 1.2,
  quiz_answered: 1.5,
  saved: 2.5,
  review_added: 2.5,
  shared: 3.5,
  more_like_this: 3.5,
};

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'has', 'have', 'had', 'not', 'but', 'its', 'into', 'over', 'under', 'after',
  'before', 'about', 'amid', 'says', 'said', 'will', 'new', 'how', 'why', 'what',
  'who', 'when', 'where', 'all', 'more', 'most', 'than', 'been', 'being', 'can',
  'may', 'set', 'sets', 'also', 'only', 'via', 'out', 'off', 'our', 'your',
  'their', 'his', 'her', 'she', 'him', 'they', 'them', 'you', 'too', 'very',
  'first', 'last', 'one', 'two', 'three', 'four', 'five', 'six', 'day', 'days',
  'year', 'years', 'daily', 'brief', 'today', 'now', 'use', 'used', 'using',
]);

let memoryProfile: AIProfile | null = null;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function createDefaultProfile(nowMs = Date.now()): AIProfile {
  return {
    version: 1,
    topicScores: {
      News: 0,
      Defence: 0,
      'Static GK': 0,
      Reasoning: 0,
      English: 0,
    },
    keywordScores: {},
    totalSignals: 0,
    lastUpdatedAt: nowMs,
  };
}

function applyTimeDecay(profile: AIProfile, nowMs: number): AIProfile {
  const elapsedMs = Math.max(0, nowMs - profile.lastUpdatedAt);
  const daysElapsed = elapsedMs / MS_PER_DAY;
  if (daysElapsed < 0.01) return profile;

  const factor = Math.pow(DECAY_PER_DAY, daysElapsed);
  const topicScores = { ...profile.topicScores };
  for (const topic of ALL_TOPICS) {
    topicScores[topic] = round2((topicScores[topic] ?? 0) * factor);
  }

  const keywordScores: Record<string, number> = {};
  for (const [key, score] of Object.entries(profile.keywordScores)) {
    const decayed = score * factor;
    if (Math.abs(decayed) >= MIN_KEYWORD_ABS) {
      keywordScores[key] = round2(decayed);
    }
  }

  return {
    ...profile,
    topicScores,
    keywordScores,
    lastUpdatedAt: nowMs,
  };
}

function pruneKeywords(keywordScores: Record<string, number>): Record<string, number> {
  const entries = Object.entries(keywordScores)
    .filter(([, score]) => Math.abs(score) >= MIN_KEYWORD_ABS)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, MAX_KEYWORDS);

  const pruned: Record<string, number> = {};
  for (const [key, score] of entries) {
    pruned[key] = round2(score);
  }
  return pruned;
}

function normalizeProfile(raw: unknown, nowMs: number): AIProfile {
  const base = createDefaultProfile(nowMs);
  if (!raw || typeof raw !== 'object') return base;
  const candidate = raw as Partial<AIProfile>;

  if (candidate.topicScores && typeof candidate.topicScores === 'object') {
    for (const topic of ALL_TOPICS) {
      const value = candidate.topicScores[topic];
      if (typeof value === 'number' && Number.isFinite(value)) {
        base.topicScores[topic] = clamp(round2(value), MIN_TOPIC_SCORE, MAX_TOPIC_SCORE);
      }
    }
  }

  if (candidate.keywordScores && typeof candidate.keywordScores === 'object') {
    const cleaned: Record<string, number> = {};
    for (const [key, value] of Object.entries(candidate.keywordScores)) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        cleaned[key] = clamp(round2(value), MIN_KEYWORD_SCORE, MAX_KEYWORD_SCORE);
      }
    }
    base.keywordScores = pruneKeywords(cleaned);
  }

  if (typeof candidate.totalSignals === 'number' && Number.isFinite(candidate.totalSignals)) {
    base.totalSignals = Math.max(0, Math.floor(candidate.totalSignals));
  }

  if (typeof candidate.lastUpdatedAt === 'number' && Number.isFinite(candidate.lastUpdatedAt)) {
    base.lastUpdatedAt = candidate.lastUpdatedAt;
  }

  return applyTimeDecay(base, nowMs);
}

export function loadAIProfile(nowMs = Date.now()): AIProfile {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(AI_PROFILE_KEY);
      if (!raw) return createDefaultProfile(nowMs);
      const parsed: unknown = JSON.parse(raw);
      return normalizeProfile(parsed, nowMs);
    } catch {
      return createDefaultProfile(nowMs);
    }
  }
  if (!memoryProfile) {
    memoryProfile = createDefaultProfile(nowMs);
  }
  memoryProfile = normalizeProfile(memoryProfile, nowMs);
  return memoryProfile;
}

function saveAIProfile(profile: AIProfile): void {
  const pruned: AIProfile = {
    ...profile,
    keywordScores: pruneKeywords(profile.keywordScores),
  };
  memoryProfile = pruned;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(AI_PROFILE_KEY, JSON.stringify(pruned));
  } catch {
    // Ignore storage quota errors gracefully.
  }
}

export function extractKeywords(item: Pick<FeedItem, 'title' | 'source'>): string[] {
  const raw = `${item.title} ${item.source ?? ''}`.toLowerCase();
  const matches = raw.match(/[a-z0-9]{3,}/g);
  if (!matches) return [];

  const unique = new Set<string>();
  for (const token of matches) {
    if (STOPWORDS.has(token)) continue;
    if (/^\d+$/.test(token)) continue;
    unique.add(token);
    if (unique.size >= 10) break;
  }
  return Array.from(unique);
}

export function recordSignal(
  item: FeedItem,
  signalType: SignalType,
  meta?: SignalMeta,
  nowMs = Date.now(),
): AIProfile {
  const profile = loadAIProfile(nowMs);
  let delta = SIGNAL_WEIGHTS[signalType] ?? 0;
  if (signalType === 'quiz_answered' && meta?.isWrong) {
    delta += 0.5;
  }

  const nextTopicScores = { ...profile.topicScores };
  nextTopicScores[item.topic] = clamp(
    round2((nextTopicScores[item.topic] ?? 0) + delta),
    MIN_TOPIC_SCORE,
    MAX_TOPIC_SCORE,
  );

  const nextKeywordScores = { ...profile.keywordScores };
  const keywords = extractKeywords(item);
  const keywordDelta = delta * 0.5;
  for (const kw of keywords) {
    nextKeywordScores[kw] = clamp(
      round2((nextKeywordScores[kw] ?? 0) + keywordDelta),
      MIN_KEYWORD_SCORE,
      MAX_KEYWORD_SCORE,
    );
  }

  const updated: AIProfile = {
    version: 1,
    topicScores: nextTopicScores,
    keywordScores: pruneKeywords(nextKeywordScores),
    totalSignals: profile.totalSignals + 1,
    lastUpdatedAt: nowMs,
  };
  saveAIProfile(updated);
  return updated;
}

function getRecencyBoost(item: FeedItem, nowMs: number): number {
  if (item.publishedAt) {
    const ts = Date.parse(item.publishedAt);
    if (Number.isFinite(ts)) {
      const ageHours = Math.max(0, (nowMs - ts) / 3_600_000);
      if (ageHours <= 24) return 2.4 - (ageHours / 24) * 1.1;
      if (ageHours <= 72) return 1.3 - ((ageHours - 24) / 48) * 0.85;
      if (ageHours <= 168) return Math.max(0, 0.45 - ((ageHours - 72) / 96) * 0.45);
      return 0;
    }
  }
  return item.kind === 'brief' ? 0.15 : 0.1;
}

function getKeywordAffinity(item: FeedItem, profile: AIProfile): number {
  const keywords = extractKeywords(item);
  if (keywords.length === 0) return 0;
  let total = 0;
  for (const kw of keywords) {
    total += profile.keywordScores[kw] ?? 0;
  }
  return clamp(total * 0.4, -2, 4);
}

interface ScoredItem {
  item: FeedItem;
  score: number;
  index: number;
}

function scoreItems(
  items: FeedItem[],
  profile: AIProfile,
  includeTopic: boolean,
  options: RankOptions,
): ScoredItem[] {
  const nowMs = options.nowMs ?? Date.now();
  const useJitter = options.jitter ?? true;

  return items.map((item, index) => {
    const topicAffinity = includeTopic ? (profile.topicScores[item.topic] ?? 0) : 0;
    const keywordAffinity = getKeywordAffinity(item, profile);
    const recencyBoost = getRecencyBoost(item, nowMs);
    const jitter = useJitter ? Math.random() * 0.25 : 0;

    return {
      item,
      score: topicAffinity + keywordAffinity + recencyBoost + jitter,
      index,
    };
  });
}

function assembleWithExploreAndDiversity(
  scored: ScoredItem[],
  profile: AIProfile,
  useExplore: boolean,
): FeedItem[] {
  const pool = [...scored].sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));
  const result: FeedItem[] = [];

  // Rank topics from lowest affinity to highest for 20% wildcard exploration.
  const topicCounts = new Map<TopicTag, number>();
  for (const entry of pool) {
    topicCounts.set(entry.item.topic, (topicCounts.get(entry.item.topic) ?? 0) + 1);
  }
  const exploreTopicOrder = [...ALL_TOPICS].sort(
    (a, b) => (profile.topicScores[a] ?? 0) - (profile.topicScores[b] ?? 0),
  );

  const pickedTopicUsage = new Map<TopicTag, number>();

  while (pool.length > 0) {
    const slot = result.length;
    const prev1 = result[slot - 1]?.topic;
    const prev2 = result[slot - 2]?.topic;
    const forbiddenTopic = prev1 && prev1 === prev2 ? prev1 : null;
    const isWildcardSlot = useExplore && (slot + 1) % 5 === 0;

    let chosenIdx = -1;

    if (isWildcardSlot) {
      // Pick from an under-explored / lower-affinity topic that respects diversity.
      const candidateTopics = [...exploreTopicOrder].sort((a, b) => {
        const scoreDiff = (profile.topicScores[a] ?? 0) - (profile.topicScores[b] ?? 0);
        const usageDiff = (pickedTopicUsage.get(a) ?? 0) - (pickedTopicUsage.get(b) ?? 0);
        return usageDiff !== 0 ? usageDiff : scoreDiff;
      });

      for (const topic of candidateTopics) {
        if (topic === forbiddenTopic) continue;
        const foundIdx = pool.findIndex((entry) => entry.item.topic === topic);
        if (foundIdx !== -1) {
          chosenIdx = foundIdx;
          break;
        }
      }
    }

    if (chosenIdx === -1 && forbiddenTopic) {
      chosenIdx = pool.findIndex((entry) => entry.item.topic !== forbiddenTopic);
    }

    if (chosenIdx === -1) {
      chosenIdx = 0;
    }

    const [chosen] = pool.splice(chosenIdx, 1);
    result.push(chosen.item);
    pickedTopicUsage.set(chosen.item.topic, (pickedTopicUsage.get(chosen.item.topic) ?? 0) + 1);
  }

  return result;
}

export function rankFeedWithAI(
  items: FeedItem[],
  seenIds: ReadonlySet<string> | string[],
  activeFilter: 'All' | 'Trending' | TopicTag = 'All',
  options: RankOptions = {},
): FeedItem[] {
  const seenSet = seenIds instanceof Set ? seenIds : new Set(seenIds);
  const profile = loadAIProfile(options.nowMs ?? Date.now());

  const trendingMatches =
    activeFilter === 'Trending'
      ? items.filter((item) => item.kind === 'brief' && item.trending)
      : [];
  const filtered =
    activeFilter === 'All'
      ? items
      : activeFilter === 'Trending'
        ? trendingMatches.length >= 4
          ? trendingMatches
          : items.filter((item) => item.kind === 'brief')
        : items.filter((item) => item.topic === activeFilter);

  const unseen = filtered.filter((item) => !seenSet.has(item.id));
  const seen = filtered.filter((item) => seenSet.has(item.id));

  if (activeFilter !== 'All') {
    const sortByScore = (a: ScoredItem, b: ScoredItem) => {
      if (activeFilter === 'Trending') {
        const tsA = a.item.publishedAt ? Date.parse(a.item.publishedAt) : 0;
        const tsB = b.item.publishedAt ? Date.parse(b.item.publishedAt) : 0;
        if (tsB !== tsA) return tsB - tsA;
      }
      return b.score !== a.score ? b.score - a.score : a.index - b.index;
    };
    const rankedUnseen = scoreItems(unseen, profile, false, options).sort(sortByScore).map((e) => e.item);
    const rankedSeen = scoreItems(seen, profile, false, options).sort(sortByScore).map((e) => e.item);
    return [...rankedUnseen, ...rankedSeen];
  }

  const rankedUnseen = assembleWithExploreAndDiversity(
    scoreItems(unseen, profile, true, options),
    profile,
    true,
  );
  const rankedSeen = assembleWithExploreAndDiversity(
    scoreItems(seen, profile, true, options),
    profile,
    false,
  );

  return [...rankedUnseen, ...rankedSeen];
}

export function getTasteSummary(nowMs = Date.now()): TasteSummary {
  const profile = loadAIProfile(nowMs);
  const rawEntries = ALL_TOPICS.map((topic) => ({
    topic,
    score: profile.topicScores[topic] ?? 0,
  }));

  const positiveEntries = rawEntries.filter((entry) => entry.score > 0);
  const baseEntries =
    positiveEntries.length > 0
      ? positiveEntries
      : rawEntries.map((entry) => {
          const minScore = Math.min(...rawEntries.map((e) => e.score));
          return { topic: entry.topic, score: entry.score - minScore + 0.1 };
        });

  const topThree = [...baseEntries].sort((a, b) => b.score - a.score).slice(0, 3);
  const total = topThree.reduce((sum, entry) => sum + entry.score, 0) || 1;

  const normalized = topThree.map((entry) => ({
    topic: entry.topic,
    score: round2(profile.topicScores[entry.topic] ?? 0),
    percent: Math.round((entry.score / total) * 100),
  }));

  const pctSum = normalized.reduce((sum, entry) => sum + entry.percent, 0);
  if (normalized.length > 0 && pctSum !== 100) {
    normalized[0].percent += 100 - pctSum;
  }

  return {
    totalSignals: profile.totalSignals,
    topTopics: normalized,
  };
}

export function resetTasteProfile(nowMs = Date.now()): AIProfile {
  const fresh = createDefaultProfile(nowMs);
  memoryProfile = fresh;
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(AI_PROFILE_KEY);
    } catch {
      // Ignore storage removal errors gracefully.
    }
  }
  return fresh;
}
