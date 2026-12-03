import { useMemo, useState } from 'react';
import { Bookmark, Film, Image as ImageIcon, Library as LibraryIcon, Upload } from 'lucide-react';
import PostCard from '../components/PostCard.jsx';
import Segmented from '../components/Segmented.jsx';
import { useFetch } from '../lib/useApi.js';
import { Card, EmptyState, Spinner, StatCard } from '../components/ui.jsx';

export default function Library() {
  const library = useFetch('/library');
  const [tab, setTab] = useState('saved');

  const saved = library.data?.saved || [];
  const uploads = library.data?.uploads || [];
  const active = tab === 'saved' ? saved : uploads;

  const counts = useMemo(
    () => ({
      videos: uploads.filter((post) => post.mediaType === 'video' || post.kind !== 'post').length,
      images: uploads.filter((post) => post.mediaType === 'image').length,
    }),
    [uploads],
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard icon={Bookmark} label="Saved" value={saved.length} hint="posts in your library" />
        <StatCard icon={Film} label="Videos" value={counts.videos} hint="from your uploads" />
        <StatCard icon={ImageIcon} label="Photos" value={counts.images} hint="from your uploads" />
      </div>

      <div className="flex items-center justify-between gap-2">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'saved', label: `Saved (${saved.length})` },
            { value: 'uploads', label: `My uploads (${uploads.length})` },
          ]}
        />
        {library.loading ? <Spinner className="text-brand-500" /> : null}
      </div>

      {!library.loading && !active.length ? (
        <Card>
          <EmptyState
            icon={tab === 'saved' ? Bookmark : Upload}
            title={tab === 'saved' ? 'Nothing saved yet' : 'No uploads yet'}
            description={
              tab === 'saved'
                ? 'Tap the bookmark on any post to keep it here for later.'
                : 'Share a photo or video from Home and it will appear in your library.'
            }
          />
        </Card>
      ) : null}

      <div className="space-y-3">
        {active.map((post) => (
          <PostCard key={`${tab}-${post.id}`} post={post} onChange={library.reload} onDelete={library.reload} />
        ))}
      </div>

      {!library.loading && active.length ? (
        <p className="pb-2 text-center text-[11.5px] text-slate-400">
          <LibraryIcon size={12} className="mr-1 inline" />
          {active.length} item{active.length === 1 ? '' : 's'} in {tab === 'saved' ? 'your saved library' : 'your uploads'}
        </p>
      ) : null}
    </div>
  );
}
