import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, Search as SearchIcon, Users, Video } from 'lucide-react';
import { useFetch } from '../lib/useApi.js';
import { Avatar, Card, EmptyState, Spinner, cx, inputClass } from '../components/ui.jsx';
import { formatCount, timeAgo } from '../lib/format.js';

/**
 * Global search reached from the header bar (/search?q=…).
 * Deep-linkable and refresh-safe: the query lives in the URL.
 */
export default function Search() {
  const [params, setParams] = useSearchParams();
  const initial = params.get('q') || '';
  const [term, setTerm] = useState(initial);
  const [submitted, setSubmitted] = useState(initial);

  useEffect(() => {
    const next = params.get('q') || '';
    setTerm(next);
    setSubmitted(next);
  }, [params]);

  const { data, loading, error } = useFetch(
    submitted ? `/search?q=${encodeURIComponent(submitted)}` : null,
    [submitted],
  );

  const users = data?.users || [];
  const posts = data?.posts || [];

  function submit(event) {
    event.preventDefault();
    const next = term.trim();
    setSubmitted(next);
    if (next) setParams({ q: next });
    else setParams({});
  }

  return (
    <div className="space-y-5">
      <Card className="animate-rise-in p-4">
        <form onSubmit={submit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <SearchIcon size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search people, videos and photos"
              aria-label="Search MediaShare"
              className={cx(inputClass, 'h-10 pl-9')}
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-r from-brand-500 to-brand-600 px-4 py-2.5 text-[12.5px] font-semibold text-white shadow-soft transition hover:brightness-105"
          >
            Search
          </button>
        </form>
      </Card>

      {!submitted ? (
        <EmptyState
          icon={SearchIcon}
          title="Search MediaShare"
          description="Find creators, videos and photos across the community."
        />
      ) : loading ? (
        <div className="grid place-items-center py-16">
          <Spinner size={26} className="text-brand-500" />
        </div>
      ) : error ? (
        <Card className="p-6 text-center">
          <p className="text-[13px] font-semibold text-slate-800">{error}</p>
        </Card>
      ) : users.length === 0 && posts.length === 0 ? (
        <EmptyState
          icon={SearchIcon}
          title={`No results for “${submitted}”`}
          description="Try a different spelling or a broader term."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <Card className="animate-rise-in p-3">
            <h2 className="mb-2 flex items-center gap-1.5 px-1 text-[12.5px] font-bold text-slate-900">
              <Users size={14} className="text-brand-500" /> People
              <span className="rounded-full bg-brand-50 px-1.5 text-[10.5px] font-semibold text-brand-700">{users.length}</span>
            </h2>
            {users.length === 0 ? (
              <p className="px-1 py-2 text-[11.5px] text-slate-500">No accounts matched.</p>
            ) : (
              <div className="space-y-1">
                {users.map((u) => (
                  <Link
                    key={u.id}
                    to={`/profile/${u.username}`}
                    className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 transition hover:bg-brand-50"
                  >
                    <Avatar user={u} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] font-semibold text-slate-800">{u.displayName}</span>
                      <span className="block truncate text-[10.5px] text-slate-500">@{u.username}</span>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card className="animate-rise-in p-3">
            <h2 className="mb-2 flex items-center gap-1.5 px-1 text-[12.5px] font-bold text-slate-900">
              <Video size={14} className="text-brand-500" /> Media
              <span className="rounded-full bg-brand-50 px-1.5 text-[10.5px] font-semibold text-brand-700">{posts.length}</span>
            </h2>
            {posts.length === 0 ? (
              <p className="px-1 py-2 text-[11.5px] text-slate-500">No videos or photos matched.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {posts.map((post) => (
                  <Link
                    key={post.id}
                    to={`/watch/${post.id}`}
                    className="group overflow-hidden rounded-xl border border-slate-200 transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <span className="block aspect-video overflow-hidden bg-slate-900">
                      {post.mediaType === 'video' ? (
                        <video src={post.mediaUrl} className="h-full w-full object-cover" muted playsInline preload="metadata" />
                      ) : (
                        <img src={post.mediaUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                      )}
                    </span>
                    <span className="block p-2">
                      <span className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-slate-800">
                        {post.content || 'Untitled upload'}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-500">
                        <Eye size={10} /> {formatCount(post.views)} · {timeAgo(post.createdAt)}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
