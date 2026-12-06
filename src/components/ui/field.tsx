import { useId } from "react";

export function Field({
  label,
  hint,
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink-2">
        {label}
      </label>
      <input
        id={id}
        className="h-10 w-full rounded-lg border border-line-strong bg-paper px-3 text-[15px] text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-ink-3 hover:border-ink-3 focus:border-amethyst focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--lavender)_60%,transparent)] focus:outline-none"
        {...props}
      />
      {hint && <p className="mt-1 text-[13px] text-ink-3">{hint}</p>}
    </div>
  );
}
