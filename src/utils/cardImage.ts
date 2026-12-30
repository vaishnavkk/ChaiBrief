import newsEconomyImg from '../assets/images/news-economy.jpg';
import newsScienceImg from '../assets/images/news-science.jpg';
import newsSpaceImg from '../assets/images/news-space.jpg';
import topicDefenceImg from '../assets/images/topic-defence.jpg';
import topicEnglishImg from '../assets/images/topic-english.jpg';
import topicGkImg from '../assets/images/topic-gk.jpg';
import topicNewsImg from '../assets/images/topic-news.jpg';
import topicReasoningImg from '../assets/images/topic-reasoning.jpg';
import type { FeedItem } from '../types/content';

export const QUIZ_INTRO_IMAGE = topicReasoningImg;

const SPACE_RE = /\b(isro|gaganyaan|aditya|pslv|gslv|lvm3|sriharikota|satellite|orbit|supermoon|moon|lunar|solar|space|planet|astronaut|rocket|lagrange)\b/i;
const ECONOMY_RE = /\b(rbi|sebi|gst|gdp|inflation|economy|economic|bank|repo rate|rupee|finance|fiscal|budget|investment|treaty|omc|oil|debt|tax|trade|market|upi|fund|capex|export|import|imf|world bank)\b/i;
const SCIENCE_RE = /\b(science|scientific|species|dna|biology|vitamin|cell|water|earthworm|ecology|climate|vaccine|health|hospital|ph\b|alloy|brass|chemical|atom|organelle|gland|physics|hertz|sign language|dictionary|research|university)\b/i;
const DEFENCE_RE = /\b(drdo|iaf|navy|naval|army|military|missile|submarine|fighter|tejas|vikrant|brahmos|akash|nag|astra|pinaka|prithvi|kalvari|arihant|garuda|malabar|yudh|dharma guardian|vajra prahar|operation|auv|underwater|aircraft|nda|ima|ina|afa|chakra|surya kiran)\b/i;

export function getFallbackCardImage(item: FeedItem): string {
  const text = `${item.title} ${item.body}`;

  if (SPACE_RE.test(text)) return newsSpaceImg;
  if (ECONOMY_RE.test(text)) return newsEconomyImg;
  if (item.topic === 'Defence' || (item.kind === 'brief' && DEFENCE_RE.test(text))) {
    return topicDefenceImg;
  }
  if (item.kind === 'brief' && SCIENCE_RE.test(text)) {
    return newsScienceImg;
  }
  if (item.topic === 'Static GK') {
    if (SCIENCE_RE.test(text)) return newsScienceImg;
    return topicGkImg;
  }
  if (item.topic === 'Reasoning') return topicReasoningImg;
  if (item.topic === 'English') return topicEnglishImg;
  return topicNewsImg;
}

function upgradeThumbnailUrl(url: string): string {
  return url
    .replace(/\/ace\/standard\/240\//i, '/ace/standard/800/')
    .replace(/\/news\/240\//i, '/news/800/');
}

export function getCardImage(item: FeedItem): string {
  if (item.imageUrl && /^https?:\/\//i.test(item.imageUrl)) {
    return upgradeThumbnailUrl(item.imageUrl);
  }
  return getFallbackCardImage(item);
}
