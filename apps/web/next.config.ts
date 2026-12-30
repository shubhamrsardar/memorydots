import type { NextConfig } from "next";

// `next dev` refuses requests for its development files from any address other than localhost, which stops a
// phone on the same Wi-Fi from loading the page (it shows, but nothing responds). These are the private
// network ranges and `.local` names, so a phone can be pointed at this computer in development. It only
// affects `next dev`, never a built app. Add anything else (a hostname, a VPN address) with
// ALLOWED_DEV_ORIGINS=host1,host2 in the environment.
const privateNetworks = [
  "192.168.*.*",
  "10.*.*.*",
  ...Array.from({ length: 16 }, (_, i) => `172.${16 + i}.*.*`),
  "*.local",
];
const extra = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter((host) => host !== "");

const nextConfig: NextConfig = {
  // The engine and the session are shared TypeScript source from the workspace, so Next must compile them.
  transpilePackages: ["@memorydots/engine", "@memorydots/session"],
  allowedDevOrigins: [...privateNetworks, ...extra],
};

export default nextConfig;
