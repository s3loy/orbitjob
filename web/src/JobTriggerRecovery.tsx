import { Button, Flex, Text } from '@radix-ui/themes';
import { useState } from 'react';
import { copyText } from './clipboard';
import type { TriggerIntent } from './operation-state';

export function JobTriggerRecovery({ intent }: { intent: TriggerIntent }) {
  const [feedback, setFeedback] = useState('');
  return (
    <div>
      <Text as="p" size="2">
        The original trigger may have been accepted. Use these details to look it up in the same
        workspace and account.
      </Text>
      <dl className="definition-list">
        <dt>Job revision</dt>
        <dd>{intent.job.id}</dd>
        <dt>Source UID</dt>
        <dd className="mono">{intent.job.source_uid}</dd>
        <dt>Request key</dt>
        <dd className="mono">{intent.key}</dd>
      </dl>
      <Flex gap="2" align="center">
        <Button
          size="1"
          variant="soft"
          onClick={async (event) => {
            const dialog = event.currentTarget.closest<HTMLElement>('[role="dialog"]');
            setFeedback(
              (await copyText(intent.key, dialog ?? undefined))
                ? 'Copied'
                : 'Select and copy the request key above.',
            );
          }}
        >
          Copy request key
        </Button>
        <Text size="1" role="status">
          {feedback}
        </Text>
      </Flex>
    </div>
  );
}
