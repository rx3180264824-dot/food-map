import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * 开发环境下 wrangler / miniflare 由 Node.js 直接加载，不需要打包。
   * 生产构建（next-on-pages）会做 tree-shaking，这些包只在 dev 分支被引用，
   * 但仍需声明为外部包，防止 Webpack 尝试解析它们。
   */
  serverExternalPackages: ["wrangler", "miniflare"],

  experimental: {
    serverActions: {
      /**
       * 图片经 Canvas 压缩后最大 1MB，加上 FormData 其他字段很容易超出默认 1MB 限制。
       * 超限时 Next.js 静默截断请求体，image_url 会写入 null。调大到 5MB 留足余量。
       */
      bodySizeLimit: "5mb",
    },
  },
};

export default nextConfig;
