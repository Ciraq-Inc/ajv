<script setup lang="ts">
// Mobile-only (Cloud Till): the soft colour behind the page. Liquid Glass bends and frosts what is behind it,
// so the bars, sheets and buttons need something to be over. `data-glisse-backdrop` tells glisse to bend this in every browser.
const blobs: Array<[number, number, number, string]> = [
  [120, 140, 260, '#e3cdf0'],
  [700, 220, 230, '#fbd3e4'],
  [380, 520, 220, '#d3e2fa'],
  [720, 860, 280, '#f1d8ec'],
  [120, 900, 250, '#d9efe4'],
]
const svg =
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 1000' preserveAspectRatio='xMidYMid slice'>` +
  `<defs><filter id='b' x='-50%' y='-50%' width='200%' height='200%'><feGaussianBlur stdDeviation='60'/></filter></defs>` +
  `<rect width='800' height='1000' fill='#f8f7fa'/><g filter='url(#b)'>` +
  blobs.map(([x, y, r, fill]) => `<circle cx='${x}' cy='${y}' r='${r}' fill='${fill}'/>`).join('') +
  `</g></svg>`
const src = `data:image/svg+xml,${encodeURIComponent(svg)}`
// Glass draws a bent copy of this image through an SVG filter. Android Chrome renders that copy as black, which turned
// every bar and button dark grey (60% white over black). There the glass is left as a plain light tint over the page.
const bendsBackdrop = typeof navigator === 'undefined' || !/Android/i.test(navigator.userAgent)
</script>

<template>
  <img class="till-backdrop" :data-glisse-backdrop="bendsBackdrop ? '' : undefined" :src="src" alt="" aria-hidden="true" />
</template>

<style scoped>
.till-backdrop {
  position: absolute;
  /* Spills into the page padding only (0.75rem on a phone), so the scrolling page never gains a scrollbar from it. */
  inset: -0.5rem;
  width: calc(100% + 1rem);
  max-width: none; /* Tailwind's preflight caps every img at 100% */
  height: calc(100% + 1rem);
  object-fit: cover;
  z-index: -1;
  pointer-events: none;
}
@media print { .till-backdrop { display: none; } }
</style>
