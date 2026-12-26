import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fechaCorta, mayuscula, numeroSocio, periodo, pesos } from "../comun/formato.ts";
import { PERMISOS } from "../comun/permisos.ts";
import { leerCambios, leerReglas } from "../datos/consultas.ts";
import type { Cambio } from "../tipos.ts";
import { Aviso, Boton } from "./Basicos.tsx";

const CAMPO: Record<string, string> = {
  nombre: "Nombre", campos: "Cambió", para: "Para", negocios: "Locales", detalle: "Detalle", fotos: "Cantidad de fotos", apellido: "Apellido", email: "Correo", numero_afiliado: "Número", categoria_id: "Categoría", categoria_proxima_id: "Categoría desde el mes siguiente",
  dia_vencimiento: "Día de vencimiento", fecha_alta: "Fecha de alta", estado: "Estado", descripcion: "Descripción", importe_mensual: "Importe mensual",
  beneficios: "Beneficios", activa: "Disponible para elegir", dias_primera_cuota: "Días para la primera cuota", alta_cobra_hasta_dia: "Cobra el mes de alta hasta el día",
  cambio_permitido: "Los afiliados cambian de categoría", cambio_desde: "Cambios desde el día", cambio_hasta: "Cambios hasta el día", cambio_rige: "El cambio rige",
  importe: "Importe", foto: "Foto", cuenta_mp: "Cuenta", cobro_activo: "Cobro activado", ganadores: "Ganadores", activo: "Activado", dia: "Día", hora: "Hora", repeticion: "Se repite", publicar: "Se publica solo", titulo: "Título", texto: "Texto", instagram: "Enlace", publicada: "Publicada", donar: "Botón Donar", noticias_boton: "Texto del botón", noticias_enlace: "Instagram de la peña", red_facebook: "Facebook", red_tiktok: "TikTok", red_instagram: "Instagram", permisos: "Permisos", fecha_vencimiento: "Vencimiento", anulada: "Anulada", medio: "Medio", fecha_desde: "Se ve desde", desde: "Se ve desde", hasta: "Se ve hasta", fecha_hasta: "Se ve hasta", fecha: "Fecha",
};
const VACIO: Record<string, string> = { foto: "sin foto", categoria_proxima_id: "ninguna", dia_vencimiento: "el general", alta_cobra_hasta_dia: "siempre" };
const mes = (s: string) => { const [m, a] = s.split("/").map(Number); return periodo(m, a); };

function titulo(c: Cambio) {
  switch (c.tema) {
    case "afiliados_alta": return "Alta en la peña";
    case "afiliados": return "categoria_id" in c.despues && c.origen === "sistema" ? "Entró en vigencia el cambio de categoría" : "categoria_proxima_id" in c.despues && c.origen === "afiliado"
      ? (c.despues.categoria_proxima_id ? "Pidió cambiar de categoría" : "Dejó sin efecto el cambio de categoría") : "Cambio en la ficha";
    case "datos_personales": return "Datos personales";
    case "solicitudes": return `Solicitud ${c.despues.estado}: ${c.sujeto}`;
    case "categorias_alta": return `Categoría nueva: ${c.sujeto}`;
    case "categorias": return `Categoría ${c.sujeto}`;
    case "configuracion": return "Reglas de la peña";
    case "cuotas": return `Cuota de ${mes(c.sujeto)}`;
    case "cuotas_alta": return `Cuota agregada: ${mes(c.sujeto)}`;
    case "pago_registrado": return `Pago registrado: ${mes(c.sujeto)}`;
    case "pago_deshecho": return `Pago deshecho: ${mes(c.sujeto)}`;
    case "administrador_alta": return `Ahora administra: ${c.sujeto}`;
    case "administrador_permisos": return `Permisos de ${c.sujeto}`;
    case "categoria_baja": return `Categoría eliminada: ${c.sujeto}`;
    case "ficha_quitada": return `Ficha quitada: ${c.sujeto}`;
    case "mercado_pago_conectado": return "Mercado Pago conectado";
    case "mercado_pago_desconectado": return "Mercado Pago desconectado";
    case "sorteo_realizado": return `Sorteo hecho: ${c.sujeto}`;
    case "sorteo_publicado": return `Sorteo publicado: ${c.sujeto}`;
    case "sorteo_ocultado": return `Sorteo quitado de la sección: ${c.sujeto}`;
    case "sorteo_eliminado": return `Sorteo eliminado: ${c.sujeto}`;
    case "sorteo_sin_participantes": return `Sorteo sin participantes: ${c.sujeto}`;
    case "sorteo_automatico": return "Sorteo automático";
    case "noticia_alta": return `Noticia nueva: ${c.sujeto}`;
    case "noticia": return `Noticia: ${c.sujeto}`;
    case "noticia_baja": return `Noticia eliminada: ${c.sujeto}`;
    case "noticias_boton": return "Botón de Instagram de las noticias";
    case "beneficio_alta": return `Beneficios nuevos: ${c.sujeto}`;
    case "beneficio": return `Beneficios: ${c.sujeto}`;
    case "beneficio_baja": return `Beneficios eliminados: ${c.sujeto}`;
    case "carrusel": return "Fotos de Inicio";
    case "mantenimiento": return "Pantalla de mantenimiento";
    case "redes": return "Redes de la peña";
    case "aviso": return "Aviso en pantalla";
    case "administrador_baja": return `Dejó de administrar: ${c.sujeto}`;
    default: return "Cambio";
  }
}
const SIN_DETALLE = ["afiliados_alta", "solicitudes", "categorias_alta", "ficha_quitada"];

