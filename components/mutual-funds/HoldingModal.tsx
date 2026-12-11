"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { MutualFundCategory, MutualFundHoldingRow } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";
import { CATEGORIES, CATEGORY_META, TAX_CLASS_LABEL } from "@/lib/mf-holdings";

const inputCls = "mt-0.5 min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-2.5 py-1.5 text-sm text-text";

interface Form {
  scheme_name: string;
  scheme_code: string;
  amc: string;
  category: MutualFundCategory;
  plan: "" | "direct" | "regular";
  status: "active" | "paused" | "redeemed";
  sip_amount: string;
  sip_day: string;
  invested_amount: string;
  units: string;
  current_value: string;
  started_on: string;
  notes: string;
  nav: number | null;
  nav_date: string | null;
}

const EMPTY: Form = {
  scheme_name: "",
  scheme_code: "",
  amc: "",
  category: "equity",
  plan: "direct",
  status: "active",
  sip_amount: "",
  sip_day: "",
  invested_amount: "",
  units: "",
  current_value: "",
  started_on: "",
  notes: "",
  nav: null,
  nav_date: null,
};

function fromRow(h: MutualFundHoldingRow): Form {
  const s = (v: number | string | null) => (v === null || v === undefined ? "" : String(v));
  return {
    scheme_name: h.scheme_name,
    scheme_code: s(h.scheme_code),
    amc: s(h.amc),
    category: h.category,
    plan: h.plan ?? "",
    status: h.status,
    sip_amount: h.sip_amount ? String(h.sip_amount) : "",
    sip_day: s(h.sip_day),
    invested_amount: h.invested_amount ? String(h.invested_amount) : "",
    units: s(h.units),
    current_value: s(h.current_value),
    started_on: s(h.started_on),
    notes: s(h.notes),
    nav: h.nav,
    nav_date: h.nav_date,
  };
}

