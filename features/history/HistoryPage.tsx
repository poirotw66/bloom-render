/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useHistoryPage } from '../../hooks/useHistoryPage';
import {
  HISTORY_TYPES,
  type HistoryFilterType,
  matchesHistoryQuery,
} from '../../utils/historyFilters';
import { MAX_HISTORY_ITEMS, historySummary, loadHistoryImages } from '../../utils/historyDb';
import StudioActions from './StudioActions';
import { historyVersions } from '../../utils/historyVersions';
import TaskActivity from '../../components/TaskActivity';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useHistoryLabels, setHistoryLabel, patchHistoryLabels } from '../../utils/historyLabels';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useHistory, type HistoryItem } from '../../hooks/useHistory';
import { downloadBatchWithZipFallback } from '../../utils/downloadHelpers';
import HistoryResultCard from '../../components/HistoryResultCard';
import HistoryResultBrowser from '../../components/HistoryResultBrowser';
import { visibleHistorySelection } from '../../utils/posewearHistorySelection';
import {
  UI_BTN_PRIMARY,
  UI_BTN_SECONDARY,
  UI_BTN_SUCCESS,
  UI_CHIP_ACTIVE,
  UI_CHIP_INACTIVE,
  UI_INPUT,
  UI_PAGE_WIDE,
  UI_SUBTITLE,
  UI_TITLE,
  getPageSurface,
  getTitleAccent,
} from '../../utils/uiClasses';

interface HistoryPageProps {
  onImageSelected: (file: File) => void;
}

