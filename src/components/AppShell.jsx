import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  CheckCheck,
  ChevronDown,
  Clapperboard,
  Coins,
  Gamepad2,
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
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { useFetch } from '../lib/useApi.js';
import { formatCount, timeAgo } from '../lib/format.js';
import { Avatar, Badge, Button, cx, useClickOutside } from './ui.jsx';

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
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

const PAGE_META = {
  '/': ['Home', 'Your social workspace at a glance'],
  '/friends': ['Friends', 'Grow your circle and manage requests'],
  '/inbox': ['Inbox', 'Private conversations with friends'],
  '/calls': ['Calls', 'Voice and video call history'],
  '/videos': ['Video Feed', 'Short videos from people you follow'],
  '/live': ['Live Streaming', 'Watch and host live rooms'],
  '/games': ['Games', 'Play, compete and earn coins'],
  '/trade': ['Trade / Coins', 'Send coins and track your balance'],
  '/library': ['Library', 'Saved posts and your uploads'],
  '/history': ['History', 'Everything you have watched'],
  '/events': ['Events', 'Meetups and live sessions'],
  '/settings': ['Settings', 'Profile and account preferences'],
  '/admin': ['Admin Panel', 'Workspace moderation and insights'],
};

function metaFor(pathname) {
  if (PAGE_META[pathname]) return PAGE_META[pathname];
  if (pathname.startsWith('/profile/')) return ['Profile', 'Public profile and shared media'];
  if (pathname.startsWith('/inbox')) return PAGE_META['/inbox'];
  if (pathname.startsWith('/live')) return PAGE_META['/live'];
  return ['MediaShare', 'Share Media with Friends'];
}

