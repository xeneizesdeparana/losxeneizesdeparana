// Acciones del panel. El permiso se verifica dentro de cada función SQL con el
// usuario del token, así que llamar a esta función sin ser administrador no sirve.
import { cancelarOrden, intentarAjuste } from "../_shared/procesar.ts";
import { type ContextoUsuario, ErrorNegocio } from "../_shared/tipos.ts";
import { diaHora, enlaceInstagram, enlaceRed, entero, fecha, importe, personales, rutaFoto, rutaImagen, uuid } from "../_shared/validar.ts";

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
/** Qué se sortea en cada categoría. Sin categoría participan todas juntas. */
const grupos = (v: unknown) => (Array.isArray(v) ? v : []).slice(0, 100).map(objeto).map((g) => ({
  categoria_id: g.categoria_id ? uuid(g.categoria_id) : null, participan: texto(g.participan),
  premios: (Array.isArray(g.premios) ? g.premios : []).slice(0, 51).map(texto),
}));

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
    case "datos_personales": {
      const { email: _, ...p_datos } = personales(c.datos);
      await ctx.rpc("actualizar_personales", { p_admin, p_afiliado: uuid(c.afiliado_id), p_datos });
      return { ok: true };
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
    case "guardar_sorteo": {
      const d = objeto(c.datos);
      return { id: await ctx.rpc<string>("guardar_sorteo", { p_admin, p_sorteo: c.sorteo_id ? uuid(c.sorteo_id) : null, p_datos: { nombre: texto(d.nombre), detalle: texto(d.detalle), grupos: grupos(d.grupos) } }) };
    }
    case "sortear":
      await ctx.rpc("sortear", { p_admin, p_sorteo: uuid(c.sorteo_id), p_repetir: c.repetir === true });
      return { ok: true };
    case "publicar_sorteo":
      await ctx.rpc("publicar_sorteo", { p_admin, p_sorteo: uuid(c.sorteo_id), p_publicar: c.publicar === true });
      return { ok: true };
    case "quitar_sorteo":
      await ctx.rpc("quitar_sorteo", { p_admin, p_sorteo: uuid(c.sorteo_id) });
      return { ok: true };
    case "sorteo_automatico": {
      const d = objeto(c.datos);
      await ctx.rpc("guardar_sorteo_automatico", {
        p_admin,
        p_datos: {
          activo: d.activo === true, nombre: texto(d.nombre), detalle: texto(d.detalle), dia: entero(d.dia, 1, 31), hora: entero(d.hora, 0, 23),
          publicar: d.publicar === true, grupos: grupos(d.grupos),
        },
      });
      return { ok: true };
    }
    case "guardar_noticia": {
      const d = objeto(c.datos);
      return {
        id: await ctx.rpc<string>("guardar_noticia", {
          p_admin, p_noticia: c.noticia_id ? uuid(c.noticia_id) : null,
          p_datos: { titulo: texto(d.titulo), texto: texto(d.texto), instagram: enlaceInstagram(d.instagram), publicada: d.publicada === true, donar: d.donar === true },
        }),
      };
    }
    case "quitar_noticia":
      await ctx.rpc("quitar_noticia", { p_admin, p_noticia: uuid(c.noticia_id) });
      return { ok: true };
    case "boton_noticias":
      await ctx.rpc("guardar_boton_noticias", { p_admin, p_boton: texto(c.boton), p_enlace: enlaceInstagram(c.enlace) });
      return { ok: true };
    case "redes":
      await ctx.rpc("guardar_redes", {
        p_admin, p_titulo: texto(c.titulo), p_facebook: enlaceRed("facebook", c.facebook),
        p_tiktok: enlaceRed("tiktok", c.tiktok), p_instagram: enlaceRed("instagram", c.instagram),
      });
      return { ok: true };
    case "guardar_beneficio": {
      const d = objeto(c.datos);
      return {
        id: await ctx.rpc<string>("guardar_beneficio", {
          p_admin, p_beneficio: c.beneficio_id ? uuid(c.beneficio_id) : null,
          p_datos: {
            titulo: texto(d.titulo), detalle: texto(d.detalle), publicado: d.publicado === true,
            categorias: d.categorias === null ? null : lista(d.categorias).map(uuid),
            negocios: (Array.isArray(d.negocios) ? d.negocios : []).slice(0, 200).map(objeto).map((n) => ({
              logo: n.logo ? rutaImagen("beneficios", n.logo) : null, nombre: texto(n.nombre), descuento: texto(n.descuento), direccion: texto(n.direccion),
            })),
          },
        }),
      };
    }
    case "quitar_beneficio":
      await ctx.rpc("quitar_beneficio", { p_admin, p_beneficio: uuid(c.beneficio_id) });
      return { ok: true };
    case "carrusel":
      await ctx.rpc("guardar_carrusel", {
        p_admin,
        p_datos: { fotos: (Array.isArray(c.fotos) ? c.fotos : []).slice(0, 100).map(objeto).map((f) => ({
          foto: /^provisoria-[1-6]$/.test(texto(f.foto)) ? f.foto : rutaImagen("carrusel", f.foto), texto: texto(f.texto),
        })) },
      });
      return { ok: true };
    case "mantenimiento":
      await ctx.rpc("guardar_mantenimiento", { p_admin, p_activo: c.activo === true, p_titulo: texto(c.titulo), p_texto: texto(c.texto) });
      return { ok: true };
    case "aviso":
      await ctx.rpc("guardar_aviso", { p_admin, p_activo: c.activo === true, p_titulo: texto(c.titulo), p_texto: texto(c.texto), p_desde: diaHora(c.desde), p_hasta: diaHora(c.hasta), p_cada_horas: opcional(c.cada_horas ?? null, 0, 720) });
      return { ok: true };
    default:
      throw new ErrorNegocio("accion_invalida", 400);
  }
}
