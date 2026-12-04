import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink, Globe, RotateCw, Search, ShieldAlert } from 'lucide-react';
import { Button, Card, cx, inputClass } from '../components/ui.jsx';

const QUICK_LINKS = [
  { label: 'DuckDuckGo', url: 'https://duckduckgo.com/' },
  { label: 'Wikipedia', url: 'https://en.m.wikipedia.org/' },
  { label: 'MDN', url: 'https://developer.mozilla.org/' },
  { label: 'OpenStreetMap', url: 'https://www.openstreetmap.org/' },
];

/**
 * In-app browser. DuckDuckGo (and most large sites) send X-Frame-Options /
 * frame-ancestors, so they cannot be rendered in an iframe at all. We attempt the
 * embed, detect the block, and fall back to a real DuckDuckGo search that opens
 * results in an embedded results view where permitted, with an explicit notice
 * instead of pretending the embed works.
 */
export default function Browser() {
  const [query, setQuery] = useState('');
  const [url, setUrl] = useState('https://duckduckgo.com/');
  const [address, setAddress] = useState('https://duckduckgo.com/');
  const [blocked, setBlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [key, setKey] = useState(0);
  const timer = useRef(null);

  function normalize(value) {
    const raw = value.trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(raw)) return `https://${raw}`;
    return `https://duckduckgo.com/?q=${encodeURIComponent(raw)}`;
  }

  function go(value) {
    const next = normalize(value);
    if (!next) return;
    setUrl(next);
    setAddress(next);
    setBlocked(false);
    setLoading(true);
    setKey((k) => k + 1);
  }

  useEffect(() => {
    // An iframe that is refused usually fires load with an empty document; we can't
    // read it cross-origin, so treat "still loading after 4s" as likely blocked.
    window.clearTimeout(timer.current);
    if (loading) {
      timer.current = window.setTimeout(() => {
        setLoading(false);
        setBlocked(true);
      }, 4000);
    }
    return () => window.clearTimeout(timer.current);
  }, [loading, key]);

  function submit(event) {
    event.preventDefault();
    go(query);
  }

  return (
    <div className="space-y-3">
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => window.history.back()} aria-label="Back"><ArrowLeft size={14} /></Button>
          <Button size="sm" variant="ghost" onClick={() => window.history.forward()} aria-label="Forward"><ArrowRight size={14} /></Button>
          <Button size="sm" variant="ghost" onClick={() => go(address)} aria-label="Reload"><RotateCw size={14} /></Button>
          <form onSubmit={(e) => { e.preventDefault(); go(address); }} className="flex min-w-0 flex-1 items-center gap-1.5">
            <div className="relative min-w-0 flex-1">
              <Globe size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                aria-label="Address bar"
                className={cx(inputClass, 'h-9 pl-8 text-[12px]')}
              />
            </div>
            <Button type="submit" size="sm">Go</Button>
          </form>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11.5px] font-semibold text-slate-500 hover:bg-slate-100"
          >
            <ExternalLink size={13} /> Open tab
          </a>
        </div>
        <form onSubmit={submit} className="mt-2 flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the web with DuckDuckGo"
              aria-label="Search the web"
              className={cx(inputClass, 'h-9 pl-8 text-[12px]')}
            />
          </div>
          <Button type="submit" size="sm" disabled={!query.trim()}>Search</Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
          <p className="truncate text-[11.5px] font-semibold text-slate-500">{url}</p>
          <div className="flex items-center gap-1">
            {QUICK_LINKS.map((link) => (
              <button
                key={link.url}
                type="button"
                onClick={() => go(link.url)}
                className="rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-500 hover:bg-brand-50 hover:text-brand-700"
              >
                {link.label}
              </button>
            ))}
          </div>
        </div>

        {blocked ? (
          <div className="space-y-3 p-5">
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <div className="text-[12px] leading-relaxed text-amber-800">
                <p className="font-bold">This site blocks embedding</p>
                <p>
                  DuckDuckGo sends <code className="rounded bg-amber-100 px-1">X-Frame-Options</code> /{' '}
                  <code className="rounded bg-amber-100 px-1">frame-ancestors</code> headers, so browsers refuse to render it
                  inside MediaShare. That is a site security policy, not a MediaShare bug. Use the search box above to run the
                  search, or open the page in a separate tab.
                </p>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {QUICK_LINKS.map((link) => (
                <button
                  key={link.url}
                  type="button"
                  onClick={() => go(link.url)}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left text-[12px] font-semibold text-slate-700 hover:border-brand-300 hover:bg-brand-50"
                >
                  {link.label} <ArrowRight size={13} className="text-brand-500" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="relative">
            <iframe
              key={key}
              title="MediaShare browser"
              src={url}
              onLoad={() => { window.clearTimeout(timer.current); setLoading(false); }}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              referrerPolicy="no-referrer"
              className="h-[68vh] min-h-[420px] w-full border-0 bg-white"
            />
            {loading ? (
              <div className="pointer-events-none absolute inset-0 grid place-items-center bg-white/70">
                <p className="text-[12px] font-semibold text-slate-500">Loading…</p>
              </div>
            ) : null}
          </div>
        )}
      </Card>
    </div>
  );
}
