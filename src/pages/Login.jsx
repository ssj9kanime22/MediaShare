import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Clapperboard, Coins, Eye, EyeOff, Loader2, Play, Radio, Sparkles, Users } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { Button, Field, cx, inputClass, useToast } from '../components/ui.jsx';

const FEATURES = [
  { icon: Clapperboard, title: 'Videos & stories', text: 'Share short videos, stories and photo posts with the people you follow.' },
  { icon: Radio, title: 'Go live', text: 'Host live rooms with chat, hearts, gifts and guest invitations.' },
  { icon: Coins, title: 'Coin economy', text: 'Earn coins by playing and going live, then send them to friends.' },
];

export default function Login() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [mode, setMode] = useState('login');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ email: '', password: '', displayName: '', username: '' });

  const from = location.state?.from || '/';

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event, override) {
    event?.preventDefault();
    setError('');
    setBusy(true);
    const payload = override || form;
    try {
      if (mode === 'login') {
        await login(payload.email.trim(), payload.password);
      } else {
        await register({
          email: payload.email.trim(),
          password: payload.password,
          displayName: payload.displayName.trim(),
          username: payload.username.trim().toLowerCase(),
        });
      }
      toast.success(mode === 'login' ? 'Welcome back to MediaShare.' : 'Your MediaShare account is ready.');
      navigate(from === '/login' ? '/' : from, { replace: true });
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function demoLogin() {
    setMode('login');
    setForm((prev) => ({ ...prev, email: 'demo@mediashare.app', password: 'demo1234' }));
    await submit(null, { email: 'demo@mediashare.app', password: 'demo1234' });
  }

  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between">
        <div className="gradient-brand absolute inset-0" />
        <div className="absolute inset-0 opacity-[0.16]" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, #fff 0, transparent 45%), radial-gradient(circle at 80% 70%, #fff 0, transparent 40%)' }} />
        <div className="relative z-10 p-10 xl:p-14">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/20 text-white ring-1 ring-white/30 backdrop-blur">
              <Play size={20} fill="currentColor" strokeWidth={0} />
            </span>
            <div>
              <p className="text-xl font-bold tracking-tight text-white">MediaShare</p>
              <p className="text-xs font-medium text-white/80">Share Media with Friends</p>
            </div>
          </div>

          <h1 className="mt-14 max-w-md text-[34px] font-semibold leading-[1.15] tracking-tight text-white xl:text-[40px]">
            One calm workspace for everything you share.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/85">
            Videos, stories, live rooms, messages and coins — together with the friends who make it worth posting.
          </p>

          <ul className="mt-10 max-w-md space-y-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex items-start gap-3 rounded-2xl bg-white/12 p-3.5 ring-1 ring-white/20 backdrop-blur-sm">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/20 text-white">
                  <f.icon size={17} />
                </span>
                <span>
                  <span className="block text-[13.5px] font-semibold text-white">{f.title}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-relaxed text-white/80">{f.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 flex items-center gap-5 border-t border-white/20 px-10 py-6 text-white/85 xl:px-14">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium">
            <Users size={15} /> Friends & requests
          </span>
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium">
            <Sparkles size={15} /> Stories
          </span>
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium">
            <Coins size={15} /> 5,000 starter coins
          </span>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="gradient-brand grid h-11 w-11 place-items-center rounded-xl text-white shadow-md shadow-brand-500/25">
              <Play size={18} fill="currentColor" strokeWidth={0} />
            </span>
            <div>
              <p className="text-lg font-bold tracking-tight text-slate-900">MediaShare</p>
              <p className="text-[11.5px] font-medium text-slate-500">Share Media with Friends</p>
            </div>
          </div>

          <h2 className="text-[26px] font-semibold tracking-tight text-slate-900">
            {mode === 'login' ? 'Sign in to your workspace' : 'Create your account'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            {mode === 'login'
              ? 'Pick up where you left off with friends, videos and messages.'
              : 'Join MediaShare and start sharing media with friends in seconds.'}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={cx(
                'rounded-lg py-2 text-[13px] font-medium transition',
                mode === 'login' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800',
              )}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={cx(
                'rounded-lg py-2 text-[13px] font-medium transition',
                mode === 'register' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800',
              )}
            >
              Create account
            </button>
          </div>

          <form onSubmit={submit} className="mt-5 space-y-4">
            {mode === 'register' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Display name" htmlFor="displayName">
                  <input
                    id="displayName"
                    className={inputClass}
                    value={form.displayName}
                    onChange={(e) => update('displayName', e.target.value)}
                    placeholder="Ava Bennett"
                    required
                    minLength={2}
                    maxLength={40}
                  />
                </Field>
                <Field label="Username" htmlFor="username">
                  <input
                    id="username"
                    className={inputClass}
                    value={form.username}
                    onChange={(e) => update('username', e.target.value.toLowerCase())}
                    placeholder="avab"
                    required
                    minLength={3}
                    maxLength={24}
                    pattern="[a-z0-9._]+"
                    title="Lowercase letters, numbers, dots and underscores"
                  />
                </Field>
              </div>
            ) : null}

            <Field label="Email" htmlFor="email">
              <input
                id="email"
                type="email"
                className={inputClass}
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </Field>

            <Field label="Password" htmlFor="password" hint={mode === 'register' ? 'At least 8 characters.' : undefined}>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className={cx(inputClass, 'pr-11')}
                  value={form.password}
                  onChange={(e) => update('password', e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>

            {error ? (
              <p className="rounded-xl border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-700">{error}</p>
            ) : null}

            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : null}
              {mode === 'login' ? 'Sign in' : 'Create account'}
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-slate-200" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">or</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <Button variant="secondary" size="lg" className="w-full" onClick={demoLogin} disabled={busy}>
            Explore the demo workspace
          </Button>
          <p className="mt-2.5 text-center text-[11.5px] text-slate-500">
            Demo account: <span className="font-medium text-slate-700">demo@mediashare.app</span> ·{' '}
            <span className="font-medium text-slate-700">demo1234</span>
          </p>

          <p className="mt-8 text-center text-[11.5px] leading-relaxed text-slate-400">
            By continuing you agree to keep MediaShare a friendly place for everyone.{' '}
            <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700">
              Learn more
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
