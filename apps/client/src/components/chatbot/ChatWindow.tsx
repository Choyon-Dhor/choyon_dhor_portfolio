import { Bot, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ChatInput } from './ChatInput';
import { ChatMessage } from './ChatMessage';
import { SuggestedQuestions } from './SuggestedQuestions';
import type { ChatMessageItem } from './chatbot.types';

interface ChatWindowProps {
  messages: ChatMessageItem[];
  loading: boolean;
  onSend: (question: string) => void;
  onClear: () => void;
  onClose: () => void;
}

export function ChatWindow({ messages, loading, onSend, onClear, onClose }: ChatWindowProps) {
  const endRef = useRef<HTMLDivElement | null>(null);
  const showSuggestions = messages.length <= 1;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  return (
    <section className="chatbot-window" role="dialog" aria-label="Choyon's AI Assistant">
      <header className="chatbot-header">
        <div className="chatbot-header__brand">
          <span className="chatbot-header__avatar" aria-hidden="true">
            <Bot size={18} />
          </span>
          <div>
            <h2>Choyon&apos;s AI Assistant</h2>
            <p>Ask me about Choyon&apos;s background and projects.</p>
          </div>
        </div>
        <div className="chatbot-header__actions">
          <button
            type="button"
            className="chatbot-icon-btn"
            onClick={onClear}
            aria-label="Clear conversation"
            title="Clear conversation"
          >
            <RotateCcw size={15} />
          </button>
          <button
            type="button"
            className="chatbot-icon-btn"
            onClick={onClose}
            aria-label="Close assistant"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>
      </header>

      <div className="chatbot-body" aria-live="polite">
        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}

        {showSuggestions && <SuggestedQuestions onSelect={onSend} disabled={loading} />}

        {loading && (
          <div className="chatbot-msg chatbot-msg--assistant">
            <div className="chatbot-msg__bubble chatbot-typing" aria-label="Assistant is thinking">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <ChatInput onSend={onSend} disabled={loading} />
    </section>
  );
}
