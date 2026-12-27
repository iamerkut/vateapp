import type { ImgHTMLAttributes } from 'react';
import { usePhoto } from '../native';

/** An image from the API; `path` is the address after /api. */
export function Photo({
  path,
  onError,
  ...props
}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onError'> & {
  path: string;
  onError?: () => void;
}) {
  const src = usePhoto(path, onError);
  return src ? <img {...props} src={src} onError={onError} /> : null;
}
