export type TopicTag = 'News' | 'Defence' | 'Static GK' | 'Reasoning' | 'English';

export type ExamTag = 'SSC' | 'RRB' | 'AFCAT' | 'ALL';

export type CardKind = 'brief' | 'quiz';

export interface FeedItem {
  id: string;
  kind: CardKind;
  topic: TopicTag;
  exam: ExamTag;
  title: string;
  body: string;
  takeaway?: string;
  source?: string;
  sourceUrl?: string;
  imageUrl?: string;
  date: string;
  publishedAt?: string;
  trending?: boolean;
  question?: string;
  options?: [string, string, string, string];
  answerIndex?: number;
  explanation?: string;
}

export interface FuzzyEntry {
  id: string;
  stage: 0 | 1 | 2;
  nextReviewAt: number;
}

export interface DailyResult {
  date: string;
  score: number;
  total: number;
  durationSec: number;
  missedIds: string[];
}

export interface StreakState {
  current: number;
  best: number;
  lastCompletedDate: string | null;
}

export interface UserState {
  theme: 'light' | 'dark';
  showImages: boolean;
  hapticsEnabled: boolean;
  bookmarks: string[];
  fuzzy: Record<string, FuzzyEntry>;
  answered: Record<string, number>;
  topicWeights: Record<TopicTag, number>;
  readTodayIds: string[];
  lastReadDate: string;
  dailyHistory: Record<string, DailyResult>;
  streak: StreakState;
  playerId: string;
  nickname: string;
  submittedDates: string[];
}
