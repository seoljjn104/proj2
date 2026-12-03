"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { isBreakDataset, type BreakDataset } from "@/lib/break-ui-fixtures";

/**
 * Dev-only dataset switcher for the break-ui audit. Plain chrome on purpose:
 * it is not part of the design under test. Never rendered in production.
 */
const SEGMENTS: { value: BreakDataset; label: string }[] = [
  { value: "demo", label: "Demo data" },
  { value: "worst", label: "Worst case" },
  { value: "empty", label: "Empty" },
  { value: "one", label: "One" },
  { value: "many", label: "1,000 rows" },
];

const PAGES = ["/marketplace", "/matches"];

export default function BreakUiToggle() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const param = searchParams.get("data");
  const active: BreakDataset = isBreakDataset(param) ? param : "demo";

  if (!PAGES.includes(pathname)) return null;

  function pick(value: BreakDataset) {
    const next = new URLSearchParams(searchParams.toString());
    if (value === "demo") next.delete("data");
    else next.set("data", value);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <div
      role="group"
      aria-label="Break UI dataset"
      style={{
        position: "fixed",
        bottom: 16,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 60,
        display: "flex",
        gap: 2,
        padding: 3,
        borderRadius: 999,
        background: "#e5e5e5",
        boxShadow: "0 1px 4px rgba(0,0,0,0.18)",
        fontFamily: "system-ui, sans-serif",
        fontSize: 12,
      }}
    >
      {SEGMENTS.map((s) => (
        <button
          key={s.value}
          type="button"
          onClick={() => pick(s.value)}
          aria-pressed={active === s.value}
          style={{
            border: 0,
            cursor: "pointer",
            borderRadius: 999,
            padding: "5px 11px",
            background: active === s.value ? "#fff" : "transparent",
            color: active === s.value ? "#111" : "#555",
            fontWeight: active === s.value ? 600 : 400,
            boxShadow:
              active === s.value ? "0 1px 2px rgba(0,0,0,0.14)" : "none",
          }}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
