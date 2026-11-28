import React from "react";

export const metadata = {
  title: "Política de Privacidad | RouAdmin",
  description:
    "Cómo RouAdmin recopila, usa y protege la información de los negocios que usan la plataforma.",
};

export default function PrivacyPolicy() {
  return (
    <main className="container mx-auto min-h-screen max-w-3xl space-y-6 p-6 sm:p-10 text-sm sm:text-base text-muted-foreground">
      <h1 className="text-2xl font-semibold text-foreground">
        Política de Privacidad
      </h1>
      <p>Última actualización: Noviembre de 2026</p>

      <p>
        Esta Política de Privacidad describe cómo recopilamos, usamos,
        compartimos y protegemos la información de los negocios y personas que
        administran su tienda en RouAdmin.
      </p>

      <h2 className="text-lg font-semibold text-foreground">
        1. Información que recopilamos
      </h2>
      <ul className="list-disc space-y-1 pl-6">
        <li>
          <strong>Cuenta y perfil:</strong> nombre, correo electrónico, imagen
          de perfil y credenciales de acceso (gestionados mediante Supabase Auth).
        </li>
        <li>
          <strong>Negocio:</strong> nombre, logo, banner, historia, ubicaciones,
          horarios, moneda, zonas de envío, métodos de pago, productos,
          categorías, blog y configuración del tema.
        </li>
        <li>
          <strong>Actividad:</strong> pedidos, carrito, ventas, códigos de
          descuento, clientes fieles y granos, registros de administración y
          notificaciones internas.
        </li>
        <li>
          <strong>Notificaciones:</strong> suscripción push (clave pública VAPID)
          cuando activas las notificaciones del navegador.
        </li>
        <li>
          <strong>Asistente IA (RouAI):</strong> las consultas y respuestas se
          procesan con Google Gemini; las conversaciones se guardan asociadas
          a tu cuenta y a tu negocio cuando inicias sesión, y puedes eliminarlas.
        </li>
        <li>
          <strong>Datos analíticos:</strong> métricas de la tienda mediante
          Google Analytics (tráfico y agregados), usadas para mostrar los
          paneles de Ventas y Analíticas.
        </li>
        <li>
          <strong>Imágenes:</strong> los archivos que subes se alojan en
          Cloudinary (CDN).
        </li>
      </ul>

      <h2 className="text-lg font-semibold text-foreground">
        2. Cómo usamos la información
      </h2>
      <ul className="list-disc space-y-1 pl-6">
        <li>Registrar y autenticar tu cuenta y tu membresía en el negocio.</li>
        <li>Mostrar, crear y mantener tu catálogo, pedidos y configuración.</li>
        <li>Enviar notificaciones relacionadas con tu negocio (solo si las activas).</li>
        <li>Generar métricas agregadas bajo demanda (Ventas/Analíticas).</li>
        <li>Responder consultas en RouAI y, si el plan lo permite, preparar cambios previamente confirmados por ti.</li>
        <li>Seguridad: prevenir accesos indebidos, aplicar roles y permisos, y cumplir obligaciones legales.</li>
      </ul>

      <h2 className="text-lg font-semibold text-foreground">
        3. Compartir con terceros
      </h2>
      <ul className="list-disc space-y-1 pl-6">
        <li>
          <strong>Supabase</strong> (base de datos, autenticación y realtime) —
          proveedor de infraestructura.
        </li>
        <li>
          <strong>Cloudinary</strong> (alojamiento de imágenes).
        </li>
        <li>
          <strong>Google Analytics</strong> (analítica agregada en la tienda pública).
        </li>
        <li>
          <strong>Google Gemini</strong> (asistente RouAI y búsqueda web cuando
          la habilitas explícitamente).
        </li>
        <li>
          <strong>Google sign-in</strong> (autenticación federada cuando eliges
          iniciar sesión con Google).
        </li>
      </ul>
      <p>
        No vendemos tu información. Solo la compartimos con los proveedores
        anteriores según su función en el servicio, o cuando la ley lo exija.
        Estos proveedores pueden procesar datos fuera de tu país.
      </p>

      <h2 className="text-lg font-semibold text-foreground">
        4. Almacenamiento y seguridad
      </h2>
      <p>
        Usamos almacenamiento administrado (Supabase) con políticas de acceso
        a nivel de fila (RLS) y conexiones cifradas. Las imágenes se sirven
        mediante CDN. Las claves de servidor no se exponen al navegador. Ningún
        sistema es 100 % seguro; reporta cualquier sospecha por el canal de
        soporte de RouMenu.
      </p>

      <h2 className="text-lg font-semibold text-foreground">
        5. Tus derechos
      </h2>
      <p>
        Puedes acceder, corregir y eliminar tu información personal y tu cuenta.
        También puedes solicitar una exportación de tus datos de negocio o el
        borrado completo de tu cuenta y sus datos asociados (además del historial
        de RouAI), escribiendo a soporte. Los datos de terceros (p. ej., clientes
        cuyos datos guardaste al registrar pedidos) deben tratarse en la medida en
        que la ley de protección de datos aplicable lo permita.
      </p>

      <h2 className="text-lg font-semibold text-foreground">
        6. Cambios en esta política
      </h2>
      <p>
        Si actualizamos que la forma en que tratamos tus datos cambie de forma
        relevante, te avisaremos en el panel con antelación razonable. Continuar
        usando la plataforma implica aceptar la versión vigente.
      </p>

      <h2 className="text-lg font-semibold text-foreground">7. Contacto</h2>
      <p>
        Para cualquier duda o ejercicio de derechos, escribe a soporte de
        RouMenu desde el enlace de &quot;Contactar soporte&quot; en el panel o por el
        correo indicado en tu cuenta.
      </p>
    </main>
  );
}
