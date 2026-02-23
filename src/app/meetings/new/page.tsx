'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface AgendaInput {
  title: string;
  description: string;
}

export default function NewMeetingPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [agendas, setAgendas] = useState<AgendaInput[]>([{ title: '', description: '' }]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const addAgenda = () => {
    setAgendas([...agendas, { title: '', description: '' }]);
  };

  const removeAgenda = (index: number) => {
    setAgendas(agendas.filter((_, i) => i !== index));
  };

  const updateAgenda = (index: number, field: keyof AgendaInput, value: string) => {
    const updated = [...agendas];
    updated[index][field] = value;
    setAgendas(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const validAgendas = agendas.filter((a) => a.title.trim());

      const res = await fetch('/api/meetings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          meeting_url: meetingUrl,
          agendas: validAgendas,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to create meeting');
      }

      const meeting = await res.json();
      router.push(`/meetings/${meeting.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mb-6">
        새 회의 시작
      </h1>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="rounded-lg bg-red-50 dark:bg-red-900/20 p-4 text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            회의 제목
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="예: 주간 프로젝트 회의"
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            Google Meet URL
          </label>
          <input
            type="url"
            value={meetingUrl}
            onChange={(e) => setMeetingUrl(e.target.value)}
            required
            placeholder="https://meet.google.com/xxx-xxxx-xxx"
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              안건 목록
            </label>
            <button
              type="button"
              onClick={addAgenda}
              className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              + 안건 추가
            </button>
          </div>

          <div className="space-y-3">
            {agendas.map((agenda, index) => (
              <div
                key={index}
                className="flex gap-2 items-start"
              >
                <div className="flex-1 space-y-2">
                  <input
                    type="text"
                    value={agenda.title}
                    onChange={(e) => updateAgenda(index, 'title', e.target.value)}
                    placeholder={`안건 ${index + 1}`}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
                  />
                  <input
                    type="text"
                    value={agenda.description}
                    onChange={(e) => updateAgenda(index, 'description', e.target.value)}
                    placeholder="상세 설명 (선택)"
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
                  />
                </div>
                {agendas.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeAgenda(index)}
                    className="mt-2 text-zinc-400 hover:text-red-500 text-sm"
                  >
                    삭제
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-3 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 disabled:opacity-50"
        >
          {loading ? '봇 참여 중...' : '봇 참여시키기'}
        </button>
      </form>
    </div>
  );
}
