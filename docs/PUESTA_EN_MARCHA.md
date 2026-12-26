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

## 3. Mercado Pago: registrar la app

Lo hace una sola vez quien desarrolla o administra la app, con su propia cuenta. **Esa cuenta no cobra nada**: solo identifica a la app ante Mercado Pago.

1. En [Tus integraciones](https://www.mercadopago.com.ar/developers/panel/app), abrí la aplicación (o creá una).
2. En sus datos, en **URLs de redireccionamiento**, cargá exactamente `https://REFERENCIA.supabase.co/functions/v1/conexion-mp-retorno`. Dejá PKCE desactivado.
3. En Webhooks, **modo productivo**, cargá `https://REFERENCIA.supabase.co/functions/v1/mp-webhook` y marcá Order (Mercado Pago), Pagos, Planes y suscripciones y Vinculación de aplicaciones. Ahí aparece la clave secreta.
4. En las credenciales de producción, ubicá el **Client ID** y el **Client Secret**.

## 4. Mercado Pago: conectar la cuenta que cobra

1. En Administrar, Permisos, habilitá el bloque **Mercado Pago** a quien lleva el dinero.
2. Esa persona entra en Administrar, Mercado Pago, toca **Conectar** y autoriza en la página de Mercado Pago. Nadie le pasa su correo ni su contraseña a nadie.

### Modo de prueba

Una cuenta de prueba conectada desde el panel **no puede cobrar**: Mercado Pago no acepta mezclarla con la aplicación de una cuenta real. Para probar sin dinero real, cargá estos dos secretos. Mientras `PRUEBA_TOKEN` exista, toda la app cobra de prueba y el panel lo avisa.

| Nombre | Valor |
|---|---|
| `PRUEBA_TOKEN` | Access Token de las credenciales de **prueba** de la aplicación |
| `PRUEBA_WEBHOOK` | Clave secreta de Webhooks, pestaña **modo de prueba**, con la misma URL y los mismos eventos |

Pagá con la sesión iniciada en la cuenta **compradora** de prueba. Antes de cobrar de verdad, borrá los dos secretos y deshacé los pagos de prueba.

## 5. Secretos y funciones

1. En Supabase, Edge Functions > Secrets, cargá estos valores. No los pegues en chats, archivos ni GitHub.

   | Nombre | Valor |
   |---|---|
   | `MP_CLIENT_ID` | Client ID del paso 3 |
   | `MP_CLIENT_SECRET` | Client Secret del paso 3 |
   | `MP_WEBHOOK_SECRET` | Clave secreta del webhook del paso 3 |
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
