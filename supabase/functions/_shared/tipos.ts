import type { MercadoPago } from "./mercadopago.ts";

/** Toda la base se usa a través de funciones SQL; no hay consultas sueltas. */
export type Rpc = <T = unknown>(funcion: string, parametros?: Record<string, unknown>) => Promise<T>;

/** La cuenta de Mercado Pago que cobra, conectada desde el panel. */
export interface ConexionMp {
  /** Falla con un mensaje claro si no hay una cuenta conectada. */
  exigir(): Promise<void>;
  /** null: no se pudo saber. */
  comprobar(): Promise<boolean | null>;
}

export interface Contexto {
  rpc: Rpc;
  conexion: ConexionMp;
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
