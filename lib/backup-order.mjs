/**
 * Topological sort for FK-safe restore: parents before children.
 * foreignKeys: [{ child: 'votes', parent: 'users' }, ...]
 */
export function sortTablesForRestore(tables, foreignKeys) {
  const names = [...new Set((tables || []).map(String))];
  const nameSet = new Set(names);
  const incoming = new Map(names.map((name) => [name, 0]));
  const edges = new Map(names.map((name) => [name, []]));

  for (const edge of foreignKeys || []) {
    const child = String(edge.child ?? '');
    const parent = String(edge.parent ?? '');
    if (!nameSet.has(child) || !nameSet.has(parent) || child === parent) continue;
    edges.get(parent).push(child);
    incoming.set(child, (incoming.get(child) || 0) + 1);
  }

  const queue = names.filter((name) => incoming.get(name) === 0).sort();
  const ordered = [];
  while (queue.length) {
    const next = queue.shift();
    ordered.push(next);
    for (const child of edges.get(next)) {
      const left = incoming.get(child) - 1;
      incoming.set(child, left);
      if (left === 0) {
        queue.push(child);
        queue.sort();
      }
    }
  }

  if (ordered.length !== names.length) {
    // Cycle or unresolved — append remaining in stable order; merge-restore still inserts missing rows.
    for (const name of [...names].sort()) {
      if (!ordered.includes(name)) ordered.push(name);
    }
  }
  return ordered;
}

export function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}
