// Shrink a camera photo in the browser before upload:
// long edge 1000px, JPEG; quality is lowered until it fits well under Firestore's 1MB document limit.
const MAX_EDGE = 1000;
const MAX_CHARS = 900_000; // data URL length (~660KB of image bytes)

export async function compressPhoto(file) {
  if (!file?.type?.startsWith("image/")) throw new Error("請選擇照片檔");
  const img = await loadImage(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // transparent PNGs would turn black in JPEG
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  for (const q of [0.75, 0.6, 0.45, 0.3]) {
    const data = canvas.toDataURL("image/jpeg", q);
    if (data.length <= MAX_CHARS) return { data, w, h };
  }
  throw new Error("照片太大，請換一張");
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("這個檔案無法讀取，請換一張照片（iPhone 的 HEIC 請在相機設定選「最相容」）"));
    };
    img.src = url;
  });
}
