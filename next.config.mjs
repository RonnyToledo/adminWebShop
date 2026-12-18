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
