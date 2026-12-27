const configured = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
// The original Vercel environment still points to an expired quick tunnel.
const api = !configured || configured === "https://pest-bobby-aging-band.trycloudflare.com"
  ? "https://saras4-focusiq.onrender.com"
  : configured;

module.exports = {
  env: { NEXT_PUBLIC_API_URL: api },
  devIndicators: false,
  experimental: { cpus: 2 },
  async rewrites() {
    return [{ source: "/api/:path*", destination: api + "/:path*" }];
  },
};
