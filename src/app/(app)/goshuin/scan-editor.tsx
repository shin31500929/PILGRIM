"use client";

import { useEffect, useRef, useState } from "react";
import type { Point, Quad } from "@/lib/scan";
import {
  type ScanMode,
  type ScanSettings,
  type ScanSource,
  renderScanPreview,
} from "@/lib/scan-image";

const CORNER_LABELS = ["左上", "右上", "右下", "左下"];
const MODES: { value: ScanMode; label: string }[] = [
  { value: "scan", label: "スキャン風（紙を白く）" },
  { value: "crop", label: "切り抜きだけ（色はそのまま）" },
  { value: "none", label: "写真のまま" },
];
const LOUPE_SIZE = 112;
const LOUPE_ZOOM = 2.5;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 指で隠れる角を拡大して見せる */
function Loupe({
  source,
  point,
  className,
}: {
  source: ScanSource;
  point: Point;
  className: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const { small } = source;
    const span = LOUPE_SIZE / LOUPE_ZOOM;
    ctx.fillStyle = "#292524";
    ctx.fillRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);
    ctx.drawImage(
      small,
      point.x * small.width - span / 2,
      point.y * small.height - span / 2,
      span,
      span,
      0,
      0,
      LOUPE_SIZE,
      LOUPE_SIZE,
    );
    ctx.strokeStyle = "#d3381c";
    ctx.beginPath();
    ctx.moveTo(LOUPE_SIZE / 2, 0);
    ctx.lineTo(LOUPE_SIZE / 2, LOUPE_SIZE);
    ctx.moveTo(0, LOUPE_SIZE / 2);
    ctx.lineTo(LOUPE_SIZE, LOUPE_SIZE / 2);
    ctx.stroke();
  }, [source, point]);
  return (
    <canvas
      ref={ref}
      width={LOUPE_SIZE}
      height={LOUPE_SIZE}
      aria-hidden
      className={`pointer-events-none absolute rounded-full border-2 border-white shadow-lg ${className}`}
    />
  );
}

