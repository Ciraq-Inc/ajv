<script setup lang="ts">
import type { Component } from "vue";
import Segments, { type SegmentItem } from "./Segments.vue";

/**
 * A row of tabs on glass, as iOS 26's tab bar: the selection springs between them, follows a drag and lifts into a lens
 * while held. Tabs with an `href` are links, and the bar is then navigation: pass `:link="NuxtLink"` (or RouterLink) for the router.
 */
withDefaults(
  defineProps<{ items: SegmentItem[]; modelValue?: string | null; defaultValue?: string | null; link?: string | Component }>(),
  { modelValue: undefined, defaultValue: null, link: "a" },
);
defineEmits<{ "update:modelValue": [string] }>();
</script>

<template>
  <Segments
    kind="tab-bar"
    :items="items"
    :model-value="modelValue"
    :default-value="defaultValue"
    :link="link"
    @update:model-value="$emit('update:modelValue', $event)"
  />
</template>
