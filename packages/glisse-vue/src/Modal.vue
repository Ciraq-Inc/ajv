<script setup lang="ts">
import { computed, provide, ref, useAttrs, useId, watch } from "vue";
import DialogCard, { type DialogLatest } from "./DialogCard.vue";
import ModalAction from "./ModalAction.vue";
import ModalClose from "./ModalClose.vue";
import ModalHeader from "./ModalHeader.vue";
import ModalTitle from "./ModalTitle.vue";
import ScrollEdges from "./ScrollEdges.vue";
import { MODAL } from "./internal/modal-context";
import { useAhead } from "./internal/use-ahead";

/**
 * A panel of glass in the middle of the window for whatever a page needs to ask for at length, as a form. It holds the
 * page until it's closed, and what it holds scrolls when it's taller than the window. `v-model:open`.
 *
 * Slots: default (the body), `footer` (the buttons along the bottom), `action` (the header's far corner), and `header`
 * to replace the whole header with ModalHeader / ModalTitle / ModalClose / ModalAction.
 */
const props = withDefaults(
  defineProps<{ open?: boolean; defaultOpen?: boolean; title?: string; closeButton?: boolean; dismissible?: boolean; size?: "sm" | "md" | "lg" }>(),
  { open: undefined, defaultOpen: false, closeButton: true, dismissible: true },
);
const emit = defineEmits<{ "update:open": [boolean] }>();
const attrs = useAttrs();
const el = ref<HTMLElement>();
const bodyEl = ref<HTMLElement | null>(null);
const id = useId();
const own = ref(props.defaultOpen);
const open = computed(() => props.open ?? own.value);
const shown = ref(open.value);
watch(open, (now) => {
  if (now && !shown.value) shown.value = true;
}, { flush: "sync" });
const { ahead, drawn } = useAhead(el, shown, "modal");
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
const named = ref(false);
provide(MODAL, { title: `${id}-title`, body: bodyEl, named, close: () => latest.open && latest.ask(false) });
defineExpose({ el });
</script>

<template>
  <dialog
    ref="el"
    :aria-labelledby="(named || title != null) && attrs['aria-label'] == null ? `${id}-title` : undefined"
    class="lg-dialog lg-modal"
    :data-size="size"
  >
    <DialogCard v-if="ahead" key="ahead" :latest="latest" :ahead="true" :open="false" card-class="lg-modal-card">
      <span class="lg-ahead-thumb" aria-hidden="true" />
    </DialogCard>
    <DialogCard v-if="shown" key="shown" :latest="latest" :ahead="false" :open="open" card-class="lg-modal-card">
      <div class="lg-scroll lg-modal-scroll">
        <div :ref="(node) => (bodyEl = node as HTMLElement | null)" class="lg-modal-body"><slot /></div>
        <ScrollEdges :view="bodyEl" :bar="$slots.header != null || title != null || closeButton || $slots.action != null" />
      </div>
      <div v-if="$slots.footer" class="lg-modal-footer"><slot name="footer" /></div>
      <slot v-if="$slots.header" name="header" />
      <ModalHeader v-else-if="title != null || closeButton || $slots.action">
        <ModalTitle v-if="title != null">{{ title }}</ModalTitle>
        <ModalClose v-if="closeButton" :data-side="$slots.action ? 'near' : 'far'" />
        <ModalAction v-if="$slots.action"><slot name="action" /></ModalAction>
      </ModalHeader>
    </DialogCard>
  </dialog>
</template>
