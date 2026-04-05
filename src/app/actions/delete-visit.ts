"use server";

import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { revalidatePath } from "next/cache";
import { getCfEnv } from "@/lib/get-cf-env";

export type DeleteVisitResult =
  | { success: true }
  | { success: false; error: string };

// ── R2 S3 客户端（与 add-visit.ts 保持一致的单例模式） ────────
function createR2Client(): S3Client {
  const endpoint        = process.env.R2_ENDPOINT;
  const accessKeyId     = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("R2 凭证未完整配置");
  }

  return new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });
}

let _r2: S3Client | null = null;
function getR2Client(): S3Client {
  if (!_r2) _r2 = createR2Client();
  return _r2;
}

// ── 从完整 URL 提取 R2 对象 key ───────────────────────────────
function extractR2Key(imageUrl: string): string {
  const publicBase = (process.env.R2_PUBLIC_URL ?? "").replace(/\/$/, "");
  if (publicBase && imageUrl.startsWith(publicBase + "/")) {
    return imageUrl.slice(publicBase.length + 1);
  }
  // 兜底：从 URL pathname 提取（去掉开头的 /）
  try {
    return new URL(imageUrl).pathname.replace(/^\//, "");
  } catch {
    return imageUrl;
  }
}

// ── Server Action ─────────────────────────────────────────────
export async function deleteVisit(id: string): Promise<DeleteVisitResult> {
  // ① 获取 D1 绑定
  let env: CloudflareEnv;
  try {
    env = await getCfEnv();
  } catch (err) {
    console.error("[deleteVisit] getCfEnv 失败：", err);
    return { success: false, error: "无法连接数据库" };
  }

  // ② 查询记录，取得 image_url（用于后续 R2 删除）
  let imageUrl: string | null = null;
  try {
    const row = await env.DB.prepare(
      "SELECT image_url FROM visits WHERE id = ?"
    )
      .bind(id)
      .first<{ image_url: string | null }>();

    if (!row) {
      return { success: false, error: "记录不存在" };
    }
    imageUrl = row.image_url;
  } catch (err) {
    console.error("[deleteVisit] 查询记录失败：", err);
    return { success: false, error: "查询记录失败" };
  }

  // ③ 物理删除 R2 图片（失败不阻断 D1 删除，只记录日志）
  if (imageUrl) {
    try {
      const r2     = getR2Client();
      const key    = extractR2Key(imageUrl);
      const bucket = process.env.R2_BUCKET_NAME ?? "food-images";

      await r2.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      console.log("[deleteVisit] R2 图片已删除：", { bucket, key });
    } catch (err) {
      console.error("[deleteVisit] R2 图片删除失败（不阻断 D1 删除）：", err);
    }
  }

  // ④ 删除 D1 记录
  try {
    await env.DB.prepare("DELETE FROM visits WHERE id = ?").bind(id).run();
    console.log("[deleteVisit] D1 记录已删除：", id);
  } catch (err) {
    console.error("[deleteVisit] D1 删除失败：", err);
    return { success: false, error: "数据库删除失败，请稍后重试" };
  }

  revalidatePath("/");
  return { success: true };
}
