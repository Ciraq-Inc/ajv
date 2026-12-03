<script setup lang="ts">
import { computed, onBeforeUnmount, onBeforeUpdate, onMounted, onUpdated, ref, useAttrs, useSlots, watch } from "vue";
import { createSpring } from "./internal/engine.js";
import { flag, useGlass } from "./internal/use-glass";
import Spinner from "./Spinner.vue";

/**
 * A button of glass. `variant="filled"` is the primary action; `destructive` marks one that can't be undone;
 * `loading` swaps the icon for a Spinner and takes no presses. The label is the default slot, the icon the `icon` slot
 * (an icon alone makes a circle: give it an `aria-label`).
 */
defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{
    variant?: "glass" | "filled";
    destructive?: boolean;
    tint?: string;
    loading?: boolean;
    size?: "sm" | "md" | "lg";
    type?: "button" | "submit" | "reset";
  }>(),
  { variant: "glass", type: "button" },
);

const el = ref<HTMLButtonElement>();
const slots = useSlots();
const attrs = useAttrs();
useGlass(el);

const hasIcon = () => !!slots.icon;
const hasLabel = () => !!slots.default;
const slides = () => !hasIcon() && hasLabel();

// What the spinner is doing: in while busy, "out" while it slides away from a label, then gone.
const spin = ref<"in" | "out" | null>(props.loading ? "in" : null);
watch(
  () => props.loading,
  (loading) => {
    if (loading && spin.value !== "in") spin.value = "in";
    else if (!loading && spin.value === "in") spin.value = slides() ? "out" : null;
  },
  { flush: "pre" },
);

const widthOf = (node: HTMLElement) => parseFloat(getComputedStyle(node).width) || node.offsetWidth;

type Held = { spun: number; goal: number; spin: ReturnType<typeof createSpring>; width: ReturnType<typeof createSpring> };
let springs: Held | null = null;
let rest = "";
let natural: number | null = null;
let entered: "in" | "out" | null = spin.value;

onMounted(() => {
  const node = el.value!;
  const settle = () => {
    node.removeAttribute("data-morphing");
    node.style.width = rest;
  };
  const held: Held = {
    spun: 1,
    goal: 0,
    spin: createSpring(1, 600, 46, (value: number) => {
      if (value === held.spun) {
        node.style.removeProperty("--lg-spin");
        if (!value) if (spin.value === "out") spin.value = null;
      } else node.style.setProperty("--lg-spin", String(Math.min(1, Math.max(0, value))));
    }),
    width: createSpring(0, 600, 46, (value: number) => {
      if (value === held.goal) settle();
      else node.style.width = `${value}px`;
    }),
  };
  springs = held;
});

onBeforeUnmount(() => {
  const node = el.value;
  springs?.spin.stop();
  springs?.width.stop();
  if (node) {
    node.style.removeProperty("--lg-spin");
    if (node.hasAttribute("data-morphing")) {
      node.removeAttribute("data-morphing");
      node.style.width = rest;
    }
  }
  springs = null;
});

// Before the DOM changes, take its width; after, morph from that to the new one.
onBeforeUpdate(() => {
  const node = el.value;
  natural = node && !node.hasAttribute("data-morphing") ? widthOf(node) : null;
});

onUpdated(() => {
  const node = el.value;
  const held = springs;
  if (!node || !held) return;

  // The spinner arriving or leaving.
  const before = entered;
  entered = spin.value;
  if (before !== spin.value && spin.value) {
    held.spun = spin.value === "in" ? 1 : 0;
    if (before === null) held.spin.set(0, true);
    held.spin.set(held.spun);
  }

  // The width following what's inside.
  const was = natural;
  natural = null;
  const moving = node.hasAttribute("data-morphing");
  if (was === null && !moving) return;
  const from = moving ? widthOf(node) : (was as number);
  if (moving) node.style.width = rest;
  else rest = node.style.width;
  const spun = node.style.getPropertyValue("--lg-spin");
  if (spin.value) node.style.setProperty("--lg-spin", spin.value === "out" ? "0" : "1");
  const to = widthOf(node);
  if (spun) node.style.setProperty("--lg-spin", spun);
  else node.style.removeProperty("--lg-spin");
  if (!to || !from || from === to) {
    if (moving) {
      held.goal = to;
      held.width.set(to, true);
    }
    return;
  }
  node.setAttribute("data-morphing", "");
  node.style.width = `${from}px`;
  held.goal = to;
  if (!moving) held.width.set(from, true);
  held.width.set(to);
});

const rest$ = computed(() => {
  const { onClick: _c, ...others } = attrs as Record<string, unknown>;
  return others;
});
const onClick = (event: MouseEvent) => {
  if (props.loading) return event.preventDefault();
  const handler = attrs.onClick as ((e: MouseEvent) => void) | ((e: MouseEvent) => void)[] | undefined;
  if (Array.isArray(handler)) handler.forEach((fn) => fn(event));
  else handler?.(event);
};
const dataIcon = () => (spin.value || hasIcon() ? (hasLabel() ? "" : "only") : undefined);
defineExpose({ el });
</script>

<template>
  <button
    ref="el"
    v-bind="rest$"
    :type="type"
    class="lg-glass lg-button"
    :data-icon="dataIcon()"
    :data-variant="variant === 'glass' ? undefined : variant"
    :data-destructive="flag(destructive)"
    :data-tint="flag(tint)"
    :data-size="size"
    :data-loading="flag(loading)"
    :aria-busy="loading || undefined"
    :aria-disabled="loading || undefined"
    :style="tint ? { '--lg-tint': tint } : undefined"
    @click="onClick"
  >
    <Spinner v-if="spin" size="sm" aria-hidden="true" class="lg-button-spinner" :data-slide="slides() ? '' : undefined" />
    <slot v-else name="icon" />
    <slot />
  </button>
</template>
