import {
  AppSettings,
  BannerNotice,
  BodyPartItem,
  CategoryItem,
  CustomerItem,
  MaterialItem,
  ProcessItem,
  SystemSnapshot,
  TdsDocument,
  TdsDocumentRevision,
} from '../types';
import { getRbacHeaders, getStoredSessionToken } from './rbacApi';

export interface WorkspaceBootstrapResponse {
  dataVersion: number;
  updatedAt: string;
  savedDocuments: TdsDocument[];
  permanentlyDeletedIds?: string[];
  revisions: TdsDocumentRevision[];
  snapshots: SystemSnapshot[];
  activeWorkbook: TdsDocument[] | null;
  materials: MaterialItem[] | null;
  bodyParts: BodyPartItem[] | null;
  processes: ProcessItem[] | null;
  customers: CustomerItem[] | null;
  categories: CategoryItem[] | null;
  banners: BannerNotice[] | null;
  settings: AppSettings | null;
}

export interface LibraryProtectionVerification {
  verified: boolean;
  vaultChecksum: string;
  backupFilePresent: boolean;
  storeDir: string;
  activeLibraryCount: number;
  trashCount: number;
  totalProtectedTdsCount: number;
  revisionCount: number;
  snapshotCount: number;
  restorePointCount: number;
  lastUpdatedAt: string;
  policy: string;
}

export interface WorkspaceUpdateEvent {
  type: 'workspace_updated';
  scope: string;
  dataVersion: number;
  actorEmail: string;
  timestamp: string;
}

async function workspaceFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
    headers: getRbacHeaders(options.headers as Record<string, string> | undefined),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errorMsg = response.status === 429 ? 'Rate Exceeded: Too many requests. Please wait a moment.' : (payload.error || `Workspace request failed (${response.status})`);
    const err: Error & { status?: number; details?: any; requiresAdminApproval?: boolean } = new Error(errorMsg);
    err.status = response.status;
    err.details = payload;
    err.requiresAdminApproval = Boolean(payload?.requiresAdminApproval);
    throw err;
  }
  return payload as T;
}

export function fetchWorkspaceBootstrap(): Promise<WorkspaceBootstrapResponse> {
  return workspaceFetch<WorkspaceBootstrapResponse>('/api/workspace/bootstrap');
}

export function verifyServerLibraryProtection(): Promise<LibraryProtectionVerification> {
  return workspaceFetch<LibraryProtectionVerification>('/api/workspace/protection/verify');
}

export function saveServerTdsDocument(
  document: TdsDocument,
  approval?: { adminPassword?: string; adminUsername?: string },
): Promise<{
  document: TdsDocument;
  savedDocuments: TdsDocument[];
  snapshots?: SystemSnapshot[];
  dataVersion: number;
  trashWarning?: string;
}> {
  return workspaceFetch('/api/workspace/tds/save', {
    method: 'POST',
    body: JSON.stringify({
      document,
      adminPassword: approval?.adminPassword,
      adminUsername: approval?.adminUsername,
    }),
  });
}

export function bulkImportServerTdsDocuments(documents: TdsDocument[]): Promise<{
  importedCount: number;
  importedDocuments: TdsDocument[];
  savedDocuments: TdsDocument[];
  dataVersion: number;
  trashWarning?: string;
}> {
  return workspaceFetch('/api/workspace/tds/bulk-import', {
    method: 'POST',
    body: JSON.stringify({ documents }),
  });
}

export function reconcileServerTdsDocuments(
  documents: TdsDocument[],
  revisions: TdsDocumentRevision[] = [],
): Promise<{
  reconciledCount: number;
  savedDocuments: TdsDocument[];
  revisions: TdsDocumentRevision[];
  permanentlyDeletedIds?: string[];
  dataVersion: number;
}> {
  return workspaceFetch('/api/workspace/tds/reconcile', {
    method: 'POST',
    body: JSON.stringify({ documents, revisions }),
  });
}

export function softDeleteServerTdsDocument(id: string): Promise<{
  savedDocuments: TdsDocument[];
  dataVersion: number;
}> {
  return workspaceFetch(`/api/workspace/tds/${encodeURIComponent(id)}/soft-delete`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function restoreServerTdsDocument(id: string): Promise<{
  savedDocuments: TdsDocument[];
  dataVersion: number;
}> {
  return workspaceFetch(`/api/workspace/tds/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function permanentDeleteServerTdsDocument(
  id: string,
  adminPassword: string,
): Promise<{
  savedDocuments: TdsDocument[];
  permanentlyDeletedIds?: string[];
  dataVersion: number;
}> {
  return workspaceFetch(`/api/workspace/tds/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      'X-Admin-Approval-Password': adminPassword,
    },
    body: JSON.stringify({ adminPassword }),
  });
}

export function restoreServerTdsRevision(revisionId: string): Promise<{
  savedDocuments: TdsDocument[];
  revisions: TdsDocumentRevision[];
  dataVersion: number;
}> {
  return workspaceFetch(`/api/workspace/revisions/${encodeURIComponent(revisionId)}/restore`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function importServerTdsBackup(
  savedDocuments: TdsDocument[],
  history: TdsDocumentRevision[],
): Promise<{
  savedDocuments: TdsDocument[];
  revisions: TdsDocumentRevision[];
  dataVersion: number;
}> {
  return workspaceFetch('/api/workspace/backups/import', {
    method: 'POST',
    body: JSON.stringify({ savedDocuments, history }),
  });
}

export function syncServerCollection<T>(
  name:
    | 'materials'
    | 'bodyParts'
    | 'processes'
    | 'customers'
    | 'categories'
    | 'banners'
    | 'settings'
    | 'activeWorkbook'
    | 'snapshots'
    | 'savedDocuments',
  value: T,
  options?: { adminPassword?: string },
): Promise<{ ok: boolean; savedDocuments?: TdsDocument[]; dataVersion: number; updatedAt: string }> {
  return workspaceFetch(`/api/workspace/collection/${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: options?.adminPassword
      ? { 'X-Admin-Approval-Password': options.adminPassword }
      : undefined,
    body: JSON.stringify({
      value,
      adminPassword: options?.adminPassword,
    }),
  });
}

export function subscribeWorkspaceEvents(
  onUpdate: (event: WorkspaceUpdateEvent) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let closed = false;
  const channel = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('autotds_workspace_sync')
    : null;

  if (channel) {
    channel.onmessage = (msgEvent) => {
      if (closed || !msgEvent.data) return;
      onUpdate(msgEvent.data as WorkspaceUpdateEvent);
    };
  }

  const handleCustomSync = (customEvent: Event) => {
    if (closed) return;
    const detail = (customEvent as CustomEvent)?.detail;
    if (detail && typeof detail.dataVersion === 'number') {
      onUpdate({
        type: 'workspace_updated',
        scope: 'savedDocuments',
        dataVersion: detail.dataVersion,
        actorEmail: 'local',
        timestamp: new Date().toISOString(),
      });
    }
  };

  window.addEventListener('autotds-workspace-synced', handleCustomSync);

  return () => {
    closed = true;
    channel?.close();
    window.removeEventListener('autotds-workspace-synced', handleCustomSync);
  };
}
