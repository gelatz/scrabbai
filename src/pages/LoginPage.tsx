import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CircleAlert, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import BrandPanel from '../components/BrandPanel';
import Logo from '../components/Logo';
import ThemeToggle from '../components/ThemeToggle';
import InfoDialog, { type DialogKind } from '../components/InfoDialog';
import { useAuth, authRequest } from '../auth';
import { textLink } from '../ui';
import { isAdminRole } from '../../shared/admin';

const inputClass = 'h-11 w-full rounded-lg border border-[#b2afa7] dark:border-[#3b5143] bg-transparent px-3 text-base font-semibold text-stone-700 dark:text-stone-200 outline-none transition placeholder:text-stone-500 placeholder:dark:text-stone-400 focus:border-green-700 focus:dark:border-green-500 focus:ring-3 focus:ring-green-700/10 sm:h-12';
const primaryButton = 'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-green-800 dark:border-green-500 bg-linear-to-br from-[#126a2d] to-[#07551e] px-4 py-2.5 text-base font-black text-[#fffbea] transition hover:from-[#0b5724] hover:to-[#06491b] disabled:cursor-wait disabled:opacity-60 sm:min-h-12';

export default function LoginPage({ registering = false }: { registering?: boolean }) {
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const { setUser } = useAuth();
  const navigate = useNavigate();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') ?? '');
    if (registering && password !== form.get('confirmPassword')) { setMessage('Your passwords do not match.'); return; }
    if (new TextEncoder().encode(password).length > 72) { setMessage('Please use a password of at most 72 bytes.'); return; }
    setMessage(''); setSubmitting(true);
    try {
      const result = await authRequest(registering ? 'register' : 'login', {
        username: String(form.get('username') ?? '').trim(), password,
        rememberMe: form.get('rememberMe') === 'on',
        ...(registering ? { firstName: form.get('firstName'), middleName: form.get('middleName'), lastName: form.get('lastName') } : {}),
      });
      if (!result.user) throw new Error('We couldn’t load your account. Please try logging in.');
      setUser(result.user); navigate(isAdminRole(result.user.role) ? '/admin/users' : '/play', { replace: true });
    } catch (error) { setMessage(error instanceof Error ? error.message : 'We couldn’t reach the server. Please try again.'); }
    finally { setSubmitting(false); }
  }
  return <main className="grid min-h-svh lg:grid-cols-2">
    <BrandPanel />
    <section aria-labelledby="welcome-title" className="relative flex min-h-svh min-w-0 flex-col justify-center bg-[radial-gradient(ellipse_at_30%_20%,#fffdf9,#fcf7ef)] dark:bg-[radial-gradient(ellipse_at_30%_20%,#192b20,#0d1711)] px-5 py-5 sm:px-8 sm:py-8 lg:px-10">
      <div className="absolute top-3 right-3 sm:top-5 sm:right-5"><ThemeToggle/></div>
      <div className="mx-auto w-full max-w-[400px]">
        <div className="mb-5 lg:hidden"><Logo compact small /></div>
        <header>
          <h1 id="welcome-title" className="text-[28px] leading-tight font-black tracking-[-.75px] sm:text-[34px] xl:text-[40px]">{registering ? 'Join the wordplay.' : 'Welcome back'}</h1>
          <p className="mt-1 mb-5 text-sm font-semibold text-[#505152] dark:text-[#e0e9df] sm:text-base">{registering ? 'A new word. A new friendly rivalry.' : 'Log in to play Scrabbai.'}</p>
        </header>
        <form onSubmit={submit} className="space-y-3">
          {registering && <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-extrabold">First name<input className={`${inputClass} mt-1`} name="firstName" autoComplete="given-name" required maxLength={80} /></label>
            <label className="block text-sm font-extrabold">Last name<input className={`${inputClass} mt-1`} name="lastName" autoComplete="family-name" required maxLength={80} /></label>
            <label className="col-span-2 block text-sm font-extrabold">Middle name <span className="font-normal text-stone-500 dark:text-stone-400">(optional)</span><input className={`${inputClass} mt-1`} name="middleName" autoComplete="additional-name" maxLength={80} /></label>
          </div>}
          <label className="block text-sm font-extrabold" htmlFor="username">Username
            <input className={`${inputClass} mt-1`} id="username" name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Your username" maxLength={registering ? 32 : 100} pattern={registering ? '[A-Za-z0-9_]{3,32}' : undefined} title={registering ? '3–32 letters, numbers, or underscores' : undefined} required onChange={() => setMessage('')} />
          </label>
          <div>
            <label className="block text-sm font-extrabold" htmlFor="password">Password</label>
            <div className="relative mt-1">
              <input ref={passwordInput} className={`${inputClass} pr-12`} id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={registering ? 'new-password' : 'current-password'} placeholder="••••••••" minLength={registering ? 10 : undefined} maxLength={72} required onChange={() => setMessage('')} />
              <button className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-stone-600 dark:text-stone-400 hover:bg-green-900/5 hover:dark:bg-white/10" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => { setShowPassword(value => !value); passwordInput.current?.focus(); }}>{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button>
            </div>
            {registering && <p className="mt-1.5 text-sm text-stone-500 dark:text-stone-400">At least 10 characters. Maximum 72 bytes.</p>}
          </div>
          {registering ? <label className="block text-sm font-extrabold">Confirm password<input className={`${inputClass} mt-1`} name="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required maxLength={72} /></label> : <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs font-semibold text-[#565653] dark:text-[#e0e9df] sm:text-sm">
            <label className="flex min-h-9 cursor-pointer items-center gap-2"><input className="size-[18px] cursor-pointer rounded accent-green-800" name="rememberMe" type="checkbox" />Remember me</label>
            <button className={`${textLink} min-h-9`} type="button" onClick={() => setDialog('forgot')}>Forgot password?</button>
          </div>}
          {message && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-sm text-red-800 dark:text-red-300"><CircleAlert size={19} className="mt-0.5 shrink-0" /><span>{message}</span></div>}
          <button className={primaryButton} type="submit" disabled={submitting}>{submitting && <LoaderCircle size={18} className="animate-spin" />}{submitting ? 'Please wait…' : registering ? 'Create account' : 'Log in'}</button>
        </form>
        <p className="mt-4 text-center text-sm font-semibold text-[#575754] dark:text-[#e0e9df]">{registering ? 'Already part of the game?' : 'New to Scrabbai?'} <Link className={textLink} to={registering ? '/login' : '/register'}>{registering ? 'Log in' : 'Create an account'}</Link></p>
        {!registering && <div className="mt-3 text-center text-sm"><button className={textLink} type="button" onClick={() => setDialog('guest')}>Play as guest</button></div>}
        <footer className="mt-6 flex items-center justify-center gap-4 text-xs font-semibold text-[#555653] dark:text-[#e0e9df]"><button type="button" className="hover:underline" onClick={() => setDialog('privacy')}>Privacy</button><span className="text-stone-400" aria-hidden="true">|</span><button className="hover:underline" type="button" onClick={() => setDialog('terms')}>Terms</button></footer>
      </div>
    </section>
    {dialog && <InfoDialog kind={dialog} onClose={() => setDialog(null)} />}
  </main>;
}
