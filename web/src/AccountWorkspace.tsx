import './administration.css';
import { ConnectionIdentity } from './ConnectionIdentity';
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertDialog, Button, Flex, Heading, Text, TextField } from '@radix-ui/themes';
import { Link, useNavigate } from 'react-router-dom';
import type { AccountSession } from './api/accounts';
import type { CapabilityProbe } from './api/identity';
import { APIError } from './api/transport';
import { newAccountPasswordError } from './account-validation';
import { useSession } from './session';
import { ErrorState, Loading } from './components';
import { administrationWorkspaceSwitchLocked } from './administration-state';
import { workspaceLabel } from './workspace';
import { M4Time } from './m4-ui';

function SessionTimes({ row }: { row: AccountSession }) {
  return (
    <>
      <Text as="p" size="1" color="gray" mt="1">
        Signed in <M4Time value={row.created_at} /> UTC
      </Text>
      <Text as="p" size="1" color="gray">
        Expires <M4Time value={row.expires_at} /> UTC
      </Text>
    </>
  );
}

export function AccountWorkspace({
  onReady,
  permissionProbe,
}: {
  onReady(): void;
  permissionProbe?: CapabilityProbe;
}) {
  const session = useSession();
  const navigate = useNavigate();
  const [target, setTarget] = useState(session.targetTenant || '');
  const [error, setError] = useState<Error>();
  const [pending, setPending] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [passwordError, setPasswordError] = useState<Error>();
  const [endingSession, setEndingSession] = useState<AccountSession>();
  const [sessionError, setSessionError] = useState<Error>();
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionOpener = useRef<HTMLButtonElement>(null);
  const sessionSummary = useRef<HTMLElement>(null);
  const user = session.account?.user;
  const accountName = user?.display_name || user?.username;
  const accessLoss = session.workspaceAccessLoss;
  const restoredAccess = session.account?.workspaces.some(
    (workspace) => workspace.id === accessLoss?.id,
  );
  const sessions = useQuery({
    queryKey: ['account-sessions', session.generation],
    queryFn: () => session.accounts!.sessions(),
    enabled: !!session.accounts,
  });
  return (
    <section className="account-workspace" aria-label="Account and workspace">
      <header className="account-profile">
        <Heading as="h2" size="4">
          {accountName}
        </Heading>
        {user?.username && user.username !== accountName && (
          <Text as="p" size="2" color="gray">
            {user.username}
          </Text>
        )}
        {user?.installation_admin && (
          <Text as="p" size="2" color="gray">
            Installation administrator
          </Text>
        )}
      </header>
      {accessLoss && (
        <Text as="p" role="status" size="2" mt="3">
          {restoredAccess
            ? `Access to ${accessLoss.name || 'your previous workspace'} has been restored.`
            : `Access to ${accessLoss.name || 'your previous workspace'} is no longer available.`}{' '}
          {session.account?.workspaces.length
            ? 'Choose a workspace to continue.'
            : 'Your account is still signed in.'}
        </Text>
      )}
      <form
        className="account-workspace-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (pending) return;
          setPending(true);
          setError(undefined);
          try {
            if (session.client && administrationWorkspaceSwitchLocked(session.client))
              throw new Error(
                'Finish pending access changes and save or discard revealed credentials before switching workspaces.',
              );
            await session.selectTenant?.(target);
            onReady();
          } catch (cause) {
            setError(cause instanceof Error ? cause : new Error('Could not select workspace.'));
          } finally {
            setPending(false);
          }
        }}
      >
        {!!session.account?.workspaces.length && (
          <label className="form-field">
            Workspace
            <select
              aria-label="Workspace"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              required
              disabled={pending}
            >
              <option value="" disabled>
                Choose a workspace
              </option>
              {session.account?.workspaces.map((row) => (
                <option key={row.id} value={row.id}>
                  {workspaceLabel(row)}
                </option>
              ))}
            </select>
          </label>
        )}
        {!!session.account?.workspaces.length && (
          <Button type="submit" disabled={pending || !target}>
            Open workspace
          </Button>
        )}
        {target && target !== session.targetTenant && (
          <Text as="p" size="1" color="gray" className="account-workspace-notice">
            Job, Workflow and Function drafts stay in their workspace in this tab.
          </Text>
        )}
        {!session.account?.workspaces.length && (
          <Text as="p" size="2" mt="3">
            {user?.installation_admin ? (
              <>
                <Link
                  to="/administration"
                  state={{ installationManagement: true }}
                  className="text-link"
                >
                  Create a workspace in Administration
                </Link>{' '}
                to begin.
              </>
            ) : (
              'No workspace access has been assigned. Ask the team that manages the workspace to add your username.'
            )}
          </Text>
        )}
        {error && <ErrorState error={error} />}
      </form>
      <ConnectionIdentity
        key={permissionProbe && `${permissionProbe.action}:${permissionProbe.resource}`}
        permissionProbe={permissionProbe}
      />
      <Heading as="h2" size="3" className="account-security-heading">
        Security
      </Heading>
      <details className="advanced-details account-security-details">
        <summary>Change password</summary>
        <Text as="p" size="2" color="gray" mt="3">
          Changing your password signs out every session. Sign in again with your new password.
        </Text>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (pending) return;
            setPending(true);
            setPasswordError(undefined);
            try {
              const passwordError = newAccountPasswordError(newPassword);
              if (passwordError) throw new Error(passwordError);
              if (newPassword !== confirmation) throw new Error('The passwords do not match.');
              await session.accounts!.changePassword(currentPassword, newPassword);
              await session.authenticated?.({
                authenticated: false,
                initialized: true,
                workspaces: [],
              });
              navigate('/connection', {
                replace: true,
                state: {
                  notice:
                    'Password changed. All sessions were signed out. Sign in with your new password.',
                },
              });
            } catch (cause) {
              if (cause instanceof APIError && cause.status === 401) {
                try {
                  const snapshot = await session.accounts!.restore();
                  if (!snapshot.authenticated) await session.authenticated?.(snapshot);
                } catch {
                  /* A failed confirmation does not prove the browser session was revoked. */
                }
              }
              setPasswordError(
                cause instanceof APIError && cause.status === 401
                  ? new Error(
                      'Your current password was not accepted. Enter it again to change your password.',
                    )
                  : cause instanceof Error
                    ? cause
                    : new Error('Could not change your password.'),
              );
            } finally {
              setCurrentPassword('');
              setNewPassword('');
              setConfirmation('');
              setPending(false);
            }
          }}
        >
          <label className="form-field">
            Current password
            <TextField.Root
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
          </label>
          <label className="form-field">
            New password
            <TextField.Root
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              minLength={15}
            />
          </label>
          <Text as="p" size="1" color="gray" mt="2">
            Use at least 15 characters for your new password.
          </Text>
          <label className="form-field">
            Confirm new password
            <TextField.Root
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              required
            />
          </label>
          <Button type="submit" mt="3" disabled={pending}>
            Change password and sign out
          </Button>
          {passwordError && <ErrorState error={passwordError} />}
        </form>
      </details>
      <details className="advanced-details account-security-details">
        <summary ref={sessionSummary}>Signed-in sessions</summary>
        <Text as="p" size="2" color="gray" mt="2">
          Use the sign-in time to identify a session. Signing out another session leaves this
          browser signed in.
        </Text>
        {sessionNotice && (
          <Text as="p" role="status" size="2" mt="2">
            {sessionNotice}
          </Text>
        )}
        {sessions.isPending ? (
          <Loading />
        ) : sessions.error ? (
          <ErrorState error={sessions.error} retry={() => void sessions.refetch()} />
        ) : (
          <ul className="account-session-list">
            {sessions.data?.items.map((row) => (
              <li key={row.id}>
                <div>
                  <Text as="p" size="2" weight="medium">
                    {row.current ? 'This session' : 'Another browser session'}
                  </Text>
                  <SessionTimes row={row} />
                </div>
                <Button
                  size="1"
                  variant="outline"
                  disabled={pending}
                  onClick={(event) => {
                    sessionOpener.current = event.currentTarget;
                    setSessionError(undefined);
                    setSessionNotice('');
                    setEndingSession(row);
                  }}
                >
                  {row.current ? 'Sign out this browser' : 'Sign out session'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </details>
      {endingSession && (
        <AlertDialog.Root
          open
          onOpenChange={(open) => {
            if (!open && !pending) setEndingSession(undefined);
          }}
        >
          <AlertDialog.Content
            maxWidth="455px"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const opener = sessionOpener.current;
              (opener?.isConnected ? opener : sessionSummary.current)?.focus();
            }}
          >
            <AlertDialog.Title>
              {endingSession.current ? 'Sign out this browser?' : 'Sign out this session?'}
            </AlertDialog.Title>
            <AlertDialog.Description>
              {endingSession.current
                ? 'Signing out this browser clears its local drafts and activity.'
                : 'This signs out the selected session. Your current browser stays signed in.'}
            </AlertDialog.Description>
            <SessionTimes row={endingSession} />
            {sessionError && <ErrorState error={sessionError} />}
            <Flex justify="end" gap="3" mt="4">
              <AlertDialog.Cancel>
                <Button variant="outline" disabled={pending}>
                  Cancel
                </Button>
              </AlertDialog.Cancel>
              <Button
                color="red"
                disabled={pending}
                onClick={async () => {
                  if (pending) return;
                  setPending(true);
                  setSessionError(undefined);
                  try {
                    await session.accounts!.revoke(endingSession.id);
                    if (endingSession.current) await session.restore?.();
                    else {
                      await sessions.refetch();
                      setSessionNotice('Session signed out.');
                    }
                    setEndingSession(undefined);
                  } catch (cause) {
                    setSessionError(
                      cause instanceof Error
                        ? cause
                        : new Error('Could not sign out this session.'),
                    );
                  } finally {
                    setPending(false);
                  }
                }}
              >
                {pending ? 'Signing out…' : 'Confirm sign out'}
              </Button>
            </Flex>
          </AlertDialog.Content>
        </AlertDialog.Root>
      )}
    </section>
  );
}
