import type {
  BackendProjectRecord,
  PointCloudProcessParams,
  ProjectMetadata,
  RoomPlanData,
  RoomPlanProcessParams,
} from '../types';

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: string; message?: string };
    if (data?.detail) return data.detail;
    if (data?.message) return data.message;
  } catch {
    // ignore JSON parse failure
  }
  return `HTTP ${res.status} ${res.statusText}`;
}

export async function checkHealth(apiUrl: string, timeoutMs = 2500): Promise<boolean> {
  const base = normalizeBaseUrl(apiUrl);
  if (!base) return false;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${base}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { status?: string };
    return data.status === 'ok';
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function listProjects(apiUrl: string): Promise<BackendProjectRecord[]> {
  const base = normalizeBaseUrl(apiUrl);
  const res = await fetch(`${base}/api/projects`);
  if (!res.ok) throw new Error(await parseError(res));
  const data = (await res.json()) as { projects?: BackendProjectRecord[] };
  return data.projects ?? [];
}

export async function uploadProject(
  apiUrl: string,
  file: File,
  projectName?: string,
): Promise<BackendProjectRecord> {
  const base = normalizeBaseUrl(apiUrl);
  const form = new FormData();
  form.append('file', file);
  if (projectName?.trim()) {
    form.append('project_name', projectName.trim());
  }
  form.append('scan_date', new Date().toISOString());

  const res = await fetch(`${base}/api/projects/upload`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as BackendProjectRecord;
}

export async function deleteProject(apiUrl: string, projectId: string): Promise<void> {
  const base = normalizeBaseUrl(apiUrl);
  const res = await fetch(`${base}/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function processPointCloud(
  apiUrl: string,
  projectId: string,
  params: PointCloudProcessParams,
): Promise<{ project: BackendProjectRecord; stats: ProjectMetadata }> {
  const base = normalizeBaseUrl(apiUrl);
  const res = await fetch(`${base}/api/process/pointcloud`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_id: projectId, ...params }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as { project: BackendProjectRecord; stats: ProjectMetadata };
}

export async function processRoomPlanToIfc(
  apiUrl: string,
  projectId: string,
  params: RoomPlanProcessParams,
): Promise<{ project: BackendProjectRecord; counts: ProjectMetadata }> {
  const base = normalizeBaseUrl(apiUrl);
  const res = await fetch(`${base}/api/process/roomplan-to-ifc`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_id: projectId, ...params }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as { project: BackendProjectRecord; counts: ProjectMetadata };
}

export function getFileUrl(
  apiUrl: string,
  projectId: string,
  kind: 'preview' | 'export' | 'raw',
): string {
  const base = normalizeBaseUrl(apiUrl);
  return `${base}/api/files/${encodeURIComponent(projectId)}/${kind}`;
}

export async function fetchPreviewBuffer(apiUrl: string, projectId: string): Promise<ArrayBuffer> {
  const res = await fetch(getFileUrl(apiUrl, projectId, 'preview'));
  if (!res.ok) throw new Error(await parseError(res));
  return res.arrayBuffer();
}

export async function fetchPreviewJson(apiUrl: string, projectId: string): Promise<RoomPlanData> {
  const res = await fetch(getFileUrl(apiUrl, projectId, 'preview'));
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as RoomPlanData;
}
