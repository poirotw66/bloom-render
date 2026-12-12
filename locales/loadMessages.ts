/**
 * @license
 * SPDX-License-Identifier: MIT
 */

export type Language = 'en' | 'zh-TW';
export type Messages = Record<string, string>;

declare const __LOCALE_CACHE_VERSION__: string;
declare const __HOME_MESSAGE_COUNTS__: Record<Language, number>;
declare const __LOCALE_MESSAGE_COUNTS__: Record<Language, number>;
const cacheVersion =
  typeof __LOCALE_CACHE_VERSION__ === 'undefined' ? 'test' : __LOCALE_CACHE_VERSION__;
const CACHE_NAME = `bloomrender-locale-messages:${import.meta.env.BASE_URL}`;
const loaded = new Map<string, Messages>();
const pending = new Map<string, Promise<Messages>>();
const failedImports = new Set<Language>();
let retrySequence = 0;

function expectedCount(language: Language, home: boolean) {
  if (home)
    return typeof __HOME_MESSAGE_COUNTS__ === 'undefined'
      ? undefined
      : __HOME_MESSAGE_COUNTS__[language];
  return typeof __LOCALE_MESSAGE_COUNTS__ === 'undefined'
    ? undefined
    : __LOCALE_MESSAGE_COUNTS__[language];
}

export async function fetchLocaleMessages(language: Language, home = false): Promise<Messages> {
  const base = new URL(import.meta.env.BASE_URL, window.location.origin);
  const response = await fetch(
    new URL(`locale-messages-${language}-${home ? 'home-' : ''}${cacheVersion}.json`, base),
  );
  if (!response.ok) throw new Error('Unable to load locale JSON');
  const messages: unknown = await response.json();
  const expected = expectedCount(language, home);
  if (
    !messages ||
    typeof messages !== 'object' ||
    Array.isArray(messages) ||
    !('app.title' in messages) ||
    !('start.title_part1' in messages) ||
    (expected !== undefined && Object.keys(messages).length !== expected) ||
    !Object.values(messages).every((value) => typeof value === 'string' && value.trim())
  )
    throw new Error('Invalid locale JSON');
  return messages as Messages;
}

async function importMessages(language: Language, home: boolean): Promise<Messages> {
  // Production dictionaries are data, not executable modules. Retain the module
  // path as a resilient fallback and the existing exact-build offline cache.
  if (import.meta.env.PROD) {
    try {
      return await fetchLocaleMessages(language, home);
    } catch {
      /* fallback module below */
    }
  }
  // Browsers retain failed module imports. A fresh URL lets Retry download the
  // same build's chunk again without reloading the app or losing user input.
  if (failedImports.has(language) && import.meta.env.PROD) {
    const base = new URL(import.meta.env.BASE_URL, window.location.origin);
    const response = await fetch(new URL(`locale-modules-${cacheVersion}.json`, base));
    if (!response.ok) throw new Error('Unable to load locale module manifest');
    const modules: Record<Language, string> = await response.json();
    const url = new URL(modules[language], base);
    url.searchParams.set('retry', String(++retrySequence));
    const module = await import(/* @vite-ignore */ url.href);
    return language === 'en' ? module.enMessages : module.zhTWMessages;
  }
  try {
    return language === 'en'
      ? (await import('./en')).enMessages
      : (await import('./zh-TW')).zhTWMessages;
  } catch (error) {
    failedImports.add(language);
    throw error;
  }
}

function cacheUrl(language: Language, home: boolean): string {
  const base = new URL(import.meta.env.BASE_URL, window.location.origin);
  return new URL(`__locale-cache/${language}${home ? '-home' : ''}/${cacheVersion}`, base).href;
}

async function readOfflineMessages(language: Language, home: boolean): Promise<Messages | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const cache = await caches.open(CACHE_NAME);
    const response = await cache.match(cacheUrl(language, home));
    if (!response) return null;
    const messages: unknown = await response.json();
    const count = expectedCount(language, home);
    return messages &&
      typeof messages === 'object' &&
      !Array.isArray(messages) &&
      'app.title' in messages &&
      'start.title_part1' in messages &&
      (count === undefined || Object.keys(messages).length === count) &&
      Object.values(messages).every(
        (message) => typeof message === 'string' && message.trim() !== '',
      )
      ? (messages as Messages)
      : null;
  } catch {
    return null;
  }
}

async function saveOfflineMessages(
  language: Language,
  messages: Messages,
  home: boolean,
): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    const cache = await caches.open(CACHE_NAME);
    const url = cacheUrl(language, home);
    await cache.put(url, new Response(JSON.stringify(messages)));
    // Retain only the current dictionary for each language, scoped to this app's base.
    const prefix = url.slice(0, url.lastIndexOf('/') + 1);
    for (const request of await cache.keys()) {
      if (request.url.startsWith(prefix) && request.url !== url) await cache.delete(request);
    }
  } catch {
    // Offline storage is optional, including in private browsing.
  }
}

export function getLoadedMessages(language: Language, home = false): Messages | undefined {
  return loaded.get(language) ?? (home ? loaded.get(language + '-home') : undefined);
}

/** Import only the requested dictionary; retain an exact-build copy for offline reloads. */
export function loadMessages(language: Language, home = false): Promise<Messages> {
  const key = home ? language + '-home' : language;
  const cached = getLoadedMessages(language, home);
  if (cached) return Promise.resolve(cached);
  const existing = pending.get(key);
  if (existing) return existing;

  const request = (async () => {
    let messages: Messages;
    try {
      messages = await importMessages(language, home);
      // The module fallback always carries the full dictionary.
      const full = !home || Object.keys(messages).length === expectedCount(language, false);
      if (full) loaded.set(language, messages);
      void saveOfflineMessages(language, messages, !full);
    } catch (error) {
      const offline =
        (await readOfflineMessages(language, false)) ??
        (home ? await readOfflineMessages(language, true) : null);
      if (!offline) throw error;
      messages = offline;
    }
    loaded.set(key, messages);
    return messages;
  })().finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}
