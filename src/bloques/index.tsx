import type { ComponentType } from "react";
import { MiAfiliacion, MiCategoria, Portada } from "./Afiliado.tsx";
import { Beneficios, InvitacionBeneficios } from "./Beneficios.tsx";
import { Carnet } from "./Carnet.tsx";
import { Carrusel } from "./Carrusel.tsx";
import { ElegirCategoria } from "./Categorias.tsx";
import { MisCuotas, MisPagos, ResumenCuotas } from "./Cuotas.tsx";
import { Noticias } from "./Noticias.tsx";
import { Debito, PagoManual } from "./Pagar.tsx";
import { CambiarClave, DatosContacto, DatosPersonales } from "./Perfil.tsx";
import { Sorteos } from "./Sorteos.tsx";

interface Bloque {
  Vista: ComponentType;
  /** Encabezado del bloque. No se repite si la sección ya se llama igual. */
  titulo?: string;
  /** Usa los datos del afiliado: no se muestra a quien solo administra. */
  ficha?: boolean;
  /** Se dibuja dentro de una tarjeta. Los que arman sus propias tarjetas van sin esto. */
  tarjeta?: boolean;
  /** Enlace a la derecha del encabezado. */
  enlace?: { a: string; texto: string };
  /** Ocupa todo el ancho de la pantalla, salvo que comparta fila. */
  ancho?: boolean;
}

/**
 * Cada bloque busca sus propios datos y no sabe en qué sección está, así que se
 * puede poner en cualquiera. El orden y el lugar se definen en distribucion.ts.
 */
const lista = {
  portada: { Vista: Portada, ficha: true, ancho: true },
  mi_categoria: { Vista: MiCategoria, titulo: "Tu categoría", ficha: true, tarjeta: true },
  mi_afiliacion: { Vista: MiAfiliacion, titulo: "Tu afiliación", ficha: true, tarjeta: true },
  carnet: { Vista: Carnet, ficha: true },
  invitacion_beneficios: { Vista: InvitacionBeneficios, titulo: "Beneficios", ficha: true, tarjeta: true },
  beneficios: { Vista: Beneficios, titulo: "Beneficios", ficha: true },
  carrusel: { Vista: Carrusel, titulo: "Social", enlace: { a: "/social", texto: "Ver todo" } },
  elegir_categoria: { Vista: ElegirCategoria, titulo: "Categorías", ficha: true },
  resumen_cuotas: { Vista: ResumenCuotas, ficha: true, tarjeta: true },
  mis_cuotas: { Vista: MisCuotas, titulo: "Mes a mes", ficha: true },
  mis_pagos: { Vista: MisPagos, titulo: "Historial de pagos", ficha: true },
  pago_manual: { Vista: PagoManual, titulo: "Pagar cuota manualmente", ficha: true, tarjeta: true },
  debito: { Vista: Debito, titulo: "Débito automático mensual", ficha: true, tarjeta: true },
  datos_personales: { Vista: DatosPersonales, titulo: "Datos personales", ficha: true, tarjeta: true },
  datos_contacto: { Vista: DatosContacto, titulo: "Datos de contacto", ficha: true, tarjeta: true },
  cambiar_clave: { Vista: CambiarClave, titulo: "Contraseña", ficha: true, tarjeta: true },
  sorteos: { Vista: Sorteos, titulo: "Sorteos" },
  noticias: { Vista: Noticias, titulo: "Social" },
} satisfies Record<string, Bloque>;

export type IdBloque = keyof typeof lista;
export const BLOQUES: Record<IdBloque, Bloque> = lista;
