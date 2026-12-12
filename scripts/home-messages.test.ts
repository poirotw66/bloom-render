import { describe, it, expect } from 'vitest';
import { homeMessages } from './home-messages.mjs';
import { TOOL_NAVIGATION } from '../constants/toolNavigation';
import { VIRAL_TEMPLATE_CARDS } from '../constants/viralTemplateCards';
import { enMessages } from '../locales/en';
import { zhTWMessages } from '../locales/zh-TW';

describe('homepage language bootstrap', () => {
  it.each([enMessages, zhTWMessages])(
    'contains every localized tool label and template',
    (messages) => {
      const home = homeMessages(messages);
      for (const key of ['main.compare_before', 'main.compare_after', 'main.compare_slider_label'])
        expect(home[key], key).toBeTruthy();
      for (const item of TOOL_NAVIGATION.flatMap((group) => group.items)) {
        if (item.labelKey !== 'materials.title')
          expect(home[item.labelKey], item.labelKey).toBeTruthy();
        if (item.detailKey) expect(home[item.detailKey]).toBeTruthy();
      }
      for (const card of VIRAL_TEMPLATE_CARDS) {
        expect(home[card.titleKey]).toBeTruthy();
        expect(home[card.descriptionKey]).toBeTruthy();
        expect(home[card.thumbnailAltKey]).toBeTruthy();
      }
      expect(Object.keys(home).length).toBeLessThan(Object.keys(messages).length);
    },
  );
});
