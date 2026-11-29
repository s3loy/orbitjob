import { clearDefinitionSession } from './definition-state';
import {
  bindAdministrationKeyRecovery,
  clearAdministrationSession,
  retainAdministrationKeyRecovery,
} from './administration-state';
import { clearMonitoringSession } from './monitoring-creations';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Theme } from '@radix-ui/themes';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { publicDemo } from './deployment';
import { createClient } from '#console-profile';
import { APIError, type Client } from './api/transport';
import { isDifferentBrowserAccount, type Identity } from './api/identity';
import {
  accountClient,
  accountEvents,
  requiresRecentAuthentication,
  type AccountSnapshot,
} from './api/accounts';
import { SessionContext, type Mode, type WorkspaceAccessLoss } from './session';
import { App } from './App';
import { clearAccountCapability } from './account-capability';
import { Reauthentication } from './Reauthentication';
import {
  bindWorkflowDrafts,
  retainAccountWorkflowDrafts,
  unbindWorkflowDrafts,
} from './workflow-draft-storage';

const media = window.matchMedia('(prefers-color-scheme: dark)');
const subscribeTheme = (listener: () => void) => {
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
};
const themeSnapshot = () => (media.matches ? ('dark' as const) : ('light' as const));
const Router = publicDemo ? HashRouter : BrowserRouter;

function accountBindingChanged(
  previous: AccountSnapshot | undefined,
  next: AccountSnapshot,
  target?: string,
) {
  return (
    previous?.authenticated !== next.authenticated ||
    previous?.user?.id !== next.user?.id ||
    previous?.user?.installation_admin !== next.user?.installation_admin ||
    previous?.csrf_token !== next.csrf_token ||
    previous?.workspaces.some(
      (workspace) =>
        !next.workspaces.some((row) => row.id === workspace.id && row.role === workspace.role),
    ) ||
    Boolean(target && !next.workspaces.some((row) => row.id === target))
  );
}

