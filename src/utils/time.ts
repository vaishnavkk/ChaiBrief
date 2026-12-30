export function formatRelativeTime(publishedAt?: string, fallbackDate?: string): string {
  if (publishedAt) {
    const ts = Date.parse(publishedAt);
    if (Number.isFinite(ts)) {
      const diffMs = Math.max(0, Date.now() - ts);
      const mins = Math.floor(diffMs / 60_000);
      if (mins < 2) return 'Just now';
      if (mins < 60) return `${mins}m ago`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `${hours}h ago`;
      if (hours < 48) return 'Yesterday';
    }
  }
  return fallbackDate || 'Today';
}

export function formatUpdatedAgo(iso?: string): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const diffMs = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 2) return 'Updated just now';
  if (mins < 60) return `Updated ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Updated ${hours}h ago`;
  return 'Updated today';
}
