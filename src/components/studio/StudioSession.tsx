"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "firebase/auth";
import {
  readUserRole,
  signOutFromStudio,
  subscribeStudioAuth,
} from "@/components/wedding3d/firebaseAuth";

interface StudioSessionValue {
  user: User | null;
  role: string;
  loading: boolean;
  signOut: () => Promise<void>;
}

const StudioSessionContext = createContext<StudioSessionValue | null>(null);

export function StudioSessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeStudioAuth(async (nextUser) => {
      if (cancelled) return;
      setUser(nextUser);
      if (!nextUser) {
        setRole("");
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const nextRole = await readUserRole(nextUser);
        if (!cancelled) setRole(nextRole);
      } catch {
        if (!cancelled) setRole("");
      } finally {
        if (!cancelled) setLoading(false);
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    await signOutFromStudio();
  }, []);

  const value = useMemo(
    () => ({ user, role, loading, signOut }),
    [user, role, loading, signOut]
  );

  return (
    <StudioSessionContext.Provider value={value}>{children}</StudioSessionContext.Provider>
  );
}

export function useStudioSession(): StudioSessionValue {
  const ctx = useContext(StudioSessionContext);
  if (!ctx) {
    throw new Error("useStudioSession must be used inside StudioSessionProvider");
  }
  return ctx;
}
