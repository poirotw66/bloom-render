import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';

export default function MaterialPagination({
  page,
  pages,
  total,
  start,
  end,
  onChange,
  className,
}: {
  page: number;
  pages: number;
  total: number;
  start: number;
  end: number;
  onChange: (page: number) => void;
  className?: string;
}) {
  const { language } = useLanguage();
  const zh = language === 'zh-TW';
  return (
    <nav
      className={className ? `material-pagination ${className}` : 'material-pagination'}
      aria-label={zh ? '素材分頁' : 'Material pages'}
    >
      <p role="status" className="material-browser-count">
        {zh
          ? `共 ${total} 組，顯示 ${total ? start + 1 : 0}–${end} 組`
          : `${total} references · Showing ${total ? start + 1 : 0}–${end}`}
      </p>
      {pages > 1 && (
        <div className="material-pagination__controls">
          <button
            type="button"
            className="tool-button tool-button-secondary"
            disabled={page <= 1}
            onClick={() => onChange(page - 1)}
          >
            {zh ? '上一頁' : 'Previous page'}
          </button>
          <span aria-current="page">
            {zh ? `第 ${page}／${pages} 頁` : `Page ${page} of ${pages}`}
          </span>
          <button
            type="button"
            className="tool-button tool-button-secondary"
            disabled={page >= pages}
            onClick={() => onChange(page + 1)}
          >
            {zh ? '下一頁' : 'Next page'}
          </button>
        </div>
      )}
    </nav>
  );
}
