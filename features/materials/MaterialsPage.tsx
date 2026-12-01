import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { TRYON_MATERIALS, type TryOnMaterial } from '../../constants/tryOnMaterials';
import { isTwoPersonPose } from '../../constants/materialCompatibility.mjs';
import { twoPersonPoseInBasket } from '../../utils/materialBasket';
import { DEFAULT_TRYON_BACKGROUND, DEFAULT_TRYON_STYLE } from '../../constants/tryOn';
import { ROUTES } from '../../constants/routes';
import { useMaterialBasket } from '../../contexts/MaterialBasketContext';
import { createMaterialBasketTryOnRecipe, materialBasketMessage } from '../../utils/materialBasket';
import { useLanguage } from '../../contexts/LanguageContext';
import { confirmDiscardUnsavedWork } from '../../hooks/useUnsavedWork';
import type { TryOnRecipe } from '../../types/tryOnRecipe';
import { publicAssetUrl } from '../../utils/publicAsset';
import {
  recordMaterialUse,
  setMaterialFavorites,
  useMaterialPreferences,
} from '../../utils/materialPreferences';
import MaterialViewer from '../../components/MaterialViewer';
import MaterialSearch from '../../components/MaterialSearch';
import {
  getClothingFacetSearchText,
  matchesClothingFacets,
} from '../../constants/clothingDiscovery.mjs';
import { useMaterialPagination } from '../../hooks/useMaterialPagination';
import MaterialPagination from '../../components/MaterialPagination';
import {
  EMPTY_CLOTHING_FACETS,
  readMaterialBrowserState,
  saveMaterialBrowserState,
} from '../../utils/materialBrowserState';

import ClothingMaterialFilter from '../../components/ClothingMaterialFilter';
import {
  getClothingSearchText,
  matchesClothingCategory,
} from '../../constants/clothingMetadata.mjs';
import { matchesMaterialSearch } from '../../constants/materialSearch.mjs';
import { downloadMaterialBatchZip, materialBatchBrief } from '../../utils/posewearMaterialBatch';
import MaterialGroupCard from '../../components/MaterialGroupCard';
import { groupMaterials } from '../../constants/materialGroups';
import '../../styles/material-browser.css';
import '../../styles/material-batch.css';
import {
  pruneBatchSelection,
  toggleBatchSelection,
  selectVisibleMaterials,
} from '../../utils/posewearBatchSelection';
import PoseVariantControls from '../../components/PoseVariantControls';
import {
  MaterialCollectionFilters,
  MaterialFavoriteButton,
  type MaterialCollection,
} from '../../components/MaterialPreferenceControls';
import {
  getMaterialPrompt,
  getPoseSearchText,
  matchesPoseFilters,
} from '../../constants/poseMetadata.mjs';
import {
  PoseMaterialDetails,
  PoseMaterialFilters,
  type PoseFilterValues,
} from '../../components/PoseMaterialFields';
import {
  UI_BTN_PRIMARY,
  UI_BTN_SECONDARY,
  UI_INPUT,
  UI_PAGE,
  UI_TITLE,
} from '../../utils/uiClasses';

function recipeForMaterial(material: TryOnMaterial): TryOnRecipe {
  return {
    v: 1,
    kind: 'tryon',
    materialIds: [material.id],
    settings: {
      background: DEFAULT_TRYON_BACKGROUND,
      style: DEFAULT_TRYON_STYLE,
      outputSize: '1K',
      aspectRatio: '9:16',
      quantity: 1,
      keepBackground: true,
      keepPose: true,
    },
  };
}

