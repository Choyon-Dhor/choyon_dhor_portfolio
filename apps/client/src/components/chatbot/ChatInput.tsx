import { Send } from 'lucide-react';
import { useState, type FormEvent, type KeyboardEvent } from 'react';

interface ChatInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
}

const MAX_LENGTH = 500;

export function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [value, setValue] = useState('');

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setValue('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form className="chatbot-input" onSubmit={handleSubmit}>
      <textarea
        rows={1}
        value={value}
        maxLength={MAX_LENGTH}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask about Choyon's projects, skills, or education..."
        aria-label="Ask Choyon's AI Assistant"
      />
      <button
        type="submit"
        className="chatbot-input__send"
        disabled={disabled || !value.trim()}
        aria-label="Send message"
      >
        <Send size={16} />
      </button>
    </form>
  );
}
