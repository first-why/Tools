type Props = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  align?: "left" | "center";
};

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  align = "left",
}: Props) {
  return (
    <div className={align === "center" ? "text-center" : ""}>
      {eyebrow && (
        <div
          className={`mb-3 text-xs font-semibold tracking-[0.2em] text-brand uppercase ${
            align === "center" ? "mx-auto" : ""
          }`}
        >
          {eyebrow}
        </div>
      )}
      <h2 className="section-title">{title}</h2>
      {subtitle && (
        <p
          className={`section-subtitle ${align === "center" ? "mx-auto" : ""}`}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
}
