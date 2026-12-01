<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { useControllable } from "./internal/use-glass";

/** A box that's ticked or not, as a macOS checkbox. It's the browser's own, so it labels and submits as one. */
const props = withDefaults(
  defineProps<{ modelValue?: boolean; defaultChecked?: boolean; indeterminate?: boolean }>(),
  { modelValue: undefined, defaultChecked: false, indeterminate: false },
);
const emit = defineEmits<{ "update:modelValue": [boolean] }>();
const el = ref<HTMLInputElement>();
const { value, set } = useControllable(
  () => props.modelValue,
  () => props.defaultChecked,
  (v) => emit("update:modelValue", v),
);
const sync = () => {
  if (el.value) el.value.indeterminate = props.indeterminate;
};
onMounted(sync);
watch(() => props.indeterminate, sync);
defineExpose({ el });
</script>

<template>
  <input
    ref="el"
    type="checkbox"
    class="lg-checkbox"
    :checked="value"
    @change="set(($event.target as HTMLInputElement).checked)"
  />
</template>
