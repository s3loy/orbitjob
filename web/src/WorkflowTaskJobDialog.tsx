import { useState } from 'react';
import { Button, Dialog, Flex, Text, TextField } from '@radix-ui/themes';
import { Link, useLocation } from 'react-router-dom';
import { checkDraft, initialDraft, manifestSpecJSON } from './api/manifests';
import { importDefinitionSpec } from './api/manifest-import';
import {
  definitionCommandInputError,
  getDefinitionDraft,
  setDefinitionDraft,
  unresolved,
  useDefinitionDraft,
} from './definition-state';
import { DefinitionFields } from './DefinitionFields';
import { DefinitionEditor } from './pages/DefinitionEditor';
import { runtimePresetDraft } from './runtime-presets';
import { useSession } from './session';
import { useAdministrationAuthenticationError } from './administration-state';
import type { ExecutionCommandInput } from './execution-command';
import { workflowEditorDraftPart } from './workflow-draft-storage';

const slot = 'workflow-task-job';

export function WorkflowTaskJobDialog({
  namespace,
  taskName,
  disabled,
  onUse,
}: {
  namespace: string;
  taskName: string;
  disabled: boolean;
  onUse: (name: string) => void;
}) {
  const { client, mode } = useSession();
  const location = useLocation();
  const rejected = useAdministrationAuthenticationError(client);
  const draft = useDefinitionDraft(client!, slot);
  const [open, setOpen] = useState(false);
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const locked = disabled || !!rejected;
  const pending = unresolved(draft);
  const sameNamespace = draft.namespace === namespace;
  const [ownerPath, ownerSearch = ''] = draft.returnPath?.split('?') ?? [];
  const sameEditor =
    !ownerPath ||
    workflowEditorDraftPart(ownerPath, ownerSearch) ===
      workflowEditorDraftPart(location.pathname, location.search);
  const canEdit = sameNamespace && sameEditor;

  if (mode !== 'live') return null;

  function startDraft() {
    const value = {
      ...initialDraft('ScheduledJob'),
      ...runtimePresetDraft('shell', false),
      name: '',
      namespace,
      schedule: '',
    };
    const search = new URLSearchParams(location.search);
    if (location.pathname === '/manifests/workflow') search.set('tab', 'tasks');
    const query = search.size ? `?${search}` : '';
    setDefinitionDraft(client!, slot, {
      name: '',
      namespace,
      spec: manifestSpecJSON(value),
      returnPath: location.pathname + query,
    });
    setError('');
    setReview(false);
  }

  function changeOpen(next: boolean) {
    if (next) {
      if (locked || !namespace) return;
      if (!draft.namespace) startDraft();
      else setReview(Boolean(draft.checked || draft.receipt || pending));
    }
    setOpen(next);
  }

  function edit(
    spec: string,
    name: string,
    commandInput: ExecutionCommandInput | null = draft.commandInput ?? null,
  ) {
    if (locked || pending || !canEdit || draft.receipt) return;
    setDefinitionDraft(client!, slot, {
      namespace,
      name,
      spec,
      returnPath: draft.returnPath,
      commandInput: commandInput ?? undefined,
    });
    setError('');
  }

  function reviewJob() {
    if (locked || pending) return;
    try {
      const commandError = definitionCommandInputError(draft);
      if (commandError) throw new Error(commandError);
      if (!draft.name) throw new Error('Enter a Job name.');
      const projected = importDefinitionSpec(draft.spec, 'ScheduledJob', namespace, draft.name);
      const issue = checkDraft(projected)[0];
      if (issue) throw new Error(issue.message);
      setError('');
      setReview(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check the Job configuration.');
    }
  }

  function attach(name: string) {
    const current = getDefinitionDraft(client!, slot);
    if (locked || !sameEditor || unresolved(current) || current.receipt?.namespace !== namespace)
      return;
    onUse(name);
    setDefinitionDraft(client!, slot, { namespace: '', name: '', spec: '{}' });
    setOpen(false);
  }

  function discardDraft() {
    if (unresolved(getDefinitionDraft(client!, slot))) return;
    if (canEdit) {
      setDefinitionDraft(client!, slot, { namespace: '', name: '', spec: '{}' });
      setOpen(false);
    } else {
      startDraft();
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger>
        <Button type="button" size="1" variant="outline" disabled={locked || !namespace}>
          {draft.namespace ? 'Resume job draft' : 'Create job'}
        </Button>
      </Dialog.Trigger>
      <Dialog.Content maxWidth="720px" className="workflow-task-job-dialog">
        <header>
          <Dialog.Title>{draft.receipt ? 'Saved job' : 'Create a job for this task'}</Dialog.Title>
          <Dialog.Description size="2" color="gray">
            This saves a reusable Job in <code>{draft.namespace}</code>. Add the ready Job to{' '}
            {taskName ? <strong>{taskName}</strong> : 'this task'}, then save the workflow
            separately.
          </Dialog.Description>
        </header>
        <div className="workflow-task-job-scroll" key={review ? 'review' : 'edit'}>
          {!sameNamespace && (
            <Text as="p" size="2" mt="3">
              This draft is in {draft.namespace}. A task in {namespace} can use only Jobs in its own
              namespace.
            </Text>
          )}
          {!sameEditor && (
            <Text as="p" size="2" mt="3">
              This Job draft belongs to another workflow.{' '}
              <Link to={draft.returnPath!} className="text-link" onClick={() => setOpen(false)}>
                Return to that workflow
              </Link>
            </Text>
          )}
          {review && (canEdit || pending || draft.receipt) ? (
            <DefinitionEditor
              embedded
              definitionKind="jobs"
              taskJob={{ onUse: canEdit && !locked ? attach : undefined }}
            />
          ) : (
            canEdit && (
              <div className="workflow-task-job-fields">
                <label className="form-field">
                  Job name
                  <TextField.Root
                    aria-label="Job name"
                    value={draft.name}
                    disabled={locked}
                    onChange={(event) => edit(draft.spec, event.target.value)}
                  />
                </label>
                <DefinitionFields
                  kind="jobs"
                  namespace={namespace}
                  spec={draft.spec}
                  disabled={locked}
                  change={(spec) => edit(spec, draft.name)}
                  commandInput={draft.commandInput}
                  changeCommand={(spec, input) => edit(spec, draft.name, input ?? null)}
                  workflowTask
                />
              </div>
            )
          )}
        </div>
        <div className="workflow-task-job-footer">
          {error && (
            <Text as="p" size="2" color="red" role="alert" mb="3">
              {error}
            </Text>
          )}
          <Flex gap="3" justify="end" wrap="wrap">
            <Dialog.Close>
              <Button type="button" variant="soft" color="gray">
                Return to workflow
              </Button>
            </Dialog.Close>
            {!pending && (
              <Button type="button" variant="ghost" color="gray" onClick={discardDraft}>
                {draft.receipt ? 'Keep saved job and clear draft' : 'Discard job draft'}
              </Button>
            )}
            {review && !pending && !draft.receipt && canEdit && (
              <Button type="button" variant="outline" onClick={() => setReview(false)}>
                Edit job configuration
              </Button>
            )}
            {!review && canEdit && (
              <Button type="button" disabled={locked} onClick={reviewJob}>
                Review job
              </Button>
            )}
          </Flex>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
}
