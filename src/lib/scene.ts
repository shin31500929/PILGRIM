export type Season = "spring" | "summer" | "autumn" | "winter";
export type TimeOfDay = "morning" | "day" | "evening" | "night";
export type Scene = `${Season}-${TimeOfDay}`;

/** それぞれの時間帯が始まる時刻。日の出と日の入り（東京）に合わせて季節で変える */
const STARTS: Record<Season, { morning: number; day: number; evening: number; night: number }> = {
  spring: { morning: 5, day: 8, evening: 17, night: 19 },
  summer: { morning: 4, day: 8, evening: 18, night: 20 },
  autumn: { morning: 5, day: 8, evening: 16, night: 18 },
  winter: { morning: 6, day: 9, evening: 16, night: 18 },
};

function seasonOf(month: number): Season {
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

const japanClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Tokyo",
  month: "numeric",
  hour: "numeric",
  hourCycle: "h23",
});

/** 日本時間での季節と時間帯 */
export function sceneAt(date: Date): Scene {
  const parts = japanClock.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const season = seasonOf(get("month"));
  const hour = get("hour");
  const starts = STARTS[season];
  if (hour < starts.morning || hour >= starts.night) return `${season}-night`;
  if (hour >= starts.evening) return `${season}-evening`;
  return hour >= starts.day ? `${season}-day` : `${season}-morning`;
}
