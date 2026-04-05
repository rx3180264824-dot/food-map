/**
 * Cloudflare 环境绑定获取器
 *
 * 开发环境：使用 wrangler 的 getPlatformProxy()，
 *           直接读取本地 .wrangler/state 目录中的 SQLite（D1）和本地文件（R2），
 *           无需 setupDevPlatform，无需单独启动 wrangler 进程。
 *
 * 生产环境：使用 @cloudflare/next-on-pages 的 getRequestContext()，
 *           由 Cloudflare Pages 运行时自动注入真实绑定。
 *
 * 注意：开发环境下 proxy.env 会被缓存，避免每次请求都重新初始化 Miniflare 实例。
 */

// 缓存开发环境的 proxy.env，避免每次请求重新初始化 Miniflare（耗时约 1-2s）
let devEnvCache: CloudflareEnv | null = null;

export async function getCfEnv(): Promise<CloudflareEnv> {
  // ── 开发环境：wrangler getPlatformProxy ──────────────────
  // process.env.NODE_ENV 在构建期被静态替换为字面量，
  // 因此生产 bundle 中此分支会被 tree-shaking 完全移除，
  // wrangler 相关代码不会出现在生产包里。
  if (process.env.NODE_ENV === "development") {
    if (devEnvCache) return devEnvCache;

    // wrangler 已在 next.config.ts serverExternalPackages 中声明为外部包，
    // Next.js 不会尝试打包它，直接由 Node.js 运行时加载。
    // 本地 D1 路径：.wrangler/state/v3/d1/<database_name>.sqlite
    // 本地 R2 路径：.wrangler/state/v3/r2/<bucket_name>/
    const { getPlatformProxy } = await import("wrangler");
    const proxy = await getPlatformProxy<CloudflareEnv>({
      // 读取项目根目录的 wrangler.toml
      configPath: "wrangler.toml",
    });
    devEnvCache = proxy.env;
    return devEnvCache;
  }

  // ── 生产环境：Cloudflare Pages 运行时注入 ───────────────
  const { getRequestContext } = await import("@cloudflare/next-on-pages");
  return getRequestContext().env as CloudflareEnv;
}
