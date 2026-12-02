import { BrandMark } from "@/components/brand-mark";

export function HomeBrand({ href = "#top" }: { href?: string }) {
  return (
    <a
      href={href}
      className="inline-flex min-w-0 max-w-full items-center gap-2 rounded py-1 text-[0.875rem] font-semibold tracking-tight wrap-anywhere sm:gap-2.5 sm:text-base"
    >
      <BrandMark className="size-7 shrink-0 text-primary md:size-8" />
      Make My Marriage
    </a>
  );
}
