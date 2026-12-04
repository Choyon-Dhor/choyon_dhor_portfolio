export interface ChatSource {
  title: string;
  type: string;
}

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: ChatSource[];
  restricted?: boolean;
  isError?: boolean;
  timestamp: string;
}

export interface ChatHistoryPayload {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatResponsePayload {
  success: boolean;
  answer: string;
  sources: ChatSource[];
  restricted?: boolean;
  fallback?: boolean;
}
