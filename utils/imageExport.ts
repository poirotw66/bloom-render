/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Convert image sources to downloadable blobs in PNG / JPEG / WebP.
 */

export type ImageExportFormat = 'png' | 'jpeg' | 'webp';

export const IMAGE_EXPORT_MIME: Record<ImageExportFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

export const IMAGE_EXPORT_EXTENSION: Record<ImageExportFormat, string> = {
  png: 'png',
  jpeg: 'jpg',
  webp: 'webp',
};

export function extensionForFormat(format: ImageExportFormat): string {
  return IMAGE_EXPORT_EXTENSION[format];
}

export function withExtension(fileName: string, format: ImageExportFormat): string {
  const base = fileName.replace(/\.[a-z0-9]+$/i, '');
  return `${base}.${extensionForFormat(format)}`;
}

/**
 * Rasterize `source` to a Blob in the requested format.
 * Quality applies to jpeg/webp (0–1); ignored for png.
 */
export async function exportImageBlob(
  source: string | Blob,
  format: ImageExportFormat = 'png',
  quality: number = 0.92,
): Promise<Blob> {
  if (format === 'png' && source instanceof Blob && source.type === 'image/png') {
    return source;
  }

  const { processImage } = await import('./imageEngine');
  const input =
    typeof source === 'string'
      ? await fetch(source).then((response) => {
          if (!response.ok) throw Error('Failed to load image for export');
          return response.blob();
        })
      : source;
  return (await processImage(input, { format, quality: Math.min(1, Math.max(0.1, quality)) })).blob;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadImageAs(
  source: string | Blob,
  fileName: string,
  format: ImageExportFormat = 'png',
  quality: number = 0.92,
): Promise<void> {
  const blob = await exportImageBlob(source, format, quality);
  triggerBlobDownload(blob, withExtension(fileName, format));
}
