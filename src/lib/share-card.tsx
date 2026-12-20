// Het deelkaartje (PNG) van een gedeelde activiteit, voor linkpreviews en om te downloaden.
// Alleen server-side (next/og). Tekent kaart (share-map.ts), route en hoogteprofiel als SVG.
// Twee thema's: donker (kaart over het hele kaartje) en licht (kaart boven/links, wit vlak met cijfers).
import { ImageResponse } from "next/og";
import { APP_NAME } from "@/config";
import { BRAND, INK } from "./brand";
import { buildSummary } from "./activity-view";
import { SPORT_LABEL, distanceUnit, distanceValue, durationShort, elevation, pace, speed, usesPace } from "./format";
import { elevationPath, fitView, projectedPath, type Box } from "./share";
import { MAP_LAYER_KEYS, MAP_PALETTES, loadMapTiles, type CardTheme, type MapLayerKey, type MapTile } from "./share-map";
import { sharedAsDetail, type SharedActivity } from "./share-api";
import type { CARD_FORMATS } from "./share-card-formats";

type Format = (typeof CARD_FORMATS)[number];

const ACCENT = BRAND[400];

/** Kleuren per thema. Op geel altijd donkere tekst. */
const THEMES = {
  donker: {
    text: "white",
    muted: "#a1a1aa",
    accent: BRAND[300],
    bg: "radial-gradient(circle at 30% 20%, #4a3a06 0%, #18181b 55%, #09090b 100%)",
    panel: "#0b0b0d",
    elevFill: "#ffffff",
  },
  licht: {
    text: INK,
    muted: "#71717a",
    accent: BRAND[700],
    bg: "#ffffff",
    panel: "#ffffff",
    elevFill: INK,
  },
} as const;
type Theme = (typeof THEMES)[CardTheme];

// Inter (vet) via Google Fonts; lukt dat niet, dan valt next/og terug op het standaardlettertype.
let fontsPromise: Promise<{ name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: "normal" }[]> | null = null;
function loadFonts() {
  fontsPromise ??= Promise.all(
    ([400, 700, 800] as const).map(async (weight) => {
      const css = await fetch(`https://fonts.googleapis.com/css2?family=Inter:wght@${weight}&display=swap`).then((r) => r.text());
      const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
      if (!url) throw new Error("geen lettertype");
      const data = await fetch(url).then((r) => r.arrayBuffer());
      return { name: "Inter", data, weight, style: "normal" as const };
    }),
  ).catch(() => {
    fontsPromise = null;
    return [];
  });
  return fontsPromise;
}

interface Stat {
  label: string;
  value: string;
  unit?: string;
}

/** De cijfers op het kaartje: afstand, tijd, snelheid/tempo, hoogtemeters (of hartslag). */
export function cardStats(s: SharedActivity): Stat[] {
  const a = s.activity;
  const units = s.units;
  const sum = buildSummary(sharedAsDetail(s), s.streams, { maxHr: null, zoneBounds: null });
  const out: Stat[] = [];
  if ((a.distance_m ?? 0) > 0) out.push({ label: "Afstand", value: distanceValue(a.distance_m!, units, 1), unit: distanceUnit(units) });
  const t = sum.movingTime ?? a.elapsed_time_s;
  if (t) out.push({ label: "Tijd", value: durationShort(t) });
  if (s.fields.includes("speed") && sum.avgSpeed && (a.distance_m ?? 0) > 0) {
    const isPace = usesPace(a.sport);
    const [num, ...unit] = (isPace ? pace(sum.avgSpeed, units) : speed(sum.avgSpeed, units)).split(" ");
    out.push({ label: isPace ? "Tempo" : "Snelheid", value: num, unit: unit.join(" ") });
  }
  if (sum.gain != null && sum.gain > 0) {
    const [num, unit] = elevation(sum.gain, units).split(" ");
    out.push({ label: "Stijging", value: num, unit });
  } else if (sum.avgHr) out.push({ label: "Hartslag", value: String(sum.avgHr), unit: "bpm" });
  return out.slice(0, 4);
}

