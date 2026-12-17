import type { MDXComponents } from "mdx/types";
import { ObservationTable } from "@/components/ObservationTable";

const components: MDXComponents = {
  h2: ({ children }) => (
    <h2 id={String(children).toLowerCase().replace(/\s+/g, "-")} className="mt-10 mb-3 text-lg font-semibold">
      {children}
    </h2>
  ),
  p: ({ children }) => <p className="mb-3 max-w-[70ch]">{children}</p>,
  ol: ({ children }) => <ol className="mb-3 max-w-[70ch] list-decimal space-y-1.5 pl-6">{children}</ol>,
  ul: ({ children }) => <ul className="mb-3 max-w-[70ch] list-disc space-y-1.5 pl-6">{children}</ul>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  ObservationTable,
};

export function useMDXComponents(): MDXComponents {
  return components;
}
