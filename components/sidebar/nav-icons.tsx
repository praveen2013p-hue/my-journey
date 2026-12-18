import {
  BellIcon,
  InMarketBusinessIcon,
  MoneyToolsIcon,
  MutualFundIcon,
  NetWorthIcon,
  NpsIcon,
  ProvidentFundIcon,
  PersonalSpaceIcon,
  SectorsIcon,
  UsMarketBusinessIcon,
  VaultIcon,
  WatchlistIcon,
  ZerodhaIcon,
} from "@/components/icons";
import type { NavItemId } from "@/lib/nav-layout";

/** Icon components paired with each draggable item id - kept separate from `lib/nav-layout.ts`'s plain-data registry so that file stays safely importable from server code (`lib/db/settings.ts`) without pulling in React components. */
export const ICON_BY_ITEM_ID: Record<NavItemId, React.ComponentType<React.SVGProps<SVGSVGElement>>> = {
  sectors: SectorsIcon,
  watchlist: WatchlistIcon,
  tv_alerts: BellIcon,
  us_market_business: UsMarketBusinessIcon,
  in_market_business: InMarketBusinessIcon,
  net_worth: NetWorthIcon,
  mutual_funds: MutualFundIcon,
  nps: NpsIcon,
  personal_space: PersonalSpaceIcon,
  vault: VaultIcon,
  zerodha: ZerodhaIcon,
  provident_fund: ProvidentFundIcon,
  money_tools: MoneyToolsIcon,
};
