import { inject, provide, ref, type InjectionKey, type Ref } from "vue";

export interface SubMenuGroupContext {
  openId: Ref<string | null>;
  setOpenId: (id: string | null) => void;
}

const SUB_MENU_GROUP_KEY: InjectionKey<SubMenuGroupContext> = Symbol("subMenuGroup");
const MENU_CLOSE_KEY: InjectionKey<() => void> = Symbol("menuClose");

export function provideSubMenuGroup(): SubMenuGroupContext {
  const openId = ref<string | null>(null);
  const ctx: SubMenuGroupContext = {
    openId,
    setOpenId: (id: string | null) => {
      openId.value = id;
    },
  };
  provide(SUB_MENU_GROUP_KEY, ctx);
  return ctx;
}

export function injectSubMenuGroup(): SubMenuGroupContext | null {
  return inject(SUB_MENU_GROUP_KEY, null);
}

export function provideMenuClose(close: () => void): void {
  provide(MENU_CLOSE_KEY, close);
}

export function injectMenuClose(): (() => void) | null {
  return inject(MENU_CLOSE_KEY, null);
}
