import type { NextConfig } from "next";

const BASE_SECURITY_HEADERS = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
];

const API_CSP_HEADERS = [
  {
    key: "Content-Security-Policy",
    value: "default-src 'none'; frame-ancestors 'none'",
  },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: BASE_SECURITY_HEADERS,
      },
      {
        source: "/api/(.*)",
        headers: API_CSP_HEADERS,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/pilot",
        destination: "/start",
        permanent: true,
      },
      {
        source: "/hire/apply",
        destination: "/start",
        permanent: true,
      },
      {
        source: "/academy",
        destination: "/how-it-works",
        permanent: true,
      },
      {
        source: "/academy/apply",
        destination: "/start",
        permanent: true,
      },
      {
        source: "/portal/demo",
        destination: "/sample",
        permanent: true,
      },
      {
        source: "/credibility",
        destination: "/accuracy",
        permanent: true,
      },
      {
        source: "/security",
        destination: "/trust",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
