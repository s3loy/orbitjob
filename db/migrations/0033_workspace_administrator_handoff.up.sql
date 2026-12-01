BEGIN;

CREATE FUNCTION public.orbitjob_guard_workspace_administrator()
RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
    -- The identity write already locks the installation row. Keep the check
    -- inside that write so two concurrent departures cannot both proceed.
    IF EXISTS (
        SELECT 1 FROM public.tenants
        WHERE id = OLD.tenant_id AND status = 'active'
    ) AND EXISTS (
        SELECT 1 FROM public.account_users
        WHERE id = OLD.user_id AND status = 'active'
            AND NOT public.orbitjob_password_setup_pending(id)
    ) AND NOT EXISTS (
        SELECT 1 FROM public.account_memberships AS member
        JOIN public.account_users AS successor ON successor.id = member.user_id
        WHERE member.tenant_id = OLD.tenant_id AND member.user_id <> OLD.user_id
            AND member.role = 'admin' AND member.status = 'active'
            AND successor.status = 'active'
            AND NOT public.orbitjob_password_setup_pending(successor.id)
    ) THEN
        RAISE EXCEPTION 'last active workspace administrator' USING ERRCODE = 'OJ413';
    END IF;
    RETURN NEW;
END;
$$;

ALTER FUNCTION public.orbitjob_guard_workspace_administrator() OWNER TO orbitjob_table_owner;
REVOKE ALL ON FUNCTION public.orbitjob_guard_workspace_administrator() FROM PUBLIC;

CREATE TRIGGER workspace_administrator_handoff
    BEFORE UPDATE OF role, status ON public.account_memberships
    FOR EACH ROW WHEN (OLD.role = 'admin' AND OLD.status = 'active'
        AND (NEW.role <> 'admin' OR NEW.status <> 'active'))
    EXECUTE FUNCTION public.orbitjob_guard_workspace_administrator();

COMMIT;
