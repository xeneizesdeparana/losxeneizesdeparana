// Acciones del panel. El permiso se verifica dentro de cada función SQL con el
// usuario del token, así que llamar a esta función sin ser administrador no sirve.
import { cancelarOrden, intentarAjuste } from "../_shared/procesar.ts";
import { type ContextoUsuario, ErrorNegocio } from "../_shared/tipos.ts";
import { entero, fecha, importe, rutaFoto, uuid } from "../_shared/validar.ts";

const objeto = (v: unknown) => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new ErrorNegocio("datos_invalidos", 400);
  return v as Record<string, unknown>;
};
const lista = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(String))];
const texto = (v: unknown) => String(v ?? "").trim();
const correo = (v: unknown) => {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto(v)) || texto(v).length > 128) throw new ErrorNegocio("correo_invalido", 400);
  return texto(v);
};
const opcional = (v: unknown, desde: number, hasta: number) => (v === null || v === "" ? null : entero(v, desde, hasta));

const CAMPOS: Record<string, (v: unknown) => unknown> = {
  nombre: texto, apellido: texto, email: correo, numero_afiliado: (v) => entero(v, 1, 999_999), fecha_alta: fecha,
  categoria_id: uuid, estado: texto, foto: rutaFoto, dia_vencimiento: (v) => opcional(v, 1, 28),
};

export async function administracion(ctx: ContextoUsuario, c: Record<string, unknown>) {
  const p_admin = ctx.usuarioId;
  /** La cuota ya cambió; si un checkout no se puede cancelar, lo revisa la tarea diaria. */
  const cancelar = async (ordenes: string[]) => {
    for (const o of ordenes) await cancelarOrden(ctx, o).catch((e) => console.error("No se pudo cancelar la orden", o, String(e)));
    return { ok: true };
  };
  switch (c.accion) {
    case "aprobar":
      return ctx.rpc("aprobar_solicitud", {
        p_admin, p_user: uuid(c.user_id), p_nombre: texto(c.nombre), p_apellido: texto(c.apellido),
        p_categoria: uuid(c.categoria_id), p_fecha_alta: fecha(c.fecha_alta),
      });
    case "rechazar":
      await ctx.rpc("rechazar_solicitud", { p_admin, p_user: uuid(c.user_id) });
      return { ok: true };
    case "actualizar": {
      const p_datos = Object.fromEntries(Object.entries(CAMPOS).filter(([k]) => k in c).map(([k, validar]) => [k, validar(c[k])]));
      return intentarAjuste(ctx, await ctx.rpc<string | null>("actualizar_afiliado", { p_admin, p_afiliado: uuid(c.afiliado_id), p_datos }));
    }
    case "reglas": {
      const d = objeto(c.datos);
      await ctx.rpc("guardar_reglas", {
        p_admin,
        p_datos: {
          dia_vencimiento: entero(d.dia_vencimiento, 1, 28), dias_primera_cuota: entero(d.dias_primera_cuota, 0, 60),
          alta_cobra_hasta_dia: opcional(d.alta_cobra_hasta_dia, 1, 28), cambio_permitido: d.cambio_permitido === true,
          cambio_desde: entero(d.cambio_desde, 1, 31), cambio_hasta: entero(d.cambio_hasta, 1, 31), cambio_rige: texto(d.cambio_rige),
        },
      });
      return { ok: true };
    }
    case "categoria": {
      const d = objeto(c.datos);
      return {
        id: await ctx.rpc<string>("guardar_categoria", {
          p_admin, p_categoria: c.categoria_id ? uuid(c.categoria_id) : null, p_impagas: c.impagas === true,
          p_datos: {
            nombre: texto(d.nombre), descripcion: texto(d.descripcion), importe_mensual: importe(d.importe_mensual), activa: d.activa === true, cobro_activo: d.cobro_activo === true,
            beneficios: (Array.isArray(d.beneficios) ? d.beneficios : []).slice(0, 30).map(texto),
          },
        }),
      };
    }
    case "editar_cuota":
      return cancelar(await ctx.rpc<string[]>("editar_cuota", {
        p_admin, p_cuota: uuid(c.cuota_id), p_importe: importe(c.importe), p_vencimiento: fecha(c.fecha_vencimiento), p_anulada: c.anulada === true,
      }));
    case "agregar_cuota":
      return { id: await ctx.rpc<string>("agregar_cuota", { p_admin, p_afiliado: uuid(c.afiliado_id), p_anio: entero(c.anio, 2020, 2100), p_mes: entero(c.mes, 1, 12) }) };
    case "registrar_pago":
      return cancelar(await ctx.rpc<string[]>("registrar_pago", { p_admin, p_cuota: uuid(c.cuota_id), p_medio: texto(c.medio), p_fecha: fecha(c.fecha) }));
    case "deshacer_pago":
      await ctx.rpc("deshacer_pago", { p_admin, p_pago: uuid(c.pago_id) });
      return { ok: true };
    case "nombrar_administrador":
      await ctx.rpc("nombrar_administrador", { p_admin, p_email: correo(c.email), p_permisos: lista(c.permisos) });
      return { ok: true };
    case "guardar_permisos":
      await ctx.rpc("guardar_permisos", { p_admin, p_user: uuid(c.user_id), p_permisos: lista(c.permisos) });
      return { ok: true };
    case "quitar_categoria":
      await ctx.rpc("quitar_categoria", { p_admin, p_categoria: uuid(c.categoria_id) });
      return { ok: true };
    case "quitar_ficha":
      await ctx.rpc("quitar_ficha", { p_admin, p_afiliado: uuid(c.afiliado_id) });
      return { ok: true };
    case "quitar_administrador":
      await ctx.rpc("quitar_administrador", { p_admin, p_user: uuid(c.user_id) });
      return { ok: true };
    default:
      throw new ErrorNegocio("accion_invalida", 400);
  }
}
