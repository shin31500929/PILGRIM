import { remote } from "./remote";
import type { Store } from "./store";

/** Supabase Storage の代わり。写真を iPhone に保存し、あとでサーバーへ送る */
export function localBucket(store: Store, bucket: string) {
  return {
    async upload(path: string, file: Blob, options?: { contentType?: string }) {
      try {
        // 元の写真のファイルは、あとで読めなくなることがあるので中身を写しておく
        const blob = new Blob([await file.arrayBuffer()], {
          type: options?.contentType ?? file.type,
        });
        await store.commit({
          files: [{ bucket, path, blob }],
          ops: [{ kind: "upload", bucket, path }],
        });
        return { data: { path }, error: null };
      } catch (error) {
        return { data: null, error: error as Error };
      }
    },

    async remove(paths: string[]) {
      await store.commit({
        files: paths.map((path) => ({ bucket, path, blob: null })),
        ops: [{ kind: "remove", bucket, paths }],
      });
      return { data: [], error: null };
    },

    /** 保存してある写真はその場所を、まだのものはサーバーの一時 URL を返す */
    async createSignedUrls(paths: string[], expiresIn: number) {
      const local = await Promise.all(paths.map((path) => store.fileUrl(bucket, path)));
      const missing = paths.filter((_, i) => !local[i]);
      const signed = new Map<string | null, string>();
      if (missing.length > 0 && navigator.onLine) {
        const { data } = await remote.storage.from(bucket).createSignedUrls(missing, expiresIn);
        for (const d of data ?? []) if (d.signedUrl && !d.error) signed.set(d.path, d.signedUrl);
      }
      return {
        data: paths.map((path, i) => {
          const signedUrl = local[i] ?? signed.get(path) ?? "";
          return { path, signedUrl, error: signedUrl ? null : "Object not found" };
        }),
        error: null,
      };
    },
  };
}
