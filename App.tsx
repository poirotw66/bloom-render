/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import React, { useCallback, Suspense, lazy, useState } from 'react';
import { Link, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import Header from './components/Header';
import SiteFooter from './components/SiteFooter';
import { useGenerationSuccessCount } from './utils/generationSuccess';
import Spinner from './components/Spinner';
import { ErrorDisplay } from './components/ErrorDisplay';
import type { EditorLocationState } from './features/editor/EditorPage';
import { ROUTES, isEditRoutePath } from './constants/routes';
import { useLanguage } from './contexts/LanguageContext';
import { applyValidatedImageFile } from './utils/applyValidatedImageFile';
import './styles/tool-shell.css';
import './styles/studio-shell.css';
import './styles/tool-pages.css';
import { MaterialBasketProvider, useMaterialBasket } from './contexts/MaterialBasketContext';
import { ToolCommandsProvider } from './contexts/ToolCommandsContext';
import { CommandPaletteProvider } from './contexts/CommandPaletteContext';

const StarNudge = lazy(() => import('./components/StarNudge'));
const HistoryStorageNotice = lazy(() => import('./components/HistoryStorageNotice'));
const Drafts = lazy(() => import('./features/drafts/DraftsPage'));
const LayersPage = lazy(() => import('./features/layers/LayersPage'));
const QualityPage = lazy(() => import('./features/quality/QualityPage'));
const FlowsPage = lazy(() => import('./features/flows/FlowsPage'));
const ConvertPage = lazy(() => import('./features/convert/ConvertPage'));
const VaultPage = lazy(() => import('./features/vault/VaultPage'));
const Workshop = lazy(() => import('./features/workshop/WorkshopPage'));
const HomeFooter = lazy(() => import('./components/HomeFooter'));
const StartScreen = lazy(() => import('./components/StartScreen'));
const HistoryPage = lazy(() => import('./features/history/HistoryPage'));
const IdPhotoPage = lazy(() => import('./features/idphoto/IdPhotoPage'));
const IdPhotoBatchPage = lazy(() => import('./features/idphoto/IdPhotoBatchPage'));
const PortraitPage = lazy(() => import('./features/portrait/PortraitPage'));
const TravelPage = lazy(() => import('./features/travel/TravelPage'));
const ThemedPage = lazy(() => import('./features/themed/ThemedPage'));
const PhotographyServicePage = lazy(
  () => import('./features/photography-service/PhotographyServicePage'),
);
const CoupleGroupPage = lazy(() => import('./features/couple-group/CoupleGroupPage'));
const StyleCollagePage = lazy(() => import('./features/style-collage/StyleCollagePage'));
const MultiPersonPage = lazy(() => import('./features/multi-person/MultiPersonPage'));
const TryOnPage = lazy(() => import('./features/tryon/TryOnPage'));
const MaterialsPage = lazy(() => import('./features/materials/MaterialsPage'));
const EnhancePage = lazy(() => import('./features/enhance/EnhancePage'));
const RestorePage = lazy(() => import('./features/restore/RestorePage'));
const EditorPage = lazy(() => import('./features/editor/EditorPage'));
const PromptGalleryPage = lazy(() => import('./features/prompt-gallery/PromptGalleryPage'));
const RemixPage = lazy(() => import('./features/remix/RemixPage'));
const OpenRouterCallbackPage = lazy(() => import('./features/oauth/OpenRouterCallbackPage'));
const MaterialBasket = lazy(() => import('./components/MaterialBasket'));

function MaterialBasketHost() {
  const { isOpen } = useMaterialBasket();
  return isOpen ? (
    <Suspense fallback={null}>
      <MaterialBasket />
    </Suspense>
  ) : null;
}

const App: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, language } = useLanguage();
  const isHomeRoute = location.pathname === ROUTES.HOME;
  const isTryOnRoute = location.pathname === ROUTES.TRY_ON;
  const isEditRoute = isEditRoutePath(location.pathname);

  const successes = useGenerationSuccessCount();
  const [showStorageNotice, setStorageNotice] = useState(false);
  React.useEffect(() => {
    const show = () => setStorageNotice(true);
    window.addEventListener('studio-history-issue', show);
    return () => window.removeEventListener('studio-history-issue', show);
  }, []);
  const [draftError, showError] = useState(false);
  React.useEffect(() => {
    const alert = () => showError(true);
    window.addEventListener('studio-draft-error', alert);
    return () => window.removeEventListener('studio-draft-error', alert);
  }, []);
  const zh = language === 'zh-TW';
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleImageUpload = useCallback(
    (file: File) => {
      void applyValidatedImageFile(
        file,
        t,
        (validFile) => {
          setUploadError(null);
          void (async () => {
            const pending = (await import('./utils/pendingRemix')).consumePendingRemix();
            let editorPreset: EditorLocationState['galleryPreset'] | null = null;
            if (pending) {
              const { remixToEditorPreset } = await import('./utils/applyViralTemplate');
              editorPreset = await remixToEditorPreset(pending);
            }
            const state: EditorLocationState = {
              initialFile: validFile,
              ...(editorPreset ? { galleryPreset: editorPreset } : {}),
            };
            navigate(ROUTES.EDIT, { state });
          })();
        },
        setUploadError,
      );
    },
    [navigate, t],
  );

  return (
    <MaterialBasketProvider>
      <ToolCommandsProvider>
        <CommandPaletteProvider>
          <div
            className={`min-h-svh text-gray-100 flex flex-col ${isHomeRoute ? 'home-app' : `tool-shell${isTryOnRoute ? ' tool-shell--tryon' : ''}`}`}
          >
            <a href="#main-content" className="skip-link">
              {t('a11y.skip_to_content')}
            </a>
            <Header onImageSelected={handleImageUpload} />
            <main
              id="main-content"
              tabIndex={-1}
              className={
                isHomeRoute
                  ? 'home-main flex-grow w-full max-w-[1600px] mx-auto px-5 py-4 sm:p-6 md:p-8 flex flex-col justify-center min-w-0 focus:outline-none max-[640px]:pb-24 items-center'
                  : isTryOnRoute
                    ? 'tool-main tool-main--workbench'
                    : `tool-main wrap tool-shell-wrap flex-grow min-w-0 ${isEditRoute ? 'items-start' : 'items-center'}`
              }
            >
              {draftError && (
                <button role="alert" className="p-4" onClick={() => showError(false)}>
                  {zh
                    ? '草稿未儲存，請檢查瀏覽器空間。'
                    : 'Draft not saved. Check browser storage.'}{' '}
                  ×
                </button>
              )}
              {showStorageNotice && !isTryOnRoute && (
                <Suspense fallback={null}>
                  <HistoryStorageNotice />
                </Suspense>
              )}
              {uploadError && !isEditRoute && (
                <div className="w-full max-w-2xl mb-4">
                  <ErrorDisplay message={uploadError} />
                </div>
              )}
              <Suspense
                fallback={
                  <div className="studio-skeleton flex items-center justify-center min-h-[40vh]">
                    <Spinner />
                  </div>
                }
              >
                <Routes>
                  <Route path={ROUTES.DRAFTS} element={<Drafts />} />
                  <Route path={ROUTES.LAYERS} element={<LayersPage />} />
                  <Route path={ROUTES.QUALITY} element={<QualityPage />} />
                  <Route path={ROUTES.FLOWS} element={<FlowsPage />} />
                  <Route path={ROUTES.CONVERT} element={<ConvertPage />} />
                  <Route path={ROUTES.VAULT} element={<VaultPage />} />
                  <Route path={ROUTES.WORKSHOP} element={<Workshop />} />
                  <Route
                    path={ROUTES.HOME}
                    element={
                      <StartScreen
                        tab="upload"
                        onImageSelected={handleImageUpload}
                        navigate={navigate}
                      />
                    }
                  />
                  <Route
                    path={ROUTES.GENERATE}
                    element={
                      <StartScreen
                        tab="generate"
                        onImageSelected={handleImageUpload}
                        navigate={navigate}
                      />
                    }
                  />
                  <Route
                    path={ROUTES.HISTORY}
                    element={<HistoryPage onImageSelected={handleImageUpload} />}
                  />
                  <Route
                    path={ROUTES.ID_PHOTO}
                    element={<IdPhotoPage onImageSelected={handleImageUpload} />}
                  />
                  <Route
                    path={ROUTES.ID_PHOTO_BATCH}
                    element={<IdPhotoBatchPage onImageSelected={handleImageUpload} />}
                  />
                  <Route
                    path={ROUTES.PORTRAIT}
                    element={<PortraitPage onImageSelected={handleImageUpload} />}
                  />
                  <Route
                    path={ROUTES.TRAVEL}
                    element={<TravelPage onImageSelected={handleImageUpload} />}
                  />
                  <Route
                    path={ROUTES.THEMED}
                    element={<ThemedPage onImageSelected={handleImageUpload} />}
                  />
                  <Route
                    path={ROUTES.COUPLE_GROUP}
                    element={<CoupleGroupPage onImageSelected={handleImageUpload} />}
                  />
                  <Route path={ROUTES.STYLE_COLLAGE} element={<StyleCollagePage />} />
                  <Route path={ROUTES.MULTI_PERSON} element={<MultiPersonPage />} />
                  <Route
                    path={ROUTES.TRY_ON}
                    element={<TryOnPage onImageSelected={handleImageUpload} />}
                  />
                  <Route path={ROUTES.MATERIALS} element={<MaterialsPage />} />
                  <Route path={`${ROUTES.MATERIALS}/:id`} element={<MaterialsPage />} />
                  <Route
                    path={ROUTES.ENHANCE}
                    element={<EnhancePage onImageSelected={handleImageUpload} />}
                  />
                  <Route
                    path={ROUTES.RESTORE}
                    element={<RestorePage onImageSelected={handleImageUpload} />}
                  />
                  <Route path={ROUTES.PHOTOGRAPHY_SERVICE} element={<PhotographyServicePage />} />
                  <Route path={ROUTES.EDIT} element={<EditorPage />} />
                  <Route path={ROUTES.PROMPT_GALLERY} element={<PromptGalleryPage />} />
                  <Route path={ROUTES.REMIX} element={<RemixPage />} />
                  <Route path={ROUTES.OPENROUTER_OAUTH} element={<OpenRouterCallbackPage />} />
                  <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
                </Routes>
              </Suspense>
            </main>
            {isHomeRoute ? (
              <Suspense fallback={null}>
                <HomeFooter onImageSelected={handleImageUpload} />
              </Suspense>
            ) : (
              !isTryOnRoute && <SiteFooter />
            )}
            {[ROUTES.HOME, ROUTES.DRAFTS, ROUTES.HISTORY].some((p) => p === location.pathname) && (
              <nav className="studio-dock" aria-label={zh ? '快速切換' : 'Quick access'}>
                {[
                  [ROUTES.HOME, zh ? '首頁' : 'Home'],
                  [ROUTES.TRY_ON, zh ? '換裝' : 'Style'],
                  [ROUTES.WORKSHOP, zh ? '工作台' : 'Workshop'],
                  isHomeRoute
                    ? [ROUTES.DRAFTS + '?resume=1', zh ? '繼續' : 'Resume']
                    : [ROUTES.DRAFTS, zh ? '草稿' : 'Drafts'],
                  [ROUTES.HISTORY, zh ? '作品' : 'Library'],
                ].map(([path, name]) => (
                  <Link
                    key={path}
                    to={path}
                    aria-current={location.pathname === path ? 'page' : undefined}
                  >
                    {name}
                  </Link>
                ))}
              </nav>
            )}
            {successes > 0 && (
              <Suspense fallback={null}>
                <StarNudge />
              </Suspense>
            )}
            <MaterialBasketHost />
          </div>
        </CommandPaletteProvider>
      </ToolCommandsProvider>
    </MaterialBasketProvider>
  );
};

export default App;
