<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useControllable, useRefraction, useSplitAttrs, isOn } from "./internal/use-glass";

export interface SelectItem { value: string; label: string; disabled?: boolean }

/**
 * A button of glass that shows one choice and pops up the rest, as a macOS pop-up button. The list is the
 * browser's own, so it's the system's on a phone, and it labels and submits as a select.
 */
defineOptions({ inheritAttrs: false });
const props = defineProps<{ items: SelectItem[]; modelValue?: string; defaultValue?: string; size?: "sm" | "md" | "lg" }>();
const emit = defineEmits<{ "update:modelValue": [string] }>();
const root = ref<HTMLElement>();
const select = ref<HTMLSelectElement>();
const { root: rootAttrs, inner, attrs } = useSplitAttrs();
const initial = props.defaultValue ?? props.items[0]?.value ?? "";
const { value, set } = useControllable<string>(
  () => props.modelValue,
  () => initial,
  (v) => emit("update:modelValue", v),
);
useRefraction(root);

let off: (() => void) | undefined;
onMounted(() => {
  const form = select.value?.form;
  if (!form) return;
  const reset = () =>
    setTimeout(() => {
      if (value.value !== initial) set(initial);
      if (select.value) select.value.value = initial;
    });
  form.addEventListener("reset", reset);
  off = () => form.removeEventListener("reset", reset);
});
onBeforeUnmount(() => off?.());
defineExpose({ select });
</script>

<template>
  <span ref="root" class="lg-glass lg-select" v-bind="rootAttrs()" :data-disabled="isOn(attrs.disabled) ? '' : undefined" :data-size="size">
    <select ref="select" v-bind="inner()" :value="value" @change="set(($event.target as HTMLSelectElement).value)">
      <option v-for="item in items" :key="item.value" :value="item.value" :disabled="item.disabled" :selected="item.value === value">
        {{ item.label }}
      </option>
    </select>
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m5 6.5 3-3 3 3M5 9.5l3 3 3-3" /></svg>
  </span>
</template>
