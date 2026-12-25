import { useState } from "react";
import { Selector } from "../../componentes/Basicos.tsx";
import { ListaCambios } from "../../componentes/ListaCambios.tsx";
import { Pestanas } from "./Pestanas.tsx";

export function Cambios() {
  const [origen, setOrigen] = useState("");
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    <div className="mb-6 max-w-sm"><Selector etiqueta="Mostrar" value={origen} onChange={(e) => setOrigen(e.target.value)}>
      <option value="">Todos los cambios</option><option value="afiliado">Los que hicieron los afiliados</option>
      <option value="administracion">Los que hizo la administración</option><option value="sistema">Los automáticos</option></Selector></div>
    <ListaCambios origen={origen || undefined} />
  </div>;
}
