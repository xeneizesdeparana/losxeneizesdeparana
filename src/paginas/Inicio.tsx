import { Link } from "react-router-dom";
import { Bandera } from "../componentes/Bandera.tsx";
import { detalleCuota } from "../componentes/Cuotas.tsx";
import { FotoEditable } from "../componentes/Foto.tsx";
import { cambiarFoto } from "../servicios/afiliacion.ts";
import { fechaCorta, fechaLarga, mayuscula, numeroSocio, periodo } from "../comun/formato.ts";
import { useDatos } from "../datos/Datos.tsx";

export const AFILIACION = { activo: "Activa", suspendido: "Suspendida", baja: "Dada de baja" };

export function Inicio() {
  const { afiliado: a, cuotas, recargar } = useDatos();
  const vencidas = cuotas.filter((c) => c.estado === "vencida").length;
  const proxima = cuotas.find((c) => !["pagada", "anulada"].includes(c.estado));
  const ultima = cuotas.findLast((c) => c.estado === "pagada");

  return <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
    <section className="portada">
      <Bandera escudo={0.86} className="h-44 sm:h-64" />
      <div className="dorsal">
        <FotoEditable a={a} className="w-24 sm:w-36" guardar={async (foto) => { await cambiarFoto(foto); await recargar(); }} />
        <p className="text-right"><span className="block">Afiliado</span><span className="titulo block text-6xl tabular-nums sm:text-8xl">{numeroSocio(a.numero_afiliado)}</span></p>
      </div>
      <h1 className="titulo pt-7 text-[clamp(1.75rem,8.4vw,2.25rem)] wrap-anywhere sm:text-6xl">{a.nombre} {a.apellido}</h1>
    </section>

    <div className="grid gap-12 lg:grid-cols-2">
      <section aria-labelledby="t-cat">
        <h2 id="t-cat" className="titulo text-2xl">{a.categorias.nombre}</h2>
        <p className="mt-2">{a.categorias.descripcion}</p>
        {a.categorias.beneficios.length > 0 && <ul className="mt-4 grid gap-2">{a.categorias.beneficios.map((b) => <li key={b} className="beneficio">{b}</li>)}</ul>}
        {a.proxima && <p className="mt-4">Desde el {fechaLarga(a.categoria_proxima_desde!)} pasás a <strong>{a.proxima.nombre}</strong>.</p>}
        <Link to="/categoria" className="enlace mt-3 inline-block font-semibold">Ver categorías o cambiar</Link>
      </section>
      <section aria-labelledby="t-ficha">
        <h2 id="t-ficha" className="titulo text-2xl">Tu afiliación</h2>
        <dl className="ficha mt-4">
          <div><dt>Estado</dt><dd>{AFILIACION[a.estado]}</dd></div>
          <div><dt>Desde</dt><dd>{fechaCorta(a.fecha_alta)}</dd></div>
          <div><dt>Última cuota pagada</dt><dd>{ultima ? mayuscula(periodo(ultima.periodo_mes, ultima.periodo_anio)) : "Ninguna todavía"}</dd></div>
          <div><dt>{vencidas > 1 ? "Cuotas" : "Próxima cuota"}</dt>
            <dd>{vencidas > 1 ? `${vencidas} vencidas` : proxima ? mayuscula(periodo(proxima.periodo_mes, proxima.periodo_anio)) : "Estás al día"}</dd>
            {proxima && vencidas <= 1 && <dd className="chica">{detalleCuota(proxima)}</dd>}</div>
        </dl>
        <Link to="/cuotas" className="enlace mt-3 inline-block font-semibold">Ver mis cuotas</Link>
      </section>
    </div>
  </div>;
}
