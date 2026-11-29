// @vitest-environment jsdom
import React, { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { MaterialBasketProvider } from '../contexts/MaterialBasketContext';
import { MATERIAL_BASKET_STORAGE_KEY } from '../utils/materialBasket';
import { TRYON_MATERIALS } from '../constants/tryOnMaterials';
import { groupMaterials } from '../constants/materialGroups';
import { matchesPoseFilters } from '../constants/poseMetadata.mjs';
import MaterialsPage from '../features/materials/MaterialsPage';
import TryOnMaterialPicker from '../features/tryon/TryOnMaterialPicker';
import { PoseMaterialFilters, type PoseFilterValues } from './PoseMaterialFields';

const allGroupCount = groupMaterials(TRYON_MATERIALS).length;
const poseGroupCount = groupMaterials(
  TRYON_MATERIALS.filter((material) => material.role === 'pose'),
).length;
const threeQuarterFaces = groupMaterials(
  TRYON_MATERIALS.filter((material) => matchesPoseFilters(material, { view: 'three-quarter' })),
).map((group) => group.materials[0].id);
const englishThreeQuarterFaces = groupMaterials(
  TRYON_MATERIALS.filter(
    (material) =>
      matchesPoseFilters(material, { view: 'three-quarter' }) || material.id === 'navy-wrap-dress',
  ),
).map((group) => group.materials[0].id);

vi.mock('../constants/tryOnMaterials', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../constants/tryOnMaterials')>();
  const { materialUiCatalog } = await import('../test-fixtures/materialUiCatalog');
  return { ...actual, TRYON_MATERIALS: materialUiCatalog(actual.TRYON_MATERIALS) };
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.removeItem('bloom_material_browser');
  localStorage.setItem('bloom_language', 'en');
});

function renderMaterials(path = '/materials') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LanguageProvider>
        <MaterialBasketProvider>
          <Routes>
            <Route path="/materials" element={<MaterialsPage />} />
            <Route path="/materials/:id" element={<MaterialsPage />} />
          </Routes>
        </MaterialBasketProvider>
      </LanguageProvider>
    </MemoryRouter>,
  );
}

function Picker() {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  return (
    <TryOnMaterialPicker
      selectedIds={selectedIds}
      canAddClothing
      onSelect={async (material) => setSelectedIds([material.id])}
      onRemove={(id) => setSelectedIds((current) => current.filter((value) => value !== id))}
    />
  );
}

function renderPicker() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <Picker />
      </LanguageProvider>
    </MemoryRouter>,
  );
}

