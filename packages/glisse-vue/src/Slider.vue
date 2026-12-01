<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, watch } from "vue";
import {
  createLens, createOpticLens, createSpring, drawsGlass, drawsWhole, findBackdrop, kindOf, onBackdropChange, quiet,
  rehearsing, understudy, unseen,
} from "./internal/engine.js";
import { useControllable, useSplitAttrs } from "./internal/use-glass";

/**
 * A slider whose thumb lifts into a lens of glass when held. `v-model` (a number); `min`, `max`, `step`. Needs an
 * `aria-label`. Other attributes (name, disabled, aria-*) go to the native range input.
 */
defineOptions({ inheritAttrs: false });
const LENS = { strength: 0.75, strengthProperty: "--lg-slider-bend", dispersion: 0.65, depth: 2, dome: 5, splay: 0.5 };
const OPTIC = { depth: 0.3, bend: 2.6, dispersion: -0.4, blur: 0.3, zoom: 1.08, rim: 0.9 };
const STEPS = 20;
type Parts = { thumb: HTMLElement; bed: HTMLElement; magnified: HTMLElement; track: HTMLElement; fill: HTMLElement };

const props = withDefaults(
  defineProps<{ modelValue?: number; defaultValue?: number; min?: number; max?: number; step?: number }>(),
  { modelValue: undefined, min: 0, max: 100, step: 1 },
);
const emit = defineEmits<{ "update:modelValue": [number] }>();
const split = useSplitAttrs();
const root = ref<HTMLElement>();
const input = ref<HTMLInputElement>();
const bed = ref<HTMLElement>();
const track = ref<HTMLElement>();
const fill = ref<HTMLElement>();
const magnified = ref<HTMLElement>();
const thumb = ref<HTMLElement>();
const face = ref<HTMLElement>();
const { value, set } = useControllable<number>(() => props.modelValue, () => props.defaultValue ?? props.min, (v) => emit("update:modelValue", v));
const progress = computed(() => (props.max > props.min ? Math.min(1, Math.max(0, (value.value - props.min) / (props.max - props.min))) : 0));

const lensOf = (p: Parts, behind: Element | null) => {
  const filtered = () => createLens(p.thumb, p.magnified, LENS, p.bed);
  if (!drawsGlass()) return filtered();
  return createOpticLens(p.thumb, behind && drawsWhole(behind) ? behind : null, LENS, {
    layers: () => [p.track, p.fill],
    replaces: p.bed,
    tune: OPTIC,
    instead: filtered,
  });
};

/** The first lift, drawn ahead of the first press, where it can't be seen (as the switch does). */
function rehearse(node: HTMLElement, busy: () => boolean) {
  let copy: HTMLElement | null = null;
  let lens: ReturnType<typeof lensOf> | null = null;
  let frame = 0;
  const end = () => {
    cancelAnimationFrame(frame);
    lens?.destroy();
    copy?.remove();
    lens = copy = null;
  };
  const run = (done: (ok?: boolean) => void) => {
    if (quiet() || busy() || unseen(node)) return done();
    const clone = (copy = understudy(node) as HTMLElement);
    for (const drawn of clone.querySelectorAll(".lg-drawn")) drawn.remove();
    const part = (selector: string) => clone.querySelector(selector) as HTMLElement;
    const t = part(".lg-slider-thumb");
    const f = part(".lg-thumb-face");
    const l = (lens = lensOf(
      {
        thumb: t,
        bed: part(".lg-slider-bed:not(.lg-slider-magnified)"),
        magnified: part(".lg-slider-magnified"),
        track: part(".lg-slider-magnified .lg-slider-track"),
        fill: part(".lg-slider-magnified .lg-slider-fill"),
      },
      findBackdrop(node),
    ));
    const clear = drawsGlass() ? 0.95 : 0.85;
    let step = 0;
    frame = requestAnimationFrame(function next() {
      if (step === STEPS) {
        end();
        return done(true);
      }
      const amount = ++step / STEPS;
      t.style.scale = String(0.6 + 0.4 * amount);
      clone.style.setProperty("--lg-lift", String(amount));
      f.style.opacity = String(1 - clear * amount);
      l.setActive(true);
      l.update();
      frame = requestAnimationFrame(next);
    });
  };
  return rehearsing(run, end, () => kindOf(node, node.querySelector(".lg-slider-thumb")), node);
}

let lens: ReturnType<typeof lensOf> | null = null;
let rehearsal: { retry(): void } | null = null;
let teardown: (() => void) | null = null;

onMounted(() => {
  const inp = input.value!;
  const t = thumb.value!;
  const f = face.value!;
  const r = root.value!;
  const drawn = drawsGlass();
  const parts: Parts = { thumb: t, bed: bed.value!, magnified: magnified.value!, track: track.value!, fill: fill.value! };
  let behind = findBackdrop(r);
  lens = lensOf(parts, behind);
  let active = false;
  const stopFinding = onBackdropChange(() => {
    const found = findBackdrop(r);
    if (!drawn || found === behind) return;
    behind = found;
    lens?.destroy();
    lens = lensOf(parts, behind);
    lens.setActive(active);
    lens.update();
  });
  const lift = createSpring(0, 2000, 80, (amount: number) => {
    const lifted = Math.min(1, Math.max(0, amount));
    t.style.scale = String(0.6 + 0.4 * amount);
    r.style.setProperty("--lg-lift", String(lifted));
    f.style.opacity = String(1 - (drawn ? 0.95 : 0.85) * lifted);
    lens!.setActive((active = amount > 0.01));
    lens!.update();
  });
  let held = false;
  const hold = () => {
    if (inp.disabled) return;
    held = true;
    lift.set(1);
  };
  const release = () => {
    held = false;
    lift.set(0);
  };
  const ready = (rehearsal = rehearse(r, () => held || inp.disabled));
  const ends = ["pointerup", "pointercancel", "lostpointercapture", "blur"];
  inp.addEventListener("pointerdown", hold);
  ends.forEach((type) => inp.addEventListener(type, release));
  window.addEventListener("pointerup", release);
  teardown = () => {
    lift.stop();
    rehearsal = null;
    (ready as unknown as () => void)?.();
    stopFinding();
    lens?.destroy();
    lens = null;
    inp.removeEventListener("pointerdown", hold);
    ends.forEach((type) => inp.removeEventListener(type, release));
    window.removeEventListener("pointerup", release);
  };
});
watch(() => split.attrs.disabled, (d) => {
  if (!d && d !== "") rehearsal?.retry();
});
// The lens follows the thumb: re-measure once the new value is on the page.
watch(progress, () => lens?.update(), { flush: "post" });
onUpdated(() => lens?.update());
onBeforeUnmount(() => teardown?.());
defineExpose({ input });
</script>

<template>
  <div ref="root" :class="['lg-slider', split.root().class]" :style="[split.root().style as any, { '--lg-progress': progress }]">
    <span ref="bed" class="lg-slider-bed" aria-hidden="true"><span class="lg-slider-track"><span class="lg-slider-fill" /></span></span>
    <span ref="magnified" class="lg-slider-bed lg-slider-magnified" aria-hidden="true">
      <span ref="track" class="lg-slider-track"><span ref="fill" class="lg-slider-fill" /></span>
    </span>
    <span ref="thumb" class="lg-slider-thumb" aria-hidden="true"><span ref="face" class="lg-thumb-face" /></span>
    <input
      ref="input"
      type="range"
      :min="min"
      :max="max"
      :step="step"
      :value="value"
      v-bind="split.inner()"
      @input="set(($event.target as HTMLInputElement).valueAsNumber)"
    >
  </div>
</template>
