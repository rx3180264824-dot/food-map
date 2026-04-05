-- ================================================================
-- 美食地图 · D1 数据库建表脚本
-- 执行方式：wrangler d1 execute food-map-db --remote --file=schema.sql
-- ================================================================

-- visits 表：记录每一次餐厅打卡
CREATE TABLE IF NOT EXISTS visits (
  -- 主键：使用文本型 UUID，便于前端生成并保持全局唯一性
  id              TEXT      PRIMARY KEY,

  -- 打卡人，从前端固定名单 ['张三', '李四', '王五'] 中单选
  author          TEXT      NOT NULL,

  -- 餐厅名称
  restaurant_name TEXT      NOT NULL,

  -- 评分：1 ~ 5 的整数
  rating          INTEGER   NOT NULL CHECK (rating BETWEEN 1 AND 5),

  -- 文字评价（可为空）
  review          TEXT,

  -- 图片在 R2 中的访问链接（可为空，上传后填入）
  image_url       TEXT,

  -- 地理坐标（高德地图返回的 WGS84 / GCJ-02 经纬度）
  lat             REAL      NOT NULL,
  lng             REAL      NOT NULL,

  -- 创建时间：默认当前 UTC 时间
  created_at      DATETIME  NOT NULL DEFAULT (datetime('now'))
);

-- 常用查询索引：按创建时间倒序分页
CREATE INDEX IF NOT EXISTS idx_visits_created_at ON visits (created_at DESC);

-- 按作者筛选
CREATE INDEX IF NOT EXISTS idx_visits_author ON visits (author);
