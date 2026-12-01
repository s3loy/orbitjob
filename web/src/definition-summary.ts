import { parse } from 'lossless-json';
import type { DefinitionKind } from './api/definitions';
import { equalDefinitionSpecs } from './definition-merge';
import { jobScheduleParts } from './schedule-generator';

type ObjectValue = Record<string, unknown>;
const object = (value: unknown): ObjectValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as ObjectValue)
    : {};
const display = (value: unknown, fallback = 'Not configured') =>
  value == null || value === '' ? fallback : String(value);
const entries = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
const resourceNames: Record<string, string> = {
  cpu: 'CPU',
  memory: 'Memory',
  'ephemeral-storage': 'Temporary storage',
};

export function definitionSummary(kind: DefinitionKind, spec: string) {
  const value = object(parse(spec));
  const template = object(value.jobTemplate);
  const workflow = kind === 'workflows';
  const schedule = display(value.schedule, 'Manual only');
  const tasks = Array.isArray(value.tasks) ? value.tasks.map(object) : [];
  const history = object(value.history);
  return {
    schedule,
    timeZone: value.schedule
      ? workflow
        ? display(value.timeZone, 'UTC')
        : jobScheduleParts(schedule).timeZone
      : undefined,
    starts: value.suspend
      ? workflow
        ? 'Automatic starts paused. Manual runs available.'
        : 'Automatic and manual starts suspended'
      : value.schedule
        ? 'Automatic and manual starts enabled'
        : 'Runs only when manually requested',
    timeout: display(value.timeoutSeconds, '0'),
    concurrency: display(value.concurrencyPolicy, 'Installation default'),
    misfire: display(value.misfirePolicy, 'Installation default'),
    failure: display(value.failPolicy, 'Installation default'),
    successfulHistory: display(history.successfulRuns, '0'),
    failedHistory: display(history.failedRuns, '0'),
    backoff: display(template.backoffLimit, 'Installation default'),
    attempts:
      display(object(value.retryPolicy).maxAttempts, '1') === '0'
        ? '1'
        : display(object(value.retryPolicy).maxAttempts, '1'),
    image: display(template.image),
    resourceFields: (['requests', 'limits'] as const).flatMap((group) =>
      Object.entries(object(object(template.resources)[group])).flatMap(
        ([name, quantity]): [string, string][] =>
          Object.hasOwn(resourceNames, name)
            ? [
                [
                  `${resourceNames[name]} ${group === 'requests' ? 'request' : 'limit'}`,
                  String(quantity),
                ],
              ]
            : [],
      ),
    ),
    retrySafe: value.retrySafe === true,
    command: entries(template.command),
    args: entries(template.args),
    tasks: tasks.map((task) => ({
      name: display(task.name, ''),
      job: display(object(task.jobRef).name, ''),
      dependencies: entries(task.dependsOn),
      conditional: Boolean(task.condition),
    })),
  };
}

const policyLabels: Record<string, string> = {
  'Installation default': 'Default',
  Allow: 'Allow overlapping runs',
  Forbid: 'Prevent overlapping runs',
  Skip: 'Skip missed starts',
  FireOnce: 'Run once after a missed start',
  CatchUpBounded: 'Catch up within the limit',
  FailFast: 'Stop on failure',
  Continue: 'Continue other tasks',
};
export const definitionPolicyLabel = (value: string) =>
  Object.hasOwn(policyLabels, value) ? policyLabels[value] : value;

type ReviewValue = string | string[];

function jobFields(spec: string) {
  const summary = definitionSummary('jobs', spec);
  return new Map<string, ReviewValue>([
    ['Schedule', summary.schedule],
    ['Starts', summary.starts],
    ['Image', summary.image],
    ['Command', summary.command.length ? summary.command : 'Image default'],
    ['Arguments', summary.args.length ? summary.args : 'None configured'],
    ['Timeout', summary.timeout === '0' ? 'No deadline' : `${summary.timeout} seconds`],
    ['Concurrent runs', definitionPolicyLabel(summary.concurrency)],
    ['Missed starts', definitionPolicyLabel(summary.misfire)],
    ['Maximum attempts', summary.attempts],
    ['Kubernetes Job backoff limit', definitionPolicyLabel(summary.backoff)],
    ['Safe to repeat', summary.retrySafe ? 'Yes' : 'No'],
    [
      'Successful runs retained',
      summary.successfulHistory === '0' ? 'Default' : summary.successfulHistory,
    ],
    ['Failed runs retained', summary.failedHistory === '0' ? 'Default' : summary.failedHistory],
    ...summary.resourceFields,
  ]);
}

export function reviewJobChanges(before: string, after: string) {
  const saved = jobFields(before);
  const proposed = jobFields(after);
  const labels = new Set([...saved.keys(), ...proposed.keys()]);
  const changes = [...labels].flatMap((label) => {
    const previous = saved.get(label) ?? 'Not configured';
    const current = proposed.get(label) ?? 'Not configured';
    return JSON.stringify(previous) === JSON.stringify(current)
      ? []
      : [{ label, previous, current }];
  });
  return { changes, sameSpec: equalDefinitionSpecs(before, after) };
}
