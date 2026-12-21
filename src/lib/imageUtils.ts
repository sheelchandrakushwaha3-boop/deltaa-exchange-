/**
 * Compress an uploaded image file client-side into a JPEG base64 data URL
 * strictly bounded below Firestore's 1MB document limit and our 300KB rule cap.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDim = 640,
  quality = 0.78
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image is too large. Please choose a file under 12 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to decode image.'));
    image.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas compression unavailable.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let compressed = canvas.toDataURL('image/jpeg', quality);
  if (compressed.length > 260000) {
    compressed = canvas.toDataURL('image/jpeg', 0.56);
  }
  if (compressed.length > 285000) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(width * 0.72));
    smallCanvas.height = Math.max(1, Math.round(height * 0.72));
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#ffffff';
      sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
      sCtx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
      compressed = smallCanvas.toDataURL('image/jpeg', 0.6);
    }
  }
  if (compressed.length > 295000) {
    throw new Error('Compressed image still exceeds size limit. Please choose a simpler photo.');
  }

  return compressed;
}

export function isSafeImageSrc(src: string | undefined | null): boolean {
  if (!src) return false;
  if (src.startsWith('data:image/')) {
    return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src);
  }
  try {
    const parsed = new URL(src);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
