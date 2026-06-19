'use client';

import { createContext, useContext, useState } from 'react';
import type { Profile } from '@/lib/types';

interface ProfileCtx {
  profile: Profile;
  setProfile: (p: Profile) => void;
}

const Ctx = createContext<ProfileCtx | null>(null);

export function ProfileProvider({
  initial,
  children,
}: {
  initial: Profile;
  children: React.ReactNode;
}) {
  const [profile, setProfile] = useState<Profile>(initial);
  return <Ctx.Provider value={{ profile, setProfile }}>{children}</Ctx.Provider>;
}

export function useProfile(): ProfileCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>');
  return ctx;
}
