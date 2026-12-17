'use client';

import React, { useRef, useState } from 'react';
import { Bot, Send, Square, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { API_BASE, apiFetch } from '@/lib/api';
import { useApp } from './Providers';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  correlationId?: string;
  sources?: { sourceRef: string; excerpt: string }[];
  feedbackGiven?: 'up' | 'down';
}

export function AiAssistantDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { token } = useApp();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (!open) return null;

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg: ChatMessage = { id: String(Date.now()), role: 'user', content: input.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError(null);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch(`${API_BASE}/ai/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message: userMsg.content }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || 'AI Assistant is temporarily unavailable');
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      const assistantId = `${Date.now()}-ai`;
      setMessages((prev) => [...prev, { id: assistantId, role: 'assistant', content: '' }]);

      if (reader) {
        let buffer = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const evt = JSON.parse(line.slice(6));
            if (evt.type === 'token') {
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + evt.content } : m))
              );
            } else if (evt.type === 'done') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, content: evt.answer, correlationId: evt.correlationId, sources: evt.sources }
                    : m
                )
              );
            }
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setError('Response cancelled by user.');
      } else {
        setError((err as Error).message || 'AI service unavailable. Core marketplace remains usable.');
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }

  async function submitFeedback(msg: ChatMessage, helpful: boolean) {
    if (!msg.correlationId) return;
    await apiFetch('/ai/feedback', {
      method: 'POST',
      body: JSON.stringify({ correlationId: msg.correlationId, helpful }),
    }).catch(() => undefined);
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedbackGiven: helpful ? 'up' : 'down' } : m))
    );
  }

  return (
    <aside
      aria-label="MarketSphere AI Assistant"
      className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
    >
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <Bot className="h-5 w-5 text-indigo-600" />
          <span>MarketSphere AI Assistant</span>
        </div>
        <button onClick={onClose} aria-label="Close AI Assistant" className="rounded p-1 hover:bg-slate-100">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
        {messages.length === 0 && (
          <p className="rounded-lg bg-slate-50 p-3 text-slate-600">
            Ask about products, return policies, or order guidance. Responses cite verified MarketSphere records.
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg p-3 ${
              m.role === 'user' ? 'ml-8 bg-indigo-600 text-white' : 'mr-4 border border-slate-200 bg-slate-50 text-slate-800'
            }`}
          >
            <p className="whitespace-pre-wrap">{m.content}</p>
            {m.sources && m.sources.length > 0 && (
              <div className="mt-2 border-t border-slate-200 pt-2 text-xs text-slate-600">
                <span className="font-medium">Sources: </span>
                {m.sources.map((s) => s.sourceRef).join(', ')}
              </div>
            )}
            {m.role === 'assistant' && m.correlationId && (
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                <span>Helpful?</span>
                <button
                  onClick={() => submitFeedback(m, true)}
                  aria-label="Thumbs up"
                  className={`rounded p-1 ${m.feedbackGiven === 'up' ? 'text-emerald-600' : 'hover:bg-slate-200'}`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => submitFeedback(m, false)}
                  aria-label="Thumbs down"
                  className={`rounded p-1 ${m.feedbackGiven === 'down' ? 'text-rose-600' : 'hover:bg-slate-200'}`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        ))}
        {error && <div className="rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800">{error}</div>}
      </div>

      <form onSubmit={handleSend} className="flex items-center gap-2 border-t p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask MarketSphere AI..."
          className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
        {loading ? (
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="rounded-md bg-rose-600 p-2 text-white hover:bg-rose-700"
            aria-label="Stop generation"
          >
            <Square className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="submit"
            className="rounded-md bg-indigo-600 p-2 text-white hover:bg-indigo-700"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        )}
      </form>
    </aside>
  );
}
