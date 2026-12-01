import { AlertDialog, Button, Flex, Text, TextField } from '@radix-ui/themes';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../session';
import { ErrorState, Loading, PageHeading } from '../components';
import { fixtureProfile, publicDemo, projectHome } from '../deployment';
import { allowDemo } from '#console-profile';
import { APIError } from '../api/transport';
import { sampleWorkspace } from '../sample-workspace';
import { takeAccountCapability, clearAccountCapability } from '../account-capability';
import { AccountEntryHelp, type AccountHelp } from '../AccountEntryHelp';
import { AccountWorkspace } from '../AccountWorkspace';
import { newAccountPasswordError } from '../account-validation';
import { hasAccountAuthoringDrafts, isAuthoringPath } from '../workflow-draft-storage';
import { isWorkspaceRecordPath } from '../monitoring-state';
import type { CapabilityProbe } from '../api/identity';

type AccountScope = {
  workspace: string;
  user: string;
  expiresAt: string;
};
type AccountReturnLocation = AccountScope & { path: string };

const helpTitles: Record<AccountHelp, string> = {
  setup: 'Finish installation setup',
  'first-sign-in': 'First sign-in',
  invitation: 'Join your workspace',
  password: 'Reset your password',
  'installation-recovery': 'Recover installation access',
};

