import { FormEvent, useState, useEffect, useRef } from 'react';
import { 
  TdsDocument, 
  MaterialItem, 
  BodyPartItem, 
  ProcessItem, 
  AppSettings,
  CustomerItem,
  CategoryItem,
  BannerNotice,
  AuditLogEntry,
  AppUser,
  SecurityPolicy
} from './types';
import {
  getActiveTds,
  saveActiveTds,
  getTdsWorkbook,
  saveTdsWorkbook,
  getMaterials,
  fetchMaterialsFromFirestore,
  saveMaterials,
  getBodyParts,
  saveBodyParts,
  getProcesses,
  saveProcesses,
  getSavedDocuments,
  mergeSavedDocuments,
  saveSavedDocuments,
  saveDocumentToLibrary,
  deleteSavedDocument,
  softDeleteSavedDocument,
  restoreSavedDocument,
  restoreSavedDocumentRevision,
  permanentDeleteSavedDocument,
  getAppSettings,
  saveAppSettings,
  getCustomers,
  saveCustomers,
  getCategories,
  saveCategories,
  getBanners,
  saveBanners,
  getAuditLogs,
  saveAuditLogs,
  logAuditEvent,
  clearAuditLogs,
  getAppUsers,
  saveAppUsers,
  getSecurityPolicy,
  saveSecurityPolicy,
  getImportedWorkbookSheets,
  saveImportedWorkbookSheets,
  idbGet,
  STORAGE_KEYS,
  fetchSavedDocumentsFromFirestore,
  fetchTdsWorkbookFromFirestore,
  fetchSettingsFromFirestore,
  fetchProcessesFromFirestore,
  fetchBodyPartsFromFirestore,
  fetchCustomersFromFirestore,
  fetchCategoriesFromFirestore,
  fetchBannersFromFirestore,
  fetchAuditLogsFromFirestore,
  fetchAppUsersFromFirestore,
  fetchSecurityPolicyFromFirestore,
  saveDocumentsBulkToLibrary,
  persistSavedDocumentRevisions,
  getSavedDocumentHistory,
  getSystemSnapshots,
  saveSystemSnapshots,
  loadSystemSnapshotsAsync,
  fetchTdsRevisionsFromFirestore,
  fetchSnapshotsFromFirestore,
  syncTdsDocToFirestore,
  syncTdsRevisionsToFirestore,
  syncSnapshotsToFirestore,
  reconcileLibraryAcrossStorages,
  generateUniqueTdsCopyTitle,
  findGlobalTdsNameConflictSync,
} from './utils/storage';
import { fetchWorkspaceBootstrap, subscribeWorkspaceEvents, verifyServerLibraryProtection } from './utils/workspaceApi';
import { createDefaultTdsDocument } from './data/defaultData';
import { exportTdsToExcel, exportMaterialsToExcel, parseExcelMaterials } from './utils/excelHelper';
import { exportElementToPdf, triggerPrint, exportAllSheetsToPdf } from './utils/pdfHelper';
import { Navbar } from './components/Navbar';
import { TopHeader } from './components/TopHeader';
import { TdsSheet } from './components/TdsEditor/TdsSheet';
import { TdsSheetTabs } from './components/TdsEditor/TdsSheetTabs';
import { TdsZoomBar } from './components/TdsEditor/TdsZoomBar';
import { TdsImageGallery } from './components/TdsEditor/TdsImageGallery';
import { MaterialMaster } from './components/Materials/MaterialMaster';
import { BodyPartsMaster } from './components/Materials/BodyPartsMaster';
import { ProcessesMaster } from './components/Materials/ProcessesMaster';
import { TdsLibraryView } from './components/Library/TdsLibraryView';
import { AiTdsExcelImportModal } from './components/Library/AiTdsExcelImportModal';
import { SavedDocumentsModal } from './components/SavedSheets/SavedDocumentsModal';
import { DashboardView } from './components/DashboardView';
import { AppSidebar } from './components/AppSidebar';
import { useAuth } from './components/AuthContext';
import { SettingsAccessControlView, SettingsTabId } from './components/Settings/SettingsAccessControlView';
import { fetchRbacBootstrap, postServerAuditEvent } from './utils/rbacApi';
import {
  Sparkles,
  Download,
  FileSpreadsheet,
  FileText,
  FilePlus,
  Files,
  Printer,
  Plus,
  Layers,
  Puzzle,
  Save,
  Check,
  Clipboard,
  Info,
  ArrowLeft,
  Image as ImageIcon,
  AlertCircle,
  Settings,
  Lock,
  ShieldCheck,
  X
} from 'lucide-react';

const CLOUD_READ_TIMEOUT_MS = 8000;

async function readCloudData<T>(operation: Promise<T>, fallback: T, label: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<T>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(`${label} timed out`)), CLOUD_READ_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    console.warn(`Cloud ${label} unavailable; using local data.`, error);
    return fallback;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

type AppTab = 'dashboard' | 'tds' | 'library' | 'materials' | 'bodyParts' | 'processes' | 'trash' | 'settings';

const ALLOWED_MODULE_TABS: Array<Exclude<AppTab, 'settings'>> = [
  'dashboard', 'tds', 'library', 'materials', 'bodyParts', 'processes', 'trash',
];

const MODULE_ALIAS_MAP: Record<string, AppTab> = {
  dashboard: 'dashboard',
  home: 'dashboard',
  tds: 'tds',
  'tds-studio': 'tds',
  studio: 'tds',
  library: 'library',
  'tds-library': 'library',
  materials: 'materials',
  'materials-master': 'materials',
  material: 'materials',
  inventory: 'materials',
  bodyparts: 'bodyParts',
  'body-parts': 'bodyParts',
  processes: 'processes',
  trash: 'trash',
  'trash-bin': 'trash',
  settings: 'settings',
  rbac: 'settings',
  'access-control': 'settings',
};

