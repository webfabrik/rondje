// Kleine lijn-iconen (24x24, stroke), zodat we geen icon-library nodig hebben.
const PATHS = {
  undo: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  redo: "m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13",
  reverse: "M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7",
  outback: "M4 7h13a3 3 0 0 1 0 6H8M8 13l-3 3 3 3",
  loop: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
  trash: "M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14",
  manual: "M4 20 20 4M4 20l2-6M4 20l6-2",
  search: "m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z",
  layers: "m12 3 9 5-9 5-9-5 9-5ZM3 13l9 5 9-5",
  close: "M18 6 6 18M6 6l12 12",
  download: "M12 3v12m0 0-4-4m4 4 4-4M4 21h16",
  upload: "M12 21V9m0 0-4 4m4-4 4 4M4 3h16",
  chevronUp: "m6 15 6-6 6 6",
  chevronDown: "m6 9 6 6 6-6",
  dice: "M4 4h16v16H4zM8.5 8.5h.01M15.5 15.5h.01M15.5 8.5h.01M8.5 15.5h.01",
  flag: "M5 21V4m0 0h11l-2 4 2 4H5",
  pencil: "M4 20h4L19 9l-4-4L4 16v4Z",
  start: "M12 12m-4 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  help: "M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5h.01M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Z",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
