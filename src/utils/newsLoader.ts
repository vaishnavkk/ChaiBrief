import type { FeedItem } from '../types/content';

const NEWS_CACHE_KEY = 'chaibrief_v1_news_cache';
const REMOTE_NEWS_URL =
  'https://raw.githubusercontent.com/vaishnavkk/ChaiBrief/main/public/data/daily-news.json';
const FETCH_TIMEOUT_MS = 6000;

export interface NewsPayload {
  updatedAt: string;
  items: FeedItem[];
}

function isValidFeedItem(value: unknown): value is FeedItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<FeedItem>;
  return (
    typeof item.id === 'string' &&
    (item.kind === 'brief' || item.kind === 'quiz') &&
    typeof item.topic === 'string' &&
    typeof item.exam === 'string' &&
    typeof item.title === 'string' &&
    typeof item.body === 'string' &&
    typeof item.date === 'string'
  );
}

function validatePayload(raw: unknown): NewsPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<NewsPayload>;
  if (typeof candidate.updatedAt !== 'string' || !Array.isArray(candidate.items)) {
    return null;
  }
  const items = candidate.items.filter(isValidFeedItem);
  if (items.length === 0) return null;
  return { updatedAt: candidate.updatedAt, items };
}

export function loadCachedNews(): NewsPayload | null {
  try {
    const raw = window.localStorage.getItem(NEWS_CACHE_KEY);
    if (!raw) return null;
    return validatePayload(JSON.parse(raw));
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout(url: string, cacheMode: RequestCache): Promise<NewsPayload | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { cache: cacheMode, signal: controller.signal });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    return validatePayload(data);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchLatestNews(bustCache = false): Promise<NewsPayload | null> {
  const query = bustCache ? `?t=${Date.now()}` : '';
  const cacheMode: RequestCache = bustCache ? 'no-store' : 'no-cache';

  // Fetch the live remote feed first on manual refresh or when online (keeps installed Android APKs fresh),
  // then fall back to the bundled local JSON for offline commutes or blocked networks.
  const canTryRemote = typeof navigator === 'undefined' || navigator.onLine;
  const remotePayload = canTryRemote
    ? await fetchJsonWithTimeout(`${REMOTE_NEWS_URL}${query}`, cacheMode)
    : null;

  const valid =
    remotePayload ??
    (await fetchJsonWithTimeout(`${import.meta.env.BASE_URL}data/daily-news.json${query}`, cacheMode));

  if (!valid) return null;

  try {
    window.localStorage.setItem(NEWS_CACHE_KEY, JSON.stringify(valid));
  } catch {
    // Ignore storage quota errors gracefully.
  }
  return valid;
}
