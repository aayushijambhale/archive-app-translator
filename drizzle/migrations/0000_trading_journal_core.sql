CREATE TABLE public.trading_risk_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  starting_capital numeric(28, 10) NOT NULL DEFAULT 0 CHECK (starting_capital >= 0),
  max_risk_percent numeric(8, 4) NOT NULL DEFAULT 1 CHECK (max_risk_percent > 0 AND max_risk_percent <= 100),
  max_daily_loss numeric(28, 10) CHECK (max_daily_loss IS NULL OR max_daily_loss >= 0),
  max_trade_risk numeric(28, 10) CHECK (max_trade_risk IS NULL OR max_trade_risk >= 0),
  max_portfolio_risk_percent numeric(8, 4) CHECK (max_portfolio_risk_percent IS NULL OR max_portfolio_risk_percent >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trading_risk_settings TO authenticated;
GRANT ALL ON public.trading_risk_settings TO service_role;
ALTER TABLE public.trading_risk_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own trading risk settings" ON public.trading_risk_settings FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  trade_code text NOT NULL,
  segment text NOT NULL CHECK (segment IN ('equity_cash', 'futures_options', 'crypto_spot', 'crypto_futures')),
  symbol text NOT NULL,
  instrument_name text,
  exchange text NOT NULL DEFAULT '',
  broker_name text,
  side text NOT NULL CHECK (side IN ('buy', 'sell')),
  product text NOT NULL DEFAULT 'delivery',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partially_closed', 'closed')),
  lot_size numeric(28, 10) NOT NULL DEFAULT 1 CHECK (lot_size > 0),
  contract_multiplier numeric(28, 10) NOT NULL DEFAULT 1 CHECK (contract_multiplier > 0),
  leverage numeric(28, 10) CHECK (leverage IS NULL OR leverage > 0),
  entry_at timestamptz NOT NULL DEFAULT now(),
  exit_at timestamptz,
  stop_loss numeric(28, 10),
  target_price numeric(28, 10),
  capital_allocated numeric(28, 10) CHECK (capital_allocated IS NULL OR capital_allocated >= 0),
  strategy text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trades_user_code_unique UNIQUE (user_id, trade_code)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trades TO authenticated;
GRANT ALL ON public.trades TO service_role;
ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own trades" ON public.trades FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX trades_user_entry_at_idx ON public.trades(user_id, entry_at DESC);
CREATE INDEX trades_user_status_idx ON public.trades(user_id, status);

CREATE TABLE public.trade_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  trade_id uuid NOT NULL REFERENCES public.trades(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('entry', 'exit')),
  quantity numeric(28, 10) NOT NULL CHECK (quantity > 0),
  price numeric(28, 10) NOT NULL CHECK (price > 0),
  fees numeric(28, 10) NOT NULL DEFAULT 0 CHECK (fees >= 0),
  executed_at timestamptz NOT NULL DEFAULT now(),
  exit_reason text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trade_executions TO authenticated;
GRANT ALL ON public.trade_executions TO service_role;
ALTER TABLE public.trade_executions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their trade executions" ON public.trade_executions FOR SELECT TO authenticated USING (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = auth.uid()));
CREATE POLICY "Users add their own trade executions" ON public.trade_executions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = auth.uid()));
CREATE POLICY "Users update their own trade executions" ON public.trade_executions FOR UPDATE TO authenticated USING (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = auth.uid())) WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = auth.uid()));
CREATE POLICY "Users delete their own trade executions" ON public.trade_executions FOR DELETE TO authenticated USING (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = auth.uid()));
CREATE INDEX trade_executions_trade_time_idx ON public.trade_executions(trade_id, executed_at, created_at);
CREATE INDEX trade_executions_user_id_idx ON public.trade_executions(user_id);

CREATE TABLE public.trading_journals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  trade_id uuid REFERENCES public.trades(id) ON DELETE SET NULL,
  entry_reasoning text,
  strategy_note text,
  market_conditions text,
  timeframe text,
  setup_quality smallint CHECK (setup_quality IS NULL OR setup_quality BETWEEN 1 AND 5),
  emotional_state text,
  entry_mistakes text,
  exit_mistakes text,
  lessons text,
  tags text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trading_journals TO authenticated;
GRANT ALL ON public.trading_journals TO service_role;
ALTER TABLE public.trading_journals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their own trading journals" ON public.trading_journals FOR SELECT TO authenticated USING (auth.uid() = user_id AND (trade_id IS NULL OR EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = auth.uid())));
CREATE POLICY "Users add their own trading journals" ON public.trading_journals FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND (trade_id IS NULL OR EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = auth.uid())));
CREATE POLICY "Users update their own trading journals" ON public.trading_journals FOR UPDATE TO authenticated USING (auth.uid() = user_id AND (trade_id IS NULL OR EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = auth.uid()))) WITH CHECK (auth.uid() = user_id AND (trade_id IS NULL OR EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = auth.uid())));
CREATE POLICY "Users delete their own trading journals" ON public.trading_journals FOR DELETE TO authenticated USING (auth.uid() = user_id AND (trade_id IS NULL OR EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = auth.uid())));
CREATE INDEX trading_journals_user_created_idx ON public.trading_journals(user_id, created_at DESC);
CREATE INDEX trading_journals_trade_id_idx ON public.trading_journals(trade_id);