export function Connection() {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [capability, setCapability] = useState(takeAccountCapability);
  const [username, setUsername] = useState(() =>
    new URLSearchParams(location.search).get('help') === 'first-sign-in' ? 'admin' : '',
  );
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [existingAccount, setExistingAccount] = useState(false);
  const [remember, setRemember] = useState(false);
  const [pending, setPending] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const signOutButton = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<Error>();
  const [retryAt, setRetryAt] = useState(0);
  useEffect(() => {
    if (!retryAt) return;
    const timer = setTimeout(() => setRetryAt(0), Math.max(0, retryAt - Date.now()));
    return () => clearTimeout(timer);
  }, [retryAt]);
  const [notice, setNotice] = useState(
    () => (location.state as { notice?: string } | null)?.notice || '',
  );
  useEffect(() => {
    if (publicDemo) return;
    const receive = () => {
      const next = takeAccountCapability();
      if (!next) return;
      setCapability(next);
      setPassword('');
      setConfirmation('');
      setError(undefined);
      setNotice('');
    };
    window.addEventListener('hashchange', receive);
    return () => window.removeEventListener('hashchange', receive);
  }, []);
  const visibleNotice = notice || (location.state as { notice?: string } | null)?.notice || '';
  const destination = (location.state as { returnTo?: string } | null)?.returnTo;
  const enter = () =>
    navigate(
      !session.workspaceAccessLoss &&
        destination &&
        /^\/(overview|jobs|runs|checks|check-results|slos|slis|slo-alerts|workflows|functions|administration|manifests|definitions)([/?]|$)/.test(
          destination,
        )
        ? destination
        : fixtureProfile
          ? '/jobs'
          : '/overview',
    );
  const connected = session.mode === 'live';
  const demo = session.mode === 'demo';
  const signedIn = session.account?.authenticated === true;
  const returnState = location.state as {
    resumeAuthoring?: AccountReturnLocation;
    resumeRecord?: AccountReturnLocation & { trail: string[] };
    permissionProbe?: CapabilityProbe;
    workspacePermissionProbe?: AccountScope & { probe: CapabilityProbe };
  } | null;
  const matchesAccountScope = (entry: AccountScope) =>
    entry.workspace === session.targetTenant &&
    entry.user === session.account?.user?.id &&
    entry.expiresAt === session.account?.expires_at;
  const authoring = returnState?.resumeAuthoring;
  const resumePath =
    authoring && matchesAccountScope(authoring) && isAuthoringPath(authoring.path)
      ? authoring.path
      : undefined;
  const record = returnState?.resumeRecord;
  const resumeRecord =
    connected &&
    signedIn &&
    !capability &&
    !session.workspaceAccessLoss &&
    record &&
    matchesAccountScope(record) &&
    isWorkspaceRecordPath(record.path)
      ? record
      : undefined;
  const workspaceProbe = returnState?.workspacePermissionProbe;
  const permissionProbe =
    workspaceProbe && matchesAccountScope(workspaceProbe)
      ? workspaceProbe.probe
      : resumeRecord
        ? returnState?.permissionProbe
        : undefined;
  const firstUse = session.account?.initialized === false;
  const help = new URLSearchParams(location.search).get('help');
  const entryHelp: AccountHelp | undefined =
    capability || signedIn
      ? undefined
      : firstUse
        ? 'setup'
        : (Object.keys(helpTitles) as AccountHelp[]).find(
            (mode) => mode !== 'setup' && mode === help,
          );
  const recoveringAdmin = capability?.kind === 'setup' && session.account?.initialized === true;
  const firstSignIn = entryHelp === 'first-sign-in';
  const passwordSetup = capability?.kind === 'password-setup';
  const settingPassword = passwordSetup || capability?.kind === 'reset';
  const creating =
    capability?.kind === 'setup' ||
    (capability?.kind === 'invite' && !connected && !existingAccount);
  const newPassword = creating || settingPassword;
  async function signOut() {
    if (pending) return;
    setPending(true);
    clearAccountCapability();
    setCapability(undefined);
    setPassword('');
    setConfirmation('');
    try {
      await session.disconnect();
    } finally {
      setConfirmSignOut(false);
      setPending(false);
    }
  }
  if (session.restoring) return <Loading />;
  return (
    <div
      className={`connection-page connection-onboarding${connected ? ' connection-details' : !demo && !publicDemo ? ' connection-entry' : ''}`}
    >
      <PageHeading
        title={
          publicDemo || demo
            ? sampleWorkspace.name
            : capability?.kind === 'setup'
              ? recoveringAdmin
                ? 'Recover administrator account'
                : 'Create the first administrator'
              : capability?.kind === 'invite'
                ? 'Accept workspace invitation'
                : settingPassword
                  ? passwordSetup
                    ? 'Set your password'
                    : 'Reset your password'
                  : connected || signedIn
                    ? 'Account'
                    : entryHelp
                      ? helpTitles[entryHelp]
                      : 'Sign in to OrbitJob'
        }
        action={
          (connected || signedIn || demo) && (
            <Flex gap="3" wrap="wrap" aria-label="Account actions">
              {demo && <Button onClick={enter}>Open workspace</Button>}
              {resumeRecord && !pending && (
                <Button asChild variant="outline">
                  <Link to={resumeRecord.path} state={{ trail: resumeRecord.trail }} replace>
                    Return to previous page
                  </Link>
                </Button>
              )}
              <Button
                ref={signOutButton}
                variant="outline"
                disabled={pending}
                onClick={() => {
                  if (
                    signedIn &&
                    !demo &&
                    hasAccountAuthoringDrafts(session.account, session.client)
                  )
                    setConfirmSignOut(true);
                  else void signOut();
                }}
              >
                {publicDemo ? 'Reset sample data' : demo ? 'Leave sample data' : 'Sign out'}
              </Button>
            </Flex>
          )
        }
      />
      <AlertDialog.Root
        open={confirmSignOut}
        onOpenChange={(open) => {
          if (!pending) setConfirmSignOut(open);
        }}
      >
        <AlertDialog.Content
          maxWidth="480px"
          onCloseAutoFocus={(event) => {
            if (signOutButton.current?.isConnected) {
              event.preventDefault();
              signOutButton.current.focus();
            }
          }}
        >
          <AlertDialog.Title>Sign out and discard local drafts?</AlertDialog.Title>
          <AlertDialog.Description>
            Signing out clears local Job, Workflow and Function drafts in this browser tab. Save or
            export work you need before handing the browser to someone else.
          </AlertDialog.Description>
          <Flex justify="end" gap="3" mt="4" wrap="wrap">
            <AlertDialog.Cancel>
              <Button
                variant="soft"
                disabled={pending}
                onClick={() => {
                  if (resumePath) navigate(resumePath);
                }}
              >
                {resumePath ? 'Keep editing' : 'Stay signed in'}
              </Button>
            </AlertDialog.Cancel>
            <Button color="red" disabled={pending} onClick={() => void signOut()}>
              Discard drafts and sign out
            </Button>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>
      {session.restoreError && (
        <section className="connection-recovery" aria-label="Session recovery">
          <ErrorState error={session.restoreError} retry={() => void session.restore?.()} />
          <Text as="p" size="2" mt="2">
            {session.restoreError instanceof APIError && session.restoreError.status === 401
              ? 'Loaded records and local drafts have been cleared.'
              : 'A temporary connection failure does not end your server session.'}
          </Text>
        </section>
      )}
      {visibleNotice && (
        <Text as="p" role="status" size="2" my="3">
          {visibleNotice}
        </Text>
      )}
      {(!connected || capability) && !publicDemo && !demo && (
        <div className="connection-entry-layout">
          <section
            className="connection-signin"
            aria-label={
              (entryHelp && !firstSignIn) || capability ? 'Account access' : 'Account sign in'
            }
          >
            {entryHelp && (
              <AccountEntryHelp
                key={entryHelp}
                mode={entryHelp}
                username={username}
                recoveryContact={session.account?.recovery_contact}
                onOpen={(next) => {
                  setCapability(next);
                  setPassword('');
                  setConfirmation('');
                  setError(undefined);
                  setNotice('');
                  navigate('/connection', { replace: true, state: location.state });
                }}
              />
            )}
            {(!entryHelp || firstSignIn) && (
              <form
                className="connection-key-form"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (pending || retryAt > Date.now() || !session.accounts) return;
                  setPending(true);
                  setError(undefined);
                  setNotice('');
                  try {
                    const passwordError = newPassword && newAccountPasswordError(password);
                    if (passwordError) throw new Error(passwordError);
                    if (newPassword && password !== confirmation)
                      throw new Error('The passwords do not match.');
                    if (capability && settingPassword) {
                      await session.accounts.reset(capability.token, password);
                      clearAccountCapability();
                      setCapability(undefined);
                      await session.disconnect();
                      navigate('/connection', {
                        replace: true,
                        state: {
                          notice: passwordSetup
                            ? 'Password set. Sign in with the username your administrator supplied.'
                            : 'Password reset. Sign in with your new password.',
                        },
                      });
                    } else {
                      if (capability?.kind === 'invite' && !connected && existingAccount) {
                        const signedIn = await session.accounts.login(
                          username.trim(),
                          password,
                          remember,
                        );
                        await session.authenticated?.(signedIn);
                        return;
                      }
                      const snapshot =
                        capability?.kind === 'setup'
                          ? await session.accounts.setup(
                              capability.token,
                              username.trim(),
                              password,
                              displayName.trim(),
                            )
                          : capability?.kind === 'invite'
                            ? await session.accounts.accept({
                                token: capability.token,
                                ...(!connected && !existingAccount
                                  ? {
                                      username: username.trim(),
                                      password,
                                      display_name: displayName.trim(),
                                    }
                                  : {}),
                              })
                            : await session.accounts.login(username.trim(), password, remember);
                      clearAccountCapability();
                      setCapability(undefined);
                      await session.authenticated?.(snapshot);
                      if (snapshot.workspaces.length) enter();
                    }
                  } catch (cause) {
                    if (cause instanceof APIError && cause.status === 429)
                      setRetryAt(Date.now() + Math.max(cause.retryAfter, 1000));
                    setError(
                      cause instanceof APIError &&
                        cause.status === 401 &&
                        (!capability ||
                          (capability.kind === 'invite' && existingAccount && !connected))
                        ? new Error('Sign in failed. Check your username and password.')
                        : settingPassword && cause instanceof APIError && cause.status === 400
                          ? new Error(
                              cause.code === 'password_link_unavailable'
                                ? 'This password link cannot be used. Ask the person who sent it for a new link.'
                                : 'Check the password requirements. If the link has expired or was already used, request a new one.',
                            )
                          : cause instanceof Error
                            ? cause
                            : new Error('Could not complete this request.'),
                    );
                  } finally {
                    setPassword('');
                    setConfirmation('');
                    setPending(false);
                  }
                }}
              >
                {capability?.kind === 'invite' && !connected && (
                  <label className="form-field">
                    <span>
                      <input
                        type="checkbox"
                        checked={existingAccount}
                        onChange={(event) => {
                          setExistingAccount(event.target.checked);
                          setPassword('');
                          setConfirmation('');
                        }}
                      />{' '}
                      I already have an account
                    </span>
                  </label>
                )}
                {capability?.kind === 'invite' && connected ? (
                  <Text as="p" size="2">
                    Accept this invitation as <strong>{session.account?.user?.username}</strong>. If
                    the invitation belongs to another account, sign out and sign in with that
                    account first.
                  </Text>
                ) : (
                  <>
                    {!settingPassword && (
                      <label className="form-field">
                        Username
                        <TextField.Root
                          autoComplete="username"
                          required
                          value={username}
                          onChange={(event) => setUsername(event.target.value)}
                        />
                      </label>
                    )}
                    {creating && (
                      <label className="form-field">
                        Display name
                        <TextField.Root
                          autoComplete="name"
                          value={displayName}
                          onChange={(event) => setDisplayName(event.target.value)}
                        />
                      </label>
                    )}
                    <label className="form-field">
                      {newPassword ? 'New password' : 'Password'}
                      <TextField.Root
                        type="password"
                        autoComplete={newPassword ? 'new-password' : 'current-password'}
                        required
                        minLength={newPassword ? 15 : undefined}
                        aria-describedby={newPassword ? 'new-password-requirement' : undefined}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                      />
                    </label>
                    {newPassword && (
                      <Text id="new-password-requirement" size="1">
                        Use at least 15 characters.
                      </Text>
                    )}
                    {newPassword && (
                      <label className="form-field">
                        Confirm password
                        <TextField.Root
                          type="password"
                          autoComplete="new-password"
                          required
                          value={confirmation}
                          onChange={(event) => setConfirmation(event.target.value)}
                        />
                      </label>
                    )}
                    {!capability && (
                      <label className="form-field account-remember">
                        <span>
                          <input
                            type="checkbox"
                            checked={remember}
                            onChange={(event) => setRemember(event.target.checked)}
                          />{' '}
                          Stay signed in on this device
                        </span>
                        {remember && (
                          <Text size="1" color="gray">
                            This session expires 7 days after sign-in.
                          </Text>
                        )}
                      </label>
                    )}
                  </>
                )}
                <Flex className="connection-form-actions" gap="3" align="center" wrap="wrap">
                  <Button type="submit" size="3" disabled={pending || retryAt > 0}>
                    {pending
                      ? 'Please wait…'
                      : retryAt > 0
                        ? 'Wait before signing in'
                        : capability?.kind === 'setup'
                          ? recoveringAdmin
                            ? 'Recover administrator account'
                            : 'Create administrator account'
                          : capability?.kind === 'invite'
                            ? 'Accept invitation'
                            : settingPassword
                              ? passwordSetup
                                ? 'Set password'
                                : 'Reset password'
                              : 'Sign in'}
                  </Button>
                  {!capability && !pending && (
                    <Link
                      to="/connection?help=password"
                      state={location.state}
                      className="text-link"
                      onClick={() => {
                        setPassword('');
                        setError(undefined);
                      }}
                    >
                      Forgot password?
                    </Link>
                  )}
                  {capability && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        clearAccountCapability();
                        setCapability(undefined);
                        setPassword('');
                        setConfirmation('');
                        setError(undefined);
                      }}
                    >
                      Discard link
                    </Button>
                  )}
                </Flex>
                {error && <ErrorState error={error} />}
              </form>
            )}
            {!capability && !entryHelp && !pending && (
              <Flex className="connection-support" gap="4" wrap="wrap">
                <Link
                  to="/connection?help=first-sign-in"
                  state={location.state}
                  className="text-link"
                  onClick={() => {
                    setUsername('admin');
                    setPassword('');
                    setError(undefined);
                  }}
                >
                  First sign-in
                </Link>
              </Flex>
            )}
          </section>
        </div>
      )}
      {connected && !capability && (
        <AccountWorkspace onReady={enter} permissionProbe={permissionProbe} />
      )}
      {allowDemo && session.mode === 'disconnected' && (
        <section className="demo-entry">
          <Button
            variant="outline"
            onClick={async () => {
              await session.connect('demo');
              enter();
            }}
          >
            Explore sample data
          </Button>
        </section>
      )}
      {demo && (
        <Text as="p" size="2" mt="3">
          Changes to sample data stay in this session.
        </Text>
      )}
      {publicDemo && (
        <Text as="p" size="2" mt="4">
          <a className="text-link" href={`${projectHome}docs/getting-started/`}>
            Install OrbitJob and open your live console
          </a>
        </Text>
      )}
    </div>
  );
}
