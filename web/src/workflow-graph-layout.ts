export type GraphPoint = { x: number; y: number };

export function graphDependencies(tasks: { name: string; dependencies: string[] }[]) {
  const named = new Map<string, number>();
  tasks.forEach((task, index) => {
    if (task.name) named.set(task.name, named.has(task.name) ? -1 : index);
  });
  return tasks.map((task) =>
    [...new Set(task.dependencies)].flatMap((name) => {
      const index = named.get(name);
      return index === undefined || index < 0 ? [] : [index];
    }),
  );
}

export function graphLayers(dependencies: number[][]) {
  const remaining = new Set(dependencies.keys());
  const placed = new Set<number>();
  const layers: number[][] = [];
  while (remaining.size) {
    const next = [...remaining].filter((index) => dependencies[index].every((i) => placed.has(i)));
    if (!next.length) {
      layers.push([...remaining]);
      break;
    }
    layers.push(next);
    for (const index of next) {
      remaining.delete(index);
      placed.add(index);
    }
  }
  return layers;
}

export function graphLayout(
  dependencies: number[][],
  {
    nodeWidth,
    nodeHeight,
    margin,
    columnGap,
    rowGap,
    minWidth,
    minHeight,
  }: {
    nodeWidth: number;
    nodeHeight: number;
    margin: number;
    columnGap: number;
    rowGap: number;
    minWidth: number;
    minHeight: number;
  },
  moved: Record<number, GraphPoint> = {},
) {
  const layers = graphLayers(dependencies);
  const layerHeight = (count: number) => count * nodeHeight + Math.max(0, count - 1) * rowGap;
  const naturalHeight = Math.max(
    minHeight,
    ...layers.map((layer) => layerHeight(layer.length) + 2 * margin),
  );
  const positions: GraphPoint[] = [];
  layers.forEach((layer, column) => {
    const offset = (naturalHeight - layerHeight(layer.length)) / 2;
    layer.forEach((index, row) => {
      positions[index] = moved[index] ?? {
        x: margin + column * (nodeWidth + columnGap),
        y: offset + row * (nodeHeight + rowGap),
      };
    });
  });
  return {
    positions,
    width: Math.max(minWidth, ...positions.map(({ x }) => x + nodeWidth + margin)),
    height: Math.max(naturalHeight, ...positions.map(({ y }) => y + nodeHeight + margin)),
    port: (index: number, output: boolean) => ({
      x: positions[index].x + (output ? nodeWidth : 0),
      y: positions[index].y + nodeHeight / 2,
    }),
  };
}

export function graphConnectionPath(from: GraphPoint, to: GraphPoint) {
  const bend = Math.max(28, Math.abs(to.x - from.x) / 2);
  return `M ${from.x},${from.y} C ${from.x + bend},${from.y} ${to.x - bend},${to.y} ${to.x},${to.y}`;
}
