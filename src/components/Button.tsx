import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// Two kinds only. Use at most one primary button per screen (guide 5.3).
type Variant = "primary" | "secondary";

const base =
  "inline-flex min-h-11 items-center justify-center rounded-sm px-4 py-2 text-base font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-white hover:bg-[#163d75]",
  secondary: "border border-control bg-page text-ink hover:bg-side",
};

export function buttonClass(variant: Variant = "secondary", extra = "") {
  return `${base} ${variants[variant]} ${extra}`;
}

export function Button({ variant = "secondary", className = "", ...rest }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type="button" className={buttonClass(variant, className)} {...rest} />;
}

export function ButtonLink({
  variant = "secondary",
  className = "",
  href,
  children,
}: {
  variant?: Variant;
  className?: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={`${buttonClass(variant, className)} no-underline`}>
      {children}
    </Link>
  );
}
