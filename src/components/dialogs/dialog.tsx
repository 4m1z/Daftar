import type { JSX } from "@solidjs/web";
import { onSettled, type ParentProps } from "solid-js";

/** Native modal owns focus containment, background inertness, and Escape. */
export function Dialog(props: ParentProps<{
    label?: string;
    labelledby?: string;
    class?: string;
    style?: JSX.CSSProperties;
    onClose: () => void;
}>) {
    let dialog!: HTMLDialogElement;
    onSettled(() => {
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        dialog.showModal();
        dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
        return () => {
            dialog.close();
            if (previous?.isConnected && !previous.closest("[inert]")) previous.focus({ preventScroll: true });
        };
    });
    return (
        <dialog ref={dialog} aria-label={props.label} aria-labelledby={props.labelledby}
            class={`notes-dialog ${props.class ?? ""}`} style={props.style}
            onKeyDown={(event) => {
                if (event.key !== "Tab") return;
                const controls = [...dialog.querySelectorAll<HTMLElement>("button,input,textarea,select,a[href],[tabindex]")]
                    .filter(element => element.tabIndex >= 0 && !element.matches(":disabled") && element.getClientRects().length > 0);
                const target = event.shiftKey ? controls.at(-1) : controls[0];
                const edge = event.shiftKey ? controls[0] : controls.at(-1);
                if (!controls.length || document.activeElement === edge) {
                    event.preventDefault();
                    (target ?? dialog).focus();
                }
            }}
            onCancel={(event) => { event.preventDefault(); props.onClose(); }}
            onMouseDown={(event) => { if (event.target === dialog) props.onClose(); }}>
            {props.children}
        </dialog>
    );
}
