# glisse-vue

Apple's Liquid Glass for Vue 3: a port of [Glisse](https://glisse.kelvinzhang.ca) (MIT, see `NOTICE.md`). v0.1.0, not published.

Lives in this repo and is installed as a local package (`"glisse-vue": "file:packages/glisse-vue"`). Today only the mobile Cloud Till uses it (`components/till/Mobile*.vue`).

## Ported

Button, Checkbox, Dialog, Glass, Input, Modal (+ ModalHeader/Title/Action/Close), Progress, RadioGroup, ScrollArea, SearchField, SegmentedControl, Select, Slider, Spinner, Stepper, Switch, TabBar, Toolbar, ToolbarTitle.

Not yet: Menu, ContextMenu, Combobox, Sheet, Sidebar.

## Use

```vue
<script setup>import { Button, Switch } from "glisse-vue";</script>
```

Importing the package inserts its stylesheet. Use it client-side only (the engine touches `document` at import). Nuxt needs `build: { transpile: ['glisse-vue'] }` (already set in `nuxt.config.ts`). Wrap glisse components in your own SFC: Vue scoped CSS leaks onto a child component's root element.
