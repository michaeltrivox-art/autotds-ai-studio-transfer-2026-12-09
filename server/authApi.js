import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  flushPersistentWrites,
  hasPersistentRecord,
  hydratePersistentJsonFile,
  isFirestorePersistenceEnabled,
  persistentRecordForFile,
  queuePersistentJson,
} from './persistentStore.js';

const SESSION_COOKIE = 'autotds_session';
const SESSION_LIFETIME_SECONDS = 12 * 60 * 60;
const LOGIN_WINDOW_MS = 60 * 1000; // 1-minute window
const MAX_BODY_BYTES = 65536;
const loginAttempts = new Map();

const ALL_MODULES = [
  'dashboard',
  'tds',
  'library',
  'materials',
  'bodyParts',
  'processes',
  'trash',
  'settings',
];

const DEFAULT_SECURITY_POLICY = {
  sessionTimeoutMinutes: 60,
  requirePinForPermanentDelete: true,
  adminSecurityPin: '',
  allowSelfRegistration: false,
  maintenanceMode: false,
  enforceRndApproval: true,
  minPasswordLength: 0,
  requireUppercase: false,
  requireLowercase: false,
  requireNumber: false,
  requireSpecialChar: false,
  maxLoginAttempts: 5,
  requireAdminApprovalForBackup: true,
};

const getDefaultStoreDir = () => {
  if (process.env.AUTOTDS_DATA_DIR && process.env.AUTOTDS_DATA_DIR.trim()) {
    return path.resolve(process.cwd(), process.env.AUTOTDS_DATA_DIR.trim());
  }
  return path.join(
    process.env.LOCALAPPDATA || process.cwd(),
    ...(process.env.LOCALAPPDATA ? ['AutoTDS'] : ['.autotds-private-data']),
  );
};

const getCredentialPath = () => process.env.AUTOTDS_AUTH_FILE
  || path.join(getDefaultStoreDir(), 'login-credentials.json');

const getStoreDir = () => path.dirname(getCredentialPath());
const getExternalVaultDir = () => {
  if (process.env.AUTOTDS_EXTERNAL_VAULT_DIR && process.env.AUTOTDS_EXTERNAL_VAULT_DIR.trim()) {
    return path.resolve(process.cwd(), process.env.AUTOTDS_EXTERNAL_VAULT_DIR.trim());
  }
  if (process.env.LOCALAPPDATA) {
    return path.join(process.env.LOCALAPPDATA, 'AutoTDS-Vault');
  }
  const home = os.homedir();
  return home ? path.join(home, '.autotds-persistent-vault') : path.join('/tmp', '.autotds-persistent-vault');
};
const getRbacStorePath = () => path.join(getStoreDir(), 'rbac-store.json');
const getAuditLogPath = () => path.join(getStoreDir(), 'rbac-audit.json');

const hashPassword = (password, salt) => crypto.scryptSync(password, salt, 64).toString('hex');

const atomicWriteJson = (filePath, data) => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const temporaryPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const serialized = JSON.stringify(data, null, 2);
  fs.writeFileSync(temporaryPath, serialized, { mode: 0o600 });
  fs.renameSync(temporaryPath, filePath);
  const recordName = persistentRecordForFile(filePath);
  if (recordName) queuePersistentJson(recordName, serialized);
};

const writeCredentials = (credentials) => {
  atomicWriteJson(getCredentialPath(), credentials);
};

const getCredentials = () => {
  const filePath = getCredentialPath();
  if (!fs.existsSync(filePath)) {
    const salt = crypto.randomBytes(16).toString('hex');
    const credentials = {
      username: 'SpogenTDS',
      salt,
      passwordHash: hashPassword('1234', salt),
      version: 1,
      sessionSecret: crypto.randomBytes(32).toString('hex'),
    };
    writeCredentials(credentials);
  }
  const stored = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (
    typeof stored.username !== 'string'
    || typeof stored.salt !== 'string'
    || typeof stored.passwordHash !== 'string'
    || typeof stored.sessionSecret !== 'string'
    || !Number.isInteger(stored.version)
  ) {
    throw new Error('Login credentials file is invalid.');
  }
  return stored;
};

const ALL_ACTIONS = ['view', 'create', 'edit', 'delete', 'export', 'print', 'approve'];

const makeActionRecord = (values = {}) => ({
  view: Boolean(values.view),
  create: Boolean(values.create),
  edit: Boolean(values.edit),
  delete: Boolean(values.delete),
  export: Boolean(values.export),
  print: Boolean(values.print),
  approve: Boolean(values.approve),
});

