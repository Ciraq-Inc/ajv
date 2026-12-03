<script lang="ts">
import type { Component, VNode } from "vue";
export interface ToolbarItem {
  label: string;
  /** An icon (a component or vnode). With one, `label` becomes the accessible name. */
  icon?: Component | VNode;
  onSelect?: (event: MouseEvent) => void;
  href?: string;
  target?: string;
  disabled?: boolean;
  pressed?: boolean;
}
/** `"spacer"`, a group of buttons (each on its own glass), or `{ slot: "name" }` to render your own content. */
export type ToolbarEntry = "spacer" | ToolbarItem[] | { slot: string };
</script>

<script setup lang="ts">
import { ref } from "vue";
import ToolbarGroup from "./ToolbarGroup.vue";

/** The bar across the top of a window, as on macOS: its buttons gathered into groups that each float on their own glass. */
defineProps<{ items: ToolbarEntry[] }>();
const el = ref<HTMLElement>();
const step = (event: KeyboardEvent) => {
  const root = el.value!;
  const target = event.target as HTMLElement;
  if (event.defaultPrevented || !target.matches(".lg-toolbar-item")) return;
  const forward = getComputedStyle(root).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
  const back = forward === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
  const by = event.key === forward ? 1 : event.key === back ? -1 : 0;
  const edge = event.key === "Home" ? 0 : event.key === "End" ? -1 : null;
  if (!by && edge === null) return;
  const buttons = [...root.querySelectorAll<HTMLElement>(".lg-toolbar-item:not(:disabled)")];
  const to = edge === null ? buttons[buttons.indexOf(target) + by] : buttons.at(edge);
  if (!to) return;
  event.preventDefault();
  to.focus();
};
</script>

<template>
  <div ref="el" role="toolbar" class="lg-toolbar" @keydown="step">
    <template v-for="(entry, index) in items" :key="index">
      <span v-if="entry === 'spacer'" class="lg-toolbar-spacer" />
      <ToolbarGroup v-else-if="Array.isArray(entry)" :items="entry" />
      <div v-else class="lg-toolbar-slot"><slot :name="entry.slot" /></div>
    </template>
  </div>
</template>
