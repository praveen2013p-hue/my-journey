import type { Market } from "./db/schema-types";

const EXCHANGE_TO_MARKET: Record<string, Market> = {
  NSE: "IN",
  BSE: "IN",
  NYSE: "US",
  NASDAQ: "US",
  AMEX: "US",
  CBOE: "US",
  // TradingView names Cboe's BZX venue "BATS" for many US stocks, and uses
  // NYSE Arca / NYSE American / OTC names for others (Dec 2026: 63 US
  // Stage 2 alerts were dropped because "BATS" wasn't listed).
  BATS: "US",
  CBOE_BZX: "US",
  NYSEARCA: "US",
  ARCA: "US",
  NYSEAMERICAN: "US",
  OTC: "US",
};

/** BRIEF.md §5: NSE/BSE -> IN; NYSE/NASDAQ/AMEX/CBOE/BATS/ARCA/OTC -> US. */
export function marketFromExchange(exchange: string): Market | null {
  return EXCHANGE_TO_MARKET[exchange.toUpperCase()] ?? null;
}
