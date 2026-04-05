/**
 * 纯前端图片压缩工具（Canvas API）
 * 策略：
 *  1. 若图片任意边超过 1920px，先等比缩小到 1920px 以内
 *  2. 以 0.9 起始质量，每轮递减 0.1，直到输出 Blob ≤ maxSizeBytes
 *  3. 质量降到 0.1 仍超限时，再次将尺寸缩小 80% 并重新压缩
 */
export async function compressImage(
  file: File,
  maxSizeBytes = 1024 * 1024 // 默认 1MB
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      compress(img, 1.0, resolve, reject, maxSizeBytes);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("图片加载失败，请更换图片重试"));
    };

    img.src = objectUrl;
  });
}

// 递归压缩：scaleFactor 控制尺寸缩放倍率（首次为 1.0，超限后降到 0.8）
function compress(
  img: HTMLImageElement,
  scaleFactor: number,
  resolve: (blob: Blob) => void,
  reject: (err: Error) => void,
  maxSizeBytes: number,
  quality = 0.9
): void {
  const MAX_DIM = 1920;

  // 计算等比缩放后的尺寸
  let width = img.naturalWidth * scaleFactor;
  let height = img.naturalHeight * scaleFactor;

  if (width > MAX_DIM || height > MAX_DIM) {
    const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  } else {
    width = Math.round(width);
    height = Math.round(height);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    reject(new Error("无法创建 Canvas Context"));
    return;
  }

  // 白色底色（处理透明 PNG 转 JPEG 时背景问题）
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  canvas.toBlob(
    (blob) => {
      if (!blob) {
        reject(new Error("Canvas 导出失败，请重试"));
        return;
      }

      if (blob.size <= maxSizeBytes) {
        // 已满足大小要求
        resolve(blob);
      } else if (quality > 0.1) {
        // 降低质量继续尝试
        compress(img, scaleFactor, resolve, reject, maxSizeBytes, Math.max(quality - 0.1, 0.1));
      } else if (scaleFactor > 0.3) {
        // 质量已到底，缩小尺寸后重新压缩
        compress(img, scaleFactor * 0.8, resolve, reject, maxSizeBytes, 0.9);
      } else {
        // 极限情况：尺寸已很小但仍超限，直接输出（不应发生）
        resolve(blob);
      }
    },
    "image/jpeg",
    quality
  );
}
