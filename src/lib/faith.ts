import type { ShrineKind } from "@/lib/database.types";

/**
 * 神社の系統と寺院の宗派。寺社ごとのコードはデータベースの shrine_faiths が決める。
 * コードを増やすときは、supabase/migrations の shrine_faiths とそろえること
 */
export const SHRINE_FAITHS = {
  ise: "伊勢信仰（神明）",
  inari: "稲荷信仰",
  hachiman: "八幡信仰",
  tenjin: "天神信仰",
  kasuga: "春日信仰",
  kumano: "熊野信仰",
  suwa: "諏訪信仰",
  sengen: "浅間信仰",
  sumiyoshi: "住吉信仰",
  hikawa: "氷川信仰",
  gion: "祇園信仰（八坂・津島）",
  hakusan: "白山信仰",
  hie: "日吉・山王信仰",
  other_shrine: "その他の神社",
} as const;

export const TEMPLE_FAITHS = {
  hosso: "法相宗",
  kegon: "華厳宗",
  ritsu: "律宗",
  tendai: "天台宗",
  shingon: "真言宗",
  yuzu_nembutsu: "融通念仏宗",
  jodo: "浄土宗",
  jodo_shin: "浄土真宗",
  ji: "時宗",
  rinzai: "臨済宗",
  soto: "曹洞宗",
  obaku: "黄檗宗",
  nichiren: "日蓮宗・法華系",
  other_temple: "その他の宗派・単立",
  unknown_temple: "宗派の情報がない寺院",
} as const;

export type ShrineFaith = keyof typeof SHRINE_FAITHS;
export type TempleFaith = keyof typeof TEMPLE_FAITHS;

export const SHRINE_FAITH_OPTIONS = Object.entries(SHRINE_FAITHS) as [ShrineFaith, string][];
export const TEMPLE_FAITH_OPTIONS = Object.entries(TEMPLE_FAITHS) as [TempleFaith, string][];

export function isShrineFaith(value: unknown): value is ShrineFaith {
  return typeof value === "string" && Object.hasOwn(SHRINE_FAITHS, value);
}

export function isTempleFaith(value: unknown): value is TempleFaith {
  return typeof value === "string" && Object.hasOwn(TEMPLE_FAITHS, value);
}

/** 寺社の系統・宗派の表示名。分からないとき（その他の神社・情報のない寺院）は空 */
export function faithLabels(kind: ShrineKind, faiths: string[]): string[] {
  return faiths
    .filter((f) => f !== "other_shrine" && f !== "unknown_temple")
    .flatMap((f) =>
      kind === "shrine" && isShrineFaith(f)
        ? [SHRINE_FAITHS[f]]
        : kind === "temple" && isTempleFaith(f)
          ? [TEMPLE_FAITHS[f]]
          : [],
    );
}
