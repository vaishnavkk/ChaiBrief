import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../public/data/daily-news.json');
const FETCH_TIMEOUT_MS = 8000;
const FRESH_PICK_LIMIT = 12;
const MAX_PER_SOURCE = 4;
const MAX_ARCHIVE_ITEMS = 40;
const MAX_BODY_LEN = 220;
const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

const FEEDS = [
  { url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', source: 'PIB India' },
  { url: 'https://www.thehindu.com/news/national/feeder/default.rss', source: 'The Hindu' },
  { url: 'https://www.thehindu.com/business/Economy/feeder/default.rss', source: 'The Hindu Economy' },
  { url: 'https://www.thehindu.com/sci-tech/science/feeder/default.rss', source: 'The Hindu Science' },
  { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World' },
];

const NOISE_RE =
  /\b(murder|arrested|rape|robbery|theft|killed in crash|road accident|box office|bollywood|trailer|movie review|horoscope|astrology|celebrity|dating|divorce|viral video|traffic jam)\b/i;

const DEFENCE_SPACE_RE =
  /\b(drdo|isro|iaf|indian navy|indian army|missile|submarine|fighter|satellite|orbit|defence|defense|joint exercise|agni|brahmos|tejas|vikrant|radar|hypersonic)\b/i;

const GOVERNANCE_RE =
  /\b(prime minister|pm modi|president|union minister|cabinet|foundation stone|launched|scheme|yojana|mission|parliament|bill|act|supreme court|constitution|election commission|niti aayog|railway|corridor|expressway|metro)\b|\binaugurat/i;

const ECONOMY_SUMMITS_RE =
  /\b(rbi|repo rate|gdp|inflation|upi|sebi|imf|world bank|brics|g20|g7|un|unesco|gi tag|bilateral|mou|summit|nobel|padma|bharat ratna|arjuna|khel ratna|appointed|chief justice)\b/i;

const DEFENCE_TOPIC_RE =
  /\b(defence|defense|military|drdo|isro|iaf|air force|navy|naval|indian army|army|missile|submarine|fighter|agni|brahmos|tejas|vikrant|radar|hypersonic|joint exercise)\b/i;

const AFCAT_RE =
  /\b(iaf|air force|aviation|aircraft|fighter|aerospace|isro|drdo|defence|defense|military|navy|naval|army|missile|exercise)\b/i;

const SSC_RRB_RE =
  /\b(rbi|economy|economic|gdp|inflation|budget|tax|finance|bank|repo rate|rupee|parliament|supreme court|constitution|bill|policy|railway|railways|train|vande bharat|kavach|science|quantum|ai|semiconductor|vaccine|climate|mission|scheme|yojana)\b/i;

function unwrapCdata(raw) {
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1');
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => {
      const num = Number(code);
      return Number.isFinite(num) ? String.fromCodePoint(num) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const num = Number.parseInt(hex, 16);
      return Number.isFinite(num) ? String.fromCodePoint(num) : '';
    });
}

function cleanText(raw) {
  if (!raw) return '';
  const withoutCdata = unwrapCdata(raw);
  const withoutTags = withoutCdata.replace(/<[^>]*>/g, ' ');
  return decodeEntities(withoutTags).replace(/\s+/g, ' ').trim();
}

function trimAtWord(text, maxLen = MAX_BODY_LEN) {
  if (text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[.,;:\-–—\s]+$/, '')}…`;
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(re);
  return match ? match[1] : '';
}

function normalizeTitle(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function formatDateInfo(pubDateRaw) {
  const parsed = new Date(pubDateRaw);
  const target = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return {
    timestamp: target.getTime(),
    publishedAt: target.toISOString(),
    label: target.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
  };
}

function scoreItem(title, body, source) {
  const combined = `${title} ${body}`;
  let score = 0;
  if (DEFENCE_SPACE_RE.test(combined)) score += 4;
  if (GOVERNANCE_RE.test(combined)) score += 3;
  if (ECONOMY_SUMMITS_RE.test(combined)) score += 3;
  if (source === 'PIB India') score += 2;
  return score;
}

function classifyItem(title, body, source) {
  const combined = `${title} ${body}`;
  const topic = DEFENCE_TOPIC_RE.test(combined) ? 'Defence' : 'News';

  let exam = 'ALL';
  if (AFCAT_RE.test(combined)) {
    exam = 'AFCAT';
  } else if (/\b(railway|railways|train|vande bharat|kavach|science|quantum|semiconductor)\b/i.test(combined)) {
    exam = 'RRB';
  } else if (SSC_RRB_RE.test(combined) || source === 'The Hindu Economy' || source === 'PIB India') {
    exam = 'SSC';
  }

  return { topic, exam };
}

function makeStableId(title, source) {
  const hash = createHash('sha1').update(`${source}:${normalizeTitle(title)}`).digest('hex').slice(0, 10);
  return `rss-${hash}`;
}

function extractImageUrl(block) {
  const mediaMatch = block.match(/<media:(?:content|thumbnail)\b[^>]*\burl=["'](https?:\/\/[^"']+)["']/i);
  if (mediaMatch) return decodeEntities(mediaMatch[1]);

  const enclosureMatch = block.match(
    /<enclosure\b[^>]*\btype=["']image\/[^"']*["'][^>]*\burl=["'](https?:\/\/[^"']+)["']/i,
  );
  if (enclosureMatch) return decodeEntities(enclosureMatch[1]);

  const enclosureRevMatch = block.match(
    /<enclosure\b[^>]*\burl=["'](https?:\/\/[^"']+)["'][^>]*\btype=["']image\/[^"']*["']/i,
  );
  if (enclosureRevMatch) return decodeEntities(enclosureRevMatch[1]);

  const rawContent = `${extractTag(block, 'content:encoded')} ${extractTag(block, 'description')}`;
  const imgMatch = unwrapCdata(rawContent).match(/<img\b[^>]*\bsrc=["'](https?:\/\/[^"']+)["']/i);
  if (imgMatch) return decodeEntities(imgMatch[1]);

  return undefined;
}

function parseFeedXml(xml, source) {
  const items = [];
  let droppedNoise = 0;
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);

  for (const match of itemMatches) {
    const block = match[1];
    const title = cleanText(extractTag(block, 'title'));
    const description = cleanText(extractTag(block, 'description'));
    const link = cleanText(extractTag(block, 'link'));
    const pubDate = cleanText(extractTag(block, 'pubDate'));
    const imageUrl = extractImageUrl(block);

    if (!title || title.length < 10) continue;
    if (source !== 'PIB India' && description.length < 30) continue;

    if (NOISE_RE.test(`${title} ${description}`)) {
      droppedNoise += 1;
      continue;
    }

    const bodyText =
      description.length >= 15
        ? description
        : `Official press release from ${source}. Open Read for full details.`;
    const body = trimAtWord(bodyText, MAX_BODY_LEN);
    const { timestamp, publishedAt, label } = formatDateInfo(pubDate);
    const { topic, exam } = classifyItem(title, body, source);
    const score = scoreItem(title, body, source);
    const safeUrl = /^https?:\/\//i.test(link) ? link : undefined;

    items.push({
      score,
      timestamp,
      source,
      item: {
        id: makeStableId(title, source),
        kind: 'brief',
        topic,
        exam,
        title,
        body,
        source,
        ...(safeUrl ? { sourceUrl: safeUrl } : {}),
        ...(imageUrl ? { imageUrl } : {}),
        date: label,
        publishedAt,
      },
    });
  }

  return { items, droppedNoise };
}

async function fetchFeed(feed) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(feed.url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ChaiBriefBot/1.0 (+https://github.com/vaishnavkk/ChaiBrief)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const xml = await response.text();
    const { items, droppedNoise } = parseFeedXml(xml, feed.source);
    console.log(`[ok] ${feed.source}: ${items.length} kept (${droppedNoise} noise dropped)`);
    return items;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[skip] ${feed.source}: ${message}`);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function readExistingArchive() {
  if (!existsSync(OUTPUT_PATH)) return { updatedAt: null, items: [] };
  try {
    const parsed = JSON.parse(readFileSync(OUTPUT_PATH, 'utf8'));
    return {
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
      items: Array.isArray(parsed.items) ? parsed.items : [],
    };
  } catch {
    return { updatedAt: null, items: [] };
  }
}

