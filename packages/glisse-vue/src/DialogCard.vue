<script lang="ts">
export interface DialogLatest {
  readonly open: boolean;
  readonly dismissible: boolean;
  ask(next: boolean): void;
  left(): void;
  drawn(): void;
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { createSpring } from "./internal/engine.js";
import { hide, lock } from "./internal/modal.js";
import { useRefraction } from "./internal/use-glass";

/** The scrim and the card of glass inside a Dialog or Modal's `<dialog>`; springs in and out. Internal. */
const props = defineProps<{ latest: DialogLatest; ahead: boolean; open: boolean; cardClass?: string }>();
const card = ref<HTMLElement>();
const scrim = ref<HTMLElement>();
useRefraction(card);

let shown: ((now: boolean) => void) | null = null;
let teardown: (() => void) | null = null;

onMounted(() => {
  const el = card.value!;
  const back = scrim.value!;
  const root = el.closest("dialog") as HTMLDialogElement;
  if (!props.ahead && !root.open) root.toggleAttribute("data-over", root.ownerDocument.querySelector("dialog.lg-dialog[open]") != null);
  if (!props.ahead && !root.open) root.showModal();
  let leaving = false;
  let gone = false;
  const spring = createSpring(0, 520, 42, (value: number) => {
    const t = Math.min(1, Math.max(0, value));
    el.style.opacity = String(Math.min(1, t / 0.6));
    el.style.transform = value === 1 ? "" : `scale(${0.92 + 0.08 * value})`;
    back.style.opacity = String(t);
    if (leaving && value < 0.02 && !gone) {
      gone = true;
      if (root.open) root.close();
      props.latest.left();
    }
  });
  if (props.ahead) {
    const show = hide(root);
    let step = 0;
    let frame = requestAnimationFrame(function next() {
      if (step === 20) return props.latest.drawn();
      spring.set(++step / 20, true);
      frame = requestAnimationFrame(next);
    });
    teardown = () => {
      cancelAnimationFrame(frame);
      spring.stop();
      show();
    };
    return;
  }
  const release = lock();
  shown = (now: boolean) => {
    leaving = !now;
    if (leaving) spring.tune(900, 60);
    else spring.tune(520, 42);
    spring.set(now ? 1 : 0);
  };
  spring.paint();
  shown(props.latest.open);
  const cancel = (event: Event) => {
    event.preventDefault();
    if (props.latest.dismissible && props.latest.open) props.latest.ask(false);
  };
  const shut = () => {
    if (gone || root.open) return;
    gone = true;
    if (props.latest.open) props.latest.ask(false);
    props.latest.left();
  };
  const outside = () => props.latest.dismissible && props.latest.open && props.latest.ask(false);
  root.addEventListener("cancel", cancel);
  root.addEventListener("close", shut);
  back.addEventListener("click", outside);
  teardown = () => {
    shown = null;
    gone = true;
    spring.stop();
    root.removeEventListener("cancel", cancel);
    root.removeEventListener("close", shut);
    back.removeEventListener("click", outside);
    release();
    if (root.open) root.close();
  };
});
watch(() => props.open, (now) => shown?.(now));
onBeforeUnmount(() => teardown?.());
</script>

<template>
  <div ref="scrim" class="lg-dialog-scrim" />
  <div ref="card" :class="['lg-glass lg-dialog-card', cardClass]"><slot /></div>
</template>