export function Root() {
  const appearance = useSyncExternalStore(subscribeTheme, themeSnapshot);
  const counter = useRef(0);
  const [account, setAccount] = useState<AccountSnapshot>();
  const accountRef = useRef<AccountSnapshot | undefined>(undefined);
  const accountRevision = useRef(0);
  const [accounts] = useState(accountClient);
  function updateAccount(snapshot?: AccountSnapshot) {
    if (accountRef.current?.user?.id !== snapshot?.user?.id) accounts.cancel();
    ++accountRevision.current;
    accountRef.current = snapshot;
    retainAccountWorkflowDrafts(snapshot);
    retainAdministrationKeyRecovery(snapshot);
    accounts.setCSRF(snapshot?.csrf_token || '');
    setAccount(snapshot);
  }
  const [restoring, setRestoring] = useState(true);
  const [restoreError, setRestoreError] = useState<Error>();
  const [reauthenticate, setReauthenticate] = useState(false);
  const accountChannel = useRef<BroadcastChannel>(undefined);
  const reauthFocus = useRef<HTMLElement | null>(null);
  const connectionAttempt = useRef(0);
  const pendingClient = useRef<Client | null>(null);
  const restoreAttempt = useRef(0);
  const [session, setSession] = useState<{
    generation: number;
    mode: Mode;
    client: Client | null;
    targetTenant?: string;
    identity?: Identity;
    workspaceAccessLoss?: WorkspaceAccessLoss;
  }>(() => ({
    generation: 0,
    mode: 'disconnected',
    client: null,
  }));
  const sessionRef = useRef(session);
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, staleTime: 10_000, refetchOnWindowFocus: false },
          mutations: { retry: false },
        },
      }),
  );
  async function change(
    mode: Mode,
    csrf = '',
    targetTenant = '',
    workspaceAccessLoss?: WorkspaceAccessLoss,
  ) {
    const attempt = ++connectionAttempt.current;
    const accountBinding = accountRef.current;
    const current = () =>
      attempt === connectionAttempt.current &&
      accountBinding?.authenticated === accountRef.current?.authenticated &&
      accountBinding?.user?.id === accountRef.current?.user?.id &&
      accountBinding?.csrf_token === accountRef.current?.csrf_token;
    pendingClient.current?.dispose();
    pendingClient.current = null;
    if (publicDemo) {
      mode = mode === 'disconnected' ? 'disconnected' : 'demo';
      csrf = '';
      targetTenant = '';
    }
    const client = createClient(mode, csrf, targetTenant);
    pendingClient.current = client;
    let identity: Identity | undefined;
    try {
      if (client) {
        identity = await client.identity();
        if (
          mode === 'live' &&
          targetTenant &&
          identity.target_tenant_id !== targetTenant &&
          identity.tenant_id !== targetTenant
        )
          throw new APIError(
            'The installation did not confirm the selected workspace. Refresh your account and try again.',
            200,
            'INVALID_RESPONSE',
          );
      }
    } catch (error) {
      client?.dispose();
      if (pendingClient.current === client) pendingClient.current = null;
      if (!current()) return;
      throw error;
    }
    if (pendingClient.current === client) pendingClient.current = null;
    if (!current()) {
      client?.dispose();
      return;
    }
    if (
      mode === 'live' &&
      identity &&
      isDifferentBrowserAccount(identity, accountBinding?.user?.id)
    ) {
      client?.dispose();
      clearBoundAccount();
      await change('disconnected');
      throw new Error(
        'The account changed during workspace verification. Restore your session to continue.',
      );
    }
    if (mode === 'live' && client && accountBinding && identity) {
      const workspace = targetTenant || identity.tenant_id;
      bindWorkflowDrafts(client, accountBinding, workspace);
      bindAdministrationKeyRecovery(client, accountBinding, workspace);
      if (targetTenant && accountBinding.user) {
        try {
          sessionStorage.setItem(`orbitjob.workspace.${accountBinding.user.id}`, targetTenant);
        } catch {
          /* Storage is optional. */
        }
      }
    }
    const previous = sessionRef.current;
    if (previous.client) {
      unbindWorkflowDrafts(previous.client);
      clearAdministrationSession(previous.client);
      clearDefinitionSession(previous.client);
      clearMonitoringSession(previous.client);
    }
    previous.client?.dispose();

    void queryClient.cancelQueries();
    queryClient.clear();
    if (identity) queryClient.setQueryData(['identity', counter.current + 1], identity);
    const next = {
      generation: ++counter.current,
      mode,
      client,
      targetTenant,
      identity,
      workspaceAccessLoss,
    };
    sessionRef.current = next;
    setSession(next);
    return identity;
  }
  async function authenticate(snapshot: AccountSnapshot) {
    const activeSession = sessionRef.current;
    const previousAccount = accountRef.current;
    const sameAccount = Boolean(snapshot.user && previousAccount?.user?.id === snapshot.user.id);
    let preferred = '';
    if (snapshot.authenticated && snapshot.user) {
      try {
        preferred = sessionStorage.getItem(`orbitjob.workspace.${snapshot.user.id}`) || '';
      } catch {
        /* Storage is optional. */
      }
    }
    const requested = (sameAccount ? activeSession.targetTenant : '') || preferred;
    const requestedWorkspace = snapshot.workspaces.find((workspace) => workspace.id === requested);
    // A verified loss of the current workspace must not retarget a loaded page.
    // Keep the unscoped account until the user deliberately selects a workspace.
    let accessLoss = sameAccount ? activeSession.workspaceAccessLoss : undefined;
    if (snapshot.authenticated && requested && !requestedWorkspace && !accessLoss) {
      accessLoss = {
        id: requested,
        name: sameAccount
          ? previousAccount?.workspaces.find((workspace) => workspace.id === requested)?.name
          : undefined,
      };
    }
    if (
      activeSession.mode === 'live' &&
      accountBindingChanged(previousAccount, snapshot, activeSession.targetTenant)
    ) {
      // The previous binding is already invalid, even if the next identity read fails.
      void change('disconnected', '', '', snapshot.authenticated ? accessLoss : undefined);
    }
    if (!snapshot.authenticated && accountRef.current?.authenticated) clearAccountCapability();
    updateAccount(snapshot);
    setRestoreError(undefined);
    if (!snapshot.authenticated || !snapshot.user) {
      await change('disconnected');
      return;
    }
    const tenant = accessLoss ? '' : requestedWorkspace?.id || snapshot.workspaces[0]?.id || '';
    await change('live', snapshot.csrf_token || '', tenant, accessLoss);
  }
  function authenticateFromConsole(snapshot: AccountSnapshot) {
    const current = accountRef.current;
    if (
      snapshot.authenticated &&
      snapshot.user &&
      (current?.user?.id !== snapshot.user.id || current?.csrf_token !== snapshot.csrf_token)
    )
      accountChannel.current?.postMessage('signed-in');
    return authenticate(snapshot);
  }
  async function refreshAccount(snapshot: AccountSnapshot) {
    if (!accountBindingChanged(accountRef.current, snapshot, sessionRef.current.targetTenant)) {
      updateAccount(snapshot);
      return;
    }
    const attempt = ++restoreAttempt.current;
    setRestoring(true);
    try {
      await authenticate(snapshot);
    } catch (error) {
      if (attempt === restoreAttempt.current)
        setRestoreError(
          error instanceof Error ? error : new Error('Could not restore your session.'),
        );
    } finally {
      if (attempt === restoreAttempt.current) setRestoring(false);
    }
  }
  function clearBoundAccount() {
    clearAccountCapability();
    updateAccount(undefined);
    setReauthenticate(false);
  }
  async function restore(reason?: 'browser-session-change') {
    const attempt = ++restoreAttempt.current;
    const revision = accountRevision.current;
    let checkingBrowserSession = reason === 'browser-session-change';
    setRestoring(true);
    setRestoreError(undefined);
    try {
      if (publicDemo) await change('demo');
      else {
        const snapshot = await accounts.restore();
        if (attempt !== restoreAttempt.current || revision !== accountRevision.current) return;
        if (
          checkingBrowserSession &&
          accountBindingChanged(accountRef.current, snapshot, sessionRef.current.targetTenant)
        )
          setReauthenticate(false);
        checkingBrowserSession = false;
        await authenticate(snapshot);
      }
    } catch (error) {
      if (attempt === restoreAttempt.current) {
        if (checkingBrowserSession) {
          // A new local sign-in can overtake a browser notification. Keep its
          // session. Otherwise do not reveal the earlier account while the
          // server cannot verify the current cookie.
          if (revision !== accountRevision.current) return;
          clearBoundAccount();
          await change('disconnected');
        }
        setRestoreError(
          error instanceof Error ? error : new Error('Could not restore your session.'),
        );
      }
    } finally {
      if (attempt === restoreAttempt.current) setRestoring(false);
    }
  }
  const latest = useRef({ change, restore, refreshAccount });
  useEffect(() => {
    latest.current = { change, restore, refreshAccount };
  });
  useEffect(() => {
    void latest.current.restore();
    const cancel = () => {
      ++restoreAttempt.current;
      ++connectionAttempt.current;
      pendingClient.current?.dispose();
      pendingClient.current = null;
      sessionRef.current.client?.dispose();
      accounts.cancel();
    };
    if (publicDemo) return cancel;
    const channel =
      typeof BroadcastChannel === 'function'
        ? new BroadcastChannel('orbitjob.console.account')
        : undefined;
    accountChannel.current = channel;
    const recheckBrowserSession = () => void latest.current.restore('browser-session-change');
    if (channel) {
      channel.onmessage = (event: MessageEvent<unknown>) => {
        if (
          event.data === 'signed-out' ||
          (event.data === 'signed-in' && accountRef.current?.authenticated)
        )
          recheckBrowserSession();
      };
    }
    const clear = () => {
      ++restoreAttempt.current;
      setRestoring(false);
      setRestoreError(
        new APIError('Your session has ended. Sign in again to continue.', 401, 'unauthorized'),
      );
      clearBoundAccount();
      void latest.current.change('disconnected');
    };
    let lastFocused: HTMLElement | null = null;
    const rememberFocus = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && event.target !== document.body)
        lastFocused = event.target;
    };
    const reauth = () => {
      // Pending account actions can disable their focused control before the response arrives.
      reauthFocus.current ??= lastFocused;
      setReauthenticate(true);
    };
    const refresh = async () => {
      const revision = accountRevision.current;
      try {
        const next = await accounts.restore();
        if (revision !== accountRevision.current) return;
        await latest.current.refreshAccount(next);
      } catch {
        /* A temporary outage does not invalidate the session. */
      }
    };
    document.addEventListener('focusin', rememberFocus);
    accountEvents.addEventListener('unauthorized', clear);
    accountEvents.addEventListener('reauthenticate', reauth);
    accountEvents.addEventListener('refresh', refresh);
    accountEvents.addEventListener('browser-session-change', recheckBrowserSession);
    return () => {
      cancel();
      accountChannel.current = undefined;
      channel?.close();
      document.removeEventListener('focusin', rememberFocus);
      accountEvents.removeEventListener('unauthorized', clear);
      accountEvents.removeEventListener('reauthenticate', reauth);
      accountEvents.removeEventListener('refresh', refresh);
      accountEvents.removeEventListener('browser-session-change', recheckBrowserSession);
    };
    // Session changes use refs so restoration runs once per mounted installation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts]);
  return (
    <Theme
      appearance={appearance}
      accentColor="gray"
      grayColor="gray"
      radius="medium"
      scaling="100%"
      panelBackground="solid"
    >
      <QueryClientProvider client={queryClient}>
        <SessionContext
          value={{
            ...session,
            restoring,
            restoreError,
            account,
            accounts,
            restore,
            authenticated: authenticateFromConsole,
            connect: (mode) => change(mode),
            selectTenant: async (tenant) => {
              if (!accountRef.current?.workspaces.some((row) => row.id === tenant))
                throw new Error('You are not an active member of this workspace.');
              return change('live', accountRef.current.csrf_token || '', tenant);
            },
            disconnect: async () => {
              ++restoreAttempt.current;
              ++connectionAttempt.current;
              accounts.cancel();
              setRestoring(false);
              let failure: unknown;
              if (accountRef.current?.authenticated && sessionRef.current.mode !== 'demo') {
                try {
                  await accounts.logout();
                  accountChannel.current?.postMessage('signed-out');
                } catch (error) {
                  if (!(error instanceof APIError && error.status === 401)) failure = error;
                }
              }
              clearBoundAccount();
              await change(publicDemo ? 'demo' : 'disconnected');
              setRestoreError(
                failure
                  ? new Error(
                      'Local data was cleared, but the server could not confirm sign out. Your server session may still be active. Retry restoring the session and sign out when the installation is reachable.',
                    )
                  : undefined,
              );
            },
          }}
        >
          <Router basename={publicDemo ? undefined : '/console'}>
            <App key={session.generation} />
            {reauthenticate && (
              <Reauthentication
                accounts={accounts}
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  const opener = reauthFocus.current;
                  reauthFocus.current = null;
                  if (opener?.isConnected && opener !== document.body) opener.focus();
                  if (document.activeElement === document.body)
                    document.getElementById('main')?.focus();
                }}
                onDone={(snapshot) => {
                  const generation = sessionRef.current.generation;
                  setReauthenticate(false);
                  void refreshAccount(snapshot).then(() => {
                    if (
                      !accountRef.current?.authenticated ||
                      generation !== sessionRef.current.generation
                    )
                      return;
                    void queryClient.refetchQueries({
                      queryKey: ['account-directory', generation],
                      type: 'active',
                      predicate: (query) => requiresRecentAuthentication(query.state.error),
                    });
                  });
                }}
                onCancel={() => setReauthenticate(false)}
              />
            )}
          </Router>
        </SessionContext>
      </QueryClientProvider>
    </Theme>
  );
}
