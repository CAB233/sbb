import {
  computed,
  inject,
  onScopeDispose,
  provide,
  ref,
  watchEffect,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from "vue";

import { watchStoredValues } from "../lib/storage";
import {
  detectSystemLanguage,
  loadLanguagePreference,
  saveLanguagePreference,
  subscribeSystemLanguage,
  type LanguagePreference,
} from "./i18nCore";
import { LANGUAGES, TRANSLATIONS, type Language, type MessageKey, type PluralForms } from "./translations";

export { LANGUAGES };
export type { Language, LanguagePreference, MessageKey };

export type TranslateParams = Record<string, string | number>;
export type Translate = (key: MessageKey, params?: TranslateParams) => string;

const pluralRulesCache = new Map<Language, Intl.PluralRules>();

function translate(language: Language, key: MessageKey, params?: TranslateParams): string {
  const entry: string | PluralForms = language === "en" ? key : (TRANSLATIONS[key]?.[language] ?? key);
  let text: string;
  if (typeof entry === "string") {
    text = entry;
  } else {
    const count = typeof params?.count === "number" ? params.count : null;
    if (count === null) {
      text = entry.other;
    } else {
      let rules = pluralRulesCache.get(language);
      if (!rules) {
        rules = new Intl.PluralRules(language);
        pluralRulesCache.set(language, rules);
      }
      text = entry[rules.select(count)] ?? entry.other;
    }
  }
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

export interface I18n {
  language: ComputedRef<Language>;
  preference: Readonly<Ref<LanguagePreference>>;
  setPreference: (preference: LanguagePreference) => void;
  t: Translate;
}

export const I18nKey: InjectionKey<I18n> = Symbol("i18n");

export function provideI18n(): I18n {
  const preference = ref<LanguagePreference>(loadLanguagePreference());
  const systemLanguage = ref<Language>(detectSystemLanguage());

  const unwatchStored = watchStoredValues(() => {
    preference.value = loadLanguagePreference();
  });
  const unwatchSystem = subscribeSystemLanguage(() => {
    systemLanguage.value = detectSystemLanguage();
  });
  onScopeDispose(() => {
    unwatchStored();
    unwatchSystem();
  });

  const language = computed<Language>(() =>
    preference.value === "auto" ? systemLanguage.value : preference.value,
  );

  watchEffect(() => {
    document.documentElement.lang = language.value;
    document.documentElement.dir = language.value === "fa" ? "rtl" : "ltr";
  });

  const setPreference = (next: LanguagePreference) => {
    saveLanguagePreference(next);
    preference.value = next;
  };

  const t: Translate = (key, params) => translate(language.value, key, params);

  const value: I18n = {
    language,
    preference,
    setPreference,
    t,
  };

  provide(I18nKey, value);
  return value;
}

export function useI18n(): I18n {
  const i18n = inject(I18nKey, null);
  if (!i18n) {
    throw new Error("missing i18n context");
  }
  return i18n;
}
