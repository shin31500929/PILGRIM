"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { sceneAt, type Scene, type Season, type TimeOfDay } from "@/lib/scene";
import { TORII_PATH } from "./icons";

/** 時間帯ごとの空の色と、山にかぶせる光の色（strength は奥の山から順に、かぶせる強さ） */
const TIMES: Record<
  TimeOfDay,
  { sky: [string, string, string]; light: string; strength: [number, number, number]; torii: string }
> = {
  morning: {
    sky: ["#4a6285", "#b58a95", "#f3c9a5"],
    light: "#8a6a78",
    strength: [0.55, 0.4, 0.3],
    torii: "#cf4532",
  },
  day: {
    sky: ["#2f6d9e", "#6fa6c6", "#cfe3e6"],
    light: "#5f8ea8",
    strength: [0.35, 0.12, 0],
    torii: "#d0402e",
  },
  evening: {
    sky: ["#3d3558", "#b45a4c", "#f0a55c"],
    light: "#4a2c40",
    strength: [0.55, 0.6, 0.65],
    torii: "#c93c2a",
  },
  night: {
    sky: ["#0b1226", "#18243f", "#33446a"],
    light: "#131b33",
    strength: [0.62, 0.72, 0.8],
    torii: "#a93a2d",
  },
};

/** 季節ごとの山の色（奥から順に） */
const HILLS: Record<Season, [string, string, string]> = {
  spring: ["#b9a3ae", "#d793a6", "#6d8f5e"],
  summer: ["#6a9f86", "#4c9455", "#2b6b3a"],
  autumn: ["#a8806a", "#c0622f", "#7d3a22"],
  winter: ["#8b9cad", "#b9c6d1", "#e4eaee"],
};

