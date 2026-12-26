import { llamar } from "./supabase.ts";

export interface EstadoConexion {
  /** Falso si todavía no se registró la app en Mercado Pago. */
  configurada: boolean;
  puede_conectar: boolean;
  /** Los pagos de toda la app son de prueba. */
  modo_prueba?: boolean;
  conexion: { cuenta: string; nombre: string; prueba: boolean; caida: boolean; desde: string; por: string } | null;
}
export const estadoMercadoPago = () => llamar<EstadoConexion>("conexion-mp", { accion: "estado" });
export const desconectarMercadoPago = () => llamar("conexion-mp", { accion: "desconectar" });
/** Lleva a la página de Mercado Pago, donde se inicia sesión y se autoriza. */
export async function conectarMercadoPago() {
  const { url } = await llamar<{ url: string }>("conexion-mp", { accion: "iniciar" });
  location.assign(url);
}
