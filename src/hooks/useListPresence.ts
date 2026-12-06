import { useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { UserProfile } from '../types/shopping';

export interface ActiveParticipant {
  userId: string;
  fullName: string;
}

export function useListPresence(
  listId: string | null,
  user: UserProfile | null,
  enabled: boolean
): ActiveParticipant[] {
  const [participants, setParticipants] = useState<ActiveParticipant[]>([]);

  useEffect(() => {
    if (!enabled || !listId || !user || !isSupabaseConfigured || !supabase) {
      return;
    }

    const client = supabase;
    const channel = client.channel(`list-presence:${listId}`, {
      config: {
        presence: {
          key: user.id,
        },
      },
    });

    const syncState = () => {
      const state = channel.presenceState<{ userId: string; fullName: string }>();
      const unique = new Map<string, ActiveParticipant>();

      Object.entries(state).forEach(([key, entries]) => {
        const latest = entries[entries.length - 1];
        if (latest) {
          unique.set(key, {
            userId: latest.userId || key,
            fullName: latest.fullName || 'Participante',
          });
        }
      });

      setParticipants(Array.from(unique.values()));
    };

    channel
      .on('presence', { event: 'sync' }, syncState)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void channel.track({
            userId: user.id,
            fullName: user.fullName || user.email,
          });
        }
      });

    return () => {
      void client.removeChannel(channel);
      setParticipants([]);
    };
  }, [listId, user, enabled]);

  return enabled && listId && user && isSupabaseConfigured ? participants : [];
}
