import { expect, it } from "vitest";
import { crearEntorno } from "./apoyo.ts";

// Supabase carga safeupdate en las conexiones de la API y PGlite no lo tiene: un update
// o un delete sin where pasa las demás pruebas y falla recién en el sitio publicado.
it("ninguna función modifica una tabla sin where", async () => {
  const e = await crearEntorno();
  const filas = await e.filas(`select p.proname as funcion, m[1] as sentencia
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    cross join lateral regexp_matches(p.prosrc, '((?:update\\s+(?:only\\s+)?[a-z_.]+(?:\\s+(?:as\\s+)?\\w+)?\\s+set\\M|delete\\s+from\\s)[^;]*;)', 'gi') m
    where n.nspname = 'public' and m[1] !~* '\\mwhere\\M' and m[1] !~* 'do update'`);
  expect(filas).toEqual([]);
});
