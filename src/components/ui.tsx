import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

// ---------- Button ----------
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "primary" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
}

export function Button({
  variant = "default",
  size = "md",
  icon,
  className = "",
  children,
  ...props
}: ButtonProps) {
  const sizes = {
    sm: "h-8 px-3 text-xs gap-1.5",
    md: "h-10 px-4 text-sm gap-2",
    lg: "h-11 px-5 text-sm gap-2",
  };
  const variants = {
    default:
      "border border-white/12 bg-white/[0.06] text-white hover:bg-white/[0.12] hover:border-white/22",
    primary:
      "border border-sky-400/40 bg-sky-500 text-white hover:bg-sky-400 shadow-[0_6px_20px_rgba(14,165,233,0.28)]",
    danger:
      "border border-rose-500/40 bg-rose-600/90 text-white hover:bg-rose-500",
    ghost:
      "border border-transparent bg-transparent text-white/75 hover:bg-white/[0.08] hover:text-white",
  };

  return (
    <button
      type={props.type ?? "button"}
      className={`inline-flex cursor-pointer items-center justify-center rounded-full font-medium transition-colors duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {icon && <span className="inline-flex shrink-0 items-center">{icon}</span>}
      {children}
    </button>
  );
}

// ---------- Badge ----------
export function Badge({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-sky-300 ${className}`}
    >
      {children}
    </span>
  );
}

// ---------- Tabs ----------
export interface TabOption<T extends string> {
  value: T;
  label: ReactNode;
}

export function Tabs<T extends string>({
  options,
  value,
  onValueChange,
  className = "",
}: {
  options: readonly TabOption<T>[];
  value: T;
  onValueChange: (val: T) => void;
  "aria-label"?: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onValueChange(opt.value)}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
              active
                ? "bg-sky-500 text-white shadow-[0_2px_10px_rgba(14,165,233,0.35)]"
                : "text-white/70 hover:bg-white/[0.07] hover:text-white"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Input ----------
export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: "sm" | "md" | "lg";
  onValueChange?: (val: string) => void;
}

export function Input({
  size = "md",
  onValueChange,
  onChange,
  className = "",
  ...props
}: InputProps) {
  const sizes = {
    sm: "h-8 px-3 text-xs",
    md: "h-10 px-4 text-sm",
    lg: "h-11 px-4 text-sm",
  };
  return (
    <input
      {...props}
      onChange={(e) => {
        onChange?.(e);
        onValueChange?.(e.target.value);
      }}
      className={`rounded-full border border-white/12 bg-white/[0.06] text-white placeholder:text-white/40 outline-none transition-colors duration-150 focus:border-sky-400/70 focus:bg-white/[0.09] ${sizes[size]} ${className}`}
    />
  );
}

// ---------- Select ----------
export interface SelectOption {
  value: string;
  label: string;
}

export function Select({
  options,
  value,
  onValueChange,
  placeholder,
  className = "",
  "aria-label": ariaLabel,
}: {
  options: SelectOption[];
  value: string;
  onValueChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
      className={`h-10 cursor-pointer rounded-full border border-white/12 bg-[#11192a] px-4 text-sm font-medium text-white outline-none transition-colors duration-150 hover:border-white/25 focus:border-sky-400/70 ${className}`}
    >
      {placeholder && (
        <option value="" disabled>
          {placeholder}
        </option>
      )}
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-[#0e1525] text-white">
          {o.label}
        </option>
      ))}
    </select>
  );
}

// ---------- Lightweight Toast System ----------
type ToastKind = "info" | "success" | "error";
interface ToastEntry {
  id: number;
  message: string;
  kind: ToastKind;
}

type Listener = (items: ToastEntry[]) => void;
let nextToastId = 1;
let toastList: ToastEntry[] = [];
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l([...toastList]);
}

function push(message: string, kind: ToastKind = "info") {
  const id = nextToastId++;
  toastList = [...toastList.slice(-3), { id, message, kind }];
  emit();
  window.setTimeout(() => {
    toastList = toastList.filter((t) => t.id !== id);
    emit();
  }, 3200);
}

export const toast = Object.assign((msg: string) => push(msg, "info"), {
  success: (msg: string) => push(msg, "success"),
  error: (msg: string) => push(msg, "error"),
});

export function Toaster() {
  const [items, setItems] = useState<ToastEntry[]>([]);

  useEffect(() => {
    listeners.add(setItems);
    return () => {
      listeners.delete(setItems);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed end-4 top-16 z-[60] flex max-w-sm flex-col gap-2">
      {items.map((item) => {
        const tone =
          item.kind === "success"
            ? "border-emerald-400/35 bg-[#0a1e18]/95 text-emerald-100"
            : item.kind === "error"
            ? "border-rose-400/35 bg-[#230c14]/95 text-rose-100"
            : "border-white/15 bg-[#0f172a]/95 text-white";
        return (
          <div
            key={item.id}
            className={`bit-toast pointer-events-auto rounded-2xl border px-4 py-2.5 text-xs font-medium shadow-xl ${tone}`}
          >
            {item.message}
          </div>
        );
      })}
    </div>
  );
}
