import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/bruno-ace/latin.css";
import "./estilos.css";
import { configurada } from "./comun/config.ts";
import { SECCIONES } from "./bloques/distribucion.ts";
import { PaginaNoticia } from "./bloques/Noticias.tsx";
import { Seccion } from "./bloques/Seccion.tsx";
import { Marco } from "./componentes/Marco.tsx";
import { Con, ConDatos, SoloAdministradores, SoloAfiliados, SoloMiembros } from "./datos/Datos.tsx";
import { Ingresar, NuevaClave, Recuperar, Registro } from "./paginas/Acceso.tsx";
import { PanelBeneficios } from "./paginas/admin/Beneficios.tsx";
import { Cambios } from "./paginas/admin/Cambios.tsx";
import { Categorias } from "./paginas/admin/Categorias.tsx";
import { DetalleAfiliado } from "./paginas/admin/DetalleAfiliado.tsx";
import { PanelMercadoPago } from "./paginas/admin/MercadoPago.tsx";
import { PanelMantenimiento } from "./paginas/admin/Mantenimiento.tsx";
import { PanelPermisos } from "./paginas/admin/Permisos.tsx";
import { PanelReglas } from "./paginas/admin/PanelReglas.tsx";
import { PanelDonaciones } from "./paginas/admin/Donaciones.tsx";
import { PanelNoticias } from "./paginas/admin/Noticias.tsx";
import { PanelRedes } from "./paginas/admin/Redes.tsx";
import { PanelSorteos } from "./paginas/admin/Sorteos.tsx";
import { SeguimientoCuotas } from "./paginas/admin/SeguimientoCuotas.tsx";
import { Solicitudes } from "./paginas/admin/Solicitudes.tsx";
import { ResultadoDebito, ResultadoDonacion, ResultadoPago } from "./paginas/Resultado.tsx";
import { Puerta } from "./mantenimiento/Puerta.tsx";
import { ProveedorSesion, SoloConSesion } from "./sesion/Sesion.tsx";

// GitHub Pages solo sirve la raíz, así que Mercado Pago y los correos vuelven a
// "?retorno=…" y acá se traduce a una ruta interna. Todo lo demás que agregue
// Mercado Pago a la dirección se descarta sin leerlo.
const q = new URLSearchParams(location.search);
const destino = { pago: `/resultado/${encodeURIComponent(q.get("id") ?? "")}`, donacion: `/donacion/${encodeURIComponent(q.get("id") ?? "")}`, suscripcion: "/debito", clave: "/nueva-clave", registro: "/", mercadopago: `/admin/mercado-pago?r=${encodeURIComponent(q.get("r") ?? "")}` }[q.get("retorno") ?? ""];
if (destino) {
  const codigo = ["clave", "registro"].includes(q.get("retorno")!) ? q.get("code") : null; // lo canjea supabase-js
  history.replaceState(null, "", `${location.pathname}${codigo ? `?code=${encodeURIComponent(codigo)}` : ""}#${destino}`);
}

const rutas = (para: "afiliados" | "miembros") => SECCIONES.filter((s) => s.para === para).map((s) => <Route key={s.ruta} path={s.ruta} element={<Seccion s={s} />} />);

createRoot(document.getElementById("raiz")!).render(<StrictMode>
  {!configurada ? <main className="mx-auto max-w-md p-8"><h1 className="titulo text-3xl">Falta la configuración</h1>
    <p className="mt-3">Definí VITE_SUPABASE_URL y VITE_SUPABASE_CLAVE_PUBLICA. Los pasos están en docs/PUESTA_EN_MARCHA.md.</p></main>
    : <ProveedorSesion><HashRouter><Puerta><Routes>
      <Route path="/ingresar" element={<Ingresar />} />
      <Route path="/registro" element={<Registro />} />
      <Route path="/recuperar" element={<Recuperar />} />
      <Route path="/nueva-clave" element={<NuevaClave />} />
      <Route element={<SoloConSesion />}><Route element={<ConDatos />}><Route element={<Marco />}>
        <Route element={<SoloAfiliados />}>
          {rutas("afiliados")}
          <Route path="/resultado/:id" element={<ResultadoPago />} />
          <Route path="/donacion/:id" element={<ResultadoDonacion />} />
          <Route path="/debito" element={<ResultadoDebito />} />
        </Route>
        <Route element={<SoloMiembros />}>
          {rutas("miembros")}
        </Route>
        <Route path="/social/:id" element={<PaginaNoticia />} />
        <Route path="/admin" element={<SoloAdministradores />}>
          <Route index element={<SeguimientoCuotas />} />
          <Route path="solicitudes" element={<Con permiso={["solicitudes"]}><Solicitudes /></Con>} />
          <Route path="categorias" element={<Con permiso={["categorias", "importes"]}><Categorias /></Con>} />
          <Route path="sorteos" element={<Con permiso={["sorteos"]}><PanelSorteos /></Con>} />
          <Route path="social" element={<Con permiso={["noticias"]}><PanelNoticias /></Con>} />
          <Route path="redes" element={<Con permiso={["noticias"]}><PanelRedes /></Con>} />
          <Route path="beneficios" element={<Con permiso={["beneficios"]}><PanelBeneficios /></Con>} />
          <Route path="donaciones" element={<Con permiso={["pagos"]}><PanelDonaciones /></Con>} />
          <Route path="mercado-pago" element={<Con permiso={["mercado_pago"]}><PanelMercadoPago /></Con>} />
          <Route path="reglas" element={<Con permiso={["reglas"]}><PanelReglas /></Con>} />
          <Route path="cambios" element={<Con permiso={["cambios"]}><Cambios /></Con>} />
          <Route path="permisos" element={<Con><PanelPermisos /></Con>} />
          <Route path="mantenimiento" element={<Con><PanelMantenimiento /></Con>} />
          <Route path="afiliados/:id" element={<DetalleAfiliado />} />
        </Route>
      </Route></Route></Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></Puerta></HashRouter></ProveedorSesion>}
</StrictMode>);
