/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import TaskActivity from '../../components/TaskActivity';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_HISTORY_ITEMS } from '../../utils/historyDb';
import { useHistoryLabels, setHistoryLabel } from '../../utils/historyLabels';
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

const HISTORY_TYPES = [
  'all',
  'generate',
  'editor',
  'idphoto',
  'portrait',
  'themed',
  'travel',
  'couple',
  'group',
  'tryon',
  'restore',
] as const;

type HistoryFilterType = (typeof HISTORY_TYPES)[number];

function buildHistorySearchText(item: HistoryItem): string {
  return [item.type, ...Object.values(item.options ?? {}).map(String)].join(' ').toLowerCase();
}

const HistoryPage: React.FC<HistoryPageProps> = ({ onImageSelected }) => {
  const { t, language } = useLanguage();
  const { theme } = useTheme();
  const { history, removeFromHistory, clearHistory } = useHistory();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeType, setActiveType] = useState<HistoryFilterType>('all');
  const { labels, failed } = useHistoryLabels();
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [limit, setLimit] = useState(24);
  useEffect(() => setLimit(24), [searchQuery, activeType, favoritesOnly]);
  const [exporting, setExporting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [exportError, setExportError] = useState(false);
  const exportLock = useRef(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const chinese = language === 'zh-TW';

  const handleExport = async (items = filteredHistory, imagesOnly = false): Promise<void> => {
    if (exportLock.current || !items.length) return;
    const snapshot = [...items];
    exportLock.current = true;
    setExporting(true);
    setExportError(false);
    try {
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

    return history.filter((item) => {
      const label = labels.get(item.id);
      if (favoritesOnly && !label?.favorite) return false;
      const matchesType = activeType === 'all' || item.type === activeType;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        buildHistorySearchText(item).includes(normalizedQuery) ||
        label?.tags.toLowerCase().includes(normalizedQuery);

      return matchesType && matchesQuery;
    });
  }, [activeType, history, searchQuery, labels, favoritesOnly]);

  const sizeMiB = useMemo(
    () =>
      (
        history.reduce(
          (sum, row) =>
            sum +
            row.blob.size +
            (row.sourceBlob?.size ?? 0) +
            (row.references?.reduce((n, ref) => n + ref.blob.size, 0) ?? 0),
          0,
        ) / 1048576
      ).toFixed(1),
    [history],
  );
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
    if (window.confirm(t('history.confirm_delete'))) {
      removeFromHistory(itemId);
    }
  };

  const handleClearAll = (): void => {
    if (window.confirm(t('history.confirm_clear_all'))) {
      clearHistory();
    }
  };

  return (
    <div className={`${UI_PAGE_WIDE} ${getPageSurface(theme)}`}>
      <div className="flex flex-col gap-6 animate-fade-in">
        <div className="space-y-3">
          <h1 className={UI_TITLE}>
            <span className={getTitleAccent(theme)}>{t('history.title')}</span>
          </h1>
          <p className={UI_SUBTITLE}>{t('history.subtitle')}</p>
        </div>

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
                  {t('history.clear_all')}
                </button>
              </div>
            </div>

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
                  ? `此瀏覽器保留最近 ${MAX_HISTORY_ITEMS} 筆，收藏也包含在內。重要作品請先下載。`
                  : `This browser keeps the latest ${MAX_HISTORY_ITEMS} results, including favorites. Download important work to keep a copy.`}
              </span>
            </p>

            {failed && (
              <p role="alert">
                {chinese
                  ? '無法儲存收藏與標籤，僅本次有效。'
                  : 'Favorites and tags could not be saved beyond this session.'}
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
                    setSearchQuery('');
                    setActiveType('all');
                    setFavoritesOnly(false);
                    searchInput.current?.focus();
                  }}
                >
                  {t('history.clear_filters')}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 text-left">
                {filteredHistory.slice(0, limit).map((item, index) => (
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
          items={filteredHistory}
          initialId={viewerId}
          onClose={() => setViewerId(null)}
        />
      )}
    </div>
  );
};

export default HistoryPage;
