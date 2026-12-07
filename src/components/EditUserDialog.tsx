import { useState, type FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import type { AdminUser, EditUserRequest } from '../../shared/admin';
import Modal from './Modal';
import { inputClass, primaryButton } from '../ui';

export default function EditUserDialog({ user, ownAccount, onSave, onClose }: {
  user: AdminUser; ownAccount: boolean; onSave: (values: EditUserRequest) => Promise<void>; onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (saving) return;
    const form = new FormData(event.currentTarget);
    const values: EditUserRequest = { firstName: String(form.get('firstName') ?? '').trim(), middleName: String(form.get('middleName') ?? '').trim(), lastName: String(form.get('lastName') ?? '').trim(), username: String(form.get('username') ?? '').trim(), role: ownAccount ? 'admin' : form.get('role') as EditUserRequest['role'], status: ownAccount ? 'active' : form.get('status') as EditUserRequest['status'] };
    setSaving(true); setError('');
    try { await onSave(values); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Changes could not be saved.'); }
    finally { setSaving(false); }
  }
  return <Modal title="Edit user" onClose={() => { if (!saving) onClose(); }}><form onSubmit={submit} className="space-y-4">
    <p className="text-sm">Update the account for <span className="font-extrabold text-forest">@{user.username}</span>.</p>
    <div className="grid grid-cols-2 gap-3"><label className="text-sm font-bold">First name<input name="firstName" defaultValue={user.firstName} required maxLength={80} className={`${inputClass} mt-1 h-11 text-base`} /></label><label className="text-sm font-bold">Last name<input name="lastName" defaultValue={user.lastName} required maxLength={80} className={`${inputClass} mt-1 h-11 text-base`} /></label></div>
    <label className="block text-sm font-bold">Middle name <span className="font-normal">(optional)</span><input name="middleName" defaultValue={user.middleName} maxLength={80} className={`${inputClass} mt-1 h-11 text-base`} /></label>
    <label className="block text-sm font-bold">Username<input name="username" defaultValue={user.username} required pattern="[A-Za-z0-9_]{3,32}" minLength={3} maxLength={32} autoCapitalize="none" spellCheck={false} className={`${inputClass} mt-1 h-11 text-base`} /></label>
    <div className="grid grid-cols-2 gap-3"><label className="text-sm font-bold">Role<select name="role" defaultValue={user.role} disabled={ownAccount} className={`${inputClass} mt-1 h-11 text-base disabled:bg-stone-100 disabled:dark:bg-white/5`}><option value="player">Player</option><option value="admin">Admin</option></select></label><label className="text-sm font-bold">Status<select name="status" defaultValue={user.status} disabled={ownAccount} className={`${inputClass} mt-1 h-11 text-base disabled:bg-stone-100 disabled:dark:bg-white/5`}><option value="active">Active</option><option value="suspended">Suspended</option></select></label></div>
    {ownAccount && <p className="text-sm text-stone-500 dark:text-stone-400">Your own administrator role and active status are protected.</p>}
    {error && <p role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-sm text-red-800 dark:text-red-300">{error}</p>}
    <div className="flex gap-3 pt-2"><button type="button" disabled={saving} onClick={onClose} className="min-h-11 flex-1 rounded-lg border border-stone-300 dark:border-[#3b5143] px-4 font-bold hover:bg-stone-100 hover:dark:bg-white/5">Cancel</button><button type="submit" disabled={saving} className={`${primaryButton} min-h-11 flex-[1.5] text-base`}>{saving && <LoaderCircle size={17} className="animate-spin" />}{saving ? 'Saving…' : 'Save changes'}</button></div>
  </form></Modal>;
}
