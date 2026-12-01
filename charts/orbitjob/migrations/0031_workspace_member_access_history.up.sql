BEGIN;

-- Read only the stored membership updates of one existing member. Keep the
-- account tables and the audit payload behind the identity database boundary.
CREATE FUNCTION public.orbitjob_identity_member_access_history(op TEXT, input JSONB)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    caller_id CHAR(26);
    confirmed_at TIMESTAMPTZ;
    workspace_id TEXT := input->>'tenant_id';
    member_id TEXT := input->>'target_id';
BEGIN
    IF op IS DISTINCT FROM 'member_access_history' THEN
        RAISE EXCEPTION 'unsupported account operation' USING ERRCODE = 'OJ400';
    END IF;
    SELECT caller.id, session.recent_auth_at INTO caller_id, confirmed_at
        FROM public.account_sessions AS session
        JOIN public.account_users AS caller ON caller.id = session.user_id
        WHERE session.id = input->>'session_id' AND caller.status = 'active'
            AND session.expires_at > statement_timestamp();
    IF NOT FOUND THEN
        RAISE EXCEPTION 'authentication required' USING ERRCODE = 'OJ401';
    END IF;
    IF confirmed_at < statement_timestamp() - INTERVAL '15 minutes' THEN
        RAISE EXCEPTION 'recent password required' USING ERRCODE = 'OJ428';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.account_memberships AS membership
        JOIN public.tenants AS workspace ON workspace.id = membership.tenant_id
        WHERE membership.tenant_id = workspace_id AND membership.user_id = caller_id
            AND membership.status = 'active' AND membership.role = 'admin'
            AND workspace.status = 'active'
    ) THEN
        RAISE EXCEPTION 'workspace administrator required' USING ERRCODE = 'OJ403';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.account_memberships AS membership
        WHERE membership.tenant_id = workspace_id AND membership.user_id = member_id
    ) THEN
        RAISE EXCEPTION 'workspace member not found' USING ERRCODE = 'OJ404';
    END IF;

    RETURN (
        WITH recent AS (
            SELECT event.id, event.created_at, actor.username,
                event.diff ?| ARRAY['role', 'policy_ids', 'boundary_policy_id'] AS recorded_access,
                CASE WHEN event.diff->>'role' IN ('admin', 'operator', 'viewer')
                    THEN event.diff->>'role' END AS role,
                CASE WHEN event.diff->>'status' IN ('active', 'disabled')
                    THEN event.diff->>'status' END AS status
            FROM public.audit_events AS event
            LEFT JOIN public.account_users AS actor ON event.actor_type = 'user' AND actor.id = event.actor_id
            WHERE event.tenant_id = workspace_id AND event.resource_id = member_id
                AND event.resource_type = 'membership' AND event.event_type = 'membership.updated'
            ORDER BY event.created_at DESC, event.id DESC
            LIMIT 21
        ), page AS (
            SELECT * FROM recent ORDER BY created_at DESC, id DESC LIMIT 20
        )
        SELECT jsonb_build_object(
            'items', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                'id', id::text, 'created_at', created_at, 'actor_username', username,
                'recorded_access', recorded_access, 'role', role, 'status', status
            )) ORDER BY created_at DESC, id DESC), '[]'::jsonb),
            'has_more', (SELECT count(*) > 20 FROM recent)
        ) FROM page
    );
END;
$$;

ALTER FUNCTION public.orbitjob_identity_member_access_history(TEXT, JSONB) OWNER TO orbitjob_table_owner;
REVOKE ALL ON FUNCTION public.orbitjob_identity_member_access_history(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.orbitjob_identity_member_access_history(TEXT, JSONB) TO orbitjob_admin;

COMMIT;
