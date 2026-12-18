"use client";

import { useEffect, useMemo, useState } from "react";
import { positionSize } from "@/lib/money-tools/position-size";
import { CARD, EYEBROW, FIELD, LABEL } from "./ui";

const KEY = "mj-position-size";

interface Saved { market: "IN" | "US"; capital: string; risk: string; maxPos: string; cost: string }

export function PositionSizePanel() {
  const [s, setS] = useState<Saved>({ market: "IN", capital: "", risk: "1", maxPos: "20", cost: "" });
  const [entry, setEntry] = useState("");
  const [stop, setStop] = useState("");
  const [target, setTarget] = useState("");

  useEffect(() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw && typeof raw === "object") setS((cur) => ({ ...cur, ...raw }));
    } catch {
      // keep defaults
    }
  }, []);
  function patch(p: Partial<Saved>) {
    setS((cur) => {
      const next = { ...cur, ...p };
      try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window */ }
      return next;
    });
  }

  const sym = s.market === "IN" ? "₹" : "$";
  const locale = s.market === "IN" ? "en-IN" : "en-US";
  const money = (n: number) => `${sym}${Math.round(n).toLocaleString(locale)}`;
  const price = (n: number) => `${sym}${n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const r = useMemo(
    () => positionSize({
      capital: Number(s.capital), riskPct: Number(s.risk), entry: Number(entry), stop: Number(stop),
      target: target ? Number(target) : null, maxPositionPct: s.maxPos ? Number(s.maxPos) : null,
      costPerShare: s.cost ? Number(s.cost) : null, allowFractional: s.market === "US",
    }),
    [s, entry, stop, target],
  );
  const started = Number(entry) > 0 && Number(stop) > 0;

  return (
    <section className={CARD} aria-label="Position-size calculator">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className={EYEBROW}>How many shares?</h2>
          <p className="mt-1 text-xs text-muted">Pick the loss you accept if the stop is hit. The calculator gives the most shares that keep to it.</p>
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Market">
          {(["IN", "US"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={s.market === m} onClick={() => patch({ market: m })}
              className={`min-h-[36px] rounded-full border px-3.5 text-xs ${s.market === m ? "border-gold bg-gold-wash text-gold-light" : "border-border-strong text-muted hover:border-gold"}`}>
              {m === "IN" ? "India ₹" : "US $"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="grid grid-cols-2 gap-3">
          <label className={LABEL}>Trading capital ({sym})<input inputMode="decimal" type="number" min={0} value={s.capital} onChange={(e) => patch({ capital: e.target.value })} className={FIELD} /></label>
          <label className={LABEL}>Risk per trade (% of capital)<input type="number" min={0} step="0.25" value={s.risk} onChange={(e) => patch({ risk: e.target.value })} className={FIELD} /></label>
          <label className={LABEL}>Buy price<input type="number" min={0} step="any" value={entry} onChange={(e) => setEntry(e.target.value)} className={FIELD} /></label>
          <label className={LABEL}>Stop-loss price<input type="number" min={0} step="any" value={stop} onChange={(e) => setStop(e.target.value)} className={FIELD} /></label>
          <label className={LABEL}>Target price <span className="opacity-70">(optional)</span><input type="number" min={0} step="any" value={target} onChange={(e) => setTarget(e.target.value)} className={FIELD} /></label>
          <label className={LABEL}>Max in one stock (% of capital)<input type="number" min={0} max={100} value={s.maxPos} onChange={(e) => patch({ maxPos: e.target.value })} className={FIELD} /></label>
          <label className={`${LABEL} col-span-2`}>Costs per share, buy + sell ({sym}) <span className="opacity-70">(optional)</span><input type="number" min={0} step="any" value={s.cost} onChange={(e) => patch({ cost: e.target.value })} className={FIELD} /></label>
        </div>

        <div className="rounded-2xl border border-border bg-panel-alt p-4">
          {!started || !r.ok ? (
            <p className="text-sm text-muted">{started ? r.problem : "Fill in your capital, buy price and stop-loss to see the size."}</p>
          ) : (
            <>
              <p className="text-xs text-muted">Buy ({r.direction === "short" ? "short sell" : "long"})</p>
              <p className="font-serif text-5xl font-semibold tabular-nums">{r.qty.toLocaleString(locale)} <span className="text-lg font-normal text-muted">shares</span></p>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-border p-2"><dt className="text-muted">Position value</dt><dd className="text-sm font-semibold tabular-nums">{money(r.positionValue)}</dd><dd className="text-[10px] text-muted">{r.positionPct.toFixed(1)}% of capital</dd></div>
                <div className="rounded-lg border border-border p-2"><dt className="text-muted">Loss if stop is hit</dt><dd className="text-sm font-semibold tabular-nums text-neg">{money(r.actualRisk)}</dd><dd className="text-[10px] text-muted">{r.actualRiskPct.toFixed(2)}% of capital</dd></div>
                <div className="rounded-lg border border-border p-2"><dt className="text-muted">Stop distance</dt><dd className="text-sm font-semibold tabular-nums">{r.stopDistancePct.toFixed(1)}%</dd><dd className="text-[10px] text-muted">{price(r.riskPerShare)} a share</dd></div>
                <div className="rounded-lg border border-border p-2"><dt className="text-muted">Reward vs risk</dt><dd className="text-sm font-semibold tabular-nums">{r.rewardRisk != null ? `${r.rewardRisk.toFixed(1)} : 1` : "—"}</dd><dd className="text-[10px] text-muted">{r.rewardAmount != null ? `gain ${money(r.rewardAmount)} at target` : "add a target"}</dd></div>
              </dl>
              {r.limitedBy && r.limitedBy !== "risk" && (
                <p className="mt-3 rounded-lg border border-warn-border bg-warn-wash px-3 py-2 text-xs">🟡 {r.limitedBy === "max_position" ? "Held back by your max-in-one-stock limit, so you risk less than chosen." : "Held back by your cash, so you risk less than chosen."}</p>
              )}
              {r.warnings.map((w) => <p key={w} className="mt-2 rounded-lg border border-warn-border bg-warn-wash px-3 py-2 text-xs">🟡 {w}</p>)}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
