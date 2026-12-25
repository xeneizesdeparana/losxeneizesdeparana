# Mercado Pago

Documentación oficial consultada el 24/12/2026.

| | Pago manual | Débito automático |
|---|---|---|
| Producto | Checkout Pro | Suscripciones sin plan, pago pendiente |
| API | `POST /v1/orders` | `POST /preapproval` |
| Permiso | El de la cuenta conectada desde el panel (OAuth) | El mismo |
| Webhook | `…/mp-webhook` | El mismo |
| Eventos | Order (Mercado Pago) | Planes y suscripciones; Pagos |

Fuentes:
[crear order](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/create-order),
[notificaciones](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/notifications),
[compra de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/integration-test/test-purchase-with-card),
[suscripción pendiente](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/integration-configuration/subscription-no-associated-plan/pending-payments),
[gestión de suscripciones](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/subscription-management),
[prueba de suscripciones](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/integration-test/payment-approval).

## Conexión de la cuenta que cobra

- [OAuth](https://www.mercadopago.com.ar/developers/es/docs/security/oauth/creation): la persona autoriza en Mercado Pago y vuelve a `conexion-mp-retorno`, que cambia el código por los permisos.
- Los permisos se guardan en `conexion_mp`, cifrados con una llave que sale de `MP_CLIENT_SECRET`. Si se cambia ese secreto, hay que volver a conectar.
- Duran 180 días. Se renuevan solos cuando faltan 30, al cobrar o con la tarea diaria.
- Dejan de servir si se cambia la contraseña de la cuenta o se quita la autorización. El panel lo avisa.
- No se puede cambiar de cuenta ni desconectar con débitos activos o pagos en curso.
- La API no permite que la app anule la autorización: después de desconectar, conviene quitarla también desde la cuenta de Mercado Pago.

**A comprobar con cuentas de prueba antes de cobrar**, porque la documentación no lo dice: que una misma aplicación sirva para las dos modalidades con permisos OAuth, y que los avisos de la cuenta conectada lleguen al webhook de la aplicación. Si un aviso no llega, el pago se actualiza al volver a la app o con la tarea diaria.

## Donaciones

Usan Checkout Pro igual que el pago manual, con el importe que elige cada persona. La app no pone mínimo, pero cada medio de pago puede tener el suyo y Mercado Pago no publica uno general para Checkout Pro ([montos por medio](https://www.mercadopago.com.ar/ayuda/Cu-l-es-el-monto-m-nimo-y-m-xi_620)). Probar con montos bajos en la cuenta de prueba.

## Depende de tu cuenta

- La cuenta que cobra necesita la identidad verificada.
- Los medios que ve cada persona (tarjetas, dinero en cuenta, efectivo) los decide Mercado Pago según la cuenta vendedora y la del pagador.
- No hay débito desde CVU, bancos u otras billeteras.

## Conviene saber

- El correo de la adhesión tiene que ser el de la cuenta de Mercado Pago del pagador.
- Al adherirse puede aparecer un cobro mínimo de validación, que Mercado Pago devuelve solo.
- Una suscripción cancelada no se reactiva: se crea otra. Pausada no admite cambio de importe.
- Un cambio de precio no modifica los cobros que Mercado Pago ya generó.