/** 2色を混ぜる（amount が 1 に近いほど b に近い） */
function mix(a: string, b: string, amount: number) {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2]
    .map((i) => Math.round(channel(a, i) * (1 - amount) + channel(b, i) * amount))
    .join(" ")})`;
}

/** サーバーとブラウザで同じ絵になるように、乱数ではなく番号から散らばりを作る（0〜1） */
function scatter(i: number, seed: number) {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return Math.round((x - Math.floor(x)) * 1000) / 1000;
}

const LEAVES = {
  petal: { path: "M10 1C15 5 17 12 12 19L10 16.5 8 19C3 12 5 5 10 1Z", colors: ["#fbdfe6", "#f5bccb"] },
  /** 青葉 */
  green: {
    path: "M10 0C16 4 17.5 11 10 18.5V20H9.5V18.5C2.5 11 4 4 10 0Z",
    colors: ["#8fcf5a", "#5fae4a", "#b4dc6e"],
  },
  maple: {
    path: "M10 0 12 5 15 3.5 14.5 8 20 7.5 17 11 18.5 13 11 14.5 10.5 20H9.5L9 14.5 1.5 13 3 11 0 7.5 5.5 8 5 3.5 8 5Z",
    colors: ["#e2622f", "#d8912f", "#c23a24"],
  },
} as const;

/** 落ちる速さ・横揺れの幅・回り方。落ちる動きと揺れる動きを重ねて、舞っているように見せる */
const FALLS = {
  petal: { size: [8, 7], fall: [9, 6], sway: [16, 22], swayTime: [2.2, 1.6], drift: -70 },
  green: { size: [10, 8], fall: [9, 6], sway: [22, 26], swayTime: [2.1, 1.5], drift: -80 },
  maple: { size: [10, 8], fall: [8, 6], sway: [24, 26], swayTime: [2, 1.4], drift: -50 },
  snow: { size: [2.5, 4.5], fall: [9, 8], sway: [6, 14], swayTime: [2.6, 2.4], drift: -24 },
} as const;

function Falling({ kind, count }: { kind: keyof typeof FALLS; count: number }) {
  const look = FALLS[kind];
  return Array.from({ length: count }, (_, i) => {
    const pick = ([min, range]: readonly [number, number], seed: number) =>
      min + scatter(i, seed) * range;
    const near = scatter(i, 1);
    const size = look.size[0] + near * look.size[1];
    // 大きい（手前の）ものほど速く落とす
    const fall = look.fall[0] + (1 - near) * look.fall[1];
    const sway = pick(look.sway, 6);
    const swayTime = pick(look.swayTime, 7);
    const fallStyle = {
      left: `${scatter(i, 3) * 115}%`,
      width: size,
      height: size,
      opacity: 0.6 + near * 0.4,
      animationDuration: `${fall}s`,
      // 開いた瞬間から、全体に散っているようにする
      animationDelay: `${-scatter(i, 5) * fall}s`,
      "--rest-top": `${scatter(i, 5) * 85}%`,
      "--drift": `${look.drift}px`,
    } as CSSProperties;
    const swayStyle = {
      animationDuration: `${swayTime}s`,
      animationDelay: `${-scatter(i, 8) * swayTime * 2}s`,
      "--sway": `${sway}px`,
    } as CSSProperties;
    return (
      <span key={i} className="scene-fall" style={fallStyle}>
        <span className="scene-sway" style={swayStyle}>
          {kind === "snow" ? (
            <span className="block size-full rounded-full bg-white" />
          ) : (
            <svg
              viewBox="0 0 20 20"
              className="scene-flutter"
              style={{
                animationDuration: `${3 + scatter(i, 9) * 3}s`,
                animationDelay: `${-scatter(i, 10) * 6}s`,
                animationDirection: scatter(i, 4) > 0.5 ? "normal" : "reverse",
              }}
            >
              <path d={LEAVES[kind].path} fill={LEAVES[kind].colors[i % LEAVES[kind].colors.length]} />
            </svg>
          )}
        </span>
      </span>
    );
  });
}

function Stars() {
  return Array.from({ length: 34 }, (_, i) => {
    const size = 1 + scatter(i, 11) * 1.6;
    return (
      <span
        key={i}
        className="scene-twinkle bg-white"
        style={{
          left: `${scatter(i, 12) * 100}%`,
          top: `${scatter(i, 13) * 55}%`,
          width: size,
          height: size,
          animationDuration: `${3 + scatter(i, 14) * 4}s`,
          animationDelay: `${-scatter(i, 15) * 7}s`,
        }}
      />
    );
  });
}

/** ほたる。1匹ずつ違う道すじで飛び回りながら、ふわっと光っては消える */
function Fireflies() {
  return Array.from({ length: 16 }, (_, i) => {
    const wander = 9 + scatter(i, 16) * 7;
    const glow = 2.4 + scatter(i, 14) * 2;
    const offset = (seed: number, range: number) => `${Math.round((scatter(i, seed) - 0.5) * range)}px`;
    const wanderStyle = {
      left: `${scatter(i, 12) * 100}%`,
      top: `${40 + scatter(i, 13) * 38}%`,
      animationDuration: `${wander}s`,
      animationDelay: `${-scatter(i, 15) * wander}s`,
      "--x1": offset(17, 110),
      "--y1": offset(18, 70),
      "--x2": offset(19, 150),
      "--y2": offset(20, 90),
      "--x3": offset(21, 110),
      "--y3": offset(22, 70),
    } as CSSProperties;
    return (
      <span key={i} className="scene-wander" style={wanderStyle}>
        <span
          className="scene-glow"
          style={{ animationDuration: `${glow}s`, animationDelay: `${-scatter(i, 23) * glow}s` }}
        />
      </span>
    );
  });
}

function SunOrMoon({ time }: { time: TimeOfDay }) {
  if (time === "night") {
    return (
      <svg viewBox="0 0 40 40" className="absolute top-[12%] right-[14%] size-11">
        <path d="M25 4a16 16 0 1 0 11 22A14 14 0 0 1 25 4Z" fill="#f6efd2" />
      </svg>
    );
  }
  const look = {
    morning: { className: "top-[34%] right-[21%] size-12", color: "#fff0d8" },
    day: { className: "top-[10%] right-[14%] size-11", color: "#fffbe8" },
    evening: { className: "top-[38%] right-[8%] size-14", color: "#ffd08a" },
  }[time];
  return (
    <span
      className={`absolute rounded-full ${look.className}`}
      style={{ background: look.color, boxShadow: `0 0 44px 14px ${look.color}66` }}
    />
  );
}

/** 入道雲のふくらみ（中心 x, y と半径） */
const PUFFS = [
  [24, 74, 20],
  [52, 60, 24],
  [84, 42, 28],
  [116, 50, 26],
  [146, 62, 24],
  [176, 76, 20],
  [70, 74, 26],
  [106, 74, 30],
  [140, 80, 24],
] as const;

const CLOUD_COLORS: Record<TimeOfDay, string> = {
  morning: "#f6dcd2",
  day: "#ffffff",
  evening: "#f0a583",
  night: "#7787ad",
};

type PassingCloud = {
  top: string;
  width: number;
  height: number;
  opacity: number;
  /** 端から端まで流れる秒数。遠いものほどゆっくり */
  duration: number;
  /** 開いた瞬間の位置（0 が左端、1 が右端） */
  start: number;
};

/** 季節ごとの、空を横切る雲。春は霞、夏は綿雲、秋はいわし雲、冬は低く広がる雪雲 */
const PASSING_CLOUDS: Record<Season, PassingCloud[]> = {
  spring: [
    { top: "50%", width: 420, height: 46, opacity: 0.6, duration: 110, start: 0.62 },
    { top: "34%", width: 340, height: 34, opacity: 0.42, duration: 150, start: 0.8 },
    { top: "60%", width: 460, height: 44, opacity: 0.5, duration: 130, start: 0.2 },
    { top: "12%", width: 300, height: 36, opacity: 0.32, duration: 170, start: 0.45 },
  ],
  summer: [
    { top: "7%", width: 96, height: 29, opacity: 0.4, duration: 75, start: 0.69 },
    { top: "20%", width: 130, height: 39, opacity: 0.5, duration: 52, start: 0.6 },
    { top: "2%", width: 64, height: 19, opacity: 0.3, duration: 95, start: 0.21 },
  ],
  autumn: [
    { top: "5%", width: 300, height: 100, opacity: 0.6, duration: 120, start: 0.68 },
    { top: "9%", width: 240, height: 80, opacity: 0.45, duration: 120, start: 0.14 },
  ],
  winter: [
    { top: "-6%", width: 460, height: 62, opacity: 0.55, duration: 90, start: 0.66 },
    { top: "9%", width: 360, height: 44, opacity: 0.42, duration: 120, start: 0.82 },
    { top: "-3%", width: 420, height: 58, opacity: 0.5, duration: 100, start: 0.22 },
    { top: "24%", width: 280, height: 30, opacity: 0.32, duration: 140, start: 0.5 },
  ],
};

/** いわし雲のうろこ。上（手前）ほど大きく、端ほど小さくする */
const SCALES = Array.from({ length: 6 }, (_, row) =>
  Array.from({ length: 13 }, (_, col) => {
    const edge = 1 - Math.abs(col - 6) / 7.5;
    const size = (1 - row * 0.12) * edge * (0.7 + scatter(row * 13 + col, 31) * 0.5);
    return {
      cx: Math.round(16 + col * 22 + (row % 2) * 11 + scatter(row * 13 + col, 32) * 8),
      cy: Math.round(10 + row * 15 - row * row * 0.6 + scatter(row * 13 + col, 33) * 5),
      rx: Math.round(size * 110) / 10,
      ry: Math.round(size * 48) / 10,
    };
  }),
).flat();

function CloudShape({ season, color }: { season: Season; color: string }) {
  if (season === "summer") {
    return (
      <svg viewBox="0 0 100 30" className="size-full" fill={color}>
        <path d="M8 30a8 8 0 0 1 2-15.5A13 13 0 0 1 34 10a15 15 0 0 1 28-1 12 12 0 0 1 20 6 7.5 7.5 0 0 1 10 15Z" />
      </svg>
    );
  }
  if (season === "autumn") {
    return (
      <svg viewBox="0 0 310 100" className="size-full" fill={color}>
        {SCALES.map((scale, i) => (
          <ellipse key={i} {...scale} />
        ))}
      </svg>
    );
  }
  // 春の霞と冬の雪雲は、輪郭をぼかす。冬は重なりを増やして厚く見せる
  const blobs =
    season === "spring"
      ? ["50% 50% at 50% 50%"]
      : ["50% 42% at 50% 45%", "26% 50% at 32% 50%", "22% 46% at 66% 54%"];
  return (
    <span
      className="block size-full"
      style={{
        background: blobs
          .map((blob) => `radial-gradient(ellipse ${blob}, ${color}, ${color}99 45%, ${color}00)`)
          .join(","),
      }}
    />
  );
}

function Clouds({ season, time }: { season: Season; time: TimeOfDay }) {
  const color = season === "winter" && time === "day" ? "#e3eaf0" : CLOUD_COLORS[time];
  return PASSING_CLOUDS[season].map(({ top, width, height, opacity, duration, start }, i) => (
    <span
      key={i}
      className="scene-pass"
      style={
        {
          top,
          // 夜は星と月が見えるように薄くする
          opacity: time === "night" ? opacity * 0.55 : opacity,
          animationDuration: `${duration}s`,
          animationDelay: `${-start * duration}s`,
          "--cloud-width": `${width}px`,
          "--rest": start,
        } as CSSProperties
      }
    >
      <span className="block" style={{ width, height }}>
        <CloudShape season={season} color={color} />
      </span>
    </span>
  ));
}

/** 夏の入道雲。もくもくと膨らむ */
function Thunderhead({ time }: { time: TimeOfDay }) {
  return (
    <svg
      viewBox="0 0 200 100"
      className="scene-drift absolute top-[30%] right-[-8%] h-[42%]"
      fill={CLOUD_COLORS[time]}
      opacity={time === "night" ? 0.25 : 0.88}
    >
      {PUFFS.map(([cx, cy, r], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={r}
          className="scene-billow"
          style={{ animationDuration: `${5 + (i % 4)}s`, animationDelay: `${-i * 1.7}s` }}
        />
      ))}
      <rect x="14" y="74" width="172" height="26" rx="13" />
    </svg>
  );
}

function subscribe(onChange: () => void) {
  // 開いたままでも、アプリに戻ってきたときにも、今の時間帯に合わせる
  const timer = setInterval(onChange, 60_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** ホームの上部の絵。日本時間の季節と時間帯で、色と演出が変わる */
export function SeasonalScenery({ initialScene }: { initialScene: Scene }) {
  const scene = useSyncExternalStore(
    subscribe,
    () => sceneAt(new Date()),
    () => initialScene,
  );
  const [season, time] = scene.split("-") as [Season, TimeOfDay];
  const { sky, light, strength, torii } = TIMES[time];
  const hills = HILLS[season].map((color, i) => mix(color, light, strength[i]));
  const snow = mix("#ffffff", light, strength[0] * 0.6);

  return (
    <div
      aria-hidden
      data-scene={scene}
      className="absolute inset-0 overflow-hidden"
      style={{ background: `linear-gradient(${sky[0]}, ${sky[1]} 50%, ${sky[2]} 85%)` }}
    >
      {time === "night" && <Stars />}
      <SunOrMoon time={time} />
      <Clouds season={season} time={time} />
      {season === "summer" && <Thunderhead time={time} />}
      <svg viewBox="0 0 400 220" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <path d="M0 150 70 112l50 24 84-66 74 58 46-22 76 40v74H0Z" fill={hills[0]} />
        {season === "winter" && (
          <path
            d="M204 70 172 95l12-2 8 8 10-8 11 9 8-8 15 2ZM70 112l-20 11 9 1 8 4 8-6 13-1ZM324 106l-20 10 10 1 9 4 8-5 13 0Z"
            fill={snow}
          />
        )}
        <path d="M0 172c50-26 88-30 134-12s84 6 128-10 92-10 138 8v62H0Z" fill={hills[1]} />
      </svg>
      <svg viewBox="0 0 24 24" className="absolute right-[6%] bottom-[9%] size-[90px]">
        <path d={TORII_PATH} fill={torii} />
      </svg>
      <svg viewBox="0 0 400 220" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <path d="M0 200c60-14 130-16 200-8s140 6 200-6v34H0Z" fill={hills[2]} />
      </svg>
      {season === "spring" && <Falling kind="petal" count={24} />}
      {season === "summer" && <Falling kind="green" count={time === "night" ? 8 : 18} />}
      {season === "summer" && time === "night" && <Fireflies />}
      {season === "autumn" && <Falling kind="maple" count={16} />}
      {season === "winter" && <Falling kind="snow" count={44} />}
      {/* どの色の空でも、左に重ねる白い文字が読めるようにする */}
      <div className="absolute inset-0 bg-linear-to-r from-black/50 via-black/42 via-50% to-transparent to-80%" />
    </div>
  );
}
