import { Button, Dialog, Flex, Text, Tooltip } from '@radix-ui/themes';
import { Play } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Job, RunDetail } from '../api/contracts';
import { JobTriggerRecovery } from '../JobTriggerRecovery';
import { ErrorState } from '../components';
import { jobTriggerTarget, useOperations } from '../operation-state';
import { useSession } from '../session';
import { useAdministrationAuthenticationError } from '../administration-state';

export function TriggerAction({
  job,
  compact = false,
  runOnce = false,
  relatedRun,
}: {
  job: Job;
  compact?: boolean;
  runOnce?: boolean;
  relatedRun?: Pick<RunDetail, 'id' | 'revision_id' | 'trigger'>;
}) {
  const { mode, client } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const operations = useOperations();
  const intent = operations.intents[jobTriggerTarget(job)];
  const [open, setOpen] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const accepted = Boolean(intent?.receipt);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (value && rejected) return;
        if (value) operations.prepare(job);
        setOpen(value);
      }}
    >
      <Tooltip
        content={
          operations.triggerRestoring
            ? 'Restoring saved trigger requests.'
            : rejected
              ? 'Sign in again before triggering a run.'
              : job.suspend
                ? 'This definition is suspended. Edit definition to resume it before triggering.'
                : `Request a manual run of ${job.name}`
        }
      >
        <span>
          <Dialog.Trigger>
            <Button
              size="1"
              variant={compact ? 'ghost' : 'solid'}
              color="gray"
              disabled={job.suspend || Boolean(rejected) || operations.triggerRestoring}
              aria-label={`${runOnce ? 'Run once' : 'Trigger'} ${job.name}`}
            >
              {!compact && <Play size={13} />}
              {job.suspend ? 'Paused' : runOnce ? 'Run once' : 'Trigger'}
            </Button>
          </Dialog.Trigger>
        </span>
      </Tooltip>
      <Dialog.Content
        maxWidth="440px"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          keep.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (intent?.receipt) {
            const target = document.getElementById(`receipt-${intent.key}`);
            if (target && target.getClientRects().length) {
              event.preventDefault();
              target.focus();
            }
          }
        }}
      >
        <Dialog.Title>
          {accepted
            ? runOnce
              ? 'Run request already accepted'
              : 'Trigger already accepted'
            : runOnce
              ? `Run ${job.name} once?`
              : `Trigger ${job.name}?`}
        </Dialog.Title>
        <Dialog.Description size="2">
          {accepted
            ? 'The accepted request is shown above. Check its run before starting another.'
            : intent?.unknown
              ? `Retry the original request for Job revision #${job.id} with its saved request key.`
              : `Request a new manual run of ${job.name} in ${job.namespace} using Job revision #${job.id}.`}
        </Dialog.Description>
        {!accepted && relatedRun && (
          <Text as="p" size="2" mt="3">
            Run #{relatedRun.id} used Job revision #{relatedRun.revision_id}.{' '}
            {relatedRun.trigger === 'Workflow'
              ? 'This request runs the current Job on its own. Workflow dependencies and conditions apply only within the Workflow. Verify that the Job has the inputs it needs before continuing.'
              : 'Review the current definition and verify its inputs before starting a new run for the same delivery.'}
          </Text>
        )}
        {!accepted && (
          <Text as="p" size="1" color="gray" mt="3">
            When the active policy is Forbid, this request waits until earlier executions of the
            same job finish. Acceptance does not mean execution has started.
          </Text>
        )}
        {mode === 'demo' && (
          <Text as="p" size="1" color="gray" mt="3">
            This action only changes the sample data.
          </Text>
        )}
        {intent?.unknown && <JobTriggerRecovery intent={intent} />}
        {(rejected || intent?.error) && <ErrorState error={(rejected || intent?.error)!} />}
        <Flex justify="end" gap="3" mt="5" wrap="wrap">
          <Dialog.Close>
            <Button ref={keep} size="1" variant="soft" color="gray">
              Keep reviewing
            </Button>
          </Dialog.Close>
          {accepted ? (
            <Button
              size="1"
              color="gray"
              disabled={Boolean(rejected)}
              onClick={() => operations.prepare(job, true)}
            >
              {runOnce ? 'Prepare another run' : 'Prepare another trigger'}
            </Button>
          ) : (
            <Button
              size="1"
              color="gray"
              loading={intent?.pending}
              disabled={Boolean(rejected)}
              onClick={async () => {
                if (rejected) return;
                if (await operations.submit(job)) setOpen(false);
              }}
            >
              {intent?.unknown || intent?.error
                ? runOnce
                  ? 'Retry same run request'
                  : 'Retry same trigger'
                : runOnce
                  ? 'Confirm run'
                  : 'Confirm trigger'}
            </Button>
          )}
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}
