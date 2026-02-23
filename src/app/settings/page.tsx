'use client';

import { useState, useEffect } from 'react';

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({
    transcription_language: 'ko',
    deepgram_model: 'nova-2',
    bot_name: '회의록 봇',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then((res) => res.json())
      .then((data) => {
        setSettings((prev) => ({ ...prev, ...data }));
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (loading) {
    return <p className="text-zinc-500">로딩 중...</p>;
  }

  return (
    <div className="max-w-2xl space-y-8">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">설정</h1>

      {/* Transcription Settings */}
      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          트랜스크립션 설정
        </h2>

        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            봇 이름
          </label>
          <input
            type="text"
            value={settings.bot_name}
            onChange={(e) => setSettings({ ...settings, bot_name: e.target.value })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            트랜스크립션 언어
          </label>
          <select
            value={settings.transcription_language}
            onChange={(e) => setSettings({ ...settings, transcription_language: e.target.value })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
          >
            <option value="ko">한국어</option>
            <option value="en">English</option>
            <option value="ja">日本語</option>
            <option value="zh">中文</option>
            <option value="multi">자동 감지 (다국어)</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            Deepgram 모델
          </label>
          <select
            value={settings.deepgram_model}
            onChange={(e) => setSettings({ ...settings, deepgram_model: e.target.value })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
          >
            <option value="nova-2">Nova-2 (권장)</option>
            <option value="nova-3">Nova-3</option>
            <option value="enhanced">Enhanced</option>
            <option value="base">Base</option>
          </select>
        </div>
      </section>

      {/* Environment Variables Info */}
      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
          API 키 설정
        </h2>
        <p className="text-sm text-zinc-500 mb-4">
          API 키는 보안상 <code className="bg-zinc-100 dark:bg-zinc-800 px-1 rounded">.env.local</code> 파일에서 관리됩니다.
        </p>
        <div className="bg-zinc-50 dark:bg-zinc-800 rounded-lg p-4 text-xs font-mono text-zinc-600 dark:text-zinc-400 space-y-1">
          <p>RECALL_API_KEY=your_key</p>
          <p>DEEPGRAM_API_KEY=your_key</p>
          <p>ANTHROPIC_API_KEY=your_key</p>
          <p>NEXT_PUBLIC_SUPABASE_URL=your_url</p>
          <p>NEXT_PUBLIC_SUPABASE_ANON_KEY=your_key</p>
          <p>SUPABASE_SERVICE_ROLE_KEY=your_key</p>
        </div>
      </section>

      <button
        onClick={handleSave}
        disabled={saving}
        className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-6 py-2 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 disabled:opacity-50"
      >
        {saving ? '저장 중...' : saved ? '저장 완료!' : '설정 저장'}
      </button>
    </div>
  );
}
