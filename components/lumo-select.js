"use client";

import { useEffect, useRef, useState } from "react";

export default function LumoSelect({ value, options, onChange, ariaLabel }) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef(null);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    function closeOutside(event) {
      if (wrapper.current && !wrapper.current.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return (
    <div className="lumo-select" ref={wrapper}>
      <button
        type="button"
        className="lumo-select-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>{selected?.label || "Choose an option"}</span>
        <span className="lumo-select-chevron" aria-hidden="true">{open ? "⌃" : "⌄"}</span>
      </button>

      {open && (
        <div className="lumo-select-menu" role="listbox" aria-label={ariaLabel}>
          {options.map((option) => (
            <button
              type="button"
              role="option"
              aria-selected={option.value === value}
              key={option.value}
              className={option.value === value ? "lumo-select-option selected" : "lumo-select-option"}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              <span>{option.label}</span>
              {option.value === value && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
