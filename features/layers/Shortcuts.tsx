import React, { useEffect, useState } from 'react';

const standard = {
  undo: 'Mod+z',
  redo: 'Mod+Shift+z',
  save: 'Mod+s',
  move: 'v',
  rectangle: 'm',
  lasso: 'l',
  brush: 'b',
  erase: 'e',
  deselect: 'Mod+d',
  delete: 'Delete',
};
const storageKey = 'bloom.layerShortcuts.v1';
type Action = keyof typeof standard;
function key(e: KeyboardEvent) {
  return [
    e.ctrlKey || e.metaKey ? 'Mod' : '',
    e.altKey ? 'Alt' : '',
    e.shiftKey ? 'Shift' : '',
    e.key.length === 1 ? e.key.toLowerCase() : e.key,
  ]
    .filter(Boolean)
    .join('+');
}
function read() {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (
      parsed &&
      Object.keys(standard).every((k) => typeof parsed[k] === 'string' && parsed[k].length < 40)
    )
      return parsed as typeof standard;
  } catch {
    /* Fall back when storage is unavailable. */
  }
  return standard;
}
export default function Shortcuts({
  actions,
  zh,
}: {
  actions: Record<Action, () => void>;
  zh: boolean;
}) {
  const [keys, setKeys] = useState(read);
  const [notice, setNotice] = useState('');
  const labels = zh
    ? ['復原', '重做', '儲存', '移動', '矩形', '套索', '筆刷', '橡皮擦', '取消選取', '刪除']
    : [
        'Undo',
        'Redo',
        'Save',
        'Move',
        'Rectangle',
        'Lasso',
        'Brush',
        'Eraser',
        'Deselect',
        'Delete',
      ];
  function save(next: typeof standard) {
    setKeys(next);
    setNotice('');
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      setNotice(zh ? '僅本次有效' : 'Only saved for this session');
    }
  }
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.isComposing ||
        (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable=true]')
      )
        return;
      const command = (Object.keys(standard) as Action[]).find((k) => keys[k] === key(e));
      if (command) {
        e.preventDefault();
        actions[command]();
      }
    }
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [keys, actions]);
  return (
    <details className="layer-controls">
      <summary>{zh ? '自訂快捷鍵' : 'Custom shortcuts'}</summary>
      <p>
        {zh
          ? '選取欄位後按下新的組合鍵。Mod 表示 Ctrl 或 ⌘。'
          : 'Focus a field and press a new shortcut. Mod means Ctrl or ⌘.'}
      </p>
      {(Object.keys(standard) as Action[]).map((action, i) => (
        <label key={action} className="layer-row">
          {labels[i]}
          <input
            readOnly
            aria-label={labels[i] + (zh ? '快捷鍵' : ' shortcut')}
            value={keys[action]}
            onKeyDown={(e) => {
              if (['Tab', 'Control', 'Meta', 'Shift', 'Alt', 'Escape'].includes(e.key)) return;
              e.preventDefault();
              const binding = key(e.nativeEvent);
              if (Object.values(keys).includes(binding) && keys[action] !== binding) {
                setNotice(zh ? '按鍵已使用' : 'Shortcut already assigned');
                return;
              }
              save({ ...keys, [action]: binding });
            }}
          />
        </label>
      ))}
      {notice && <p role="status">{notice}</p>}
      <button onClick={() => save(standard)}>{zh ? '還原預設' : 'Reset shortcuts'}</button>
    </details>
  );
}
