import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock, MapPin, Plus, Users, Video, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useFetch } from '../lib/useApi.js';
import { formatCount, timeAgo } from '../lib/format.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Modal,
  Spinner,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';

function whenLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function toInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function Events() {
  const toast = useToast();
  const { user } = useAuth();
  const events = useFetch('/events');
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [form, setForm] = useState(() => ({
    title: '',
    description: '',
    startsAt: toInputValue(new Date(Date.now() + 24 * 3600 * 1000)),
    location: '',
    isOnline: false,
    coverUrl: '',
  }));
  const [creating, setCreating] = useState(false);

  const list = events.data?.events || [];
  const now = Date.now();
  const upcoming = useMemo(() => list.filter((event) => new Date(event.startsAt).getTime() >= now), [list, now]);
  const past = useMemo(() => list.filter((event) => new Date(event.startsAt).getTime() < now), [list, now]);

  async function rsvp(event, status) {
    setBusyId(event.id);
    try {
      await api(`/events/${event.id}/rsvp`, { method: 'POST', body: { status } });
      events.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  async function create(event) {
    event.preventDefault();
    if (!form.title.trim()) {
      toast.error('Give your event a title.');
      return;
    }
    setCreating(true);
    try {
      await api('/events', {
        method: 'POST',
        body: {
          title: form.title.trim(),
          description: form.description.trim(),
          startsAt: new Date(form.startsAt).toISOString(),
          location: form.location.trim(),
          isOnline: form.isOnline,
          coverUrl: form.coverUrl.trim() || null,
        },
      });
      toast.success('Event created.');
      setOpen(false);
      setForm((prev) => ({ ...prev, title: '', description: '', location: '' }));
      events.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCreating(false);
    }
  }

  function EventCard({ event }) {
    const mine = event.myStatus;
    return (
      <Card className="overflow-hidden">
        <div className="relative h-28 w-full bg-gradient-to-br from-brand-500 via-brand-400 to-amber-300">
          {event.coverUrl ? <img src={event.coverUrl} alt="" className="h-full w-full object-cover" /> : null}
          <div className="absolute left-3 top-3 flex gap-1.5">
            <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10.5px] font-bold text-brand-700 backdrop-blur">
              {event.isOnline ? 'ONLINE' : 'IN PERSON'}
            </span>
            {event.myStatus ? <span className="rounded-full bg-slate-900/70 px-2 py-0.5 text-[10.5px] font-semibold text-white">{event.myStatus}</span> : null}
          </div>
        </div>
        <div className="p-4">
          <p className="text-[14px] font-semibold leading-snug text-slate-900">{event.title}</p>
          <div className="mt-1.5 space-y-1 text-[11.5px] text-slate-500">
            <p className="inline-flex items-center gap-1.5">
              <Clock size={12} /> {whenLabel(event.startsAt)}
            </p>
            <p className="inline-flex items-center gap-1.5">
              {event.isOnline ? <Video size={12} /> : <MapPin size={12} />}
              {event.location || (event.isOnline ? 'Online event' : 'Location TBA')}
            </p>
            <p className="inline-flex items-center gap-1.5">
              <Users size={12} /> {formatCount(event.attendees)} attending · {formatCount(event.going)} going
            </p>
          </div>
          {event.description ? <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-slate-600">{event.description}</p> : null}
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Avatar user={event.host} size={26} />
              <span className="text-[11.5px] text-slate-500">by {event.host?.displayName}</span>
            </div>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant={mine === 'going' ? 'primary' : 'secondary'}
                disabled={busyId === event.id}
                onClick={() => rsvp(event, mine === 'going' ? 'none' : 'going')}
              >
                {mine === 'going' ? 'Going ✓' : 'Going'}
              </Button>
              <Button
                size="sm"
                variant={mine === 'interested' ? 'primary' : 'ghost'}
                disabled={busyId === event.id}
                onClick={() => rsvp(event, mine === 'interested' ? 'none' : 'interested')}
              >
                Interested
              </Button>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[12.5px] text-slate-500">{upcoming.length} upcoming · {past.length} past</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus size={15} /> Create event
        </Button>
      </div>

      {events.loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="text-brand-500" />
        </div>
      ) : null}

      {!events.loading && !list.length ? (
        <Card>
          <EmptyState icon={CalendarDays} title="No events yet" description="Create a watch party, meetup or live session and invite your friends." action={<Button onClick={() => setOpen(true)}><Plus size={15} /> Create event</Button>} />
        </Card>
      ) : null}

      {upcoming.length ? (
        <section className="space-y-3">
          <h2 className="text-[12px] font-bold uppercase tracking-wide text-slate-400">Upcoming</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {upcoming.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      ) : null}

      {past.length ? (
        <section className="space-y-3">
          <h2 className="text-[12px] font-bold uppercase tracking-wide text-slate-400">Past</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {past.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      ) : null}

      <Modal open={open} onClose={() => setOpen(false)} title="Create an event">
        <form onSubmit={create} className="space-y-3">
          <Field label="Title" htmlFor="event-title">
            <input id="event-title" className={inputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Friday night watch party" maxLength={140} />
          </Field>
          <Field label="Description" htmlFor="event-description">
            <textarea id="event-description" rows={3} className={inputClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What is happening?" maxLength={1000} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Starts" htmlFor="event-start">
              <input id="event-start" type="datetime-local" className={inputClass} value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
            </Field>
            <Field label="Location" htmlFor="event-location">
              <input id="event-location" className={inputClass} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Riverside Studio" maxLength={140} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-[12.5px] font-medium text-slate-600">
            <input type="checkbox" checked={form.isOnline} onChange={(e) => setForm({ ...form, isOnline: e.target.checked })} className="h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand-200" />
            This is an online event
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? <Spinner /> : <Plus size={15} />} Create event
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
