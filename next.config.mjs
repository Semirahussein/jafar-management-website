/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  // Produces a self-contained server bundle (.next/standalone) with its own
  // node_modules, so the production Docker image doesn't need `npm install`
  // or the full source tree at runtime. Doesn't change rendering behavior.
  output: "standalone",
  reactCompiler: true,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.BACKEND_URL || "http://localhost:8080"}/api/:path*` }];
  },
};

export default nextConfig;
