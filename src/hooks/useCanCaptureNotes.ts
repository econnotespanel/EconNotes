import { useAuth } from '@/contexts/AuthContext';

export function useCanCaptureNotes() {
  const { user, profile, loading, isAdmin } = useAuth();
  // During an account switch the previous profile can briefly remain in context.
  return !loading && !!user && isAdmin === true && (!profile || profile.user_id === user.id);
}
