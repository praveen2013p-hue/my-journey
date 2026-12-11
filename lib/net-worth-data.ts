import { currentMonthlySip } from "./wealth-insights";
import { listMutualFundProfiles } from "./db/mutual-fund-profiles";
import { listMutualFundEntries } from "./db/mutual-funds";
import { listNpsEntries } from "./db/nps";
import { buildMutualFundView } from "./mutual-fund-stats";
import { computeNetWorthView, type NetWorthEntity, type NetWorthView } from "./net-worth-stats";
import { buildNpsView } from "./nps-stats";
import { listZerodhaInvestments } from "./db/zerodha";
import { zerodhaNetWorth } from "./zerodha-plan";

/** Every Mutual Fund profile + NPS + Zerodha (start-of-year balance) - shared by Net Worth, the Dashboard's wealth brief and Personal Space. */
export async function listNetWorthEntities(userId: string): Promise<{ entities: NetWorthEntity[]; monthlySip: number }> {
  const [profiles, npsEntries, zerodha] = await Promise.all([
    listMutualFundProfiles(userId),
    listNpsEntries(userId),
    listZerodhaInvestments(userId),
  ]);
  const mfEntriesByProfile = await Promise.all(profiles.map((profile) => listMutualFundEntries(userId, profile.id)));

  const entities: NetWorthEntity[] = profiles.map((profile, i) => {
    const { dashboard, rows } = buildMutualFundView(mfEntriesByProfile[i]);
    return { name: profile.name, kind: "mutual_fund", dashboard, rows, href: `/mutual-funds?profile=${profile.id}` };
  });
  const npsView = buildNpsView(npsEntries);
  entities.push({ name: "NPS", kind: "nps", dashboard: npsView.dashboard, rows: npsView.rows, href: "/nps" });

  const z = zerodhaNetWorth(zerodha, new Date().getFullYear());
  if (z.dashboard.latestMonth !== null) entities.push({ name: "Zerodha", kind: "zerodha", ...z, href: "/zerodha" });

  const monthlySip =
    mfEntriesByProfile.reduce((sum, entries) => sum + currentMonthlySip(entries), 0) + currentMonthlySip(npsEntries);
  return { entities, monthlySip };
}

export async function getNetWorthView(userId: string): Promise<NetWorthView & { monthlySip: number }> {
  const { entities, monthlySip } = await listNetWorthEntities(userId);
  return { ...computeNetWorthView(entities), monthlySip };
}
