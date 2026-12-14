import { createContext, useContext, ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { navigateTo } from "@/lib/navigation";
import { API_BASE_URL } from "@/lib/api";

export interface UserProfile {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  /** Decided by the server from its admin allow-list; the admin API re-checks on every call. */
  isAdmin: boolean;
}

type SessionResponse = { user: UserProfile | null; suspended: boolean };

/** Where a signed-in user lands: admins on the admin panel, everyone else on their dashboard. */
export const homePathFor = (user: Pick<UserProfile, "isAdmin"> | null | undefined): string =>
  user?.isAdmin ? "/admin" : "/dashboard";

interface AuthContextType {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  /** The last session check found a suspended account. */
  isSuspended: boolean;
  refetchUser: () => Promise<UserProfile | null | undefined>;
  logout: () => Promise<void>;
  /** Drop the cached session and the old user's data (after deleting or signing out everywhere). */
  clearLocalSession: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  isAuthenticated: false,
  isSuspended: false,
  refetchUser: async () => null,
  logout: async () => {},
  clearLocalSession: () => {},
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();

  const { data: session, isLoading, refetch } = useQuery<SessionResponse>({
    queryKey: ["authMe"],
    queryFn: async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
          credentials: "include",
        });
        if (!res.ok) return { user: null, suspended: false };
        const data = await res.json();
        return { user: data.user ?? null, suspended: data.suspended === true };
      } catch {
        return { user: null, suspended: false };
      }
    },
    retry: false,
    staleTime: 1000 * 30, // 30 seconds cache
  });

  const user = session?.user ?? null;

  const refetchUser = async () => {
    queryClient.invalidateQueries({ queryKey: ["authMe"] });
    queryClient.invalidateQueries({ queryKey: ["me"] });
    const result = await refetch();
    return result.data?.user ?? null;
  };

  // Forget the signed-in state and every cached query that belongs to the old user. The session
  // query itself is overwritten, not removed, so components watching it update immediately.
  const clearLocalSession = () => {
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "authMe" });
    queryClient.setQueryData(["authMe"], { user: null, suspended: false });
  };

  const logout = async () => {
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch (e) {
      console.error("Logout error", e);
    } finally {
      clearLocalSession();
      navigateTo("/login", { replace: true });
    }
  };

  const isAuthenticated = !!user;

  return (
    <AuthContext.Provider
      value={{
        user: user || null,
        isLoading,
        isAuthenticated,
        isSuspended: session?.suspended === true,
        refetchUser,
        logout,
        clearLocalSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
