import Link from "next/link";
import { APP_NAME } from "@/config";

/** Beeldmerk: een rondje met een route erin. */
export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  const box = size === "lg" ? "size-10" : "size-8";
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className={`grid ${box} place-items-center rounded-xl bg-gradient-to-br from-brand-300 to-brand-500 shadow-sm`}>
        <svg viewBox="0 0 24 24" className="size-[60%]" fill="none" stroke="#18181b" strokeWidth={2.5} strokeLinecap="round">
          <circle cx="12" cy="12" r="8" strokeOpacity={0.45} />
          <path d="M6.5 15.5c2-1 2.5-5 5.5-5s3 3 5.5 2" />
        </svg>
      </span>
      <span className={`font-extrabold tracking-tight text-zinc-900 ${size === "lg" ? "text-2xl" : "text-lg"}`}>
        {APP_NAME}
      </span>
    </Link>
  );
}