function selectTopFresh(candidates) {
  const highSignal = candidates
    .filter((entry) => entry.score >= 2)
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : b.timestamp - a.timestamp));
  const fallback = candidates
    .filter((entry) => entry.score < 2)
    .sort((a, b) => b.timestamp - a.timestamp);

  const ordered = [...highSignal, ...fallback];
  const seenTitles = new Set();
  const seenIds = new Set();
  const sourceCounts = new Map();
  const selected = [];

  for (const entry of ordered) {
    const titleKey = normalizeTitle(entry.item.title);
    if (!titleKey || seenTitles.has(titleKey) || seenIds.has(entry.item.id)) continue;

    const currentCount = sourceCounts.get(entry.source) ?? 0;
    if (currentCount >= MAX_PER_SOURCE) continue;

    seenTitles.add(titleKey);
    seenIds.add(entry.item.id);
    sourceCounts.set(entry.source, currentCount + 1);
    selected.push(entry);

    if (selected.length >= FRESH_PICK_LIMIT) break;
  }

  return selected;
}

function mergeArchive(freshItems, existing, nowMs) {
  const cutoffMs = nowMs - FIVE_DAYS_MS;
  const seenTitles = new Set();
  const seenIds = new Set();
  const merged = [];

  const pushIfFresh = (item, fallbackIso) => {
    if (!item || typeof item.id !== 'string' || typeof item.title !== 'string') return;
    const titleKey = normalizeTitle(item.title);
    if (!titleKey || seenTitles.has(titleKey) || seenIds.has(item.id)) return;

    const dateIso = typeof item.publishedAt === 'string' ? item.publishedAt : fallbackIso;
    const ts = dateIso ? Date.parse(dateIso) : NaN;
    if (Number.isFinite(ts) && ts < cutoffMs) return;

    seenTitles.add(titleKey);
    seenIds.add(item.id);
    merged.push(item);
  };

  for (const item of freshItems) pushIfFresh(item, null);
  for (const item of existing.items) pushIfFresh(item, existing.updatedAt);

  return merged.slice(0, MAX_ARCHIVE_ITEMS);
}

async function main() {
  const existing = readExistingArchive();
  const results = await Promise.all(FEEDS.map((feed) => fetchFeed(feed)));
  const candidates = results.flat();

  if (candidates.length === 0) {
    if (existing.items.length > 0) {
      console.warn('[fallback] all RSS feeds failed; keeping existing public/data/daily-news.json unchanged.');
      return;
    }
    throw new Error('All RSS feeds failed and no existing daily-news.json fallback was found.');
  }

  const selected = selectTopFresh(candidates);
  const freshItems = selected.map((entry) => entry.item);
  const nowMs = Date.now();
  const archivedItems = mergeArchive(freshItems, existing, nowMs);

  const payload = {
    updatedAt: new Date(nowMs).toISOString(),
    items: archivedItems,
  };

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  console.log(
    `[saved] selected ${freshItems.length} fresh (${selected.filter((e) => e.score >= 2).length} score>=2); archive total: ${archivedItems.length} items`,
  );
  selected.slice(0, 5).forEach((entry, idx) => {
    console.log(`  #${idx + 1} [score ${entry.score} | ${entry.item.topic} | ${entry.source}] ${entry.item.title}`);
  });
}

main().catch((err) => {
  console.error('[error]', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
