"use client";

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type ChangeEvent,
} from "react";
import { Locate, Search, X, CheckCircle2, Trash2, Star, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getVisits } from "@/app/actions/get-visits";
import { deleteVisit } from "@/app/actions/delete-visit";
import type { SelectedLocation, Visit } from "@/types/app";

// ── 删除鉴权常量（与 add-view.tsx 保持一致） ─────────────────
const PIN_CODE = "1234";
const PIN_STORAGE_KEY = "food_map_pin_verified";

function isPinVerified(): boolean {
  try {
    return localStorage.getItem(PIN_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

// ── 环境变量 ──────────────────────────────────────────────────
const AMAP_KEY = process.env.NEXT_PUBLIC_AMAP_KEY ?? "";
const AMAP_SECURITY_KEY = process.env.NEXT_PUBLIC_AMAP_SECURITY_KEY ?? "";

// 默认中心点：北京天安门
const DEFAULT_CENTER: AMap.LngLat = [116.397428, 39.90923];
const DEFAULT_ZOOM = 13;

// localStorage key：保存地图中心点和缩放级别
const MAP_STATE_KEY = "food_map_state";

interface SavedMapState {
  center: [number, number];
  zoom: number;
}

// 读取已保存的地图状态
function loadMapState(): SavedMapState | null {
  try {
    const raw = localStorage.getItem(MAP_STATE_KEY);
    return raw ? (JSON.parse(raw) as SavedMapState) : null;
  } catch {
    return null;
  }
}

// 保存地图状态到 localStorage
function saveMapState(center: [number, number], zoom: number) {
  try {
    localStorage.setItem(MAP_STATE_KEY, JSON.stringify({ center, zoom }));
  } catch {
    // 隐私模式下可能不可写，静默忽略
  }
}

// ── 自定义大头针 HTML 生成 ─────────────────────────────────────
// 转义 HTML 防止 XSS
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * 生成打卡记录的自定义大头针 HTML。
 * 使用 anchor:'bottom-center' 让三角尖端精确对准坐标点。
 * 结构（从上到下）：餐厅名标签 → 圆形图片 → 向下三角（指向坐标）
 */
function createVisitMarkerContent(visit: Visit): string {
  const name = escapeHtml(visit.restaurant_name);
  const hasImage = !!visit.image_url;
  const imgContent = hasImage
    ? `<img src="${escapeHtml(visit.image_url!)}"
            style="width:100%;height:100%;object-fit:cover;display:block;"
            onerror="this.parentNode.innerHTML='<span style=\\'font-size:20px;line-height:48px;\\'>🍜</span>'" />`
    : `<span style="font-size:20px;line-height:48px;">🍜</span>`;

  return `
    <div style="
      display:flex;
      flex-direction:column;
      align-items:center;
      filter:drop-shadow(0 3px 8px rgba(0,0,0,0.22));
      cursor:pointer;
    ">
      <!-- 餐厅名标签（气泡） -->
      <div style="
        background:#fff;
        border-radius:20px;
        padding:3px 10px;
        font-size:11px;
        font-weight:700;
        color:#111;
        white-space:nowrap;
        max-width:110px;
        overflow:hidden;
        text-overflow:ellipsis;
        margin-bottom:4px;
        font-family:system-ui,-apple-system,sans-serif;
        line-height:1.6;
      ">${name}</div>

      <!-- 圆形图片 -->
      <div style="
        width:48px;height:48px;
        border-radius:50%;
        border:3px solid #fff;
        overflow:hidden;
        background:#f3f4f6;
        display:flex;align-items:center;justify-content:center;
        flex-shrink:0;
      ">${imgContent}</div>

      <!-- 向下三角（锚点在此三角的最底端，由 anchor:bottom-center 保证） -->
      <div style="
        width:0;height:0;
        border-left:7px solid transparent;
        border-right:7px solid transparent;
        border-top:9px solid #fff;
        margin-top:-1px;
      "></div>
    </div>
  `;
}

// ── Props ──────────────────────────────────────────────────────
interface MapViewProps {
  selectedLocation: SelectedLocation | null;
  onLocationSelect: (location: SelectedLocation | null) => void;
  onNavigateToAdd: () => void;
  /** AppShell 中打卡成功/删除成功后自增，触发地图重新拉取打卡数据 */
  refetchKey: number;
  /** 删除成功后通知父组件刷新 */
  onDeleteSuccess: () => void;
}

export default function MapView({
  selectedLocation,
  onLocationSelect,
  onNavigateToAdd,
  refetchKey,
  onDeleteSuccess,
}: MapViewProps) {
  // 地图容器 DOM
  const containerRef = useRef<HTMLDivElement>(null);
  // AMap 地图实例
  const mapRef = useRef<AMap.Map | null>(null);
  // 临时选点图钉（复用同一实例）
  const markerRef = useRef<AMap.Marker | null>(null);
  // 打卡记录大头针列表（需在 refetch 时批量清除）
  const visitMarkersRef = useRef<AMap.Marker[]>([]);
  // 插件实例
  const placeSearchRef = useRef<AMap.PlaceSearch | null>(null);
  const autoCompleteRef = useRef<AMap.AutoComplete | null>(null);

  // 地图初始化完成标志，用于触发打卡数据加载
  const [mapReady, setMapReady] = useState(false);
  const [hasMarker, setHasMarker] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [suggestions, setSuggestions] = useState<AMap.AutoCompleteTip[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [locating, setLocating] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);

  // ── 打卡记录详情面板 & 删除流程 ──────────────────────────────
  // selectedVisit: 当前点击展开的打卡记录
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  // deleteStep: null=未启动 | 'pin'=等待PIN | 'confirm'=等待确认
  const [deleteStep, setDeleteStep] = useState<null | "pin" | "confirm">(null);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // ── 放置 / 移动临时选点图钉 ─────────────────────────────────
  const placeMarker = useCallback(
    (position: AMap.LngLat | AMap.LngLatObj, name?: string) => {
      const map = mapRef.current;
      if (!map) return;

      if (markerRef.current) {
        markerRef.current.setPosition(position);
      } else {
        markerRef.current = new AMap.Marker({
          position,
          map,
          animation: "AMAP_ANIMATION_DROP",
        });
      }
      setHasMarker(true);

      const lng =
        typeof (position as AMap.LngLatObj).getLng === "function"
          ? (position as AMap.LngLatObj).getLng()
          : (position as AMap.LngLat)[0];
      const lat =
        typeof (position as AMap.LngLatObj).getLat === "function"
          ? (position as AMap.LngLatObj).getLat()
          : (position as AMap.LngLat)[1];

      onLocationSelect({ lng, lat, name });
    },
    [onLocationSelect]
  );

  // ── 清除临时选点图钉 ─────────────────────────────────────────
  const clearMarker = useCallback(() => {
    markerRef.current?.setMap(null);
    markerRef.current = null;
    setHasMarker(false);
    onLocationSelect(null);
  }, [onLocationSelect]);

  // ── 初始化高德地图 ────────────────────────────────────────────
  useEffect(() => {
    if (!AMAP_KEY || AMAP_KEY === "your_amap_key_here") {
      setConfigError("请在 .env.local 中配置 NEXT_PUBLIC_AMAP_KEY");
      return;
    }
    if (!AMAP_SECURITY_KEY || AMAP_SECURITY_KEY === "your_security_key_here") {
      setConfigError("请在 .env.local 中配置 NEXT_PUBLIC_AMAP_SECURITY_KEY");
      return;
    }

    (
      window as Window & { _AMapSecurityConfig?: { securityJsCode: string } }
    )._AMapSecurityConfig = { securityJsCode: AMAP_SECURITY_KEY };

    import("@amap/amap-jsapi-loader")
      .then(({ default: AMapLoader }) =>
        AMapLoader.load({
          key: AMAP_KEY,
          version: "2.0",
          plugins: ["AMap.AutoComplete", "AMap.PlaceSearch"],
        })
      )
      .then((AMap) => {
        if (!containerRef.current) return;

        // ── 读取上次保存的地图状态（中心点 + 缩放级别） ──
        const saved = loadMapState();

        const map = new AMap.Map(containerRef.current, {
          center: saved?.center ?? DEFAULT_CENTER,
          zoom: saved?.zoom ?? DEFAULT_ZOOM,
          doubleClickZoom: false,
        });
        mapRef.current = map;

        autoCompleteRef.current = new AMap.AutoComplete({ city: "全国" });
        placeSearchRef.current = new AMap.PlaceSearch({
          city: "全国",
          pageSize: 1,
        });

        // ── 地图点击：放置 / 移动临时选点图钉 ──
        map.on("click", (e: AMap.MapsEvent) => {
          placeMarker(e.lnglat);
          setShowSuggestions(false);
        });

        // ── 地图移动 / 缩放结束：持久化当前视图状态 ──
        const persistState = () => {
          const c = map.getCenter();
          saveMapState([c.getLng(), c.getLat()], map.getZoom());
        };
        map.on("moveend", persistState);
        map.on("zoomend", persistState);

        // 地图就绪，触发打卡数据加载
        setMapReady(true);
      })
      .catch((err) => {
        console.error("高德地图加载失败：", err);
        setConfigError("地图加载失败，请检查 API Key 与安全密钥是否正确");
      });

    return () => {
      mapRef.current?.destroy();
      mapRef.current = null;
      markerRef.current = null;
      visitMarkersRef.current = [];
    };
    // placeMarker 稳定，effect 只需运行一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── 拉取打卡记录 & 渲染自定义大头针 ───────────────────────────
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;

    getVisits()
      .then((visits: Visit[]) => {
        const map = mapRef.current!;

        // 清除旧的打卡大头针
        visitMarkersRef.current.forEach((m) => m.setMap(null));
        visitMarkersRef.current = [];

        // 为每条记录创建自定义样式大头针
        visits.forEach((visit) => {
          const marker = new AMap.Marker({
            position: [visit.lng, visit.lat],
            content: createVisitMarkerContent(visit),
            // bottom-center：三角尖端精确对准经纬度坐标
            anchor: "bottom-center",
            map,
          });
          // 点击大头针展开详情面板
          marker.on("click", () => {
            setSelectedVisit(visit);
            setDeleteStep(null);
            setPinInput("");
            setPinError(false);
          });
          visitMarkersRef.current.push(marker);
        });
      })
      .catch((err: unknown) => {
        console.error("打卡数据加载失败：", err);
      });
  }, [mapReady, refetchKey]);

  // ── 搜索框输入 ────────────────────────────────────────────────
  const handleKeywordChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setKeyword(val);
    if (!val.trim() || !autoCompleteRef.current) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    autoCompleteRef.current.search(val, (status, result) => {
      if (status === "complete" && result.tips?.length) {
        setSuggestions(result.tips);
        setShowSuggestions(true);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
    });
  }, []);

  // ── 选中搜索建议 ──────────────────────────────────────────────
  const handleSuggestionSelect = useCallback(
    (tip: AMap.AutoCompleteTip) => {
      setKeyword(tip.name);
      setSuggestions([]);
      setShowSuggestions(false);
      if (!placeSearchRef.current || !mapRef.current) return;

      placeSearchRef.current.search(tip.name, (status, result) => {
        if (status !== "complete") {
          toast.error("搜索失败", { description: "未找到相关地点，请换个关键词" });
          return;
        }
        const poi = result.poiList?.pois?.[0];
        if (!poi) {
          toast.error("未找到地点", { description: tip.name });
          return;
        }
        placeMarker(poi.location, poi.name);
        mapRef.current?.panTo([poi.location.getLng(), poi.location.getLat()]);
        mapRef.current?.setZoom(16);
      });
    },
    [placeMarker]
  );

  const handleClearKeyword = useCallback(() => {
    setKeyword("");
    setSuggestions([]);
    setShowSuggestions(false);
  }, []);

  // ── GPS 定位 ──────────────────────────────────────────────────
  const handleLocate = useCallback(() => {
    if (!mapRef.current) return;
    if (!navigator.geolocation) {
      toast.error("定位不可用", { description: "当前浏览器不支持地理定位" });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        mapRef.current?.panTo([pos.coords.longitude, pos.coords.latitude]);
        mapRef.current?.setZoom(15);
        setLocating(false);
        toast.success("已定位到当前位置");
      },
      (err) => {
        setLocating(false);
        switch (err.code) {
          case GeolocationPositionError.PERMISSION_DENIED:
            console.error("定位失败 [权限拒绝]：", err.message);
            toast.error("定位失败：权限被拒绝", {
              description: "请在浏览器/系统设置中允许访问位置信息，然后重试",
            });
            break;
          case GeolocationPositionError.POSITION_UNAVAILABLE:
            console.error("定位失败 [位置不可用]：", err.message);
            toast.error("定位失败：位置不可用", {
              description: "设备当前无法获取地理位置，请检查 GPS 或网络信号",
            });
            break;
          case GeolocationPositionError.TIMEOUT:
            console.error("定位失败 [请求超时]：", err.message);
            toast.error("定位失败：请求超时", {
              description: "获取位置超过 10 秒，请确保 GPS 或网络畅通后重试",
            });
            break;
          default:
            console.error("定位失败 [未知错误]：", err.message);
            toast.error("定位失败", { description: err.message });
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  // ── 关闭详情面板 ─────────────────────────────────────────────
  const closePanel = useCallback(() => {
    setSelectedVisit(null);
    setDeleteStep(null);
    setPinInput("");
    setPinError(false);
  }, []);

  // ── 点击「删除」按钮 ──────────────────────────────────────────
  const handleDeleteClick = useCallback(() => {
    if (isPinVerified()) {
      setDeleteStep("confirm");
    } else {
      setDeleteStep("pin");
      setPinInput("");
      setPinError(false);
    }
  }, []);

  // ── PIN 验证通过，进入确认步骤 ────────────────────────────────
  const handlePinSubmit = useCallback(() => {
    if (pinInput === PIN_CODE) {
      try { localStorage.setItem(PIN_STORAGE_KEY, "true"); } catch { /* 隐私模式忽略 */ }
      setPinError(false);
      setDeleteStep("confirm");
    } else {
      setPinError(true);
      setPinInput("");
    }
  }, [pinInput]);

  // ── 确认删除，调用 Server Action ─────────────────────────────
  const handleConfirmDelete = useCallback(async () => {
    if (!selectedVisit) return;
    setDeleting(true);
    try {
      const result = await deleteVisit(selectedVisit.id);
      if (result.success) {
        toast.success(`「${selectedVisit.restaurant_name}」已删除`);
        closePanel();
        onDeleteSuccess();
      } else {
        toast.error("删除失败", { description: result.error });
      }
    } catch (err) {
      console.error("[deleteVisit]", err);
      toast.error("网络异常，请稍后重试");
    } finally {
      setDeleting(false);
    }
  }, [selectedVisit, closePanel, onDeleteSuccess]);

  // ── 渲染 ─────────────────────────────────────────────────────
  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />

      {/* 顶部搜索栏 */}
      <div className="absolute left-4 right-4 top-4 z-10">
        <div className="relative flex items-center">
          <Search className="absolute left-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={handleKeywordChange}
            onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
            placeholder="搜索餐厅、地点…"
            className="h-11 rounded-2xl border-0 bg-background pl-9 pr-9 shadow-md focus-visible:ring-1"
          />
          {keyword && (
            <button
              onClick={handleClearKeyword}
              className="absolute right-3 text-muted-foreground"
              aria-label="清空搜索"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {showSuggestions && suggestions.length > 0 && (
          <ul className="mt-1 max-h-60 overflow-y-auto rounded-2xl bg-background shadow-md">
            {suggestions.map((tip, idx) => (
              <li key={`${tip.id ?? tip.name}-${idx}`}>
                <button
                  onClick={() => handleSuggestionSelect(tip)}
                  className="flex w-full flex-col px-4 py-3 text-left transition-colors hover:bg-muted active:bg-muted"
                >
                  <span className="text-sm font-medium">{tip.name}</span>
                  {tip.district && (
                    <span className="text-xs text-muted-foreground">
                      {tip.district}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 底部悬浮操作栏（有临时图钉时出现） */}
      <div
        className={cn(
          "absolute bottom-[4.5rem] left-4 right-4 z-10",
          "flex gap-3 transition-all duration-200",
          hasMarker
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0"
        )}
      >
        <button
          onClick={onNavigateToAdd}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-lg transition-transform active:scale-95"
        >
          <CheckCircle2 className="h-4 w-4" />
          在此打卡
        </button>
        <button
          onClick={clearMarker}
          className="flex items-center justify-center gap-2 rounded-2xl border bg-background px-4 py-3 text-sm font-medium shadow-lg transition-transform active:scale-95"
        >
          <Trash2 className="h-4 w-4 text-destructive" />
          清除选点
        </button>
      </div>

      {/* 右下角定位按钮 */}
      <button
        onClick={handleLocate}
        disabled={locating}
        aria-label="定位到当前位置"
        className={cn(
          "absolute right-4 z-10 transition-all duration-200",
          hasMarker ? "bottom-36" : "bottom-20",
          "flex h-11 w-11 items-center justify-center",
          "rounded-full bg-background shadow-md border border-border",
          "transition-transform active:scale-95",
          locating && "opacity-60"
        )}
      >
        <Locate
          className={cn("h-5 w-5 text-foreground", locating && "animate-pulse")}
        />
      </button>

      {/* 打卡记录详情面板（点击大头针弹出） */}
      {selectedVisit && (
        <div
          className="absolute inset-0 z-20"
          onClick={closePanel}
        >
          {/* 半透明蒙层 */}
          <div className="absolute inset-0 bg-black/20" />

          {/* 底部面板（阻止点击穿透） */}
          <div
            className="absolute bottom-[4.5rem] left-0 right-0 rounded-t-2xl bg-background shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 拖拽指示条 + 关闭按钮 */}
            <div className="flex items-center justify-between px-4 pt-3 pb-1">
              <div className="mx-auto h-1 w-10 rounded-full bg-muted" />
              <button
                onClick={closePanel}
                className="absolute right-4 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-muted text-muted-foreground"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 主内容 */}
            <div className="px-4 pb-2">
              {/* 餐厅名 + 评分 */}
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold leading-snug">
                  {selectedVisit.restaurant_name}
                </h2>
                <div className="flex shrink-0 items-center gap-0.5">
                  {[1,2,3,4,5].map((s) => (
                    <Star
                      key={s}
                      className={cn(
                        "h-3.5 w-3.5",
                        s <= selectedVisit.rating
                          ? "fill-amber-400 text-amber-400"
                          : "text-muted-foreground/20"
                      )}
                    />
                  ))}
                </div>
              </div>

              {/* 打卡人 + 日期 */}
              <p className="mt-1 text-xs text-muted-foreground">
                {selectedVisit.author} ·{" "}
                {new Date(selectedVisit.created_at).toLocaleDateString("zh-CN", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>

              {/* 图片 */}
              {selectedVisit.image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selectedVisit.image_url}
                  alt={selectedVisit.restaurant_name}
                  className="mt-3 h-36 w-full rounded-xl object-cover"
                />
              )}

              {/* 评价 */}
              {selectedVisit.review && (
                <p className="mt-3 text-sm leading-relaxed text-foreground/80 line-clamp-3">
                  {selectedVisit.review}
                </p>
              )}
            </div>

            {/* 删除区域 */}
            <div className="border-t px-4 py-3">
              {deleteStep === null && (
                <button
                  onClick={handleDeleteClick}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-destructive/40 py-2.5 text-sm font-medium text-destructive transition-colors active:bg-destructive/5"
                >
                  <Trash2 className="h-4 w-4" />
                  删除此打卡记录
                </button>
              )}

              {deleteStep === "pin" && (
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Lock className="h-3.5 w-3.5" />
                    请输入 PIN 码以继续删除
                  </p>
                  <div className="flex gap-2">
                    <Input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="PIN 码"
                      value={pinInput}
                      autoFocus
                      onChange={(e) => { setPinInput(e.target.value); setPinError(false); }}
                      onKeyDown={(e) => e.key === "Enter" && handlePinSubmit()}
                      className={cn(
                        "h-10 flex-1 text-center tracking-widest",
                        pinError && "border-destructive focus-visible:ring-destructive"
                      )}
                    />
                    <Button
                      variant="destructive"
                      size="sm"
                      className="h-10 px-4"
                      disabled={!pinInput}
                      onClick={handlePinSubmit}
                    >
                      验证
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-10 px-3"
                      onClick={() => setDeleteStep(null)}
                    >
                      取消
                    </Button>
                  </div>
                  {pinError && (
                    <p className="text-xs text-destructive">PIN 码错误，请重试</p>
                  )}
                </div>
              )}

              {deleteStep === "confirm" && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    确认删除「<span className="font-medium text-foreground">{selectedVisit.restaurant_name}</span>」？此操作无法撤销。
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="destructive"
                      className="h-10 flex-1"
                      disabled={deleting}
                      onClick={handleConfirmDelete}
                    >
                      {deleting ? (
                        <><Loader2 className="mr-2 h-4 w-4 animate-spin" />删除中…</>
                      ) : (
                        "确认删除"
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      className="h-10 flex-1"
                      disabled={deleting}
                      onClick={() => setDeleteStep(null)}
                    >
                      取消
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 配置错误提示 */}
      {configError && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted/80 px-6">
          <div className="rounded-xl bg-background p-6 text-center shadow-lg">
            <p className="text-sm font-medium text-destructive">{configError}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              前往高德开放平台获取 Key 与安全密钥，填入项目根目录的 .env.local
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
