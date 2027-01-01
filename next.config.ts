import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: process.env.NEXT_OUTPUT_STANDALONE === "1" ? "standalone" : undefined,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "storage.googleapis.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "*.cloudinary.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
  async redirects() {
    return [
      { source: "/team", destination: "/about#team", permanent: true },
      { source: "/careers", destination: "/about#careers", permanent: true },
      { source: "/testimonials", destination: "/about#reviews", permanent: true },
      { source: "/technology", destination: "/about#technology", permanent: true },
      { source: "/resources/blog", destination: "/resources#blog", permanent: true },
      { source: "/resources/case-studies", destination: "/resources#case-studies", permanent: true },
      { source: "/resources/templates", destination: "/resources#templates", permanent: true },
      { source: "/faqs", destination: "/support#faqs", permanent: true },
      { source: "/contact", destination: "/support#contact", permanent: true },
      { source: "/refund-policy", destination: "/terms#refund-policy", permanent: true },
      { source: "/cost-estimator", destination: "/pricing#cost-guide", permanent: true },
      { source: "/escrow", destination: "/pricing#payments", permanent: true },
    ];
  },
  async rewrites() {
    return [
      { source: "/studio", destination: "/studio/index.html" },
      { source: "/studio/", destination: "/studio/index.html" },
      { source: "/brand-deck", destination: "/brand-deck/index.html" },
      { source: "/brand-deck/", destination: "/brand-deck/index.html" },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy-Report-Only",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://www.googletagmanager.com https://analytics.eventalogy.com https://www.gstatic.com https://apis.google.com https://checkout.razorpay.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' data: https://fonts.gstatic.com",
              "img-src 'self' data: blob: https:",
              "connect-src 'self' https://api.eventalogy.com https://analytics.eventalogy.com https://www.google-analytics.com https://region1.google-analytics.com https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://www.gstatic.com https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com",
              "frame-src 'self' https://www.google.com https://maps.google.com https://*.firebaseapp.com https://accounts.google.com https://api.razorpay.com https://checkout.razorpay.com",
              "worker-src 'self' blob:",
              "object-src 'none'",
              "base-uri 'self'",
              "frame-ancestors 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
