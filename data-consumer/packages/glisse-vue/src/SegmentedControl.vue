<script setup lang="ts">
import Segments, { type SegmentItem } from "./Segments.vue";

/** A choice between a few options, as iOS 26's segmented control: a thumb on a track that, held or dragged, lifts into a lens. Use `v-model`. */
withDefaults(
  defineProps<{ items: Pick<SegmentItem, "value" | "label">[]; modelValue?: string | null; defaultValue?: string | null; size?: "sm" | "md" | "lg" }>(),
  { modelValue: undefined, defaultValue: null },
);
defineEmits<{ "update:modelValue": [string] }>();
</script>

<template>
  <Segments
    kind="segmented"
    :items="items"
    :model-value="modelValue"
    :default-value="defaultValue"
    :size="size"
    @update:model-value="$emit('update:modelValue', $event)"
  />
</template>
