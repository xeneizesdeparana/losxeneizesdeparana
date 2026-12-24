# Prueba de aceptación

"Local" es una prueba automática con las migraciones reales sobre un Postgres en memoria y un doble de la API de Mercado Pago. **Todavía no se probó nada contra Supabase ni Mercado Pago reales:** eso es la última columna.

Tarjeta de prueba para el pago manual, en incógnito y sin iniciar sesión en Mercado Pago: Mastercard `5031 7557 3453 0604`, CVV `123`, vencimiento `11/30`, DNI `12345678`. El nombre del titular define el resultado: `APRO` aprueba, `OTHE` rechaza, `CONT` queda pendiente.

Para el débito automático ingresá a Mercado Pago con la cuenta de prueba **compradora**.

| # | Escenario | Cómo probarlo | Local | Real |
|---|---|---|---|---|
| 1 | Iniciar sesión | Ingresar con el usuario de prueba | No | ☐ |
| 2 | Ver categoría y cuota | Inicio y Cuotas | Permisos | ☐ |
| 3 | Pago manual | Cuotas > Pagar > elegir mes > titular `APRO` | Sí | ☐ |
| 4 | Confirmación por webhook | `webhook_eventos` con `procesado = true` y la cuota pagada | Sí | ☐ |
| 5 | Adherirse al débito | Cuotas > Pagar > Débito automático, con el correo de la cuenta compradora | Sí | ☐ |
| 6 | Suscripción registrada | Fila en `suscripciones` con su identificador | Sí | ☐ |
| 7 | Ver el estado | Cuotas muestra que está activado y el próximo cobro | Sí | ☐ |
| 8 | Cobros recurrentes | El primero al adherirse si el mes está impago; los siguientes, un mes después | Sí | ☐ |
| 9 | Cancelar | Cuotas > Pagar > Cancelar el débito | Sí | ☐ |
| 10 | Un débito rechazado deja la cuota pendiente | Un cobro rechazado en la cuenta de prueba | Sí | ☐ |
| 11 | Pagar a mano esa cuota | Cuotas > Pagar > mes rechazado > `APRO` | Sí | ☐ |
| 12 | Sin duplicados | Reenviar un aviso desde el panel e intentar pagar un mes ya pago | Sí | ☐ |

El escenario 8 completo lleva un mes real: el segundo cobro llega en su fecha. El 10 depende de que Mercado Pago rechace un cobro de prueba, y puede no ser reproducible a pedido.

Si algo falla, mirá `select * from webhook_eventos where not procesado;`, `select * from incidencias where not resuelta;` y los registros de Edge Functions.
