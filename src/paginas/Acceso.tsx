import { type FormEvent, type ReactNode, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { config, urlApp } from "../comun/config.ts";
import { Aviso, Boton, Campo, CampoClave } from "../componentes/Basicos.tsx";
import { Bandera } from "../componentes/Bandera.tsx";
import { CAMPOS_CONTACTO, CAMPOS_IDENTIDAD, CamposPersonales, leerCampos } from "../componentes/Personales.tsx";
import { BANDERA } from "../bloques/distribucion.ts";
import { BotonModo } from "../componentes/Modo.tsx";
import { supabase } from "../servicios/supabase.ts";
import { useSesion } from "../sesion/Sesion.tsx";

function Hoja({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <div className={BANDERA.acceso ? "acceso" : "acceso acceso-simple"}>
    {BANDERA.acceso && <Bandera className="h-60 lg:h-full" />}
    <main className="flex flex-col justify-center gap-7 px-6 py-8 sm:px-12">
      <div className="flex items-center justify-between gap-4"><p className="titulo flex items-center gap-3 text-2xl">{!BANDERA.acceso && <img src={`${import.meta.env.BASE_URL}escudo.png`} alt="" width="560" height="454" className="w-20" />}{config.pena}</p><BotonModo /></div>
      <h1 className="titulo text-5xl text-acento sm:text-6xl">{titulo}</h1>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  </div>;
}

export function Ingresar() {
  const { sesion } = useSesion();
  const de: string = useLocation().state?.de ?? "/"; // un enlace compartido vuelve a su publicación
  const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  if (sesion) return <Navigate to={de} replace />;
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setOcupado(true); setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: String(f.get("email")).trim(), password: String(f.get("clave")) });
    if (error) {
      setError(error.code === "invalid_credentials" ? "El correo o la contraseña no coinciden." : error.code === "email_not_confirmed" ? "Falta confirmar tu correo. Abrí el enlace que te enviamos." : "No pudimos ingresar. Revisá tu conexión e intentá de nuevo.");
      setOcupado(false);
    }
  }
  return <Hoja titulo="Entrá a tu peña">
    <form onSubmit={enviar} className="grid gap-5">
      {de.startsWith("/social/") && <p>Ingresá para ver la publicación que te compartieron.</p>}
      <Campo etiqueta="Correo" name="email" type="email" autoComplete="username" required />
      <CampoClave etiqueta="Contraseña" name="clave" autoComplete="current-password" required />
      {error && <Aviso>{error}</Aviso>}
      <Boton type="submit" ocupado={ocupado}>{ocupado ? "Ingresando" : "Ingresar"}</Boton>
      <Link to="/recuperar" className="enlace">Olvidé mi contraseña</Link>
      <p>¿Todavía no tenés cuenta? <Link to="/registro" className="enlace font-semibold">Registrate</Link></p>
    </form>
  </Hoja>;
}

