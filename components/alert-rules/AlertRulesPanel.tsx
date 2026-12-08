"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chip } from "@/components/Chip";
import { AlertRuleForm } from "./AlertRuleForm";
import type { AlertRuleRow } from "@/lib/db/schema-types";

function describeRule(rule: AlertRuleRow): string {
  const parts: string[] = [];
  parts.push(rule.market ?? "Any market");
  parts.push(rule.signal_type ?? "Any signal");
  if (rule.grades && rule.grades.length > 0) parts.push(`Grade ${rule.grades.join("/")}`);
  if (rule.sector) parts.push(`Sector: ${rule.sector}`);
  if (rule.industry) parts.push(`Industry: ${rule.industry}`);
  if (rule.min_quality_score !== null) parts.push(`Quality ≥ ${rule.min_quality_score}`);
  if (rule.min_vol_ratio !== null) parts.push(`Vol ≥ ${rule.min_vol_ratio}×`);
  if (rule.min_mrs !== null) parts.push(`RS ≥ ${rule.min_mrs}`);
  if (rule.min_rs_rating !== null) parts.push(`RS Rating ≥ ${rule.min_rs_rating}`);
  return parts.join(" · ");
}

export function AlertRulesPanel({
  rules,
  sectorOptions,
  industryOptions,
}: {
  rules: AlertRuleRow[];
  sectorOptions: string[];
  industryOptions: string[];
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  function refreshAndClose() {
    setCreating(false);
    setEditingId(null);
    router.refresh();
  }

  async function toggleEnabled(rule: AlertRuleRow) {
    setBusyId(rule.id);
    try {
      await fetch(`/api/alert-rules/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !rule.enabled }),
      });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function deleteRule(rule: AlertRuleRow) {
    setBusyId(rule.id);
    try {
      await fetch(`/api/alert-rules/${rule.id}`, { method: "DELETE" });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        A rule narrows and highlights the alerts Breakouts/Pullbacks already receives from TradingView - it never
        creates or edits a TradingView alert itself. A matching row gets a &ldquo;★ Matches&rdquo; badge there.
      </p>

      {!creating && !editingId && (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="min-h-[40px] w-fit rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover"
        >
          + New rule
        </button>
      )}

      {creating && (
        <AlertRuleForm
          sectorOptions={sectorOptions}
          industryOptions={industryOptions}
          onDone={refreshAndClose}
          onCancel={() => setCreating(false)}
        />
      )}

      {rules.length === 0 && !creating && (
        <div className="rounded-xl border border-border bg-panel p-8 text-center text-sm text-muted">
          No saved rules yet.
        </div>
      )}

      <div className="flex flex-col gap-3">
        {rules.map((rule) =>
          editingId === rule.id ? (
            <AlertRuleForm
              key={rule.id}
              rule={rule}
              sectorOptions={sectorOptions}
              industryOptions={industryOptions}
              onDone={refreshAndClose}
              onCancel={() => setEditingId(null)}
            />
          ) : (
            <div
              key={rule.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-panel p-4 ${
                rule.enabled ? "" : "opacity-50"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-semibold">
                  {rule.name}
                  {!rule.enabled && <Chip variant="neutral">Disabled</Chip>}
                </div>
                <div className="mt-0.5 text-xs text-muted">{describeRule(rule)}</div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={busyId === rule.id}
                  onClick={() => toggleEnabled(rule)}
                  className="min-h-[32px] rounded-md border border-border-strong bg-panel-alt px-2.5 text-xs font-medium hover:bg-panel disabled:opacity-60"
                >
                  {rule.enabled ? "Disable" : "Enable"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(rule.id)}
                  className="min-h-[32px] rounded-md border border-border-strong bg-panel-alt px-2.5 text-xs font-medium hover:bg-panel"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busyId === rule.id}
                  onClick={() => deleteRule(rule)}
                  className="min-h-[32px] rounded-md border border-border-strong bg-panel-alt px-2.5 text-xs font-medium text-neg hover:bg-panel disabled:opacity-60"
                >
                  Delete
                </button>
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
