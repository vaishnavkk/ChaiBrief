import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../public/data/daily-news.json');
const FETCH_TIMEOUT_MS = 8000;
const MAX_ITEMS = 12;
const MAX_BODY_LEN = 220;

const FEEDS = [
  { url: 'https://www.thehindu.com/news/national/feeder/default.rss', source: 'The Hindu' },
  { url: 'https://www.thehindu.com/business/Economy/feeder/default.rss', source: 'The Hindu Economy' },
  { url: 'https://www.thehindu.com/sci-tech/science/feeder/default.rss', source: 'The Hindu Science' },
  { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World' },
];

const DEFENCE_RE =
  /\b(defence|defense|military|iaf|air force|navy|naval|army|drdo|isro|missile|exercise|fighter jet|submarine|aircraft carrier|brahmos|tejas)\b/i;

const AFCAT_RE =
  /\b(iaf|air force|aviation|aircraft|fighter|aerospace|isro|defence|defense|military|navy|naval|army|drdo|missile|exercise)\b/i;

const SSC_RRB_RE =
  /\b(rbi|economy|economic|gdp|inflation|budget|tax|finance|bank|repo|rupee|parliament|supreme court|constitution|bill|policy|railway|railways|train|vande bharat|kavach|science|quantum|ai|semiconductor|vaccine|climate|mission)\b/i;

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

function formatDateLabel(pubDateRaw) {
  const parsed = new Date(pubDateRaw);
  const target = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return {
    timestamp: target.getTime(),
    label: target.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
  };
}

function classifyItem(title, body, source) {
  const combined = `${title} ${body}`;
  const isDefence = DEFENCE_RE.test(combined);
  const topic = isDefence ? 'Defence' : 'News';

  let exam = 'ALL';
  if (AFCAT_RE.test(combined)) {
    exam = 'AFCAT';
  } else if (/\b(railway|railways|train|vande bharat|kavach|science|quantum|semiconductor)\b/i.test(combined)) {
    exam = 'RRB';
  } else if (SSC_RRB_RE.test(combined) || source === 'The Hindu Economy') {
    exam = 'SSC';
  }

  return { topic, exam };
}

function makeStableId(title, source) {
  const hash = createHash('sha1').update(`${source}:${normalizeTitle(title)}`).digest('hex').slice(0, 10);
  return `rss-${hash}`;
}

function parseFeedXml(xml, source) {
  const items = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);

  for (const match of itemMatches) {
    const block = match[1];
    const title = cleanText(extractTag(block, 'title'));
    const description = cleanText(extractTag(block, 'description'));
    const link = cleanText(extractTag(block, 'link'));
    const pubDate = cleanText(extractTag(block, 'pubDate'));

    if (!title || title.length < 10 || description.length < 30) continue;

    const body = trimAtWord(description, MAX_BODY_LEN);
    const { timestamp, label } = formatDateLabel(pubDate);
    const { topic, exam } = classifyItem(title, body, source);

    const safeUrl = /^https?:\/\//i.test(link) ? link : undefined;

    items.push({
      timestamp,
      item: {
        id: makeStableId(title, source),
        kind: 'brief',
        topic,
        exam,
        title,
        body,
        source,
        ...(safeUrl ? { sourceUrl: safeUrl } : {}),
        date: label,
      },
    });
  }

  return items;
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
    const parsed = parseFeedXml(xml, feed.source).sort((a, b) => b.timestamp - a.timestamp);
    console.log(`[ok] ${feed.source}: ${parsed.length} items parsed`);
    return parsed.slice(0, 8);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[skip] ${feed.source}: ${message}`);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function hasValidExistingFile() {
  if (!existsSync(OUTPUT_PATH)) return false;
  try {
    const parsed = JSON.parse(readFileSync(OUTPUT_PATH, 'utf8'));
    return Array.isArray(parsed.items) && parsed.items.length > 0;
  } catch {
    return false;
  }
}

async function main() {
  const results = await Promise.all(FEEDS.map((feed) => fetchFeed(feed)));
  const maxLen = Math.max(0, ...results.map((list) => list.length));
  const interleaved = [];
  for (let i = 0; i < maxLen; i += 1) {
    for (const list of results) {
      if (list[i]) interleaved.push(list[i]);
    }
  }

  const seen = new Set();
  const freshItems = [];
  for (const entry of interleaved) {
    const key = normalizeTitle(entry.item.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    freshItems.push(entry.item);
    if (freshItems.length >= MAX_ITEMS) break;
  }

  if (freshItems.length === 0) {
    if (hasValidExistingFile()) {
      console.warn('[fallback] all RSS feeds failed; keeping existing public/data/daily-news.json unchanged.');
      return;
    }
    throw new Error('All RSS feeds failed and no existing daily-news.json fallback was found.');
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    items: freshItems,
  };

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`[saved] wrote ${freshItems.length} items to public/data/daily-news.json`);
}

main().catch((err) => {
  console.error('[error]', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
