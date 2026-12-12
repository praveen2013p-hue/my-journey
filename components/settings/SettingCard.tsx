import type { ReactNode } from "react";

/**
 * One setting = one card: emoji badge, title, a single plain sentence of
 * what it does, an optional status chip, then the controls. Long
 * explanations go in <MoreInfo> so the card stays short.
 */
export function SettingCard({
  id,
  emoji,
  title,
  help,
  badge,
  status,
  color,
  children,
  delay = 0,
}: {
  id?: string;
  emoji: string;
  title: ReactNode;
  help?: ReactNode;
  badge?: ReactNode;
  status?: ReactNode;
  color?: string;
  children?: ReactNode;
  delay?: number;
}) {
  return (
    <section
      id={id}
      className="set-card set-card-in scroll-mt-28 p-5 sm:p-6"
      style={{ ...(color ? { ["--set-color" as string]: color } : {}), animationDelay: `${delay}ms` }}
    >
      <header className="flex items-start gap-3">
        <span className="set-badge" aria-hidden="true">
          {emoji}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold text-text">{title}</h3>
            {badge}
          </div>
          {help && <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{help}</p>}
        </div>
        {status && <div className="shrink-0 max-sm:hidden">{status}</div>}
      </header>
      {status && <div className="mt-3 sm:hidden">{status}</div>}
      {children && <div className="mt-4">{children}</div>}
    </section>
  );
}

/** "How this works" fold-out for the long print. */
export function MoreInfo({ label = "How this works", children }: { label?: string; children: ReactNode }) {
  return (
    <details className="set-more mt-3 text-xs text-muted">
      <summary className="inline-flex min-h-[32px] items-center gap-1.5 font-medium text-gold-light hover:underline">
        <span className="set-more-arrow" aria-hidden="true">
          ▸
        </span>
        {label}
      </summary>
      <div className="mt-1.5 leading-relaxed">{children}</div>
    </details>
  );
}

type Tone = "ok" | "warn" | "bad" | "off";
const TONE: Record<Tone, string> = {
  ok: "border-pos-border bg-pos-wash text-pos",
  warn: "border-warn-border bg-warn-wash text-warn",
  bad: "border-neg-border bg-neg-wash text-neg",
  off: "border-border-strong bg-chip-neutral text-muted",
};
const DOT: Record<Tone, string> = { ok: "bg-pos", warn: "bg-warn", bad: "bg-neg", off: "bg-muted" };

/** Small "● On" / "● Needs a look" pill. */
export function StatusPill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TONE[tone]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOT[tone]}`} />
      {children}
    </span>
  );
}

/** Coloured message strip shown after a form posts back (?backup=ok etc.). */
export function Notice({ tone, children }: { tone: "ok" | "warn" | "bad"; children: ReactNode }) {
  const cls = tone === "ok" ? "border-pos-border bg-pos-wash text-pos" : tone === "warn" ? "border-warn-border bg-warn-wash text-warn" : "border-neg-border bg-neg-wash text-neg";
  return (
    <div role="status" className={`mb-3 rounded-xl border px-4 py-2.5 text-sm font-medium ${cls}`}>
      {children}
    </div>
  );
}

/** Hero band at the top of a tab: a title, one or two lines, and a scene. */
export function TabHero({ kicker, title, children, art }: { kicker: string; title: ReactNode; children?: ReactNode; art: ReactNode }) {
  return (
    <section className="mj-wealth-card set-hero rounded-2xl border p-5 sm:p-6">
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-light">{kicker}</div>
        <h2 className="mt-1.5 text-xl font-semibold text-text sm:text-2xl">{title}</h2>
        {children && <div className="mt-2 text-sm leading-relaxed text-muted">{children}</div>}
      </div>
      <div className="set-hero-art">{art}</div>
    </section>
  );
}

export const inputCls = "min-h-[44px] rounded-lg border border-border-strong bg-field px-3 py-2 text-text";
export const goldBtn =
  "inline-flex min-h-[44px] items-center justify-center rounded-lg border border-gold bg-gold px-4 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60";
export const plainBtn =
  "inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border-strong bg-panel-alt px-4 text-sm font-medium hover:bg-panel";
export const fileCls =
  "min-h-[44px] max-w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-sm text-text file:mr-3 file:rounded-md file:border-0 file:bg-panel-alt file:px-2.5 file:py-1 file:text-text";
