"use client";

import { useRef, useState } from "react";
import { Field } from "@/components/ui";
import {
  type ScanSettings,
  type ScanSource,
  appendScan,
  initialSettings,
  loadScanSource,
} from "@/lib/scan-image";
import { ScanEditor } from "./scan-editor";

/** 御朱印の写真を選んで切り抜くための状態 */
export function useGoshuinPhoto() {
  const [source, setSource] = useState<ScanSource | null>(null);
  const [settings, setSettings] = useState<ScanSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latestFile = useRef<File | null>(null);

  async function select(next: File | null) {
    latestFile.current = next;
    setError(null);
    setSource(null);
    setSettings(null);
    setLoading(next !== null);
    if (!next) return;
    try {
      const loaded = await loadScanSource(next);
      // 読み込み中に別の写真が選ばれていたら使わない
      if (latestFile.current !== next) return;
      setSource(loaded);
      setSettings(initialSettings(loaded));
    } catch (err) {
      if (latestFile.current !== next) return;
      setError(err instanceof Error ? err.message : "写真を読み込めませんでした。");
    }
    setLoading(false);
  }

  /** 仕上げた画像をフォームに入れる。作れなければエラーを表示して false を返す */
  async function appendTo(formData: FormData): Promise<boolean> {
    if (!source || !settings) {
      setError("写真を選んでください。");
      return false;
    }
    setError(null);
    try {
      await appendScan(formData, source, settings);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "写真を読み込めませんでした。");
      return false;
    }
  }

  return { source, settings, setSettings, loading, error, select, appendTo };
}

export function GoshuinPhotoField({
  photo,
  error,
  hint,
  required,
}: {
  photo: ReturnType<typeof useGoshuinPhoto>;
  error?: string;
  hint: string;
  required?: boolean;
}) {
  const { source, settings } = photo;
  return (
    <>
      <Field
        label="御朱印の写真"
        htmlFor="photo"
        error={photo.error ?? error}
        hint={hint}
        required={required}
      >
        <input
          id="photo"
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(ev) => photo.select(ev.target.files?.[0] ?? null)}
          className="block w-full text-sm text-stone-700 file:mr-3 file:rounded-md file:border-0 file:bg-stone-100 file:px-4 file:py-2 file:text-sm file:font-medium file:text-stone-800 hover:file:bg-stone-200"
        />
      </Field>
      {photo.loading && <p className="text-sm text-stone-500">写真を読み込み中…</p>}
      {source && settings && (
        <ScanEditor source={source} settings={settings} onChange={photo.setSettings} />
      )}
    </>
  );
}
