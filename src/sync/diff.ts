import type { ProjectManifestFile } from '../converter/types.ts';

export interface LocalFileSig {
  path: string;
  md5: string;
}

export interface SyncPlan {
  download: ProjectManifestFile[];
  remove: string[];
  unchanged: number;
}

/** Computes minimal incremental download & deletion sets by comparing file MD5 hashes. */
export function planSync(remote: ProjectManifestFile[], local: LocalFileSig[]): SyncPlan {
  const localMap = new Map(local.map((f) => [f.path, f.md5]));
  const remotePaths = new Set<string>();
  const download: ProjectManifestFile[] = [];
  let unchanged = 0;

  for (const r of remote) {
    remotePaths.add(r.path);
    const localMd5 = localMap.get(r.path);
    if (localMd5 && localMd5 === r.md5) {
      unchanged++;
    } else {
      download.push(r);
    }
  }

  const remove: string[] = [];
  for (const l of local) {
    if (!remotePaths.has(l.path)) remove.push(l.path);
  }

  return { download, remove, unchanged };
}
