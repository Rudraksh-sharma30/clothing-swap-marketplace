/**
 * Negotiation Chat — one Socket.io room per swap request.
 * Loads history over REST, then streams `receive_message` / `swap_updated` in real time.
 * "Confirm Swap Agreement" needs both parties; once both confirm the swap is Completed.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { createSocket, emitWithAck } from '../lib/socket.js';
import ValueComparison from '../components/ValueComparison.jsx';
import { Avatar, BackLink, ErrorState, PageLoader, Spinner, StatusBadge } from '../components/ui.jsx';
import { formatDate, formatTime, formatValue } from '../lib/constants.js';

const CHAT_OPEN = ['Accepted', 'Negotiating'];

export default function Chat() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();

  const [swap, setSwap] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadState, setLoadState] = useState({ loading: true, error: '' });
  const [conn, setConn] = useState('connecting'); // connecting | online | offline
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState('');
  const [showDispute, setShowDispute] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const listRef = useRef(null);
  const socketRef = useRef(null);

  const addMessage = useCallback((m) => {
    setMessages((prev) => (prev.some((x) => x._id === m._id) ? prev : [...prev, m]));
  }, []);

  const loadSwap = useCallback(async () => {
    const d = await api.get(`/swaps/${id}`);
    setSwap(d.swap);
    return d.swap;
  }, [id]);

  // Initial load: swap + message history.
  useEffect(() => {
    let alive = true;
    setLoadState({ loading: true, error: '' });
    Promise.all([api.get(`/swaps/${id}`), api.get(`/swaps/${id}/messages`)])
      .then(([s, m]) => {
        if (!alive) return;
        setSwap(s.swap);
        setMessages(m.items);
        setLoadState({ loading: false, error: '' });
      })
      .catch((err) => alive && setLoadState({ loading: false, error: err.message }));
    return () => {
      alive = false;
    };
  }, [id]);

  // Real-time connection.
  useEffect(() => {
    const socket = createSocket();
    socketRef.current = socket;
    const join = () =>
      emitWithAck(socket, 'join_room', { swapId: id })
        .then(() => setConn('online'))
        .catch((err) => {
          setConn('offline');
          toast.error(err.message);
        });
    socket.on('connect', join); // also re-joins after reconnects
    socket.on('disconnect', () => setConn('offline'));
    socket.on('connect_error', () => setConn('offline'));
    socket.on('receive_message', (m) => {
      if (String(m.swapRequest) === String(id)) addMessage(m);
    });
    socket.on('swap_updated', (p) => {
      if (String(p.swapId) !== String(id)) return;
      loadSwap().catch(() => {});
    });
    const connectTimer = setTimeout(() => socket.connect(), 0);
    return () => {
      clearTimeout(connectTimer);
      if (socket.connected) socket.emit('leave_room', { swapId: id });
      socket.disconnect();
    };
  }, [id, addMessage, loadSwap, toast]);

  // Keep the newest message in view.
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages.length]);

  const me = String(user._id);
  const derived = useMemo(() => {
    if (!swap) return {};
    const iAmSender = String(swap.fromUser?._id) === me;
    // Admins can open any chat read-only (monitoring); they are not a party to the swap.
    const participant = iAmSender || String(swap.toUser?._id) === me;
    const other = iAmSender ? swap.toUser : swap.fromUser;
    const confirmed = (swap.confirmedBy || []).map(String);
    return {
      iAmSender,
      participant,
      other,
      iConfirmed: confirmed.includes(me),
      otherConfirmed: confirmed.includes(String(other?._id)),
      chatOpen: participant && CHAT_OPEN.includes(swap.status),
    };
  }, [swap, me]);

  const send = async (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || sending) return;
    if (t.length > 1000) return toast.error('Messages can be at most 1000 characters.');
    setSending(true);
    try {
      const socket = socketRef.current;
      // Prefer the socket; fall back to REST if the socket is down.
      const msg = socket?.connected ? await emitWithAck(socket, 'send_message', { swapId: id, text: t }) : (await api.post(`/swaps/${id}/messages`, { text: t })).message;
      addMessage(msg);
      setText('');
      if (swap.status === 'Accepted') loadSwap().catch(() => {});
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  const action = async (kind) => {
    if (kind === 'reject' && !window.confirm('Call off this swap? This cannot be undone.')) return;
    setBusy(kind);
    try {
      const d = await api.put(`/swaps/${id}/${kind}`);
      setSwap(d.swap);
      toast.success(
        kind === 'confirm'
          ? d.swap.status === 'Completed'
            ? 'Swap completed! 🎉 Both items are now marked as swapped.'
            : 'You confirmed. Waiting for the other person to confirm.'
          : 'Swap called off.'
      );
    } catch (err) {
      toast.error(err.message);
      loadSwap().catch(() => {});
    } finally {
      setBusy('');
    }
  };

  const submitDispute = async (e) => {
    e.preventDefault();
    if (disputeReason.trim().length < 10) return toast.error('Please describe the problem (at least 10 characters).');
    setBusy('dispute');
    try {
      const d = await api.put(`/swaps/${id}/dispute`, { reason: disputeReason.trim() });
      setSwap(d.swap);
      setShowDispute(false);
      setDisputeReason('');
      toast.success('Dispute raised. An admin will review it.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  if (loadState.loading) return <PageLoader label="Opening chat…" />;
  if (loadState.error)
    return (
      <div className="mx-auto max-w-lg">
        <BackLink to="/dashboard">Dashboard</BackLink>
        <ErrorState message={loadState.error} />
      </div>
    );

  const { iAmSender, participant, other, iConfirmed, otherConfirmed, chatOpen } = derived;
  const offered = swap.offeredItem;
  const requested = swap.requestedItem;
  const comparisonData = swap.comparison && {
    ...swap.comparison,
    offered: { title: offered.title, image: offered.images?.[0] },
    requested: { title: requested.title, image: requested.images?.[0] },
  };
  const dispute = swap.dispute;

  return (
    <div>
      <BackLink to="/dashboard">Dashboard</BackLink>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* ---- Chat column */}
        <section className="card flex h-[70vh] min-h-[420px] flex-col overflow-hidden" aria-label="Negotiation chat">
          <header className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={other?.name} />
              <div className="min-w-0">
                <p className="truncate font-semibold text-gray-900">{other?.name}</p>
                <p className="flex items-center gap-1.5 text-xs text-gray-500">
                  <span className={`inline-block h-2 w-2 rounded-full ${conn === 'online' ? 'bg-brand-500' : conn === 'connecting' ? 'bg-amber-400' : 'bg-gray-400'}`} aria-hidden="true" />
                  {conn === 'online' ? 'Live' : conn === 'connecting' ? 'Connecting…' : 'Offline — messages still send'}
                </p>
              </div>
            </div>
            <StatusBadge status={swap.status} />
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-gray-50 px-3 py-4 sm:px-4" aria-live="polite">
            {swap.notes && (
              <p className="mx-auto max-w-md rounded-lg bg-white px-3 py-2 text-center text-xs text-gray-500 ring-1 ring-gray-200">{swap.notes}</p>
            )}
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-sm text-gray-500">
                <p className="text-3xl" aria-hidden="true">💬</p>
                <p className="mt-2">{chatOpen ? 'No messages yet. Say hi and agree on the details!' : 'No messages in this swap.'}</p>
              </div>
            ) : (
              messages.map((m) => {
                const mine = String(m.sender?._id || m.sender) === me;
                return (
                  <div key={m._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm sm:max-w-[75%] ${mine ? 'rounded-br-sm bg-brand-600 text-white' : 'rounded-bl-sm bg-white text-gray-900 ring-1 ring-gray-200'}`}>
                      {!mine && <p className="mb-0.5 text-xs font-semibold text-brand-700">{m.sender?.name}</p>}
                      <p className="whitespace-pre-wrap break-words">{m.text}</p>
                      <p className={`mt-1 text-right text-[10px] ${mine ? 'text-brand-100' : 'text-gray-400'}`}>
                        {formatDate(m.timestamp)} · {formatTime(m.timestamp)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {chatOpen ? (
            <form onSubmit={send} className="flex gap-2 border-t border-gray-200 bg-white p-3">
              <label htmlFor="msg" className="sr-only">
                Message
              </label>
              <input
                id="msg"
                className="input flex-1"
                placeholder="Type a message…"
                value={text}
                maxLength={1000}
                onChange={(e) => setText(e.target.value)}
                autoComplete="off"
              />
              <button className="btn-primary" disabled={!text.trim() || sending} aria-label="Send message">
                {sending ? <Spinner className="h-4 w-4" /> : 'Send'}
              </button>
            </form>
          ) : (
            <p className="border-t border-gray-200 bg-white p-3 text-center text-sm text-gray-500">
              {!participant
                ? 'Admin view — read-only.'
                : swap.status === 'Pending'
                ? iAmSender
                  ? `Chat opens when ${other?.name} accepts your request.`
                  : 'Accept the request from your dashboard to start chatting.'
                : `This swap is ${swap.status.toLowerCase()} — the chat is read-only.`}
            </p>
          )}
        </section>

        {/* ---- Side panel */}
        <aside className="flex flex-col gap-4">
          <div className="card p-4">
            <h2 className="mb-3 text-sm font-semibold text-gray-900">The deal</h2>
            {[
              [iAmSender ? 'You give' : `${swap.fromUser?.name?.split(' ')[0]} gives`, offered],
              [iAmSender ? 'You get' : 'You give', requested],
            ].map(([label, item]) => (
              <Link key={item._id} to={`/listings/${item._id}`} className="mb-2 flex items-center gap-3 rounded-lg p-1 hover:bg-gray-50">
                <img src={item.images?.[0]} alt="" className="h-14 w-12 shrink-0 rounded-md object-cover" />
                <div className="min-w-0">
                  <p className="text-xs text-gray-500">{label}</p>
                  <p className="truncate text-sm font-medium text-gray-900">{item.title}</p>
                  <p className="text-xs text-gray-500">
                    {item.condition} · {formatValue(item.estimatedSwapValue)}
                  </p>
                </div>
              </Link>
            ))}
          </div>

          {comparisonData && (
            <ValueComparison
              data={comparisonData}
              compact
              offeredLabel={iAmSender ? 'You offer' : 'They offer'}
              requestedLabel={iAmSender ? 'You receive' : 'You give'}
            />
          )}

          {/* Agreement */}
          <div className="card p-4">
            <h2 className="text-sm font-semibold text-gray-900">Swap agreement</h2>
            {swap.status === 'Completed' ? (
              <p className="mt-2 rounded-lg bg-brand-50 p-3 text-sm text-brand-900">
                ✅ Completed{swap.completedAt ? ` on ${formatDate(swap.completedAt)}` : ''}. Both items are marked as swapped.
              </p>
            ) : swap.status === 'Rejected' ? (
              <p className="mt-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">This swap was called off.</p>
            ) : !participant ? (
              <p className="mt-2 text-sm text-gray-600">
                {(swap.confirmedBy || []).length}/2 parties have confirmed.
              </p>
            ) : (
              <>
                <ul className="mt-2 space-y-1 text-sm">
                  <li>{iConfirmed ? '✅' : '⏳'} You {iConfirmed ? 'confirmed' : 'have not confirmed yet'}</li>
                  <li>
                    {otherConfirmed ? '✅' : '⏳'} {other?.name} {otherConfirmed ? 'confirmed' : 'has not confirmed yet'}
                  </li>
                </ul>
                <p className="mt-2 text-xs text-gray-500">The swap completes when both of you confirm. Both listings are then marked “Swapped”.</p>
                <div className="mt-3 flex flex-col gap-2">
                  <button className="btn-primary" disabled={!chatOpen || iConfirmed || Boolean(busy)} onClick={() => action('confirm')}>
                    {busy === 'confirm' && <Spinner className="h-4 w-4" />}
                    {iConfirmed ? 'Waiting for the other person' : 'Confirm Swap Agreement'}
                  </button>
                  <button className="btn-secondary text-red-700" disabled={Boolean(busy)} onClick={() => action('reject')}>
                    {busy === 'reject' && <Spinner className="h-4 w-4" />} Call off swap
                  </button>
                </div>
                {swap.status === 'Pending' && <p className="mt-2 text-xs text-gray-500">Confirmation unlocks after the request is accepted.</p>}
              </>
            )}
          </div>

          {/* Dispute */}
          {participant && swap.status !== 'Rejected' && (
            <div className="card p-4">
              <h2 className="text-sm font-semibold text-gray-900">Need help?</h2>
              {dispute?.raised && !dispute.resolved ? (
                <p className="mt-2 text-sm text-amber-800">⚠️ A dispute is open: “{dispute.reason}”. An admin will review it.</p>
              ) : dispute?.resolved ? (
                <p className="mt-2 text-sm text-gray-700">Dispute resolved by admin: “{dispute.resolution}”</p>
              ) : showDispute ? (
                <form onSubmit={submitDispute} className="mt-2 space-y-2">
                  <label htmlFor="dispute" className="label">
                    What went wrong?
                  </label>
                  <textarea id="dispute" className="input" rows={3} maxLength={500} value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} />
                  <div className="flex gap-2">
                    <button className="btn-danger" disabled={busy === 'dispute'}>
                      Submit
                    </button>
                    <button type="button" className="btn-ghost" onClick={() => setShowDispute(false)}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button className="mt-2 text-sm font-medium text-red-700 hover:underline" onClick={() => setShowDispute(true)}>
                  Report a problem with this swap
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
