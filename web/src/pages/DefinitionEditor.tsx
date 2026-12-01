import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, Flex, Heading, Text, TextArea, TextField } from '@radix-ui/themes';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { PageHeading, ErrorState } from '../components';
import { Back, Facts } from '../monitoring-ui';
import { collectionPath, useBack } from '../monitoring-state';
import { useSession } from '../session';
import {
  definitionOperation,
  definitionCommandInputError,
  acceptDefinitionMerge,
  chooseDefinitionMerge,
  keepDraftAgainstLive,
  getDefinitionDraft,
  setDefinitionDraft,
  unresolved,
  useDefinitionDraft,
} from '../definition-state';
import {
  initialDraft,
  manifestSpecJSON,
  manifestYAML,
  workflowTasksFromSpec,
} from '../api/manifests';
import { importDefinitionSpec } from '../api/manifest-import';
import type { DefinitionKind } from '../api/definitions';
import { copyText } from '../clipboard';
import '../manifest.css';
import { mergeResolved } from '../definition-merge';
import { DefinitionReadiness } from '../DefinitionReadiness';
import { DefinitionFields } from '../DefinitionFields';
import { CheckedJobSchedule, DefinitionReview, JobDefinitionChanges } from '../DefinitionReview';
import { APIError, OBSERVATION_MS } from '../api/transport';
import { useAdministrationAuthenticationError } from '../administration-state';
import { JobBehaviorPreview } from '../JobBehaviorPreview';
import { focusJobSection, type JobSection } from '../job-authoring-focus';
import '../job-journey.css';
import type { ExecutionCommandInput } from '../execution-command';
import { workspaceName } from '../workspace';
import type { WorkflowTaskEditing } from '../WorkflowTasksEditor';
import {
  clearWorkflowEditorView,
  readWorkflowTaskNames,
  workflowEditorDraftPart,
  writeWorkflowTaskNames,
} from '../workflow-draft-storage';

function workflowJobReferenceIssue(spec: string, error: APIError) {
  const field = /^spec\.tasks\[(\d+)\]\.jobRef\.name$/.exec(error.field);
  if (!field) return undefined;
  try {
    const index = Number(field[1]);
    const task = workflowTasksFromSpec(JSON.parse(spec)?.tasks)[index];
    if (task?.name) return { index, name: task.name };
  } catch {
    // The check's diagnostic remains available if no task can be identified.
  }
  return undefined;
}

