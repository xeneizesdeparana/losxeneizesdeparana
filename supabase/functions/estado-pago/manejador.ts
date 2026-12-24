// Pantalla de resultado: consulta la orden en Mercado Pago y devuelve lo que
// quedó en la base. Los parámetros que trae la URL de retorno no se usan.
import { sincronizarOrden } from "../_shared/procesar.ts";
import { type ContextoUsuario, ErrorNegocio } from "../_shared/tipos.ts";

interface Resumen { orden_id: string | null; modalidad: string; estado: string }

export async function estadoPago(ctx: ContextoUsuario, cuerpo: Record<string, unknown>) {
  const id = String(cuerpo.pago_id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ErrorNegocio("pago_inexistente", 404);
  const leer = () => ctx.rpc<Resumen | null>("pago_de_usuario", { p_user: ctx.usuarioId, p_pago: id });
  const p = await leer();
  if (!p) throw new ErrorNegocio("pago_inexistente", 404);
  if (p.modalidad !== "manual" || !p.orden_id || !["creado", "en_proceso"].includes(p.estado)) return p;
  await sincronizarOrden(ctx, p.orden_id);
  return leer();
}
