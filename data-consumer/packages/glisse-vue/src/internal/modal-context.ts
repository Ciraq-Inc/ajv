import { inject, type InjectionKey, type Ref } from "vue";

export interface ModalContext {
  title: string;
  body: Ref<HTMLElement | null>;
  named: Ref<boolean>;
  close(): void;
}
export const MODAL: InjectionKey<ModalContext> = Symbol("glisse-modal");
export function useModal(part: string) {
  const modal = inject(MODAL, null);
  if (!modal) throw new Error(`${part} must be inside a Modal`);
  return modal;
}
