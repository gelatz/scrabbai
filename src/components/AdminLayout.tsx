import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, ChevronDown, LogOut, Menu, ShieldCheck, UsersRound, X } from 'lucide-react';
import type { AuthUser } from '../../shared/auth';
import { authRequest, useAuth } from '../auth';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';

export default function AdminLayout({ user, children }: { user: AuthUser; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const section = location.pathname.startsWith('/admin/dictionary') ? 'Dictionary' : 'Users';
  const navClass = ({ isActive }: { isActive: boolean }) => `flex min-h-[52px] items-center gap-4 rounded-lg px-4 text-lg ${isActive ? 'bg-[#e9f5d9] dark:bg-[#233b29] font-extrabold text-[#10591f] dark:text-[#bce9bb]' : 'font-semibold hover:bg-green-900/5 hover:dark:bg-white/10'}`;
  async function logout() {
    setLoggingOut(true); setError('');
    try { await authRequest('logout'); setUser(null); navigate('/login', { replace: true }); }
    catch { setError('Sign out failed. Please try again.'); }
    finally { setLoggingOut(false); }
  }
  return <div className="min-h-svh bg-[radial-gradient(ellipse_at_50%_35%,#fffdf9,#fbf6ee)] dark:bg-[radial-gradient(ellipse_at_50%_35%,#192b20,#0d1711)] text-[#3d484c] dark:text-[#e0e9df]">
    {open && <button type="button" aria-label="Close navigation" onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-green-950/30 dark:bg-black/60 backdrop-blur-[2px] lg:hidden" />}
    <aside id="admin-sidebar" aria-label="Admin navigation" className={`fixed inset-y-0 left-0 z-40 flex w-[232px] flex-col border-r border-[#e4dcd2] dark:border-[#3b5143] bg-[#fffdf9] dark:bg-[#17251d] transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex min-h-[82px] items-center justify-between px-7"><Link to="/play" aria-label="Scrabbai home"><Logo compact /></Link><button type="button" aria-label="Close navigation" onClick={() => setOpen(false)} className="absolute top-3 right-2 rounded-md p-1 text-stone-500 dark:text-stone-400 lg:hidden"><X size={17} /></button></div>
      <p className="mt-4 px-7 text-base font-extrabold tracking-[.6px] text-[#555e61] dark:text-[#e0e9df]">ADMIN PANEL</p>
      <nav className="mt-4 space-y-1 px-3">
        <NavLink to="/admin/users" onClick={() => setOpen(false)} className={navClass}><UsersRound size={27} strokeWidth={1.8} />Users</NavLink>
        <NavLink to="/admin/dictionary" onClick={() => setOpen(false)} className={navClass}><BookOpen size={27} strokeWidth={1.7} />Dictionary</NavLink>
      </nav>
      <div className="mx-5 mt-auto border-t border-[#e4dcd2] dark:border-[#3b5143] pt-3 pb-6">{error && <p role="alert" className="mb-2 text-sm text-red-700 dark:text-red-300">{error}</p>}<button type="button" onClick={logout} disabled={loggingOut} className="flex min-h-12 w-full items-center gap-4 rounded-lg px-3 text-lg font-semibold hover:bg-green-900/5 hover:dark:bg-white/10"><LogOut size={27} strokeWidth={1.6} />{loggingOut ? 'Signing out…' : 'Sign out'}</button></div>
    </aside>
    <div className="lg:ml-[232px]">
      <header className="flex min-h-16 items-center justify-between gap-2 border-b border-[#e5dcd2] dark:border-[#3b5143] bg-[#fffaf5]/85 dark:bg-[#17251d] px-3 shadow-[0_2px_6px_#533b1d06] sm:gap-4 sm:px-10">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3"><button type="button" aria-label="Open navigation" aria-expanded={open} aria-controls="admin-sidebar" onClick={() => setOpen(true)} className="rounded-lg p-1 lg:hidden"><Menu size={25} /></button><p className="text-sm font-bold text-[#60696b] dark:text-[#aab8aa] sm:text-lg">Admin <span className="px-1 text-[#374943] dark:text-[#bce9bb]">/</span> <span className="font-extrabold text-[#095422] dark:text-[#bce9bb]">{section}</span></p></div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-6"><ThemeToggle/><span className="hidden items-center gap-3 text-lg font-semibold sm:flex"><ShieldCheck size={27} strokeWidth={1.6} aria-hidden="true" /><span>Administrator</span></span><span className="hidden h-8 w-px bg-[#d7cfc5] dark:bg-[#17251d] sm:block" aria-hidden="true" />
          <details className="relative"><summary aria-label="Account menu" className="flex list-none items-center gap-1 rounded-full marker:hidden [&::-webkit-details-marker]:hidden"><span className="grid size-10 place-items-center rounded-full bg-linear-to-br from-[#389d29] to-[#087016] text-2xl font-extrabold text-white">{(user.firstName || user.username).charAt(0).toUpperCase()}</span><ChevronDown size={13} className="hidden" /></summary><div className="absolute top-13 right-0 z-20 w-52 rounded-xl border border-stone-200 dark:border-[#3b5143] bg-white dark:bg-[#17251d] p-2 text-base shadow-lg"><p className="truncate px-3 py-2 text-sm font-bold text-forest">@{user.username}</p><Link to="/play" className="block rounded-lg px-3 py-2 hover:bg-green-50 hover:dark:bg-[#233b29]">Back to game setup</Link><button type="button" disabled={loggingOut} onClick={logout} className="w-full rounded-lg px-3 py-2 text-left hover:bg-green-50 hover:dark:bg-[#233b29]">Sign out</button></div></details>
        </div>
      </header>
      {children}
    </div>
  </div>;
}
