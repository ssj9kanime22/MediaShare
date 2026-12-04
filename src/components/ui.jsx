import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Loader2, X, XCircle } from 'lucide-react';
import { initialsOf } from '../lib/format.js';

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

export function useClickOutside(ref, handler) {
  useEffect(() => {
    function onPointer(event) {
      if (!ref.current || ref.current.contains(event.target)) return;
      handler(event);
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('touchstart', onPointer);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('touchstart', onPointer);
    };
  }, [ref, handler]);
}

const AVATAR_SIZES = { xs: 24, sm: 32, md: 40, lg: 56, xl: 80, '2xl': 112 };

export function Avatar({ user, size = 'md', className = '', ring = false }) {
  const px = typeof size === 'number' ? size : AVATAR_SIZES[size] || 40;
  const src = user?.avatarUrl;
  return (
    <span
      className={cx(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-100 font-semibold text-brand-700',
        ring && 'ring-2 ring-white shadow-sm',
        className,
      )}
      style={{ width: px, height: px, fontSize: Math.max(11, px * 0.36) }}
    >
      {src ? (
        <img src={src} alt={user?.displayName || user?.username || 'Member'} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <span>{initialsOf(user?.displayName || user?.username || '?')}</span>
      )}
    </span>
  );
}

const BUTTON_VARIANTS = {
  primary:
    'gradient-brand text-white shadow-sm shadow-brand-500/25 hover:brightness-[1.05] active:brightness-95 disabled:opacity-60',
  secondary:
    'bg-white text-slate-700 border border-slate-200 hover:border-brand-200 hover:bg-brand-50/60 hover:text-brand-700 disabled:opacity-60',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100 disabled:opacity-60',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60',
  danger: 'bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-60',
};

const BUTTON_SIZES = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
  icon: 'h-10 w-10 rounded-xl justify-center',
  'icon-sm': 'h-8 w-8 rounded-lg justify-center',
};

export function Button({ variant = 'primary', size = 'md', className = '', as: Tag = 'button', children, ...props }) {
  return (
    <Tag
      className={cx(
        'inline-flex select-none items-center justify-center font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2 disabled:cursor-not-allowed',
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary,
        BUTTON_SIZES[size] || BUTTON_SIZES.md,
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function Card({ className = '', children, as: Tag = 'section', ...props }) {
  return (
    <Tag
      className={cx(
        'rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_28px_-24px_rgba(15,23,42,0.25)]',
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({ title, subtitle, action, icon: Icon, className = '' }) {
  return (
    <div className={cx('flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5', className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {Icon ? (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
            <Icon size={16} />
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="truncate text-[15px] font-semibold text-slate-900">{title}</h2>
          {subtitle ? <p className="truncate text-xs text-slate-500">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Badge({ children, tone = 'brand', className = '' }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700 border-brand-100',
    slate: 'bg-slate-100 text-slate-600 border-slate-200',
    green: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    red: 'bg-rose-50 text-rose-600 border-rose-100',
    amber: 'bg-amber-50 text-amber-700 border-amber-100',
  };
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
        tones[tone] || tones.brand,
        className,
      )}
    >
      {children}
    </span>
  );
}

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-slate-50';

export function Field({ label, hint, error, children, className = '', htmlFor }) {
  return (
    <label className={cx('block', className)} htmlFor={htmlFor}>
      {label ? <span className="mb-1.5 block text-[13px] font-medium text-slate-700">{label}</span> : null}
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : null}
      {!error && hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined;
    function onKey(event) {
      if (event.key === 'Escape') onClose?.();
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <button type="button" aria-label="Close dialog" className="absolute inset-0 h-full w-full cursor-default" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        className={cx(
          'animate-pop-in relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl',
          widths[size] || widths.md,
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            {description ? <p className="mt-0.5 text-xs text-slate-500">{description}</p> : null}
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
            <X size={16} />
          </Button>
        </div>
        <div className="slim-scrollbar flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

export function Spinner({ size = 16, className = '' }) {
  return <Loader2 size={size} className={cx('animate-spin', className)} />;
}

export function EmptyState({ icon: Icon, title, description, action, className = '' }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {Icon ? (
        <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-500">
          <Icon size={22} />
        </span>
      ) : null}
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-slate-500">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Tabs({ tabs, active, onChange, className = '' }) {
  return (
    <div className={cx('no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-slate-100/80 p-1', className)}>
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cx(
              'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition',
              isActive ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800',
            )}
          >
            {tab.label}
            {typeof tab.count === 'number' && tab.count > 0 ? (
              <span
                className={cx(
                  'rounded-full px-1.5 py-px text-[10px] font-semibold',
                  isActive ? 'bg-brand-50 text-brand-600' : 'bg-slate-200 text-slate-600',
                )}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, hint, tone = 'brand' }) {
  const tones = {
    brand: 'from-brand-50 to-white text-brand-600',
    amber: 'from-amber-50 to-white text-amber-600',
    green: 'from-emerald-50 to-white text-emerald-600',
    slate: 'from-slate-50 to-white text-slate-600',
  };
  return (
    <Card className={cx('bg-gradient-to-br p-4', tones[tone] || tones.brand)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        {Icon ? <Icon size={16} className="opacity-80" /> : null}
      </div>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
    </Card>
  );
}

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (message, tone = 'info') => {
      const id = Math.random().toString(36).slice(2);
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      const timer = setTimeout(() => dismiss(id), 3800);
      timers.current.set(id, timer);
      return id;
    },
    [dismiss],
  );

  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  const value = {
    toast: push,
    push,
    success: (message) => push(message, 'success'),
    error: (message) => push(message, 'error'),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cx(
              'animate-fade-in pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] shadow-lg shadow-slate-900/5',
              toast.tone === 'success'
                ? 'border-emerald-100 bg-white text-slate-800'
                : toast.tone === 'error'
                  ? 'border-rose-100 bg-white text-slate-800'
                  : 'border-slate-200 bg-white text-slate-800',
            )}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-500" />
            ) : toast.tone === 'error' ? (
              <XCircle size={16} className="mt-0.5 shrink-0 text-rose-500" />
            ) : (
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
            )}
            <p className="flex-1 leading-snug">{toast.message}</p>
            <button type="button" onClick={() => dismiss(toast.id)} className="text-slate-400 hover:text-slate-600" aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
