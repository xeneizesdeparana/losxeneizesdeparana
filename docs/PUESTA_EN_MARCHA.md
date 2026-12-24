# Puesta en marcha (pruebas)

Para producción se repite todo con **otro** proyecto de Supabase, otras credenciales y otro sitio. Nunca se mezclan.

Reemplazá `REFERENCIA` por la del proyecto (Project Settings > General) y `USUARIO`/`REPOSITORIO` por los de GitHub.

## 1. Supabase

El proyecto de pruebas `xeneizesdeparana` ya tiene las tablas, las categorías ficticias y las siete funciones. Para otro proyecto: `supabase link`, `supabase db push --remote` y `supabase functions deploy --remote --use-api`.

1. En Authentication dejá activado **Allow new users to sign up** y **Confirm email**.
2. En Authentication > URL Configuration poné `https://USUARIO.github.io/REPOSITORIO/` como Site URL, y agregá en Redirect URLs `https://USUARIO.github.io/REPOSITORIO/**` y `http://localhost:5173/**`.
3. **Antes de abrir el registro a la peña, configurá un SMTP propio** (Authentication > Emails). El correo incluido en Supabase solo escribe a miembros del equipo del proyecto y con un límite muy bajo: a los demás no les llegaría la confirmación.

## 2. Primera persona que administra

1. Abrí la app, tocá **Registrate** y confirmá el correo.
2. En el editor SQL, con ese correo:

   ```sql
   select hacer_administrador('correo@ejemplo.com');
   ```

3. Volvé a entrar: aparece **Administrar**. En Solicitudes aprobás a cada persona, elegís su categoría y la fecha de alta. El número de afiliado lo asigna la base, correlativo desde 1.

El resto se maneja desde el panel: categorías e importes, vencimientos, reglas, número de cada afiliado y quiénes más administran.

## 3. Mercado Pago: pago manual

1. En [Tus integraciones](https://www.mercadopago.com.ar/developers/panel/app), abrí tu aplicación y ubicá el Access Token **de prueba**.
2. En Webhooks, **modo de prueba**, cargá `https://REFERENCIA.supabase.co/functions/v1/mp-webhook?app=checkout`, marcá **Order (Mercado Pago)** y guardá. Ahí aparece la clave secreta.

## 4. Mercado Pago: suscripciones

1. En la aplicación, creá dos **cuentas de prueba** de Argentina: vendedora y compradora.
2. En una ventana de incógnito ingresá con la **vendedora**, creá una aplicación de Suscripciones y ubicá su Access Token **de producción**. Es de una cuenta de prueba: no mueve dinero real.
3. En sus Webhooks, **modo productivo**, cargá `https://REFERENCIA.supabase.co/functions/v1/mp-webhook?app=suscripciones`, marcá Planes y suscripciones y Pagos, y guardá. Ahí aparece la clave secreta.

## 5. Secretos y funciones

1. En Supabase, Edge Functions > Secrets, cargá estos valores. No los pegues en chats, archivos ni GitHub.

   | Nombre | Valor |
   |---|---|
   | `MP_CHECKOUT_ACCESS_TOKEN` | Access Token del paso 3 |
   | `MP_CHECKOUT_WEBHOOK_SECRET` | Clave secreta del webhook del paso 3 |
   | `MP_SUSCRIPCIONES_ACCESS_TOKEN` | Access Token del paso 4 |
   | `MP_SUSCRIPCIONES_WEBHOOK_SECRET` | Clave secreta del webhook del paso 4 |
   | `APP_URL` | `https://USUARIO.github.io/REPOSITORIO/`, con la barra final |
   | `ORIGENES_EXTRA` | `http://localhost:5173` (solo en pruebas) |
   | `CRON_SECRET` | Un texto largo al azar, inventado por vos |

2. Publicá las funciones:

   ```powershell
   npx supabase functions deploy
   ```

3. Abrí `supabase/programacion.sql`, copialo al editor SQL, reemplazá ahí los dos valores y ejecutalo. No guardes esa versión en el repositorio.

## 6. GitHub Pages

1. Creá el repositorio y subí esta carpeta a la rama `main`. Con un plan gratuito, Pages necesita que el repositorio sea público.
2. Settings > Pages > Source: **GitHub Actions**.
3. La dirección y la clave pública de Supabase ya están en `.github/workflows/publicar.yml`. Para usar otro proyecto, cargá variables con el mismo nombre en Settings > Secrets and variables > Actions > **Variables**.
4. En Actions, ejecutá "Publicar en GitHub Pages".

## 7. Instalar en el celular

Android: Chrome > menú > Instalar app. iPhone: Safari > Compartir > Agregar a inicio.

Después seguí con la [prueba de aceptación](ACEPTACION.md).
