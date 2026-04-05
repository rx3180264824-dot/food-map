"use client";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type ChangeEvent,
} from "react";
import {
  MapPin,
  AlertCircle,
  Star,
  ImagePlus,
  X,
  Loader2,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { compressImage } from "@/lib/compress-image";
import { addVisit } from "@/app/actions/add-visit";
import type { SelectedLocation } from "@/types/app";

// ── 常量 ────────────────────────────────────────────────────
const PIN_CODE = "1234";
const PIN_STORAGE_KEY = "food_map_pin_verified";
const AUTHORS = ["张三", "李四", "王五"] as const;
type Author = (typeof AUTHORS)[number];

// ── Props ────────────────────────────────────────────────────
interface AddViewProps {
  selectedLocation: SelectedLocation | null;
  /** 提交成功后由父组件清空 location 并跳回地图 */
  onSuccess: () => void;
}

// ── 工具：检查 localStorage 登录态 ──────────────────────────
function isPinVerified(): boolean {
  try {
    return localStorage.getItem(PIN_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

// ============================================================
export default function AddView({ selectedLocation, onSuccess }: AddViewProps) {
  // isMounted：SSR 与客户端首次渲染均为 false，useEffect 后才变 true。
  // 在此之前返回骨架屏，确保两端 HTML 完全一致，消除 hydration 错误。
  const [isMounted, setIsMounted] = useState(false);

  // PIN 鉴权状态：初始值固定为 false（与 SSR 一致），
  // 挂载后在 useEffect 中读取 localStorage 并更新。
  const [pinVerified, setPinVerified] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);

  // 挂载后读取 localStorage��同步真实的 PIN 验证状态
  useEffect(() => {
    setIsMounted(true);
    setPinVerified(isPinVerified());
  }, []);

  // 表单字段
  const [author, setAuthor] = useState<Author | "">("");
  const [restaurantName, setRestaurantName] = useState(
    selectedLocation?.name ?? ""
  );
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  // 提交状态
  const [submitting, setSubmitting] = useState(false);

  // 隐藏的文件选择 input
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── PIN 验证 ───────────────────────────────────────────────
  const handlePinSubmit = useCallback(() => {
    if (pinInput === PIN_CODE) {
      try {
        localStorage.setItem(PIN_STORAGE_KEY, "true");
      } catch { /* 隐私模式下忽略 */ }
      setPinVerified(true);
      setPinError(false);
    } else {
      setPinError(true);
      setPinInput("");
    }
  }, [pinInput]);

  // ── 图片选择 & 预览 ────────────────────────────────────────
  const handleImageChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      // 立即显示原图预览（用户体验）
      const preview = URL.createObjectURL(file);
      setImagePreview(preview);

      // 前端压缩（1MB 以内）
      try {
        const compressed = await compressImage(file);
        // 将 Blob 转回 File 以便传给 Server Action
        const compressedFile = new File(
          [compressed],
          file.name.replace(/\.[^.]+$/, ".jpg"),
          { type: "image/jpeg" }
        );
        setImageFile(compressedFile);
      } catch (err) {
        toast.error("图片处理失败", {
          description: err instanceof Error ? err.message : "请重新选择图片",
        });
        setImageFile(null);
        setImagePreview(null);
      }
    },
    []
  );

  const handleRemoveImage = useCallback(() => {
    setImageFile(null);
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
      setImagePreview(null);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [imagePreview]);

  // ── 表单提交 ───────────────────────────────────────────────
  const handleSubmit = useCallback(async () => {
    if (!selectedLocation) return;
    if (!author) { toast.error("请选择打卡人"); return; }
    if (!restaurantName.trim()) { toast.error("请填写餐厅名称"); return; }
    if (rating === 0) { toast.error("请选择评分"); return; }

    setSubmitting(true);

    try {
      // 构建 FormData（Server Action 原生支持，可传 File 对象）
      const formData = new FormData();
      formData.append("author", author);
      formData.append("restaurantName", restaurantName.trim());
      formData.append("rating", String(rating));
      formData.append("review", review.trim());
      formData.append("lat", String(selectedLocation.lat));
      formData.append("lng", String(selectedLocation.lng));
      if (imageFile) formData.append("image", imageFile);

      const result = await addVisit(formData);

      if (result.success) {
        toast.success("打卡成功！🎉");
        onSuccess(); // 父组件清空 location 并跳回地图
      } else {
        toast.error("提交失败", { description: result.error });
      }
    } catch (err) {
      console.error("[提交异常]", err);
      toast.error("网络异常，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  }, [
    selectedLocation,
    author,
    restaurantName,
    rating,
    review,
    imageFile,
    onSuccess,
  ]);

  // ── 未挂载：返回骨架占位，保证 SSR 与客户端首次渲染完全一致 ──
  if (!isMounted) {
    return (
      <div className="flex h-full flex-col">
        <div className="shrink-0 border-b bg-background px-4 pt-5 pb-4">
          <div className="mb-3 h-6 w-24 animate-pulse rounded bg-muted" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    );
  }

  // ── PIN 未验证：显示极简 PIN 输入界面 ─────────────────────
  if (!pinVerified) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8">
        <div className="w-full max-w-xs space-y-5">
          <div className="flex flex-col items-center gap-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <Lock className="h-5 w-5 text-primary" />
            </div>
            <h2 className="text-base font-semibold">请输入 PIN 码</h2>
            <p className="text-xs text-muted-foreground">验证通过后可进行打卡操作</p>
          </div>

          <Input
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="输入 PIN 码"
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value);
              setPinError(false);
            }}
            onKeyDown={(e) => e.key === "Enter" && handlePinSubmit()}
            className={cn(
              "h-12 text-center text-lg tracking-widest",
              pinError && "border-destructive focus-visible:ring-destructive"
            )}
            autoFocus
          />

          {pinError && (
            <p className="text-center text-sm text-destructive">PIN 码错误，请重试</p>
          )}

          <Button
            onClick={handlePinSubmit}
            disabled={!pinInput}
            className="w-full h-11"
          >
            验证
          </Button>
        </div>
      </div>
    );
  }

  // ── 已验证：展示打卡表单 ───────────────────────────────────
  const noLocation = !selectedLocation;

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {/* ── 顶部位置信息栏 ── */}
      <div className="shrink-0 border-b bg-background px-4 pt-5 pb-4">
        <h1 className="mb-3 text-lg font-semibold">新增打卡</h1>

        {noLocation ? (
          <div className="flex items-start gap-3 rounded-xl bg-amber-50 px-4 py-3 dark:bg-amber-950/30">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <p className="text-sm text-amber-700 dark:text-amber-400">
              请先在地图上点击或搜索要打卡的餐厅位置
            </p>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-xl bg-primary/8 px-4 py-3">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0">
              {selectedLocation.name ? (
                <>
                  <p className="truncate text-sm font-medium">
                    {selectedLocation.name}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {selectedLocation.lng.toFixed(5)}, {selectedLocation.lat.toFixed(5)}
                  </p>
                </>
              ) : (
                <p className="text-sm font-medium">
                  已选坐标：{selectedLocation.lng.toFixed(5)},{" "}
                  {selectedLocation.lat.toFixed(5)}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── 表单主体 ── */}
      <div className="flex-1 space-y-5 px-4 py-5">
        {/* 打卡人 */}
        <div className="space-y-2">
          <Label>打卡人</Label>
          <div className="flex gap-2">
            {AUTHORS.map((name) => (
              <button
                key={name}
                disabled={noLocation}
                onClick={() => setAuthor(name)}
                className={cn(
                  "flex-1 rounded-xl border py-2 text-sm font-medium transition-colors",
                  author === name
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted",
                  noLocation && "cursor-not-allowed opacity-40"
                )}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        {/* 餐厅名称 */}
        <div className="space-y-2">
          <Label htmlFor="restaurantName">餐厅名称</Label>
          <Input
            id="restaurantName"
            placeholder="请输入餐厅名称"
            value={restaurantName}
            onChange={(e) => setRestaurantName(e.target.value)}
            disabled={noLocation}
          />
        </div>

        {/* 评分 */}
        <div className="space-y-2">
          <Label>评分</Label>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                disabled={noLocation}
                onClick={() => setRating(star)}
                className={cn(
                  "transition-transform active:scale-90",
                  noLocation && "cursor-not-allowed opacity-40"
                )}
                aria-label={`${star} 星`}
              >
                <Star
                  className={cn(
                    "h-8 w-8",
                    star <= rating
                      ? "fill-amber-400 text-amber-400"
                      : "text-muted-foreground/30"
                  )}
                />
              </button>
            ))}
          </div>
        </div>

        {/* 评价 */}
        <div className="space-y-2">
          <Label htmlFor="review">评价 <span className="text-muted-foreground font-normal">（选填）</span></Label>
          <Textarea
            id="review"
            placeholder="写下你的用餐感受…"
            rows={3}
            value={review}
            onChange={(e) => setReview(e.target.value)}
            disabled={noLocation}
            className="resize-none"
          />
        </div>

        {/* 图片上传 */}
        <div className="space-y-2">
          <Label>图片 <span className="text-muted-foreground font-normal">（选填，自动压缩到 1MB 内）</span></Label>

          {imagePreview ? (
            /* 预览区 */
            <div className="relative overflow-hidden rounded-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imagePreview}
                alt="已选图片预览"
                className="h-40 w-full object-cover"
              />
              <button
                onClick={handleRemoveImage}
                className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white"
                aria-label="移除图片"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            /* 选择按钮 */
            <button
              disabled={noLocation}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "flex h-24 w-full flex-col items-center justify-center gap-2",
                "rounded-xl border-2 border-dashed border-border",
                "text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary",
                noLocation && "cursor-not-allowed opacity-40"
              )}
            >
              <ImagePlus className="h-6 w-6" />
              <span className="text-sm">点击选择图片</span>
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImageChange}
          />
        </div>
      </div>

      {/* ── 提交按钮（固定在底部导航栏上方） ── */}
      <div className="shrink-0 border-t bg-background px-4 pb-6 pt-3">
        <Button
          onClick={handleSubmit}
          disabled={noLocation || submitting}
          className="h-12 w-full rounded-2xl text-base font-semibold"
        >
          {submitting ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              提交中…
            </>
          ) : (
            "提交打卡"
          )}
        </Button>
      </div>
    </div>
  );
}
