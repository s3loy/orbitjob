import { useState } from 'react';
import { Button, Flex, Text, TextField } from '@radix-ui/themes';
import { Link, useLocation } from 'react-router-dom';
import { openAccountLink, type AccountCapability } from './account-capability';
import './account-entry.css';

export type AccountHelp =
  'setup' | 'first-sign-in' | 'invitation' | 'password' | 'installation-recovery';

const labels = {
  setup: { field: 'Setup link', action: 'Open setup link' },
  invite: { field: 'Invitation link', action: 'Open invitation' },
  reset: { field: 'Password reset link', action: 'Open reset link' },
  recovery: { field: 'Administrator recovery link', action: 'Open recovery link' },
} as const;

type LinkKind = keyof typeof labels;

function CopyValue({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState<'copied' | 'select'>();
  return (
    <>
      <Button
        type="button"
        size="2"
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setStatus('copied');
          } catch {
            setStatus('select');
          }
        }}
      >
        {label}
      </Button>
      {status && (
        <Text as="p" size="2" role="status">
          {status === 'copied' ? 'Copied to clipboard.' : 'Select the text to copy it.'}
        </Text>
      )}
      {status === 'select' && <pre className="access-command">{value}</pre>}
    </>
  );
}

function HelmOutputHelp() {
  return (
    <details className="account-entry-option">
      <summary>Find the Helm output</summary>
      <Text as="p" size="2">
        In the Kubernetes context used for installation, run{' '}
        <code>helm get notes RELEASE -n NAMESPACE</code> with the release name and namespace from
        your installation command. If you need to look them up, run{' '}
        <code>helm list --all-namespaces</code> in the same context.
      </Text>
    </details>
  );
}

function AccountLinkForm({
  kind,
  onOpen,
}: {
  kind: LinkKind;
  onOpen: (capability: AccountCapability) => void;
}) {
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      className="connection-key-form account-link-form"
      onSubmit={(event) => {
        event.preventDefault();
        const capability = openAccountLink(value, [kind === 'recovery' ? 'setup' : kind]);
        if (!capability) {
          setInvalid(true);
          return;
        }
        setValue('');
        onOpen(capability);
      }}
    >
      <label className="form-field">
        {labels[kind].field}
        <TextField.Root
          type="password"
          autoComplete="off"
          spellCheck={false}
          required
          value={value}
          aria-invalid={invalid}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }}
        />
      </label>
      {invalid && (
        <Text as="p" role="alert" size="2" color="red">
          Paste a complete account link for this OrbitJob installation.
        </Text>
      )}
      <Flex className="connection-form-actions" gap="3" align="center" wrap="wrap">
        <Button type="submit" size="3">
          {labels[kind].action}
        </Button>
      </Flex>
    </form>
  );
}

function recoveryHref(contact: string | undefined, request: string): string | undefined {
  if (contact?.startsWith('https://')) return contact;
  if (contact?.startsWith('mailto:')) {
    return `${contact}?subject=${encodeURIComponent('OrbitJob password reset')}&body=${encodeURIComponent(request)}`;
  }
}

