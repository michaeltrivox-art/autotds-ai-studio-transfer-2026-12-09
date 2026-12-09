import {
  AppModuleId,
  AppUser,
  CrudAction,
  CustomRoleDefinition,
  ModuleCrudPermission,
  ModulePermissionMatrix,
  SecurityPolicy,
  UserPermissions,
  UserRole,
} from '../../types';

export interface SystemModuleDefinition {
  id: AppModuleId;
  label: string;
  description: string;
  adminOnlyWrite?: boolean;
}

export const SYSTEM_MODULES: SystemModuleDefinition[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'Workspace overview and quick module access cards.',
  },
  {
    id: 'tds',
    label: 'TDS Studio',
    description: 'Technical Data Sheet editor, multi-sheet workbooks, and exports.',
  },
  {
    id: 'library',
    label: 'TDS Library',
    description: 'Saved TDS records, revisions, duplication, and version history.',
  },
  {
    id: 'materials',
    label: 'Materials Library',
    description: 'Raw material catalog, Excel workbook sync, and specifications.',
  },
  {
    id: 'bodyParts',
    label: 'Product Components',
    description: 'Standardized garment and footwear product components.',
  },
  {
    id: 'processes',
    label: 'Processes',
    description: 'Manufacturing, printing, stitching, and finishing operations.',
  },
  {
    id: 'trash',
    label: 'Trash Bin',
    description: 'Soft-deleted records recovery and permanent deletion queue.',
  },
  {
    id: 'settings',
    label: 'Settings & Access Control',
    description: 'Users, roles, permissions, security policies, protected backups, and audit logs.',
    adminOnlyWrite: true,
  },
];

export interface RoleMeta {
  role: 'admin' | 'manager' | 'user';
  label: string;
  summary: string;
  capabilities: string[];
  restrictions: string[];
}

export const CORE_ROLES: RoleMeta[] = [
  {
    role: 'admin',
    label: 'Admin',
    summary: 'Full authority over users, roles, per-module CRUD permissions, passwords, backups, and system settings.',
    capabilities: [
      'Create, edit, suspend, and delete user accounts',
      'Assign roles and configure module CRUD permission matrix',
      'Reset passwords and enforce security policies',
      'Approve backup restore, modification, and deletion',
      'Permanent deletion and full audit log visibility',
    ],
    restrictions: [],
  },
  {
    role: 'manager',
    label: 'Manager',
    summary: 'Operational lead with broad create/edit/soft-delete access across production modules as assigned by Admin.',
    capabilities: [
      'View, create, and edit TDS, Library, Materials, Product Components, Processes, and Artwork',
      'Soft-delete records to Trash and restore active library records if granted',
      'Create read-only instant snapshots if permitted',
    ],
    restrictions: [
      'Cannot create, edit, or delete users, roles, or permissions',
      'Cannot reset passwords or alter system security settings',
      'Cannot delete, modify, or restore protected backups',
    ],
  },
  {
    role: 'user',
    label: 'User',
    summary: 'Standard team member restricted strictly to modules and CRUD actions enabled by Administrator.',
    capabilities: [
      'Access assigned operational modules',
      'Create or edit records only where explicitly permitted',
    ],
    restrictions: [
      'Cannot manage users, roles, permissions, or system settings',
      'Cannot permanently delete records or manage backups',
    ],
  },
];

export function normalizeRoleLabel(role: UserRole | string | undefined): string {
  if (!role || typeof role !== 'string') return 'user';
  if (role === 'admin') return 'admin';
  if (role === 'manager' || role === 'rnd') return 'manager';
  if (role === 'user' || role === 'viewer') return 'user';
  return role;
}

