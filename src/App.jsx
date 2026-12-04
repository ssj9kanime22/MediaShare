import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppShell from './components/AppShell.jsx';
import { LiveFloatProvider } from './lib/liveFloat.jsx';
import { useAuth } from './lib/auth.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Friends from './pages/Friends.jsx';
import Inbox from './pages/Inbox.jsx';
import Calls from './pages/Calls.jsx';
import VideoFeed from './pages/VideoFeed.jsx';
import Watch from './pages/Watch.jsx';
import Live from './pages/Live.jsx';
import Games from './pages/Games.jsx';
import Trade from './pages/Trade.jsx';
import Library from './pages/Library.jsx';
import History from './pages/History.jsx';
import Events from './pages/Events.jsx';
import Settings from './pages/Settings.jsx';
import Profile from './pages/Profile.jsx';
import Admin from './pages/Admin.jsx';
import Connections from './pages/Connections.jsx';
import Editor from './pages/Editor.jsx';
import Browser from './pages/Browser.jsx';
import Search from './pages/Search.jsx';

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center bg-white">
      <div className="flex flex-col items-center gap-3">
        <span className="gradient-brand grid h-12 w-12 animate-pop-in place-items-center rounded-2xl text-white shadow-lg shadow-brand-500/25">
          <span className="h-4 w-4 rounded-sm bg-white/90" />
        </span>
        <p className="text-sm font-semibold text-slate-700">Loading MediaShare…</p>
      </div>
    </div>
  );
}

/**
 * Unknown URLs stay on an in-app page instead of bouncing to Home.
 * Silently redirecting made deep links and refreshes look like "the site sent me Home".
 */
function NotFound() {
  return (
    <div className="grid place-items-center py-20">
      <div className="max-w-sm animate-rise-in rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-card">
        <p className="text-[44px] font-black leading-none text-brand-500">404</p>
        <h1 className="mt-2 text-[15px] font-bold text-slate-900">This page does not exist</h1>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          The link may be out of date. Use the sidebar to keep browsing, or head back to your feed.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Link
            to="/"
            className="rounded-xl bg-gradient-to-r from-brand-500 to-brand-600 px-3 py-2 text-[12px] font-semibold text-white shadow-soft transition hover:brightness-105"
          >
            Go to Home
          </Link>
          <Link
            to="/videos"
            className="rounded-xl border border-slate-200 px-3 py-2 text-[12px] font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Video Feed
          </Link>
        </div>
      </div>
    </div>
  );
}

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return (
    <LiveFloatProvider>
      <AppShell>{children}</AppShell>
    </LiveFloatProvider>
  );
}

function page(element) {
  return <RequireAuth>{element}</RequireAuth>;
}

export default function App() {
  const { user, loading } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={loading ? <Splash /> : user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/" element={page(<Home />)} />
      <Route path="/friends" element={page(<Friends />)} />
      <Route path="/inbox" element={page(<Inbox />)} />
      <Route path="/inbox/:conversationId" element={page(<Inbox />)} />
      <Route path="/calls" element={page(<Calls />)} />
      <Route path="/videos" element={page(<VideoFeed />)} />
      <Route path="/watch/:id" element={page(<Watch />)} />
      <Route path="/live" element={page(<Live />)} />
      <Route path="/live/:streamId" element={page(<Live />)} />
      <Route path="/games" element={page(<Games />)} />
      <Route path="/trade" element={page(<Trade />)} />
      <Route path="/library" element={page(<Library />)} />
      <Route path="/history" element={page(<History />)} />
      <Route path="/events" element={page(<Events />)} />
      <Route path="/browser" element={page(<Browser />)} />
      <Route path="/search" element={page(<Search />)} />
      <Route path="/settings" element={page(<Settings />)} />
      <Route path="/profile/:username" element={page(<Profile />)} />
      <Route path="/profile/:username/followers" element={page(<Connections />)} />
      <Route path="/profile/:username/following" element={page(<Connections />)} />
      {/* Short aliases used by the header avatar and sidebar account menu. */}
      <Route path="/u/:username" element={page(<Profile />)} />
      <Route path="/u/:username/followers" element={page(<Connections />)} />
      <Route path="/u/:username/following" element={page(<Connections />)} />
      <Route path="/editor" element={page(<Editor />)} />
      <Route path="/editor/:projectId" element={page(<Editor />)} />
      <Route path="/admin" element={page(<Admin />)} />
      <Route path="*" element={loading ? <Splash /> : user ? page(<NotFound />) : <Navigate to="/login" replace />} />
    </Routes>
  );
}
