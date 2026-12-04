import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Camera, Coins, LogOut, MapPin, MessageSquare, Phone, Save, Shield, User, Link2 } from 'lucide-react';
import { api, uploadFile } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { formatCount } from '../lib/format.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Spinner,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';

export default function Settings() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user, refresh, logout } = useAuth();
  const fileRef = useRef(null);
  const [form, setForm] = useState({
    displayName: '',
    bio: '',
    location: '',
    website: '',
    avatarUrl: '',
    coverUrl: '',
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(null);
  const [privacy, setPrivacy] = useState({ canCall: 'friends', canMessage: 'friends' });
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  useEffect(() => {
    if (!user) return;
    setPrivacy({
      canCall: user.privacy?.canCall || 'friends',
      canMessage: user.privacy?.canMessage || 'friends',
    });
  }, [user]);

  async function savePrivacy(next) {
    setSavingPrivacy(true);
    try {
      await api('/users/me/privacy', { method: 'PATCH', body: next });
      await refresh?.();
      toast.success('Privacy settings updated.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingPrivacy(false);
    }
  }

  function changePrivacy(key, value) {
    const next = { ...privacy, [key]: value };
    setPrivacy(next);
    savePrivacy(next);
  }

  useEffect(() => {
    if (!user) return;
    setForm({
      displayName: user.displayName || '',
      bio: user.bio || '',
      location: user.location || '',
      website: user.website || '',
      avatarUrl: user.avatarUrl || '',
      coverUrl: user.coverUrl || '',
    });
  }, [user]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await api('/users/me', { method: 'PATCH', body: form });
      toast.success('Profile updated.');
      refresh?.();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function pick(kind, event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(kind);
    try {
      const result = await uploadFile(file);
      const url = result.url || result.mediaUrl;
      setForm((prev) => ({ ...prev, [kind === 'avatar' ? 'avatarUrl' : 'coverUrl']: url }));
      await api('/users/me', {
        method: 'PATCH',
        body: { [kind === 'avatar' ? 'avatarUrl' : 'coverUrl']: url },
      });
      refresh?.();
      toast.success(kind === 'avatar' ? 'Avatar updated.' : 'Cover updated.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUploading(null);
    }
  }

  function signOut() {
    logout?.();
    navigate('/login');
  }

  if (!user) return null;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <Card className="overflow-hidden">
          <div className="relative h-32 bg-gradient-to-br from-brand-500 via-brand-400 to-amber-300">
            {form.coverUrl ? <img src={form.coverUrl} alt="" className="h-full w-full object-cover" /> : null}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 shadow-sm backdrop-blur transition hover:bg-white"
            >
              {uploading === 'cover' ? <Spinner className="text-brand-500" /> : <Camera size={13} />} Change cover
            </button>
          </div>
          <div className="px-4 pb-4">
            <div className="-mt-8 flex items-end gap-3">
              <div className="relative">
                <div className="rounded-full ring-4 ring-white">
                  <Avatar user={{ ...user, avatarUrl: form.avatarUrl }} size={64} />
                </div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="absolute -bottom-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full bg-brand-500 text-white shadow-sm transition hover:bg-brand-600"
                  aria-label="Change avatar"
                >
                  {uploading === 'avatar' ? <Spinner /> : <Camera size={12} />}
                </button>
              </div>
              <div className="min-w-0 pb-1">
                <p className="truncate text-[15px] font-semibold text-slate-900">{form.displayName || user.username}</p>
                <p className="truncate text-[12px] text-slate-500">@{user.username}</p>
              </div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick('avatar', e)} />
          </div>
        </Card>

        <Card>
          <CardHeader icon={User} title="Profile" subtitle="This is how friends see you" />
          <form onSubmit={save} className="space-y-3 px-4 pb-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Display name" htmlFor="settings-name">
                <input id="settings-name" className={inputClass} value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} maxLength={60} />
              </Field>
              <Field label="Username" htmlFor="settings-username">
                <input id="settings-username" className={cx(inputClass, 'bg-slate-50 text-slate-500')} value={`@${user.username}`} readOnly />
              </Field>
            </div>
            <Field label="Bio" htmlFor="settings-bio">
              <textarea id="settings-bio" rows={3} className={inputClass} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="Tell people what you share" maxLength={280} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Location" htmlFor="settings-location">
                <input id="settings-location" className={inputClass} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Lisbon, Portugal" maxLength={80} />
              </Field>
              <Field label="Website" htmlFor="settings-website">
                <input id="settings-website" className={inputClass} value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://" maxLength={120} />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : <Save size={14} />} Save changes
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader icon={Shield} title="Privacy and permissions" subtitle="Enforced on the server for calls and messages" />
          <div className="space-y-3 px-4 pb-4">
            {[
              ['canCall', 'Who can call me?', 'Applies to incoming voice and video calls.', Phone],
              ['canMessage', 'Who can message me?', 'Applies to new conversations and messages.', MessageSquare],
            ].map(([key, title, description, Icon]) => (
              <div key={key} className="rounded-lg bg-slate-50 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-800">
                  <Icon size={13} className="text-brand-500" /> {title}
                </p>
                <p className="mt-0.5 text-[11.5px] text-slate-500">{description}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    ['friends', 'Friends'],
                    ['everyone', 'Everyone'],
                    ['nobody', 'Nobody'],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      disabled={savingPrivacy}
                      onClick={() => changePrivacy(key, value)}
                      className={cx(
                        'rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition disabled:opacity-60',
                        privacy[key] === value
                          ? 'border-brand-300 bg-white text-brand-700 shadow-sm'
                          : 'border-slate-200 bg-white/60 text-slate-600 hover:bg-white',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <p className="text-[11px] text-slate-400">
              Friends-only is the default. Blocked or restricted senders are rejected by the API, not just hidden in the interface.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader icon={Bell} title="Notifications" subtitle="Delivery preferences" />
          <div className="space-y-2 px-4 pb-4">
            {[
              ['Friend requests', 'Get notified when someone adds you.'],
              ['Messages and calls', 'Alerts for new chats and incoming calls.'],
              ['Live and gifts', 'Know when friends go live or send coins.'],
            ].map(([title, description]) => (
              <label key={title} className="flex cursor-pointer items-start justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2.5">
                <span>
                  <span className="block text-[12.5px] font-semibold text-slate-800">{title}</span>
                  <span className="mt-0.5 block text-[11.5px] text-slate-500">{description}</span>
                </span>
                <input type="checkbox" defaultChecked className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand-200" />
              </label>
            ))}
            <p className="text-[11px] text-slate-400">In-app notifications are always on. Email delivery is not enabled in this build.</p>
          </div>
        </Card>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-[86px] xl:self-start">
        <Card>
          <CardHeader icon={Shield} title="Account" subtitle="Session and identity" />
          <div className="space-y-2 px-4 pb-4 text-[12.5px]">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-500">Role</span>
              <Badge tone={user.role === 'admin' ? 'brand' : 'slate'}>{user.role}</Badge>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="inline-flex items-center gap-1.5 text-slate-500"><Coins size={12} /> Coins</span>
              <span className="font-semibold text-slate-800">{formatCount(user.coins ?? 0)}</span>
            </div>
            {user.email ? (
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="inline-flex items-center gap-1.5 text-slate-500"><Link2 size={12} /> Email</span>
                <span className="max-w-[60%] truncate font-medium text-slate-700">{user.email}</span>
              </div>
            ) : null}
            {user.location ? (
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="inline-flex items-center gap-1.5 text-slate-500"><MapPin size={12} /> Location</span>
                <span className="max-w-[60%] truncate font-medium text-slate-700">{user.location}</span>
              </div>
            ) : null}
            <Button variant="ghost" className="w-full justify-center text-rose-600 hover:bg-rose-50" onClick={signOut}>
              <LogOut size={14} /> Sign out
            </Button>
          </div>
        </Card>
        {user.role === 'admin' ? (
          <Card className="border-brand-100 bg-brand-50/60">
            <div className="p-4">
              <p className="text-[12.5px] font-semibold text-brand-800">Admin access</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-brand-700/80">You can moderate users and reports from the admin panel.</p>
              <Button size="sm" className="mt-2.5" onClick={() => navigate('/admin')}>
                Open admin panel
              </Button>
            </div>
          </Card>
        ) : null}
      </aside>
    </div>
  );
}
