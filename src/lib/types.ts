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
