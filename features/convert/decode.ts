export async function decodeFile(file: File) {
  if (file.size > 128 * 1024 * 1024) throw Error('128 MiB');
  if (/\.(heic|heif)$/i.test(file.name) || /image\/hei[cf]/.test(file.type)) {
    const { heicTo } = await import('heic-to/csp');
    return heicTo({ blob: file, type: 'image/png' });
  }
  if (!/\.(dng|cr2|cr3|nef|arw|raw|orf|rw2|raf|pef|srw)$/i.test(file.name)) return file;
  const { default: LibRaw } = await import('libraw-wasm');
  const raw = new LibRaw();
  const timer = setTimeout(() => raw.dispose(), 60000);
  try {
    await raw.open(new Uint8Array(await file.arrayBuffer()), { outputBps: 8, useCameraWb: true });
    const pixels = await raw.imageData();
    if (!pixels || pixels.bits !== 8 || pixels.width * pixels.height > 64000000) throw Error('RAW');
    const { width, height, data, colors } = pixels;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(width, height);
    for (let i = 0, j = 0; i < image.data.length; i += 4, j += colors) {
      image.data[i] = data[j];
      image.data[i + 1] = data[j + (colors >= 3 ? 1 : 0)];
      image.data[i + 2] = data[j + (colors >= 3 ? 2 : 0)];
      image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('RAW'))), 'image/png'),
    );
  } finally {
    clearTimeout(timer);
    raw.dispose();
  }
}