export function DefinitionEditor({
  embedded = false,
  definitionKind,
  onOpenDraftYAML,
  onEditWorkflowJobReference,
  taskJob,
}: {
  embedded?: boolean;
  definitionKind?: DefinitionKind;
  onOpenDraftYAML?: () => void;
  onEditWorkflowJobReference?: (index: number) => void;
  taskJob?: { onUse?: (name: string) => void };
}) {
  const { kind: routeKind } = useParams();
  const location = useLocation();
  const kind: DefinitionKind = definitionKind ?? (routeKind === 'workflows' ? 'workflows' : 'jobs');
  const collection = collectionPath(location, kind);
  const previous = useBack(collection);
  const slot = taskJob ? 'workflow-task-job' : kind;
  const { client, mode, identity: sessionIdentity, targetTenant } = useSession();
  const sample = mode === 'demo';
  const rejected = useAdministrationAuthenticationError(client);
  const draft = useDefinitionDraft(client!, slot);
  // Reopening an editor may refresh a retained receipt. A save here still shows its receipt.
  const [receiptOnEntry] = useState(() => draft.receipt?.request_id);
  const nameDraftPart = embedded
    ? workflowEditorDraftPart(location.pathname, location.search)
    : JSON.stringify(['definition', draft.namespace, draft.name, draft.loaded?.uid]);
  const [params] = useSearchParams();
  const [confirm, setConfirm] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [reload, setReload] = useState(false);
  const [workflowCopy, setWorkflowCopy] = useState<{
    source: string;
    draftSpec?: string;
    message: string;
    yaml?: string;
  }>();
  const keep = useRef<HTMLButtonElement>(null);
  const saveDenialNotice = useRef<HTMLElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const checkButton = useRef<HTMLButtonElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const checkingFromButton = useRef(false);
  const recovery = useRef({ requestID: '', until: 0, attempts: 0 });
  const authoring = useRef<HTMLDivElement>(null);
  const workflowTasks = useRef<WorkflowTaskEditing>(null);
  const pending = unresolved(draft);
  const requestedName = params.get('name');
  const requestedNamespace = params.get('namespace');
  const back =
    kind === 'workflows' &&
    requestedName &&
    requestedNamespace &&
    /^\/workflows\/[^/?]+(?:\?|$)/.test(previous)
      ? previous
      : collection;
  const retainedTarget = Boolean(
    !embedded &&
    requestedName &&
    (draft.name || draft.namespace || draft.spec !== '{}') &&
    (requestedName !== draft.name ||
      (requestedNamespace && requestedNamespace !== draft.namespace)),
  );
  const refreshSavedJob = Boolean(
    kind === 'jobs' &&
    !embedded &&
    !taskJob &&
    !sample &&
    !draft.error &&
    !draft.conflict &&
    draft.receipt &&
    draft.receipt.state !== 'validated' &&
    draft.receipt.request_id === receiptOnEntry &&
    requestedName === draft.receipt.name &&
    requestedNamespace === draft.receipt.namespace &&
    draft.loaded?.uid === draft.receipt.uid &&
    draft.spec === draft.receipt.spec_json,
  );
  const blocked = pending || Boolean(rejected) || retainedTarget || refreshSavedJob;
  const commandError = kind === 'jobs' ? definitionCommandInputError(draft) : '';
  const savedJob = kind === 'jobs' && !embedded && !taskJob ? draft.loaded : undefined;
  const savedWorkflow = kind === 'workflows' && !embedded && !blocked ? draft.loaded : undefined;
  const workflowCopySource =
    savedWorkflow && JSON.stringify([savedWorkflow.uid, savedWorkflow.resource_version]);
  const currentWorkflowCopy =
    workflowCopy &&
    workflowCopy.source === workflowCopySource &&
    (workflowCopy.draftSpec === undefined || workflowCopy.draftSpec === draft.spec)
      ? workflowCopy
      : undefined;
  const workload = kind === 'jobs' ? 'job' : 'workflow';
  const reviewSaveDenial = draft.saveDenied === 'unacknowledged';
  const deniedCheck = !rejected && draft.checkDenied ? draft.error : undefined;
  const jobReferenceIssue =
    kind === 'workflows' &&
    !blocked &&
    draft.failedWorkflowCheckSpec === draft.spec &&
    draft.error instanceof APIError &&
    (!embedded || onEditWorkflowJobReference)
      ? workflowJobReferenceIssue(draft.spec, draft.error)
      : undefined;
  const reviewed =
    !commandError && !draft.receipt && !draft.merge && (!draft.error || draft.unknown)
      ? draft.checked?.spec_json
      : undefined;
  const canSave = Boolean(
    reviewed && !blocked && !draft.conflict && !draft.error && !draft.saveDenied && !commandError,
  );
  useEffect(() => {
    if (draft.busy || !checkingFromButton.current) return;
    checkingFromButton.current = false;
    if (
      document.activeElement === document.body ||
      document.activeElement === checkButton.current
    ) {
      (canSave ? saveButton.current : checkButton.current)?.focus();
    }
  }, [canSave, draft.busy]);
  useEffect(() => {
    if (embedded) reviewHeading.current?.focus();
  }, [embedded]);
  useEffect(() => {
    if (!draft.unknown || !draft.requestID || draft.busy || rejected) return;
    if (recovery.current.requestID !== draft.requestID)
      recovery.current = {
        requestID: draft.requestID,
        until: Date.now() + OBSERVATION_MS,
        attempts: 0,
      };
    const remaining = recovery.current.until - Date.now();
    if (remaining <= 0) return;
    const delay = Math.min(
      remaining,
      Math.max(
        draft.error instanceof APIError ? draft.error.retryAfter : 0,
        Math.min(15000, 2000 * 2 ** recovery.current.attempts),
      ),
    );
    const timer = setTimeout(() => {
      recovery.current.attempts++;
      void definitionOperation(client!, slot, 'reconcile');
    }, delay);
    return () => clearTimeout(timer);
  }, [client, slot, draft.unknown, draft.requestID, draft.busy, draft.error, rejected]);
  useEffect(() => {
    if (taskJob || draft.namespace || draft.name || draft.spec !== '{}') return;
    const initial = initialDraft(kind === 'jobs' ? 'ScheduledJob' : 'WorkflowJob');
    setDefinitionDraft(client!, slot, {
      namespace:
        params.get('namespace') ??
        (sample ? (kind === 'jobs' ? 'platform' : 'finance-prod') : initial.namespace),
      name: params.get('name') ?? initial.name,
      spec: params.has('name') ? '{}' : manifestSpecJSON(initial),
      message: params.has('name')
        ? 'Load the existing definition before editing its spec.'
        : undefined,
    });
  }, [client, kind, params, draft.namespace, draft.name, draft.spec, sample, slot, taskJob]);
  const identity = Boolean(draft.namespace && draft.name);
  const waitingForLoad =
    refreshSavedJob || (!embedded && !!requestedName && !draft.loaded && draft.spec === '{}');
  useEffect(() => {
    if (
      !embedded &&
      !rejected &&
      !retainedTarget &&
      requestedName &&
      identity &&
      waitingForLoad &&
      !pending &&
      !draft.error
    )
      void definitionOperation(client!, slot, refreshSavedJob ? 'refresh' : 'load');
  }, [
    client,
    kind,
    embedded,
    slot,
    requestedName,
    retainedTarget,
    identity,
    waitingForLoad,
    refreshSavedJob,
    draft.error,
    pending,
    rejected,
  ]);
  function edit(
    key: 'namespace' | 'name' | 'spec',
    value: string,
    commandInput: ExecutionCommandInput | null = draft.commandInput ?? null,
  ) {
    if (blocked || (!embedded && requestedName && key !== 'spec')) return;
    setDefinitionDraft(client!, slot, {
      ...draft,
      [key]: value,
      commandInput: commandInput ?? undefined,
      merge: undefined,
      checked: undefined,
      receipt: undefined,
      requestID: undefined,
      error: undefined,
      message: undefined,
      ...(key !== 'spec' ? { loaded: undefined } : {}),
    });
  }
  function focusTasks() {
    const tasks = authoring.current?.querySelector<HTMLElement>('.workflow-tasks-editor');
    const field = tasks?.querySelector<HTMLElement>('input[aria-invalid="true"]') ?? tasks;
    field?.scrollIntoView({ block: 'nearest' });
    field?.focus({ preventScroll: true });
  }
  function unfinishedTaskName(action = 'checking or saving this definition') {
    if (kind !== 'workflows') return false;
    const current = getDefinitionDraft(client!, slot);
    let tasks: unknown;
    try {
      tasks = JSON.parse(current.spec)?.tasks;
    } catch {
      // The definition check reports invalid JSON separately.
    }
    if (!Array.isArray(tasks) || !readWorkflowTaskNames(client!, nameDraftPart, tasks).length)
      return false;
    setDefinitionDraft(client!, slot, {
      ...current,
      message: `Resolve the task name in Workflow tasks before ${action}.`,
    });
    focusTasks();
    return true;
  }
  async function copyWorkflowYAML(copyDraft: boolean) {
    if (!savedWorkflow || !workflowCopySource) return;
    setWorkflowCopy(undefined);
    if (copyDraft && unfinishedTaskName('copying this draft')) return;
    const current = copyDraft ? getDefinitionDraft(client!, slot) : undefined;
    const label = copyDraft ? 'Draft' : 'Saved';
    let message: string;
    let yaml: string | undefined;
    try {
      const source = importDefinitionSpec(
        current?.spec ?? savedWorkflow.spec_json,
        'WorkflowJob',
        current?.namespace ?? savedWorkflow.namespace,
        current?.name ?? savedWorkflow.name,
      );
      const output = manifestYAML(source);
      if (await copyText(output)) {
        message = `${label} Workflow YAML copied.`;
      } else {
        message = `Clipboard unavailable. Select the ${label.toLowerCase()} YAML below to copy it.`;
        yaml = output;
      }
    } catch (error) {
      message =
        error instanceof Error
          ? error.message
          : `Could not prepare the ${label.toLowerCase()} YAML.`;
    }
    setWorkflowCopy({ source: workflowCopySource, draftSpec: current?.spec, message, yaml });
  }
  function editSection(section: JobSection) {
    const command =
      section === 'container' && commandError
        ? authoring.current?.querySelector<HTMLTextAreaElement>('textarea[aria-label="Command"]')
        : undefined;
    if (command) {
      command.focus();
      return;
    }
    let validObject: boolean;
    try {
      const value: unknown = JSON.parse(draft.spec);
      validObject = value !== null && typeof value === 'object' && !Array.isArray(value);
    } catch {
      validObject = false;
    }
    if (!validObject || !focusJobSection(authoring.current, section)) {
      const details = authoring.current?.querySelector<HTMLDetailsElement>('.definition-raw');
      if (details) {
        details.open = true;
        details.querySelector('textarea')?.focus();
      }
      return;
    }
  }
  const rawSpec = (
    <details className="advanced-details definition-raw">
      <summary>Advanced spec JSON</summary>
      {savedWorkflow && workflowCopySource && (
        <Flex gap="2" align="center" wrap="wrap" mb="2">
          <Button
            type="button"
            size="1"
            variant="outline"
            color="gray"
            onClick={() => void copyWorkflowYAML(false)}
          >
            Copy saved YAML
          </Button>
          {draft.spec !== savedWorkflow.spec_json && !draft.merge && (
            <Button
              type="button"
              size="1"
              variant="outline"
              color="gray"
              onClick={() => void copyWorkflowYAML(true)}
            >
              Copy draft YAML
            </Button>
          )}
          {currentWorkflowCopy && (
            <Text size="1" role="status">
              {currentWorkflowCopy.message}
            </Text>
          )}
        </Flex>
      )}
      {savedWorkflow && currentWorkflowCopy?.yaml && (
        <TextArea
          aria-label={
            currentWorkflowCopy.draftSpec === undefined
              ? 'Saved Workflow YAML'
              : 'Draft Workflow YAML'
          }
          value={currentWorkflowCopy.yaml}
          rows={12}
          readOnly
        />
      )}
      {commandError ? (
        <Text as="p" size="2">
          Finish the Command field before viewing or editing its generated JSON.
        </Text>
      ) : (
        <TextArea
          aria-label="Definition spec JSON"
          className="manifest-yaml"
          rows={22}
          value={draft.spec}
          disabled={blocked}
          onChange={(e) => edit('spec', e.target.value, null)}
        />
      )}
    </details>
  );
  return (
    <div
      className={`definition-editor${!embedded && kind === 'jobs' ? ' job-authoring' : ''}`}
      ref={authoring}
    >
      {!embedded && <Back to={back}>Back to {kind === 'jobs' ? 'Jobs' : 'Workflows'}</Back>}
      {!embedded && (
        <PageHeading
          title={kind === 'jobs' ? 'Job definition' : 'Workflow definition'}
          action={
            <Flex gap="2" align="center" wrap="wrap">
              {kind === 'workflows' && !waitingForLoad && draft.spec !== '{}' && (
                <Button size="1" variant="outline" color="gray" onClick={focusTasks}>
                  Edit tasks
                </Button>
              )}
              <Button
                size="1"
                variant="ghost"
                color="gray"
                disabled={Boolean(draft.busy) || Boolean(rejected)}
                onClick={() => setDiscard(true)}
              >
                Discard draft
              </Button>
              <Button
                size="2"
                disabled={!identity || waitingForLoad || retainedTarget || Boolean(commandError)}
                onClick={() => {
                  if (!unfinishedTaskName()) reviewHeading.current?.focus();
                }}
              >
                Review changes
              </Button>
            </Flex>
          }
        />
      )}
      {draft.saveDenied === 'acknowledged' && (
        <section className="m4-notice" role="status" tabIndex={-1} ref={saveDenialNotice}>
          <Text as="p" size="2" weight="medium">
            Save was denied
          </Text>
          <Text as="p" size="1" mt="2">
            Your draft is still in this tab. Check it against the cluster again before saving.
          </Text>
        </section>
      )}
      {retainedTarget && (
        <section className="m4-notice" aria-label="Another definition draft is open">
          <Text as="p" size="2">
            {draft.name
              ? `Your draft for ${draft.name} in ${draft.namespace} is still open and is read-only here.`
              : 'An unfinished draft is still open and is read-only here.'}
          </Text>
          <Text as="p" size="1" color="gray">
            Discard the retained draft to open {requestedName}
            {requestedNamespace && ` in ${requestedNamespace}`}.
          </Text>
          <Link
            className="record-link"
            to={{
              pathname: location.pathname,
              search: new URLSearchParams({
                name: draft.name,
                namespace: draft.namespace,
              }).toString(),
            }}
            state={location.state}
          >
            Review retained draft
          </Link>
        </section>
      )}
      {refreshSavedJob && (
        <Text as="p" size="2" color="gray" role="status">
          Reading the current Job definition…
        </Text>
      )}
      {commandError && (
        <section className="configuration-errors" role="alert" aria-label="Command needs attention">
          <Text as="p" size="2">
            {commandError} Finish the Command field before reviewing, checking, or saving.
          </Text>
          <Button size="1" variant="outline" mt="3" onClick={() => editSection('container')}>
            Edit command
          </Button>
        </section>
      )}
      {!embedded && (
        <section className="authoring-settings-group" data-job-section="general">
          <Heading as="h2" size="3" weight="medium">
            General
          </Heading>
          <div>
            <div className="manifest-fields">
              {(['name', 'namespace'] as const).map((key) => (
                <label className="manifest-field" key={key}>
                  <Text size="1" weight="medium">
                    {key === 'name' ? 'Name' : 'Namespace'}
                  </Text>
                  <TextField.Root
                    aria-label={key === 'name' ? 'Definition name' : 'Definition namespace'}
                    value={draft[key]}
                    disabled={blocked || !!requestedName}
                    onChange={(e) => edit(key, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <Flex gap="3" wrap="wrap">
              <Button
                size="1"
                color="gray"
                variant="outline"
                disabled={!identity || blocked}
                onClick={() => setReload(true)}
              >
                {draft.loaded ? 'Reload live definition' : 'Load existing definition'}
              </Button>
            </Flex>
          </div>
        </section>
      )}
      {draft.loaded && (
        <details className="advanced-details">
          <summary>Resource identity and version</summary>
          <Facts
            rows={[
              ['Resource UID', <code>{draft.loaded.uid}</code>],
              ['Resource version', draft.loaded.resource_version],
              ['Generation', draft.loaded.generation],
            ]}
          />
        </details>
      )}
      {!embedded && (
        <>
          {kind === 'jobs' && (
            <a className="job-preview-jump" href="#job-edit-preview">
              Preview how this job will run
            </a>
          )}
          <div className={kind === 'jobs' ? 'job-authoring-layout' : undefined}>
            <div className="job-authoring-form">
              {draft.spec !== '{}' && (
                <DefinitionFields
                  key={`${draft.namespace}/${draft.name}/${draft.loaded?.uid ?? ''}/${draft.loaded?.resource_version ?? ''}`}
                  kind={kind}
                  namespace={draft.namespace}
                  spec={draft.spec}
                  disabled={blocked}
                  nameDraftPart={nameDraftPart}
                  workflowTasksRef={workflowTasks}
                  change={(value) => edit('spec', value)}
                  commandInput={draft.commandInput}
                  changeCommand={(value, input) => edit('spec', value, input ?? null)}
                />
              )}
              {rawSpec}
            </div>
            {kind === 'jobs' && !rejected && (
              <aside className="job-authoring-preview" id="job-edit-preview">
                {commandError ? (
                  <section className="m4-notice" aria-label="Unfinished command">
                    <Heading as="h2" size="3">
                      Command is unfinished
                    </Heading>
                    <Text as="p" size="2" mt="2">
                      Finish the Command field to preview how this Job will run.
                    </Text>
                    <Button
                      size="1"
                      variant="outline"
                      mt="3"
                      onClick={() => editSection('container')}
                    >
                      Edit command
                    </Button>
                  </section>
                ) : (
                  <JobBehaviorPreview
                    namespace={draft.namespace}
                    name={draft.name}
                    spec={draft.spec}
                    context={draft.loaded ? 'edit' : 'create'}
                    onEdit={editSection}
                  />
                )}
              </aside>
            )}
          </div>
        </>
      )}
      {!waitingForLoad && (
        <section
          className="authoring-group definition-review"
          aria-labelledby="definition-review-title"
        >
          <Heading
            as="h2"
            size="4"
            weight="medium"
            id="definition-review-title"
            ref={reviewHeading}
            tabIndex={-1}
          >
            {reviewed
              ? savedJob
                ? 'Checked changes'
                : 'Checked configuration'
              : draft.receipt
                ? 'Saved configuration'
                : savedJob
                  ? 'Review changes'
                  : 'Review configuration'}
          </Heading>
          {draft.receipt && !sample && (
            <DefinitionReadiness kind={kind} receipt={draft.receipt} taskJob={taskJob} />
          )}
          {draft.receipt && sample && (
            <Text as="p" size="2" color="gray" mb="3">
              Saved for this session.
            </Text>
          )}
          {reviewed && !draft.receipt && (
            <Text as="p" size="2" color="gray" mb="3">
              {sample
                ? 'Sample configuration checked. Save to keep it for this session.'
                : 'Checked against the cluster. Your changes have not been saved.'}
            </Text>
          )}
          {!commandError &&
            (savedJob && !draft.receipt ? (
              <JobDefinitionChanges saved={savedJob} spec={reviewed ?? draft.spec} />
            ) : (
              <DefinitionReview
                kind={kind}
                namespace={draft.namespace}
                name={draft.name}
                spec={draft.receipt?.spec_json ?? reviewed ?? draft.spec}
                showSaveNotice={!draft.receipt}
              />
            ))}
          {kind === 'jobs' && !sample && reviewed && draft.checked && (
            <CheckedJobSchedule checked={draft.checked} />
          )}
          {deniedCheck && (
            <>
              <ErrorState
                error={deniedCheck}
                forbiddenHelp={
                  <>
                    The cluster check requires <code>{workload}:Apply</code> for{' '}
                    <code>
                      {draft.namespace}/{draft.name}
                    </code>{' '}
                    in <strong>{workspaceName(sessionIdentity, targetTenant)}</strong>. Your draft
                    remains in this tab.
                    {onOpenDraftYAML && ' Share its YAML with an authorized author to continue.'}
                  </>
                }
              />
              {onOpenDraftYAML && (
                <Button size="1" variant="outline" mt="2" onClick={onOpenDraftYAML}>
                  Open draft YAML
                </Button>
              )}
            </>
          )}
          {jobReferenceIssue && (
            <section aria-label="Workflow Job reference needs attention">
              <ErrorState error={draft.error!} />
              <Button
                size="1"
                variant="outline"
                mt="2"
                onClick={() => {
                  if (embedded) onEditWorkflowJobReference?.(jobReferenceIssue.index);
                  else workflowTasks.current?.focusJobReference(jobReferenceIssue.index);
                }}
              >
                Edit Job reference for {jobReferenceIssue.name}
              </Button>
            </section>
          )}
          <Flex className="definition-action-bar" gap="3" align="center" wrap="wrap">
            {(!taskJob || !draft.receipt) && (
              <Button
                size="2"
                ref={checkButton}
                color={reviewed || draft.receipt ? 'gray' : 'blue'}
                variant={reviewed || draft.receipt ? 'outline' : 'solid'}
                disabled={!identity || blocked || Boolean(draft.conflict) || Boolean(commandError)}
                loading={draft.busy === 'check'}
                onClick={() => {
                  if (commandError || unfinishedTaskName()) return;
                  checkingFromButton.current = document.activeElement === checkButton.current;
                  void definitionOperation(client!, slot, 'check');
                }}
              >
                {sample ? 'Check sample definition' : 'Check against cluster'}
              </Button>
            )}
            {!draft.receipt && (
              <Button
                size="2"
                ref={saveButton}
                variant={canSave ? 'solid' : 'outline'}
                color={canSave ? 'blue' : 'gray'}
                disabled={!canSave}
                onClick={() => {
                  if (canSave && !unfinishedTaskName()) setConfirm(true);
                }}
              >
                Save definition
              </Button>
            )}
            {draft.busy === 'apply' && (
              <Text size="2" color="gray" role="status">
                Saving…
              </Text>
            )}
          </Flex>
        </section>
      )}
      {embedded && !taskJob && rawSpec}
      {!deniedCheck && !jobReferenceIssue && (rejected || draft.error) && (
        <ErrorState error={(rejected || draft.error)!} />
      )}
      {draft.loaded &&
        !draft.unknown &&
        draft.error instanceof APIError &&
        draft.error.status === 409 && (
          <section className="m4-notice" role="status">
            <Text as="p" size="2">
              The live resource version changed. Your edits are still here.
            </Text>
            <Text as="p" size="1" color="gray" mt="2">
              Compare the live spec first. If only status changed, this refresh keeps your edits and
              updates the version safely.
            </Text>
            <Button
              mt="3"
              size="1"
              variant="outline"
              disabled={blocked}
              onClick={() => void definitionOperation(client!, slot, 'refresh')}
            >
              Refresh version and keep edits
            </Button>
          </section>
        )}
      {draft.conflict && (
        <section className="m4-notice" aria-label="Live definition conflict">
          <Text as="p" size="2" weight="medium">
            Review the changed live definition
          </Text>
          <details>
            <summary>Current live spec (version {draft.conflict.resource_version})</summary>
            <TextArea
              aria-label="Conflicting live spec"
              readOnly
              rows={10}
              value={draft.conflict.spec_json}
            />
          </details>
          <Text as="p" size="1" color="gray" mt="2">
            Your edited spec remains in the editor. Review the changes before saving again.
          </Text>
          <Flex gap="3" mt="3" wrap="wrap">
            {draft.loaded?.uid === draft.conflict.uid && (
              <Button
                size="1"
                variant="outline"
                disabled={blocked}
                onClick={() => keepDraftAgainstLive(client!, slot)}
              >
                Merge changes
              </Button>
            )}
            <Button size="1" variant="ghost" disabled={blocked} onClick={() => setReload(true)}>
              Replace draft with live spec
            </Button>
          </Flex>
        </section>
      )}
      {draft.merge && (
        <section className="m4-notice definition-merge" aria-label="Merged definition draft">
          <Heading as="h2" size="3">
            Merged draft
          </Heading>
          {draft.merge.conflicts.map((field) => (
            <div key={field.path} className="definition-merge-field">
              <Heading as="h3" size="2">
                <code>{field.path}</code>
              </Heading>
              <details>
                <summary>Original value</summary>
                <pre>{field.base}</pre>
              </details>
              <Flex gap="3" wrap="wrap" mt="2">
                <div>
                  <Text as="p" size="2">
                    Your value
                  </Text>
                  <pre>{field.local}</pre>
                  <Button
                    size="1"
                    variant={draft.merge?.choices[field.path] === 'local' ? 'solid' : 'outline'}
                    disabled={blocked}
                    onClick={() => chooseDefinitionMerge(client!, slot, field.path, 'local')}
                  >
                    Use my value
                  </Button>
                </div>
                <div>
                  <Text as="p" size="2">
                    Live value
                  </Text>
                  <pre>{field.live}</pre>
                  <Button
                    size="1"
                    variant={draft.merge?.choices[field.path] === 'live' ? 'solid' : 'outline'}
                    disabled={blocked}
                    onClick={() => chooseDefinitionMerge(client!, slot, field.path, 'live')}
                  >
                    Use live value
                  </Button>
                </div>
              </Flex>
            </div>
          ))}
          <details open={!draft.merge.conflicts.length}>
            <summary>Combined configuration</summary>
            <TextArea
              aria-label="Merged definition spec"
              readOnly
              rows={12}
              value={draft.merge.spec}
            />
          </details>
          <Button
            mt="3"
            disabled={blocked || !mergeResolved(draft.merge)}
            onClick={() => acceptDefinitionMerge(client!, slot)}
          >
            Use merged draft
          </Button>
        </section>
      )}
      {draft.message &&
        draft.message !== 'Cluster dry-run passed. No definition has been saved.' &&
        draft.message !==
          'Definition write accepted. Operator projection and execution are observed separately.' && (
          <section className="m4-notice" role="status">
            <Text as="p" size="2">
              {draft.message}
            </Text>
          </section>
        )}
      {draft.unknown && (
        <section className="m4-notice" role="status">
          <Text as="p" size="2">
            Save outcome unknown
          </Text>
          <Text as="p" size="1" color="gray">
            The cluster may have saved this definition. Keep this draft and check the result before
            taking another action.
          </Text>
          <Button
            size="1"
            color="gray"
            variant="outline"
            mt="3"
            loading={draft.busy === 'reconcile'}
            disabled={Boolean(draft.busy) || Boolean(rejected)}
            onClick={() => void definitionOperation(client!, slot, 'reconcile')}
          >
            Check save outcome
          </Button>
        </section>
      )}
      {(draft.checked || draft.receipt) && (
        <details className="advanced-details definition-request">
          <summary>Request details</summary>
          <Facts
            rows={[
              ['Write state', draft.receipt?.state ?? 'Validated only'],
              ['Request ID', <code>{draft.receipt?.request_id ?? draft.requestID}</code>],
              [
                'Manifest digest',
                <code>{draft.receipt?.manifest_digest ?? draft.checked?.manifest_digest}</code>,
              ],
            ]}
          />
        </details>
      )}
      <Dialog.Root
        open={confirm || reviewSaveDenial}
        onOpenChange={(open) => {
          setConfirm(open);
          if (!open && reviewSaveDenial)
            setDefinitionDraft(client!, slot, { ...draft, saveDenied: 'acknowledged' });
        }}
      >
        <Dialog.Content
          maxWidth="640px"
          className="definition-confirm"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (saveDenialNotice.current) saveDenialNotice.current.focus();
            else if (!saveButton.current?.disabled) saveButton.current?.focus();
            else reviewHeading.current?.focus();
          }}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            keep.current?.focus();
          }}
        >
          <Dialog.Title>
            {reviewSaveDenial
              ? 'Save was denied'
              : draft.loaded
                ? 'Save changes?'
                : `Create this ${workload}?`}
          </Dialog.Title>
          <Dialog.Description size="2">
            {reviewSaveDenial
              ? 'The server refused this save. No definition changes were written.'
              : sample
                ? `Save the sample definition in ${draft.namespace} for this session.`
                : `Save the cluster-checked configuration to ${draft.namespace}.`}
          </Dialog.Description>
          {reviewSaveDenial ? (
            <Text as="p" size="2" mt="3">
              Your draft stays in this tab. You can review or edit it now. Check against the cluster
              again after access is restored.
            </Text>
          ) : (
            <>
              {rejected && <ErrorState error={rejected} />}
              {savedJob && draft.checked ? (
                <JobDefinitionChanges saved={savedJob} spec={draft.checked.spec_json} />
              ) : (
                <DefinitionReview
                  kind={kind}
                  namespace={draft.namespace}
                  name={draft.name}
                  spec={draft.checked?.spec_json ?? '{}'}
                />
              )}
              <details className="advanced-details">
                <summary>Checked JSON and version protection</summary>
                <Facts
                  rows={[
                    ['Expected UID', draft.loaded?.uid || 'Create only'],
                    ['Expected version', draft.loaded?.resource_version || 'No existing resource'],
                    ['Digest', <code>{draft.checked?.manifest_digest}</code>],
                  ]}
                />
                <Text as="p" size="1" color="gray" mb="2">
                  {sample
                    ? 'The sample saves this checked JSON.'
                    : 'The save request sends this checked JSON, including any defaults supplied by the cluster.'}
                </Text>
                <TextArea
                  aria-label="Checked definition spec"
                  className="manifest-yaml"
                  readOnly
                  rows={12}
                  value={draft.checked?.spec_json ?? ''}
                />
              </details>
            </>
          )}
          <Flex gap="3" justify="end" wrap="wrap" mt="4">
            <Dialog.Close>
              <Button ref={keep} size="1" color="gray" variant="soft">
                {reviewSaveDenial ? 'Back to draft' : 'Keep reviewing'}
              </Button>
            </Dialog.Close>
            {!reviewSaveDenial && (
              <Button
                size="2"
                color="blue"
                disabled={!canSave}
                onClick={() => {
                  if (!canSave || unfinishedTaskName()) return;
                  void definitionOperation(client!, slot, 'apply').finally(() => setConfirm(false));
                }}
              >
                Confirm save
              </Button>
            )}
          </Flex>
        </Dialog.Content>
      </Dialog.Root>
      <Dialog.Root open={discard} onOpenChange={setDiscard}>
        <Dialog.Content maxWidth="450px">
          <Dialog.Title>Discard this draft?</Dialog.Title>
          <Dialog.Description size="2">
            Your local draft and its receipt will be cleared.
            {draft.unknown
              ? ' The cluster may have saved this definition. Record the request ID before discarding the draft.'
              : ''}
          </Dialog.Description>
          {draft.unknown && (
            <Facts
              rows={[
                ['Unconfirmed request', <code>{draft.requestID}</code>],
                ['Digest', <code>{draft.checked?.manifest_digest}</code>],
              ]}
            />
          )}
          <Flex gap="3" justify="end" mt="4">
            <Dialog.Close>
              <Button size="1" color="gray" variant="soft">
                Keep draft
              </Button>
            </Dialog.Close>
            <Button
              size="1"
              color="gray"
              disabled={Boolean(draft.busy) || Boolean(rejected)}
              onClick={() => {
                setDefinitionDraft(client!, slot, { namespace: '', name: '', spec: '{}' });
                if (slot === 'workflows' && !embedded) {
                  clearWorkflowEditorView(client!, location.pathname, location.search);
                  writeWorkflowTaskNames(client!, nameDraftPart, []);
                  const job = getDefinitionDraft(client!, 'workflow-task-job');
                  const [path, search = ''] = job.returnPath?.split('?') ?? [];
                  if (
                    path &&
                    !unresolved(job) &&
                    workflowEditorDraftPart(path, search) ===
                      workflowEditorDraftPart(location.pathname, location.search)
                  )
                    setDefinitionDraft(client!, 'workflow-task-job', {
                      namespace: '',
                      name: '',
                      spec: '{}',
                    });
                }
                setDiscard(false);
              }}
            >
              Discard draft
            </Button>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>
      <Dialog.Root open={reload} onOpenChange={setReload}>
        <Dialog.Content maxWidth="450px">
          <Dialog.Title>Load the live definition?</Dialog.Title>
          <Dialog.Description size="2">
            The live definition will replace your draft. Any unsaved edits will be lost.
          </Dialog.Description>
          {rejected && <ErrorState error={rejected} />}
          <Flex gap="3" justify="end" mt="4">
            <Dialog.Close>
              <Button size="1" color="gray" variant="soft">
                Keep editing
              </Button>
            </Dialog.Close>
            <Button
              size="1"
              color="gray"
              disabled={blocked}
              onClick={() => {
                setReload(false);
                if (kind === 'workflows') writeWorkflowTaskNames(client!, nameDraftPart, []);
                void definitionOperation(client!, slot, 'load');
              }}
            >
              Load live spec
            </Button>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  );
}
