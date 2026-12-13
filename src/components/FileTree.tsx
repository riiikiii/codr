import { memo, useEffect, useMemo, useState } from 'react';
import { buildFileTree, countFiles, type TreeNode } from '../code/tree.ts';
import { useStore } from '../state/store.ts';
import { fuzzyFilter } from '../util/fuzzy.ts';
import { ancestorDirs, baseName, dirName } from '../util/paths.ts';
import { FileBadge, Icon } from './Icon.tsx';

const EXPANDED_KEY = (pid: string) => `codr.expanded.${pid}`;

function loadExpanded(projectId: string): Set<string> {
  try {
    const raw = localStorage.getItem(EXPANDED_KEY(projectId));
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    // ignore
  }
  return new Set();
}

export function FileTree({ filter }: { filter: string }) {
  const projectId = useStore((s) => s.activeProjectId);
  const paths = useStore((s) => s.paths);
  const activePath = useStore((s) => s.tabs.find((t) => t.id === s.activeTabId)?.path ?? undefined);
  const [expanded, setExpanded] = useState<Set<string>>(() => (projectId ? loadExpanded(projectId) : new Set()));

  const tree = useMemo(() => buildFileTree(paths), [paths]);

  // Reset expanded folders on project change (auto-expand top-level folders if few)
  useEffect(() => {
    if (!projectId) {
      setExpanded(new Set());
      return;
    }
    const saved = loadExpanded(projectId);
    if (saved.size === 0 && tree.length > 0 && tree.length <= 8) {
      for (const n of tree) {
        if (n.children) saved.add(n.path);
      }
    }
    setExpanded(saved);
  }, [projectId, tree]);

  // Auto-reveal active file's ancestor folders (VS Code auto-reveal)
  useEffect(() => {
    if (!activePath || !projectId) return;
    const dirs = ancestorDirs(activePath);
    if (!dirs.length) return;
    setExpanded((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const d of dirs) {
        if (!next.has(d)) {
          next.add(d);
          changed = true;
        }
      }
      if (changed) {
        try {
          localStorage.setItem(EXPANDED_KEY(projectId), JSON.stringify([...next]));
        } catch {
          // ignore
        }
        return next;
      }
      return prev;
    });
  }, [activePath, projectId]);

  const toggle = (dirPath: string) => {
    if (!projectId) return;
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      try {
        localStorage.setItem(EXPANDED_KEY(projectId), JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
  };

  if (!paths.length) {
    return <div className="tree-empty">No files loaded yet. Import a .codr.gz bundle or sync a project.</div>;
  }

  if (filter.trim()) {
    const hits = fuzzyFilter(filter, paths, (p) => p, 150);
    return (
      <ul className="tree" role="tree">
        {hits.map((p) => (
          <FileRow key={p} path={p} depth={0} active={p === activePath} showDir />
        ))}
        {!hits.length && <li className="tree-empty">No matching files</li>}
      </ul>
    );
  }

  return (
    <ul className="tree" role="tree">
      {tree.map((n) => (
        <TreeItem key={n.path} node={n} depth={0} expanded={expanded} toggle={toggle} activePath={activePath} />
      ))}
    </ul>
  );
}

const TreeItem = memo(function TreeItem({
  node,
  depth,
  expanded,
  toggle,
  activePath,
}: {
  node: TreeNode;
  depth: number;
  expanded: Set<string>;
  toggle: (p: string) => void;
  activePath?: string;
}) {
  const total = useMemo(() => (node.children ? countFiles(node) : 0), [node]);

  if (!node.children) {
    return <FileRow path={node.path} depth={depth} active={node.path === activePath} />;
  }

  const open = expanded.has(node.path);

  return (
    <li role="treeitem" aria-expanded={open}>
      <button
        className="tree-row folder"
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => toggle(node.path)}
        title={node.path}
      >
        <Icon name="chevron" size={13} className={`chev ${open ? 'open' : ''}`} strokeWidth={2.2} />
        <Icon name={open ? 'folder-open' : 'folder'} size={15} className="ico folder-ico" />
        <span className="label">
          {node.name.includes('/')
            ? node.name.split('/').map((seg, idx) => (
                <span key={`${seg}-${idx}`}>
                  {idx > 0 && <span className="compact-sep">/</span>}
                  {seg}
                </span>
              ))
            : node.name}
        </span>
        <span className="count">{total}</span>
      </button>
      {open && (
        <ul role="group" className="tree-group" style={{ '--guide': `${14 + depth * 14}px` } as React.CSSProperties}>
          {node.children.map((c) => (
            <TreeItem key={c.path} node={c} depth={depth + 1} expanded={expanded} toggle={toggle} activePath={activePath} />
          ))}
        </ul>
      )}
    </li>
  );
});

function FileRow({
  path,
  depth,
  active,
  showDir,
}: {
  path: string;
  depth: number;
  active: boolean;
  showDir?: boolean;
}) {
  const openFile = useStore((s) => s.openFile);
  return (
    <li role="treeitem">
      <button
        className={`tree-row file ${active ? 'active' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 + 16 }}
        onClick={(e) => openFile(path, { newTab: e.metaKey || e.ctrlKey })}
        onContextMenu={(e) => {
          e.preventDefault();
          openFile(path, { newTab: true });
        }}
        title={path}
      >
        <FileBadge path={path} />
        <span className="label">
          {baseName(path)}
          {showDir && dirName(path) && <span className="dir">{dirName(path)}</span>}
        </span>
      </button>
    </li>
  );
}
