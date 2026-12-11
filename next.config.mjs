import path from "path";

/** @type {import('next').NextConfig} */
const nextConfig = {
    eslint: {
        ignoreDuringBuilds: true,
    },
    serverExternalPackages: ['@google/genai', '@prisma/client', 'sqlite3'],
    outputFileTracingRoot: path.resolve(process.cwd()),
    webpack: (config) => {
        config.resolve.alias.canvas = false;
        return config;
    },
};

export default nextConfig;
