"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { useEffect, useRef, useState } from "react";
import { BOOKMARK_PATH, LineIcon, TEMPLE_PATH, TORII_PATH } from "@/components/icons";
import { ShrineRow } from "@/components/shrine-row";
import { WishButton } from "@/components/wish-button";
import {
  type CurrentLocation,
  isLocationGranted,
  watchCurrentLocation,
} from "@/lib/current-location";
import type { MapShrines, ShrineKind } from "@/lib/database.types";
import {
  SHRINE_FAITH_OPTIONS,
  type ShrineFaith,
  TEMPLE_FAITH_OPTIONS,
  type TempleFaith,
  faithLabels,
  isShrineFaith,
  isTempleFaith,
} from "@/lib/faith";
import { PREFECTURES } from "@/lib/format";
import { PREFECTURE_BOUNDS } from "@/lib/prefecture-bounds";

type MapShrine = MapShrines["shrines"][number];
type ShrineList = { id: string; name: string };
type Prefecture = (typeof PREFECTURES)[number];
type VisitFilter = "all" | "visited" | "unvisited" | "wished" | `list:${string}`;
type Filters = {
  kinds: Record<"shrine" | "temple", boolean>;
  visit: VisitFilter;
  /** 空文字は全国 */
  prefecture: Prefecture | "";
  /** 神社の系統。空文字はすべて */
  shrineFaith: ShrineFaith | "";
  /** 寺院の宗派。空文字はすべて */
  templeFaith: TempleFaith | "";
};

/**
 * これより拡大したら全寺社を表示する（それ以下は参拝した寺社と「行きたい」寺社だけ）。
 * 都道府県を選んでいるときは件数が限られるので、拡大しなくても表示する
 */
const MIN_ZOOM_FOR_ALL = 12;
/** 「現在地へ」を押したときは、少なくともここまで拡大する */
const CURRENT_LOCATION_ZOOM = 14;
const CURRENT_LOCATION_COLOR = "#1a73e8";
const JAPAN_VIEW = { center: [36.2, 137.8] as [number, number], zoom: 5 };
const VIEW_STORAGE_KEY = "shrine-map-view";
const FILTERS_STORAGE_KEY = "shrine-map-filters";
const DEFAULT_FILTERS: Filters = {
  kinds: { shrine: true, temple: true },
  visit: "all",
  prefecture: "",
  shrineFaith: "",
  templeFaith: "",
};

const KIND_COLORS: Record<ShrineKind, string> = {
  shrine: "#c0392b",
  temple: "#5b4a8a",
  other: "#57534e",
};
/** まだ参拝していない「行きたい」やリストの寺社のピン（globals.css の --color-wish と同じ色） */
const WISH_COLOR = "#a8660a";
const KIND_LABELS: Record<ShrineKind, string> = { shrine: "神社", temple: "寺院", other: "その他" };

const TILE_ATTRIBUTION =
  '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener noreferrer">地理院タイル</a>';
const DATA_ATTRIBUTION =
  '寺社: <a href="https://www.houjin-bangou.nta.go.jp/" target="_blank" rel="noopener noreferrer">国税庁法人番号公表サイト</a>・<a href="https://nlftp.mlit.go.jp/isj/" target="_blank" rel="noopener noreferrer">国土交通省位置参照情報</a>を加工';
const OSM_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>';

function loadSavedView() {
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_STORAGE_KEY) ?? "null");
    if (
      saved &&
      Number.isFinite(saved.lat) &&
      Number.isFinite(saved.lng) &&
      Number.isFinite(saved.zoom)
    ) {
      return { center: [saved.lat, saved.lng] as [number, number], zoom: saved.zoom as number };
    }
  } catch {
    // 保存された表示位置が壊れていたら日本全体を表示する
  }
  return JAPAN_VIEW;
}

