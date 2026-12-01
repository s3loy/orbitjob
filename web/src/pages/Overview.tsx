import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Flex, Heading, Text } from '@radix-ui/themes';
import { Link } from 'react-router-dom';
import {
  Activity,
  ChevronRight,
  GitBranch,
  Layers,
  Network,
  RefreshCw,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { useSession } from '../session';
import { ErrorState, Loading, PageHeading, PhaseBadge } from '../components';
import { runPhaseLabel, when } from '../format';
import { phases } from '../api/contracts';
import { namespaceCatalogKnown, workspaceID } from '../workspace';
import { WorkspaceReference } from '../WorkspaceReference';
import { useAdministrationAuthenticationError } from '../administration-state';
import { withCredential } from '../credential-requests';

function lastDay() {
  const now = Date.now();
  return {
    created_from: new Date(now - 86_400_000).toISOString(),
    created_before: new Date(now).toISOString(),
  };
}

const headlinePhases = ['Succeeded', 'Failed', 'Running'] as const;
const followUpPhases = ['CancelUnknown', 'ExecutionUnknown', 'CancelRequested'] as const;
const additionalPhases = [
  ...followUpPhases,
  ...phases.filter(
    (phase) =>
      !headlinePhases.some((headline) => headline === phase) &&
      !followUpPhases.some((followUp) => followUp === phase),
  ),
];

export function Overview() {
  const { client, generation, identity, mode, account, targetTenant } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const [bounds, setBounds] = useState(lastDay);
  const scope = workspaceID(identity, targetTenant);
  const needsEnvironment = Boolean(
    namespaceCatalogKnown(identity) && !identity?.workload_namespaces.length,
  );
  const access = useQuery({
    queryKey: ['overview-access', generation, scope],
    enabled: mode === 'live' && Boolean(scope) && !rejected,
    queryFn: () =>
      withCredential(client!, () =>
        client!.identity(
          [
            'job:Apply',
            'job:List',
            'workflow:Apply',
            'workflow:List',
            'instance:List',
            'check:List',
            'slo:List',
          ].map((action) => ({
            action,
            resource: `orbitjob:${scope}:*:${action.split(':')[0]}/*`,
          })),
        ),
      ),
  });
  function allowed(action: string) {
    if (mode === 'demo') return true;
    return access.data?.capabilities.find((result) => result.action === action)?.allowed;
  }
  const canCreateJob = !needsEnvironment && allowed('job:Apply') === true;
  const canCreateWorkflow = !needsEnvironment && allowed('workflow:Apply') === true;
  const actions: (readonly [string, string, LucideIcon] | null)[] = [
    canCreateJob
      ? ['/manifests/job', 'Create a job', Layers]
      : allowed('job:List') !== false
        ? ['/jobs', 'Open jobs', Layers]
        : null,
    canCreateWorkflow
      ? ['/manifests/workflow', 'Create a workflow', GitBranch]
      : allowed('workflow:List') !== false
        ? ['/workflows', 'Open workflows', GitBranch]
        : null,
  ];
  const monitoring: (readonly [string, string, LucideIcon])[] = [];
  if (allowed('check:List') === true) monitoring.push(['/checks', 'Open checks', Activity]);
  if (allowed('slo:List') === true) monitoring.push(['/slos', 'Open SLOs', Target]);
  const monitoringHome =
    monitoring.length > 0 &&
    !actions.some(Boolean) &&
    allowed('job:Apply') === false &&
    allowed('workflow:Apply') === false &&
    allowed('instance:List') === false;
  const shortcuts = monitoringHome ? monitoring : actions.filter((item) => item !== null);
  const showExecutions = !monitoringHome && !access.isLoading;
  const summary = useQuery({
    queryKey: ['overview-summary', generation, bounds],
    queryFn: () => withCredential(client!, () => client!.runSummary(bounds)),
    enabled: !rejected && showExecutions,
  });
  const recent = useQuery({
    queryKey: ['overview-recent', generation],
    queryFn: () => withCredential(client!, () => client!.runs({ limit: 5 })),
    enabled: !rejected && showExecutions,
  });
  const additionalCounts = additionalPhases.flatMap((phase) => {
    const count = summary.data?.phases[phase];
    return count !== undefined && BigInt(count) > 0n ? [{ phase, count }] : [];
  });
  function windowLink(phase?: string) {
    return `/runs?${new URLSearchParams({ ...bounds, ...(phase ? { phase } : {}) })}`;
  }

  if (rejected)
    return (
      <>
        <PageHeading title="Overview" />
        <ErrorState error={rejected} />
      </>
    );

  return (
    <>
      <PageHeading
        title="Overview"
        action={
          <Button
            size="2"
            variant="soft"
            disabled={summary.isFetching || recent.isFetching}
            onClick={() => {
              setBounds(lastDay());
              if (showExecutions) void recent.refetch();
              if (mode === 'live' && scope) void access.refetch();
            }}
          >
            <RefreshCw size={14} aria-hidden />
            Refresh
          </Button>
        }
      />
      {needsEnvironment && !monitoringHome && (
        <section className="overview-environment" aria-label="Execution setup needed">
          <Network size={18} aria-hidden />
          <div>
            <Heading as="h2" size="3">
              No execution namespace connected
            </Heading>
            <Text as="p" size="2" color="gray">
              A Kubernetes namespace must be assigned to this workspace before it can run jobs or
              workflows.
            </Text>
            {account?.user?.installation_admin ? (
              <Link to="/administration?panel=tenants" className="text-link">
                Review workspace setup
              </Link>
            ) : (
              scope && (
                <div className="overview-environment-reference">
                  <Text as="p" size="2">
                    Send this workspace ID to the person who installed OrbitJob.
                  </Text>
                  <WorkspaceReference value={scope} label="Workspace ID" />
                </div>
              )
            )}
          </div>
        </section>
      )}
      <div className="overview-content">
        {showExecutions && (
          <>
            <section
              className="overview-section overview-recent"
              aria-labelledby="overview-recent-title"
            >
              <Flex align="center" justify="between" gap="3" wrap="wrap" mb="3">
                <Heading id="overview-recent-title" as="h2" size="4" weight="medium">
                  Recent runs
                </Heading>
                <Link className="text-link" to="/runs">
                  View all runs
                </Link>
              </Flex>
              {recent.isPending ? (
                <Loading />
              ) : recent.error ? (
                <ErrorState error={recent.error} retry={() => void recent.refetch()} />
              ) : !recent.data.length ? (
                <div className="first-use">
                  <Heading as="h3" size="3" weight="medium">
                    No recorded runs
                  </Heading>
                </div>
              ) : (
                <ul className="recent-runs">
                  {recent.data.map((run) => (
                    <li key={String(run.id)}>
                      <Link to={`/runs/${run.id}`} className="overview-run-link">
                        <span>{run.source_name || `Run #${run.id}`}</span>
                        {run.source_name && (
                          <small>
                            Run #{run.id}
                            {run.source_namespace && ` · ${run.source_namespace}`}
                          </small>
                        )}
                      </Link>
                      <PhaseBadge phase={run.phase} />
                      <time dateTime={run.created_at}>{when(run.created_at)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="overview-section overview-outcomes" aria-label="Execution outcomes">
              <Heading as="h2" size="4" weight="medium" mb="1">
                Last 24 hours
              </Heading>
              <Text as="p" size="1" color="gray" mb="4">
                {when(bounds.created_from)} – {when(bounds.created_before)}
              </Text>
              {summary.isPending ? (
                <Loading />
              ) : summary.error ? (
                <ErrorState error={summary.error} retry={() => void summary.refetch()} />
              ) : (
                <>
                  <dl className="outcome-strip">
                    {[
                      { label: 'Recorded runs', count: summary.data.total, phase: undefined },
                      ...headlinePhases.map((phase) => ({
                        label: runPhaseLabel(phase),
                        count: summary.data.phases[phase] ?? 0,
                        phase,
                      })),
                    ].map(({ label, count, phase }) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>
                          {BigInt(count) > 0n ? (
                            <Link
                              className="overview-outcome-link"
                              aria-label={
                                phase
                                  ? `View ${label.toLowerCase()} runs in the displayed window`
                                  : 'View runs in the displayed window'
                              }
                              to={windowLink(phase)}
                            >
                              {count}
                            </Link>
                          ) : (
                            count
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {additionalCounts.length > 0 && (
                    <ul className="overview-additional-states" aria-label="Additional run states">
                      {additionalCounts.map(({ phase, count }) => (
                        <li key={phase}>
                          <Link className="overview-state-link" to={windowLink(phase)}>
                            <span>{runPhaseLabel(phase)}</span>
                            <span>{count}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>
          </>
        )}
        <section
          className="overview-section overview-shortcuts"
          aria-labelledby="overview-work-title"
        >
          <Flex align="center" justify="between" gap="3" wrap="wrap" mb="3">
            <Heading id="overview-work-title" as="h2" size="4" weight="medium">
              {monitoringHome ? 'Monitoring' : 'Workloads'}
            </Heading>
          </Flex>
          {shortcuts.length ? (
            <div className="workspace-actions">
              {shortcuts.map(([path, title, Icon], index) => (
                <Link
                  to={path}
                  className={`workspace-action${index === 0 ? ' workspace-action-primary' : ''}`}
                  key={path}
                >
                  <Icon size={18} aria-hidden className="workspace-action-icon" />
                  <Text as="span" size="2" weight="medium">
                    {title}
                  </Text>
                  <ChevronRight size={16} aria-hidden className="workspace-action-direction" />
                </Link>
              ))}
            </div>
          ) : (
            <Text as="p" size="2" color="gray">
              Your workspace access does not include jobs or workflows.
            </Text>
          )}
        </section>
      </div>
    </>
  );
}
