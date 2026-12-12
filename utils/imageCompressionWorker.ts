/** @license SPDX-License-Identifier: MIT */
import { processImage, cancelImageJobs } from './imageEngine';

export interface CompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  mimeType?: string;
}

export async function compressImage(file: File, options: CompressionOptions = {}): Promise<File> {
  const { maxWidth = 2048, maxHeight = 2048, quality = 0.85, mimeType = 'image/jpeg' } = options;
  const format = mimeType.split('/')[1];
  if (format !== 'jpeg' && format !== 'png' && format !== 'webp')
    throw Error('Unsupported compression format');
  const { blob } = await processImage(file, { maxWidth, maxHeight, quality, format });
  return new File([blob], file.name.replace(/\.[^.]+$/, `.${format}`), { type: blob.type });
}

export const cleanupWorker = cancelImageJobs;
