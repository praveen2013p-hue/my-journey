/**
 * Date-math shared by the FIFO lot matcher (lib/fifo.ts) and the Capital
 * Tracker's cash-flow/position math (lib/capital-ledger.ts). Used to carry
 * the old `trades`-table P&L/stats math for the since-removed Performance
 * and Weekly Review pages too - trimmed back to just this once both were
 * deleted (direct ask).
 */

export function daysBetween(fromIsoDate: string, toIsoDate: string): number {
  const from = new Date(`${fromIsoDate}T00:00:00Z`).getTime();
  const to = new Date(`${toIsoDate}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((to - from) / 86_400_000));
}
