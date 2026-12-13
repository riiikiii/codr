export interface TreeNode {
  name: string;
  path: string;
  /** Present on directories, absent on files. */
  children?: TreeNode[];
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * Compacts single-child directory chains like VS Code's `explorer.compactFolders`:
 * e.g. `com` -> `domain` -> `myapp` becomes a single directory node named `com/domain/myapp`
 * with `path = "com/domain/myapp"`, so one tap opens the entire chain.
 */
function compactFolders(nodes: TreeNode[]): TreeNode[] {
  return nodes.map((node) => {
    if (!node.children) return node;
    let cur = node;
    let name = node.name;
    while (cur.children && cur.children.length === 1 && cur.children[0].children) {
      cur = cur.children[0];
      name = `${name}/${cur.name}`;
    }
    return {
      name,
      path: cur.path,
      children: compactFolders(cur.children!),
    };
  });
}

/**
 * Builds a VS Code-style sorted file tree (folders first, then files, natural alphabetical)
 * with single-child folder chains compacted (e.g. `com/domain/myapp`).
 */
export function buildFileTree(paths: readonly string[], compact = true): TreeNode[] {
  const root: TreeNode[] = [];
  const dirs = new Map<string, TreeNode>();

  for (const fullPath of paths) {
    const parts = fullPath.split('/');
    let parent = root;
    let acc = '';
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      acc = acc ? `${acc}/${part}` : part;
      const isFile = i === parts.length - 1;
      if (isFile) {
        parent.push({ name: part, path: acc });
      } else {
        let dirNode = dirs.get(acc);
        if (!dirNode) {
          dirNode = { name: part, path: acc, children: [] };
          dirs.set(acc, dirNode);
          parent.push(dirNode);
        }
        parent = dirNode.children!;
      }
    }
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      const aDir = !!a.children;
      const bDir = !!b.children;
      if (aDir !== bDir) return aDir ? -1 : 1;
      return collator.compare(a.name, b.name);
    });
    for (const n of nodes) {
      if (n.children) sortNodes(n.children);
    }
  };

  sortNodes(root);
  return compact ? compactFolders(root) : root;
}

export function countFiles(node: TreeNode): number {
  if (!node.children) return 1;
  let n = 0;
  for (const c of node.children) n += countFiles(c);
  return n;
}
