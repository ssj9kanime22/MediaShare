import { useMemo, useState } from 'react';
import { Clock, History as HistoryIcon, Play, Trash2 } from 'lucide-react';
import PostCard from '../components/PostCard.jsx';
import { api } from '../lib/api.js';
import { useFetch } from '../lib/useApi.js';
import { Button, Card, EmptyState, Spinner, useToast } from '../components/ui.jsx';

function dayLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Earlier';
  const today = new Date();
  const yesterday = new Date(Date.now() - 24 * 3600 * 1000);
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  if (sameDay(date, today)) return 'Today';
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}

export default function History() {
  const toast = useToast();
  const history = useFetch('/history');
  const [clearing, setClearing] = useState(false);

  const items = history.data?.items || [];
  const groups = useMemo(() => {
    const map = new Map();
    for (const item of items) {
      const key = dayLabel(item.viewedAt);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return [...map.entries()];
  }, [items]);

  async function clearAll() {
    if (!items.length) return;
    setClearing(true);
    try {
      await api('/history', { method: 'DELETE' });
      toast.success('Watch history cleared.');
      history.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-500">
          <Clock size={13} /> {items.length} recently viewed item{items.length === 1 ? '' : 's'}
        </p>
        <Button variant="ghost" onClick={clearAll} disabled={clearing || !items.length} className="text-rose-600 hover:bg-rose-50">
          {clearing ? <Spinner /> : <Trash2 size={14} />} Clear history
        </Button>
      </div>

      {history.loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="text-brand-500" />
        </div>
      ) : null}

      {!history.loading && !items.length ? (
        <Card>
          <EmptyState
            icon={HistoryIcon}
            title="Your history is empty"
            description="Videos and posts you open will be listed here so you can pick up where you left off."
          />
        </Card>
      ) : null}

      {groups.map(([label, groupItems]) => (
        <section key={label} className="space-y-2.5">
          <h2 className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wide text-slate-400">
            {label}
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">{groupItems.length}</span>
          </h2>
          <div className="space-y-2.5">
            {groupItems.map((item) => (
              <div key={item.id} className="relative">
                <div className="pointer-events-none absolute right-3 top-3 z-10">
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                    <Play size={9} /> {item.historyKind || 'viewed'}
                  </span>
                </div>
                <PostCard post={item} compact onChange={history.reload} onDelete={history.reload} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