/** 寺社ページから地図に戻ったときのために、タブを閉じるまでフィルターを覚えておく */
function loadSavedFilters(lists: ShrineList[]): Filters {
  try {
    const saved = JSON.parse(sessionStorage.getItem(FILTERS_STORAGE_KEY) ?? "null");
    if (saved) {
      return {
        kinds: { shrine: saved.kinds?.shrine !== false, temple: saved.kinds?.temple !== false },
        visit:
          ["visited", "unvisited", "wished"].includes(saved.visit) ||
          lists.some((l) => saved.visit === `list:${l.id}`)
            ? saved.visit
            : "all",
        prefecture: PREFECTURES.includes(saved.prefecture) ? saved.prefecture : "",
        shrineFaith: isShrineFaith(saved.shrineFaith) ? saved.shrineFaith : "",
        templeFaith: isTempleFaith(saved.templeFaith) ? saved.templeFaith : "",
      };
    }
  } catch {
    // 保存されたフィルターが壊れていたら使わない
  }
  return DEFAULT_FILTERS;
}

/** 自分に関わる寺社のピン。参拝済みは種別の色、未参拝の「行きたい」やリストの寺社は黄土色で、「行きたい」にはしおりを付ける */
function pinHtml({ kind, wished, visited, has_goshuin }: MapShrine) {
  const symbol = kind === "temple" ? TEMPLE_PATH : TORII_PATH;
  const color = visited || has_goshuin ? KIND_COLORS[kind] : WISH_COLOR;
  const badge = wished
    ? `<circle cx="25" cy="7" r="6.5" fill="#fff" stroke="${WISH_COLOR}"/><path d="${BOOKMARK_PATH}" fill="${WISH_COLOR}" transform="translate(20.2 2.2) scale(.4)"/>`
    : "";
  return `<svg viewBox="0 0 32 40" width="32" height="40" aria-hidden="true"><path d="M16 39S30 25.5 30 15a14 14 0 1 0-28 0c0 10.5 14 24 14 24Z" fill="${color}" stroke="#fff" stroke-width="2"/><path d="${symbol}" fill="#fff" fill-rule="evenodd" transform="translate(8 6.5) scale(.667)"/>${badge}</svg>`;
}

function selectedDetail(s: MapShrine) {
  return [
    KIND_LABELS[s.kind],
    ...faithLabels(s.kind, s.faiths),
    s.visited ? "参拝済み" : "未参拝",
    s.has_goshuin && "御朱印あり",
    s.wished && "行きたい",
    (s.location_precision === "town" || s.location_precision === "city") && "位置はおおよそ",
  ]
    .filter(Boolean)
    .join("・");
}

type MapContext = {
  map: Leaflet.Map | null;
  L: typeof Leaflet | null;
  layer: Leaflet.LayerGroup | null;
  filters: Filters;
  /** 古い読み込み結果で上書きしないための通し番号 */
  requestId: { current: number };
  setStatus: (status: string) => void;
  onSelect: (shrine: MapShrine) => void;
};