function cardDate(s: SharedActivity) {
  return new Date(s.activity.start_time).toLocaleDateString("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Amsterdam",
  });
}

function LogoMark({ size, color = "white" }: { size: number; color?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.35 }}>
      <div
        style={{
          display: "flex",
          width: size,
          height: size,
          borderRadius: size * 0.3,
          background: `linear-gradient(135deg, ${BRAND[300]}, ${BRAND[500]})`,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth={2.5} strokeLinecap="round">
          <circle cx="12" cy="12" r="8" strokeOpacity={0.45} />
          <path d="M6.5 15.5c2-1 2.5-5 5.5-5s3 3 5.5 2" />
        </svg>
      </div>
      <div style={{ display: "flex", fontSize: size * 0.62, fontWeight: 800, color, letterSpacing: -0.5 }}>{APP_NAME}</div>
    </div>
  );
}

/** Kaart + route als één SVG van w × h. Zonder kaarttegels alleen de route (met gloed). */
function MapAndRoute({ w, h, tiles, route, theme, stroke }: { w: number; h: number; tiles: MapTile[] | null; route: string | null; theme: CardTheme; stroke: number }) {
  const p = MAP_PALETTES[theme];
  const look: Record<MapLayerKey, { fill?: string; stroke?: string; width?: number }> = {
    green: { fill: p.green },
    water: { fill: p.water },
    waterway: { stroke: p.water, width: 1.5 },
    minor: { stroke: p.minor, width: 1.2 },
    major: { stroke: p.major, width: 2.2 },
  };
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none">
      {tiles && (
        <defs>
          {tiles.map((t, i) => (
            <clipPath key={i} id={`t${i}`}>
              <rect x={t.clip.x} y={t.clip.y} width={t.clip.w} height={t.clip.h} />
            </clipPath>
          ))}
        </defs>
      )}
      {tiles && <rect x={0} y={0} width={w} height={h} fill={p.bg} />}
      {tiles &&
        MAP_LAYER_KEYS.flatMap((k) =>
          tiles.map((t, i) =>
            t.paths[k] ? (
              <path
                key={`${k}${i}`}
                d={t.paths[k]}
                clipPath={`url(#t${i})`}
                fill={look[k].fill ?? "none"}
                fillRule="evenodd"
                stroke={look[k].stroke}
                strokeWidth={look[k].width}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null,
          ),
        )}
      {route && theme === "donker" && (
        <path d={route} stroke={ACCENT} strokeOpacity={tiles ? 0.18 : 0.25} strokeWidth={stroke * 3} strokeLinecap="round" strokeLinejoin="round" />
      )}
      {route && theme === "licht" && <path d={route} stroke={INK} strokeWidth={stroke + 5} strokeLinecap="round" strokeLinejoin="round" />}
      {route && <path d={route} stroke={ACCENT} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

function StatRow({ stats, size, t }: { stats: Stat[]; size: number; t: Theme }) {
  return (
    <div style={{ display: "flex", width: "100%", gap: size * 0.6 }}>
      {stats.map((st) => (
        <div key={st.label} style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", fontSize: size * 0.32, color: t.muted, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.5 }}>
            {st.label}
          </div>
          <div style={{ display: "flex", alignItems: "baseline", marginTop: size * 0.08 }}>
            <span style={{ fontSize: size, fontWeight: 800, color: t.text, letterSpacing: -1, whiteSpace: "nowrap" }}>{st.value}</span>
            {st.unit && <span style={{ fontSize: size * 0.42, fontWeight: 700, color: t.muted, marginLeft: size * 0.12, whiteSpace: "nowrap" }}>{st.unit}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Indeling per thema en formaat: waar de kaart ligt (`map`), waarbinnen de route past (`route`, binnen de kaart)
 * en hoe hoog het onderste vlak met cijfers is (`bottom`, staand/vierkant).
 */
export function cardLayout(theme: CardTheme, key: Format["key"], W: number, H: number): { map: Box; route: Box; bottom: number } {
  if (key === "liggend") {
    const map = theme === "donker" ? { x: 0, y: 0, w: W, h: H } : { x: 0, y: 0, w: 560, h: H };
    return { map, route: { x: 48, y: 48, w: 560 - 96, h: H - 96 }, bottom: 0 };
  }
  const tall = key === "staand";
  const top = tall ? 600 : 330;
  const bottom = theme === "licht" ? (tall ? 400 : 340) : tall ? 470 : 300;
  if (theme === "donker") return { map: { x: 0, y: 0, w: W, h: H }, route: { x: 90, y: top, w: W - 180, h: H - top - bottom - 20 }, bottom };
  return { map: { x: 0, y: 0, w: W, h: H - bottom }, route: { x: 90, y: top, w: W - 180, h: H - top - bottom - 40 }, bottom };
}

/**
 * Rendert het kaartje als PNG-respons. `s` = null geeft een neutraal Rondje-kaartje (link ingetrokken).
 * `theme`: donker (standaard, ook voor linkpreviews) of licht.
 */
export async function renderShareCard(s: SharedActivity | null, f: Format, headers: Record<string, string> = {}, theme: CardTheme = "donker") {
  const { width: W, height: H } = f;
  const landscape = f.key === "liggend";
  const t = THEMES[theme];
  const pad = landscape ? 56 : 72;

  if (!s) {
    const fonts = await loadFonts();
    return new ImageResponse(
      (
        <div style={{ display: "flex", width: "100%", height: "100%", background: t.bg, alignItems: "center", justifyContent: "center", fontFamily: "Inter" }}>
          <LogoMark size={96} color={t.text} />
        </div>
      ),
      { width: W, height: H, fonts: fonts.length ? fonts : undefined, headers },
    );
  }

  const a = s.activity;
  const title = a.name ?? SPORT_LABEL[a.sport as keyof typeof SPORT_LABEL] ?? "Activiteit";
  const who = s.owner_name ?? "Iemand";
  const stats = cardStats(s);
  const showMap = s.fields.includes("map");
  const showElev = s.fields.includes("elevation");

  const L = cardLayout(theme, f.key, W, H);
  const lat = s.streams?.lat ?? null;
  const lng = s.streams?.lng ?? null;
  const view = showMap ? fitView(lat, lng, L.route) : null;
  const route = view && lat && lng ? projectedPath(lat, lng, view) : null;
  // Lettertypen en kaarttegels tegelijk ophalen
  const [fonts, layers] = await Promise.all([loadFonts(), view ? loadMapTiles(view, L.map.w, L.map.h) : Promise.resolve(null)]);
  const opts = { width: W, height: H, fonts: fonts.length ? fonts : undefined, headers };
  const stroke = f.key === "staand" ? 10 : landscape ? 7 : 8;

  const elevW = landscape ? W - 560 - pad * 2 : W - pad * 2;
  const elevH = landscape ? 70 : 110;
  const elev = showElev ? elevationPath(s.streams?.altitude_m ?? null, { x: 0, y: 4, w: elevW, h: elevH - 4 }) : null;

  const header = (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", fontSize: landscape ? 24 : 32, color: t.accent, fontWeight: 700 }}>
        {who} · {SPORT_LABEL[a.sport as keyof typeof SPORT_LABEL] ?? a.sport}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: landscape ? 52 : 72,
          fontWeight: 800,
          color: t.text,
          lineHeight: 1.05,
          letterSpacing: -1.5,
          marginTop: 8,
          maxHeight: landscape ? 116 : 160,
          overflow: "hidden",
        }}
      >
        {title}
      </div>
      <div style={{ display: "flex", fontSize: landscape ? 22 : 30, color: t.muted, marginTop: 10 }}>{cardDate(s)}</div>
    </div>
  );

  const elevation_ = elev ? (
    <svg width={elevW} height={elevH} viewBox={`0 0 ${elevW} ${elevH}`}>
      <path d={elev} fill={t.elevFill} fillOpacity={0.1} stroke={t.elevFill} strokeOpacity={0.35} strokeWidth={2} />
    </svg>
  ) : null;

  const attribution = layers ? (
    <div style={{ display: "flex", position: "absolute", right: 16, bottom: 12, fontSize: 15, color: t.muted, opacity: 0.8 }}>© OpenMapTiles © OpenStreetMap</div>
  ) : null;

  // De kaart (of zonder kaart: alleen de route) op zijn plek
  const mapEl =
    route || layers ? (
      <div style={{ display: "flex", position: "absolute", left: L.map.x, top: L.map.y, width: L.map.w, height: L.map.h }}>
        <MapAndRoute w={L.map.w} h={L.map.h} tiles={layers} route={route} theme={theme} stroke={stroke} />
      </div>
    ) : null;
  const fade = (dir: string, from: string, stop = "55%") => `linear-gradient(${dir}, ${from} 0%, ${from}cc ${stop}, ${from}00 100%)`;

  if (landscape) {
    const panelX = 560;
    return new ImageResponse(
      (
        <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: t.bg, fontFamily: "Inter" }}>
          {mapEl}
          {!mapEl && (
            <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: panelX, height: H, alignItems: "center", justifyContent: "center" }}>
              <LogoMark size={88} color={t.text} />
            </div>
          )}
          <div
            style={{
              display: "flex",
              position: "absolute",
              left: theme === "donker" ? panelX - 140 : panelX,
              top: 0,
              width: theme === "donker" ? W - panelX + 140 : W - panelX,
              height: H,
              background: theme === "donker" ? (layers ? fade("to left", t.panel, "70%") : "transparent") : t.panel,
              borderLeft: theme === "licht" ? `10px solid ${ACCENT}` : "none",
            }}
          />
          <div style={{ display: "flex", position: "absolute", left: panelX, top: 0, width: W - panelX, height: H, flexDirection: "column", padding: pad, justifyContent: "space-between" }}>
            {header}
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {elevation_}
              <StatRow stats={stats.slice(0, 3)} size={44} t={t} />
              <LogoMark size={36} color={t.text} />
            </div>
          </div>
          {layers && <div style={{ display: "flex", position: "absolute", left: 16, bottom: 12, fontSize: 14, color: t.muted }}>© OpenMapTiles © OpenStreetMap</div>}
        </div>
      ),
      opts,
    );
  }

  const tall = f.key === "staand";
  const headerH = tall ? 640 : 380;
  return new ImageResponse(
    (
      <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: t.bg, fontFamily: "Inter" }}>
        {theme === "licht" && !layers && <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: W, height: L.map.h, background: MAP_PALETTES.licht.bg }} />}
        {mapEl}
        {/* Leesbaarheid: kop vervaagt de kaart naar de achtergrondkleur */}
        {layers && <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: W, height: headerH, background: fade("to bottom", theme === "donker" ? t.panel : "#ffffff") }} />}
        {theme === "donker" && layers && (
          <div style={{ display: "flex", position: "absolute", left: 0, bottom: 0, width: W, height: L.bottom + 140, background: fade("to top", t.panel, "60%") }} />
        )}
        {theme === "licht" && (
          <div style={{ display: "flex", position: "absolute", left: 0, bottom: 0, width: W, height: L.bottom, background: t.panel, borderTop: `10px solid ${ACCENT}` }} />
        )}
        <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: W, height: H, flexDirection: "column", padding: pad, justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: tall ? 56 : 28 }}>
            <LogoMark size={tall ? 56 : 44} color={t.text} />
            {header}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 28, paddingTop: theme === "licht" ? 20 : 0 }}>
            {elevation_}
            <StatRow stats={stats} size={stats.length > 3 ? 60 : 76} t={t} />
          </div>
        </div>
        {layers && theme === "donker" && attribution}
        {layers && theme === "licht" && (
          <div style={{ display: "flex", position: "absolute", right: 16, top: L.map.h - 34, fontSize: 15, color: t.muted }}>© OpenMapTiles © OpenStreetMap</div>
        )}
      </div>
    ),
    opts,
  );
}
