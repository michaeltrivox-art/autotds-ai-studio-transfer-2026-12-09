export interface TdsMetadataField {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  sourceExact?: boolean;
  type?: 'text' | 'date' | 'number';
}

export interface TdsColumn {
  id: string;
  key: string;
  title: string;
  width?: string;
  sourceWidth?: number;
  sourceStyle?: Record<string, any>;
  type?: 'text' | 'autocomplete_material' | 'autocomplete_part' | 'number' | 'process';
}

export interface TdsRow {
  id: string;
  isGroupHeader?: boolean;
  groupTitle?: string;
  srNo?: string | number;
  highlight?: 'orange' | 'yellow' | 'none' | string;
  sourceRowIndex?: number;
  sourceHeight?: number;
  sourceSpacerBeforeHeight?: number;
  sourceCellStyles?: Record<string, Record<string, any>>;
  [key: string]: any;
}

export interface TdsSection {
  id: string;
  title: string;
  columns: TdsColumn[];
  rows: TdsRow[];
  sourceCellMapping?: 'exact-excel';
  isCustom?: boolean;
  sectionType?: string;
  sourceHeaderHeight?: number;
  sourceBannerHeight?: number;
  sourceBannerStyle?: Record<string, any>;
  sourceSpacerHeight?: number;
}

export interface TdsImage {
  id: string;
  url: string;
  name?: string;
  height: number;
  sourcePosition?: {
    topLeft: { row: number; column: number; rowOffset: number; columnOffset: number };
    bottomRight?: { row: number; column: number; rowOffset: number; columnOffset: number };
    extent?: { width: number; height: number };
  };
}

export interface TdsDocument {
  id: string;
  sheetName?: string;
  workbookSheets?: TdsDocument[];
  isDeleted?: boolean;
  title: string;
  articleCode?: string;
  customer?: string;
  season?: string;
  status?: string;
  updatedAt?: string;
  lastModified: string;
  createdAt: string;
  metadata: TdsMetadataField[];
  artworkUrl: string | null; // Legacy single image
  artworkName?: string;
  artworkWidth?: number;
  artworkHeight?: number;
  images?: TdsImage[]; // New multiple images support
  sections: TdsSection[];
  instructions: string[];
  themeColor: string;
  notes?: string;
  settings?: any;
  auditLog?: { timestamp: string; action: string; details?: string }[];
  [key: string]: any;
}

export interface TdsDocumentRevision {
  id: string;
  documentId: string;
  timestamp: string;
  action: string;
  document: TdsDocument;
}

export interface MaterialColumn {
  id: string;
  key: string;
  title: string;
  width?: string;
  type?: 'text' | 'number' | 'status' | 'dropdown';
}

export interface MaterialItem {
  id: string;
  code: string;
  name: string;
  description: string;
  category: string;
  color?: string;
  unit?: string;
  stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock';
  stockQuantity?: number;
  supplier?: string;
  price?: string;
  specs?: string;
  subtitle?: string;
  status?: string;
  remarks?: string;
  srNo?: string | number;
  highlight?: string;
  sheetName?: string;
  isDeleted?: boolean;
  customFields?: Record<string, string>;
  [key: string]: any;
}

export interface BodyPartItem {
  id: string;
  name: string;
  category?: string;
}

export interface ProcessItem {
  id: string;
  name: string;
  category?: string;
}

export interface ParsedSheetData {
  sheetName: string;
  rowCount: number;
  columns: string[];
  materials: MaterialItem[];
  rawRows?: Record<string, any>[];
  sourceRows?: any[][];
  sourceColumnCount?: number;
  preHeaderRows?: any[][];
}

