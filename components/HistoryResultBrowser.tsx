import React, { useEffect, useState, useMemo } from 'react';
import { flushSync } from 'react-dom';
import { useHistoryPage } from '../hooks/useHistoryPage';
import type { HistoryEntry } from '../utils/historyDb';
import { adjacentHistoryId } from '../utils/posewearHistorySelection';
import HistoryResultViewer from './HistoryResultViewer';

interface Props {
  items: HistoryEntry[];
  initialId: string;
  onClose: () => void;
  onAfterNavigate?: () => void;
}

export default function HistoryResultBrowser({
  items,
  initialId,
  onClose,
  onAfterNavigate,
}: Props) {
  const [currentId, setCurrentId] = useState(initialId);
  const index = items.findIndex((item) => item.id === currentId);
  const current = useMemo(
    () => (index < 0 ? [] : items.slice(Math.max(0, index - 1), index + 2)),
    [items, index],
  );
  const { images, error } = useHistoryPage(current, 3);
  const item = images.find((row) => row.id === currentId);
  useEffect(() => {
    if (index < 0 || error) onClose();
  }, [index, error, onClose]);
  if (!item) return null;
  const move = (delta: -1 | 1) => {
    const next = adjacentHistoryId(
      items.map((entry) => entry.id),
      currentId,
      delta,
    );
    if (next) setCurrentId(next);
  };
  return (
    <HistoryResultViewer
      item={item}
      onClose={onClose}
      onReferenceNavigate={() => {
        flushSync(onClose);
        onAfterNavigate?.();
      }}
      navigation={{ index, total: items.length, onPrevious: () => move(-1), onNext: () => move(1) }}
    />
  );
}
