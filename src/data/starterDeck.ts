import type { FeedItem } from '../types/content';
import { DEFENCE_BANK } from './banks/defence';
import { ENGLISH_BANK } from './banks/english';
import { REASONING_BANK } from './banks/reasoning';
import { STATIC_GK_BANK } from './banks/staticGk';

export const STARTER_DECK: FeedItem[] = [
  ...DEFENCE_BANK,
  ...STATIC_GK_BANK,
  ...REASONING_BANK,
  ...ENGLISH_BANK,
];
