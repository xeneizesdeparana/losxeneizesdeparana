import { hoy } from "../comun/formato.ts";
import type { DatosPerfil } from "../servicios/perfil.ts";
import type { Personales } from "../tipos.ts";
import { Campo } from "./Basicos.tsx";

export const CAMPOS_IDENTIDAD = ["dni", "fecha_nacimiento"] as const;
export const CAMPOS_CONTACTO = ["telefono", "domicilio"] as const;
type Clave = keyof Personales;

/** Los mismos campos en el registro, en el perfil y en el panel. */
export function CamposPersonales({ campos, valores, exigir = true }: { campos: readonly Clave[]; valores?: Personales | null; exigir?: boolean }) {
  const comun = (c: Clave) => ({ name: c, defaultValue: valores?.[c] ?? "", required: exigir });
  return <>{campos.map((c) => ({
    dni: <Campo key={c} etiqueta="DNI" inputMode="numeric" pattern="[0-9. ]*" minLength={7} maxLength={10} title="Solo los números, 7 u 8 cifras" autoComplete="off" {...comun(c)} />,
    fecha_nacimiento: <Campo key={c} etiqueta="Fecha de nacimiento" type="date" min="1900-01-01" max={hoy().iso} autoComplete="bday" {...comun(c)} />,
    telefono: <Campo key={c} etiqueta="Teléfono" type="tel" maxLength={24} autoComplete="tel" {...comun(c)} />,
    domicilio: <Campo key={c} etiqueta="Domicilio" minLength={3} maxLength={160} autoComplete="street-address" {...comun(c)} />,
  })[c])}</>;
}

export const leerCampos = (f: FormData, campos: readonly (Clave | "email")[]): DatosPerfil =>
  Object.fromEntries(campos.map((c) => [c, String(f.get(c) ?? "").trim()]).filter(([, v]) => v));
