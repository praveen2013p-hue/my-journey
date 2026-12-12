type Tone = "ok" | "warn" | "bad";

export interface StatusItem {
  label: string;
  value: string;
  detail: string;
  tone: Tone;
  href: string;
}

const DOT: Record<Tone, string> = { ok: "bg-pos", warn: "bg-gold", bad: "bg-neg" };
const TEXT: Record<Tone, string> = { ok: "text-pos", warn: "text-gold-light", bad: "text-neg" };

/** Status-page style health strip (think Vercel / Stripe status) at the top of Settings. */
export function SystemStatus({ items, compact = false }: { items: StatusItem[]; compact?: boolean }) {
  const worst: Tone = items.some((i) => i.tone === "bad") ? "bad" : items.some((i) => i.tone === "warn") ? "warn" : "ok";
  const headline = worst === "ok" ? "All systems normal" : worst === "warn" ? "Running, a few things need a look" : "Needs attention";
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="System status">
      <div className="mb-4 flex items-center gap-2.5">
        <span className="relative flex h-2.5 w-2.5">
          <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 motion-reduce:animate-none ${DOT[worst]}`} />
          <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${DOT[worst]}`} />
        </span>
        <h2 className={`text-sm font-semibold ${TEXT[worst]}`}>{headline}</h2>
      </div>
      <div className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${compact ? "" : "lg:grid-cols-4"}`}>
        {items.map((i) => (
          <a key={i.label} href={i.href} className="rounded-xl border border-border bg-panel-alt/60 px-3.5 py-3 transition-colors hover:border-gold-border">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
              <span className={`h-1.5 w-1.5 rounded-full ${DOT[i.tone]}`} />
              {i.label}
            </div>
            <div className={`mt-1 text-base font-semibold ${TEXT[i.tone]}`}>{i.value}</div>
            <div className="mt-0.5 text-[11px] text-muted">{i.detail}</div>
          </a>
        ))}
      </div>
    </section>
  );
}
