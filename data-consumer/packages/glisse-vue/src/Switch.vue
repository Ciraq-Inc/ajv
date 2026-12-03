<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  boxUnits, createLens, createOpticLens, createSpring, drawsGlass, held, kindOf, liftAhead, quiet, rehearsing,
  understudy, unseen,
} from "./internal/engine.js";
import { useControllable } from "./internal/use-glass";

/** An on/off switch, as iOS: its thumb lifts into a lens when pressed, follows a drag and springs to its side. Use `v-model`. */
const TRAVEL = 57.9 * (26 / 67);
const unit = (value: number) => Math.min(1, Math.max(0, value));
const LENS = { strength: 0.45, strengthProperty: "--lg-switch-bend", dispersion: 1, depth: 2, dome: 6, splay: 0.4 };
const OPTIC = { depth: 0.35, bend: 0.6, dispersion: 0.5, blur: 1, zoom: 0.8, saturate: 1.45, rim: 0.9 };
const STEPS = 20;

const props = withDefaults(
  defineProps<{ modelValue?: boolean; defaultChecked?: boolean; disabled?: boolean }>(),
  { modelValue: undefined, defaultChecked: false },
);
const emit = defineEmits<{ "update:modelValue": [boolean] }>();

const el = ref<HTMLButtonElement>();
const bed = ref<HTMLElement>();
const track = ref<HTMLElement>();
const inset = ref<HTMLElement>();
const fill = ref<HTMLElement>();
const insetFill = ref<HTMLElement>();
const thumb = ref<HTMLElement>();
const face = ref<HTMLElement>();

const { value: checked, set: setChecked } = useControllable(
  () => props.modelValue,
  () => props.defaultChecked,
  (v) => emit("update:modelValue", v),
);

const latest = { checked: checked.value, setChecked, travel: TRAVEL };
let springs: { position: any; color: any } | null = null;
let rehearsal: { retry(): void } | null = null;
watch(checked, (now) => {
  latest.checked = now;
  springs?.position.set(now ? 1 : 0);
  springs?.color.set(now ? 1 : 0);
});
watch(
  () => props.disabled,
  (disabled) => {
    if (!disabled) rehearsal?.retry();
  },
);

/**
 * Draws a switch's first lift ahead of its first press, where it can't be seen: while the page is idle a copy of
 * the switch, all but transparent and out of reach, lifts its thumb once along its track and is gone.
 */
function rehearse(node: HTMLElement, travel: () => number, busy: () => boolean) {
  let copy: HTMLElement | null = null;
  let lens: any = null;
  let frame = 0;
  const end = () => {
    cancelAnimationFrame(frame);
    lens?.destroy();
    copy?.remove();
    lens = copy = null;
  };
  const run = (done: (ok?: boolean) => void) => {
    if (quiet() || busy() || unseen(node)) return done();
    copy = understudy(node) as HTMLElement;
    const part = (selector: string) => copy!.querySelector(selector) as HTMLElement;
    const t = part(".lg-switch-thumb");
    const f = part(".lg-thumb-face");
    lens = createLens(t, part(".lg-switch-inset"), LENS, part(".lg-switch-bed"));
    let step = 0;
    frame = requestAnimationFrame(function next() {
      if (step === STEPS) {
        end();
        return done(true);
      }
      const amount = ++step / STEPS;
      t.style.transform = `translate(${amount * travel()}px, -50%) scale(${0.65 + 0.25 * amount})`;
      f.style.opacity = String(1 - 0.85 * amount);
      copy!.style.setProperty("--lg-lift", String(amount));
      lens.setActive(true);
      lens.update();
      frame = requestAnimationFrame(next);
    });
  };
  return rehearsing(run, end, () => kindOf(node, node.querySelector(".lg-switch-thumb")), node);
}

