import { env } from './env';

const RECALL_BASE_URL = 'https://us-west-2.recall.ai/api/v1';

async function recallFetch(path: string, options: RequestInit = {}) {
  const response = await fetch(`${RECALL_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Authorization': `Token ${env.RECALL_API_KEY}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Recall API error (${response.status}): ${errorBody}`);
  }

  return response.json();
}

export interface CreateBotParams {
  meetingUrl: string;
  webhookUrl: string;
  botName?: string;
  language?: string;
  deepgramModel?: string;
}

export async function createBot({
  meetingUrl,
  webhookUrl,
  botName = '회의록 봇',
  language = 'ko',
  deepgramModel = 'nova-2',
}: CreateBotParams): Promise<{ id: string }> {
  return recallFetch('/bot/', {
    method: 'POST',
    body: JSON.stringify({
      meeting_url: meetingUrl,
      bot_name: botName,
      recording_config: {
        transcript: {
          provider: {
            deepgram_streaming: {
              model: deepgramModel,
              language,
            },
          },
        },
        realtime_endpoints: [
          {
            type: 'webhook',
            url: `${webhookUrl}/api/webhooks/transcript`,
            events: ['transcript.data'],
          },
        ],
      },
      chat: {
        on_bot_join: {
          send_to: 'everyone',
          message: `${botName}이 참여했습니다. 회의 내용을 기록합니다.`,
        },
      },
    }),
  });
}

export async function getBotStatus(botId: string) {
  return recallFetch(`/bot/${botId}/`);
}

export async function sendChatMessage(botId: string, message: string) {
  return recallFetch(`/bot/${botId}/send_chat_message/`, {
    method: 'POST',
    body: JSON.stringify({
      message,
    }),
  });
}

export async function removeBot(botId: string) {
  return recallFetch(`/bot/${botId}/leave/`, {
    method: 'POST',
  });
}
