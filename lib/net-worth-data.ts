import { currentMonthlySip } from "./wealth-insights";
import { listMutualFundProfiles } from "./db/mutual-fund-profiles";
import { listMutualFundEntriesByProfile } from "./db/mutual-funds";
import { listNpsEntries } from "./db/nps";
import { buildMutualFundView } from "./mutual-fund-stats";
import { computeNetWorthClasses, computeNetWorthView, type NetWorthClass, type NetWorthEntity, type NetWorthView } from "./net-worth-stats";
import { buildNpsView } from "./nps-stats";
import { listZerodhaInvestments } from "./db/zerodha";
import { convertInvestment, zerodhaNetWorth } from "./zerodha-plan";
import { getUsdInrRate } from "./usd-inr";
import { listPfEntries, listPfRates } from "./db/provident-fund";
import { buildPfLedger, currentMonthIst, pfNetWorth } from "./provident-fund";

/** Every Mutual Fund profile + NPS + Provident Fund + Zerodha (start-of-year balance) - shared by Net Worth, the Dashboard's wealth brief and Personal Space. */
/** The dollar rate used for Zerodha US, and whether US was left out because no rate was available. */
export interface NetWorthUsd {
  rate: number | null;
  leftOut: boolean;
}

export async function listNetWorthEntities(userId: string): Promise<{ entities: NetWorthEntity[]; monthlySip: number; usd: NetWorthUsd }> {
  // All reads start together (one round trip to the database, not two).
  const [profiles, entriesByProfile, npsEntries, zerodha, pfEntries, pfRates] = await Promise.all([
    listMutualFundProfiles(userId),
    listMutualFundEntriesByProfile(userId),
    listNpsEntries(userId),
    listZerodhaInvestments(userId),
    listPfEntries(userId),
    listPfRates(userId),
  ]);
  const mfEntriesByProfile = profiles.map((profile) => entriesByProfile.get(profile.id) ?? []);

  const entities: NetWorthEntity[] = profiles.map((profile, i) => {
    const { dashboard, rows } = buildMutualFundView(mfEntriesByProfile[i]);
    return { name: profile.name, kind: "mutual_fund", dashboard, rows, href: `/mutual-funds?profile=${profile.id}` };
  });
  const npsView = buildNpsView(npsEntries);
  entities.push({ name: "NPS", kind: "nps", dashboard: npsView.dashboard, rows: npsView.rows, href: "/nps" });

  const thisYear = new Date().getFullYear();
  const zIn = zerodhaNetWorth(zerodha.filter((z) => z.market !== "US"), thisYear);
  if (zIn.dashboard.latestMonth !== null) entities.push({ name: "Zerodha", kind: "zerodha", market: "IN", ...zIn, href: "/zerodha" });
  // US amounts are in dollars: count them in rupees at the live USD/INR rate.
  // Only asks for the rate when there is a US amount; left out if no rate is available.
  const usAmounts = zerodha.filter((z) => z.market === "US");
  const usd: NetWorthUsd = { rate: null, leftOut: false };
  if (usAmounts.length > 0) {
    const rate = await getUsdInrRate();
    usd.rate = rate;
    usd.leftOut = rate === null;
    if (rate !== null) {
      const zUs = zerodhaNetWorth(usAmounts.map((z) => convertInvestment(z, rate)), thisYear);
      if (zUs.dashboard.latestMonth !== null) entities.push({ name: "Zerodha US", kind: "zerodha", market: "US", ...zUs, href: "/zerodha?market=US" });
    }
  }

  // PF counts at today's value, with interest earned so far this financial year.
  if (pfEntries.length > 0) {
    const pf = pfNetWorth(buildPfLedger(pfEntries, pfRates, currentMonthIst()));
    entities.push({ name: "Provident Fund", kind: "provident_fund", ...pf, href: "/provident-fund" });
  }

  const monthlySip =
    mfEntriesByProfile.reduce((sum, entries) => sum + currentMonthlySip(entries), 0) + currentMonthlySip(npsEntries);
  return { entities, monthlySip, usd };
}

export async function getNetWorthView(userId: string): Promise<NetWorthView & { monthlySip: number; usd: NetWorthUsd; classes: NetWorthClass[] }> {
  const { entities, monthlySip, usd } = await listNetWorthEntities(userId);
  return { ...computeNetWorthView(entities), monthlySip, usd, classes: computeNetWorthClasses(entities) };
}
