CREATE TABLE public.trading_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN ('trade', 'execution', 'journal')),
  entity_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.trading_audit_logs TO authenticated;
GRANT ALL ON public.trading_audit_logs TO service_role;
ALTER TABLE public.trading_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their own trading audit history" ON public.trading_audit_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX trading_audit_user_created_idx ON public.trading_audit_logs(user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.capture_trading_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_entity_id uuid;
  v_before jsonb;
  v_after jsonb;
  v_entity text := TG_ARGV[0];
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_user_id := OLD.user_id;
    v_entity_id := OLD.id;
    v_before := to_jsonb(OLD);
  ELSIF TG_OP = 'UPDATE' THEN
    v_user_id := NEW.user_id;
    v_entity_id := NEW.id;
    v_before := to_jsonb(OLD);
    v_after := to_jsonb(NEW);
  ELSE
    v_user_id := NEW.user_id;
    v_entity_id := NEW.id;
    v_after := to_jsonb(NEW);
  END IF;

  INSERT INTO public.trading_audit_logs (user_id, entity_type, entity_id, action, before_data, after_data)
  VALUES (v_user_id, v_entity, v_entity_id, lower(TG_OP), v_before, v_after);

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trades_audit_changes AFTER INSERT OR UPDATE OR DELETE ON public.trades
FOR EACH ROW EXECUTE FUNCTION public.capture_trading_audit('trade');
CREATE TRIGGER executions_audit_changes AFTER INSERT OR UPDATE OR DELETE ON public.trade_executions
FOR EACH ROW EXECUTE FUNCTION public.capture_trading_audit('execution');
CREATE TRIGGER journals_audit_changes AFTER INSERT OR UPDATE OR DELETE ON public.trading_journals
FOR EACH ROW EXECUTE FUNCTION public.capture_trading_audit('journal');