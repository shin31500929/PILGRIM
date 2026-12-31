import { useId } from "react";
import { TORII_PATH } from "./icons";

const PALETTES = {
  /** ログイン画面: 霧の中の鳥居 */
  mist: { sky: ["#f8f5ef", "#ece6dc"], hills: ["#ddd8cf", "#cbc6bd", "#b3aea6"], torii: "#c0392b" },
  /** ホーム: 朝焼け */
  dawn: { sky: ["#23303d", "#c98a6a"], hills: ["#7d6a68", "#4a4a50", "#262a2e"], torii: "#d9513f" },
  /** 神社の詳細: 鎮守の森 */
  forest: {
    sky: ["#dfe6df", "#f4efe4"],
    hills: ["#aebfae", "#7c9580", "#4d6a55"],
    torii: "#c0392b",
  },
  /** 寺院の詳細: 夕暮れの山 */
  dusk: { sky: ["#dcd6e0", "#f5ebe0"], hills: ["#b9adbd", "#8b8096", "#5c546b"], torii: null },
} as const;

/** 山並みと鳥居の飾りの絵。寺社の写真は持っていないので、代わりに使う */
export function Scenery({
  palette,
  withTorii = true,
  className = "",
}: {
  palette: keyof typeof PALETTES;
  /** 縦長に切り抜く小さな絵では、鳥居が途中で切れるので消す */
  withTorii?: boolean;
  className?: string;
}) {
  const id = useId();
  const { sky, hills, torii } = PALETTES[palette];
  return (
    <svg
      viewBox="0 0 400 220"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
      className={`block ${className}`}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="1" stopColor={sky[1]} />
        </linearGradient>
      </defs>
      <rect width="400" height="220" fill={`url(#${id})`} />
      <circle cx="306" cy="62" r="22" fill="#fff" opacity="0.35" />
      <path d="M0 150 70 112l50 24 84-66 74 58 46-22 76 40v74H0Z" fill={hills[0]} />
      <path d="M0 172c50-26 88-30 134-12s84 6 128-10 92-10 138 8v62H0Z" fill={hills[1]} />
      {withTorii && torii && (
        <path d={TORII_PATH} fill={torii} transform="translate(268 122) scale(3.2)" />
      )}
      <path d="M0 200c60-14 130-16 200-8s140 6 200-6v34H0Z" fill={hills[2]} />
    </svg>
  );
}
