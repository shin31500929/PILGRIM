# PILGRIM

**御朱印とともに、参拝の軌跡を記録する。**

PILGRIMは、神社や寺院への参拝記録と御朱印を管理するための個人向けWebアプリケーションです。

訪れた神社・寺院の情報、参拝日、いただいた御朱印を記録し、地図や検索機能を通じて過去の参拝履歴を振り返ることができます。

自分だけの御朱印帳として、これまでの参拝の軌跡を一元管理することを目的としています。

## Features

### 画面
下部のタブで「ホーム」「探す」「記録」「コレクション」「マイページ」を切り替えます。地図と「行きたい」リストは「探す」と「マイページ」から、訪れた都道府県の一覧は「マイページ」から開けます。

### 1. 御朱印の記録
- 御朱印の写真を保存（背景を削り、傾きを直して、スキャンしたような画像にして保存）
- 御朱印に関する情報を記録
- 過去にいただいた御朱印を一覧で確認

### 2. 参拝履歴の管理
- 参拝した神社・寺院を記録
- 参拝日を保存（後から変更可能にします）
- 境内などの写真を1回の参拝につき10枚まで保存
- 参拝を記録するときに、いただいた御朱印の写真も一緒に保存
- 寺社ごとの参拝履歴を確認

### 3. 地図表示
- 参拝した神社・寺院を地図上に表示
- 訪問した場所を視覚的に確認
- これまでの参拝の軌跡を振り返る
- 参拝していない神社・寺院も表示
- 参拝の有無、都道府県、神社の系統（稲荷信仰など）、寺院の宗派（曹洞宗など）でしぼり込み

### 4. 寺社情報
- 神社・寺院の名称や所在地を管理
- 寺社ごとの情報を確認
- 参拝先の情報を記録

### 5. 「行きたい」リスト
- 気になる神社・寺院を寺社のページや地図から保存
- 保存した寺社を一覧と地図で確認
- 「春の京都」のように、自分で名前を付けたリストも作成

### 6. 検索機能
- 神社・寺院の名称から検索
- 保存した参拝記録を検索
- 過去の御朱印や参拝履歴を探す

## Tech Stack

