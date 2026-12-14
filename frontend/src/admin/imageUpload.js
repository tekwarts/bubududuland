// Shrink product photos in the browser before upload.
//
// Phone photos are often 5–12 MB, but the API (a Vercel Function) only accepts
// request bodies up to 4.5 MB. Resizing to at most 1600 px and re-encoding as
// WebP typically yields 150–500 KB with no visible loss at product-card sizes,
// and makes the shop load faster for shoppers too.

const MAX_EDGE = 1600;
const QUALITY = 0.86;
const UPLOAD_LIMIT_BYTES = 4 * 1024 * 1024;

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
      reject(new Error("That file doesn't look like an image we can read."));
    };
    img.src = url;
  });
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Returns a File ready for upload: resized/re-encoded when that helps,
 * the original otherwise. Animated GIFs are passed through untouched.
 */
export async function compressImage(file) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose a PNG, JPG, WEBP or GIF image.");
  }
  if (file.type === "image/gif") {
    if (file.size > UPLOAD_LIMIT_BYTES) throw new Error("GIFs must be under 4 MB.");
    return file;
  }

  const img = await loadImage(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.round(img.naturalWidth * scale);
  const height = Math.round(img.naturalHeight * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").drawImage(img, 0, 0, width, height);

  // Safari < 14 can't encode WebP and silently returns PNG; fall back to JPEG then.
  let blob = await toBlob(canvas, "image/webp", QUALITY);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", QUALITY);
  if (!blob) throw new Error("Couldn't process that image.");

  if (blob.size >= file.size && file.size <= UPLOAD_LIMIT_BYTES && scale === 1) return file;
  if (blob.size > UPLOAD_LIMIT_BYTES) throw new Error("This image is too large even after resizing.");

  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const base = file.name.replace(/\.[^.]+$/, "") || "photo";
  return new File([blob], `${base}.${ext}`, { type: blob.type });
}
