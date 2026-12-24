import { useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Download } from 'lucide-react';

const updates = registerPlugin<{
  dashboard(): Promise<{ version: string }>;
  show(options: { check: boolean }): Promise<void>;
}>('AppUpdates');

export function AppUpdates({ settings = false }: { settings?: boolean }) {
  const [version, setVersion] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('AppUpdates')) return;
    let active = true;
    const request = settings
      ? App.getInfo().then(info => `v${info.version} (Build ${info.build})`)
      : updates.dashboard().then(info => info.version);
    request.then(value => {
      if (active) setVersion(value);
    }).catch(() => {}); // Automatic checks stay silent offline.
    return () => { active = false; };
  }, [settings]);

  if (!version) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-blue-950 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100">
      <span className="flex items-center gap-2 text-sm font-semibold">
        <Download className="h-4 w-4" aria-hidden />
        {settings ? `Scholaris ${version}` : `Update Available (v${version})`}
      </span>
      <button
        type="button"
        className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        onClick={() => {
          setError(false);
          void updates.show({ check: settings }).catch(() => setError(true));
        }}
      >
        {settings ? 'Check for Updates' : 'Update'}
      </button>
      {error && <span role="alert">Couldn't open updates. Please try again.</span>}
    </div>
  );
}
