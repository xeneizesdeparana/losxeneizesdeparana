# Arquitectura

```
Navegador (GitHub Pages) ── lectura con RLS ──────────► Postgres (Supabase)
        │                                                   ▲
        └── Edge Functions con sesión ── funciones SQL ─────┤
                    │                                       │
                    ▼                                       │
              Mercado Pago ── webhook firmado ── mp-webhook ┘
```

El navegador lee solo las filas de cada persona; quien administra puede leer las de todos. Nadie puede escribir una tabla desde el navegador.

## Registro y administración

1. Al confirmar el correo se crea una fila en `solicitudes`. Del registro solo se toman nombre y apellido.
2. Alguien de `administradores` aprueba desde el panel y elige la categoría. La base asigna `numero_afiliado`, correlativo (la administración puede corregirlo), y emite las cuotas desde el mes de alta. El ID de Supabase queda como identificador interno.
3. Las acciones del panel pasan por la función `administracion`, que verifica el permiso en la base con la sesión de quien la llama.

## Cuándo una cuota queda pagada

1. `mp-webhook` recibe un aviso y verifica la firma.
2. Consulta el recurso a la API de Mercado Pago. El contenido del aviso no se usa como dato.
3. Una función SQL compara referencia, importe y moneda, y registra el pago.
4. La cuota se recalcula a partir de sus pagos.

La página de retorno solo pregunta al backend, que repite los pasos 2 a 4. Los parámetros que agrega Mercado Pago a la dirección se ignoran.

## Sin pagos duplicados

- Hay una sola cuota por afiliado y período, un solo pago aprobado por cuota y una sola suscripción viva por afiliado. Lo garantizan índices únicos.
- Un débito cubre el mes de su fecha. Si ese mes ya está pago, cubre el siguiente impago.
- Mientras un débito está en curso no se puede pagar ese mes a mano. Un débito aprobado anula el checkout manual abierto.
- Si igual entra un segundo cobro real, queda como `duplicado` y se abre una fila en `incidencias`. **No hay devoluciones automáticas:** alguien tiene que hacerlas desde Mercado Pago.
- Los avisos repetidos o fuera de orden no cambian un estado más nuevo.

## Tarea diaria

`mantenimiento` emite cuotas, marca vencidas, concilia avisos perdidos y ajusta suscripciones tras cambios de categoría o precio. Las cuotas emitidas conservan su importe.

## Carpetas

| Lugar | Contenido |
|---|---|
| `src/bloques` | Lo que ve el afiliado, en bloques independientes. `index.tsx` los registra y `distribucion.ts` dice en qué sección va cada uno |
| `src/paginas`, `src/componentes` | Acceso, resultados de Mercado Pago y piezas visuales |
| `src/sesion`, `src/datos` | Autenticación y lectura de datos |
| `src/paginas/admin` | Panel: seguimiento, solicitudes y ficha |
| `src/servicios` | Llamadas a Supabase, pagos y suscripciones |
| `supabase/migrations` | Tablas, RLS y reglas de cobro |
| `supabase/functions` | `pago-manual`, `donar`, `suscripcion`, `estado-pago`, `mp-webhook`, `mantenimiento`, `administracion`, `mi-afiliacion` |
| `tests` | Pruebas; ahí la API de Mercado Pago es un doble, nunca en la app |

El service worker guarda solo archivos de la app. Cuotas, pagos y datos personales nunca se guardan para uso sin conexión.

## Reglas editables e historial

- Categorías, vencimientos, primera cuota, rango de días para cambiar de categoría, fichas, cuotas, pagos en mano y permisos se editan desde el panel. Las reglas viven en la tabla `configuracion`.
- Cada afiliado puede cambiar su categoría (función `mi-afiliacion`) solo en los días habilitados. Por defecto rige desde el mes siguiente: queda en `categoria_proxima_id` y lo aplica la tarea diaria.
- Una cuota no se borra, se anula. Si se borrara, la tarea diaria la volvería a emitir.
- Un trigger anota cada cambio en `cambios`: quién, qué, antes y después. Solo lo lee la administración y nadie puede modificarlo desde la app.
- `cuotas-diarias` corre dentro de la base a las 00:05: emite cuotas, marca vencidas y aplica cambios de categoría. La función `mantenimiento` agrega la conciliación con Mercado Pago.
- Los pagos de Mercado Pago no se editan: reflejan dinero real. Solo se deshacen los cargados a mano.

