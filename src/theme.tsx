import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Theme = 'light' | 'dark';
type Preference = Theme | 'system';
const storageKey = 'scrabbai.theme';
const ThemeContext = createContext<{theme:Theme;toggle:()=>void}|null>(null);

function savedPreference(): Preference {
  try { const value=localStorage.getItem(storageKey); return value==='dark'||value==='light'?value:'system'; }
  catch { return 'system'; }
}

export function ThemeProvider({children}:{children:ReactNode}) {
  const [preference,setPreference]=useState<Preference>(savedPreference);
  const [systemTheme,setSystemTheme]=useState<Theme>(()=>matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
  const theme=preference==='system'?systemTheme:preference;

  useEffect(()=>{
    const media=matchMedia('(prefers-color-scheme: dark)');
    const change=()=>setSystemTheme(media.matches?'dark':'light');
    const sync=(event:StorageEvent)=>{if(event.key===storageKey||event.key===null)setPreference(savedPreference());};
    media.addEventListener('change',change); window.addEventListener('storage',sync);
    return()=>{media.removeEventListener('change',change);window.removeEventListener('storage',sync);};
  },[]);
  useEffect(()=>{
    document.documentElement.classList.toggle('dark',theme==='dark');
    document.documentElement.style.colorScheme=theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#0d1711':'#064522');
  },[theme]);

  function toggle() {
    const next=theme==='dark'?'light':'dark';setPreference(next);
    try { localStorage.setItem(storageKey,next); } catch { /* Theme still works when browser storage is disabled. */ }
  }
  return <ThemeContext.Provider value={{theme,toggle}}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context=useContext(ThemeContext);
  if(!context)throw new Error('Theme controls require ThemeProvider.');
  return context;
}
