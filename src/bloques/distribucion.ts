import type { IdBloque } from "./index.tsx";

export interface DatosSeccion {
  ruta: string;
  titulo: string;
  /** Aparece en el menú, en el orden de esta lista. */
  menu?: boolean;
  /** Está en el menú solo en computadora. En el celular se entra desde otra sección. */
  menuSoloAncho?: boolean;
  /** Sin la bandera y el título grandes: para cuando el primer bloque ya abre la pantalla. */
  sinCabecera?: boolean;
  volver?: { a: string; texto: string };
  /** "miembros" suma a quienes administran sin ser afiliados. */
  para: "afiliados" | "miembros";
  /** De arriba hacia abajo. Un grupo entre corchetes comparte la fila en pantallas anchas. */
  bloques: (IdBloque | IdBloque[])[];
  /** Bloques que van con los colores al revés, para que resalten. */
  resaltados?: IdBloque[];
}

/** Dónde flamea la bandera; hoy, en ningún lado. "inicio" y "acceso" son las que llevan el escudo. */
export const BANDERA = { inicio: false, acceso: false, secciones: false };

/**
 * Qué bloques tiene cada sección. Para mover uno, se corta su nombre de una lista y
 * se pega en otra. Son solo datos: más adelante pueden venir de la base y editarse
 * desde el panel.
 */
export const SECCIONES: DatosSeccion[] = [
  { ruta: "/", titulo: "Inicio", menu: true, sinCabecera: true, para: "afiliados",
    bloques: ["portada", ["mi_categoria", "mi_afiliacion"], "invitacion_beneficios", "carrusel"], resaltados: ["mi_categoria"] },
  { ruta: "/cuotas", titulo: "Cuotas", menu: true, menuSoloAncho: true, para: "afiliados",
    bloques: ["resumen_cuotas", "mis_cuotas", "mis_pagos"], resaltados: ["resumen_cuotas"] },
  { ruta: "/sorteos", titulo: "Sorteos", menu: true, para: "miembros", bloques: ["sorteos"] },
  { ruta: "/social", titulo: "Social", menu: true, para: "miembros", bloques: ["noticias"] },
  { ruta: "/perfil", titulo: "Mi perfil", para: "afiliados", volver: { a: "/", texto: "Volver al inicio" },
    bloques: [["datos_personales", "datos_contacto"], "cambiar_clave"] },
  { ruta: "/carnet", titulo: "Mi carnet", para: "afiliados", volver: { a: "/", texto: "Volver al inicio" }, bloques: ["carnet"] },
  { ruta: "/beneficios", titulo: "Beneficios", para: "afiliados", volver: { a: "/", texto: "Volver al inicio" }, bloques: ["beneficios"] },
  { ruta: "/cuotas/pagar", titulo: "Pagar", para: "afiliados", volver: { a: "/cuotas", texto: "Volver a cuotas" },
    bloques: [["pago_manual", "debito"]] },
  { ruta: "/categoria", titulo: "Categorías", para: "afiliados", volver: { a: "/", texto: "Volver al inicio" },
    bloques: ["elegir_categoria"] },
];
