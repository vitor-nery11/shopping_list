import { supabase } from '../lib/supabase';
import type { UserProfile } from '../types/shopping';

interface ProfileRowDB {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
}

function mapProfileFromDB(row: ProfileRowDB): UserProfile {
  const fallbackName = row.email ? row.email.split('@')[0] : '';
  return {
    id: row.id,
    fullName: row.full_name?.trim() || fallbackName,
    email: row.email,
    avatarUrl: row.avatar_url ?? null,
  };
}

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, avatar_url')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return mapProfileFromDB(data as ProfileRowDB);
}

export async function upsertUserProfile(
  profile: UserProfile
): Promise<UserProfile | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: profile.id,
        full_name: profile.fullName.trim(),
        email: profile.email.trim().toLowerCase(),
        avatar_url: profile.avatarUrl,
      },
      { onConflict: 'id' }
    )
    .select('id, full_name, email, avatar_url')
    .single();

  if (error || !data) return null;
  return mapProfileFromDB(data as ProfileRowDB);
}
