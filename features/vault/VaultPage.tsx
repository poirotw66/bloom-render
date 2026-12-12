import { lazy, Suspense, useEffectEvent, useCallback, useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { triggerBlobDownload } from '../../utils/imageExport';
import { listCharacters } from '../../utils/characterProfiles';
import { checkpoint } from '../../utils/checkpoints';
import { draftsForBackup, restore, seal, snapshot, unseal, wipe } from './snapshot';
import { latest, upload, download, type Revision, type Access } from './remote';
import '../workshop/workshop.css';

const Profiles = lazy(() => import('../../components/CharacterProfiles'));
export default function VaultPage() {
  const navigate = useNavigate();
  const { language, t } = useLanguage(),
    zh = language === 'zh-TW',
    l = useCallback((a: string, b: string) => (zh ? b : a), [zh]);
  const [status, report] = useState(''),
    [error, fail] = useState(''),
    [busy, lock] = useState(false);
  const [revision, remount] = useState(0);
  const [summary, show] = useState(''),
    [usage, meter] = useState(0);
  const [pass, password] = useState(''),
    [gallery, include] = useState(false);
  const [mode, select] = useState<'local' | Access['mode']>('local'),
    [token, authorize] = useState(''),
    [path, edit] = useState('/dav/studio.bloom');
  const [known, record] = useState<Revision | null>(),
    [minutes, schedule] = useState(0);
  const controller = useRef<AbortController | null>(null),
    hash = useRef('');
  const ready = pass.length >= 12,
    cloud = mode !== 'local' && !!token.trim();
  const inspect = useCallback(async () => {
    const [drafts, profiles, storage] = await Promise.all([
      draftsForBackup(),
      listCharacters(),
      navigator.storage?.estimate?.(),
    ]);
    const { usage = 0, quota = 0 } = storage ?? {};
    meter(quota ? Math.ceil((usage * 100) / quota) : 0);
    show(
      drafts.length +
        l(' drafts · ', ' 份草稿 · ') +
        profiles.length +
        l(' characters', ' 個角色') +
        (quota
          ? ' · ' + (usage / 1048576).toFixed(1) + ' / ' + Math.round(quota / 1048576) + ' MiB'
          : ''),
    );
  }, [l]);
  useEffect(() => {
    void inspect().catch(() => fail(l('Storage unavailable', '儲存空間無法使用')));
    return () => controller.current?.abort();
  }, [inspect, l]);
  function reset() {
    record(undefined);
    schedule(0);
    hash.current = '';
    report('');
    fail('');
  }
  async function run(
    action: 'save' | 'restore' | 'check' | 'pull' | 'push' | 'auto' | 'clear' | 'wipe',
    input?: File,
  ) {
    if (controller.current) return;
    const online = ['push', 'auto', 'pull', 'check'].includes(action);
    if (online && (!cloud || !navigator.onLine)) {
      report(l('Offline. Scheduled uploads resume on reconnect.', '離線中，排程會在連線後繼續。'));
      return;
    }
    if (
      action === 'wipe' &&
      !confirm(
        l(
          'Permanently delete all local BloomRender photos, projects, history, keys and settings? Close other tabs first.',
          '永久刪除本機所有 BloomRender 照片、專案、紀錄、金鑰和設定？請先關閉其他分頁。',
        ),
      )
    )
      return;
    if (
      action === 'push' &&
      mode === 'dav' &&
      known &&
      !confirm(l('Replace the remote WebDAV backup?', '取代 WebDAV 上的備份？'))
    )
      return;
    if (
      ['pull', 'restore'].includes(action) &&
      !confirm(
        l(
          'Import drafts and characters as new copies and merge any included gallery?',
          '以新副本匯入草稿和角色，並合併備份中的作品？',
        ),
      )
    )
      return;
    const task = new AbortController();
    controller.current = task;
    const { signal } = task;
    const access: Access = { mode: mode === 'drive' ? 'drive' : 'dav', token, path, signal };
    lock(true);
    report('');
    fail('');
    try {
      if (action === 'wipe') {
        await wipe();
        location.replace(new URL(import.meta.env.BASE_URL, location.origin).href);
        return;
      }
      if (action === 'clear') {
        await Promise.all([
          checkpoint('workshop', null),
          checkpoint('flows', null),
          checkpoint('id-batch', null),
        ]);
        await inspect();
      }
      if (action === 'check') {
        schedule(0);
        record(undefined);
        record(await latest(access));
      }
      if (action === 'pull' || action === 'restore') {
        const file = input ?? (await download(access, known!));
        const plain = await unseal(file, pass);
        signal.throwIfAborted();
        const count = await restore(plain);
        schedule(0);
        remount((n) => n + 1);
        await inspect();
        report(l('Items processed · ', '已處理項目 · ') + count);
        return;
      }
      if (['push', 'auto', 'save'].includes(action)) {
        const data = await snapshot(gallery);
        const digest = Array.from(
          new Uint8Array(await crypto.subtle.digest('SHA-256', await data.arrayBuffer())),
        ).join('-');
        if (action === 'auto' && hash.current === digest) {
          report(l('No local changes', '本機沒有變更'));
          return;
        }
        const file = await seal(data, pass);
        signal.throwIfAborted();
        if (action === 'save') triggerBlobDownload(file, 'BloomRender-' + Date.now() + '.bloom');
        else if (known !== undefined) {
          record(await upload(access, file, known));
          hash.current = digest;
        }
      }
      report(l('Done · ', '完成 · ') + new Date().toLocaleTimeString());
    } catch (e) {
      schedule(0);
      const reason = e instanceof Error ? e.message : '';
      if (online) record(undefined);
      const messages: Record<string, string> = {
        conflict: l(
          'Remote changed. Check again and import a copy before uploading.',
          '遠端已變更。請重新檢查並先匯入副本。',
        ),
        empty: l('No data selected for backup.', '無可備份的資料。'),
        etag: l('WebDAV must provide a strong ETag.', 'WebDAV 需提供強式 ETag。'),
        blocked: l('Close other tabs and retry.', '請關閉其他分頁後重試。'),
        endpoint: l('Use a same-origin .bloom path.', '請使用同源 .bloom 路徑。'),
      };
      fail(
        messages[reason] ??
          l(
            'Failed. Check password, file size, space and connection. ',
            '失敗，請檢查密碼、檔案大小、空間與連線。',
          ) + (reason.startsWith('HTTP ') ? reason : ''),
      );
    } finally {
      controller.current = null;
      lock(false);
    }
  }
  const autoUpload = useEffectEvent(() => void run('auto'));
  useEffect(() => {
    if (!minutes) return;
    const sync = () => autoUpload();
    const timer = setInterval(sync, minutes * 60000);
    window.addEventListener('online', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', sync);
    };
  }, [minutes]);
  return (
    <section className="workshop">
      <header>
        <div>
          <h1>{t('history.type.vault')}</h1>
          <p>{summary}</p>
        </div>
        <div className="ws-row">
          <Link to="/drafts">{l('Manage drafts', '管理草稿')}</Link>
          <Link to="/history">{l('Manage gallery', '管理作品')}</Link>
        </div>
      </header>
      {usage > 0 && (
        <progress
          aria-label={l('Browser storage usage', '瀏覽器儲存空間用量')}
          className="w-full"
          value={usage}
          max={100}
        />
      )}
      {usage >= 80 && (
        <p role="alert">
          {l(
            'Storage nearly full. Export a backup before clearing data.',
            '儲存空間將滿，請先備份再清理。',
          )}
        </p>
      )}
      <fieldset disabled={busy} className="ws-results">
        <div className="ws-options">
          <h2>{l('Encrypted backup', '加密備份')}</h2>
          <p>
            {l(
              'Drafts and characters · 256 MiB limit. Excludes keys, settings and interrupted tasks. Forgotten passwords cannot be recovered.',
              '包含草稿和角色，上限 256 MiB。不含金鑰、設定與中斷任務。忘記密碼無法還原。',
            )}
          </p>
          <label>
            {l('Password · 12+ characters', '密碼 · 至少 12 字元')}
            <input
              className="block w-full rounded-lg border p-3 bg-transparent"
              type="password"
              autoComplete="new-password"
              value={pass}
              onChange={(e) => {
                password(e.target.value);
                reset();
              }}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={gallery}
              onChange={(e) => {
                include(e.target.checked);
                reset();
              }}
            />{' '}
            {l('Include gallery and source photos', '包含作品與原圖')}
          </label>
          <div className="ws-row">
            <button className="ws-primary" disabled={!ready} onClick={() => void run('save')}>
              {l('Export encrypted file', '匯出加密檔')}
            </button>
            <label className="ws-upload">
              {l('Restore file', '還原檔案')}
              <input
                className="sr-only"
                type="file"
                accept=".bloom"
                disabled={!ready}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void run('restore', f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
        <div className="ws-options">
          <h2>{l('Sync across devices', '跨裝置同步')}</h2>
          <label>
            {l('Destination', '目的地')}
            <select
              value={mode}
              onChange={(e) => {
                select(e.target.value as typeof mode);
                authorize('');
                reset();
              }}
            >
              <option value="local">{l('Local only', '僅本機')}</option>
              <option value="dav">WebDAV</option>
              <option value="drive">Google Drive</option>
            </select>
          </label>
          {mode !== 'local' && (
            <>
              <p>
                {mode === 'drive'
                  ? l(
                      'Use a drive.appdata OAuth token. Each upload keeps a separate version.',
                      '使用 drive.appdata OAuth 權杖。每次上傳保留獨立版本。',
                    )
                  : l(
                      'Same-origin WebDAV proxy required. Upload replaces the previous backup.',
                      '需同源 WebDAV 代理。上傳會取代先前的備份。',
                    )}
              </p>
              {mode === 'dav' && (
                <label>
                  WebDAV
                  <input
                    className="w-full"
                    type="text"
                    value={path}
                    onChange={(e) => {
                      edit(e.target.value);
                      reset();
                    }}
                  />
                </label>
              )}
              <label>
                {l('Bearer token · this page only', 'Bearer 權杖 · 僅本頁使用')}
                <input
                  className="block w-full rounded-lg border p-3 bg-transparent"
                  type="password"
                  autoComplete="off"
                  value={token}
                  onChange={(e) => {
                    authorize(e.target.value);
                    reset();
                  }}
                />
              </label>
              <button disabled={!cloud} onClick={() => void run('check')}>
                {l('Check remote', '檢查遠端')}
              </button>
              {known !== undefined && (
                <>
                  <p className="break-all">{known?.label ?? l('No remote backup', '遠端無備份')}</p>
                  <div className="ws-row">
                    <button disabled={!ready} onClick={() => void run('push')}>
                      {l('Upload backup', '上傳備份')}
                    </button>
                    <button disabled={!ready || !known} onClick={() => void run('pull')}>
                      {l('Import remote copy', '匯入遠端副本')}
                    </button>
                  </div>
                  <label>
                    {l('Auto-upload while open (minutes)', '本頁開啟時自動上傳（分鐘）')}
                    <select
                      disabled={!ready}
                      value={minutes}
                      onChange={(e) => {
                        const m = Number(e.target.value);
                        if (
                          !m ||
                          confirm(
                            l(
                              'Automatically upload local changes and replace the current WebDAV backup if applicable?',
                              '自動上傳本機變更，並在使用 WebDAV 時取代目前備份？',
                            ),
                          )
                        )
                          schedule(m);
                      }}
                    >
                      <option value={0}>{l('Off', '關閉')}</option>
                      {[15, 30, 60].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </>
          )}
        </div>
      </fieldset>
      <p role="status" className="my-5">
        {busy ? l('Working…', '處理中…') : status}
      </p>
      {error && <p role="alert">{error}</p>}
      <Suspense fallback={<progress />}>
        <Profiles
          key={revision}
          disabled={busy}
          onUse={(toolImage) => navigate('/quality', { state: { toolImage } })}
        />
      </Suspense>
      <hr />
      <div className="ws-row mt-6">
        <button disabled={busy} onClick={() => void run('clear')}>
          {l('Clear batch and flow progress', '清除批次與流程進度')}
        </button>
        <button disabled={busy} onClick={() => void run('wipe')}>
          {l('Delete all local data', '刪除所有本機資料')}
        </button>
      </div>
    </section>
  );
}
