<script setup lang="ts">
import { computed, ref } from "vue";
import ScrollEdges from "./ScrollEdges.vue";

/**
 * A view that scrolls under a bar, as a window's content does under its toolbar on macOS: what passes behind the bar is
 * blurred and faded to a line at the bar's foot. `class` and `style` size the area; the slot is what scrolls.
 */
const props = defineProps<{ bar?: number | string; foot?: number | string }>();
const view = ref<HTMLElement | null>(null);
const length = (value: number | string) => (typeof value === "number" ? `${value}px` : value);
const depth = computed(() => ({
  ...(props.bar == null ? {} : { "--lg-edge-top-size": length(props.bar) }),
  ...(props.foot == null ? {} : { "--lg-edge-bottom-size": length(props.foot) }),
}));
defineExpose({ view });
</script>

<template>
  <div class="lg-scroll lg-scroll-area" :data-bar="bar == null ? undefined : ''" :data-foot="foot == null ? undefined : ''" :style="depth">
    <div :ref="(el) => (view = el as HTMLElement | null)" class="lg-scroll-view"><slot /></div>
    <ScrollEdges :view="view" :bar="bar != null" :foot="foot != null" />
  </div>
</template>