const splitTags = (text = '') =>
  text
    .split(/[,，、#]/)
    .map((tag) => tag.trim())
    .filter(Boolean);
const HistoryPage: React.FC<HistoryPageProps> = ({ onImageSelected }) => {
  const { t, language } = useLanguage();
  const { theme } = useTheme();
  const { history, removeFromHistory } = useHistory();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeType, setActiveType] = useState<HistoryFilterType>('all');
  const { labels, failed } = useHistoryLabels();
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [trash, setTrash] = useState(false);
  const [collection, setCollection] = useState('');
  const [model, setModel] = useState('');
  const [tag, setTag] = useState('');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const models = useMemo(
    () =>
      Array.from(
        new Set(
          history
            .map((row) => row.options?.model)
            .filter((value): value is string => typeof value === 'string' && !!value),
        ),
      ).sort(),
    [history],
  );
  const tags = useMemo(
    () =>
      Array.from(new Set([...labels.values()].flatMap((label) => splitTags(label.tags)))).sort(),
    [labels],
  );
  const [family, setFamily] = useState('');
  const collections = useMemo(
    () =>
      Array.from(
        new Set(
          [...labels.values()]
            .map((label) => label.collection?.trim())
            .filter((value): value is string => Boolean(value)),
        ),
      ).sort(),
    [labels],
  );
  const versions = useMemo(() => historyVersions(history), [history]);
  const [limit, setLimit] = useState(24);
  useEffect(
    () => setLimit(24),
    [searchQuery, activeType, favoritesOnly, trash, collection, family, model, tag, from, until],
  );
  const [exporting, setExporting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [exportError, setExportError] = useState(false);
  const exportLock = useRef(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const chinese = language === 'zh-TW';

  const handleExport = async (items = filteredHistory, imagesOnly = false): Promise<void> => {
    if (exportLock.current || !items.length) return;
    const rows = [...items];
    exportLock.current = true;
    setExporting(true);
    setExportError(false);
    try {
      const snapshot = await loadHistoryImages(rows);
      if (imagesOnly) {
        await downloadBatchWithZipFallback({
          sources: snapshot.map((item) => item.blob),
          itemFileName: (index) => `${snapshot[index].type}-${index + 1}.png`,
          zipFileName: `history-selected-${Date.now()}.zip`,
        });
      } else {
        const { downloadHistoryArchive } = await import('../../utils/historyArchive');
        await downloadHistoryArchive(snapshot);
      }
    } catch {
      setExportError(true);
    } finally {
      exportLock.current = false;
      setExporting(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const start = from ? new Date(from + 'T00:00:00').getTime() : -Infinity;
    const end = until ? new Date(until + 'T23:59:59.999').getTime() : Infinity;
    const related = family ? new Set(versions.family(family)) : null;
    return history.filter((item) => {
      if (
        item.timestamp < start ||
        item.timestamp > end ||
        (model && item.options?.model !== model)
      )
        return false;
      if (tag && !splitTags(labels.get(item.id)?.tags).includes(tag)) return false;
      const label = labels.get(item.id);
      if (Boolean(label?.trashedAt) !== trash) return false;
      if (collection && label?.collection?.trim() !== collection) return false;
      if (related && !related.has(item.id)) return false;
      if (favoritesOnly && !label?.favorite) return false;
      const matchesType = activeType === 'all' || item.type === activeType;
      return matchesType && matchesHistoryQuery(item, label, normalizedQuery);
    });
  }, [
    activeType,
    history,
    searchQuery,
    labels,
    favoritesOnly,
    trash,
    collection,
    family,
    versions,
    model,
    tag,
    from,
    until,
  ]);

  const { images, entries, error, retry } = useHistoryPage(filteredHistory, limit);
  const sizeMiB = useMemo(
    () =>
      (
        history.reduce((sum, row) => sum + (row.blob ? historySummary(row).bytes : row.bytes), 0) /
        1048576
      ).toFixed(1),
    [history],
  );
  const resetFilters = () => {
    setModel('');
    setTag('');
    setFrom('');
    setUntil('');
    setFavoritesOnly(false);
    setCollection('');
    setFamily('');
    setActiveType('all');
    setSearchQuery('');
  };
  const visibleIds = filteredHistory.slice(0, limit).map((item) => item.id);
  const selectedVisibleIds = visibleHistorySelection(selectedIds, visibleIds);
  const selectedHistory = filteredHistory.filter((item) => selectedVisibleIds.includes(item.id));
  const selectionKey = JSON.stringify(visibleIds);
  useEffect(() => {
    const visible: string[] = JSON.parse(selectionKey);
    setSelectedIds((current) => {
      const next = visibleHistorySelection(current, visible);
      return next.length === current.length ? current : next;
    });
  }, [selectionKey]);

  const handleDownloadFiltered = async (): Promise<void> => {
    await handleExport(filteredHistory, true);
  };

  const handleEdit = (item: HistoryItem, index: number): void => {
    onImageSelected(
      new File([item.blob], `${item.type}-${index + 1}.png`, { type: item.blob.type }),
    );
  };

  const handleRemove = (itemId: string): void => {
    if (trash) {
      if (
        window.confirm(
          chinese
            ? '永久刪除此作品？無法復原。'
            : 'Permanently delete this work? This cannot be undone.',
        )
      )
        void removeFromHistory(itemId);
    } else if (window.confirm(chinese ? '移至垃圾桶？' : 'Move to trash?'))
      setHistoryLabel(itemId, { trashedAt: Date.now() });
  };

  const handleClearAll = (): void => {
    if (trash) {
      if (
        window.confirm(
          chinese
            ? '永久刪除垃圾桶內所有作品？無法復原。'
            : 'Permanently delete all works in trash? This cannot be undone.',
        )
      )
        void removeFromHistory(
          history.filter((row) => labels.get(row.id)?.trashedAt).map((row) => row.id),
        );
    } else if (window.confirm(chinese ? '將所有作品移至垃圾桶？' : 'Move all works to trash?')) {
      patchHistoryLabels(
        history
          .filter((row) => !labels.get(row.id)?.trashedAt)
          .map((row) => [row.id, { trashedAt: Date.now() }]),
      );
    }
  };

  return (
    <div className={`${UI_PAGE_WIDE} ${getPageSurface(theme)}`}>
      <div className="flex flex-col gap-6 animate-fade-in">
        <div className="space-y-3">
          <p className="text-sm theme-ink-muted">{chinese ? '我的工作室' : 'My studio'}</p>
          <h1 className={UI_TITLE}>
            <span className={getTitleAccent(theme)}>{t('history.title')}</span>
          </h1>
          <p className={UI_SUBTITLE}>{t('history.subtitle')}</p>
        </div>

        <StudioActions zh={chinese} />
        <TaskActivity />
        {history.length === 0 ? (
          <section className="space-y-4 rounded-2xl border theme-border theme-raised px-5 py-12 text-center">
            <h2 className="text-xl font-semibold">{t('history.empty')}</h2>
            <p className="theme-ink-muted">{t('history.empty_description')}</p>
            <Link className={UI_BTN_PRIMARY} to={ROUTES.GENERATE}>
              {t('history.create_first')}
            </Link>
          </section>
        ) : (
          <>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <input
                ref={searchInput}
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                aria-label={t('history.search_placeholder')}
                placeholder={t('history.search_placeholder')}
                className={`w-full lg:max-w-md ${UI_INPUT}`}
              />

              <div className="flex flex-wrap items-center justify-center gap-3">
                {filteredHistory.length > 1 && (
                  <button
                    type="button"
                    onClick={handleDownloadFiltered}
                    disabled={exporting}
                    className={UI_BTN_SUCCESS}
                  >
                    {t('history.batch_download')}
                  </button>
                )}
                {filteredHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleExport()}
                    disabled={exporting}
                    className={`${UI_BTN_SECONDARY} disabled:opacity-50`}
                  >
                    {exporting
                      ? chinese
                        ? '匯出中…'
                        : 'Exporting…'
                      : chinese
                        ? '匯出圖片與配方'
                        : 'Export images and recipes'}
                  </button>
                )}
                <button type="button" onClick={handleClearAll} className={UI_BTN_SECONDARY}>
                  {trash ? (chinese ? '清空垃圾桶' : 'Empty trash') : t('history.clear_all')}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 items-center">
              <button
                className={trash ? UI_CHIP_ACTIVE : UI_CHIP_INACTIVE}
                aria-pressed={trash}
                onClick={() => {
                  resetFilters();
                  setTrash(!trash);
                }}
              >
                {trash ? (chinese ? '返回工作室' : 'Back to studio') : chinese ? '垃圾桶' : 'Trash'}{' '}
                · {history.filter((row) => labels.get(row.id)?.trashedAt).length}
              </button>
              <select
                className={UI_INPUT + ' max-w-xs'}
                value={collection}
                aria-label={chinese ? '作品集' : 'Collection'}
                onChange={(e) => setCollection(e.target.value)}
              >
                <option value="">{chinese ? '所有作品集' : 'All collections'}</option>
                {collections.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
              <datalist id="studio-collections">
                {collections.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
              {family && (
                <button className={UI_CHIP_ACTIVE} onClick={() => setFamily('')}>
                  {chinese ? '顯示所有版本群組' : 'Show all version groups'} ×
                </button>
              )}
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer min-h-11 py-3">
                {chinese ? '日期、模型與標籤' : 'Date, model and tags'}{' '}
                {[from, until, model, tag].filter(Boolean).join(' · ')}
              </summary>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label>
                  {chinese ? '起始日期' : 'From'}
                  <input
                    className={UI_INPUT}
                    type="date"
                    max={until}
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label>
                  {chinese ? '結束日期' : 'Through'}
                  <input
                    className={UI_INPUT}
                    type="date"
                    min={from}
                    value={until}
                    onChange={(e) => setUntil(e.target.value)}
                  />
                </label>
                <label>
                  {chinese ? '模型' : 'Model'}
                  <select
                    className={UI_INPUT}
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                  >
                    <option value="">{chinese ? '全部模型' : 'All models'}</option>
                    {models.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {chinese ? '標籤' : 'Tag'}
                  <select className={UI_INPUT} value={tag} onChange={(e) => setTag(e.target.value)}>
                    <option value="">{chinese ? '全部標籤' : 'All tags'}</option>
                    {tags.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
              </div>
              {filteredHistory.length > 0 && (
                <button className={UI_BTN_SECONDARY + ' mt-3'} onClick={resetFilters}>
                  {t('history.clear_filters')}
                </button>
              )}
            </details>
            {filteredHistory.length > 0 && (
              <div
                className="flex flex-wrap items-center gap-3"
                data-testid="history-selection-toolbar"
              >
                <button
                  type="button"
                  className={UI_BTN_SECONDARY}
                  onClick={() => setSelectedIds(visibleIds)}
                >
                  {chinese ? '全選目前結果' : 'Select visible'}
                </button>
                <button
                  type="button"
                  className={UI_BTN_SECONDARY}
                  disabled={!selectedHistory.length}
                  onClick={() => setSelectedIds([])}
                >
                  {chinese ? '取消全選' : 'Deselect all'}
                </button>
                {selectedHistory.length > 0 && (
                  <>
                    <button
                      className={UI_BTN_SECONDARY}
                      onClick={() =>
                        patchHistoryLabels(
                          selectedHistory.map((row) => [
                            row.id,
                            { trashedAt: trash ? undefined : Date.now() },
                          ]),
                        )
                      }
                    >
                      {trash
                        ? chinese
                          ? '還原勾選'
                          : 'Restore selected'
                        : chinese
                          ? '勾選移至垃圾桶'
                          : 'Trash selected'}
                    </button>
                    {!trash && (
                      <button
                        className={UI_BTN_SECONDARY}
                        onClick={() => {
                          const next = window.prompt(
                            chinese
                              ? '作品集名稱（留白可移出）'
                              : 'Collection name (leave blank to remove)',
                          );
                          if (next !== null)
                            patchHistoryLabels(
                              selectedHistory.map((row) => [row.id, { collection: next.trim() }]),
                            );
                        }}
                      >
                        {chinese ? '移至作品集' : 'Move to collection'}
                      </button>
                    )}
                  </>
                )}
                <span role="status" className="text-sm theme-ink-muted">
                  {chinese
                    ? `已選 ${selectedHistory.length} 項`
                    : `${selectedHistory.length} selected`}
                </span>
                <button
                  type="button"
                  className={UI_BTN_SECONDARY}
                  disabled={exporting || !selectedHistory.length}
                  onClick={() => void handleExport(selectedHistory, true)}
                >
                  {chinese ? '下載勾選圖片' : 'Download selected images'}
                </button>
                <button
                  type="button"
                  className={UI_BTN_SECONDARY}
                  disabled={exporting || !selectedHistory.length}
                  onClick={() => void handleExport(selectedHistory)}
                >
                  {chinese ? '匯出勾選圖片與配方' : 'Export selected images and recipes'}
                </button>
              </div>
            )}
            {filteredHistory.length > 0 && (
              <p className="text-sm theme-ink-muted">
                {chinese
                  ? '配方匯出包含原始照片與參考圖，請妥善保管。舊紀錄可能缺少部分輸入。'
                  : 'Recipe exports include original photos and reference images. Keep them private. Older records may have missing inputs.'}
              </p>
            )}
            {exportError && (
              <p role="alert" className="text-sm text-red-300">
                {chinese ? '匯出失敗，請重試。' : 'Export failed. Please try again.'}
              </p>
            )}

            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                aria-pressed={favoritesOnly}
                onClick={() => setFavoritesOnly(!favoritesOnly)}
                className={favoritesOnly ? UI_CHIP_ACTIVE : UI_CHIP_INACTIVE}
              >
                {chinese ? '我的收藏' : 'Favorites'}
              </button>
              {HISTORY_TYPES.map((type) => {
                const label = type === 'all' ? t('history.filter_all') : t(`history.type.${type}`);
                const isActive = activeType === type;

                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveType(type)}
                    className={isActive ? UI_CHIP_ACTIVE : UI_CHIP_INACTIVE}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <p className="text-sm theme-ink-muted">
              {t('history.count', { count: filteredHistory.length, total: history.length })} ·{' '}
              {sizeMiB} MiB
              <span className="block">
                {chinese
                  ? `此瀏覽器保留最近 ${MAX_HISTORY_ITEMS} 筆一般作品。收藏與垃圾桶不會自動清除。重要作品請另行備份。`
                  : `This browser keeps the latest ${MAX_HISTORY_ITEMS} regular works. Favorites and trash are excluded from automatic cleanup. Back up important work.`}
              </span>
            </p>

            {failed && (
              <p role="alert">
                {chinese
                  ? '無法儲存收藏、作品資訊與垃圾桶狀態，僅本次有效。'
                  : 'Favorites, work details and trash changes could not be saved beyond this session.'}
              </p>
            )}
            {filteredHistory.length === 0 ? (
              <div className="space-y-4 rounded-2xl border theme-border theme-raised px-5 py-12 text-center">
                <p role="status" className="theme-ink-muted">
                  {t('history.no_results')}
                </p>
                <button
                  type="button"
                  className={UI_BTN_SECONDARY}
                  onClick={() => {
                    resetFilters();
                    searchInput.current?.focus();
                  }}
                >
                  {t('history.clear_filters')}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 text-left">
                {error && (
                  <button className={UI_BTN_SECONDARY} onClick={retry}>
                    {chinese ? '重試讀取' : 'Retry loading'}
                  </button>
                )}
                {images.map((item, index) => (
                  <div key={item.id} className="min-w-0">
                    <label className="flex min-h-11 items-center gap-2 px-2 text-sm theme-ink-muted">
                      <input
                        type="checkbox"
                        data-testid={`history-select-${item.id}`}
                        checked={selectedVisibleIds.includes(item.id)}
                        onChange={(event) =>
                          setSelectedIds((current) =>
                            event.target.checked
                              ? [...current, item.id]
                              : current.filter((id) => id !== item.id),
                          )
                        }
                      />
                      {chinese ? `選取結果 ${index + 1}` : `Select result ${index + 1}`}
                    </label>
                    <div className="flex items-center gap-2 mb-2">
                      <button
                        type="button"
                        className={
                          labels.get(item.id)?.favorite ? UI_CHIP_ACTIVE : UI_CHIP_INACTIVE
                        }
                        aria-pressed={!!labels.get(item.id)?.favorite}
                        aria-label={(chinese ? '收藏作品 ' : 'Favorite result ') + (index + 1)}
                        onClick={() =>
                          setHistoryLabel(item.id, { favorite: !labels.get(item.id)?.favorite })
                        }
                      >
                        {labels.get(item.id)?.favorite ? '★' : '☆'} {chinese ? '收藏' : 'Favorite'}
                      </button>
                      <input
                        className={`${UI_INPUT} min-w-0 flex-1`}
                        maxLength={120}
                        aria-label={(chinese ? '作品標籤 ' : 'Tags for result ') + (index + 1)}
                        placeholder={chinese ? '加入標籤，可搜尋' : 'Add searchable tags'}
                        value={labels.get(item.id)?.tags ?? ''}
                        onChange={(event) => setHistoryLabel(item.id, { tags: event.target.value })}
                      />
                    </div>
                    <div className="flex gap-2 mb-2">
                      <input
                        aria-label={(chinese ? '作品名稱 ' : 'Name for result ') + (index + 1)}
                        maxLength={100}
                        placeholder={chinese ? '作品名稱' : 'Work name'}
                        className={UI_INPUT + ' min-w-0 flex-1'}
                        value={labels.get(item.id)?.name ?? ''}
                        onChange={(e) => setHistoryLabel(item.id, { name: e.target.value })}
                      />
                      <input
                        aria-label={(chinese ? '作品集 ' : 'Collection for result ') + (index + 1)}
                        maxLength={60}
                        placeholder={chinese ? '作品集' : 'Collection'}
                        list="studio-collections"
                        className={UI_INPUT + ' min-w-0 flex-1'}
                        value={labels.get(item.id)?.collection ?? ''}
                        onChange={(e) => setHistoryLabel(item.id, { collection: e.target.value })}
                      />
                    </div>
                    {trash && (
                      <button
                        className={UI_BTN_SECONDARY}
                        onClick={() => setHistoryLabel(item.id, { trashedAt: undefined })}
                      >
                        {chinese ? '還原' : 'Restore work'}
                      </button>
                    )}
                    {versions.family(item.id).length > 1 && (
                      <button
                        className={UI_CHIP_INACTIVE}
                        onClick={() => {
                          resetFilters();
                          setFamily(item.id);
                        }}
                      >
                        {chinese ? '相關版本' : 'Related versions'} ·{' '}
                        {versions.parents.has(item.id) && (
                          <>
                            v{versions.family(item.id).indexOf(versions.parents.get(item.id)!) + 1}{' '}
                            →{' '}
                          </>
                        )}
                        v{versions.family(item.id).indexOf(item.id) + 1} /{' '}
                        {versions.family(item.id).length}
                      </button>
                    )}
                    <HistoryResultCard
                      item={item}
                      index={index}
                      onEdit={handleEdit}
                      onRemove={handleRemove}
                      onView={setViewerId}
                    />
                  </div>
                ))}
              </div>
            )}
            {limit < filteredHistory.length && (
              <button className={UI_BTN_SECONDARY} onClick={() => setLimit((n) => n + 24)}>
                {chinese ? '載入更多作品' : 'Load more results'} ({filteredHistory.length - limit})
              </button>
            )}
          </>
        )}
      </div>
      {viewerId && (
        <HistoryResultBrowser
          items={entries}
          initialId={viewerId}
          onClose={() => setViewerId(null)}
        />
      )}
    </div>
  );
};

export default HistoryPage;
