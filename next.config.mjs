/** @type {import('next').NextConfig} */
let personalNotesApiOrigin = ""
try {
  const apiUrl = new URL(process.env.API_BASE_URL ?? "")
  if (
    apiUrl.protocol === "https:" &&
    !apiUrl.username &&
    !apiUrl.password &&
    apiUrl.pathname === "/" &&
    !apiUrl.search &&
    !apiUrl.hash
  ) {
    personalNotesApiOrigin = apiUrl.origin
  }
} catch {
  // Missing or invalid API configuration stays unavailable in the browser.
}

const nextConfig = {
  env: {
    // Bundle only the public origin needed for direct browser Notes creation.
    NEXT_PUBLIC_API_ORIGIN: personalNotesApiOrigin,
    SIGNAPSE_BUILD_REVISION:
      process.env.SIGNAPSE_BUILD_REVISION ??
      process.env.VERCEL_GIT_COMMIT_SHA ??
      "",
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
  ...(process.env.SIGNAPSE_AUTH_MODE === "disabled" &&
  process.env.SIGNAPSE_E2E_MODE === "fixture"
    ? { allowedDevOrigins: ["127.0.0.1"], devIndicators: false }
    : {}),
}

export default nextConfig
