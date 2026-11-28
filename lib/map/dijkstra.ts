import type { Graph } from "./graph";

type HeapItem = { dist: number; key: string };

/** Min-heap ordered by distance, then key, so results are deterministic. */
class MinHeap {
  private items: HeapItem[] = [];

  get size() {
    return this.items.length;
  }

  private less(a: HeapItem, b: HeapItem) {
    return a.dist < b.dist || (a.dist === b.dist && a.key < b.key);
  }

  push(item: HeapItem) {
    const items = this.items;
    items.push(item);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(items[i]!, items[parent]!)) break;
      [items[i], items[parent]] = [items[parent]!, items[i]!];
      i = parent;
    }
  }

  pop(): HeapItem | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0 && last) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let smallest = i;
        if (l < items.length && this.less(items[l]!, items[smallest]!)) smallest = l;
        if (r < items.length && this.less(items[r]!, items[smallest]!)) smallest = r;
        if (smallest === i) break;
        [items[i], items[smallest]] = [items[smallest]!, items[i]!];
        i = smallest;
      }
    }
    return top;
  }
}

export type ShortestPaths = { dist: Map<string, number>; prev: Map<string, string> };

/** Dijkstra's algorithm on a directed graph. Unreached nodes are absent from `dist`. */
export function dijkstra(graph: Pick<Graph, "adjacency">, source: string): ShortestPaths {
  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  if (!graph.adjacency.has(source)) return { dist, prev };

  const heap = new MinHeap();
  dist.set(source, 0);
  heap.push({ dist: 0, key: source });
  const done = new Set<string>();

  while (heap.size > 0) {
    const { dist: d, key } = heap.pop()!;
    if (done.has(key)) continue;
    done.add(key);
    for (const { to, weight } of graph.adjacency.get(key) ?? []) {
      const nd = d + weight;
      const current = dist.get(to);
      if (current === undefined || nd < current) {
        dist.set(to, nd);
        prev.set(to, key);
        heap.push({ dist: nd, key: to });
      }
    }
  }
  return { dist, prev };
}

/** Node keys from `from` to `to` inclusive, or null when `to` is unreachable. */
export function shortestPath(graph: Pick<Graph, "adjacency">, from: string, to: string): string[] | null {
  const { dist, prev } = dijkstra(graph, from);
  if (!dist.has(to)) return null;
  const path = [to];
  let current = to;
  while (current !== from) {
    current = prev.get(current)!;
    path.push(current);
  }
  return path.reverse();
}