export function getRoleDisplayName(
  role: UserRole | string | undefined,
  roles?: CustomRoleDefinition[],
): string {
  if (!role) return 'User';
  const found = roles?.find((r) => r.id.toLowerCase() === role.toLowerCase());
  if (found) return found.label || found.name;
  if (role === 'admin') return 'Admin';
  if (role === 'manager') return 'Manager';
  if (role === 'rnd') return 'Manager (R&D)';
  if (role === 'viewer') return 'User (Viewer)';
  if (role === 'user') return 'User';
  return role
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function getDefaultModulePermissionsForRole(
  role: UserRole,
  roles?: CustomRoleDefinition[],
): ModulePermissionMatrix {
  if (role === 'admin') {
    return {
      dashboard: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      tds: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      library: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      materials: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      bodyParts: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      processes: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      trash: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      settings: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
    };
  }

  const matchedCustom = roles?.find((r) => r.id === role);
  if (matchedCustom?.modulePermissions) {
    return resolveModulePermissions({
      role: 'user',
      modulePermissions: matchedCustom.modulePermissions,
    });
  }

  if (role === 'manager' || role === 'rnd') {
    return {
      dashboard: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
      tds: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      library: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      materials: { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      bodyParts: { view: true, create: true, edit: true, delete: false, export: true, print: true, approve: true },
      processes: { view: true, create: true, edit: true, delete: false, export: true, print: true, approve: true },
      trash: { view: true, create: false, edit: true, delete: false, export: false, print: false, approve: true },
      settings: { view: false, create: false, edit: false, delete: false, export: false, print: false, approve: false },
    };
  }

  if (role === 'viewer') {
    return {
      dashboard: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
      tds: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
      library: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
      materials: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
      bodyParts: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
      processes: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
      trash: { view: false, create: false, edit: false, delete: false, export: false, print: false, approve: false },
      settings: { view: false, create: false, edit: false, delete: false, export: false, print: false, approve: false },
    };
  }

  return {
    dashboard: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
    tds: { view: true, create: true, edit: true, delete: false, export: true, print: true, approve: false },
    library: { view: true, create: false, edit: false, delete: false, export: true, print: false, approve: false },
    materials: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
    bodyParts: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
    processes: { view: true, create: false, edit: false, delete: false, export: false, print: false, approve: false },
    trash: { view: false, create: false, edit: false, delete: false, export: false, print: false, approve: false },
    settings: { view: false, create: false, edit: false, delete: false, export: false, print: false, approve: false },
  };
}

export function resolveModulePermissions(
  user: (Pick<AppUser, 'role'> & Partial<Pick<AppUser, 'assignedModules' | 'modulePermissions' | 'permissions'>>) | null | undefined,
  roles?: CustomRoleDefinition[],
): ModulePermissionMatrix {
  if (!user) {
    return getDefaultModulePermissionsForRole('viewer');
  }

  if (user.role === 'admin') {
    return getDefaultModulePermissionsForRole('admin');
  }

  const defaults = getDefaultModulePermissionsForRole(user.role, roles);
  const assignedSet = new Set(user.assignedModules || []);
  const result = {} as ModulePermissionMatrix;

  for (const mod of SYSTEM_MODULES) {
    const explicit = user.modulePermissions?.[mod.id] as Partial<ModuleCrudPermission> | undefined;
    if (explicit) {
      if (mod.id === 'settings') {
        result[mod.id] = {
          view: false,
          create: false,
          edit: false,
          delete: false,
          export: false,
          print: false,
          approve: false,
        };
      } else {
        const view = Boolean(explicit.view);
        result[mod.id] = {
          view,
          create: view && Boolean(explicit.create),
          edit: view && Boolean(explicit.edit),
          delete: view && Boolean(explicit.delete),
          export: view && (explicit.export !== undefined ? Boolean(explicit.export) : defaults[mod.id].export),
          print: view && (explicit.print !== undefined ? Boolean(explicit.print) : defaults[mod.id].print),
          approve: view && (explicit.approve !== undefined ? Boolean(explicit.approve) : defaults[mod.id].approve),
        };
      }
    } else if (mod.id === 'settings') {
      result[mod.id] = { view: false, create: false, edit: false, delete: false, export: false, print: false, approve: false };
    } else if (user.assignedModules && user.assignedModules.length > 0) {
      const hasView = assignedSet.has(mod.id);
      result[mod.id] = {
        view: hasView,
        create: hasView && (user.permissions?.canAdd ?? defaults[mod.id].create),
        edit: hasView && (user.permissions?.canEdit ?? defaults[mod.id].edit),
        delete: hasView && (user.permissions?.canDelete ?? defaults[mod.id].delete),
        export: hasView && defaults[mod.id].export,
        print: hasView && defaults[mod.id].print,
        approve: hasView && defaults[mod.id].approve,
      };
    } else {
      result[mod.id] = { ...defaults[mod.id] };
    }
  }

  return result;
}

export function deriveAssignedModules(matrix: ModulePermissionMatrix, role: UserRole): string[] {
  if (role === 'admin') {
    return SYSTEM_MODULES.map((m) => m.id);
  }
  return SYSTEM_MODULES.filter((m) => m.id !== 'settings' && matrix[m.id]?.view).map((m) => m.id);
}

export function deriveLegacyPermissions(matrix: ModulePermissionMatrix, role: UserRole): UserPermissions {
  if (role === 'admin') {
    return {
      canAdd: true,
      canEdit: true,
      canDelete: true,
      canRestore: true,
      canPermanentDelete: true,
    };
  }
  const operationalModules = SYSTEM_MODULES.filter((m) => m.id !== 'dashboard' && m.id !== 'settings');
  return {
    canAdd: operationalModules.some((m) => matrix[m.id]?.create),
    canEdit: operationalModules.some((m) => matrix[m.id]?.edit),
    canDelete: operationalModules.some((m) => matrix[m.id]?.delete),
    canRestore: Boolean(matrix.trash?.edit || matrix.library?.edit),
    canPermanentDelete: false,
  };
}

export function toggleMatrixAction(
  matrix: ModulePermissionMatrix,
  moduleId: AppModuleId,
  action: CrudAction,
  enabled: boolean,
  role: UserRole,
): ModulePermissionMatrix {
  if (role === 'admin') {
    return getDefaultModulePermissionsForRole('admin');
  }
  if (moduleId === 'settings') {
    return {
      ...matrix,
      settings: { view: false, create: false, edit: false, delete: false, export: false, print: false, approve: false },
    };
  }
  const current: ModuleCrudPermission = matrix[moduleId] || {
    view: false,
    create: false,
    edit: false,
    delete: false,
    export: false,
    print: false,
    approve: false,
  };

  let next: ModuleCrudPermission;
  if (action === 'view') {
    next = enabled
      ? { ...current, view: true }
      : { view: false, create: false, edit: false, delete: false, export: false, print: false, approve: false };
  } else {
    next = {
      ...current,
      [action]: enabled,
      view: enabled ? true : current.view,
    };
  }

  return {
    ...matrix,
    [moduleId]: next,
  };
}

export interface PasswordValidationResult {
  valid: boolean;
  score: number; // 0 to 5
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Enterprise Strong';
  checks: {
    id: string;
    label: string;
    passed: boolean;
    required: boolean;
  }[];
  errors: string[];
}

export function evaluatePasswordStrength(
  password: string,
  _policy?: Partial<SecurityPolicy>,
): PasswordValidationResult {
  const valid = typeof password === 'string' && password.length > 0;
  return {
    valid,
    score: valid ? 5 : 0,
    label: valid ? 'Strong' : 'Very Weak',
    checks: [],
    errors: valid ? [] : ['Password is required.'],
  };
}

export function generateStrongPassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%^&*-_+=';
  const all = upper + lower + digits + special;

  const pick = (pool: string) => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return pool[arr[0] % pool.length];
  };

  const chars = [pick(upper), pick(lower), pick(digits), pick(special)];
  while (chars.length < length) {
    chars.push(pick(all));
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}
