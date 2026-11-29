import { posePreview } from '../../constants/twoPersonPreviews';
import { useRef, useState } from 'react';
import type { TryOnMaterial } from '../../constants/tryOnMaterials';
import { getPoseMetadataLabel, getPoseSearchText } from '../../constants/poseMetadata.mjs';
import { publicAssetUrl } from '../../utils/publicAsset';
import { UI_BTN_SECONDARY } from '../../utils/uiClasses';

export default function TwoPersonPoseBrowser({
  poses,
  selectedId,
  onSelect,
  zh,
  disabled,
}: {
  poses: TryOnMaterial[];
  selectedId: string;
  onSelect: (id: string) => void;
  zh: boolean;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [posture, setPosture] = useState('');
  const [visible, setVisible] = useState(12);
  const details = useRef<HTMLDetailsElement>(null);
  const language = zh ? 'zh-TW' : 'en';
  const words = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = poses.filter(
    (pose) =>
      (!posture || pose.pose?.posture === posture) &&
      words.every((word) =>
        `${pose.title} ${pose.titleZh} ${getPoseSearchText(pose)}`
          .toLocaleLowerCase()
          .includes(word),
      ),
  );
  return (
    <details
      ref={details}
      className="multi-pose-browser"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="theme-ink">
        {zh ? `看圖挑選姿勢（${poses.length} 款）` : `Browse poses (${poses.length})`}
      </summary>
      {open && (
        <fieldset disabled={disabled} className="multi-pose-fields">
          <div className="multi-pose-filters">
            <label className="tryon-field">
              <span>{zh ? '搜尋雙人姿勢' : 'Search two-person poses'}</span>
              <input
                type="search"
                className="tool-control"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setVisible(12);
                }}
              />
            </label>
            <label className="tryon-field">
              <span>{zh ? '姿勢類型' : 'Posture type'}</span>
              <select
                className="tool-control"
                value={posture}
                onChange={(event) => {
                  setPosture(event.target.value);
                  setVisible(12);
                }}
              >
                <option value="">{zh ? '全部姿勢' : 'All postures'}</option>
                {[...new Set(poses.map((pose) => pose.pose!.posture))].map((value) => (
                  <option key={value} value={value}>
                    {getPoseMetadataLabel('posture', value, language)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-sm theme-ink-muted" role="status">
            {zh ? `找到 ${matches.length} 款姿勢` : `${matches.length} poses found`}
          </p>
          <ul className="multi-pose-grid">
            {matches.slice(0, visible).map((pose) => (
              <li key={pose.id}>
                <button
                  type="button"
                  aria-pressed={selectedId === pose.id}
                  className="multi-pose-card theme-border theme-raised theme-ink"
                  onClick={() => {
                    onSelect(pose.id);
                    if (details.current) {
                      details.current.open = false;
                      details.current.querySelector('summary')?.focus();
                    }
                  }}
                  aria-label={zh ? `使用姿勢：${pose.titleZh}` : `Use pose: ${pose.title}`}
                >
                  <img src={publicAssetUrl(posePreview(pose.id))} alt="" />
                  <span>{zh ? pose.titleZh : pose.title.replace(/^Two-person pose: /, '')}</span>
                </button>
              </li>
            ))}
          </ul>
          {matches.length === 0 && (
            <p className="theme-ink-muted">
              {zh ? '換個關鍵字或姿勢類型試試。' : 'Try another search or posture type.'}
            </p>
          )}
          {visible < matches.length && (
            <button
              type="button"
              className={UI_BTN_SECONDARY}
              onClick={() => setVisible((current) => current + 12)}
            >
              {zh ? '顯示更多姿勢' : 'Show more poses'}
            </button>
          )}
        </fieldset>
      )}
    </details>
  );
}
