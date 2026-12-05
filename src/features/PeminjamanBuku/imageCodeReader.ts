/**
 * Decode a screenshot/photo locally, without uploading it or using OCR.
 * html5-qrcode handles the main attempt. Native BarcodeDetector (when present)
 * and bounded, overlapping image crops rescue small QR codes in screenshots.
 */
type ScanFileReader = { scanFile: (file: File, showImage?: boolean) => Promise<string> };
type BarcodeResult = { rawValue: string };
type ImageSource = Blob | HTMLCanvasElement;
type NativeReader = { detect: (image: ImageSource) => Promise<BarcodeResult[]> };
type NativeReaderConstructor = {
  new (options: { formats: string[] }): NativeReader;
  getSupportedFormats?: () => Promise<string[]>;
};
type Crop = {
  name: string; x: number; y: number; width: number; height: number; contrast?: boolean;
};

const FORMATS = ["qr_code", "code_128"];
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 10_000;
const CROP_MAX_EDGE = 1_400;

export function imageScanErrorMessage(reason?: "format" | "size" | "unreadable"): string {
  if (reason === "size") {
    return "Foto terlalu besar (maksimal 12 MB). Potong bagian QR atau simpan sebagai PNG/JPG/WEBP lalu coba lagi.";
  }
  if (reason === "format") {
    return "Gunakan gambar QR/barcode dalam format PNG, JPG, atau WEBP. File PDF dan HEIC tidak didukung.";
  }
  if (reason === "unreadable") {
    return "Gambar tidak dapat dibuka. Coba simpan ulang foto sebagai PNG atau JPG.";
  }
  return "Kode QR/barcode belum terbaca. Coba screenshot QR asli atau potong foto agar kode lebih besar, " +
    "tajam, serta punya tepian putih. Jika masih gagal, gunakan webcam atau masukkan kode LSU-/LSL-/LSB- secara manual.";
}

/** Overlapping regions rescue codes anywhere on a large screenshot. */
export function planImageCrops(width: number, height: number): Crop[] {
  if (!Number.isFinite(width) || !Number.isFinite(height) ||
      width <= 0 || height <= 0) return [];
  const make = (name: string, x: number, y: number, w: number, h: number, contrast = false): Crop => ({
    name,
    x: Math.round(width * x), y: Math.round(height * y),
    width: Math.max(1, Math.round(width * w)),
    height: Math.max(1, Math.round(height * h)),
    ...(contrast ? { contrast: true } : {})
  });
  return [
    make("center", .17, .17, .66, .66),
    make("top-left", 0, 0, .78, .78),
    make("top-right", .22, 0, .78, .78),
    make("bottom-left", 0, .22, .78, .78),
    make("bottom-right", .22, .22, .78, .78),
    make("high-contrast", .14, .14, .72, .72, true)
  ];
}

async function browserDetector(): Promise<NativeReader | null> {
  if (typeof window === "undefined") return null;
  const constructor = (window as Window & { BarcodeDetector?: NativeReaderConstructor }).BarcodeDetector;
  if (!constructor) return null;
  try {
    const formats = constructor.getSupportedFormats
      ? FORMATS.filter(f => true) // narrowed by supported formats below
      : FORMATS;
    const supported = constructor.getSupportedFormats
      ? await constructor.getSupportedFormats() : formats;
    const valid = formats.filter(f => supported.includes(f));
    return valid.length ? new constructor({ formats: valid }) : null;
  } catch {
    return null; // Experimental API missing or disabled; ZXing still runs.
  }
}

async function nativeRead(reader: NativeReader | null, source: ImageSource): Promise<string | null> {
  if (!reader) return null;
  try {
    const found = await reader.detect(source);
    return found.find(item => typeof item.rawValue === "string" && item.rawValue.trim())?.rawValue.trim() ?? null;
  } catch {
    return null;
  }
}

async function imageToPngCrop(bitmap: ImageBitmap, crop: Crop, native: NativeReader | null) {
  const factor = Math.min(2, CROP_MAX_EDGE / Math.max(crop.width, crop.height));
  const drawWidth = Math.max(1, Math.round(crop.width * factor));
  const drawHeight = Math.max(1, Math.round(crop.height * factor));
  const pad = Math.max(14, Math.round(Math.min(drawWidth, drawHeight) * 0.035));
  const canvas = document.createElement("canvas");
  canvas.width = drawWidth + pad * 2;
  canvas.height = drawHeight + pad * 2;
  try {
    const context = canvas.getContext("2d", { willReadFrequently: Boolean(crop.contrast) });
    if (!context) return { nativeCode: null, file: null };
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = false;
    context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height,
      pad, pad, drawWidth, drawHeight);
    if (crop.contrast) {
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const gray = .299 * pixels.data[i] + .587 * pixels.data[i + 1] +
          .114 * pixels.data[i + 2];
        const value = gray > 155 ? 255 : 0;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
      }
      context.putImageData(pixels, 0, 0);
    }
    const nativeCode = await nativeRead(native, canvas);
    if (nativeCode) return { nativeCode, file: null };
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
    return {
      nativeCode: null,
      file: blob ? new File([blob], "ls-scan-" + crop.name + ".png", { type: "image/png" }) : null
    };
  } finally {
    // Release potentially large canvas backing stores after decoding.
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Returns the raw decoded text; caller must check the expected LSU/LSL/LSB kind. */
export async function readImageCode(file: File, scanner: ScanFileReader): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error(imageScanErrorMessage("format"));
  }
  if (!file.size || file.size > MAX_IMAGE_BYTES) {
    throw new Error(imageScanErrorMessage("size"));
  }

  const native = await browserDetector();
  const nativeOriginal = await nativeRead(native, file);
  if (nativeOriginal) return nativeOriginal;

  // Original full-resolution ZXing scan remains the primary cross-browser path.
  try {
    const raw = (await scanner.scanFile(file, false)).trim();
    if (raw) return raw;
  } catch { /* Fall through to image-region retries. */ }

  if (typeof createImageBitmap !== "function") {
    throw new Error(imageScanErrorMessage());
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(imageScanErrorMessage("unreadable"));
  }
  try {
    if (bitmap.width > MAX_IMAGE_DIMENSION || bitmap.height > MAX_IMAGE_DIMENSION) {
      throw new Error(imageScanErrorMessage("size"));
    }
    for (const crop of planImageCrops(bitmap.width, bitmap.height)) {
      try {
        const attempt = await imageToPngCrop(bitmap, crop, native);
        if (attempt.nativeCode) return attempt.nativeCode;
        if (!attempt.file) continue;
        const raw = (await scanner.scanFile(attempt.file, false)).trim();
        if (raw) return raw;
      } catch {
        // A corrupt/cropped image may fail one decoder; keep trying other regions.
      }
    }
    throw new Error(imageScanErrorMessage());
  } finally {
    bitmap.close();
  }
}
