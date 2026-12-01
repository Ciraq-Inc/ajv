<script setup lang="ts">
import { useId } from "vue";
import { useControllable } from "./internal/use-glass";

export interface RadioItem { value: string; label: string; disabled?: boolean }

/** A choice of one from a few, as macOS radio buttons. They're the browser's own, so arrows move the choice and a form submits it. */
const props = withDefaults(
  defineProps<{
    items: RadioItem[];
    modelValue?: string | null;
    defaultValue?: string | null;
    name?: string;
    disabled?: boolean;
    orientation?: "vertical" | "horizontal";
  }>(),
  { modelValue: undefined, defaultValue: null, orientation: "vertical" },
);
const emit = defineEmits<{ "update:modelValue": [string] }>();
const own = useId();
const { value, set } = useControllable<string | null>(
  () => props.modelValue,
  () => props.defaultValue,
  (v) => emit("update:modelValue", v as string),
);
</script>

<template>
  <div role="radiogroup" :aria-orientation="orientation" class="lg-radio-group" :data-orientation="orientation">
    <label
      v-for="item in items"
      :key="item.value"
      class="lg-radio"
      :data-disabled="disabled || item.disabled ? '' : undefined"
    >
      <input
        type="radio"
        :name="name ?? own"
        :value="item.value"
        :checked="item.value === value"
        :disabled="disabled || item.disabled"
        @change="set(item.value)"
      />
      <span>{{ item.label }}</span>
    </label>
  </div>
</template>
