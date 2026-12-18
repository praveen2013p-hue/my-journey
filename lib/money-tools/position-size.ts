/**
 * Position-size calculator: how many shares to buy so that if the stop is
 * hit you lose only the chosen % of capital. Plain rules, no surprises.
 */
export interface PositionInput {
  capital: number;
  /** % of capital you accept to lose if the stop is hit (e.g. 1). */
  riskPct: number;
  entry: number;
  stop: number;
  target?: number | null;
  /** Never put more than this % of capital in one stock. Null/0 = no cap. */
  maxPositionPct?: number | null;
  /** Round-trip cost per share (brokerage etc.), same currency. Optional. */
  costPerShare?: number | null;
  /** US fractional shares. */
  allowFractional?: boolean;
}

export interface PositionResult {
  ok: boolean;
  /** Why there is no answer, in plain words. */
  problem: string | null;
  direction: "long" | "short" | null;
  riskAmount: number;
  riskPerShare: number;
  stopDistancePct: number;
  qty: number;
  positionValue: number;
  positionPct: number;
  /** Money actually lost if the stop is hit with this qty. */
  actualRisk: number;
  actualRiskPct: number;
  rewardRisk: number | null;
  rewardAmount: number | null;
  /** What held the size back, if anything. */
  limitedBy: "risk" | "max_position" | "capital" | null;
  warnings: string[];
}

const EMPTY: PositionResult = {
  ok: false, problem: null, direction: null, riskAmount: 0, riskPerShare: 0, stopDistancePct: 0, qty: 0,
  positionValue: 0, positionPct: 0, actualRisk: 0, actualRiskPct: 0, rewardRisk: null, rewardAmount: null, limitedBy: null, warnings: [],
};

export function positionSize(i: PositionInput): PositionResult {
  const fail = (problem: string): PositionResult => ({ ...EMPTY, problem });
  if (!(i.capital > 0)) return fail("Enter your trading capital.");
  if (!(i.riskPct > 0)) return fail("Enter how much of your capital you can risk.");
  if (!(i.entry > 0)) return fail("Enter the price you want to buy at.");
  if (!(i.stop > 0)) return fail("Enter your stop-loss price.");
  if (i.entry === i.stop) return fail("Stop-loss can't be the same as the entry price.");

  const direction = i.stop < i.entry ? "long" : "short";
  const cost = Math.max(0, i.costPerShare ?? 0);
  const riskPerShare = Math.abs(i.entry - i.stop) + cost;
  const riskAmount = (i.capital * i.riskPct) / 100;
  const round = (n: number) => (i.allowFractional ? Math.floor(n * 100) / 100 : Math.floor(n));

  let qty = round(riskAmount / riskPerShare);
  let limitedBy: PositionResult["limitedBy"] = "risk";
  const capCap = i.maxPositionPct && i.maxPositionPct > 0 ? round((i.capital * i.maxPositionPct) / 100 / i.entry) : Infinity;
  if (capCap < qty) {
    qty = capCap;
    limitedBy = "max_position";
  }
  const affordable = round(i.capital / i.entry);
  if (direction === "long" && affordable < qty) {
    qty = affordable;
    limitedBy = "capital";
  }

  const positionValue = qty * i.entry;
  const actualRisk = qty * riskPerShare;
  const warnings: string[] = [];
  const stopDistancePct = (Math.abs(i.entry - i.stop) / i.entry) * 100;
  if (qty < 1 && !i.allowFractional) warnings.push("Even one share risks more than you chose. Pick a closer stop or a bigger risk %.");
  if (i.riskPct > 2) warnings.push("Risking more than 2% on one trade is aggressive.");
  if (stopDistancePct > 15) warnings.push("The stop is more than 15% away, so the size will be small.");
  if (stopDistancePct < 0.5) warnings.push("The stop is very tight and may be hit by normal noise.");

  let rewardRisk: number | null = null;
  let rewardAmount: number | null = null;
  if (i.target && i.target > 0) {
    const goodSide = direction === "long" ? i.target > i.entry : i.target < i.entry;
    if (goodSide) {
      rewardRisk = (Math.abs(i.target - i.entry) - cost) / riskPerShare;
      rewardAmount = qty * (Math.abs(i.target - i.entry) - cost);
      if (rewardRisk < 2) warnings.push("Reward is less than 2× the risk.");
    } else {
      warnings.push("The target is on the wrong side of your entry.");
    }
  }

  return {
    ok: qty > 0,
    problem: qty > 0 ? null : "Not even one share fits. Pick a closer stop or a bigger risk %.",
    direction, riskAmount, riskPerShare, stopDistancePct, qty, positionValue,
    positionPct: (positionValue / i.capital) * 100,
    actualRisk, actualRiskPct: (actualRisk / i.capital) * 100,
    rewardRisk, rewardAmount,
    limitedBy: qty > 0 ? limitedBy : null,
    warnings,
  };
}
