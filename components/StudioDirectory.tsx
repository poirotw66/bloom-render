import { tools, type Tool } from '../constants/workshopTools';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { ROUTES as R } from '../constants/routes';
export default function StudioDirectory() {
  const { language, t } = useLanguage();
  const z = language === 'zh-TW';
  const sections = [
    [z ? '開始' : 'Start', [R.GENERATE, R.PHOTOGRAPHY_SERVICE]],
    [z ? '攝影棚' : 'Studio', [R.PORTRAIT, R.TRAVEL, R.ID_PHOTO, R.THEMED, R.COUPLE_GROUP]],
    [z ? '造型' : 'Styling', [R.TRY_ON, 'hair', 'makeup', 'model']],
    [
      z ? '影像工具' : 'Image tools',
      [
        R.LAYERS,
        R.QUALITY,
        R.FLOWS,
        R.CONVERT,
        R.WORKSHOP,
        'resize',
        'crop',
        'color',
        'brand',
        'watermark',
        'background',
        'extend',
        'remove',
        'eraseText',
        'poster',
        'cutout',
        'product',
        R.ENHANCE,
        R.RESTORE,
      ],
    ],
    [z ? '素材' : 'Materials', [R.MATERIALS, R.PROMPT_GALLERY]],
    [z ? '作品庫' : 'Library', [R.HISTORY, R.DRAFTS, R.VAULT]],
  ] as const;
  const labels: Record<string, string> = {
    [R.GENERATE]: t('history.type.generate'),
    [R.PHOTOGRAPHY_SERVICE]: t('start.tab_service'),
    [R.PORTRAIT]: t('history.type.portrait'),
    [R.TRAVEL]: t('history.type.travel'),
    [R.ID_PHOTO]: t('history.type.idphoto'),
    [R.THEMED]: t('history.type.themed'),
    [R.COUPLE_GROUP]: t('start.tab_couple_group'),
    [R.TRY_ON]: t('history.type.tryon'),
    [R.LAYERS]: t('history.type.layers'),
    [R.QUALITY]: t('history.type.quality'),
    [R.FLOWS]: t('history.type.flows'),
    [R.CONVERT]: t('history.type.convert'),
    [R.VAULT]: t('history.type.vault'),
    [R.WORKSHOP]: t('history.type.workshop'),
    [R.ENHANCE]: t('history.type.enhance'),
    [R.RESTORE]: t('history.type.restore'),
    [R.MATERIALS]: t('materials.title'),
    [R.PROMPT_GALLERY]: t('prompt_gallery.title'),
    [R.HISTORY]: t('history.title'),
    [R.DRAFTS]: t('studio.drafts'),
  };
  return (
    <section className="home-section" id="directory" aria-labelledby="directory-title">
      <div className="wrap home-wrap studio-map">
        <h2 id="directory-title">{z ? '所有工具' : 'All tools'}</h2>
        <details>
          <summary>{z ? '第一次使用？' : 'Getting started'}</summary>
          <ol>
            <li>
              {z
                ? '選擇工具並上傳照片，也可以用範例試做。'
                : 'Choose a tool and upload a photo or try an example.'}
            </li>
            <li>
              {z
                ? '在工作台加入裁切或調色步驟。AI 操作需在設定中連接服務，可設定月預算。'
                : 'Add a crop or colour adjustment in the workshop. Connect an AI provider in Settings and set a monthly budget for paid edits.'}
            </li>
            <li>
              {z
                ? '下載成品或從草稿繼續。本機資料可在作品庫管理。'
                : 'Download the result or resume a draft. Manage local copies in your library.'}
            </li>
          </ol>
        </details>
        {sections.map(([title, paths]) => (
          <div key={title}>
            <h3>{title}</h3>
            <div>
              {paths.map((path) => (
                <Link key={path} to={path.startsWith('/') ? path : R.WORKSHOP + '?tool=' + path}>
                  {labels[path] || tools[path as Tool][+z]}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
