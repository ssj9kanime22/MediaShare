import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MessageSquare, Phone, Search, Video } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useFetch } from '../lib/useApi.js';
import { timeAgo } from '../lib/format.js';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  Spinner,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';

export default function Inbox() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const list = useFetch('/conversations');
  const [query, setQuery] = useState('');
  const [thread, setThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef(null);

  const conversations = (list.data?.conversations || []).filter((c) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return c.partner?.displayName?.toLowerCase().includes(q) || c.partner?.username?.toLowerCase().includes(q);
  });

  const activeId = conversationId ? Number(conversationId) : null;

  useEffect(() => {
    if (!activeId) {
      setThread(null);
      setMessages([]);
      return;
    }
    let cancelled = false;
    setLoadingThread(true);
    api(`/conversations/${activeId}/messages`)
      .then((data) => {
        if (cancelled) return;
        setThread(data.conversation);
        setMessages(data.messages || []);
        api(`/conversations/${activeId}/read`, { method: 'POST' }).catch(() => {});
        list.reload();
      })
      .catch((error) => {
        if (!cancelled) toast.error(error.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingThread(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  useEffect(() => {
    if (!activeId) return undefined;
    const timer = setInterval(async () => {
      try {
        const data = await api(`/conversations/${activeId}/messages`);
        setMessages(data.messages || []);
      } catch {
        /* keep the last rendered thread on a transient poll failure */
      }
    }, 7000);
    return () => clearInterval(timer);
  }, [activeId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, activeId]);

  async function send(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !activeId) return;
    setSending(true);
    try {
      const data = await api(`/conversations/${activeId}/messages`, { method: 'POST', body: { body } });
      setMessages((prev) => [...prev, data.message]);
      setDraft('');
      list.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <Card className={cx('flex h-[calc(100vh-11rem)] flex-col overflow-hidden', activeId && 'hidden lg:flex')}>
        <div className="border-b border-slate-100 p-3">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className={cx(inputClass, 'pl-9')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations…"
              aria-label="Search conversations"
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {list.loading ? (
            <div className="flex justify-center py-8">
              <Spinner className="text-brand-500" />
            </div>
          ) : null}
          {!list.loading && !conversations.length ? (
            <EmptyState
              icon={MessageSquare}
              title="No conversations"
              description="Start a chat from your friends list."
              action={
                <Button size="sm" onClick={() => navigate('/friends')}>
                  Find friends
                </Button>
              }
            />
          ) : null}
          {conversations.map((conv) => (
            <button
              key={conv.id}
              type="button"
              onClick={() => navigate(`/inbox/${conv.id}`)}
              className={cx(
                'flex w-full items-center gap-3 border-b border-slate-50 px-3.5 py-3 text-left transition hover:bg-slate-50',
                activeId === conv.id && 'bg-brand-50/70 hover:bg-brand-50',
              )}
            >
              <Avatar user={conv.partner} size={40} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[13px] font-semibold text-slate-900">{conv.partner?.displayName}</p>
                  <span className="shrink-0 text-[10.5px] text-slate-400">{timeAgo(conv.updatedAt)}</span>
                </div>
                <p className={cx('truncate text-[12px]', conv.unreadCount ? 'font-medium text-slate-700' : 'text-slate-400')}>
                  {conv.lastMessage?.body || 'Say hello 👋'}
                </p>
              </div>
              {conv.unreadCount ? (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1.5 text-[10px] font-bold text-white">
                  {conv.unreadCount}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </Card>

      <Card className={cx('flex h-[calc(100vh-11rem)] flex-col overflow-hidden', !activeId && 'hidden lg:flex')}>
        {!activeId ? (
          <div className="grid h-full place-items-center p-6">
            <EmptyState
              icon={MessageSquare}
              title="Select a conversation"
              description="Choose a chat on the left, or start a new one with a friend."
            />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-2.5 sm:px-4">
              <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => navigate('/inbox')} aria-label="Back to conversations">
                <ArrowLeft size={16} />
              </Button>
              <Avatar user={thread?.partner} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold text-slate-900">{thread?.partner?.displayName || 'Conversation'}</p>
                <p className="truncate text-[11px] text-slate-400">@{thread?.partner?.username}</p>
              </div>
              <Button variant="ghost" size="icon-sm" onClick={() => navigate('/calls')} aria-label="Go to calls">
                <Phone size={15} />
              </Button>
              <Button variant="ghost" size="icon-sm" onClick={() => navigate('/calls')} aria-label="Go to video calls">
                <Video size={16} />
              </Button>
            </div>

            <div ref={scrollRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-slate-50/40 px-3 py-4 sm:px-4">
              {loadingThread ? (
                <div className="flex justify-center py-6">
                  <Spinner className="text-brand-500" />
                </div>
              ) : null}
              {!loadingThread && !messages.length ? (
                <p className="py-8 text-center text-[12.5px] text-slate-400">No messages yet — say hello to {thread?.partner?.displayName}.</p>
              ) : null}
              {messages.map((message) => {
                const mine = message.sender?.id === user?.id;
                return (
                  <div key={message.id} className={cx('flex items-end gap-2', mine ? 'justify-end' : 'justify-start')}>
                    {!mine ? <Avatar user={message.sender} size={26} /> : null}
                    <div
                      className={cx(
                        'max-w-[78%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed shadow-sm',
                        mine ? 'rounded-br-md bg-gradient-to-br from-brand-500 to-brand-600 text-white' : 'rounded-bl-md bg-white text-slate-700 ring-1 ring-slate-100',
                      )}
                    >
                      <p className="whitespace-pre-wrap break-words">{message.body}</p>
                      <p className={cx('mt-1 text-[10px]', mine ? 'text-white/70' : 'text-slate-400')}>{timeAgo(message.createdAt)}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={send} className="flex items-center gap-2 border-t border-slate-100 px-3 py-2.5 sm:px-4">
              <input
                className={inputClass}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Message ${thread?.partner?.displayName || ''}…`}
                maxLength={2000}
                aria-label="Message"
              />
              <Button type="submit" disabled={sending || !draft.trim()}>
                {sending ? <Spinner /> : 'Send'}
              </Button>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}
