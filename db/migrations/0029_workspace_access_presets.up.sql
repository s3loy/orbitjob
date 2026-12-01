-- Presets for Console membership. Existing policies and membership grants
-- keep their identities so upgrading does not change effective access.
WITH actions AS (
  SELECT
    ARRAY['job:Get', 'job:List', 'workflow:Get', 'workflow:List', 'instance:Get', 'instance:List'] AS review,
    ARRAY['job:Trigger', 'workflow:Trigger', 'instance:Cancel', 'instance:ReadLogs'] AS operate,
    ARRAY['job:Apply', 'workflow:Apply', 'job:RecoverDraft', 'workflow:RecoverDraft'] AS build
), presets AS (
  SELECT '00000000000000000000000015' AS id, 'WorkspaceRunReview' AS name,
    'Read Job and Workflow definitions and their run histories.' AS description, review AS actions
  FROM actions
  UNION ALL
  SELECT '00000000000000000000000016', 'WorkspaceWorkloadRunner',
    'Start and cancel Job and Workflow runs and read their logs.', review || operate
  FROM actions
  UNION ALL
  SELECT '00000000000000000000000017', 'WorkspaceWorkloadAuthor',
    'Create, edit and run Jobs and Workflows and read their logs.', review || operate || build
  FROM actions
)
INSERT INTO policies (id, tenant_id, name, description, document)
SELECT id, NULL, name, description, jsonb_build_object(
  'version', '1', 'statement', jsonb_build_array(jsonb_build_object(
    'effect', 'Allow', 'action', to_jsonb(actions), 'resource', jsonb_build_array('orbitjob:self:*:*/*')
  ))
)
FROM presets;
