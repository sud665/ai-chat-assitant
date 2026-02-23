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
