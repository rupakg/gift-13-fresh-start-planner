import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
// The gift number comes from package.json "name" (gift-NN-slug), so it cannot drift from the folder name.
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const match = /^gift-(\d{2})-/.exec(pkg.name);
const giftNumber = match ? String(Number(match[1])) : "1"; // the unrenamed template previews as gift 1

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",          // static export to ./out
  images: { unoptimized: true },
  trailingSlash: true,
  outputFileTracingRoot: here, // keeps Next from picking a lockfile in a parent folder
  env: { NEXT_PUBLIC_GIFT_NUMBER: giftNumber },
};
export default nextConfig;
