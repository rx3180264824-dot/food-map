// 高德地图 JS API v2 全局类型声明（按需补充）
declare namespace AMap {
  // ── 基础类型 ──────────────────────────────────────────────
  type LngLat = [number, number];

  interface LngLatObj {
    lng: number;
    lat: number;
    getLng(): number;
    getLat(): number;
  }

  // ── Map ───────────────────────────────────────────────────
  interface MapOptions {
    center?: LngLat;
    zoom?: number;
    doubleClickZoom?: boolean;
    [key: string]: unknown;
  }

  interface MapsEvent<T = unknown> {
    lnglat: LngLatObj;
    target: T;
    type: string;
  }

  class Map {
    constructor(container: HTMLElement | string, options?: MapOptions);
    panTo(position: LngLat): void;
    setZoom(zoom: number): void;
    getZoom(): number;
    getCenter(): LngLatObj;
    setFitView(overlays?: unknown[]): void;
    add(overlay: unknown): void;
    remove(overlay: unknown): void;
    on(event: string, handler: (e: MapsEvent) => void): void;
    off(event: string, handler: (e: MapsEvent) => void): void;
    destroy(): void;
  }

  // ── Marker ────────────────────────────────────────────────
  interface MarkerOptions {
    position: LngLat | LngLatObj;
    map?: Map;
    animation?: string;
    /** 自定义 HTML 内容（传入后不再显示默认蓝色水滴图标） */
    content?: string | HTMLElement;
    /** 锚点位置，决定 content 的哪个点对准坐标 */
    anchor?:
      | "top-left" | "top-center" | "top-right"
      | "middle-left" | "center" | "middle-right"
      | "bottom-left" | "bottom-center" | "bottom-right";
    [key: string]: unknown;
  }

  class Marker {
    constructor(options: MarkerOptions);
    setPosition(position: LngLat | LngLatObj): void;
    getPosition(): LngLatObj;
    setMap(map: Map | null): void;
    on(event: string, handler: (e?: MapsEvent) => void): void;
    off(event: string, handler: (e?: MapsEvent) => void): void;
  }

  // ── AutoComplete ──────────────────────────────────────────
  interface AutoCompleteTip {
    name: string;
    district: string;
    adcode: string;
    location?: LngLatObj;
    id?: string;
  }

  interface AutoCompleteOptions {
    input?: string;
    city?: string;
    [key: string]: unknown;
  }

  interface AutoCompleteResult {
    tips: AutoCompleteTip[];
    info: string;
  }

  class AutoComplete {
    constructor(options?: AutoCompleteOptions);
    search(
      keyword: string,
      callback: (status: string, result: AutoCompleteResult) => void
    ): void;
  }

  // ── PlaceSearch ───────────────────────────────────────────
  interface PlaceSearchPoi {
    name: string;
    location: LngLatObj;
    address: string;
    id: string;
  }

  interface PlaceSearchResult {
    poiList?: {
      pois: PlaceSearchPoi[];
    };
    info: string;
  }

  interface PlaceSearchOptions {
    city?: string;
    pageSize?: number;
    pageIndex?: number;
    [key: string]: unknown;
  }

  class PlaceSearch {
    constructor(options?: PlaceSearchOptions);
    search(
      keyword: string,
      callback: (status: string, result: PlaceSearchResult) => void
    ): void;
  }
}
