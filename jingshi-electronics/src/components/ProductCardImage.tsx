import { SiteVisual } from "@/components/SiteVisual";
import { getCategoryVisual } from "@/data/visuals";

export function ProductCardImage({
  category,
  alt,
  className = "",
  imageUrl,
}: {
  category: string;
  alt: string;
  className?: string;
  imageUrl?: string;
}) {
  return (
    <div className={`relative overflow-hidden bg-slate-800 ${className}`}>
      {imageUrl ? (
        <div className="flex h-full w-full items-center justify-center bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            loading="lazy"
            decoding="async"
            alt={alt}
            className="max-h-full max-w-full object-contain transition duration-700 group-hover:scale-105"
          />
        </div>
      ) : (
        <SiteVisual
          variant={getCategoryVisual(category)}
          title={alt}
          className="h-full w-full transition duration-700 group-hover:scale-105"
        />
      )}
      {!imageUrl && (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/30 to-transparent" />
      )}
    </div>
  );
}
