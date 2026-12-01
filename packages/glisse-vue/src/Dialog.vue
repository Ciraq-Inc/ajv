<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import DialogCard, { type DialogLatest } from "./DialogCard.vue";
import { useAhead } from "./internal/use-ahead";

/**
 * A card of glass in the middle of the window that asks or says one thing, as a macOS alert does, and holds the page
 * until it's answered. `v-model:open`; put the buttons in the `actions` slot.
 */
const props = withDefaults(
  defineProps<{ open?: boolean; defaultOpen?: boolean; title?: string; description?: string; dismissible?: boolean }>(),
  { open: undefined, defaultOpen: false, dismissible: true },
);
const emit = defineEmits<{ "update:open": [boolean] }>();
const el = ref<HTMLElement>();
const id = useId();
const own = ref(props.defaultOpen);
const open = computed(() => props.open ?? own.value);
const shown = ref(open.value);
watch(open, (now) => {
  if (now && !shown.value) shown.value = true;
}, { flush: "sync" });
const { ahead, drawn } = useAhead(el, shown, "dialog");
const latest: DialogLatest = {
  get open() { return open.value; },
  get dismissible() { return props.dismissible; },
  ask(next) {
    if (props.open === undefined) own.value = next;
    emit("update:open", next);
  },
  left: () => (shown.value = false),
  drawn: () => drawn(),
};
defineExpose({ el });
</script>

<template>
  <dialog
    ref="el"
    :role="dismissible ? undefined : 'alertdialog'"
    :aria-labelledby="title == null ? undefined : `${id}-title`"
    :aria-describedby="description == null ? undefined : `${id}-description`"
    class="lg-dialog"
  >
    <DialogCard v-if="ahead" key="ahead" :latest="latest" :ahead="true" :open="false" />
    <DialogCard v-if="shown" key="shown" :latest="latest" :ahead="false" :open="open">
      <h2 v-if="title != null" :id="`${id}-title`" class="lg-dialog-title">{{ title }}</h2>
      <p v-if="description != null" :id="`${id}-description`" class="lg-dialog-description">{{ description }}</p>
      <slot />
      <div v-if="$slots.actions" class="lg-dialog-actions"><slot name="actions" /></div>
    </DialogCard>
  </dialog>
</template>
