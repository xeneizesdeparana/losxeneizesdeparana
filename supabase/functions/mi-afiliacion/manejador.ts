// Lo que cada afiliado puede cambiar de su propia ficha. La base verifica que esté
// dentro de los días habilitados y lo deja anotado en el historial.
import { intentarAjuste } from "../_shared/procesar.ts";
import { type ContextoUsuario, ErrorNegocio } from "../_shared/tipos.ts";
import { personales, rutaFoto, uuid } from "../_shared/validar.ts";

export async function miAfiliacion(ctx: ContextoUsuario, c: Record<string, unknown>) {
  switch (c.accion) {
    case "cambiar_categoria":
      return intentarAjuste(ctx, await ctx.rpc<string | null>("cambiar_categoria", { p_user: ctx.usuarioId, p_categoria: uuid(c.categoria_id) }));
    case "cambiar_foto":
      await ctx.rpc("cambiar_foto", { p_user: ctx.usuarioId, p_ruta: rutaFoto(c.foto) });
      return { ok: true };
    case "datos":
      await ctx.rpc("cambiar_mis_datos", { p_user: ctx.usuarioId, p_datos: personales(c.datos) });
      return { ok: true };
    default:
      throw new ErrorNegocio("accion_invalida", 400);
  }
}
