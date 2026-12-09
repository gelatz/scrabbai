import { useLocation } from 'react-router-dom';

export default function AppFooter() {
  const admin=useLocation().pathname.startsWith('/admin/');
  return <footer className={`shrink-0 border-t border-[#e4dcd2] bg-cream px-4 py-2 text-center text-[10px] font-semibold text-[#60715f] dark:border-[#3b5143] dark:text-[#aab8aa] sm:py-3 sm:text-xs ${admin?'lg:pl-[248px]':''}`}>
    Developed by Gerald Funtanar
  </footer>;
}
