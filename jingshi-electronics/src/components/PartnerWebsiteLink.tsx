import { normalizeWebsiteUrl, websiteHost } from "@/lib/utils";

type Props = {
  website?: string | null;
  className?: string;
  variant?: "light" | "dark" | "brand";
};

const variantClass = {
  light:
    "inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline",
  dark: "inline-flex items-center gap-1.5 text-xs text-sky-300 hover:underline",
  brand:
    "inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1.5 text-sm font-medium text-brand transition hover:bg-brand/15",
};

export function PartnerWebsiteLink({
  website,
  className = "",
  variant = "light",
}: Props) {
  const href = normalizeWebsiteUrl(website);
  const host = websiteHost(website);
  if (!href || !host) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`max-w-full ${variantClass[variant]} ${className}`}
      title={`访问 ${host}`}
    >
      <span aria-hidden>↗</span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{host}</span>
    </a>
  );
}
