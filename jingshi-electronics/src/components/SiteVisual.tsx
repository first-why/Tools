export type VisualVariant =
  | "hero"
  | "banner-products"
  | "banner-about"
  | "passive"
  | "discrete"
  | "mos"
  | "ic"
  | "warehouse"
  | "pcb"
  | "circuit"
  | "bom";

type Props = {
  variant: VisualVariant;
  className?: string;
  title?: string;
};

export function SiteVisual({ variant, className = "", title }: Props) {
  return (
    <svg
      className={className}
      viewBox="0 0 800 450"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title || variant}
      preserveAspectRatio="xMidYMid slice"
    >
      {renderVisual(variant)}
    </svg>
  );
}

function renderVisual(variant: VisualVariant) {
  switch (variant) {
    case "hero":
      return (
        <>
          <defs>
            <linearGradient id="hero-bg" x1="0" y1="0" x2="800" y2="450">
              <stop stopColor="#0f172a" />
              <stop offset="1" stopColor="#1e3a8a" />
            </linearGradient>
            <pattern
              id="hero-grid"
              width="32"
              height="32"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M32 0H0V32"
                stroke="#fff"
                strokeOpacity="0.06"
                fill="none"
              />
            </pattern>
          </defs>
          <rect width="800" height="450" fill="url(#hero-bg)" />
          <rect width="800" height="450" fill="url(#hero-grid)" />
          <circle cx="650" cy="90" r="100" fill="#0b5fff" fillOpacity="0.2" />
          <rect
            x="280"
            y="130"
            width="180"
            height="180"
            rx="10"
            fill="#1e293b"
            stroke="#0b5fff"
            strokeWidth="3"
          />
          <rect
            x="310"
            y="160"
            width="120"
            height="120"
            rx="6"
            fill="#0f172a"
          />
          <text
            x="370"
            y="230"
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="28"
            fontWeight="700"
          >
            IC
          </text>
          <path
            d="M100 225h140M560 225h140"
            stroke="#38bdf8"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      );
    case "banner-products":
      return (
        <>
          <defs>
            <linearGradient id="bp-bg" x1="0" y1="0" x2="800" y2="450">
              <stop stopColor="#0f172a" />
              <stop offset="1" stopColor="#172554" />
            </linearGradient>
          </defs>
          <rect width="800" height="450" fill="url(#bp-bg)" />
          <rect
            x="120"
            y="80"
            width="260"
            height="290"
            rx="12"
            fill="#1e293b"
            stroke="#0b5fff"
            strokeWidth="2"
          />
          <rect
            x="430"
            y="100"
            width="250"
            height="250"
            rx="10"
            fill="#1e3a8a"
            fillOpacity="0.5"
            stroke="#3b82f6"
            strokeWidth="2"
          />
          <text
            x="555"
            y="160"
            textAnchor="middle"
            fill="#93c5fd"
            fontSize="22"
            fontWeight="700"
          >
            PRODUCTS
          </text>
        </>
      );
    case "banner-about":
      return (
        <>
          <defs>
            <linearGradient id="ba-bg" x1="0" y1="450" x2="800" y2="0">
              <stop stopColor="#0f172a" />
              <stop offset="1" stopColor="#1e40af" />
            </linearGradient>
          </defs>
          <rect width="800" height="450" fill="url(#ba-bg)" />
          <rect
            x="100"
            y="70"
            width="360"
            height="310"
            rx="16"
            fill="#1e293b"
            fillOpacity="0.7"
            stroke="#475569"
            strokeWidth="2"
          />
          <circle
            cx="620"
            cy="225"
            r="90"
            fill="#0b5fff"
            fillOpacity="0.15"
            stroke="#0b5fff"
            strokeWidth="2"
          />
          <text
            x="620"
            y="235"
            textAnchor="middle"
            fill="#e2e8f0"
            fontSize="32"
            fontWeight="700"
          >
            JS
          </text>
        </>
      );
    case "passive":
      return (
        <>
          <rect width="800" height="450" fill="#334155" />
          <rect
            x="120"
            y="180"
            width="120"
            height="32"
            rx="6"
            fill="#78716c"
            stroke="#d6d3d1"
            strokeWidth="2"
          />
          <rect
            x="320"
            y="160"
            width="36"
            height="72"
            rx="4"
            fill="#1e3a8a"
            stroke="#60a5fa"
            strokeWidth="2"
          />
          <path
            d="M480 210c0-18 12-18 12 0s12 18 12 0 12-18 12 0"
            stroke="#f59e0b"
            strokeWidth="4"
            fill="none"
          />
          <text
            x="400"
            y="320"
            textAnchor="middle"
            fill="#e2e8f0"
            fontSize="22"
          >
            被动元件
          </text>
        </>
      );
    case "discrete":
      return (
        <>
          <rect width="800" height="450" fill="#14532d" />
          <rect x="100" y="90" width="600" height="270" rx="8" fill="#166534" />
          <polygon points="320,225 360,200 360,250" fill="#fbbf24" />
          <rect
            x="460"
            y="190"
            width="90"
            height="70"
            rx="4"
            fill="#1e293b"
            stroke="#94a3b8"
            strokeWidth="2"
          />
          <text
            x="400"
            y="360"
            textAnchor="middle"
            fill="#bbf7d0"
            fontSize="22"
          >
            分立器件
          </text>
        </>
      );
    case "mos":
      return (
        <>
          <rect width="800" height="450" fill="#312e81" />
          <rect
            x="280"
            y="120"
            width="240"
            height="180"
            rx="8"
            fill="#1e293b"
            stroke="#6366f1"
            strokeWidth="3"
          />
          <text
            x="400"
            y="225"
            textAnchor="middle"
            fill="#a5b4fc"
            fontSize="32"
            fontWeight="700"
          >
            MOS
          </text>
          <text
            x="400"
            y="360"
            textAnchor="middle"
            fill="#c7d2fe"
            fontSize="22"
          >
            场效应管
          </text>
        </>
      );
    case "ic":
      return (
        <>
          <rect width="800" height="450" fill="#0c4a6e" />
          <rect
            x="250"
            y="100"
            width="300"
            height="220"
            rx="12"
            fill="#1e293b"
            stroke="#0b5fff"
            strokeWidth="3"
          />
          <text
            x="400"
            y="225"
            textAnchor="middle"
            fill="#7dd3fc"
            fontSize="40"
            fontWeight="700"
            fontFamily="monospace"
          >
            IC
          </text>
          <text
            x="400"
            y="360"
            textAnchor="middle"
            fill="#bae6fd"
            fontSize="22"
          >
            集成电路
          </text>
        </>
      );
    case "warehouse":
      return (
        <>
          <rect width="800" height="450" fill="#475569" />
          <path
            d="M120 320V180l140-70 140 70v140H120z"
            fill="#334155"
            stroke="#64748b"
            strokeWidth="2"
          />
          <rect
            x="360"
            y="200"
            width="70"
            height="70"
            rx="4"
            fill="#78350f"
            stroke="#f59e0b"
            strokeWidth="2"
          />
          <rect
            x="450"
            y="180"
            width="70"
            height="70"
            rx="4"
            fill="#92400e"
            stroke="#f59e0b"
            strokeWidth="2"
          />
          <rect
            x="520"
            y="260"
            width="120"
            height="50"
            rx="4"
            fill="#0b5fff"
            fillOpacity="0.5"
          />
          <text
            x="400"
            y="80"
            textAnchor="middle"
            fill="#f8fafc"
            fontSize="24"
            fontWeight="700"
          >
            现货闪送
          </text>
        </>
      );
    case "pcb":
      return (
        <>
          <rect width="800" height="450" fill="#14532d" />
          <rect
            x="80"
            y="60"
            width="640"
            height="330"
            rx="8"
            fill="#166534"
            stroke="#22c55e"
            strokeWidth="2"
          />
          <path
            d="M140 180h100v60h-100zM300 160h80v100h-80z"
            stroke="#4ade80"
            strokeWidth="3"
            fill="none"
          />
          <circle
            cx="520"
            cy="220"
            r="24"
            fill="#0f172a"
            stroke="#0b5fff"
            strokeWidth="2"
          />
          <text
            x="400"
            y="50"
            textAnchor="middle"
            fill="#bbf7d0"
            fontSize="24"
            fontWeight="700"
          >
            缩短交期
          </text>
        </>
      );
    case "circuit":
      return (
        <>
          <rect width="800" height="450" fill="#1e3a8a" />
          <path
            d="M100 225h120M220 225v-80h140M360 145h100v160M460 305h180"
            stroke="#38bdf8"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
          <rect
            x="300"
            y="185"
            width="70"
            height="70"
            rx="6"
            fill="#1e293b"
            stroke="#60a5fa"
            strokeWidth="2"
          />
          <text
            x="400"
            y="80"
            textAnchor="middle"
            fill="#93c5fd"
            fontSize="24"
            fontWeight="700"
          >
            库存优化
          </text>
        </>
      );
    case "bom":
      return (
        <>
          <rect width="800" height="450" fill="#312e81" />
          <rect
            x="160"
            y="80"
            width="480"
            height="290"
            rx="12"
            fill="#1e293b"
            stroke="#6366f1"
            strokeWidth="2"
          />
          <rect
            x="200"
            y="120"
            width="400"
            height="32"
            rx="4"
            fill="#0b5fff"
            fillOpacity="0.35"
          />
          <rect x="200" y="170" width="320" height="22" rx="3" fill="#334155" />
          <rect x="200" y="210" width="360" height="22" rx="3" fill="#334155" />
          <rect x="200" y="250" width="280" height="22" rx="3" fill="#334155" />
          <text
            x="400"
            y="60"
            textAnchor="middle"
            fill="#e0e7ff"
            fontSize="24"
            fontWeight="700"
          >
            BOM 配套
          </text>
        </>
      );
    default:
      return <rect width="800" height="450" fill="#1e293b" />;
  }
}
