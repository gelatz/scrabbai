import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
import { AuthProvider, useAuth } from './auth';
import LoginPage from './pages/LoginPage';
import GameSetupPage from './pages/GameSetupPage';
import GameLobbyPage from './pages/GameLobbyPage';
import AdminUsersPage from './pages/AdminUsersPage';
import AdminDictionaryPage from './pages/AdminDictionaryPage';
import { isAdminRole } from '../shared/admin';
import { primaryButton } from './ui';
import AppFooter from './components/AppFooter';

function AppRoutes() {
  const { user, loading, error, retry } = useAuth();
  const home = user && isAdminRole(user.role) ? '/admin/users' : '/play';
  if (loading) return <main className="grid min-h-svh place-items-center" aria-label="Loading your session"><LoaderCircle className="animate-spin" size={36} /></main>;
  if (error) return <main className="grid min-h-svh place-items-center p-6"><div className="max-w-sm text-center"><h1 className="text-2xl font-black">Let’s reconnect.</h1><p className="my-4 text-stone-600 dark:text-stone-400">We couldn’t reach your account. Check your connection, then try again.</p><button type="button" onClick={retry} className={primaryButton}>Try again</button></div></main>;
  return <Routes>
    <Route path="/login" element={user ? <Navigate to={home} replace /> : <LoginPage key="login" />} />
    <Route path="/register" element={user ? <Navigate to={home} replace /> : <LoginPage key="register" registering />} />
    <Route path="/play" element={user ? <GameSetupPage user={user} /> : <Navigate to="/login" replace />} />
    <Route path="/play/lobby/:code" element={user ? <GameLobbyPage user={user} /> : <Navigate to="/login" replace />} />
    <Route path="/admin/users" element={user ? isAdminRole(user.role) ? <AdminUsersPage user={user} /> : <Navigate to="/play" replace /> : <Navigate to="/login" replace />} />
    <Route path="/admin/dictionary" element={user ? isAdminRole(user.role) ? <AdminDictionaryPage user={user} /> : <Navigate to="/play" replace /> : <Navigate to="/login" replace />} />
    <Route path="*" element={<Navigate to={user ? home : '/login'} replace />} />
  </Routes>;
}
export default function App() { return <BrowserRouter><AuthProvider><div className="flex min-h-svh flex-col bg-cream"><div className="flex flex-1 flex-col [&>*]:min-h-0 [&>*]:flex-1"><AppRoutes /></div><AppFooter/></div></AuthProvider></BrowserRouter>; }
