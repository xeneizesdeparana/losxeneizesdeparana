import { conexion, mpConfigurado, servirUsuario } from "../_shared/entorno.ts";
import { conexionMp } from "./manejador.ts";

servirUsuario((ctx, cuerpo) => conexionMp(ctx, conexion(), mpConfigurado(), cuerpo));
