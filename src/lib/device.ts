// A trusted browser needs both its non-exportable key and the signed-in
// owner's verifier from Supabase. Never persist the passphrase in clear text.
type DeviceEntry = { key: CryptoKey; iv: Uint8Array; ciphertext: ArrayBuffer };
const encoder = new TextEncoder();
async function access(owner: string, value?: DeviceEntry | null) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("gestion-accesos", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("devices");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<DeviceEntry | undefined>((resolve, reject) => {
      const tx = db.transaction(
        "devices",
        value === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("devices");
      const read = value === undefined ? store.get(owner) : undefined;
      if (value === null) store.delete(owner);
      else if (value) store.put(value, owner);
      tx.oncomplete = () => resolve(read?.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function trustDevice(
  owner: string,
  verifier: string,
  passphrase: string,
) {
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(verifier) },
    key,
    encoder.encode(passphrase),
  );
  await access(owner, { key, iv, ciphertext });
}
export async function restoreDevice(owner: string, verifier: string) {
  const saved = await access(owner);
  if (!saved) return "";
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: saved.iv as BufferSource,
        additionalData: encoder.encode(verifier),
      },
      saved.key,
      saved.ciphertext,
    ),
  );
}
export const forgetDevice = (owner: string) => access(owner, null);
