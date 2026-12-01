<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from "vue";
import { attachScrollEdges } from "./internal/scroll.js";

/**
 * Softens what a scroll view holds as it passes under what lies over its top, and keeps its scroller clear of that.
 * Render it after the view, inside the `.lg-scroll` around it. Used by ScrollArea and Modal.
 */
const props = withDefaults(defineProps<{ view?: HTMLElement | null; bar?: boolean; foot?: boolean }>(), { bar: false, foot: false });
let stop: (() => void) | undefined;
const start = () => {
  stop?.();
  stop = props.view ? attachScrollEdges(props.view, props.bar, props.foot) : undefined;
};
onMounted(start);
watch(() => [props.view, props.bar, props.foot], start, { flush: "post" });
onBeforeUnmount(() => stop?.());
</script>

<template>
  <div class="lg-scroll-edge" :data-bar="bar ? '' : undefined" aria-hidden="true"><i /><i /><i /><i /></div>
  <div v-if="foot" class="lg-scroll-edge" data-foot="" aria-hidden="true"><i /><i /><i /><i /></div>
  <div class="lg-scroller" aria-hidden="true" tabindex="-1"><i /></div>
</template>
