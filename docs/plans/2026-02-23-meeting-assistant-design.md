# AI Meeting Assistant - Design Document

**Date:** 2026-02-23
**Status:** Approved

## Overview

Recall.ai를 활용한 Google Meet 회의록 봇. 클라이언트 미팅 시 실시간 회의록을 기록하고, 회의 종료 시 미결정 사항을 Google Meet 채팅으로 알려주는 시스템.

## Requirements

| 항목 | 결정 사항 |
|------|----------|
| 시나리오 | 하이브리드 (사전 안건 등록 + AI 자동 분석) |
| API | Recall.ai + Deepgram (한국어) |
| 알림 방식 | Google Meet 채팅 |
| 결과물 | 웹 대시보드 |
| 백엔드 | Next.js API Routes |
| AI 모델 | Claude API (Anthropic) |
| DB | PostgreSQL (Supabase) |
| 인증 | 단일 사용자 (우선) |

## Architecture

```
[사용자 웹 대시보드 (Next.js)]
    │
    ├── 안건 등록 / 회의 목록 / 회의록 확인
    │
    ▼
[Next.js API Routes]
    │
    ├── POST /api/meetings             → 회의 생성 + Recall.ai 봇 생성
    ├── POST /api/meetings/:id/agenda  → 안건 등록
    ├── POST /api/webhooks/recall      → Recall.ai 이벤트 수신
    ├── POST /api/webhooks/transcript  → 실시간 트랜스크립트 수신
    ├── GET  /api/meetings             → 회의 목록
    ├── GET  /api/meetings/:id         → 회의 상세 + 회의록
    │
    ▼
[외부 서비스]
    ├── Recall.ai    → 봇 생성/참여, 오디오→Deepgram, 채팅 전송
    ├── Deepgram     → 한국어 실시간 STT (Recall.ai에서 설정)
    ├── Claude API   → 회의록 요약 + 미결정 사항 분석
    └── Supabase     → 회의/안건/트랜스크립트/회의록 저장
```

### Core Flow

1. 사용자가 대시보드에서 Google Meet URL 입력 + 안건 등록
2. API가 Recall.ai 봇을 생성하여 회의에 참여시킴
3. Recall.ai가 Deepgram으로 실시간 한국어 트랜스크립션 수행
4. 트랜스크립트가 webhook으로 Next.js API에 전달 → Supabase 저장
5. 회의 종료 시 전체 트랜스크립트를 Claude API로 분석
6. 회의록 생성 + 미결정 사항 판단 → Recall.ai chat API로 Meet 채팅에 전송
7. 결과를 대시보드에서 확인

## Data Model (Supabase)

### meetings

| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | |
| title | TEXT | 회의 제목 |
| meeting_url | TEXT | Google Meet URL |
| recall_bot_id | TEXT | Recall.ai 봇 ID |
| status | TEXT | 'scheduled' / 'in_progress' / 'completed' / 'cancelled' |
| started_at | TIMESTAMPTZ | |
| ended_at | TIMESTAMPTZ | |
| created_at | TIMESTAMPTZ | |

### agendas

| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | |
| meeting_id | UUID (FK → meetings) | |
| title | TEXT | 안건 제목 |
| description | TEXT | 안건 설명 (선택) |
| is_resolved | BOOLEAN | 논의 완료 여부 |
| resolution | TEXT | 결정 사항 (AI 분석 후 업데이트) |
| sort_order | INTEGER | |
| created_at | TIMESTAMPTZ | |

### transcripts

| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | |
| meeting_id | UUID (FK → meetings) | |
| speaker | TEXT | 발화자 이름 |
| content | TEXT | 발화 내용 |
| timestamp_ms | BIGINT | 발화 시점 (ms) |
| created_at | TIMESTAMPTZ | |

### meeting_notes

| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | |
| meeting_id | UUID (FK → meetings) | |
| summary | TEXT | 전체 요약 |
| key_decisions | JSONB | 핵심 결정 사항 [{topic, decision, details}] |
| unresolved | JSONB | 미결정 사항 [{topic, reason, suggestion}] |
| action_items | JSONB | 액션 아이템 [{assignee, task, deadline}] |
| raw_analysis | JSONB | Claude 원본 응답 |
| created_at | TIMESTAMPTZ | |

