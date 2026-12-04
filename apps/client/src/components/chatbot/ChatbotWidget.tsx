import { MessageCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ChatWindow } from './ChatWindow';
import { sendChatMessage } from './chatbot.api';
import type { ChatHistoryPayload, ChatMessageItem } from './chatbot.types';
import './chatbot.css';

const WELCOME_MESSAGE: ChatMessageItem = {
  id: 'welcome',
  role: 'assistant',
  content:
    "Hi! I'm Choyon Dhor's personal portfolio assistant. Ask me about his education, technical skills, projects (such as ROOFTOP REBELS or Handwritten Digit Recognition), leadership experience, or how to contact him.",
  timestamp: new Date().toISOString()
};

export function ChatbotWidget() {
  const isEnabled = import.meta.env.VITE_CHATBOT_ENABLED !== 'false';
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessageItem[]>([WELCOME_MESSAGE]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!isEnabled) return null;

  const handleSend = async (question: string) => {
    if (loading) return;

    const userMsg: ChatMessageItem = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: new Date().toISOString()
    };

    const history: ChatHistoryPayload[] = messages
      .filter((m) => m.id !== 'welcome' && !m.isError && m.content.trim().length > 0)
      .slice(-4)
      .map((m) => ({
        role: m.role,
        content: m.content.trim().slice(0, 600)
      }));

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const response = await sendChatMessage(question, history);
      const botMsg: ChatMessageItem = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        content: response.answer,
        sources: response.sources,
        restricted: response.restricted,
        isError: !response.success,
        timestamp: new Date().toISOString()
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      const errorText =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to reach the assistant right now. Please try again in a moment.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: errorText,
          isError: true,
          timestamp: new Date().toISOString()
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setMessages([{ ...WELCOME_MESSAGE, timestamp: new Date().toISOString() }]);
  };

  return (
    <div className={`chatbot-shell${open ? ' is-open' : ''}`}>
      {open && (
        <ChatWindow
          messages={messages}
          loading={loading}
          onSend={handleSend}
          onClear={handleClear}
          onClose={() => setOpen(false)}
        />
      )}

      <button
        type="button"
        className="chatbot-fab"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? "Close Choyon's AI Assistant" : "Open Choyon's AI Assistant"}
      >
        {open ? <X size={20} /> : <MessageCircle size={20} />}
        <span>{open ? 'Close' : 'Ask AI'}</span>
      </button>
    </div>
  );
}
