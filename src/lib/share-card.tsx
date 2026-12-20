// Het deelkaartje (PNG) van een gedeelde activiteit, voor linkpreviews en om te downloaden.
// Alleen server-side (next/og). Tekent route en hoogteprofiel als SVG; geen kaarttegels.
import { ImageResponse } from "next/og";
import { APP_NAME } from "@/config";
import { BRAND } from "./brand";
import { buildSummary } from "./activity-view";
import { SPORT_LABEL, distanceUnit, distanceValue, durationShort, elevation, pace, speed, usesPace } from "./format";
import { elevationPath, routePath } from "./share";
import { sharedAsDetail, type SharedActivity } from "./share-api";
import type { CARD_FORMATS } from "./share-card-formats";

type Format = (typeof CARD_FORMATS)[number];

const ACCENT = BRAND[400];
const ACCENT_LIGHT = BRAND[300];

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

function LogoMark({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.35 }}>
      <div
        style={{
          display: "flex",
          width: size,
          height: size,
          borderRadius: size * 0.3,
          background: `linear-gradient(135deg, ${BRAND[500]}, ${BRAND[700]})`,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2.5} strokeLinecap="round">
          <circle cx="12" cy="12" r="8" strokeOpacity={0.45} />
          <path d="M6.5 15.5c2-1 2.5-5 5.5-5s3 3 5.5 2" />
        </svg>
      </div>
      <div style={{ display: "flex", fontSize: size * 0.62, fontWeight: 800, color: "white", letterSpacing: -0.5 }}>{APP_NAME}</div>
    </div>
  );
}

function Route({ d, w, h, stroke }: { d: string; w: number; h: number; stroke: number }) {
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none">
      <path d={d} stroke={ACCENT} strokeOpacity={0.25} strokeWidth={stroke * 3.2} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} stroke={ACCENT} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StatRow({ stats, size }: { stats: Stat[]; size: number }) {
  return (
    <div style={{ display: "flex", width: "100%", gap: size * 0.6 }}>
      {stats.map((st) => (
        <div key={st.label} style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", fontSize: size * 0.32, color: "#a1a1aa", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.5 }}>
            {st.label}
          </div>
          <div style={{ display: "flex", alignItems: "baseline", marginTop: size * 0.08 }}>
            <span style={{ fontSize: size, fontWeight: 800, color: "white", letterSpacing: -1, whiteSpace: "nowrap" }}>{st.value}</span>
            {st.unit && <span style={{ fontSize: size * 0.42, fontWeight: 700, color: "#a1a1aa", marginLeft: size * 0.12, whiteSpace: "nowrap" }}>{st.unit}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Rendert het kaartje als PNG-respons. `s` = null geeft een neutraal Rondje-kaartje (link ingetrokken). */
export async function renderShareCard(s: SharedActivity | null, f: Format, headers: Record<string, string> = {}) {
  const fonts = await loadFonts();
  const { width: W, height: H } = f;
  const landscape = f.key === "liggend";
  const pad = landscape ? 56 : 72;
  const bg = `radial-gradient(circle at 30% 20%, ${BRAND[900]} 0%, #18181b 55%, #09090b 100%)`;
  const opts = { width: W, height: H, fonts: fonts.length ? fonts : undefined, headers };

  if (!s) {
    return new ImageResponse(
      (
        <div style={{ display: "flex", width: "100%", height: "100%", background: bg, alignItems: "center", justifyContent: "center", fontFamily: "Inter" }}>
          <LogoMark size={96} />
        </div>
      ),
      opts,
    );
  }

  const a = s.activity;
  const title = a.name ?? SPORT_LABEL[a.sport as keyof typeof SPORT_LABEL] ?? "Activiteit";
  const who = s.owner_name ?? "Iemand";
  const stats = cardStats(s);
  const showMap = s.fields.includes("map");
  const showElev = s.fields.includes("elevation");

  // Ruimte voor de route
  const routeBox = landscape
    ? { x: 48, y: 48, w: 520 - 96, h: H - 96 }
    : { x: 24, y: 24, w: W - pad * 2 - 48, h: (f.key === "staand" ? 980 : 440) - 48 };
  const routeW = landscape ? 520 : W - pad * 2;
  const routeH = landscape ? H : f.key === "staand" ? 980 : 440;
  const d = showMap ? routePath(s.streams?.lat ?? null, s.streams?.lng ?? null, routeBox) : null;
  const elevW = landscape ? W - 520 - pad * 2 : W - pad * 2;
  const elevH = landscape ? 70 : 110;
  const elev = showElev ? elevationPath(s.streams?.altitude_m ?? null, { x: 0, y: 4, w: elevW, h: elevH - 4 }) : null;

  const header = (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", fontSize: landscape ? 24 : 32, color: ACCENT_LIGHT, fontWeight: 700 }}>
        {who} · {SPORT_LABEL[a.sport as keyof typeof SPORT_LABEL] ?? a.sport}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: landscape ? 52 : 72,
          fontWeight: 800,
          color: "white",
          lineHeight: 1.05,
          letterSpacing: -1.5,
          marginTop: 8,
          maxHeight: landscape ? 116 : 160,
          overflow: "hidden",
        }}
      >
        {title}
      </div>
      <div style={{ display: "flex", fontSize: landscape ? 22 : 30, color: "#a1a1aa", marginTop: 10 }}>{cardDate(s)}</div>
    </div>
  );

  const elevation_ = elev ? (
    <svg width={elevW} height={elevH} viewBox={`0 0 ${elevW} ${elevH}`}>
      <path d={elev} fill="#ffffff" fillOpacity={0.12} stroke="#ffffff" strokeOpacity={0.35} strokeWidth={2} />
    </svg>
  ) : null;

  if (landscape) {
    return new ImageResponse(
      (
        <div style={{ display: "flex", width: "100%", height: "100%", background: bg, fontFamily: "Inter" }}>
          <div style={{ display: "flex", width: routeW, height: routeH, alignItems: "center", justifyContent: "center" }}>
            {d ? <Route d={d} w={routeW} h={routeH} stroke={7} /> : <LogoMark size={88} />}
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: pad, paddingLeft: d ? 8 : pad, justifyContent: "space-between" }}>
            {header}
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {elevation_}
              <StatRow stats={stats.slice(0, 3)} size={52} />
              <LogoMark size={36} />
            </div>
          </div>
        </div>
      ),
      opts,
    );
  }

  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: bg, padding: pad, fontFamily: "Inter", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: f.key === "staand" ? 56 : 28 }}>
          <LogoMark size={f.key === "staand" ? 56 : 44} />
          {header}
        </div>
        {d ? (
          <div style={{ display: "flex", width: routeW, height: routeH }}>
            <Route d={d} w={routeW} h={routeH} stroke={f.key === "staand" ? 10 : 8} />
          </div>
        ) : (
          <div style={{ display: "flex", flex: 1 }} />
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          {elevation_}
          <StatRow stats={stats} size={stats.length > 3 ? 60 : 76} />
        </div>
      </div>
    ),
    opts,
  );
}
