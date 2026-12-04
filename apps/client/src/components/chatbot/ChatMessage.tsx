import ReactMarkdown from 'react-markdown';
import type { ChatMessageItem } from './chatbot.types';

interface ChatMessageProps {
  message: ChatMessageItem;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === 'user';

  return (
    <div className={`chatbot-msg chatbot-msg--${message.role}${message.isError ? ' chatbot-msg--error' : ''}`}>
      <div className="chatbot-msg__bubble">
        {isUser ? (
          <p>{message.content}</p>
        ) : (
          <div className="chatbot-msg__markdown">
            <ReactMarkdown
              components={{
                a: ({ href, children }) => (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                )
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        )}

        {!isUser && message.sources && message.sources.length > 0 && (
          <div className="chatbot-msg__sources" aria-label="Knowledge sources">
            {message.sources.map((src) => (
              <span key={`${src.type}-${src.title}`} className="chatbot-source-pill">
                {src.title}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
