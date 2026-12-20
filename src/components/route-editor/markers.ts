// HTML-elementen voor de punten op de kaart, in de stijl van Strava/Komoot:
// groene startstip, genummerde zwarte tussenpunten en een geblokte finishvlag.

import { ROUTE_COLOR } from "@/lib/brand";

export type MarkerRole = "start" | "via" | "end";

export function markerElement(): HTMLDivElement {
  const el = document.createElement("div");
  el.style.cursor = "grab";
  el.style.touchAction = "none";
  // Groter raakvlak voor vingers, het zichtbare deel zit in het midden.
  el.className = "flex h-9 w-9 items-center justify-center";
  el.appendChild(document.createElement("div"));
  return el;
}

/** Werkt uiterlijk bij (zonder het element te vervangen, zodat slepen blijft werken). */
export function styleMarker(el: HTMLElement, role: MarkerRole, n: number, selected: boolean) {
  const key = `${role}|${n}|${selected}`;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  const dot = el.firstElementChild as HTMLDivElement;
  const ring = selected ? `0 0 0 3px ${ROUTE_COLOR}, 0 1px 4px rgba(0,0,0,.45)` : "0 1px 4px rgba(0,0,0,.45)";
  dot.textContent = "";
  dot.style.cssText = "";
  dot.style.boxShadow = ring;
  dot.style.border = "2px solid #fff";
  dot.style.display = "flex";
  dot.style.alignItems = "center";
  dot.style.justifyContent = "center";
  if (role === "start") {
    dot.style.width = dot.style.height = "18px";
    dot.style.borderRadius = "9999px";
    dot.style.background = "#22c55e";
    el.title = "Start";
  } else if (role === "end") {
    dot.style.width = dot.style.height = "22px";
    dot.style.borderRadius = "9999px";
    dot.style.background = "repeating-conic-gradient(#18181b 0 25%, #fff 0 50%) 50% / 8px 8px";
    el.title = "Finish";
  } else {
    dot.style.minWidth = "20px";
    dot.style.height = "20px";
    dot.style.padding = "0 4px";
    dot.style.borderRadius = "5px";
    dot.style.background = "#18181b";
    dot.style.color = "#fff";
    dot.style.font = "700 11px/1 system-ui, sans-serif";
    dot.textContent = String(n);
    el.title = `Punt ${n}`;
  }
}
