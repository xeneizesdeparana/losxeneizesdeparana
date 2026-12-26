// Bloques que la administración general puede habilitar. Cada uno se verifica en la
// base (exigir_permiso); acá solo se decide qué mostrar.
export const PERMISOS = [
  { clave: "pagos", nombre: "Registrar pagos", detalle: "Cargar y deshacer pagos en efectivo o transferencia, y ver las donaciones." },
  { clave: "vencimientos", nombre: "Vencimientos", detalle: "Cambiar cuándo vence una cuota y el día de cada persona." },
  { clave: "cuotas", nombre: "Ajustar cuotas", detalle: "Cambiar el importe de una cuota, anularla o agregar otra." },
  { clave: "importes", nombre: "Importes de las categorías", detalle: "Cargar los importes y activar o desactivar su cobro." },
  { clave: "categorias", nombre: "Categorías", detalle: "Cambiar nombres y beneficios, y sacar categorías. Para crear, necesita también los importes." },
  { clave: "fichas", nombre: "Editar afiliados", detalle: "Cambiar datos, número, categoría y estado." },
  { clave: "solicitudes", nombre: "Solicitudes", detalle: "Aprobar o rechazar a quienes se registran." },
  { clave: "reglas", nombre: "Reglas", detalle: "Cambiar vencimiento general, mes de alta y cambio de categoría." },
  { clave: "cambios", nombre: "Historial", detalle: "Ver qué cambió cada persona." },
  { clave: "mercado_pago", nombre: "Mercado Pago", detalle: "Conectar la cuenta donde se cobra. Quien lo tenga decide a qué cuenta llega el dinero." },
  { clave: "sorteos", nombre: "Sorteos", detalle: "Armar, sortear, publicar y eliminar sorteos, y programar el automático." },
  { clave: "noticias", nombre: "Social", detalle: "Publicar, editar y eliminar noticias, y cambiar las fotos del carrusel y los enlaces a las redes." },
  { clave: "beneficios", nombre: "Beneficios", detalle: "Publicar los descuentos y beneficios de cada categoría." },
] as const;
export type Permiso = (typeof PERMISOS)[number]["clave"];
/** Lo que se marca al sumar a alguien que lleva el dinero. Mercado Pago se suma si nadie lo tiene. */
export const PERMISOS_INICIALES: Permiso[] = ["pagos", "vencimientos"];
