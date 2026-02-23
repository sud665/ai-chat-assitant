# AI Meeting Assistant Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Recall.ai + Deepgram + Claude API 기반 Google Meet 회의록 봇 구현

**Architecture:** Next.js 16 API Routes로 백엔드, Supabase로 DB, Recall.ai로 봇 관리 및 Deepgram 한국어 STT, Claude API로 회의 분석. 프론트엔드는 Next.js + Tailwind CSS 대시보드.

**Tech Stack:** Next.js 16, React 19, Tailwind CSS 4, Supabase (PostgreSQL), Recall.ai API, Deepgram (via Recall.ai), Anthropic Claude API

**Design Doc:** `docs/plans/2026-02-23-meeting-assistant-design.md`

---

## Task 1: Install Dependencies

**Files:**
- Modify: `package.json`

**Step 1: Install runtime dependencies**

Run:
```bash
npm install @supabase/supabase-js @anthropic-ai/sdk
```

These are the only external SDKs needed. Recall.ai is accessed via REST API (no SDK needed).

**Step 2: Create .env.local template**

Create: `src/lib/env.ts`

```typescript
// Environment variable validation
function getEnvVar(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

export const env = {
  get RECALL_API_KEY() { return getEnvVar('RECALL_API_KEY'); },
  get RECALL_WEBHOOK_SECRET() { return process.env.RECALL_WEBHOOK_SECRET || ''; },
  get DEEPGRAM_API_KEY() { return getEnvVar('DEEPGRAM_API_KEY'); },
  get ANTHROPIC_API_KEY() { return getEnvVar('ANTHROPIC_API_KEY'); },
  get SUPABASE_URL() { return getEnvVar('NEXT_PUBLIC_SUPABASE_URL'); },
  get SUPABASE_ANON_KEY() { return getEnvVar('NEXT_PUBLIC_SUPABASE_ANON_KEY'); },
  get SUPABASE_SERVICE_ROLE_KEY() { return getEnvVar('SUPABASE_SERVICE_ROLE_KEY'); },
};
```

**Step 3: Create .env.local with placeholder values**

Create: `.env.local`

```
# Recall.ai
RECALL_API_KEY=your_recall_api_key
RECALL_WEBHOOK_SECRET=your_webhook_secret

# Deepgram (Recall.ai에서 사용)
DEEPGRAM_API_KEY=your_deepgram_api_key

# Claude AI
ANTHROPIC_API_KEY=your_anthropic_api_key

# Supabase
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

**Step 4: Add .env.local to .gitignore**

Verify `.gitignore` already has `.env*.local`. If not, add it.

**Step 5: Verify install**

Run: `npm run build`
Expected: Build succeeds

**Step 6: Commit**

```bash
git add package.json package-lock.json src/lib/env.ts .gitignore
git commit -m "chore: install supabase and anthropic dependencies, add env config"
```

---

## Task 2: Supabase Client + Database Types

**Files:**
- Create: `src/lib/supabase.ts`
- Create: `src/lib/types.ts`

**Step 1: Create Supabase client**

Create: `src/lib/supabase.ts`

```typescript
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Client-side (browser) - uses anon key with RLS
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Server-side - uses service role key, bypasses RLS
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
```

**Step 2: Create TypeScript types matching Supabase schema**

Create: `src/lib/types.ts`

```typescript
export type MeetingStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export interface Meeting {
  id: string;
  title: string;
  meeting_url: string;
  recall_bot_id: string | null;
  status: MeetingStatus;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
}

export interface Agenda {
  id: string;
  meeting_id: string;
  title: string;
  description: string | null;
  is_resolved: boolean;
  resolution: string | null;
  sort_order: number;
  created_at: string;
}

export interface Transcript {
  id: string;
  meeting_id: string;
  speaker: string;
  content: string;
  timestamp_ms: number;
  created_at: string;
}

export interface KeyDecision {
  topic: string;
  decision: string;
  details: string;
}

export interface UnresolvedItem {
  topic: string;
  reason: string;
  suggestion: string;
}

export interface ActionItem {
  assignee: string;
  task: string;
  deadline: string;
}

export interface MeetingNote {
  id: string;
  meeting_id: string;
  summary: string;
  key_decisions: KeyDecision[];
  unresolved: UnresolvedItem[];
  action_items: ActionItem[];
  raw_analysis: Record<string, unknown>;
  created_at: string;
}

