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
