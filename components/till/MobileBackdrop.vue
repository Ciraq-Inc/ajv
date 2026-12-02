<script setup lang="ts">
// Mobile-only (Cloud Till): the soft colour behind the page, so the translucent bars, sheets and buttons have
// something to sit over. Pure CSS: a few radial gradients on a tile that repeats down the page. It is painted once and
// then scrolls as a plain layer; there is no image to decode and no filter to re-run when the page grows or scrolls.
</script>

<template>
  <div class="till-backdrop" aria-hidden="true" />
</template>

<style scoped>
.till-backdrop {
  position: absolute;
  /* Spills into the page padding only (0.75rem on a phone), so the scrolling page never gains a scrollbar from it. */
  inset: -0.5rem;
  z-index: -1;
  pointer-events: none;
  background-color: #f8f7fa;
  background-image:
    radial-gradient(circle 320px at 15% 140px, rgba(227, 205, 240, 0.95), rgba(227, 205, 240, 0)),
    radial-gradient(circle 290px at 88% 220px, rgba(251, 211, 228, 0.9), rgba(251, 211, 228, 0)),
    radial-gradient(circle 280px at 47% 520px, rgba(211, 226, 250, 0.9), rgba(211, 226, 250, 0)),
    radial-gradient(circle 340px at 90% 860px, rgba(241, 216, 236, 0.9), rgba(241, 216, 236, 0)),
    radial-gradient(circle 310px at 15% 900px, rgba(217, 239, 228, 0.9), rgba(217, 239, 228, 0));
  /* One 1000px-tall tile of the five soft colours, repeated down the page however long it gets. */
  background-size: 100% 1000px;
  background-repeat: repeat-y;
}
@media print { .till-backdrop { display: none; } }
</style>
