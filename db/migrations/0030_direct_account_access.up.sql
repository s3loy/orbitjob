BEGIN;

-- The installation identity owner performs both operations through this
-- closed interface. Admin receives execute permission only. The owner bypasses
-- identity table RLS and explicitly checks the current session, installation
-- administrator status or target workspace membership as appropriate.
CREATE FUNCTION public.orbitjob_identity_account_access(op TEXT, input JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    caller public.account_users%ROWTYPE;
    target public.account_users%ROWTYPE;
    current_session public.account_sessions%ROWTYPE;
    capability public.account_capabilities%ROWTYPE;
    membership public.account_memberships%ROWTYPE;
    workspace_id TEXT;
    requested_grant JSONB;
BEGIN
    IF op IS NULL OR op NOT IN ('provision_account', 'add_workspace_member') THEN
        RAISE EXCEPTION 'unsupported account operation' USING ERRCODE = 'OJ400';
    END IF;

    PERFORM public.orbitjob_identity('lock', NULL);
    SELECT * INTO current_session FROM public.account_sessions
        WHERE id = input->>'session_id' AND expires_at > clock_timestamp();
    IF NOT FOUND THEN
        RAISE EXCEPTION 'authentication required' USING ERRCODE = 'OJ401';
    END IF;
    SELECT * INTO caller FROM public.account_users
        WHERE id = current_session.user_id AND status = 'active';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'authentication required' USING ERRCODE = 'OJ401';
    END IF;
    IF current_session.recent_auth_at < clock_timestamp() - INTERVAL '15 minutes' THEN
        RAISE EXCEPTION 'recent password required' USING ERRCODE = 'OJ428';
    END IF;

    IF op = 'provision_account' THEN
        IF NOT caller.installation_admin THEN
            RAISE EXCEPTION 'installation administrator required' USING ERRCODE = 'OJ403';
        END IF;
        INSERT INTO public.account_users (id, username, display_name, password_hash)
            VALUES (input->>'user_id', input->>'username', input->>'display_name', input->>'password_hash')
            RETURNING * INTO target;
        INSERT INTO public.account_capabilities (id, token_hash, kind, user_id, issued_by, expires_at)
            VALUES (input->>'capability_id', input->>'token_hash', 'reset', target.id, caller.id,
                    clock_timestamp() + INTERVAL '1 hour')
            RETURNING * INTO capability;
        INSERT INTO public.installation_audit_events (actor_id, event_type, resource_id)
            VALUES (caller.id, 'account.created', target.id), (caller.id, 'account.reset_issued', target.id);
        RETURN jsonb_build_object('user', to_jsonb(target) - 'password_hash',
            'password_setup', jsonb_build_object('id', capability.id, 'expires_at', capability.expires_at));
    END IF;

    requested_grant := input->'grant';
    workspace_id := requested_grant->>'tenant_id';
    IF NOT EXISTS (
        SELECT 1 FROM public.account_memberships AS member
        JOIN public.tenants AS tenant ON tenant.id = member.tenant_id
        WHERE member.tenant_id = workspace_id AND member.user_id = caller.id
            AND member.status = 'active' AND member.role = 'admin' AND tenant.status = 'active'
    ) THEN
        RAISE EXCEPTION 'workspace administrator required' USING ERRCODE = 'OJ403';
    END IF;
    PERFORM public.orbitjob_identity('grant_documents', requested_grant);
    SELECT * INTO target FROM public.account_users
        WHERE username = requested_grant->>'username' AND status = 'active';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'no active account with that username' USING ERRCODE = 'OJ404';
    END IF;

    INSERT INTO public.account_memberships (tenant_id, user_id, role, boundary_policy_id)
        VALUES (workspace_id, target.id, requested_grant->>'role',
                nullif(requested_grant->>'boundary_policy_id', ''))
        RETURNING * INTO membership;
    INSERT INTO public.account_membership_policies (tenant_id, user_id, policy_id)
        SELECT workspace_id, target.id, jsonb_array_elements_text(requested_grant->'policy_ids');
    INSERT INTO public.audit_events (tenant_id, actor_type, actor_id, event_type, resource_type, resource_id, diff)
        VALUES (workspace_id, 'user', caller.id, 'membership.created', 'membership', target.id,
                jsonb_build_object('role', membership.role));
    RETURN to_jsonb(membership) || jsonb_build_object('user', to_jsonb(target) - 'password_hash',
        'policy_ids', requested_grant->'policy_ids');
END;
$$;

ALTER FUNCTION public.orbitjob_identity_account_access(TEXT, JSONB) OWNER TO orbitjob_table_owner;
REVOKE ALL ON FUNCTION public.orbitjob_identity_account_access(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.orbitjob_identity_account_access(TEXT, JSONB) TO orbitjob_admin;

COMMIT;
