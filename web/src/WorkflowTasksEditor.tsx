import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { Button, Flex, Heading, Select, Table, Text, TextField } from '@radix-ui/themes';
import { useLocation } from 'react-router-dom';
import type { Task } from './api/manifests';
import { WorkflowGraph } from './WorkflowGraph';
import { WorkflowJobPicker } from './WorkflowJobPicker';
import { WorkflowTaskJobDialog } from './WorkflowTaskJobDialog';
import { useSession } from './session';
import {
  readWorkflowDraft,
  readWorkflowTaskNames,
  workflowEditorDraftPart,
  writeWorkflowDraft,
  writeWorkflowTaskNames,
} from './workflow-draft-storage';

export type WorkflowTaskEditing = { focusJobReference: (index: number) => void };

function taskNameError(tasks: Task[], selected: number, name: string) {
  if (!name) return 'Enter a task name.';
  if ([...name].length > 128) return 'Use a task name of at most 128 characters.';
  if (tasks.some((entry, index) => index !== selected && entry.name === name))
    return 'This name is already in use. Enter a unique task name.';
  return '';
}

export function WorkflowTasksEditor({
  tasks,
  namespace,
  disabled,
  nameDraftPart,
  editorRef,
  onChange,
}: {
  tasks: Task[];
  namespace: string;
  disabled: boolean;
  nameDraftPart: string;
  editorRef?: Ref<WorkflowTaskEditing>;
  onChange: (tasks: Task[], sourceIndices?: number[]) => void;
}) {
  const { client } = useSession();
  const location = useLocation();
  const editorPart = workflowEditorDraftPart(location.pathname, location.search);
  const selectionPart = 'selection:' + editorPart;
  const [selection, changeSelection] = useState(() => {
    const restored = readWorkflowDraft(client!, selectionPart);
    return typeof restored === 'number' && Number.isInteger(restored) && restored >= 0
      ? restored
      : 0;
  });
  function setSelection(index: number) {
    changeSelection(index);
    writeWorkflowDraft(client!, selectionPart, index);
  }
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [, updateNameEdits] = useState(0);
  const nameHintID = useId();
  const selected = Math.min(selection, tasks.length - 1);
  const task = tasks[selected];
  const jobReference = useRef<HTMLInputElement>(null);
  const focusOnSelection = useRef<number | undefined>(undefined);
  useImperativeHandle(editorRef, () => ({
    focusJobReference(index) {
      if (disabled || !tasks[index]) return;
      if (index === selected) jobReference.current?.focus();
      else {
        focusOnSelection.current = index;
        setSelection(index);
      }
    },
  }));
  useLayoutEffect(() => {
    if (focusOnSelection.current !== selected) return;
    focusOnSelection.current = undefined;
    jobReference.current?.focus();
  }, [selected]);
  const edits = readWorkflowTaskNames(client!, nameDraftPart, tasks);
  const nameEdit = edits.find((edit) => edit.index === selected);
  const nameHint = nameEdit
    ? taskNameError(tasks, selected, nameEdit.value) || 'Press Enter to apply this task name.'
    : '';
  function taskChange(patch: Partial<Task>) {
    if (!disabled)
      onChange(tasks.map((entry, index) => (index === selected ? { ...entry, ...patch } : entry)));
  }
  function rename(value: string) {
    if (!task || disabled || (!nameEdit && value === task.name)) return;
    const previous = task.name;
    const otherEdits = edits.filter((edit) => edit.index !== selected);
    const error = value !== previous ? taskNameError(tasks, selected, value) : '';
    writeWorkflowTaskNames(
      client!,
      nameDraftPart,
      error ? [...otherEdits, { index: selected, name: previous, value }] : otherEdits,
    );
    updateNameEdits((version) => version + 1);
    if (error || value === previous) return;
    if (!previous || tasks.some((entry, index) => index !== selected && entry.name === previous)) {
      taskChange({ name: value });
      return;
    }
    onChange(
      tasks.map((entry, index) => {
        const next = index === selected ? { ...entry, name: value } : entry;
        if (
          !entry.dependencies.includes(previous) &&
          !entry.rules.some((rule) => rule.task === previous)
        )
          return next;
        return {
          ...next,
          dependencies: entry.dependencies.map((dependency) =>
            dependency === previous ? value : dependency,
          ),
          rules: entry.rules.map((rule) =>
            rule.task === previous ? { ...rule, task: value } : rule,
          ),
        };
      }),
    );
  }
  function add() {
    if (disabled) return;
    const names = new Set(tasks.map((entry) => entry.name));
    let number = tasks.length + 1;
    while (names.has(`task-${number}`)) number++;
    onChange([
      ...tasks,
      { name: `task-${number}`, job: '', dependencies: [], combination: '', rules: [] },
    ]);
    setSelection(tasks.length);
  }
  function remove() {
    if (disabled) return;
    const sourceIndices = tasks.flatMap((_entry, index) => (index === selected ? [] : [index]));
    writeWorkflowTaskNames(
      client!,
      nameDraftPart,
      edits
        .filter((edit) => edit.index !== selected)
        .map((edit) => ({ ...edit, index: sourceIndices.indexOf(edit.index) })),
    );
    onChange(
      sourceIndices.map((index) => tasks[index]),
      sourceIndices,
    );
    setSelection(Math.max(0, selected - 1));
    setLayoutVersion((version) => version + 1);
  }
  function connect(from: number, to: number) {
    if (disabled || tasks[to].dependencies.includes(tasks[from].name)) return;
    const name = tasks[from].name;
    onChange(
      tasks.map((entry, index) =>
        index === to ? { ...entry, dependencies: [...entry.dependencies, name] } : entry,
      ),
    );
    setSelection(to);
  }
  const ruleLabels: Record<string, string> = {
    phase: 'Result',
    attempts: 'Attempts',
    duration_ms: 'Duration (ms)',
    eq: 'Is',
    ne: 'Is not',
    in: 'Is one of',
    not_in: 'Is not one of',
    lt: 'Less than',
    le: 'At most',
    gt: 'Greater than',
    ge: 'At least',
  };
  return (
    <fieldset className="workflow-tasks-editor" tabIndex={-1} disabled={disabled}>
      <Flex justify="between" align="center" gap="3" className="workflow-tasks-heading">
        <Heading as="h2" size="3" weight="medium">
          Workflow tasks
        </Heading>
        <Button type="button" size="1" color="gray" variant="outline" onClick={add}>
          Add task
        </Button>
      </Flex>
      <div className="workflow-tasks-layout">
        <WorkflowGraph
          key={layoutVersion}
          draftPart={'graph:' + editorPart}
          tasks={tasks}
          selected={selected}
          disabled={disabled}
          onSelect={setSelection}
          onConnect={connect}
        />
        <Table.Root size="1" className="ledger-table workflow-task-list">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeaderCell>Task</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Referenced Job</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Dependencies</Table.ColumnHeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {tasks.map((entry, index) => (
              <Table.Row key={index}>
                <Table.RowHeaderCell>
                  <button
                    type="button"
                    className="manifest-task-link"
                    aria-pressed={selected === index}
                    onClick={() => setSelection(index)}
                  >
                    {entry.name || 'Unnamed task'}
                  </button>
                  {edits.some((edit) => edit.index === index) && (
                    <Text as="p" size="1" color="red" weight="regular">
                      Check task name
                    </Text>
                  )}
                </Table.RowHeaderCell>
                <Table.Cell>{entry.job || 'Not set'}</Table.Cell>
                <Table.Cell>{entry.dependencies.join(', ') || 'None'}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
        <section className="workflow-task-form" aria-label="Selected task">
          {task ? (
            <>
              <Flex justify="between" align="center" gap="3" mb="3" wrap="wrap">
                <Heading as="h3" size="3" weight="medium">
                  Selected task
                </Heading>
                <Button size="1" color="red" variant="ghost" type="button" onClick={remove}>
                  Remove task
                </Button>
              </Flex>
              <div className="manifest-fields">
                <label className="manifest-field">
                  <Text size="1">Task name</Text>
                  <TextField.Root
                    aria-label="Task name"
                    aria-invalid={!!nameEdit || undefined}
                    aria-describedby={nameEdit ? nameHintID : undefined}
                    key={JSON.stringify([selected, task.name, nameEdit?.value])}
                    defaultValue={nameEdit?.value ?? task.name}
                    onBlur={(event) => rename(event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        event.currentTarget.blur();
                      }
                    }}
                  />
                  {nameEdit && (
                    <Text as="span" size="1" color="red" id={nameHintID} role="status">
                      {nameHint} {task.name && <>The graph still uses {task.name}.</>}
                    </Text>
                  )}
                </label>
                <div>
                  <label className="manifest-field">
                    <Text size="1">Referenced Job name</Text>
                    <TextField.Root
                      aria-label="Referenced Job name"
                      ref={jobReference}
                      value={task.job}
                      onChange={(e) => taskChange({ job: e.target.value })}
                    />
                  </label>
                  <div className="workflow-task-job-actions">
                    <WorkflowJobPicker
                      key={selected}
                      namespace={namespace}
                      value={task.job}
                      disabled={disabled}
                      onChoose={(job) => taskChange({ job })}
                    />
                    <WorkflowTaskJobDialog
                      namespace={namespace}
                      taskName={task.name}
                      disabled={disabled}
                      onUse={(job) => taskChange({ job })}
                    />
                  </div>
                </div>
                <label className="manifest-field">
                  <Text size="1">Dependencies (comma separated)</Text>
                  <TextField.Root
                    aria-label="Dependencies"
                    value={task.dependencies.join(',')}
                    onChange={(e) =>
                      taskChange({
                        dependencies: e.target.value
                          ? e.target.value.split(',').map((s) => s.trim())
                          : [],
                      })
                    }
                  />
                </label>
                {task.dependencies.some(Boolean) && (
                  <div className="workflow-dependency-links" aria-label="Task connections">
                    {[...new Set(task.dependencies.filter(Boolean))].map((dependency) => (
                      <Button
                        key={dependency}
                        type="button"
                        size="1"
                        variant="soft"
                        color="gray"
                        aria-label={`Remove dependency ${dependency}`}
                        onClick={() =>
                          taskChange({
                            dependencies: task.dependencies.filter((name) => name !== dependency),
                          })
                        }
                      >
                        {dependency} ×
                      </Button>
                    ))}
                  </div>
                )}
                <label className="manifest-field">
                  <Text size="1">Rule combination</Text>
                  <Select.Root
                    disabled={disabled}
                    value={task.combination || 'none'}
                    onValueChange={(v) =>
                      taskChange({
                        combination: v === 'none' ? '' : (v as 'all' | 'any'),
                        rules:
                          v === 'none'
                            ? []
                            : task.rules.length
                              ? task.rules
                              : [
                                  {
                                    task: task.dependencies[0] || '',
                                    field: 'phase',
                                    operator: 'eq',
                                    values: ['Succeeded'],
                                    number: '0',
                                  },
                                ],
                      })
                    }
                  >
                    <Select.Trigger aria-label="Rule combination" />
                    <Select.Content>
                      <Select.Item value="none">Unconditional</Select.Item>
                      <Select.Item value="all">All rules</Select.Item>
                      <Select.Item value="any">At least one rule</Select.Item>
                    </Select.Content>
                  </Select.Root>
                </label>
              </div>
              {task.combination && (
                <>
                  <Heading size="2" weight="medium" mb="3">
                    Condition rules
                  </Heading>
                  {task.rules.some((rule) => !task.dependencies.includes(rule.task)) && (
                    <Text as="p" size="1" className="workflow-rule-incomplete">
                      Each rule needs an upstream dependency. Choose one or remove the rule.
                    </Text>
                  )}
                  {task.rules.map((rule, index) => (
                    <div className="manifest-rule" key={index}>
                      {(['task', 'field', 'operator'] as const).map((key) => (
                        <label className="manifest-field" key={key}>
                          <Text size="1">
                            {key === 'task'
                              ? 'Dependency'
                              : key === 'field'
                                ? 'Measure'
                                : 'Condition'}
                          </Text>
                          <Select.Root
                            disabled={disabled}
                            value={rule[key] || '__unset'}
                            onValueChange={(v) => {
                              const next = { ...rule, [key]: v === '__unset' ? '' : v };
                              if (key === 'field') {
                                next.operator = v === 'phase' ? 'eq' : 'ge';
                                next.values = v === 'phase' ? ['Succeeded'] : [];
                              }
                              taskChange({
                                rules: task.rules.map((r, i) => (i === index ? next : r)),
                              });
                            }}
                          >
                            <Select.Trigger aria-label={`Rule ${index + 1} ${key}`} />
                            <Select.Content>
                              {(key === 'task'
                                ? [
                                    '__unset',
                                    ...new Set([...task.dependencies, rule.task].filter(Boolean)),
                                  ]
                                : key === 'field'
                                  ? ['phase', 'attempts', 'duration_ms']
                                  : rule.field === 'phase'
                                    ? ['eq', 'ne', 'in', 'not_in']
                                    : ['lt', 'le', 'gt', 'ge']
                              ).map((v) => (
                                <Select.Item key={v} value={v}>
                                  {v === '__unset' ? 'Choose dependency' : (ruleLabels[v] ?? v)}
                                </Select.Item>
                              ))}
                            </Select.Content>
                          </Select.Root>
                        </label>
                      ))}
                      <label className="manifest-field">
                        <Text size="1">
                          {rule.field === 'phase'
                            ? 'Phases (comma separated)'
                            : rule.field === 'duration_ms'
                              ? 'Duration in milliseconds'
                              : 'Number of attempts'}
                        </Text>
                        <TextField.Root
                          aria-label={`Rule ${index + 1} value`}
                          value={rule.field === 'phase' ? rule.values.join(',') : rule.number}
                          onChange={(e) =>
                            taskChange({
                              rules: task.rules.map((r, i) =>
                                i === index
                                  ? {
                                      ...r,
                                      ...(rule.field === 'phase'
                                        ? {
                                            values: e.target.value.split(',').map((v) => v.trim()),
                                          }
                                        : { number: e.target.value }),
                                    }
                                  : r,
                              ),
                            })
                          }
                        />
                      </label>
                      <Button
                        type="button"
                        size="1"
                        color="gray"
                        variant="ghost"
                        onClick={() =>
                          taskChange({ rules: task.rules.filter((_, i) => i !== index) })
                        }
                      >
                        Remove rule
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    size="1"
                    color="gray"
                    variant="outline"
                    onClick={() =>
                      taskChange({
                        rules: [
                          ...task.rules,
                          {
                            task: task.dependencies[0] || '',
                            field: 'phase',
                            operator: 'eq',
                            values: ['Succeeded'],
                            number: '0',
                          },
                        ],
                      })
                    }
                  >
                    Add rule
                  </Button>
                </>
              )}
            </>
          ) : (
            <Text as="p" size="2" color="gray">
              Add a task to choose its Job and dependencies.
            </Text>
          )}
        </section>
      </div>
    </fieldset>
  );
}
