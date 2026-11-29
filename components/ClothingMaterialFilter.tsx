import React, { useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { CLOTHING_CATEGORIES, getClothingCategoryLabel } from '../constants/clothingMetadata.mjs';
import '../styles/pose-material-fields.css';
import {
  CLOTHING_FACET_OPTIONS,
  CLOTHING_FACET_COUNTS,
  type ClothingFacetFilters,
} from '../constants/clothingDiscovery.mjs';

export default function ClothingMaterialFilter({
  value,
  onChange,
  facets,
  onFacetsChange,
}: {
  value: string;
  onChange: (value: string) => void;
  facets?: ClothingFacetFilters;
  onFacetsChange?: (value: ClothingFacetFilters) => void;
}) {
  const { language } = useLanguage();
  const zh = language === 'zh-TW';
  const active = facets ? Object.values(facets).filter(Boolean).length : 0;
  const [expanded, setExpanded] = useState(active > 0);
  return (
    <div className="clothing-discovery-filters">
      <label className="clothing-material-filter">
        <span>{zh ? '服裝分類' : 'Clothing category'}</span>
        <select
          className="tool-control"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">{zh ? '全部服裝' : 'All clothing'}</option>
          {CLOTHING_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {getClothingCategoryLabel(category, language)}
            </option>
          ))}
        </select>
      </label>
      {facets && onFacetsChange && (
        <details
          className="clothing-facet-details"
          open={expanded}
          onToggle={(event) => setExpanded(event.currentTarget.open)}
        >
          <summary>
            {zh ? '更多篩選' : 'More filters'}
            {active > 0 ? ` (${active})` : ''}
          </summary>
          <div className="clothing-facet-grid">
            {(Object.keys(facets) as (keyof ClothingFacetFilters)[]).map((key) => (
              <label className="clothing-material-filter" key={key}>
                <span>
                  {
                    {
                      season: ['Season (source)', '來源季節'],
                      color: ['Contains color (incl. accessories)', '包含顏色（含配件）'],
                      style: ['Style / details', '風格／特色'],
                      occasion: ['Occasion (source)', '來源場合'],
                    }[key][zh ? 1 : 0]
                  }
                </span>
                <select
                  className="tool-control"
                  value={facets[key]}
                  onChange={(event) => onFacetsChange({ ...facets, [key]: event.target.value })}
                >
                  <option value="">{zh ? '全部' : 'All'}</option>
                  {CLOTHING_FACET_OPTIONS[key]
                    .filter((option) => CLOTHING_FACET_COUNTS[key][option.value] > 0)
                    .map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label[zh ? 1 : 0]}
                      </option>
                    ))}
                </select>
              </label>
            ))}
            <p className="clothing-discovery-hint">
              {zh
                ? '依素材文字描述分類；未提供的細節標示為未標示。'
                : 'Based on recorded descriptions. Missing details are unspecified.'}
            </p>
          </div>
        </details>
      )}
    </div>
  );
}