describe('pose material controls', () => {
  it('labels controlled posture and view choices in the selected language', () => {
    localStorage.setItem('bloom_language', 'zh-TW');
    function Filters() {
      const [value, setValue] = useState<PoseFilterValues>({ posture: '', view: '' });
      return (
        <LanguageProvider>
          <PoseMaterialFilters value={value} onChange={setValue} />
        </LanguageProvider>
      );
    }
    render(<Filters />);
    fireEvent.change(screen.getByLabelText('姿態'), { target: { value: 'seated' } });
    fireEvent.change(screen.getByLabelText('拍攝視角'), { target: { value: 'profile' } });
    expect((screen.getByLabelText('姿態') as HTMLSelectElement).value).toBe('seated');
    expect((screen.getByLabelText('拍攝視角') as HTMLSelectElement).value).toBe('profile');
    expect(screen.getByRole('option', { name: '四分之三側面' })).toBeTruthy();
  });

  it('filters the catalog by posture and view without dropping the basket selection', async () => {
    renderMaterials();
    fireEvent.click(screen.getByTestId('basket-add-pose-relaxed-front'));
    fireEvent.change(screen.getByLabelText('Material type'), { target: { value: 'pose' } });
    expect(screen.getAllByTestId(/^basket-add-/)).toHaveLength(Math.min(24, poseGroupCount));
    fireEvent.change(screen.getByLabelText('Posture'), { target: { value: 'seated' } });
    fireEvent.change(screen.getByLabelText('View', { exact: true }), {
      target: { value: 'profile' },
    });
    const profileIds = groupMaterials(
      TRYON_MATERIALS.filter((material) =>
        matchesPoseFilters(material, { posture: 'seated', view: 'profile' }),
      ),
    )
      .slice(0, 24)
      .map((group) => `basket-add-${group.materials[0].id}`);
    expect(
      screen.getAllByTestId(/^basket-add-/).map((button) => button.getAttribute('data-testid')),
    ).toEqual(profileIds);
    fireEvent.change(screen.getByLabelText('Reference representation'), {
      target: { value: 'seated-study-profile-depth' },
    });
    expect(
      screen.getAllByTestId(/^basket-add-/).map((button) => button.getAttribute('data-testid')),
    ).toEqual(
      profileIds.map((id) =>
        id === 'basket-add-seated-study-profile-lineart'
          ? 'basket-add-seated-study-profile-depth'
          : id,
      ),
    );
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem(MATERIAL_BASKET_STORAGE_KEY)!).materialBasket.materialIds,
      ).toEqual(['pose-relaxed-front']),
    );
    fireEvent.change(screen.getByLabelText('Material type'), { target: { value: 'all' } });
    expect(screen.queryByLabelText('Posture')).toBeNull();
    expect(screen.getAllByTestId(/^basket-add-/)).toHaveLength(Math.min(24, allGroupCount));
    expect(screen.getByTestId('basket-add-pose-relaxed-front').getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.change(screen.getByLabelText('Material type'), { target: { value: 'pose' } });
    expect((screen.getByLabelText('Posture') as HTMLSelectElement).value).toBe('');
    expect((screen.getByLabelText('View', { exact: true }) as HTMLSelectElement).value).toBe('');
  });

  it('offers walking as a separate posture and keeps the selected exact depth view', () => {
    renderMaterials();
    fireEvent.change(screen.getByLabelText('Material type'), { target: { value: 'pose' } });
    fireEvent.change(screen.getByLabelText('Posture'), { target: { value: 'walking' } });
    fireEvent.change(screen.getByLabelText('View', { exact: true }), { target: { value: 'back' } });
    expect(
      screen.getAllByTestId(/^basket-add-/).map((button) => button.getAttribute('data-testid')),
    ).toEqual(['basket-add-walking-study-back-lineart']);
    fireEvent.change(screen.getByLabelText('Reference representation'), {
      target: { value: 'walking-study-back-depth' },
    });
    fireEvent.click(screen.getByTestId('basket-add-walking-study-back-depth'));
    expect(
      JSON.parse(localStorage.getItem(MATERIAL_BASKET_STORAGE_KEY)!).materialBasket.materialIds,
    ).toEqual(['walking-study-back-depth']);
  });

  it('shows an honest empty state for incompatible posture, view and keyword filters', () => {
    renderMaterials();
    fireEvent.change(screen.getByLabelText('Material type'), { target: { value: 'pose' } });
    fireEvent.change(screen.getByLabelText('Posture'), { target: { value: 'seated' } });
    fireEvent.change(screen.getByLabelText('View', { exact: true }), {
      target: { value: 'back' },
    });
    expect(
      screen.getAllByTestId(/^basket-add-/).map((button) => button.getAttribute('data-testid')),
    ).toEqual(['basket-add-seated-study-back-lineart']);
    fireEvent.change(screen.getByLabelText('Reference representation'), {
      target: { value: 'seated-study-back-depth' },
    });
    expect(screen.getByTestId('basket-add-seated-study-back-depth')).toBeTruthy();
    expect(screen.queryByTestId('basket-add-seated-study-back-lineart')).toBeNull();
    fireEvent.change(screen.getByLabelText('Search materials'), {
      target: { value: 'hand-on-hip' },
    });
    expect(screen.queryAllByTestId(/^basket-add-/)).toHaveLength(0);
    expect(screen.getByText('No materials match your search.')).toBeTruthy();
  });

  it('includes bilingual metadata labels and stable group IDs in catalog search', () => {
    renderMaterials();
    const query = screen.getByLabelText('Search materials');
    fireEvent.change(query, { target: { value: '四分之三側面' } });
    expect(
      screen.getAllByTestId(/^basket-add-/).map((button) => button.getAttribute('data-testid')),
    ).toEqual(threeQuarterFaces.slice(0, 24).map((id) => `basket-add-${id}`));
    expect(screen.getByTestId('basket-add-pose-hand-on-hip')).toBeTruthy();
    fireEvent.change(query, { target: { value: 'ＴＨＲＥＥ－ＱＵＡＲＴＥＲ' } });
    expect(screen.getByTestId('basket-add-pose-hand-on-hip')).toBeTruthy();
    expect(
      screen.getAllByTestId(/^basket-add-/).map((button) => button.getAttribute('data-testid')),
    ).toEqual(englishThreeQuarterFaces.slice(0, 24).map((id) => `basket-add-${id}`));
    fireEvent.change(query, { target: { value: 'relaxed-standing' } });
    expect(screen.getAllByTestId(/^basket-add-/)).toHaveLength(1);
    expect(screen.getByTestId('basket-add-pose-relaxed-front')).toBeTruthy();
  });

  it('shows real pose metadata and leaves camera height unspecified without inventing other views', () => {
    const view = renderMaterials('/materials/pose-seated-profile');
    const details = screen.getByTestId('pose-metadata');
    expect(details.textContent).toContain('Pose groupSeated');
    expect(details.textContent).toContain('ViewProfile');
    expect(details.textContent).toContain('Camera heightNot specified');
    expect(details.textContent).toContain('FramingFull body');
    expect(details.textContent).toContain('Available viewsProfile');
    expect(details.textContent).not.toContain('90');
    expect(screen.getByText(/Pose and camera:.*view=profile/)).toBeTruthy();
    view.unmount();
    renderMaterials('/materials/white-oxford-shirt');
    expect(screen.queryByTestId('pose-metadata')).toBeNull();
  });

  it('labels a generated pose by its title without advertising nonexistent camera or depth variants', () => {
    renderMaterials('/materials/pose-full-single-p061');
    const details = screen.getByTestId('pose-metadata');
    expect(details.textContent).toContain('Pose groupCrouch with hands on knees');
    expect(details.textContent).toContain('PostureSquatting');
    expect(details.textContent).toContain('Available viewsThree-quarter');
    expect(details.textContent).not.toContain('pose-full-single-p061');
    expect(screen.queryByTestId('pose-view-select')).toBeNull();
    expect(screen.queryByTestId('pose-representation-select')).toBeNull();
    expect(screen.getByText(/AI-generated pose reference/)).toBeTruthy();
  });

  it('preserves selected references while the try-on picker filters and resets categories', async () => {
    renderPicker();
    expect(screen.getAllByTestId(/^tryon-material-/)).toHaveLength(Math.min(24, allGroupCount));
    fireEvent.click(screen.getByRole('button', { name: 'Pose' }));
    fireEvent.change(screen.getByLabelText('View', { exact: true }), {
      target: { value: 'front' },
    });
    const front = screen.getByTestId('tryon-material-pose-relaxed-front');
    fireEvent.click(front);
    await waitFor(() => expect(front.getAttribute('aria-pressed')).toBe('true'));
    fireEvent.change(screen.getByLabelText('View', { exact: true }), {
      target: { value: 'profile' },
    });
    expect(screen.queryByTestId('tryon-material-pose-relaxed-front')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.queryByLabelText('View', { exact: true })).toBeNull();
    expect(
      screen.getByTestId('tryon-material-pose-relaxed-front').getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getAllByTestId(/^tryon-material-/)).toHaveLength(Math.min(24, allGroupCount));
    fireEvent.click(screen.getByRole('button', { name: 'Pose' }));
    expect((screen.getByLabelText('View', { exact: true }) as HTMLSelectElement).value).toBe('');
    expect(screen.getAllByTestId(/^tryon-material-/)).toHaveLength(Math.min(24, poseGroupCount));
  });

  it('finds metadata text in the try-on reference picker without changing the selected reference', () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText('Search references'), { target: { value: '未標示' } });
    expect(screen.getAllByTestId(/^tryon-material-/)).toHaveLength(3);
    fireEvent.change(screen.getByLabelText('Search references'), {
      target: { value: 'three-quarter' },
    });
    expect(
      screen.getAllByTestId(/^tryon-material-/).map((button) => button.getAttribute('data-testid')),
    ).toEqual(englishThreeQuarterFaces.slice(0, 24).map((id) => `tryon-material-${id}`));
    expect(screen.getByTestId('tryon-material-pose-hand-on-hip')).toBeTruthy();
  });

  it('changes detail route and basket ID with the actual view and representation', async () => {
    renderMaterials('/materials/standing-study-front-lineart');
    fireEvent.change(screen.getByTestId('pose-view-select'), { target: { value: 'profile' } });
    await waitFor(() =>
      expect(screen.getByTestId('basket-add-standing-study-profile-lineart')).toBeTruthy(),
    );
    fireEvent.change(screen.getByTestId('pose-representation-select'), {
      target: { value: 'depth' },
    });
    const add = await screen.findByTestId('basket-add-standing-study-profile-depth');
    fireEvent.click(add);
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem(MATERIAL_BASKET_STORAGE_KEY)!).materialBasket.materialIds,
      ).toEqual(['standing-study-profile-depth']),
    );
    expect(screen.getByTestId('pose-metadata').textContent).toContain('Depth map');
  });

  it('replaces the selected picker reference with its exact view and representation', async () => {
    renderPicker();
    fireEvent.click(screen.getByTestId('tryon-material-standing-study-front-lineart'));
    await waitFor(() => expect(screen.getByTestId('pose-view-select')).toBeTruthy());
    fireEvent.change(screen.getByTestId('pose-view-select'), { target: { value: 'back' } });
    await waitFor(() =>
      expect(
        screen
          .getByTestId('tryon-material-standing-study-back-lineart')
          .getAttribute('aria-pressed'),
      ).toBe('true'),
    );
    fireEvent.change(screen.getByTestId('pose-representation-select'), {
      target: { value: 'depth' },
    });
    await waitFor(() =>
      expect(
        screen.getByTestId('tryon-material-standing-study-back-depth').getAttribute('aria-pressed'),
      ).toBe('true'),
    );
    expect(screen.queryByTestId('tryon-material-standing-study-front-lineart')).toBeNull();
    expect(screen.queryByTestId('tryon-material-standing-study-back-lineart')).toBeNull();
    expect((screen.getByTestId('pose-view-select') as HTMLSelectElement).value).toBe('back');
    expect((screen.getByTestId('pose-representation-select') as HTMLSelectElement).value).toBe(
      'depth',
    );
  });
});
