import { Text } from '@radix-ui/themes';
import type { Member } from './api/accounts';
import type { Policy } from './api/administration';
import { PolicyPicker } from './AdministrationFields';

// The installation migration provisions these as immutable built-in policies.
const presets = {
  review: {
    label: 'Review runs',
    description: 'View jobs, workflows, their runs and results.',
    role: 'viewer',
    policy: '00000000000000000000000015',
  },
  run: {
    label: 'Run workloads',
    description: 'Start or cancel jobs and workflows, follow their runs and read logs.',
    role: 'operator',
    policy: '00000000000000000000000016',
  },
  build: {
    label: 'Build workloads',
    description: 'Create, edit and run jobs and workflows, and read execution logs.',
    role: 'operator',
    policy: '00000000000000000000000017',
  },
  manage: {
    label: 'Manage members',
    description: 'Build workloads, send invitations and manage membership in this workspace.',
    role: 'admin',
    policy: '00000000000000000000000017',
  },
};

type Preset = keyof typeof presets;
export type WorkspaceAccess = {
  choice: Preset | 'custom';
  role: string;
  policies: string[];
};
export const defaultWorkspaceAccess: WorkspaceAccess = {
  choice: 'review',
  role: 'viewer',
  policies: [],
};

export function accessForMember(member: Member): WorkspaceAccess {
  const policies = member.policy_ids ?? [];
  const matching = (Object.keys(presets) as Preset[]).find(
    (key) =>
      policies.length === 1 &&
      policies[0] === presets[key].policy &&
      member.role === presets[key].role,
  );
  return { choice: matching ?? 'custom', role: member.role, policies };
}

export function workspaceAccessLabel(access: WorkspaceAccess) {
  if (access.choice !== 'custom') return presets[access.choice].label;
  if (access.role === 'admin') {
    return access.policies.includes('00000000000000000000000014')
      ? 'Workspace owner'
      : 'Workspace administrator';
  }
  return 'Existing access';
}

export function workspaceAccessGrant(access: WorkspaceAccess) {
  if (access.choice === 'custom') return { role: access.role, policy_ids: access.policies };
  const preset = presets[access.choice];
  return { role: preset.role, policy_ids: [preset.policy] };
}

export function WorkspaceAccessFields({
  access,
  onChange,
  policies,
  disabled,
  unavailable,
  loading,
  onRetry,
  onCreatePolicy,
  label,
}: {
  access: WorkspaceAccess;
  onChange(access: WorkspaceAccess): void;
  policies: Policy[];
  disabled: boolean;
  unavailable: boolean;
  loading: boolean;
  onRetry(): void;
  onCreatePolicy?(): void;
  label: string;
}) {
  return (
    <div className="workspace-access-fields">
      <label className="form-field">
        {label}
        <select
          aria-label={label}
          value={access.choice}
          disabled={disabled}
          onChange={(event) =>
            onChange({ ...access, choice: event.target.value as WorkspaceAccess['choice'] })
          }
        >
          {Object.entries(presets).map(([key, preset]) => (
            <option key={key} value={key}>
              {preset.label}
            </option>
          ))}
          <option value="custom">Custom policies</option>
        </select>
      </label>
      {access.choice === 'custom' ? (
        <>
          <label className="form-field">
            Workspace role
            <select
              aria-label="Workspace role"
              value={access.role}
              onChange={(event) => onChange({ ...access, role: event.target.value })}
              disabled={disabled}
            >
              <option value="viewer">Viewer</option>
              <option value="operator">Operator</option>
              <option value="admin">Administrator</option>
            </select>
          </label>
          <PolicyPicker
            policies={policies}
            selected={access.policies}
            onChange={(selected) => onChange({ ...access, policies: selected })}
            disabled={disabled}
            unavailable={unavailable}
            loading={loading}
            onRetry={onRetry}
            onCreate={onCreatePolicy}
            label="Workspace policies"
          />
          {!!access.policies.length && (
            <details className="admin-advanced">
              <summary>Review selected actions and scope</summary>
              {access.policies.map((id) => {
                const policy = policies.find((item) => item.id === id);
                return (
                  <div key={id} className="admin-invite-policy">
                    <Text as="p" weight="medium">
                      {policy?.name ?? id}
                    </Text>
                    {policy ? (
                      policy.document.statement.map((statement, index) => (
                        <div key={index}>
                          <p>
                            {statement.effect} {statement.action.join(', ')}
                          </p>
                          <ul>
                            {statement.resource.map((resource) => (
                              <li key={resource}>
                                <code>{resource}</code>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))
                    ) : (
                      <Text as="p" size="2">
                        Policy details are unavailable.
                      </Text>
                    )}
                  </div>
                );
              })}
            </details>
          )}
        </>
      ) : (
        <Text as="p" size="2" color="gray">
          {presets[access.choice].description}
        </Text>
      )}
    </div>
  );
}
