"use server";

import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { revalidatePath } from "next/cache";
import { getCfEnv } from "@/lib/get-cf-env";

export type AddVisitResult =
  | { success: true }
  | { success: false; error: string };

// ── R2 S3 客户端（模块级单例，进程内复用） ──────────────────────
// 使用 AWS S3 兼容 API 直接上传到 Cloudflare R2，
// 无需依赖 Workers 绑定，本地开发与生产环境行为完全一致。
function createR2Client(): S3Client {
  const endpoint        = process.env.R2_ENDPOINT;
  const accessKeyId     = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!endpoint || endpoint.includes("替换") ||
      !accessKeyId || accessKeyId.includes("替换") ||
      !secretAccessKey || secretAccessKey.includes("替换")) {
    throw new Error(
      "R2 凭证未完整配置。请在 .env.local 中填写 R2_ENDPOINT、R2_ACCESS_KEY_ID、R2_SECRET_ACCESS_KEY"
    );
  }

  return new S3Client({
    region: "auto",           // R2 固定填 "auto"
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });
}

let _r2: S3Client | null = null;
function getR2Client(): S3Client {
  if (!_r2) _r2 = createR2Client();
  return _r2;
}

// ── Server Action ─────────────────────────────────────────────
export async function addVisit(formData: FormData): Promise<AddVisitResult> {
  // ① 获取 D1 绑定（R2 已改用 S3 SDK，此处只需要 DB）
  let env: CloudflareEnv;
  try {
    env = await getCfEnv();
  } catch (err) {
    console.error("[addVisit] getCfEnv 失败：", err);
    return {
      success: false,
      error: "无法连接本地 D1。请先运行 npm run db:migrate:local 再重启服务器。",
    };
  }

  // ② 校验表单字段
  const author         = (formData.get("author")         as string | null)?.trim();
  const restaurantName = (formData.get("restaurantName") as string | null)?.trim();
  const ratingRaw      =  formData.get("rating")         as string | null;
  const review         = (formData.get("review")         as string | null)?.trim() || null;
  const imageFile      =  formData.get("image")          as File   | null;
  const latRaw         =  formData.get("lat")            as string | null;
  const lngRaw         =  formData.get("lng")            as string | null;

  if (!author)         return { success: false, error: "请选择打卡人" };
  if (!restaurantName) return { success: false, error: "请填写餐厅名称" };

  const rating = parseInt(ratingRaw ?? "");
  if (isNaN(rating) || rating < 1 || rating > 5)
    return { success: false, error: "请选择 1-5 分评分" };

  const lat = parseFloat(latRaw ?? "");
  const lng = parseFloat(lngRaw ?? "");
  if (isNaN(lat) || isNaN(lng))
    return { success: false, error: "坐标信息缺失，请重新在地图上选点" };

  // ③ 上传图片到 R2（S3 兼容 API）
  let imageUrl: string | null = null;

  if (imageFile && imageFile.size > 0) {
    console.log("[addVisit] 收到图片：", {
      name: imageFile.name,
      size: imageFile.size,
      type: imageFile.type,
    });

    let r2: S3Client;
    try {
      r2 = getR2Client();
    } catch (err) {
      console.error("[addVisit] R2 客户端初始化失败：", err);
      return {
        success: false,
        error: (err as Error).message,
      };
    }

    const ext    = (imageFile.name.split(".").pop() ?? "jpg").toLowerCase();
    const key    = `visits/${crypto.randomUUID()}.${ext}`;
    const bucket = process.env.R2_BUCKET_NAME ?? "food-images";

    try {
      const arrayBuffer = await imageFile.arrayBuffer();

      await r2.send(
        new PutObjectCommand({
          Bucket:      bucket,
          Key:         key,
          Body:        Buffer.from(arrayBuffer),
          ContentType: imageFile.type || "image/jpeg",
        })
      );

      const base = (process.env.R2_PUBLIC_URL ?? "").replace(/\/$/, "");
      imageUrl   = base ? `${base}/${key}` : null;

      console.log("[addVisit] R2 上传成功：", { bucket, key, imageUrl });
    } catch (err) {
      console.error("[addVisit] R2 上传失败 —— 完整错误：", err);
      return { success: false, error: "图片上传失败，请查看终端日志" };
    }
  }

  // ④ 写入 D1
  try {
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO visits
         (id, author, restaurant_name, rating, review, image_url, lat, lng)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, author, restaurantName, rating, review, imageUrl, lat, lng)
      .run();

    console.log("[addVisit] D1 写入成功：", { id, author, restaurantName, imageUrl });
  } catch (err) {
    console.error("[addVisit] D1 写入失败：", err);
    return { success: false, error: "数据写入失败，请稍后重试" };
  }

  revalidatePath("/");
  return { success: true };
}
