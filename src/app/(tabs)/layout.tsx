import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@/lib/supabase/server';
import { ProfileProvider } from '@/components/ProfileProvider';
import BottomNav from '@/components/BottomNav';
import type { Profile } from '@/lib/types';

// Shared shell for the primary tabs. Guards auth + onboarding server-side, then
// hands the profile to a client provider so screens can read home location etc.
export default async function TabsLayout({ children }: { children: React.ReactNode }) {
  const supabase = getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile?.home_lat || !profile?.home_lng) redirect('/onboarding');

  return (
    <ProfileProvider initial={profile as Profile}>
      <div className="mx-auto min-h-dvh max-w-md pb-24">{children}</div>
      <BottomNav />
    </ProfileProvider>
  );
}