const buildDefaultModulePermissions = (role, roles = []) => {
  if (role === 'admin') {
    return Object.fromEntries(
      ALL_MODULES.map((m) => [
        m,
        { view: true, create: true, edit: true, delete: true, export: true, print: true, approve: true },
      ]),
    );
  }
  const customRole = Array.isArray(roles)
    ? roles.find((r) => r && r.id === role && !r.isSystem)
    : null;
  if (customRole && customRole.modulePermissions) {
    return sanitizeModulePermissions('user', customRole.modulePermissions, []);
  }
  const systemRoleMatch = Array.isArray(roles)
    ? roles.find((r) => r && r.id === role && r.isSystem && r.id !== 'admin')
    : null;
  if (systemRoleMatch && systemRoleMatch.modulePermissions) {
    return sanitizeModulePermissions(role, systemRoleMatch.modulePermissions, []);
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
};

const sanitizeModulePermissions = (role, inputMatrix, roles = []) => {
  const defaults = buildDefaultModulePermissions(role, roles);
  if (role === 'admin') return defaults;
  const output = {};
  for (const mod of ALL_MODULES) {
    if (mod === 'settings') {
      output[mod] = makeActionRecord();
      continue;
    }
    const raw = inputMatrix && typeof inputMatrix === 'object' ? inputMatrix[mod] : null;
    if (raw && typeof raw === 'object') {
      const view = Boolean(raw.view);
      output[mod] = {
        view,
        create: view && Boolean(raw.create),
        edit: view && Boolean(raw.edit),
        delete: view && Boolean(raw.delete),
        export: view && (raw.export !== undefined ? Boolean(raw.export) : Boolean(defaults[mod]?.export)),
        print: view && (raw.print !== undefined ? Boolean(raw.print) : Boolean(defaults[mod]?.print)),
        approve: view && (raw.approve !== undefined ? Boolean(raw.approve) : Boolean(defaults[mod]?.approve)),
      };
    } else {
      output[mod] = { ...defaults[mod] };
    }
  }
  return output;
};

const buildDefaultRoles = () => {
  const now = new Date().toISOString();
  return [
    {
      id: 'admin',
      name: 'Admin',
      label: 'Admin',
      description: 'Full unrestricted control over all modules, users, roles, permissions, security policies, backups, and logs.',
      isSystem: true,
      modulePermissions: buildDefaultModulePermissions('admin', []),
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: now,
    },
    {
      id: 'manager',
      name: 'Manager',
      label: 'Manager',
      description: 'Operational lead with broad View, Create, Edit, Soft Delete, Export, Print, and Approval rights across production modules.',
      isSystem: true,
      modulePermissions: buildDefaultModulePermissions('manager', []),
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: now,
    },
    {
      id: 'user',
      name: 'User',
      label: 'User',
      description: 'Standard operator constrained strictly to modules and actions assigned by Administrator.',
      isSystem: true,
      modulePermissions: buildDefaultModulePermissions('user', []),
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: now,
    },
  ];
};

const deriveLegacyPermissions = (role, matrix) => {
  if (role === 'admin') {
    return {
      canAdd: true,
      canEdit: true,
      canDelete: true,
      canRestore: true,
      canPermanentDelete: true,
    };
  }
  const operational = ALL_MODULES.filter((m) => m !== 'dashboard' && m !== 'settings');
  return {
    canAdd: operational.some((m) => matrix[m]?.create),
    canEdit: operational.some((m) => matrix[m]?.edit),
    canDelete: operational.some((m) => matrix[m]?.delete),
    canRestore: Boolean(matrix.trash?.edit || matrix.library?.edit),
    canPermanentDelete: false,
  };
};

const deriveAssignedModules = (role, matrix) => {
  if (role === 'admin') return [...ALL_MODULES];
  return ALL_MODULES.filter((m) => m !== 'settings' && matrix[m]?.view);
};

const getRbacStore = (credentials) => {
  const storePath = getRbacStorePath();
  if (!fs.existsSync(storePath)) {
    const adminMatrix = buildDefaultModulePermissions('admin');
    const managerMatrix = buildDefaultModulePermissions('manager');
    const userMatrix = buildDefaultModulePermissions('user');
    const now = new Date().toISOString();

    const managerSalt = crypto.randomBytes(16).toString('hex');
    const userSalt = crypto.randomBytes(16).toString('hex');

    const initialStore = {
      users: [
        {
          id: 'user-admin-1',
          email: 'intern.spogen@gmail.com',
          username: credentials.username,
          displayName: 'Spogen Lead Admin',
          role: 'admin',
          status: 'active',
          assignedModules: deriveAssignedModules('admin', adminMatrix),
          modulePermissions: adminMatrix,
          permissions: deriveLegacyPermissions('admin', adminMatrix),
          salt: credentials.salt,
          passwordHash: credentials.passwordHash,
          tokenVersion: 1,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: now,
          lastLogin: now,
          lastPasswordChange: now,
          mustChangePassword: false,
        },
        {
          id: 'user-manager-1',
          email: 'manager@spogen.com',
          username: 'manager',
          displayName: 'R&D Operations Manager',
          role: 'manager',
          status: 'active',
          assignedModules: deriveAssignedModules('manager', managerMatrix),
          modulePermissions: managerMatrix,
          permissions: deriveLegacyPermissions('manager', managerMatrix),
          salt: managerSalt,
          passwordHash: hashPassword('manager123', managerSalt),
          tokenVersion: 1,
          createdAt: '2026-01-15T00:00:00.000Z',
          updatedAt: now,
          lastLogin: 'Never',
          lastPasswordChange: null,
          mustChangePassword: false,
        },
        {
          id: 'user-op-1',
          email: 'operator@spogen.com',
          username: 'operator',
          displayName: 'Production User',
          role: 'user',
          status: 'active',
          assignedModules: deriveAssignedModules('user', userMatrix),
          modulePermissions: userMatrix,
          permissions: deriveLegacyPermissions('user', userMatrix),
          salt: userSalt,
          passwordHash: hashPassword('operator123', userSalt),
          tokenVersion: 1,
          createdAt: '2026-02-01T00:00:00.000Z',
          updatedAt: now,
          lastLogin: 'Never',
          lastPasswordChange: null,
          mustChangePassword: false,
        },
      ],
      securityPolicy: { ...DEFAULT_SECURITY_POLICY },
      roles: buildDefaultRoles(),
    };
    atomicWriteJson(storePath, initialStore);
    return initialStore;
  }

  const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8'));
  const users = Array.isArray(parsed.users) ? parsed.users : [];
  const securityPolicy = { ...DEFAULT_SECURITY_POLICY, ...(parsed.securityPolicy || {}) };

  let rolesChanged = false;
  let roles = Array.isArray(parsed.roles) && parsed.roles.length > 0 ? parsed.roles : buildDefaultRoles();
  if (!Array.isArray(parsed.roles) || parsed.roles.length === 0) {
    rolesChanged = true;
  } else {
    const defaultRoles = buildDefaultRoles();
    for (const sysRole of defaultRoles) {
      if (!roles.some((r) => r && r.id === sysRole.id)) {
        roles.push(sysRole);
        rolesChanged = true;
      }
    }
    roles = roles.map((r) => ({
      ...r,
      modulePermissions: sanitizeModulePermissions(r.id === 'admin' ? 'admin' : r.id === 'manager' ? 'manager' : 'user', r.modulePermissions, []),
    }));
  }

  // Ensure primary admin remains synced if login-credentials changed externally
  const primaryAdmin = users.find((u) => u.id === 'user-admin-1');
  let adminSynced = false;
  if (primaryAdmin && primaryAdmin.passwordHash !== credentials.passwordHash) {
    primaryAdmin.username = credentials.username;
    primaryAdmin.salt = credentials.salt;
    primaryAdmin.passwordHash = credentials.passwordHash;
    adminSynced = true;
  }

  let defaultUsersSynced = false;
  const managerUser = users.find((u) => u.id === 'user-manager-1' || u.username === 'manager');
  if (managerUser && managerUser.lastPasswordChange === null) {
    if (!managerUser.salt) managerUser.salt = crypto.randomBytes(16).toString('hex');
    managerUser.passwordHash = hashPassword('manager123', managerUser.salt);
    managerUser.mustChangePassword = false;
    defaultUsersSynced = true;
  }
  const operatorUser = users.find((u) => u.id === 'user-op-1' || u.username === 'operator');
  if (operatorUser && operatorUser.lastPasswordChange === null) {
    if (!operatorUser.salt) operatorUser.salt = crypto.randomBytes(16).toString('hex');
    operatorUser.passwordHash = hashPassword('operator123', operatorUser.salt);
    operatorUser.mustChangePassword = false;
    defaultUsersSynced = true;
  }

  if (rolesChanged || adminSynced || defaultUsersSynced) {
    atomicWriteJson(storePath, { users, securityPolicy, roles });
  }

  return { users, securityPolicy, roles };
};

const saveRbacStore = (store) => {
  atomicWriteJson(getRbacStorePath(), store);
};

const getAuditLogs = () => {
  const auditPath = getAuditLogPath();
  if (!fs.existsSync(auditPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export async function initializeAuthPersistence() {
  if (!isFirestorePersistenceEnabled()) return;

  const files = [
    ['credentials', getCredentialPath()],
    ['rbac', getRbacStorePath()],
    ['audit', getAuditLogPath()],
  ];
  const existsInFirestore = await Promise.all(
    files.map(([recordName]) => hasPersistentRecord(recordName)),
  );
  await Promise.all(
    files.map(([recordName, filePath]) => hydratePersistentJsonFile(recordName, filePath)),
  );

  const credentials = getCredentials();
  getRbacStore(credentials);
  if (!fs.existsSync(getAuditLogPath())) atomicWriteJson(getAuditLogPath(), []);

  files.forEach(([recordName, filePath], index) => {
    if (!existsInFirestore[index] && fs.existsSync(filePath)) {
      queuePersistentJson(recordName, fs.readFileSync(filePath, 'utf8'));
    }
  });
  await flushPersistentWrites();
}

const appendAuditLog = ({ userEmail, userRole, module, action, details, severity = 'info' }) => {
  const logs = getAuditLogs();
  const entry = {
    id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    userEmail: String(userEmail || 'system').slice(0, 160),
    userRole: String(userRole || 'SYSTEM').slice(0, 32),
    module: String(module || 'System').slice(0, 40),
    action: String(action || 'EVENT').slice(0, 80),
    details: String(details || '').slice(0, 600),
    severity: ['info', 'warning', 'danger'].includes(severity) ? severity : 'info',
  };
  const updated = [entry, ...logs].slice(0, 1000);
  atomicWriteJson(getAuditLogPath(), updated);
  return entry;
};

const sanitizeUser = (user, roles = []) => {
  const matrix = sanitizeModulePermissions(user.role, user.modulePermissions, roles);
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    assignedModules: deriveAssignedModules(user.role, matrix),
    modulePermissions: matrix,
    permissions: deriveLegacyPermissions(user.role, matrix),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastLogin: user.lastLogin,
    lastPasswordChange: user.lastPasswordChange || null,
    mustChangePassword: Boolean(user.mustChangePassword),
  };
};

const sanitizeSecurityPolicy = (policy, isAdmin) => {
  if (isAdmin) return { ...DEFAULT_SECURITY_POLICY, ...policy, adminSecurityPin: '' };
  return {
    sessionTimeoutMinutes: policy.sessionTimeoutMinutes ?? 60,
    requirePinForPermanentDelete: Boolean(policy.requirePinForPermanentDelete),
    adminSecurityPin: '',
    allowSelfRegistration: false,
    maintenanceMode: Boolean(policy.maintenanceMode),
    enforceRndApproval: Boolean(policy.enforceRndApproval),
    minPasswordLength: policy.minPasswordLength ?? 0,
    requireUppercase: Boolean(policy.requireUppercase),
    requireLowercase: Boolean(policy.requireLowercase),
    requireNumber: Boolean(policy.requireNumber),
    requireSpecialChar: Boolean(policy.requireSpecialChar),
    maxLoginAttempts: policy.maxLoginAttempts ?? 5,
    requireAdminApprovalForBackup: policy.requireAdminApprovalForBackup ?? true,
  };
};

const passwordMatchesUser = (password, userRecord) => {
  if (typeof password !== 'string' || !userRecord?.salt || !userRecord?.passwordHash) return false;
  try {
    const actual = Buffer.from(hashPassword(password, userRecord.salt), 'hex');
    const expected = Buffer.from(userRecord.passwordHash, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
};

const validateStrongPassword = (password) => {
  if (typeof password !== 'string' || password.length === 0) return 'Password is required.';
  return null;
};

const sign = (payload, secret) => {
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${signature}`;
};

const verifySessionToken = (token, credentials, store) => {
  if (!token || typeof token !== 'string') return null;
  const [encodedPayload, signature] = token.split('.');
  if (!encodedPayload || !signature) return null;

  const expectedSignature = crypto.createHmac('sha256', credentials.sessionSecret)
    .update(encodedPayload)
    .digest();
  let suppliedSignature;
  try {
    suppliedSignature = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }
  if (
    suppliedSignature.length !== expectedSignature.length
    || !crypto.timingSafeEqual(suppliedSignature, expectedSignature)
  ) return null;

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (payload.version !== credentials.version || payload.expiresAt <= Date.now()) return null;

    if (!payload.userId) return null;
    const user = store.users.find((u) => u.id === payload.userId);
    if (!user) return null;
    if ((user.tokenVersion || 1) !== (payload.userTokenVersion || 1)) return null;
    return { payload, user };
  } catch {
    return null;
  }
};

const getSession = (request, credentials, store) => {
  const cookies = Object.fromEntries(
    (request.headers.cookie || '')
      .split(';')
      .map((cookie) => cookie.trim().split(/=(.*)/s).slice(0, 2))
      .filter(([name, value]) => name && value !== undefined),
  );
  const cookieToken = cookies[SESSION_COOKIE];
  if (cookieToken) {
    const verified = verifySessionToken(cookieToken, credentials, store);
    if (verified) return verified;
  }

  const authHeader = request.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    const verified = verifySessionToken(bearerToken, credentials, store);
    if (verified) return verified;
  }

  return null;
};

const setSessionCookie = (response, token, request, maxAgeSeconds = SESSION_LIFETIME_SECONDS) => {
  const secure = request.headers['x-forwarded-proto'] === 'https'
    || request.socket?.encrypted === true;
  const sameSite = secure ? 'None; Secure' : 'Lax';
  const cookie = token
    ? `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=${sameSite}; Path=/; Max-Age=${maxAgeSeconds}`
    : `${SESSION_COOKIE}=; HttpOnly; SameSite=${sameSite}; Path=/; Max-Age=0`;
  response.setHeader('Set-Cookie', cookie);
};

const sendJson = async (response, statusCode, body) => {
  try {
    await flushPersistentWrites();
  } catch (error) {
    console.error('Could not persist application data to Firestore:', error);
    statusCode = 503;
    body = { error: 'Shared persistent storage is unavailable. The operation could not be confirmed.' };
  }
  if (response.writableEnded || response.destroyed) return;
  response.statusCode = statusCode;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify(body));
};

const readJsonBody = (request, maxBytes = MAX_BODY_BYTES) => new Promise((resolve, reject) => {
  const chunks = [];
  let totalBytes = 0;
  let tooLarge = false;
  request.on('data', (chunk) => {
    if (tooLarge) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      tooLarge = true;
      chunks.length = 0;
      reject(Object.assign(new Error('Request payload exceeds allowed size limit.'), { statusCode: 413 }));
      return;
    }
    chunks.push(buf);
  });
  request.on('end', () => {
    if (tooLarge) return;
    try {
      const raw = Buffer.concat(chunks).toString('utf8');
      resolve(JSON.parse(raw || '{}'));
    } catch {
      reject(Object.assign(new Error('Request body must be valid JSON.'), { statusCode: 400 }));
    }
  });
  request.on('error', reject);
});

const isSameOrigin = (request) => {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const host = request.headers.host;
    const rawForwarded = request.headers['x-forwarded-host'];
    const forwardedHost = typeof rawForwarded === 'string'
      ? rawForwarded.split(',')[0].trim()
      : '';
    return Boolean(
      (host && originHost === host)
      || (forwardedHost && originHost === forwardedHost),
    );
  } catch {
    return false;
  }
};

export function authenticateSession(request, { allowQueryToken = false } = {}) {
  const credentials = getCredentials();
  const store = getRbacStore(credentials);
  let session = getSession(request, credentials, store);
  if (!session && allowQueryToken && request.url) {
    try {
      const url = new URL(request.url, 'http://localhost');
      const queryToken = url.searchParams.get('token');
      if (queryToken) {
        session = verifySessionToken(queryToken, credentials, store);
      }
    } catch {
      session = null;
    }
  }
  if (!session || session.user.status === 'suspended') {
    return null;
  }
  const actor = sanitizeUser(session.user, store.roles);
  return {
    credentials,
    store,
    rawUser: session.user,
    user: actor,
    roles: store.roles,
    securityPolicy: sanitizeSecurityPolicy(store.securityPolicy, session.user.role === 'admin'),
    isAdmin: session.user.role === 'admin',
  };
}

export function hasServerModulePermission(authContext, moduleId, action) {
  if (!authContext || !authContext.user || authContext.user.status === 'suspended') return false;
  if (authContext.isAdmin) return true;
  if (moduleId === 'settings' || moduleId === 'admin') return false;
  const entry = authContext.user.modulePermissions?.[moduleId];
  return Boolean(entry && entry[action]);
}

export function verifyAdminPassword(authContext, candidatePassword) {
  if (!authContext?.isAdmin || !authContext?.rawUser) return false;
  if (typeof candidatePassword !== 'string' || !candidatePassword) return false;
  return passwordMatchesUser(candidatePassword, authContext.rawUser);
}

export function verifyAnyAdminCredentials(store, candidatePassword, optionalAdminUsername) {
  if (!store?.users || typeof candidatePassword !== 'string' || !candidatePassword) return null;
  const activeAdmins = store.users.filter((u) => u && u.role === 'admin' && u.status !== 'suspended');
  for (const admin of activeAdmins) {
    if (
      optionalAdminUsername
      && admin.username?.toLowerCase() !== String(optionalAdminUsername).trim().toLowerCase()
      && admin.email?.toLowerCase() !== String(optionalAdminUsername).trim().toLowerCase()
    ) {
      continue;
    }
    if (passwordMatchesUser(candidatePassword, admin)) {
      return admin;
    }
  }
  return null;
}

export {
  getStoreDir,
  getCredentialPath,
  getRbacStorePath,
  getAuditLogPath,
  getExternalVaultDir,
  atomicWriteJson,
  appendAuditLog,
  sendJson,
  readJsonBody,
  isSameOrigin,
};

const getLoginAttemptRecord = (request, username) => {
  const forwarded = request.headers['x-forwarded-for'];
  const clientIp = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '')
    || request.socket?.remoteAddress
    || 'unknown';
  const key = `${clientIp}:${String(username || '').toLowerCase()}`;
  const now = Date.now();
  const attempt = loginAttempts.get(key);
  if (!attempt || now - attempt.startedAt >= LOGIN_WINDOW_MS) {
    const next = { startedAt: now, count: 0, key };
    loginAttempts.set(key, next);
    return next;
  }
  return attempt;
};

export function createAuthApi() {
  return async (request, response, next) => {
    if (!request.url?.startsWith('/api/auth/') && !request.url?.startsWith('/api/rbac/')) {
      next();
      return;
    }

    try {
      const credentials = getCredentials();
      const store = getRbacStore(credentials);
      const route = new URL(request.url, 'http://localhost').pathname;

      if (request.method !== 'GET' && !isSameOrigin(request)) {
        return sendJson(response, 403, { error: 'Cross-origin requests are not allowed.' });
      }

      // =========================================================================
      // AUTH ENDPOINTS
      // =========================================================================
      if (request.method === 'GET' && route === '/api/auth/session') {
        const session = getSession(request, credentials, store);
        if (!session || session.user.status === 'suspended') {
          return sendJson(response, 200, { authenticated: false });
        }
        return sendJson(response, 200, {
          authenticated: true,
          username: session.user.username,
          user: sanitizeUser(session.user, store.roles),
          roles: store.roles,
          securityPolicy: sanitizeSecurityPolicy(store.securityPolicy, session.user.role === 'admin'),
        });
      }

      if (request.method === 'POST' && route === '/api/auth/login') {
        const body = await readJsonBody(request);
        const identifier = typeof body.username === 'string' ? body.username.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';

        if (!identifier || !password) {
          return sendJson(response, 400, { error: 'Username and password are required.' });
        }

        const attempt = getLoginAttemptRecord(request, identifier);
        const maxAttempts = Math.max(3, Number(store.securityPolicy.maxLoginAttempts) || 5);
        if (attempt.count >= maxAttempts) {
          appendAuditLog({
            userEmail: identifier,
            userRole: 'UNKNOWN',
            module: 'Auth',
            action: 'LOGIN_RATE_LIMITED',
            details: `Blocked sign-in attempt for "${identifier}" after ${attempt.count} failed attempts`,
            severity: 'danger',
          });
          return sendJson(response, 429, {
            error: 'Too many failed sign-in attempts. Please wait a few minutes before retrying.',
          });
        }

        const matchedUser = store.users.find(
          (u) =>
            (u.username && u.username.toLowerCase() === identifier.toLowerCase())
            || (u.email && u.email.toLowerCase() === identifier.toLowerCase()),
        );

        if (!matchedUser || !passwordMatchesUser(password, matchedUser)) {
          attempt.count += 1;
          appendAuditLog({
            userEmail: matchedUser?.email || identifier,
            userRole: matchedUser?.role?.toUpperCase() || 'UNKNOWN',
            module: 'Auth',
            action: 'LOGIN_FAILED',
            details: `Failed sign-in attempt for "${identifier}" (attempt ${attempt.count}/${maxAttempts})`,
            severity: 'warning',
          });
          return sendJson(response, 401, { error: 'Invalid username or password.' });
        }

        if (matchedUser.status === 'suspended') {
          appendAuditLog({
            userEmail: matchedUser.email,
            userRole: matchedUser.role.toUpperCase(),
            module: 'Auth',
            action: 'LOGIN_BLOCKED_SUSPENDED',
            details: `Suspended user "${matchedUser.username}" attempted to sign in`,
            severity: 'warning',
          });
          return sendJson(response, 403, { error: 'Your account has been suspended by an Administrator.' });
        }

        if (store.securityPolicy.maintenanceMode && matchedUser.role !== 'admin') {
          return sendJson(response, 503, {
            error: 'System is currently in maintenance mode. Only Administrators can sign in.',
          });
        }

        loginAttempts.delete(attempt.key);
        matchedUser.lastLogin = new Date().toISOString();
        saveRbacStore(store);

        const timeoutMinutes = Math.max(5, Math.min(1440, Number(store.securityPolicy.sessionTimeoutMinutes) || 60));
        const lifetimeSeconds = timeoutMinutes * 60;
        const token = sign({
          version: credentials.version,
          userId: matchedUser.id,
          username: matchedUser.username,
          role: matchedUser.role,
          userTokenVersion: matchedUser.tokenVersion || 1,
          expiresAt: Date.now() + lifetimeSeconds * 1000,
          nonce: crypto.randomBytes(16).toString('hex'),
        }, credentials.sessionSecret);

        setSessionCookie(response, token, request, lifetimeSeconds);
        appendAuditLog({
          userEmail: matchedUser.email,
          userRole: matchedUser.role.toUpperCase(),
          module: 'Auth',
          action: 'LOGIN_SUCCESS',
          details: `User "${matchedUser.username}" (${matchedUser.role.toUpperCase()}) signed in successfully`,
          severity: 'info',
        });

        return sendJson(response, 200, {
          username: matchedUser.username,
          user: sanitizeUser(matchedUser, store.roles),
          roles: store.roles,
          securityPolicy: sanitizeSecurityPolicy(store.securityPolicy, matchedUser.role === 'admin'),
          sessionToken: token,
        });
      }

      if (request.method === 'POST' && route === '/api/auth/logout') {
        const session = getSession(request, credentials, store);
        if (session) {
          session.user.tokenVersion = (session.user.tokenVersion || 1) + 1;
          saveRbacStore(store);
          appendAuditLog({
            userEmail: session.user.email,
            userRole: session.user.role.toUpperCase(),
            module: 'Auth',
            action: 'LOGOUT',
            details: `User "${session.user.username}" signed out`,
            severity: 'info',
          });
        }
        setSessionCookie(response, null, request);
        return sendJson(response, 200, { ok: true });
      }

      if (
        request.method === 'POST'
        && (route === '/api/auth/change-credentials' || route === '/api/auth/change-password')
      ) {
        const session = getSession(request, credentials, store);
        if (!session || session.user.status === 'suspended') {
          return sendJson(response, 401, { error: 'Please sign in again before changing password settings.' });
        }

        const body = await readJsonBody(request);
        if (
          typeof body.currentPassword !== 'string'
          || !passwordMatchesUser(body.currentPassword, session.user)
        ) {
          appendAuditLog({
            userEmail: session.user.email,
            userRole: session.user.role.toUpperCase(),
            module: 'Security',
            action: 'PASSWORD_CHANGE_DENIED',
            details: `Incorrect current password entered while updating credentials for "${session.user.username}"`,
            severity: 'warning',
          });
          return sendJson(response, 401, { error: 'Current password is incorrect.' });
        }

        const nextUsername = typeof body.username === 'string' && body.username.trim()
          ? body.username.trim()
          : session.user.username;

        if (nextUsername.length < 3 || nextUsername.length > 64) {
          return sendJson(response, 400, { error: 'Username must be between 3 and 64 characters.' });
        }

        const duplicateUsername = store.users.find(
          (u) => u.id !== session.user.id && u.username?.toLowerCase() === nextUsername.toLowerCase(),
        );
        if (duplicateUsername) {
          return sendJson(response, 409, { error: 'That username is already assigned to another account.' });
        }

        const passwordErr = validateStrongPassword(body.password || body.newPassword, store.securityPolicy);
        if (passwordErr) {
          return sendJson(response, 400, { error: passwordErr });
        }

        const nextPassword = body.password || body.newPassword;
        const salt = crypto.randomBytes(16).toString('hex');
        const passwordHash = hashPassword(nextPassword, salt);
        const now = new Date().toISOString();

        session.user.username = nextUsername;
        session.user.salt = salt;
        session.user.passwordHash = passwordHash;
        session.user.lastPasswordChange = now;
        session.user.updatedAt = now;
        session.user.mustChangePassword = false;
        session.user.tokenVersion = (session.user.tokenVersion || 1) + 1;
        saveRbacStore(store);

        if (session.user.id === 'user-admin-1') {
          writeCredentials({
            ...credentials,
            username: nextUsername,
            salt,
            passwordHash,
            version: credentials.version + 1,
          });
        }

        appendAuditLog({
          userEmail: session.user.email,
          userRole: session.user.role.toUpperCase(),
          module: 'Security',
          action: 'PASSWORD_CHANGED',
          details: `Verified current password and updated credentials for "${nextUsername}"`,
          severity: 'info',
        });

        if (route === '/api/auth/change-credentials') {
          setSessionCookie(response, null, request);
        } else {
          const timeoutMinutes = Math.max(5, Math.min(1440, Number(store.securityPolicy.sessionTimeoutMinutes) || 60));
          const lifetimeSeconds = timeoutMinutes * 60;
          const refreshedCredentials = getCredentials();
          const refreshedToken = sign({
            version: refreshedCredentials.version,
            userId: session.user.id,
            username: session.user.username,
            role: session.user.role,
            userTokenVersion: session.user.tokenVersion,
            expiresAt: Date.now() + lifetimeSeconds * 1000,
            nonce: crypto.randomBytes(16).toString('hex'),
          }, refreshedCredentials.sessionSecret);
          setSessionCookie(response, refreshedToken, request, lifetimeSeconds);
          return sendJson(response, 200, {
            ok: true,
            user: sanitizeUser(session.user, store.roles),
            roles: store.roles,
            sessionToken: refreshedToken,
          });
        }

        return sendJson(response, 200, { ok: true });
      }

      // =========================================================================
      // RBAC & SETTINGS API ENDPOINTS (AUTHENTICATED)
      // =========================================================================
      const session = getSession(request, credentials, store);
      if (!session || session.user.status === 'suspended') {
        return sendJson(response, 401, { error: 'Authentication required.' });
      }
      const actor = session.user;
      const isAdmin = actor.role === 'admin';

      // Bootstrap current session RBAC state
      if (request.method === 'GET' && route === '/api/rbac/bootstrap') {
        const auditLogs = isAdmin ? getAuditLogs() : [];
        return sendJson(response, 200, {
          user: sanitizeUser(actor, store.roles),
          roles: store.roles,
          securityPolicy: sanitizeSecurityPolicy(store.securityPolicy, isAdmin),
          users: isAdmin ? store.users.map((u) => sanitizeUser(u, store.roles)) : [],
          auditLogs,
        });
      }

      // Record client-initiated audit event (any authenticated non-suspended user)
      if (request.method === 'POST' && route === '/api/rbac/audit') {
        const body = await readJsonBody(request);
        const created = appendAuditLog({
          userEmail: actor.email || actor.username,
          userRole: actor.role.toUpperCase(),
          module: body.module || 'System',
          action: body.action || 'ACTION',
          details: body.details || '',
          severity: body.severity || 'info',
        });
        return sendJson(response, 201, { log: created });
      }

      // All endpoints below strictly require Admin role
      if (!isAdmin) {
        appendAuditLog({
          userEmail: actor.email || actor.username,
          userRole: actor.role.toUpperCase(),
          module: 'Security',
          action: 'UNAUTHORIZED_ADMIN_ATTEMPT',
          details: `Non-admin user "${actor.username}" attempted ${request.method} ${route}`,
          severity: 'danger',
        });
        return sendJson(response, 403, { error: 'Permission Denied: Only Administrators can perform this action.' });
      }

      // Get audit logs (Admin only)
      if (request.method === 'GET' && route === '/api/rbac/audit') {
        return sendJson(response, 200, { logs: getAuditLogs() });
      }

      // Clear audit logs (Admin + password confirmation required)
      if (request.method === 'DELETE' && route === '/api/rbac/audit') {
        const body = await readJsonBody(request);
        if (!passwordMatchesUser(body.adminPassword, actor)) {
          appendAuditLog({
            userEmail: actor.email,
            userRole: 'ADMIN',
            module: 'Security',
            action: 'AUDIT_CLEAR_DENIED',
            details: 'Failed Admin password verification while attempting to clear audit history',
            severity: 'danger',
          });
          return sendJson(response, 401, { error: 'Admin password verification failed.' });
        }
        atomicWriteJson(getAuditLogPath(), []);
        const entry = appendAuditLog({
          userEmail: actor.email,
          userRole: 'ADMIN',
          module: 'Security',
          action: 'AUDIT_LOGS_CLEARED',
          details: `Audit log archive cleared by Administrator "${actor.username}"`,
          severity: 'warning',
        });
        return sendJson(response, 200, { logs: [entry] });
      }

      // Create custom role (Admin only)
      if (request.method === 'POST' && route === '/api/rbac/roles') {
        const body = await readJsonBody(request);
        const rawName = typeof body.name === 'string' ? body.name.trim() : '';
        const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim() : rawName;
        const description = typeof body.description === 'string' ? body.description.trim() : '';

        if (rawName.length < 2 || rawName.length > 48) {
          return sendJson(response, 400, { error: 'Role name must be between 2 and 48 characters.' });
        }

        const baseSlug = rawName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'custom-role';
        const roleId = `role-${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;

        const duplicateRole = store.roles.find(
          (r) =>
            r.id.toLowerCase() === rawName.toLowerCase()
            || r.name.toLowerCase() === rawName.toLowerCase()
            || (r.label && r.label.toLowerCase() === label.toLowerCase()),
        );
        if (duplicateRole) {
          return sendJson(response, 409, { error: `A role named "${rawName}" already exists.` });
        }

        const baseMatrix = body.modulePermissions
          ? sanitizeModulePermissions('user', body.modulePermissions, store.roles)
          : buildDefaultModulePermissions(body.cloneFromRoleId || 'user', store.roles);

        const now = new Date().toISOString();
        const newRole = {
          id: roleId,
          name: rawName,
          label,
          description: description || `Custom role (${label})`,
          isSystem: false,
          modulePermissions: baseMatrix,
          createdAt: now,
          updatedAt: now,
        };

        store.roles.push(newRole);
        saveRbacStore(store);

        appendAuditLog({
          userEmail: actor.email,
          userRole: 'ADMIN',
          module: 'Roles',
          action: 'ROLE_CREATED',
          details: `Created custom role "${newRole.label}" (${newRole.id})`,
          severity: 'info',
        });

        return sendJson(response, 201, { role: newRole, roles: store.roles });
      }

      // Update or Delete role (Admin only)
      const roleMatch = route.match(/^\/api\/rbac\/roles\/([^/]+)$/);
      if (roleMatch) {
        const targetRoleId = decodeURIComponent(roleMatch[1]);
        const roleIndex = store.roles.findIndex((r) => r.id === targetRoleId);
        if (roleIndex === -1) return sendJson(response, 404, { error: 'Role definition not found.' });
        const existingRole = store.roles[roleIndex];

        if (request.method === 'PUT') {
          if (existingRole.id === 'admin') {
            return sendJson(response, 400, { error: 'System Admin role permissions cannot be restricted.' });
          }
          const body = await readJsonBody(request);
          const nextName = !existingRole.isSystem && typeof body.name === 'string' && body.name.trim()
            ? body.name.trim().slice(0, 48)
            : existingRole.name;
          const nextLabel = !existingRole.isSystem && typeof body.label === 'string' && body.label.trim()
            ? body.label.trim().slice(0, 48)
            : nextName;
          const nextDescription = typeof body.description === 'string'
            ? body.description.trim().slice(0, 240)
            : existingRole.description;

          const duplicateRole = !existingRole.isSystem && store.roles.find(
            (r) =>
              r.id !== existingRole.id
              && (r.name.toLowerCase() === nextName.toLowerCase() || r.label.toLowerCase() === nextLabel.toLowerCase()),
          );
          if (duplicateRole) {
            return sendJson(response, 409, { error: `Another role already uses the name "${nextName}".` });
          }

          const sanitizedMatrix = body.modulePermissions
            ? sanitizeModulePermissions(
                existingRole.id === 'manager' ? 'manager' : 'user',
                body.modulePermissions,
                store.roles,
              )
            : existingRole.modulePermissions;

          const now = new Date().toISOString();
          const updatedRole = {
            ...existingRole,
            name: existingRole.isSystem ? existingRole.name : nextName,
            label: existingRole.isSystem ? existingRole.label : nextLabel,
            description: nextDescription,
            modulePermissions: sanitizedMatrix,
            updatedAt: now,
          };

          store.roles[roleIndex] = updatedRole;

          let syncedUsersCount = 0;
          if (body.syncAssignedUsers ?? body.applyToAssignedUsers) {
            store.users = store.users.map((u) => {
              if (u.role !== updatedRole.id) return u;
              syncedUsersCount += 1;
              const nextMatrix = sanitizeModulePermissions(updatedRole.id, sanitizedMatrix, store.roles);
              return {
                ...u,
                modulePermissions: nextMatrix,
                assignedModules: deriveAssignedModules(updatedRole.id, nextMatrix),
                permissions: deriveLegacyPermissions(updatedRole.id, nextMatrix),
                updatedAt: now,
              };
            });
          }

          saveRbacStore(store);

          appendAuditLog({
            userEmail: actor.email,
            userRole: 'ADMIN',
            module: 'Roles',
            action: 'ROLE_UPDATED',
            details: `Updated role "${updatedRole.label}" permissions${syncedUsersCount > 0 ? ` and synced ${syncedUsersCount} user(s)` : ''}`,
            severity: 'info',
          });

          return sendJson(response, 200, {
            role: updatedRole,
            roles: store.roles,
            users: store.users.map((u) => sanitizeUser(u, store.roles)),
          });
        }

        if (request.method === 'DELETE') {
          if (existingRole.isSystem) {
            return sendJson(response, 400, { error: 'Core system roles (Admin, Manager, User) cannot be deleted.' });
          }
          const assignedCount = store.users.filter((u) => u.role === existingRole.id).length;
          if (assignedCount > 0) {
            return sendJson(response, 400, {
              error: `Cannot delete role "${existingRole.label}" while ${assignedCount} user(s) are assigned to it.`,
            });
          }

          store.roles.splice(roleIndex, 1);
          saveRbacStore(store);

          appendAuditLog({
            userEmail: actor.email,
            userRole: 'ADMIN',
            module: 'Roles',
            action: 'ROLE_DELETED',
            details: `Deleted custom role "${existingRole.label}" (${existingRole.id})`,
            severity: 'warning',
          });

          return sendJson(response, 200, { roles: store.roles });
        }
      }

      // Create user (Admin only)
      if (request.method === 'POST' && route === '/api/rbac/users') {
        const body = await readJsonBody(request);
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const email = typeof body.email === 'string' ? body.email.trim() : '';
        const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
        const validRoleIds = new Set(['admin', 'manager', 'user', ...store.roles.map((r) => r.id)]);
        const role = validRoleIds.has(body.role) ? body.role : 'user';
        const status = body.status === 'suspended' ? 'suspended' : 'active';
        const password = typeof body.password === 'string' ? body.password : '';

        if (username.length < 3 || username.length > 64) {
          return sendJson(response, 400, { error: 'Username must be between 3 and 64 characters.' });
        }
        if (!email || !email.includes('@')) {
          return sendJson(response, 400, { error: 'A valid email address is required.' });
        }
        if (!displayName) {
          return sendJson(response, 400, { error: 'Display name is required.' });
        }

        const duplicate = store.users.find(
          (u) =>
            u.username?.toLowerCase() === username.toLowerCase()
            || u.email?.toLowerCase() === email.toLowerCase(),
        );
        if (duplicate) {
          return sendJson(response, 409, { error: 'A user with this username or email already exists.' });
        }

        const passwordErr = validateStrongPassword(password, store.securityPolicy);
        if (passwordErr) {
          return sendJson(response, 400, { error: passwordErr });
        }

        const salt = crypto.randomBytes(16).toString('hex');
        const matrix = sanitizeModulePermissions(role, body.modulePermissions, store.roles);
        const now = new Date().toISOString();
        const newUser = {
          id: `user-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          email,
          username,
          displayName,
          role,
          status,
          assignedModules: deriveAssignedModules(role, matrix),
          modulePermissions: matrix,
          permissions: deriveLegacyPermissions(role, matrix),
          salt,
          passwordHash: hashPassword(password, salt),
          tokenVersion: 1,
          createdAt: now,
          updatedAt: now,
          lastLogin: 'Never',
          lastPasswordChange: now,
          mustChangePassword: Boolean(body.mustChangePassword),
        };

        store.users.push(newUser);
        saveRbacStore(store);

        appendAuditLog({
          userEmail: actor.email,
          userRole: 'ADMIN',
          module: 'User',
          action: 'USER_CREATED',
          details: `Created user "${newUser.username}" (${newUser.email}) with role ${role.toUpperCase()}`,
          severity: 'info',
        });

        return sendJson(response, 201, {
          user: sanitizeUser(newUser, store.roles),
          users: store.users.map((u) => sanitizeUser(u, store.roles)),
        });
      }

      // Bulk actions on users (Admin only)
      if (request.method === 'POST' && route === '/api/rbac/users/bulk') {
        const body = await readJsonBody(request);
        const userIds = Array.isArray(body.userIds) ? body.userIds.filter((id) => typeof id === 'string') : [];
        const action = body.action;

        if (userIds.length === 0) {
          return sendJson(response, 400, { error: 'Select at least one user account.' });
        }

        const targetSet = new Set(userIds);
        const now = new Date().toISOString();

        if (action === 'delete') {
          if (targetSet.has(actor.id)) {
            return sendJson(response, 400, { error: 'You cannot delete your own active Administrator account.' });
          }
          const remainingAdmins = store.users.filter((u) => !targetSet.has(u.id) && u.role === 'admin' && u.status === 'active');
          if (remainingAdmins.length === 0) {
            return sendJson(response, 400, { error: 'At least one active Administrator account must remain.' });
          }
          store.users = store.users.filter((u) => !targetSet.has(u.id));
        } else if (action === 'suspend' || action === 'activate') {
          const nextStatus = action === 'suspend' ? 'suspended' : 'active';
          if (nextStatus === 'suspended' && targetSet.has(actor.id)) {
            return sendJson(response, 400, { error: 'You cannot suspend your own active Administrator account.' });
          }
          const activeAdminsAfter = store.users.filter((u) => {
            const resultingStatus = targetSet.has(u.id) ? nextStatus : u.status;
            return u.role === 'admin' && resultingStatus === 'active';
          });
          if (activeAdminsAfter.length === 0) {
            return sendJson(response, 400, { error: 'At least one active Administrator account must remain.' });
          }
          store.users = store.users.map((u) =>
            targetSet.has(u.id)
              ? { ...u, status: nextStatus, updatedAt: now, tokenVersion: nextStatus === 'suspended' ? (u.tokenVersion || 1) + 1 : (u.tokenVersion || 1) }
              : u,
          );
        } else if (action === 'setRole') {
          const validRoleIds = new Set(['admin', 'manager', 'user', ...store.roles.map((r) => r.id)]);
          const nextRole = validRoleIds.has(body.role) ? body.role : null;
          if (!nextRole) return sendJson(response, 400, { error: 'Invalid target role.' });
          if (targetSet.has(actor.id) && nextRole !== 'admin') {
            return sendJson(response, 400, { error: 'You cannot demote your own Administrator role.' });
          }
          const matrix = buildDefaultModulePermissions(nextRole, store.roles);
          store.users = store.users.map((u) =>
            targetSet.has(u.id)
              ? {
                  ...u,
                  role: nextRole,
                  modulePermissions: matrix,
                  assignedModules: deriveAssignedModules(nextRole, matrix),
                  permissions: deriveLegacyPermissions(nextRole, matrix),
                  updatedAt: now,
                }
              : u,
          );
        } else {
          return sendJson(response, 400, { error: 'Unsupported bulk user action.' });
        }

        saveRbacStore(store);
        appendAuditLog({
          userEmail: actor.email,
          userRole: 'ADMIN',
          module: 'User',
          action: 'BULK_USER_ACTION',
          details: `Executed bulk "${action}"${body.role ? ` (${body.role})` : ''} on ${userIds.length} user(s)`,
          severity: action === 'delete' || action === 'suspend' ? 'warning' : 'info',
        });

        return sendJson(response, 200, { users: store.users.map((u) => sanitizeUser(u, store.roles)) });
      }

      // Reset password for any user (Admin only)
      const resetMatch = route.match(/^\/api\/rbac\/users\/([^/]+)\/reset-password$/);
      if (request.method === 'POST' && resetMatch) {
        const targetId = decodeURIComponent(resetMatch[1]);
        const targetUser = store.users.find((u) => u.id === targetId);
        if (!targetUser) return sendJson(response, 404, { error: 'User account not found.' });

        const body = await readJsonBody(request);
        const passwordErr = validateStrongPassword(body.newPassword, store.securityPolicy);
        if (passwordErr) return sendJson(response, 400, { error: passwordErr });

        const salt = crypto.randomBytes(16).toString('hex');
        const passwordHash = hashPassword(body.newPassword, salt);
        const now = new Date().toISOString();

        targetUser.salt = salt;
        targetUser.passwordHash = passwordHash;
        targetUser.lastPasswordChange = now;
        targetUser.updatedAt = now;
        targetUser.mustChangePassword = Boolean(body.mustChangePassword);
        targetUser.tokenVersion = (targetUser.tokenVersion || 1) + 1;

        saveRbacStore(store);
        if (targetUser.id === 'user-admin-1') {
          writeCredentials({
            ...credentials,
            username: targetUser.username,
            salt,
            passwordHash,
            version: credentials.version + 1,
          });
        }

        appendAuditLog({
          userEmail: actor.email,
          userRole: 'ADMIN',
          module: 'Security',
          action: 'PASSWORD_RESET',
          details: `Administrator reset password for "${targetUser.username}" (${targetUser.email})`,
          severity: 'warning',
        });

        return sendJson(response, 200, {
          user: sanitizeUser(targetUser, store.roles),
          users: store.users.map((u) => sanitizeUser(u, store.roles)),
        });
      }

      // Update or Delete single user (Admin only)
      const userMatch = route.match(/^\/api\/rbac\/users\/([^/]+)$/);
      if (userMatch) {
        const targetId = decodeURIComponent(userMatch[1]);
        const targetIndex = store.users.findIndex((u) => u.id === targetId);
        if (targetIndex === -1) return sendJson(response, 404, { error: 'User account not found.' });
        const existingUser = store.users[targetIndex];

        if (request.method === 'PUT') {
          const body = await readJsonBody(request);
          const validRoleIds = new Set(['admin', 'manager', 'user', 'rnd', 'viewer', ...store.roles.map((r) => r.id)]);
          const nextRole = validRoleIds.has(body.role)
            ? body.role
            : existingUser.role;
          const nextStatus = body.status === 'suspended' ? 'suspended' : (body.status === 'active' ? 'active' : existingUser.status);
          const nextUsername = typeof body.username === 'string' && body.username.trim()
            ? body.username.trim()
            : existingUser.username;
          const nextEmail = typeof body.email === 'string' && body.email.trim()
            ? body.email.trim()
            : existingUser.email;
          const nextDisplayName = typeof body.displayName === 'string' && body.displayName.trim()
            ? body.displayName.trim()
            : existingUser.displayName;

          if (existingUser.id === actor.id && nextRole !== 'admin') {
            return sendJson(response, 400, { error: 'You cannot demote your own active Administrator account.' });
          }
          if (existingUser.id === actor.id && nextStatus === 'suspended') {
            return sendJson(response, 400, { error: 'You cannot suspend your own active Administrator account.' });
          }
          if (existingUser.role === 'admin' && (nextRole !== 'admin' || nextStatus !== 'active')) {
            const otherActiveAdmins = store.users.filter(
              (u) => u.id !== existingUser.id && u.role === 'admin' && u.status === 'active',
            );
            if (otherActiveAdmins.length === 0) {
              return sendJson(response, 400, { error: 'At least one active Administrator must remain in the system.' });
            }
          }

          const duplicate = store.users.find(
            (u) =>
              u.id !== existingUser.id
              && ((nextUsername && u.username?.toLowerCase() === nextUsername.toLowerCase())
                || (nextEmail && u.email?.toLowerCase() === nextEmail.toLowerCase())),
          );
          if (duplicate) {
            return sendJson(response, 409, { error: 'Username or email is already in use by another account.' });
          }

          const roleChanged = existingUser.role !== nextRole;
          const matrix = body.modulePermissions
            ? sanitizeModulePermissions(nextRole, body.modulePermissions, store.roles)
            : roleChanged
              ? buildDefaultModulePermissions(nextRole, store.roles)
              : sanitizeModulePermissions(nextRole, existingUser.modulePermissions, store.roles);

          const now = new Date().toISOString();
          const statusChanged = existingUser.status !== nextStatus;
          const permissionsChanged =
            JSON.stringify(existingUser.modulePermissions) !== JSON.stringify(matrix);

          const updatedUser = {
            ...existingUser,
            username: nextUsername,
            email: nextEmail,
            displayName: nextDisplayName,
            role: nextRole,
            status: nextStatus,
            modulePermissions: matrix,
            assignedModules: deriveAssignedModules(nextRole, matrix),
            permissions: deriveLegacyPermissions(nextRole, matrix),
            updatedAt: now,
            tokenVersion: statusChanged && nextStatus === 'suspended'
              ? (existingUser.tokenVersion || 1) + 1
              : (existingUser.tokenVersion || 1),
          };

          store.users[targetIndex] = updatedUser;
          saveRbacStore(store);

          if (updatedUser.id === 'user-admin-1' && updatedUser.username !== credentials.username) {
            writeCredentials({ ...credentials, username: updatedUser.username });
          }

          const actionName = permissionsChanged && !roleChanged && !statusChanged
            ? 'PERMISSION_CHANGED'
            : roleChanged
              ? 'ROLE_CHANGED'
              : statusChanged
                ? 'STATUS_CHANGED'
                : 'USER_UPDATED';

          appendAuditLog({
            userEmail: actor.email,
            userRole: 'ADMIN',
            module: actionName === 'PERMISSION_CHANGED' ? 'Permissions' : 'User',
            action: actionName,
            details: `Updated "${updatedUser.username}" (${updatedUser.role.toUpperCase()}, ${updatedUser.status.toUpperCase()}, ${updatedUser.assignedModules.length} modules)`,
            severity: statusChanged && nextStatus === 'suspended' ? 'warning' : 'info',
          });

          return sendJson(response, 200, {
            user: sanitizeUser(updatedUser, store.roles),
            users: store.users.map((u) => sanitizeUser(u, store.roles)),
          });
        }

        if (request.method === 'DELETE') {
          if (existingUser.id === actor.id) {
            return sendJson(response, 400, { error: 'You cannot delete your own active Administrator account.' });
          }
          if (existingUser.role === 'admin') {
            const otherAdmins = store.users.filter((u) => u.id !== existingUser.id && u.role === 'admin' && u.status === 'active');
            if (otherAdmins.length === 0) {
              return sendJson(response, 400, { error: 'Cannot remove the last active Administrator account.' });
            }
          }
          store.users.splice(targetIndex, 1);
          saveRbacStore(store);

          appendAuditLog({
            userEmail: actor.email,
            userRole: 'ADMIN',
            module: 'User',
            action: 'USER_DELETED',
            details: `Permanently removed user "${existingUser.username}" (${existingUser.email})`,
            severity: 'warning',
          });

          return sendJson(response, 200, { users: store.users.map((u) => sanitizeUser(u, store.roles)) });
        }
      }

      // Security Policy Update (Admin only)
      if (request.method === 'PUT' && route === '/api/rbac/security-policy') {
        const body = await readJsonBody(request);
        const nextPolicy = {
          ...store.securityPolicy,
          sessionTimeoutMinutes: Math.min(1440, Math.max(5, Number(body.sessionTimeoutMinutes) || 60)),
          requirePinForPermanentDelete: Boolean(body.requirePinForPermanentDelete),
          allowSelfRegistration: false,
          maintenanceMode: Boolean(body.maintenanceMode),
          enforceRndApproval: Boolean(body.enforceRndApproval),
          minPasswordLength: 0,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          maxLoginAttempts: Math.min(20, Math.max(3, Number(body.maxLoginAttempts) || 5)),
          requireAdminApprovalForBackup: body.requireAdminApprovalForBackup !== false,
        };
        store.securityPolicy = nextPolicy;
        saveRbacStore(store);

        appendAuditLog({
          userEmail: actor.email,
          userRole: 'ADMIN',
          module: 'Security',
          action: 'SECURITY_POLICY_UPDATED',
          details: `Updated security policy (max attempts ${nextPolicy.maxLoginAttempts}, session ${nextPolicy.sessionTimeoutMinutes}m, backup approval ${nextPolicy.requireAdminApprovalForBackup ? 'ON' : 'OFF'})`,
          severity: 'info',
        });

        return sendJson(response, 200, {
          securityPolicy: sanitizeSecurityPolicy(nextPolicy, true),
        });
      }

      // Admin-verified Backup Approval Gate (Restore / Modify / Delete)
      if (request.method === 'POST' && route === '/api/rbac/backups/approve') {
        const body = await readJsonBody(request);
        const action = ['restore', 'modify', 'delete'].includes(body.action) ? body.action : null;
        if (!action) {
          return sendJson(response, 400, { error: 'Invalid backup operation.' });
        }
        if (typeof body.adminPassword !== 'string' || !passwordMatchesUser(body.adminPassword, actor)) {
          appendAuditLog({
            userEmail: actor.email,
            userRole: 'ADMIN',
            module: 'Backup',
            action: 'BACKUP_APPROVAL_DENIED',
            details: `Denied backup ${action} for "${body.backupName || body.backupId || 'Snapshot'}" due to invalid Admin password`,
            severity: 'danger',
          });
          return sendJson(response, 401, {
            error: 'Admin password verification failed. Protected backup cannot be modified, restored, or deleted.',
          });
        }

        const actionLabel = action === 'restore'
          ? 'BACKUP_RESTORED'
          : action === 'modify'
            ? 'BACKUP_MODIFIED'
            : 'BACKUP_DELETED';

        appendAuditLog({
          userEmail: actor.email,
          userRole: 'ADMIN',
          module: 'Backup',
          action: actionLabel,
          details: `Admin approved backup ${action} for "${body.backupName || body.backupId || 'Snapshot'}"`,
          severity: action === 'delete' ? 'danger' : 'warning',
        });

        return sendJson(response, 200, {
          approved: true,
          approvedBy: actor.email,
          approvedAt: new Date().toISOString(),
        });
      }

      return sendJson(response, 404, { error: 'Authentication or RBAC endpoint not found.' });
    } catch (error) {
      console.error('Authentication/RBAC API error:', error);
      if (response.headersSent || response.destroyed) return;
      return sendJson(response, error.statusCode || 500, {
        error: error.statusCode ? error.message : 'Authentication service failed.',
      });
    }
  };
}
