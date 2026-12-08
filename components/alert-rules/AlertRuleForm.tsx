"use client";

import { useState } from "react";
import type { AlertRuleInput } from "@/lib/db/alert-rules";
import type { AlertRuleRow, Grade, Market, SignalType } from "@/lib/db/schema-types";

const ALL_GRADES: Grade[] = ["A", "B", "C"];

function emptyInput(): AlertRuleInput {
  return {
    name: "",
    market: null,
    signal_type: null,
    grades: null,
    sector: null,
    industry: null,
    min_quality_score: null,
    min_vol_ratio: null,
    min_mrs: null,
    min_rs_rating: null,
    enabled: true,
  };
}

function fromRule(rule: AlertRuleRow): AlertRuleInput {
  return {
    name: rule.name,
    market: rule.market,
    signal_type: rule.signal_type,
    grades: rule.grades,
    sector: rule.sector,
    industry: rule.industry,
    min_quality_score: rule.min_quality_score,
    min_vol_ratio: rule.min_vol_ratio,
    min_mrs: rule.min_mrs,
    min_rs_rating: rule.min_rs_rating,
    enabled: rule.enabled,
  };
}

/** Create/edit form for a saved alert rule - same shape either way, just a different submit target. */
export function AlertRuleForm({
  rule,
  sectorOptions,
  industryOptions,
  onDone,
  onCancel,
}: {
  /** Omit to create a new rule; pass an existing rule to edit it. */
  rule?: AlertRuleRow;
  sectorOptions: string[];
  industryOptions: string[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const [input, setInput] = useState<AlertRuleInput>(rule ? fromRule(rule) : emptyInput());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof AlertRuleInput>(key: K, value: AlertRuleInput[K]) {
    setInput((prev) => ({ ...prev, [key]: value }));
  }

  function toggleGrade(grade: Grade) {
    const current = input.grades ?? [];
    const next = current.includes(grade) ? current.filter((g) => g !== grade) : [...current, grade];
    update("grades", next.length > 0 ? next : null);
  }

  function numberField(key: "min_quality_score" | "min_vol_ratio" | "min_mrs" | "min_rs_rating") {
    const value = input[key];
    return (
      <input
        type="number"
        step="any"
        value={value ?? ""}
        onChange={(e) => update(key, e.target.value === "" ? null : Number(e.target.value))}
        className="min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-3 text-text"
      />
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!input.name.trim()) {
      setError("Give the rule a name.");
      return;
    }
    setSubmitting(true);
    try {
      const res = rule
        ? await fetch(`/api/alert-rules/${rule.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
          })
        : await fetch("/api/alert-rules", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
          });
      if (!res.ok) throw new Error("Couldn't save the rule.");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 rounded-xl border border-border bg-panel p-5">
      <div>
        <label className="mb-1 block text-xs text-muted">Rule name</label>
        <input
          type="text"
          required
          autoFocus
          value={input.name}
          onChange={(e) => update("name", e.target.value)}
          placeholder="e.g. High quality IN breakouts"
          className="min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-3 text-text"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs text-muted">Market</label>
          <select
            value={input.market ?? ""}
            onChange={(e) => update("market", (e.target.value || null) as Market | null)}
            className="min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-3 text-text"
          >
            <option value="">Any</option>
            <option value="IN">India</option>
            <option value="US">US</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted">Signal type</label>
          <select
            value={input.signal_type ?? ""}
            onChange={(e) => update("signal_type", (e.target.value || null) as SignalType | null)}
            className="min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-3 text-text"
          >
            <option value="">Any</option>
            <option value="breakout">Breakout</option>
            <option value="pullback">Pullback</option>
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs text-muted">Grade (none selected = any)</label>
        <div className="flex gap-2">
          {ALL_GRADES.map((grade) => (
            <span
              key={grade}
              onClick={() => toggleGrade(grade)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 font-medium ${
                (input.grades ?? []).includes(grade)
                  ? "border-gold-border bg-gold-wash-strong text-gold-light"
                  : "border-border-strong text-muted hover:text-text"
              }`}
            >
              {grade}
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs text-muted">Sector (any if blank)</label>
          <input
            type="text"
            list="alert-rule-sectors"
            value={input.sector ?? ""}
            onChange={(e) => update("sector", e.target.value || null)}
            className="min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-3 text-text"
          />
          <datalist id="alert-rule-sectors">
            {sectorOptions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted">Industry (any if blank)</label>
          <input
            type="text"
            list="alert-rule-industries"
            value={input.industry ?? ""}
            onChange={(e) => update("industry", e.target.value || null)}
            className="min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-3 text-text"
          />
          <datalist id="alert-rule-industries">
            {industryOptions.map((i) => (
              <option key={i} value={i} />
            ))}
          </datalist>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs text-muted">Min Quality Score</label>
          {numberField("min_quality_score")}
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted">Min Vol ×</label>
          {numberField("min_vol_ratio")}
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted">Min RS (MRS)</label>
          {numberField("min_mrs")}
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted">Min RS Rating</label>
          {numberField("min_rs_rating")}
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={input.enabled} onChange={(e) => update("enabled", e.target.checked)} />
        Enabled
      </label>

      {error && <p className="text-sm text-neg">{error}</p>}

      <div className="mt-1 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[40px] rounded-lg border border-border-strong bg-panel-alt px-3.5 text-text hover:bg-panel"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {submitting ? "Saving…" : rule ? "Save changes" : "Create rule"}
        </button>
      </div>
    </form>
  );
}
