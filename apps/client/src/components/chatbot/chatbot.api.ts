import { api } from '../../lib/api';
import type { ChatHistoryPayload, ChatResponsePayload } from './chatbot.types';

export async function sendChatMessage(
  message: string,
  history: ChatHistoryPayload[]
): Promise<ChatResponsePayload> {
  const { data } = await api.post<ChatResponsePayload>(
    '/chat',
    {
      message,
      history: history.slice(-4)
    },
    {
      timeout: 20_000
    }
  );
  return data;
}
