import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, Users } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { getSocket } from '@/services/socket';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

const QUICK_BANTER = [
  'Nice buy!',
  'Too pricey!',
  'What a steal!',
  'All-rounder alert!',
  'Ready!',
];

export default function RoomChat({ roomId, initialMessages = [], onlineCount = 1, compact = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    if (Array.isArray(initialMessages) && initialMessages.length > 0) {
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const merged = [...prev];
        for (const m of initialMessages) {
          if (!seen.has(m.id)) merged.push(m);
        }
        return merged.sort((a, b) => a.id - b.id).slice(-60);
      });
    }
  }, [initialMessages]);

  useEffect(() => {
    const socket = getSocket();
    const onIncoming = (msg) => {
      if (!msg || msg.room_id !== roomId) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg].slice(-60);
      });
    };
    socket.on('room:chat_message', onIncoming);
    return () => {
      socket.off('room:chat_message', onIncoming);
    };
  }, [roomId]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessage = async (textToSend) => {
    const clean = (textToSend ?? draft).trim();
    if (!clean) return;
    if (!user) {
      toast.error('Sign in to chat in this room');
      return;
    }
    setSending(true);
    try {
      const socket = getSocket();
      if (socket.connected) {
        await new Promise((resolve, reject) => {
          socket.emit('room:chat_send', { roomId, message: clean }, (ack) => {
            if (ack?.error) reject(new Error(ack.error));
            else resolve(ack);
          });
        });
      } else {
        await apiFetch(`/api/rooms/${roomId}/chat`, {
          method: 'POST',
          body: JSON.stringify({ message: clean }),
        });
      }
      if (textToSend === undefined) setDraft('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="comic-card p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between border-b-2 border-[#111827] pb-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-[#166534] text-[#FACC15] border-2 border-[#111827] flex items-center justify-center">
            <MessageSquare className="w-3.5 h-3.5" />
          </span>
          <div>
            <h3 className="font-display font-bold text-sm text-[#111827] uppercase leading-none">
              Room Locker Chat
            </h3>
            <span className="text-[11px] text-emerald-700 font-semibold">Instant Live Sync</span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] border border-[#111827] text-[11px] font-bold text-[#166534]">
          <Users className="w-3 h-3" /> {onlineCount} Online
        </span>
      </div>

      {/* Message Stream */}
      <div
        ref={listRef}
        className={`${compact ? 'h-44' : 'h-56'} overflow-y-auto space-y-2 pr-1 text-xs bg-[#F4FBF7] rounded-xl border-2 border-[#111827]/15 p-2.5`}
      >
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center text-[#4B5563] px-3">
            No messages yet. Say hello or coordinate your draft picks!
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user && m.user_id === user.id;
            return (
              <div
                key={m.id}
                className={`rounded-xl px-2.5 py-1.5 border ${
                  isMine
                    ? 'bg-[#DCFCE7] border-[#166534]/40 ml-4'
                    : 'bg-white border-[#111827]/15 mr-4'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold text-[#111827] flex items-center gap-1.5">
                    <span
                      className="px-1.5 py-0.5 rounded text-white font-mono text-[9px]"
                      style={{ backgroundColor: m.team_color || '#166534' }}
                    >
                      {m.team_short || 'HOST'}
                    </span>
                    {m.sender_name}
                  </span>
                  <span className="text-[#6B7280] font-mono">
                    {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="text-[#111827] mt-0.5 break-words font-medium">{m.message}</div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Reactions */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_BANTER.map((phrase) => (
          <button
            key={phrase}
            type="button"
            onClick={() => sendMessage(phrase)}
            disabled={sending || !user}
            className="px-2 py-1 rounded-lg bg-[#FEF9C3] hover:bg-[#FACC15] border border-[#111827] text-[10px] font-bold text-[#111827] cursor-pointer disabled:opacity-40"
          >
            {phrase}
          </button>
        ))}
      </div>

      {/* Chat Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2"
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={user ? 'Talk with players in real time...' : 'Sign in to chat...'}
          disabled={!user || sending}
          maxLength={400}
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-xs text-[#111827] focus:outline-none focus:border-[#166534]"
        />
        <button
          type="submit"
          disabled={!user || sending || !draft.trim()}
          className="comic-btn-green px-3 py-2 text-xs cursor-pointer shrink-0"
          aria-label="Send message"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}

