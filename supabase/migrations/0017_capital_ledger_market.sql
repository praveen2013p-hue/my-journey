alter table cash_flows add column market text not null default 'US' check (market in ('IN', 'US'));
alter table trade_executions add column market text not null default 'US' check (market in ('IN', 'US'));

create index cash_flows_user_market_idx on cash_flows (user_id, market);
create index trade_executions_user_market_idx on trade_executions (user_id, market);
