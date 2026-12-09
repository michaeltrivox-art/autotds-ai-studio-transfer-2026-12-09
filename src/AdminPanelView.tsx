import React, { useState, useRef } from 'react';
import { 
  Shield, 
  ShieldAlert, 
  Users, 
  KeyRound, 
  Lock, 
  Unlock, 
  UserPlus, 
  Edit3, 
  Trash2, 
  RotateCcw, 
  Download, 
  Upload, 
  Database, 
  FileText, 
  CheckCircle2, 
  AlertTriangle, 
  Search, 
  Eye, 
  EyeOff, 
  RefreshCw, 
  FileSpreadsheet, 
  Layers, 
  X, 
  Save,
  Check,
  Clock,
  Sliders,
  FolderArchive,
  ArrowRight,
  UserCheck,
  AlertCircle,
  Palette,
  Building2,
  Settings,
  FileCheck
} from 'lucide-react';
import { 
  AppUser, 
  UserRole, 
  UserPermissions, 
  TdsDocument, 
  MaterialItem, 
  BodyPartItem, 
  ProcessItem, 
  CustomerItem, 
  CategoryItem, 
  BannerNotice, 
  AppSettings, 
  AuditLogEntry, 
  SystemSnapshot 
} from '../../types';
import { useAuth, hashPassword } from '../AuthContext';
import { addSystemSnapshot, getSystemSnapshots, saveSystemSnapshots } from '../../utils/storage';
import { createDefaultTdsDocument } from '../../data/defaultData';
import { ConfirmModal } from '../ConfirmModal';

interface AdminPanelViewProps {
  appUsers: AppUser[];
  onUpdateAppUsers: (users: AppUser[]) => void | Promise<void>;
  savedDocuments: TdsDocument[];
  onUpdateSavedDocuments: (docs: TdsDocument[]) => void;
  materials: MaterialItem[];
  onUpdateMaterials: (mats: MaterialItem[]) => void;
  bodyParts: BodyPartItem[];
  onUpdateBodyParts: (parts: BodyPartItem[]) => void;
  processes: ProcessItem[];
  onUpdateProcesses: (procs: ProcessItem[]) => void;
  customers: CustomerItem[];
  onUpdateCustomers: (custs: CustomerItem[]) => void;
  categories: CategoryItem[];
  onUpdateCategories: (cats: CategoryItem[]) => void;
  banners: BannerNotice[];
  onUpdateBanners: (banners: BannerNotice[]) => void;
  settings: AppSettings;
  onUpdateSettings: (settings: AppSettings) => void;
  currentDocument: TdsDocument;
  onUpdateDocument: (doc: TdsDocument) => void;
  auditLogs: AuditLogEntry[];
  onAddAuditLog: (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => void;
  onClearAuditLogs: () => void;
  onSoftDeleteSavedDoc: (doc: TdsDocument) => void;
  onRestoreSavedDoc: (doc: TdsDocument) => void;
  onPermanentDeleteSavedDoc: (id: string) => void;
  onTabChange: (tab: any) => void;
  initialSection?: AdminSection;
  onSectionChange?: (section: AdminSection | undefined) => void;
  autoOpenAddUser?: boolean;
  onResetAutoOpenAddUser?: () => void;
}

type AdminSection = 'users' | 'permissions' | 'trash' | 'backup';

const ALL_SYSTEM_MODULES = [
  { id: 'dashboard', label: 'Dashboard Overview', desc: 'Main executive analytics & KPIs' },
  { id: 'tds', label: 'TDS Studio (Editor)', desc: 'Generate & edit Technical Data Sheets' },
  { id: 'materials', label: 'Materials Library', desc: 'Manage factory raw materials & inventory' },
  { id: 'bodyParts', label: 'Product Components', desc: 'Manage factory product components' },
  { id: 'processes', label: 'Processes', desc: 'Manage factory processes' },
  { id: 'library', label: 'TDS Library', desc: 'Saved sheets archive & history' },
  { id: 'images', label: 'Article Artwork', desc: 'Silhouette & photo gallery' },
  { id: 'trash', label: 'Trash Bin', desc: 'Soft-deleted documents & materials' },
];

const THEME_PALETTES = [
  { name: 'Forest Green (Default TDS)', color: '#195b24' },
  { name: 'Deep Emerald', color: '#064e3b' },
  { name: 'Classic Navy Blue', color: '#1e3a8a' },
  { name: 'Slate Industrial Black', color: '#18181b' },
  { name: 'Crimson Wine', color: '#881337' },
  { name: 'Petrol Teal', color: '#115e59' },
  { name: 'Royal Indigo', color: '#3730a3' },
  { name: 'Dark Bronze Amber', color: '#78350f' },
];

export function AdminPanelView({
  appUsers,
  onUpdateAppUsers,
  savedDocuments,
  onUpdateSavedDocuments,
  materials,
  onUpdateMaterials,
  bodyParts,
  onUpdateBodyParts,
  processes,
  onUpdateProcesses,
  customers,
  onUpdateCustomers,
  categories,
  onUpdateCategories,
  banners,
  onUpdateBanners,
  settings,
  onUpdateSettings,
  currentDocument,
  onUpdateDocument,
  auditLogs,
  onAddAuditLog,
  onClearAuditLogs,
  onSoftDeleteSavedDoc,
  onRestoreSavedDoc,
  onPermanentDeleteSavedDoc,
  onTabChange,
  initialSection,
  onSectionChange,
  autoOpenAddUser,
  onResetAutoOpenAddUser,
}: AdminPanelViewProps) {
  const { userProfile, isAdmin, setShowAuthModal } = useAuth();
  const [activeSection, setActiveSection] = useState<AdminSection>(initialSection || 'users');

  // Unified confirmation state
  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    isDanger?: boolean;
    confirmLabel?: string;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // Update parent if active section changes
  React.useEffect(() => {
    if (onSectionChange) {
      onSectionChange(activeSection);
    }
  }, [activeSection, onSectionChange]);

  // Handle external nav changes to this component
  React.useEffect(() => {
    if (initialSection && initialSection !== activeSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);

  // User Management State
  const [userSearch, setUserSearch] = useState('');
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [showPasswordMap, setShowPasswordMap] = useState<Record<string, boolean>>({});
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [showFormPin, setShowFormPin] = useState(false);

  React.useEffect(() => {
    if (autoOpenAddUser) {
      handleOpenAddUser();
      if (onResetAutoOpenAddUser) {
        onResetAutoOpenAddUser();
      }
    }
  }, [autoOpenAddUser]);

  // Add / Edit User Form State
  const [userForm, setUserForm] = useState<{
    id?: string;
    email: string;
    username: string;
    displayName: string;
    role: UserRole;
    password: string;
    pin: string;
    status: 'active' | 'suspended';
    assignedModules: string[];
    permissions: UserPermissions;
  }>({
    email: '',
    username: '',
    displayName: '',
    role: 'user',
    password: '',
    pin: '1234',
    status: 'active',
    assignedModules: ['dashboard', 'tds', 'materials', 'library'],
    permissions: {
      canAdd: false,
      canEdit: false,
      canDelete: false,
      canRestore: false,
      canPermanentDelete: false,
    },
  });

  // Global Settings state
  const [localSettings, setLocalSettings] = useState<AppSettings>(() => ({ ...settings }));
  const [selectedColor, setSelectedColor] = useState(() => currentDocument.themeColor || settings.themeColor);

  React.useEffect(() => {
    setLocalSettings({ ...settings });
  }, [settings]);

  React.useEffect(() => {
    setSelectedColor(currentDocument.themeColor || settings.themeColor);
  }, [currentDocument.themeColor, settings.themeColor]);

  const handleApplyColor = (color: string) => {
    setSelectedColor(color);
    onUpdateDocument({ ...currentDocument, themeColor: color });
    onUpdateSettings({ ...settings, themeColor: color });
    onAddAuditLog({
      userEmail: userProfile?.email || 'System Admin',
      userRole: 'ADMIN',
      module: 'Settings',
      action: 'THEME_COLOR_CHANGED',
      details: `Changed application section header ribbon color to ${color}`,
      severity: 'info',
    });
  };

  const handleSaveSettings = () => {
    onUpdateSettings(localSettings);
    onUpdateDocument({ ...currentDocument, themeColor: selectedColor });
    onAddAuditLog({
      userEmail: userProfile?.email || 'System Admin',
      userRole: 'ADMIN',
      module: 'Settings',
      action: 'SETTINGS_SAVED',
      details: `Updated default company/factory name to "${localSettings.companyName}" and customer to "${localSettings.defaultCustomerName}"`,
      severity: 'info',
    });
    alert('Settings applied successfully! All operational modules updated.');
  };

  const handleResetDocument = () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Reset Active TDS',
      message: 'Are you sure you want to reset the active TDS editor sheet to a fresh factory template? All currently typed rows will reset and be permanently lost.',
      confirmLabel: 'Reset Sheet',
      isDanger: true,
      onConfirm: () => {
        const fresh = createDefaultTdsDocument();
        fresh.themeColor = selectedColor;
        onUpdateDocument(fresh);
        onAddAuditLog({
          userEmail: userProfile?.email || 'System Admin',
          userRole: 'ADMIN',
          module: 'Settings',
          action: 'TDS_RESET',
          details: `Reset active TDS editor sheet to fresh factory template`,
          severity: 'warning',
        });
        alert('Active TDS editor sheet has been reset to factory default template.');
      },
    });
  };

