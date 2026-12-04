import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  CheckCheck,
  ChevronDown,
  Clapperboard,
  Coins,
  Gamepad2,
  Globe,
  Hammer,
  History as HistoryIcon,
  Home,
  Library as LibraryIcon,
  LogOut,
  Menu,
  MessageSquare,
  Phone,
  Play,
  Radio,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { Avatar, Badge, Button, Spinner, cx, useClickOutside, useToast } from './ui.jsx';
import { FloatingLive, useLiveFloat } from '../lib/liveFloat.jsx';

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/friends', label: 'Friends', icon: Users, badge: 'friends' },
  { to: '/inbox', label: 'Inbox', icon: MessageSquare, badge: 'messages' },
  { to: '/calls', label: 'Calls', icon: Phone },
  { to: '/videos', label: 'Video Feed', icon: Clapperboard },
  { to: '/live', label: 'Live Streaming', icon: Radio },
  { to: '/games', label: 'Games', icon: Gamepad2 },
  { to: '/trade', label: 'Trade / Coins', icon: Coins },
  { to: '/library', label: 'Library', icon: LibraryIcon },
  { to: '/history', label: 'History', icon: HistoryIcon },
  { to: '/events', label: 'Events', icon: CalendarDays },
  { to: '/browser', label: 'Browser', icon: Globe },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

const TITLES = {
  '/': 'Home',
  '/friends': 'Friends',
  '/inbox': 'Inbox',
  '/calls': 'Calls',
  '/videos': 'Video Feed',
  '/live': 'Live Streaming',
  '/games': 'Games',
  '/trade': 'Trade / Coins',
  '/library': 'Library',
  '/history': 'History',
  '/events': 'Events',
  '/browser': 'Browser',
  '/settings': 'Settings',
  '/admin': 'Admin Panel',
  '/editor': 'Video Editor',
  '/followers': 'Followers',
  '/following': 'Following',
  '/search': 'Search',
};

function titleFor(pathname) {
  if (TITLES[pathname]) return TITLES[pathname];
  if (pathname.startsWith('/live/')) return 'Live';
  if (pathname.startsWith('/watch/')) return 'Video';
  if (pathname.startsWith('/u/')) return 'Profile';
  if (pathname.startsWith('/editor')) return 'Video Editor';
  return 'MediaShare';
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5 px-1">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 via-brand-400 to-amber-300 text-white shadow-sm shadow-brand-500/30">
        <Play size={16} fill="currentColor" strokeWidth={0} />
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-bold leading-tight tracking-tight text-slate-900">MediaShare</span>
        <span className="block text-[10.5px] leading-tight text-slate-500">Share Media with Friends</span>
      </span>
    </Link>
  );
}

function NavList({ onNavigate, badges }) {
  const { isCeo } = useAuth();
  return (
    <nav className="space-y-0.5">
      <p className="px-3 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Workspace</p>
      {NAV.map((item) => {
        const count = item.badge ? badges[item.badge] || 0 : 0;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cx(
                'group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition',
                isActive
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
              )
            }
          >
            {({ isActive }) => (
              <>
                <item.icon size={17} className={isActive ? 'text-brand-500' : 'text-slate-400 group-hover:text-slate-500'} />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {count > 0 ? (
                  <span className="rounded-full bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{count}</span>
                ) : null}
              </>
            )}
          </NavLink>
        );
      })}
      {isCeo ? (
        <NavLink
          to="/admin"
          onClick={onNavigate}
          className={({ isActive }) =>
            cx(
              'mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition',
              isActive ? 'bg-amber-100 text-amber-800' : 'text-amber-700 hover:bg-amber-50',
            )
          }
        >
          <Hammer size={17} />
          Admin Panel
        </NavLink>
      ) : null}
    </nav>
  );
}