| Category | Technology |
|---|---|
| Frontend | [Next.js](https://nextjs.org/) 16（App Router / Server Actions）、React 19、TypeScript、Tailwind CSS 4 |
| Backend | Next.js Server Actions ＋ [Supabase](https://supabase.com/)（認証・API） |
| Database | Supabase（PostgreSQL、Row Level Security で自分のデータだけを読み書き） |
| Image Storage | Supabase Storage（御朱印と参拝の写真。非公開バケット `goshuin`・`visit-photos` に本人のフォルダごとに保存） |
| Map API | [Leaflet](https://leafletjs.com/) ＋ [地理院タイル](https://maps.gsi.go.jp/development/ichiran.html)（淡色地図） |
| Infrastructure | iPhone アプリ（Capacitor。画面とデータを端末に保存）＋ Supabase。サイトは公開していません |

## Getting Started

### Prerequisites

- Node.js 20.9 以上
- Supabase プロジェクト（[supabase.com](https://supabase.com/) で無料作成）、またはローカル開発用に Docker

### Installation

```bash
git clone <repository-url>
cd PILGRIM
npm install
cp .env.example .env.local
```

`.env.local` に Supabase の URL と Publishable key を設定します（Supabase ダッシュボードの Project Settings > API Keys）。

### データベースの準備

`supabase/migrations/` のSQLをデータベースに適用します。

```bash
# Supabase のクラウドプロジェクトに適用する場合
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push --remote

# ローカル（Docker）で動かす場合
npx supabase start   # 表示された API_URL と PUBLISHABLE_KEY を .env.local に設定
```

### Google ログインの設定

新規登録とログインは Google アカウントで行います。クラウドの Supabase を使う場合は、最初に一度だけ設定します。

1. [Google Auth Platform](https://console.cloud.google.com/auth/overview) でプロジェクトを作り、Branding（アプリ名と連絡先）と Audience（External）を設定します。公開状態が Testing の間は、Test users に追加した Google アカウントだけがログインできます。
2. Clients で種類が「Web application」のクライアントを作り、Authorized redirect URIs に `https://<project-ref>.supabase.co/auth/v1/callback` を追加します。
3. Supabase の Authentication > Sign In / Providers > Google を有効にして、2 の Client ID と Client Secret を入力します。Client Secret はリポジトリや `.env.local` には入れません。
4. Supabase の Authentication > URL Configuration の Redirect URLs に、開く URL ごとの戻り先を追加します。登録がない URL からログインすると、Site URL に戻されて失敗します。
   - `http://localhost:3000/auth/callback`
   - `http://<Mac の名前>.local:3000/auth/callback`（スマホのブラウザから Mac につなぐ場合）
   - `com.shin31500929.pilgrim://auth/callback`（iPhone アプリ）
5. Google でログインできることを確かめてから、Supabase の Authentication > Sign In / Providers > Email を無効にします。画面にはメールアドレスでのログインはありませんが、有効なままだと API からは登録でき、他人のメールアドレスで先に作られたアカウントに、あとから Google の本人が紐付くおそれがあります。

以前メールアドレスで登録した人は、同じメールアドレスの Google アカウントで入ると、同じアカウントに紐付きます。違うメールアドレスの Google アカウントで入ると、記録のない新しいアカウントになります。

ローカルの Supabase で使う場合は、Google のクライアントの Authorized redirect URIs に `http://127.0.0.1:54321/auth/v1/callback` を追加し、`supabase/config.jsonc` の `auth.external.google` を有効にして、環境変数 `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` と `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` を設定してから `npx supabase start` を実行します。

### 寺社データ（寺社マスタ）の取り込み

全国の神社・寺院は最初からデータとして持っています（ユーザーが登録する必要はありません）。マイグレーションを適用したあと、次の手順で作成・取り込みます。

```bash
node scripts/shrine-data/download.mjs     # 元データをダウンロード（約400MB、.shrine-data/ に保存）
node scripts/shrine-data/fetch-osm.mjs    # 任意：OpenStreetMap の寺社を取得（位置が正確になる）
node scripts/shrine-data/build.mjs        # 照合して .shrine-data/shrines.ndjson を作成（数分）
SUPABASE_URL=https://<project-ref>.supabase.co SUPABASE_SECRET_KEY=<secret key> \
  node scripts/shrine-data/import.mjs     # Supabase に取り込み（何度実行してもよい）
```

- Secret key は Supabase ダッシュボードの Project Settings > API Keys にあります。寺社マスタを書き込むためだけに使い、`.env.local` には入れません。ローカルでは `npx supabase status` の SECRET_KEY を使います。
- データの出典（いずれも出典を表示すれば加工・利用できます。地図と寺社ページに表示しています）
  - 名称・所在地：[国税庁法人番号公表サイト](https://www.houjin-bangou.nta.go.jp/)の全件データから、名称が神社・寺院らしい宗教法人（約15万件）を抽出。土地開発公社や報徳社、修道院など、名称の終わり方が似ているだけの法人は除きます（`scripts/shrine-data/lib.mjs` の `isNotShrineOrTemple`）
  - 位置：所在地を[国土交通省 位置参照情報](https://nlftp.mlit.go.jp/isj/)（街区・大字町丁目）と照合して算出。番地まで一致したもの約49%、町丁目・大字まで約49%で、町丁目どまりのものは数百m〜数kmずれることがあります
  - 位置・Webサイト・Wikipedia など（任意）：[OpenStreetMap](https://www.openstreetmap.org/copyright)（ODbL、© OpenStreetMap contributors）。名称と距離で照合して上書きし、法人番号データにない寺社は追加します
- 神社の系統と寺院の宗派は、データベースの `shrine_faiths` 関数が自動で付けます（表示名は `src/lib/faith.ts`）。系統は名称から判断し、宗派は OpenStreetMap の `denomination`、名称に入っている宗派名、主な本山・有名な寺院の一覧から付けます。どれにも当てはまらない寺院は「宗派の情報がない寺院」になります。
- 神社庁や各宗派の資料はサイトごとに転載条件が異なるため取り込まず、寺社ページから検索できるようにしています。

### 起動

```bash
npm run dev
```

http://localhost:3000 を開き、「Google で続行」から登録して使います。

### iPhone でアプリとして試す

```bash
npm run build
ipconfig getifaddr en0   # Mac の IP アドレス
npm run start
```

同じ Wi-Fi につないだ iPhone の Safari で `http://<Mac の IP アドレス>:3000` を開き、共有ボタンの「ホーム画面に追加」を選びます。追加したアイコンから開くと、全画面のアプリとして使えます（Mac で `npm run start` が動いている間だけ）。https ではないため、この方法では地図の現在地を表示できません（下の Xcode で入れるアプリなら表示できます）。

### iPhone のアプリとして入れる（Xcode）

`ios/` は [Capacitor](https://capacitorjs.com/) の Xcode プロジェクトです。画面と全国の寺社データ、自分の記録を iPhone の中に持つので、入れたあとは Mac で PILGRIM を動かしておく必要はなく、圏外でも記録できます。入れるときだけ、Mac（Xcode 26 以上、Node.js 22 以上）と、USB でつないだ iPhone が必要です。

```bash
npm install
npm run ios          # 画面をビルドして ios/ に入れる（.env.local の Supabase の設定を使う）
npx cap open ios
```

Xcode で App ターゲットの Signing & Capabilities から自分の Team を選び、接続した iPhone を選んで実行します。画面も含めてアプリに入っているので、コードを変えたら `npm run ios` からやり直して入れ直します。無料の Apple Account で署名したアプリは、7日ごとに入れ直しが必要です（上書きで入れ直せば、iPhone の中の記録は残ります。アプリを削除すると、まだ送っていない記録も消えます）。

Google のログイン画面だけは、アプリの上に開くシステムのブラウザに表示します（Google が WebView でのログインを受け付けないため）。地図の現在地は `@capacitor/geolocation` で iPhone から直接受け取ります。起動画面の絵の元データは `ios/splash/` の SVG で、アプリには PNG に書き出したものを `Assets.xcassets` に入れています。

### アプリの中のデータと同期

- **最初の1回**：通信できるところでログインすると、自分の記録と写真、全国の寺社データ（約18万件）を iPhone に保存します。寺社データを保存している間は、画面の上に進み具合が出ます。
- **記録**：先に iPhone に保存し、つながっているときにクラウドの Supabase へ送ります。圏外で付けた記録は、次にアプリを開いていてつながったときに、付けた順に送ります。アプリを閉じている間は送りません。
- **受信**：アプリを開いたときに、ブラウザなど、ほかの端末で付けた記録を受け取ります。同じ記録を両方で変えたときは、あとから送ったほうが残ります。
- **圏外でできないこと**：ログイン、地図の背景の表示（寺社のピンは出ます）、別の端末で撮った御朱印の「元の写真」の表示、外部サイトを開くこと。
- **送れなかったとき**：サーバーに断られた変更があると、画面の上に知らせが出ます。iPhone の記録は残り、もう一度送るか、その変更を取り消すかを選べます。

画面は `src/app` のものをサイトと共通で使い、`mobile/` がサーバーの代わりをします。`mobile/data/rest.ts` は、アプリで使っている Supabase の問い合わせの書き方だけに対応しているので、新しい書き方を使ったときは、アプリ側でも動くかを確かめてください。データベースの `search_shrines` と `map_shrines`、テーブルの列の既定値を変えるときは、`mobile/data/` の `rpc.ts` と `rest.ts` もそろえます。

## Project Structure

```text
PILGRIM/
├── src/
│   ├── app/
│   │   ├── (app)/                # ログインが必要な画面
│   │   │   ├── map/              # 地図（寺社のピン表示・フィルター）
│   │   │   ├── shrines/          # 寺社の検索・詳細（既存情報と自分のメモ）、寺社ごとの御朱印追加
│   │   │   │                     # データにない寺社は地図で位置を選んで登録・編集できる
│   │   │   ├── wishlist/         # 「行きたい」リスト
│   │   │   ├── lists/            # 自分で作るリスト
│   │   │   ├── visits/           # 参拝記録の一覧・編集（参拝日の変更）
│   │   │   └── goshuin/          # 御朱印の一覧（ギャラリー）・詳細・編集
│   │   ├── api/shrines/in-bounds # 地図の表示範囲の寺社を返す API
│   │   ├── login/                # ログイン・新規登録
│   │   └── auth/                 # Google ログインの開始（google）と戻り先（callback）
│   ├── components/               # 共通UI
│   ├── lib/
│   │   ├── supabase/             # Supabase クライアント（サーバー用・proxy 用）
│   │   └── database.types.ts     # テーブルの型
│   └── proxy.ts                  # セッション更新と未ログイン時のリダイレクト
├── mobile/                       # iPhone アプリの中で画面を動かす仕組み（vite.config.mts でビルド）
│   ├── data/                     # iPhone の中の記録・寺社データと、クラウドとの同期
│   └── shims/                    # next/link などの代わり
├── supabase/
│   ├── config.jsonc              # ローカル Supabase の設定
│   └── migrations/               # テーブル定義（寺社・参拝記録・御朱印・メモ）と写真用バケット
├── scripts/shrine-data/          # 寺社マスタの作成・取り込みスクリプト
└── README.md
```

### データモデル

- **shrines（寺社）**：全員共通の寺社マスタ（`user_id` が空）と、ユーザーが自分で追加した寺社。名称・ふりがな、種別（神社／寺院／その他）、所在地、緯度・経度と位置の精度、Webサイト、法人番号、OSM の ID など。寺社マスタは全員が読めて、書き換えは取り込みスクリプトだけ
- **shrine_notes（寺社ごとのメモ）**：ユーザーごと・寺社ごとに1件の自分だけのメモ
- **wishlist（行きたい）**：ユーザーごとの、気になる寺社。参拝を記録しても自動では外れません
- **shrine_lists・shrine_list_items（自分で作るリスト）**：名前を付けたリストと、その中の寺社。リストを削除しても寺社や記録は消えません
- **visits（参拝記録）**：寺社、参拝日（後から変更可）、メモ。1つの寺社に何度でも記録できます
- **visit_photos（参拝の写真）**：参拝記録、画像・サムネイルの保存場所
- **goshuin（御朱印）**：寺社、参拝記録（任意）、いただいた日、メモ、表示する画像・サムネイル・元の写真の保存場所

### 地図のフィルターと検索

- 地図は、種別（神社／寺院）、参拝済み・未参拝、都道府県でしぼり込めます。「行きたい」に入れた寺社だけの表示もできます。全国表示では自分が参拝した寺社と「行きたい」寺社だけを表示し、拡大するか都道府県を選ぶとほかの寺社も表示します（一度に最大3,000件）。
- 寺社は名称・ふりがな・所在地から、参拝記録と御朱印は寺社名・所在地・メモ・日付から探せます。空白で区切るとすべての語を含むものを探します。
- 全角・半角、カタカナ・ひらがな、「ヶ」と「ケ」の違いは区別しません。変換はデータベースの `normalize_search_text` と `src/lib/search.ts` の両方にあるので、変えるときは両方をそろえてください。

### プロフィール

- 自分で決めたユーザー名とプロフィール画像の保存場所は、テーブルではなく Supabase Auth の `user_metadata`（`display_name` と `avatar_path`）に保存します。設定していなければ Google アカウントの名前と画像を表示します。
- プロフィール画像は中央を正方形に切り抜いて512pxに縮小し、バケット `goshuin` に `<ユーザーID>/avatar_<ランダムな文字列>.jpg`（または `.webp`）として保存します。画像を変えると古いファイルは削除します。

### 御朱印の写真の保存方法

- 写真は Supabase Storage の非公開バケット `goshuin` に `<ユーザーID>/<御朱印ID>.jpg`（一覧用は `_thumb.jpg`）として保存します。Storage のポリシーで、自分のフォルダ以外は読み書きできません。
- 表示するときはサーバーで1時間有効な一時URL（署名付きURL）を発行します。
- アップロード前にブラウザで紙の部分を切り抜いて傾きを直し、影を取って紙を白くした「スキャン風」の画像にします。四隅は自動で見つけ、手で直すこともできます。向き（縦・横）は90度ずつ回して直せます。処理はすべて端末内（`src/lib/scan.ts`）で、写真を外部のサービスには送りません。
- 元の写真も `<御朱印ID>_original.jpg` として残すので、御朱印のページから切り抜きをやり直したり、元の写真に戻したりできます。色を変えない「切り抜きだけ」と「写真のまま」も選べます。やり直した画像の保存先は `<御朱印ID>_<ランダムな文字列>.jpg` です。
- 容量を抑えるため、仕上がりは長辺2048px、元の写真は2560px、サムネイルは640pxに縮小し、WebP（Safari など書き出せないブラウザでは JPEG）で1枚1MB以下に圧縮します。このとき位置情報などの EXIF も取り除かれます。
- 御朱印や寺社を削除すると、写真ファイルも一緒に削除します。参拝記録を削除した場合は、御朱印は残り紐付けだけが外れます。

### 参拝の写真の保存方法

- 非公開バケット `visit-photos` に `<ユーザーID>/<参拝記録ID>/<ランダムな文字列>.webp`（一覧用は `_thumb`）として保存します。読み書きできるのは本人だけで、表示には1時間有効な一時URLを使います。
- ブラウザで長辺2048px・1枚500KB以下に圧縮してから送ります。位置情報などの EXIF も取り除かれます。
- 参拝記録と御朱印を先に保存し、写真は1枚ずつ送ります。途中で通信が切れても、もう一度保存を押せば残りだけを送り、二重には登録されません。
- 参拝記録や寺社を削除すると、参拝の写真ファイルも一緒に削除します。

## Target

- 個人で御朱印を収集している人
- 参拝した神社・寺院の履歴を残したい人
- 御朱印と参拝場所をまとめて管理したい人

## Purpose

御朱印は、神社や寺院を訪れた証であると同時に、その場所を訪れた思い出でもあります。

しかし、御朱印が増えるにつれて、いつ、どこを訪れたのかを振り返ることが難しくなります。

PILGRIMでは、御朱印・参拝日・寺社情報をまとめて記録し、地図と検索機能によって自分の参拝の軌跡を可視化します。

単なる御朱印の保管場所ではなく、これまでの参拝の記録を振り返ることができる、自分だけのデジタル御朱印帳を目指します。

## License

TBD
