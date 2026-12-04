import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { clearConversations } from '../assistant/script';
import { api, getErrorMessage } from '../lib/api';
import { openedFromRecoveryLink } from '../lib/recovery-link';
import { SUPABASE_NOT_CONFIGURED, supabase } from '../lib/supabase';
import { AuthContext, type AuthContextValue, type AuthProfile, type AuthStatus } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  // Chưa cấu hình Supabase thì không có phiên nào để khôi phục.
  const [status, setStatus] = useState<AuthStatus>(() => (supabase ? 'loading' : 'anonymous'));
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [recovering, setRecovering] = useState(openedFromRecoveryLink);

  const loadProfile = useCallback(async (): Promise<AuthProfile> => {
    try {
      const { data } = await api.get<AuthProfile>('/auth/me');
      setProfile(data);
      setStatus('authenticated');
      return data;
    } catch (err) {
      setProfile(null);
      setStatus('anonymous');
      throw err;
    }
  }, []);

  // Khôi phục phiên khi tải lại trang; theo dõi đăng xuất (kể cả ở tab khác).
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session) loadProfile().catch(() => undefined);
      else setStatus('anonymous');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecovering(true);
        loadProfile().catch(() => undefined);
      }
      if (event === 'SIGNED_OUT') {
        // Cả khi phiên hết hạn hoặc đăng xuất ở tab khác.
        clearConversations();
        setRecovering(false);
        setProfile(null);
        setStatus('anonymous');
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!supabase) throw new Error(SUPABASE_NOT_CONFIGURED);
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        throw new Error(
          error.code === 'invalid_credentials' || error.status === 400
            ? 'Email hoặc mật khẩu không đúng'
            : 'Không đăng nhập được, vui lòng thử lại sau',
        );
      }
      try {
        return await loadProfile();
      } catch (err) {
        await supabase.auth.signOut();
        throw new Error(getErrorMessage(err));
      }
    },
    [loadProfile],
  );

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    clearConversations();
    setProfile(null);
    setStatus('anonymous');
  }, []);

  const finishRecovery = useCallback(() => setRecovering(false), []);

  const value = useMemo<AuthContextValue>(
    () => ({ status, profile, signIn, signOut, recovering, finishRecovery }),
    [status, profile, signIn, signOut, recovering, finishRecovery],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
