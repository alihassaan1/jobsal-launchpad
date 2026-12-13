-- Admins can withdraw a private package offer that has not been paid.
-- The offer row is kept (quotations are never rewritten or deleted); its status
-- becomes 'revoked', and sync_client_package_invoice marks any invoice cancelled.
CREATE OR REPLACE FUNCTION public.admin_revoke_client_offer(_offer_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  UPDATE public.client_package_offers SET status = 'revoked'
  WHERE id = _offer_id AND status = 'offered';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only unpaid offers can be withdrawn';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_revoke_client_offer(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_client_offer(uuid) TO authenticated;

-- Withdraw the internal test offer ("Annual (TEST - do not pay)").
UPDATE public.client_package_offers SET status = 'revoked'
WHERE id = '57a1096a-de6b-4a30-8ea9-e05947862d77' AND status = 'offered';
