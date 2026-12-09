import { listMutualFundProfiles } from "@/lib/db/mutual-fund-profiles";
import { listMutualFundEntries } from "@/lib/db/mutual-funds";
import { listNpsEntries } from "@/lib/db/nps";
import { buildMutualFundView } from "@/lib/mutual-fund-stats";
import { computeNetWorthView, type NetWorthEntity, type NetWorthView } from "@/lib/net-worth-stats";
import { buildNpsView } from "@/lib/nps-stats";

/** Every Mutual Fund profile + NPS combined - shared by the Net Worth page and the Dashboard's wealth brief. */
export async function getNetWorthView(userId: string): Promise<NetWorthView> {
  const [profiles, npsEntries] = await Promise.all([listMutualFundProfiles(userId), listNpsEntries(userId)]);
  const mfEntriesByProfile = await Promise.all(profiles.map((profile) => listMutualFundEntries(userId, profile.id)));

  const entities: NetWorthEntity[] = profiles.map((profile, i) => {
    const { dashboard, rows } = buildMutualFundView(mfEntriesByProfile[i]);
    return { name: profile.name, kind: "mutual_fund", dashboard, rows, href: `/mutual-funds?profile=${profile.id}` };
  });
  const npsView = buildNpsView(npsEntries);
  entities.push({ name: "NPS", kind: "nps", dashboard: npsView.dashboard, rows: npsView.rows, href: "/nps" });

  return computeNetWorthView(entities);
}
