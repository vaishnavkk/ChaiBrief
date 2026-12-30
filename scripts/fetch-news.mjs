import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../public/data/daily-news.json');
const FETCH_TIMEOUT_MS = 8500;
const ENRICH_TIMEOUT_MS = 4500;
const FRESH_PICK_LIMIT = 18;
const MAX_PER_SOURCE = 4;
const MAX_ARCHIVE_ITEMS = 48;
const MAX_BODY_LEN = 500;
const RECENT_WINDOW_MS = 36 * 60 * 60 * 1000;
const TRENDING_WINDOW_MS = 10 * 60 * 60 * 1000;
const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

const FEEDS = [
  { url: 'https://www.thehindu.com/news/national/feeder/default.rss', source: 'The Hindu' },
  { url: 'https://www.thehindu.com/news/international/feeder/default.rss', source: 'The Hindu World' },
  { url: 'https://www.thehindu.com/business/Economy/feeder/default.rss', source: 'The Hindu Economy' },
  { url: 'https://www.thehindu.com/sci-tech/science/feeder/default.rss', source: 'The Hindu Science' },
  { url: 'https://www.livemint.com/rss/news', source: 'Livemint', isTrendingFeed: true },
  { url: 'https://feeds.feedburner.com/ndtvnews-top-stories', source: 'NDTV', isTrendingFeed: true },
  { url: 'https://feeds.bbci.co.uk/news/world/asia/india/rss.xml', source: 'BBC India' },
  { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World' },
  { url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', source: 'PIB India' },
];

const NOISE_RE =
  /\b(murder\w*|arrested|rape\w*|robbery|theft|killed in crash|road accident|box office|bollywood|trailer|movie review|horoscope|astrology|celebrity|dating|divorce|viral video|traffic jam|bigg boss|biopic|cylinder|stabbed|shot dead|suicide|found dead)\b/i;

const BOILERPLATE_RE =
  /\b(subscribe|sign up|cookie|javascript|read the full|premium article|newsletter|all rights reserved|follow us on|whatsapp channel|download the app|copyright|advertisement)\b/i;

const DEFENCE_SPACE_RE =
  /\b(drdo|isro|iaf|indian navy|indian army|missile|submarine|fighter|satellite|orbit|defence|defense|joint exercise|agni|brahmos|tejas|vikrant|radar|hypersonic|spacecraft|gaganyaan|lunar)\b/i;

const GOVERNANCE_RE =
  /\b(prime minister|pm modi|president|union minister|cabinet|foundation stone|scheme|yojana|mission|parliament|lok sabha|rajya sabha|bill|act|supreme court|constitution|election commission|niti aayog|railway|corridor|expressway|metro)\b|\binaugurat/i;

const ECONOMY_SUMMITS_RE =
  /\b(rbi|repo rate|gdp|inflation|upi|sebi|imf|world bank|brics|g20|g7|un\b|unesco|gi tag|bilateral|mou|summit|nobel|padma|bharat ratna|arjuna|khel ratna|appointed|chief justice|budget|sensex|nifty|gold|rupee)\b/i;

const DEFENCE_TOPIC_RE =
  /\b(defence|defense|military|drdo|isro|iaf|air force|navy|naval|indian army|army|missile|submarine|fighter|agni|brahmos|tejas|vikrant|radar|hypersonic|joint exercise)\b/i;

const AFCAT_RE =
  /\b(iaf|air force|aviation|aircraft|fighter|aerospace|isro|drdo|defence|defense|military|navy|naval|army|missile|exercise)\b/i;

const SSC_RRB_RE =
  /\b(rbi|economy|economic|gdp|inflation|budget|tax|finance|bank|repo rate|rupee|parliament|supreme court|constitution|bill|policy|railway|railways|train|vande bharat|kavach|science|quantum|ai|semiconductor|vaccine|climate|mission|scheme|yojana)\b/i;

const TITLE_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'after', 'over', 'into', 'amid',
  'says', 'said', 'india', 'indian', 'new', 'how', 'why', 'what', 'who', 'will', 'has',
  'have', 'are', 'was', 'were', 'not', 'but', 'its', 'more', 'most', 'out', 'all', 'set',
  'sets', 'on', 'in', 'to', 'of', 'by', 'at', 'as', 'is', 'be', 'it', 'news', 'top',
]);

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
  // Decode entities BEFORE stripping tags so double-encoded HTML tags are cleanly removed.
  let text = decodeEntities(unwrapCdata(raw));
  text = text.replace(/<(script|style|figure|figcaption|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  text = text.replace(/<[^>]*>/g, ' ');
  text = decodeEntities(text).replace(/<[^>]*>/g, ' ');
  return text
    .replace(/Account subscription benefits alongside Premium Stories,?\s*Editorials,?\s*Opinions and more\.\s*Unlock these with Subscription\s*/gi, '')
    .replace(/Image source,?\s*[^.]{0,40}\.?/gi, ' ')
    .replace(/\b(Read more|Continue reading|Click here to read more|Also Read\s*:.*$)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function trimAtWord(text, maxLen = MAX_BODY_LEN) {
  if (text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen);
  const sentenceEndRe = /[.!?](?=\s|$)/g;
  let bestSentenceEnd = -1;
  let match;
  while ((match = sentenceEndRe.exec(sliced)) !== null) {
    if (match.index >= Math.floor(maxLen * 0.45)) {
      bestSentenceEnd = match.index + 1;
    }
  }
  if (bestSentenceEnd > 0) {
    return sliced.slice(0, bestSentenceEnd).trim();
  }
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

function titleTokenSet(title) {
  const tokens = normalizeTitle(title)
    .split(' ')
    .filter((w) => w.length >= 3 && !TITLE_STOPWORDS.has(w));
  return new Set(tokens);
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function formatDateInfo(pubDateRaw, nowMs = Date.now()) {
  const parsed = new Date(pubDateRaw);
  const rawTs = Number.isNaN(parsed.getTime()) ? nowMs : parsed.getTime();
  const safeTs = rawTs > nowMs ? nowMs : rawTs;
  const target = new Date(safeTs);
  return {
    timestamp: safeTs,
    publishedAt: target.toISOString(),
    label: target.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
  };
}

function scoreItem(title, body, source, isTrendingFeed) {
  const combined = `${title} ${body}`;
  let score = 0;
  if (DEFENCE_SPACE_RE.test(combined)) score += 4;
  if (GOVERNANCE_RE.test(combined)) score += 3;
  if (ECONOMY_SUMMITS_RE.test(combined)) score += 3;
  if (source === 'PIB India') score += 2;
  if (isTrendingFeed) score += 1;
  if (body.length >= 240) score += 1;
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

function buildTakeaway(title, body, topic, exam, source) {
  const combined = `${title} ${body}`;
  if (DEFENCE_SPACE_RE.test(combined)) {
    return `Key takeaway · ${exam === 'ALL' ? 'Defence & Space' : `${exam} Defence & Space`} — check agency, system & strategic impact.`;
  }
  if (/\b(aviation|sustainable aviation fuel|corsia|climate|emissions|carbon)\b/i.test(combined)) {
    return `Key takeaway · Environment & Aviation — note target year & policy body.`;
  }
  if (/\b(nobel|padma|bharat ratna|arjuna|khel ratna|gi tag|award|prize|honour)\b/i.test(combined)) {
    return `Key takeaway · Awards & Honours — note winner, category & citation.`;
  }
  if (/\b(brics|g20|g7|un\b|united nations|unesco|summit|bilateral|mou|diplomatic|nato)\b/i.test(combined)) {
    return `Key takeaway · International Affairs — note key nations, forum & stance.`;
  }
  if (/\b(rbi|repo rate|gdp|inflation|upi|sebi|budget|tax|finance|rupee|imf|world bank|economy|sensex|nifty|gold)\b/i.test(combined)) {
    return `Key takeaway · Economy — track key figures & regulator.`;
  }
  if (/\b(railway|railways|vande bharat|kavach|corridor|expressway|metro|highway|port|airport)\b/i.test(combined)) {
    return `Key takeaway · Infrastructure — note route, agency & milestone.`;
  }
  if (/\b(lok sabha|rajya sabha|parliament|bill|act|yojana|scheme|supreme court|constitution|election commission|niti aayog|cabinet|union minister)\b/i.test(combined)) {
    return `Key takeaway · Polity & Schemes — note ministry & core objective.`;
  }
  if (/\b(quantum|semiconductor|vaccine|ai|genome|species|telescope|study|scientist)\b/i.test(combined)) {
    return `Key takeaway · Sci-Tech — note mission, institution & impact.`;
  }
  return `Key takeaway · ${topic} · ${source} — tap below for full context.`;
}

function makeStableId(title, source) {
  const hash = createHash('sha1').update(`${source}:${normalizeTitle(title)}`).digest('hex').slice(0, 10);
  return `rss-${hash}`;
}

function extractImageUrl(block) {
  const mediaMatch = block.match(/<media:(?:content|thumbnail)\b[^>]*\burl=["'](https:\/\/[^"']+)["']/i);
  if (mediaMatch) return decodeEntities(mediaMatch[1]);

  const enclosureMatch = block.match(
    /<enclosure\b[^>]*\btype=["']image\/[^"']*["'][^>]*\burl=["'](https:\/\/[^"']+)["']/i,
  );
  if (enclosureMatch) return decodeEntities(enclosureMatch[1]);

  const enclosureRevMatch = block.match(
    /<enclosure\b[^>]*\burl=["'](https:\/\/[^"']+)["'][^>]*\btype=["']image\/[^"']*["']/i,
  );
  if (enclosureRevMatch) return decodeEntities(enclosureRevMatch[1]);

  const rawContent = `${extractTag(block, 'content:encoded')} ${extractTag(block, 'description')}`;
  const imgMatch = decodeEntities(unwrapCdata(rawContent)).match(/<img\b[^>]*\bsrc=["'](https:\/\/[^"']+)["']/i);
  if (imgMatch) return decodeEntities(imgMatch[1]);

  return undefined;
}

function extractRichestBody(block, title, source) {
  const description = cleanText(extractTag(block, 'description'));
  const contentEncoded = cleanText(extractTag(block, 'content:encoded'));

  let chosen = description;
  if (contentEncoded.length > description.length + 40) {
    chosen = contentEncoded.startsWith(title)
      ? contentEncoded.slice(title.length).trim()
      : contentEncoded;
  }

  if (chosen.length < 40) {
    return source === 'PIB India'
      ? `Official press release from ${source}. Open Read full story for complete official details.`
      : '';
  }

  return trimAtWord(chosen, MAX_BODY_LEN);
}

async function enrichShortSummary(entry) {
  const item = entry.item;
  if (item.body.length >= 340 || !item.sourceUrl) return entry;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ENRICH_TIMEOUT_MS);
  try {
    const res = await fetch(item.sourceUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      },
    });
    if (!res.ok) return entry;
    const html = await res.text();
    const withoutChrome = html.replace(/<(header|footer|nav|aside|script|style|form)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    const articleChunk = (
      withoutChrome.match(/<article\b[\s\S]*?<\/article>/i)?.[0] ||
      withoutChrome.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ||
      withoutChrome
    ).slice(0, 90000);
    const paragraphs = [];
    for (const match of articleChunk.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
      const cleaned = cleanText(match[1]);
      if (cleaned.length < 65 || cleaned.length > 600 || BOILERPLATE_RE.test(cleaned)) continue;
      if (/^(updated|published|edited by|photo:|by\s+[a-z\s]{2,24}$|also read|watch:|listen:)/i.test(cleaned)) continue;
      if (paragraphs.some((p) => p === cleaned)) continue;
      paragraphs.push(cleaned);
      if (paragraphs.join(' ').length >= 390 || paragraphs.length >= 4) break;
    }
    const combined = paragraphs.join(' ');
    if (combined.length > item.body.length + 50) {
      return {
        ...entry,
        item: {
          ...item,
          body: trimAtWord(combined, MAX_BODY_LEN),
        },
      };
    }
  } catch {
    // Keep original RSS summary cleanly if enrichment times out or fails.
  } finally {
    clearTimeout(timer);
  }
  return entry;
}

function parseFeedXml(xml, feed) {
  const items = [];
  let droppedNoise = 0;
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);

  for (const match of itemMatches) {
    const block = match[1];
    const title = cleanText(extractTag(block, 'title'));
    const link = cleanText(extractTag(block, 'link'));
    const pubDate = cleanText(extractTag(block, 'pubDate'));
    const imageUrl = extractImageUrl(block);

    if (!title || title.length < 12) continue;

    const body = extractRichestBody(block, title, feed.source);
    if (!body) continue;

    if (NOISE_RE.test(`${title} ${body}`)) {
      droppedNoise += 1;
      continue;
    }

    const { timestamp, publishedAt, label } = formatDateInfo(pubDate);
    const { topic, exam } = classifyItem(title, body, feed.source);
    const takeaway = buildTakeaway(title, body, topic, exam, feed.source);
    const score = scoreItem(title, body, feed.source, Boolean(feed.isTrendingFeed));
    const safeUrl = /^https?:\/\//i.test(link) ? link : undefined;

    items.push({
      score,
      timestamp,
      source: feed.source,
      isTrendingFeed: Boolean(feed.isTrendingFeed),
      tokens: titleTokenSet(title),
      item: {
        id: makeStableId(title, feed.source),
        kind: 'brief',
        topic,
        exam,
        title,
        body,
        takeaway,
        source: feed.source,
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
        'User-Agent': 'ChaiBriefBot/1.2 (+https://github.com/vaishnavkk/ChaiBrief)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const xml = await response.text();
    const { items, droppedNoise } = parseFeedXml(xml, feed);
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

function deduplicateAndMarkTrending(candidates, nowMs) {
  const clusters = [];

  for (const entry of candidates) {
    const match = clusters.find((cluster) => jaccardSimilarity(cluster.tokens, entry.tokens) >= 0.36);
    if (match) {
      match.sources.add(entry.source);
      match.anyTrendingFeed = match.anyTrendingFeed || entry.isTrendingFeed;
      match.bestScore = Math.max(match.bestScore, entry.score);
      const entryQuality = entry.item.body.length + (entry.item.imageUrl ? 120 : 0);
      const bestQuality = match.best.item.body.length + (match.best.item.imageUrl ? 120 : 0);
      if (entryQuality > bestQuality) {
        if (!entry.item.imageUrl && match.best.item.imageUrl) {
          entry.item.imageUrl = match.best.item.imageUrl;
        }
        match.best = entry;
      } else if (!match.best.item.imageUrl && entry.item.imageUrl) {
        match.best.item.imageUrl = entry.item.imageUrl;
      }
      continue;
    }

    clusters.push({
      tokens: entry.tokens,
      sources: new Set([entry.source]),
      anyTrendingFeed: entry.isTrendingFeed,
      bestScore: entry.score,
      best: entry,
    });
  }

  return clusters.map((cluster) => {
    const entry = cluster.best;
    const ageMs = nowMs - entry.timestamp;
    const isTrending =
      cluster.sources.size >= 2 ||
      (cluster.anyTrendingFeed && ageMs <= TRENDING_WINDOW_MS && cluster.bestScore >= 2) ||
      (ageMs <= TRENDING_WINDOW_MS && cluster.bestScore >= 4);

    return {
      ...entry,
      score: cluster.bestScore + (cluster.sources.size >= 2 ? 3 : 0),
      item: {
        ...entry.item,
        ...(isTrending ? { trending: true } : {}),
      },
    };
  });
}

function selectTopFresh(candidates, nowMs) {
  const clustered = deduplicateAndMarkTrending(candidates, nowMs);
  const recentCutoff = nowMs - RECENT_WINDOW_MS;
  const byRecency = (a, b) => (b.timestamp !== a.timestamp ? b.timestamp - a.timestamp : b.score - a.score);
  const bySignalThenRecency = (a, b) => (b.score !== a.score ? b.score - a.score : b.timestamp - a.timestamp);

  const recentTrending = clustered
    .filter((entry) => entry.timestamp >= recentCutoff && entry.item.trending)
    .sort(byRecency);
  const recentHigh = clustered
    .filter((entry) => entry.timestamp >= recentCutoff && !entry.item.trending && entry.score >= 2)
    .sort(byRecency);
  const recentFallback = clustered
    .filter((entry) => entry.timestamp >= recentCutoff && !entry.item.trending && entry.score < 2)
    .sort(byRecency);
  const olderHigh = clustered
    .filter((entry) => entry.timestamp < recentCutoff && entry.score >= 2)
    .sort(bySignalThenRecency);

  const ordered = [...recentTrending, ...recentHigh, ...recentFallback, ...olderHigh];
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

  return selected.sort(byRecency);
}

function getItemTimestamp(item) {
  const dateIso = typeof item?.publishedAt === 'string' ? item.publishedAt : null;
  const ts = dateIso ? Date.parse(dateIso) : NaN;
  return Number.isFinite(ts) ? ts : 0;
}

function mergeArchive(freshItems, existing, nowMs) {
  const cutoffMs = nowMs - FIVE_DAYS_MS;
  const seenTitles = new Set();
  const seenIds = new Set();
  const merged = [];

  const pushIfFresh = (item) => {
    if (!item || typeof item.id !== 'string' || typeof item.title !== 'string') return;
    if (/<a\s+href=|<ol>|<li>/i.test(item.body || '')) return;
    if (NOISE_RE.test(`${item.title} ${item.body || ''}`)) return;
    const titleKey = normalizeTitle(item.title);
    if (!titleKey || seenTitles.has(titleKey) || seenIds.has(item.id)) return;

    const ts = getItemTimestamp(item);
    if (ts > 0 && ts < cutoffMs) return;

    seenTitles.add(titleKey);
    seenIds.add(item.id);
    const cleanedBody = cleanText(item.body || '');
    merged.push({ item: { ...item, body: cleanedBody }, ts });
  };

  for (const item of freshItems) pushIfFresh(item);
  for (const item of existing.items) {
    if (getItemTimestamp(item) > 0) pushIfFresh(item);
  }

  return merged
    .sort((a, b) => b.ts - a.ts)
    .slice(0, MAX_ARCHIVE_ITEMS)
    .map((entry) => entry.item);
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

  const nowMs = Date.now();
  const rawSelected = selectTopFresh(candidates, nowMs);
  const enrichedSelected = await Promise.all(rawSelected.map((entry) => enrichShortSummary(entry)));
  const freshItems = enrichedSelected.map((entry) => entry.item);
  const archivedItems = mergeArchive(freshItems, existing, nowMs);

  const payload = {
    updatedAt: new Date(nowMs).toISOString(),
    items: archivedItems,
  };

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  const trendingCount = enrichedSelected.filter((e) => e.item.trending).length;
  const avgLen = Math.round(freshItems.reduce((sum, item) => sum + item.body.length, 0) / Math.max(1, freshItems.length));
  console.log(
    `[saved] selected ${freshItems.length} fresh (${trendingCount} trending, avg body ${avgLen}ch); archive total: ${archivedItems.length} items`,
  );
  enrichedSelected.slice(0, 6).forEach((entry, idx) => {
    console.log(
      `  #${idx + 1} [${entry.item.date} | ${entry.item.trending ? 'TREND' : 'fresh'} | ${entry.source} | ${entry.item.body.length}ch] ${entry.item.title}`,
    );
  });
}

main().catch((err) => {
  console.error('[error]', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
