/**
 * Best-effort mapping from TradingView's own broad "Sector" classification
 * (22 categories, used by its stock-screener CSV exports) to this app's 28
 * NSE-sectoral-index names (lib/sector-map-seed.ts) - two genuinely
 * different taxonomies that don't line up 1:1 (TradingView classifies by
 * economic activity; this app's sectors are specific NSE indices). This is
 * deliberately an approximation for browsing ("click a sector, see its
 * stocks"), never a claim of official NSE index membership, which this app
 * has no data source for.
 *
 * A description-keyword override runs first for a handful of recognizable
 * segments (real estate, hotels/airlines, PSU rail, media) that TradingView
 * scatters across several of its own categories. After that, the three
 * largest/most mixed TradingView categories (Finance, Process industries,
 * Producer manufacturing - together over half of a typical NSE-stock
 * export) get their own keyword rules; every other category maps to one
 * best-fit sector.
 */

const PSU_BANKS = [
  "state bank of india",
  "punjab national bank",
  "bank of baroda",
  "canara bank",
  "union bank of india",
  "indian bank",
  "bank of india",
  "central bank of india",
  "indian overseas bank",
  "uco bank",
  "punjab & sind bank",
  "bank of maharashtra",
];

function lower(description: string): string {
  return description.toLowerCase();
}

function matchesAny(description: string, keywords: string[]): boolean {
  const text = lower(description);
  return keywords.some((k) => text.includes(k));
}

function isPsuBank(description: string): boolean {
  const text = lower(description);
  return PSU_BANKS.some((name) => text.includes(name));
}

function globalOverride(description: string): string | null {
  if (matchesAny(description, ["realty", "real estate", "properties", "developers"])) return "Realty";
  if (matchesAny(description, ["airlines", "airways", "resorts", "hotels", "hotel ltd", "tourism"])) return "Tourism";
  if (matchesAny(description, ["railway", "rail corp", "ircon", "irctc", "container corp"])) return "Railways PSU";
  if (matchesAny(description, ["television", "broadcasting", "entertainment network", "studios", "newspaper"]))
    return "Media";
  return null;
}

/** "Finance" - the single biggest, most mixed TradingView category - split by keyword. */
function mapFinance(description: string): string[] {
  if (matchesAny(description, ["housing finance", "home finance"])) return ["Housing"];
  if (matchesAny(description, ["bank"])) return [isPsuBank(description) ? "PSU Bank" : "Private Bank", "Bank"];
  if (
    matchesAny(description, [
      "asset management",
      "mutual fund",
      "depository",
      "stock exchange",
      "exchange ltd",
      "broking",
      "brokers",
    ])
  )
    return ["Capital Markets"];
  return ["Financial Svcs"];
}

/** "Process industries" - mostly commodity producers - split by keyword. */
function mapProcessIndustries(description: string): string[] {
  if (matchesAny(description, ["chemical", "fertiliser", "fertilizer", "agro chem", "pesticide"])) return ["Chemicals"];
  if (matchesAny(description, ["steel", "iron ore", "iron ltd", "copper", "aluminium", "aluminum", "zinc", "metal"]))
    return ["Metal"];
  if (matchesAny(description, ["petro", "refiner", "oil ltd", "oil limited", "oil corp", "gas ltd", "gas limited", "lng", "lpg"]))
    return ["Oil & Gas"];
  if (matchesAny(description, ["textile", "yarn", "spinning", "weaving"])) return ["Manufacturing"];
  return ["Commodities"];
}

/** "Producer manufacturing" - mostly industrial/capital-goods makers - split by keyword. */
function mapProducerManufacturing(description: string): string[] {
  if (matchesAny(description, ["electric vehicle", "ev ltd", "ev limited"])) return ["EV & New Auto"];
  if (matchesAny(description, ["motor", "auto ltd", "auto limited", "automobile", "tractor", "tyre", "tire"]))
    return ["Auto"];
  if (matchesAny(description, ["pharma", "drug", "laborator", "formulation"])) return ["Pharma"];
  if (matchesAny(description, ["defence", "defense", "aerospace", "ordnance"])) return ["Defence"];
  return ["Manufacturing"];
}

const SIMPLE_MAP: Record<string, string> = {
  "Non-energy minerals": "Metal",
  "Technology services": "IT",
  "Consumer non-durables": "FMCG",
  "Health technology": "Pharma",
  "Industrial services": "Infrastructure",
  "Consumer durables": "Cons Durables",
  "Consumer services": "Consumption",
  "Distribution services": "Infrastructure",
  "Commercial services": "Consumption",
  "Electronic technology": "IT",
  Transportation: "Infrastructure",
  "Retail trade": "Consumption",
  Utilities: "Energy",
  "Health services": "Healthcare",
  "Energy minerals": "Oil & Gas",
  Communications: "Digital",
  Miscellaneous: "Manufacturing",
  Government: "PSE",
};

/**
 * Maps one TradingView-classified stock to the app sector(s) it should
 * appear under (a bank appears under both "Bank" and its PSU/Private
 * sub-sector, same as how a real bank sits in both the broad Nifty Bank
 * index and its ownership-specific one). Returns an empty array for a
 * blank/unrecognized TradingView sector - never a guess.
 */
export function mapTradingViewStockToAppSectors(tvSector: string, description: string): string[] {
  const sector = tvSector.trim();
  if (!sector) return [];

  const override = globalOverride(description);
  if (override) return [override];

  if (sector === "Finance") return mapFinance(description);
  if (sector === "Process industries") return mapProcessIndustries(description);
  if (sector === "Producer manufacturing") return mapProducerManufacturing(description);

  const mapped = SIMPLE_MAP[sector];
  return mapped ? [mapped] : [];
}
