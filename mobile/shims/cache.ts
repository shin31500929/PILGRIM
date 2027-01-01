import { markRevalidated } from "../action";

/** サーバーのキャッシュはないので、処理が終わったら今の画面を読み直すだけでよい */
export function revalidatePath() {
  markRevalidated();
}