/** 表示範囲の寺社を読み込んでピンを描く */
async function loadShrines({
  map,
  L,
  layer,
  filters,
  requestId: counter,
  setStatus,
  onSelect,
}: MapContext) {
  if (!map || !L || !layer) return;

  const { kinds, visit, prefecture, shrineFaith, templeFaith } = filters;
  const showsUnvisited = prefecture !== "" || map.getZoom() >= MIN_ZOOM_FOR_ALL;
  if (!kinds.shrine && !kinds.temple) {
    counter.current++; // 読み込み中の結果は使わない
    layer.clearLayers();
    setStatus("神社・寺院のどちらかを選んでください。");
    return;
  }
  if (visit === "unvisited" && !showsUnvisited) {
    counter.current++;
    layer.clearLayers();
    setStatus("未参拝の寺社は、地図を拡大するか都道府県を選ぶと表示されます。");
    return;
  }

  const b = map.getBounds();
  const params = new URLSearchParams({
    s: String(b.getSouth()),
    w: String(b.getWest()),
    n: String(b.getNorth()),
    e: String(b.getEast()),
  });
  // 両方選んでいるときは、種別が「その他」の寺社も含めてすべて表示する
  if (!kinds.shrine || !kinds.temple) params.set("kinds", kinds.shrine ? "shrine" : "temple");
  if (prefecture) params.set("pref", prefecture);
  if (kinds.shrine && shrineFaith) params.set("sf", shrineFaith);
  if (kinds.temple && templeFaith) params.set("tf", templeFaith);
  if (visit === "unvisited") params.set("recorded", "0");
  else if (visit === "visited") params.set("recorded", "1");
  else if (visit === "wished") params.set("wished", "1");
  else if (visit !== "all") params.set("list", visit.slice("list:".length));
  else if (!showsUnvisited) params.set("mine", "1");
  const requestId = ++counter.current;
  setStatus("読み込み中…");
  let json: MapShrines;
  try {
    const res = await fetch(`/api/shrines/in-bounds?${params}`);
    if (!res.ok) throw new Error(String(res.status));
    json = await res.json();
  } catch {
    if (requestId === counter.current)
      setStatus("寺社を読み込めませんでした。地図を動かすと再読み込みします。");
    return;
  }
  if (requestId !== counter.current) return; // 新しい読み込みが始まっている

  const { shrines, total } = json;
  const canHover = window.matchMedia("(hover: hover)").matches;
  layer.clearLayers();
  for (const s of shrines) {
    const mine = s.visited || s.has_goshuin || s.wished || visit.startsWith("list:");
    const position: [number, number] = [s.latitude, s.longitude];
    const marker = mine
      ? L.marker(position, {
          icon: L.divIcon({
            className: "shrine-pin",
            html: pinHtml(s),
            iconSize: [32, 40],
            iconAnchor: [16, 39],
          }),
          alt: s.name,
        })
      : L.circleMarker(position, {
          radius: 6,
          color: KIND_COLORS[s.kind],
          weight: 2,
          fillColor: KIND_COLORS[s.kind],
          fillOpacity: 0.35,
          // 丸は click が地図にも伝わり、地図の click で選択が消えてしまうので止める（ピンは最初から伝わらない）
          bubblingMouseEvents: false,
        });
    // iOS は、タップで吹き出しなどの表示が変わるとホバーとみなして click を送らず、カードが開かなくなる。
    // そのため、名前の吹き出しはマウスなどでホバーできる端末だけに付ける
    if (canHover) {
      marker.bindTooltip(s.name, { direction: "top", offset: [0, mine ? -38 : -6] });
    }
    marker.on("click", () => onSelect(s)).addTo(layer);
  }

  const usesOsm = shrines.some((s) => s.from_osm);
  if (usesOsm) map.attributionControl.addAttribution(OSM_ATTRIBUTION);
  else map.attributionControl.removeAttribution(OSM_ATTRIBUTION);

  setStatus(
    visit === "all" && !showsUnvisited
      ? `参拝した寺社と「行きたい」寺社 ${total.toLocaleString()} 件を表示中。地図を拡大するか都道府県を選ぶと、ほかの寺社も表示されます。`
      : "",
  );
}

/** 現在地の青い点と、誤差の範囲を示す円 */
function createLocationMarker(L: typeof Leaflet, map: Leaflet.Map, position: [number, number]) {
  const circle = L.circle(position, {
    radius: 0,
    interactive: false,
    color: CURRENT_LOCATION_COLOR,
    weight: 1,
    opacity: 0.4,
    fillOpacity: 0.12,
  })
    .addTo(map)
    .bringToBack();
  const dot = L.marker(position, {
    icon: L.divIcon({ className: "current-location", iconSize: [20, 20] }),
    interactive: false,
    keyboard: false,
    alt: "現在地",
    zIndexOffset: 1000,
  }).addTo(map);
  return { circle, dot };
}

