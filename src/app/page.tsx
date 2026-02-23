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
