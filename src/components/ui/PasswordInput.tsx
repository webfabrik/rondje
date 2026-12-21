"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** Wachtwoordveld met een oogje om te zien wat je typt. */
export function PasswordInput({ className = "input", ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <input {...props} type={visible ? "text" : "password"} className={`${className} pr-11`} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Tekens verbergen" : "Tekens tonen"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-zinc-500 hover:text-zinc-800"
      >
        <Icon className="size-4" aria-hidden />
      </button>
    </div>
  );
}
