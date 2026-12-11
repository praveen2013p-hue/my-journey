import type { NetWorthClassId } from "@/lib/net-worth-stats";

/** Plain-language name, colour, emoji and one-line "what is this" for each kind of savings on the Net Worth page. */
export const CLASS_META: Record<NetWorthClassId, { label: string; short: string; emoji: string; color: string; what: string; href: string; open: string }> = {
  mutual_fund: {
    label: "Mutual funds",
    short: "Mutual funds",
    emoji: "⛄",
    color: "#c9a24a",
    what: "Every family member's mutual funds, at the latest value you entered for each.",
    href: "/mutual-funds",
    open: "Open Mutual Funds",
  },
  nps: {
    label: "NPS (pension)",
    short: "NPS",
    emoji: "🌳",
    color: "#3dbe7a",
    what: "National Pension System: retirement savings, mostly locked until 60.",
    href: "/nps",
    open: "Open NPS",
  },
  provident_fund: {
    label: "Provident Fund (EPF)",
    short: "PF",
    emoji: "🏛️",
    color: "#5b8dbe",
    what: "Your and your employer's EPF, today's balance with interest earned so far this financial year.",
    href: "/provident-fund",
    open: "Open Provident Fund",
  },
  zerodha_in: {
    label: "Zerodha India",
    short: "Zerodha",
    emoji: "📈",
    color: "#c46a2b",
    what: "Trading capital in Zerodha, counted at its balance on 1 January. This year's earnings count from next January.",
    href: "/zerodha",
    open: "Open Zerodha",
  },
  zerodha_us: {
    label: "Zerodha US",
    short: "Zerodha US",
    emoji: "🗽",
    color: "#8a6fd6",
    what: "US dollar capital, counted at its 1 January balance and shown in rupees at today's live dollar rate.",
    href: "/zerodha?market=US",
    open: "Open Zerodha US",
  },
};

/** Lighter/darker shades of a class colour, for each family member inside it. */
export function memberShade(color: string, i: number): string {
  if (i === 0) return color;
  const pct = [0, 62, 40, 78, 30][i % 5];
  return `color-mix(in srgb, ${color} ${pct}%, ${i % 2 ? "#ffffff" : "#000000"})`;
}
