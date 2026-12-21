import { sendNotification, setVapidDetails } from 'web-push';
import { supabaseAdmin } from './supabase';
import { validPushEndpoint } from './push-endpoint';

export async function sendNewUploadPush(kind: 'video' | 'assignment', contentId: string) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return;
  setVapidDetails(subject, publicKey, privateKey);
  const db = supabaseAdmin();
  const url = kind === 'video' ? `/watch/${contentId}` : `/assignments/${contentId}`;
  for (let offset = 0; ; offset += 100) {
    const { data: notices, error: noticesError } = await db.from('notifications')
      .select('recipient_id,title,subject').eq('kind', kind).eq('content_id', contentId)
      .order('recipient_id').range(offset, offset + 99);
    if (noticesError || !notices?.length) return;
    const ids = notices.map(notice => notice.recipient_id);
    const { data: subscriptions, error: subscriptionsError } = await db.from('push_subscriptions')
      .select('id,user_id,endpoint,p256dh,auth').in('user_id', ids);
    if (subscriptionsError) return;
    const message = `New ${kind} in ${notices[0].subject}: ${notices[0].title}`;
    for (let i = 0; i < (subscriptions?.length || 0); i += 20) {
      await Promise.all((subscriptions || []).slice(i, i + 20).map(async subscription => {
        if (!validPushEndpoint(subscription.endpoint)) return;
        try {
          await sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
            JSON.stringify({ title: 'ATLAS', body: message, url }), { TTL: 86400 });
        } catch (cause) {
          const status = typeof cause === 'object' && cause && 'statusCode' in cause ? Number(cause.statusCode) : 0;
          if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('id', subscription.id);
        }
      }));
    }
    if (notices.length < 100) return;
  }
}
