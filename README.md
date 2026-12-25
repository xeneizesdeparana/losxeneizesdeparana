# Los Xeneizes de Paraná

App (PWA) de la peña para sus afiliados. Cada persona se registra, la administración aprueba y desde ahí tiene su número, su categoría y sus cuotas. Las cuotas son una sección más: el resto de las funciones se suman como bloques en `src/bloques`.

- [Puesta en marcha](docs/PUESTA_EN_MARCHA.md): Supabase, Mercado Pago y GitHub, paso a paso.
- [Arquitectura](docs/ARQUITECTURA.md): cómo se decide que una cuota está pagada y dónde está cada cosa.
- [Mercado Pago](docs/MERCADO_PAGO.md): documentación usada, límites y habilitaciones.
- [Prueba de aceptación](docs/ACEPTACION.md): los 12 escenarios y su estado.

| Comando | Qué hace |
|---|---|
| `npm run dev` | App en http://localhost:5173 (configuración pública según `.env.example`) |
| `npm test` | Pruebas del backend sobre un Postgres local en memoria |
| `npm run tipos:backend` | Tipos de las Edge Functions |
| `npm run build` | Tipos y compilación del sitio |
| `npm run iconos` | Regenera los íconos y el escudo desde `marca/logo-original.png` |

Los colores de los modos oscuro y claro están al principio de `src/estilos.css`. Qué bloques tiene cada sección, en qué orden y cuáles van resaltados se define en `src/bloques/distribucion.ts`.
