import type { CodeLinkTuple, ProjectManifest, ProjectsIndex } from '../converter/types.ts';
import { encodePathSegments } from '../util/paths.ts';

export interface RemoteFilePayload {
  content: string;
  links: CodeLinkTuple[];
}

export interface ProjectProvider {
  kind: 'site' | 'dev';
  fetchManifest(projectId: string, signal?: AbortSignal): Promise<ProjectManifest>;
  fetchFile(projectId: string, path: string, signal?: AbortSignal): Promise<RemoteFilePayload>;
}

const baseUrl = () => (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : '/');

export const devProvider: ProjectProvider = {
  kind: 'dev',
  async fetchManifest(_projectId, signal) {
    const res = await fetch('/__dev-project/manifest.json', { cache: 'no-store', signal });
    if (!res.ok) throw new Error(`Dev project unavailable (${res.status})`);
    return (await res.json()) as ProjectManifest;
  },
  async fetchFile(_projectId, path, signal) {
    const res = await fetch(`/__dev-project/files/${encodePathSegments(path)}.json`, { cache: 'no-store', signal });
    if (!res.ok) throw new Error(`Failed to fetch ${path} (${res.status})`);
    return (await res.json()) as RemoteFilePayload;
  },
};

export const siteProvider: ProjectProvider = {
  kind: 'site',
  async fetchManifest(projectId, signal) {
    const res = await fetch(`${baseUrl()}projects/${encodeURIComponent(projectId)}/manifest.json`, { cache: 'no-store', signal });
    if (!res.ok) throw new Error(`Hosted project "${projectId}" unavailable (${res.status})`);
    return (await res.json()) as ProjectManifest;
  },
  async fetchFile(projectId, path, signal) {
    const res = await fetch(`${baseUrl()}projects/${encodeURIComponent(projectId)}/files/${encodePathSegments(path)}.json`, {
      cache: 'no-store',
      signal,
    });
    if (!res.ok) throw new Error(`Failed to fetch ${path} (${res.status})`);
    return (await res.json()) as RemoteFilePayload;
  },
};

export async function probeHostedProjects(signal?: AbortSignal): Promise<ProjectsIndex['projects']> {
  try {
    const res = await fetch(`${baseUrl()}projects/index.json`, { cache: 'no-store', signal });
    if (!res.ok) return [];
    const data = (await res.json()) as ProjectsIndex;
    return Array.isArray(data.projects) ? data.projects : [];
  } catch {
    return [];
  }
}

export async function probeDevProject(signal?: AbortSignal): Promise<ProjectManifest | null> {
  if (!import.meta.env.DEV) return null;
  try {
    return await devProvider.fetchManifest('dev-sample', signal);
  } catch {
    return null;
  }
}
