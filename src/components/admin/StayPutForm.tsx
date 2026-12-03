"use client";

import { useRouter } from "next/navigation";
import { forwardRef, type ComponentProps } from "react";

/**
 * A show-page form that leaves the page where it is after the action.
 *
 * The action answers with the address to show next (same month and stop, plus
 * the ok / error flag for the banner). Going there with scrolling off keeps the
 * calendar on screen. A redirect() inside the action always scrolls to the top.
 */
export const StayPutForm = forwardRef<
  HTMLFormElement,
  Omit<ComponentProps<"form">, "action"> & {
    action: (formData: FormData) => Promise<string>;
    /** Called once the action has answered, e.g. to close a confirm box. */
    onDone?: () => void;
  }
>(function StayPutForm({ action, onDone, children, ...rest }, ref) {
  const router = useRouter();
  return (
    <form
      {...rest}
      ref={ref}
      action={async (formData) => {
        const href = await action(formData);
        onDone?.();
        // Same address (e.g. a second Remove in the same month): just reload the data.
        if (`${window.location.pathname}${window.location.search}` === href) {
          router.refresh();
        } else {
          router.replace(href, { scroll: false });
        }
      }}
    >
      {children}
    </form>
  );
});
