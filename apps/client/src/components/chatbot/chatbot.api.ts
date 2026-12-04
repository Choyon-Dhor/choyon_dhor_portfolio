import { api } from '../../lib/api';
import type { ChatHistoryPayload, ChatResponsePayload } from './chatbot.types';

export async function sendChatMessage(
  message: string,
  history: ChatHistoryPayload[]
): Promise<ChatResponsePayload> {
  const cleanHistory = history
    .filter((item) => (item.role === 'user' || item.role === 'assistant') && item.content.trim().length > 0)
    .slice(-4)
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, 600)
    }));

  const { data } = await api.post<ChatResponsePayload>(
    '/chat',
    {
      message: message.trim().slice(0, 500),
      history: cleanHistory
    },
    {
      timeout: 20_000
    }
  );
  return data;
}