let teardown: (() => void) | null = null;
onMounted(() => {
  const node = el.value!;
  const fills = [fill.value!, insetFill.value!];
  const th = thumb.value!;
  const fc = face.value!;
  const filtered = () => createLens(th, inset.value, LENS, bed.value);
  const drawn = boxUnits() && drawsGlass();
  const lens = drawn
    ? createOpticLens(th, null, LENS, {
        layers: () => [track.value, fill.value],
        replaces: bed.value,
        tune: OPTIC,
        instead: filtered,
      })
    : filtered();
  let x = 0;
  let scale = 0.65;
  const paint = () => {
    th.style.transform = `translate(${x}px, -50%) scale(${scale})`;
    lens.update();
  };
  const initial = latest.checked ? 1 : 0;
  const position = createSpring(initial, 1e3, 80, (value: number) => {
    x = value * latest.travel;
    paint();
  });
  const color = createSpring(initial, 1e3, 80, (value: number) => {
    for (const f of fills) f.style.opacity = String(unit(value));
  });
  const lift = createSpring(0, 2e3, 80, (value: number) => {
    scale = 0.65 + 0.25 * value;
    fc.style.opacity = String(1 - 0.85 * unit(value));
    node.style.setProperty("--lg-lift", String(unit(value)));
    lens.setActive(value > 0.01);
    paint();
  });
  springs = { position, color };
  position.paint();
  color.paint();
  lift.paint();

  let gesture: null | { id: number; x: number; y: number; from: number; moved: boolean; at: number; box: DOMRect; scale: number } = null;
  let ignoreClick = false;
  const busy = () => !!gesture || node.disabled;
  const ready = drawn ? liftAhead((amount: number) => lift.set(amount, true), busy) : (rehearsal = rehearse(node, () => latest.travel, busy));
  const sync = () => {
    position.set(latest.checked ? 1 : 0);
    color.set(latest.checked ? 1 : 0);
  };
  const settle = (next?: boolean) => {
    const old = gesture;
    gesture = null;
    lift.set(0);
    if (old && node.hasPointerCapture(old.id)) node.releasePointerCapture(old.id);
    if (next === undefined || next === latest.checked) return sync();
    latest.setChecked(next);
    requestAnimationFrame(sync);
  };
  const down = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || node.disabled) return;
    event.preventDefault();
    ignoreClick = false;
    const box = node.getBoundingClientRect();
    gesture = {
      id: event.pointerId, x: event.clientX, y: event.clientY, from: latest.checked ? 1 : 0, moved: false,
      at: performance.now(), box, scale: node.offsetWidth && box.width ? box.width / node.offsetWidth : 1,
    };
    node.setPointerCapture(event.pointerId);
    lift.set(1);
  };
  const move = (event: PointerEvent) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = (event.clientX - gesture.x) / gesture.scale;
    const dy = Math.abs(event.clientY - gesture.y);
    if (!held(gesture.at, gesture.moved) && dy > 10 && dy > Math.abs(dx) + 4) {
      ignoreClick = true;
      return settle();
    }
    if (!gesture.moved && Math.abs(dx) < 4) return;
    gesture.moved = true;
    const value = gesture.from + dx / latest.travel;
    const overshoot = value < 0 ? value : value > 1 ? value - 1 : 0;
    position.set(unit(value) + overshoot / 22);
    color.set(value > 0.5 ? 1 : 0);
  };
  const up = (event: PointerEvent) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    ignoreClick = true;
    const { from, x: startX, moved, box, scale: s } = gesture;
    const value = from + (event.clientX - startX) / s / latest.travel;
    const near = event.clientY >= box.top - 24 && event.clientY <= box.bottom + 24;
    settle(moved ? value > 0.5 : near ? !latest.checked : undefined);
  };
  const keep = (event: TouchEvent) => {
    if (gesture && event.cancelable && held(gesture.at, gesture.moved)) event.preventDefault();
  };
  const cancel = () => {
    if (!gesture) return;
    ignoreClick = true;
    settle();
  };
  const click = () => {
    if (ignoreClick) ignoreClick = false;
    else if (!node.disabled) latest.setChecked(!latest.checked);
  };
  node.addEventListener("pointerdown", down);
  node.addEventListener("pointermove", move);
  node.addEventListener("pointerup", up);
  node.addEventListener("pointercancel", cancel);
  node.addEventListener("lostpointercapture", cancel);
  node.addEventListener("touchmove", keep, { passive: false });
  node.addEventListener("click", click);
  teardown = () => {
    springs = null;
    rehearsal = null;
    ready();
    [position, color, lift].forEach((spring) => spring.stop());
    lens.destroy();
    node.removeEventListener("pointerdown", down);
    node.removeEventListener("pointermove", move);
    node.removeEventListener("pointerup", up);
    node.removeEventListener("pointercancel", cancel);
    node.removeEventListener("lostpointercapture", cancel);
    node.removeEventListener("touchmove", keep);
    node.removeEventListener("click", click);
  };
});
onBeforeUnmount(() => teardown?.());
defineExpose({ el });
</script>

<template>
  <button ref="el" type="button" role="switch" :aria-checked="checked" class="lg-switch" :disabled="disabled">
    <span ref="bed" class="lg-switch-bed" aria-hidden="true">
      <span ref="track" class="lg-switch-track"><span ref="fill" class="lg-switch-fill" /></span>
    </span>
    <span ref="inset" class="lg-switch-bed lg-switch-inset" aria-hidden="true">
      <span class="lg-switch-track"><span ref="insetFill" class="lg-switch-fill" /></span>
    </span>
    <span ref="thumb" class="lg-switch-thumb" aria-hidden="true"><span ref="face" class="lg-thumb-face" /></span>
  </button>
</template>