export function AccountEntryHelp({
  mode,
  username,
  recoveryContact,
  onOpen,
}: {
  mode: AccountHelp;
  username: string;
  recoveryContact?: string;
  onOpen: (capability: AccountCapability) => void;
}) {
  const route = useLocation();
  const resetRequest = [
    'I need a password reset link for my OrbitJob account.',
    `Installation: ${window.location.origin}`,
    username.trim() ? `Username: ${username.trim()}` : '',
    'Please send the one-time link through our private support channel.',
  ]
    .filter(Boolean)
    .join('\n');
  const contact = recoveryHref(recoveryContact, resetRequest);
  return (
    <div className="account-entry-body">
      {mode === 'password' && (
        <>
          <Text as="p" size="2" className="connection-guidance">
            {contact
              ? 'Contact account support to request a one-time reset link. Share your username and this Console address.'
              : 'Request a one-time reset link from the team that manages this OrbitJob installation. Share your username and this Console address.'}
          </Text>
          <Flex gap="3" align="center" wrap="wrap" className="account-entry-actions">
            {contact && (
              <Button asChild size="3">
                <a href={contact} rel="noreferrer" className="account-support-link">
                  Contact account support
                </a>
              </Button>
            )}
            <CopyValue value={resetRequest} label="Copy request details" />
          </Flex>
          <details className="account-entry-option">
            <summary>Use a reset link</summary>
            <AccountLinkForm kind="reset" onOpen={onOpen} />
          </details>
        </>
      )}
      {mode === 'installation-recovery' && (
        <>
          <Text as="p" size="2" className="connection-guidance">
            If no installation administrator can sign in, use the <code>kubectl</code> command under{' '}
            <strong>Administrator recovery</strong> in the Helm output. Use the same Kubernetes
            context as the installation. You need permission to execute commands in the Admin Pod.
          </Text>
          <details className="account-entry-option">
            <summary>Use a recovery link</summary>
            <Text as="p" size="2">
              Open the URL in the private file or paste it below. Use the username you specified
              when creating the link. The link expires after 15 minutes.
            </Text>
            <AccountLinkForm kind="recovery" onOpen={onOpen} />
          </details>
          <HelmOutputHelp />
          <details className="account-entry-option">
            <summary>Recover without Helm notes</summary>
            <Text as="p" size="2">
              See <strong>Recover installation administration</strong> in the OrbitJob accounts
              documentation for the command to run in the installed Admin container.
            </Text>
          </details>
        </>
      )}
      {mode === 'first-sign-in' && (
        <>
          <Text as="p" size="2" className="connection-guidance">
            For a new Helm installation, run the <code>kubectl</code> command under{' '}
            <strong>First sign-in</strong> in the Helm output. Use a private terminal in the same
            Kubernetes context as the installation. The command reads the initial password in the
            release namespace. Return here and sign in as <strong>admin</strong>.
          </Text>
          <details className="account-entry-option">
            <summary>After the first sign-in</summary>
            <Text as="p" size="2">
              Change your password under <strong>Account</strong>, then sign in with the new
              password. Use the cleanup command in the Helm output to remove the Secret that
              delivered the initial password.
            </Text>
          </details>
          <HelmOutputHelp />
        </>
      )}
      {mode === 'setup' && (
        <>
          <Text as="p" size="2" className="connection-guidance">
            On a new Helm installation, wait for the bootstrap Job to finish, then return to the
            Console to sign in. If an upgrade left the installation without an administrator, use
            the one-time setup link to create the first administrator.
          </Text>
          <AccountLinkForm kind="setup" onOpen={onOpen} />
          <details className="account-entry-option">
            <summary>Create the first setup link</summary>
            <Text as="p" size="2">
              Run the <code>kubectl</code> command under <strong>Manual setup</strong> in the Helm
              output, using the same Kubernetes context as the installation. You need permission to
              execute commands in the Admin Pod. Open the URL in the private file or paste it above.
              The link expires after 15 minutes.
            </Text>
            <Text as="p" size="2">
              If you installed without Helm, follow <strong>Manual initialization</strong> in the
              OrbitJob accounts documentation.
            </Text>
          </details>
          <HelmOutputHelp />
        </>
      )}
      {mode === 'invitation' && (
        <>
          <Text as="p" size="2" className="connection-guidance">
            Open the invitation link you received from your workspace.
          </Text>
          <AccountLinkForm kind="invite" onOpen={onOpen} />
        </>
      )}
      {mode !== 'setup' && (
        <Flex gap="4" align="center" wrap="wrap" className="account-entry-links">
          <Link to="/connection" state={route.state} className="text-link">
            Back to sign in
          </Link>
          {mode === 'password' && (
            <Link
              to="/connection?help=installation-recovery"
              state={route.state}
              className="text-link"
            >
              Recover installation access
            </Link>
          )}
        </Flex>
      )}
    </div>
  );
}
