import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@/lib/supabase/server';

// Routing hub: send the user to login, onboarding, or Today depending on
// whether they're signed in and have set a home location.
export default async function Home() {
  const supabase = getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('home_lat, home_lng')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile?.home_lat || !profile?.home_lng) redirect('/onboarding');
  redirect('/today');
}
