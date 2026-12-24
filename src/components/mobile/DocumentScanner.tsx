import { registerPlugin } from '@capacitor/core';
import { Camera, Copy, ImagePlus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { registerAndroidBackHandler } from '../../lib/mobile';

type ImageSource = 'camera' | 'gallery';

const documentScanner = registerPlugin<{
  scan(options: { source: ImageSource }): Promise<{ cancelled?: boolean; text?: string }>;
  copyText(options: { text: string }): Promise<void>;
}>('DocumentScanner');

interface DocumentScannerProps {
  onClose: () => void;
  onAttach?: (text: string) => void;
}

export function DocumentScanner({ onClose, onAttach }: DocumentScannerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [isScanning, setIsScanning] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => registerAndroidBackHandler(() => {
    onClose();
    return true;
  }), [onClose]);

  const scan = async (source: ImageSource) => {
    setIsScanning(true);
    setFeedback(undefined);
    try {
      const result = await documentScanner.scan({ source });
      if (result.cancelled) return;
      const scanned = result.text?.trim();
      if (scanned) setText(scanned);
      else setFeedback({ error: true, message: 'No readable text found. Try a clearer photo.' });
    } catch (error) {
      setFeedback({ error: true, message: error instanceof Error ? error.message : 'Could not scan this photo.' });
    } finally {
      setIsScanning(false);
    }
  };

  const copy = async () => {
    if (!text?.trim()) return;
    try {
      await documentScanner.copyText({ text: text.trim() });
      setFeedback({ message: 'Scanned text copied.' });
    } catch {
      setFeedback({ error: true, message: 'Could not copy text. You can still select it in the text field.' });
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="m-auto w-[calc(100%-1.5rem)] max-w-lg max-h-[calc(100dvh-var(--app-safe-top)-var(--app-safe-bottom)-1.5rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-black/60 sm:p-6 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id={titleId} className="text-lg font-semibold">OCR document scanner</h2>
        <button type="button" onClick={onClose} aria-label="Close scanner" className="-m-2 p-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-4 grid gap-2 min-[360px]:grid-cols-2">
        <button type="button" disabled={isScanning} onClick={() => void scan('camera')} className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium disabled:opacity-60 dark:border-slate-600">
          <Camera className="size-4" aria-hidden="true" /> Take photo
        </button>
        <button type="button" disabled={isScanning} onClick={() => void scan('gallery')} className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium disabled:opacity-60 dark:border-slate-600">
          <ImagePlus className="size-4" aria-hidden="true" /> Select photo
        </button>
      </div>
      {isScanning && <p role="status" className="mt-3 text-sm">Scanning document…</p>}
      {feedback && (
        <p role={feedback.error ? 'alert' : 'status'} className={`mt-3 text-sm ${feedback.error ? 'text-red-700 dark:text-red-300' : 'text-slate-600 dark:text-slate-300'}`}>
          {feedback.message}
        </p>
      )}
      {text !== null && (
        <div className="mt-4 space-y-3">
          <label className="block space-y-1 text-sm font-medium">
            <span>Scanned text</span>
            <textarea value={text} onChange={(event) => setText(event.target.value)} rows={6} className="w-full resize-y rounded-lg border border-slate-300 bg-transparent p-2 text-base dark:border-slate-600" />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={!text.trim() || isScanning} onClick={() => void copy()} className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium disabled:opacity-60 dark:border-slate-600">
              <Copy className="size-4" aria-hidden="true" /> Copy text
            </button>
            {onAttach && (
              <button type="button" disabled={!text.trim() || isScanning} onClick={() => onAttach(text.trim())} className="min-h-11 rounded-lg bg-blue-700 px-3 text-sm font-medium text-white disabled:opacity-60">
                Attach text file
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
