# Jornada

Jornada controla ingresos, gastos, jornadas, metas y costos de vehículo en pesos colombianos. Los datos se guardan en Supabase y se consultan con la sesión de cada cuenta. Las fechas y los periodos de análisis usan la hora de Colombia.

## Ejecutar en local

Necesitas Node.js 22 o superior y pnpm. Desde la carpeta del proyecto, instala las dependencias e inicia Vite.

```sh
pnpm install
pnpm dev
```

Si las dependencias ya están instaladas, también puedes iniciar el servidor con `npm run dev`. Abre [Jornada en localhost](http://localhost:8443/) o usa la vista previa de Figma Make si estás trabajando allí. Con `PORT` puedes cambiar el puerto de desarrollo.

La primera vez verás **Configura Jornada** hasta que completes las variables de Supabase. Después de guardar `.env.local`, reinicia Vite para habilitar el acceso.

## Conectar Supabase

1. Crea o selecciona un proyecto de Supabase. En su editor SQL, ejecuta [la migración del esquema](supabase/migrations/202612100001_jornada.sql) y luego [la migración de la semilla](supabase/migrations/202612100002_demo.sql). Si el proyecto ya está enlazado a la CLI de Supabase, puedes aplicar ambas con `supabase db push`.
2. Copia [`.env.example`](.env.example) a `.env.local`. Completa `VITE_SUPABASE_URL` con la URL del proyecto y `VITE_SUPABASE_PUBLISHABLE_KEY` con su clave publicable. La clave pública `anon` de los proyectos que usan claves heredadas también funciona.
3. Activa el proveedor de correo de Supabase Auth y el registro de usuarios. Configura la longitud mínima de la contraseña en ocho caracteres. En **URL Configuration**, establece la URL base real de la app como **Site URL**. Permite esa URL y su variante `?auth=recuperacion` en **Redirect URLs**. Para desarrollo en el puerto habitual serían `http://localhost:8443/` y `http://localhost:8443/?auth=recuperacion`. Si usas la vista previa de Figma Make, registra la URL de esa vista previa como destino. [Configuración de redirecciones de Supabase](https://supabase.com/docs/guides/auth/redirect-urls)
4. Configura SMTP en Supabase Auth para entregar mensajes de confirmación y recuperación a usuarios externos. El remitente predeterminado de Supabase permite probar el correo con direcciones del equipo del proyecto. [Guía de SMTP de Supabase](https://supabase.com/docs/guides/auth/auth-smtp)
5. Reinicia Vite para cargar las variables. Si publicas la aplicación, ejecuta `pnpm build` con las variables públicas definidas en ese entorno.

## Sembrar y probar la cuenta demo

1. Mantén `VITE_DEMO_EMAIL=demo@jornada.app` y define `VITE_DEMO_PASSWORD` con `Demo12345!` en `.env.local`.
2. Define `SUPABASE_ADMIN_KEY` con una clave secreta de Supabase o una clave heredada `service_role`. Esa variable solo se usa en el script administrativo. El navegador recibe la clave publicable y las credenciales de la demo, que son compartidas. [Creación administrativa de usuarios en Supabase](https://supabase.com/docs/reference/javascript/auth-admin-createuser)
3. Ejecuta `pnpm seed:demo`. El script crea y confirma **Usuario Demo** en Supabase Auth. Al volver a ejecutarlo, restaura las credenciales y el conjunto de ejemplo de esa cuenta en una transacción para los datos de aplicación. Los cambios hechos dentro de la cuenta demo se reemplazan al restaurarla.
4. Abre Jornada y elige **Entrar con cuenta demo**. También puedes escribir el correo y la contraseña en **Iniciar sesión**.
5. Revisa la jornada activa, cambia entre **Día**, **Semana** y **Mes**, edita un movimiento y comprueba el cambio en **Análisis**. Finaliza la jornada con un kilometraje igual o mayor al último registrado para ver su resumen. La semilla se puede ejecutar nuevamente para volver al ejemplo original.

La semilla incluye los diez movimientos del prototipo y 46 movimientos históricos adicionales, 25 jornadas (una activa), tres metas, 18 opciones de catálogo, una Yamaha FZ y un cambio de aceite programado. Los ejemplos abarcan desde hoy hasta hace 31 días. Los totales, porcentajes, comparaciones y gráficos salen de esos movimientos y jornadas.

## Probar una cuenta nueva y recuperar contraseña

1. Desde **Perfil**, elige **Cerrar sesión**. En la pantalla de acceso pulsa **Crear cuenta**.
2. Escribe tu nombre, un correo propio y una contraseña de ocho caracteres o más. Si la confirmación por correo está habilitada, abre el enlace que envía Supabase.
3. En **Inicio**, verifica que no haya movimientos, jornadas, vehículo, metas ni catálogos. Usa **Registrar primer ingreso** y escribe una plataforma. Recarga la página para comprobar que la sesión y el ingreso siguen disponibles.
4. Ve a **Movimientos**, abre el registro, modifica el valor y guarda. Vuelve a abrirlo, pulsa **Borrar** y confirma. Puedes iniciar sesión en la demo para comprobar que sus registros son independientes.
5. Cierra sesión y pulsa **Olvidé mi contraseña**. Envía la solicitud, abre el enlace del correo, escribe una contraseña nueva y vuelve a iniciar sesión con ella.

## Datos y permisos

- `profiles` guarda nombre, ocupación, teléfono, ciudad y preferencias. Supabase crea este registro al crear la cuenta.
- `catalog_items` guarda plataformas, tipos de ingreso y categorías personalizadas de gasto.
- `vehicles` guarda los datos del vehículo, su placa y kilometraje de referencia.
- `goals` guarda las metas de ganancia diaria, semanal y mensual.
- `shifts` guarda el inicio, cierre y kilometraje de la jornada. Se permite una jornada activa por cuenta.
- `movements` guarda ingresos y gastos con fecha, importe, nota y referencias opcionales al catálogo, la jornada o el vehículo.
- `maintenance` guarda mantenimientos programados, kilometraje y estado de realización.

Las siete tablas tienen clave primaria, `user_id`, `created_at`, `updated_at` y políticas RLS para lectura, creación, edición y borrado. Las relaciones entre tablas también verifican el propietario. El historial conserva los importes al retirar una opción, un vehículo o una jornada.

`pnpm typecheck` verifica TypeScript y `pnpm build` genera la compilación de Vite.
