// Cliente mínimo de Mercado Pago. Dos productos con contratos distintos:
//   · Checkout Pro   -> API de Orders   (/v1/orders)
//   · Suscripciones  -> API Preapproval (/preapproval, /authorized_payments)
// Documentación consultada el 24/12/2026; los enlaces están en docs/MERCADO_PAGO.md.

export interface Orden {
  id: string;
  status: string;
  status_detail?: string;
  external_reference?: string;
  total_amount?: string;
  total_paid_amount?: string;
  currency?: string;
  checkout_url?: string;
  last_updated_date?: string;
  transactions?: { payments?: { id: string; status?: string; reference_id?: string }[] };
}

export interface Preapproval {
  id: string;
  status: string;
  external_reference?: string | number;
  init_point?: string;
  next_payment_date?: string;
  payment_method_id?: string;
  last_modified?: string;
  auto_recurring?: { transaction_amount?: number | string; currency_id?: string };
}

export interface Cobro {
  id: number | string;
  preapproval_id: string;
  status: string;
  debit_date?: string;
  date_created?: string;
  last_modified?: string;
  retry_attempt?: number;
  transaction_amount?: number | string;
  currency_id?: string;
  payment?: { id?: number | string; status?: string; status_detail?: string };
}

export interface Pago {
  id: number | string;
  status: string;
  status_detail?: string;
  transaction_amount: number;
  currency_id: string;
  date_last_updated?: string;
}

export class ErrorMercadoPago extends Error {
  constructor(public estado: number, public detalle: string) {
    super(`Mercado Pago respondió ${estado}: ${detalle}`);
  }
  /** La API entendió el pedido y lo rechazó: no quedó nada creado. */
  get esRechazo() {
    return this.estado >= 400 && this.estado < 500 && this.estado !== 408 && this.estado !== 409 && this.estado !== 429;
  }
}

export class MercadoPago {
  constructor(
    /** Como función, el permiso se lee recién al usarlo: administrar socios no depende de Mercado Pago. */
    private token: string | (() => Promise<string>),
    private buscar: typeof fetch = (...a) => fetch(...a),
    private base = "https://api.mercadopago.com",
    /** Se avisa cuando Mercado Pago ya no acepta el permiso. */
    private alRechazar: () => Promise<void> = async () => {},
  ) {}

  private async pedir<T>(metodo: string, ruta: string, cuerpo?: unknown, idempotencia?: string): Promise<T> {
    const r = await this.buscar(this.base + ruta, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${typeof this.token === "function" ? await this.token() : this.token}`,
        "Content-Type": "application/json",
        ...(idempotencia ? { "X-Idempotency-Key": idempotencia } : {}),
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      // Mercado Pago espera 22 s la respuesta del webhook: ninguna llamada puede agotarlos.
      signal: AbortSignal.timeout(8000),
    });
    const texto = await r.text();
    let datos: Record<string, any> = {};
    try {
      datos = texto ? JSON.parse(texto) : {};
    } catch { /* respuesta que no es JSON */ }
    if (!r.ok) {
      if (r.status === 401) await this.alRechazar();
      const detalle = datos.errors?.[0]?.code ?? datos.message ?? datos.error ?? "sin detalle";
      throw new ErrorMercadoPago(r.status, String(detalle).slice(0, 200));
    }
    return datos as T;
  }

  // ----------------------------------------------------- Checkout Pro (Orders)
  crearOrden(cuerpo: unknown, idempotencia: string) {
    return this.pedir<Orden>("POST", "/v1/orders", cuerpo, idempotencia);
  }
  obtenerOrden(id: string) {
    return this.pedir<Orden>("GET", `/v1/orders/${encodeURIComponent(id)}`);
  }
  cancelarOrden(id: string) {
    return this.pedir<Orden>("POST", `/v1/orders/${encodeURIComponent(id)}/cancel`, undefined, `cancelar-${id}`);
  }

  // ------------------------------------------------------------- Suscripciones
  crearSuscripcion(cuerpo: unknown) {
    return this.pedir<Preapproval>("POST", "/preapproval", cuerpo);
  }
  obtenerSuscripcion(id: string) {
    return this.pedir<Preapproval>("GET", `/preapproval/${encodeURIComponent(id)}`);
  }
  modificarSuscripcion(id: string, cambios: unknown) {
    return this.pedir<Preapproval>("PUT", `/preapproval/${encodeURIComponent(id)}`, cambios);
  }
  obtenerCobro(id: string) {
    return this.pedir<Cobro>("GET", `/authorized_payments/${encodeURIComponent(id)}`);
  }
  async buscarCobros(filtro: { preapproval_id?: string; payment_id?: string }) {
    const q = new URLSearchParams(filtro as Record<string, string>);
    const r = await this.pedir<{ results?: Cobro[] }>("GET", `/authorized_payments/search?${q}`);
    return r.results ?? [];
  }
  obtenerPago(id: string) {
    return this.pedir<Pago>("GET", `/v1/payments/${encodeURIComponent(id)}`);
  }
}
