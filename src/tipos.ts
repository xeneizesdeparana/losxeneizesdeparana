export type EstadoCuota = "pendiente" | "en_proceso" | "pagada" | "vencida" | "anulada";
export type EstadoPago = "creado" | "en_proceso" | "aprobado" | "rechazado" | "cancelado" | "reintegrado" | "contracargo" | "duplicado" | "observado";
export type EstadoSuscripcion = "pendiente" | "activa" | "pausada" | "cancelada";
export type EstadoAfiliado = "activo" | "suspendido" | "baja";

export interface Categoria { id: string; nombre: string; descripcion: string; importe_mensual: number; beneficios: string[]; activa: boolean; cobro_activo: boolean }
export interface Afiliado {
  id: string; user_id: string; numero_afiliado: number; nombre: string; apellido: string; email: string;
  /** Ruta en el espacio privado de fotos. Es también la foto del carnet. */
  foto: string | null;
  estado: EstadoAfiliado; fecha_alta: string; categoria_id: string; categorias: Categoria;
  /** null: vence el día general de la peña. */
  dia_vencimiento: number | null;
  categoria_proxima_id: string | null; categoria_proxima_desde: string | null; proxima: Categoria | null;
}
export interface Cuota {
  id: string; periodo_mes: number; periodo_anio: number; importe: number; estado: EstadoCuota;
  fecha_vencimiento: string; fecha_pago: string | null; anulada: boolean;
}
export interface Pago {
  id: string; cuota_id: string; modalidad: "manual" | "suscripcion" | "efectivo" | "transferencia"; identificador_operacion: string | null;
  identificador_pago: string | null; importe: number; estado: EstadoPago; reintentara: boolean;
  fecha_creacion: string; fecha_confirmacion: string | null;
}
export interface Suscripcion {
  id: string; estado: EstadoSuscripcion; importe: number; email_pagador: string; proximo_cobro: string | null;
  fecha_alta: string; fecha_cancelacion: string | null;
}
export interface ResumenPago { pago_id: string; estado: EstadoPago; detalle: string | null; importe: number; cuota_id: string; mes: number; anio: number }

export interface Solicitud { user_id: string; nombre: string; apellido: string; email: string; estado: "pendiente" | "aprobada" | "rechazada"; fecha: string }
/** Una fila del seguimiento anual. "meses" va de "1" a "12" y solo trae las cuotas emitidas. */
export interface Seguimiento {
  id: string; numero_afiliado: number; nombre: string; apellido: string; estado: EstadoAfiliado;
  categoria_id: string; categoria: string; meses: Record<string, EstadoCuota>; vencidas: number; deuda: number; debito: boolean;
}

export interface Reglas {
  dia_vencimiento: number; dias_primera_cuota: number; alta_cobra_hasta_dia: number | null;
  cambio_permitido: boolean; cambio_desde: number; cambio_hasta: number; cambio_rige: "mes_siguiente" | "inmediato";
}
export interface Cambio {
  id: number; fecha: string; origen: "afiliado" | "administracion" | "sistema"; actor: string; afiliado_id: string | null;
  tema: string; sujeto: string; antes: Record<string, unknown>; despues: Record<string, unknown>;
  afiliados: { nombre: string; apellido: string; numero_afiliado: number } | null;
}

export interface GrupoSorteo { /** null: todas las categorías juntas. */ categoria_id: string | null; participan: "al_dia" | "todos"; premios: string[] }
export interface DatosSorteo { nombre: string; detalle: string; grupos: GrupoSorteo[] }
export interface Ganador {
  orden: number; categoria: string; premio: string; participantes: number; afiliado_id: string | null;
  /** null: el premio quedó vacante. */
  numero_afiliado: number | null; nombre: string; apellido: string;
}
export interface Sorteo extends DatosSorteo {
  id: string; estado: "borrador" | "sorteado" | "publicado"; automatico: boolean;
  fecha_creacion: string; fecha_sorteo: string | null; fecha_publicacion: string | null; sorteo_ganadores: Ganador[];
}
export interface SorteoAutomatico extends DatosSorteo { activo: boolean; dia: number; hora: number; publicar: boolean; proximo: string | null }
export type ConteoSorteo = Record<string, { al_dia: number; todos: number }>;

export interface Noticia { id: string; titulo: string; texto: string; instagram: string | null; publicada: boolean; donar: boolean; fecha_creacion: string; fecha_publicacion: string | null }
export interface AjustesNoticias { noticias_boton: string; noticias_enlace: string | null }
export interface Donacion {
  id: string; noticia: string; nombre: string; apellido: string; numero_afiliado: number; importe: number; estado: EstadoPago;
  identificador_pago: string | null; fecha_creacion: string; fecha_confirmacion: string | null;
}
export interface ResumenDonacion { noticia_id: string | null; noticia: string; total: number; cantidad: number }
/** Los ve la propia persona y quien administra fichas o solicitudes. */
export interface Personales { dni: string | null; fecha_nacimiento: string | null; telefono: string | null; domicilio: string | null }
export interface Negocio { /** Ruta en el espacio público de imágenes. */ logo: string | null; nombre: string; descuento: string; direccion: string }
export interface Beneficio { id: string; titulo: string; detalle: string; /** null: todas. */ categorias: string[] | null; negocios: Negocio[]; publicado: boolean }
/** "provisoria-N" es un dibujo que viene con la app. */
export interface FotoCarrusel { foto: string; texto: string }
