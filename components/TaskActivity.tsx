import React from 'react';
import { useTaskList } from '../hooks/useTaskActivity';
import { useLanguage } from '../contexts/LanguageContext';
import { UI_BTN_SECONDARY } from '../utils/uiClasses';

export default function TaskActivity() {
  const tasks = useTaskList();
  const { t, language } = useLanguage();
  if (!tasks.length) return null;
  const zh = language === 'zh-TW';
  const labels = zh
    ? {
        running: '處理中',
        complete: '完成',
        partial: '部分完成',
        failed: '失敗',
        cancelled: '已取消',
      }
    : {
        running: 'In progress',
        complete: 'Complete',
        partial: 'Partial',
        failed: 'Failed',
        cancelled: 'Cancelled',
      };
  return (
    <details className="w-full rounded-xl border theme-border px-3 theme-ink-soft text-sm">
      <summary className="min-h-11 py-3 cursor-pointer font-semibold">
        {zh ? '本次工作階段的任務' : 'Session tasks'} · {labels[tasks[0].status]}
      </summary>
      <ol className="max-h-64 overflow-auto">
        {tasks.map((job) => (
          <li key={job.id} className="flex flex-wrap gap-2 items-center py-2 border-t theme-border">
            <span className="flex-1">
              {t(job.label)}
              {job.label.endsWith('.title_part1') &&
                ' ' + t(job.label.replace('title_part1', 'title_part2'))}
            </span>
            <span>
              {labels[job.status]} · {job.done}/{job.total}
            </span>
            {job.cancel && (
              <button className={UI_BTN_SECONDARY} onClick={job.cancel}>
                {t('generation.cancel')}
              </button>
            )}
            {job.retry && (
              <button className={UI_BTN_SECONDARY} onClick={job.retry}>
                {t('generation.retry_failed', { count: job.total - job.done })}
              </button>
            )}
          </li>
        ))}
      </ol>
      {tasks.some((job) => job.cancel) && (
        <p className="text-xs pb-2">{t('generation.cancel_hint')}</p>
      )}
    </details>
  );
}
