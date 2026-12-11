import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  Crown,
  Edit3,
  History,
  KeyRound,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog, Switch } from '../../components/ui/Dialog';
import { Input, Select } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateFa, formatDateTimeFa, formatNumberFa, roleLabel } from '../../lib/formatters';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import {
  ADMIN_ACTION_KEYS,
  ADMIN_ACTION_LABELS,
  ADMIN_CRUD_ACTIONS,
  ADMIN_PERMISSION_DEFINITIONS,
  ADMIN_PERMISSION_KEYS,
  type AdminCrudAction,
  type AdminPermissionKey,
  type AdminStandaloneActionKey,
  type CrudGrantMap,
  type CustomAdminRole,
  type RoleAuditLogItem,
  type UserAccount,
  type UserRole,
} from '../../types/kashaneh';

const SECONDARY_ADMIN_ROLES: UserRole[] = ['admin', 'editor', 'advisor'];

const CRUD_LABELS: Record<AdminCrudAction, string> = {
  view: 'مشاهده',
  create: 'ایجاد',
  edit: 'ویرایش',
  delete: 'حذف',
};

const SUBSECTION_LABELS: Record<string, string> = {
  create_property: 'ایجاد آگهی ملک جدید',
  edit_property: 'ویرایش مشخصات ملک',
  delete_property: 'حذف آگهی ملک',
  change_status: 'تغییر وضعیت انتشار ملک',
  export_list: 'خروجی و چاپ فهرست املاک',
  homepage_cms: 'تنظیمات صفحه اصلی',
  about_contact_cms: 'تنظیمات درباره ما و تماس با ما',
  media_archive: 'مدیریت آرشیو رسانه ها',
  media_batch_delete: 'حذف گروهی فایل های رسانه',
  media_delete: 'حذف تکی از آرشیو رسانه',
  media_replace: 'جایگزینی فایل رسانه',
  media_batch: 'عملیات گروهی رسانه',
  site_settings: 'تنظیمات عمومی سامانه',
  seo_settings: 'تنظیمات عمومی سئو',
  seo_bulk_alt: 'ویرایش گروهی Alt تصاویر',
  seo_analyze: 'تحلیل و بازبینی سئو',
  commission_settings: 'تنظیمات محاسبه کمیسیون',
  android_app: 'تنظیمات نسخه اندروید',
  system_logs: 'مشاهده لاگ های سامانه',
  bot_config: 'تنظیم توکن و پیکربندی ربات ها',
  bot_publish: 'انتشار آگهی در ربات ها',
  external_proxies: 'مدیریت پروکسی و مسیرهای خارجی',
  telegram_bot: 'ربات و کانال تلگرام',
  rubika_bot: 'ربات و کانال روبیکا',
  proxies: 'مدیریت پروکسی و مسیرهای خارجی',
  create_template: 'ایجاد قالب انتشار آگهی',
  edit_template: 'ویرایش ساختار قالب آگهی',
  delete_template: 'حذف قالب آگهی',
  live_preview: 'پیش نمایش زنده آگهی',
  create_message: 'ایجاد اطلاعیه و پیام',
  edit_message: 'ویرایش اطلاعیه و پیام',
  republish_message: 'بازانتشار اطلاعیه با نسخه جدید',
  delete_message: 'حذف اطلاعیه و پیام',
  toggle_visibility: 'تغییر نمایش بخش های سایت و پنل',
  reset_visibility: 'بازگردانی تنظیمات نمایش',
  properties_publish: 'انتشار و تغییر وضعیت آگهی',
  properties_seo: 'تنظیمات سئو اختصاصی ملک',
  messages_republish: 'بازانتشار اطلاعیه با نسخه جدید',
  ad_templates_edit: 'ویرایش ساختار قالب آگهی',
};

function buildEmptyCrudMap(): Record<string, CrudGrantMap> {
  return {};
}

function buildEmptyActionMap(): Record<AdminStandaloneActionKey, boolean> {
  const map = {} as Record<AdminStandaloneActionKey, boolean>;
  for (const key of ADMIN_ACTION_KEYS) {
    map[key] = false;
  }
  return map;
}

function defaultCrudForEnabled(enabled: boolean): CrudGrantMap {
  return { view: enabled, create: enabled, edit: enabled, delete: enabled };
}

type ActiveTab = 'accounts' | 'roles' | 'audit';

