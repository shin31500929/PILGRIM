"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { useEffect, useRef, useState } from "react";
import { TORII_PATH } from "@/components/icons";
import { buttonClass } from "@/components/ui";
import type { PREFECTURES } from "@/lib/format";
import { watchCurrentLocation } from "@/lib/current-location";
import { PREFECTURE_BOUNDS } from "@/lib/prefecture-bounds";

type Position = { lat: number; lng: number };

const JAPAN_VIEW = { center: [36.2, 137.8] as [number, number], zoom: 5 };
const PIN_HTML = `<svg viewBox="0 0 32 40" width="32" height="40" aria-hidden="true"><path d="M16 39S30 25.5 30 15a14 14 0 1 0-28 0c0 10.5 14 24 14 24Z" fill="#c0392b" stroke="#fff" stroke-width="2"/><path d="${TORII_PATH}" fill="#fff" fill-rule="evenodd" transform="translate(8 6.5) scale(.667)"/></svg>`;

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** 地図をタップして寺社の位置を選ぶ。緯度・経度は隠した入力欄でフォームと一緒に送る */
export function LocationPicker({
  initial,
  prefecture,
  error,
}: {
  initial: Position | null;
  /** 位置を選ぶ前に、この都道府県を表示する */
  prefecture: (typeof PREFECTURES)[number] | "";
  error?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const markerRef = useRef<Leaflet.Marker | null>(null);
  const stopLocationRef = useRef<(() => void) | null>(null);
  const [position, setPosition] = useState(initial);
  const [ready, setReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState("");

  // 地図の作成（1回だけ）
  useEffect(() => {
    let cancelled = false;
    let map: Leaflet.Map | null = null;
    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return;
      leafletRef.current = L;
      map = L.map(containerRef.current).setView(
        initial ? [initial.lat, initial.lng] : JAPAN_VIEW.center,
        initial ? 16 : JAPAN_VIEW.zoom,
      );
      L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png", {
        attribution:
          '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener noreferrer">地理院タイル</a>',
        maxZoom: 18,
      }).addTo(map);
      map.attributionControl.setPrefix(false);
      map.on("click", (e) => {
        // 日本地図を横に一周させたときも、経度を -180〜180 に収める
        const p = e.latlng.wrap();
        setPosition({ lat: round(p.lat), lng: round(p.lng) });
        setMessage("");
      });
      mapRef.current = map;
      setReady(true);
    });
    return () => {
      cancelled = true;
      stopLocationRef.current?.();
      map?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // 地図は最初の位置で1回だけ作る
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 選んだ位置にピンを立てる
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!ready || !map || !L) return;
    if (!position) {
      markerRef.current?.remove();
      markerRef.current = null;
    } else if (markerRef.current) {
      markerRef.current.setLatLng(position);
    } else {
      const marker = L.marker(position, {
        draggable: true,
        alt: "選んだ位置",
        icon: L.divIcon({
          className: "shrine-pin",
          html: PIN_HTML,
          iconSize: [32, 40],
          iconAnchor: [16, 39],
        }),
      }).addTo(map);
      marker.on("dragend", () => {
        const p = marker.getLatLng().wrap();
        setPosition({ lat: round(p.lat), lng: round(p.lng) });
      });
      markerRef.current = marker;
    }
  }, [position, ready]);

  // 位置を選ぶ前に都道府県を選んだら、その範囲を表示する
  useEffect(() => {
    if (ready && prefecture && !markerRef.current)
      mapRef.current?.fitBounds(PREFECTURE_BOUNDS[prefecture], { animate: false });
  }, [prefecture, ready]);

  /** 現在地を1回だけ取得してピンを立てる */
  function pickCurrentLocation() {
    stopLocationRef.current?.();
    let done = false;
    const finish = (text: string) => {
      done = true;
      stopLocationRef.current?.();
      stopLocationRef.current = null;
      setLocating(false);
      setMessage(text);
    };
    setLocating(true);
    setMessage("");
    const stop = watchCurrentLocation(
      ({ latitude, longitude }) => {
        if (done) return;
        finish("");
        const p = { lat: round(latitude), lng: round(longitude) };
        setPosition(p);
        mapRef.current?.setView(p, 17);
      },
      (text) => {
        if (!done) finish(text);
      },
    );
    if (!done) stopLocationRef.current = stop;
  }

  return (
    <div role="group" aria-labelledby="location-label" className="space-y-2">
      <div>
        <p id="location-label" className="text-sm font-medium text-stone-700">
          地図の位置
        </p>
        <p className="text-xs text-stone-500">
          地図をタップするとピンが立ちます。選ばなくても登録できますが、地図には表示されません。
        </p>
      </div>
      <input type="hidden" name="latitude" value={position?.lat ?? ""} />
      <input type="hidden" name="longitude" value={position?.lng ?? ""} />
      {/* isolate: 地図の部品（z-index 400〜1000）が下部のタブ列に重ならないようにする */}
      <div
        ref={containerRef}
        className="isolate h-72 w-full overflow-hidden rounded-lg border border-stone-300 bg-stone-100"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={pickCurrentLocation}
          disabled={locating}
          className={buttonClass("secondary")}
        >
          {locating ? "現在地を取得中…" : "現在地にピンを立てる"}
        </button>
        {position && (
          <button type="button" onClick={() => setPosition(null)} className={buttonClass("secondary")}>
            ピンを消す
          </button>
        )}
      </div>
      <p role="status" className="text-sm text-stone-600 empty:hidden">
        {message}
      </p>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
