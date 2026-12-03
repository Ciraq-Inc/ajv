<script lang="ts">
import type { Component, VNode } from "vue";
export interface SegmentItem {
  value: string;
  label: string;
  /** TabBar only: an icon (a component or vnode) shown above the label. */
  icon?: Component | VNode;
  /** TabBar only: makes the tab a link, and the bar navigation. */
  href?: string;
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { SEGMENT_LENS, TAB_LENS, attach } from "./internal/segments.js";
import { useControllable, useRefraction } from "./internal/use-glass";
import SegmentContent from "./SegmentContent";

/** The shared body of TabBar and SegmentedControl: a row of choices with one selected, under a selection that lifts into a lens while held. */
const props = withDefaults(
  defineProps<{
    kind: "tab-bar" | "segmented";
    items: SegmentItem[];
    modelValue?: string | null;
    defaultValue?: string | null;
    /** What renders a tab with an `href`: "a", or a router link such as NuxtLink or RouterLink. */
    link?: string | Component;
    size?: "sm" | "md" | "lg";
  }>(),
  { modelValue: undefined, defaultValue: null, link: "a" },
);
const emit = defineEmits<{ "update:modelValue": [string] }>();

const segmented = computed(() => props.kind === "segmented");
const bar = ref<HTMLElement>();
const glass = ref<HTMLElement>();
const thumb = ref<HTMLElement>();
const labels = ref<HTMLElement>();
const lensed = ref<HTMLElement>();
const lens = ref<HTMLElement>();
const tint = ref<HTMLElement>();
const row = ref<HTMLElement>();

const { value, set } = useControllable<string | null>(
  () => props.modelValue,
  () => props.defaultValue,
  (v) => emit("update:modelValue", v as string),
);
const selected = computed(() => props.items.findIndex((item) => item.value === value.value));
const signature = computed(() => props.items.map((item) => item.value).join("\n"));
const navigation = computed(() => !segmented.value && props.items.every((item) => item.href !== undefined));
const icons = computed(() => !segmented.value && props.items.some((item) => item.icon !== undefined));

useRefraction(glass);
useRefraction(lens, { selection: () => true, bends: () => segmented.value });

let controller: ReturnType<typeof attach> | null = null;
const mount = () => {
  controller?.destroy();
  controller = attach(
    {
      bar: bar.value, glass: glass.value, thumb: thumb.value, labels: labels.value, lensed: lensed.value,
      lens: lens.value, tint: tint.value, row: row.value,
    },
    segmented.value ? SEGMENT_LENS : TAB_LENS,
    !segmented.value,
    (index: number) => {
      const item = props.items[index];
      if (item) set(item.value);
    },
  );
  controller.setActive(selected.value);
};
onMounted(mount);
watch([signature, segmented], mount, { flush: "post" });
watch(selected, (index) => controller?.setActive(index), { flush: "post" });
onBeforeUnmount(() => {
  controller?.destroy();
  controller = null;
});
const linkProps = (item: SegmentItem) => (props.link === "a" ? { href: item.href } : { href: item.href, to: item.href });
defineExpose({ el: bar });
</script>

<template>
  <div
    ref="bar"
    :role="segmented ? 'radiogroup' : navigation ? 'navigation' : 'tablist'"
    :data-icons="icons ? '' : undefined"
    :data-size="size"
    :class="segmented ? 'lg-segmented' : 'lg-tab-bar'"
    :style="{ '--lg-index': Math.max(selected, 0), '--lg-tabs': items.length }"
  >
    <span ref="glass" class="lg-glass lg-tab-bar-glass" aria-hidden="true" />
    <span v-if="segmented" ref="thumb" class="lg-segmented-thumb" aria-hidden="true" />
    <span ref="labels" class="lg-tab-labels" role="none">
      <template v-for="(item, index) in items" :key="item.value">
        <component
          :is="link"
          v-if="item.href !== undefined"
          v-bind="linkProps(item)"
          class="lg-tab"
          :data-selected="index === selected ? '' : undefined"
          :aria-current="index === selected ? 'page' : undefined"
          :draggable="false"
        >
          <span class="lg-tab-face"><SegmentContent :label="item.label" :icon="item.icon" /></span>
        </component>
        <button
          v-else
          type="button"
          :role="segmented ? 'radio' : 'tab'"
          class="lg-tab"
          :data-selected="index === selected ? '' : undefined"
          :aria-selected="segmented ? undefined : index === selected"
          :aria-checked="segmented ? index === selected : undefined"
          :tabindex="index === selected || (selected < 0 && index === 0) ? 0 : -1"
        >
          <span class="lg-tab-face"><SegmentContent :label="item.label" :icon="item.icon" /></span>
        </button>
      </template>
    </span>
    <span ref="lensed" class="lg-tab-labels lg-tab-lensed" aria-hidden="true">
      <span v-for="(item, index) in items" :key="item.value" class="lg-tab-copy" :data-selected="index === selected ? '' : undefined">
        <SegmentContent :label="item.label" :icon="item.icon" />
      </span>
    </span>
    <span ref="tint" class="lg-tab-tint" aria-hidden="true">
      <span ref="row" class="lg-tab-row">
        <span v-for="item in items" :key="item.value" class="lg-tab-copy"><SegmentContent :label="item.label" :icon="item.icon" /></span>
      </span>
    </span>
    <span ref="lens" class="lg-glass lg-tab-lens" aria-hidden="true"><span class="lg-tab-rim" /></span>
  </div>
</template>
