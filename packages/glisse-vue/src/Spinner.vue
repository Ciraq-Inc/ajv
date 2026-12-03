<script setup lang="ts">
/** Spokes that light in turn while something of unknown length goes on, as a macOS spinning progress indicator. */
defineProps<{ size?: "sm" | "md" | "lg" }>();
defineOptions({ inheritAttrs: true });
</script>

<template>
  <span
    role="progressbar"
    :aria-label="$attrs['aria-labelledby'] ? undefined : 'Loading'"
    class="lg-spinner"
    :data-size="size"
  >
    <span v-for="n in 8" :key="n" aria-hidden="true" />
  </span>
</template>
