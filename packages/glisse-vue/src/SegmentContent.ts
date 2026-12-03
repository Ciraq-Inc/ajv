import { defineComponent, h, type Component, type VNode, type PropType } from "vue";

/** One tab's face: its label, with an icon before it when it has one (as glisse's `content`). */
export default defineComponent({
  name: "SegmentContent",
  props: {
    label: { type: String, required: true },
    icon: { type: [Object, Function] as PropType<Component | VNode | undefined>, default: undefined },
  },
  setup(props) {
    return () =>
      props.icon === undefined
        ? h("span", { class: "lg-tab-text" }, props.label)
        : [
            h("span", { class: "lg-tab-icon", "aria-hidden": "true" }, [h(props.icon as Component)]),
            h("span", { class: "lg-tab-label" }, props.label),
          ];
  },
});
