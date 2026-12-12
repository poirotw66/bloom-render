import type { ViralTemplateCard } from './viralTemplateCards';

export type CardDefinition = Omit<
  ViralTemplateCard,
  'titleKey' | 'descriptionKey' | 'thumbnailAltKey'
> & {
  key?: string;
};

export function toCard({ key, ...card }: CardDefinition): ViralTemplateCard {
  const prefix = `viral.${key ?? card.id.replaceAll('-', '_')}`;
  return Object.assign(card, {
    titleKey: `${prefix}.title`,
    descriptionKey: `${prefix}.desc`,
    thumbnailAltKey: `${prefix}.thumb_alt`,
  });
}

export const multiPersonDefinitions: Record<string, CardDefinition> = {
  'cny-portrait': {
    id: 'cny-portrait',
    thumbnail: 'examples/viral/cny-portrait.webp',
    category: 'social',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['social', 'new-year', 'family', 'viral'],
  },
  'couple-portrait': {
    id: 'couple-portrait',
    thumbnail: 'examples/viral/couple-portrait.webp',
    category: 'social',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '3:4',
    tab: 'retouch',
    tags: ['social', 'couple', 'multi-person', 'viral'],
  },
  'family-portrait': {
    id: 'family-portrait',
    thumbnail: 'examples/viral/family-portrait.webp',
    category: 'social',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['social', 'family', 'multi-person', 'viral'],
  },
  'friends-group': {
    id: 'friends-group',
    thumbnail: 'examples/viral/friends-group.webp',
    category: 'social',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['social', 'friends', 'multi-person', 'viral'],
  },
  'graduation-group': {
    id: 'graduation-group',
    thumbnail: 'examples/viral/graduation-group.webp',
    category: 'social',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['social', 'graduation', 'multi-person', 'viral'],
  },
  'camping-friends': {
    id: 'camping-friends',
    thumbnail: 'examples/viral/camping-friends.webp',
    category: 'social',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['social', 'camping', 'multi-person', 'viral'],
  },
  'birthday-party': {
    id: 'birthday-party',
    thumbnail: 'examples/viral/birthday-party.webp',
    category: 'holiday',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['holiday', 'birthday', 'multi-person', 'viral'],
  },
  'cafe-meetup': {
    id: 'cafe-meetup',
    thumbnail: 'examples/viral/cafe-meetup.webp',
    category: 'social',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['social', 'cafe', 'multi-person', 'viral'],
  },
  'airport-travel': {
    id: 'airport-travel',
    thumbnail: 'examples/viral/airport-travel.webp',
    category: 'social',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['social', 'travel', 'multi-person', 'viral'],
  },
  'sports-team': {
    id: 'sports-team',
    thumbnail: 'examples/viral/sports-team.webp',
    category: 'social',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['social', 'sports', 'multi-person', 'viral'],
  },
  'wedding-guests': {
    id: 'wedding-guests',
    thumbnail: 'examples/viral/wedding-guests.webp',
    category: 'costume',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['costume', 'wedding', 'multi-person', 'viral'],
  },
  'christmas-party': {
    id: 'christmas-party',
    thumbnail: 'examples/viral/christmas-party.webp',
    category: 'holiday',
    feature: 'retouch',
    supportsMultiPerson: true,
    aspectRatio: '4:3',
    tab: 'retouch',
    tags: ['holiday', 'christmas', 'multi-person', 'viral'],
  },
};
export const multiPersonCards = Object.values(multiPersonDefinitions).map(toCard);
