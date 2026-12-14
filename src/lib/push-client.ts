"use client";

/** Web Push in the browser: register the worker, subscribe, unsubscribe. */

export type PushStatus = "unsupported" | "disabled-server" | "denied" | "off" | "on";

const supported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function toKey(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

let keyPromise: Promise<string | null> | null = null;
const publicKey = () =>
  (keyPromise ??= fetch("/api/push/subscription")
    .then((r) => (r.ok ? r.json() : { publicKey: null }))
    .then((d) => (d.publicKey as string | null) ?? null)
    .catch(() => null));

async function registration() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export async function pushStatus(): Promise<PushStatus> {
  if (!supported()) return "unsupported";
  if (!(await publicKey())) return "disabled-server";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

async function save(sub: PushSubscription) {
  const json = sub.toJSON();
  await fetch("/api/push/subscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
  });
}

/** Ask permission (needs a click) and subscribe this browser. */
export async function enablePush(): Promise<PushStatus> {
  if (!supported()) return "unsupported";
  const key = await publicKey();
  if (!key) return "disabled-server";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) }));
  await save(sub);
  return "on";
}

export async function disablePush(): Promise<PushStatus> {
  if (!supported()) return "unsupported";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await fetch("/api/push/subscription", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
    await sub.unsubscribe();
  }
  return "off";
}

/**
 * On app start: keep the worker registered and re-send an existing
 * subscription (it can rotate, and the account may have changed).
 */
export async function syncPush(): Promise<PushStatus> {
  if (!supported()) return "unsupported";
  // Registered even without push keys: page notifications go through it too.
  const reg = await registration();
  const key = await publicKey();
  if (!key) return "disabled-server";
  const sub = await reg.pushManager.getSubscription();
  if (sub && Notification.permission === "granted") {
    await save(sub);
    return "on";
  }
  return Notification.permission === "denied" ? "denied" : "off";
}
