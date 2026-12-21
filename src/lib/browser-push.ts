import { api } from './client';

function publicKeyBytes(key: string) {
  const padded = key.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(key.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}

export function browserPushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export async function browserPushEnabled() {
  if (!browserPushSupported()) return false;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return !!(await registration?.pushManager.getSubscription());
}

export async function enableBrowserPush() {
  if (!browserPushSupported()) throw new Error('Browser alerts are not supported here.');
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) throw new Error('Browser alerts are not configured.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Allow notifications in your browser settings to enable alerts.');
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const ready = await navigator.serviceWorker.ready;
  const subscription = await ready.pushManager.getSubscription() || await ready.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: publicKeyBytes(key),
  });
  try { await api('/api/push-subscriptions', { method: 'POST', body: JSON.stringify(subscription.toJSON()) }); }
  catch (cause) { await subscription.unsubscribe(); throw cause; }
}

export async function disableBrowserPush() {
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  try { await api('/api/push-subscriptions', { method: 'DELETE', body: JSON.stringify({ endpoint: subscription.endpoint }) }); }
  finally { await subscription.unsubscribe(); }
}
