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
