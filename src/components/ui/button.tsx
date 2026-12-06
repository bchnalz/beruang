import { forwardRef } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "sm" | "icon";

const variants: Record<Variant, string> = {
  primary:
    "bg-amethyst text-white hover:bg-amethyst-strong active:bg-amethyst-strong disabled:bg-amethyst/50",
  secondary:
    "border border-line-strong bg-paper text-ink hover:bg-wash active:bg-lavender/40 disabled:text-ink-3",
  ghost: "text-ink-2 hover:bg-wash hover:text-ink active:bg-lavender/40 disabled:text-ink-3",
  danger: "bg-danger text-white hover:bg-danger/90 disabled:bg-danger/50",
};

const sizes: Record<Size, string> = {
  md: "h-9 px-4 text-[14px] gap-2",
  sm: "h-7 px-2.5 text-[13px] gap-1.5",
  icon: "size-8 justify-center",
};

export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }
>(function Button({ variant = "primary", size = "md", className = "", ...props }, ref) {
  return (
    <button
      ref={ref}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg font-medium transition-[background-color,color,transform] duration-150 ease-out-expo active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
});