/** Add or edit one fund. Search fills the AMFI code, fund house, category and today's NAV. */
export function HoldingModal({ profileId, holding, onClose }: { profileId: string; holding: MutualFundHoldingRow | null; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState<Form>(holding ? fromRow(holding) : EMPTY);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Array<{ code: string; name: string }>>([]);
  const [searching, setSearching] = useState(false);
  const [searchNote, setSearchNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Form>) => setF((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 3) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHits([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      setSearchNote(null);
      try {
        const res = await fetch(`/api/mutual-fund-nav?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        const data = res.ok ? await res.json() : { results: [] };
        setHits(data.results ?? []);
        if (!data.results?.length) setSearchNote("No match. You can still type the fund name below.");
      } catch {
        if (!ctrl.signal.aborted) setSearchNote("Search is unavailable right now. Type the fund details below.");
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => {
      ctrl.abort();
      clearTimeout(t);
    };
  }, [q]);

  async function pick(code: string, name: string) {
    setHits([]);
    setQ("");
    set({ scheme_code: code, scheme_name: name });
    const res = await fetch(`/api/mutual-fund-nav?code=${code}`).catch(() => null);
    if (!res?.ok) {
      setSearchNote("Picked. The latest NAV couldn't be fetched now; it will refresh later.");
      return;
    }
    const { scheme } = await res.json();
    set({ amc: scheme.amc ?? "", category: scheme.category, plan: scheme.plan ?? "", nav: scheme.nav, nav_date: scheme.navDate });
    setSearchNote(`NAV ${formatMoney("IN", scheme.nav)} on ${scheme.navDate}${scheme.amfiCategory ? ` · ${scheme.amfiCategory}` : ""}`);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!f.scheme_name.trim()) {
      setError("Enter the fund name (or search for it).");
      return;
    }
    const nums = [f.sip_amount, f.sip_day, f.invested_amount, f.units, f.current_value];
    if (!nums.every((v) => v.trim() === "" || (Number.isFinite(Number(v)) && Number(v) >= 0))) {
      setError("Amounts and units must be positive numbers.");
      return;
    }
    setSaving(true);
    const body = {
      profile_id: profileId,
      scheme_name: f.scheme_name,
      scheme_code: f.scheme_code || null,
      amc: f.amc || null,
      category: f.category,
      plan: f.plan || null,
      status: f.status,
      sip_amount: f.sip_amount || 0,
      sip_day: f.sip_day || null,
      invested_amount: f.invested_amount || 0,
      units: f.units || null,
      current_value: f.current_value || null,
      nav: f.nav,
      nav_date: f.nav_date,
      started_on: f.started_on || null,
      notes: f.notes || null,
    };
    try {
      const res = await fetch(holding ? `/api/mutual-fund-holdings/${holding.id}` : "/api/mutual-fund-holdings", {
        method: holding ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(`Couldn't save (${data.error ?? res.status}).`);
        return;
      }
      router.refresh();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const estValue = f.units && f.nav ? Number(f.units) * f.nav : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={holding ? "Edit fund" : "Add fund"} onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-border bg-panel p-5 sm:rounded-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{holding ? "Edit fund" : "Add a fund"}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-panel-alt hover:text-text">
            ✕
          </button>
        </div>
        <form onSubmit={save} className="flex flex-col gap-3">
          <div className="relative">
            <label className="text-xs text-muted">
              Search AMFI funds
              <input className={inputCls} type="search" placeholder="e.g. Parag Parikh Flexi Cap Direct" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
            </label>
            {searching && <div className="mt-1 text-[11px] text-muted">Searching…</div>}
            {hits.length > 0 && (
              <ul className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border-strong bg-panel shadow-lg">
                {hits.map((h) => (
                  <li key={h.code}>
                    <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-panel-alt" onClick={() => pick(h.code, h.name)}>
                      {h.name}
                      <span className="ml-1 text-[11px] text-muted">#{h.code}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {searchNote && <div className="mt-1 text-[11px] text-muted">{searchNote}</div>}
          </div>

          <label className="text-xs text-muted">
            Fund name
            <input className={inputCls} value={f.scheme_name} onChange={(e) => set({ scheme_name: e.target.value })} required />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-muted">
              Fund house
              <input className={inputCls} value={f.amc} onChange={(e) => set({ amc: e.target.value })} />
            </label>
            <label className="text-xs text-muted">
              AMFI code
              <input className={inputCls} inputMode="numeric" value={f.scheme_code} onChange={(e) => set({ scheme_code: e.target.value.replace(/\D/g, "") })} placeholder="for live NAV" />
            </label>
          </div>
          <label className="text-xs text-muted">
            Type
            <select className={inputCls} value={f.category} onChange={(e) => set({ category: e.target.value as MutualFundCategory })}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].emoji} {CATEGORY_META[c].label}
                </option>
              ))}
            </select>
            <span className="mt-0.5 block text-[11px]">Tax: {TAX_CLASS_LABEL[CATEGORY_META[f.category].tax]}</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-muted">
              Plan
              <select className={inputCls} value={f.plan} onChange={(e) => set({ plan: e.target.value as Form["plan"] })}>
                <option value="direct">Direct</option>
                <option value="regular">Regular</option>
                <option value="">Not sure</option>
              </select>
            </label>
            <label className="text-xs text-muted">
              Status
              <select className={inputCls} value={f.status} onChange={(e) => set({ status: e.target.value as Form["status"] })}>
                <option value="active">SIP running</option>
                <option value="paused">SIP paused / stopped</option>
                <option value="redeemed">Fully sold</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-muted">
              SIP a month ₹
              <input className={inputCls} type="number" step="any" min="0" value={f.sip_amount} onChange={(e) => set({ sip_amount: e.target.value })} placeholder="0" />
            </label>
            <label className="text-xs text-muted">
              SIP date (day)
              <input className={inputCls} type="number" min="1" max="31" value={f.sip_day} onChange={(e) => set({ sip_day: e.target.value })} placeholder="e.g. 5" />
            </label>
            <label className="text-xs text-muted">
              Total put in ₹
              <input className={inputCls} type="number" step="any" min="0" value={f.invested_amount} onChange={(e) => set({ invested_amount: e.target.value })} placeholder="0" />
            </label>
            <label className="text-xs text-muted">
              Started
              <input className={inputCls} type="date" value={f.started_on} onChange={(e) => set({ started_on: e.target.value })} />
            </label>
            <label className="text-xs text-muted">
              Units held
              <input className={inputCls} type="number" step="any" min="0" value={f.units} onChange={(e) => set({ units: e.target.value })} placeholder="from statement" />
            </label>
            <label className="text-xs text-muted">
              Value today ₹ (if no units)
              <input className={inputCls} type="number" step="any" min="0" value={f.current_value} onChange={(e) => set({ current_value: e.target.value })} placeholder="optional" />
            </label>
          </div>
          {estValue !== null && (
            <div className="rounded-lg bg-pos-wash px-3 py-2 text-xs text-pos">
              🟢 Value from units × NAV: <b className="tabular-nums">{formatMoney("IN", estValue)}</b>
            </div>
          )}
          <label className="text-xs text-muted">
            Notes
            <input className={inputCls} value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="goal, folio, anything" />
          </label>
          {error && <p className="text-sm text-neg">{error}</p>}
          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg border border-border-strong px-4 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="min-h-[44px] rounded-lg border border-gold bg-gold px-4 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60">
              {saving ? "Saving…" : holding ? "Save changes" : "Add fund"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
