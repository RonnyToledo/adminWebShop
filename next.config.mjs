/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "raw.githubusercontent.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
  async redirects() {
    return [
      { source: "/planes", destination: "/billing/plans", permanent: true },
      { source: "/settings/reviews", destination: "/reviews", permanent: true },
      { source: "/settings/notifications", destination: "/notifications", permanent: true },
      { source: "/settings/feedback", destination: "/account/feedback", permanent: true },
      { source: "/mi-opinion", destination: "/account/feedback", permanent: true },
          {
                "source": "/products",
                "destination": "/catalog/products",
                "permanent": true
          },
          {
                "source": "/products/:specific",
                "destination": "/catalog/products/:specific",
                "permanent": true
          },
          {
                "source": "/newProduct",
                "destination": "/catalog/products/new",
                "permanent": true
          },
          {
                "source": "/category",
                "destination": "/catalog/categories",
                "permanent": true
          },
          {
                "source": "/category/:uid",
                "destination": "/catalog/categories/:uid",
                "permanent": true
          },
          {
                "source": "/inventory/audit",
                "destination": "/inventory/audits",
                "permanent": true
          },
          {
                "source": "/ventas",
                "destination": "/sales",
                "permanent": true
          },
          {
                "source": "/orders",
                "destination": "/sales/orders",
                "permanent": true
          },
          {
                "source": "/orders/:specific",
                "destination": "/sales/orders/:specific",
                "permanent": true
          },
          {
                "source": "/analytics",
                "destination": "/sales/analytics",
                "permanent": true
          },
          {
                "source": "/codeDiscount",
                "destination": "/marketing/discounts",
                "permanent": true
          },
          {
                "source": "/premium-clientes",
                "destination": "/marketing/premium-customers",
                "permanent": true
          },
          {
                "source": "/blog",
                "destination": "/content/blog",
                "permanent": true
          },
          {
                "source": "/blog/new",
                "destination": "/content/blog/new",
                "permanent": true
          },
          {
                "source": "/blog/:id/edit",
                "destination": "/content/blog/:id/edit",
                "permanent": true
          },
          {
                "source": "/events",
                "destination": "/content/events",
                "permanent": true
          },
          {
                "source": "/events/new",
                "destination": "/content/events/new",
                "permanent": true
          },
          {
                "source": "/events/:id/edit",
                "destination": "/content/events/:id/edit",
                "permanent": true
          },
          {
                "source": "/guia",
                "destination": "/help/guide",
                "permanent": true
          },
          {
                "source": "/rouai-guide",
                "destination": "/help/rouai",
                "permanent": true
          },
          {
                "source": "/conditions-of-service",
                "destination": "/legal/privacy",
                "permanent": true
          },
          {
                "source": "/teams-of-service",
                "destination": "/legal/terms",
                "permanent": true
          },
          {
                "source": "/settings/legal/privacy",
                "destination": "/legal/privacy",
                "permanent": true
          },
          {
                "source": "/settings/legal/terms",
                "destination": "/legal/terms",
                "permanent": true
          },
          {
                "source": "/configuracion",
                "destination": "/settings/general",
                "permanent": true
          },
          {
                "source": "/configuracion/domicilios",
                "destination": "/settings/delivery",
                "permanent": true
          },
          {
                "source": "/theme",
                "destination": "/settings/theme",
                "permanent": true
          },
          {
                "source": "/social",
                "destination": "/settings/social",
                "permanent": true
          }
    ];
  },
  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    const scriptDirective = isDev
      ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
      : "script-src 'self' 'unsafe-inline'";
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value:
              `default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: blob: https:; ${scriptDirective}; style-src 'self' 'unsafe-inline'; connect-src 'self' https: wss:; font-src 'self' data:;`,
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  // Optimizaciones para filesystem lento
  onDemandEntries: {
    maxInactiveAge: 60 * 1000,
    pagesBufferLength: 5,
  },

  // Optimizar experimental features si es necesario
  experimental: {
    optimizePackageImports: ["@supabase/ssr"],
  },
};

export default nextConfig;
