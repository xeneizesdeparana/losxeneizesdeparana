# Mercado Pago

Documentación oficial consultada el 24/12/2026.

| | Pago manual | Débito automático |
|---|---|---|
| Producto | Checkout Pro | Suscripciones sin plan, pago pendiente |
| API | `POST /v1/orders` | `POST /preapproval` |
| Credenciales de prueba | Las de **prueba** de tu aplicación | No existen: se usan las de **producción** de una aplicación creada en una **cuenta de prueba vendedora** |
| Webhook | `…/mp-webhook?app=checkout` | `…/mp-webhook?app=suscripciones` |
| Eventos | Order (Mercado Pago) | Planes y suscripciones; Pagos |

Fuentes:
[crear order](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/create-order),
[notificaciones](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/notifications),
[compra de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/integration-test/test-purchase-with-card),
[suscripción pendiente](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/integration-configuration/subscription-no-associated-plan/pending-payments),
[gestión de suscripciones](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/subscription-management),
[prueba de suscripciones](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/integration-test/payment-approval).

## Depende de tu cuenta

- La cuenta que cobra necesita la identidad verificada.
- Los medios que ve cada persona (tarjetas, dinero en cuenta, efectivo) los decide Mercado Pago según la cuenta vendedora y la del pagador.
- No hay débito desde CVU, bancos u otras billeteras.

## Conviene saber

- El correo de la adhesión tiene que ser el de la cuenta de Mercado Pago del pagador.
- Al adherirse puede aparecer un cobro mínimo de validación, que Mercado Pago devuelve solo.
- Una suscripción cancelada no se reactiva: se crea otra. Pausada no admite cambio de importe.
- Un cambio de precio no modifica los cobros que Mercado Pago ya generó.
