"use client";

import { useState } from "react";

/** A small "i". The explanation stays hidden until it is tapped. */
export function AdminInfo({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="admin-info">
      <button
        type="button"
        className="admin-info-button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        i
      </button>
      {open ? (
        <span className="admin-info-pop" role="note">
          {text}
        </span>
      ) : null}
    </span>
  );
}
