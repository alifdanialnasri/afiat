/**
 * Image preparation for upload (build-spec 2.3): read natural
 * dimensions, downscale the long edge to 1600 px as JPEG 0.85 (the browser
 * applies EXIF orientation itself). The image stays in memory only - the returned data
 * URL is dropped by the caller after the request.
 */

const MAX_LONG_EDGE = 1600;
const JPEG_QUALITY = 0.85;

export type PreparedImage = {
  dataUrl: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
};

export function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not load the photo"));
    };
    img.src = url;
  });
}

/**
 * Downscale to a 1600 px long edge JPEG.
 *
 * Browsers already apply EXIF orientation when decoding an image:
 * naturalWidth/naturalHeight are the ORIENTED size and drawImage draws the
 * oriented pixels. So we must NOT rotate again (doing so turned iPhone
 * portrait photos, which carry orientation 6, into a blank sideways image).
 */
export async function prepareForUpload(
  file: File,
  confirmSmall = false
): Promise<PreparedImage> {
  const img = await loadImage(file);
  const width = img.naturalWidth;
  const height = img.naturalHeight;

  if (!confirmSmall && Math.min(width, height) < 400) {
    throw new TooSmallError(width, height);
  }

  const scale = Math.min(1, MAX_LONG_EDGE / Math.max(width, height));
  const target = {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };

  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.drawImage(img, 0, 0, target.width, target.height);

  const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  return {
    dataUrl,
    width: target.width,
    height: target.height,
    originalWidth: width,
    originalHeight: height,
  };
}

export class TooSmallError extends Error {
  constructor(
    readonly width: number,
    readonly height: number
  ) {
    super("photo too small");
    this.name = "TooSmallError";
  }
}
