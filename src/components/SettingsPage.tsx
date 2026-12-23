import React, { useState, useEffect } from 'react';
import { AppSetting, PackageType, CarrierType, User, HomeEvent } from '../types';
import {
  FileText,
  Save,
  Check,
  Database,
  Truck,
  Box,
  Plus,
  Trash2,
  Copy,
  Lock,
  Sparkles,
  Key,
  Server,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  Eye,
  Building,
  MapPin,
  Printer,
  Zap,
  RefreshCw,
  Wifi,
  WifiOff,
  CheckCircle2,
  ExternalLink,
  Users,
  UserPlus,
  KeyRound,
  Globe,
  Calendar,
  Boxes,
} from 'lucide-react';

import { PackagingRulesConfig } from './PackagingRulesConfig';

function getActiveHomeEvents(settings?: AppSetting): HomeEvent[] {
  const raw = settings?.homeEventsList;
  if (!raw) return [];
  let list: any[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch (e) {
      list = [];
    }
  }
  return list.filter((e) => e && e.isActive !== false && (e.name || e.locationAndDate));
}

import {
  getQZPrinters,
  printTestThermalLabel,
  printTestPackingSlip,
  isQZConnected,
} from '../lib/qzTray';

interface SettingsPageProps {
  settings: AppSetting;
  packages: PackageType[];
  onUpdateSettings: (updated: Partial<AppSetting>) => Promise<void>;
  onCreatePackage: (pkgData: Partial<PackageType>) => Promise<void>;
  onDeletePackage: (id: string) => Promise<void>;
  onToggleAppEnv?: (targetEnv: 'dev' | 'prod') => Promise<void>;
  showToast?: (message: string, type: 'success' | 'error' | 'info') => void;
  onRefreshOrders?: () => void;
  initialSection?: string;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  packages,
  onUpdateSettings,
  onCreatePackage,
  onDeletePackage,
  onToggleAppEnv,
  showToast = () => {},
  onRefreshOrders,
  initialSection,
}) => {
  const [activeSection, setActiveSection] = useState<'returnAddress' | 'carrierDefaults' | 'internationalCustoms' | 'qztray' | 'packingslip' | 'easypost' | 'inventory' | 'packages' | 'packagingRules' | 'mssql' | 'security'>((initialSection as any) || 'returnAddress');

  // Business / FROM Address Form states
  const [companyName, setCompanyName] = useState(settings.companyName || 'BlueCat Bobbins Shipping');
  const [returnName, setReturnName] = useState(settings.returnAddress?.name || 'BlueCat Shipping Dept');
  const [returnCompany, setReturnCompany] = useState(settings.returnAddress?.company || settings.companyName || 'BlueCat Bobbins Shipping');
  const [returnStreet1, setReturnStreet1] = useState(settings.returnAddress?.street1 || '100 Bobbin Way');
  const [returnStreet2, setReturnStreet2] = useState(settings.returnAddress?.street2 || 'Suite 100');
  const [returnCity, setReturnCity] = useState(settings.returnAddress?.city || 'Chicago');
  const [returnState, setReturnState] = useState(settings.returnAddress?.state || 'IL');
  const [returnZip, setReturnZip] = useState(settings.returnAddress?.zip || '60601');
  const [returnCountry, setReturnCountry] = useState(settings.returnAddress?.country || 'US');
  const [returnPhone, setReturnPhone] = useState(settings.returnAddress?.phone || '312-555-0144');

  // Carrier & Rates defaults state
  const [defaultDomesticCarrier, setDefaultDomesticCarrier] = useState<CarrierType>(settings.defaultDomesticCarrier || 'USPS');
  const [defaultDomesticService, setDefaultDomesticService] = useState<string>(settings.defaultDomesticService || 'Priority');
  const [defaultInternationalCarrier, setDefaultInternationalCarrier] = useState<CarrierType>(settings.defaultInternationalCarrier || 'UPS');
  const [defaultInternationalService, setDefaultInternationalService] = useState<string>(settings.defaultInternationalService || 'UPS Worldwide Expedited');

  // International Harmonized System (HS) Harmony Code State
  const [defaultHsTariffCode, setDefaultHsTariffCode] = useState<string>(String(settings.defaultHsTariffCode ?? '610910'));

  useEffect(() => {
    if (settings.defaultHsTariffCode !== undefined && settings.defaultHsTariffCode !== null) {
      setDefaultHsTariffCode(String(settings.defaultHsTariffCode));
    }
  }, [settings.defaultHsTariffCode]);

  // QZ Tray Direct Web Printing states
  const [qzPrinterLabel, setQzPrinterLabel] = useState<string>(settings.qzPrinterLabel || '');
  const [qzPrinterPackingSlip, setQzPrinterPackingSlip] = useState<string>(settings.qzPrinterPackingSlip || '');
  const [qzAutoPrintOnPurchase, setQzAutoPrintOnPurchase] = useState<boolean>(settings.qzAutoPrintOnPurchase || false);
  const [qzSilentPrinting, setQzSilentPrinting] = useState<boolean>(settings.qzSilentPrinting || false);
  const [qzConnected, setQzConnected] = useState<boolean>(false);
  const [qzPrintersList, setQzPrintersList] = useState<string[]>([]);
  const [detectingPrinters, setDetectingPrinters] = useState<boolean>(false);
  const [qzStatusMsg, setQzStatusMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [testingQZ, setTestingQZ] = useState<boolean>(false);

  // Form states
  const [packingSlipContent, setPackingSlipContent] = useState(settings.packingSlipContent || '');
  const [easyPostApiKey, setEasyPostApiKey] = useState(settings.easyPostApiKey || '');
  const [easyPostTestApiKey, setEasyPostTestApiKey] = useState(settings.easyPostTestApiKey || settings.easyPostApiKey || '');
  const [easyPostProdApiKey, setEasyPostProdApiKey] = useState(settings.easyPostProdApiKey || '');
  const [easyPostMode, setEasyPostMode] = useState<'test' | 'production'>(settings.easyPostMode || 'production');
  const [appEnv, setAppEnv] = useState<'dev' | 'prod'>(settings.appEnv || (settings.easyPostMode === 'test' ? 'dev' : 'prod'));
  const [inventoryAppUrl, setInventoryAppUrl] = useState<string>(settings.inventory_app_url || '');

  useEffect(() => {
    if (settings.appEnv) {
      setAppEnv(settings.appEnv);
    }
  }, [settings.appEnv]);

  useEffect(() => {
    if (settings.inventory_app_url !== undefined) {
      setInventoryAppUrl(settings.inventory_app_url || '');
    }
  }, [settings.inventory_app_url]);
  const normalizeHost = (s?: string) =>
    !s || /^sql\d+\.site4now\.net$/i.test(s.trim()) || s.toLowerCase().includes('sql5109')
      ? 'mysql8002.site4now.net'
      : s.trim();
  const normalizePortStr = (p?: number | string) => {
    const n = Number(p);
    return !n || n === 1433 ? '3306' : String(n);
  };
  const normalizeUserStr = (u?: string) =>
    !u || u.trim().toLowerCase().endsWith('_admin') || u.trim() === 'shipstation_app_user'
      ? 'a7ef02_bluecatbobbins'
      : u.trim();

  const [mssqlServer, setMssqlServer] = useState(normalizeHost(settings.mssqlServer));
  const [mssqlPort, setMssqlPort] = useState<string>(normalizePortStr(settings.mssqlPort));
  const [mssqlDatabase, setMssqlDatabase] = useState(settings.mssqlDatabase || 'db_a7ef02_bluecatbobbins');
  const [mssqlUser, setMssqlUser] = useState(normalizeUserStr(settings.mssqlUser));
  const [mssqlPassword, setMssqlPassword] = useState(settings.mssqlPassword || '');
  const [mssqlEncrypt, setMssqlEncrypt] = useState<boolean>(settings.mssqlEncrypt || false);
  const [appPassword, setAppPassword] = useState('');

  useEffect(() => {
    setMssqlServer(normalizeHost(settings.mssqlServer));
    setMssqlPort(normalizePortStr(settings.mssqlPort));
    setMssqlDatabase(settings.mssqlDatabase || 'db_a7ef02_bluecatbobbins');
    setMssqlUser(normalizeUserStr(settings.mssqlUser));
  }, [settings.mssqlServer, settings.mssqlPort, settings.mssqlDatabase, settings.mssqlUser]);

  // Table Cloning state
  const [cloningTable, setCloningTable] = useState<boolean>(false);
  const [cloneResult, setCloneResult] = useState<{ success: boolean; message: string } | null>(null);

  // Package Form state
  const [newPkgName, setNewPkgName] = useState('');
  const [newPkgLength, setNewPkgLength] = useState('10');
  const [newPkgWidth, setNewPkgWidth] = useState('8');
  const [newPkgHeight, setNewPkgHeight] = useState('4');
  const [newPkgTare, setNewPkgTare] = useState('3');
  const [newPkgEasyPostType, setNewPkgEasyPostType] = useState('Parcel');

  // MSSQL Schema & Connection test state
  const [ddlScript, setDdlScript] = useState('');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [copiedDdl, setCopiedDdl] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingMssql, setTestingMssql] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; version?: string } | null>(null);

  // Database User Management State
  const [dbUsers, setDbUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(false);
  const [showAddUser, setShowAddUser] = useState<boolean>(false);
  const [newUsername, setNewUsername] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserFullName, setNewUserFullName] = useState('');
  const [newUserRole, setNewUserRole] = useState('Staff');
  const [userMsg, setUserMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Change Password state for selected user
  const [changeUserModal, setChangeUserModal] = useState<string | null>(null);
  const [changePasswordVal, setChangePasswordVal] = useState('');

  const fetchDbUsers = async () => {
    try {
      setLoadingUsers(true);
      const res = await fetch('/api/users');
      if (res.ok) {
        const data = await res.json();
        setDbUsers(data);
      }
    } catch (err) {
      console.error('Failed to load DB users:', err);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'security') {
      fetchDbUsers();
    }
  }, [activeSection]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserMsg(null);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername,
          password: newUserPassword,
          fullName: newUserFullName,
          role: newUserRole,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUserMsg({ type: 'success', text: `User account "${newUsername}" added to database!` });
        setNewUsername('');
        setNewUserPassword('');
        setNewUserFullName('');
        setShowAddUser(false);
        fetchDbUsers();
      } else {
        setUserMsg({ type: 'error', text: data.error || 'Failed to create user account.' });
      }
    } catch (err) {
      setUserMsg({ type: 'error', text: 'Error connecting to backend server.' });
    }
  };

  const handleChangePassword = async (username: string) => {
    if (!changePasswordVal) return;
    setUserMsg(null);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(username)}/password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: changePasswordVal }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUserMsg({ type: 'success', text: `Password updated in database for ${username}!` });
        setChangeUserModal(null);
        setChangePasswordVal('');
        fetchDbUsers();
      } else {
        setUserMsg({ type: 'error', text: data.error || 'Failed to update password.' });
      }
    } catch (err) {
      setUserMsg({ type: 'error', text: 'Error updating password.' });
    }
  };

  const handleDeleteUser = async (username: string) => {
    if (!window.confirm(`Are you sure you want to delete database user account "${username}"?`)) return;
    setUserMsg(null);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(username)}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        setUserMsg({ type: 'success', text: `User account "${username}" deleted from Database.` });
        fetchDbUsers();
      } else {
        setUserMsg({ type: 'error', text: data.error || 'Failed to delete user.' });
      }
    } catch (err) {
      setUserMsg({ type: 'error', text: 'Error deleting user account.' });
    }
  };

  const handleUpdateUserRole = async (username: string, newRole: string) => {
    setUserMsg(null);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(username)}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUserMsg({ type: 'success', text: `Role updated to "${newRole}" for user ${username}.` });
        fetchDbUsers();
      } else {
        setUserMsg({ type: 'error', text: data.error || 'Failed to update role.' });
      }
    } catch (err) {
      setUserMsg({ type: 'error', text: 'Error updating user role.' });
    }
  };

  // EasyPost Connection test state
  const [testingEasyPost, setTestingEasyPost] = useState(false);
  const [testingKeyTarget, setTestingKeyTarget] = useState<'test' | 'prod' | 'active'>('active');
  const [easyPostTestResult, setEasyPostTestResult] = useState<{ success: boolean; message: string; target?: string } | null>(null);

  const handleTestEasyPost = async (specificKey?: string, targetLabel?: 'test' | 'prod' | 'active') => {
    setTestingEasyPost(true);
    setTestingKeyTarget(targetLabel || 'active');
    setEasyPostTestResult(null);
    try {
      const activeKey = specificKey ?? (appEnv === 'prod' ? (easyPostProdApiKey || easyPostApiKey) : (easyPostTestApiKey || easyPostApiKey));
      const res = await fetch('/api/easypost/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: activeKey }),
      });
      const data = await res.json();
      setEasyPostTestResult({
        success: res.ok && data.success,
        message: data.message || (res.ok ? 'EasyPost API Key is valid!' : 'EasyPost connection failed.'),
        target: targetLabel || 'active',
      });
    } catch (err: any) {
      setEasyPostTestResult({
        success: false,
        message: `Network error testing EasyPost API: ${err?.message || err}`,
        target: targetLabel || 'active',
      });
    } finally {
      setTestingEasyPost(false);
    }
  };

  const handleCloneDevTable = async () => {
    if (!window.confirm('Clone [dbo].[Shipping] to [dbo].[shippingdev]?\n\nThis will create or overwrite [dbo].[shippingdev] with the complete schema and current rows from [dbo].[Shipping].')) {
      return;
    }
    setCloningTable(true);
    setCloneResult(null);
    try {
      const res = await fetch('/api/mssql/clone-dev-table', { method: 'POST' });
      const data = await res.json();
      setCloneResult({
        success: res.ok && data.success,
        message: data.message || (res.ok ? 'Cloned successfully!' : 'Failed to clone table.'),
      });
    } catch (err: any) {
      setCloneResult({
        success: false,
        message: `Error cloning table: ${err?.message || err}`,
      });
    } finally {
      setCloningTable(false);
    }
  };

  useEffect(() => {
    fetch('/api/mssql/schema')
      .then((res) => res.json())
      .then((res) => setDdlScript(res.ddlScript || ''))
      .catch((err) => console.error('Failed to load MSSQL schema:', err));
  }, []);

  const handleSaveReturnAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onUpdateSettings({
      companyName,
      returnAddress: {
        name: returnName,
        company: returnCompany || companyName,
        street1: returnStreet1,
        street2: returnStreet2,
        city: returnCity,
        state: returnState,
        zip: returnZip,
        country: returnCountry,
        phone: returnPhone,
      },
    });
    setSaving(false);
    triggerSuccess();
  };

  const handleSaveCarrierDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onUpdateSettings({
      defaultDomesticCarrier,
      defaultDomesticService,
      defaultInternationalCarrier,
      defaultInternationalService,
      defaultHsTariffCode: String(defaultHsTariffCode || '').replace(/[^0-9]/g, '') || '610910',
    });
    setSaving(false);
    triggerSuccess();
  };

  const handleSaveInternationalCustoms = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const cleaned = String(defaultHsTariffCode || '').replace(/[^0-9]/g, '');
    const codeToSave = cleaned.length >= 6 ? cleaned.slice(0, 10) : '610910';
    setDefaultHsTariffCode(codeToSave);
    await onUpdateSettings({
      defaultHsTariffCode: codeToSave,
    });
    setSaving(false);
    triggerSuccess();
  };

  const handleDetectQZPrinters = async () => {
    setDetectingPrinters(true);
    setQzStatusMsg(null);
    try {
      const printers = await getQZPrinters();
      setQzPrintersList(printers);
      setQzConnected(true);
      setQzStatusMsg({
        type: 'success',
        text: `Connected to QZ Tray! Found ${printers.length} printer(s) on your local system.`,
      });
      if (!qzPrinterLabel && printers.length > 0) {
        const thermal = printers.find((p) => /zebra|rollo|dymo|thermal|tsc|bixolon/i.test(p)) || printers[0];
        setQzPrinterLabel(thermal);
      }
      if (!qzPrinterPackingSlip && printers.length > 0) {
        setQzPrinterPackingSlip(printers[0]);
      }
    } catch (err: any) {
      setQzConnected(false);
      setQzStatusMsg({
        type: 'error',
        text: err?.message || 'Could not connect to QZ Tray. Make sure QZ Tray software is running on your computer.',
      });
    } finally {
      setDetectingPrinters(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'qztray') {
      handleDetectQZPrinters();
    }
  }, [activeSection]);

  const handleTestQZPrintLabel = async () => {
    if (!qzPrinterLabel) {
      setQzStatusMsg({ type: 'error', text: 'Please select or enter a 4x6 Label Printer name first.' });
      return;
    }
    setTestingQZ(true);
    setQzStatusMsg(null);
    try {
      const res = await printTestThermalLabel(qzPrinterLabel);
      setQzStatusMsg({
        type: res.success ? 'success' : 'error',
        text: res.message,
      });
    } catch (err: any) {
      setQzStatusMsg({
        type: 'error',
        text: `Test print error: ${err?.message || 'Failed to print'}`,
      });
    } finally {
      setTestingQZ(false);
    }
  };

  const handleTestQZPrintPackingSlip = async () => {
    if (!qzPrinterPackingSlip) {
      setQzStatusMsg({ type: 'error', text: 'Please select or enter a Packing Slip / Document Printer name first.' });
      return;
    }
    setTestingQZ(true);
    setQzStatusMsg(null);
    try {
      const res = await printTestPackingSlip(qzPrinterPackingSlip);
      setQzStatusMsg({
        type: res.success ? 'success' : 'error',
        text: res.message,
      });
    } catch (err: any) {
      setQzStatusMsg({
        type: 'error',
        text: `Test print error: ${err?.message || 'Failed to print'}`,
      });
    } finally {
      setTestingQZ(false);
    }
  };

  const handleSaveQZSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onUpdateSettings({
      qzPrinterLabel,
      qzPrinterPackingSlip,
      qzAutoPrintOnPurchase,
      qzSilentPrinting,
    });
    setSaving(false);
    triggerSuccess();
  };

  const handleSavePackingSlip = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onUpdateSettings({ packingSlipContent });
    setSaving(false);
    triggerSuccess();
  };

  const handleSaveEasyPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const activeKey = appEnv === 'prod' ? (easyPostProdApiKey || easyPostApiKey) : (easyPostTestApiKey || easyPostApiKey);
    if (onToggleAppEnv && appEnv !== settings.appEnv) {
      await onToggleAppEnv(appEnv);
    }
    await onUpdateSettings({
      easyPostApiKey: activeKey,
      easyPostTestApiKey,
      easyPostProdApiKey,
      easyPostMode: appEnv === 'prod' ? 'production' : 'test',
      appEnv,
    });
    setSaving(false);
    triggerSuccess();
  };

  const handleSaveInventorySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const cleanedUrl = inventoryAppUrl.trim().replace(/\/+$/, '');
    setInventoryAppUrl(cleanedUrl);
    await onUpdateSettings({ inventory_app_url: cleanedUrl });
    setSaving(false);
    triggerSuccess();
  };

  const handleTestMssqlConnection = async () => {
    setTestingMssql(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/mssql/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          server: mssqlServer,
          port: parseInt(mssqlPort, 10) || 3306,
          database: mssqlDatabase,
          user: mssqlUser,
          password: mssqlPassword,
          encrypt: mssqlEncrypt,
        }),
      });
      const data = await res.json();
      setTestResult(data);
      // Refresh parent settings
      await onUpdateSettings({
        mssqlServer,
        mssqlPort: parseInt(mssqlPort, 10) || 3306,
        mssqlDatabase,
        mssqlUser,
        mssqlPassword,
        mssqlEncrypt,
      });
    } catch (err: any) {
      setTestResult({
        success: false,
        message: `Network error reaching app server test endpoint: ${err.message}`,
      });
    } finally {
      setTestingMssql(false);
    }
  };

  const handleSaveMssql = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onUpdateSettings({
      mssqlServer,
      mssqlPort: parseInt(mssqlPort, 10) || 3306,
      mssqlDatabase,
      mssqlUser,
      mssqlPassword,
      mssqlEncrypt,
    });
    setSaving(false);
    triggerSuccess();
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appPassword.trim()) return;
    setSaving(true);
    await onUpdateSettings({ appPassword });
    setSaving(false);
    setAppPassword('');
    triggerSuccess();
  };

  const handleAddPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPkgName.trim()) return;
    await onCreatePackage({
      name: newPkgName,
      length: parseFloat(newPkgLength) || 10,
      width: parseFloat(newPkgWidth) || 8,
      height: parseFloat(newPkgHeight) || 4,
      weightEmptyOz: parseFloat(newPkgTare) || 3,
      easyPostType: newPkgEasyPostType,
    });
    setNewPkgName('');
    triggerSuccess();
  };

  const triggerSuccess = () => {
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const copyDdlToClipboard = () => {
    navigator.clipboard.writeText(ddlScript);
    setCopiedDdl(true);
    setTimeout(() => setCopiedDdl(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Settings Top Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-xl font-bold text-slate-900">System Configuration &amp; DB Settings</h2>
            <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs px-2.5 py-0.5 rounded-full font-bold">
              MS SQL Synced
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage customizable packing slip content, package box table, EasyPost API credentials, and SQL schema.
          </p>
        </div>

        {savedSuccess && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-3.5 py-2 rounded-lg text-xs font-bold flex items-center space-x-1.5 animate-bounce">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>Settings successfully saved &amp; written to DB!</span>
          </div>
        )}
      </div>

      {/* Settings Layout with Side Sub-Nav */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Navigation Sidebar */}
        <div className="bg-white border border-slate-200 rounded-xl p-2.5 shadow-sm h-fit space-y-1">
          <button
            onClick={() => setActiveSection('returnAddress')}
            className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'returnAddress'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Building className="w-4 h-4" />
            <span>Business &amp; Return Address (FROM Labels)</span>
          </button>

          <button
            onClick={() => setActiveSection('carrierDefaults')}
            className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'carrierDefaults'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>Carrier &amp; Rates</span>
          </button>

          <button
            onClick={() => setActiveSection('internationalCustoms')}
            className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'internationalCustoms'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>International &amp; Customs (HS Code)</span>
          </button>

          <button
            onClick={() => setActiveSection('qztray')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'qztray'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center space-x-3">
              <Printer className="w-4 h-4" />
              <span>QZ Tray Hardware Printing</span>
            </div>
            {qzConnected ? (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" title="QZ Tray Connected" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-slate-300" title="QZ Tray Disconnected" />
            )}
          </button>

          <button
            onClick={() => setActiveSection('packingslip')}
            className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'packingslip'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Packing Slip Content</span>
          </button>

          <button
            onClick={() => setActiveSection('packages')}
            className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'packages'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Box className="w-4 h-4" />
            <span>Package Box Table</span>
          </button>

          <button
            onClick={() => setActiveSection('packagingRules')}
            className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'packagingRules'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Boxes className="w-4 h-4" />
            <span>Bobbin Packaging Rules</span>
          </button>

          <button
            onClick={() => setActiveSection('easypost')}
            className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'easypost'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>EasyPost API Key</span>
          </button>

          <button
            onClick={() => setActiveSection('inventory')}
            className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'inventory'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <ExternalLink className="w-4 h-4" />
            <span>Inventory App Integration</span>
          </button>

          <button
            onClick={() => setActiveSection('mssql')}
            className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'mssql'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>MS SQL Database &amp; DDL</span>
          </button>

          <button
            onClick={() => setActiveSection('security')}
            className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeSection === 'security'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Database Security &amp; Users</span>
          </button>

        </div>

        {/* Content Section Panels */}
        <div className="lg:col-span-3 space-y-6">
          {/* SECTION 0: BUSINESS NAME & RETURN ADDRESS (FROM LABELS) */}
          {activeSection === 'returnAddress' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <Building className="w-5 h-5 text-indigo-600" />
                  <span>Business Name &amp; Return Address (FROM Section on Labels)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure your business name and ship-from address. This information prints in the <strong>FROM / RETURN ADDRESS</strong> block on all generated shipping labels and packing slips.
                </p>
              </div>

              <form onSubmit={handleSaveReturnAddress} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Business / Company Name *
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => {
                        setCompanyName(e.target.value);
                        setReturnCompany(e.target.value);
                      }}
                      placeholder="e.g. BlueCat Bobbins Shipping"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-800 font-bold focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Contact Person / Department
                    </label>
                    <input
                      type="text"
                      value={returnName}
                      onChange={(e) => setReturnName(e.target.value)}
                      placeholder="e.g. Shipping Dept or Jane Doe"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={returnPhone}
                      onChange={(e) => setReturnPhone(e.target.value)}
                      placeholder="e.g. (312) 555-0144"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Street Address Line 1 *
                    </label>
                    <input
                      type="text"
                      value={returnStreet1}
                      onChange={(e) => setReturnStreet1(e.target.value)}
                      placeholder="e.g. 100 Bobbin Way"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Street Address Line 2 (Suite, Apt, Bldg)
                    </label>
                    <input
                      type="text"
                      value={returnStreet2}
                      onChange={(e) => setReturnStreet2(e.target.value)}
                      placeholder="e.g. Suite 100"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      City *
                    </label>
                    <input
                      type="text"
                      value={returnCity}
                      onChange={(e) => setReturnCity(e.target.value)}
                      placeholder="e.g. Chicago"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      State / Province *
                    </label>
                    <input
                      type="text"
                      value={returnState}
                      onChange={(e) => setReturnState(e.target.value.toUpperCase())}
                      placeholder="e.g. IL"
                      maxLength={4}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-800 uppercase focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ZIP / Postal Code *
                    </label>
                    <input
                      type="text"
                      value={returnZip}
                      onChange={(e) => setReturnZip(e.target.value)}
                      placeholder="e.g. 60601"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Country *
                    </label>
                    <input
                      type="text"
                      value={returnCountry}
                      onChange={(e) => setReturnCountry(e.target.value.toUpperCase())}
                      placeholder="e.g. US"
                      maxLength={3}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-800 uppercase font-bold focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                </div>

                {/* Live Preview Box */}
                <div className="pt-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2 flex items-center space-x-1.5">
                    <Eye className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Live 4x6 Label "SHIP FROM" Block Preview:</span>
                  </label>
                  <div className="bg-slate-50 border-2 border-slate-900 p-4 rounded-xl max-w-sm">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 border-b border-slate-200 pb-1">
                      SHIP FROM (ORIGIN):
                    </div>
                    <div className="font-extrabold text-sm text-slate-900">{companyName || 'Business Name'}</div>
                    {returnName && <div className="text-xs font-semibold text-slate-700">{returnName}</div>}
                    <div className="text-xs text-slate-800 mt-1">{returnStreet1} {returnStreet2}</div>
                    <div className="text-xs font-bold text-slate-900">
                      {returnCity.toUpperCase()}, {returnState} {returnZip} {returnCountry.toUpperCase()}
                    </div>
                    {returnPhone && <div className="text-[11px] text-slate-500 mt-0.5">Ph: {returnPhone}</div>}
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs px-5 py-2.5 rounded-lg shadow-sm flex items-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save & Update Label Sender Address'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SECTION: DOMESTIC CARRIER & RATES DEFAULTS */}
          {activeSection === 'carrierDefaults' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <Truck className="w-5 h-5 text-indigo-600" />
                  <span>Carrier &amp; Rates Configuration</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Configure your default domestic carrier and rate/service tier for US shipments. International orders continue to compare USPS vs. UPS dynamically.
                </p>
              </div>

              <form onSubmit={handleSaveCarrierDefaults} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Default Domestic Carrier
                    </label>
                    <select
                      value={defaultDomesticCarrier}
                      onChange={(e) => {
                        const val = e.target.value as CarrierType;
                        setDefaultDomesticCarrier(val);
                        if (val === 'USPS') setDefaultDomesticService('Priority');
                        else if (val === 'UPS') setDefaultDomesticService('Ground');
                        else if (val === 'FedEx') setDefaultDomesticService('Ground');
                      }}
                      className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3.5 py-2.5 text-xs font-semibold focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    >
                      <option value="USPS">USPS (United States Postal Service)</option>
                      <option value="UPS">UPS (United Parcel Service)</option>
                      <option value="FedEx">FedEx (Federal Express)</option>
                      <option value="DHL">DHL Express</option>
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Primary carrier assigned to new domestic US orders automatically.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Default Service Tier / Rate Level
                    </label>
                    <select
                      value={defaultDomesticService}
                      onChange={(e) => setDefaultDomesticService(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3.5 py-2.5 text-xs font-semibold focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    >
                      {defaultDomesticCarrier === 'USPS' && (
                        <>
                          <option value="Priority">USPS Priority Mail (2-Day)</option>
                          <option value="Ground Advantage">USPS Ground Advantage (3-5 Days)</option>
                          <option value="Express">USPS Priority Mail Express (Overnight)</option>
                        </>
                      )}
                      {defaultDomesticCarrier === 'UPS' && (
                        <>
                          <option value="Ground">UPS Ground (1-5 Days)</option>
                          <option value="2Day">UPS 2nd Day Air</option>
                          <option value="NextDay">UPS Next Day Air</option>
                        </>
                      )}
                      {defaultDomesticCarrier === 'FedEx' && (
                        <>
                          <option value="Ground">FedEx Ground (1-5 Days)</option>
                          <option value="2Day">FedEx 2Day</option>
                          <option value="Priority Overnight">FedEx Priority Overnight</option>
                        </>
                      )}
                      {defaultDomesticCarrier === 'DHL' && (
                        <>
                          <option value="Express">DHL Express Domestic</option>
                        </>
                      )}
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Default service rate level applied to batch print and rate calculations.
                    </p>
                  </div>
                </div>

                {/* International Carrier & Service Defaults */}
                <div className="pt-4 border-t border-slate-200">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
                    International Order Defaults
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                        Default International Carrier
                      </label>
                      <select
                        value={defaultInternationalCarrier}
                        onChange={(e) => {
                          const val = e.target.value as CarrierType;
                          setDefaultInternationalCarrier(val);
                          if (val === 'UPS') setDefaultInternationalService('UPS Worldwide Expedited');
                          else if (val === 'USPS') setDefaultInternationalService('Priority Mail International');
                          else if (val === 'FedEx') setDefaultInternationalService('FedEx International Priority');
                          else if (val === 'DHL') setDefaultInternationalService('DHL Express Worldwide');
                        }}
                        className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3.5 py-2.5 text-xs font-semibold focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                      >
                        <option value="UPS">UPS (United Parcel Service - Recommended for International)</option>
                        <option value="USPS">USPS (United States Postal Service)</option>
                        <option value="FedEx">FedEx (Federal Express)</option>
                        <option value="DHL">DHL Express</option>
                      </select>
                      <p className="text-[11px] text-slate-500 mt-1.5">
                        Primary carrier assigned to foreign/cross-border international orders.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                        Default International Service Level
                      </label>
                      <select
                        value={defaultInternationalService}
                        onChange={(e) => setDefaultInternationalService(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3.5 py-2.5 text-xs font-semibold focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                      >
                        {defaultInternationalCarrier === 'UPS' && (
                          <>
                            <option value="UPS Worldwide Expedited">UPS Worldwide Expedited (2-5 Days)</option>
                            <option value="UPS Worldwide Saver">UPS Worldwide Saver (1-3 Days)</option>
                            <option value="UPS Standard">UPS Standard (Canada/Mexico)</option>
                            <option value="UPS Worldwide Express">UPS Worldwide Express</option>
                          </>
                        )}
                        {defaultInternationalCarrier === 'USPS' && (
                          <>
                            <option value="Priority Mail International">USPS Priority Mail International (6-10 Days)</option>
                            <option value="First-Class Package International">USPS First-Class Package International (Economy)</option>
                            <option value="Priority Mail Express International">USPS Priority Mail Express International</option>
                          </>
                        )}
                        {defaultInternationalCarrier === 'FedEx' && (
                          <>
                            <option value="FedEx International Priority">FedEx International Priority</option>
                            <option value="FedEx International Economy">FedEx International Economy</option>
                            <option value="FedEx International Connect Plus">FedEx International Connect Plus</option>
                          </>
                        )}
                        {defaultInternationalCarrier === 'DHL' && (
                          <>
                            <option value="DHL Express Worldwide">DHL Express Worldwide</option>
                          </>
                        )}
                      </select>
                      <p className="text-[11px] text-slate-500 mt-1.5">
                        Default service level selected when fulfilling cross-border shipments.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 flex items-start space-x-3 text-xs text-indigo-900">
                  <Sparkles className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Scope &amp; Custom Overrides</div>
                    <p className="text-indigo-800 text-[11px] mt-0.5">
                      These settings establish your default carrier and rate tier for domestic and international orders. You can still compare live rates or manually pick a different carrier on any order at any time.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-sm flex items-center space-x-2 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save Carrier & Rate Defaults'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SECTION: INTERNATIONAL SHIPPING & CUSTOMS HS CODE */}
          {activeSection === 'internationalCustoms' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <Globe className="w-5 h-5 text-indigo-600" />
                  <span>International Shipping &amp; Customs (Harmony Code)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Configure the global Harmonized System (HS / HTS) Tariff Code for international shipments. This code will automatically be applied to all international orders for EasyPost customs documentation.
                </p>
              </div>

              <form onSubmit={handleSaveInternationalCustoms} className="space-y-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Harmonized System (HS / HTS) Tariff Code (Global Harmony Code)
                    </label>
                    <div className="relative max-w-md">
                      <input
                        type="text"
                        value={defaultHsTariffCode}
                        onChange={(e) => setDefaultHsTariffCode(e.target.value)}
                        placeholder="e.g. 610910"
                        className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-4 py-2.5 text-sm font-mono font-bold focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                      />
                      <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-mono font-normal">
                        6-10 digits
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Enter the 6 to 10-digit Harmonized Tariff Schedule (HTS / HS) code describing your goods (e.g., <code className="text-indigo-600 font-mono font-bold">610910</code> for Cotton T-Shirts, <code className="text-indigo-600 font-mono font-bold">847330</code> for Bobbins/Machine Parts). Non-digits and dots are automatically handled.
                    </p>
                  </div>

                  {/* Common Preset Helper Chips */}
                  <div>
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5">Quick Presets:</span>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { label: '610910 (Cotton Apparel / Shirts)', code: '610910' },
                        { label: '482020 (Paper / Bobbins / Stationery)', code: '482020' },
                        { label: '847330 (Machinery Parts / Accessories)', code: '847330' },
                        { label: '392690 (Plastic Commercial Articles)', code: '392690' },
                        { label: '620462 (Woven Goods)', code: '620462' },
                      ].map((preset) => (
                        <button
                          key={preset.code}
                          type="button"
                          onClick={() => setDefaultHsTariffCode(preset.code)}
                          className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition-colors cursor-pointer ${
                            String(defaultHsTariffCode || '').replace(/[^0-9]/g, '') === preset.code
                              ? 'bg-indigo-100 text-indigo-800 border-indigo-300 font-bold'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Customs Integration Info Box */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center space-x-2 text-xs font-bold text-slate-800">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>How This Applies To All International Orders</span>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside">
                    <li>
                      <strong>Uniform Application:</strong> Whenever an order is shipped outside the US (Canada, UK, Europe, Australia, etc.), this code is automatically attached to each customs item under <code className="font-mono text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded">hs_tariff_number</code>.
                    </li>
                    <li>
                      <strong>Commercial Invoices &amp; Customs Clearance:</strong> Customs authorities (USPS International, UPS Worldwide, FedEx International) use this code to determine import duties, taxes, and clearance routing.
                    </li>
                    <li>
                      <strong>EasyPost API Compliance:</strong> Meets EasyPost's mandatory <code className="font-mono text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded">customs_items.hs_tariff_number</code> requirement to prevent API purchase failures.
                    </li>
                  </ul>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-sm flex items-center space-x-2 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save International Harmony Code'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SECTION: QZ TRAY DIRECT HARDWARE PRINTING */}
          {activeSection === 'qztray' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div className="border-b border-slate-100 pb-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <Printer className="w-5 h-5 text-indigo-600" />
                    <span>QZ Tray Direct Hardware Web Printing</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Connect directly to thermal label printers (Zebra, Rollo, Dymo, Bixolon, TSC) and laser printers over local WebSockets without browser print dialogs.
                  </p>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={handleDetectQZPrinters}
                    disabled={detectingPrinters}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3.5 py-2 rounded-lg flex items-center space-x-1.5 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${detectingPrinters ? 'animate-spin' : ''}`} />
                    <span>{detectingPrinters ? 'Scanning...' : 'Detect Printers'}</span>
                  </button>
                </div>
              </div>

              {/* Status Banner & Diagnostics */}
              <div
                className={`p-4 rounded-xl border flex items-start space-x-3 text-xs ${
                  qzConnected
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                {qzConnected ? (
                  <Wifi className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <WifiOff className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 space-y-2">
                  <div className="font-bold flex items-center space-x-2">
                    <span>QZ Tray Status: {qzConnected ? 'Connected & Active' : 'Disconnected / Not Accessible'}</span>
                    {qzConnected && (
                      <span className="bg-emerald-200 text-emerald-900 font-extrabold px-2 py-0.2 rounded-full text-[10px]">
                        WebSocket Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    {qzConnected
                      ? `Found ${qzPrintersList.length} local printer(s) via WebSocket connection. You can now send thermal labels and packing slips directly to your hardware.`
                      : 'QZ Tray is running on your computer, but the browser is blocking or unable to reach its secure local WebSocket connection.'}
                  </p>

                  {!qzConnected && (
                    <div className="pt-2 border-t border-amber-200/80 space-y-2 text-[11px]">
                      <p className="font-bold text-amber-900">Follow these 3 quick steps to fix the connection:</p>

                      {/* Diagnostic 1: iFrame Notice */}
                      {typeof window !== 'undefined' && window.self !== window.top && (
                        <div className="bg-amber-100/80 p-2.5 rounded-lg border border-amber-300 flex items-center justify-between text-amber-950">
                          <span className="font-semibold">
                            ⚠️ Embedded iFrame Detected: Web browsers block direct access to `localhost` inside embedded preview frames.
                          </span>
                          <a
                            href={window.location.href}
                            target="_blank"
                            rel="noreferrer"
                            className="bg-amber-800 text-white font-bold px-3 py-1 rounded text-[10px] shrink-0 hover:bg-amber-900 transition-all ml-2"
                          >
                            Open in Standalone Tab ↗
                          </a>
                        </div>
                      )}

                      {/* Diagnostic 2: SSL Certificate Accept Buttons */}
                      <div className="bg-white/80 p-2.5 rounded-lg border border-amber-200 space-y-1.5 text-slate-800">
                        <p className="font-semibold">
                          1. Trust Local SSL Certificate (Required for HTTPS apps to talk to localhost):
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <a
                            href="https://localhost:8181"
                            target="_blank"
                            rel="noreferrer"
                            className="bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-md flex items-center space-x-1 transition-all"
                          >
                            <span>Trust SSL (https://localhost:8181)</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <a
                            href="https://127.0.0.1:8181"
                            target="_blank"
                            rel="noreferrer"
                            className="bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-bold px-3 py-1.5 rounded-md flex items-center space-x-1 transition-all"
                          >
                            <span>Trust SSL (https://127.0.0.1:8181)</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <p className="text-[10px] text-slate-500 italic mt-1">
                          Clicking a button above will open QZ Tray in a new browser tab. If you see "Your connection is not private", click <strong>Advanced → Proceed to localhost (unsafe)</strong> once to trust QZ Tray's local server certificate.
                        </p>
                      </div>

                      {/* Diagnostic 3: Desktop prompt */}
                      <div className="bg-white/80 p-2.5 rounded-lg border border-amber-200 text-slate-800">
                        <p className="font-semibold">
                          2. Allow Connection in QZ Tray Desktop Prompt:
                        </p>
                        <p className="text-[10px] text-slate-600 mt-0.5">
                          When QZ Tray pops up on your computer, check <em>"Remember this decision"</em> and click <strong>"Allow"</strong>.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {qzStatusMsg && (
                <div
                  className={`p-3.5 rounded-lg text-xs font-semibold flex items-center space-x-2 ${
                    qzStatusMsg.type === 'success'
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : qzStatusMsg.type === 'error'
                      ? 'bg-rose-100 text-rose-900 border border-rose-300'
                      : 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                  }`}
                >
                  {qzStatusMsg.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{qzStatusMsg.text}</span>
                </div>
              )}

              <form onSubmit={handleSaveQZSettings} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Label Printer Picker */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center space-x-1.5">
                      <Printer className="w-4 h-4 text-indigo-600" />
                      <span>Default 4x6 Thermal Shipping Label Printer</span>
                    </label>
                    {qzPrintersList.length > 0 ? (
                      <select
                        value={qzPrinterLabel}
                        onChange={(e) => setQzPrinterLabel(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      >
                        <option value="">-- Select Thermal Label Printer --</option>
                        {qzPrintersList.map((printer) => (
                          <option key={printer} value={printer}>
                            {printer}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={qzPrinterLabel}
                        onChange={(e) => setQzPrinterLabel(e.target.value)}
                        placeholder="e.g. Zebra ZD420, Rollo Printer, Dymo 4XL"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    )}
                    <p className="text-[11px] text-slate-500 mt-1">
                      Used for printing 4x6 thermal shipping labels (Zebra ZPL, Rollo, Dymo 4XL, Bixolon, Citizen).
                    </p>
                  </div>

                  {/* Packing Slip Printer Picker */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center space-x-1.5">
                      <FileText className="w-4 h-4 text-indigo-600" />
                      <span>Default Packing Slip / Document Printer</span>
                    </label>
                    {qzPrintersList.length > 0 ? (
                      <select
                        value={qzPrinterPackingSlip}
                        onChange={(e) => setQzPrinterPackingSlip(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      >
                        <option value="">-- Select Document Printer --</option>
                        {qzPrintersList.map((printer) => (
                          <option key={printer} value={printer}>
                            {printer}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={qzPrinterPackingSlip}
                        onChange={(e) => setQzPrinterPackingSlip(e.target.value)}
                        placeholder="e.g. HP LaserJet, Brother HL-L2350DW"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    )}
                    <p className="text-[11px] text-slate-500 mt-1">
                      Used for standard 8.5x11 packing slip invoices and customs docs.
                    </p>
                  </div>
                </div>

                {/* Print Options & Toggles */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Printing Preferences</h4>

                  <label className="flex items-center space-x-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={qzAutoPrintOnPurchase}
                      onChange={(e) => setQzAutoPrintOnPurchase(e.target.checked)}
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">Auto Direct-Print Label Upon Purchase</span>
                      <span className="text-[11px] text-slate-500 block">
                        Automatically send newly purchased shipping labels straight to your thermal printer as soon as EasyPost completes the order.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center space-x-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={qzSilentPrinting}
                      onChange={(e) => setQzSilentPrinting(e.target.checked)}
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">Silent Printing (Bypass Browser Print Dialogs)</span>
                      <span className="text-[11px] text-slate-500 block">
                        Send print jobs in background without popping up browser PDF tabs or print dialogs.
                      </span>
                    </div>
                  </label>
                </div>

                {/* Actions & Test Buttons */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                  <div className="flex items-center space-x-2 flex-wrap gap-y-2">
                    <button
                      type="button"
                      onClick={handleTestQZPrintLabel}
                      disabled={testingQZ || !qzPrinterLabel}
                      className="bg-indigo-50 border border-indigo-200 text-indigo-900 hover:bg-indigo-100 text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-xs flex items-center space-x-1.5 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Zap className="w-4 h-4 text-indigo-600" />
                      <span>{testingQZ ? 'Testing...' : 'Test Thermal Label'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleTestQZPrintPackingSlip}
                      disabled={testingQZ || !qzPrinterPackingSlip}
                      className="bg-teal-50 border border-teal-200 text-teal-900 hover:bg-teal-100 text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-xs flex items-center space-x-1.5 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <FileText className="w-4 h-4 text-teal-600" />
                      <span>{testingQZ ? 'Testing...' : 'Test Packing Slip'}</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs px-5 py-2.5 rounded-xl shadow-sm flex items-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save QZ Tray Settings'}</span>
                  </button>
                </div>
              </form>

              {/* Setup Instructions Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3 text-xs text-slate-700">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>How to Setup QZ Tray for Direct Web Printing</span>
                  </h4>
                  <a
                    href="https://qz.io/download/"
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center space-x-1"
                  >
                    <span>Download QZ Tray App</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-600 leading-relaxed text-[11px]">
                  <li>
                    <strong>Download &amp; Install QZ Tray:</strong> Download QZ Tray (free for Windows, macOS, and Linux) from <a href="https://qz.io/download/" target="_blank" rel="noreferrer" className="text-indigo-600 underline">qz.io/download</a>.
                  </li>
                  <li>
                    <strong>Launch QZ Tray:</strong> Ensure QZ Tray is running in your system tray / menu bar. It connects securely via local WebSockets (`localhost:8182`).
                  </li>
                  <li>
                    <strong>Detect &amp; Save Printers:</strong> Click <strong>"Detect Printers"</strong> above, choose your thermal label printer (Zebra, Rollo, Dymo), and click Save.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {/* SECTION 1: PACKING SLIP CUSTOM CONTENT */}
          {activeSection === 'packingslip' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <FileText className="w-5 h-5 text-indigo-600" />
                  <span>Custom Packing Slip Notice Content</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  This custom content appears on all batch-printed PDF packing slips. It changes periodically and is automatically saved to the MS SQL <code className="text-indigo-700 font-mono font-bold">settings</code> database table.
                </p>
              </div>

              <form onSubmit={handleSavePackingSlip} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                    Packing Slip Text / Return Policy / Special Notice:
                  </label>
                  <textarea
                    rows={6}
                    value={packingSlipContent}
                    onChange={(e) => setPackingSlipContent(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white font-mono leading-relaxed"
                    placeholder="Enter return policies, customer support details, seasonal thank you notes, care instructions..."
                  />
                </div>

                {/* Live Preview Box */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2 flex items-center space-x-1.5">
                    <Eye className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Live Packing Slip Preview Rendering:</span>
                  </label>
                  
                  {/* Live Upcoming Events preview from dbo.Configuration */}
                  {(() => {
                    const activeEvents = getActiveHomeEvents(settings);
                    if (activeEvents.length === 0) return null;
                    return (
                      <div className="bg-blue-50 border border-blue-200 text-slate-900 p-4 rounded-xl text-xs font-sans mb-3 space-y-2.5">
                        <div className="font-bold text-blue-900 flex items-center space-x-1.5 uppercase tracking-wide text-[11px]">
                          <Calendar className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                          <span>{settings.homeEventsTitle || 'Upcoming Events:'}</span>
                        </div>
                        <div className="space-y-2 pl-1">
                          {activeEvents.map((evt, idx) => (
                            <div key={evt.id || idx} className="text-xs">
                              <div className="font-semibold text-slate-900">
                                <span className="text-blue-600 font-bold mr-1">•</span>
                                <span>{evt.name}</span>
                                {evt.locationAndDate && (
                                  <span className="text-slate-600 font-normal ml-1.5">{evt.locationAndDate}</span>
                                )}
                              </div>
                              {evt.url && (
                                <div className="text-[11px] text-blue-700 font-mono pl-3.5 mt-0.5 break-all">
                                  {evt.url}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="bg-slate-50 border border-slate-200 text-slate-800 p-4 rounded-xl text-xs font-sans">
                    <div className="font-bold text-indigo-900 mb-1 flex items-center space-x-1">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      <span>IMPORTANT CUSTOMER INFORMATION:</span>
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed">{packingSlipContent || 'No custom notice defined.'}</p>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs px-5 py-2.5 rounded-lg shadow-sm flex items-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving to DB...' : 'Save & Write to MS SQL Table'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SECTION 2: PACKAGE BOX TABLE MANAGER */}
          {activeSection === 'packages' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <Box className="w-5 h-5 text-indigo-600" />
                  <span>Package Box Table Management</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Populates the selectable "Box" dropdown list on the shipping dashboard. Sourced directly from the <code className="text-indigo-700 font-mono font-bold">packages</code> table.
                </p>
              </div>

              {/* Add New Package Form */}
              <form onSubmit={handleAddPackage} className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-3">
                <div className="font-bold text-xs text-slate-800 flex items-center space-x-1.5">
                  <Plus className="w-4 h-4 text-emerald-600" />
                  <span>Add New Custom Box Type</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  <div className="col-span-2">
                    <input
                      type="text"
                      placeholder="Box Name (e.g. Medium Box)"
                      value={newPkgName}
                      onChange={(e) => setNewPkgName(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      placeholder="Len (in)"
                      value={newPkgLength}
                      onChange={(e) => setNewPkgLength(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      placeholder="Wid (in)"
                      value={newPkgWidth}
                      onChange={(e) => setNewPkgWidth(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      placeholder="Hgt (in)"
                      value={newPkgHeight}
                      onChange={(e) => setNewPkgHeight(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <button
                      type="submit"
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs py-1.5 rounded-lg shadow-sm transition-colors cursor-pointer"
                    >
                      Add Box
                    </button>
                  </div>
                </div>
              </form>

              {/* List of Current Packages */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold tracking-widest border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Box Name</th>
                      <th className="py-2.5 px-3">Dimensions (L x W x H)</th>
                      <th className="py-2.5 px-3">Tare Wt</th>
                      <th className="py-2.5 px-3">EasyPost Type</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                    {packages.map((pkg) => (
                      <tr key={pkg.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-indigo-600 font-bold">{pkg.code}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{pkg.name}</td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {pkg.length}" x {pkg.width}" x {pkg.height}"
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">{pkg.weightEmptyOz} oz</td>
                        <td className="py-2.5 px-3">
                          <span className="bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded font-mono text-[10px]">
                            {pkg.easyPostType}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            onClick={() => onDeletePackage(pkg.id)}
                            className="text-slate-400 hover:text-rose-600 p-1 transition-colors cursor-pointer"
                            title="Delete Box"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECTION: BOBBIN PACKAGING RULES */}
          {activeSection === 'packagingRules' && (
            <div className="space-y-6">
              <PackagingRulesConfig
                packages={packages}
                showToast={showToast}
                onRefreshOrders={onRefreshOrders}
              />
            </div>
          )}

          {/* SECTION 3: EASYPOST API CONFIGURATION */}
          {activeSection === 'easypost' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <Truck className="w-5 h-5 text-indigo-600" />
                  <span>EasyPost API Integration &amp; Environment Keys</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Powers address validation, USPS/UPS/FedEx rate lookups, and postage label creation with separate keys for Dev (Test) and Production environments.
                </p>
              </div>

              {/* Active Environment Banner */}
              <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                appEnv === 'prod'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                      appEnv === 'prod' ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
                    }`}>
                      {appEnv === 'prod' ? 'Production Mode Active' : 'Development Mode Active'}
                    </span>
                    <span className="font-semibold text-slate-800">
                      Active Table: <code className="font-mono bg-white/80 px-1.5 py-0.5 rounded border border-slate-300 text-indigo-700">{appEnv === 'prod' ? '[dbo].[Shipping]' : '[dbo].[shippingdev]'}</code>
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {appEnv === 'prod'
                      ? 'Live postage purchases using Production API Key. Orders saved directly to [dbo].[Shipping].'
                      : 'Safe sandbox testing using Test API Key. Orders saved to isolated [dbo].[shippingdev] table.'}
                  </p>
                </div>

                <div className="flex items-center space-x-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCloneDevTable}
                    disabled={cloningTable}
                    className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center space-x-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                    title="Clone [dbo].[Shipping] structure and data into [dbo].[shippingdev]"
                  >
                    <Database className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{cloningTable ? 'Cloning Table...' : 'Clone Shipping to Dev'}</span>
                  </button>
                </div>
              </div>

              {cloneResult && (
                <div className={`p-3 rounded-lg text-xs font-medium ${
                  cloneResult.success ? 'bg-emerald-50 border border-emerald-200 text-emerald-900' : 'bg-rose-50 border border-rose-200 text-rose-900'
                }`}>
                  {cloneResult.success ? '✅ ' : '❌ '}
                  {cloneResult.message}
                </div>
              )}

              <form onSubmit={handleSaveEasyPost} className="space-y-5">
                {/* Environment Mode Selector */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Active System Environment
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className={`flex items-start p-3.5 rounded-xl border cursor-pointer transition-all ${
                      appEnv === 'dev'
                        ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                    }`}>
                      <input
                        type="radio"
                        name="appEnvSelection"
                        value="dev"
                        checked={appEnv === 'dev'}
                        onChange={() => setAppEnv('dev')}
                        className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="ml-3 text-xs">
                        <span className="font-bold text-slate-900 block">Development (Dev) Mode</span>
                        <span className="text-slate-500 text-[11px] block mt-0.5">
                          Uses <strong>Test API Key (EZTK_...)</strong> &amp; isolated database table <code className="text-indigo-600 font-mono">[dbo].[shippingdev]</code>.
                        </span>
                      </div>
                    </label>

                    <label className={`flex items-start p-3.5 rounded-xl border cursor-pointer transition-all ${
                      appEnv === 'prod'
                        ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                    }`}>
                      <input
                        type="radio"
                        name="appEnvSelection"
                        value="prod"
                        checked={appEnv === 'prod'}
                        onChange={() => setAppEnv('prod')}
                        className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                      />
                      <div className="ml-3 text-xs">
                        <span className="font-bold text-slate-900 block">Production (Live) Mode</span>
                        <span className="text-slate-500 text-[11px] block mt-0.5">
                          Uses <strong>Production API Key (EZAK_...)</strong> &amp; live production table <code className="text-emerald-700 font-mono">[dbo].[Shipping]</code>.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Test API Key Field */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block text-xs font-bold text-slate-800">
                        EasyPost API Key — Test / Development Mode
                      </label>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Test key starts with <code className="text-indigo-600 font-mono font-bold">EZTK_</code> for generating test sandbox shipping labels.
                      </p>
                    </div>
                    {appEnv === 'dev' && (
                      <span className="bg-indigo-100 text-indigo-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-indigo-200">
                        Currently Active
                      </span>
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="password"
                      value={easyPostTestApiKey}
                      onChange={(e) => setEasyPostTestApiKey(e.target.value)}
                      placeholder="EZTK_..."
                      className="flex-1 bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-xs text-slate-800 font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleTestEasyPost(easyPostTestApiKey, 'test')}
                      disabled={testingEasyPost && testingKeyTarget === 'test'}
                      className="bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-xs px-3.5 py-2 rounded-lg shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {testingEasyPost && testingKeyTarget === 'test' ? 'Testing...' : 'Test Key'}
                    </button>
                  </div>
                </div>

                {/* Production API Key Field */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block text-xs font-bold text-slate-800">
                        EasyPost API Key — Production Mode
                      </label>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Production key starts with <code className="text-emerald-700 font-mono font-bold">EZAK_</code> for live carrier postage purchases.
                      </p>
                    </div>
                    {appEnv === 'prod' && (
                      <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                        Currently Active
                      </span>
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="password"
                      value={easyPostProdApiKey}
                      onChange={(e) => setEasyPostProdApiKey(e.target.value)}
                      placeholder="EZAK_..."
                      className="flex-1 bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-xs text-slate-800 font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleTestEasyPost(easyPostProdApiKey, 'prod')}
                      disabled={testingEasyPost && testingKeyTarget === 'prod'}
                      className="bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-xs px-3.5 py-2 rounded-lg shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {testingEasyPost && testingKeyTarget === 'prod' ? 'Testing...' : 'Test Key'}
                    </button>
                  </div>
                </div>

                {easyPostTestResult && (
                  <div
                    className={`p-3.5 rounded-lg text-xs font-semibold flex items-start space-x-2.5 ${
                      easyPostTestResult.success
                        ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                        : 'bg-rose-50 text-rose-900 border border-rose-200'
                    }`}
                  >
                    <div className="shrink-0 mt-0.5">
                      {easyPostTestResult.success ? (
                        <Check className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                      )}
                    </div>
                    <div>
                      <p className="font-bold">
                        {easyPostTestResult.success
                          ? `EasyPost (${easyPostTestResult.target?.toUpperCase() || 'KEY'}) Connected Successfully!`
                          : `EasyPost (${easyPostTestResult.target?.toUpperCase() || 'KEY'}) Connection Failed`}
                      </p>
                      <p className="font-normal text-[11px] mt-0.5 whitespace-pre-wrap">{easyPostTestResult.message}</p>
                    </div>
                  </div>
                )}

                {/* Carrier Accounts Info Box */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center space-x-2 text-xs font-bold text-slate-800">
                    <Truck className="w-4 h-4 text-indigo-600" />
                    <span>EasyPost Carrier Accounts (USPS vs UPS DAP)</span>
                  </div>
                  <div className="text-xs text-slate-600 space-y-2">
                    <p>
                      <strong>USPS:</strong> Enabled by default for all EasyPost accounts. Provides commercial discounted rates for Priority Mail, Ground Advantage, and Express Mail.
                    </p>
                    <p>
                      <strong>UPS (UPS Digital Access Program):</strong> To generate native UPS labels and receive live UPS discounted rates, enable <strong>UPS DAP</strong> in your{' '}
                      <a
                        href="https://www.easypost.com/account/carrier-accounts"
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 font-bold underline hover:text-indigo-800 inline-flex items-center space-x-0.5"
                      >
                        <span>EasyPost Dashboard &gt; Carrier Accounts</span>
                        <ExternalLink className="w-3 h-3 ml-0.5 inline" />
                      </a>. If UPS is not enabled on your EasyPost account, orders will automatically fulfill via USPS.
                    </p>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => handleTestEasyPost()}
                    disabled={testingEasyPost && testingKeyTarget === 'active'}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs px-4 py-2.5 rounded-lg border border-slate-300 flex items-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    <Truck className="w-4 h-4 text-indigo-600" />
                    <span>{testingEasyPost && testingKeyTarget === 'active' ? 'Testing Active Key...' : 'Test Active EasyPost Key'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs px-5 py-2.5 rounded-lg shadow-sm flex items-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Updating...' : 'Update EasyPost Config'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SECTION 3B: INVENTORY APP INTEGRATION */}
          {activeSection === 'inventory' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <ExternalLink className="w-5 h-5 text-indigo-600" />
                  <span>BlueCat Bobbins Inventory App Integration</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure the shared <code className="font-mono text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded">inventory_app_url</code> stored in the MySQL <code className="font-mono text-slate-700 bg-slate-100 px-1 py-0.5 rounded">Configuration</code> table. When a shipment is marked Shipped, the backend automatically notifies the Inventory app to deduct PVC pipe cores and Spinolution washers.
                </p>
              </div>

              <div
                className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                  settings.inventoryWebhookKeyConfigured
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  {settings.inventoryWebhookKeyConfigured ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <div>
                    <span className="font-bold">
                      {settings.inventoryWebhookKeyConfigured
                        ? 'Webhook Secret Configured (Server-Side Only)'
                        : 'Webhook Secret Not Detected in Configuration Table'}
                    </span>
                    <p className="text-[11px] opacity-85 mt-0.5">
                      <code className="font-mono">automation_webhook_key</code> is read directly on the server from MySQL <code className="font-mono">Configuration</code> and is never exposed to browser JavaScript.
                    </p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleSaveInventorySettings} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Inventory App URL (<code className="font-mono text-indigo-700">inventory_app_url</code>)
                  </label>
                  <input
                    type="url"
                    value={inventoryAppUrl}
                    onChange={(e) => setInventoryAppUrl(e.target.value)}
                    placeholder="https://inventory.bluecatbobbins.com"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Any trailing slash is automatically stripped on save. Webhook target:{' '}
                    <code className="font-mono text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                      {(inventoryAppUrl.trim().replace(/\/+$/, '') || 'https://inventory.bluecatbobbins.com')}/api/hooks/shipment-shipped
                    </code>
                  </p>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs px-5 py-2.5 rounded-lg shadow-sm flex items-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save Inventory App URL'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SECTION 4: MSSQL DATABASE CONFIG & DDL */}
          {activeSection === 'mssql' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <Database className="w-5 h-5 text-indigo-600" />
                  <span>Microsoft SQL Server (MS SQL) Connection &amp; Schema DDL</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure real MS SQL Server connection credentials, test database accessibility, and view table creation DDL scripts.
                </p>
              </div>

              {/* Status Banner */}
              <div
                className={`p-4 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  settings.mssqlConnected
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-start space-x-2.5">
                  {settings.mssqlConnected ? (
                    <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <span className="font-bold block">
                      {settings.mssqlConnected
                        ? `Connected to MS SQL Database (${settings.mssqlServer})`
                        : 'MS SQL Server Disconnected or Unreachable'}
                    </span>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      {settings.mssqlConnected
                        ? 'The node backend is successfully connected to your external MS SQL instance.'
                        : settings.mssqlError ||
                          'Could not establish socket connection to MS SQL Server. The app is falling back to local operational memory state.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleTestMssqlConnection}
                  disabled={testingMssql}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-semibold px-3.5 py-1.5 rounded-lg shrink-0 flex items-center justify-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50 text-xs"
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>{testingMssql ? 'Testing...' : 'Test Connection'}</span>
                </button>
              </div>

              {/* Form Controls */}
              <form onSubmit={handleSaveMssql} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      MySQL Server Host / IP
                    </label>
                    <input
                      type="text"
                      value={mssqlServer}
                      onChange={(e) => setMssqlServer(e.target.value)}
                      placeholder="e.g. mysql8002.site4now.net"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Port (Default: 3306)</label>
                    <input
                      type="number"
                      value={mssqlPort}
                      onChange={(e) => setMssqlPort(e.target.value)}
                      placeholder="3306"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Database Name</label>
                    <input
                      type="text"
                      value={mssqlDatabase}
                      onChange={(e) => setMssqlDatabase(e.target.value)}
                      placeholder="e.g. db_a7ef02_bluecatbobbins"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">SQL User Account</label>
                    <input
                      type="text"
                      value={mssqlUser}
                      onChange={(e) => setMssqlUser(e.target.value)}
                      placeholder="e.g. sa or app_user"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">SQL User Password</label>
                    <input
                      type="password"
                      value={mssqlPassword}
                      onChange={(e) => setMssqlPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center space-x-2 pt-6">
                    <input
                      type="checkbox"
                      id="mssqlEncrypt"
                      checked={mssqlEncrypt}
                      onChange={(e) => setMssqlEncrypt(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                    />
                    <label htmlFor="mssqlEncrypt" className="text-xs font-medium text-slate-700 cursor-pointer">
                      Require Encrypted SSL Connection
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={handleTestMssqlConnection}
                    disabled={testingMssql}
                    className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs px-4 py-2 rounded-lg border border-indigo-200 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {testingMssql ? 'Testing connection...' : 'Test Connection Now'}
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-5 py-2 rounded-lg shadow-sm cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save MS SQL Connection Config'}
                  </button>
                </div>
              </form>

              {/* Test Diagnostics Result Box */}
              {testResult && (
                <div
                  className={`p-4 rounded-xl border text-xs font-mono overflow-x-auto ${
                    testResult.success
                      ? 'bg-emerald-950 border-emerald-800 text-emerald-300'
                      : 'bg-rose-950 border-rose-800 text-rose-300'
                  }`}
                >
                  <span className="font-bold block mb-1">
                    {testResult.success ? '✅ CONNECTION SUCCESSFUL:' : '❌ CONNECTION FAILED:'}
                  </span>
                  <p>{testResult.message}</p>
                  {testResult.version && (
                    <p className="mt-1 text-[11px] text-emerald-400 opacity-80">
                      Server Version: {testResult.version}
                    </p>
                  )}
                </div>
              )}

              {/* Guide box for local / personal web server setup */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs text-slate-600">
                <h4 className="font-bold text-slate-800 flex items-center space-x-1.5">
                  <Server className="w-4 h-4 text-indigo-600" />
                  <span>Connecting Your Personal or Remote MS SQL Database</span>
                </h4>
                <p>
                  To connect this cloud-hosted app to an MS SQL Server database on your local network or web server:
                </p>
                <ul className="list-disc list-inside space-y-1 pl-1 text-[11px] text-slate-600">
                  <li>
                    <strong>Network Accessibility:</strong> Ensure your SQL Server host domain or public IP is reachable over the Internet. (Internal hostnames like <code className="bg-slate-200 px-1 py-0.5 rounded text-slate-800">sql-east.internal.company.net</code> or <code className="bg-slate-200 px-1 py-0.5 rounded text-slate-800">localhost</code> cannot be resolved from Cloud Run).
                  </li>
                  <li>
                    <strong>Firewall &amp; Port:</strong> Open TCP Port <strong>1433</strong> in your firewall / router port forwarding settings for SQL Server.
                  </li>
                  <li>
                    <strong>SQL Authentication:</strong> Enable <em>SQL Server and Windows Authentication mode</em> in SQL Server Management Studio (SSMS) and create a SQL user account.
                  </li>
                  <li>
                    <strong>Environment Variables:</strong> You can also set <code className="bg-slate-200 px-1 py-0.5 rounded text-slate-800">MSSQL_SERVER</code>, <code className="bg-slate-200 px-1 py-0.5 rounded text-slate-800">MSSQL_DATABASE</code>, <code className="bg-slate-200 px-1 py-0.5 rounded text-slate-800">MSSQL_USER</code>, and <code className="bg-slate-200 px-1 py-0.5 rounded text-slate-800">MSSQL_PASSWORD</code> in your environment.
                  </li>
                </ul>
              </div>

              {/* Dev / Production Table Isolation & Clone Card */}
              <div className="bg-indigo-50/50 border border-indigo-200 rounded-xl p-4 space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="font-bold text-indigo-950 flex items-center space-x-2">
                    <Database className="w-4 h-4 text-indigo-600" />
                    <span>Database Environment Table Isolation</span>
                  </h4>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider w-fit ${
                    appEnv === 'prod' ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
                  }`}>
                    Currently in {appEnv.toUpperCase()} Mode
                  </span>
                </div>
                <p className="text-slate-600 text-[11px] leading-relaxed">
                  The application dynamically selects the shipping table depending on the active environment switch:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-lg bg-white border border-indigo-100">
                    <span className="font-bold text-slate-800 block">Development Table</span>
                    <code className="text-indigo-600 font-mono font-bold block mt-0.5">[dbo].[shippingdev]</code>
                    <span className="text-slate-500 text-[10px]">All other tables ([dbo].[Packages], [dbo].[Configuration], etc.) remain shared.</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-indigo-100">
                    <span className="font-bold text-slate-800 block">Production Table</span>
                    <code className="text-emerald-700 font-mono font-bold block mt-0.5">[dbo].[Shipping]</code>
                    <span className="text-slate-500 text-[10px]">Live shipping order records and label fulfillment tracking.</span>
                  </div>
                </div>
                <div className="pt-1 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">Need to clone latest production data into dev?</span>
                  <button
                    type="button"
                    onClick={handleCloneDevTable}
                    disabled={cloningTable}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-3 py-1.5 rounded-lg flex items-center space-x-1.5 cursor-pointer shadow-sm disabled:opacity-50 text-xs"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>{cloningTable ? 'Cloning Table...' : 'Clone [Shipping] to [shippingdev]'}</span>
                  </button>
                </div>
                {cloneResult && (
                  <div className={`p-2.5 rounded-lg text-xs font-medium ${
                    cloneResult.success ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-rose-100 text-rose-900 border border-rose-300'
                  }`}>
                    {cloneResult.success ? '✅ ' : '❌ '}
                    {cloneResult.message}
                  </div>
                )}
              </div>

              {/* SQL DDL Code Snippet Box */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-600 tracking-wider">
                    MS SQL Table Creation DDL Script:
                  </span>
                  <button
                    onClick={copyDdlToClipboard}
                    className="flex items-center space-x-1 text-xs text-indigo-600 hover:underline cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedDdl ? 'Copied to Clipboard!' : 'Copy SQL Script'}</span>
                  </button>
                </div>

                <pre className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-[11px] text-emerald-400 font-mono overflow-x-auto max-h-72 leading-relaxed">
                  {ddlScript}
                </pre>
              </div>
            </div>
          )}

          {/* SECTION 5: DATABASE SECURITY & USER ACCOUNTS */}
          {activeSection === 'security' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <ShieldCheck className="w-5 h-5 text-indigo-600" />
                    <span>Database Security &amp; User Accounts</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Usernames and encrypted SHA-256 password hashes are stored in the <code className="font-mono text-indigo-600 font-semibold bg-indigo-50 px-1 py-0.5 rounded border border-indigo-100">[dbo].[Users]</code> table in MS SQL.
                  </p>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={fetchDbUsers}
                    disabled={loadingUsers}
                    className="inline-flex items-center space-x-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowAddUser(!showAddUser);
                      setUserMsg(null);
                    }}
                    className="inline-flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add User Account</span>
                  </button>
                </div>
              </div>

              {userMsg && (
                <div
                  className={`px-4 py-3 rounded-lg text-xs flex items-center space-x-2 font-medium ${
                    userMsg.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {userMsg.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  )}
                  <span>{userMsg.text}</span>
                </div>
              )}

              {/* ADD NEW USER FORM */}
              {showAddUser && (
                <div className="bg-indigo-50/50 border border-indigo-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-900 flex items-center space-x-2">
                      <UserPlus className="w-4 h-4 text-indigo-600" />
                      <span>Create New User Account in Database</span>
                    </h4>
                    <button
                      onClick={() => setShowAddUser(false)}
                      className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer font-medium"
                    >
                      Cancel
                    </button>
                  </div>

                  <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Username <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        placeholder="e.g. jsmith"
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Password <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="password"
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        placeholder="Enter account password..."
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                      <input
                        type="text"
                        value={newUserFullName}
                        onChange={(e) => setNewUserFullName(e.target.value)}
                        placeholder="e.g. John Smith"
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Role Permission</label>
                      <select
                        value={newUserRole}
                        onChange={(e) => setNewUserRole(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      >
                        <option value="Admin">Admin (Full Access &amp; Settings)</option>
                        <option value="Staff">Staff (Shipping, Labels &amp; Rates)</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2 pt-2 flex justify-end space-x-2">
                      <button
                        type="button"
                        onClick={() => setShowAddUser(false)}
                        className="bg-white border border-slate-300 text-slate-700 font-semibold text-xs px-4 py-2 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs px-5 py-2 rounded-lg shadow-sm cursor-pointer"
                      >
                        Save User to Database
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* CHANGE USER PASSWORD MODAL / FORM */}
              {changeUserModal && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-amber-900 flex items-center space-x-2">
                      <KeyRound className="w-4 h-4 text-amber-600" />
                      <span>Update Password for User: <strong className="text-amber-950 font-mono underline">{changeUserModal}</strong></span>
                    </h4>
                    <button
                      onClick={() => setChangeUserModal(null)}
                      className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer font-medium"
                    >
                      Close
                    </button>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="password"
                      value={changePasswordVal}
                      onChange={(e) => setChangePasswordVal(e.target.value)}
                      placeholder="Enter new password for this user..."
                      className="flex-1 bg-white border border-amber-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                    <button
                      onClick={() => handleChangePassword(changeUserModal)}
                      disabled={!changePasswordVal}
                      className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-4 py-2 rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      Update Password
                    </button>
                  </div>
                </div>
              )}

              {/* USERS TABLE */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Username</th>
                      <th className="px-4 py-3">Full Name</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Last Login</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {dbUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400 italic">
                          {loadingUsers ? 'Loading user accounts from Database...' : 'No users found in Database.'}
                        </td>
                      </tr>
                    ) : (
                      dbUsers.map((user) => (
                        <tr key={user.username} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-900 flex items-center space-x-2">
                            <div className="w-7 h-7 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center font-bold text-xs uppercase">
                              {user.username.charAt(0)}
                            </div>
                            <div>
                              <span className="font-bold text-slate-900">{user.username}</span>
                              {user.id && <span className="text-[10px] text-slate-400 block font-mono">ID: {user.id}</span>}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{user.fullName || '—'}</td>
                          <td className="px-4 py-3">
                            <select
                              value={user.role === 'Admin' ? 'Admin' : 'Staff'}
                              onChange={(e) => handleUpdateUserRole(user.username, e.target.value)}
                              className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm transition-colors ${
                                user.role === 'Admin'
                                  ? 'bg-purple-50 text-purple-900 border-purple-200 hover:bg-purple-100'
                                  : 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100'
                              }`}
                              title="Click to update user role in database"
                            >
                              <option value="Admin">Admin</option>
                              <option value="Staff">Staff</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-slate-500 font-mono text-[11px]">
                            {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Never logged in'}
                          </td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button
                              onClick={() => {
                                setChangeUserModal(user.username);
                                setChangePasswordVal('');
                                setUserMsg(null);
                              }}
                              className="inline-flex items-center space-x-1 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 px-2 py-1 rounded transition-colors cursor-pointer font-medium"
                              title="Change user password"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>Reset Password</span>
                            </button>
                            <button
                              onClick={() => handleDeleteUser(user.username)}
                              className="inline-flex items-center space-x-1 text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2 py-1 rounded transition-colors cursor-pointer font-medium"
                              title="Delete user account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* MASTER BACKUP APP PASSWORD */}
              <div className="pt-6 border-t border-slate-200 space-y-3">
                <div className="flex items-center space-x-2 text-slate-800 font-bold text-xs">
                  <Lock className="w-4 h-4 text-amber-600" />
                  <span>Master Administrative Override Password</span>
                </div>
                <p className="text-xs text-slate-500">
                  Fallback administrative password used if database connectivity is offline:
                </p>

                <form onSubmit={handleSavePassword} className="flex items-center space-x-2 max-w-md">
                  <input
                    type="password"
                    value={appPassword}
                    onChange={(e) => setAppPassword(e.target.value)}
                    placeholder="Enter new master override password..."
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                    required
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-4 py-2 rounded-lg shadow-sm cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {saving ? 'Saving...' : 'Update Master Key'}
                  </button>
                </form>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
