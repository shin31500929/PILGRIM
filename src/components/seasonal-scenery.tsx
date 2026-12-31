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
  summer: ["#5f9384", "#3f7d5a", "#24573d"],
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
  maple: {
    path: "M10 0 12 5 15 3.5 14.5 8 20 7.5 17 11 18.5 13 11 14.5 10.5 20H9.5L9 14.5 1.5 13 3 11 0 7.5 5.5 8 5 3.5 8 5Z",
    colors: ["#e2622f", "#d8912f", "#c23a24"],
  },
} as const;

function Falling({ kind, count }: { kind: "petal" | "maple" | "snow"; count: number }) {
  return Array.from({ length: count }, (_, i) => {
    const size = kind === "snow" ? 2 + scatter(i, 1) * 4 : 8 + scatter(i, 1) * 6;
    const duration = (kind === "snow" ? 11 : 13) + scatter(i, 2) * 9;
    const style = {
      left: `${scatter(i, 3) * 108}%`,
      width: size,
      height: size,
      opacity: 0.55 + scatter(i, 4) * 0.4,
      animationDuration: `${duration}s`,
      // 開いた瞬間から、画面全体に散っているようにする
      animationDelay: `${-scatter(i, 5) * duration}s`,
      "--rest-top": `${scatter(i, 5) * 85}%`,
      "--turn": kind === "snow" ? "0deg" : `${scatter(i, 6) > 0.5 ? 400 : -400}deg`,
    } as CSSProperties;
    if (kind === "snow") {
      return <span key={i} className="scene-fall rounded-full bg-white" style={style} />;
    }
    const { path, colors } = LEAVES[kind];
    return (
      <svg key={i} viewBox="0 0 20 20" className="scene-fall" style={style}>
        <path d={path} fill={colors[i % colors.length]} />
      </svg>
    );
  });
}

function Twinkling({ kind }: { kind: "star" | "firefly" }) {
  const star = kind === "star";
  return Array.from({ length: star ? 34 : 14 }, (_, i) => {
    const size = star ? 1 + scatter(i, 11) * 1.6 : 4;
    return (
      <span
        key={i}
        className={star ? "scene-twinkle bg-white" : "scene-twinkle scene-firefly"}
        style={{
          left: `${scatter(i, 12) * 100}%`,
          top: star ? `${scatter(i, 13) * 55}%` : `${45 + scatter(i, 13) * 36}%`,
          width: size,
          height: size,
          animationDuration: `${3 + scatter(i, 14) * 4}s`,
          animationDelay: `${-scatter(i, 15) * 7}s`,
        }}
      />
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

/** 夏の入道雲 */
function SummerClouds({ time }: { time: TimeOfDay }) {
  const color = { morning: "#f6dcd2", day: "#ffffff", evening: "#e99a77", night: "#33446a" }[time];
  return (
    <svg
      viewBox="0 0 200 80"
      className="scene-drift absolute top-[33%] right-[-8%] h-[36%]"
      fill={color}
      opacity="0.85"
    >
      <path d="M6 80C2 62 20 54 32 58 32 40 52 34 64 42 68 20 98 14 110 32 126 22 146 32 146 48 166 42 184 54 182 66 194 68 198 74 196 80Z" />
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
      {time === "night" && <Twinkling kind="star" />}
      <SunOrMoon time={time} />
      {season === "summer" && time !== "night" && <SummerClouds time={time} />}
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
      {season === "spring" && <Falling kind="petal" count={18} />}
      {season === "summer" && time === "night" && <Twinkling kind="firefly" />}
      {season === "autumn" && <Falling kind="maple" count={13} />}
      {season === "winter" && <Falling kind="snow" count={32} />}
      {/* どの色の空でも、左に重ねる白い文字が読めるようにする */}
      <div className="absolute inset-0 bg-linear-to-r from-black/50 via-black/42 via-50% to-transparent to-80%" />
    </div>
  );
}
