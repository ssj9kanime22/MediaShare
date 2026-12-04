import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  CornerUpLeft,
  Flag,
  ImagePlus,
  MessageSquare,
  Pencil,
  Search,
  Send,
  Smile,
  Sticker,
  Trash2,
  X,
} from 'lucide-react';
import { api, uploadFile } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Avatar, Button, EmptyState, Modal, Spinner, cx, inputClass, useToast } from '../components/ui.jsx';

const STICKERS = [
  '😂', '❤️', '😍', '🔥', '👏', '😮', '😢', '🙏', '💯', '🎉',
  '😎', '🤔', '😅', '👍', '👎', '💀', '✨', '🥳', '😴', '🤯',
];

const QUICK_EMOJI = ['😀', '😂', '🥰', '😎', '🤝', '👏', '🔥', '💯', '🎁', '☕', '🎬', '🌟'];

function relativeTime(iso) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Date.now() - then;
  if (diff < 60_000) return 'now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
  if (diff < 604_800_000) return `${Math.floor(diff / 86_400_000)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function isOnline(user) {
  if (!user?.lastSeenAt) return false;
  return Date.now() - new Date(user.lastSeenAt).getTime() < 5 * 60 * 1000;
}

export default function Inbox() {
  const { user } = useAuth();
  const toast = useToast();
  const [conversations, setConversations] = useState([]);
  const [friends, setFriends] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [pickerFor, setPickerFor] = useState(null);
  const [menuFor, setMenuFor] = useState(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [reportFor, setReportFor] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [filter, setFilter] = useState('');
  const scrollRef = useRef(null);
  const fileRef = useRef(null);

  const loadConversations = useCallback(async () => {
    try {
      const data = await api('/conversations');
      setConversations(data.conversations || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoadingList(false);
    }
  }, [toast]);

  const loadFriends = useCallback(async () => {
    try {
      const data = await api('/friends');
      setFriends(data.friends || data.people || []);
    } catch {
      setFriends([]);
    }
  }, []);

  useEffect(() => {
    loadConversations();
    loadFriends();
  }, [loadConversations, loadFriends]);

  const loadThread = useCallback(
    async (conversationId, { quiet = false } = {}) => {
      if (!conversationId) return;
      if (!quiet) setLoadingThread(true);
      try {
        const data = await api(`/conversations/${conversationId}/messages`);
        setActive(data.conversation || null);
        setMessages(data.messages || []);
        await api(`/conversations/${conversationId}/read`, { method: 'POST' }).catch(() => {});
      } catch (error) {
        if (!quiet) toast.error(error.message);
      } finally {
        if (!quiet) setLoadingThread(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (activeId) loadThread(activeId);
  }, [activeId, loadThread]);

  // Light polling keeps both sides of the conversation in sync.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (activeId) loadThread(activeId, { quiet: true });
      loadConversations();
    }, 9000);
    return () => clearInterval(timer);
  }, [activeId, loadThread, loadConversations]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, activeId]);

  useEffect(() => {
    function close() {
      setMenuFor(null);
      setEmojiOpen(false);
      setStickerOpen(false);
    }
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  const partner = active?.partner || null;

  async function openWithFriend(friendId) {
    try {
      const data = await api('/conversations', { method: 'POST', body: { userId: friendId } });
      const conversation = data.conversation || data;
      await loadConversations();
      setActiveId(conversation.id);
      setReplyTo(null);
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function sendMessage(event) {
    event?.preventDefault?.();
    const body = draft.trim();
    if (!body || !activeId || sending) return;
    setSending(true);
    try {
      const data = await api(`/conversations/${activeId}/messages`, {
        method: 'POST',
        body: { body, replyToId: replyTo?.id || undefined },
      });
      setMessages((prev) => [...prev, data.message]);
      setDraft('');
      setReplyTo(null);
      loadConversations();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSending(false);
    }
  }

  async function attach(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !activeId) return;
    setUploading(true);
    try {
      const result = await uploadFile(file);
      const url = result.url || result.mediaUrl;
      const data = await api(`/conversations/${activeId}/messages`, {
        method: 'POST',
        body: { body: draft.trim() || '', mediaUrl: url, replyToId: replyTo?.id || undefined },
      });
      setMessages((prev) => [...prev, data.message]);
      setDraft('');
      setReplyTo(null);
      loadConversations();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUploading(false);
    }
  }

  function replaceMessage(message) {
    setMessages((prev) => prev.map((m) => (m.id === message.id ? message : m)));
  }

  async function react(message, emoji) {
    try {
      const data = await api(`/messages/${message.id}/react`, { method: 'POST', body: { emoji } });
      replaceMessage(data.message);
    } catch (error) {
      toast.error(error.message);
    }
    setPickerFor(null);
  }

  async function saveEdit(message) {
    const body = editDraft.trim();
    if (!body) return;
    try {
      const data = await api(`/messages/${message.id}`, { method: 'PATCH', body: { body } });
      replaceMessage(data.message);
      setEditing(null);
      setEditDraft('');
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function removeMessage(message) {
    try {
      const data = await api(`/messages/${message.id}`, { method: 'DELETE' });
      replaceMessage(data.message);
      setMenuFor(null);
      loadConversations();
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function copyMessage(message) {
    try {
      await navigator.clipboard.writeText(message.body || '');
      toast.success('Message copied.');
    } catch {
      toast.error('Copying is blocked by the browser.');
    }
    setMenuFor(null);
  }

  async function submitReport() {
    if (!reportFor) return;
    try {
      await api(`/messages/${reportFor.id}/report`, {
        method: 'POST',
        body: { reason: reportReason.trim() || 'Reported from Inbox' },
      });
      toast.success('Report sent to moderators.');
      setReportFor(null);
      setReportReason('');
    } catch (error) {
      toast.error(error.message);
    }
  }

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title?.toLowerCase().includes(q) ||
        c.partner?.username?.toLowerCase().includes(q) ||
        c.lastMessage?.body?.toLowerCase().includes(q),
    );
  }, [conversations, filter]);

  const friendCandidates = useMemo(() => {
    const inThread = new Set(conversations.flatMap((c) => c.members?.map((m) => m.id) || []));
    return friends.filter((f) => f.id !== user?.id && !inThread.has(f.id));
  }, [friends, conversations, user?.id]);

  return (
    <div className="grid h-[calc(100vh-118px)] min-h-[520px] gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* Conversation list */}
      <section className={cx('flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white', activeId && 'hidden lg:flex')}>
        <div className="border-b border-slate-100 px-3 py-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-slate-900">Messages</h2>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10.5px] font-semibold text-brand-600">
              {conversations.length}
            </span>
          </div>
          <div className="relative mt-2">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search conversations"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2 text-[12px] focus:border-brand-300 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {loadingList ? (
            <div className="grid place-items-center py-10"><Spinner className="text-brand-500" /></div>
          ) : filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-[12px] text-slate-500">No conversations yet. Pick a friend below.</p>
          ) : (
            filtered.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => setActiveId(conversation.id)}
                className={cx(
                  'flex w-full items-center gap-2.5 border-b border-slate-50 px-3 py-2.5 text-left transition',
                  activeId === conversation.id ? 'bg-brand-50/70' : 'hover:bg-slate-50',
                )}
              >
                <span className="relative">
                  <Avatar user={conversation.partner || { displayName: conversation.title }} size={38} />
                  {isOnline(conversation.partner) ? (
                    <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-slate-800">{conversation.title}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">{relativeTime(conversation.lastMessage?.createdAt || conversation.updatedAt)}</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-[11.5px] text-slate-500">
                      {conversation.lastMessage
                        ? `${conversation.lastMessage.senderId === user?.id ? 'You: ' : ''}${conversation.lastMessage.body || 'Attachment'}`
                        : 'Say hello'}
                    </span>
                    {conversation.unreadCount > 0 ? (
                      <span className="grid h-4 min-w-4 place-items-center rounded-full bg-brand-500 px-1 text-[9.5px] font-bold text-white">
                        {conversation.unreadCount}
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
        {friendCandidates.length > 0 ? (
          <div className="border-t border-slate-100 px-3 py-2">
            <p className="pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Friends</p>
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {friendCandidates.slice(0, 12).map((friend) => (
                <button
                  key={friend.id}
                  type="button"
                  onClick={() => openWithFriend(friend.id)}
                  title={`Message ${friend.displayName}`}
                  className="flex w-[54px] shrink-0 flex-col items-center gap-1"
                >
                  <Avatar user={friend} size={34} />
                  <span className="w-full truncate text-center text-[9.5px] text-slate-500">{friend.displayName?.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* Thread */}
      <section className={cx('flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white', !activeId && 'hidden lg:flex')}>
        {!activeId ? (
          <EmptyState
            icon={MessageSquare}
            title="Select a conversation"
            description="Your chats open here, full width. Pick a friend to start talking."
            className="m-auto"
          />
        ) : (
          <>
            <header className="flex items-center gap-2.5 border-b border-slate-100 px-3 py-2.5">
              <button type="button" onClick={() => setActiveId(null)} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Back to conversations">
                <X size={16} />
              </button>
              <span className="relative">
                <Avatar user={partner || { displayName: active?.title }} size={38} />
                {isOnline(partner) ? (
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                ) : null}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-slate-900">{active?.title}</p>
                <p className="truncate text-[11px] text-slate-500">
                  {isOnline(partner) ? 'Online now' : partner?.username ? `@${partner.username}` : 'Offline'}
                </p>
              </div>
            </header>

            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto bg-slate-50/60 px-3 py-3">
              {loadingThread ? (
                <div className="grid place-items-center py-12"><Spinner className="text-brand-500" /></div>
              ) : messages.length === 0 ? (
                <p className="py-12 text-center text-[12px] text-slate-500">No messages yet — say hello 👋</p>
              ) : (
                <div className="space-y-2">
                  {messages.map((message) => {
                    // Alignment comes from the sender id the server resolved, never the display name.
                    const mine = message.mine ?? message.senderId === user?.id;
                    return (
                      <div key={message.id} className={cx('flex items-end gap-1.5', mine ? 'justify-end' : 'justify-start')}>
                        {!mine ? <Avatar user={{ avatarUrl: message.senderAvatar, displayName: message.senderName }} size={26} /> : null}
                        <div className={cx('relative max-w-[78%] sm:max-w-[68%]', mine ? 'items-end' : 'items-start')}>
                          {!mine ? (
                            <p className="mb-0.5 pl-1 text-[10.5px] font-medium text-slate-500">{message.senderName}</p>
                          ) : null}
                          <div
                            onDoubleClick={() => setPickerFor(message.id)}
                            className={cx(
                              'group relative rounded-2xl px-3 py-2 text-[12.5px] leading-relaxed shadow-sm',
                              message.deleted
                                ? 'border border-dashed border-slate-300 bg-white italic text-slate-400'
                                : mine
                                  ? 'bg-gradient-to-br from-brand-500 to-brand-400 text-white'
                                  : 'border border-slate-200 bg-white text-slate-800',
                            )}
                            title="Double-click to react"
                          >
                            {message.replyTo ? (
                              <span className={cx('mb-1 block rounded-md border-l-2 px-1.5 py-0.5 text-[10.5px]', mine ? 'border-white/60 bg-white/15 text-white/90' : 'border-brand-300 bg-brand-50 text-slate-600')}>
                                <span className="font-semibold">@{message.replyTo.senderUsername}</span> · {message.replyTo.body?.slice(0, 60)}
                              </span>
                            ) : null}
                            {message.deleted ? (
                              <span>This message was deleted</span>
                            ) : editing === message.id ? (
                              <span className="block min-w-[180px]">
                                <textarea
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  rows={2}
                                  className="w-full resize-none rounded-md border border-white/40 bg-white/95 p-1.5 text-[12px] text-slate-800 focus:outline-none"
                                />
                                <span className="mt-1 flex justify-end gap-1">
                                  <button type="button" onClick={() => setEditing(null)} className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-white/80 hover:bg-white/15">Cancel</button>
                                  <button type="button" onClick={() => saveEdit(message)} className="rounded bg-white px-1.5 py-0.5 text-[10.5px] font-bold text-brand-600">Save</button>
                                </span>
                              </span>
                            ) : (
                              <>
                                {message.body ? <span className="whitespace-pre-wrap break-words">{message.body}</span> : null}
                                {message.mediaUrl ? (
                                  <img src={message.mediaUrl} alt="attachment" className="mt-1.5 max-h-56 w-full rounded-lg object-cover" />
                                ) : null}
                                <span className={cx('mt-0.5 flex items-center justify-end gap-1 text-[9.5px]', mine ? 'text-white/70' : 'text-slate-400')}>
                                  {relativeTime(message.createdAt)}
                                  {message.edited ? <span>· edited</span> : null}
                                  {mine ? <CheckCheck size={10} /> : null}
                                </span>
                              </>
                            )}
                          </div>

                          {/* Reactions sit under the bubble, aligned toward its right edge. */}
                          {message.reactions?.length ? (
                            <div className={cx('mt-1 flex flex-wrap gap-1', mine ? 'justify-end' : 'justify-start')}>
                              {message.reactions.map((reaction) => {
                                const isMine = message.myReactions?.includes(reaction.emoji);
                                return (
                                  <button
                                    key={reaction.emoji}
                                    type="button"
                                    onClick={() => react(message, reaction.emoji)}
                                    title={reaction.users.map((u) => `@${u.username}`).join(', ')}
                                    className={cx(
                                      'inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10.5px] transition',
                                      isMine ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                                    )}
                                  >
                                    <span className="text-[11px] leading-none">{reaction.emoji}</span>
                                    <span className="font-semibold">{reaction.count}</span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : null}

                          {!message.deleted ? (
                            <div className={cx('mt-0.5 flex items-center gap-1 opacity-0 transition group-hover:opacity-100', mine ? 'justify-end' : 'justify-start', 'focus-within:opacity-100')}>
                              <button
                                type="button"
                                onClick={() => setPickerFor(pickerFor === message.id ? null : message.id)}
                                className="rounded p-0.5 text-slate-400 hover:text-brand-600"
                                aria-label="React to message"
                              >
                                <Smile size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setMenuFor(menuFor === message.id ? null : message.id); }}
                                className="rounded px-1 text-[13px] leading-none text-slate-400 hover:text-slate-700"
                                aria-label="Message options"
                              >
                                ⋯
                              </button>
                            </div>
                          ) : null}

                          {pickerFor === message.id ? (
                            <div className={cx('absolute z-20 mt-1 w-[196px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl', mine ? 'right-0' : 'left-0')}>
                              <div className="grid grid-cols-6 gap-0.5">
                                {STICKERS.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => react(message, emoji)}
                                    className="grid h-7 place-items-center rounded-md text-[15px] hover:bg-slate-100"
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : null}

                          {menuFor === message.id ? (
                            <div className={cx('absolute z-20 mt-1 w-[150px] overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl', mine ? 'right-0' : 'left-0')}>
                              <button type="button" onClick={() => { setReplyTo(message); setMenuFor(null); }} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-[11.5px] text-slate-700 hover:bg-slate-50">
                                <CornerUpLeft size={12} /> Reply
                              </button>
                              <button type="button" onClick={() => copyMessage(message)} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-[11.5px] text-slate-700 hover:bg-slate-50">
                                <Copy size={12} /> Copy
                              </button>
                              {mine ? (
                                <>
                                  <button type="button" onClick={() => { setEditing(message.id); setEditDraft(message.body || ''); setMenuFor(null); }} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-[11.5px] text-slate-700 hover:bg-slate-50">
                                    <Pencil size={12} /> Edit
                                  </button>
                                  <button type="button" onClick={() => removeMessage(message)} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-[11.5px] text-rose-600 hover:bg-rose-50">
                                    <Trash2 size={12} /> Delete
                                  </button>
                                </>
                              ) : (
                                <button type="button" onClick={() => { setReportFor(message); setMenuFor(null); }} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-[11.5px] text-rose-600 hover:bg-rose-50">
                                  <Flag size={12} /> Report abuse
                                </button>
                              )}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 px-3 py-2.5">
              {replyTo ? (
                <div className="mb-1.5 flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5">
                  <CornerUpLeft size={12} className="text-brand-500" />
                  <span className="min-w-0 flex-1 truncate text-[11px] text-slate-600">
                    Replying to <span className="font-semibold">@{replyTo.senderUsername}</span>: {replyTo.body?.slice(0, 50)}
                  </span>
                  <button type="button" onClick={() => setReplyTo(null)} className="text-slate-400 hover:text-slate-700" aria-label="Cancel reply"><X size={12} /></button>
                </div>
              ) : null}

              {emojiOpen ? (
                <div className="mb-1.5 flex flex-wrap gap-0.5 rounded-lg border border-slate-200 bg-white p-1.5">
                  {QUICK_EMOJI.map((emoji) => (
                    <button key={emoji} type="button" onClick={() => setDraft((d) => `${d}${emoji}`)} className="grid h-7 w-7 place-items-center rounded hover:bg-slate-100">
                      {emoji}
                    </button>
                  ))}
                </div>
              ) : null}
              {stickerOpen ? (
                <div className="mb-1.5 grid grid-cols-10 gap-0.5 rounded-lg border border-slate-200 bg-white p-1.5">
                  {STICKERS.map((emoji) => (
                    <button key={emoji} type="button" onClick={() => { setDraft((d) => `${d}${emoji}`); setStickerOpen(false); }} className="grid h-6 place-items-center rounded text-[15px] hover:bg-slate-100">
                      {emoji}
                    </button>
                  ))}
                </div>
              ) : null}

              <form onSubmit={sendMessage} className="flex items-end gap-1.5">
                <div className="flex items-center gap-0.5">
                  <button type="button" onClick={() => { setEmojiOpen((v) => !v); setStickerOpen(false); }} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Emoji">
                    <Smile size={16} />
                  </button>
                  <button type="button" onClick={() => { setStickerOpen((v) => !v); setEmojiOpen(false); }} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Stickers">
                    <Sticker size={16} />
                  </button>
                  <button type="button" onClick={() => fileRef.current?.click()} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Attach file" disabled={uploading}>
                    {uploading ? <Spinner /> : <ImagePlus size={16} />}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden" onChange={attach} />
                </div>
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  rows={1}
                  placeholder="Write a message…"
                  aria-label="Message"
                  className="max-h-28 min-h-9 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] focus:border-brand-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
                <Button type="submit" disabled={!draft.trim() || sending} className="h-9 px-3">
                  {sending ? <Spinner /> : <Send size={15} />}
                </Button>
              </form>
            </div>
          </>
        )}
      </section>

      <Modal
        open={Boolean(reportFor)}
        onClose={() => setReportFor(null)}
        title="Report message"
        description="Moderators review reports. The other person is not told."
        footer={
          <>
            <Button variant="ghost" onClick={() => setReportFor(null)}>Cancel</Button>
            <Button onClick={submitReport}><Flag size={14} /> Send report</Button>
          </>
        }
      >
        <label className="block">
          <span className="mb-1.5 block text-[12.5px] font-medium text-slate-700">What is wrong with it?</span>
          <textarea
            rows={3}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="Harassment, spam, scam…"
            className={inputClass}
            maxLength={300}
          />
        </label>
        <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[11.5px] text-slate-600">
          “{reportFor?.body?.slice(0, 120) || 'Attachment'}”
        </p>
      </Modal>
    </div>
  );
}
