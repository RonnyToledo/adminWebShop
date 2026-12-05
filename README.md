# RouAdmin

**RouAdmin** es el sistema administrativo de RouMenu. Permite a propietarios y miembros autorizados gestionar la operación de sus negocios desde una interfaz web centralizada.

Forma parte del ecosistema **RouDev**:

- Catálogo público: [roumenu.vercel.app](https://roumenu.vercel.app)
- Panel administrativo: [rouadmin.vercel.app](https://rouadmin.vercel.app)

## Funcionalidades principales

- Gestión de productos, categorías e imágenes.
- Administración de pedidos y operaciones de venta.
- Configuración del negocio y su catálogo.
- Gestión de inventario y existencias, según el plan y la configuración de la tienda.
- Administración de miembros y permisos de acceso.
- Herramientas de análisis y utilidades para la operación.
- Integración con servicios de Supabase y Cloudinary.
- Experiencias de mapas y visualización de ubicaciones.
- Funcionalidades asistidas por inteligencia artificial.

## Stack tecnológico

- Next.js 16 — App Router
- React 19
- JavaScript / TypeScript
- Tailwind CSS
- Material UI, Radix UI y componentes reutilizables
- Supabase — autenticación, base de datos y servicios
- Cloudinary — gestión de recursos multimedia
- MapLibre GL y React Map GL — mapas
- Recharts — visualización de datos
- Framer Motion — animaciones

## Requisitos

- Node.js compatible con Next.js 16.
- npm.
- Proyecto de Supabase configurado.
- Credenciales de los servicios externos que se utilicen en el entorno.

## Configuración local

1. Clona el repositorio:

   ```bash
   git clone https://github.com/RonnyToledo/adminWebShop.git
   cd adminWebShop
   ```

2. Instala las dependencias:

   ```bash
   npm install
   ```

3. Crea un archivo `.env.local` en la raíz:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_ANON_KEY=
   ```

   Completa los valores desde la configuración de tu proyecto Supabase. Otras integraciones pueden requerir variables adicionales; consulta los módulos correspondientes antes de habilitarlas.

4. Inicia el entorno de desarrollo:

   ```bash
   npm run dev
   ```

   El script configurado inicia Next.js con Webpack en el puerto **4001**: [http://localhost:4001](http://localhost:4001).

## Scripts disponibles

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Desarrollo en el puerto 4001 |
| `npm run build` | Compila la aplicación para producción |
| `npm run start` | Inicia el servidor de producción |
| `npm run lint` | Ejecuta ESLint |

Los scripts `predev` y `prebuild` preparan el worker de MapLibre antes de iniciar o compilar la aplicación.

## Seguridad

- No publiques archivos `.env` ni credenciales privadas.
- No incluyas claves `service_role` de Supabase en el navegador.
- Configura las políticas RLS de Supabase para controlar el acceso a los datos.
- Mantén las credenciales de producción en las variables de entorno del proveedor de despliegue.

## Ecosistema

RouAdmin trabaja junto con RouMenu: el panel administra la información que se presenta en los catálogos públicos de cada negocio.

## Correos con Resend

Las invitaciones de equipo, las decisiones de superadministración y las campañas usan Resend. Solo se requiere `RESEND_API_KEY`: RouAdmin usa `RouMenu <onboarding@resend.dev>` en todos los entornos y no necesita `RESEND_FROM_EMAIL`. El remitente compartido de Resend puede limitar los destinatarios permitidos en la cuenta; los rechazos del proveedor se muestran en la aplicación.

La sección **Marketing y descuentos → Correo a clientes** permite enviar ofertas a suscriptores que aceptaron recibirlas y confirmaron su dirección. El segmento de compradores solo incluye cuentas con un pedido `compra` no cancelado cuya dirección también esté confirmada para marketing; los pedidos de invitados sin cuenta quedan fuera. Las direcciones de la lista global de supresión siempre se excluyen. La aceptación de Resend confirma que la API aceptó el mensaje, no que haya llegado a la bandeja del destinatario.

RouAI puede mejorar el asunto y el mensaje a partir de instrucciones del propietario. No recibe la lista de clientes ni envía el borrador automáticamente. El botón de prueba usa el simulador de Resend en local y el correo de la cuenta autenticada en producción. Las campañas a clientes quedan bloqueadas con el remitente sandbox. Antes de usar campañas, aplica en Supabase `scripts/migrations/20261201_store_marketing_subscribers.sql`. El API valida tienda, plan, rol y marketing activo; cada campaña incluye una opción de baja.

Configura en ambos despliegues el mismo `MARKETING_UNSUBSCRIBE_SECRET` y el `NEXT_PUBLIC_SITE_URL` público de RouMenu. RouAdmin necesita `SUPABASE_SERVICE_ROLE_KEY` para resolver direcciones de compradores tras autorizar el acceso; RouMenu lo necesita para gestionar suscripciones. No añadas claves a `NEXT_PUBLIC_*` ni a archivos versionados.
Para la asistencia de RouAI configura `GEMINI_API_KEY` en el servidor. Las campañas requieren `RESEND_API_KEY` y el secreto de baja; Resend puede rechazar destinatarios que no estén permitidos con el remitente compartido.

## Autor

**Ronny Toledo Ramos** · [GitHub](https://github.com/RonnyToledo) · [RouDev](https://roudev.vercel.app)
