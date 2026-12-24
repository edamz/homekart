'use client';

import { useCallback, useEffect, useState } from 'react';

type ApiFetch = (url: string, init?: RequestInit) => Promise<Response>;

const STORAGE_KEY = 'homekart_push_mine';

function isSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function decodeKey(base64Url: string) {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function subscribe(publicKey: string): Promise<PushSubscription> {
  const registration = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: decodeKey(publicKey) };
  try {
    return await registration.pushManager.subscribe(options);
  } catch (err) {
    // An old subscription made with a different key blocks a new one.
    const old = await registration.pushManager.getSubscription();
    if (!old) throw err;
    await old.unsubscribe();
    return registration.pushManager.subscribe(options);
  }
}

/** Per-device notifications for entries a Shortcut adds to Adam's list. */
export function useShortcutPush(ready: boolean, apiFetch: ApiFetch) {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupported()) return;
    setSupported(true);
    navigator.serviceWorker.register('/sw.js').catch(() => setSupported(false));
  }, []);

  const save = useCallback(
    async (confirm: boolean) => {
      const keyRes = await apiFetch('/api/push', { cache: 'no-store' });
      const keyJson = await keyRes.json();
      if (!keyRes.ok) throw new Error(keyJson.error);
      const subscription = await subscribe(keyJson.public_key);
      const res = await apiFetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription, confirm }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
    },
    [apiFetch]
  );

  // Phones can replace a subscription, and a new PIN needs a fresh sign-up.
  const refresh = useCallback(async () => {
    if (!isSupported()) return;
    let on = false;
    try {
      on = localStorage.getItem(STORAGE_KEY) === '1' && Notification.permission === 'granted';
    } catch {
      // Ignore storage errors
    }
    setEnabled(on);
    setError(null);
    if (on) await save(false).catch((err) => console.error('Push refresh failed', err));
  }, [save]);

  useEffect(() => {
    if (ready) refresh();
  }, [ready, refresh]);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (enabled) {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          const res = await apiFetch('/api/push', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: subscription.endpoint }),
          });
          if (!res.ok) throw new Error((await res.json()).error);
        }
        localStorage.removeItem(STORAGE_KEY);
        setEnabled(false);
      } else {
        // Must come first: iOS only allows the prompt directly after a tap.
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          setError('Notifications are blocked. Allow them for HomeKart in your phone settings.');
          return;
        }
        await save(true);
        localStorage.setItem(STORAGE_KEY, '1');
        setEnabled(true);
      }
    } catch (err) {
      console.error('Push toggle failed', err);
      setError(enabled ? 'Could not turn off notifications.' : 'Could not turn on notifications.');
    } finally {
      setBusy(false);
    }
  };

  return { supported, enabled, busy, error, toggle, refresh };
}
