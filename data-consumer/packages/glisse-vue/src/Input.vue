<script setup lang="ts">
import { ref } from "vue";
import { isOn, useControllable, useRefraction, useSplitAttrs } from "./internal/use-glass";

/** A field of glass, as a macOS text field. `icon` and `trailing` are slots; `clearable` shows a clear button once it has text. */
defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{ modelValue?: string; defaultValue?: string; clearable?: boolean; size?: "sm" | "md" | "lg" }>(),
  { modelValue: undefined, defaultValue: "", clearable: undefined },
);
const emit = defineEmits<{ "update:modelValue": [string] }>();
const root = ref<HTMLElement>();
const input = ref<HTMLInputElement>();
const pressed = ref(false);
const { root: rootAttrs, inner, attrs } = useSplitAttrs();
const { value, set } = useControllable(
  () => props.modelValue,
  () => props.defaultValue,
  (v) => emit("update:modelValue", v),
);
useRefraction(root);

const showClear = () => (props.clearable ?? attrs.type === "search") && !!value.value && !isOn(attrs.disabled);
const onFocus = (e: FocusEvent) => {
  if (e.target === input.value) root.value?.toggleAttribute("data-focus-ring", !pressed.value);
  pressed.value = false;
};
const onBlur = (e: FocusEvent) => {
  if (e.target === input.value) root.value?.removeAttribute("data-focus-ring");
  pressed.value = false;
};
const onMouseDown = (e: MouseEvent) => {
  const at = e.target as HTMLElement;
  if (at === input.value || at.closest("button")) return;
  e.preventDefault();
  input.value?.focus();
};
const clear = () => {
  set("");
  input.value?.focus();
};
defineExpose({ input, focus: () => input.value?.focus(), blur: () => input.value?.blur() });
</script>

<template>
  <div
    ref="root"
    class="lg-glass lg-input"
    v-bind="rootAttrs()"
    :data-size="size"
    @pointerdown.capture="pressed = true"
    @focusin="onFocus"
    @focusout="onBlur"
    @mousedown="onMouseDown"
  >
    <span v-if="$slots.icon" class="lg-input-icon"><slot name="icon" /></span>
    <input ref="input" v-bind="inner()" :value="value" @input="set(($event.target as HTMLInputElement).value)" />
    <span v-if="$slots.trailing" class="lg-input-trailing"><slot name="trailing" /></span>
    <button
      v-if="showClear()"
      type="button"
      class="lg-input-clear"
      aria-label="Clear"
      @pointerdown.prevent
      @click="clear"
    >
      <svg viewBox="0 0 16 16" fill="currentColor" fill-rule="evenodd" aria-hidden="true">
        <path
          d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1ZM8.00 8.99 9.80 10.79 10.79 9.80 8.99 8.00 10.79 6.20 9.80 5.21 8.00 7.01 6.20 5.21 5.21 6.20 7.01 8.00 5.21 9.80 6.20 10.79Z"
        />
      </svg>
    </button>
  </div>
</template>
