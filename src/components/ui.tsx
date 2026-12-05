import type { ReactNode } from "react";

export function Button({
  children,
  onClick,
  kind = "primary",
  type = "button",
  disabled = false,
  pressed,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: "primary" | "quiet";
  type?: "button" | "submit";
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type={type}
      className={kind === "primary" ? "btn" : "btn quiet"}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}
