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
