import { useCubeStore } from '../stores/cubeStore';
import { translations, type TranslationKey } from '../i18n/translations';

export function useTranslation() {
  const lang = useCubeStore((s) => s.language);

  function t(key: TranslationKey, ...args: (string | number)[]): string {
    const entry = translations[lang]?.[key] ?? translations.zh[key];
    if (typeof entry === 'function') {
      return (entry as (...a: any[]) => string)(...args);
    }
    if (entry === undefined) return key;
    return entry;
  }

  return { t, lang };
}
