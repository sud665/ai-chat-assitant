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
