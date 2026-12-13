/**
 * TradingView webhook payload shapes, BRIEF.md §5. Every numeric field in
 * the stock-alert payload arrives as a **string** ("All numeric values
 * arrive as strings; parse them", §5) — the sector-board payload's numbers
 * arrive as real JSON numbers.
 */

import { z } from "zod";

const requiredNumeric = z
  .string()
  .min(1, "required numeric field is empty")
  .transform((v) => Number(v))
  .refine(Number.isFinite, "must be numeric");

const optionalNumeric = z
  .string()
  .optional()
  .transform((v) => (v === undefined || v === "" ? null : Number(v)))
  .refine((v) => v === null || Number.isFinite(v), "must be numeric");

const optionalText = z
  .string()
  .optional()
  .transform((v) => (v === undefined || v === "" ? null : v));

export const StockAlertPayloadSchema = z.object({
  type: z.literal("stage2"),
  ticker: z.string().min(1),
  exchange: z.string().min(1),
  price: requiredNumeric,
  open: optionalNumeric,
  high: optionalNumeric,
  low: optionalNumeric,
  volume: optionalNumeric,
  interval: z.string().optional(),
  time: z.string().min(1),
  signal: z.string().min(1),
  alertName: z.string().optional(),
  grade: z.enum(["A", "B", "C"]),
  breakoutLevel: optionalNumeric,
  volRatio: optionalNumeric,
  rs: optionalNumeric, // Mansfield RS; the payload's field name is "rs"
  pctAboveMA: optionalNumeric,
  overheadPct: optionalNumeric,
  sector: optionalText,
  industry: optionalText,
  // Optional fundamentals, §5b - nullable, never required.
  marketCap: optionalNumeric,
  pe: optionalNumeric,
  epsTtm: optionalNumeric,
  epsGrowthYoY: optionalNumeric,
  epsGrowthQoQ: optionalNumeric,
  salesGrowthYoY: optionalNumeric,
  salesGrowthQoQ: optionalNumeric,
  roe: optionalNumeric,
  roce: optionalNumeric,
  debtToEquity: optionalNumeric,
  nextEarningsDate: optionalText,
});
export type StockAlertPayload = z.infer<typeof StockAlertPayloadSchema>;

export function hasAnyFundamentals(payload: StockAlertPayload): boolean {
  return [
    payload.marketCap,
    payload.pe,
    payload.epsTtm,
    payload.epsGrowthYoY,
    payload.epsGrowthQoQ,
    payload.salesGrowthYoY,
    payload.salesGrowthQoQ,
    payload.roe,
    payload.roce,
    payload.debtToEquity,
    payload.nextEarningsDate,
  ].some((v) => v !== null);
}

const SectorRowSchema = z.object({
  rank: z.number().optional(),
  sector: z.string().min(1),
  stage: z.number().int().min(1).max(4).nullable().optional(),
  rs: z.number().nullable().optional(),
  rsUp: z.boolean().nullable().optional(),
  vsMA: z.number().nullable().optional(),
  chg4: z.number().nullable().optional(),
  focus: z.boolean().optional(),
});

export const SectorBoardPayloadSchema = z.object({
  type: z.literal("sectorBoard"),
  week: z.string().min(1),
  sent: z.string().optional(),
  bench: z.string().optional(),
  market: z.enum(["IN", "US"]).optional(),
  // §17.6: accept a partial snapshot - rows is whatever arrived, never required to be complete.
  rows: z.array(SectorRowSchema),
});
export type SectorBoardPayload = z.infer<typeof SectorBoardPayloadSchema>;

/**
 * Any alert Praveen sets by hand in TradingView (price cross, trendline,
 * indicator) - Dec 2026 ask: "when TradingView fires the alert it comes to
 * my website". TradingView fills `{{placeholders}}` as strings; a few
 * people type plain numbers, so both are accepted. Only `ticker` is
 * required - everything else is shown when present.
 */
const looseNumber = z
  .union([z.string(), z.number()])
  .optional()
  .transform((v) => {
    if (v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  });

const looseText = z
  .union([z.string(), z.number()])
  .optional()
  .transform((v) => (v === undefined || String(v).trim() === "" ? null : String(v).trim().slice(0, 500)));

export const PriceAlertPayloadSchema = z.object({
  type: z.literal("price").optional(),
  ticker: z.string().trim().min(1).max(40),
  exchange: looseText,
  price: looseNumber,
  interval: looseText,
  time: looseText,
  note: looseText,
  // TradingView's own wording for "message" is common in copy-pasted templates.
  message: looseText,
  alertName: looseText,
});
export type PriceAlertPayload = z.infer<typeof PriceAlertPayloadSchema>;