/** 系統・宗派の選択欄。その種類を表示していないときは選べない */
function FaithSelect<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T | "";
  options: [T, string][];
  disabled: boolean;
  onChange: (value: T | "") => void;
}) {
  return (
    <label className={`flex items-center gap-2 ${disabled ? "opacity-50" : ""}`}>
      <span className="text-stone-600">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as T | "")}
        className="max-w-56 rounded-md border border-stone-300 bg-white px-2 py-1"
      >
        <option value="">すべて</option>
        {options.map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** focus を渡すとその地点を拡大して表示する（寺社ページの「地図で見る」から） */
export function ShrineMap({
  focus,
  preset,
  lists,
}: {
  focus: { lat: number; lng: number } | null;
  /** 指定があれば、前回のしぼり込みの代わりに使う */
  preset: Filters | null;
  /** 自分で作ったリスト（しぼり込みの選択肢） */
  lists: ShrineList[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const layerRef = useRef<Leaflet.LayerGroup | null>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const requestRef = useRef(0);

  const locationRef = useRef<CurrentLocation | null>(null);
  const locationMarkerRef = useRef<ReturnType<typeof createLocationMarker> | null>(null);
  const stopLocationRef = useRef<(() => void) | null>(null);
  /** 次に現在地が分かったときに、地図をそこへ動かすか */
  const centerOnLocationRef = useRef(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [status, setStatus] = useState("読み込み中…");
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const [selected, setSelected] = useState<MapShrine | null>(null);
  const filtersRef = useRef(filters);

  function reload() {
    return loadShrines({
      map: mapRef.current,
      L: leafletRef.current,
      layer: layerRef.current,
      filters: filtersRef.current,
      requestId: requestRef,
      setStatus,
      onSelect: setSelected,
    });
  }

  /** 地図の移動とフィルターの変更が続いたときは、最後に1回だけ読み込む */
  function scheduleReload() {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(reload, 250);
  }

  function changeFilters(change: Partial<Filters>) {
    const next = { ...filters, ...change };
    setFilters(next);
    setSelected(null);
    filtersRef.current = next;
    sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(next));
    if (change.prefecture) {
      mapRef.current?.fitBounds(PREFECTURE_BOUNDS[change.prefecture], { animate: false });
    }
    scheduleReload();
  }

  function moveToLocation({ latitude, longitude }: CurrentLocation) {
    const map = mapRef.current;
    map?.setView([latitude, longitude], Math.max(map.getZoom(), CURRENT_LOCATION_ZOOM));
  }

  function drawLocation(location: CurrentLocation) {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;
    const position: [number, number] = [location.latitude, location.longitude];
    locationMarkerRef.current ??= createLocationMarker(L, map, position);
    locationMarkerRef.current.circle.setLatLng(position).setRadius(location.accuracy);
    locationMarkerRef.current.dot.setLatLng(position);
  }

  /** 現在地の表示を始める。地図を開いている間は、移動に合わせて点も動く */
  function startLocation() {
    if (stopLocationRef.current) return;
    let failed = false;
    const stop = watchCurrentLocation(
      (location) => {
        locationRef.current = location;
        setLocating(false);
        setLocationError("");
        drawLocation(location);
        if (centerOnLocationRef.current) {
          centerOnLocationRef.current = false;
          moveToLocation(location);
        }
      },
      (message) => {
        // 一度表示できたあとの一時的な失敗では、最後の位置を残す
        if (locationRef.current) return;
        failed = true;
        stopLocationRef.current?.();
        stopLocationRef.current = null;
        setLocating(false);
        // 地図を開いただけのときは、頼まれていないので失敗を知らせない
        if (centerOnLocationRef.current) setLocationError(message);
        centerOnLocationRef.current = false;
      },
    );
    if (!failed) stopLocationRef.current = stop;
  }

  // 地図の作成（1回だけ）
  useEffect(() => {
    let cancelled = false;
    let map: Leaflet.Map | null = null;

    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return;
      leafletRef.current = L;
      const view = focus
        ? { center: [focus.lat, focus.lng] as [number, number], zoom: 16 }
        : loadSavedView();
      map = L.map(containerRef.current, { preferCanvas: true, zoomControl: true }).setView(
        view.center,
        view.zoom,
      );
      L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png", {
        attribution: TILE_ATTRIBUTION,
        maxZoom: 18,
      }).addTo(map);
      map.attributionControl.setPrefix(false);
      map.attributionControl.addAttribution(DATA_ATTRIBUTION);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;

      map.on("click", () => {
        setSelected(null);
        setLocationError("");
      });
      map.on("moveend", () => {
        const c = map!.getCenter();
        localStorage.setItem(
          VIEW_STORAGE_KEY,
          JSON.stringify({ lat: c.lat, lng: c.lng, zoom: map!.getZoom() }),
        );
        scheduleReload();
      });
      // 寺社ページから場所を見に来たときは、その寺社が隠れないようにフィルターを使わない
      if (!focus) {
        const saved = preset ?? loadSavedFilters(lists);
        if (preset) {
          sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(saved));
          if (preset.prefecture)
            map.fitBounds(PREFECTURE_BOUNDS[preset.prefecture], { animate: false });
          // リストの「地図で見る」から来たときは、前回の表示位置に関係なく全体を見せる
          else if (preset.visit !== "all")
            map.setView(JAPAN_VIEW.center, JAPAN_VIEW.zoom, { animate: false });
        }
        filtersRef.current = saved;
        setFilters(saved);
      }
      reload();
      // 位置情報が許可済みなら、ボタンを押さなくても現在地の点を出す（地図は動かさない）
      isLocationGranted().then((granted) => {
        if (granted && !cancelled) startLocation();
      });
    });

    return () => {
      cancelled = true;
      clearTimeout(timerRef.current);
      stopLocationRef.current?.();
      stopLocationRef.current = null;
      locationRef.current = null;
      locationMarkerRef.current = null;
      map?.remove();
      mapRef.current = null;
    };
    // 地図は最初の表示位置で1回だけ作る
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function showCurrentLocation() {
    setLocationError("");
    if (locationRef.current) {
      moveToLocation(locationRef.current);
      return;
    }
    centerOnLocationRef.current = true;
    setLocating(true);
    startLocation();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <fieldset className="flex items-center gap-3">
          <legend className="sr-only">種類</legend>
          {(["shrine", "temple"] as const).map((k) => (
            <label key={k} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={filters.kinds[k]}
                onChange={(e) =>
                  changeFilters({ kinds: { ...filters.kinds, [k]: e.target.checked } })
                }
                className="accent-vermilion"
              />
              <span
                aria-hidden
                className="inline-block size-3 rounded-full"
                style={{ backgroundColor: KIND_COLORS[k] }}
              />
              {KIND_LABELS[k]}
            </label>
          ))}
        </fieldset>
        <label className="flex items-center gap-2">
          <span className="text-stone-600">参拝</span>
          <select
            value={filters.visit}
            onChange={(e) => changeFilters({ visit: e.target.value as VisitFilter })}
            className="max-w-56 rounded-md border border-stone-300 bg-white px-2 py-1"
          >
            <option value="all">すべて</option>
            <option value="visited">参拝済み・御朱印あり</option>
            <option value="unvisited">未参拝</option>
            <option value="wished">行きたい</option>
            {lists.length > 0 && (
              <optgroup label="自分のリスト">
                {lists.map((l) => (
                  <option key={l.id} value={`list:${l.id}`}>
                    {l.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-stone-600">都道府県</span>
          <select
            value={filters.prefecture}
            onChange={(e) => changeFilters({ prefecture: e.target.value as Prefecture | "" })}
            className="rounded-md border border-stone-300 bg-white px-2 py-1"
          >
            <option value="">全国</option>
            {PREFECTURES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <FaithSelect
          label="神社の系統"
          value={filters.shrineFaith}
          options={SHRINE_FAITH_OPTIONS}
          disabled={!filters.kinds.shrine}
          onChange={(shrineFaith) => changeFilters({ shrineFaith })}
        />
        <FaithSelect
          label="寺院の宗派"
          value={filters.templeFaith}
          options={TEMPLE_FAITH_OPTIONS}
          disabled={!filters.kinds.temple}
          onChange={(templeFaith) => changeFilters({ templeFaith })}
        />
      </div>
      {/* isolate: 地図の部品（z-index 400〜1000）が下部のタブ列に重ならないようにする */}
      <div className="relative isolate -mx-4 sm:mx-0">
        <div
          ref={containerRef}
          className="h-[62vh] min-h-[360px] w-full overflow-hidden bg-stone-100 sm:rounded-xl"
        />
        <div className="pointer-events-none absolute inset-x-3 bottom-10 z-[1000] space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={showCurrentLocation}
              disabled={locating}
              aria-label={locating ? "現在地を取得中" : "現在地へ"}
              title="現在地へ"
              className="pointer-events-auto flex size-12 items-center justify-center rounded-full bg-white text-stone-900 shadow-lg hover:text-vermilion disabled:opacity-60"
            >
              <LineIcon className={`size-6 ${locating ? "animate-pulse" : ""}`}>
                <circle cx="12" cy="12" r="6.5" />
                <circle cx="12" cy="12" r="1.5" />
                <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
              </LineIcon>
            </button>
          </div>
          <div aria-live="polite" className="w-full space-y-3 sm:ml-auto sm:max-w-sm">
            {locationError && (
              <p className="pointer-events-auto rounded-xl bg-white px-4 py-3 text-sm shadow-lg">
                {locationError}
              </p>
            )}
            {selected && (
              <div className="pointer-events-auto flex items-center rounded-xl bg-white pr-2 shadow-lg">
                <div className="min-w-0 flex-1 overflow-hidden rounded-l-xl">
                  <ShrineRow
                    href={`/shrines/${selected.id}`}
                    shrine={{ ...selected, prefecture: null }}
                    detail={selectedDetail(selected)}
                  />
                </div>
                <WishButton
                  key={selected.id}
                  shrineId={selected.id}
                  shrineName={selected.name}
                  initialWished={selected.wished}
                  compact
                  onSaved={(wished) => {
                    setSelected((s) => (s?.id === selected.id ? { ...s, wished } : s));
                    scheduleReload();
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-start gap-1">
        {/* 見た目は小さく、押せる範囲は広くする */}
        <button
          type="button"
          onClick={() => setShowHelp((shown) => !shown)}
          aria-expanded={showHelp}
          aria-controls="map-help"
          aria-label="地図の説明"
          title="地図の説明"
          className="-m-3 shrink-0 p-3 text-stone-500 hover:text-vermilion"
        >
          <LineIcon className="size-5">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5.5M12 7.5v.01" />
          </LineIcon>
        </button>
        <div className="space-y-2 pl-1">
          <p id="map-help" hidden={!showHelp} className="text-xs leading-5 text-stone-500">
            赤と紫のピンは参拝済み・御朱印ありの寺社、黄土色のピンはまだ参拝していない「行きたい」やリストの寺社です。「行きたい」の寺社にはしおりが付きます。法人番号データの所在地から位置を割り出しているため、ずれていることがあります。神社の系統は名称から、寺院の宗派は OpenStreetMap の情報や主な本山の一覧から付けています。宗派が分からない寺院は「宗派の情報がない寺院」に入ります。
          </p>
          <p className="text-sm text-stone-600" aria-live="polite">
            {status}
          </p>
        </div>
      </div>
    </div>
  );
}
