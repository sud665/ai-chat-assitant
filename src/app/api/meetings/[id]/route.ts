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
