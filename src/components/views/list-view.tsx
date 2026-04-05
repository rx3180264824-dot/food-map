"use client";

import { useEffect, useState } from "react";
import { Star, RefreshCw } from "lucide-react";
import { getVisits } from "@/app/actions/get-visits";
import type { Visit } from "@/types/app";

interface ListViewProps {
  refetchKey: number;
}

// 星级显示组件
function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          className={`h-3.5 w-3.5 ${
            s <= rating
              ? "fill-amber-400 text-amber-400"
              : "fill-muted text-muted"
          }`}
        />
      ))}
    </div>
  );
}

// 骨架卡片
function SkeletonCard() {
  return (
    <div className="animate-pulse space-y-3 border-b px-4 py-4">
      <div className="flex items-start justify-between">
        <div className="h-5 w-32 rounded bg-muted" />
        <div className="h-4 w-20 rounded bg-muted" />
      </div>
      <div className="h-36 w-full rounded-xl bg-muted" />
      <div className="h-4 w-20 rounded bg-muted" />
      <div className="h-4 w-full rounded bg-muted" />
    </div>
  );
}

// 单条打卡卡片
function VisitCard({ visit }: { visit: Visit }) {
  const date = new Date(visit.created_at).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <article className="border-b px-4 py-4 last:border-b-0">
      {/* 标题行：餐厅名 + 评分 */}
      <div className="mb-2 flex items-start justify-between gap-2">
        <h3 className="flex-1 text-base font-semibold leading-snug">
          {visit.restaurant_name}
        </h3>
        <StarRating rating={visit.rating} />
      </div>

      {/* 图片（有图才显示） */}
      {visit.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={visit.image_url}
          alt={visit.restaurant_name}
          className="mb-3 h-44 w-full rounded-xl object-cover"
          loading="lazy"
        />
      )}

      {/* 作者 + 日期 */}
      <div className="mb-1.5 flex items-center gap-2">
        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
          {visit.author}
        </span>
        <span className="text-xs text-muted-foreground">{date}</span>
      </div>

      {/* 评价文字 */}
      {visit.review && (
        <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
          {visit.review}
        </p>
      )}
    </article>
  );
}

export default function ListView({ refetchKey }: ListViewProps) {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    getVisits()
      .then(setVisits)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "加载失败")
      )
      .finally(() => setLoading(false));
  }, [refetchKey]);

  // ── 加载中 ──
  if (loading) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="sticky top-0 z-10 border-b bg-background px-4 py-3">
          <h2 className="text-base font-semibold">打卡记录</h2>
        </div>
        {[1, 2, 3].map((i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    );
  }

  // ── 加载失败 ──
  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-6">
        <p className="text-sm text-destructive">{error}</p>
        <button
          onClick={() => setLoading(true)} // 触发 useEffect 重跑
          className="flex items-center gap-2 text-sm text-primary"
        >
          <RefreshCw className="h-4 w-4" />
          重试
        </button>
      </div>
    );
  }

  // ── 空状态 ──
  if (visits.length === 0) {
    return (
      <div className="flex h-full flex-col">
        <div className="sticky top-0 z-10 border-b bg-background px-4 py-3">
          <h2 className="text-base font-semibold">打卡记录</h2>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
          <div className="text-6xl">🍽️</div>
          <p className="font-medium">还没有打卡记录</p>
          <p className="text-sm">在地图上选点，开始第一次打卡吧！</p>
        </div>
      </div>
    );
  }

  // ── 数据列表 ──
  return (
    <div className="h-full overflow-y-auto">
      <div className="sticky top-0 z-10 border-b bg-background/95 px-4 py-3 backdrop-blur">
        <h2 className="text-base font-semibold">
          打卡记录
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            共 {visits.length} 条
          </span>
        </h2>
      </div>
      {visits.map((v) => (
        <VisitCard key={v.id} visit={v} />
      ))}
      {/* 底部安全距离，避免最后一条被导航栏遮挡 */}
      <div className="h-4" />
    </div>
  );
}
