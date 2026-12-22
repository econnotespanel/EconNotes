import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { verifyMessageAdmins } from '@/lib/adminMessages';
import { parseSupportMessage } from '@/lib/support';
import { displayDeviceNotification } from '@/lib/showNotification';
import { isDeviceNotificationEnabled } from '@/lib/deviceNotifications';

const SupportNotificationListener = () => {
  const { user, isAdmin } = useAuth();

  useEffect(() => {
    if (!user || !('Notification' in window)) return;

    const channel = supabase
      .channel(`support-notifications-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${user.id}` },
        async ({ new: row }) => {
          if (!row || typeof row.content !== 'string' || row.sender_id === user.id) return;
          if (Notification.permission !== 'granted' || !isDeviceNotificationEnabled(user.id)) return;

          const payload = parseSupportMessage(row.content);
          if (!payload) return;

          let title = '';
          let body = '';

          if (payload.kind === 'ticket') {
            if (isAdmin && payload.initiatedBy !== 'admin') {
              title = 'Yeni destek talebi';
              body = payload.subject;
            } else if (!isAdmin && payload.initiatedBy === 'admin') {
              // AGENTS.md security rule: strictly verify admin sender via server-side is_admin RPC
              const verifiedAdmins = await verifyMessageAdmins([String(row.sender_id)]).catch(() => []);
              if (!verifiedAdmins.includes(String(row.sender_id))) return;
              title = 'EconNotes Destek Merkezi';
              body = payload.subject;
            } else {
              return;
            }
          } else if (payload.kind === 'reply') {
            if (!isAdmin) {
              const verifiedAdmins = await verifyMessageAdmins([String(row.sender_id)]).catch(() => []);
              if (!verifiedAdmins.includes(String(row.sender_id))) return;
            }
            title = isAdmin ? 'Destek talebine yeni yanıt' : 'Destek talebinize yanıt geldi';
            body = payload.message.slice(0, 120);
          } else {
            return;
          }

          const tag = `support-${payload.ticketId}`;
          const path = '/support';

          await displayDeviceNotification(title, { body, tag, data: { url: path } });
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Support notification subscription failed:', status);
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isAdmin, user]);

  return null;
};

export default SupportNotificationListener;
