/**
 * One report model (sections of rows) that both the Excel and the PDF
 * writers print, so the two files always agree.
 */
import type { MoneyToolsData } from "./data";
import { fyLabel } from "./tax";

export type Cell = string | number | null;
export type ColFormat = "text" | "inr" | "usd" | "pct" | "int" | "date";

export interface ReportSection {
  title: string;
  note?: string;
  columns: Array<{ header: string; format: ColFormat }>;
  rows: Cell[][];
}

export interface ReportModel {
  title: string;
  generated: string;
  sections: ReportSection[];
}

const FREQ: Record<string, string> = { monthly: "Monthly", quarterly: "Every 3 months", half_yearly: "Every 6 months", yearly: "Yearly", one_time: "One time" };
const STATUS: Record<string, string> = { reached: "Reached", ahead: "Ahead of plan", on_track: "On track", behind: "Behind", no_date: "No deadline" };

/** fy = start year of one financial year, or null for every year. */
export function buildReport(data: MoneyToolsData, fy: number | null): ReportModel {
  const years = fy == null ? data.tax : data.tax.filter((y) => y.fyStart === fy);
  const sections: ReportSection[] = [];

  sections.push({
    title: "Goals",
    note: "Saved so far comes from your mutual-fund value. Monthly is the SIP you are really paying now.",
    columns: [
      { header: "Goal", format: "text" }, { header: "Saved so far", format: "inr" }, { header: "Target", format: "inr" },
      { header: "Done", format: "pct" }, { header: "Monthly now", format: "inr" }, { header: "Needed monthly", format: "inr" },
      { header: "Target date", format: "date" }, { header: "Reached around", format: "text" }, { header: "Status", format: "text" },
    ],
    rows: data.goals.map((g) => [
      g.goal.name, g.current, g.goal.target_amount, g.result.pct, g.monthly, g.result.neededMonthly,
      g.goal.target_date, g.result.reachMonth, STATUS[g.result.status],
    ]),
  });

  sections.push({
    title: "Coming up (next 90 days)",
    columns: [
      { header: "Due", format: "date" }, { header: "What", format: "text" }, { header: "Amount", format: "inr" },
      { header: "How often", format: "text" }, { header: "In days", format: "int" },
    ],
    rows: data.reminders.filter((r) => r.daysAway <= 90).map((r) => [r.dueDate, r.title, r.amount, FREQ[r.frequency], r.daysAway]),
  });

  sections.push({
    title: fy == null ? "Capital gains by financial year (India, Rs)" : `Capital gains ${fyLabel(fy)} (India, Rs)`,
    note: "Estimate for talking to your CA, not tax advice. Short-term 20%, long-term 12.5% above Rs 1.25 lakh, plus 4% cess. Fund withdrawals are estimated from your monthly entries.",
    columns: [
      { header: "Year", format: "text" }, { header: "Trades", format: "int" }, { header: "Same-day trades", format: "inr" },
      { header: "Short-term", format: "inr" }, { header: "Long-term", format: "inr" }, { header: "Fund withdrawn", format: "inr" },
      { header: "Fund gain (est.)", format: "inr" }, { header: "Taxable short", format: "inr" }, { header: "Taxable long", format: "inr" },
      { header: "Tax (est.)", format: "inr" },
    ],
    rows: years.map((y) => [
      y.label, y.india.trades, y.india.intraday, y.india.stcg, y.india.ltcg, y.mf.withdrawn, y.mf.estGain,
      y.taxableStcg, y.taxableLtcg, y.estTax,
    ]),
  });

  sections.push({
    title: "US trades (dollars, not converted)",
    columns: [
      { header: "Year", format: "text" }, { header: "Trades", format: "int" }, { header: "Held up to 2 years", format: "usd" }, { header: "Held over 2 years", format: "usd" },
    ],
    rows: years.filter((y) => y.us.trades > 0).map((y) => [y.label, y.us.trades, y.us.short, y.us.long]),
  });

  const inRange = (d: string) => fy == null || (d >= `${fy}-04-01` && d <= `${fy + 1}-03-31`);
  const lotRows = (lots: MoneyToolsData["lots"]["in"]) =>
    lots.filter((l) => inRange(l.sellDate)).map((l) => [l.symbol, l.buyDate, l.sellDate, l.qty, l.buyPrice, l.sellPrice, l.fees, l.pnlAbs, l.holdingDays]);
  const lotCols = (fmt: ColFormat): ReportSection["columns"] => [
    { header: "Stock", format: "text" }, { header: "Bought", format: "date" }, { header: "Sold", format: "date" }, { header: "Qty", format: "int" },
    { header: "Buy price", format: fmt }, { header: "Sell price", format: fmt }, { header: "Fees", format: fmt }, { header: "Profit / loss", format: fmt },
    { header: "Days held", format: "int" },
  ];
  sections.push({ title: "Closed Indian trades", columns: lotCols("inr"), rows: lotRows(data.lots.in) });
  sections.push({ title: "Closed US trades", columns: lotCols("usd"), rows: lotRows(data.lots.us) });

  return {
    title: fy == null ? "Money report" : `Money report ${fyLabel(fy)}`,
    generated: data.today,
    sections: sections.filter((s) => s.rows.length > 0),
  };
}
