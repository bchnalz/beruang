"use client";

/**
 * Sound and desktop notifications from the open page (the service worker
 * handles Web Push when the page is closed).
 */

const SOUND_KEY = "beruang:sound";

export const soundEnabled = () => {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
};

export function setSoundEnabled(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {}
}

/*
 * One AudioContext for the whole session. Browsers only let audio start after
 * a click or key press, and a context made later in a background tab starts
 * "suspended" and stays silent. So it is created and resumed on the first
 * interaction, and kept: later chimes then play even with the tab hidden.
 */
let audio: AudioContext | null = null;

function context() {
  if (audio) return audio;
  const Ctx =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  audio = new Ctx();
  return audio;
}

/** Call once on mount: unlocks audio at the first click, tap or key press. */
export function unlockAudioOnGesture() {
  const unlock = () => {
    const ctx = context();
    if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
    if (ctx?.state === "running") {
      events.forEach((e) => window.removeEventListener(e, unlock, true));
    }
  };
  const events = ["pointerdown", "keydown", "touchend"] as const;
  events.forEach((e) => window.addEventListener(e, unlock, true));
  return () => events.forEach((e) => window.removeEventListener(e, unlock, true));
}

/** A short two-tone chime, generated so there is no audio file to ship. */
export function chime(force = false) {
  if (!force && !soundEnabled()) return;
  try {
    const ctx = context();
    if (!ctx) return;
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    const now = ctx.currentTime + 0.02;
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.13;
      osc.frequency.value = freq;
      osc.type = "sine";
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  } catch {}
}

export interface LocalNotice {
  title: string;
  body: string;
  roomId: string;
  onClick: () => void;
}

/**
 * Show a desktop notification from the page. Goes through the service worker
 * when one is registered: that works on Android too (where `new Notification`
 * throws) and its click is handled by sw.js, which focuses this tab and opens
 * the room. Returns false when notifications are not allowed.
 */
export async function showLocalNotification(n: LocalNotice): Promise<boolean> {
  if (!("Notification" in window) || Notification.permission !== "granted") return false;
  const options: NotificationOptions & { renotify?: boolean } = {
    body: n.body,
    tag: `room-${n.roomId}`,
    renotify: true,
    icon: "/icon.png",
    badge: "/icon.png",
    data: { roomId: n.roomId },
  };
  try {
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration("/") : undefined;
    if (reg?.active) {
      await reg.showNotification(n.title, options);
      return true;
    }
  } catch {}
  try {
    const notice = new Notification(n.title, options);
    notice.onclick = () => {
      window.focus();
      n.onClick();
      notice.close();
    };
    return true;
  } catch {
    return false;
  }
}

/**
 * setInterval that keeps its pace in a hidden tab. Chrome and Edge slow page
 * timers in background tabs to once a minute after a few minutes; timers in a
 * dedicated worker are not slowed. Without workers it falls back to a plain
 * interval. Returns a stop function.
 */
export function backgroundInterval(fn: () => void, ms: number) {
  try {
    const src = `setInterval(function(){postMessage(0)},${Math.max(250, Math.floor(ms))});`;
    const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    const worker = new Worker(url);
    worker.onmessage = () => fn();
    return () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const t = setInterval(fn, ms);
    return () => clearInterval(t);
  }
}
