export function timeAgo(input) {
  if (!input) return '';
  const then = new Date(input).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Date.now() - then;
  if (diff < 0) {
    const ahead = -diff;
    if (ahead < 60 * 1000) return 'in a moment';
    if (ahead < 3600 * 1000) return `in ${Math.round(ahead / 60000)}m`;
    if (ahead < 86400 * 1000) return `in ${Math.round(ahead / 3600000)}h`;
    return `in ${Math.round(ahead / 86400000)}d`;
  }
  if (diff < 45 * 1000) return 'just now';
  if (diff < 3600 * 1000) return `${Math.max(1, Math.round(diff / 60000))}m ago`;
  if (diff < 86400 * 1000) return `${Math.round(diff / 3600000)}h ago`;
  if (diff < 7 * 86400 * 1000) return `${Math.round(diff / 86400000)}d ago`;
  return new Date(input).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatCount(n) {
  const value = Number(n) || 0;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(value % 1_000 === 0 ? 0 : 1)}K`;
  return String(value);
}

export function formatDuration(seconds) {
  const total = Number(seconds) || 0;
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatDateTime(input) {
  if (!input) return '';
  return new Date(input).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDay(input) {
  if (!input) return '';
  return new Date(input).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function initialsOf(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}
