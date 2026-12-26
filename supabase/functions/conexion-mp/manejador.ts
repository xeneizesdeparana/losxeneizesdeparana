// Panel: ver, iniciar y quitar la conexión de Mercado Pago.
import type { Conexion } from "../_shared/conexion.ts";
import { cancelarSuscripcion } from "../_shared/procesar.ts";
import { type ContextoUsuario, ErrorNegocio } from "../_shared/tipos.ts";

export async function conexionMp(ctx: ContextoUsuario, con: Conexion, configurada: boolean, c: Record<string, unknown>) {
  const p_admin = ctx.usuarioId;
  switch (c.accion) {
    case "estado": {
      const leer = () => ctx.rpc<{ conexion: unknown }>("estado_conexion_mp", { p_admin });
      const e = await leer(); // Primero el permiso; recién después se consulta afuera.
      if (configurada && e.conexion) await con.comprobar();
      return { ...(await leer()), configurada, ...(con.modoPrueba ? { modo_prueba: true } : {}) };
    }
    case "iniciar": {
      const estado = crypto.randomUUID() + crypto.randomUUID();
      await ctx.rpc("iniciar_conexion_mp", { p_admin, p_estado: estado });
      if (!configurada) throw new ErrorNegocio("mp_sin_configurar", 503);
      return { url: con.direccion(estado) };
    }
    case "desconectar": {
      const pendientes = await ctx.rpc<string[]>("preparar_desconexion_mp", { p_admin });
      for (const id of pendientes) await cancelarSuscripcion(ctx, id);
      await ctx.rpc("desconectar_mp", { p_admin });
      return { ok: true };
    }
    default: throw new ErrorNegocio("accion_invalida", 400);
  }
}
