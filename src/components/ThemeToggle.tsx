import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../theme';

export default function ThemeToggle() {
  const {theme,toggle}=useTheme();
  const label=theme==='dark'?'Switch to light mode':'Switch to dark mode';
  return <button type="button" onClick={toggle} aria-label={label} title={label} aria-pressed={theme==='dark'}
    className="grid size-8 shrink-0 place-items-center rounded-lg border border-green-900/15 bg-white/50 text-green-900 transition hover:bg-green-100 dark:border-white/15 dark:bg-white/5 dark:text-green-200 dark:hover:bg-white/10 sm:size-9">
    {theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}
  </button>;
}
