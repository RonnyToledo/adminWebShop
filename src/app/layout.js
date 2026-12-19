import ErrorReporter from "@/components/monitoring/ErrorReporter";
import "./globals.css";
import "./navigation.css";

export const metadata = {
  title: "RouAdmin | Panel de administración para tiendas online",
  description: "Administra tu tienda, catálogo, ventas y pedidos desde RouAdmin.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>
        <ErrorReporter />
        {children}
      </body>
    </html>
  );
}