export function AdminUsersPage() {
  const { user: currentUser, isPrimaryAdmin } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<ActiveTab>('accounts');
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [roles, setRoles] = useState<CustomAdminRole[]>([]);
  const [subsectionCatalog, setSubsectionCatalog] = useState<Record<string, string[]>>({});
  const [auditLogs, setAuditLogs] = useState<RoleAuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Admin Account Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<UserAccount | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('editor');
  const [customRoleId, setCustomRoleId] = useState<string>('');
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [permissions, setPermissions] = useState<AdminPermissionKey[]>([]);
  const [crudPermissions, setCrudPermissions] = useState<Record<string, CrudGrantMap>>(
    buildEmptyCrudMap
  );
  const [actionPermissions, setActionPermissions] = useState<
    Record<AdminStandaloneActionKey, boolean>
  >(buildEmptyActionMap);
  const [subsectionPermissions, setSubsectionPermissions] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [expandedCrudPerm, setExpandedCrudPerm] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Custom Role Modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<CustomAdminRole | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [roleIsActive, setRoleIsActive] = useState(true);
  const [rolePerms, setRolePerms] = useState<AdminPermissionKey[]>([]);
  const [roleCrud, setRoleCrud] = useState<Record<string, CrudGrantMap>>(buildEmptyCrudMap);
  const [roleActions, setRoleActions] = useState<Record<AdminStandaloneActionKey, boolean>>(
    buildEmptyActionMap
  );
  const [roleSubsections, setRoleSubsections] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [savingRole, setSavingRole] = useState(false);
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<CustomAdminRole | null>(null);
  const [deletingRole, setDeletingRole] = useState(false);

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, typeof ADMIN_PERMISSION_DEFINITIONS>();
    for (const def of ADMIN_PERMISSION_DEFINITIONS) {
      const list = groups.get(def.group) ?? [];
      list.push(def);
      groups.set(def.group, list);
    }
    return Array.from(groups.entries());
  }, []);

  const loadAll = async () => {
    if (!isPrimaryAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [userList, roleRes, auditList] = await Promise.all([
        kashanehApi.listUsers(),
        kashanehApi.listAdminRoles().catch(() => ({ results: [], subsectionCatalog: {} })),
        kashanehApi.listRoleAuditLogs().catch(() => []),
      ]);
      setUsers(userList);
      setRoles(roleRes.results);
      setSubsectionCatalog(roleRes.subsectionCatalog ?? {});
      setAuditLogs(auditList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست حساب ها و نقش ها');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [isPrimaryAdmin]);

  // --------------- Account Modal Handlers ---------------
  const openCreateModal = () => {
    setEditingAccount(null);
    setFirstName('');
    setLastName('');
    setUsername('');
    setPhone('');
    setRole('editor');
    setCustomRoleId('');
    setPassword('');
    setIsActive(true);
    // Security invariant: newly created secondary admin defaults to ZERO permissions
    setPermissions([]);
    setCrudPermissions(buildEmptyCrudMap());
    setActionPermissions(buildEmptyActionMap());
    setSubsectionPermissions({});
    setExpandedCrudPerm({});
    setModalOpen(true);
  };

  const openEditModal = (u: UserAccount) => {
    setEditingAccount(u);
    setFirstName(u.firstName);
    setLastName(u.lastName);
    setUsername(u.username || '');
    setPhone(u.phone);
    setRole(u.role === 'user' ? 'editor' : u.role);
    setCustomRoleId(u.customRoleId || '');
    setPassword('');
    setIsActive(u.isActive);
    setPermissions(
      u.isPrimaryAdmin ? [...ADMIN_PERMISSION_KEYS] : [...(u.permissions ?? [])]
    );
    setCrudPermissions(u.crudPermissions ? { ...u.crudPermissions } : {});
    setActionPermissions({ ...buildEmptyActionMap(), ...(u.actionPermissions ?? {}) });
    setSubsectionPermissions(u.subsectionPermissions ? { ...u.subsectionPermissions } : {});
    setExpandedCrudPerm({});
    setModalOpen(true);
  };

  const handleApplyCustomRoleToAccount = (nextRoleId: string) => {
    setCustomRoleId(nextRoleId);
    if (!nextRoleId || editingAccount?.isPrimaryAdmin) return;
    const found = roles.find((r) => r.id === nextRoleId);
    if (!found) return;
    setPermissions([...found.permissions]);
    setCrudPermissions({ ...found.crudPermissions });
    setActionPermissions({ ...buildEmptyActionMap(), ...found.actionPermissions });
    setSubsectionPermissions({ ...found.subsectionPermissions });
    showToast('الگوی نقش اعمال شد', `مجوزهای نقش «${found.name}» بارگذاری شد.`, 'info');
  };

  const togglePermission = (key: AdminPermissionKey) => {
    if (editingAccount?.isPrimaryAdmin) return;
    const exists = permissions.includes(key);
    setPermissions((prev) => (exists ? prev.filter((item) => item !== key) : [...prev, key]));
    setCrudPermissions((prev) => ({
      ...prev,
      [key]: defaultCrudForEnabled(!exists),
    }));
  };

  const toggleAccountCrud = (key: AdminPermissionKey, verb: AdminCrudAction) => {
    if (editingAccount?.isPrimaryAdmin) return;
    const current = crudPermissions[key] ?? defaultCrudForEnabled(permissions.includes(key));
    const nextCrud: CrudGrantMap = { ...current, [verb]: !current[verb] };
    setCrudPermissions((prev) => ({ ...prev, [key]: nextCrud }));
    const anyEnabled = ADMIN_CRUD_ACTIONS.some((a) => nextCrud[a]);
    setPermissions((prev) => {
      if (anyEnabled && !prev.includes(key)) return [...prev, key];
      if (!anyEnabled && prev.includes(key)) return prev.filter((x) => x !== key);
      return prev;
    });
  };

  const toggleAccountSubsection = (
    permKey: AdminPermissionKey,
    subKey: string
  ) => {
    if (editingAccount?.isPrimaryAdmin) return;
    setSubsectionPermissions((prev) => {
      const currentPermMap = prev[permKey] ?? {};
      const nextVal = !(currentPermMap[subKey] ?? permissions.includes(permKey));
      return {
        ...prev,
        [permKey]: { ...currentPermMap, [subKey]: nextVal },
      };
    });
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPrimaryAdmin) return;
    const cleanedPhone = sanitizePhoneInput(phone);
    if (!firstName.trim() || !lastName.trim() || !username.trim()) {
      showToast('اطلاعات ناقص', 'نام، نام خانوادگی و نام کاربری الزامی است.', 'error');
      return;
    }
    if (cleanedPhone) {
      const phoneErr = validatePhoneErrorFa(cleanedPhone, {
        required: false,
        label: 'شماره تلفن',
      });
      if (phoneErr) {
        showToast('شماره تلفن نامعتبر', phoneErr, 'error');
        return;
      }
    }
    if (!editingAccount && password.trim().length < 8) {
      showToast(
        'رمز عبور الزامی است',
        'برای ایجاد مدیر فرعی جدید، رمز عبور حداقل ۸ کاراکتر وارد کنید.',
        'error'
      );
      return;
    }
    if (editingAccount && password.trim() && password.trim().length < 8) {
      showToast('رمز عبور کوتاه است', 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.', 'error');
      return;
    }

    setSaving(true);
    try {
      await kashanehApi.createOrUpdateAdminUser({
        id: editingAccount?.id,
        firstName,
        lastName,
        username,
        phone: cleanedPhone,
        role: editingAccount?.isPrimaryAdmin ? 'admin' : role,
        customRoleId: editingAccount?.isPrimaryAdmin ? null : customRoleId || null,
        permissions: editingAccount?.isPrimaryAdmin ? [...ADMIN_PERMISSION_KEYS] : permissions,
        granularPermissions: editingAccount?.isPrimaryAdmin
          ? undefined
          : {
              crud: crudPermissions,
              actions: actionPermissions,
              subsections: subsectionPermissions,
            },
        password: password.trim() || undefined,
        isActive: editingAccount?.isPrimaryAdmin ? true : isActive,
      });
      setModalOpen(false);
      await loadAll();
      showToast(
        editingAccount ? 'حساب مدیر بروزرسانی شد' : 'مدیر فرعی جدید ایجاد شد',
        editingAccount
          ? `${firstName} ${lastName}`
          : `${firstName} ${lastName} (${formatNumberFa(permissions.length)} مجوز فعال)`,
        'success'
      );
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'ذخیره ناموفق بود.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (target: UserAccount, nextRole: UserRole) => {
    if (!isPrimaryAdmin || target.isPrimaryAdmin) return;
    try {
      const updated = await kashanehApi.updateUserAccess(target.id, { role: nextRole });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
      showToast('نقش مدیر تغییر یافت', `${updated.fullName}: ${roleLabel(nextRole)}`, 'success');
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'تغییر نقش ناموفق بود.', 'error');
    }
  };

  const handleStatusChange = async (target: UserAccount, nextActive: boolean) => {
    if (!isPrimaryAdmin || target.isPrimaryAdmin) return;
    try {
      const updated = await kashanehApi.updateUserAccess(target.id, { isActive: nextActive });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
      showToast(
        nextActive ? 'حساب مدیریتی فعال شد' : 'حساب مدیریتی غیرفعال شد',
        updated.fullName,
        'info'
      );
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'تغییر وضعیت ناموفق بود.', 'error');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || !isPrimaryAdmin || deleteTarget.isPrimaryAdmin) return;
    setDeleting(true);
    try {
      await kashanehApi.deleteAdminUser(deleteTarget.id);
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
      showToast('مدیر فرعی حذف شد', deleteTarget.fullName, 'info');
      setDeleteTarget(null);
    } catch (err) {
      showToast('خطا در حذف', err instanceof Error ? err.message : 'حذف حساب ناموفق بود.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  // --------------- Custom Role Modal Handlers ---------------
  const openCreateRoleModal = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleDescription('');
    setRoleIsActive(true);
    setRolePerms([]);
    setRoleCrud(buildEmptyCrudMap());
    setRoleActions(buildEmptyActionMap());
    setRoleSubsections({});
    setRoleModalOpen(true);
  };

  const openEditRoleModal = (r: CustomAdminRole) => {
    setEditingRole(r);
    setRoleName(r.name);
    setRoleDescription(r.description);
    setRoleIsActive(r.isActive);
    setRolePerms([...r.permissions]);
    setRoleCrud({ ...r.crudPermissions });
    setRoleActions({ ...buildEmptyActionMap(), ...r.actionPermissions });
    setRoleSubsections({ ...r.subsectionPermissions });
    setRoleModalOpen(true);
  };

  const toggleRolePermission = (key: AdminPermissionKey) => {
    const exists = rolePerms.includes(key);
    setRolePerms((prev) => (exists ? prev.filter((x) => x !== key) : [...prev, key]));
    setRoleCrud((prev) => ({
      ...prev,
      [key]: defaultCrudForEnabled(!exists),
    }));
  };

  const toggleRoleCrud = (key: AdminPermissionKey, verb: AdminCrudAction) => {
    const current = roleCrud[key] ?? defaultCrudForEnabled(rolePerms.includes(key));
    const nextCrud: CrudGrantMap = { ...current, [verb]: !current[verb] };
    setRoleCrud((prev) => ({ ...prev, [key]: nextCrud }));
    const anyEnabled = ADMIN_CRUD_ACTIONS.some((a) => nextCrud[a]);
    setRolePerms((prev) => {
      if (anyEnabled && !prev.includes(key)) return [...prev, key];
      if (!anyEnabled && prev.includes(key)) return prev.filter((x) => x !== key);
      return prev;
    });
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleName.trim()) {
      showToast('نام نقش الزامی است', 'عنوان فارسی نقش را وارد کنید.', 'error');
      return;
    }
    setSavingRole(true);
    try {
      await kashanehApi.saveAdminRole({
        id: editingRole?.id,
        name: roleName.trim(),
        description: roleDescription.trim(),
        permissions: rolePerms,
        crudPermissions: roleCrud,
        actionPermissions: roleActions,
        subsectionPermissions: roleSubsections,
        isActive: roleIsActive,
      });
      setRoleModalOpen(false);
      await loadAll();
      showToast(
        editingRole ? 'نقش سفارشی بروزرسانی شد' : 'نقش سفارشی جدید ساخته شد',
        roleName.trim(),
        'success'
      );
    } catch (err) {
      showToast('خطا در ذخیره نقش', err instanceof Error ? err.message : 'دوباره تلاش کنید.', 'error');
    } finally {
      setSavingRole(false);
    }
  };

  const handleDeleteRoleConfirm = async () => {
    if (!deleteRoleTarget) return;
    setDeletingRole(true);
    try {
      await kashanehApi.deleteAdminRole(deleteRoleTarget.id);
      setDeleteRoleTarget(null);
      await loadAll();
      showToast('نقش سفارشی حذف شد', deleteRoleTarget.name, 'info');
    } catch (err) {
      showToast(
        'امکان حذف نقش وجود ندارد',
        err instanceof Error ? err.message : 'دوباره تلاش کنید.',
        'error'
      );
    } finally {
      setDeletingRole(false);
    }
  };

  return (
    <AdminLayout
      title="مدیریت حساب ها، نقش ها و دسترسی مدیران"
      breadcrumb="حساب ها و امنیت مدیران"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/security">
            <Button variant="outline" size="sm">
              <ShieldAlert className="h-4 w-4" />
              نشست ها و امنیت
            </Button>
          </Link>
          {isPrimaryAdmin && activeTab === 'roles' && (
            <Button size="sm" onClick={openCreateRoleModal}>
              <Plus className="h-4 w-4" />
              افزودن نقش سفارشی
            </Button>
          )}
          {isPrimaryAdmin && activeTab !== 'roles' && (
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              افزودن مدیر فرعی
            </Button>
          )}
        </div>
      }
    >
      <SeoHead
        title="مدیریت حساب ها و نقش ها | پنل کاشانه"
        description="ایجاد و مدیریت نقش های سفارشی، ماتریس دسترسی جزیی CRUD، انتساب به مدیران فرعی و گزارش ممیزی تغییرات امنیتی."
      />

      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-[#C59B27]/35 bg-[#C59B27]/10 p-4 text-xs leading-6 text-[#0B1F3A] dark:text-slate-200">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C59B27]" />
          <div>
            <p className="font-bold">کنترل دسترسی چندلایه مدیران و نقش های سفارشی (RBAC)</p>
            <p className="mt-0.5 text-slate-600 dark:text-slate-300">
              تنها مدیر اصلی سامانه مجاز به ساخت نقش های سفارشی، تعیین مجوزهای سطح بخش، عملیات
              جزیی (مشاهده، ایجاد، ویرایش، حذف) و دسترسی های مستقل است. مدیر اصلی قابل حذف یا محدود
              شدن نیست و تمام تغییرات نقش ها در گزارش ممیزی ثبت می شوند.
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-[#0B172A]">
          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={`flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'accounts'
                ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#11223D]'
            }`}
          >
            <Users className="h-4 w-4" />
            حساب های مدیران ({formatNumberFa(users.length)})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('roles')}
            className={`flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'roles'
                ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#11223D]'
            }`}
          >
            <KeyRound className="h-4 w-4" />
            نقش ها و سطوح دسترسی سفارشی ({formatNumberFa(roles.length)})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'audit'
                ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#11223D]'
            }`}
          >
            <History className="h-4 w-4" />
            گزارش تغییرات نقش ها ({formatNumberFa(auditLogs.length)})
          </button>
        </div>

        {/* TAB 1: ACCOUNTS */}
        {activeTab === 'accounts' && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
            {loading && <TableSkeleton rows={5} />}
            {!loading && error && <ErrorState description={error} onRetry={loadAll} />}

            {!loading && !error && (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">نام و نوع حساب</th>
                      <th className="px-5 py-3 font-medium">نام کاربری</th>
                      <th className="px-5 py-3 font-medium">شماره تلفن</th>
                      <th className="px-5 py-3 font-medium">نقش سیستمی / سفارشی</th>
                      <th className="px-5 py-3 font-medium">دسترسی بخش ها</th>
                      <th className="px-5 py-3 font-medium">وضعیت</th>
                      <th className="px-5 py-3 font-medium">تاریخ عضویت</th>
                      <th className="px-5 py-3 font-medium">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {users.map((u) => {
                      const isSelf = u.id === currentUser?.id;
                      const isProtectedPrimary = Boolean(u.isPrimaryAdmin);
                      const grantedCount = isProtectedPrimary
                        ? ADMIN_PERMISSION_KEYS.length
                        : (u.permissions?.length ?? 0);

                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-[#11223D]/40">
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {u.fullName}
                              </span>
                              {isProtectedPrimary ? (
                                <Badge variant="gold" className="gap-1">
                                  <Crown className="h-3 w-3" />
                                  مدیر اصلی سامانه
                                </Badge>
                              ) : (
                                <Badge variant="neutral">مدیر فرعی</Badge>
                              )}
                            </div>
                          </td>
                          <td
                            className="px-5 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300"
                            dir="ltr"
                          >
                            {u.username || '—'}
                          </td>
                          <td
                            className="px-5 py-3.5 text-xs text-slate-600 tabular-nums dark:text-slate-300"
                            dir="ltr"
                          >
                            {u.phone || '—'}
                          </td>
                          <td className="px-5 py-3.5">
                            {isProtectedPrimary ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                                <Lock className="h-3.5 w-3.5" />
                                مدیر ارشد (ثابت)
                              </span>
                            ) : (
                              <div className="flex flex-col gap-1">
                                <select
                                  aria-label={`نقش ${u.fullName}`}
                                  disabled={!isPrimaryAdmin || isSelf}
                                  value={u.role === 'user' ? 'editor' : u.role}
                                  onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 disabled:opacity-60 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                                >
                                  {SECONDARY_ADMIN_ROLES.map((r) => (
                                    <option key={r} value={r}>
                                      {roleLabel(r)}
                                    </option>
                                  ))}
                                </select>
                                {u.customRoleName && (
                                  <Badge variant="gold">{u.customRoleName}</Badge>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            {isProtectedPrimary ? (
                              <Badge variant="success">دسترسی کامل به تمام بخش ها</Badge>
                            ) : grantedCount === 0 ? (
                              <Badge variant="danger">بدون دسترسی (۰ بخش)</Badge>
                            ) : (
                              <Badge variant="navy">
                                {formatNumberFa(grantedCount)} از{' '}
                                {formatNumberFa(ADMIN_PERMISSION_KEYS.length)} بخش
                              </Badge>
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            <Switch
                              checked={u.isActive}
                              disabled={!isPrimaryAdmin || isProtectedPrimary || isSelf}
                              onChange={(checked) => handleStatusChange(u, checked)}
                              label={u.isActive ? 'فعال' : 'غیرفعال'}
                            />
                          </td>
                          <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                            {formatDateFa(u.joinedAt)}
                          </td>
                          <td className="px-5 py-3.5">
                            {isPrimaryAdmin && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(u)}
                                  aria-label={`ویرایش ${u.fullName}`}
                                  title="ویرایش و تنظیم دسترسی"
                                  className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A] dark:hover:bg-[#11223D] dark:hover:text-[#D4AF37]"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                {!isProtectedPrimary && !isSelf && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(u)}
                                    aria-label={`حذف ${u.fullName}`}
                                    title="حذف مدیر فرعی"
                                    className="cursor-pointer rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CUSTOM ROLES */}
        {activeTab === 'roles' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {loading && <TableSkeleton rows={3} />}
            {!loading &&
              roles.map((r) => {
                const enabledActionsCount = ADMIN_ACTION_KEYS.filter(
                  (k) => r.actionPermissions?.[k]
                ).length;
                return (
                  <div
                    key={r.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                            {r.name}
                          </h3>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-400" dir="ltr">
                            {r.key}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {r.isSystemDefault && <Badge variant="gold">پیش فرض سامانه</Badge>}
                          <Badge variant={r.isActive ? 'success' : 'neutral'}>
                            {r.isActive ? 'فعال' : 'غیرفعال'}
                          </Badge>
                        </div>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-400">
                        {r.description || 'بدون توضیح اضافه'}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-1.5 text-[11px]">
                        <Badge variant="navy">
                          {formatNumberFa(r.permissions.length)} بخش مجاز
                        </Badge>
                        <Badge variant="neutral">
                          {formatNumberFa(enabledActionsCount)} عملیات مستقل
                        </Badge>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditRoleModal(r)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        ویرایش مجوزها
                      </Button>
                      {!r.isSystemDefault && (
                        <button
                          type="button"
                          onClick={() => setDeleteRoleTarget(r)}
                          aria-label={`حذف نقش ${r.name}`}
                          className="cursor-pointer rounded-xl p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        {/* TAB 3: ROLE AUDIT LOGS */}
        {activeTab === 'audit' && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
            {loading && <TableSkeleton rows={5} />}
            {!loading && auditLogs.length === 0 && (
              <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                هنوز رویداد تغییری در نقش ها و سطوح دسترسی ثبت نشده است.
              </p>
            )}
            {!loading && auditLogs.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">زمان ثبت</th>
                      <th className="px-5 py-3 font-medium">تغییردهنده</th>
                      <th className="px-5 py-3 font-medium">عملیات</th>
                      <th className="px-5 py-3 font-medium">هدف / جزئیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-[#11223D]/40">
                        <td className="px-5 py-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          {formatDateTimeFa(log.timestamp)}
                        </td>
                        <td className="px-5 py-3 text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                          {log.actor}
                        </td>
                        <td className="px-5 py-3 text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {log.action}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {log.details || log.target}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Secondary Admin + Granular Permissions Modal */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingAccount
            ? editingAccount.isPrimaryAdmin
              ? 'ویرایش مشخصات مدیر اصلی سامانه'
              : 'ویرایش مدیر فرعی و سطح دسترسی جزیی'
            : 'افزودن مدیر فرعی جدید'
        }
      >
        <form onSubmit={handleSaveAccount} className="max-h-[75vh] space-y-4 overflow-y-auto pl-1">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="نام"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="مثال: علی"
            />
            <Input
              label="نام خانوادگی"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="مثال: رضایی"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="نام کاربری"
              dir="ltr"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="secondary_admin"
            />
            <Input
              label="شماره تلفن (اختیاری)"
              dir="ltr"
              type="tel"
              inputMode="numeric"
              maxLength={13}
              placeholder={PHONE_PLACEHOLDER_FA}
              value={phone}
              onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="نقش سیستمی پایه"
              disabled={Boolean(editingAccount?.isPrimaryAdmin)}
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              {SECONDARY_ADMIN_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r === 'admin' ? 'مدیر فرعی' : roleLabel(r)}
                </option>
              ))}
            </Select>
            <Input
              label={editingAccount ? 'رمز عبور جدید (اختیاری)' : 'رمز عبور'}
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="حداقل ۸ کاراکتر"
            />
          </div>

          {!editingAccount?.isPrimaryAdmin && roles.length > 0 && (
            <Select
              label="انتخاب از نقش های سفارشی (اختیاری - الگو را اعمال می کند)"
              value={customRoleId}
              onChange={(e) => handleApplyCustomRoleToAccount(e.target.value)}
            >
              <option value="">تنظیم دستی بدون نقش سفارشی</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({formatNumberFa(r.permissions.length)} بخش)
                </option>
              ))}
            </Select>
          )}

          {!editingAccount?.isPrimaryAdmin && (
            <Switch checked={isActive} onChange={setIsActive} label="حساب مدیریتی فعال باشد" />
          )}

          {/* Granular Permissions Matrix with CRUD & Subsections */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  ماتریس دسترسی جزیی به بخش ها و عملیات (CRUD)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {editingAccount?.isPrimaryAdmin
                    ? 'مدیر اصلی سامانه به صورت خودکار دسترسی کامل به تمام بخش ها دارد.'
                    : 'به صورت پیش فرض تمام گزینه ها خاموش هستند؛ هر بخش و سطح عملیات مجاز را دقیق انتخاب کنید.'}
                </p>
              </div>
              {!editingAccount?.isPrimaryAdmin && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPermissions([...ADMIN_PERMISSION_KEYS]);
                      const nextCrud: Record<string, CrudGrantMap> = {};
                      for (const k of ADMIN_PERMISSION_KEYS) nextCrud[k] = defaultCrudForEnabled(true);
                      setCrudPermissions(nextCrud);
                    }}
                    className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#C59B27] dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200"
                  >
                    انتخاب همه
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPermissions([]);
                      setCrudPermissions({});
                      setActionPermissions(buildEmptyActionMap());
                      setSubsectionPermissions({});
                    }}
                    className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-rose-400 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200"
                  >
                    لغو همه
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {groupedPermissions.map(([groupName, items]) => (
                <div key={groupName} className="space-y-2">
                  <p className="text-[11px] font-bold text-[#C59B27]">{groupName}</p>
                  <div className="grid grid-cols-1 gap-2">
                    {items.map((def) => {
                      const isPrimaryTarget = Boolean(editingAccount?.isPrimaryAdmin);
                      const checked = isPrimaryTarget || permissions.includes(def.key);
                      const crudMap =
                        crudPermissions[def.key] ?? defaultCrudForEnabled(checked);
                      const subKeys = subsectionCatalog[def.key] ?? [];
                      const isExpanded = Boolean(expandedCrudPerm[def.key]);

                      return (
                        <div
                          key={def.key}
                          className={`rounded-xl border p-3 text-xs transition ${
                            checked
                              ? 'border-[#C59B27]/50 bg-white dark:bg-[#0B172A]'
                              : 'border-slate-200 bg-white/60 dark:border-slate-800 dark:bg-[#0B172A]/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <label
                              className={`flex flex-1 items-start gap-2.5 ${
                                isPrimaryTarget ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={isPrimaryTarget}
                                checked={checked}
                                onChange={() => togglePermission(def.key)}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0B1F3A] accent-[#C59B27]"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 dark:text-white">
                                  {def.label}
                                </p>
                                <p className="mt-0.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                                  {def.description}
                                </p>
                              </div>
                            </label>

                            {!isPrimaryTarget && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedCrudPerm((prev) => ({
                                    ...prev,
                                    [def.key]: !isExpanded,
                                  }))
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-[#060F1D] dark:text-slate-300"
                              >
                                تنظیم جزیی
                                <ChevronDown
                                  className={`h-3 w-3 transition-transform ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>
                            )}
                          </div>

                          {!isPrimaryTarget && isExpanded && (
                            <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                              <div className="flex flex-wrap gap-2">
                                {ADMIN_CRUD_ACTIONS.map((verb) => (
                                  <label
                                    key={verb}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-[#060F1D]"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(crudMap[verb])}
                                      onChange={() => toggleAccountCrud(def.key, verb)}
                                      className="h-3.5 w-3.5 accent-[#C59B27]"
                                    />
                                    <span>{CRUD_LABELS[verb]}</span>
                                  </label>
                                ))}
                              </div>
                              {subKeys.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {subKeys.map((subKey) => {
                                    const subChecked =
                                      subsectionPermissions[def.key]?.[subKey] ?? checked;
                                    return (
                                      <label
                                        key={subKey}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/70 px-2 py-1 text-[11px] text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/20 dark:text-amber-200"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={Boolean(subChecked)}
                                          onChange={() => toggleAccountSubsection(def.key, subKey)}
                                          className="h-3.5 w-3.5 accent-[#C59B27]"
                                        />
                                        <span>{SUBSECTION_LABELS[subKey] ?? subKey}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {!editingAccount?.isPrimaryAdmin && (
              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="text-[11px] font-bold text-[#C59B27]">عملیات مستقل و حساس</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ADMIN_ACTION_KEYS.map((actionKey) => (
                    <label
                      key={actionKey}
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 text-[11px] font-medium dark:border-slate-800 dark:bg-[#0B172A]"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(actionPermissions[actionKey])}
                        onChange={() =>
                          setActionPermissions((prev) => ({
                            ...prev,
                            [actionKey]: !prev[actionKey],
                          }))
                        }
                        className="h-4 w-4 accent-[#C59B27]"
                      />
                      <span>{ADMIN_ACTION_LABELS[actionKey]}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" isLoading={saving}>
              ذخیره حساب و دسترسی ها
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Create / Edit Custom Role Modal */}
      <Dialog
        open={roleModalOpen}
        onClose={() => !savingRole && setRoleModalOpen(false)}
        title={editingRole ? `ویرایش نقش سفارشی: ${editingRole.name}` : 'ایجاد نقش سفارشی جدید'}
      >
        <form onSubmit={handleSaveRole} className="max-h-[75vh] space-y-4 overflow-y-auto pl-1">
          <Input
            label="نام فارسی نقش"
            placeholder="مثال: کارشناس ثبت و سئو"
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
          />
          <Input
            label="توضیح کاربرد نقش (اختیاری)"
            placeholder="شرح وظایف و حدود اختیارات این نقش"
            value={roleDescription}
            onChange={(e) => setRoleDescription(e.target.value)}
          />
          <Switch checked={roleIsActive} onChange={setRoleIsActive} label="این نقش فعال باشد" />

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
            <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
              بخش ها و دسترسی های CRUD نقش
            </p>
            <div className="space-y-2">
              {ADMIN_PERMISSION_DEFINITIONS.map((def) => {
                const checked = rolePerms.includes(def.key);
                const crudMap = roleCrud[def.key] ?? defaultCrudForEnabled(checked);
                const subKeys = subsectionCatalog[def.key] ?? [];
                return (
                  <div
                    key={def.key}
                    className="rounded-xl border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-[#0B172A]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex cursor-pointer items-center gap-2 font-semibold">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRolePermission(def.key)}
                          className="h-4 w-4 accent-[#C59B27]"
                        />
                        <span>{def.label}</span>
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ADMIN_CRUD_ACTIONS.map((verb) => (
                          <label
                            key={verb}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] dark:border-slate-700"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(crudMap[verb])}
                              onChange={() => toggleRoleCrud(def.key, verb)}
                              className="h-3 w-3 accent-[#C59B27]"
                            />
                            <span>{CRUD_LABELS[verb]}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    {subKeys.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                        {subKeys.map((sk) => (
                          <label
                            key={sk}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-slate-50 px-2 py-0.5 text-[10px] dark:bg-[#060F1D]"
                          >
                            <input
                              type="checkbox"
                              checked={roleSubsections[def.key]?.[sk] ?? checked}
                              onChange={() =>
                                setRoleSubsections((prev) => ({
                                  ...prev,
                                  [def.key]: {
                                    ...(prev[def.key] ?? {}),
                                    [sk]: !(prev[def.key]?.[sk] ?? checked),
                                  },
                                }))
                              }
                              className="h-3 w-3 accent-[#C59B27]"
                            />
                            <span>{SUBSECTION_LABELS[sk] ?? sk}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <p className="text-[11px] font-bold text-[#C59B27]">عملیات مستقل و حساس</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ADMIN_ACTION_KEYS.map((ak) => (
                  <label
                    key={ak}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 text-[11px] dark:border-slate-800 dark:bg-[#0B172A]"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(roleActions[ak])}
                      onChange={() =>
                        setRoleActions((prev) => ({ ...prev, [ak]: !prev[ak] }))
                      }
                      className="h-4 w-4 accent-[#C59B27]"
                    />
                    <span>{ADMIN_ACTION_LABELS[ak]}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={savingRole}
              onClick={() => setRoleModalOpen(false)}
            >
              انصراف
            </Button>
            <Button type="submit" isLoading={savingRole}>
              ذخیره نقش سفارشی
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Secondary Admin Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="حذف حساب مدیر فرعی"
      >
        <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
            آیا از حذف حساب مدیریتی{' '}
            <strong className="text-slate-900 dark:text-white">{deleteTarget?.fullName}</strong> (
            <span dir="ltr" className="font-mono">
              @{deleteTarget?.username}
            </span>
            ) اطمینان دارید؟ تمام نشست های فعال این حساب نیز بلافاصله باطل می شوند.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              انصراف
            </Button>
            <Button
              type="button"
              onClick={handleDeleteConfirm}
              isLoading={deleting}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              تایید و حذف دائمی
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Custom Role Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteRoleTarget)}
        onClose={() => !deletingRole && setDeleteRoleTarget(null)}
        title="حذف نقش سفارشی"
      >
        <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
            آیا از حذف نقش <strong className="text-slate-900 dark:text-white">{deleteRoleTarget?.name}</strong> اطمینان دارید؟
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deletingRole}
              onClick={() => setDeleteRoleTarget(null)}
            >
              انصراف
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={deletingRole}
              onClick={handleDeleteRoleConfirm}
            >
              تایید و حذف نقش
            </Button>
          </div>
        </div>
      </Dialog>
    </AdminLayout>
  );
}
