CREATE OR REPLACE FUNCTION public.create_trade_with_entry(
  p_trade jsonb,
  p_quantity numeric,
  p_price numeric,
  p_fees numeric DEFAULT 0
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_trade_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required';
  END IF;
  IF p_quantity <= 0 OR p_price <= 0 OR p_fees < 0 THEN
    RAISE EXCEPTION 'Entry quantity and price must be positive and fees cannot be negative';
  END IF;

  INSERT INTO public.trades (
    user_id, trade_code, segment, symbol, instrument_name, exchange, broker_name,
    side, product, status, lot_size, contract_multiplier, leverage, entry_at,
    stop_loss, target_price, capital_allocated, strategy, notes
  ) VALUES (
    v_user_id,
    p_trade->>'trade_code',
    p_trade->>'segment',
    upper(p_trade->>'symbol'),
    NULLIF(p_trade->>'instrument_name', ''),
    COALESCE(p_trade->>'exchange', ''),
    NULLIF(p_trade->>'broker_name', ''),
    p_trade->>'side',
    COALESCE(NULLIF(p_trade->>'product', ''), 'delivery'),
    'open',
    COALESCE(NULLIF(p_trade->>'lot_size', '')::numeric, 1),
    COALESCE(NULLIF(p_trade->>'contract_multiplier', '')::numeric, 1),
    NULLIF(p_trade->>'leverage', '')::numeric,
    COALESCE(NULLIF(p_trade->>'entry_at', '')::timestamptz, now()),
    NULLIF(p_trade->>'stop_loss', '')::numeric,
    NULLIF(p_trade->>'target_price', '')::numeric,
    NULLIF(p_trade->>'capital_allocated', '')::numeric,
    NULLIF(p_trade->>'strategy', ''),
    NULLIF(p_trade->>'notes', '')
  ) RETURNING id INTO v_trade_id;

  INSERT INTO public.trade_executions (user_id, trade_id, kind, quantity, price, fees, executed_at)
  VALUES (
    v_user_id,
    v_trade_id,
    'entry',
    p_quantity,
    p_price,
    p_fees,
    COALESCE(NULLIF(p_trade->>'entry_at', '')::timestamptz, now())
  );

  RETURN v_trade_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_trade_with_entry(jsonb, numeric, numeric, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_trade_with_entry(jsonb, numeric, numeric, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_trade_exit(
  p_trade_id uuid,
  p_quantity numeric,
  p_price numeric,
  p_fees numeric DEFAULT 0,
  p_executed_at timestamptz DEFAULT now(),
  p_exit_reason text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_trade public.trades%ROWTYPE;
  v_open_quantity numeric;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required';
  END IF;
  IF p_quantity <= 0 OR p_price <= 0 OR p_fees < 0 THEN
    RAISE EXCEPTION 'Exit quantity and price must be positive and fees cannot be negative';
  END IF;

  SELECT * INTO v_trade
  FROM public.trades
  WHERE id = p_trade_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trade not found';
  END IF;
  IF v_trade.status = 'closed' THEN
    RAISE EXCEPTION 'Trade is already closed';
  END IF;

  SELECT COALESCE(SUM(CASE WHEN kind = 'entry' THEN quantity ELSE -quantity END), 0)
  INTO v_open_quantity
  FROM public.trade_executions
  WHERE trade_id = p_trade_id AND user_id = v_user_id;

  IF p_quantity > v_open_quantity THEN
    RAISE EXCEPTION 'Exit quantity exceeds the remaining open quantity';
  END IF;

  INSERT INTO public.trade_executions (user_id, trade_id, kind, quantity, price, fees, executed_at, exit_reason)
  VALUES (v_user_id, p_trade_id, 'exit', p_quantity, p_price, p_fees, p_executed_at, p_exit_reason);

  IF p_quantity = v_open_quantity THEN
    UPDATE public.trades SET status = 'closed', exit_at = p_executed_at, updated_at = now()
    WHERE id = p_trade_id AND user_id = v_user_id;
  ELSE
    UPDATE public.trades SET status = 'partially_closed', updated_at = now()
    WHERE id = p_trade_id AND user_id = v_user_id;
  END IF;

  RETURN p_trade_id;
END;
$$;
REVOKE ALL ON FUNCTION public.record_trade_exit(uuid, numeric, numeric, numeric, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_trade_exit(uuid, numeric, numeric, numeric, timestamptz, text) TO authenticated;