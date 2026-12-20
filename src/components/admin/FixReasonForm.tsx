"use client";

import { useRouter } from "next/navigation";
import {
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { FixReasonDialog } from "@/components/admin/FixReasonDialog";

/**
 * A form whose Reason and Notes stay off the page until submit.
 * Pressing the action opens the shared pop-up, then the same fields are posted.
 */
export function FixReasonForm({
  title,
  confirmLabel,
  defaultReason,
  leadReason,
  action,
  stayPut = false,
  className,
  children,
  onDone,
}: {
  title: string;
  confirmLabel: string;
  defaultReason?: string;
  leadReason?: string;
  action: (formData: FormData) => void | Promise<void | string>;
  stayPut?: boolean;
  className?: string;
  children: ReactNode;
  onDone?: () => void;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const reasonRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLInputElement>(null);
  const readyRef = useRef(false);
  const [open, setOpen] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (readyRef.current) {
      readyRef.current = false;
      return;
    }
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    setOpen(true);
  }

  return (
    <>
      <form
        ref={formRef}
        className={className}
        onSubmit={onSubmit}
        action={async (formData) => {
          const result = await action(formData);
          onDone?.();
          if (!stayPut) return;
          const href = typeof result === "string" ? result : null;
          if (!href) return;
          if (`${window.location.pathname}${window.location.search}` === href) {
            router.refresh();
          } else {
            router.replace(href, { scroll: false });
          }
        }}
      >
        {children}
        <input
          ref={reasonRef}
          type="hidden"
          name="reason"
          defaultValue={defaultReason ?? ""}
        />
        <input ref={notesRef} type="hidden" name="notes" defaultValue="" />
      </form>
      {open ? (
        <FixReasonDialog
          title={title}
          confirmLabel={confirmLabel}
          defaultReason={defaultReason}
          leadReason={leadReason}
          onCancel={() => setOpen(false)}
          onConfirm={(reason, notes) => {
            if (reasonRef.current) reasonRef.current.value = reason;
            if (notesRef.current) notesRef.current.value = notes;
            setOpen(false);
            readyRef.current = true;
            formRef.current?.requestSubmit();
          }}
        />
      ) : null}
    </>
  );
}
