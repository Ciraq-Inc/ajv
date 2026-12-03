import { computed, onBeforeUnmount, onMounted, onUpdated, ref, useAttrs, watch, type Ref } from "vue";
import { attachPress, attachRefraction } from "./engine.js";

type Refraction = { refit(): void; destroy(): void };
export type El = Ref<HTMLElement | null | undefined>;

/** Glisse's `usePress`: the spring-y press. `active` can turn it off (glass that only sometimes answers a press). */
export function usePress(el: El, active: () => boolean = () => true) {
  let stop: (() => void) | null = null;
  const start = () => {
    stop?.();
    stop = el.value && active() ? attachPress(el.value, true) : null;
  };
  onMounted(start);
  watch(active, start);
  onBeforeUnmount(() => {
    stop?.();
    stop = null;
  });
}

/**
 * Glisse's `useRefraction`: bends and frosts what is behind the element, and paints its lit rim.
 * `selection` is for a lifted selection (a switch thumb, a segment); `bends` is whether it bends the backdrop.
 */
export function useRefraction(el: El, options: { selection?: () => boolean; bends?: () => boolean } = {}) {
  let handle: Refraction | null = null;
  const start = () => {
    handle?.destroy();
    handle = el.value ? attachRefraction(el.value, options.selection?.() ?? false, options.bends?.() ?? true) : null;
  };
  onMounted(start);
  watch([() => options.selection?.() ?? false, () => options.bends?.() ?? true], start);
  // React ran `refit` after every render; this is the same.
  onUpdated(() => handle?.refit());
  onBeforeUnmount(() => {
    handle?.destroy();
    handle = null;
  });
}

/** Both of them, which is what almost every glass control does. */
export function useGlass(el: El, options: { press?: () => boolean; selection?: () => boolean; bends?: () => boolean } = {}) {
  usePress(el, options.press ?? (() => true));
  useRefraction(el, options);
}

/**
 * Glisse's `useControllable`, in Vue's terms: `v-model` (`modelValue`) is the controlled value, `defaultValue` the
 * uncontrolled start, and `emit` tells the parent. A `modelValue` of `undefined` means uncontrolled.
 */
export function useControllable<T>(model: () => T | undefined, initial: () => T, emit: (value: T) => void) {
  const local = ref(initial()) as Ref<T>;
  const value = computed<T>(() => {
    const m = model();
    return m !== undefined ? m : local.value;
  });
  const set = (next: T) => {
    if (model() === undefined) local.value = next;
    emit(next);
  };
  return { value, set };
}

/** Vue's `inheritAttrs: false` split: `class` and `style` go to the root, the rest to the inner element. */
export function useSplitAttrs() {
  const attrs = useAttrs();
  return {
    root: () => ({ class: attrs.class, style: attrs.style }) as Record<string, unknown>,
    inner: () => {
      const { class: _c, style: _s, ...rest } = attrs;
      return rest as Record<string, unknown>;
    },
    attrs,
  };
}

export const flag = (on: unknown) => (on ? "" : undefined);
export const isOn = (v: unknown) => v !== undefined && v !== false && v !== null;
