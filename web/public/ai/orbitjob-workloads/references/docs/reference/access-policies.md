> Repository source: docs/reference/access-policies.md. References marked repository require a source checkout.

# Access policy reference

OrbitJob evaluates a policy against an action and a target resource. For
example, a credential may list jobs yet lack permission to trigger a job or
read its logs. To assign policies to workspace members or API keys, follow
[Manage access](../tasks/manage-access.md). Kubernetes namespace access and
database credentials are provisioned separately.

## Documents and statements

A policy document accepts a `version` string and requires a nonempty `statement` array. Each statement
has `effect` (`Allow` or `Deny`), a nonempty `action` array and a nonempty
`resource` array. Field names are exact lowercase names; unknown fields,
duplicate keys and unsupported document structures are rejected. There is no
arbitrary condition-language field.

This tenant-authored policy grants read access to Jobs and Runs. Use the
literal `self` in the tenant segment of every resource pattern. OrbitJob
resolves it to the policy's tenant when evaluating a request.

```json
{
  "version": "1",
  "statement": [
    {
      "effect": "Allow",
      "action": ["job:List", "job:Get", "instance:List", "instance:Get"],
      "resource": [
        "orbitjob:self:*:job/*",
        "orbitjob:self:*:instance/*"
      ]
    }
  ]
}
```

This example grants neither execution nor log access. Use the declared action
for every operation; `job:Trigger`, `instance:Cancel`, `instance:ReadLogs` and
`instance:DeleteLogs` are separate capabilities. Tenant-authored policies use
supported exact actions. Platform presets can carry wildcard actions; a tenant
cannot obtain their authority by copying such a document.

## Resource patterns

The resource shape is `orbitjob:<tenant>:<group>:<type>/<id>`. Each segment must
be present. `*` matches an entire segment; it is not a substring pattern.
A legacy empty group segment also matches all groups. Use explicit group
patterns for new policies when supported by the operation.

Target scope is resolved by the server from authenticated identity and persisted
resource ownership. A caller cannot supply an arbitrary target ARN to bypass a
route's resolver. Group-bound credentials are rejected by routes that do not
support group restrictions, including ordinary Job/Instance/Workflow and typed
definition operations. Functions have their own persisted group scope.

## Evaluation and delegation

An action requires a matching Allow. A matching Deny overrides it, and a
permission boundary can further restrict it. A boundary alone grants nothing.
When delegating a policy, membership or API key, you can delegate only access
within your own effective permissions and boundary. OrbitJob rejects the
request if it cannot establish that the proposed access fits those limits.

A platform credential must select the authorized target tenant on tenant-data
routes. A tenant credential remains bound to its own tenant. Workspace discovery
and installation-administrator status grant no implicit workload capability.
Check each operation's action and actual parent resource; use
`/api/v1/identity` for authenticated identity and supported permission inspection.
A positive permission decision is not proof that the resource exists.

Read the security boundaries (repository: `../../SECURITY.md`) before delegating policy or
API-key administration. Recheck a denied action against explicit Deny, resource
group, boundary and the selected workspace; changing role labels cannot bypass
them.
