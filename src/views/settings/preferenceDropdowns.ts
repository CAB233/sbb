import { computed } from "vue";

import type { ThemePreference } from "../../app/context";
import { LANGUAGES, useI18n, type LanguagePreference } from "../../app/i18n";

const THEME_PREFERENCES: readonly ThemePreference[] = ["auto", "light", "dark"];
const LANGUAGE_VALUES: readonly LanguagePreference[] = [
  "auto",
  ...LANGUAGES.map((language) => language.value),
];

export function useThemeDropdown(
  theme: () => ThemePreference,
  onChange: (next: ThemePreference) => void,
) {
  const { t } = useI18n();
  const items = computed(() => [t("System"), t("Light"), t("Dark")]);
  const index = computed(() => {
    const found = THEME_PREFERENCES.indexOf(theme());
    return found === -1 ? 0 : found;
  });

  function select(idx: number) {
    onChange(THEME_PREFERENCES[idx] ?? "auto");
  }

  return { items, index, select };
}

export function useLanguageDropdown() {
  const { t, preference, setPreference } = useI18n();
  const items = computed(() => [t("System"), ...LANGUAGES.map((language) => language.label)]);
  const index = computed(() => {
    const found = LANGUAGE_VALUES.indexOf(preference.value);
    return found === -1 ? 0 : found;
  });

  function select(idx: number) {
    setPreference(LANGUAGE_VALUES[idx] ?? "auto");
  }

  return { items, index, select };
}
