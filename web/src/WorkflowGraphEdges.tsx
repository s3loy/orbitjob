import { useId } from 'react';
import { graphConnectionPath, type GraphPoint } from './workflow-graph-layout';

export function WorkflowGraphEdges({
  dependencies,
  selected,
  port,
  targetInset,
  pending,
}: {
  dependencies: number[][];
  selected: number;
  port: (index: number, output: boolean) => GraphPoint;
  targetInset: number;
  pending?: { from: number; point: GraphPoint };
}) {
  const marker = useId();
  return (
    <svg className="workflow-graph-lines" aria-hidden="true">
      <defs>
        <marker
          id={marker}
          viewBox="0 0 8 8"
          refX="8"
          refY="4"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path d="M 0,0 L 8,4 L 0,8 Z" fill="context-stroke" />
        </marker>
      </defs>
      {dependencies.flatMap((sources, to) =>
        sources.map((from) => {
          const target = port(to, false);
          return (
            <path
              key={`${from}:${to}`}
              data-selected={selected === from || selected === to}
              d={graphConnectionPath(port(from, true), { ...target, x: target.x - targetInset })}
              markerEnd={`url(#${marker})`}
            />
          );
        }),
      )}
      {pending && (
        <path
          className="workflow-graph-pending"
          d={graphConnectionPath(port(pending.from, true), pending.point)}
        />
      )}
    </svg>
  );
}