  // Backup & Snapshots State
  const [snapshots, setSnapshots] = useState<SystemSnapshot[]>(() => getSystemSnapshots());
  const [snapshotSuccessMsg, setSnapshotSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsedBackup, setParsedBackup] = useState<any | null>(null);

  // Audit Logs Filter State
  const [auditSearch, setAuditSearch] = useState('');
  const [auditFilterModule, setAuditFilterModule] = useState<string>('all');

  // SECURITY CHECK: Strictly gate access to Admin
  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto my-16 p-8 bg-white border border-rose-200 rounded-3xl shadow-lg text-center space-y-5 animate-in fade-in">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto shadow-inner">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-black text-neutral-900 tracking-tight">Admin Authorization Required</h2>
          <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
            You are currently signed in as <strong className="text-neutral-800">{userProfile.email}</strong> with role{' '}
            <span className="font-extrabold text-rose-600 uppercase">[{userProfile.role}]</span>.
            This Admin Panel contains sensitive user credentials, permissions, and disaster recovery controls.
          </p>
        </div>
        <div className="p-3 bg-neutral-50 rounded-2xl border border-neutral-200/80 text-left text-xs space-y-1">
          <p className="font-bold text-neutral-700 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-neutral-400" /> Access Policy
          </p>
          <p className="text-neutral-500 text-[11px]">
            Only registered Administrator accounts can configure users, passwords, access matrices, and recovery snapshots.
          </p>
        </div>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onTabChange('dashboard')}
            className="px-4 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Return to Dashboard
          </button>
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            Sign In with Admin Account
          </button>
        </div>
      </div>
    );
  }

  // Handle generate random secure password
  const handleGenerateSecurePassword = () => {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+~}{[]:;?><';
    let newPassword = '';
    for (let i = 0; i < 14; i++) {
      newPassword += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setUserForm(prev => ({ ...prev, password: newPassword }));
    setShowFormPassword(true);
  };

  // Handle open Add User Modal
  const handleOpenAddUser = () => {
    setShowFormPassword(false);
    setShowFormPin(false);
    setUserForm({
      email: '',
      username: '',
      displayName: '',
      role: 'user',
      password: '',
      pin: '1234',
      status: 'active',
      assignedModules: ['dashboard', 'tds', 'materials', 'library'],
      permissions: {
        canAdd: false,
        canEdit: false,
        canDelete: false,
        canRestore: false,
        canPermanentDelete: false,
      },
    });
    setEditingUser(null);
    setIsAddUserModalOpen(true);
  };

  // Handle open Edit User Modal
  const handleOpenEditUser = (user: AppUser) => {
    setShowFormPassword(false);
    setShowFormPin(false);
    setEditingUser(user);
    setUserForm({
      id: user.id,
      email: user.email,
      username: user.username || '',
      displayName: user.displayName,
      role: user.role,
      password: '', // Explicitly clear password field on edit
      pin: user.pin || '1234',
      status: user.status,
      assignedModules: user.assignedModules || ['dashboard', 'tds'],
      permissions: {
        canAdd: user.permissions?.canAdd ?? (user.role === 'admin'),
        canEdit: user.permissions?.canEdit ?? (user.role === 'admin'),
        canDelete: user.permissions?.canDelete ?? (user.role === 'admin'),
        canRestore: user.permissions?.canRestore ?? (user.role === 'admin'),
        canPermanentDelete: user.permissions?.canPermanentDelete ?? (user.role === 'admin'),
      },
    });
    setIsAddUserModalOpen(true);
  };

  // Handle Save User
  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userForm.email.trim() || !userForm.displayName.trim()) {
      alert('Email and Name are required.');
      return;
    }

    if (!userForm.username.trim()) {
      alert('Username is required for R&D and credentials authentication.');
      return;
    }

    // Role enforcement on permanent delete: ONLY Admin can ever have canPermanentDelete!
    const sanitizedPermissions: UserPermissions = {
      canAdd: userForm.role === 'admin' ? userForm.permissions.canAdd : userForm.permissions.canAdd === true,
      canEdit: userForm.role === 'admin' ? userForm.permissions.canEdit : userForm.permissions.canEdit === true,
      canDelete: userForm.role === 'admin' ? userForm.permissions.canDelete : userForm.permissions.canDelete === true,
      canRestore: userForm.role === 'admin' ? userForm.permissions.canRestore : userForm.permissions.canRestore === true,
      canPermanentDelete: userForm.role === 'admin',
    };
    const sanitizedModules = userForm.role === 'admin'
      ? userForm.assignedModules
      : userForm.assignedModules.filter((module) => module !== 'admin' && module !== 'settings');

    let hashedPassword = editingUser ? (editingUser.password || '') : '';
    const hasNewPassword = userForm.password && userForm.password.trim() !== '' && userForm.password !== '••••••••';
    if (hasNewPassword) {
      hashedPassword = await hashPassword(userForm.password);
    } else if (!editingUser) {
      // Default fallback for new users if password left blank
      hashedPassword = await hashPassword('rndpassword');
    }

    if (editingUser) {
      // Update existing
      const updated = appUsers.map((u) => {
        if (u.id === editingUser.id) {
          return {
            ...u,
            displayName: userForm.displayName.trim(),
            email: userForm.email.trim(),
            username: userForm.username.trim(),
            role: userForm.role,
            status: userForm.status,
            assignedModules: sanitizedModules,
            permissions: sanitizedPermissions,
            pin: userForm.pin,
            password: hashedPassword,
          };
        }
        return u;
      });
      await onUpdateAppUsers(updated);
      onAddAuditLog({
        userEmail: userProfile.email,
        userRole: 'ADMIN',
        module: 'User',
        action: 'USER_UPDATED',
        details: `Updated user account "${userForm.email}" (${userForm.role.toUpperCase()})`,
        severity: 'info',
      });
    } else {
      // Create new
      const newUser: AppUser = {
        id: `user-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        email: userForm.email.trim(),
        username: userForm.username.trim(),
        displayName: userForm.displayName.trim(),
        role: userForm.role,
        status: userForm.status,
        assignedModules: sanitizedModules,
        permissions: sanitizedPermissions,
        createdAt: new Date().toISOString(),
        lastLogin: 'Never',
        pin: userForm.pin || '1234',
        password: hashedPassword,
      };
      const updated = [...appUsers, newUser];
      await onUpdateAppUsers(updated);
      onAddAuditLog({
        userEmail: userProfile.email,
        userRole: 'ADMIN',
        module: 'User',
        action: 'USER_CREATED',
        details: `Created new user account "${newUser.email}" with role ${newUser.role.toUpperCase()}`,
        severity: 'info',
      });
    }

    setIsAddUserModalOpen(false);
  };

  // Handle Delete User
  const handleDeleteUser = (user: AppUser) => {
    if (user.email === userProfile.email) {
      alert('You cannot delete your own active Administrator account.');
      return;
    }
    setConfirmConfig({
      isOpen: true,
      title: 'Remove User Account',
      message: `Are you sure you want to permanently remove the user "${user.displayName}" (${user.email})? This user will lose all access immediately.`,
      confirmLabel: 'Remove User',
      isDanger: true,
      onConfirm: () => {
        const updated = appUsers.filter((u) => u.id !== user.id);
        onUpdateAppUsers(updated);
        onAddAuditLog({
          userEmail: userProfile.email,
          userRole: 'ADMIN',
          module: 'User',
          action: 'USER_DELETED',
          details: `Removed user account "${user.email}"`,
          severity: 'warning',
        });
      },
    });
  };

  // Toggle user status active/suspended
  const handleToggleStatus = (user: AppUser) => {
    if (user.email === userProfile.email) {
      alert('You cannot suspend your own Administrator account.');
      return;
    }
    const newStatus = user.status === 'active' ? 'suspended' : 'active';
    const updated = appUsers.map((u) => (u.id === user.id ? { ...u, status: newStatus as 'active' | 'suspended' } : u));
    onUpdateAppUsers(updated);
    onAddAuditLog({
      userEmail: userProfile.email,
      userRole: 'ADMIN',
      module: 'User',
      action: 'STATUS_TOGGLED',
      details: `Set status of "${user.email}" to ${newStatus.toUpperCase()}`,
      severity: newStatus === 'suspended' ? 'warning' : 'info',
    });
  };

  // Create Instant Backup Snapshot
  const handleCreateSnapshot = () => {
    const counts = {
      savedDocuments: savedDocuments.length,
      materials: materials.length,
      bodyParts: bodyParts.length,
      processes: processes.length,
      customers: customers.length,
      users: appUsers.length,
    };

    const snapshotData = {
      savedDocuments,
      materials,
      bodyParts,
      processes,
      customers,
      categories,
      banners,
      settings,
      appUsers,
    };

    const updatedSnapshots = addSystemSnapshot({
      name: `Snapshot - ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      description: `Complete system backup by ${userProfile.email}`,
      createdBy: userProfile.email,
      counts,
      data: snapshotData,
    });

    setSnapshots(updatedSnapshots);
    setSnapshotSuccessMsg('New System Snapshot created and stored securely.');
    setTimeout(() => setSnapshotSuccessMsg(null), 4000);

    onAddAuditLog({
      userEmail: userProfile.email,
      userRole: 'ADMIN',
      module: 'Backup',
      action: 'BACKUP_CREATED',
      details: `Created system snapshot (${counts.savedDocuments} TDS, ${counts.materials} Materials, ${counts.users} Users)`,
      severity: 'info',
    });
  };

  // Restore from System Snapshot
  const handleRestoreSnapshot = (snapshot: SystemSnapshot) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Restore System Snapshot',
      message: `Are you sure you want to restore the system state from "${snapshot.name}" (${new Date(snapshot.timestamp).toLocaleString()})?\n\nThis will safely restore:\n• ${snapshot.counts?.savedDocuments ?? 0} TDS Documents\n• ${snapshot.counts?.materials ?? 0} Materials\n• Settings, Product Components & Customers\n\nExisting active records will be rolled back to this snapshot. This action cannot be easily undone.`,
      confirmLabel: 'Restore Snapshot',
      isDanger: true,
      onConfirm: () => {
        if (snapshot.data.savedDocuments) onUpdateSavedDocuments(snapshot.data.savedDocuments);
        if (snapshot.data.materials) onUpdateMaterials(snapshot.data.materials);
        if (snapshot.data.bodyParts) onUpdateBodyParts(snapshot.data.bodyParts);
        if (snapshot.data.processes) onUpdateProcesses(snapshot.data.processes);
        if (snapshot.data.customers) onUpdateCustomers(snapshot.data.customers);
        if (snapshot.data.categories) onUpdateCategories(snapshot.data.categories);
        if (snapshot.data.banners) onUpdateBanners(snapshot.data.banners);
        if (snapshot.data.settings) onUpdateSettings(snapshot.data.settings);
        if (snapshot.data.appUsers) onUpdateAppUsers(snapshot.data.appUsers);

        setSnapshotSuccessMsg(`System successfully restored to snapshot "${snapshot.name}".`);
        setTimeout(() => setSnapshotSuccessMsg(null), 5000);

        onAddAuditLog({
          userEmail: userProfile.email,
          userRole: 'ADMIN',
          module: 'Backup',
          action: 'BACKUP_RESTORED',
          details: `Restored system state from snapshot "${snapshot.name}"`,
          severity: 'warning',
        });
      },
    });
  };

  // Download JSON Backup
  const handleDownloadFullBackup = () => {
    const backupData = {
      version: '7.0',
      system: 'Spogen TDS Studio Complete Snapshot',
      exportedAt: new Date().toISOString(),
      exportedBy: userProfile.email,
      counts: {
        savedDocuments: savedDocuments.length,
        materials: materials.length,
        bodyParts: bodyParts.length,
        processes: processes.length,
        customers: customers.length,
        categories: categories.length,
        users: appUsers.length,
      },
      data: {
        savedDocuments,
        materials,
        bodyParts,
        processes,
        customers,
        categories,
        banners,
        settings,
        appUsers,
      },
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Spogen_TDS_System_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);

    onAddAuditLog({
      userEmail: userProfile.email,
      userRole: 'ADMIN',
      module: 'Backup',
      action: 'BACKUP_DOWNLOADED',
      details: 'Exported complete database JSON archive',
      severity: 'info',
    });
  };

  // Upload JSON Backup
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (!json.data) {
          alert('Invalid backup file format: Missing root data payload.');
          return;
        }
        setParsedBackup(json);
      } catch (err) {
        alert('Failed to parse JSON backup file. Please verify file integrity.');
      }
    };
    reader.readAsText(file);
  };

  // Confirm Restore from Uploaded JSON
  const handleConfirmFileRestore = () => {
    if (!parsedBackup?.data) return;

    setConfirmConfig({
      isOpen: true,
      title: 'Import Database Backup',
      message: 'Are you sure you want to apply this JSON backup file to the live application? This will overwrite or update all live records inside your system, and cannot be easily undone.',
      confirmLabel: 'Apply Backup',
      isDanger: true,
      onConfirm: () => {
        const { data } = parsedBackup;
        if (data.savedDocuments) onUpdateSavedDocuments(data.savedDocuments);
        if (data.materials) onUpdateMaterials(data.materials);
        if (data.bodyParts) onUpdateBodyParts(data.bodyParts);
        if (data.processes) onUpdateProcesses(data.processes);
        if (data.customers) onUpdateCustomers(data.customers);
        if (data.categories) onUpdateCategories(data.categories);
        if (data.banners) onUpdateBanners(data.banners);
        if (data.settings) onUpdateSettings(data.settings);
        if (data.appUsers) onUpdateAppUsers(data.appUsers);

        const countsDoc = parsedBackup.counts?.savedDocuments ?? 0;
        const countsMat = parsedBackup.counts?.materials ?? 0;

        setParsedBackup(null);
        setSnapshotSuccessMsg('System restored successfully from external JSON backup.');
        setTimeout(() => setSnapshotSuccessMsg(null), 5000);

        onAddAuditLog({
          userEmail: userProfile.email,
          userRole: 'ADMIN',
          module: 'Backup',
          action: 'BACKUP_FILE_RESTORED',
          details: `Restored system from uploaded file (${countsDoc} TDS, ${countsMat} materials)`,
          severity: 'warning',
        });
      },
    });
  };

  // Trash filtering: soft-deleted items
  const trashDocs = savedDocuments.filter((d) => d.isDeleted);
  const trashMaterials = materials.filter((m) => m.isDeleted);

  // Filtered users
  const filteredUsers = appUsers.filter((u) => {
    const term = userSearch.toLowerCase();
    return (
      u.email.toLowerCase().includes(term) ||
      u.displayName.toLowerCase().includes(term) ||
      u.role.toLowerCase().includes(term)
    );
  });

  // Filtered audit logs
  const filteredLogs = auditLogs.filter((log) => {
    const term = auditSearch.toLowerCase();
    const matchesTerm =
      log.userEmail.toLowerCase().includes(term) ||
      log.action.toLowerCase().includes(term) ||
      log.details.toLowerCase().includes(term) ||
      log.module.toLowerCase().includes(term);
    const matchesModule = auditFilterModule === 'all' || log.module.toLowerCase() === auditFilterModule.toLowerCase();
    return matchesTerm && matchesModule;
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* Admin Header Bar */}
      <div className="bg-neutral-900 text-white rounded-3xl p-6 shadow-md border border-neutral-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center font-black text-white shadow-md">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black tracking-tight">Enterprise Admin Panel</h1>
              <span className="bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider border border-emerald-500/30">
                Authorized
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              Secure administrative hub: Users & Passwords, Role Access, Data Protection, Trash Bin, and Disaster Recovery
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCreateSnapshot}
            className="px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-xs font-bold flex items-center gap-2 border border-neutral-700 transition-colors cursor-pointer"
            title="Take instant system snapshot"
          >
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            Instant Backup
          </button>
          <button
            type="button"
            onClick={() => onTabChange('dashboard')}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            Exit to Dashboard
          </button>
        </div>
      </div>

      {/* Snapshot Toast notification */}
      {snapshotSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-2xl text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{snapshotSuccessMsg}</span>
        </div>
      )}

      {/* Navigation Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-neutral-200">
        <button
          type="button"
          onClick={() => setActiveSection('users')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSection === 'users'
              ? 'bg-neutral-900 text-white shadow-sm'
              : 'bg-white text-neutral-600 hover:bg-neutral-100 border border-neutral-200/80'
          }`}
        >
          <Users className="w-4 h-4 text-emerald-500" />
          <span>Users (Username/Password)</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-neutral-800 text-neutral-300">
            {appUsers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('permissions')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSection === 'permissions'
              ? 'bg-neutral-900 text-white shadow-sm'
              : 'bg-white text-neutral-600 hover:bg-neutral-100 border border-neutral-200/80'
          }`}
        >
          <Sliders className="w-4 h-4 text-blue-500" />
          <span>Roles & Section Access (Permissions)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('trash')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSection === 'trash'
              ? 'bg-neutral-900 text-white shadow-sm'
              : 'bg-white text-neutral-600 hover:bg-neutral-100 border border-neutral-200/80'
          }`}
        >
          <Trash2 className="w-4 h-4 text-rose-500" />
          <span>Trash/Recovery</span>
          {(trashDocs.length > 0 || trashMaterials.length > 0) && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-600 text-white font-bold">
              {trashDocs.length + trashMaterials.length}
            </span>
          )}
        </button>
      </div>

      {/* SECTION 1: USERS & PASSWORDS */}
      {activeSection === 'users' && (
        <div className="space-y-6">
          {/* Quick Metrics & Actions Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-neutral-200/80 shadow-xs">
              <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Total User Accounts</span>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-2xl font-black text-neutral-900">{appUsers.length}</span>
                <span className="text-xs font-bold text-emerald-600">
                  {appUsers.filter((u) => u.status === 'active').length} Active
                </span>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-neutral-200/80 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Create Account</span>
                <p className="text-xs text-neutral-600 font-medium">Add new team member</p>
              </div>
              <button
                type="button"
                onClick={handleOpenAddUser}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" /> Add User
              </button>
            </div>
          </div>

          {/* User Search & Filter */}
          <div className="bg-white rounded-2xl border border-neutral-200/80 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by name, email, or role..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900 transition-all"
              />
            </div>
            <div className="text-xs text-neutral-500 font-medium">
              Showing <strong>{filteredUsers.length}</strong> of {appUsers.length} users
            </div>
          </div>

          {/* Users Table */}
          <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-neutral-50/80 border-b border-neutral-200/80 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Password / Security PIN</th>
                    <th className="py-3 px-4">CRUD Permissions</th>
                    <th className="py-3 px-4">Assigned Modules</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs text-neutral-700">
                  {filteredUsers.map((u) => {
                    const isCurrentUser = u.email === userProfile.email;
                    const isPwdVisible = showPasswordMap[u.id];

                    return (
                      <tr key={u.id} className="hover:bg-neutral-50/60 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-neutral-100 text-neutral-700 font-bold flex items-center justify-center text-xs border border-neutral-200">
                              {u.displayName.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-neutral-900 flex items-center gap-1.5">
                                {u.displayName}
                                {isCurrentUser && (
                                  <span className="text-[9px] bg-emerald-100 text-emerald-800 font-extrabold px-1.5 py-0.2 rounded">
                                    YOU
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-neutral-500">{u.email}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider ${
                              u.role === 'admin'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : u.role === 'rnd'
                                ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                : 'bg-neutral-100 text-neutral-700 border border-neutral-200'
                            }`}
                          >
                            <Shield className="w-3 h-3" /> {u.role}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs bg-neutral-100 px-2 py-1 rounded-md text-neutral-800 border border-neutral-200">
                              {isPwdVisible ? u.password || 'Spogen#2026' : '••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setShowPasswordMap((prev) => ({
                                  ...prev,
                                  [u.id]: !prev[u.id],
                                }))
                              }
                              className="p-1 text-neutral-400 hover:text-neutral-700 rounded transition-colors"
                              title={isPwdVisible ? 'Hide credentials' : 'Show credentials (Admin)'}
                            >
                              {isPwdVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            {u.pin && (
                              <span className="text-[10px] text-neutral-400 font-mono" title="PIN">
                                PIN: {u.pin}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                u.permissions?.canAdd || u.role === 'admin' || u.role === 'rnd'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-neutral-100 text-neutral-400 line-through'
                              }`}
                              title="Add / Create Data"
                            >
                              Add
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                u.permissions?.canEdit || u.role === 'admin' || u.role === 'rnd'
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-neutral-100 text-neutral-400 line-through'
                              }`}
                              title="Edit Data"
                            >
                              Edit
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                u.permissions?.canDelete || u.role === 'admin' || u.role === 'rnd'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-neutral-100 text-neutral-400 line-through'
                              }`}
                              title="Soft Delete to Trash"
                            >
                              Delete
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                u.permissions?.canRestore || u.role === 'admin'
                                  ? 'bg-purple-50 text-purple-700'
                                  : 'bg-neutral-100 text-neutral-400 line-through'
                              }`}
                              title="Restore from Trash"
                            >
                              Restore
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                u.role === 'admin'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-neutral-100 text-neutral-300 line-through'
                              }`}
                              title="Permanent Deletion (Admin Only)"
                            >
                              Perm. Delete
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1 flex-wrap max-w-xs">
                            {(u.assignedModules || ['dashboard', 'tds']).slice(0, 4).map((mod) => (
                              <span
                                key={mod}
                                className="bg-neutral-100 text-neutral-700 px-1.5 py-0.5 rounded text-[10px] font-medium"
                              >
                                {mod}
                              </span>
                            ))}
                            {(u.assignedModules || []).length > 4 && (
                              <span className="text-[10px] text-neutral-400 font-bold">
                                +{(u.assignedModules || []).length - 4} more
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(u)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold cursor-pointer transition-colors ${
                              u.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                          >
                            {u.status === 'active' ? '● Active' : '○ Suspended'}
                          </button>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditUser(u)}
                              className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                              title="Edit Permissions & Password"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {!isCurrentUser && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                title="Remove User"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: ROLES & MODULE PERMISSIONS MATRIX */}
      {activeSection === 'permissions' && (
        <div className="space-y-6">
          {/* Role Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Admin Card */}
            <div className="bg-white rounded-3xl border-2 border-emerald-500/30 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black">
                  <Shield className="w-5 h-5" />
                </div>
                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase">
                  Full Authority
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-neutral-900">Administrator</h3>
                <p className="text-xs text-neutral-500 mt-1">
                  Complete authority over all system operations, security, users, and disaster recovery.
                </p>
              </div>
              <div className="space-y-1.5 text-xs text-neutral-600 pt-2 border-t border-neutral-100">
                <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                  <Check className="w-4 h-4 shrink-0" /> Full Access to Admin Panel
                </div>
                <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                  <Check className="w-4 h-4 shrink-0" /> Permanent Deletion (Admin Only)
                </div>
                <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                  <Check className="w-4 h-4 shrink-0" /> Manage Users & Passwords
                </div>
                <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                  <Check className="w-4 h-4 shrink-0" /> System Backup & Disaster Recovery
                </div>
                <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                  <Check className="w-4 h-4 shrink-0" /> Restore Soft-Deleted Items
                </div>
              </div>
            </div>

            {/* R&D Specialist Card */}
            <div className="bg-white rounded-3xl border border-blue-200 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-800 flex items-center justify-center font-black">
                  <FileText className="w-5 h-5" />
                </div>
                <span className="bg-blue-100 text-blue-800 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase">
                  Technical Core
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-neutral-900">R&D Developer / Specialist</h3>
                <p className="text-xs text-neutral-500 mt-1">
                  Responsible for creating technical specifications, formulas, materials, and processes.
                </p>
              </div>
              <div className="space-y-1.5 text-xs text-neutral-600 pt-2 border-t border-neutral-100">
                <div className="flex items-center gap-2 text-blue-700 font-semibold">
                  <Check className="w-4 h-4 shrink-0" /> Create & Edit TDS Documents
                </div>
                <div className="flex items-center gap-2 text-blue-700 font-semibold">
                  <Check className="w-4 h-4 shrink-0" /> Manage Materials Library Catalog
                </div>
                <div className="flex items-center gap-2 text-blue-700 font-semibold">
                  <Check className="w-4 h-4 shrink-0" /> Soft Delete to Trash Bin
                </div>
                <div className="flex items-center gap-2 text-rose-600 font-semibold">
                  <X className="w-4 h-4 shrink-0" /> No Permanent Deletion
                </div>
                <div className="flex items-center gap-2 text-rose-600 font-semibold">
                  <X className="w-4 h-4 shrink-0" /> No Access to Admin Panel
                </div>
              </div>
            </div>

            {/* Standard User Card */}
            <div className="bg-white rounded-3xl border border-neutral-200 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-2xl bg-neutral-100 text-neutral-700 flex items-center justify-center font-black">
                  <Users className="w-5 h-5" />
                </div>
                <span className="bg-neutral-100 text-neutral-700 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase">
                  Standard Operator
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-neutral-900">Standard User / Viewer</h3>
                <p className="text-xs text-neutral-500 mt-1">
                  Read and execute assigned factory tasks based on customized module grants.
                </p>
              </div>
              <div className="space-y-1.5 text-xs text-neutral-600 pt-2 border-t border-neutral-100">
                <div className="flex items-center gap-2 text-neutral-700 font-semibold">
                  <Check className="w-4 h-4 shrink-0" /> View Assigned Modules
                </div>
                <div className="flex items-center gap-2 text-neutral-700 font-semibold">
                  <Check className="w-4 h-4 shrink-0" /> Add/Edit only if granted by Admin
                </div>
                <div className="flex items-center gap-2 text-rose-600 font-semibold">
                  <X className="w-4 h-4 shrink-0" /> No Deletions without grant
                </div>
                <div className="flex items-center gap-2 text-rose-600 font-semibold">
                  <X className="w-4 h-4 shrink-0" /> No Permanent Deletion
                </div>
                <div className="flex items-center gap-2 text-rose-600 font-semibold">
                  <X className="w-4 h-4 shrink-0" /> No Access to Admin Panel
                </div>
              </div>
            </div>
          </div>

          {/* Module Access & CRUD Control Matrix */}
          <div className="bg-white rounded-3xl border border-neutral-200/80 p-6 shadow-xs space-y-4">
            <h3 className="text-base font-black text-neutral-900">System Modules & Security Boundaries</h3>
            <p className="text-xs text-neutral-500">
              The table below summarizes module availability and permanent deletion enforcement across the app.
            </p>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    <th className="py-3 px-4">Module Name</th>
                    <th className="py-3 px-4">Admin Role</th>
                    <th className="py-3 px-4">Permanent Deletion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-neutral-700">
                  {ALL_SYSTEM_MODULES.map((mod) => (
                    <tr key={mod.id} className="hover:bg-neutral-50/50">
                      <td className="py-3 px-4 font-bold text-neutral-900">
                        {mod.label}
                        <div className="text-[11px] text-neutral-400 font-normal">{mod.desc}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded">Full Access</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-rose-700 font-extrabold bg-rose-50 px-2 py-0.5 rounded flex items-center gap-1 w-fit">
                          <Lock className="w-3 h-3" /> Admin Only
                        </span>
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-emerald-50/40">
                    <td className="py-3 px-4 font-black text-emerald-950">
                      Admin Panel (This Screen)
                      <div className="text-[11px] text-emerald-700 font-normal">Passwords, Security & Disaster Recovery</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-emerald-800 font-extrabold bg-emerald-200 px-2.5 py-0.5 rounded">
                        Strict Access
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-neutral-400 font-medium">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: TRASH & SOFT DELETION RECOVERY */}
      {activeSection === 'trash' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-neutral-200/80 p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-black text-neutral-900">Trash Bin & Data Recovery</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Items deleted by users are safely moved to Trash rather than destroyed. As Administrator, you can
                  Restore or Permanently Delete them.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onTabChange('trash')}
                  className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  Open Full Trash View
                </button>
              </div>
            </div>

            {/* Trash Items List */}
            {trashDocs.length === 0 && trashMaterials.length === 0 ? (
              <div className="text-center py-12 bg-neutral-50 rounded-2xl border border-dashed border-neutral-200 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <h4 className="text-sm font-bold text-neutral-800">Trash Bin is Empty</h4>
                <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                  No soft-deleted records currently in trash. Active TDS documents and materials are protected.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {trashDocs.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                      Soft-Deleted TDS Documents ({trashDocs.length})
                    </h4>
                    <div className="divide-y divide-neutral-100 border border-neutral-200/80 rounded-2xl overflow-hidden">
                      {trashDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-4 bg-white flex flex-wrap items-center justify-between gap-3 hover:bg-neutral-50/80 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div>
                              <h5 className="font-bold text-xs text-neutral-900">{doc.title}</h5>
                              <p className="text-[11px] text-neutral-400">
                                Article: {(doc.metadata || []).find((m) => m.label.includes('ARTICLE'))?.value || '—'} •
                                Modified: {new Date(doc.lastModified).toLocaleDateString()}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onRestoreSavedDoc(doc);
                                onAddAuditLog({
                                  userEmail: userProfile.email,
                                  userRole: 'ADMIN',
                                  module: 'TDS',
                                  action: 'RESTORE',
                                  details: `Admin restored TDS "${doc.title}" from Trash`,
                                  severity: 'info',
                                });
                              }}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Restore
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmConfig({
                                  isOpen: true,
                                  title: 'Permanently Erase TDS Document',
                                  message: `Are you sure you want to permanently erase the TDS document "${doc.title}"? This will completely destroy all associated sheet data from the database and cannot be undone.`,
                                  confirmLabel: 'Delete Forever',
                                  isDanger: true,
                                  onConfirm: () => {
                                    onPermanentDeleteSavedDoc(doc.id);
                                    onAddAuditLog({
                                      userEmail: userProfile.email,
                                      userRole: 'ADMIN',
                                      module: 'TDS',
                                      action: 'PERMANENT_DELETE',
                                      details: `Admin permanently erased TDS "${doc.title}"`,
                                      severity: 'danger',
                                    });
                                  },
                                });
                              }}
                              className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Permanent Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {trashMaterials.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                      Soft-Deleted Materials ({trashMaterials.length})
                    </h4>
                    <div className="divide-y divide-neutral-100 border border-neutral-200/80 rounded-2xl overflow-hidden">
                      {trashMaterials.map((mat) => (
                        <div
                          key={mat.id}
                          className="p-4 bg-white flex flex-wrap items-center justify-between gap-3 hover:bg-neutral-50/80 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
                              <Layers className="w-4 h-4" />
                            </div>
                            <div>
                              <h5 className="font-bold text-xs text-neutral-900">[{mat.code}] {mat.name}</h5>
                              <p className="text-[11px] text-neutral-400">
                                Category: {mat.category || '—'} • Supplier: {mat.supplier || '—'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const updated = materials.map(m => m.id === mat.id ? { ...m, isDeleted: false } : m);
                                onUpdateMaterials(updated);
                                onAddAuditLog({
                                  userEmail: userProfile.email,
                                  userRole: 'ADMIN',
                                  module: 'Material',
                                  action: 'RESTORE',
                                  details: `Admin restored Material "${mat.name}" (${mat.code}) from Trash`,
                                  severity: 'info',
                                });
                              }}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Restore
                            </button>
                             <button
                              type="button"
                              onClick={() => {
                                setConfirmConfig({
                                  isOpen: true,
                                  title: 'Permanently Erase Material',
                                  message: `Are you sure you want to permanently erase the material "${mat.name}" (${mat.code})? This will completely destroy the record from the database and cannot be undone.`,
                                  confirmLabel: 'Delete Forever',
                                  isDanger: true,
                                  onConfirm: () => {
                                    const updated = materials.filter(m => m.id !== mat.id);
                                    onUpdateMaterials(updated);
                                    onAddAuditLog({
                                      userEmail: userProfile.email,
                                      userRole: 'ADMIN',
                                      module: 'Material',
                                      action: 'PERMANENT_DELETE',
                                      details: `Admin permanently erased Material "${mat.name}" (${mat.code})`,
                                      severity: 'danger',
                                    });
                                  },
                                });
                              }}
                              className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Permanent Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: BACKUPS & DISASTER RECOVERY */}
      {activeSection === 'backup' && (
        <div className="space-y-6">
          {/* Action Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Create Snapshot */}
            <div className="bg-white rounded-3xl border border-neutral-200/80 p-6 shadow-xs space-y-4">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-neutral-900">Instant Snapshot</h3>
                <p className="text-xs text-neutral-500 mt-1">
                  Saves a complete snapshot of all active TDS, materials, product components, customers, and users in internal storage.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateSnapshot}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Database className="w-4 h-4" /> Create Snapshot Now
              </button>
            </div>

            {/* Export JSON File */}
            <div className="bg-white rounded-3xl border border-neutral-200/80 p-6 shadow-xs space-y-4">
              <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-800 flex items-center justify-center font-bold">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-neutral-900">Export JSON Backup</h3>
                <p className="text-xs text-neutral-500 mt-1">
                  Download an offline full-database JSON file to your computer for long-term archiving and disaster recovery.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadFullBackup}
                className="w-full py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" /> Download .JSON Archive
              </button>
            </div>

            {/* Upload & Restore */}
            <div className="bg-white rounded-3xl border border-neutral-200/80 p-6 shadow-xs space-y-4">
              <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-800 flex items-center justify-center font-bold">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-neutral-900">Restore from File</h3>
                <p className="text-xs text-neutral-500 mt-1">
                  Upload a previously saved JSON backup file to restore database records with safety checks.
                </p>
              </div>
              <input
                type="file"
                ref={fileInputRef}
                accept=".json"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" /> Choose JSON File
              </button>
            </div>
          </div>

          {/* Parsed External File Preview */}
          {parsedBackup && (
            <div className="bg-amber-50 border border-amber-200 rounded-3xl p-6 space-y-4 animate-in fade-in">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0" />
                  <div>
                    <h4 className="font-black text-sm text-neutral-900">Backup File Ready for Restoration</h4>
                    <p className="text-xs text-neutral-600">
                      Exported on {new Date(parsedBackup.exportedAt || Date.now()).toLocaleString()} by{' '}
                      {parsedBackup.exportedBy || 'Administrator'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setParsedBackup(null)}
                  className="p-1 text-neutral-400 hover:text-neutral-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-white/80 p-4 rounded-2xl border border-amber-200/60">
                <div>
                  <span className="text-neutral-400 block">TDS Documents</span>
                  <strong className="text-neutral-900">{parsedBackup.data?.savedDocuments?.length ?? 0}</strong>
                </div>
                <div>
                  <span className="text-neutral-400 block">Materials</span>
                  <strong className="text-neutral-900">{parsedBackup.data?.materials?.length ?? 0}</strong>
                </div>
                <div>
                  <span className="text-neutral-400 block">Customers</span>
                  <strong className="text-neutral-900">{parsedBackup.data?.customers?.length ?? 0}</strong>
                </div>
                <div>
                  <span className="text-neutral-400 block">Users</span>
                  <strong className="text-neutral-900">{parsedBackup.data?.appUsers?.length ?? 0}</strong>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setParsedBackup(null)}
                  className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 text-neutral-800 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmFileRestore}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Confirm and Restore
                </button>
              </div>
            </div>
          )}
        </div>
      )}





      {/* MODAL: ADD / EDIT USER DIALOG */}
      {isAddUserModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] p-6 shadow-2xl border border-neutral-200 space-y-5 animate-in zoom-in-95 duration-150 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-neutral-900">
                    {editingUser ? 'Edit User & Credentials' : 'Create User Account'}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Configure login credentials, role authority, and CRUD permissions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddUserModalOpen(false)}
                className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

             <form onSubmit={handleSaveUser} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 mb-1 uppercase">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={userForm.displayName}
                    onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })}
                    placeholder="e.g. John Doe"
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 mb-1 uppercase">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={userForm.email}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                    placeholder="user@spogen.com"
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 mb-1 uppercase">Username *</label>
                  <input
                    type="text"
                    required
                    value={userForm.username}
                    onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                    placeholder="e.g. rnd_lead"
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 mb-1 uppercase">System Role</label>
                  <select
                    value={userForm.role}
                    onChange={(e) => {
                      const newRole = e.target.value as UserRole;
                      setUserForm({
                        ...userForm,
                        role: newRole,
                        permissions: {
                          canAdd: newRole === 'admin',
                          canEdit: newRole === 'admin',
                          canDelete: newRole === 'admin',
                          canRestore: newRole === 'admin',
                          canPermanentDelete: newRole === 'admin',
                        },
                      });
                    }}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl font-bold text-neutral-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  >
                    <option value="admin">Admin (Full Control)</option>
                    <option value="rnd">R&D Developer (Technical)</option>
                    <option value="user">Standard User (Operator)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 mb-1 uppercase">Account Status</label>
                  <select
                    value={userForm.status}
                    onChange={(e) => setUserForm({ ...userForm, status: e.target.value as any })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl font-semibold text-neutral-800"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              {/* Password & PIN (Securely masked, with toggle visibility and generator) */}
              <div className="p-3.5 bg-neutral-50 rounded-2xl border border-neutral-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-neutral-700 flex items-center gap-1.5 uppercase">
                    <Lock className="w-3.5 h-3.5 text-neutral-500" /> Security Credentials
                  </span>
                  <button
                    type="button"
                    onClick={handleGenerateSecurePassword}
                    className="text-[10px] font-black uppercase text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100/50 border border-emerald-200 px-2 py-1 rounded-md transition-all cursor-pointer"
                  >
                    Generate Secure
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-500 mb-1">
                      {editingUser ? 'New Password (leave empty to keep)' : 'Initial Password'}
                    </label>
                    <div className="relative">
                      <input
                        type={showFormPassword ? 'text' : 'password'}
                        value={userForm.password}
                        onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                        placeholder={editingUser ? '••••••••' : 'Enter password'}
                        className="w-full pl-3 pr-10 py-1.5 bg-white border border-neutral-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:border-neutral-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowFormPassword(!showFormPassword)}
                        className="absolute right-2 top-1.5 p-1 text-neutral-400 hover:text-neutral-700 rounded transition-colors"
                        title={showFormPassword ? 'Hide password' : 'Show password'}
                      >
                        {showFormPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-500 mb-1">Security PIN (4 digits)</label>
                    <div className="relative">
                      <input
                        type={showFormPin ? 'text' : 'password'}
                        maxLength={6}
                        value={userForm.pin}
                        onChange={(e) => setUserForm({ ...userForm, pin: e.target.value })}
                        placeholder="1234"
                        className="w-full pl-3 pr-10 py-1.5 bg-white border border-neutral-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:border-neutral-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowFormPin(!showFormPin)}
                        className="absolute right-2 top-1.5 p-1 text-neutral-400 hover:text-neutral-700 rounded transition-colors"
                        title={showFormPin ? 'Hide PIN' : 'Show PIN'}
                      >
                        {showFormPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-neutral-400 italic leading-snug">
                  * Credentials are fully encrypted, signed asynchronously with Firebase, and strictly visible only to systems administrators.
                </p>
              </div>

              {/* CRUD Permissions */}
              <div className="p-3 bg-neutral-50 rounded-2xl border border-neutral-200 space-y-2">
                <span className="text-[11px] font-bold text-neutral-700 uppercase block">Action Authority (CRUD)</span>
                <div className="grid grid-cols-2 gap-2 text-neutral-700">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={userForm.permissions.canAdd}
                      onChange={(e) =>
                        setUserForm({
                          ...userForm,
                          permissions: { ...userForm.permissions, canAdd: e.target.checked },
                        })
                      }
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Can Add / Create Data</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={userForm.permissions.canEdit}
                      onChange={(e) =>
                        setUserForm({
                          ...userForm,
                          permissions: { ...userForm.permissions, canEdit: e.target.checked },
                        })
                      }
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>Can Edit Records</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={userForm.permissions.canDelete}
                      onChange={(e) =>
                        setUserForm({
                          ...userForm,
                          permissions: { ...userForm.permissions, canDelete: e.target.checked },
                        })
                      }
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span>Can Soft-Delete to Trash</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={userForm.permissions.canRestore}
                      onChange={(e) =>
                        setUserForm({
                          ...userForm,
                          permissions: { ...userForm.permissions, canRestore: e.target.checked },
                        })
                      }
                      className="rounded text-purple-600 focus:ring-purple-500"
                    />
                    <span>Can Restore from Trash</span>
                  </label>
                </div>

                <div className="pt-2 border-t border-neutral-200/80 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-rose-700 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Permanent Deletion:
                  </span>
                  <span className="font-extrabold text-neutral-500 uppercase">
                    {userForm.role === 'admin' ? 'ENABLED (Admin Only)' : 'LOCKED (Admin Role Required)'}
                  </span>
                </div>
              </div>

              {/* Module Grants */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-neutral-700 uppercase">Assigned Modules</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALL_SYSTEM_MODULES.map((mod) => {
                    const isChecked = userForm.assignedModules.includes(mod.id);
                    return (
                      <label
                        key={mod.id}
                        className={`p-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-neutral-900 text-white border-neutral-900'
                            : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const newMods = e.target.checked
                              ? [...userForm.assignedModules, mod.id]
                              : userForm.assignedModules.filter((m) => m !== mod.id);
                            setUserForm({ ...userForm, assignedModules: newMods });
                          }}
                          className="hidden"
                        />
                        <span className="text-xs font-semibold">{mod.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Modal Buttons */}
              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsAddUserModalOpen(false)}
                  className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        message={confirmConfig.message}
        confirmLabel={confirmConfig.confirmLabel}
        isDanger={confirmConfig.isDanger}
        onConfirm={confirmConfig.onConfirm}
        onCancel={() => setConfirmConfig((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
