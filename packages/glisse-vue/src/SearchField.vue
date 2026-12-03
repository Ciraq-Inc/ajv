<script setup lang="ts">
import Input from "./Input.vue";

/** An `Input` for searching: a magnifier icon, a "Search" placeholder and, once it has text, a button that clears it. */
defineOptions({ inheritAttrs: false });
defineProps<{ modelValue?: string; defaultValue?: string; size?: "sm" | "md" | "lg" }>();
defineEmits<{ "update:modelValue": [string] }>();
</script>

<template>
  <Input
    type="search"
    placeholder="Search"
    v-bind="$attrs"
    :model-value="modelValue"
    :default-value="defaultValue"
    :size="size"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <template #icon>
      <slot name="icon">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true">
          <circle cx="7" cy="7.25" r="4.6" />
          <path d="m10.4 10.65 3.1 3.1" />
        </svg>
      </slot>
    </template>
    <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
  </Input>
</template>
