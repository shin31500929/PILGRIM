import { router } from "./router";

export class RedirectError extends Error {
  constructor(readonly url: string) {
    super(`redirect: ${url}`);
  }
}

export class NotFoundError extends Error {}

let revalidated = false;

export function markRevalidated() {
  revalidated = true;
}

/**
 * Server Action をアプリの中で動かすための包み。vite.config.mts が "use server" のファイルの関数に付ける。
 * サーバーと同じく、redirect で画面を移り、revalidatePath のあとは今の画面を読み直す
 */
export function serverAction<Args extends unknown[], Result>(
  action: (...args: Args) => Promise<Result>,
) {
  return async (...args: Args): Promise<Result> => {
    try {
      const result = await action(...args);
      if (revalidated) {
        revalidated = false;
        await router.refresh();
      }
      return result;
    } catch (error) {
      if (!(error instanceof RedirectError)) throw error;
      revalidated = false;
      await router.push(error.url);
      // 元の画面はもうないので、中身は使われない
      return {} as Result;
    }
  };
}
