<script setup lang="ts">
import { computed } from "vue";

/** A bar that fills as something gets done. `value` runs 0 to `max` (default 1); leave it out for indeterminate. */
const props = withDefaults(defineProps<{ value?: number | null; max?: number }>(), { max: 1 });
const done = computed(() =>
  props.value == null ? undefined : Math.min(1, Math.max(0, props.max > 0 ? props.value / props.max : 0)),
);
const now = computed(() => (props.value == null ? undefined : Math.min(props.max, Math.max(0, props.value))));
</script>

<template>
  <div
    role="progressbar"
    aria-valuemin="0"
    :aria-valuemax="max"
    :aria-valuenow="now"
    class="lg-progress"
    :data-indeterminate="done === undefined ? '' : undefined"
    :style="done === undefined ? undefined : { '--lg-progress': done }"
  >
    <span class="lg-progress-fill" />
  </div>
</template>
