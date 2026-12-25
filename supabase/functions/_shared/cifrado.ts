// AES-GCM con una llave derivada de un secreto que solo tienen las Edge Functions:
// con la base sola no se pueden leer los permisos de Mercado Pago.
const cod = new TextEncoder();

async function llave(secreto: string) {
  const base = await crypto.subtle.importKey("raw", cod.encode(secreto), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: cod.encode("conexion-mercado-pago") },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function cifrar(texto: string, secreto: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await llave(secreto), cod.encode(texto)));
  return btoa(String.fromCharCode(...iv, ...cifrado));
}
export async function descifrar(dato: string, secreto: string): Promise<string> {
  const b = Uint8Array.from(atob(dato), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, await llave(secreto), b.slice(12)));
}
