<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useControllable, usePress, useRefraction, useSplitAttrs } from "./internal/use-glass";

/**
 * Two buttons on one piece of glass that take a number down or up a step. It shows no number itself: put the value
 * beside it. `v-model` (a number); holding a button repeats. With `name` it posts with its form and resets with it.
 */
defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{ modelValue?: number; defaultValue?: number; min?: number; max?: number; step?: number; name?: string; disabled?: boolean; size?: "sm" | "md" | "lg" }>(),
  { modelValue: undefined, defaultValue: 0, min: -Infinity, max: Infinity, step: 1 },
);
const emit = defineEmits<{ "update:modelValue": [number] }>();
const el = ref<HTMLElement>();
const split = useSplitAttrs();
usePress(el);
useRefraction(el);
const { value, set } = useControllable<number>(() => props.modelValue, () => props.defaultValue, (v) => emit("update:modelValue", v));

onMounted(() => {
  const form = el.value?.closest("form");
  if (!form || props.name == null) return;
  const reset = () => value.value !== props.defaultValue && set(props.defaultValue);
  form.addEventListener("reset", reset);
  stopForm = () => form.removeEventListener("reset", reset);
});
let stopForm: (() => void) | undefined;

const places = () => (String(props.step).split(".")[1] ?? "").length;
const by = (direction: number) => {
  const next = Math.min(props.max, Math.max(props.min, Number((value.value + direction * props.step).toFixed(places()))));
  if (next !== value.value) set(next);
};
let held = 0;
const release = () => {
  clearTimeout(held);
  clearInterval(held);
};
onBeforeUnmount(() => {
  release();
  stopForm?.();
});
const down = (direction: number) => (event: PointerEvent) => {
  const spent = direction < 0 ? value.value <= props.min : value.value >= props.max;
  if (event.button !== 0 || spent) return;
  by(direction);
  release();
  held = window.setTimeout(() => {
    held = window.setInterval(() => by(direction), 100);
  }, 450);
};
// Keyboard clicks have no pointer: `detail` is 0 only for those.
const click = (direction: number) => (event: MouseEvent) => event.detail === 0 && by(direction);
const spent = (direction: number) => (direction < 0 ? value.value <= props.min : value.value >= props.max) || undefined;
</script>

<template>
  <div ref="el" role="group" :class="['lg-glass lg-stepper', split.root().class]" :style="split.root().style as any" :data-disabled="disabled ? '' : undefined" :data-size="size" v-bind="split.inner()">
    <button type="button" aria-label="Decrease" :aria-disabled="spent(-1)" :disabled="disabled" @click="click(-1)($event)" @pointerdown="down(-1)($event)" @pointerup="release" @pointerleave="release" @pointercancel="release">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9" /></svg>
    </button>
    <button type="button" aria-label="Increase" :aria-disabled="spent(1)" :disabled="disabled" @click="click(1)($event)" @pointerdown="down(1)($event)" @pointerup="release" @pointerleave="release" @pointercancel="release">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8 3.5v9" /></svg>
    </button>
    <output class="lg-stepper-value" aria-live="polite">{{ value }}</output>
    <input v-if="name != null" type="hidden" :name="name" :value="value" :disabled="disabled">
  </div>
</template>