/** Historial de cambios. Con "afiliado" muestra solo los de esa persona. */
export function ListaCambios({ afiliado, origen }: { afiliado?: string; origen?: string }) {
  const [cambios, setCambios] = useState<Cambio[]>(), [nombres, setNombres] = useState<Record<string, string>>({});
  const [cantidad, setCantidad] = useState(40), [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vigente = true;
    Promise.all([leerCambios({ afiliado, origen }, cantidad), leerReglas()]).then(([c, r]) => {
      if (!vigente) return;
      setCambios(c); setNombres(Object.fromEntries(r.categorias.map((x) => [x.id, x.nombre]))); setFallo(false);
    }, () => { if (vigente) setFallo(true); });
    return () => { vigente = false; };
  }, [afiliado, origen, cantidad]);

  const valor = (k: string, v: unknown): string => {
    if (v === null || v === undefined || v === "") return VACIO[k] ?? "vacío";
    if (k.startsWith("categoria_")) return nombres[String(v)] ?? "otra";
    if (k.startsWith("importe")) return pesos(Number(v));
    if (k.startsWith("fecha")) return fechaCorta(String(v));
    if (k === "cambio_rige") return v === "inmediato" ? "en el momento" : "desde el mes siguiente";
    if (k === "numero_afiliado") return numeroSocio(Number(v));
    if (k === "foto") return "nueva";
    if (k === "permisos") return (v as string[]).map((p) => PERMISOS.find((x) => x.clave === p)?.nombre ?? p).join(", ") || "solo ver";
    if (k === "ganadores" || k === "negocios") return (v as string[]).join("; ");
    if (Array.isArray(v)) return v.length ? v.join(", ") : "ninguno";
    return typeof v === "boolean" ? (v ? "sí" : "no") : String(v);
  };
  if (fallo) return <Aviso>No pudimos cargar los cambios. Revisá tu conexión y volvé a entrar.</Aviso>;
  if (!cambios) return null;
  if (cambios.length === 0) return <p>Todavía no hay cambios anotados.</p>;
  return <div className="grid gap-5"><ul className="renglones">{cambios.map((c) => <li key={c.id}><div className="min-w-0 grow wrap-anywhere">
    <strong>{titulo(c)}</strong>
    {!SIN_DETALLE.includes(c.tema) && [...new Set([...Object.keys(c.antes), ...Object.keys(c.despues)])].filter((k) => !(k === "categoria_proxima_id" && "categoria_id" in c.despues)).map((k) =>
      <span key={k} className="block">{CAMPO[k] ?? k}: {k in c.antes && k in c.despues ? <>{valor(k, c.antes[k])} pasó a <strong>{valor(k, c.despues[k])}</strong></> : valor(k, c.despues[k] ?? c.antes[k])}</span>)}
    <span className="mt-1 block text-[.95rem]">{fechaCorta(c.fecha)}, {c.origen === "sistema" ? "automático" : c.origen === "afiliado" ? `lo hizo ${c.actor}` : `administración, ${c.actor}`}
      {!afiliado && c.afiliados && c.origen !== "afiliado" && <>, sobre {c.afiliados.nombre} {c.afiliados.apellido}</>}</span></div>
    {!afiliado && c.afiliado_id && <Link className="enlace shrink-0" aria-label={`Ver la ficha de ${c.afiliados ? mayuscula(c.afiliados.nombre) : "la persona"}`} to={`/admin/afiliados/${c.afiliado_id}`}>Ficha</Link>}</li>)}</ul>
    {cambios.length === cantidad && <Boton variante="linea" className="justify-self-start" onClick={() => setCantidad(cantidad + 40)}>Ver anteriores</Boton>}</div>;
}
