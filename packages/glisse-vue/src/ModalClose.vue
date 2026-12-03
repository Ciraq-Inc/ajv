<script setup lang="ts">
import { useSlots } from "vue";
import Button from "./Button.vue";
import { useModal } from "./internal/modal-context";

/** A button that closes the Modal. With nothing in it, the cross for the header's corner; with a label, a button as any other. */
defineOptions({ inheritAttrs: false });
const modal = useModal("ModalClose");
const slots = useSlots();
const cross = () => !slots.default && !slots.icon;
const onClick = (event: MouseEvent) => {
  if (!event.defaultPrevented) modal.close();
};
</script>
<template>
  <Button v-bind="$attrs" :class="cross() && 'lg-sheet-close'" :aria-label="cross() ? 'Close' : undefined" @click="onClick">
    <template v-if="cross() || $slots.icon" #icon>
      <slot name="icon">
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg>
      </slot>
    </template>
    <slot />
  </Button>
</template>