## Permisos de la administración

- `hacer_administrador('correo')` crea la **administración general**: puede todo, da los permisos y no se puede quitar desde el panel. No necesita ficha ni número de afiliado.
- El resto se suma desde Administrar, Permisos. Siempre ven afiliados, fichas, cuotas, pagos y deudas; lo que pueden cambiar depende de sus bloques (`administradores.permisos`): `pagos`, `vencimientos`, `cuotas`, `importes`, `categorias`, `fichas`, `solicitudes`, `reglas`, `cambios`, `mercado_pago`, `sorteos`, `noticias`, `beneficios`. Cada función SQL lo exige con `exigir_permiso`; la pantalla solo oculta lo que no corresponde.
- Para un bloque nuevo: sumarlo a la restricción de `administradores.permisos` (migración) y a `src/comun/permisos.ts`.
- `categorias.cobro_activo`: apagado, no se emiten cuotas ni se inician débitos de esa categoría. Los débitos ya autorizados siguen. Al activarlo se emite la cuota del mes en curso.
- `mercado_pago`: conectar la cuenta que cobra. La general lo habilita, ve el estado y puede desconectar, pero no conecta.
- `cambios.de_general`: lo que hace la administración general lo ve solo ella, aunque otra persona tenga el historial.

## Sorteos

- El sorteo se resuelve en la base (`realizar_sorteo`), con azar criptográfico. El navegador nunca manda ganadores.
- Participan solo afiliaciones activas. `al_dia` excluye a quien tenga una cuota vencida sin pagar, también si el pago todavía se está acreditando.
- Cada premio tiene un ganador y nadie gana dos veces en el mismo sorteo. Si faltan participantes, el premio queda vacante.
- Los ganadores son una copia: no cambian si después cambia la ficha.
- Estados: `borrador`, `sorteado`, `publicado`. Los afiliados ven solo los publicados. Un sorteo publicado no se puede volver a sortear sin quitarlo antes.
- Cada sorteo hecho, repetido o eliminado queda en `cambios` con sus ganadores.
- `sorteo_automatico` guarda las opciones y la fecha del próximo. La tarea `sorteo-automatico` de pg_cron revisa cada hora. No depende de ningún secreto.

## Social

`noticias` guarda texto simple, sin HTML. Los enlaces solo pueden ir a Instagram; lo verifican la función y la base. El texto del botón y el enlace general están en `configuracion`.

### Donaciones

- `noticias.donar` activa el botón en cada noticia. Se muestra solo si hay una cuenta conectada (`se_puede_donar`).
- La función `donar` crea la orden con el importe elegido y consulta su estado. Comparte con las cuotas la creación del checkout, el webhook y la conciliación; la referencia `donacion-…` decide a qué tabla va.
- Se guardan en `donaciones`, sin relación con `cuotas` ni `pagos`. Eliminar la noticia o la ficha no borra el registro del dinero.
- Cada persona ve las suyas; en el panel, el bloque `pagos`.

Sorteos y Social las ven los afiliados que no están dados de baja y la administración (`es_miembro`).

## Beneficios y carrusel

- `beneficios`: cada fila es una publicación con título, categorías (`null` son todas) y su lista de locales. La base muestra a cada persona solo los publicados de su categoría.
- `configuracion.carrusel`: lista ordenada de fotos de Inicio. `provisoria-1` a `provisoria-6` son dibujos de `public/carrusel`; se pueden borrar cuando no queden en uso.
- Logos y fotos van al espacio **público** `publicas`, en `beneficios/` y `carrusel/`. Cada carpeta pide su permiso para subir y borrar. No guardar ahí nada personal.

## Imágenes

Toda imagen que se suba (perfil, logos, carrusel) se convierte con `aWebp()` de `src/comun/webp.ts`, y su espacio de Storage solo acepta `image/webp`. Safari no puede crear WebP: ahí se descarga un conversor. Los íconos de instalación siguen en PNG porque iPhone lo exige.

## Foto de perfil

Va al espacio privado `fotos` de Storage, en `{user_id}/{uuid}.webp`, recortada a 3:4 (600 × 800) y sin datos ocultos. `afiliados.foto` guarda la ruta; la base verifica que exista y sea de esa persona. Se muestra con enlaces que vencen en una hora. Es también la del carnet (`src/bloques/Carnet.tsx`), cuyo dorso tiene un texto de prueba.
