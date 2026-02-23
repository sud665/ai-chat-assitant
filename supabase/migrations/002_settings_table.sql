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
