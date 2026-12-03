<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import { useModal } from "./internal/modal-context";

/** What the Modal is for, in the middle of its header. Names the modal. */
const modal = useModal("ModalTitle");
onMounted(() => (modal.named.value = true));
onBeforeUnmount(() => (modal.named.value = false));
</script>
<template><h2 :id="modal.title" class="lg-sheet-title"><slot /></h2></template>
