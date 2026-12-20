"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_SETS, type NavItem, type NavSet } from "./items";

type Variant = "sidebar" | "tabbar";

/** Navigatielinks met actieve status. Wikkel in <Suspense> met <NavListStatic> als fallback. */
export function NavList({ set, variant }: { set: NavSet; variant: Variant }) {
  const path = usePathname();
  return <NavLinks items={NAV_SETS[set]} variant={variant} active={(i) => i.match(path)} />;
}

export function NavListStatic({ set, variant }: { set: NavSet; variant: Variant }) {
  return <NavLinks items={NAV_SETS[set]} variant={variant} active={() => false} />;
}

function NavLinks({ items, variant, active }: { items: NavItem[]; variant: Variant; active: (i: NavItem) => boolean }) {
  if (variant === "tabbar") {
    return (
      <>
        {items.map((i) => {
          const on = active(i);
          const Icon = i.icon;
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={on ? "page" : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                on ? "text-brand-700" : "text-zinc-500 active:text-zinc-800"
              }`}
            >
              <Icon className="size-6" strokeWidth={on ? 2.25 : 1.75} />
              {i.label}
            </Link>
          );
        })}
      </>
    );
  }
  return (
    <>
      {items.map((i) => {
        const on = active(i);
        const Icon = i.icon;
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={on ? "page" : undefined}
            className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
              on ? "bg-brand-50 text-brand-700" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            }`}
          >
            <Icon className={`size-[18px] ${on ? "text-brand-700" : "text-zinc-400 group-hover:text-zinc-600"}`} />
            {i.label}
          </Link>
        );
      })}
    </>
  );
}