export default function MaterialsPage() {
  const { id } = useParams();
  const { language, t } = useLanguage();
  const basket = useMaterialBasket();
  const navigate = useNavigate();
  const zh = language === 'zh-TW';
  const [initial] = useState(readMaterialBrowserState);
  const rememberedScroll = useRef(initial.scrollY);
  const [query, setQuery] = useState(initial.query);
  const preferences = useMaterialPreferences();
  const [collection, setCollection] = useState<MaterialCollection>(initial.collection);
  const [viewer, setViewer] = useState<TryOnMaterial | null>(null);
  const [role, setRole] = useState(initial.role);
  const [clothingCategory, setClothingCategory] = useState(initial.clothingCategory);
  const [clothingFacets, setClothingFacets] = useState(initial.clothingFacets);
  const [toolsOpen, setToolsOpen] = useState(false);
  const results = useRef<HTMLDivElement>(null);
  const [batchMode, setBatchMode] = useState(false);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [batchExporting, setBatchExporting] = useState(false);
  const exportLock = useRef(false);
  const [batchFeedback, setBatchFeedback] = useState('');
  const [briefFallback, setBriefFallback] = useState('');
  const exportBatch = async () => {
    if (exportLock.current || !batchIds.length) return;
    exportLock.current = true;
    setBatchExporting(true);
    setBatchFeedback('');
    try {
      await downloadMaterialBatchZip([...batchIds]);
      setBatchFeedback(zh ? '所選素材已打包下載。' : 'Selected materials downloaded.');
    } catch {
      setBatchFeedback(
        zh
          ? '素材打包失敗，請重試。所選素材已保留。'
          : 'Could not prepare the ZIP. Your selection is kept; please retry.',
      );
    } finally {
      exportLock.current = false;
      setBatchExporting(false);
    }
  };
  const copyBatch = async () => {
    if (!batchIds.length) return;
    const brief = materialBatchBrief([...batchIds], language);
    try {
      await navigator.clipboard.writeText(brief);
      setBriefFallback('');
      setBatchFeedback(zh ? '參考摘要已複製。' : 'Reference brief copied.');
    } catch {
      setBriefFallback(brief);
      setBatchFeedback(
        zh ? '請選取下方參考摘要並複製。' : 'Select the reference brief below to copy it.',
      );
    }
  };
  const [variants, setVariants] = useState<Record<string, string>>(initial.variants);
  const [poseFilters, setPoseFilters] = useState<PoseFilterValues>(initial.poseFilters);
  const selected = id ? TRYON_MATERIALS.find((material) => material.id === id) : undefined;
  useEffect(() => {
    if (selected) recordMaterialUse(selected.id);
  }, [selected]);
  const pool =
    collection === 'recent'
      ? preferences.recentIds
          .map((recentId) => TRYON_MATERIALS.find((material) => material.id === recentId)!)
          .filter(Boolean)
      : TRYON_MATERIALS;
  const items = pool.filter(
    (material) =>
      (collection !== 'favorites' || preferences.favoriteIds.includes(material.id)) &&
      (role === 'all' || material.role === role) &&
      (role !== 'pose' || matchesPoseFilters(material, poseFilters)) &&
      (role !== 'clothing' ||
        (matchesClothingCategory(material, clothingCategory) &&
          matchesClothingFacets(material, clothingFacets))) &&
      matchesMaterialSearch(query, [
        material.title,
        material.titleZh,
        material.description,
        material.descriptionZh,
        getPoseSearchText(material),
        getClothingSearchText(material),
        getClothingFacetSearchText(material),
      ]),
  );
  const groups = groupMaterials(items);
  const filterKey = JSON.stringify([
    query,
    role,
    collection,
    clothingCategory,
    clothingFacets,
    poseFilters,
  ]);
  const pagination = useMaterialPagination(groups.length, filterKey, initial.page);
  const visibleGroups = groups.slice(pagination.start, pagination.end);
  const faces = groups.map(
    (group) =>
      group.materials.find((material) => material.id === variants[group.id]) ??
      group.materials.find((material) => basket.materialIds.includes(material.id)) ??
      group.materials.find((material) => material.poseReference?.representation === 'lineart') ??
      group.materials[0],
  );
  const browserState = {
    query,
    role,
    collection,
    clothingCategory,
    clothingFacets,
    poseFilters,
    page: pagination.page,
    variants,
    scrollY: rememberedScroll.current,
  };
  useEffect(() => {
    saveMaterialBrowserState({
      query,
      role,
      collection,
      clothingCategory,
      clothingFacets,
      poseFilters,
      page: pagination.page,
      variants,
      scrollY: rememberedScroll.current,
    });
  }, [
    query,
    role,
    collection,
    clothingCategory,
    clothingFacets,
    poseFilters,
    pagination.page,
    variants,
  ]);
  useEffect(() => {
    if (id) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, rememberedScroll.current));
    return () => cancelAnimationFrame(frame);
  }, [id]);
  const rememberPosition = () => {
    rememberedScroll.current = window.scrollY;
    saveMaterialBrowserState({ ...browserState, scrollY: window.scrollY });
  };
  const visibleKey = JSON.stringify(faces.map((material) => material.id));
  useEffect(() => {
    const visible: string[] = JSON.parse(visibleKey);
    setBatchIds((current) => {
      const next = pruneBatchSelection(current, visible);
      return next.length === current.length ? current : next;
    });
  }, [visibleKey]);
  const roles = [
    ['all', zh ? '全部素材' : 'All materials'],
    ['clothing', zh ? '服裝' : 'Clothing'],
    ['pose', zh ? '姿勢' : 'Pose'],
    ['lighting', zh ? '光線' : 'Lighting'],
  ];

  if (id && !selected) {
    return (
      <div className={`${UI_PAGE} space-y-5`}>
        <h1 className={UI_TITLE}>{zh ? '找不到這個素材' : 'Material not found'}</h1>
        <Link className={UI_BTN_SECONDARY} to={ROUTES.MATERIALS}>
          {zh ? '瀏覽素材' : 'Browse materials'}
        </Link>
      </div>
    );
  }

  return (
    <div className="material-browser">
      {viewer && (
        <MaterialViewer
          material={viewer}
          onClose={() => setViewer(null)}
          onRecommendationPreview={(next) => {
            recordMaterialUse(next.id);
            setViewer(next);
            if (selected) navigate(`${ROUTES.MATERIALS}/${next.id}`);
          }}
          onMaterialChange={(next) => {
            recordMaterialUse(next.id);
            setViewer(next);
            if (selected) navigate(`${ROUTES.MATERIALS}/${next.id}`);
          }}
        />
      )}
      <header className="material-browser-header">
        {selected && (
          <Link
            to={ROUTES.MATERIALS}
            className="text-sm theme-ink-muted underline underline-offset-4"
          >
            {zh ? '所有參考素材' : 'All reference materials'}
          </Link>
        )}
        <h1 className="material-browser-title">
          {selected
            ? zh
              ? selected.titleZh
              : selected.title
            : zh
              ? '試穿參考素材'
              : 'Try-on reference materials'}
        </h1>
        <p className="material-browser-description">
          {selected
            ? zh
              ? selected.descriptionZh
              : selected.description
            : zh
              ? '挑選服裝、姿勢與光線，再用自己的照片試穿。'
              : 'Choose clothing, poses and lighting, then try them with your own photo.'}
        </p>
        <button type="button" className={UI_BTN_SECONDARY} onClick={basket.openBasket}>
          {zh ? '素材籃' : 'Material basket'} ({basket.materialIds.length})
        </button>
        <p role="status" className="material-browser-message">
          {materialBasketMessage(basket.message, zh)}
        </p>
      </header>
      {basket.materialIds.length > 0 && (
        <section
          className="material-selection-bar"
          data-testid="material-selection-bar"
          aria-label={zh ? '目前選材' : 'Current selection'}
        >
          <div>
            <strong>
              {zh
                ? `已選 ${basket.materialIds.length} 項素材`
                : `${basket.materialIds.length} ${basket.materialIds.length === 1 ? 'reference' : 'references'} selected`}
            </strong>
            <span>
              {zh ? '接著上傳人物照，開始試穿。' : 'Next, upload your person photo to try them on.'}
            </span>
          </div>
          <button type="button" className={UI_BTN_SECONDARY} onClick={basket.openBasket}>
            {zh ? '檢查選材' : 'Review selection'}
          </button>
          <button
            type="button"
            className={UI_BTN_PRIMARY}
            onClick={() => {
              if (!confirmDiscardUnsavedWork(t('main.unsaved_confirm'))) return;
              const ids = [...basket.materialIds];
              ids.forEach(recordMaterialUse);
              const paired = twoPersonPoseInBasket(ids);
              if (paired) {
                navigate(`${ROUTES.MULTI_PERSON}?pose=${encodeURIComponent(paired)}`);
                return;
              }
              navigate(ROUTES.TRY_ON, {
                state: {
                  tryOnRecipe: createMaterialBasketTryOnRecipe(ids),
                  fromMaterialBasket: true,
                },
              });
            }}
          >
            {twoPersonPoseInBasket(basket.materialIds)
              ? zh
                ? '繼續雙人合成'
                : 'Continue to two-person composition'
              : zh
                ? '繼續試穿'
                : 'Continue to try-on'}
          </button>
        </section>
      )}

      {selected ? (
        <div className="grid gap-7 md:grid-cols-2 items-start">
          <div className="space-y-3">
            <PoseVariantControls
              material={selected}
              onChange={(next) => navigate(`${ROUTES.MATERIALS}/${next.id}`)}
            />
            <img
              src={publicAssetUrl(selected.image)}
              alt={zh ? selected.titleZh : selected.title}
              className="w-full max-h-[540px] object-contain rounded-xl theme-raised"
            />
            <div className="material-card-actions">
              <button
                type="button"
                className={UI_BTN_SECONDARY}
                onClick={() => {
                  recordMaterialUse(selected.id);
                  setViewer(selected);
                }}
              >
                {zh ? '檢視大圖' : 'View image'}
              </button>
              <MaterialFavoriteButton
                id={selected.id}
                title={zh ? selected.titleZh : selected.title}
              />
            </div>
          </div>
          <div className="space-y-5 min-w-0">
            <h2 className="text-lg font-semibold theme-ink">
              {zh ? '參考圖提示詞' : 'Reference prompt'}
            </h2>
            <p className="text-sm theme-ink-muted leading-relaxed">
              {getMaterialPrompt(selected, language)}
            </p>
            <PoseMaterialDetails material={selected} />
            <button
              type="button"
              className={UI_BTN_PRIMARY}
              onClick={() => {
                recordMaterialUse(selected.id);
                if (isTwoPersonPose(selected)) {
                  navigate(`${ROUTES.MULTI_PERSON}?pose=${encodeURIComponent(selected.id)}`);
                  return;
                }
                navigate(ROUTES.TRY_ON, { state: { tryOnRecipe: recipeForMaterial(selected) } });
              }}
            >
              {isTwoPersonPose(selected)
                ? zh
                  ? '套用到雙人合成'
                  : 'Use in two-person composition'
                : zh
                  ? '套用到試穿'
                  : 'Use in try-on'}
            </button>
            <button
              type="button"
              className={UI_BTN_SECONDARY}
              data-testid={`basket-add-${selected.id}`}
              aria-pressed={basket.materialIds.includes(selected.id)}
              onClick={() =>
                basket.materialIds.includes(selected.id)
                  ? basket.removeMaterial(selected.id)
                  : basket.addMaterial(selected.id)
              }
            >
              {basket.materialIds.includes(selected.id)
                ? zh
                  ? '從素材籃移除'
                  : 'Remove from basket'
                : zh
                  ? '加入素材籃'
                  : 'Add to basket'}
            </button>
            <p className="text-sm theme-ink-muted">
              {zh
                ? '套用後可繼續添加素材；生成前需上傳人物照與服裝。示意圖提供參考，成品依模型而異。'
                : 'Add more materials after applying. A person photo and clothing are required to generate. Illustrations guide the model; results vary.'}
            </p>
            <div className="text-sm theme-ink-muted space-y-2 border-t theme-border pt-4">
              <p>
                {selected.license === 'LicenseRef-AI-Generated'
                  ? selected.role === 'pose'
                    ? zh
                      ? 'AI 生成姿勢人台參考圖，單一機位，非實測深度圖。生成紀錄與使用說明見素材來源。'
                      : 'AI-generated pose reference with a mannequin, one camera view, not measured depth. See the source for generation details and use notes.'
                    : zh
                      ? 'AI 生成服裝參考圖，非實際品牌商品照片。生成紀錄與使用說明見素材來源。'
                      : 'AI-generated clothing reference, not a photograph of a branded product. See the source for generation details and use notes.'
                  : zh
                    ? 'BloomRender 原創參考圖，依 CC0 1.0 提供。'
                    : 'Original BloomRender reference, provided under CC0 1.0.'}
              </p>
              <a
                href={selected.source}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-4"
              >
                {zh ? '查看素材來源' : 'View material source'}
              </a>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div
            className={`material-browser-toolbar${role === 'clothing' ? ' material-browser-toolbar--clothing' : ''}`}
          >
            <MaterialSearch
              value={query}
              role={role}
              clothingCategory={clothingCategory}
              onChange={setQuery}
            />
            <label className="material-browser-role">
              <span>{zh ? '素材類型' : 'Material type'}</span>
              <select
                className={`block mt-1 ${UI_INPUT}`}
                value={role}
                onChange={(event) => {
                  setRole(event.target.value);
                  setClothingCategory('');
                  setClothingFacets(EMPTY_CLOTHING_FACETS);
                  setPoseFilters({ posture: '', view: '' });
                }}
              >
                {roles.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {role === 'clothing' && (
              <ClothingMaterialFilter
                value={clothingCategory}
                onChange={setClothingCategory}
                facets={clothingFacets}
                onFacetsChange={setClothingFacets}
              />
            )}
          </div>
          {role === 'pose' && <PoseMaterialFilters value={poseFilters} onChange={setPoseFilters} />}
          <div className="material-browser-tools">
            <button
              type="button"
              className={`material-browser-tools__toggle ${UI_BTN_SECONDARY}`}
              aria-expanded={toolsOpen}
              aria-controls="material-tools-panel"
              onClick={() => setToolsOpen(!toolsOpen)}
            >
              {zh ? '素材工具' : 'Material tools'}
              {batchMode &&
                (zh ? ` · 已選 ${batchIds.length} 項` : ` · ${batchIds.length} selected`)}
              {collection === 'favorites' && (zh ? ' · 只看收藏' : ' · Favorites only')}
              {collection === 'recent' && (zh ? ' · 最近使用' : ' · Recently used')}
              <span aria-hidden="true">{toolsOpen ? '▴' : '▾'}</span>
            </button>
            <div className="material-browser-tools__panel" id="material-tools-panel">
              <MaterialCollectionFilters value={collection} onChange={setCollection} />
              <div className="material-batch" data-testid="material-batch-toolbar">
                <button
                  type="button"
                  className={UI_BTN_SECONDARY}
                  aria-pressed={batchMode}
                  onClick={() => {
                    setBatchMode(!batchMode);
                    setBatchIds([]);
                  }}
                >
                  {batchMode
                    ? zh
                      ? '完成批次選取'
                      : 'Done selecting'
                    : zh
                      ? '批次選取'
                      : 'Batch selection'}
                </button>
                {batchMode && (
                  <>
                    <span role="status">
                      {zh ? `已選 ${batchIds.length} 項` : `${batchIds.length} selected`}
                    </span>
                    <button
                      type="button"
                      className={UI_BTN_SECONDARY}
                      disabled={!visibleGroups.length}
                      onClick={() =>
                        setBatchIds(
                          selectVisibleMaterials([
                            ...batchIds,
                            ...faces
                              .slice(pagination.start, pagination.end)
                              .map((material) => material.id),
                          ]),
                        )
                      }
                    >
                      {zh ? '全選本頁素材' : 'Select visible'}
                    </button>
                    <button
                      type="button"
                      className={UI_BTN_SECONDARY}
                      disabled={!batchIds.length}
                      onClick={() => setBatchIds([])}
                    >
                      {zh ? '取消全選' : 'Deselect all'}
                    </button>
                    <button
                      type="button"
                      className={UI_BTN_SECONDARY}
                      disabled={!batchIds.length}
                      onClick={() => setMaterialFavorites(batchIds, true)}
                    >
                      {zh ? '加入收藏' : 'Add favorites'}
                    </button>
                    <button
                      type="button"
                      className={UI_BTN_SECONDARY}
                      disabled={!batchIds.length}
                      onClick={() => setMaterialFavorites(batchIds, false)}
                    >
                      {zh ? '移除收藏' : 'Remove favorites'}
                    </button>
                    <button
                      type="button"
                      className={UI_BTN_PRIMARY}
                      disabled={!batchIds.length}
                      onClick={() => {
                        if (basket.addMaterials(batchIds).ok) setBatchIds([]);
                      }}
                    >
                      {zh ? '將所選加入素材籃' : 'Add selected to basket'}
                    </button>
                    <button
                      type="button"
                      className={UI_BTN_SECONDARY}
                      disabled={!batchIds.length || batchExporting}
                      onClick={() => void exportBatch()}
                    >
                      {batchExporting
                        ? zh
                          ? '正在打包…'
                          : 'Preparing ZIP…'
                        : zh
                          ? '下載所選 ZIP'
                          : 'Download selected ZIP'}
                    </button>
                    <button
                      type="button"
                      className={UI_BTN_SECONDARY}
                      disabled={!batchIds.length}
                      onClick={() => void copyBatch()}
                    >
                      {zh ? '複製所選參考摘要' : 'Copy selected brief'}
                    </button>
                  </>
                )}
              </div>
              <p role="status" data-testid="material-batch-feedback">
                {batchFeedback}
              </p>
              {briefFallback && (
                <label className="material-batch-brief">
                  {zh ? '所選參考摘要' : 'Selected reference brief'}
                  <textarea
                    className={UI_INPUT}
                    readOnly
                    value={briefFallback}
                    data-testid="material-batch-brief"
                  />
                </label>
              )}
              {batchMode && (
                <p className="material-browser-count">
                  {zh
                    ? '全選只加入本頁素材；其他頁的選取會保留。變更篩選時會移除不符合條件的選取。'
                    : 'Select visible adds this page. Other pages stay selected; changing filters removes nonmatching selections.'}
                </p>
              )}
            </div>
          </div>
          <MaterialPagination
            {...pagination}
            className="material-pagination--top"
            total={groups.length}
            onChange={pagination.setPage}
          />
          <div className="material-browser-grid" ref={results} tabIndex={-1}>
            {visibleGroups.map((group, index) => (
              <MaterialGroupCard
                key={group.id}
                group={group}
                displayedMaterial={faces[pagination.start + index]}
                onVariantChange={(next) => {
                  setVariants((current) => ({ ...current, [group.id]: next.id }));
                  setBatchIds((current) =>
                    current.filter(
                      (value) => !group.materials.some((material) => material.id === value),
                    ),
                  );
                }}
                selectedIds={basket.materialIds}
                onPreview={(material) => {
                  recordMaterialUse(material.id);
                  setViewer(material);
                }}
              >
                {(material) =>
                  batchMode ? (
                    <button
                      type="button"
                      className="material-batch-pick"
                      data-testid={`material-batch-toggle-${material.id}`}
                      aria-pressed={batchIds.includes(material.id)}
                      aria-label={`${zh ? '選取' : 'Select'} ${zh ? material.titleZh : material.title}`}
                      onClick={() =>
                        setBatchIds((current) => toggleBatchSelection(current, material.id))
                      }
                    >
                      {batchIds.includes(material.id)
                        ? zh
                          ? '已選取'
                          : 'Selected'
                        : zh
                          ? '選取素材'
                          : 'Select material'}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={UI_BTN_PRIMARY}
                        data-testid={`basket-add-${material.id}`}
                        aria-pressed={basket.materialIds.includes(material.id)}
                        onClick={() =>
                          basket.materialIds.includes(material.id)
                            ? basket.removeMaterial(material.id)
                            : basket.addMaterial(material.id)
                        }
                      >
                        {basket.materialIds.includes(material.id)
                          ? zh
                            ? '從素材籃移除'
                            : 'Remove from basket'
                          : zh
                            ? '加入素材籃'
                            : 'Add to basket'}
                      </button>
                      <MaterialFavoriteButton
                        id={material.id}
                        title={zh ? material.titleZh : material.title}
                      />
                      <Link
                        className={UI_BTN_SECONDARY}
                        to={`${ROUTES.MATERIALS}/${material.id}`}
                        onClick={rememberPosition}
                        aria-label={`${zh ? material.titleZh : material.title} ${zh ? '素材詳情' : 'details'}`}
                      >
                        {zh ? '素材詳情' : 'Details'}
                      </Link>
                    </>
                  )
                }
              </MaterialGroupCard>
            ))}
          </div>
          {pagination.pages > 1 && (
            <MaterialPagination
              {...pagination}
              total={groups.length}
              onChange={(page) => {
                pagination.setPage(page);
                results.current?.focus({ preventScroll: true });
                results.current?.scrollIntoView({ block: 'start' });
              }}
            />
          )}
          {items.length === 0 && (
            <div className="space-y-3">
              <p role="status" className="theme-ink-muted">
                {zh ? '找不到符合條件的素材。' : 'No materials match your search.'}
              </p>
              <button
                type="button"
                className={UI_BTN_SECONDARY}
                onClick={() => {
                  setQuery('');
                  setCollection('all');
                  setClothingCategory('');
                  setClothingFacets(EMPTY_CLOTHING_FACETS);
                  setPoseFilters({ posture: '', view: '' });
                }}
              >
                {zh ? '清除篩選' : 'Clear filters'}
              </button>
            </div>
          )}
          <p className="text-sm theme-ink-muted">
            {zh
              ? '素材包含原創 CC0 示意圖與 AI 生成服裝與姿勢參考圖；來源與使用說明請見各素材詳情。'
              : 'Includes original CC0 illustrations and AI-generated clothing and pose references. See each material for its source and use notes.'}
          </p>
        </>
      )}
    </div>
  );
}
