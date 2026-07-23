import { useAuth } from './features/auth/useAuth';
import { AuthCard } from './features/auth/AuthCard';
import { Dashboard } from './pages/Dashboard';

export default function App() {
  const { token, user, login, logout } = useAuth();

  if (token && user) {
    return <Dashboard token={token} role={user.role} onLogout={logout} />;
  }
  return <AuthCard onLogin={login} />;
}
