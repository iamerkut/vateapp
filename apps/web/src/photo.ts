import { t } from './i18n';

const SIZE = 640;
const MAX_BYTES = 65536;

/** Center-crops and re-encodes in the browser, which also drops EXIF data such as location. */
export async function photoToJpeg(file: File): Promise<string> {
  const failure = () => new Error(t('Bu fotoğraf açılamadı. JPG veya PNG dene.'));
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw failure();
    });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const context = canvas.getContext('2d');
    if (!side || !context) throw failure();
    context.fillStyle = '#fff';
    context.fillRect(0, 0, SIZE, SIZE);
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE,
    );
    for (const quality of [0.86, 0.78, 0.7, 0.6, 0.5, 0.3]) {
      const data = canvas.toDataURL('image/jpeg', quality).split(',')[1] || '';
      if (data && (data.length * 3) / 4 <= MAX_BYTES) return data;
    }
    throw failure();
  } finally {
    URL.revokeObjectURL(url);
  }
}
