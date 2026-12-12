import { useState, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  characterSheet,
  views,
  newProfile,
  deleteCharacter,
  listCharacters,
  saveCharacter,
  exportCharacter,
  importCharacter,
  photoType,
  type View,
  type CharacterProfile,
} from '../utils/characterProfiles';
import { validateImageUploadMessage } from '../utils/imageValidation';
import { UI_BTN_SECONDARY, UI_BTN_PRIMARY, UI_INPUT, UI_FILE_PICKER } from '../utils/uiClasses';

function Photo({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return <img className="w-full h-28 object-contain" src={url || undefined} alt="" />;
}

export default function CharacterProfiles({
  disabled = false,
  onUse,
}: {
  disabled?: boolean;
  onUse: (file: File, description: string) => void;
}) {
  const { t, language } = useLanguage();
  const zh = language === 'zh-TW';
  const labels = zh
    ? ['正面', '左側', '右側', '半身', '全身']
    : ['Front', 'Left', 'Right', 'Half body', 'Full body'];
  const [profiles, setProfiles] = useState<CharacterProfile[]>([]);
  const [profile, setProfile] = useState(newProfile);
  const [excluded, setExcluded] = useState<View[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [storageIssue, setStorageIssue] = useState(false);
  useEffect(() => {
    let active = true;
    listCharacters()
      .then((items) => {
        if (active) setProfiles(items);
      })
      .catch(() => {
        if (active) setStorageIssue(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const pick = (next: CharacterProfile) => {
    setProfile(next);
    setExcluded([]);
    setMessage('');
  };
  const perform = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch {
      setMessage(
        zh
          ? '無法處理，請檢查檔案與瀏覽器儲存空間。'
          : 'Unable to process. Check the file and browser storage.',
      );
    } finally {
      setBusy(false);
    }
  };
  const selected = views.flatMap((view) =>
    !excluded.includes(view) && profile.photos[view] ? [profile.photos[view]] : [],
  );
  const canSave = !!profile.name.trim() && !!Object.keys(profile.photos).length;
  const update = (view: View, image?: File) => {
    const photos = { ...profile.photos };
    if (image) photos[view] = image;
    else delete photos[view];
    setProfile({ ...profile, photos });
    setExcluded(excluded.filter((v) => v !== view));
  };
  return (
    <details className="border-t theme-border py-4 text-sm theme-ink text-left">
      <summary className="font-semibold cursor-pointer">
        {zh ? '角色檔案' : 'Character profiles'} · {profiles.length}
      </summary>
      <fieldset disabled={disabled || busy} className="min-w-0 mt-4 space-y-3">
        <p className="theme-ink-muted">
          {zh
            ? '檔案只存在此瀏覽器。套用會以勾選的照片取代目前的參考圖，生成時會送至服務商。刪除不影響已套用的圖片、草稿及歷史。'
            : 'Profiles stay in this browser. Attaching replaces the reference with the checked views. Generation sends them to the provider. Deleting a profile leaves attachments, drafts and history intact.'}
        </p>
        {storageIssue && (
          <p role="alert">{zh ? '無法使用本機儲存' : 'Local storage unavailable'}</p>
        )}
        <label className="block">
          {zh ? '切換角色' : 'Choose profile'}
          <select
            className={UI_INPUT}
            value={profile.id}
            onChange={(e) => pick(profiles.find((p) => p.id === e.target.value) ?? newProfile())}
          >
            <option value="">{zh ? '新角色' : 'New profile'}</option>
            {profiles.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          {zh ? '角色名稱（僅本機）' : 'Profile name (local only)'}
          <input
            className={UI_INPUT}
            maxLength={80}
            value={profile.name}
            onChange={(e) => setProfile({ ...profile, name: e.target.value })}
          />
        </label>
        <label className="block">
          {zh ? '外觀與服裝（加入提示詞）' : 'Appearance and outfit (added to prompt)'}
          <textarea
            className={UI_INPUT}
            maxLength={1000}
            value={profile.description}
            onChange={(e) => setProfile({ ...profile, description: e.target.value })}
          />
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {views.map((view, index) => {
            const file = profile.photos[view];
            return (
              <div className="space-y-2 min-w-0" key={view}>
                <label className="block">
                  {labels[index]}
                  {file && <Photo file={file} />}
                  <input
                    type="file"
                    className={UI_FILE_PICKER + ' w-full text-xs'}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const image = e.target.files?.[0];
                      e.target.value = '';
                      if (image)
                        void perform(async () => {
                          if (!photoType.test(image.type)) {
                            setMessage(
                              zh ? '請使用 PNG、JPEG 或 WebP' : 'Choose PNG, JPEG or WebP',
                            );
                            return;
                          }
                          const error = await validateImageUploadMessage(image, t);
                          if (error) {
                            setMessage(error);
                            return;
                          }
                          update(view, image);
                        });
                    }}
                  />
                </label>
                {file && (
                  <div className="flex flex-wrap gap-2">
                    <label>
                      <input
                        type="checkbox"
                        checked={!excluded.includes(view)}
                        onChange={(e) =>
                          setExcluded(
                            e.target.checked
                              ? excluded.filter((v) => v !== view)
                              : [...excluded, view],
                          )
                        }
                      />{' '}
                      {zh ? '套用' : 'Include'} {labels[index]}
                    </label>
                    <button type="button" className="underline" onClick={() => update(view)}>
                      {zh ? '移除' : 'Remove'} {labels[index]}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={UI_BTN_PRIMARY}
            disabled={!selected.length}
            onClick={() =>
              void perform(async () => {
                const file = await characterSheet(selected);
                onUse(file, profile.description.trim());
                setMessage(zh ? '已套用' : 'Attached');
              })
            }
          >
            {zh ? '套用參考' : 'Attach reference'} × {selected.length}
          </button>
          <button
            type="button"
            className={UI_BTN_SECONDARY}
            disabled={!canSave || storageIssue}
            onClick={() =>
              void perform(async () => {
                const next = { ...profile, id: profile.id || crypto.randomUUID() };
                await saveCharacter(next);
                setProfiles(await listCharacters());
                setProfile(next);
                setMessage(zh ? '已儲存' : 'Saved');
              })
            }
          >
            {zh ? '儲存全部角度' : 'Save all views'}
          </button>
          {profile.id && (
            <button
              type="button"
              className={UI_BTN_SECONDARY}
              onClick={() => {
                if (window.confirm(zh ? '刪除此角色檔案？' : 'Delete this profile?'))
                  void perform(async () => {
                    await deleteCharacter(profile.id);
                    setProfiles(await listCharacters());
                    pick(newProfile());
                  });
              }}
            >
              {zh ? '刪除角色' : 'Delete profile'}
            </button>
          )}
          <button
            type="button"
            className={UI_BTN_SECONDARY}
            disabled={!canSave}
            onClick={() =>
              void perform(async () => {
                const file = await exportCharacter(profile);
                const link = document.createElement('a');
                link.href = URL.createObjectURL(file);
                link.download = 'character.json';
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 1000);
              })
            }
          >
            {zh ? '匯出全部照片與描述' : 'Export all photos and details'}
          </button>
        </div>
        <label className="block">
          {zh ? '匯入角色 JSON（最多 80 MB）' : 'Import profile JSON (up to 80 MB)'}
          <input
            className={UI_FILE_PICKER + ' w-full'}
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file)
                void perform(async () => {
                  pick(await importCharacter(file));
                  setMessage(zh ? '已匯入，請儲存角色。' : 'Imported. Save to keep this profile.');
                });
            }}
          />
        </label>
        <p role="status">{message}</p>
      </fieldset>
    </details>
  );
}
