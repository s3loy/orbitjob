import { useState, type ReactNode } from 'react';
import { Button, Flex, Text, TextField } from '@radix-ui/themes';
import { Link, useSearchParams } from 'react-router-dom';
import { administrationWorkspaceSwitchLocked } from './administration-state';
import { copyText } from './clipboard';
import { ErrorState, PageHeading } from './components';
import { useSession } from './session';
import { workspaceID, workspaceName } from './workspace';

const backLinks = {
  Job: { to: '/jobs', label: 'Jobs' },
  Run: { to: '/runs', label: 'Runs' },
  Alert: { to: '/slo-alerts', label: 'Alerts' },
  Checks: { to: '/checks', label: 'Checks' },
  'Check result': { to: '/checks', label: 'Checks' },
  invocation: { to: '/functions', label: 'Functions' },
};
type Subject = keyof typeof backLinks;

export function WorkspaceLinkGuard({
  subject,
  children,
}: {
  subject: Subject;
  children: ReactNode;
}) {
  const [params] = useSearchParams();
  const session = useSession();
  const requested = params.getAll('workspace');
  if (requested.length) {
    const target =
      requested.length === 1
        ? session.account?.workspaces.find((workspace) => workspace.id === requested[0])
        : undefined;
    if (!target || target.id !== workspaceID(session.identity, session.targetTenant)) {
      return <SharedWorkspaceLink target={target} subject={subject} />;
    }
  }
  return children;
}

export function SharedWorkspaceLink({
  target,
  subject,
}: {
  target?: { id: string; name: string };
  subject: Subject;
}) {
  const session = useSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error>();
  const current = workspaceName(session.identity, session.targetTenant);
  async function openWorkspace() {
    if (!target || !session.selectTenant || pending) return;
    setError(undefined);
    setPending(true);
    try {
      if (session.client && administrationWorkspaceSwitchLocked(session.client)) {
        throw new Error(
          'Finish pending access changes and save or discard revealed credentials before switching workspaces.',
        );
      }
      await session.selectTenant(target.id);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause : new Error('Could not open the requested workspace.'),
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <PageHeading
        title={
          target
            ? `Open shared ${subject}`
            : `${subject === 'invocation' ? 'Invocation' : subject} link unavailable`
        }
      />
      <Text as="p" size="2">
        {target ? (
          <>
            This {subject} link is for <strong>{target.name}</strong>. Your current workspace is{' '}
            <strong>{current}</strong>.
          </>
        ) : (
          'The workspace specified by this link is unavailable to your account.'
        )}
      </Text>
      <Flex gap="3" mt="3" wrap="wrap">
        {target && (
          <Button disabled={pending} onClick={() => void openWorkspace()}>
            {pending ? 'Opening workspace…' : `Open ${target.name}`}
          </Button>
        )}
        <Button variant="outline" asChild>
          <Link to={backLinks[subject].to}>Back to {backLinks[subject].label}</Link>
        </Button>
      </Flex>
      {error && <ErrorState error={error} />}
    </>
  );
}

export function CopyWorkspaceLink({
  workspace,
  subject,
  description,
}: {
  workspace: string;
  subject: Exclude<Subject, 'Checks'>;
  description?: string;
}) {
  const [copied, setCopied] = useState<boolean>();
  const link = description ?? `${subject} link`;
  const label = link[0].toUpperCase() + link.slice(1);
  const url = new URL(window.location.href);
  url.searchParams.set('workspace', workspace);
  async function copy() {
    setCopied(await copyText(url.href));
  }
  return (
    <>
      <Button size="1" variant="outline" color="gray" onClick={() => void copy()}>
        Copy {link}
      </Button>
      {copied === true && (
        <Text as="span" role="status" size="1">
          {label} copied.
        </Text>
      )}
      {copied === false && (
        <TextField.Root
          aria-label={label}
          size="1"
          value={url.href}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </>
  );
}