function SidebarFooter({ onNavigate }) {
  const { user, isCeo, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useClickOutside(ref, () => setOpen(false));

  if (!user) return null;

  return (
    <div className="relative mt-auto border-t border-slate-100 px-2 pb-2 pt-2" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-slate-50"
      >
        <Avatar user={user} size={34} ring />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 truncate text-[12.5px] font-semibold text-slate-800">
            {user.displayName}
            {isCeo ? <Hammer size={12} className="shrink-0 text-amber-500" /> : null}
          </span>
          <span className="block truncate text-[11px] text-slate-500">@{user.username}</span>
        </span>
        <ChevronDown size={14} className={cx('text-slate-400 transition', open && 'rotate-180')} />
      </button>
      {open ? (
        <div className="absolute bottom-[58px] left-2 right-2 z-30 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          <Link
            to={`/u/${user.username}`}
            onClick={() => { setOpen(false); onNavigate?.(); }}
            className="flex items-center gap-2 px-3 py-2 text-[12.5px] text-slate-700 hover:bg-slate-50"
          >
            <UserIcon size={14} /> My profile
          </Link>
          <Link
            to="/settings"
            onClick={() => { setOpen(false); onNavigate?.(); }}
            className="flex items-center gap-2 px-3 py-2 text-[12.5px] text-slate-700 hover:bg-slate-50"
          >
            <SettingsIcon size={14} /> Settings
          </Link>
          {isCeo ? (
            <Link
              to="/admin"
              onClick={() => { setOpen(false); onNavigate?.(); }}
              className="flex items-center gap-2 px-3 py-2 text-[12.5px] font-semibold text-amber-700 hover:bg-amber-50"
            >
              <Hammer size={14} /> Admin Panel
            </Link>
          ) : null}
          <button
            type="button"
            onClick={async () => {
              setOpen(false);
              await logout();
              navigate('/login');
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-[12.5px] text-rose-600 hover:bg-rose-50"
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Notifications({ onNavigate }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const ref = useRef(null);
  const { unreadNotifications, refresh } = useAuth();
  const navigate = useNavigate();
  useClickOutside(ref, () => setOpen(false));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api('/notifications');
      setItems(data.notifications || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  async function markAll() {
    try {
      await api('/notifications/read-all', { method: 'POST' });
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      refresh?.();
    } catch {
      /* the badge simply stays until the next refresh */
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        className="relative grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
      >
        <Bell size={16} />
        {unreadNotifications > 0 ? (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand-500 px-1 text-[9.5px] font-bold text-white">
            {unreadNotifications > 9 ? '9+' : unreadNotifications}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-40 w-[320px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2.5">
            <p className="text-[12.5px] font-semibold text-slate-800">Notifications</p>
            <button type="button" onClick={markAll} className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 hover:text-brand-700">
              <CheckCheck size={12} /> Mark all read
            </button>
          </div>
          <div className="max-h-[340px] overflow-y-auto">
            {loading ? (
              <div className="grid place-items-center py-8"><Spinner className="text-brand-500" /></div>
            ) : items.length === 0 ? (
              <p className="px-3 py-8 text-center text-[12px] text-slate-500">Nothing new right now.</p>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={async () => {
                    try {
                      await api(`/notifications/${n.id}/read`, { method: 'POST' });
                    } catch { /* non-blocking */ }
                    setOpen(false);
                    if (n.link) navigate(n.link);
                    refresh?.();
                  }}
                  className={cx(
                    'flex w-full items-start gap-2 border-b border-slate-50 px-3 py-2.5 text-left transition hover:bg-slate-50',
                    !n.read && 'bg-brand-50/40',
                  )}
                >
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" style={{ opacity: n.read ? 0.25 : 1 }} />
                  <span className="min-w-0">
                    <span className="block text-[12px] leading-snug text-slate-700">{n.body}</span>
                    <span className="mt-0.5 block text-[10.5px] text-slate-400">{n.type}</span>
                  </span>
                </button>
              ))
            )}
          </div>
          <button
            type="button"
            onClick={() => { setOpen(false); onNavigate?.(); navigate('/friends'); }}
            className="w-full border-t border-slate-100 py-2 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-50"
          >
            Open Friends
          </button>
        </div>
      ) : null}
    </div>
  );
}

function RewardPing() {
  const { user, patchUser, refresh } = useAuth();
  const toast = useToast();
  const timer = useRef(null);

  useEffect(() => {
    if (!user) return undefined;

    async function ping() {
      try {
        const data = await api('/activity', { method: 'POST' });
        if (data?.awarded > 0) {
          patchUser({ coins: data.balance });
          toast.success(`+${data.awarded} coins for staying active`);
          refresh?.();
        }
      } catch {
        /* rewards resume on the next tick */
      }
    }

    // The server owns the 5-minute clock, so extra tabs cannot double-award.
    // 120s (not 60s) plus a hidden-tab guard stops background tabs from firing a
    // steady stream of POSTs, which is what tripped the proxy rate limiter.
    timer.current = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      ping();
    }, 120 * 1000);
    return () => clearInterval(timer.current);
  }, [user?.id, patchUser, refresh, toast]);

  return null;
}

function ProfileMenu() {
  const { user, isCeo, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useClickOutside(ref, () => setOpen(false));

  if (!user) return null;

  const item = 'flex items-center gap-2 px-3 py-2 text-[12.5px] transition';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-1 rounded-xl p-0.5 transition hover:bg-slate-50"
      >
        <Avatar user={user} size={34} ring />
        <ChevronDown size={13} className={cx('text-slate-400 transition-transform duration-200', open && 'rotate-180')} />
      </button>
      {open ? (
        <div
          role="menu"
          className="animate-menu-in absolute right-0 top-11 z-40 w-[240px] origin-top-right overflow-hidden rounded-2xl border border-slate-200 bg-white py-1 shadow-2xl"
        >
          <div className="flex items-center gap-2.5 border-b border-slate-100 px-3 py-2.5">
            <Avatar user={user} size={32} />
            <div className="min-w-0">
              <p className="flex items-center gap-1 truncate text-[12.5px] font-semibold text-slate-800">
                {user.displayName}
                {isCeo ? <Hammer size={11} className="shrink-0 text-amber-500" /> : null}
              </p>
              <p className="truncate text-[11px] text-slate-500">@{user.username}</p>
            </div>
          </div>
          <Link
            role="menuitem"
            to={`/u/${user.username}`}
            onClick={() => setOpen(false)}
            className={cx(item, 'text-slate-700 hover:bg-slate-50')}
          >
            <UserIcon size={14} /> My profile
          </Link>
          <Link
            role="menuitem"
            to={`/u/${user.username}/followers`}
            onClick={() => setOpen(false)}
            className={cx(item, 'text-slate-700 hover:bg-slate-50')}
          >
            <Users size={14} /> Followers &amp; following
          </Link>
          <Link
            role="menuitem"
            to="/settings"
            onClick={() => setOpen(false)}
            className={cx(item, 'text-slate-700 hover:bg-slate-50')}
          >
            <SettingsIcon size={14} /> Settings
          </Link>
          {isCeo ? (
            <Link
              role="menuitem"
              to="/admin"
              onClick={() => setOpen(false)}
              className={cx(item, 'font-semibold text-amber-700 hover:bg-amber-50')}
            >
              <Hammer size={14} /> Admin Panel
            </Link>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              setOpen(false);
              await logout();
              navigate('/login');
            }}
            className={cx(item, 'w-full text-rose-600 hover:bg-rose-50')}
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function AppShell({ children }) {
  const { user, loading, unreadMessages, friendRequests, isCeo } = useAuth();
  const [drawer, setDrawer] = useState(false);
  const [query, setQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const { mini } = useLiveFloat();

  useEffect(() => {
    setDrawer(false);
  }, [location.pathname]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-white">
        <Spinner size={28} className="text-brand-500" />
      </div>
    );
  }

  const badges = { messages: unreadMessages, friends: friendRequests };

  function submitSearch(event) {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;
    navigate(`/search?q=${encodeURIComponent(q)}`);
    setQuery('');
  }

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <RewardPing />
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-slate-100 bg-white px-3 pb-2 pt-4 lg:flex">
        <Brand />
        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <NavList badges={badges} />
        </div>
        <SidebarFooter />
      </aside>

      {/* Mobile drawer */}
      {drawer ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <div className="relative flex h-full w-[268px] flex-col border-r border-slate-100 bg-white px-3 pb-2 pt-4">
            <div className="flex items-center justify-between">
              <Brand />
              <button type="button" onClick={() => setDrawer(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close menu">
                <X size={18} />
              </button>
            </div>
            <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
              <NavList onNavigate={() => setDrawer(false)} badges={badges} />
            </div>
            <SidebarFooter onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      ) : null}

      <div className={cx('lg:pl-[248px]', mini && 'pb-0')}>
        <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/95 backdrop-blur">
          <div className="flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-5">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 lg:hidden"
              aria-label="Open menu"
            >
              <Menu size={17} />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-slate-900">{titleFor(location.pathname)}</h1>
            </div>
            <form onSubmit={submitSearch} className="ml-auto hidden min-w-0 flex-1 max-w-[380px] md:block">
              <div className="relative">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search people, videos, events…"
                  aria-label="Search MediaShare"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-[12.5px] text-slate-800 placeholder:text-slate-400 focus:border-brand-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
            </form>
            <div className="ml-auto flex items-center gap-2 md:ml-0">
              <Link
                to="/trade"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-[12px] font-semibold text-amber-700 transition hover:bg-amber-100"
                title="Coin balance"
              >
                <Sparkles size={13} className="text-amber-500" />
                <span data-testid="coin-balance">{user?.coins ?? 0}</span>
              </Link>
              <Notifications onNavigate={() => setDrawer(false)} />
              {isCeo ? (
                <Link
                  to="/admin"
                  aria-label="Admin panel"
                  title="Admin panel"
                  className="grid h-9 w-9 place-items-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 transition hover:bg-amber-100"
                >
                  <Hammer size={16} />
                </Link>
              ) : null}
              <ProfileMenu />
            </div>
          </div>
        </header>
        <main key={location.pathname} className="animate-page-in px-3 py-4 sm:px-5 sm:py-5">
          {children}
        </main>
      </div>
      <FloatingLive />
    </div>
  );
}
