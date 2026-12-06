import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Edit3, Lock, Plus, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog, Switch } from '../../components/ui/Dialog';
import { Input, Select } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateFa, formatNumberFa, roleLabel } from '../../lib/formatters';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import {
  ADMIN_PERMISSION_DEFINITIONS,
  ADMIN_PERMISSION_KEYS,
  type AdminPermissionKey,
  type UserAccount,
  type UserRole,
} from '../../types/kashaneh';

const SECONDARY_ADMIN_ROLES: UserRole[] = ['admin', 'editor', 'advisor'];

export function AdminUsersPage() {
  const { user: currentUser, isPrimaryAdmin } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<UserAccount | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('editor');
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [permissions, setPermissions] = useState<AdminPermissionKey[]>([]);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, typeof ADMIN_PERMISSION_DEFINITIONS>();
    for (const def of ADMIN_PERMISSION_DEFINITIONS) {
      const list = groups.get(def.group) ?? [];
      list.push(def);
      groups.set(def.group, list);
    }
    return Array.from(groups.entries());
  }, []);

  const loadUsers = async () => {
    if (!isPrimaryAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await kashanehApi.listUsers();
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست حساب ها');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, [isPrimaryAdmin]);

  const openCreateModal = () => {
    setEditingAccount(null);
    setFirstName('');
    setLastName('');
    setUsername('');
    setPhone('');
    setRole('editor');
    setPassword('');
    setIsActive(true);
    // Security invariant: newly created secondary admin defaults to ZERO permissions
    setPermissions([]);
    setModalOpen(true);
  };

  const openEditModal = (u: UserAccount) => {
    setEditingAccount(u);
    setFirstName(u.firstName);
    setLastName(u.lastName);
    setUsername(u.username || '');
    setPhone(u.phone);
    setRole(u.role === 'user' ? 'editor' : u.role);
    setPassword('');
    setIsActive(u.isActive);
    setPermissions(
      u.isPrimaryAdmin ? [...ADMIN_PERMISSION_KEYS] : [...(u.permissions ?? [])]
    );
    setModalOpen(true);
  };

  const togglePermission = (key: AdminPermissionKey) => {
    if (editingAccount?.isPrimaryAdmin) return;
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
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
        permissions: editingAccount?.isPrimaryAdmin ? [...ADMIN_PERMISSION_KEYS] : permissions,
        password: password.trim() || undefined,
        isActive: editingAccount?.isPrimaryAdmin ? true : isActive,
      });
      setModalOpen(false);
      await loadUsers();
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

  return (
    <AdminLayout
      title="مدیریت حساب ها و دسترسی مدیران"
      breadcrumb="حساب ها و امنیت مدیران"
      actions={
        <div className="flex items-center gap-2">
          <Link to="/admin/security">
            <Button variant="outline" size="sm">
              <ShieldAlert className="h-4 w-4" />
              نشست ها و امنیت
            </Button>
          </Link>
          {isPrimaryAdmin && (
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              افزودن مدیر فرعی
            </Button>
          )}
        </div>
      }
    >
      <SeoHead
        title="مدیریت حساب ها و مدیران | پنل کاشانه"
        description="ایجاد، ویرایش، تعیین سطح دسترسی و مدیریت حساب های مدیر اصلی و مدیران فرعی در املاک کاشانه."
      />

      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-[#C59B27]/35 bg-[#C59B27]/10 p-4 text-xs leading-6 text-[#0B1F3A] dark:bg-[#C59B27]/10 dark:text-slate-200">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C59B27]" />
          <div>
            <p className="font-bold">قواعد کنترل دسترسی مدیران (RBAC)</p>
            <p className="mt-0.5 text-slate-600 dark:text-slate-300">
              تنها مدیر اصلی سامانه مجاز به ایجاد، ویرایش، تعیین دسترسی های جزیی و حذف مدیران فرعی
              است. هر مدیر فرعی جدید در بدو ایجاد فاقد دسترسی است و فقط بخش های تیک خورده را
              مشاهده و مدیریت می کند.
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
          {loading && <TableSkeleton rows={5} />}
          {!loading && error && <ErrorState description={error} onRetry={loadUsers} />}

          {!loading && !error && (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium">نام و نوع حساب</th>
                    <th className="px-5 py-3 font-medium">نام کاربری</th>
                    <th className="px-5 py-3 font-medium">شماره تلفن</th>
                    <th className="px-5 py-3 font-medium">نقش</th>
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
                            <select
                              aria-label={`نقش ${u.fullName}`}
                              disabled={!isPrimaryAdmin || isSelf}
                              value={u.role === 'user' ? 'editor' : u.role}
                              onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 disabled:opacity-60 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                            >
                              {SECONDARY_ADMIN_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {roleLabel(r)}
                                </option>
                              ))}
                            </select>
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
      </div>

      {/* Create / Edit Secondary Admin + Permissions Modal */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingAccount
            ? editingAccount.isPrimaryAdmin
              ? 'ویرایش مشخصات مدیر اصلی سامانه'
              : 'ویرایش مدیر فرعی و سطح دسترسی'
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
              label="نقش مدیریتی"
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

          {!editingAccount?.isPrimaryAdmin && (
            <Switch checked={isActive} onChange={setIsActive} label="حساب مدیریتی فعال باشد" />
          )}

          {/* Granular Permissions Matrix */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  ماتریس دسترسی به بخش های پنل مدیریت
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {editingAccount?.isPrimaryAdmin
                    ? 'مدیر اصلی سامانه به صورت خودکار دسترسی کامل به تمام بخش ها دارد.'
                    : 'به صورت پیش فرض تمام گزینه ها خاموش هستند؛ فقط بخش های مورد نظر را فعال کنید.'}
                </p>
              </div>
              {!editingAccount?.isPrimaryAdmin && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPermissions([...ADMIN_PERMISSION_KEYS])}
                    className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#C59B27] dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200"
                  >
                    انتخاب همه
                  </button>
                  <button
                    type="button"
                    onClick={() => setPermissions([])}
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
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {items.map((def) => {
                      const checked =
                        Boolean(editingAccount?.isPrimaryAdmin) || permissions.includes(def.key);
                      return (
                        <label
                          key={def.key}
                          className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs transition ${
                            checked
                              ? 'border-[#C59B27]/50 bg-white dark:bg-[#0B172A]'
                              : 'border-slate-200 bg-white/60 dark:border-slate-800 dark:bg-[#0B172A]/60'
                          } ${editingAccount?.isPrimaryAdmin ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'}`}
                        >
                          <input
                            type="checkbox"
                            disabled={Boolean(editingAccount?.isPrimaryAdmin)}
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
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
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

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="حذف حساب مدیر فرعی"
      >
        <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
            آیا از حذف حساب مدیریتی <strong className="text-slate-900 dark:text-white">{deleteTarget?.fullName}</strong>{' '}
            (<span dir="ltr" className="font-mono">@{deleteTarget?.username}</span>) اطمینان دارید؟
            تمام نشست های فعال این حساب نیز بلافاصله باطل می شوند.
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
    </AdminLayout>
  );
}
