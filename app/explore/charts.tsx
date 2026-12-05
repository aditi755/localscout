// Small, dependency-free charts in the paper & ink palette.
import type { Band } from "@/lib/analysis/types";

/** Ring chart for a part of a whole, e.g. brand-owned vs independent shops. */
export function Donut({ part, total, size = 88, label }: { part: number; total: number; size?: number; label?: string }) {
  const r = 15.9155; // circumference 100
  const pct = total ? Math.round((part / total) * 100) : 0;
  return (
    <svg viewBox="0 0 36 36" width={size} height={size} role="img" aria-label={label ?? `${pct}%`} className="shrink-0 -rotate-90">
      <circle cx="18" cy="18" r={r} fill="none" stroke="var(--color-cream)" strokeWidth="4.5" />
      {pct > 0 && (
        <circle cx="18" cy="18" r={r} fill="none" stroke="var(--color-clay)" strokeWidth="4.5" strokeLinecap="round"
          strokeDasharray={`${Math.max(pct - 1.5, 0.5)} 100`} className="transition-[stroke-dasharray] duration-700 motion-reduce:transition-none" />
      )}
      <text x="18" y="18" dominantBaseline="central" textAnchor="middle" className="rotate-90 fill-ink text-[8px] font-bold" style={{ transformOrigin: "center" }}>
        {pct}%
      </text>
    </svg>
  );
}

/** Here vs city, one pair of bars per row. */
export function PairBars({ rows, cityName }: { rows: { label: string; here: number; city: number | null }[]; cityName: string }) {
  const max = Math.max(0.01, ...rows.flatMap((r) => [r.here, r.city ?? 0]));
  return (
    <div>
      <div className="mb-2 flex gap-3 text-[11px] text-ink-soft">
        <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-sage-deep" />Here</span>
        <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-ink-faint/40" />{cityName}</span>
      </div>
      <ul className="space-y-2.5">
        {rows.map((r) => (
          <li key={r.label}>
            <div className="flex justify-between text-xs"><span className="truncate">{r.label}</span><span className="tabular-nums text-ink-soft">{pct(r.here)}</span></div>
            <div className="mt-1 space-y-0.5">
              <Bar v={r.here / max} cls="bg-sage-deep" />
              {r.city !== null && <Bar v={r.city / max} cls="bg-ink-faint/40" />}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Bar({ v, cls }: { v: number; cls: string }) {
  return <div className="h-1.5 rounded-full bg-cream"><div className={`h-full rounded-full ${cls} transition-[width] duration-700 motion-reduce:transition-none`} style={{ width: `${Math.max(1.5, v * 100)}%` }} /></div>;
}

const AGE_STRIP = [
  { slug: "children_0_14", short: "0–14", color: "#e3c58f" },
  { slug: "youth_15_24", short: "15–24", color: "#c9a464" },
  { slug: "young_adults_25_34", short: "25–34", color: "#9fb7a4" },
  { slug: "adults_35_59", short: "35–59", color: "#7f9b86" },
  { slug: "elderly_60p", short: "60+", color: "#5e7a66" },
];

/** Everyone living here, split by age into one strip that adds up to 100%. */
export function AgeStrip({ groups }: { groups: { slug: string; share: number; focus: boolean }[] }) {
  const parts = AGE_STRIP.map((a) => ({ ...a, g: groups.find((g) => g.slug === a.slug) })).filter((a) => a.g);
  const sum = parts.reduce((s, a) => s + a.g!.share, 0) || 1;
  return (
    <div>
      <div className="flex h-9 overflow-hidden rounded-xl" role="img" aria-label={parts.map((a) => `${a.short}: ${pct(a.g!.share)}`).join(", ")}>
        {parts.map((a) => (
          <div key={a.slug} className={`grid place-items-center text-[11px] font-bold text-card ${a.g!.focus ? "" : "opacity-60"}`} style={{ width: `${(a.g!.share / sum) * 100}%`, background: a.color }}>
            {pct(a.g!.share)}
          </div>
        ))}
      </div>
      <div className="mt-1 flex text-[11px] text-ink-soft">
        {parts.map((a) => <span key={a.slug} className={`text-center ${a.g!.focus ? "font-bold text-ink" : ""}`} style={{ width: `${(a.g!.share / sum) * 100}%` }}>{a.short}</span>)}
      </div>
    </div>
  );
}

const STEPS: { band: Band; label: string }[] = [
  { band: "low", label: "Less" }, { band: "typical", label: "Normal" }, { band: "high", label: "More" }, { band: "very_high", label: "Much more" },
];

/** Four-step scale with the matching step lit. */
export function Steps({ band }: { band: Band }) {
  return (
    <div className="grid grid-cols-4 gap-1" role="img" aria-label={STEPS.find((s) => s.band === band)?.label}>
      {STEPS.map((s, i) => (
        <div key={s.band}>
          <div className="flex h-6 items-end"><div className={`w-full rounded-md ${s.band === band ? "bg-sage-deep" : "bg-cream"}`} style={{ height: 6 + i * 5 }} /></div>
          <span className={`mt-1 block text-center text-[10px] ${s.band === band ? "font-bold text-ink" : "text-ink-faint"}`}>{s.label}</span>
        </div>
      ))}
    </div>
  );
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
