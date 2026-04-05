"use server";

import { getCfEnv } from "@/lib/get-cf-env";
import type { Visit } from "@/types/app";

/**
 * 从 D1 获取全部打卡记录，按创建时间倒序。
 * 供 ListView、MapView 客户端组件调用。
 */
export async function getVisits(): Promise<Visit[]> {
  const env = await getCfEnv();
  const result = await env.DB.prepare(
    "SELECT * FROM visits ORDER BY created_at DESC"
  ).all<Visit>();
  return result.results;
}
