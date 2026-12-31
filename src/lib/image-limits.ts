/** アップロードする写真1枚の上限（バケットの file_size_limit と合わせる） */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** 保存する仕上がり画像の長辺（px）。御朱印帳の1ページなら300dpi以上にあたる */
export const IMAGE_MAX_EDGE = 2048;
/** 残しておく元の写真の長辺（px）。周りの余白も写るので、仕上がりより大きくする */
export const ORIGINAL_MAX_EDGE = 2560;
/** 一覧用サムネイルの長辺（px） */
export const THUMBNAIL_MAX_EDGE = 640;
/**
 * ブラウザで圧縮するときの1枚の上限。保存容量を抑えるため小さめにしている。
 * 一度に送る「仕上がり＋元の写真＋サムネイル」が Vercel の4.5MB制限に収まるようにする
 */
export const UPLOAD_TARGET_BYTES = 1024 * 1024;
export const THUMBNAIL_TARGET_BYTES = 128 * 1024;
/** プロフィール画像の一辺（px） */
export const AVATAR_EDGE = 512;
export const AVATAR_TARGET_BYTES = 128 * 1024;
/** 参拝の写真1枚の長辺（px）と、ブラウザで圧縮するときの上限 */
export const VISIT_PHOTO_MAX_EDGE = 2048;
export const VISIT_PHOTO_TARGET_BYTES = 500 * 1024;
/** 1回の参拝に付けられる写真の枚数 */
export const MAX_VISIT_PHOTOS = 10;
