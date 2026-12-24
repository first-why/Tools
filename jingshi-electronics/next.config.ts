import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 官网 + 后台需要服务端 API / 数据库，不再使用静态导出
  images: {
    unoptimized: true,
  },
  // 去掉开发模式右下角的 N 调试按钮
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
