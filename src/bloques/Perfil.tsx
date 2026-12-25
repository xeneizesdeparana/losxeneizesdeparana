import { type FormEvent, type ReactNode, useState } from "react";
import { fechaCorta, numeroSocio } from "../comun/formato.ts";
import { Aviso, Boton, Campo, CampoClave } from "../componentes/Basicos.tsx";
import { CAMPOS_CONTACTO, CAMPOS_IDENTIDAD, CamposPersonales, leerCampos } from "../componentes/Personales.tsx";
import { useAccion } from "../datos/accion.ts";
import { useDatos } from "../datos/Datos.tsx";
import { cambiarClave, guardarMisDatos } from "../servicios/perfil.ts";
import { useSesion } from "../sesion/Sesion.tsx";

const Fila = ({ t, children }: { t: string; children: ReactNode }) => <div><dt>{t}</dt><dd>{children}</dd></div>;

export function DatosPersonales() {
  const { afiliado: a, personales: p, recargar } = useDatos(), { ocupado, error, hacer } = useAccion();
  const faltan = CAMPOS_IDENTIDAD.filter((c) => !p?.[c]);
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = leerCampos(new FormData(e.currentTarget), faltan);
    hacer(async () => { await guardarMisDatos(datos); await recargar(); });
  }
  return <>
    <dl className="datos">
      <Fila t="Nombre">{a.nombre} {a.apellido}</Fila>
      <Fila t="N.º de afiliado">{numeroSocio(a.numero_afiliado)}</Fila>
      {p?.dni && <Fila t="DNI">{Number(p.dni).toLocaleString("es-AR")}</Fila>}
      {p?.fecha_nacimiento && <Fila t="Fecha de nacimiento">{fechaCorta(p.fecha_nacimiento)}</Fila>}
      <Fila t="Categoría">{a.categorias.nombre}</Fila>
    </dl>
    {faltan.length > 0 ? <form onSubmit={guardar} className="grid gap-4">
      <p>Completá lo que falta. Revisalo bien: una vez guardado, solo lo puede cambiar la administración.</p>
      <CamposPersonales campos={faltan} />
      {error && <Aviso>{error}</Aviso>}
      <Boton type="submit" ocupado={ocupado}>Guardar mis datos</Boton></form>
      : <p className="text-sm text-suave">Si hay un error, pedile a la administración que lo corrija.</p>}
  </>;
}

export function DatosContacto() {
  const { afiliado: a, personales: p, recargar } = useDatos(), { ocupado, error, listo, hacer } = useAccion(), [editar, setEditar] = useState(false);
  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = leerCampos(new FormData(e.currentTarget), ["email", ...CAMPOS_CONTACTO]);
    if (await hacer(async () => { await guardarMisDatos(datos); await recargar(); }, "Guardamos tus datos de contacto.")) setEditar(false);
  }
  if (editar) return <form onSubmit={guardar} className="grid gap-4">
    <Campo etiqueta="Correo de contacto" name="email" type="email" autoComplete="email" maxLength={128} defaultValue={a.email} required ayuda="No cambia el correo con el que ingresás a la app." />
    <CamposPersonales campos={CAMPOS_CONTACTO} valores={p} />
    {error && <Aviso>{error}</Aviso>}
    <div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={ocupado}>Guardar</Boton><Boton variante="texto" onClick={() => setEditar(false)}>Cancelar</Boton></div>
  </form>;
  return <>
    <dl className="datos"><Fila t="Correo">{a.email}</Fila><Fila t="Teléfono">{p?.telefono ?? "Sin cargar"}</Fila><Fila t="Domicilio">{p?.domicilio ?? "Sin cargar"}</Fila></dl>
    {listo && <Aviso tipo="info">{listo}</Aviso>}
    <Boton variante="linea" onClick={() => setEditar(true)}>Editar contacto</Boton>
  </>;
}

export function CambiarClave() {
  const correo = useSesion().sesion?.user.email ?? "", { ocupado, error, listo, hacer } = useAccion();
  const [editar, setEditar] = useState(false), [distintas, setDistintas] = useState(false);
  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), nueva = String(f.get("clave"));
    if (nueva !== f.get("repetida")) return setDistintas(true);
    setDistintas(false);
    if (await hacer(() => cambiarClave(correo, String(f.get("actual")), nueva), "Cambiamos tu contraseña.")) setEditar(false);
  }
  if (!editar) return <><p>Podés cambiarla cuando quieras.</p>{listo && <Aviso tipo="info">{listo}</Aviso>}<Boton variante="linea" onClick={() => setEditar(true)}>Cambiar contraseña</Boton></>;
  return <form onSubmit={guardar} className="grid gap-4">
    <CampoClave etiqueta="Contraseña actual" name="actual" autoComplete="current-password" required />
    <CampoClave etiqueta="Contraseña nueva" ayuda="Mínimo 8 caracteres." name="clave" autoComplete="new-password" minLength={8} required />
    <CampoClave etiqueta="Repetí la contraseña nueva" name="repetida" autoComplete="new-password" required />
    {(distintas || error) && <Aviso>{distintas ? "Las dos contraseñas nuevas no coinciden." : error}</Aviso>}
    <div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={ocupado}>Guardar contraseña</Boton><Boton variante="texto" onClick={() => setEditar(false)}>Cancelar</Boton></div>
  </form>;
}
