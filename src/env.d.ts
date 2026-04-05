// Cloudflare Workers 运行时最小类型声明
// 仅声明本项目实际用到的 D1 / R2 接口，避免引入完整 workers-types 与 DOM 类型冲突

interface D1PreparedStatement {
  bind(...values: (string | number | null)[]): D1PreparedStatement;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface R2PutOptions {
  httpMetadata?: {
    contentType?: string;
    cacheControl?: string;
  };
}

interface R2Bucket {
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | ReadableStream | null,
    options?: R2PutOptions
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

// Cloudflare 环境绑定（与 wrangler.toml 中的 binding 名称对应）
interface CloudflareEnv {
  DB: D1Database;
  BUCKET: R2Bucket;
  /** R2 公开访问根 URL（在 Cloudflare Pages 变量或 wrangler.toml [vars] 中配置） */
  R2_PUBLIC_URL?: string;
}
