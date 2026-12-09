'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Navbar } from '@/components/layout/navbar';
import { Sidebar } from '@/components/layout/sidebar';
import { ChatPanel } from '@/components/lecture/chat-panel';
import { api } from '@/lib/api';
import type { ChatMessage } from '@/types';

const GREETING: ChatMessage = {
  id: 'greeting',
  role: 'assistant',
  content:
    "Hi! 👋 I'm **UnityAI**, your study assistant. Ask me anything, for example:\n\n- *Explain gradient descent like I'm new to it*\n- *What's the difference between a stack and a queue?*\n- *Give me 3 practice questions on photosynthesis*\n\nFor answers **from a specific lecture** (with clickable timestamps), open the lecture and use its **Chat** tab.",
  createdAt: new Date(0).toISOString(),
};

/** General study chat (not tied to a lecture). Supports /chat?q=... to send a first question. */
export default function GeneralChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const sentInitial = useRef(false);

  const handleSendMessage = async (content: string) => {
    const now = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `u-${now}`, role: 'user', content, createdAt: new Date().toISOString() },
    ]);

    const res = await api.chat.sendGeneralMessage(content);
    setMessages((prev) => [
      ...prev,
      {
        id: `a-${now}`,
        role: 'assistant',
        content:
          res.success && res.data
            ? res.data.answer
            : res.error || "I couldn't reach the AI service. The server may be waking up. Please try again in a few seconds.",
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  // A question typed on the home page arrives as ?q=...; send it once.
  useEffect(() => {
    if (sentInitial.current) return;
    sentInitial.current = true;
    const q = new URLSearchParams(window.location.search).get('q')?.trim();
    if (q) {
      window.history.replaceState(null, '', '/chat');
      // Deferred so the first render finishes before the request starts.
      setTimeout(() => void handleSendMessage(q), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg-primary)]">
      <Navbar />
      <div className="flex">
        <Sidebar />
        <main className="flex-1 min-w-0 h-[calc(100vh-5rem)] flex flex-col">
          <div className="flex-1 flex flex-col w-full max-w-4xl mx-auto min-h-0">
            <ChatPanel messages={messages} onSendMessage={handleSendMessage} id="general-chat" />
          </div>
        </main>
      </div>
    </div>
  );
}
