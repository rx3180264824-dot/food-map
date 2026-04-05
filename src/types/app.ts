// App 全局共享类型

/** 底部导航 Tab 名称 */
export type TabName = "map" | "add" | "list";

/** 地图上选中的位置信息 */
export interface SelectedLocation {
  lng: number;
  lat: number;
  /** 地点名称（由 POI 搜索填入；手动点图获得坐标时为空） */
  name?: string;
}

/** D1 visits 表单行，字段与 schema.sql 一一对应 */
export interface Visit {
  id: string;
  author: string;
  restaurant_name: string;
  rating: number;
  review: string | null;
  image_url: string | null;
  lat: number;
  lng: number;
  created_at: string;
}
