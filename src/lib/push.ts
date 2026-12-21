import { supabase } from "./supabase";

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const supportsPush = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

export async function pushRegistration() {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}) {
  if (!supabase)
    throw new Error("Inicia sesión para activar las notificaciones.");
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function getPushStatus() {
  if (!supportsPush()) return null;
  const registration = await pushRegistration();
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription || Notification.permission !== "granted") return null;
  const setting = await rpc<{ lead_minutes: number } | null>(
    "mobile_push_status",
    { p_endpoint: subscription.endpoint },
  );
  return setting;
}

export async function enablePush(leadMinutes: number) {
  if (!supportsPush())
    throw new Error("Instala la aplicación desde un navegador compatible.");
  if ((await Notification.requestPermission()) !== "granted")
    throw new Error(
      "Permite las notificaciones desde los ajustes de tu teléfono.",
    );
  const registration = await pushRegistration();
  const key = await rpc<string>("mobile_push_public_key");
  if (!key)
    throw new Error(
      "El servidor de avisos aún se está preparando. Intenta en dos minutos.",
    );
  const existing = await registration.pushManager.getSubscription();
  const bytes = Uint8Array.from(
    atob(
      key.replace(/-/g, "+").replace(/_/g, "/") +
        "=".repeat((4 - (key.length % 4)) % 4),
    ),
    (c) => c.charCodeAt(0),
  );
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: bytes,
    }));
  const data = subscription.toJSON();
  try {
    await rpc("mobile_push_subscribe", {
      p_endpoint: subscription.endpoint,
      p_p256dh: data.keys?.p256dh,
      p_auth: data.keys?.auth,
      p_lead: leadMinutes,
    });
  } catch (error) {
    if (!existing) await subscription.unsubscribe();
    throw error;
  }
}

export async function disablePush() {
  if (!supportsPush()) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  try {
    await rpc("mobile_push_unsubscribe", { p_endpoint: subscription.endpoint });
  } finally {
    await subscription.unsubscribe();
  }
}

export async function testPush() {
  const registration = await pushRegistration();
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) throw new Error("Activa los recordatorios primero.");
  await rpc("mobile_push_test", { p_endpoint: subscription.endpoint });
}
