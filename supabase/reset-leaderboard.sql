-- Run this once in your Supabase Dashboard -> SQL Editor to wipe all old leaderboard entries
-- and start fresh for ChaiBrief v1.2+.

TRUNCATE TABLE public.daily_scores;

-- Optional sanity check (should return 0):
SELECT COUNT(*) AS remaining_rows FROM public.daily_scores;
