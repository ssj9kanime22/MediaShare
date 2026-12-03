import { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Send, Video, X } from 'lucide-react';
import { api, uploadFile } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Avatar, Button, Card, cx, useToast } from './ui.jsx';

export default function Composer({ onCreated, placeholder = "What's on your mind?" }) {
  const { user } = useAuth();
  const toast = useToast();
  const [content, setContent] = useState('');
  const [media, setMedia] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const fileRef = useRef(null);

  async function pickFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      toast.error('Files must be 8 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      const data = await uploadFile(file);
      setMedia({ url: data.url, mediaType: data.mediaType });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUploading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!content.trim() && !media) {
      toast.error('Add a message or attach a photo or video first.');
      return;
    }
    setPosting(true);
    try {
      const kind = media ? (media.mediaType === 'video' ? 'video' : 'photo') : 'text';
      const data = await api('/posts', {
        method: 'POST',
        body: {
          kind,
          content: content.trim(),
          mediaUrl: media?.url || null,
          mediaType: media?.mediaType || null,
          thumbnailUrl: media && media.mediaType !== 'video' ? media.url : null,
        },
      });
      setContent('');
      setMedia(null);
      toast.success('Posted to your feed.');
      onCreated?.(data.post);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setPosting(false);
    }
  }

  return (
    <Card className="p-4 sm:p-5">
      <form onSubmit={submit}>
        <div className="flex gap-3">
          <Avatar user={user} size={40} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <textarea
              id="composer-input"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder={placeholder}
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-[13.5px] leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-brand-300 focus:bg-white focus:ring-4 focus:ring-brand-100 focus:outline-none"
            />
            {media ? (
              <div className="relative mt-2 overflow-hidden rounded-xl border border-slate-200">
                {media.mediaType === 'video' ? (
                  <video src={media.url} controls className="max-h-64 w-full bg-black" />
                ) : (
                  <img src={media.url} alt="Attachment preview" className="max-h-64 w-full object-cover" />
                )}
                <button
                  type="button"
                  onClick={() => setMedia(null)}
                  className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-slate-900/70 text-white transition hover:bg-slate-900"
                  aria-label="Remove attachment"
                >
                  <X size={14} />
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
            onChange={pickFile}
            className="hidden"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="text-slate-500"
          >
            {uploading ? <Loader2 size={15} className="animate-spin" /> : <ImageIcon size={15} />}
            Photo
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              fileRef.current?.setAttribute('accept', 'video/mp4,video/webm,video/quicktime');
              fileRef.current?.click();
            }}
            disabled={uploading}
            className="text-slate-500"
          >
            <Video size={15} />
            Video
          </Button>
          <span className="ml-auto hidden text-[11px] text-slate-400 sm:block">{content.length}/2000</span>
          <Button type="submit" size="sm" disabled={posting || uploading} className={cx('ml-2')}>
            {posting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            Post
          </Button>
        </div>
      </form>
    </Card>
  );
}
