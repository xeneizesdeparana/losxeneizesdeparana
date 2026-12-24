// Verificación de x-signature según la documentación de Webhooks:
// HMAC-SHA256 de "id:<data.id en minúsculas>;request-id:<x-request-id>;ts:<ts>;".
// El data.id que se firma es el de la URL, no el del cuerpo.

export async function firmaValida(d: {
  firma: string | null;
  requestId: string | null;
  dataId: string | null;
  secreto: string;
}): Promise<boolean> {
  if (!d.secreto || !d.firma) return false;
  let ts = "", v1 = "";
  for (const parte of d.firma.split(",")) {
    const i = parte.indexOf("=");
    if (i < 0) continue;
    const clave = parte.slice(0, i).trim(), valor = parte.slice(i + 1).trim();
    if (clave === "ts") ts = valor;
    if (clave === "v1") v1 = valor;
  }
  if (!ts || !/^[0-9a-f]{64}$/i.test(v1)) return false;

  let manifiesto = "";
  if (d.dataId) manifiesto += `id:${d.dataId.toLowerCase()};`;
  if (d.requestId) manifiesto += `request-id:${d.requestId};`;
  manifiesto += `ts:${ts};`;

  const cod = new TextEncoder();
  const clave = await crypto.subtle.importKey("raw", cod.encode(d.secreto), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const bytes = Uint8Array.from(v1.match(/../g)!, (h) => parseInt(h, 16));
  // subtle.verify compara en tiempo constante.
  return crypto.subtle.verify("HMAC", clave, bytes, cod.encode(manifiesto));
}
