/**
 * Toda imagen que se suba a la app pasa por acá y sale en WebP. Al redibujarla en un
 * lienzo también se descartan sus datos ocultos, como la ubicación.
 */
export async function aWebp(lienzo: HTMLCanvasElement, calidad = 0.85): Promise<Blob> {
  const propio = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/webp", calidad));
  if (propio?.type === "image/webp") return propio;
  // Safari no sabe crear WebP y devuelve PNG: ahí se descarga el conversor.
  const { default: codificar } = await import("@jsquash/webp/encode");
  const datos = lienzo.getContext("2d")!.getImageData(0, 0, lienzo.width, lienzo.height);
  return new Blob([await codificar(datos, { quality: calidad * 100 })], { type: "image/webp" });
}
