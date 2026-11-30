<script setup lang="ts">
import { computed } from "vue";
import { MiuixArrowPreference, MiuixCard, MiuixSmallTitle, MiuixText } from "miuix-vue";
import {
  Backup,
  ConvertFile,
  File,
  Info,
  ScreenMirroring,
  Tune,
} from "miuix-vue/icons";

import { navigate } from "../../app/context";
import { useDesktopHost, useLocalDesktopHost } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import PageHeader from "../../components/PageHeader.vue";
import { AppIcon, AppMenuLink, ContextMenuPopover, useContextMenu } from "../../components/ui";
import styles from "../SettingsView.module.css";

const { t } = useI18n();
const host = useDesktopHost();
const localHost = useLocalDesktopHost();

const {
  point: docPoint,
  close: closeDocMenu,
  triggerAttrs: docTriggerAttrs,
} = useContextMenu();
const {
  point: sourcePoint,
  close: closeSourceMenu,
  triggerAttrs: sourceTriggerAttrs,
} = useContextMenu();

const sourceUrl = computed(() =>
  host.value !== null
    ? "https://github.com/SagerNet/sing-box"
    : "https://github.com/CAB233/sbb",
);
</script>

<template>
  <div class="page">
    <PageHeader :title="t('Settings')" />
    <div class="settings-stack">
      <MiuixCard :class="styles.groupCard">
        <MiuixArrowPreference
          v-if="host === null"
          :title="t('Preferences')"
          @click="navigate('settings/preferences')"
        >
          <template #start>
            <AppIcon :icon="Tune" :size="20" color="var(--text-secondary)" />
          </template>
        </MiuixArrowPreference>

        <MiuixArrowPreference
          v-if="host !== null"
          :title="t('App')"
          @click="navigate('settings/app')"
        >
          <template #start>
            <AppIcon :icon="Info" :size="20" color="var(--text-secondary)" />
          </template>
        </MiuixArrowPreference>

        <MiuixArrowPreference
          v-if="localHost !== null"
          :title="t('Core')"
          @click="navigate('settings/core')"
        >
          <template #start>
            <AppIcon :icon="Backup" :size="20" color="var(--text-secondary)" />
          </template>
        </MiuixArrowPreference>

        <MiuixArrowPreference
          :title="host !== null ? t('Remote Control') : t('Servers')"
          @click="navigate('settings/servers')"
        >
          <template #start>
            <AppIcon :icon="ScreenMirroring" :size="20" color="var(--text-secondary)" />
          </template>
        </MiuixArrowPreference>
      </MiuixCard>

      <div class="miuix-section">
        <MiuixSmallTitle :text="t('About')" />
        <MiuixCard :class="styles.groupCard">
          <a
            class="m-basic-component m-basic-component--clickable"
            :class="styles.linkRow"
            href="https://sing-box.sagernet.org"
            target="_blank"
            rel="noreferrer"
            v-bind="host !== null ? docTriggerAttrs : {}"
          >
            <div class="m-basic-component__row">
              <div class="m-basic-component__start">
                <AppIcon :icon="File" :size="20" color="var(--text-secondary)" />
              </div>
              <div class="m-basic-component__center">
                <MiuixText type="headline1" weight="medium" color="var(--m-color-on-background)">
                  {{ t("Documentation") }}
                </MiuixText>
              </div>
              <div class="m-basic-component__end">
                <span class="m-arrow-preference__chevron">
                  <AppIcon
                    name="keyboard_arrow_right"
                    :size="18"
                    color="var(--m-color-on-surface-variant-actions)"
                  />
                </span>
              </div>
            </div>
          </a>

          <a
            class="m-basic-component m-basic-component--clickable"
            :class="styles.linkRow"
            :href="sourceUrl"
            target="_blank"
            rel="noreferrer"
            v-bind="host !== null ? sourceTriggerAttrs : {}"
          >
            <div class="m-basic-component__row">
              <div class="m-basic-component__start">
                <AppIcon :icon="ConvertFile" :size="20" color="var(--text-secondary)" />
              </div>
              <div class="m-basic-component__center">
                <MiuixText type="headline1" weight="medium" color="var(--m-color-on-background)">
                  {{ t("Source Code") }}
                </MiuixText>
              </div>
              <div class="m-basic-component__end">
                <span class="m-arrow-preference__chevron">
                  <AppIcon
                    name="keyboard_arrow_right"
                    :size="18"
                    color="var(--m-color-on-surface-variant-actions)"
                  />
                </span>
              </div>
            </div>
          </a>
        </MiuixCard>
      </div>
    </div>

    <ContextMenuPopover
      v-if="host !== null"
      :point="docPoint"
      @close="closeDocMenu"
    >
      <AppMenuLink href="https://sing-box.sagernet.org/changelog/">
        {{ t("Changelog") }}
      </AppMenuLink>
      <AppMenuLink href="https://sing-box.sagernet.org/configuration/">
        {{ t("Configuration") }}
      </AppMenuLink>
    </ContextMenuPopover>

    <ContextMenuPopover
      v-if="host !== null"
      :point="sourcePoint"
      @close="closeSourceMenu"
    >
      <AppMenuLink href="https://github.com/SagerNet/sing-box/releases">
        {{ t("Releases") }}
      </AppMenuLink>
    </ContextMenuPopover>
  </div>
</template>
