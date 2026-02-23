import Anthropic from '@anthropic-ai/sdk';
import { env } from './env';
import type { Agenda, Transcript, KeyDecision, UnresolvedItem, ActionItem } from './types';

const anthropic = new Anthropic({
  apiKey: env.ANTHROPIC_API_KEY,
});

export interface AnalysisResult {
  summary: string;
  key_decisions: KeyDecision[];
  unresolved: UnresolvedItem[];
  action_items: ActionItem[];
  agenda_status: {
    agenda_title: string;
    status: 'resolved' | 'unresolved' | 'not_discussed';
    resolution: string | null;
  }[];
}

export async function analyzeMeeting(
  agendas: Agenda[],
  transcripts: Transcript[],
): Promise<AnalysisResult> {
  const agendaList = agendas
    .map((a, i) => `${i + 1}. ${a.title}${a.description ? ` - ${a.description}` : ''}`)
    .join('\n');

  const transcriptText = transcripts
    .sort((a, b) => a.timestamp_ms - b.timestamp_ms)
    .map((t) => `${t.speaker}: ${t.content}`)
    .join('\n');

  const prompt = `다음은 회의 트랜스크립트와 사전 등록된 안건 목록입니다.

[안건 목록]
${agendaList || '(사전 등록된 안건 없음)'}

[트랜스크립트]
${transcriptText}

다음을 분석해주세요:
1. 회의 요약 (3-5문장)
2. 각 안건별 결정 사항 (resolved/unresolved/not_discussed)
3. 안건 외에 추가로 논의된 중요 결정 사항
4. 미결정 사항 목록과 이유, 제안
5. 액션 아이템 (담당자, 내용, 기한)

다음 JSON 형식으로만 응답해주세요:
{
  "summary": "전체 요약",
  "key_decisions": [{"topic": "주제", "decision": "결정 내용", "details": "상세"}],
  "unresolved": [{"topic": "주제", "reason": "미결정 사유", "suggestion": "제안"}],
  "action_items": [{"assignee": "담당자", "task": "할 일", "deadline": "기한"}],
  "agenda_status": [{"agenda_title": "안건 제목", "status": "resolved|unresolved|not_discussed", "resolution": "결정 내용 또는 null"}]
}`;

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 4096,
    messages: [{ role: 'user', content: prompt }],
  });

  const content = message.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude');
  }

  // Extract JSON from response (handle markdown code blocks)
  let jsonText = content.text.trim();
  const jsonMatch = jsonText.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (jsonMatch) {
    jsonText = jsonMatch[1].trim();
  }

  return JSON.parse(jsonText) as AnalysisResult;
}

export function formatChatMessage(analysis: AnalysisResult): string {
  const lines: string[] = ['📋 회의 종료 요약', ''];

  if (analysis.key_decisions.length > 0) {
    lines.push('✅ 결정된 사항:');
    analysis.key_decisions.forEach((d, i) => {
      lines.push(`${i + 1}. ${d.topic} - ${d.decision}`);
    });
    lines.push('');
  }

  if (analysis.unresolved.length > 0) {
    lines.push('❌ 미결정 사항:');
    analysis.unresolved.forEach((u, i) => {
      lines.push(`${i + 1}. ${u.topic} - ${u.reason}`);
    });
    lines.push('');
  }

  if (analysis.action_items.length > 0) {
    lines.push('📌 액션 아이템:');
    analysis.action_items.forEach((a) => {
      lines.push(`- ${a.assignee}: ${a.task}${a.deadline ? ` (${a.deadline})` : ''}`);
    });
    lines.push('');
  }

  lines.push('상세 회의록은 대시보드에서 확인하세요.');

  return lines.join('\n');
}
