\\# 美食地图 Web App 设计文档







\\## 1. 架构选型



\\- 前端框架：Next.js (App Router), React, Tailwind CSS



\\- UI 组件库：shadcn/ui (Lucide Icons)



\\- 地图服务：高德地图 JS API (@amap/amap-jsapi-loader)



\\- 数据库：Cloudflare D1 (用于存储打卡记录)



\\- 对象存储：Cloudflare R2 (用于存储图片)



\\- 部署：Cloudflare Pages (通过 Wrangler)







\\## 2. 核心功能与交互



\\- \\\*\\\*纯移动端优先设计\\\*\\\*，底部拥有固定导航栏（地图 / 打卡+号 / 列表）。



\\- \\\*\\\*极简权限控制\\\*\\\*：无后端 Auth。前端拦截打卡操作，要求输入 PIN 码（硬编码为 1234）。正确后写入 localStorage 保持免密。打卡人从固定的数组 `\\\['张三', '李四', '王五']` 中单选。



\\- \\\*\\\*图片压缩\\\*\\\*：上传到 R2 前，必须使用纯前端技术（如 Canvas）将图片压缩到 1MB 以内。







\\## 3. 数据库结构 (D1)



表名：`visits`



字段：`id` (主键), `author` (发布者), `restaurant\\\_name` (餐厅名), `rating` (评分1-5), `review` (评价), `image\\\_url` (R2图片链接), `lat` (纬度), `lng` (经度), `created\\\_at` (创建时间)。

