import { BrandMark } from "@/components/brand-mark";

export function HomeBrand() {
  return (
    <a
      href="#top"
      className="inline-flex shrink-0 items-center gap-2.5 rounded text-sm font-semibold tracking-tight sm:text-base"
    >
      <BrandMark className="size-7 shrink-0 text-primary md:size-8" />
      Make My Marriage
    </a>
  );
}