## Key Logic

### Meeting Start

```
사용자 → POST /api/meetings { title, meeting_url, agendas[] }
  → Supabase에 meeting + agendas 저장
  → Recall.ai API: POST /api/v1/bot {
      meeting_url,
      transcription_options: {
        provider: "deepgram",
        language: "ko"
      },
      chat: { on_bot_join: { send_to: "everyone", message: "회의록 봇이 참여했습니다." } }
    }
  → recall_bot_id 저장
```

### Real-time Transcription

```
Recall.ai → POST /api/webhooks/transcript
  { bot_id, speaker, text, timestamp }
  → Supabase transcripts 테이블에 저장
```

### Meeting End + AI Analysis

```
Recall.ai → POST /api/webhooks/recall { event: "bot.leave", bot_id }
  → meeting status를 'completed'로 변경
  → 전체 transcripts + agendas 조회
  → Claude API 호출 (회의록 요약 + 미결정 사항 분석)
  → meeting_notes에 저장
  → agendas is_resolved / resolution 업데이트
  → Recall.ai chat API로 Meet 채팅에 요약 전송
```

### Claude Prompt Structure

```
다음은 회의 트랜스크립트와 사전 등록된 안건 목록입니다.

[안건 목록]
1. {agenda.title} - {agenda.description}
...

[트랜스크립트]
{speaker}: {content}
...

다음을 분석해주세요:
1. 회의 요약 (3-5문장)
2. 각 안건별 결정 사항 (결정됨/미결정/논의없음)
3. 안건 외에 추가로 논의된 중요 사항
4. 미결정 사항 목록과 이유
5. 액션 아이템 (담당자, 내용, 기한)

JSON 형식으로 응답해주세요.
```

### Meet Chat Message Format

```
📋 회의 종료 요약

✅ 결정된 안건:
1. 디자인 시안 - A안으로 확정

❌ 미결정 안건:
1. 가격 정책 - 추가 데이터 필요

📌 액션 아이템:
- 홍길동: 가격 데이터 분석 (3/10까지)

상세 회의록은 대시보드에서 확인하세요.
```

## UI Pages

| Route | Description |
|-------|-------------|
| `/` | 대시보드 (회의 목록, 진행 상태) |
| `/meetings/new` | 새 회의 생성 + 안건 등록 |
| `/meetings/[id]` | 회의 상세 (회의록, 안건 상태, 트랜스크립트) |
| `/settings` | API 키 설정 + 트랜스크립션 언어/모델 설정 |

### Dashboard (/)
- 진행 중인 회의 (실시간 상태 표시)
- 최근 완료된 회의 목록
- "새 회의 시작" 버튼

### New Meeting (/meetings/new)
- Google Meet URL 입력
- 회의 제목
- 안건 목록 추가 (드래그 정렬 가능)
- "봇 참여시키기" 버튼

### Meeting Detail (/meetings/[id])
- 상단: 회의 요약
- 안건별 상태 시각화 (결정됨/미결정/논의없음)
- 액션 아이템 목록
- 미결정 사항 하이라이트
- 전체 트랜스크립트 (접을 수 있는 섹션)

### Settings (/settings)
- API 키 입력 폼 (Recall.ai, Deepgram, Anthropic, Supabase)
- 기본 트랜스크립션 언어 설정 (한국어 기본값)
- Deepgram 모델 선택 (nova-2 등)
- Supabase settings 테이블에 저장

## Environment Variables

```
RECALL_API_KEY=
RECALL_WEBHOOK_SECRET=
DEEPGRAM_API_KEY=
ANTHROPIC_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

## Tech Stack

- **Frontend:** Next.js 16, React 19, Tailwind CSS 4
- **Backend:** Next.js API Routes
- **Database:** Supabase (PostgreSQL)
- **STT:** Deepgram (via Recall.ai)
- **AI:** Claude API (Anthropic)
- **Meeting Bot:** Recall.ai
