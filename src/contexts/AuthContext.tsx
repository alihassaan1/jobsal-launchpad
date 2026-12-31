import { createContext, useContext, useEffect, useState } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

type UserRole = 'admin' | 'employer' | 'job_seeker';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  userRole: UserRole | null;
  loading: boolean;
  signUp: (email: string, password: string, fullName: string, accountType?: 'job_seeker' | 'employer', companyName?: string) => Promise<{ error: any; signedIn?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signInWithGoogle: () => Promise<void>;
  signInWithLinkedIn: () => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: any }>;
  resendConfirmation: (email: string) => Promise<{ error: any }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);

        // Fetch user role when session changes
        if (session?.user) {
          setTimeout(() => {
            fetchUserRole(session.user.id);
          }, 0);
        } else {
          setUserRole(null);
        }
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchUserRole(session.user.id);
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchUserRole = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

      if (error) throw error;
      const roles = (data as { role: string }[] | null) ?? [];

      console.log('User roles fetched:', roles);

      let resolved: UserRole | null = null;
      if (roles.some((r) => r.role === 'admin')) resolved = 'admin';
      else if (roles.some((r) => r.role === 'employer')) resolved = 'employer';
      else if (roles.some((r) => r.role === 'job_seeker')) resolved = 'job_seeker';

      console.log('Resolved user role:', resolved);
      setUserRole(resolved);
    } catch (error) {
      console.error('Error fetching user roles:', error);
      setUserRole(null);
    }
  };

  const signUp = async (email: string, password: string, fullName: string, accountType: 'job_seeker' | 'employer' = 'job_seeker', companyName?: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('employer-signup', {
        body: { email, password, fullName, accountType, companyName: accountType === 'employer' ? companyName : undefined },
      });

      if (error || (data as any)?.error) {
        // A non-2xx reply puts the function's own message in the response body, not in error.message.
        let message: string = (data as any)?.error || '';
        if (!message && (error as any)?.context && typeof (error as any).context.json === 'function') {
          message = await (error as any).context.clone().json().then((b: any) => b?.error || '').catch(() => '');
        }
        if (!message) message = 'Something went wrong. Please try again in a minute.';
        if (message.toLowerCase().includes('already registered')) {
          const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
          if (!signInError) {
            toast({ title: "Welcome back!", description: "You're signed in." });
            return { error: null, signedIn: true };
          }
          if (/not confirmed/i.test(signInError.message)) {
            // The account exists but was never confirmed: send a fresh link instead of a dead end.
            const resendError = await sendAuthEmail("confirm", email);
            toast(resendError
              ? { title: "Confirm your email", description: "This email already has an account that isn't confirmed yet. Use \"Send a new confirmation link\" on the sign-in tab.", variant: "destructive" }
              : { title: "Check your inbox", description: "This email already has an account. We sent you a new confirmation link: open it, then sign in." });
            return { error: null, signedIn: false };
          }
          message = "This email already has an account. Sign in, or use \"Forgot password\" if you don't remember the password.";
        }
        toast({ title: "Registration failed", description: message, variant: "destructive" });
        return { error: error || new Error(message), signedIn: false };
      }

      toast({
        title: "Check your inbox",
        description: "We sent you a confirmation link. Confirm your email before signing in.",
      });
      return { error: null, signedIn: false };
    } catch (error: any) {
      toast({ title: "Registration failed", description: error.message, variant: "destructive" });
      return { error };
    }
  };

  // Account emails go through our own sender (Resend) via the auth-email function.
  const sendAuthEmail = async (action: "confirm" | "reset", email: string) => {
    const { data, error } = await supabase.functions.invoke("auth-email", { body: { action, email: email.trim() } });
    const message = (data as any)?.error || (error ? "Please try again in a minute." : null);
    return message ? new Error(message) : null;
  };

  const resendConfirmation = async (email: string) => {
    const error = await sendAuthEmail("confirm", email);
    if (error) {
      toast({ title: "Couldn't send the link", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "New confirmation link sent", description: "If an unconfirmed account uses this email, the link is on its way. Check your inbox and spam folder." });
    }
    return { error };
  };

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        toast({
          title: "Login failed",
          description: error.message,
          variant: "destructive",
        });
      }

      return { error };
    } catch (error: any) {
      return { error };
    }
  };

  const signInWithGoogle = async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/`,
        }
      });

      if (error) {
        toast({
          title: "Google sign-in failed",
          description: error.message,
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const signInWithLinkedIn = async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'linkedin_oidc',
        options: {
          redirectTo: `${window.location.origin}/`,
        }
      });

      if (error) {
        toast({
          title: "LinkedIn sign-in failed",
          description: error.message,
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
      toast({
        title: "Signed out successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error signing out",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const resetPassword = async (email: string) => {
    const error = await sendAuthEmail("reset", email);
    if (error) {
      toast({ title: "Password reset failed", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Password reset email sent", description: "If an account uses this email, the reset link is on its way. Check your inbox and spam folder." });
    }
    return { error };
  };


  const value = {
    user,
    session,
    userRole,
    loading,
    signUp,
    signIn,
    signInWithGoogle,
    signInWithLinkedIn,
    signOut,
    resetPassword,
    resendConfirmation,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