function resolveModuleFromUrl(): AppTab | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const queryMod = (url.searchParams.get('module') || url.searchParams.get('tab') || '').trim().toLowerCase();
    if (queryMod && MODULE_ALIAS_MAP[queryMod]) {
      return MODULE_ALIAS_MAP[queryMod];
    }

    const hashClean = url.hash.replace(/^#\/?/, '').split('?')[0].trim().toLowerCase();
    if (hashClean && MODULE_ALIAS_MAP[hashClean]) {
      return MODULE_ALIAS_MAP[hashClean];
    }

    const pathSegments = url.pathname
      .split('/')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    for (let i = pathSegments.length - 1; i >= 0; i -= 1) {
      if (MODULE_ALIAS_MAP[pathSegments[i]]) {
        return MODULE_ALIAS_MAP[pathSegments[i]];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [workbookSheets, setWorkbookSheets] = useState<TdsDocument[]>(getTdsWorkbook());
  const [activeSheetIndex, setActiveSheetIndex] = useState<number>(() => {
    try {
      const activeSheetId = localStorage.getItem(STORAGE_KEYS.ACTIVE_TDS_SHEET);
      const storedIndex = activeSheetId
        ? getTdsWorkbook().findIndex((sheet) => sheet.id === activeSheetId)
        : -1;
      return storedIndex >= 0 ? storedIndex : 0;
    } catch {
      return 0;
    }
  });
  const [zoom, setZoom] = useState<number>(1.0);

  const currentDocument = workbookSheets[activeSheetIndex] || workbookSheets[0] || getActiveTds();

  const [materials, setMaterials] = useState<MaterialItem[]>(getMaterials());
  const [bodyParts, setBodyParts] = useState<BodyPartItem[]>(getBodyParts());
  const [processes, setProcesses] = useState<ProcessItem[]>(getProcesses());
  const [savedDocuments, setSavedDocuments] = useState<TdsDocument[]>(getSavedDocuments());
  const [settings, setSettings] = useState<AppSettings>(getAppSettings());
  const [customers, setCustomers] = useState<CustomerItem[]>(getCustomers());
  const [categories, setCategories] = useState<CategoryItem[]>(getCategories());
  const [banners, setBanners] = useState<BannerNotice[]>(getBanners());
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(getAuditLogs());
  const [appUsers, setAppUsers] = useState<AppUser[]>(getAppUsers());
  const [securityPolicy, setSecurityPolicy] = useState<SecurityPolicy>(getSecurityPolicy());

  const [isSavedModalOpen, setIsSavedModalOpen] = useState(false);
  const [isAiExcelModalOpen, setIsAiExcelModalOpen] = useState(false);
  const [cachedRevisions, setCachedRevisions] = useState<any[]>([]);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSaved, setIsSaved] = useState(true);
  const [saveBannerMessage, setSaveBannerMessage] = useState<string | null>(null);
  const [trashWarningMessage, setTrashWarningMessage] = useState<string | null>(null);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);
  const trashWarningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showTrashWarning = (message = 'A file with this name exists in Trash Bin.') => {
    setTrashWarningMessage(message);
    if (trashWarningTimerRef.current) clearTimeout(trashWarningTimerRef.current);
    trashWarningTimerRef.current = setTimeout(() => {
      setTrashWarningMessage(null);
    }, 2600);
  };
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId>('users');
  const hydratedUserRef = useRef<string | null | undefined>(undefined);
  const loadedSavedDocumentRef = useRef(false);
  const bundledMaterialsRef = useRef<MaterialItem[] | null>(null);
  const bundledSheetNamesRef = useRef<string[]>([]);
  const serverDataVersionRef = useRef<number>(0);
  const [pendingTdsApproval, setPendingTdsApproval] = useState<
    | { kind: 'permanentDelete'; docId: string; title: string }
    | { kind: 'overwriteSavedTds'; doc: TdsDocument }
    | null
  >(null);
  const [tdsApprovalPassword, setTdsApprovalPassword] = useState('');
  const [tdsApprovalAdminUser, setTdsApprovalAdminUser] = useState('');
  const [tdsApprovalError, setTdsApprovalError] = useState('');
  const [tdsApproving, setTdsApproving] = useState(false);

  const { 
    userProfile, 
    isAdmin, 
    isRnd, 
    isCloudConnected,
    canAdd, 
    canEdit, 
    canSoftDelete, 
    canRestore, 
    canPermanentDelete, 
    canAccessModule,
    hasModulePermission,
    setRoles,
    logout
  } = useAuth();

  const persistActiveSheetId = (id: string) => {
    try {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TDS_SHEET, id);
    } catch (error) {
      console.warn('Could not persist the active TDS sheet selection:', error);
    }
  };

  const mergeWorkbookMaterials = (
    existing: MaterialItem[],
    workbookMaterials: MaterialItem[],
    workbookSheetNames: string[],
  ) => {
    const sourceRows = new Set(
      workbookMaterials.map((material) => `${material.sheetName || ''}:${material.rowIndex ?? ''}`),
    );
    const sourceSheets = new Set(workbookSheetNames);
    const retainedMaterials = existing.filter((material) => {
      if (material.rowIndex !== undefined && sourceSheets.has(material.sheetName || '')) return false;
      const key = `${material.sheetName || ''}:${material.rowIndex ?? ''}`;
      return !sourceRows.has(key);
    });
    return [...workbookMaterials, ...retainedMaterials];
  };

  const previousAuthUserRef = useRef<string | null>(null);

  // Route to permitted landing module on user change, block direct URL access to unauthorized modules, and log attempts
  useEffect(() => {
    if (!userProfile) {
      previousAuthUserRef.current = null;
      return;
    }

    const landingModule: AppTab = canAccessModule('dashboard')
      ? 'dashboard'
      : ALLOWED_MODULE_TABS.find((mod) => canAccessModule(mod)) || 'dashboard';

    const canOpenTab = (tab: AppTab) => (tab === 'settings' ? isAdmin : canAccessModule(tab));

    const recordDeniedAccess = (blockedTab: AppTab) => {
      const msg = `Access Denied: Your role does not grant permission to access the "${blockedTab}" module.`;
      setAccessDeniedMessage(msg);
      const updatedLogs = logAuditEvent({
        userEmail: userProfile.email,
        userRole: userProfile.role.toUpperCase(),
        module: 'Auth',
        action: 'UNAUTHORIZED_MODULE_ACCESS',
        details: `Blocked direct URL/route access to unauthorized module "${blockedTab}" for user "${userProfile.username || userProfile.email}"`,
        severity: 'warning',
      });
      setAuditLogs(updatedLogs);
      void postServerAuditEvent({
        module: 'Auth',
        action: 'UNAUTHORIZED_MODULE_ACCESS',
        details: `Blocked direct URL/route access to unauthorized module "${blockedTab}"`,
        severity: 'warning',
      }).catch(() => {});
      window.setTimeout(() => setAccessDeniedMessage(null), 5000);
    };

    const syncUrlHash = (tab: AppTab) => {
      try {
        const targetHash = `#/${tab}`;
        if (window.location.hash !== targetHash) {
          window.history.replaceState(null, '', targetHash);
        }
      } catch {
        // Ignore history API errors inside restricted sandbox frames
      }
    };

    if (previousAuthUserRef.current !== userProfile.uid) {
      previousAuthUserRef.current = userProfile.uid;
      const requestedFromUrl = resolveModuleFromUrl();
      if (requestedFromUrl) {
        if (canOpenTab(requestedFromUrl)) {
          setActiveTab(requestedFromUrl);
          syncUrlHash(requestedFromUrl);
        } else {
          recordDeniedAccess(requestedFromUrl);
          setActiveTab(landingModule);
          syncUrlHash(landingModule);
        }
      } else {
        setActiveTab(landingModule);
        syncUrlHash(landingModule);
      }
      return;
    }

    if (!canOpenTab(activeTab)) {
      recordDeniedAccess(activeTab);
      setActiveTab(landingModule);
      syncUrlHash(landingModule);
      return;
    }

    syncUrlHash(activeTab);
  }, [activeTab, userProfile, isAdmin, canAccessModule]);

  // Intercept manual URL hash / browser back-forward navigation to enforce RBAC
  useEffect(() => {
    if (!userProfile) return;

    const handleUrlNavigation = () => {
      const requested = resolveModuleFromUrl();
      if (!requested) return;
      const isAllowed = requested === 'settings' ? isAdmin : canAccessModule(requested);
      if (isAllowed) {
        setActiveTab(requested);
      } else {
        const fallbackTab: AppTab = canAccessModule('dashboard')
          ? 'dashboard'
          : ALLOWED_MODULE_TABS.find((mod) => canAccessModule(mod)) || 'dashboard';
        setAccessDeniedMessage(`Access Denied: You do not have permission to open "${requested}".`);
        const updatedLogs = logAuditEvent({
          userEmail: userProfile.email,
          userRole: userProfile.role.toUpperCase(),
          module: 'Auth',
          action: 'UNAUTHORIZED_MODULE_ACCESS',
          details: `Blocked direct URL navigation to "${requested}"`,
          severity: 'warning',
        });
        setAuditLogs(updatedLogs);
        void postServerAuditEvent({
          module: 'Auth',
          action: 'UNAUTHORIZED_MODULE_ACCESS',
          details: `Blocked direct URL navigation to "${requested}"`,
          severity: 'warning',
        }).catch(() => {});
        window.setTimeout(() => setAccessDeniedMessage(null), 5000);
        setActiveTab(fallbackTab);
        try {
          window.history.replaceState(null, '', `#/${fallbackTab}`);
        } catch {
          // Ignore
        }
      }
    };

    window.addEventListener('hashchange', handleUrlNavigation);
    window.addEventListener('popstate', handleUrlNavigation);
    return () => {
      window.removeEventListener('hashchange', handleUrlNavigation);
      window.removeEventListener('popstate', handleUrlNavigation);
    };
  }, [userProfile, isAdmin, canAccessModule]);

  // Hydrate from Firestore & IndexedDB on startup
  useEffect(() => {
    const hydrationKey = `${userProfile?.uid || ''}:${isCloudConnected ? 'cloud' : 'local'}`;
    if (hydratedUserRef.current === hydrationKey) return;
    hydratedUserRef.current = hydrationKey;

    const hydrate = async () => {
      try {
        const fbMaterials = await readCloudData(fetchMaterialsFromFirestore(), null, 'materials');
        let storedMaterials = fbMaterials;
        if (!storedMaterials || storedMaterials.length === 0) {
          const idbMat = await idbGet<MaterialItem[]>(STORAGE_KEYS.MATERIALS);
          if (idbMat && idbMat.length > 0) storedMaterials = idbMat;
        }
        if (storedMaterials && storedMaterials.length > 0) {
          const mergedMaterials = mergeWorkbookMaterials(
            storedMaterials,
            bundledMaterialsRef.current || [],
            bundledSheetNamesRef.current,
          );
          setMaterials(mergedMaterials);
          saveMaterials(mergedMaterials);
        }

        const fbSaved = await readCloudData(fetchSavedDocumentsFromFirestore(), [], 'saved documents');
        const idbSaved = await idbGet<TdsDocument[]>(STORAGE_KEYS.SAVED_DOCUMENTS);
        const mergedSaved = mergeSavedDocuments(getSavedDocuments(), idbSaved || [], fbSaved);
        if (mergedSaved.length > 0) {
          setSavedDocuments(mergedSaved);
          try {
            await saveSavedDocuments(mergedSaved, { skipServerSync: true });
          } catch (error) {
            console.error('Merged TDS library records could not be persisted locally:', error);
          }
        }

        const fbWorkbook = await readCloudData(fetchTdsWorkbookFromFirestore(), null, 'TDS workbook');
        if (!loadedSavedDocumentRef.current && fbWorkbook && fbWorkbook.length > 0) {
          setWorkbookSheets(fbWorkbook);
        } else if (!loadedSavedDocumentRef.current) {
          const idbWorkbook = await idbGet<TdsDocument[]>(STORAGE_KEYS.TDS_WORKBOOK);
          if (idbWorkbook && idbWorkbook.length > 0) setWorkbookSheets(idbWorkbook);
        }

        const fbBodyParts = await readCloudData(fetchBodyPartsFromFirestore(), null, 'body parts');
        if (fbBodyParts && fbBodyParts.length > 0) setBodyParts(fbBodyParts);
        
        const fbProcesses = await readCloudData(fetchProcessesFromFirestore(), null, 'processes');
        if (fbProcesses && fbProcesses.length > 0) setProcesses(fbProcesses);
        
        const fbSettings = await readCloudData(fetchSettingsFromFirestore(), null, 'settings');
        if (fbSettings) setSettings(fbSettings);

        const fbCustomers = await readCloudData(fetchCustomersFromFirestore(), null, 'customers');
        if (fbCustomers && fbCustomers.length > 0) {
          setCustomers(fbCustomers);
        } else {
          const idbCust = await idbGet<CustomerItem[]>(STORAGE_KEYS.CUSTOMERS);
          if (idbCust && idbCust.length > 0) setCustomers(idbCust);
        }

        const fbCategories = await readCloudData(fetchCategoriesFromFirestore(), null, 'categories');
        if (fbCategories && fbCategories.length > 0) {
          setCategories(fbCategories);
        } else {
          const idbCat = await idbGet<CategoryItem[]>(STORAGE_KEYS.CATEGORIES);
          if (idbCat && idbCat.length > 0) setCategories(idbCat);
        }

        const fbBanners = await readCloudData(fetchBannersFromFirestore(), null, 'banners');
        if (fbBanners && fbBanners.length > 0) setBanners(fbBanners);

        if (isAdmin) {
          try {
            const fbAudit = await readCloudData(fetchAuditLogsFromFirestore(), null, 'audit logs');
            if (fbAudit && fbAudit.length > 0) setAuditLogs(fbAudit);
          } catch (err) {
            console.warn("Could not load audit logs from Firestore:", err);
          }

          try {
            const fbUsers = await readCloudData(fetchAppUsersFromFirestore(), null, 'app users');
            if (fbUsers && fbUsers.length > 0) {
              const localUsers = getAppUsers();
              const localRevision = Math.max(
                0,
                ...localUsers.map(user => Date.parse(user.updatedAt || '') || 0),
              );
              const cloudRevision = Math.max(
                0,
                ...fbUsers.map(user => Date.parse(user.updatedAt || '') || 0),
              );
              if (cloudRevision >= localRevision) {
                setAppUsers(fbUsers);
              }
            }
          } catch (err) {
            console.warn("Could not load app users from Firestore:", err);
          }
        }

        try {
          const fbPolicy = await readCloudData(fetchSecurityPolicyFromFirestore(), null, 'security policy');
          if (fbPolicy) setSecurityPolicy(fbPolicy);
        } catch (err) {
          console.warn("Could not load security policy from Firestore:", err);
        }

        // Synchronize centralized multi-user server database & permanently protect Library across URL changes/deployments
        let serverBootstrapped = false;
        const fbRevs = await readCloudData(fetchTdsRevisionsFromFirestore(), [], 'revisions');
        const localRevs = await getSavedDocumentHistory().catch(() => []);
        const revById = new Map<string, any>();
        [...localRevs, ...fbRevs].forEach((rev) => {
          if (rev?.id && !revById.has(rev.id)) revById.set(rev.id, rev);
        });
        const mergedLocalCloudRevs = Array.from(revById.values());

        const idbSnaps = await loadSystemSnapshotsAsync().catch(() => []);
        const fbSnaps = await readCloudData(fetchSnapshotsFromFirestore(), null, 'snapshots');

        try {
          const ws = await fetchWorkspaceBootstrap();
          if (ws && typeof ws.dataVersion === 'number') {
            serverDataVersionRef.current = ws.dataVersion;
            const deletedIds = new Set(ws.permanentlyDeletedIds || []);
            const serverDocs = Array.isArray(ws.savedDocuments) ? ws.savedDocuments : [];
            const serverRevs = Array.isArray(ws.revisions) ? ws.revisions : [];
            const serverRevIds = new Set(serverRevs.map((r) => r.id));

            const survivingExtraDocs = mergedSaved.filter(
              (doc) => doc?.id && !deletedIds.has(doc.id) && !serverDocs.some((sd) => sd.id === doc.id),
            );
            const survivingExtraRevs = mergedLocalCloudRevs.filter(
              (rev) => rev?.id && rev.documentId && !deletedIds.has(rev.documentId) && !serverRevIds.has(rev.id),
            );

            let authoritativeDocs = mergeSavedDocuments(serverDocs, survivingExtraDocs).filter(
              (doc) => !deletedIds.has(doc.id),
            );
            let authoritativeRevs = [...serverRevs, ...survivingExtraRevs];

            const canReconcileServer = isAdmin || hasModulePermission('library', 'create') || hasModulePermission('tds', 'create');
            if ((survivingExtraDocs.length > 0 || survivingExtraRevs.length > 0) && canReconcileServer) {
              try {
                const reconciled = await reconcileLibraryAcrossStorages(survivingExtraDocs, survivingExtraRevs);
                authoritativeDocs = reconciled.savedDocuments;
                authoritativeRevs = reconciled.revisions;
              } catch (err) {
                console.warn('Non-destructive Library reconciliation skipped:', err);
              }
            }

            if (authoritativeDocs.length > 0 || ws.dataVersion > 1) {
              setSavedDocuments(authoritativeDocs);
              await saveSavedDocuments(authoritativeDocs, { skipServerSync: true });
              serverBootstrapped = authoritativeDocs.length > 0;
            }
            void verifyServerLibraryProtection().catch(() => {});

            if (authoritativeRevs.length > 0) {
              setCachedRevisions(authoritativeRevs);
              await persistSavedDocumentRevisions(authoritativeRevs);
            }

            const snapById = new Map<string, any>();
            [...(Array.isArray(ws.snapshots) ? ws.snapshots : []), ...(idbSnaps || []), ...(fbSnaps || [])].forEach((snap) => {
              if (snap?.id && !snapById.has(snap.id)) snapById.set(snap.id, snap);
            });
            const mergedSnaps = Array.from(snapById.values())
              .sort((a, b) => (Date.parse(b.timestamp || b.createdAt || '') || 0) - (Date.parse(a.timestamp || a.createdAt || '') || 0))
              .slice(0, 100);
            if (mergedSnaps.length > 0 || ws.dataVersion > 1) {
              saveSystemSnapshots(mergedSnaps, { skipServerSync: true });
            }

            if (isCloudConnected) {
              if (authoritativeDocs.length > 0) {
                void Promise.all(authoritativeDocs.map((d) => syncTdsDocToFirestore(d).catch(() => {})));
              }
              if (authoritativeRevs.length > 0) {
                void syncTdsRevisionsToFirestore(authoritativeRevs).catch(() => {});
              }
              if (mergedSnaps.length > 0) {
                void syncSnapshotsToFirestore(mergedSnaps).catch(() => {});
              }
            }
            if (Array.isArray(ws.materials) && ws.materials.length > 0) {
              setMaterials(ws.materials);
              saveMaterials(ws.materials, { skipServerSync: true });
            }
            if (Array.isArray(ws.bodyParts) && ws.bodyParts.length > 0) {
              setBodyParts(ws.bodyParts);
              saveBodyParts(ws.bodyParts, { skipServerSync: true });
            }
            if (Array.isArray(ws.processes) && ws.processes.length > 0) {
              setProcesses(ws.processes);
              saveProcesses(ws.processes, { skipServerSync: true });
            }
            if (Array.isArray(ws.customers) && ws.customers.length > 0) {
              setCustomers(ws.customers);
              saveCustomers(ws.customers, { skipServerSync: true });
            }
            if (Array.isArray(ws.categories) && ws.categories.length > 0) {
              setCategories(ws.categories);
              saveCategories(ws.categories, { skipServerSync: true });
            }
            if (Array.isArray(ws.banners)) {
              setBanners(ws.banners);
              saveBanners(ws.banners, { skipServerSync: true });
            }
            if (ws.settings) {
              setSettings(ws.settings);
              saveAppSettings(ws.settings, { skipServerSync: true });
            }
            if (!loadedSavedDocumentRef.current && Array.isArray(ws.activeWorkbook) && ws.activeWorkbook.length > 0) {
              setWorkbookSheets(ws.activeWorkbook);
              saveTdsWorkbook(ws.activeWorkbook, { skipServerSync: true });
            }
            window.dispatchEvent(new CustomEvent('autotds-workspace-synced', { detail: { dataVersion: ws.dataVersion } }));
          }
        } catch (err) {
          console.warn('Centralized server workspace bootstrap unavailable:', err);
        }

        // Synchronize authoritative server RBAC store (policy, roles, users, audit logs)
        try {
          const rbac = await fetchRbacBootstrap();
          if (Array.isArray(rbac.roles) && rbac.roles.length > 0) {
            setRoles(rbac.roles);
          }
          if (rbac.securityPolicy) {
            setSecurityPolicy(rbac.securityPolicy);
            saveSecurityPolicy(rbac.securityPolicy);
          }
          if (isAdmin && Array.isArray(rbac.users) && rbac.users.length > 0) {
            setAppUsers(rbac.users);
            await saveAppUsers(rbac.users);
          }
          if (isAdmin && Array.isArray(rbac.auditLogs) && rbac.auditLogs.length > 0) {
            const byId = new Map<string, AuditLogEntry>();
            [...rbac.auditLogs, ...getAuditLogs()].forEach((entry) => {
              if (entry?.id && !byId.has(entry.id)) byId.set(entry.id, entry);
            });
            const mergedLogs = Array.from(byId.values())
              .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
              .slice(0, 1000);
            setAuditLogs(mergedLogs);
            saveAuditLogs(mergedLogs);
          }
        } catch (err) {
          console.warn('Server RBAC bootstrap unavailable; using local store:', err);
        }

        if (!serverBootstrapped) {
          getSavedDocumentHistory().then(setCachedRevisions).catch(() => {});
        }
      } catch (e) {
        console.error("Hydration failed", e);
      }
    };
    hydrate();
  }, [userProfile?.uid, isAdmin, isCloudConnected]);

  // Real-time Server-Sent Events subscription for shared live multi-user sync
  useEffect(() => {
    if (!userProfile?.uid) return;
    const unsubscribe = subscribeWorkspaceEvents((evt) => {
      if (evt.dataVersion <= serverDataVersionRef.current) return;
      fetchWorkspaceBootstrap()
        .then(async (ws) => {
          serverDataVersionRef.current = ws.dataVersion;
          if (Array.isArray(ws.savedDocuments)) {
            setSavedDocuments(ws.savedDocuments);
            await saveSavedDocuments(ws.savedDocuments, { skipServerSync: true });
          }
          if (Array.isArray(ws.revisions)) {
            setCachedRevisions(ws.revisions);
            await persistSavedDocumentRevisions(ws.revisions);
          }
          if (Array.isArray(ws.snapshots)) {
            saveSystemSnapshots(ws.snapshots, { skipServerSync: true });
          }
          if (Array.isArray(ws.materials)) {
            setMaterials(ws.materials);
            saveMaterials(ws.materials, { skipServerSync: true });
          }
          if (Array.isArray(ws.bodyParts)) {
            setBodyParts(ws.bodyParts);
            saveBodyParts(ws.bodyParts, { skipServerSync: true });
          }
          if (Array.isArray(ws.processes)) {
            setProcesses(ws.processes);
            saveProcesses(ws.processes, { skipServerSync: true });
          }
          if (Array.isArray(ws.customers)) {
            setCustomers(ws.customers);
            saveCustomers(ws.customers, { skipServerSync: true });
          }
          if (Array.isArray(ws.categories)) {
            setCategories(ws.categories);
            saveCategories(ws.categories, { skipServerSync: true });
          }
          if (Array.isArray(ws.banners)) {
            setBanners(ws.banners);
            saveBanners(ws.banners, { skipServerSync: true });
          }
          if (ws.settings) {
            setSettings(ws.settings);
            saveAppSettings(ws.settings, { skipServerSync: true });
          }
          window.dispatchEvent(new CustomEvent('autotds-workspace-synced', { detail: { dataVersion: ws.dataVersion } }));
        })
        .catch(() => {});
    });
    return () => unsubscribe();
  }, [userProfile?.uid]);

  // Enforce idle session timeout from Security Policy
  useEffect(() => {
    if (!userProfile) return;
    const timeoutMinutes = Number(securityPolicy.sessionTimeoutMinutes || 0);
    if (timeoutMinutes <= 0) return;

    let timerId: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timerId);
      timerId = setTimeout(() => {
        void logout();
      }, timeoutMinutes * 60 * 1000);
    };

    const events: Array<keyof WindowEventMap> = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [userProfile?.uid, securityPolicy.sessionTimeoutMinutes, logout]);

  useEffect(() => {
    if (!navigator.storage?.persist) return;
    navigator.storage.persist().then((isPersistent) => {
      if (!isPersistent) {
        console.warn('Browser storage persistence was not granted. Keep regular exported backups for additional protection.');
      }
    }).catch((error) => {
      console.warn('Could not request persistent browser storage:', error);
    });
  }, []);

  useEffect(() => {
    const loadBundledMaterials = async () => {
      try {
        const response = await fetch('/MATERIAL FILE 12 1.xlsx');
        if (!response.ok) throw new Error(`Material workbook request failed: ${response.status}`);
        const blob = await response.blob();
        const file = new File([blob], 'MATERIAL FILE 12 1.xlsx', {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        const sheets = await parseExcelMaterials(file);
        const importedMaterials = sheets.flatMap(sheet =>
          sheet.materials.map(material => ({
            ...material,
            sheetName: sheet.sheetName,
            status: material.status || 'active',
          })),
        );
        bundledMaterialsRef.current = importedMaterials;
        bundledSheetNamesRef.current = sheets.map((sheet) => sheet.sheetName);
        setMaterials((existingMaterials) => {
          const mergedMaterials = mergeWorkbookMaterials(
            existingMaterials,
            importedMaterials,
            bundledSheetNamesRef.current,
          );
          saveMaterials(mergedMaterials, { skipServerSync: true });
          return mergedMaterials;
        });
        saveImportedWorkbookSheets(sheets);
        window.dispatchEvent(new CustomEvent('autotds-material-workbook-updated', { detail: sheets }));
      } catch (error) {
        console.error('Failed to load bundled material workbook:', error);
      }
    };

    loadBundledMaterials();
  }, []);

  // Auto-save active document and workbook whenever changed (local draft only; explicit Library Save syncs server)
  useEffect(() => {
    if (currentDocument) {
      saveActiveTds(currentDocument);
    }
    if (workbookSheets && workbookSheets.length > 0) {
      saveTdsWorkbook(workbookSheets, { skipServerSync: true });
    }
    setIsSaved(true);
  }, [currentDocument, workbookSheets]);

  const renameSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (!userProfile) {
    return null;
  }

  const persistRenamedLibraryRecord = (renamedSheet: TdsDocument, updatedWorkbook: TdsDocument[]) => {
    const existingLibraryRecord =
      updatedWorkbook.reduce<TdsDocument | undefined>(
        (found, s) => found || savedDocuments.find((doc) => doc.id === s.id),
        undefined,
      ) || savedDocuments.find((document) => document.id === renamedSheet.id);
    if (!existingLibraryRecord || existingLibraryRecord.isDeleted) return;

    if (renameSyncTimerRef.current) {
      clearTimeout(renameSyncTimerRef.current);
    }

    renameSyncTimerRef.current = setTimeout(async () => {
      const isRootSheetRename = existingLibraryRecord.id === renamedSheet.id;
      const trimmedTitle = String(
        isRootSheetRename ? (renamedSheet.title || '') : (existingLibraryRecord.title || ''),
      ).trim();
      if (!trimmedTitle) return;
      const conflict = findGlobalTdsNameConflictSync(trimmedTitle, existingLibraryRecord.id, {
        savedDocuments,
        revisions: cachedRevisions,
        snapshots: getSystemSnapshots(),
      });
      if (conflict) {
        setSaveBannerMessage(
          `Duplicate TDS Name "${trimmedTitle}" exists in ${conflict.source}. Please choose a unique name to update Library.`
        );
        setTimeout(() => setSaveBannerMessage(null), 5000);
        return;
      }

      const cleanedSheets = updatedWorkbook.map(({ workbookSheets: _nestedWorkbook, ...sheet }) => sheet);
      const rootSheet = cleanedSheets.find((s) => s.id === existingLibraryRecord.id) || renamedSheet;
      const libraryDocument: TdsDocument = {
        ...rootSheet,
        id: existingLibraryRecord.id,
        title: trimmedTitle,
        workbookSheets: cleanedSheets,
      };
      try {
        const updatedDocuments = await saveDocumentToLibrary(libraryDocument, {
          onTrashWarning: showTrashWarning,
        });
        setSavedDocuments(updatedDocuments);
      } catch (error: any) {
        if (error?.requiresAdminApproval) {
          setTdsApprovalPassword('');
          setTdsApprovalAdminUser('');
          setTdsApprovalError('');
          setPendingTdsApproval({ kind: 'overwriteSavedTds', doc: libraryDocument });
          return;
        }
        console.error('The TDS name changed in the editor but its Library copy could not be updated:', error);
      }
    }, 650);
  };

  const handleUpdateDocument = (updated: TdsDocument) => {
    if (!hasModulePermission('tds', 'edit')) {
      alert('Permission Denied: You do not have permission to edit TDS documents.');
      return;
    }
    loadedSavedDocumentRef.current = true;
    const previousDocument = workbookSheets.find((sheet) => sheet.id === updated.id);
    const documentIndex = workbookSheets.findIndex((sheet) => sheet.id === updated.id);
    if (documentIndex < 0) return;
    const renamedDocument = previousDocument && previousDocument.title !== updated.title
      ? { ...updated, sheetName: updated.title }
      : updated;
    const updatedWorkbook = [...workbookSheets];
    updatedWorkbook[documentIndex] = renamedDocument;
    setWorkbookSheets(updatedWorkbook);
    saveTdsWorkbook(updatedWorkbook);
    saveActiveTds(renamedDocument);
    if (previousDocument && previousDocument.title !== renamedDocument.title && updatedWorkbook.length > 0) {
      persistRenamedLibraryRecord(renamedDocument, updatedWorkbook);
    }
    setIsSaved(false);
  };

  const handleLoadSavedDocument = (doc: TdsDocument) => {
    if (doc.isDeleted) return;
    if (!hasModulePermission('tds', 'view')) {
      alert('Permission Denied: You do not have access to open TDS Studio.');
      return;
    }
    loadedSavedDocumentRef.current = true;
    const loadedSheets = doc.workbookSheets?.length ? doc.workbookSheets : [doc];
    setWorkbookSheets(loadedSheets);
    saveTdsWorkbook(loadedSheets);
    const savedSheetIndex = loadedSheets.findIndex((sheet) => sheet.id === doc.id);
    const selectedIndex = savedSheetIndex >= 0 ? savedSheetIndex : 0;
    setActiveSheetIndex(selectedIndex);
    persistActiveSheetId(loadedSheets[selectedIndex].id);
    setActiveTab('tds');
    setIsSaved(true);
  };

  const handleSelectSheet = (id: string) => {
    const selectedIndex = workbookSheets.findIndex((sheet) => sheet.id === id);
    if (selectedIndex < 0) return;
    setActiveSheetIndex(selectedIndex);
    persistActiveSheetId(id);
  };

  // Workbook Sheet Operations
  const handleAddSheet = () => {
    if (!hasModulePermission('tds', 'create')) {
      alert('Permission Denied: You do not have permission to create TDS sheets.');
      return;
    }
    setWorkbookSheets((prev) => {
      const newIdx = prev.length + 1;
      const newSheet = createDefaultTdsDocument(`Formate ${newIdx}`);
      newSheet.themeColor = settings.themeColor;
      newSheet.title = `TECHNICAL DATA SHEET - ${newSheet.sheetName.toUpperCase()}`;
      const updated = [...prev, newSheet];
      saveTdsWorkbook(updated);
      setActiveSheetIndex(updated.length - 1);
      persistActiveSheetId(newSheet.id);
      return updated;
    });
  };

  const handleDuplicateSheet = (id: string) => {
    if (!hasModulePermission('tds', 'create')) {
      alert('Permission Denied: You do not have permission to duplicate sheets.');
      return;
    }
    setWorkbookSheets((prev) => {
      const index = prev.findIndex(s => s.id === id);
      if (index === -1) return prev;
      const source = prev[index];
      const cloned: TdsDocument = {
        ...JSON.parse(JSON.stringify(source)),
        id: `tds-sheet-${Math.random().toString(36).substring(2, 9)}`,
        sheetName: `${source.sheetName || `Formate ${index + 1}`} (Copy)`,
        createdAt: new Date().toISOString(),
        lastModified: new Date().toISOString(),
      };
      const updated = [...prev];
      updated.splice(index + 1, 0, cloned);
      saveTdsWorkbook(updated);
      setActiveSheetIndex(index + 1);
      persistActiveSheetId(cloned.id);
      return updated;
    });
  };

  const handleDeleteSheet = (id: string) => {
    if (!hasModulePermission('tds', 'delete')) {
      alert('Permission Denied: You do not have permission to delete sheets.');
      return;
    }
    const sheetToDelete = workbookSheets.find((s) => s.id === id);
    if (!sheetToDelete) return;
    
    if (workbookSheets.length <= 1) {
      alert('A TDS workbook must contain at least one sheet.');
      return;
    }

    handleAddAuditLog({
      userEmail: userProfile.email,
      userRole: userProfile.role.toUpperCase(),
      module: 'TDS',
      action: 'DATA_DELETED',
      details: `Deleted TDS workbook sheet "${sheetToDelete.sheetName || sheetToDelete.title}"`,
      severity: 'warning',
    });

    setWorkbookSheets((prev) => {
      if (prev.length <= 1) return prev;
      
      const updated = prev.filter(s => s.id !== id);
      saveTdsWorkbook(updated);
      const previousActiveId = prev[activeSheetIndex]?.id;
      const retainedActiveIndex = updated.findIndex((sheet) => sheet.id === previousActiveId);
      const nextActiveIndex = retainedActiveIndex >= 0
        ? retainedActiveIndex
        : Math.min(activeSheetIndex, updated.length - 1);
      setActiveSheetIndex(nextActiveIndex);
      persistActiveSheetId(updated[nextActiveIndex].id);
      return updated;
    });
  };

  const handleRenameSheet = (id: string, newName: string) => {
    if (!hasModulePermission('tds', 'edit')) {
      alert('Permission Denied: You do not have permission to rename sheets.');
      return;
    }
    const trimmedName = newName.trim();
    if (!trimmedName) return;
    const index = workbookSheets.findIndex((sheet) => sheet.id === id);
    if (index < 0) return;
    const renamedSheet = {
      ...workbookSheets[index],
      sheetName: trimmedName,
      title: trimmedName,
    };
    const updatedWorkbook = [...workbookSheets];
    updatedWorkbook[index] = renamedSheet;
    setWorkbookSheets(updatedWorkbook);
    saveTdsWorkbook(updatedWorkbook);
    saveActiveTds(renamedSheet);
    void persistRenamedLibraryRecord(renamedSheet, updatedWorkbook);
    setIsSaved(false);
  };

  const handleMoveSheet = (id: string, direction: 'left' | 'right') => {
    if (!hasModulePermission('tds', 'edit')) return;
    setWorkbookSheets((prev) => {
      const index = prev.findIndex(s => s.id === id);
      if (index === -1) return prev;
      const toIndex = direction === 'left' ? index - 1 : index + 1;
      
      if (toIndex < 0 || toIndex >= prev.length) return prev;
      const updated = [...prev];
      const [moved] =       updated.splice(index, 1);
      updated.splice(toIndex, 0, moved);
      saveTdsWorkbook(updated);
      
      const activeId = prev[activeSheetIndex]?.id;
      const nextActiveIndex = updated.findIndex((sheet) => sheet.id === activeId);
      setActiveSheetIndex(nextActiveIndex >= 0 ? nextActiveIndex : 0);
      if (activeId) persistActiveSheetId(activeId);
      return updated;
    });
  };

  const handleUpdateMaterials = (updated: MaterialItem[]) => {
    const isDeleting = updated.length < materials.length || updated.filter((m) => m.isDeleted).length > materials.filter((m) => m.isDeleted).length;
    const isAdding = updated.length > materials.length;
    const neededAction = isDeleting ? 'delete' : isAdding ? 'create' : 'edit';
    if (!hasModulePermission('materials', neededAction)) {
      alert('Permission Denied: You do not have permission to perform this action in Materials Library.');
      return;
    }
    if (isDeleting) {
      handleAddAuditLog({
        userEmail: userProfile.email,
        userRole: userProfile.role.toUpperCase(),
        module: 'Material',
        action: 'DATA_DELETED',
        details: `Removed material record(s) from Materials Library (${materials.length} -> ${updated.length})`,
        severity: 'warning',
      });
    }
    setMaterials(updated);
    saveMaterials(updated);
  };

  const handleUpdateBodyParts = (updated: BodyPartItem[]) => {
    const isDeleting = updated.length < bodyParts.length;
    const isAdding = updated.length > bodyParts.length;
    const neededAction = isDeleting ? 'delete' : isAdding ? 'create' : 'edit';
    if (!hasModulePermission('bodyParts', neededAction)) {
      alert('Permission Denied: You do not have permission to perform this action in Product Components.');
      return;
    }
    if (isDeleting) {
      handleAddAuditLog({
        userEmail: userProfile.email,
        userRole: userProfile.role.toUpperCase(),
        module: 'BodyPart',
        action: 'DATA_DELETED',
        details: `Deleted product component item(s) (${bodyParts.length} -> ${updated.length})`,
        severity: 'warning',
      });
    }
    setBodyParts(updated);
    saveBodyParts(updated);
  };

  const handleUpdateProcesses = (updated: ProcessItem[]) => {
    const isDeleting = updated.length < processes.length;
    const isAdding = updated.length > processes.length;
    const neededAction = isDeleting ? 'delete' : isAdding ? 'create' : 'edit';
    if (!hasModulePermission('processes', neededAction)) {
      alert('Permission Denied: You do not have permission to perform this action in Processes.');
      return;
    }
    if (isDeleting) {
      handleAddAuditLog({
        userEmail: userProfile.email,
        userRole: userProfile.role.toUpperCase(),
        module: 'Process',
        action: 'DATA_DELETED',
        details: `Deleted process item(s) (${processes.length} -> ${updated.length})`,
        severity: 'warning',
      });
    }
    setProcesses(updated);
    saveProcesses(updated);
  };

  const handleUpdateSettings = (updated: AppSettings) => {
    if (!isAdmin) {
      alert('Permission Denied: Only Administrators can modify system preferences.');
      return;
    }
    setSettings(updated);
    saveAppSettings(updated);
  };

  const handleUpdateCustomers = (updated: CustomerItem[]) => {
    setCustomers(updated);
    saveCustomers(updated);
  };

  const handleUpdateCategories = (updated: CategoryItem[]) => {
    setCategories(updated);
    saveCategories(updated);
  };

  const handleUpdateBanners = (updated: BannerNotice[]) => {
    if (!isAdmin) {
      alert('Permission Denied: Only Administrators can manage system notifications.');
      return;
    }
    setBanners(updated);
    saveBanners(updated);
  };

  const handleAddAuditLog = (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => {
    const updated = logAuditEvent(entry);
    setAuditLogs(updated);
    void postServerAuditEvent({
      module: entry.module,
      action: entry.action,
      details: entry.details,
      severity: entry.severity,
    }).catch(() => {});
  };

  const handleReplaceAuditLogs = (logs: AuditLogEntry[]) => {
    setAuditLogs(logs);
    saveAuditLogs(logs);
  };

  const handleClearAuditLogs = async () => {
    await clearAuditLogs();
    setAuditLogs([]);
  };

  const handleUpdateAppUsers = async (updated: AppUser[]) => {
    if (!isAdmin) {
      alert('Permission Denied: Only Administrators are authorized to update user accounts, passwords, or credentials.');
      return;
    }
    setAppUsers(updated);
    try {
      await saveAppUsers(updated);
    } catch (error) {
      console.error('Failed to persist user account changes:', error);
    }
  };

  const handleUpdateSecurityPolicy = (updated: SecurityPolicy) => {
    if (!isAdmin) {
      alert('Permission Denied: Only Administrators can modify security policies.');
      return;
    }
    setSecurityPolicy(updated);
    saveSecurityPolicy(updated);
  };

  const getSavedWorkbookRoot = (): TdsDocument | undefined =>
    workbookSheets.reduce<TdsDocument | undefined>(
      (found, sheet) => found || savedDocuments.find((d) => d.id === sheet.id),
      undefined,
    ) || savedDocuments.find((d) => d.id === currentDocument.id);

  const createLibraryDocument = (document: TdsDocument): TdsDocument => {
    const savedWorkbook = workbookSheets.map((sheet) => {
      const { workbookSheets: _nestedWorkbook, ...sheetData } = sheet;
      return sheetData;
    });
    const rootSaved = getSavedWorkbookRoot();
    if (rootSaved && savedWorkbook.length > 1) {
      const rootSheet = savedWorkbook.find((s) => s.id === rootSaved.id) || savedWorkbook[0];
      const { workbookSheets: _prevWb, ...rootSheetData } = rootSheet;
      return {
        ...rootSheetData,
        id: rootSaved.id,
        title: document.id === rootSaved.id ? document.title : (rootSheetData.title || rootSaved.title),
        workbookSheets: savedWorkbook,
      };
    }
    const { workbookSheets: _previousWorkbook, ...documentData } = document;
    const primarySheet = savedWorkbook[0];
    if (savedWorkbook.length > 1 && primarySheet && !savedWorkbook.some((s) => s.id === document.id && s.id === primarySheet.id)) {
      return {
        ...primarySheet,
        title: primarySheet.title || document.title,
        workbookSheets: savedWorkbook,
      };
    }
    return { ...documentData, workbookSheets: savedWorkbook };
  };

  const handleSaveToLibrary = async () => {
    if (!hasModulePermission('library', 'create') && !hasModulePermission('library', 'edit') && !hasModulePermission('tds', 'edit')) {
      alert('Permission Denied: You do not have permission to save to the library.');
      return;
    }
    const rootSaved = getSavedWorkbookRoot();
    const isMultiSheetSubTab = Boolean(rootSaved && workbookSheets.length > 1 && currentDocument.id !== rootSaved.id);
    const trimmedTitle = String(isMultiSheetSubTab ? rootSaved!.title : (currentDocument.title || '')).trim();
    if (!trimmedTitle) {
      alert('TDS / File Name is required before saving to the Library.');
      return;
    }
    const existingByName = savedDocuments.find(
      (d) => !d.isDeleted && d.title && trimmedTitle && d.title.trim().toLowerCase() === trimmedTitle.toLowerCase()
    );
    const targetId = rootSaved ? rootSaved.id : (existingByName ? existingByName.id : currentDocument.id);
    const conflict = findGlobalTdsNameConflictSync(trimmedTitle, targetId, {
      savedDocuments,
      revisions: cachedRevisions,
      snapshots: getSystemSnapshots(),
    });
    if (conflict) {
      alert(
        `Duplicate TDS / File Name "${trimmedTitle}" already exists in ${conflict.source}. Please enter a unique TDS / File Name before saving.`,
      );
      return;
    }
    const libraryDoc = createLibraryDocument({ ...currentDocument, title: trimmedTitle });
    if (existingByName && libraryDoc.id !== existingByName.id) {
      libraryDoc.id = existingByName.id;
    }
    const originalLibraryId = libraryDoc.id;
    try {
      const updatedDocs = await saveDocumentToLibrary(libraryDoc, {
        onTrashWarning: showTrashWarning,
      });
      if (libraryDoc.id !== originalLibraryId) {
        const updatedWorkbook = libraryDoc.workbookSheets?.length
          ? libraryDoc.workbookSheets
          : workbookSheets.map((sheet) => sheet.id === originalLibraryId
            ? { ...sheet, id: libraryDoc.id }
            : sheet);
        const currentSheetIndex = workbookSheets.findIndex((sheet) => sheet.id === currentDocument.id);
        setWorkbookSheets(updatedWorkbook);
        saveTdsWorkbook(updatedWorkbook);
        if (currentSheetIndex >= 0) {
          setActiveSheetIndex(currentSheetIndex);
        }
      }
      setSavedDocuments(updatedDocs);
      getSavedDocumentHistory().then(setCachedRevisions).catch(() => {});
      setSaveBannerMessage(`Technical Data Sheet "${trimmedTitle}" saved to library.`);
      setTimeout(() => setSaveBannerMessage(null), 4000);
    } catch (error: any) {
      if (error?.requiresAdminApproval) {
        setTdsApprovalPassword('');
        setTdsApprovalAdminUser('');
        setTdsApprovalError('');
        setPendingTdsApproval({ kind: 'overwriteSavedTds', doc: libraryDoc });
        return;
      }
      console.error('Failed to save TDS record with a recoverable history copy:', error);
      alert(error instanceof Error ? error.message : 'The TDS record could not be safely saved.');
    }
  };

  const handleSoftDeleteSavedDoc = async (doc: TdsDocument) => {
    if (!hasModulePermission('library', 'delete')) {
      alert('Permission Denied: You do not have permission to delete records.');
      return;
    }
    try {
      const updatedDocs = await softDeleteSavedDocument(doc.id);
      setSavedDocuments(updatedDocs);
      handleAddAuditLog({
        userEmail: userProfile.email,
        userRole: userProfile.role.toUpperCase(),
        module: 'TDS',
        action: 'SOFT_DELETE',
        details: `Moved TDS "${doc.title}" to Trash`,
        severity: 'warning',
      });
    } catch (error) {
      console.error('Failed to move TDS record to Trash:', error);
      alert('The TDS record could not be moved to Trash because local saving failed. The record was left unchanged.');
    }
  };

  const handleRestoreSavedDoc = async (doc: TdsDocument) => {
    if (!hasModulePermission('trash', 'edit')) {
      alert('Permission Denied: You do not have permission to restore records.');
      return;
    }
    try {
      const updatedDocs = await restoreSavedDocument(doc.id);
      setSavedDocuments(updatedDocs);
      handleAddAuditLog({
        userEmail: userProfile.email,
        userRole: userProfile.role.toUpperCase(),
        module: 'TDS',
        action: 'RESTORE',
        details: `Restored TDS "${doc.title}" from Trash`,
        severity: 'info',
      });
    } catch (error) {
      console.error('Failed to restore TDS record from Trash:', error);
      alert(error instanceof Error ? error.message : 'The TDS record could not be restored. It remains safely in Trash.');
    }
  };

  const handleRestoreSavedDocRevision = async (revisionId: string) => {
    if (!hasModulePermission('library', 'edit')) {
      alert('Permission Denied: You do not have permission to recover saved record versions.');
      return;
    }
    try {
      const updatedDocs = await restoreSavedDocumentRevision(revisionId);
      setSavedDocuments(updatedDocs);
      setSaveBannerMessage('The selected TDS version was recovered successfully.');
      setTimeout(() => setSaveBannerMessage(null), 4000);
    } catch (error) {
      console.error('Failed to recover archived TDS version:', error);
      alert(error instanceof Error ? error.message : 'The archived TDS version could not be recovered.');
    }
  };

  const handleDeleteSavedDoc = async (id: string) => {
    if (!isAdmin || !canPermanentDelete) {
      handleAddAuditLog({
        userEmail: userProfile.email,
        userRole: userProfile.role.toUpperCase(),
        module: 'TDS',
        action: 'PERMANENT_DELETE_DENIED',
        details: `Blocked unauthorized permanent delete request for TDS record (${id}) by non-Admin user`,
        severity: 'danger',
      });
      alert('Access Denied: Permanent deletion is strictly restricted to Administrators with password verification.');
      return;
    }
    const target = savedDocuments.find(d => d.id === id);
    if (!target) return;
    if (!target.isDeleted) {
      alert('Data Protection Policy: Active Library records cannot be permanently deleted directly. Use Delete to perform a Soft Delete into Trash / Recovery Center first.');
      return;
    }
    setTdsApprovalPassword('');
    setTdsApprovalAdminUser('');
    setTdsApprovalError('');
    setPendingTdsApproval({ kind: 'permanentDelete', docId: id, title: target.title || id });
  };

  const handleConfirmTdsAdminApproval = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingTdsApproval) return;
    if (!tdsApprovalPassword.trim()) {
      setTdsApprovalError('Administrator password verification is required.');
      return;
    }

    setTdsApproving(true);
    setTdsApprovalError('');

    try {
      if (pendingTdsApproval.kind === 'permanentDelete') {
        const updatedDocs = await permanentDeleteSavedDocument(
          pendingTdsApproval.docId,
          tdsApprovalPassword,
        );
        setSavedDocuments(updatedDocs);
        getSavedDocumentHistory().then(setCachedRevisions).catch(() => {});
        handleAddAuditLog({
          userEmail: userProfile.email,
          userRole: userProfile.role.toUpperCase(),
          module: 'TDS',
          action: 'PERMANENT_DELETE',
          details: `Admin approved & password-verified permanent deletion of TDS record "${pendingTdsApproval.title}" (${pendingTdsApproval.docId})`,
          severity: 'danger',
        });
        setSaveBannerMessage(`Admin verified: Permanently deleted "${pendingTdsApproval.title}" (pre-delete checkpoint archived).`);
        setTimeout(() => setSaveBannerMessage(null), 5000);
      } else {
        const updatedDocs = await saveDocumentToLibrary(pendingTdsApproval.doc, {
          adminPassword: tdsApprovalPassword,
          adminUsername: tdsApprovalAdminUser.trim() || undefined,
          onTrashWarning: showTrashWarning,
        });
        setSavedDocuments(updatedDocs);
        getSavedDocumentHistory().then(setCachedRevisions).catch(() => {});
        setSaveBannerMessage(`Admin approved update to Library TDS "${pendingTdsApproval.doc.title}". Prior version preserved in Recovery Center.`);
        setTimeout(() => setSaveBannerMessage(null), 5000);
      }
      setPendingTdsApproval(null);
      setTdsApprovalPassword('');
      setTdsApprovalAdminUser('');
    } catch (error) {
      setTdsApprovalError(
        error instanceof Error ? error.message : 'Administrator verification failed. Protected TDS was left unchanged.',
      );
    } finally {
      setTdsApproving(false);
    }
  };

  const handleSaveProtectedOverwriteAsNewCopy = async () => {
    if (!pendingTdsApproval || pendingTdsApproval.kind !== 'overwriteSavedTds') return;
    setTdsApproving(true);
    setTdsApprovalError('');
    try {
      const source = pendingTdsApproval.doc;
      const newCopyTitle = generateUniqueTdsCopyTitle(source.title, {
        savedDocuments,
        revisions: cachedRevisions,
        snapshots: getSystemSnapshots(),
      });
      const newId = `tds-sheet-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const cloned: TdsDocument = {
        ...JSON.parse(JSON.stringify(source)),
        id: newId,
        title: newCopyTitle,
        sheetName: newCopyTitle,
        isDeleted: false,
        createdAt: new Date().toISOString(),
        lastModified: new Date().toISOString(),
        workbookSheets: [{
          ...JSON.parse(JSON.stringify(source)),
          id: newId,
          title: newCopyTitle,
          sheetName: newCopyTitle,
          workbookSheets: undefined,
        }],
      };
      const updatedDocs = await saveDocumentToLibrary(cloned);
      setSavedDocuments(updatedDocs);
      getSavedDocumentHistory().then(setCachedRevisions).catch(() => {});
      setPendingTdsApproval(null);
      setSaveBannerMessage(`Saved as new protected TDS "${newCopyTitle}" without modifying existing Library record.`);
      setTimeout(() => setSaveBannerMessage(null), 5000);
    } catch (error) {
      setTdsApprovalError(error instanceof Error ? error.message : 'Could not save as new copy.');
    } finally {
      setTdsApproving(false);
    }
  };

  const handleDuplicateDoc = async (doc: TdsDocument) => {
    if (!hasModulePermission('library', 'create')) {
      alert('Permission Denied: You do not have permission to create or duplicate records.');
      return;
    }
    const uniqueCopyTitle = generateUniqueTdsCopyTitle(doc.title, {
      savedDocuments,
      revisions: cachedRevisions,
      snapshots: getSystemSnapshots(),
    });
    const sourceSheets = doc.workbookSheets?.length ? doc.workbookSheets : [doc];
    const newSheetIds = sourceSheets.map(() => `tds-sheet-${Math.random().toString(36).substring(2, 9)}`);
    const clonedSheets = sourceSheets.map((sheet, index) => {
      const { workbookSheets: _nestedWorkbook, ...sheetData } = sheet;
      return {
        ...sheetData,
        id: newSheetIds[index],
        createdAt: new Date().toISOString(),
        lastModified: new Date().toISOString(),
      };
    });
    const activeSheetIdx = Math.max(0, sourceSheets.findIndex((sheet) => sheet.id === doc.id));
    const activeSheet = clonedSheets[activeSheetIdx] || clonedSheets[0];
    const cloned: TdsDocument = {
      ...activeSheet,
      title: uniqueCopyTitle,
      sheetName: activeSheet.sheetName || uniqueCopyTitle,
      createdAt: new Date().toISOString(),
      lastModified: new Date().toISOString(),
      workbookSheets: clonedSheets,
    };
    try {
      const updatedDocs = await saveDocumentToLibrary(cloned);
      setSavedDocuments(updatedDocs);
    } catch (error) {
      console.error('Failed to duplicate TDS record with a recoverable history copy:', error);
      alert(error instanceof Error ? error.message : 'The TDS record could not be safely duplicated.');
      return;
    }
    handleAddAuditLog({
      userEmail: userProfile.email,
      userRole: userProfile.role.toUpperCase(),
      module: 'TDS',
      action: 'DUPLICATE',
      details: `Cloned TDS "${doc.title}" as "${cloned.title}"`,
      severity: 'info',
    });
  };

  const handleApproveAiExcelImport = async (approvedDocs: TdsDocument[]) => {
    if (!hasModulePermission('tds', 'create') && !hasModulePermission('library', 'create')) {
      throw new Error('Permission Denied: You do not have permission to import TDS documents.');
    }
    const updatedDocs = await saveDocumentsBulkToLibrary(approvedDocs, {
      onTrashWarning: showTrashWarning,
    });
    setSavedDocuments(updatedDocs);
    getSavedDocumentHistory().then(setCachedRevisions).catch(() => {});
    const totalImportedSheets = approvedDocs.reduce(
      (sum, d) => sum + (Array.isArray(d.workbookSheets) && d.workbookSheets.length > 0 ? d.workbookSheets.length : 1),
      0,
    );
    const primaryTitle = approvedDocs[0]?.title || 'Imported TDS';
    handleAddAuditLog({
      userEmail: userProfile.email,
      userRole: userProfile.role.toUpperCase(),
      module: 'TDS',
      action: 'AI_EXCEL_IMPORT_SAVED',
      details: `Approved and saved ${approvedDocs.length} consolidated TDS record "${primaryTitle}" (${totalImportedSheets} sheet(s)) from Excel Importer into Library`,
      severity: 'info',
    });
    setSaveBannerMessage(
      `Imported "${primaryTitle}" (${totalImportedSheets} sheet${totalImportedSheets === 1 ? '' : 's'}) as 1 consolidated TDS in the Library.`,
    );
    setTimeout(() => setSaveBannerMessage(null), 5000);
  };

  const hasTdsContent = (doc: TdsDocument): boolean => {
    const hasMetaValue = doc.metadata.some(
      (m) => m.label !== 'DATE' && String(m.value || '').trim().length > 0
    );
    const hasArtwork = Boolean(doc.artworkUrl) || Boolean(doc.images && doc.images.length > 0);
    const hasSectionData = doc.sections.some((sec) =>
      sec.rows.some((row) =>
        Object.entries(row).some(
          ([k, v]) => k !== 'id' && k !== 'srNo' && String(v || '').trim().length > 0
        )
      )
    );
    const hasInstructions = doc.instructions.some((inst) => String(inst || '').trim().length > 0);
    const hasNotes = Boolean(doc.notes && doc.notes.trim().length > 0);
    return hasMetaValue || hasArtwork || hasSectionData || hasInstructions || hasNotes;
  };

  const handleNewTds = async () => {
    if (!hasModulePermission('tds', 'create')) {
      alert('Permission Denied: You do not have permission to create new records.');
      return;
    }

    const canonicalLibraryDigest = (doc: TdsDocument): string => {
      const stripVolatile = (sheet: TdsDocument) => {
        const {
          lastModified: _lm,
          auditLog: _al,
          createdAt: _ca,
          isDeleted: _id,
          deletedAt: _da,
          deletedBy: _db,
          workbookSheets: _wb,
          ...rest
        } = sheet;
        return rest;
      };
      return JSON.stringify({
        root: stripVolatile(doc),
        sheets: (doc.workbookSheets || []).map(stripVolatile),
      });
    };

    let savedPrevious = false;
    const existingLibraryDoc = savedDocuments.find(
      (d) => !d.isDeleted && (d.id === currentDocument.id || (d.title && currentDocument.title && d.title.trim().toLowerCase() === currentDocument.title.trim().toLowerCase()))
    );
    const candidateLibraryDoc = createLibraryDocument(currentDocument);
    if (existingLibraryDoc && candidateLibraryDoc.id !== existingLibraryDoc.id) {
      candidateLibraryDoc.id = existingLibraryDoc.id;
    }
    const hasUnsavedChangesVsLibrary = existingLibraryDoc
      ? canonicalLibraryDigest(candidateLibraryDoc) !== canonicalLibraryDigest(existingLibraryDoc)
      : hasTdsContent(currentDocument);

    if (hasUnsavedChangesVsLibrary) {
      try {
        const updatedDocs = await saveDocumentToLibrary(candidateLibraryDoc);
        setSavedDocuments(updatedDocs);
        savedPrevious = true;
      } catch (error: any) {
        if (error?.requiresAdminApproval) {
          setTdsApprovalPassword('');
          setTdsApprovalAdminUser('');
          setTdsApprovalError('');
          setPendingTdsApproval({ kind: 'overwriteSavedTds', doc: candidateLibraryDoc });
          return;
        }
        console.error('Failed to save the previous TDS before creating a new record:', error);
        alert(error instanceof Error ? error.message : 'The current TDS could not be safely saved.');
        return;
      }
    }

    const newDoc = createDefaultTdsDocument('Formate 1');
    newDoc.themeColor = settings.themeColor;
    const defaultTitle = 'TDS - TECHNICAL DATA SHEET';
    const titleConflict = findGlobalTdsNameConflictSync(defaultTitle, newDoc.id, {
      savedDocuments,
      revisions: cachedRevisions,
      snapshots: getSystemSnapshots(),
    });
    newDoc.title = titleConflict
      ? generateUniqueTdsCopyTitle(defaultTitle, {
          savedDocuments,
          revisions: cachedRevisions,
          snapshots: getSystemSnapshots(),
        })
      : defaultTitle;
    newDoc.images = [];
    newDoc.artworkUrl = null;
    newDoc.artworkName = '';
    newDoc.customer = '';
    newDoc.articleCode = '';
    newDoc.season = '';
    newDoc.notes = '';

    const newSheets = [newDoc];
    setWorkbookSheets(newSheets);
    saveTdsWorkbook(newSheets);
    setActiveSheetIndex(0);
    setActiveTab('tds');
    setSaveBannerMessage(
      savedPrevious
        ? 'Saved previous TDS to Library and opened a blank TDS form.'
        : 'Opened a blank TDS form.'
    );
    setTimeout(() => setSaveBannerMessage(null), 4000);
  };

  const handlePrintTds = async (docToPrint?: TdsDocument) => {
    if (!hasModulePermission('tds', 'print')) {
      alert('Permission Denied: You do not have print permission for TDS Studio.');
      return;
    }
    const targetDoc = docToPrint || currentDocument;
    const fileName = `${(targetDoc.title || 'Technical_Data_Sheet').replace(/[^a-zA-Z0-9_-]/g, '_')}_${targetDoc.sheetName || 'TDS'}.pdf`;
    try {
      const mode = await triggerPrint(fileName, 'tds-document-canvas');
      if (mode === 'pdf_fallback') {
        setSaveBannerMessage('Preview iframe blocked the native print dialog; downloaded a print-ready PDF instead.');
        setTimeout(() => setSaveBannerMessage(null), 5000);
      }
    } catch (error) {
      console.error('Failed to print TDS document:', error);
      alert('Failed to open Print dialog. Please try exporting as PDF.');
    }
  };

  const handleExportPdf = async () => {
    if (!hasModulePermission('tds', 'export')) {
      alert('Permission Denied: You do not have export permission for TDS Studio.');
      return;
    }
    if (workbookSheets.length > 1) {
      await handleExportAllSheetsPdf();
      return;
    }
    setIsExportingPdf(true);
    try {
      const fileName = `${currentDocument.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_${currentDocument.sheetName || 'TDS'}.pdf`;
      await exportElementToPdf('tds-document-canvas', fileName);
    } catch (err) {
      alert('Failed to generate PDF. You can also use the Print button to save as PDF directly.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportAllSheetsPdf = async () => {
    if (!hasModulePermission('tds', 'export')) {
      alert('Permission Denied: You do not have export permission for TDS Studio.');
      return;
    }
    const prevSheetIndex = activeSheetIndex;
    setIsExportingPdf(true);
    try {
      const baseTitle = (workbookSheets[0]?.title || currentDocument.title || 'Technical_Data_Sheet').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `${baseTitle}.pdf`;
      await exportAllSheetsToPdf(workbookSheets, setActiveSheetIndex, fileName);
    } catch (err) {
      console.error(err);
      alert('Failed to export combined TDS PDF.');
    } finally {
      setActiveSheetIndex(prevSheetIndex);
      setIsExportingPdf(false);
    }
  };

  const handleExportSheetPdf = async (id: string, name: string) => {
    if (!hasModulePermission('tds', 'export')) {
      alert('Permission Denied: You do not have export permission for TDS Studio.');
      return;
    }
    const index = workbookSheets.findIndex(s => s.id === id);
    if (index === -1) return;
    setIsExportingPdf(true);
    try {
      setActiveSheetIndex(index);
      await new Promise((resolve) => setTimeout(resolve, 300));
      const fileName = `${currentDocument.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_${name}.pdf`;
      await exportElementToPdf('tds-document-canvas', fileName);
    } catch (err) {
      console.error(err);
      alert(`Failed to export sheet "${name}" PDF.`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = () => {
    if (activeTab === 'materials') {
      if (!hasModulePermission('materials', 'export')) {
        alert('Permission Denied: You do not have export permission for Materials.');
        return;
      }
      const sheets = getImportedWorkbookSheets();
      exportMaterialsToExcel(materials, [], 'Material_Master_Export.xlsx', sheets);
    } else {
      if (!hasModulePermission('tds', 'export')) {
        alert('Permission Denied: You do not have export permission for TDS Studio.');
        return;
      }
      exportTdsToExcel(currentDocument, workbookSheets);
    }
  };

  const allowedModuleList: Array<'dashboard' | 'tds' | 'library' | 'materials' | 'bodyParts' | 'processes' | 'trash'> = [
    'dashboard', 'tds', 'library', 'materials', 'bodyParts', 'processes', 'trash'
  ];
  const effectiveTab: 'dashboard' | 'tds' | 'library' | 'materials' | 'bodyParts' | 'processes' | 'trash' | 'settings' =
    canAccessModule(activeTab)
      ? activeTab
      : (allowedModuleList.find((mod) => canAccessModule(mod)) || 'dashboard');

  return (
    <div className="min-h-screen bg-[#f8fafc] flex selection:bg-emerald-200 selection:text-emerald-950 font-sans antialiased">
      {/* AppSidebar (Left Navigation Sidebar) */}
      <AppSidebar
        activeTab={effectiveTab}
        onTabChange={setActiveTab}
        materialCount={materials.length}
        savedCount={savedDocuments.filter(d => !d.isDeleted).length}
        trashCount={savedDocuments.filter(d => d.isDeleted).length}
        onOpenSettings={() => {
          setSettingsInitialTab('users');
          setActiveTab('settings');
        }}
        bodyPartCount={bodyParts.length}
        processCount={processes.length}
      />

      {/* Right Column: Top Header + Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen bg-[#f8fafc]">
        {/* Top Header Bar */}
        <TopHeader
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          activeTab={effectiveTab}
          savedDocuments={savedDocuments}
          currentDocument={currentDocument}
          materials={materials}
          bodyParts={bodyParts}
          processes={processes}
          customers={customers}
          categories={categories}
          onOpenSettings={() => {
            setSettingsInitialTab('users');
            setActiveTab('settings');
          }}
          onAddUserClick={() => {
            setSettingsInitialTab('users');
            setActiveTab('settings');
          }}
        />

        {/* Active Broadcast Announcements */}
        {banners.filter(b => b.isActive && b.title !== 'R&D Production Protocol Active').map(b => (
          <div key={b.id} className="bg-amber-50 border-b border-amber-200 px-4 sm:px-8 py-2 flex items-center justify-between text-xs text-amber-900 font-medium">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              <span><strong>{b.title}:</strong> {b.message}</span>
            </div>
            <span className="text-[10px] font-bold text-amber-800 uppercase tracking-widest bg-amber-100/80 px-2 py-0.5 rounded border border-amber-300">
              Notice
            </span>
          </div>
        ))}

        {/* Save Notification Toast */}
        {saveBannerMessage && (
          <div className="fixed top-20 right-8 z-50 bg-neutral-900 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 border border-emerald-500/50 animate-in slide-in-from-top-2">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{saveBannerMessage}</span>
          </div>
        )}

        {/* Trash Bin Duplicate Name Non-Blocking Warning (1-3s) */}
        {trashWarningMessage && (
          <div className="fixed top-32 right-8 z-50 bg-amber-50 text-amber-950 px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold flex items-center gap-2 border border-amber-300 animate-in slide-in-from-top-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{trashWarningMessage}</span>
          </div>
        )}

        {/* Access Denied Banner */}
        {accessDeniedMessage && (
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-rose-950 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 border border-rose-500/60">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{accessDeniedMessage}</span>
          </div>
        )}

        {/* Main Content Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {userProfile.status === 'suspended' ? (
            <div className="max-w-xl mx-auto my-16 p-8 bg-white border border-rose-200 rounded-3xl shadow-lg text-center space-y-5 animate-in fade-in">
              <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto shadow-inner">
                <AlertCircle className="w-8 h-8" />
              </div>
              <div>
                <h2 className="text-xl font-black text-neutral-900 tracking-tight">Account Disabled / Suspended</h2>
                <p className="text-xs text-neutral-500 mt-2 max-w-md mx-auto">
                  Your access has been temporarily restricted by an Administrator. Please contact system operations for support.
                </p>
              </div>
              <div className="pt-4 border-t border-neutral-100 flex justify-center">
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                  }}
                  className="px-5 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold shadow-sm transition-colors cursor-pointer"
                >
                  Log Out / Change Account
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Back to Dashboard Button when visiting any module */}
              {effectiveTab !== 'dashboard' && effectiveTab !== 'settings' && (
            <div className="max-w-7xl mx-auto mb-5 flex items-center justify-between print:hidden">
              {canAccessModule('dashboard') ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-neutral-50 text-neutral-800 hover:text-neutral-950 border border-neutral-200 rounded-xl text-xs font-bold shadow-2xs hover:shadow-xs transition-all cursor-pointer group"
                  title="Back to Dashboard"
                >
                  <ArrowLeft className="w-4 h-4 text-neutral-500 group-hover:-translate-x-1 transition-transform" />
                  <span>Back to Dashboard</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <span className="text-xs text-neutral-400 font-medium">Module:</span>
                <span className="text-xs font-bold text-neutral-800 bg-white border border-neutral-200 px-3 py-1 rounded-lg shadow-2xs">
                  {effectiveTab === 'tds' ? 'TDS Studio' :
                   effectiveTab === 'materials' ? 'Materials Library' :
                   effectiveTab === 'library' ? 'TDS Library' :
                   effectiveTab === 'trash' ? 'Trash Bin' :
                   effectiveTab === 'bodyParts' ? 'Product Components' :
                   effectiveTab === 'processes' ? 'Processes Master' : effectiveTab}
                </span>
              </div>
            </div>
          )}

          {/* Dashboard View */}
          {effectiveTab === 'dashboard' && (
            <DashboardView
              currentDocument={currentDocument}
              savedDocuments={savedDocuments}
              workbookSheets={workbookSheets}
              materials={materials}
              bodyParts={bodyParts}
              processes={processes}
              onLoadDocument={handleLoadSavedDocument}
              onTabChange={setActiveTab}
              onOpenSettings={() => {
                setSettingsInitialTab('users');
                setActiveTab('settings');
              }}
              onOpenAuditLog={() => {
                setSettingsInitialTab('audit');
                setActiveTab('settings');
              }}
              onOpenSavedModal={() => setIsSavedModalOpen(true)}
              onAddSheet={handleAddSheet}
            />
          )}

          {/* TDS Studio Editor View */}
          {effectiveTab === 'tds' && (
            <div className="w-full flex flex-col items-center">
              {/* TDS Toolbar with Quick Actions */}
              <div className="w-full max-w-5xl bg-white border border-neutral-200 rounded-2xl p-3 mb-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs print:hidden">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-black text-neutral-800 tracking-wide uppercase px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-lg border border-emerald-200">
                    {currentDocument.title || 'Technical Data Sheet'}
                  </span>
                  <span className="text-xs text-neutral-400 font-medium">
                    Sheet: <strong className="text-neutral-700">{currentDocument.sheetName || 'Formate 1'}</strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {hasModulePermission('tds', 'create') && (
                    <button
                      type="button"
                      onClick={handleNewTds}
                      className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      title="Open a blank TDS form to create a new Technical Data Sheet from scratch"
                    >
                      <FilePlus className="w-3.5 h-3.5" />
                      <span>New TDS</span>
                    </button>
                  )}

                  {(hasModulePermission('tds', 'create') || hasModulePermission('library', 'create')) && (
                    <button
                      type="button"
                      onClick={() => {
                        getSavedDocumentHistory().then(setCachedRevisions).catch(() => {});
                        setIsAiExcelModalOpen(true);
                      }}
                      className="px-3 py-1.5 bg-violet-700 hover:bg-violet-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      title="Upload Multi-Sheet Excel (.xlsx) with AI Mapping & Approval Queue"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-violet-200" />
                      <span>AI Excel Import</span>
                    </button>
                  )}

                  {(hasModulePermission('tds', 'edit') || hasModulePermission('library', 'create') || hasModulePermission('library', 'edit')) && (
                    <button
                      type="button"
                      onClick={handleSaveToLibrary}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      title="Save workbook to TDS Library"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save to Library</span>
                    </button>
                  )}

                  {hasModulePermission('tds', 'export') && (
                    <>
                      <button
                        type="button"
                        onClick={handleExportExcel}
                        className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                        title="Generate and Export Complete TDS in Proper Excel Format"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Generate TDS (Excel)</span>
                      </button>

                      <button
                        type="button"
                        disabled={isExportingPdf}
                        onClick={handleExportPdf}
                        className="px-3 py-1.5 bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                        title="Export Current Sheet as PDF"
                      >
                        <FileText className="w-3.5 h-3.5 text-rose-500" />
                        <span>{isExportingPdf ? 'Exporting...' : 'PDF'}</span>
                      </button>

                      {workbookSheets.length > 1 && (
                        <button
                          type="button"
                          disabled={isExportingPdf}
                          onClick={handleExportAllSheetsPdf}
                          className="px-3 py-1.5 bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                          title="Export All Sheets in Single PDF"
                        >
                          <Files className="w-3.5 h-3.5 text-rose-600" />
                          <span>All Sheets PDF</span>
                        </button>
                      )}
                    </>
                  )}

                  {hasModulePermission('tds', 'print') && (
                    <button
                      type="button"
                      onClick={() => handlePrintTds()}
                      className="px-2.5 py-1.5 bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                      title="Print TDS Document"
                    >
                      <Printer className="w-3.5 h-3.5 text-neutral-600" />
                      <span>Print</span>
                    </button>
                  )}

                  {canAccessModule('materials') && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('materials')}
                      className="px-2.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-sky-500" />
                      <span>Materials ({materials.length})</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Multi-Sheet TDS Workbook Tabs & Zoom Bar */}
              <div className="w-full max-w-5xl flex flex-wrap items-center justify-between gap-2 mb-3 print:hidden">
                <div className="flex-1 min-w-[280px]">
                  <TdsSheetTabs
                    sheets={workbookSheets}
                    activeSheetIndex={activeSheetIndex}
                    onSelectSheet={handleSelectSheet}
                    onAddSheet={handleAddSheet}
                    onDuplicateSheet={handleDuplicateSheet}
                    onDeleteSheet={handleDeleteSheet}
                    onRenameSheet={handleRenameSheet}
                    onMoveSheet={handleMoveSheet}
                    onExportSheetPdf={handleExportSheetPdf}
                    canCreate={hasModulePermission('tds', 'create')}
                    canEdit={hasModulePermission('tds', 'edit')}
                    canDelete={hasModulePermission('tds', 'delete')}
                    canExport={hasModulePermission('tds', 'export')}
                  />
                </div>
                <div className="py-1">
                  <TdsZoomBar
                    zoom={zoom}
                    onZoomChange={setZoom}
                    onResetZoom={() => setZoom(1.0)}
                  />
                </div>
              </div>

              {/* TDS Paper Canvas with Responsive Zoom Scaling */}
              <div
                className="w-full flex justify-center transition-transform duration-150 ease-out origin-top tds-print-wrapper"
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top center',
                  marginBottom: zoom < 1 ? `-${Math.round((1 - zoom) * 850)}px` : `${Math.round((zoom - 1) * 850)}px`,
                }}
              >
                <TdsSheet
                  document={currentDocument}
                  materials={materials}
                  bodyParts={bodyParts}
                  processes={processes}
                  onChange={handleUpdateDocument}
                  canCreateSection={hasModulePermission('tds', 'create')}
                  canEdit={hasModulePermission('tds', 'edit')}
                  canDeleteSection={hasModulePermission('tds', 'delete')}
                  canCreateImage={hasModulePermission('tds', 'edit')}
                  canEditImage={hasModulePermission('tds', 'edit')}
                  canDeleteImage={hasModulePermission('tds', 'delete')}
                />
              </div>
            </div>
          )}

          {/* TDS Library and Trash Views */}
          {(effectiveTab === 'library' || effectiveTab === 'trash') && (
            <TdsLibraryView
              currentDocument={currentDocument}
              savedDocuments={savedDocuments}
              initialShowTrash={effectiveTab === 'trash'}
              onLoadDocument={handleLoadSavedDocument}
              onSoftDelete={handleSoftDeleteSavedDoc}
              onRestore={handleRestoreSavedDoc}
              onPermanentDelete={handleDeleteSavedDoc}
              onRestoreRevision={handleRestoreSavedDocRevision}
              onDuplicateDocument={handleDuplicateDoc}
              onOpenAiExcelImport={() => {
                getSavedDocumentHistory().then(setCachedRevisions).catch(() => {});
                setIsAiExcelModalOpen(true);
              }}
              onPrintDocument={(doc) => {
                handleLoadSavedDocument(doc);
                setActiveTab('tds');
                setTimeout(() => {
                  void handlePrintTds(doc);
                }, 350);
              }}
              materials={materials}
              bodyParts={bodyParts}
              processes={processes}
              customers={customers}
              categories={categories}
              banners={banners}
              settings={settings}
              appUsers={appUsers}
              onUpdateSavedDocuments={setSavedDocuments}
              onUpdateMaterials={handleUpdateMaterials}
              onUpdateBodyParts={handleUpdateBodyParts}
              onUpdateProcesses={handleUpdateProcesses}
              onUpdateCustomers={handleUpdateCustomers}
              onUpdateCategories={handleUpdateCategories}
              onUpdateBanners={handleUpdateBanners}
              onUpdateSettings={handleUpdateSettings}
              onUpdateAppUsers={handleUpdateAppUsers}
            />
          )}



          {/* Material Master View */}
          {effectiveTab === 'materials' && (
            <MaterialMaster
              materials={materials}
              onUpdateMaterials={handleUpdateMaterials}
            />
          )}

          {/* Body Parts Master View */}
          {effectiveTab === 'bodyParts' && (
            <div className="space-y-4">
              <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4">
                <div className="flex bg-neutral-100 p-1 rounded-xl w-fit border border-neutral-200">
                  <button
                    type="button"
                    onClick={() => setActiveTab('bodyParts')}
                    className="px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 bg-white text-emerald-950 shadow-xs"
                  >
                    <Puzzle className="w-4 h-4 text-emerald-700" />
                    <span>Product Components ({bodyParts.length})</span>
                  </button>
                  {canAccessModule('processes') && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('processes')}
                      className="px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 text-neutral-500 hover:text-neutral-800"
                    >
                      <Settings className="w-4 h-4 text-neutral-500" />
                      <span>Processes ({processes.length})</span>
                    </button>
                  )}
                </div>
              </div>
              <BodyPartsMaster
                bodyParts={bodyParts}
                onUpdateBodyParts={handleUpdateBodyParts}
              />
            </div>
          )}

          {/* Processes Master View */}
          {effectiveTab === 'processes' && (
            <div className="space-y-4">
              <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4">
                <div className="flex bg-neutral-100 p-1 rounded-xl w-fit border border-neutral-200">
                  {canAccessModule('bodyParts') && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('bodyParts')}
                      className="px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 text-neutral-500 hover:text-neutral-800"
                    >
                      <Puzzle className="w-4 h-4 text-neutral-500" />
                      <span>Product Components ({bodyParts.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('processes')}
                    className="px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 bg-white text-emerald-950 shadow-xs"
                  >
                    <Settings className="w-4 h-4 text-emerald-700" />
                    <span>Processes ({processes.length})</span>
                  </button>
                </div>
              </div>
              <ProcessesMaster
                processes={processes}
                onUpdateProcesses={handleUpdateProcesses}
              />
            </div>
          )}

          {/* Enterprise Settings & Access Control View */}
          {effectiveTab === 'settings' && isAdmin && (
            <SettingsAccessControlView
              initialTab={settingsInitialTab}
              appUsers={appUsers}
              securityPolicy={securityPolicy}
              settings={settings}
              banners={banners}
              auditLogs={auditLogs}
              savedDocuments={savedDocuments}
              materials={materials}
              bodyParts={bodyParts}
              processes={processes}
              customers={customers}
              categories={categories}
              onUpdateAppUsers={handleUpdateAppUsers}
              onUpdateSecurityPolicy={handleUpdateSecurityPolicy}
              onUpdateSettings={handleUpdateSettings}
              onUpdateBanners={handleUpdateBanners}
              onUpdateSavedDocuments={setSavedDocuments}
              onUpdateMaterials={handleUpdateMaterials}
              onUpdateBodyParts={handleUpdateBodyParts}
              onUpdateProcesses={handleUpdateProcesses}
              onUpdateCustomers={handleUpdateCustomers}
              onUpdateCategories={handleUpdateCategories}
              onAddAuditLog={handleAddAuditLog}
              onReplaceAuditLogs={handleReplaceAuditLogs}
              onReturnToDashboard={() => setActiveTab('dashboard')}
            />
          )}

          </>
          )}
        </main>
      </div>

      {/* Saved Documents Modal */}
      {isSavedModalOpen && (
        <SavedDocumentsModal
          currentDocument={currentDocument}
          savedDocuments={savedDocuments}
          onLoadDocument={handleLoadSavedDocument}
          onSaveCurrent={handleSaveToLibrary}
          onSoftDelete={handleSoftDeleteSavedDoc}
          onRestore={handleRestoreSavedDoc}
          onPermanentDelete={handleDeleteSavedDoc}
          onDuplicateDocument={handleDuplicateDoc}
          onClose={() => setIsSavedModalOpen(false)}
        />
      )}

      {/* AI Multi-Sheet Excel Importer & Review Modal */}
      {isAiExcelModalOpen && (
        <AiTdsExcelImportModal
          isOpen={isAiExcelModalOpen}
          onClose={() => setIsAiExcelModalOpen(false)}
          savedDocuments={savedDocuments}
          revisions={cachedRevisions}
          snapshots={getSystemSnapshots()}
          themeColor={settings.themeColor}
          onApproveAndSave={handleApproveAiExcelImport}
        />
      )}

      {/* Administrator Data Protection Approval Modal (Permanent Delete / Saved TDS Overwrite) */}
      {pendingTdsApproval && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !tdsApproving) setPendingTdsApproval(null);
          }}
        >
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                {pendingTdsApproval.kind === 'permanentDelete' ? (
                  <Lock className="w-4 h-4 text-rose-400" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                )}
                <h3 className="text-sm font-bold">
                  {pendingTdsApproval.kind === 'permanentDelete'
                    ? 'Administrator Approval Required — Permanent Delete'
                    : 'Administrator Approval Required — Update Saved TDS'}
                </h3>
              </div>
              <button
                type="button"
                disabled={tdsApproving}
                onClick={() => setPendingTdsApproval(null)}
                className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmTdsAdminApproval} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                {pendingTdsApproval.kind === 'permanentDelete'
                  ? `Enter Administrator password to permanently remove "${pendingTdsApproval.title}" from Trash. A pre-delete safety checkpoint and version archive will still be preserved.`
                  : `"${pendingTdsApproval.doc.title}" is protected by the TDS Library Data Protection Policy. Enter Administrator credentials to approve updating the master Library record (prior version is archived automatically), or save your edits as a new unique copy.`}
              </p>

              {tdsApprovalError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                  {tdsApprovalError}
                </div>
              )}

              {pendingTdsApproval.kind === 'overwriteSavedTds' && !isAdmin && (
                <label className="block text-xs font-semibold text-slate-700">
                  Administrator Username or Email (Optional)
                  <input
                    type="text"
                    value={tdsApprovalAdminUser}
                    onChange={(e) => setTdsApprovalAdminUser(e.target.value)}
                    placeholder="e.g. SpogenTDS"
                    className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </label>
              )}

              <label className="block text-xs font-semibold text-slate-700">
                Administrator Password
                <input
                  type="password"
                  required
                  autoFocus
                  value={tdsApprovalPassword}
                  onChange={(e) => setTdsApprovalPassword(e.target.value)}
                  placeholder="Enter Admin password to authorize"
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={tdsApproving}
                  onClick={() => setPendingTdsApproval(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                {pendingTdsApproval.kind === 'overwriteSavedTds' && (
                  <button
                    type="button"
                    disabled={tdsApproving}
                    onClick={handleSaveProtectedOverwriteAsNewCopy}
                    className="px-3.5 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                  >
                    Save as New Copy Instead
                  </button>
                )}
                <button
                  type="submit"
                  disabled={tdsApproving}
                  className={`px-4 py-2 text-xs font-bold text-white rounded-lg cursor-pointer disabled:opacity-50 ${
                    pendingTdsApproval.kind === 'permanentDelete'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {tdsApproving
                    ? 'Verifying...'
                    : pendingTdsApproval.kind === 'permanentDelete'
                      ? 'Approve Permanent Delete'
                      : 'Approve & Update Library'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
