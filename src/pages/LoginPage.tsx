import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CircleAlert, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import BrandPanel from '../components/BrandPanel';
import Logo from '../components/Logo';
import InfoDialog, { type DialogKind } from '../components/InfoDialog';
import { useAuth, authRequest } from '../auth';
import { inputClass, primaryButton, textLink } from '../ui';
import { isAdminRole } from '../../shared/admin';

function GoogleIcon() {
  return <svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.9 6.1-15Z" />
    <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.5l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.2A20.4 20.4 0 0 0 24 44Z" />
    <path fill="#FBBC05" d="M12.6 28a12.1 12.1 0 0 1 0-8v-5.2H5.8a20 20 0 0 0 0 18.4l6.8-5.2Z" />
    <path fill="#EA4335" d="M24 11.6c3 0 5.7 1 7.8 3l5.8-5.8A19.4 19.4 0 0 0 24 4 20.4 20.4 0 0 0 5.8 14.8l6.8 5.2c1.6-4.8 6.1-8.4 11.4-8.4Z" />
  </svg>;
}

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
  return <main className="grid min-h-svh md:grid-cols-[1.04fr_0.96fr]">
    <BrandPanel />
    <section aria-labelledby="welcome-title" className="flex min-h-svh flex-col justify-center bg-[radial-gradient(ellipse_at_30%_20%,#fffdf9,#fcf7ef)] px-6 py-8 md:px-[10.5%] md:py-12">
      <div className="mb-9 md:hidden"><Logo compact /></div>
      <div className="mx-auto my-auto w-full max-w-[600px]">
        <header>
          <h1 id="welcome-title" className={`font-black tracking-[-1.5px] ${registering ? 'text-4xl leading-tight xl:text-5xl' : 'whitespace-nowrap text-[clamp(35px,4.5vw,72px)] leading-[1.12]'}`}>{registering ? 'Join the wordplay.' : 'Welcome back'}</h1>
          <p className="mt-1 mb-8 text-xl font-semibold text-[#505152] xl:text-[30px]">{registering ? 'A new word. A new friendly rivalry.' : 'Log in to play Scrabbai.'}</p>
        </header>
        {!registering && <>
          <button type="button" onClick={() => setDialog('google')} className="flex min-h-[60px] w-full items-center justify-center gap-5 rounded-xl border-[1.5px] border-[#a6a5a0] bg-transparent px-3 py-3 text-lg font-extrabold text-[#101110] hover:border-green-700 hover:bg-stone-100/70 xl:text-[26px]"><GoogleIcon />Continue with Google</button>
          <div className="my-5 flex items-center gap-5 text-center text-base font-semibold whitespace-nowrap text-[#595958] before:h-px before:flex-1 before:bg-[#d1cec7] after:h-px after:flex-1 after:bg-[#d1cec7] xl:text-xl">or use your username</div>
        </>}
        <form onSubmit={submit} className="space-y-4">
          {registering && <div className="grid grid-cols-2 gap-3">
            <label className="block text-base font-extrabold">First name<input className={`${inputClass} mt-1`} name="firstName" autoComplete="given-name" required maxLength={80} /></label>
            <label className="block text-base font-extrabold">Last name<input className={`${inputClass} mt-1`} name="lastName" autoComplete="family-name" required maxLength={80} /></label>
            <label className="col-span-2 block text-base font-extrabold">Middle name <span className="font-normal text-stone-500">(optional)</span><input className={`${inputClass} mt-1`} name="middleName" autoComplete="additional-name" maxLength={80} /></label>
          </div>}
          <label className="block text-lg font-extrabold xl:text-[23px]" htmlFor="username">Username
            <input className={`${inputClass} mt-1 xl:text-2xl`} id="username" name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Your username" maxLength={registering ? 32 : 100} pattern={registering ? '[A-Za-z0-9_]{3,32}' : undefined} title={registering ? '3–32 letters, numbers, or underscores' : undefined} required onChange={() => setMessage('')} />
          </label>
          <div>
            <label className="block text-lg font-extrabold xl:text-[23px]" htmlFor="password">Password</label>
            <div className="relative mt-1">
              <input ref={passwordInput} className={`${inputClass} pr-14 xl:text-2xl`} id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={registering ? 'new-password' : 'current-password'} placeholder="••••••••" minLength={registering ? 10 : undefined} maxLength={72} required onChange={() => setMessage('')} />
              <button className="absolute inset-y-1 right-2 grid w-10 place-items-center rounded-md text-stone-600 hover:bg-green-900/5" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => { setShowPassword(value => !value); passwordInput.current?.focus(); }}>{showPassword ? <EyeOff size={26} /> : <Eye size={26} />}</button>
            </div>
            {registering && <p className="mt-1.5 text-sm text-stone-500">At least 10 characters. Maximum 72 bytes.</p>}
          </div>
          {registering ? <label className="block text-base font-extrabold">Confirm password<input className={`${inputClass} mt-1`} name="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required maxLength={72} /></label> : <div className="flex items-center justify-between gap-2 py-1 text-sm font-semibold text-[#565653] xl:text-xl">
            <label className="flex cursor-pointer items-center gap-2.5"><input className="size-6 cursor-pointer rounded-md accent-green-800" name="rememberMe" type="checkbox" />Remember me</label>
            <button className={textLink} type="button" onClick={() => setDialog('forgot')}>Forgot password?</button>
          </div>}
          {message && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><CircleAlert size={19} className="mt-0.5 shrink-0" /><span>{message}</span></div>}
          <button className={`${primaryButton} mt-3 xl:min-h-17 xl:text-3xl`} type="submit" disabled={submitting}>{submitting && <LoaderCircle size={24} className="animate-spin" />}{submitting ? 'Please wait…' : registering ? 'Create account' : 'Log in'}</button>
        </form>
        <p className="mt-6 text-center text-base font-semibold text-[#575754] xl:text-[22px]">{registering ? 'Already part of the game?' : 'New to Scrabbai?'} <Link className={textLink} to={registering ? '/login' : '/register'}>{registering ? 'Log in' : 'Create an account'}</Link></p>
        {!registering && <div className="mt-6 text-center text-lg xl:text-[22px]"><button className={textLink} type="button" onClick={() => setDialog('guest')}>Play as guest</button></div>}
        <footer className="mt-12 flex items-center justify-center gap-5 text-base font-semibold text-[#555653]"><button type="button" className="hover:underline" onClick={() => setDialog('privacy')}>Privacy</button><span className="text-stone-400" aria-hidden="true">|</span><button className="hover:underline" type="button" onClick={() => setDialog('terms')}>Terms</button></footer>
      </div>
    </section>
    {dialog && <InfoDialog kind={dialog} onClose={() => setDialog(null)} />}
  </main>;
}
