import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { InvitePreview, ListInvite, UserProfile } from '../types/shopping';
import {
  acceptLocalInvite,
  getLocalInvitePreview,
  getOrCreateLocalInvite,
  removeLocalMember,
  rotateLocalInvite,
} from './localSharedStore';

interface InviteRowDB {
  id: string;
  list_id: string;
  token: string;
  created_at: string;
  revoked_at: string | null;
  expires_at: string | null;
}

interface InvitePreviewRowDB {
  list_id: string;
  list_name: string;
  owner_name: string;
}

export function buildInviteUrl(token: string): string {
  if (typeof window === 'undefined') return `/convite/${token}`;
  return `${window.location.origin}/convite/${token}`;
}

export async function getOrCreateListInvite(
  listId: string,
  userId: string
): Promise<ListInvite> {
  if (!isSupabaseConfigured || !supabase) {
    return getOrCreateLocalInvite(listId, userId);
  }

  const { data: existingRows, error: selectError } = await supabase
    .from('list_invites')
    .select('id, list_id, token, created_at, revoked_at, expires_at')
    .eq('list_id', listId)
    .is('revoked_at', null)
    .order('created_at', { ascending: false })
    .limit(1);

  if (selectError) throw selectError;

  const existing = ((existingRows || []) as InviteRowDB[])[0];
  if (existing && (!existing.expires_at || new Date(existing.expires_at) > new Date())) {
    return {
      id: existing.id,
      listId: existing.list_id,
      token: existing.token,
      createdAt: existing.created_at,
    };
  }

  const { data: created, error: insertError } = await supabase
    .from('list_invites')
    .insert({
      list_id: listId,
      created_by: userId,
    })
    .select('id, list_id, token, created_at')
    .single();

  if (insertError || !created) {
    throw insertError || new Error('Não foi possível criar o link de convite.');
  }

  const row = created as InviteRowDB;
  return {
    id: row.id,
    listId: row.list_id,
    token: row.token,
    createdAt: row.created_at,
  };
}

export async function rotateListInvite(
  listId: string,
  userId: string
): Promise<ListInvite> {
  if (!isSupabaseConfigured || !supabase) {
    return rotateLocalInvite(listId, userId);
  }

  const { error: revokeError } = await supabase
    .from('list_invites')
    .update({ revoked_at: new Date().toISOString() })
    .eq('list_id', listId)
    .is('revoked_at', null);

  if (revokeError) throw revokeError;

  const { data: created, error: insertError } = await supabase
    .from('list_invites')
    .insert({
      list_id: listId,
      created_by: userId,
    })
    .select('id, list_id, token, created_at')
    .single();

  if (insertError || !created) {
    throw insertError || new Error('Não foi possível gerar um novo link.');
  }

  const row = created as InviteRowDB;
  return {
    id: row.id,
    listId: row.list_id,
    token: row.token,
    createdAt: row.created_at,
  };
}

export async function getInvitePreview(token: string): Promise<InvitePreview | null> {
  const cleanToken = token.trim();
  if (!cleanToken) return null;

  if (!isSupabaseConfigured || !supabase) {
    return getLocalInvitePreview(cleanToken);
  }

  const { data, error } = await supabase.rpc('get_invite_preview', {
    invite_token: cleanToken,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  const row = data[0] as InvitePreviewRowDB;
  return {
    listId: row.list_id,
    listName: row.list_name,
    ownerName: row.owner_name,
  };
}

export async function acceptListInvite(
  token: string,
  user: UserProfile
): Promise<string> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new Error('Link de convite inválido.');
  }

  if (!isSupabaseConfigured || !supabase) {
    return acceptLocalInvite(cleanToken, user);
  }

  const { data, error } = await supabase.rpc('accept_list_invite', {
    invite_token: cleanToken,
  });

  if (error || typeof data !== 'string') {
    throw new Error(error?.message || 'Convite inválido ou expirado.');
  }

  return data;
}

export async function removeListMember(
  listId: string,
  targetUserId: string,
  actingUserId: string
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    removeLocalMember(listId, targetUserId, actingUserId);
    return;
  }

  const { error } = await supabase
    .from('list_members')
    .delete()
    .eq('list_id', listId)
    .eq('user_id', targetUserId);

  if (error) throw error;
}
