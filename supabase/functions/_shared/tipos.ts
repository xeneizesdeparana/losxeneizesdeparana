import type { MercadoPago } from "./mercadopago.ts";

/** Toda la base se usa a través de funciones SQL; no hay consultas sueltas. */
export type Rpc = <T = unknown>(funcion: string, parametros?: Record<string, unknown>) => Promise<T>;

export interface Contexto {
  rpc: Rpc;
  /** Checkout Pro y Suscripciones pueden usar aplicaciones distintas. */
  checkout: MercadoPago;
  suscripciones: MercadoPago;
  appUrl: string;
}

export interface ContextoUsuario extends Contexto {
  /** Id de Supabase Auth, obtenido del token y nunca del cuerpo del pedido. */
  usuarioId: string;
}

/** Error esperable, con un código estable que la interfaz sabe explicar. */
export class ErrorNegocio extends Error {
  constructor(public codigo: string, public estado = 409) {
    super(codigo);
  }
}
