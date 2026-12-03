import React, { useMemo, useState } from 'react';
import { Plus, Shield, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  ALL_PERMISSIONS,
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_MODERATOR_PERMISSIONS,
  PermissionKey,
  UserAccount,
  UserRole,
} from '../../types/ffa';
import { upsertStaffUser } from '../../lib/dbService';

interface RolesAndUsersManagerProps {
  mode: 'admins' | 'moderators';
}

export const RolesAndUsersManager: React.FC<RolesAndUsersManagerProps> = ({ mode }) => {
  const { user, userProfile, role, isSuperAdmin } = useAuth();
  const { staffUsers } = useData();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [uid, setUid] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [targetRole, setTargetRole] = useState<UserRole>(mode === 'admins' ? 'admin' : 'moderator');
  const [permissions, setPermissions] = useState<PermissionKey[]>(
    mode === 'admins' ? DEFAULT_ADMIN_PERMISSIONS : DEFAULT_MODERATOR_PERMISSIONS
  );
  const [status, setStatus] = useState<'active' | 'inactive' | 'suspended'>('active');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    if (mode === 'admins') {
      return staffUsers.filter((u) => u.role === 'super_admin' || u.role === 'admin');
    }
    return staffUsers.filter((u) => u.role === 'moderator');
  }, [staffUsers, mode]);

  const openCreate = () => {
    setEditing(null);
    setError(null);
    setUid('');
    setName('');
    setEmail('');
    setTargetRole(mode === 'admins' ? 'admin' : 'moderator');
    setPermissions(mode === 'admins' ? DEFAULT_ADMIN_PERMISSIONS : DEFAULT_MODERATOR_PERMISSIONS);
    setStatus('active');
    setOpen(true);
  };

  const openEdit = (u: UserAccount) => {
    setEditing(u);
    setError(null);
    setUid(u.uid);
    setName(u.name);
    setEmail(u.email);
    setTargetRole(u.role);
    setPermissions(u.permissions || []);
    setStatus(u.status);
    setOpen(true);
  };

  const togglePerm = (key: PermissionKey) => {
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSaving(true);
    try {
      await upsertStaffUser(
        {
          uid: user.uid,
          name: userProfile?.name || user.displayName || 'Super Admin',
          email: user.email || '',
          role: (role === 'super_admin' || role === 'admin' ? role : 'admin') as 'super_admin' | 'admin',
        },
        {
          uid,
          name,
          email,
          role: targetRole,
          permissions,
          status,
        },
        !editing
      );
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save user role.');
    } finally {
      setSaving(false);
    }
  };

  const canCreateHere = mode === 'moderators' || isSuperAdmin;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">
            {mode === 'admins' ? 'Admin Management · অ্যাডমিন নিয়ন্ত্রণ' : 'Moderator Management · মডারেটর নিয়ন্ত্রণ'}
          </h1>
          <p className="text-xs text-[#172D25]/65 mt-0.5">
            {mode === 'admins'
              ? 'Super Admin ownership is immutable. Only Super Admin may grant or adjust Admin privileges.'
              : 'Configure Moderator accounts and module-level permissions.'}
          </p>
        </div>
        {canCreateHere && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B]"
          >
            <Plus className="w-4 h-4" />
            Add {mode === 'admins' ? 'Admin' : 'Moderator'}
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[#F3F7F4] text-xs text-[#172D25]/70">
            <tr>
              <th className="text-left px-5 py-3">Name & Email</th>
              <th className="text-left px-4 py-3">Role</th>
              <th className="text-left px-4 py-3">Permissions</th>
              <th className="text-left px-4 py-3">Status</th>
              <th className="text-right px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#075B43]/10">
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-[#172D25]/60">
                  No {mode} configured yet.
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => (
                <tr key={u.uid}>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-[#172D25]">{u.name}</p>
                    <p className="text-xs text-[#172D25]/65">{u.email}</p>
                    <p className="font-mono-num text-[11px] text-[#172D25]/45">{u.uid}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-bold text-[#075B43] uppercase">
                    {u.role.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#172D25]/75">
                    {u.role === 'super_admin'
                      ? 'All System Permissions (Owner)'
                      : `${u.permissions?.length || 0} granted`}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold">{u.status.toUpperCase()}</td>
                  <td className="px-5 py-3.5 text-right">
                    {u.role === 'super_admin' ? (
                      <span className="inline-flex items-center gap-1 text-xs text-[#075B43] font-medium">
                        <Shield className="w-3.5 h-3.5" /> Protected Owner
                      </span>
                    ) : (
                      (isSuperAdmin || u.role === 'moderator') && (
                        <button
                          onClick={() => openEdit(u)}
                          className="px-3 py-1.5 rounded-lg border border-[#075B43]/20 text-xs font-semibold text-[#075B43] hover:bg-[#F3F7F4]"
                        >
                          Configure
                        </button>
                      )
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-display text-lg font-bold">
                {editing ? `Edit ${editing.name}` : `Add ${mode === 'admins' ? 'Admin' : 'Moderator'}`}
              </h2>
              <button onClick={() => setOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            {error && <p className="text-xs text-red-700 bg-red-50 p-3 rounded-xl">{error}</p>}
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Firebase Auth UID *</label>
                <input
                  required
                  disabled={Boolean(editing)}
                  placeholder="Paste user's Firebase UID from login screen"
                  value={uid}
                  onChange={(e) => setUid(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Full Name *</label>
                  <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Google Email *</label>
                  <input required type="email" disabled={Boolean(editing)} value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Role</label>
                  <select
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  >
                    {isSuperAdmin && <option value="admin">Admin</option>}
                    <option value="moderator">Moderator</option>
                    <option value="member">Member (Revoke Staff)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Account Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'inactive' | 'suspended')}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold mb-2">Granular Permissions</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-3 rounded-xl bg-[#F3F7F4]">
                  {ALL_PERMISSIONS.filter(
                    (p) => isSuperAdmin || (p.key !== 'manage_roles' && p.key !== 'view_audit_logs')
                  ).map((p) => (
                    <label key={p.key} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={permissions.includes(p.key)}
                        onChange={() => togglePerm(p.key)}
                        className="accent-[#075B43]"
                      />
                      <span>{p.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl border text-sm">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#075B43] text-white text-sm font-semibold">
                  {saving ? 'Saving...' : 'Save Staff Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
