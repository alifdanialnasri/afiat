/**
 * Image preparation for upload (build-spec 2.3): read natural
 * dimensions, downscale the long edge to 1600 px as JPEG 0.85, honour
 * EXIF orientation. The image stays in memory only - the returned data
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
 * EXIF orientation (1-8) from a JPEG Blob. Returns 1 when absent or
 * unreadable. We only need the rotation/reflection classes.
 */
export async function readExifOrientation(file: File): Promise<number> {
  if (file.type !== "image/jpeg") return 1;
  const buf = await file.slice(0, 128 * 1024).arrayBuffer();
  const view = new DataView(buf);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return 1;

  let offset = 2;
  while (offset + 4 < view.byteLength) {
    const marker = view.getUint16(offset);
    const size = view.getUint16(offset + 2);
    if (marker === 0xffe1 && offset + 4 + "Exif".length <= view.byteLength) {
      // check "Exif" ASCII
      let isExif = true;
      for (let i = 0; i < 4; i++) {
        if (view.getUint8(offset + 4 + i) !== "Exif".charCodeAt(i)) {
          isExif = false;
          break;
        }
      }
      if (isExif) {
        const tiff = offset + 4 + 6; // skip "Exif\0\0"
        const bigEndian = view.getUint16(tiff) === 0x4d4d;
        const ifdOffset = view.getUint32(tiff + 4, !bigEndian);
        const entries = view.getUint16(tiff + ifdOffset, !bigEndian);
        for (let i = 0; i < entries; i++) {
          const entry = tiff + ifdOffset + 2 + i * 12;
          if (view.getUint16(entry, !bigEndian) === 0x0112) {
            const orientation = view.getUint16(entry + 8, !bigEndian);
            return orientation >= 1 && orientation <= 8 ? orientation : 1;
          }
        }
      }
    }
    if ((marker & 0xff00) !== 0xff00 || size <= 0) break;
    offset += 2 + size;
  }
  return 1;
}

/** Output dimensions after applying EXIF orientation. */
export function orientedSize(
  width: number,
  height: number,
  orientation: number
): { width: number; height: number } {
  return orientation >= 5 && orientation <= 8
    ? { width: height, height: width }
    : { width, height };
}

/**
 * Downscale to a 1600 px long edge JPEG, applying EXIF orientation.
 * The source image element is drawn with transform per orientation.
 */
export async function prepareForUpload(
  file: File,
  confirmSmall = false
): Promise<PreparedImage> {
  const img = await loadImage(file);
  const orientation = await readExifOrientation(file);
  const oriented = orientedSize(img.naturalWidth, img.naturalHeight, orientation);

  if (!confirmSmall && Math.min(oriented.width, oriented.height) < 400) {
    throw new TooSmallError(oriented.width, oriented.height);
  }

  const scale = Math.min(1, MAX_LONG_EDGE / Math.max(oriented.width, oriented.height));
  const target = {
    width: Math.max(1, Math.round(oriented.width * scale)),
    height: Math.max(1, Math.round(oriented.height * scale)),
  };

  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  ctx.save();
  applyOrientationTransform(ctx, canvas, orientation, scale);
  ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight);
  ctx.restore();

  const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  return {
    dataUrl,
    width: target.width,
    height: target.height,
    originalWidth: oriented.width,
    originalHeight: oriented.height,
  };
}

/**
 * Canvas transforms per EXIF orientation. The canvas already has the
 * orientation-corrected dimensions (width/height swapped for 5-8).
 */
function applyOrientationTransform(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  orientation: number,
  _scale: number
) {
  switch (orientation) {
    case 2: ctx.transform(-1, 0, 0, 1, canvas.width, 0); break;
    case 3: ctx.transform(-1, 0, 0, -1, canvas.width, canvas.height); break;
    case 4: ctx.transform(1, 0, 0, -1, 0, canvas.height); break;
    // 5-8: the draw is scaled to the swapped canvas, then rotated.
    case 5:
      ctx.translate(canvas.width, 0);
      ctx.rotate(Math.PI / 2);
      break;
    case 6:
      ctx.translate(canvas.width, 0);
      ctx.rotate(Math.PI / 2);
      ctx.scale(1, -1);
      break;
    case 7:
      ctx.translate(0, canvas.height);
      ctx.rotate(-Math.PI / 2);
      break;
    case 8:
      ctx.translate(0, canvas.height);
      ctx.rotate(-Math.PI / 2);
      ctx.scale(-1, 1);
      break;
  }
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
