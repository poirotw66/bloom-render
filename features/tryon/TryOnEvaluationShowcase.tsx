import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { TRYON_EVALUATION_REGISTRY } from '../../constants/tryOnEvaluationRegistry.mjs';
import { TRYON_MATERIALS } from '../../constants/tryOnMaterials';
import { DEFAULT_TRYON_BACKGROUND, DEFAULT_TRYON_STYLE } from '../../constants/tryOn';
import { publicAssetUrl } from '../../utils/publicAsset';
import type { TryOnRecipe } from '../../types/tryOnRecipe';
import type { TryOnEvaluationManifest } from '../../types/tryOnEvaluation';
import '../../styles/tryon-evaluation.css';

interface Props {
  onApplyRecipe: (recipe: TryOnRecipe) => void;
  disabled?: boolean;
}
export function TryOnEvaluationShowcase({
  manifest,
  onApplyRecipe,
  disabled,
}: Props & { manifest: TryOnEvaluationManifest }) {
  const { language } = useLanguage();
  const zh = language === 'zh-TW';
  const [selectedId, setSelectedId] = useState(manifest.cases[0].id);
  const item = manifest.cases.find((entry) => entry.id === selectedId) ?? manifest.cases[0];
  const materials = item.materialIds.map(
    (id) => TRYON_MATERIALS.find((material) => material.id === id)!,
  );
  return (
    <section className="tryon-evaluation" aria-labelledby="evaluation-heading">
      <div className="tryon-evaluation-heading">
        <h2 id="evaluation-heading">{zh ? '合成人像試穿實測' : 'Synthetic-person try-on tests'}</h2>
        <p>
          {zh
            ? '人物由 AI 虛構生成；以下為實際測試結果，效果因人物、服裝與姿勢而異。'
            : 'The person is AI-generated. These are actual test outputs; results vary by person, clothing and pose.'}
        </p>
      </div>
      <label>
        {zh ? '查看測試組合' : 'Test case'}
        <select value={item.id} onChange={(event) => setSelectedId(event.target.value)}>
          {manifest.cases.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {zh ? entry.titleZh : entry.title}
            </option>
          ))}
        </select>
      </label>
      <div className="tryon-evaluation-images">
        <div>
          <h3>{zh ? '合成人像輸入' : 'Synthetic input'}</h3>
          <img
            src={publicAssetUrl(manifest.person.image)}
            alt={zh ? '全新虛構成年人物，試穿前' : 'Fictional adult before try-on'}
            loading="lazy"
          />
        </div>
        <div>
          <h3>{zh ? '服裝與姿勢參考' : 'Clothing and pose references'}</h3>
          <div className="tryon-evaluation-references">
            {materials.map((material) => (
              <img
                key={material.id}
                src={publicAssetUrl(material.image)}
                alt={zh ? material.titleZh : material.title}
                loading="lazy"
              />
            ))}
          </div>
        </div>
        <div>
          <h3>{zh ? '實際生成結果' : 'Actual generated output'}</h3>
          <img
            src={publicAssetUrl(item.output.image)}
            alt={
              zh ? `${item.titleZh}，實際試穿測試結果` : `${item.title}, actual try-on test output`
            }
            loading="lazy"
          />
        </div>
      </div>
      <p className="tryon-evaluation-model">
        {zh ? '測試模型' : 'Test model'} {manifest.model} · {manifest.settings.size} ·{' '}
        {manifest.settings.quality}
      </p>
      <details>
        <summary>{zh ? '檢查紀錄與限制' : 'Review notes and limitations'}</summary>
        <dl>
          {[
            [zh ? '人物一致性' : 'Person consistency', item.review.personConsistency.notes],
            [zh ? '服裝還原' : 'Garment fidelity', item.review.garmentFidelity.notes],
            [zh ? '姿勢遵循' : 'Pose compliance', item.review.poseCompliance.notes],
            [zh ? '畫面瑕疵' : 'Artifacts', item.review.artifacts.notes],
          ].map(([label, note]) => (
            <React.Fragment key={label}>
              <dt>{label}</dt>
              <dd>{note}</dd>
            </React.Fragment>
          ))}
        </dl>
      </details>
      <button
        className="tool-button tool-button-secondary"
        type="button"
        disabled={disabled}
        onClick={() =>
          onApplyRecipe({
            v: 1,
            kind: 'tryon',
            materialIds: item.materialIds,
            settings: {
              background: DEFAULT_TRYON_BACKGROUND,
              style: DEFAULT_TRYON_STYLE,
              outputSize: '1K',
              aspectRatio: '1:1',
              quantity: 1,
              keepBackground: true,
              keepPose: false,
            },
          })
        }
      >
        {zh ? '使用這組參考' : 'Use these references'}
      </button>
      <p>
        {zh
          ? '只套用服裝與姿勢，保留你上傳的人物；生成由你另行啟動。'
          : 'Applies clothing and pose, keeps your uploaded person. You start generation separately.'}
      </p>
    </section>
  );
}

export default function TryOnEvaluationShowcaseLoader(props: Props) {
  const { language } = useLanguage();
  const [manifest, setManifest] = useState<TryOnEvaluationManifest | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const entry = TRYON_EVALUATION_REGISTRY[0];
    if (!entry) return;
    const controller = new AbortController();
    void fetch(publicAssetUrl(entry.manifest), { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error('Unavailable case record');
        const bytes = await response.arrayBuffer();
        const digest = await crypto.subtle.digest('SHA-256', bytes);
        const actual = [...new Uint8Array(digest)]
          .map((value) => value.toString(16).padStart(2, '0'))
          .join('');
        if (actual !== entry.sha256) throw Error('Changed case record');
        const value = JSON.parse(new TextDecoder().decode(bytes)) as TryOnEvaluationManifest;
        if (
          value.kind !== 'synthetic-tryon-evaluation' ||
          value.person?.synthetic !== true ||
          !value.cases?.length ||
          value.cases.some(
            (item) =>
              item.review?.status !== 'passed' ||
              item.review?.publication !== 'approved' ||
              item.materialIds.some(
                (id) => !TRYON_MATERIALS.some((material) => material.id === id),
              ),
          )
        )
          throw Error('Unreviewed case record');
        if (!controller.signal.aborted) setManifest(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  if (failed)
    return (
      <p role="status">
        {language === 'zh-TW'
          ? '案例目前無法載入，請稍後再試。'
          : 'Cases could not load. Please try again later.'}
      </p>
    );
  return manifest ? <TryOnEvaluationShowcase {...props} manifest={manifest} /> : null;
}
