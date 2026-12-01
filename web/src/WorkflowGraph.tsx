import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { z } from 'zod';
import { Button, Text } from '@radix-ui/themes';
import { GitBranch } from 'lucide-react';
import type { Task } from './api/manifests';
import { WorkflowGraphEdges } from './WorkflowGraphEdges';
import { graphDependencies, graphLayout, type GraphPoint as Point } from './workflow-graph-layout';
import { useSession } from './session';
import { readWorkflowDraft, writeWorkflowDraft } from './workflow-draft-storage';
import './workflow-graph.css';

const nodeWidth = 152;
const nodeHeight = 64;
const margin = 24;
const columnGap = 56;
const rowGap = 24;
type Gesture =
  | { kind: 'node'; index: number; offset: Point; start: Point }
  | { kind: 'edge'; index: number; start: Point };
type Connection = { from: number; point?: Point };
const graphDraft = z.object({
  fingerprint: z.string(),
  positions: z.record(z.string().regex(/^\d+$/), z.object({ x: z.number(), y: z.number() })),
});

export function WorkflowGraph({
  tasks,
  selected,
  disabled,
  onSelect,
  onConnect,
  draftPart,
}: {
  tasks: Task[];
  selected: number;
  disabled: boolean;
  onSelect: (index: number) => void;
  onConnect: (from: number, to: number) => void;
  draftPart: string;
}) {
  const { client } = useSession();
  const plane = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const fingerprint = JSON.stringify(tasks.map((task) => task.name));
  const [moved, setMoved] = useState<Record<number, Point>>(() => {
    const restored = graphDraft.safeParse(readWorkflowDraft(client!, draftPart));
    return restored.success && restored.data.fingerprint === fingerprint
      ? restored.data.positions
      : {};
  });
  useEffect(() => {
    writeWorkflowDraft(
      client!,
      draftPart,
      Object.keys(moved).length ? { fingerprint, positions: moved } : undefined,
    );
  }, [client, draftPart, fingerprint, moved]);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [message, setMessage] = useState('');
  const dependencies = graphDependencies(tasks);
  const { positions, width, height, port } = graphLayout(
    dependencies,
    { nodeWidth, nodeHeight, margin, columnGap, rowGap, minWidth: 380, minHeight: 224 },
    moved,
  );
  const nameOf = (index: number) => tasks[index]?.name || `Unnamed task ${index + 1}`;

  function link(from: number, to: number) {
    setConnection(null);
    if (disabled || !tasks[from] || !tasks[to]) return;
    if (
      [tasks[from].name, tasks[to].name].some(
        (name) => !name || tasks.filter((task) => task.name === name).length !== 1,
      )
    ) {
      setMessage('Give both tasks unique names before connecting them.');
      return;
    }
    if (dependencies[to].includes(from)) {
      setMessage(`${nameOf(to)} already depends on ${nameOf(from)}.`);
      return;
    }
    const upstream = [from];
    const seen = new Set<number>();
    for (const next of upstream) {
      if (next === to) {
        setMessage('This connection would create a dependency cycle.');
        return;
      }
      if (seen.has(next)) continue;
      seen.add(next);
      upstream.push(...dependencies[next]);
    }
    setMoved(Object.fromEntries(positions.map((point, index) => [index, point])));
    onConnect(from, to);
    setMessage(`Connected ${nameOf(from)} to ${nameOf(to)}.`);
  }

  function pointerPosition(event: PointerEvent): Point {
    const rect = plane.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  function start(event: PointerEvent<HTMLButtonElement>, index: number, kind: Gesture['kind']) {
    if (disabled || event.button !== 0 || !event.isPrimary) return;
    if (kind === 'node' && connection && connection.from !== index) return;
    // Pointer capture keeps wires attached while crossing the scrollable canvas.
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointerPosition(event);
    setMessage('');
    if (kind === 'node') {
      setConnection(null);
      gesture.current = {
        kind,
        index,
        start: point,
        offset: { x: point.x - positions[index].x, y: point.y - positions[index].y },
      };
    } else {
      gesture.current = { kind, index, start: point };
      setConnection({ from: index });
    }
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || disabled) return;
    const point = pointerPosition(event);
    if (Math.hypot(point.x - active.start.x, point.y - active.start.y) < 3) return;
    if (active.kind === 'edge') {
      setConnection({ from: active.index, point });
      return;
    }
    const x = Math.min(
      plane.current!.clientWidth - nodeWidth - margin,
      Math.max(margin, point.x - active.offset.x),
    );
    setMoved((previous) => ({
      ...previous,
      [active.index]: {
        x,
        y: Math.min(height - nodeHeight - margin, Math.max(margin, point.y - active.offset.y)),
      },
    }));
  }
  function finish(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    gesture.current = null;
    if (!active || disabled) return;
    if (active.kind === 'node') {
      onSelect(active.index);
      return;
    }
    const point = pointerPosition(event);
    if (Math.hypot(point.x - active.start.x, point.y - active.start.y) < 3) return;
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-workflow-node]');
    if (!target || !plane.current?.contains(target)) {
      setConnection(null);
      setMessage('Drop the connection on a task to make it depend on the source.');
      return;
    }
    link(active.index, Number(target.dataset.workflowNode));
  }

  return (
    <section
      className="workflow-graph"
      aria-label="Workflow graph"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && connection) {
          setConnection(null);
          setMessage('');
          event.stopPropagation();
        }
      }}
    >
      <header className="workflow-graph-toolbar">
        <span>
          <GitBranch size={16} aria-hidden="true" /> Dependencies
        </span>
        <Button
          type="button"
          size="1"
          variant="ghost"
          color="gray"
          disabled={disabled || !Object.keys(moved).length}
          onClick={() => setMoved({})}
        >
          Reset layout
        </Button>
      </header>
      <div className="workflow-graph-scroll">
        <div
          className="workflow-graph-plane"
          ref={plane}
          style={{ minWidth: width, height }}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={() => {
            gesture.current = null;
            setConnection(null);
          }}
        >
          <WorkflowGraphEdges
            dependencies={dependencies}
            selected={selected}
            port={port}
            targetInset={8}
            pending={
              connection?.point && positions[connection.from]
                ? { from: connection.from, point: connection.point }
                : undefined
            }
          />
          {tasks.map((task, index) => {
            const title = nameOf(index);
            const armed = !disabled && Boolean(connection && connection.from !== index);
            return (
              <div
                key={index}
                className="workflow-graph-node"
                data-workflow-node={index}
                style={{
                  left: positions[index].x,
                  top: positions[index].y,
                  width: nodeWidth,
                  height: nodeHeight,
                }}
              >
                <button
                  type="button"
                  className="workflow-graph-port workflow-graph-input"
                  aria-label={`Connect to ${title}`}
                  disabled={!armed}
                  data-armed={armed}
                  onClick={() => connection && link(connection.from, index)}
                />
                <button
                  type="button"
                  className="workflow-graph-task"
                  aria-label={title}
                  aria-pressed={index === selected}
                  onClick={() => {
                    if (connection && connection.from !== index) link(connection.from, index);
                    else onSelect(index);
                  }}
                  onPointerDown={(event) => start(event, index, 'node')}
                >
                  <span>{title}</span>
                  <code>{task.job || 'Choose a Job'}</code>
                </button>
                <button
                  type="button"
                  className="workflow-graph-port workflow-graph-output"
                  aria-label={`Connect from ${title}`}
                  aria-pressed={connection?.from === index}
                  disabled={disabled}
                  onPointerDown={(event) => start(event, index, 'edge')}
                  onClick={(event) => {
                    if (event.detail === 0) {
                      setMessage('');
                      setConnection({ from: index });
                    }
                  }}
                />
              </div>
            );
          })}
          {!tasks.length && (
            <Text as="p" size="2" color="gray" className="workflow-graph-empty">
              Add the first task to start the graph.
            </Text>
          )}
        </div>
      </div>
      <Text as="p" size="1" color="gray" className="workflow-graph-hint" role="status">
        {message ||
          (connection
            ? `Choose a task that depends on ${nameOf(connection.from)}.`
            : 'Drag tasks to arrange them. Connect an output on the right to an input on the left.')}
      </Text>
    </section>
  );
}