function NavItems({ onNavigate }) {
  const { unreadMessages, friendRequests } = useAuth();
  const counts = { friends: friendRequests, messages: unreadMessages };

  return (
    <nav className="slim-scrollbar mt-1 flex-1 overflow-y-auto px-3 pb-2">
      <p className="px-3 pb-2 pt-3 text-[10.5px] font-bold uppercase tracking-[0.16em] text-slate-400">Workspace</p>
      <ul className="space-y-1">
        {NAV.map((item) => {
          const count = counts[item.badge] || 0;
          return (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cx(
                    'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors',
                    isActive
                      ? 'bg-brand-50 font-semibold text-brand-700'
                      : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon
                      size={18}
                      strokeWidth={isActive ? 2.2 : 1.9}
                      className={cx('shrink-0', isActive ? 'text-brand-600' : 'text-slate-400 group-hover:text-slate-600')}
                    />
                    <span className="truncate">{item.label}</span>
                    {count > 0 ? (
                      <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {count > 99 ? '99+' : count}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ProfileMenu({ onNavigate }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useClickOutside(ref, () => setOpen(false));

  if (!user) return null;

  const isStaff = user.role === 'admin' || user.role === 'moderator';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Account menu"
        className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-slate-50"
      >
        <Avatar user={user} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-slate-900">{user.displayName}</span>
          <span className="block truncate text-[11.5px] text-slate-500">@{user.username}</span>
        </span>
        <ChevronDown size={15} className={cx('shrink-0 text-slate-400 transition', open && 'rotate-180')} />
      </button>

      {open ? (
        <div className="animate-pop-in absolute bottom-full left-0 z-40 mb-2 w-full min-w-[228px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
          <div className="border-b border-slate-100 px-3.5 py-3">
            <p className="truncate text-[13px] font-semibold text-slate-900">{user.displayName}</p>
            <p className="truncate text-[11.5px] text-slate-500">{user.email || `@${user.username}`}</p>
          </div>
          <div className="p-1.5">
            <MenuLink icon={UserIcon} label="View profile" onClick={() => { setOpen(false); onNavigate?.(); navigate(`/profile/${user.username}`); }} />
            <MenuLink icon={SettingsIcon} label="Settings" onClick={() => { setOpen(false); onNavigate?.(); navigate('/settings'); }} />
            {isStaff ? (
              <MenuLink icon={ShieldCheck} label="Admin panel" onClick={() => { setOpen(false); onNavigate?.(); navigate('/admin'); }} />
            ) : null}
            <MenuLink
              icon={LogOut}
              label="Sign out"
              tone="danger"
              onClick={async () => {
                setOpen(false);
                await logout();
                navigate('/login', { replace: true });
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MenuLink({ icon: Icon, label, onClick, tone }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition',
        tone === 'danger' ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
      )}
    >
      <Icon size={15} />
      {label}
    </button>
  );
}

function Sidebar({ onNavigate }) {
  return (
    <div className="flex h-full flex-col bg-white">
      <Link to="/" onClick={onNavigate} className="flex items-center gap-3 px-5 pb-3 pt-5">
        <span className="gradient-brand grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white shadow-md shadow-brand-500/25">
          <Play size={17} fill="currentColor" strokeWidth={0} />
        </span>
        <span className="min-w-0">
          <span className="block text-[19px] font-bold leading-tight tracking-tight text-slate-900">MediaShare</span>
          <span className="block truncate text-[11.5px] font-medium text-slate-500">Share Media with Friends</span>
        </span>
      </Link>

      <div className="px-4 pb-1">
        <div className="h-px bg-slate-100" />
      </div>

      <NavItems onNavigate={onNavigate} />

      <div className="border-t border-slate-100 p-3">
        <ProfileMenu onNavigate={onNavigate} />
      </div>
    </div>
  );
}

function GlobalSearch({ className = '', onNavigate, autoFocus = false }) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef(null);
  const navigate = useNavigate();
  useClickOutside(boxRef, () => setOpen(false));

  useEffect(() => {
    const q = term.trim();
    if (q.length < 2) {
      setResults(null);
      setBusy(false);
      return undefined;
    }
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        const data = await api(`/search?q=${encodeURIComponent(q)}`);
        setResults(data);
      } catch {
        setResults({ users: [], posts: [] });
      } finally {
        setBusy(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [term]);

  function go(path) {
    setOpen(false);
    setTerm('');
    onNavigate?.();
    navigate(path);
  }

  return (
    <div className={cx('relative', className)} ref={boxRef}>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={term}
          autoFocus={autoFocus}
          onChange={(e) => {
            setTerm(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search people and posts"
          aria-label="Search people and posts"
          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-9 text-[13px] text-slate-800 placeholder:text-slate-400 transition focus:border-brand-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
        {term ? (
          <button
            type="button"
            onClick={() => setTerm('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Clear search"
          >
            <X size={13} />
          </button>
        ) : null}
      </div>

      {open && term.trim().length >= 2 ? (
        <div className="animate-pop-in absolute left-0 right-0 top-full z-40 mt-2 max-h-[380px] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10">
          {busy && !results ? <p className="px-3 py-3 text-xs text-slate-500">Searching…</p> : null}
          {results?.users?.length ? (
            <>
              <p className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">People</p>
              {results.users.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => go(`/profile/${u.username}`)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50"
                >
                  <Avatar user={u} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-slate-800">{u.displayName}</span>
                    <span className="block truncate text-[11px] text-slate-500">@{u.username}</span>
                  </span>
                </button>
              ))}
            </>
          ) : null}
          {results?.posts?.length ? (
            <>
              <p className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Posts</p>
              {results.posts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => go(`/videos?focus=${p.id}`)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-md bg-slate-100">
                    {p.thumbnailUrl ? (
                      <img src={p.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <MessageSquare size={14} className="text-slate-400" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] text-slate-800">{p.content || 'Media post'}</span>
                    <span className="block truncate text-[11px] text-slate-500">by {p.author.displayName}</span>
                  </span>
                </button>
              ))}
            </>
          ) : null}
          {!busy && results && !results.users?.length && !results.posts?.length ? (
            <p className="px-3 py-4 text-center text-xs text-slate-500">No results for “{term.trim()}”.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  const { unreadNotifications, refresh } = useAuth();
  const { data, loading, reload } = useFetch(open ? '/notifications' : null);
  useClickOutside(ref, () => setOpen(false));

  const notifications = data?.notifications || [];

  async function markAll() {
    await api('/notifications/read-all', { method: 'POST' });
    reload();
    refresh();
  }

  async function openNotification(n) {
    setOpen(false);
    if (!n.isRead) {
      api(`/notifications/${n.id}/read`, { method: 'POST' }).then(() => refresh()).catch(() => {});
    }
    if (n.link) navigate(n.link);
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        aria-expanded={open}
        className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-600"
      >
        <Bell size={17} />
        {unreadNotifications > 0 ? (
          <span className="absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {unreadNotifications > 9 ? '9+' : unreadNotifications}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="animate-pop-in absolute right-0 top-full z-40 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
          <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
            <p className="text-[13px] font-semibold text-slate-900">Notifications</p>
            {unreadNotifications > 0 ? (
              <button
                type="button"
                onClick={markAll}
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-brand-600 hover:text-brand-700"
              >
                <CheckCheck size={13} /> Mark all read
              </button>
            ) : null}
          </div>
          <div className="slim-scrollbar max-h-[360px] overflow-y-auto">
            {loading ? <p className="px-4 py-6 text-center text-xs text-slate-500">Loading…</p> : null}
            {!loading && !notifications.length ? (
              <p className="px-4 py-8 text-center text-xs text-slate-500">You are all caught up.</p>
            ) : null}
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => openNotification(n)}
                className={cx(
                  'flex w-full items-start gap-2.5 border-b border-slate-50 px-3.5 py-3 text-left transition hover:bg-slate-50',
                  !n.isRead && 'bg-brand-50/40',
                )}
              >
                {n.actor ? <Avatar user={n.actor} size="sm" /> : (
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600">
                    <Sparkles size={14} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] leading-snug text-slate-700">{n.body}</span>
                  <span className="mt-0.5 block text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
                </span>
                {!n.isRead ? <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" /> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CoinChip() {
  const { user } = useAuth();
  return (
    <Link
      to="/trade"
      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-200/80 bg-gradient-to-r from-amber-50 to-brand-50 px-3 text-[13px] font-semibold text-amber-800 transition hover:border-amber-300"
      title="Your coin balance"
    >
      <Coins size={16} className="text-amber-500" />
      {formatCount(user?.coins ?? 0)}
      <span className="hidden sm:inline">coins</span>
    </Link>
  );
}

function Topbar({ onOpenMenu }) {
  const location = useLocation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mobileSearch, setMobileSearch] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);
  useClickOutside(accountRef, () => setAccountOpen(false));
  const [title, subtitle] = metaFor(location.pathname);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenMenu}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu size={18} />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[16px] font-semibold tracking-tight text-slate-900 sm:text-[17px]">{title}</h1>
          <p className="hidden truncate text-[11.5px] text-slate-500 sm:block">{subtitle}</p>
        </div>

        <GlobalSearch className="hidden w-[240px] shrink-0 md:block lg:w-[300px]" />

        <button
          type="button"
          onClick={() => setMobileSearch((v) => !v)}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 md:hidden"
          aria-label="Search"
        >
          <Search size={17} />
        </button>

        <CoinChip />
        <NotificationsMenu />

        <div className="relative" ref={accountRef}>
          <button
            type="button"
            onClick={() => setAccountOpen((v) => !v)}
            className="flex items-center gap-1 rounded-xl p-0.5 transition hover:bg-slate-50"
            aria-label="Account menu"
            aria-expanded={accountOpen}
          >
            <Avatar user={user} size={36} ring />
            <ChevronDown size={14} className="hidden text-slate-400 sm:block" />
          </button>
          {accountOpen ? (
            <div className="animate-pop-in absolute right-0 top-full z-40 mt-2 w-[232px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
              <div className="border-b border-slate-100 px-3.5 py-3">
                <p className="truncate text-[13px] font-semibold text-slate-900">{user?.displayName}</p>
                <p className="truncate text-[11.5px] text-slate-500">@{user?.username}</p>
                {user?.role !== 'member' ? (
                  <Badge tone="brand" className="mt-1.5 capitalize">
                    {user?.role}
                  </Badge>
                ) : null}
              </div>
              <div className="p-1.5">
                <MenuLink icon={UserIcon} label="View profile" onClick={() => { setAccountOpen(false); navigate(`/profile/${user?.username}`); }} />
                <MenuLink icon={SettingsIcon} label="Settings" onClick={() => { setAccountOpen(false); navigate('/settings'); }} />
                <MenuLink icon={Coins} label="Trade / Coins" onClick={() => { setAccountOpen(false); navigate('/trade'); }} />
                {user?.role === 'admin' || user?.role === 'moderator' ? (
                  <MenuLink icon={ShieldCheck} label="Admin panel" onClick={() => { setAccountOpen(false); navigate('/admin'); }} />
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {mobileSearch ? (
        <div className="border-t border-slate-100 px-4 py-2.5 md:hidden">
          <GlobalSearch autoFocus onNavigate={() => setMobileSearch(false)} />
        </div>
      ) : null}
    </header>
  );
}

export default function AppShell({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-screen bg-white">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[272px] border-r border-slate-200/80 lg:block">
        <Sidebar />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="animate-slide-in-left absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-end px-3 pt-3">
              <Button variant="ghost" size="icon-sm" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <X size={16} />
              </Button>
            </div>
            <Sidebar onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="lg:pl-[272px]">
        <Topbar onOpenMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1440px] px-4 pb-20 pt-5 sm:px-6 sm:pt-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
