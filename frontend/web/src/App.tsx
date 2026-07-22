import { useAuth } from './features/auth/useAuth';
import { AuthCard } from './features/auth/AuthCard';
import { Dashboard } from './pages/Dashboard';

export default function App() {
  const { token, login, logout } = useAuth();

  if (token) return <Dashboard token={token} onLogout={logout} />;
  return <AuthCard onLogin={login} />;
}
