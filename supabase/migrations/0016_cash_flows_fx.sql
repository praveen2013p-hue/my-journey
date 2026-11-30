-- Records the INR->USD conversion for a deposit (direct ask): the rupee
-- amount actually sent and the rate that day, same meaning as
-- us_trading_capital_entries.inr_amount/fx_rate before it. Reference-only -
-- `cash_flows.amount` (USD) is still the real cash flow the ledger uses;
-- these two are nullable and only meaningful on a 'deposit' row.
alter table cash_flows add column inr_amount numeric;
alter table cash_flows add column fx_rate numeric;
