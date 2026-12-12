import { useState, useEffect } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToolImage } from '../../hooks/useToolImage';
import { processImage } from '../../utils/imageEngine';
import { triggerBlobDownload, type ImageExportFormat } from '../../utils/imageExport';
import { downloadBatchWithZipFallback } from '../../utils/downloadHelpers';
import ContinueWithImage from '../../components/ContinueWithImage';
import { decodeFile } from './decode';
import '../workshop/workshop.css';

type Output = { name: string; blob: Blob; info: string };
function Photo({ file }: { file: Blob }) {
  const [url, set] = useState('');
  useEffect(() => {
    const src = URL.createObjectURL(file);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return <img src={url || undefined} alt="" className="max-h-64 object-contain" />;
}
export default function ConvertPage() {
  const { t, language } = useLanguage(),
    zh = language === 'zh-TW',
    l = (a: string, b: string) => (zh ? b : a);
  const [files, set] = useState<File[]>([]),
    [format, change] = useState<ImageExportFormat>('webp'),
    [quality, tune] = useState(88);
  const [sizes, select] = useState([2048]),
    [outputs, show] = useState<Output[]>([]),
    [busy, lock] = useState(false),
    [error, fail] = useState('');
  const [brightness, light] = useState(0),
    [saturation, color] = useState(1);
  const [meta, info] = useState<string[]>([]);
  useToolImage((file) => set([file]));
  useEffect(() => {
    let live = true;
    info([]);
    show([]);
    fail('');
    void import('exifr').then(async (exif) => {
      for (const file of files) {
        if (!live) return;
        const data = await exif
          .parse(file, {
            pick: [
              'Make',
              'Model',
              'LensModel',
              'Orientation',
              'DateTimeOriginal',
              'ExposureTime',
              'ISO',
              'FNumber',
              'GPSLatitude',
              'GPSLongitude',
              'Artist',
              'Copyright',
            ],
          })
          .catch(() => null);
        if (live)
          info((old) => [
            ...old,
            Object.entries(data ?? {})
              .map(([key, v]) => key + ' · ' + String(v).slice(0, 120))
              .join('\n'),
          ]);
      }
    });
    return () => {
      live = false;
    };
  }, [files]);
  async function convert() {
    lock(true);
    fail('');
    show([]);
    try {
      for (const [i, file] of files.entries()) {
        try {
          const decoded = await decodeFile(file);
          for (const size of sizes) {
            const { blob, width, height, backend } = await processImage(decoded, {
              format,
              saturation,
              brightness,
              quality: quality / 100,
              ...(size ? { maxWidth: size, maxHeight: size } : {}),
            });
            const name =
              i +
              1 +
              '-' +
              file.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_-]/gu, '_') +
              '-' +
              (size || 'full') +
              '.' +
              blob.type.split('/')[1];
            show((old) => [
              ...old,
              {
                blob,
                name,
                info:
                  width +
                  ' × ' +
                  height +
                  ' · ' +
                  Math.ceil(blob.size / 1024) +
                  ' KiB · ' +
                  backend,
              },
            ]);
          }
        } catch {
          fail((old) => old + ' ' + file.name);
        }
      }
    } finally {
      lock(false);
    }
  }
  return (
    <section className="workshop">
      <header>
        <div>
          <h1>{t('history.type.convert')}</h1>
          <p>
            {l(
              'Local conversion strips embedded metadata. RAW and HEIC support depends on camera and codec.',
              '在本機轉檔並移除內嵌資料。RAW 與 HEIC 支援依相機和編碼而異。',
            )}
          </p>
        </div>
      </header>
      <fieldset disabled={busy} className="ws-grid">
        <div className="space-y-4">
          <label className="ws-upload inline-block">
            {l('Select up to 12 photos', '選擇最多 12 張照片')}
            <input
              type="file"
              className="sr-only"
              multiple
              accept="image/*,.heic,.heif,.dng,.cr2,.cr3,.nef,.arw,.raw,.orf,.rw2,.raf,.pef,.srw"
              onChange={(e) => set(Array.from(e.target.files ?? []).slice(0, 12))}
            />
          </label>
          {files.map((file, i) => (
            <details key={i}>
              <summary className="break-all">
                {file.name} · {Math.ceil(file.size / 1024)} KiB · EXIF
              </summary>
              <pre className="whitespace-pre-wrap">
                {meta[i] || l('No readable metadata', '無可讀取的資料')}
              </pre>
            </details>
          ))}
        </div>
        <div className="ws-options">
          <label>
            {l('Format', '輸出格式')}
            <select value={format} onChange={(e) => change(e.target.value as ImageExportFormat)}>
              {['webp', 'jpeg', 'png'].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {format !== 'png' && (
            <label>
              {l('Quality', '品質')} · {quality}%
              <input
                type="range"
                min={10}
                max={100}
                value={quality}
                onChange={(e) => tune(+e.target.value)}
              />
            </label>
          )}
          <label>
            {l('Brightness', '亮度')} · {brightness}
            <input
              type="range"
              min={-1}
              max={1}
              step={0.01}
              value={brightness}
              onChange={(e) => light(+e.target.value)}
            />
          </label>
          <label>
            {l('Saturation', '飽和度')} · {saturation}
            <input
              type="range"
              min={0}
              max={2}
              step={0.01}
              value={saturation}
              onChange={(e) => color(+e.target.value)}
            />
          </label>
          <p>{l('Longest edge (pixels)', '最長邊（像素）')}</p>
          <div className="ws-row">
            {[0, 512, 1080, 1920, 2048, 4096].map((n) => (
              <button
                key={n}
                aria-pressed={sizes.includes(n)}
                onClick={() =>
                  select(sizes.includes(n) ? sizes.filter((v) => v !== n) : [...sizes, n])
                }
              >
                {n || l('Original', '原尺寸')}
              </button>
            ))}
          </div>
          <button
            className="ws-primary"
            disabled={!files.length || !sizes.length}
            onClick={() => void convert()}
          >
            {busy
              ? outputs.length + ' / ' + files.length * sizes.length
              : l('Convert & strip EXIF', '轉檔並移除 EXIF')}
          </button>
        </div>
      </fieldset>
      {error && (
        <p role="alert">
          {l('Could not convert', '無法轉換')} {error}
        </p>
      )}
      {!!outputs.length && (
        <button
          disabled={busy}
          onClick={() =>
            void downloadBatchWithZipFallback({
              sources: outputs.map((o) => o.blob),
              itemFileName: (i) => outputs[i].name,
              zipFileName: 'photos.zip',
            })
          }
        >
          {l('Download ZIP', '下載 ZIP')}
        </button>
      )}
      <div className="ws-results">
        {outputs.map((o) => (
          <article key={o.name}>
            <Photo file={o.blob} />
            <p>{o.info}</p>
            <button onClick={() => triggerBlobDownload(o.blob, o.name)}>{o.name}</button>
            <ContinueWithImage image={o.blob} />
          </article>
        ))}
      </div>
    </section>
  );
}
