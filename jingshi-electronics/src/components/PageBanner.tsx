import { SiteVisual, type VisualVariant } from "@/components/SiteVisual";

type Props = {
  eyebrow: string;
  title: string;
  desc: string;
  variant: VisualVariant;
};

export function PageBanner({ eyebrow, title, desc, variant }: Props) {
  return (
    <section className="relative overflow-hidden border-b border-line bg-slate-950 text-white">
      <div className="absolute inset-y-0 right-0 w-[42%] opacity-50">
        <SiteVisual variant={variant} className="h-full w-full" title={title} />
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/88 to-slate-950/50" />
      <div className="container-page relative py-8 sm:py-11">
        <div className="max-w-3xl animate-fade-in">
          <div className="text-xs font-semibold tracking-[0.2em] text-sky-300">
            {eyebrow}
          </div>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{title}</h1>
          <p className="mt-4 text-sm leading-8 text-slate-300 sm:text-base">
            {desc}
          </p>
        </div>
      </div>
    </section>
  );
}