/** 紙の四隅を合わせ、仕上がりを確かめる */
export function ScanEditor({
  source,
  settings,
  onChange,
}: {
  source: ScanSource;
  settings: ScanSettings;
  onChange: (next: ScanSettings) => void;
}) {
  const photoRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const { mode, corners } = settings;
  const cropping = mode !== "none";
  // 縦長の写真は、スマホでも仕上がりと横に並べて1画面に収める。
  // 横長の写真は並べると小さすぎて角を動かせないので、狭い画面では横スクロールで切り替える
  const sideBySide = source.small.height >= source.small.width;
  const sliderRef = useRef<HTMLDivElement>(null);
  /** 横スクロールで仕上がりの側を見ているか */
  const [showingResult, setShowingResult] = useState(false);
  const sliding = cropping && !sideBySide;
  /** つかんだ位置と角のずれ。触っただけで角が動かないようにする */
  const grabOffset = useRef<Point>({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = photoRef.current;
    if (!canvas) return;
    canvas.width = source.small.width;
    canvas.height = source.small.height;
    canvas.getContext("2d")?.drawImage(source.small, 0, 0);
  }, [source, cropping]);

  // 動かしている間は間引いて、止まったら仕上がりを作り直す
  useEffect(() => {
    const timer = setTimeout(() => {
      const canvas = previewRef.current;
      if (!canvas) return;
      try {
        const result = renderScanPreview(source, settings);
        canvas.width = result.width;
        canvas.height = result.height;
        canvas.getContext("2d")?.drawImage(result, 0, 0);
        setPreviewError(null);
      } catch (err) {
        setPreviewError(err instanceof Error ? err.message : "仕上がりを表示できませんでした。");
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [source, settings]);

  function moveCorner(index: number, to: Point) {
    const next = corners.map((p, i) =>
      i === index ? { x: clamp01(to.x), y: clamp01(to.y) } : p,
    ) as Quad;
    onChange({ ...settings, corners: next });
  }

  function handlePointerMove(index: number, event: React.PointerEvent) {
    const rect = photoRef.current?.getBoundingClientRect();
    if (dragging !== index || !rect) return;
    moveCorner(index, {
      x: (event.clientX - rect.left) / rect.width + grabOffset.current.x,
      y: (event.clientY - rect.top) / rect.height + grabOffset.current.y,
    });
  }

  function handlePointerDown(index: number, event: React.PointerEvent<HTMLButtonElement>) {
    const rect = photoRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    grabOffset.current = {
      x: corners[index].x - (event.clientX - rect.left) / rect.width,
      y: corners[index].y - (event.clientY - rect.top) / rect.height,
    };
    setDragging(index);
  }

  function handleKeyDown(index: number, event: React.KeyboardEvent) {
    const step = event.shiftKey ? 0.02 : 0.003;
    const delta = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    moveCorner(index, { x: corners[index].x + delta.x, y: corners[index].y + delta.y });
  }

  function slideTo(result: boolean) {
    const slider = sliderRef.current;
    slider?.scrollTo({ left: result ? slider.scrollWidth : 0, behavior: "smooth" });
  }

  function turn(by: number) {
    onChange({ ...settings, turns: (settings.turns + by + 4) % 4 });
  }

  const smallButton =
    "rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-800 hover:bg-stone-50";

  return (
    <div className="space-y-4">
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-stone-800">
        <legend className="mb-1 font-medium text-stone-700">仕上げ</legend>
        {MODES.map((m) => (
          <label key={m.value} className="flex items-center gap-1.5">
            <input
              type="radio"
              name="scan_mode"
              value={m.value}
              checked={mode === m.value}
              onChange={() => onChange({ ...settings, mode: m.value })}
              className="accent-vermilion"
            />
            {m.label}
          </label>
        ))}
      </fieldset>

      {cropping && (
        <p className={`text-sm ${source.detected ? "text-stone-600" : "text-vermilion"}`}>
          {source.detected
            ? "ずれていたら、丸を動かして紙の四隅に合わせてください。"
            : "紙を自動で見つけられませんでした。丸を動かして紙の四隅に合わせてください。"}
        </p>
      )}

      {sliding && (
        <div className="flex rounded-lg border border-stone-200 bg-stone-100 p-1 sm:hidden">
          {[false, true].map((result) => (
            <button
              key={String(result)}
              type="button"
              aria-pressed={showingResult === result}
              onClick={() => slideTo(result)}
              className={`min-h-10 flex-1 rounded-md text-sm ${
                showingResult === result
                  ? "bg-white font-bold text-stone-900 shadow-sm"
                  : "text-stone-600"
              }`}
            >
              {result ? "仕上がり" : "写真"}
            </button>
          ))}
        </div>
      )}

      <div
        ref={sliderRef}
        onScroll={(ev) => {
          const { scrollLeft, scrollWidth, clientWidth } = ev.currentTarget;
          setShowingResult(scrollLeft > (scrollWidth - clientWidth) / 2);
        }}
        className={
          sliding
            ? // 写真の端にある丸が切れないよう、内側に余白を取る
              "-mx-3 flex snap-x snap-mandatory scroll-px-3 items-start gap-4 overflow-x-auto px-3 py-3 *:first:w-[90%] *:first:snap-start *:last:w-fit *:last:snap-end *:shrink-0 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:p-0 sm:*:first:w-auto sm:*:last:w-auto"
            : cropping
              ? "grid grid-cols-2 items-start gap-3 sm:gap-6"
              : ""
        }
      >
        {cropping && (
          <div className="min-w-0 space-y-2">
            <p className={`text-sm text-stone-600 ${sliding ? "hidden sm:block" : ""}`}>写真</p>
            <div className="relative mx-auto w-fit select-none">
              <canvas
                ref={photoRef}
                role="img"
                aria-label="選んだ写真"
                className="block max-h-[60vh] max-w-full rounded-md"
              />
              <svg
                viewBox="0 0 1 1"
                preserveAspectRatio="none"
                aria-hidden
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                <path
                  d={`M0 0H1V1H0Z M${corners.map((p) => `${p.x} ${p.y}`).join("L")}Z`}
                  fillRule="evenodd"
                  className="fill-black/45"
                />
                <polygon
                  points={corners.map((p) => `${p.x},${p.y}`).join(" ")}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={2}
                  className="fill-none stroke-vermilion"
                />
              </svg>
              {corners.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${CORNER_LABELS[i]}の角（矢印キーでも動かせます）`}
                  style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                  onPointerDown={(ev) => handlePointerDown(i, ev)}
                  onPointerMove={(ev) => handlePointerMove(i, ev)}
                  onPointerUp={() => setDragging(null)}
                  onPointerCancel={() => setDragging(null)}
                  onKeyDown={(ev) => handleKeyDown(i, ev)}
                  className="group absolute flex size-11 -translate-x-1/2 -translate-y-1/2 cursor-move touch-none items-center justify-center rounded-full focus:outline-none"
                >
                  <span className="size-5 rounded-full border-2 border-vermilion bg-white/70 shadow group-focus-visible:ring-4 group-focus-visible:ring-vermilion/50" />
                </button>
              ))}
              {dragging !== null && !sideBySide && (
                <Loupe
                  source={source}
                  point={corners[dragging]}
                  // 動かしている角と反対側に出す
                  className={`top-2 ${corners[dragging].x < 0.5 ? "right-2" : "left-2"}`}
                />
              )}
            </div>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => onChange({ ...settings, corners: source.initialCorners })}
                className={smallButton}
              >
                四隅を戻す
              </button>
            </div>
          </div>
        )}

        <div className="relative min-w-0 space-y-2">
          <p className={`text-sm text-stone-600 ${sliding ? "hidden sm:block" : ""}`}>仕上がり</p>
          {/* 横に並べた写真は小さいので、角の拡大は写真を隠さないよう仕上がりの上に出す */}
          {dragging !== null && sideBySide && (
            <Loupe
              source={source}
              point={corners[dragging]}
              className="top-9 left-1/2 -translate-x-1/2"
            />
          )}
          {previewError && (
            <p role="alert" className="text-sm text-red-700">
              {previewError}
            </p>
          )}
          <canvas
            ref={previewRef}
            role="img"
            aria-label="仕上がりのプレビュー"
            className={`mx-auto block rounded-md border border-stone-200 shadow-sm ${
              sliding
                ? "max-h-60 max-w-[72vw] sm:max-h-[45vh] sm:max-w-full"
                : "max-h-[45vh] max-w-full"
            } ${previewError ? "hidden" : ""}`}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              aria-label="左に90°回す"
              onClick={() => turn(-1)}
              className={smallButton}
            >
              ↺ 左へ
            </button>
            <button
              type="button"
              aria-label="右に90°回す"
              onClick={() => turn(1)}
              className={smallButton}
            >
              ↻ 右へ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
