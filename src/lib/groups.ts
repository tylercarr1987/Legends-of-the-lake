import { getSupabaseBrowser } from './supabase/client';

// =============================================================================
// Groups (§11): create (with a shareable invite code), join by code, leave,
// list, and read the roster. Membership + ownership drive leaderboard scope and
// tournament permissions.
// =============================================================================

export interface Group {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
  created_at: string;
}

export interface GroupSummary extends Group {
  memberCount: number;
  isOwner: boolean;
}

export interface Member {
  user_id: string;
  display_name: string | null;
  joined_at: string;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous 0/O/1/I
function newInviteCode(len = 6): string {
  const a = new Uint32Array(len);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join('');
}

async function currentUserId(): Promise<string> {
  const supabase = getSupabaseBrowser();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  return user.id;
}

export async function createGroup(name: string): Promise<Group> {
  const supabase = getSupabaseBrowser();
  const uid = await currentUserId();
  // Retry once on the (very unlikely) invite-code collision.
  for (let attempt = 0; attempt < 2; attempt++) {
    const code = newInviteCode();
    const { data, error } = await supabase
      .from('groups')
      .insert({ name: name.trim(), invite_code: code, created_by: uid })
      .select('*')
      .single();
    if (!error && data) {
      const group = data as Group;
      const { error: memErr } = await supabase
        .from('group_members')
        .insert({ group_id: group.id, user_id: uid });
      if (memErr) throw new Error(memErr.message);
      return group;
    }
    if (error && !error.message.toLowerCase().includes('invite_code')) {
      throw new Error(error.message);
    }
  }
  throw new Error('Could not generate a unique invite code — try again.');
}

export async function joinGroup(code: string): Promise<Group> {
  const supabase = getSupabaseBrowser();
  const { data, error } = await supabase.rpc('join_group_by_code', { p_code: code });
  if (error) throw new Error(error.message);
  return data as Group;
}

export async function leaveGroup(groupId: string): Promise<void> {
  const supabase = getSupabaseBrowser();
  const uid = await currentUserId();
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', uid);
  if (error) throw new Error(error.message);
}

export async function myGroups(): Promise<GroupSummary[]> {
  const supabase = getSupabaseBrowser();
  const uid = await currentUserId();
  const { data, error } = await supabase
    .from('group_members')
    .select('group:groups(id,name,invite_code,created_by,created_at)')
    .eq('user_id', uid);
  if (error) throw new Error(error.message);

  const groups = (data ?? [])
    .map((r) => (r as { group: Group | null }).group)
    .filter((g): g is Group => !!g);

  // Member counts (one count query per group — small N).
  const summaries = await Promise.all(
    groups.map(async (g) => {
      const { count } = await supabase
        .from('group_members')
        .select('*', { count: 'exact', head: true })
        .eq('group_id', g.id);
      return { ...g, memberCount: count ?? 0, isOwner: g.created_by === uid };
    }),
  );
  return summaries.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getGroup(groupId: string): Promise<GroupSummary> {
  const supabase = getSupabaseBrowser();
  const uid = await currentUserId();
  const { data, error } = await supabase
    .from('groups')
    .select('id,name,invite_code,created_by,created_at')
    .eq('id', groupId)
    .single();
  if (error) throw new Error(error.message);
  const g = data as Group;
  const { count } = await supabase
    .from('group_members')
    .select('*', { count: 'exact', head: true })
    .eq('group_id', groupId);
  return { ...g, memberCount: count ?? 0, isOwner: g.created_by === uid };
}

export async function groupMembers(groupId: string): Promise<Member[]> {
  const supabase = getSupabaseBrowser();
  const { data, error } = await supabase
    .from('group_members')
    .select('user_id, joined_at, profiles(display_name)')
    .eq('group_id', groupId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => {
    const row = r as { user_id: string; joined_at: string; profiles: { display_name: string | null } | null };
    return {
      user_id: row.user_id,
      joined_at: row.joined_at,
      display_name: row.profiles?.display_name ?? null,
    };
  });
}

export async function memberIds(groupId: string): Promise<string[]> {
  const supabase = getSupabaseBrowser();
  const { data, error } = await supabase
    .from('group_members')
    .select('user_id')
    .eq('group_id', groupId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => (r as { user_id: string }).user_id);
}
