import { useEffect, useState } from 'react';
import { ChevronDown, LoaderCircle, Pencil, Search, Trash2, UsersRound } from 'lucide-react';
import type { AuthUser } from '../../shared/auth';
import type { AdminUser, EditUserRequest, UsersResponse } from '../../shared/admin';
import { useAuth } from '../auth';
import AdminLayout from '../components/AdminLayout';
import EditUserDialog from '../components/EditUserDialog';
import Modal from '../components/Modal';
import { adminRequest, pageNumbers } from '../admin-api';

function fullName(user: AdminUser): string { return [user.firstName, user.middleName, user.lastName].filter(Boolean).join(' ') || user.username; }

export default function AdminUsersPage({ user }: { user: AuthUser }) {
  const { setUser } = useAuth();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<UsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState<AdminUser | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  useEffect(() => { const timer = window.setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 300); return () => window.clearTimeout(timer); }, [search]);
  useEffect(() => {
    const controller = new AbortController(); let active = true;
    setLoading(true); setError('');
    const query = new URLSearchParams({ search: debouncedSearch, role, status, page: String(page) });
    adminRequest<UsersResponse>(`/users?${query}`, 'GET', undefined, controller.signal).then(data => {
      if (active) { setResult(data); if (data.page !== page) setPage(data.page); }
    }).catch(cause => { if (active) { setResult(null); setError(cause instanceof Error ? cause.message : 'Users could not be loaded.'); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [debouncedSearch, role, status, page, reload]);
  async function save(values: EditUserRequest) {
    if (!editing) return;
    const updated = await adminRequest<{ message: string; user: AdminUser }>(`/users/${editing.uid}`, 'PATCH', values);
    if (updated.user.uid === user.uid) setUser({ ...user, firstName: updated.user.firstName, middleName: updated.user.middleName, lastName: updated.user.lastName, username: updated.user.username, role: updated.user.role });
    setEditing(null); setNotice(updated.message); setReload(value => value + 1);
  }
  async function remove() {
    if (!deleting || deletingBusy) return;
    setDeletingBusy(true); setDeleteError('');
    try {
      const response = await adminRequest<{ message: string }>(`/users/${deleting.uid}`, 'DELETE');
      setDeleting(null); setNotice(response.message); setReload(value => value + 1);
    } catch (cause) { setDeleteError(cause instanceof Error ? cause.message : 'The account could not be deleted.'); }
    finally { setDeletingBusy(false); }
  }
  const total = result?.filteredUsers ?? 0;
  const last = Math.max(1, Math.ceil(total / 8));
  const shownPage = result?.page ?? page;
  const selectClass = 'h-[42px] w-full appearance-none rounded-lg border border-[#b8bfc3] dark:border-[#3b5143] bg-linear-to-b from-white dark:from-[#233b29] to-stone-50/60 dark:to-[#192b20] pr-10 pl-4 text-base font-extrabold text-[#151c19] dark:text-[#bce9bb] outline-none focus:border-green-700 focus:dark:border-green-500 sm:w-[212px]';

  return <AdminLayout user={user}><main className="px-4 pt-8 pb-10 sm:px-8 xl:px-12 xl:pt-9">
    <div className="mb-6"><div className="flex flex-wrap items-center gap-4"><h1 className="text-[30px] leading-tight font-black tracking-[-.5px] text-[#07551e] dark:text-[#bce9bb] sm:text-[36px]">Registered users</h1><span aria-live="polite" className="rounded-full bg-[#e7f6d3] dark:bg-[#233b29] px-5 py-1 text-lg font-extrabold text-[#155b1d] dark:text-[#bce9bb]">{result ? `${result.totalUsers.toLocaleString()} ${result.totalUsers === 1 ? 'user' : 'users'}` : 'Loading…'}</span></div><p className="mt-1 text-lg font-semibold text-[#465257] dark:text-[#e0e9df]">View and manage accounts registered on Scrabbai.</p></div>
    {notice && <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 dark:bg-[#233b29] px-4 py-3 text-sm font-semibold text-green-900 dark:text-green-200">{notice}<button type="button" aria-label="Dismiss notification" onClick={() => setNotice('')} className="rounded px-2 text-lg">×</button></div>}
    <section aria-label="Registered users" className="flex min-h-[600px] flex-col rounded-[15px] border border-[#decebd] dark:border-[#3b5143] bg-white/75 dark:bg-[#17251d] p-4 shadow-[0_3px_9px_#8b623d10] sm:p-6 xl:min-h-[728px]">
      <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="relative w-full lg:max-w-[508px]"><Search className="pointer-events-none absolute top-2.5 left-3.5 text-[#53616b] dark:text-[#aab8aa]" size={23} strokeWidth={1.8} aria-hidden="true" /><label htmlFor="user-search" className="sr-only">Search name or username</label><input id="user-search" type="search" value={search} maxLength={100} onChange={event => { setSearch(event.target.value); setNotice(''); }} placeholder="Search name or username" className="h-[42px] w-full rounded-lg border border-[#b8bfc3] dark:border-[#3b5143] bg-[#fbfbfc]/60 dark:bg-[#17251d] pr-4 pl-13 text-base font-semibold text-[#485560] dark:text-[#e0e9df] outline-none placeholder:text-[#606b77] placeholder:dark:text-[#aab8aa] focus:border-green-700 focus:dark:border-green-500 focus:ring-2 focus:ring-green-700/10" /></div>
        <div className="grid grid-cols-1 gap-3 min-[430px]:grid-cols-2 sm:gap-5"><div className="relative min-w-0"><label htmlFor="role-filter" className="sr-only">Filter by role</label><select id="role-filter" value={role} className={selectClass} onChange={event => { setRole(event.target.value); setPage(1); }}><option value="all">All roles</option><option value="player">Player</option><option value="admin">Admin</option></select><ChevronDown size={19} className="pointer-events-none absolute top-3 right-3 text-[#485560] dark:text-[#e0e9df]" /></div><div className="relative min-w-0"><label htmlFor="status-filter" className="sr-only">Filter by status</label><select id="status-filter" value={status} className={selectClass} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="all">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option></select><ChevronDown size={19} className="pointer-events-none absolute top-3 right-3 text-[#485560] dark:text-[#e0e9df]" /></div></div>
      </div>
      <div className="flex-1 overflow-x-auto" aria-busy={loading}>
        <table className="w-full min-w-[990px] border-collapse text-left text-base"><caption className="sr-only">Registered user accounts, roles, status, registration date, and management actions</caption>
          <thead><tr className="h-[46px] bg-[#edf2e4] dark:bg-[#233b29] text-[#0c4f1c] dark:text-[#bce9bb] [&>th]:px-5 [&>th]:font-extrabold"><th scope="col" className="w-[11%] rounded-l-lg whitespace-nowrap">User ID</th><th scope="col" className="w-[27%]">User</th><th scope="col" className="w-[12%]">Role</th><th scope="col" className="w-[16%]">Status</th><th scope="col" className="w-[16%]">Registered</th><th scope="col" className="w-[18%] rounded-r-lg">Actions</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={6} className="h-80 text-center text-stone-500 dark:text-stone-400"><span role="status" className="inline-flex items-center gap-2"><LoaderCircle size={21} className="animate-spin" />Loading users…</span></td></tr> : error ? <tr><td colSpan={6} className="h-80 text-center"><p role="alert" className="text-red-700 dark:text-red-300">{error}</p><button type="button" onClick={() => setReload(value => value + 1)} className="mt-3 rounded-lg border border-stone-300 dark:border-[#3b5143] px-4 py-2 font-bold hover:bg-green-50 hover:dark:bg-[#233b29]">Try again</button></td></tr> : !result?.users.length ? <tr><td colSpan={6} className="h-80 text-center text-stone-500 dark:text-stone-400"><UsersRound size={36} className="mx-auto mb-3 text-green-800/60 dark:text-green-200" /><p className="font-bold text-[#38553b] dark:text-[#bce9bb]">No users found</p><p className="mt-1 text-sm">Try another name, username, or filter.</p>{(search || role !== 'all' || status !== 'all') && <button type="button" onClick={() => { setSearch(''); setDebouncedSearch(''); setRole('all'); setStatus('all'); setPage(1); }} className="mt-3 font-bold text-green-800 dark:text-green-200 underline underline-offset-4">Clear filters</button>}</td></tr> : result.users.map(account => <tr key={account.uid} className="h-[63px] border-b border-[#dddfe0] dark:border-[#3b5143] last:border-b-0 hover:bg-[#f7faf1]/70 hover:dark:bg-[#17251d] [&>td]:px-5 [&>td]:py-2">
              <td className="whitespace-nowrap font-semibold text-[#58616a] dark:text-[#aab8aa]">USR-{String(account.uid).padStart(3, '0')}</td>
              <td><div className="flex items-center gap-4"><span aria-hidden="true" className="grid size-[38px] shrink-0 place-items-center rounded-full bg-linear-to-br from-[#34a025] to-[#087216] text-xl font-extrabold text-white shadow-[inset_1px_1px_3px_#ffffff30]">{(account.firstName || account.username).charAt(0).toUpperCase()}</span><div className="min-w-0"><p className="max-w-[240px] truncate text-lg leading-tight font-extrabold text-[#115624] dark:text-[#bce9bb]" title={fullName(account)}>{fullName(account)}</p><p className="mt-0.5 max-w-[240px] truncate text-sm leading-tight font-semibold text-[#55616d] dark:text-[#aab8aa]" title={account.username}>@{account.username}</p></div></div></td>
              <td><span className={`inline-block rounded-lg border px-3 py-0.5 text-sm leading-5 font-bold ${account.role === 'admin' ? 'border-[#6eab51] dark:border-[#3b5143] bg-[#eff9e5] dark:bg-[#233b29] text-[#145221] dark:text-[#bce9bb]' : 'border-[#b8bfc3] dark:border-[#3b5143] bg-[#fafafa] dark:bg-[#17251d] text-[#252a2a] dark:text-[#e0e9df]'}`}>{account.role === 'admin' ? 'Admin' : 'Player'}</span></td>
              <td><span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-base leading-5 font-bold ${account.status === 'active' ? 'bg-[#eaf7d9] dark:bg-[#233b29] text-[#145720] dark:text-[#bce9bb]' : 'bg-[#fcebed] dark:bg-[#49212c] text-[#b01820] dark:text-red-300'}`}><span aria-hidden="true" className={`size-2.5 rounded-full ${account.status === 'active' ? 'bg-[#26931c]' : 'bg-[#c63338]'}`} />{account.status === 'active' ? 'Active' : 'Suspended'}</span></td>
              <td className="whitespace-nowrap font-semibold text-[#49545a] dark:text-[#e0e9df]">{account.registeredAt ? new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit', year: 'numeric' }).format(new Date(account.registeredAt)) : <span className="text-sm text-stone-500 dark:text-stone-400">Not recorded</span>}</td>
              <td><div className="flex items-center gap-4 whitespace-nowrap"><button type="button" aria-label={`Edit ${fullName(account)}`} onClick={() => { setEditing(account); setNotice(''); }} className="inline-flex min-h-10 items-center gap-2 rounded-sm font-bold text-[#136420] dark:text-[#bce9bb] hover:underline"><Pencil size={19} strokeWidth={1.9} />Edit</button><span aria-hidden="true" className="h-6 w-px bg-[#c8cdd0] dark:bg-[#17251d]" /><button type="button" aria-label={`Delete ${fullName(account)}`} disabled={account.uid === user.uid} title={account.uid === user.uid ? 'You cannot delete your own account' : `Delete ${fullName(account)}`} onClick={() => { setDeleting(account); setDeleteError(''); setNotice(''); }} className="inline-flex min-h-10 items-center gap-2 rounded-sm font-bold text-[#be111b] dark:text-red-300 hover:underline disabled:opacity-40 disabled:hover:no-underline"><Trash2 size={20} strokeWidth={1.8} />Delete</button></div></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-col justify-between gap-4 border-t border-[#cfd3d3] dark:border-[#3b5143] pt-5 sm:flex-row sm:items-center">
        <p aria-live="polite" className="text-base font-semibold text-[#48545c] dark:text-[#e0e9df]">{loading ? 'Loading users…' : error ? 'Users unavailable' : `Showing ${total ? (shownPage - 1) * 8 + 1 : 0}–${Math.min(shownPage * 8, total)} of ${total.toLocaleString()} ${total === 1 ? 'user' : 'users'}`}</p>
        <nav aria-label="User list pagination" className="flex flex-wrap gap-2.5 text-base font-semibold text-[#333a3d] dark:text-[#e0e9df]"><button type="button" disabled={loading || shownPage <= 1 || Boolean(error)} onClick={() => setPage(shownPage - 1)} className="min-h-9 rounded-lg border border-[#b8bfc3] dark:border-[#3b5143] bg-linear-to-b from-white dark:from-[#233b29] to-stone-100/50 dark:to-[#192b20] px-4 disabled:opacity-50">Previous</button>{pageNumbers(shownPage, last).map(value => typeof value === 'string' ? <span key={value} className="grid min-w-6 place-items-center">…</span> : <button type="button" key={value} aria-current={shownPage === value ? 'page' : undefined} disabled={loading || Boolean(error)} onClick={() => setPage(value)} className={`min-h-9 min-w-10 rounded-lg border px-3 ${shownPage === value ? 'border-[#176523] bg-linear-to-b from-[#278b25] to-[#07591a] font-extrabold text-white' : 'border-[#b8bfc3] dark:border-[#3b5143] bg-linear-to-b from-white dark:from-[#233b29] to-stone-100/50 dark:to-[#192b20] hover:bg-green-50 hover:dark:bg-[#233b29]'}`}>{value}</button>)}<button type="button" disabled={loading || shownPage >= last || Boolean(error)} onClick={() => setPage(shownPage + 1)} className="min-h-9 rounded-lg border border-[#b8bfc3] dark:border-[#3b5143] bg-linear-to-b from-white dark:from-[#233b29] to-stone-100/50 dark:to-[#192b20] px-4 disabled:opacity-50">Next</button></nav>
      </div>
    </section>
    {editing && <EditUserDialog user={editing} ownAccount={editing.uid === user.uid} onSave={save} onClose={() => setEditing(null)} />}
    {deleting && <Modal title="Delete this user?" onClose={() => { if (!deletingBusy) setDeleting(null); }}><p>You’re deleting <strong className="text-[#254d2b] dark:text-[#bce9bb]">{fullName(deleting)}</strong> (@{deleting.username}). They will be signed out and won’t be able to log in. The account is retained in the database for recovery.</p>{deleteError && <p role="alert" className="mt-4 rounded-lg bg-red-50 dark:bg-red-950/50 p-3 text-sm text-red-800 dark:text-red-300">{deleteError}</p>}<div className="mt-6 flex gap-3"><button type="button" disabled={deletingBusy} onClick={() => setDeleting(null)} className="min-h-11 flex-1 rounded-lg border border-stone-300 dark:border-[#3b5143] px-4 font-bold hover:bg-stone-100 hover:dark:bg-white/5">Cancel</button><button type="button" disabled={deletingBusy} onClick={remove} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 font-bold text-white hover:bg-red-800 disabled:opacity-60">{deletingBusy && <LoaderCircle size={17} className="animate-spin" />}{deletingBusy ? 'Deleting…' : 'Delete user'}</button></div></Modal>}
  </main></AdminLayout>;
}
