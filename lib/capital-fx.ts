/**
 * INR/FX conversion helper for the Capital & Return Tracker's deposit
 * form (components/capital/AddCashFlowModal.tsx) - no I/O, so it's
 * unit-testable without a database.
 */

/**
 * `inr_amount / fx_rate`, rounded to 2dp - the add-deposit form's auto-fill
 * default for the USD amount when both are given, always overridable
 * (deposits don't always convert at a clean rate). Null when either input
 * isn't a usable number, or fx_rate isn't positive.
 */
export function convertInrToUsd(inrAmount: number, fxRate: number): number | null {
  if (!Number.isFinite(inrAmount) || !Number.isFinite(fxRate) || fxRate <= 0) return null;
  return Math.round((inrAmount / fxRate) * 100) / 100;
}
