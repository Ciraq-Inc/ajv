<script setup lang="ts">
import { ref } from "vue";
import { useGlass } from "./internal/use-glass";
import type { ToolbarItem } from "./Toolbar.vue";

defineProps<{ items: ToolbarItem[] }>();
const el = ref<HTMLElement>();
useGlass(el);
</script>

<template>
  <div ref="el" role="group" class="lg-glass lg-toolbar-group">
    <template v-for="(item, index) in items" :key="index">
      <a
        v-if="item.href != null && !item.disabled"
        class="lg-toolbar-item"
        :href="item.href"
        :target="item.target"
        :rel="item.target === '_blank' ? 'noopener' : undefined"
        :draggable="false"
        :aria-label="item.icon == null ? undefined : item.label"
        :title="item.icon == null ? undefined : item.label"
        @click="item.onSelect?.($event)"
      >
        <component :is="item.icon" v-if="item.icon != null" />
        <template v-else>{{ item.label }}</template>
      </a>
      <button
        v-else
        type="button"
        class="lg-toolbar-item"
        :aria-pressed="item.pressed"
        :disabled="item.disabled"
        :aria-label="item.icon == null ? undefined : item.label"
        :title="item.icon == null ? undefined : item.label"
        @click="item.onSelect?.($event)"
      >
        <component :is="item.icon" v-if="item.icon != null" />
        <template v-else>{{ item.label }}</template>
      </button>
    </template>
  </div>
</template>
