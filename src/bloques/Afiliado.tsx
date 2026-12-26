import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { AFILIACION, fechaCorta, fechaLarga, mayuscula, numeroSocio, periodo } from "../comun/formato.ts";
import { Bandera } from "../componentes/Bandera.tsx";
import { detalleCuota } from "../componentes/Cuotas.tsx";
import { FotoEditable } from "../componentes/Foto.tsx";
import { BANDERA } from "./distribucion.ts";
import { useDatos } from "../datos/Datos.tsx";
import { cambiarFoto } from "../servicios/afiliacion.ts";

export function Portada() {
  const { afiliado: a, cuotas, personales: p, recargar } = useDatos();
  const debe = cuotas.some((c) => c.estado === "vencida");
  // La palabra más larga manda: con eso el nombre crece hasta llenar su lugar sin cortarse.
  const largo = Math.max(...`${a.nombre} ${a.apellido}`.split(/\s+/).map((t) => t.length));
  return <div className="portada">
    {BANDERA.inicio && <Bandera escudo={0.86} className="h-60 sm:h-96" />}
    <div className="portada-datos">
      <p className="portada-nombre" style={{ "--largo": largo } as CSSProperties}><span>{a.nombre} {a.apellido}</span></p>
      <div className="portada-foto"><FotoEditable a={a} className="w-28 sm:w-44 lg:w-52" guardar={async (foto) => { await cambiarFoto(foto); await recargar(); }} /></div>
      <p className="portada-numero"><span className="block">Afiliado</span><span className="titulo block text-7xl tabular-nums lg:text-9xl">{numeroSocio(a.numero_afiliado)}</span>
        <Link to="/cuotas" className={`situacion ${debe ? "situacion-debe" : ""}`}>{debe ? "Cuotas impagas" : "Al día"}</Link></p>
      <div className="portada-botones">
        <Link to="/perfil" className="boton boton-linea">{p?.dni && p.fecha_nacimiento && p.telefono && p.domicilio ? "Mi perfil" : "Completar mi perfil"}</Link>
        <Link to="/carnet" className="boton boton-lleno">Mi carnet</Link>
      </div>
    </div>
  </div>;
}

export function MiCategoria() {
  const { afiliado: a } = useDatos();
  return <>
    <h2 className="titulo text-4xl text-acento">{a.categorias.nombre}</h2>
    {a.categorias.descripcion && <p>{a.categorias.descripcion}</p>}
    {a.categorias.beneficios.length > 0 && <ul className="grid gap-2">{a.categorias.beneficios.map((b) => <li key={b} className="beneficio">{b}</li>)}</ul>}
    {a.proxima && <p>Desde el {fechaLarga(a.categoria_proxima_desde!)} pasás a <strong>{a.proxima.nombre}</strong>.</p>}
    <Link to="/categoria" className="boton boton-lleno">Ver categorías o cambiar</Link>
  </>;
}

export function MiAfiliacion() {
  const { afiliado: a, cuotas } = useDatos();
  const vencidas = cuotas.filter((c) => c.estado === "vencida").length;
  const proxima = cuotas.find((c) => !["pagada", "anulada"].includes(c.estado));
  const ultima = cuotas.findLast((c) => c.estado === "pagada");
  return <>
    <dl className="ficha">
      <div><dt>Estado</dt><dd>{AFILIACION[a.estado]}</dd></div>
      <div><dt>Desde</dt><dd>{fechaCorta(a.fecha_alta)}</dd></div>
      <div><dt>Última cuota pagada</dt><dd>{ultima ? mayuscula(periodo(ultima.periodo_mes, ultima.periodo_anio)) : "Ninguna todavía"}</dd></div>
      <div><dt>{vencidas > 1 ? "Cuotas" : "Próxima cuota"}</dt>
        <dd>{vencidas > 1 ? `${vencidas} vencidas` : proxima ? mayuscula(periodo(proxima.periodo_mes, proxima.periodo_anio)) : "Estás al día"}</dd>
        {proxima && vencidas <= 1 && <dd className="chica">{detalleCuota(proxima)}</dd>}</div>
    </dl>
    <Link to="/cuotas" className="boton boton-lleno">Ver mis cuotas</Link>
  </>;
}
