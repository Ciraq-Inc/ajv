<script setup lang="ts">
import { ref } from "vue";
import { flag, useGlass } from "./internal/use-glass";

/**
 * The material itself, as SwiftUI's `glassEffect`: a surface that bends, frosts and lights what's behind it,
 * in the shape its border radius gives it.
 */
const props = defineProps<{ variant?: "regular" | "clear"; interactive?: boolean; tint?: string }>();
const el = ref<HTMLElement>();
useGlass(el, { press: () => !!props.interactive });
defineExpose({ el });
</script>

<template>
  <div
    ref="el"
    class="lg-glass"
    :data-variant="variant"
    :data-interactive="flag(interactive)"
    :data-tint="flag(tint)"
    :style="tint ? { '--lg-tint': tint } : undefined"
  >
    <slot />
  </div>
</template>
