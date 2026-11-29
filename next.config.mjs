import { NINO_PORTFOLIO_URL } from "./lib/creator.mjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The old portfolio page (/nino) is retired: old links land on Nino's portfolio site instead (308, permanent).
  async redirects() {
    return [{ source: "/nino/:path*", destination: NINO_PORTFOLIO_URL, permanent: true }];
  },
  experimental: {
    // Server Actions are stable in Next 15; keep body size generous for bulk requests.
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  // Remote imagery is limited to a known allow-list (e.g. Unsplash for demo art).
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        // Uploaded images (news covers, etc.) served from Vercel Blob.
        protocol: "https",
        hostname: "**.public.blob.vercel-storage.com",
      },
    ],
  },
};

export default nextConfig;
