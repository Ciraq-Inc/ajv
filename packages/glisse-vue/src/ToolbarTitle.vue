<script setup lang="ts">
/** A window's title in its toolbar, as on macOS: a line of bold type, with a smaller line under it. Too long, it's cut short. */
defineProps<{ title: string; subtitle?: string | false }>();
</script>

<template>
  <div class="lg-toolbar-title">
    <span class="lg-toolbar-title-text">{{ title }}</span>
    <span v-if="subtitle != null && subtitle !== false" class="lg-toolbar-subtitle">{{ subtitle }}</span>
  </div>
</template>