// API request/response types
export interface CreateMeetingRequest {
  title: string;
  meeting_url: string;
  agendas: { title: string; description?: string }[];
}

export interface RecallWebhookPayload {
  event: string;
  data: {
    bot_id: string;
    [key: string]: unknown;
  };
}

export interface RecallTranscriptPayload {
  event: 'bot.transcription';
  data: {
    bot_id: string;
    transcript: {
      speaker: string | null;
      speaker_id: number | null;
      words: { text: string; start_time: number; end_time: number }[];
      is_final: boolean;
    } | null;
  };
}
```

**Step 3: Commit**

```bash
git add src/lib/supabase.ts src/lib/types.ts
git commit -m "feat: add supabase client and typescript types"
```

---

## Task 3: Supabase Database Schema Setup

**Files:**
- Create: `supabase/migrations/001_initial_schema.sql`

**Step 1: Create migration file**

Create: `supabase/migrations/001_initial_schema.sql`

```sql
-- Enable UUID generation
create extension if not exists "uuid-ossp";

-- Meetings table
create table meetings (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  meeting_url text not null,
  recall_bot_id text,
  status text not null default 'scheduled' check (status in ('scheduled', 'in_progress', 'completed', 'cancelled')),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

-- Agendas table
create table agendas (
  id uuid primary key default uuid_generate_v4(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  title text not null,
  description text,
  is_resolved boolean not null default false,
  resolution text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Transcripts table
create table transcripts (
  id uuid primary key default uuid_generate_v4(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  speaker text not null default 'Unknown',
  content text not null,
  timestamp_ms bigint not null default 0,
  created_at timestamptz not null default now()
);

-- Meeting notes table
create table meeting_notes (
  id uuid primary key default uuid_generate_v4(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  summary text not null,
  key_decisions jsonb not null default '[]',
  unresolved jsonb not null default '[]',
  action_items jsonb not null default '[]',
  raw_analysis jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- Indexes for common queries
create index idx_agendas_meeting_id on agendas(meeting_id);
create index idx_transcripts_meeting_id on transcripts(meeting_id);
create index idx_transcripts_meeting_timestamp on transcripts(meeting_id, timestamp_ms);
create index idx_meeting_notes_meeting_id on meeting_notes(meeting_id);
create index idx_meetings_status on meetings(status);
create index idx_meetings_recall_bot_id on meetings(recall_bot_id);
```

**Step 2: Run migration in Supabase**

Go to Supabase Dashboard → SQL Editor → paste and run the migration SQL.
Alternatively, if using Supabase CLI: `supabase db push`

**Step 3: Commit**

```bash
git add supabase/migrations/001_initial_schema.sql
git commit -m "feat: add supabase database schema migration"
```

---

## Task 4: Recall.ai API Client

**Files:**
- Create: `src/lib/recall.ts`

**Step 1: Create Recall.ai API wrapper**

Create: `src/lib/recall.ts`

```typescript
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
```

**Step 2: Commit**

```bash
git add src/lib/recall.ts
git commit -m "feat: add recall.ai API client"
```

---

## Task 5: Claude AI Analysis Service

**Files:**
- Create: `src/lib/ai-analysis.ts`

**Step 1: Create Claude analysis service**

Create: `src/lib/ai-analysis.ts`

```typescript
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
```

**Step 2: Commit**

```bash
git add src/lib/ai-analysis.ts
git commit -m "feat: add claude AI meeting analysis service"
```

---

## Task 6: API Routes - Meetings CRUD

**Files:**
- Create: `src/app/api/meetings/route.ts`
- Create: `src/app/api/meetings/[id]/route.ts`

**Step 1: Create meetings list + create endpoint**

Create: `src/app/api/meetings/route.ts`

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createBot } from '@/lib/recall';
import type { CreateMeetingRequest } from '@/lib/types';

// GET /api/meetings - list all meetings
export async function GET() {
  const { data, error } = await supabaseAdmin
    .from('meetings')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}

// POST /api/meetings - create a meeting and deploy bot
export async function POST(request: NextRequest) {
  const body: CreateMeetingRequest = await request.json();

  if (!body.title || !body.meeting_url) {
    return NextResponse.json(
      { error: 'title and meeting_url are required' },
      { status: 400 },
    );
  }

  // 1. Create meeting record
  const { data: meeting, error: meetingError } = await supabaseAdmin
    .from('meetings')
    .insert({ title: body.title, meeting_url: body.meeting_url })
    .select()
    .single();

  if (meetingError || !meeting) {
    return NextResponse.json({ error: meetingError?.message }, { status: 500 });
  }

  // 2. Create agendas if provided
  if (body.agendas?.length) {
    const agendaRows = body.agendas.map((a, i) => ({
      meeting_id: meeting.id,
      title: a.title,
      description: a.description || null,
      sort_order: i,
    }));

    const { error: agendaError } = await supabaseAdmin
      .from('agendas')
      .insert(agendaRows);

    if (agendaError) {
      return NextResponse.json({ error: agendaError.message }, { status: 500 });
    }
  }

  // 3. Create Recall.ai bot
  try {
    const webhookBaseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
    const bot = await createBot({
      meetingUrl: body.meeting_url,
      webhookUrl: webhookBaseUrl,
    });

    // 4. Update meeting with bot ID
    await supabaseAdmin
      .from('meetings')
      .update({ recall_bot_id: bot.id, status: 'in_progress', started_at: new Date().toISOString() })
      .eq('id', meeting.id);

    return NextResponse.json({ ...meeting, recall_bot_id: bot.id }, { status: 201 });
  } catch (err) {
    // Bot creation failed, but meeting is saved
    const message = err instanceof Error ? err.message : 'Failed to create bot';
    return NextResponse.json(
      { error: message, meeting_id: meeting.id },
      { status: 502 },
    );
  }
}
```

**Step 2: Create single meeting endpoint**

Create: `src/app/api/meetings/[id]/route.ts`

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

// GET /api/meetings/:id - get meeting with agendas, notes, transcripts
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const [meetingRes, agendasRes, notesRes, transcriptsRes] = await Promise.all([
    supabaseAdmin.from('meetings').select('*').eq('id', id).single(),
    supabaseAdmin.from('agendas').select('*').eq('meeting_id', id).order('sort_order'),
    supabaseAdmin.from('meeting_notes').select('*').eq('meeting_id', id).single(),
    supabaseAdmin.from('transcripts').select('*').eq('meeting_id', id).order('timestamp_ms'),
  ]);

  if (meetingRes.error) {
    return NextResponse.json({ error: 'Meeting not found' }, { status: 404 });
  }

  return NextResponse.json({
    meeting: meetingRes.data,
    agendas: agendasRes.data || [],
    notes: notesRes.data || null,
    transcripts: transcriptsRes.data || [],
  });
}
```

**Step 3: Commit**

```bash
git add src/app/api/meetings/
git commit -m "feat: add meetings CRUD API routes"
```

---

## Task 7: API Routes - Webhooks (Recall.ai + Transcript)

**Files:**
- Create: `src/app/api/webhooks/recall/route.ts`
- Create: `src/app/api/webhooks/transcript/route.ts`

**Step 1: Create Recall.ai event webhook**

Create: `src/app/api/webhooks/recall/route.ts`

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { analyzeMeeting, formatChatMessage } from '@/lib/ai-analysis';
import { sendChatMessage } from '@/lib/recall';
import type { Agenda, Transcript } from '@/lib/types';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const event = body.event;
  const botId = body.data?.bot_id;

  if (!botId) {
    return NextResponse.json({ error: 'Missing bot_id' }, { status: 400 });
  }

  // Find meeting by bot ID
  const { data: meeting } = await supabaseAdmin
    .from('meetings')
    .select('*')
    .eq('recall_bot_id', botId)
    .single();

  if (!meeting) {
    return NextResponse.json({ error: 'Meeting not found' }, { status: 404 });
  }

  if (event === 'bot.status_change') {
    const status = body.data?.status?.code;

    if (status === 'in_call_not_recording' || status === 'in_call_recording') {
      await supabaseAdmin
        .from('meetings')
        .update({ status: 'in_progress', started_at: new Date().toISOString() })
        .eq('id', meeting.id);
    }

    if (status === 'done' || status === 'fatal') {
      // Meeting ended - run AI analysis
      await supabaseAdmin
        .from('meetings')
        .update({ status: 'completed', ended_at: new Date().toISOString() })
        .eq('id', meeting.id);

      // Fetch all transcripts and agendas
      const [transcriptsRes, agendasRes] = await Promise.all([
        supabaseAdmin
          .from('transcripts')
          .select('*')
          .eq('meeting_id', meeting.id)
          .order('timestamp_ms'),
        supabaseAdmin
          .from('agendas')
          .select('*')
          .eq('meeting_id', meeting.id)
          .order('sort_order'),
      ]);

      const transcripts = (transcriptsRes.data || []) as Transcript[];
      const agendas = (agendasRes.data || []) as Agenda[];

      if (transcripts.length > 0) {
        try {
          // Run Claude analysis
          const analysis = await analyzeMeeting(agendas, transcripts);

          // Save meeting notes
          await supabaseAdmin.from('meeting_notes').insert({
            meeting_id: meeting.id,
            summary: analysis.summary,
            key_decisions: analysis.key_decisions,
            unresolved: analysis.unresolved,
            action_items: analysis.action_items,
            raw_analysis: analysis,
          });

          // Update agenda statuses
          for (const agendaStatus of analysis.agenda_status) {
            const matchingAgenda = agendas.find((a) => a.title === agendaStatus.agenda_title);
            if (matchingAgenda) {
              await supabaseAdmin
                .from('agendas')
                .update({
                  is_resolved: agendaStatus.status === 'resolved',
                  resolution: agendaStatus.resolution,
                })
                .eq('id', matchingAgenda.id);
            }
          }

          // Send chat summary (bot may have already left, so catch errors)
          try {
            const chatMessage = formatChatMessage(analysis);
            await sendChatMessage(botId, chatMessage);
          } catch {
            // Bot already left the meeting, chat message could not be sent
          }
        } catch (err) {
          console.error('AI analysis failed:', err);
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
```

**Step 2: Create transcript webhook**

Create: `src/app/api/webhooks/transcript/route.ts`

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const botId = body.data?.bot_id;
  const transcript = body.data?.transcript;

  if (!botId || !transcript || !transcript.is_final) {
    // Only process final transcripts
    return NextResponse.json({ ok: true });
  }

  // Find meeting by bot ID
  const { data: meeting } = await supabaseAdmin
    .from('meetings')
    .select('id')
    .eq('recall_bot_id', botId)
    .single();

  if (!meeting) {
    return NextResponse.json({ error: 'Meeting not found' }, { status: 404 });
  }

  // Combine words into full text
  const words = transcript.words || [];
  const fullText = words.map((w: { text: string }) => w.text).join(' ').trim();

  if (!fullText) {
    return NextResponse.json({ ok: true });
  }

  const startTime = words.length > 0 ? Math.round(words[0].start_time * 1000) : 0;

  await supabaseAdmin.from('transcripts').insert({
    meeting_id: meeting.id,
    speaker: transcript.speaker || 'Unknown',
    content: fullText,
    timestamp_ms: startTime,
  });

  return NextResponse.json({ ok: true });
}
```

**Step 3: Commit**

```bash
git add src/app/api/webhooks/
git commit -m "feat: add recall.ai and transcript webhook handlers"
```

---

## Task 8: Settings Page API + Storage

**Files:**
- Create: `src/app/api/settings/route.ts`
- Create: `supabase/migrations/002_settings_table.sql`

**Step 1: Create settings migration**

Create: `supabase/migrations/002_settings_table.sql`

```sql
create table settings (
  id uuid primary key default uuid_generate_v4(),
  key text unique not null,
  value text not null,
  updated_at timestamptz not null default now()
);

-- Insert default settings
insert into settings (key, value) values
  ('transcription_language', 'ko'),
  ('deepgram_model', 'nova-2'),
  ('bot_name', '회의록 봇');
```

Run this migration in Supabase SQL Editor.

**Step 2: Create settings API**

Create: `src/app/api/settings/route.ts`

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

// GET /api/settings
export async function GET() {
  const { data, error } = await supabaseAdmin
    .from('settings')
    .select('key, value');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const settings: Record<string, string> = {};
  for (const row of data || []) {
    settings[row.key] = row.value;
  }

  return NextResponse.json(settings);
}

// PUT /api/settings
export async function PUT(request: NextRequest) {
  const body: Record<string, string> = await request.json();

  for (const [key, value] of Object.entries(body)) {
    await supabaseAdmin
      .from('settings')
      .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  }

  return NextResponse.json({ ok: true });
}
```

**Step 3: Commit**

```bash
git add supabase/migrations/002_settings_table.sql src/app/api/settings/
git commit -m "feat: add settings table and API"
```

---

## Task 9: Dashboard Page (Meeting List)

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/app/layout.tsx`
- Create: `src/app/globals.css` (update)

**Step 1: Update layout with Korean lang and app title**

Modify: `src/app/layout.tsx`

```typescript
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'AI Meeting Assistant',
  description: 'Google Meet 회의록 봇 - Recall.ai + Deepgram + Claude',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-zinc-50 dark:bg-zinc-950`}
      >
        <div className="min-h-screen">
          <header className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
              <a href="/" className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                AI Meeting Assistant
              </a>
              <a
                href="/settings"
                className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Settings
              </a>
            </div>
          </header>
          <main className="max-w-5xl mx-auto px-6 py-8">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
```

**Step 2: Create dashboard page**

Modify: `src/app/page.tsx`

```typescript
import Link from 'next/link';
import { supabaseAdmin } from '@/lib/supabase';
import type { Meeting } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const { data: meetings } = await supabaseAdmin
    .from('meetings')
    .select('*')
    .order('created_at', { ascending: false });

  const meetingList = (meetings || []) as Meeting[];
  const inProgress = meetingList.filter((m) => m.status === 'in_progress');
  const completed = meetingList.filter((m) => m.status === 'completed');
  const scheduled = meetingList.filter((m) => m.status === 'scheduled');

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          회의 목록
        </h1>
        <Link
          href="/meetings/new"
          className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300"
        >
          새 회의 시작
        </Link>
      </div>

      {inProgress.length > 0 && (
        <section>
          <h2 className="text-sm font-medium text-zinc-500 uppercase tracking-wide mb-3">
            진행 중
          </h2>
          <div className="space-y-2">
            {inProgress.map((m) => (
              <MeetingCard key={m.id} meeting={m} />
            ))}
          </div>
        </section>
      )}

      {scheduled.length > 0 && (
        <section>
          <h2 className="text-sm font-medium text-zinc-500 uppercase tracking-wide mb-3">
            예정됨
          </h2>
          <div className="space-y-2">
            {scheduled.map((m) => (
              <MeetingCard key={m.id} meeting={m} />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="text-sm font-medium text-zinc-500 uppercase tracking-wide mb-3">
          완료된 회의
        </h2>
        {completed.length === 0 ? (
          <p className="text-zinc-400 text-sm">아직 완료된 회의가 없습니다.</p>
        ) : (
          <div className="space-y-2">
            {completed.map((m) => (
              <MeetingCard key={m.id} meeting={m} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function MeetingCard({ meeting }: { meeting: Meeting }) {
  const statusColors: Record<string, string> = {
    scheduled: 'bg-yellow-100 text-yellow-800',
    in_progress: 'bg-green-100 text-green-800',
    completed: 'bg-zinc-100 text-zinc-800',
    cancelled: 'bg-red-100 text-red-800',
  };

  const statusLabels: Record<string, string> = {
    scheduled: '예정',
    in_progress: '진행 중',
    completed: '완료',
    cancelled: '취소',
  };

  const date = new Date(meeting.created_at).toLocaleDateString('ko-KR', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <Link
      href={`/meetings/${meeting.id}`}
      className="block rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
    >
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-medium text-zinc-900 dark:text-zinc-100">{meeting.title}</h3>
          <p className="text-sm text-zinc-500 mt-1">{date}</p>
        </div>
        <span className={`text-xs font-medium px-2 py-1 rounded-full ${statusColors[meeting.status]}`}>
          {statusLabels[meeting.status]}
        </span>
      </div>
    </Link>
  );
}
```

**Step 3: Commit**

```bash
git add src/app/page.tsx src/app/layout.tsx
git commit -m "feat: add dashboard page with meeting list"
```

---

## Task 10: New Meeting Page

**Files:**
- Create: `src/app/meetings/new/page.tsx`

**Step 1: Create new meeting form page**

Create: `src/app/meetings/new/page.tsx`

```typescript
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface AgendaInput {
  title: string;
  description: string;
}

export default function NewMeetingPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [agendas, setAgendas] = useState<AgendaInput[]>([{ title: '', description: '' }]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const addAgenda = () => {
    setAgendas([...agendas, { title: '', description: '' }]);
  };

  const removeAgenda = (index: number) => {
    setAgendas(agendas.filter((_, i) => i !== index));
  };

  const updateAgenda = (index: number, field: keyof AgendaInput, value: string) => {
    const updated = [...agendas];
    updated[index][field] = value;
    setAgendas(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const validAgendas = agendas.filter((a) => a.title.trim());

      const res = await fetch('/api/meetings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          meeting_url: meetingUrl,
          agendas: validAgendas,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to create meeting');
      }

      const meeting = await res.json();
      router.push(`/meetings/${meeting.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mb-6">
        새 회의 시작
      </h1>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="rounded-lg bg-red-50 dark:bg-red-900/20 p-4 text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            회의 제목
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="예: 주간 프로젝트 회의"
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            Google Meet URL
          </label>
          <input
            type="url"
            value={meetingUrl}
            onChange={(e) => setMeetingUrl(e.target.value)}
            required
            placeholder="https://meet.google.com/xxx-xxxx-xxx"
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              안건 목록
            </label>
            <button
              type="button"
              onClick={addAgenda}
              className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              + 안건 추가
            </button>
          </div>

          <div className="space-y-3">
            {agendas.map((agenda, index) => (
              <div
                key={index}
                className="flex gap-2 items-start"
              >
                <div className="flex-1 space-y-2">
                  <input
                    type="text"
                    value={agenda.title}
                    onChange={(e) => updateAgenda(index, 'title', e.target.value)}
                    placeholder={`안건 ${index + 1}`}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
                  />
                  <input
                    type="text"
                    value={agenda.description}
                    onChange={(e) => updateAgenda(index, 'description', e.target.value)}
                    placeholder="상세 설명 (선택)"
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
                  />
                </div>
                {agendas.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeAgenda(index)}
                    className="mt-2 text-zinc-400 hover:text-red-500 text-sm"
                  >
                    삭제
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-3 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 disabled:opacity-50"
        >
          {loading ? '봇 참여 중...' : '봇 참여시키기'}
        </button>
      </form>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/meetings/new/
git commit -m "feat: add new meeting creation page"
```

---

## Task 11: Meeting Detail Page

**Files:**
- Create: `src/app/meetings/[id]/page.tsx`

**Step 1: Create meeting detail page**

Create: `src/app/meetings/[id]/page.tsx`

```typescript
import { supabaseAdmin } from '@/lib/supabase';
import type { Meeting, Agenda, MeetingNote, Transcript } from '@/lib/types';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

interface MeetingData {
  meeting: Meeting;
  agendas: Agenda[];
  notes: MeetingNote | null;
  transcripts: Transcript[];
}

async function getMeetingData(id: string): Promise<MeetingData | null> {
  const { data: meeting } = await supabaseAdmin
    .from('meetings')
    .select('*')
    .eq('id', id)
    .single();

  if (!meeting) return null;

  const [agendasRes, notesRes, transcriptsRes] = await Promise.all([
    supabaseAdmin.from('agendas').select('*').eq('meeting_id', id).order('sort_order'),
    supabaseAdmin.from('meeting_notes').select('*').eq('meeting_id', id).single(),
    supabaseAdmin.from('transcripts').select('*').eq('meeting_id', id).order('timestamp_ms'),
  ]);

  return {
    meeting: meeting as Meeting,
    agendas: (agendasRes.data || []) as Agenda[],
    notes: (notesRes.data as MeetingNote) || null,
    transcripts: (transcriptsRes.data || []) as Transcript[],
  };
}

export default async function MeetingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getMeetingData(id);

  if (!data) notFound();

  const { meeting, agendas, notes, transcripts } = data;

  const statusLabels: Record<string, string> = {
    scheduled: '예정',
    in_progress: '진행 중',
    completed: '완료',
    cancelled: '취소',
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-2">
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {meeting.title}
          </h1>
          <span className="text-xs font-medium px-2 py-1 rounded-full bg-zinc-100 text-zinc-600">
            {statusLabels[meeting.status]}
          </span>
        </div>
        <p className="text-sm text-zinc-500">
          {new Date(meeting.created_at).toLocaleDateString('ko-KR', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
      </div>

      {/* Summary */}
      {notes && (
        <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
            회의 요약
          </h2>
          <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">{notes.summary}</p>
        </section>
      )}

      {/* Agendas */}
      {agendas.length > 0 && (
        <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
            안건 상태
          </h2>
          <div className="space-y-3">
            {agendas.map((agenda) => (
              <div key={agenda.id} className="flex items-start gap-3">
                <span className="mt-0.5 text-lg">
                  {agenda.is_resolved ? '✅' : '❌'}
                </span>
                <div>
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">
                    {agenda.title}
                  </p>
                  {agenda.resolution && (
                    <p className="text-sm text-zinc-500 mt-1">{agenda.resolution}</p>
                  )}
                  {agenda.description && !agenda.resolution && (
                    <p className="text-sm text-zinc-400 mt-1">{agenda.description}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Key Decisions */}
      {notes && notes.key_decisions.length > 0 && (
        <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
            핵심 결정 사항
          </h2>
          <div className="space-y-3">
            {notes.key_decisions.map((d, i) => (
              <div key={i} className="border-l-2 border-green-500 pl-4">
                <p className="font-medium text-zinc-900 dark:text-zinc-100">{d.topic}</p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{d.decision}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Unresolved */}
      {notes && notes.unresolved.length > 0 && (
        <section className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/10 p-6">
          <h2 className="text-lg font-semibold text-red-900 dark:text-red-300 mb-4">
            미결정 사항
          </h2>
          <div className="space-y-3">
            {notes.unresolved.map((u, i) => (
              <div key={i}>
                <p className="font-medium text-red-800 dark:text-red-300">{u.topic}</p>
                <p className="text-sm text-red-600 dark:text-red-400">사유: {u.reason}</p>
                {u.suggestion && (
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                    제안: {u.suggestion}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Action Items */}
      {notes && notes.action_items.length > 0 && (
        <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
            액션 아이템
          </h2>
          <div className="space-y-2">
            {notes.action_items.map((a, i) => (
              <div key={i} className="flex items-center gap-3 text-sm">
                <span className="font-medium text-zinc-900 dark:text-zinc-100 min-w-[80px]">
                  {a.assignee}
                </span>
                <span className="text-zinc-600 dark:text-zinc-400 flex-1">{a.task}</span>
                {a.deadline && (
                  <span className="text-zinc-400 text-xs">{a.deadline}</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Transcript */}
      {transcripts.length > 0 && (
        <details className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <summary className="p-6 cursor-pointer text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            전체 트랜스크립트 ({transcripts.length}개 발화)
          </summary>
          <div className="px-6 pb-6 space-y-2 max-h-96 overflow-y-auto">
            {transcripts.map((t) => (
              <div key={t.id} className="text-sm">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  {t.speaker}:
                </span>{' '}
                <span className="text-zinc-600 dark:text-zinc-400">{t.content}</span>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Loading state for in-progress meetings */}
      {meeting.status === 'in_progress' && (
        <div className="text-center py-8">
          <div className="inline-block w-6 h-6 border-2 border-zinc-300 border-t-zinc-900 rounded-full animate-spin mb-3" />
          <p className="text-zinc-500 text-sm">회의 진행 중... 트랜스크립트가 실시간으로 기록되고 있습니다.</p>
          <p className="text-zinc-400 text-xs mt-1">페이지를 새로고침하면 최신 트랜스크립트를 확인할 수 있습니다.</p>
        </div>
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/meetings/
git commit -m "feat: add meeting detail page with notes and transcripts"
```

---

## Task 12: Settings Page

**Files:**
- Create: `src/app/settings/page.tsx`

**Step 1: Create settings page**

Create: `src/app/settings/page.tsx`

```typescript
'use client';

import { useState, useEffect } from 'react';

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({
    transcription_language: 'ko',
    deepgram_model: 'nova-2',
    bot_name: '회의록 봇',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then((res) => res.json())
      .then((data) => {
        setSettings((prev) => ({ ...prev, ...data }));
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (loading) {
    return <p className="text-zinc-500">로딩 중...</p>;
  }

  return (
    <div className="max-w-2xl space-y-8">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">설정</h1>

      {/* Transcription Settings */}
      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          트랜스크립션 설정
        </h2>

        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            봇 이름
          </label>
          <input
            type="text"
            value={settings.bot_name}
            onChange={(e) => setSettings({ ...settings, bot_name: e.target.value })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            트랜스크립션 언어
          </label>
          <select
            value={settings.transcription_language}
            onChange={(e) => setSettings({ ...settings, transcription_language: e.target.value })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
          >
            <option value="ko">한국어</option>
            <option value="en">English</option>
            <option value="ja">日本語</option>
            <option value="zh">中文</option>
            <option value="multi">자동 감지 (다국어)</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            Deepgram 모델
          </label>
          <select
            value={settings.deepgram_model}
            onChange={(e) => setSettings({ ...settings, deepgram_model: e.target.value })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
          >
            <option value="nova-2">Nova-2 (권장)</option>
            <option value="nova-3">Nova-3</option>
            <option value="enhanced">Enhanced</option>
            <option value="base">Base</option>
          </select>
        </div>
      </section>

      {/* Environment Variables Info */}
      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
          API 키 설정
        </h2>
        <p className="text-sm text-zinc-500 mb-4">
          API 키는 보안상 <code className="bg-zinc-100 dark:bg-zinc-800 px-1 rounded">.env.local</code> 파일에서 관리됩니다.
        </p>
        <div className="bg-zinc-50 dark:bg-zinc-800 rounded-lg p-4 text-xs font-mono text-zinc-600 dark:text-zinc-400 space-y-1">
          <p>RECALL_API_KEY=your_key</p>
          <p>DEEPGRAM_API_KEY=your_key</p>
          <p>ANTHROPIC_API_KEY=your_key</p>
          <p>NEXT_PUBLIC_SUPABASE_URL=your_url</p>
          <p>NEXT_PUBLIC_SUPABASE_ANON_KEY=your_key</p>
          <p>SUPABASE_SERVICE_ROLE_KEY=your_key</p>
        </div>
      </section>

      <button
        onClick={handleSave}
        disabled={saving}
        className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-6 py-2 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 disabled:opacity-50"
      >
        {saving ? '저장 중...' : saved ? '저장 완료!' : '설정 저장'}
      </button>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/settings/
git commit -m "feat: add settings page for transcription configuration"
```

---

## Task 13: Final Integration + Build Verification

**Files:**
- Modify: `next.config.ts` (add env validation)
- Modify: `.gitignore` (verify .env.local excluded)

**Step 1: Update next.config.ts**

Modify: `next.config.ts`

```typescript
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@anthropic-ai/sdk'],
};

export default nextConfig;
```

**Step 2: Verify .gitignore has .env.local**

Check `.gitignore` includes:
```
.env*.local
```

**Step 3: Build verification**

Run: `npm run build`
Expected: Build succeeds (may show warnings about missing env vars, that's expected)

**Step 4: Final commit**

```bash
git add next.config.ts .gitignore
git commit -m "chore: update next config and verify build"
```

---

## Summary

| Task | Description | Key Files |
|------|-------------|-----------|
| 1 | Dependencies + env config | `package.json`, `src/lib/env.ts`, `.env.local` |
| 2 | Supabase client + types | `src/lib/supabase.ts`, `src/lib/types.ts` |
| 3 | Database schema | `supabase/migrations/001_initial_schema.sql` |
| 4 | Recall.ai API client | `src/lib/recall.ts` |
| 5 | Claude AI analysis | `src/lib/ai-analysis.ts` |
| 6 | Meetings CRUD API | `src/app/api/meetings/` |
| 7 | Webhook handlers | `src/app/api/webhooks/` |
| 8 | Settings API + DB | `src/app/api/settings/`, migrations |
| 9 | Dashboard page | `src/app/page.tsx`, `src/app/layout.tsx` |
| 10 | New meeting page | `src/app/meetings/new/page.tsx` |
| 11 | Meeting detail page | `src/app/meetings/[id]/page.tsx` |
| 12 | Settings page | `src/app/settings/page.tsx` |
| 13 | Build verification | `next.config.ts` |
