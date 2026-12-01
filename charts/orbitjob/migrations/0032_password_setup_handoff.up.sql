BEGIN;

CREATE INDEX installation_audit_account_password
    ON public.installation_audit_events (resource_id, event_type)
    WHERE event_type IN ('account.created', 'account.password_reset',
        'account.password_changed', 'installation.claimed');

-- Direct provisioning writes account.created with an undisclosed random
-- initial password. Successful setup, password changes and installation
-- recovery write a credential event in the same transaction as the new hash.
-- The audit evidence survives expiry and cleanup of the one-time capability.
CREATE FUNCTION public.orbitjob_password_setup_pending(account_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.installation_audit_events
        WHERE resource_id = account_id AND event_type = 'account.created'
    ) AND NOT EXISTS (
        SELECT 1 FROM public.installation_audit_events
        WHERE resource_id = account_id AND event_type IN (
            'account.password_reset', 'account.password_changed', 'installation.claimed'
        )
    );
$$;

ALTER FUNCTION public.orbitjob_password_setup_pending(TEXT) OWNER TO orbitjob_table_owner;
REVOKE ALL ON FUNCTION public.orbitjob_password_setup_pending(TEXT) FROM PUBLIC;

CREATE FUNCTION public.orbitjob_identity_password_handoff(op TEXT, input JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    result JSONB;
BEGIN
    IF op = 'users' THEN
        SELECT COALESCE(jsonb_agg(entry.value || jsonb_build_object(
            'password_setup_pending', public.orbitjob_password_setup_pending(entry.value->>'id')
        ) ORDER BY entry.position), '[]'::jsonb) INTO result
        FROM jsonb_array_elements(public.orbitjob_identity(op, input))
            WITH ORDINALITY AS entry(value, position);
        RETURN result;
    ELSIF op = 'issue_reset' THEN
        -- Preserve installation authorization and serialization with password
        -- redemption. Issuing a new link invalidates the previous one.
        result := public.orbitjob_identity(op, input);
        RETURN result || jsonb_build_object(
            'password_setup_pending', public.orbitjob_password_setup_pending(input->>'target_id')
        );
    END IF;
    RAISE EXCEPTION 'unsupported password handoff operation' USING ERRCODE = 'OJ400';
END;
$$;

ALTER FUNCTION public.orbitjob_identity_password_handoff(TEXT, JSONB) OWNER TO orbitjob_table_owner;
REVOKE ALL ON FUNCTION public.orbitjob_identity_password_handoff(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.orbitjob_identity_password_handoff(TEXT, JSONB) TO orbitjob_admin;

COMMIT;