export interface AppSettings {
  themeColor: string;
  defaultCustomerName: string;
  companyName: string;
  factoryLocation?: string;
  division?: string;
  department?: string;
  contactEmail?: string;
  contactPhone?: string;
  showGridLines: boolean;
  enableSoundEffects: boolean;
  autoSaveInterval: number;
  defaultArticlePrefix?: string;
  defaultRevision?: string;
  unitSystem?: 'Metric' | 'Imperial';
  currency?: string;
  defaultSampleType?: string;
  dateFormat?: string;
  enforceRndReview?: boolean;
  maintenanceMode?: boolean;
  allowSelfRegistration?: boolean;
  customMetaFieldLabels?: Record<string, string>;
}

export type UserRole = string;

export type AppModuleId =
  | 'dashboard'
  | 'tds'
  | 'library'
  | 'materials'
  | 'bodyParts'
  | 'processes'
  | 'trash'
  | 'settings';

export type CrudAction = 'view' | 'create' | 'edit' | 'delete' | 'export' | 'print' | 'approve';

export interface ModuleCrudPermission {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  export: boolean;
  print: boolean;
  approve: boolean;
}

export type ModulePermissionMatrix = Record<AppModuleId, ModuleCrudPermission>;

export interface CustomRoleDefinition {
  id: string;
  name: string;
  label: string;
  description: string;
  isSystem?: boolean;
  modulePermissions: ModulePermissionMatrix;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserPermissions {
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean; // soft delete to trash
  canRestore: boolean; // restore from trash
  canPermanentDelete: boolean; // permanent delete (admin only)
}

export interface AppUser {
  id: string;
  email: string;
  username?: string;
  displayName: string;
  role: UserRole;
  assignedModules: string[];
  modulePermissions?: Partial<ModulePermissionMatrix>;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt?: string;
  lastLogin?: string;
  lastPasswordChange?: string;
  mustChangePassword?: boolean;
  password?: string;
  pin?: string;
  permissions?: UserPermissions;
}

export interface SystemSnapshot {
  id: string;
  timestamp: string;
  createdAt: string;
  createdBy: string;
  name: string;
  description?: string;
  isLocked?: boolean;
  checksum?: string;
  modifiedAt?: string;
  modifiedBy?: string;
  lastRestoredAt?: string;
  lastRestoredBy?: string;
  counts: {
    savedDocuments: number;
    materials: number;
    bodyParts: number;
    processes: number;
    customers: number;
    users: number;
  };
  data: {
    savedDocuments: TdsDocument[];
    materials: MaterialItem[];
    bodyParts: BodyPartItem[];
    processes: ProcessItem[];
    customers: CustomerItem[];
    categories: CategoryItem[];
    banners: BannerNotice[];
    settings: AppSettings;
    appUsers?: AppUser[];
  };
}

export interface SecurityPolicy {
  sessionTimeoutMinutes: number;
  requirePinForPermanentDelete: boolean;
  adminSecurityPin: string;
  allowSelfRegistration: boolean;
  maintenanceMode: boolean;
  enforceRndApproval: boolean;
  minPasswordLength?: number;
  requireUppercase?: boolean;
  requireLowercase?: boolean;
  requireNumber?: boolean;
  requireSpecialChar?: boolean;
  maxLoginAttempts?: number;
  requireAdminApprovalForBackup?: boolean;
}

export interface CategoryItem {
  id: string;
  name: string;
  description?: string;
  color: string;
  createdAt?: string;
  isDeleted?: boolean;
}

export interface BannerNotice {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'alert';
  isActive: boolean;
  createdAt: string;
  expiresAt?: string;
  authorEmail?: string;
}

export interface CustomerItem {
  id: string;
  name: string;
  code: string;
  contactPerson: string;
  email: string;
  phone?: string;
  country: string;
  defaultSeason: string;
  notes?: string;
  createdAt?: string;
  isDeleted?: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userEmail: string;
  userRole: string;
  module: 'TDS' | 'Material' | 'BodyPart' | 'Process' | 'User' | 'Security' | 'Customer' | 'Category' | 'Settings' | 'Backup' | 'System' | 'Auth' | 'Permissions';
  action: string;
  details: string;
  severity?: 'info' | 'warning' | 'danger';
}



