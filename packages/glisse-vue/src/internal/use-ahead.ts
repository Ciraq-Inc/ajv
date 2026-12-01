import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from "vue";
import { quiet, rehearsing, unseen } from "./engine.js";

/**
 * A sheet's or dialog's first opening is drawn ahead, as a first lift is: while the page is idle its glass comes into
 * view once, empty and where it can't be seen or reached, so a browser has what it takes to draw it before it's asked
 * for. Returns whether that's under way, and what to call once it's drawn. `shown` is whether the real one is in the page.
 */
export function useAhead(dialog: Ref<HTMLElement | undefined>, shown: Ref<boolean>, name: string) {
  const ahead = ref(false);
  let done: ((ok?: boolean) => void) | null = null;
  let stop: (() => void) | undefined;
  onMounted(() => {
    stop = rehearsing(
      (finish: (ok?: boolean) => void) => {
        const parent = dialog.value?.parentElement;
        if (quiet() || shown.value || !parent || unseen(parent)) return finish();
        done = finish;
        ahead.value = true;
      },
      () => {
        done = null;
        ahead.value = false;
      },
      () => `${name}|${dialog.value?.className}|${(dialog.value?.closest("[data-theme]") as HTMLElement | null)?.dataset.theme ?? ""}`,
      dialog.value?.parentElement,
    );
  });
  onBeforeUnmount(() => stop?.());
  watch(shown, (now) => {
    if (!now || !done) return;
    done();
    done = null;
    ahead.value = false;
  });
  const drawn = () => {
    ahead.value = false;
    done?.(true);
    done = null;
  };
  return { ahead: computed(() => ahead.value && !shown.value), drawn };
}
