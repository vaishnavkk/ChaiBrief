import type { FeedItem } from '../types/content';

const NEWS_CACHE_KEY = 'chaibrief_v1_news_cache';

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

export async function fetchLatestNews(bustCache = false): Promise<NewsPayload | null> {
  try {
    const query = bustCache ? `?t=${Date.now()}` : '';
    const response = await fetch(`${import.meta.env.BASE_URL}data/daily-news.json${query}`, {
      cache: bustCache ? 'no-store' : 'no-cache',
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    const valid = validatePayload(data);
    if (!valid) return null;
    try {
      window.localStorage.setItem(NEWS_CACHE_KEY, JSON.stringify(valid));
    } catch {
      // Ignore storage quota errors gracefully.
    }
    return valid;
  } catch {
    return null;
  }
}