export function Registro() {
  const { sesion } = useSesion();
  const [enviado, setEnviado] = useState(""), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  if (sesion) return <Navigate to="/" replace />;
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), dato = (n: string) => String(f.get(n)).trim();
    if (f.get("clave") !== f.get("repetida")) return setError("Las dos contraseñas no coinciden.");
    setOcupado(true); setError("");
    const { data, error } = await supabase.auth.signUp({
      email: dato("email"), password: String(f.get("clave")),
      options: { data: { nombre: dato("nombre"), apellido: dato("apellido"), ...leerCampos(f, [...CAMPOS_IDENTIDAD, ...CAMPOS_CONTACTO]) }, emailRedirectTo: `${urlApp}?retorno=registro` },
    });
    setOcupado(false);
    if (error) {
      setError(error.code === "weak_password" ? "Elegí una contraseña más larga o menos común."
        : error.code === "user_already_exists" ? "Ya hay una cuenta con ese correo. Ingresá o recuperá la contraseña."
        : error.status === 429 ? "Hubo varios registros seguidos. Esperá unos minutos e intentá de nuevo."
        : "No pudimos crear la cuenta. Revisá los datos e intentá de nuevo.");
    } else if (!data.session) setEnviado(dato("email"));
  }
  return <Hoja titulo="Sumate a la peña">
    {enviado
      ? <div className="grid gap-5"><Aviso tipo="info">Te enviamos un enlace a {enviado}. Abrilo para confirmar tu correo y después ingresá. Si ya tenías cuenta, no llega nada: ingresá directamente.</Aviso><Link to="/ingresar" className="enlace">Ir a ingresar</Link></div>
      : <form onSubmit={enviar} className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta="Nombre" name="nombre" autoComplete="given-name" maxLength={80} required />
          <Campo etiqueta="Apellido" name="apellido" autoComplete="family-name" maxLength={80} required />
          <CamposPersonales campos={[...CAMPOS_IDENTIDAD, ...CAMPOS_CONTACTO]} />
        </div>
        <Campo etiqueta="Correo" name="email" type="email" autoComplete="username" required />
        <CampoClave etiqueta="Contraseña" ayuda="Mínimo 8 caracteres." name="clave" autoComplete="new-password" minLength={8} required />
        <CampoClave etiqueta="Repetí la contraseña" name="repetida" autoComplete="new-password" required />
        <p>La administración revisa cada registro. Al aprobarlo recibís tu número de afiliado y tu categoría.</p>
        {error && <Aviso>{error}</Aviso>}
        <Boton type="submit" ocupado={ocupado}>{ocupado ? "Creando la cuenta" : "Crear mi cuenta"}</Boton>
        <p>¿Ya tenés cuenta? <Link to="/ingresar" className="enlace font-semibold">Ingresá</Link></p>
      </form>}
  </Hoja>;
}

export function Recuperar() {
  const [enviado, setEnviado] = useState(false), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email")).trim();
    setOcupado(true); setError("");
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${urlApp}?retorno=clave` });
    setOcupado(false);
    if (error) setError(error.status === 429 ? "Pediste varios correos seguidos. Esperá unos minutos." : "No pudimos enviar el correo. Intentá de nuevo.");
    else setEnviado(true);
  }
  return <Hoja titulo="Recuperar contraseña">
    {enviado
      ? <div className="grid gap-5"><Aviso tipo="info">Si ese correo tiene una cuenta, ya le enviamos un enlace. Abrilo en este mismo dispositivo y navegador.</Aviso><Link to="/ingresar" className="enlace">Volver a ingresar</Link></div>
      : <form onSubmit={enviar} className="grid gap-5">
        <Campo etiqueta="Correo" name="email" type="email" autoComplete="username" required />
        {error && <Aviso>{error}</Aviso>}
        <Boton type="submit" ocupado={ocupado}>Enviar enlace</Boton>
        <Link to="/ingresar" className="enlace">Volver a ingresar</Link>
      </form>}
  </Hoja>;
}

export function NuevaClave() {
  const { sesion, lista } = useSesion(), ir = useNavigate();
  const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true); setError("");
    const { error } = await supabase.auth.updateUser({ password: String(new FormData(e.currentTarget).get("clave")) });
    setOcupado(false);
    if (!error) return ir("/", { replace: true });
    setError(error.code === "same_password" ? "Elegí una contraseña distinta de la anterior." : "No pudimos guardarla. Probá con una más larga.");
  }
  return <Hoja titulo="Nueva contraseña">
    {lista && !sesion
      ? <div className="grid gap-5"><Aviso>El enlace venció o se abrió en otro navegador. Pedí uno nuevo desde acá.</Aviso><Link to="/recuperar" className="enlace">Pedir otro enlace</Link></div>
      : <form onSubmit={enviar} className="grid gap-5">
        <CampoClave etiqueta="Contraseña nueva" ayuda="Mínimo 8 caracteres." name="clave" autoComplete="new-password" minLength={8} required />
        {error && <Aviso>{error}</Aviso>}
        <Boton type="submit" ocupado={ocupado}>Guardar contraseña</Boton>
      </form>}
  </Hoja>;
}
