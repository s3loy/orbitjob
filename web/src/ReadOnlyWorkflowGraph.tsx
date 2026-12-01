import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Flex } from '@radix-ui/themes';
import { Maximize, Minus, Plus } from 'lucide-react';
import { WorkflowGraphEdges } from './WorkflowGraphEdges';
import { graphDependencies, graphLayout } from './workflow-graph-layout';
import { pinnedTaskLayers } from './workflow-history-state';
import type { WorkflowDetail } from './api/m4';
import './workflow-graph.css';

type Task = WorkflowDetail['tasks'][number];
const nodeWidth = 144;
const nodeHeight = 48;
const viewportHeight = 520;

export function ReadOnlyWorkflowGraph({
  tasks,
  selected,
  onSelect,
  label,
  outcome,
}: {
  tasks: Task[];
  selected: string;
  onSelect: (task: string) => void;
  label: string;
  outcome?: (task: string) => ReactNode;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [zoom, setZoom] = useState<number>();
  const dependencies = graphDependencies(
    tasks.map((task) => ({ name: task.name, dependencies: task.depends_on })),
  );
  const { positions, width, height, port } = graphLayout(dependencies, {
    nodeWidth,
    nodeHeight,
    margin: 24,
    columnGap: 48,
    rowGap: 12,
    minWidth: 0,
    minHeight: 184,
  });
  const fit = Math.min(1, (viewportWidth || width) / width, viewportHeight / height);
  const scale = zoom ?? fit;
  useEffect(() => {
    const element = scroll.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setViewportWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function renderTask(task: Task, compact: boolean) {
    const contents = (
      <>
        <span className="m4-task-name">{task.name}</span>
        <code className={compact && outcome ? 'sr-only' : 'm4-task-job'}>{task.job_ref}</code>
        <span className={compact ? 'sr-only' : undefined}>
          {task.depends_on.length ? `After ${task.depends_on.join(', ')}` : 'No dependencies'}
        </span>
        {outcome && <span className="m4-task-outcome">{outcome(task.name)}</span>}
      </>
    );
    return compact ? (
      <button
        type="button"
        className="workflow-graph-task"
        aria-pressed={selected === task.name}
        onClick={() => onSelect(task.name)}
        title={`${task.name} · ${task.job_ref}`}
      >
        {contents}
      </button>
    ) : (
      <Button
        key={task.name}
        type="button"
        variant="outline"
        color="gray"
        size="2"
        className="m4-task"
        aria-pressed={selected === task.name}
        onClick={() => onSelect(task.name)}
      >
        {contents}
      </Button>
    );
  }

  return (
    <div className="workflow-view" role="group" aria-label={label}>
      <div className="workflow-view-graph">
        <header className="workflow-graph-toolbar">
          <span>Dependencies</span>
          <Flex gap="1" align="center">
            <Button
              type="button"
              size="1"
              variant="ghost"
              color="gray"
              aria-label="Zoom out"
              title="Zoom out"
              disabled={scale <= fit}
              onClick={() => setZoom(Math.max(fit, scale / 1.25))}
            >
              <Minus size={16} aria-hidden="true" />
            </Button>
            <output aria-label="Graph zoom">{Math.round(scale * 100)}%</output>
            <Button
              type="button"
              size="1"
              variant="ghost"
              color="gray"
              aria-label="Zoom in"
              title="Zoom in"
              disabled={scale >= 2}
              onClick={() => setZoom(Math.min(2, scale * 1.25))}
            >
              <Plus size={16} aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="1"
              variant="ghost"
              color="gray"
              onClick={() => {
                setZoom(undefined);
                scroll.current?.scrollTo(0, 0);
              }}
            >
              <Maximize size={14} aria-hidden="true" /> Fit graph
            </Button>
          </Flex>
        </header>
        <div
          ref={scroll}
          className="workflow-graph-scroll workflow-view-scroll"
          style={{ maxHeight: viewportHeight }}
        >
          <div
            className="workflow-view-scaled"
            style={{ width: width * scale, height: height * scale }}
          >
            <div
              className="workflow-graph-plane"
              style={{ width, height, transform: `scale(${scale})` }}
            >
              <WorkflowGraphEdges
                dependencies={dependencies}
                selected={tasks.findIndex((task) => task.name === selected)}
                port={port}
                targetInset={2}
              />
              {tasks.map((task, index) => (
                <div
                  className="workflow-graph-node"
                  key={task.name}
                  style={{
                    left: positions[index].x,
                    top: positions[index].y,
                    width: nodeWidth,
                    height: nodeHeight,
                  }}
                >
                  {renderTask(task, true)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="m4-dag workflow-view-list">
        {pinnedTaskLayers(tasks).map((layer, index) => (
          <div className="m4-dag-stage" key={index}>
            {layer.map((task) => renderTask(task, false))}
          </div>
        ))}
      </div>
    </div>
  );
}
