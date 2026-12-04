import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppShell from './components/AppShell.jsx';
import { LiveFloatProvider } from './lib/liveFloat.jsx';
import { useAuth } from './lib/auth.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Friends from './pages/Friends.jsx';
import Inbox from './pages/Inbox.jsx';
import Calls from './pages/Calls.jsx';
import VideoFeed from './pages/VideoFeed.jsx';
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

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center bg-white">
      <div className="flex flex-col items-center gap-3">
        <span className="gradient-brand grid h-12 w-12 place-items-center rounded-2xl text-white shadow-lg shadow-brand-500/25">
          <span className="h-4 w-4 rounded-sm bg-white/90" />
        </span>
        <p className="text-sm font-semibold text-slate-700">Loading MediaShare…</p>
      </div>
    </div>
  );
}

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return (
    <LiveFloatProvider>
      <AppShell>{children}</AppShell>
    </LiveFloatProvider>
  );
}

export default function App() {
  const { user, loading } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={loading ? <Splash /> : user ? <Navigate to="/" replace /> : <Login />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Home />
          </RequireAuth>
        }
      />
      <Route path="/friends" element={<RequireAuth><Friends /></RequireAuth>} />
      <Route path="/inbox" element={<RequireAuth><Inbox /></RequireAuth>} />
      <Route path="/inbox/:conversationId" element={<RequireAuth><Inbox /></RequireAuth>} />
      <Route path="/calls" element={<RequireAuth><Calls /></RequireAuth>} />
      <Route path="/videos" element={<RequireAuth><VideoFeed /></RequireAuth>} />
      <Route path="/live" element={<RequireAuth><Live /></RequireAuth>} />
      <Route path="/live/:streamId" element={<RequireAuth><Live /></RequireAuth>} />
      <Route path="/games" element={<RequireAuth><Games /></RequireAuth>} />
      <Route path="/trade" element={<RequireAuth><Trade /></RequireAuth>} />
      <Route path="/library" element={<RequireAuth><Library /></RequireAuth>} />
      <Route path="/history" element={<RequireAuth><History /></RequireAuth>} />
      <Route path="/events" element={<RequireAuth><Events /></RequireAuth>} />
      <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />
      <Route path="/profile/:username" element={<RequireAuth><Profile /></RequireAuth>} />
      <Route path="/profile/:username/followers" element={<RequireAuth><Connections /></RequireAuth>} />
      <Route path="/profile/:username/following" element={<RequireAuth><Connections /></RequireAuth>} />
      <Route path="/editor" element={<RequireAuth><Editor /></RequireAuth>} />
      <Route path="/editor/:projectId" element={<RequireAuth><Editor /></RequireAuth>} />
      <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
      <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
    </Routes>
  );
}
