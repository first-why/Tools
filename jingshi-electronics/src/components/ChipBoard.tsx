const edges = [0, 90, 180, 270];
const pins = Array.from({ length: 18 }, (_, i) => (i - 8.5) * 12);
const traces = Array.from({ length: 11 }, (_, i) => (i - 5) * 20);

export function ChipBoard() {
  return (
    <svg
      className="block h-auto w-full"
      viewBox="0 0 680 540"
      fill="none"
      role="img"
      aria-label="晶世电子集成电路与电路板示意图"
    >
      <defs>
        <radialGradient id="c-halo">
          <stop stopColor="#0166f9" stopOpacity=".6" />
          <stop offset="1" stopColor="#066af2" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="c-board">
          <stop stopColor="white" />
          <stop offset=".56" stopColor="white" />
          <stop offset="1" stopColor="black" />
        </radialGradient>
        <mask id="c-fade">
          <ellipse cx="340" cy="270" rx="333" ry="262" fill="url(#c-board)" />
        </mask>
        <linearGradient id="c-metal" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#5089c1" />
          <stop offset=".25" stopColor="white" />
          <stop offset=".38" stopColor="#88b3d9" />
          <stop offset=".7" stopColor="#3e69a1" />
          <stop offset="1" stopColor="#abc8ef" />
        </linearGradient>
        <linearGradient id="c-top" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#44608c" />
          <stop offset=".43" stopColor="#152d54" />
          <stop offset="1" stopColor="#071937" />
        </linearGradient>
        <linearGradient id="c-tile">
          <stop stopColor="#09264e" />
          <stop offset=".5" stopColor="#0652a1" />
          <stop offset=".5" stopColor="#05234b" />
          <stop offset="1" stopColor="#0e437b" />
        </linearGradient>
        <pattern
          id="c-dots"
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r=".9" fill="#6ccfff" opacity=".6" />
        </pattern>
      </defs>
      <ellipse cx="340" cy="272" rx="340" ry="260" fill="url(#c-halo)" />
      <g mask="url(#c-fade)">
        <g transform="matrix(.866 .5 -.866 .5 340 309)">
          <rect
            x="-340"
            y="-340"
            width="680"
            height="680"
            fill="url(#c-dots)"
            opacity=".56"
          />
          {edges.map((angle) => (
            <g key={angle} transform={`rotate(${angle})`}>
              {traces.map((x, i) => {
                const bend = 182 + (i % 4) * 14;
                const y = -(260 + ((i * 47 + angle) % 136));
                const end = x * 1.85;
                const lit = (i + angle) % 4 === 0;
                return (
                  <g
                    key={x}
                    stroke={lit ? "#63e9ff" : "#3594fa"}
                    opacity={lit ? 0.94 : 0.52}
                  >
                    <path
                      d={`M ${x} -122 V -${bend} L ${end} -${bend + Math.abs(end - x)} V ${y}`}
                      strokeWidth={lit ? 2 : 1.2}
                    />
                    <circle
                      cx={end}
                      cy={y}
                      r={lit ? 5 : 3}
                      fill={lit ? "#b5f9ff" : "#1e4785"}
                    />
                    <circle cx={x} cy="-173" r="2.5" fill="#5ca5f6" />
                  </g>
                );
              })}
            </g>
          ))}
        </g>
      </g>
      {Array.from({ length: 17 }, (_, i) => (
        <g key={i} transform={`matrix(.866 .5 -.866 .5 340 ${310 - i})`}>
          <rect
            x="-151"
            y="-151"
            width="302"
            height="302"
            rx="14"
            fill="url(#c-tile)"
            stroke={i === 0 ? "#38d6ff" : "none"}
            strokeWidth="1.6"
          />
        </g>
      ))}
      <g transform="matrix(.866 .5 -.866 .5 340 293)">
        <rect
          x="-151"
          y="-151"
          width="302"
          height="302"
          rx="14"
          fill="#153868"
          stroke="#77cffe"
          strokeWidth="2"
        />
        <rect
          x="-148"
          y="-148"
          width="296"
          height="296"
          rx="11"
          fill="url(#c-dots)"
        />
        <rect
          x="-142"
          y="-142"
          width="284"
          height="284"
          rx="10"
          stroke="#1bb2ff"
          strokeWidth="2"
        />
        <rect
          x="-120"
          y="-120"
          width="240"
          height="240"
          rx="14"
          fill="#0085d9"
          stroke="#3fe3ff"
          strokeWidth="3"
        />
        {edges.map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            {pins.map((x) => (
              <g key={x}>
                <rect
                  x={x - 4}
                  y="-140"
                  width="8"
                  height="28"
                  rx="1.5"
                  fill="url(#c-metal)"
                />
                <rect x={x - 2} y="-150" width="4" height="9" fill="#4aa2df" />
              </g>
            ))}
            <circle
              cx="130"
              cy="130"
              r="5"
              fill="#7dd3fc"
              stroke="#0c183d"
              strokeWidth="3"
            />
          </g>
        ))}
      </g>
      {Array.from({ length: 25 }, (_, i) => (
        <g key={i} transform={`matrix(.866 .5 -.866 .5 340 ${287 - i})`}>
          <rect
            x="-115"
            y="-115"
            width="230"
            height="230"
            rx="12"
            fill={i === 6 ? "#1784db" : "#081932"}
            stroke={i === 0 ? "#72eaff" : "none"}
            strokeWidth="3"
          />
        </g>
      ))}
      <g transform="matrix(.866 .5 -.866 .5 340 262)">
        <rect
          x="-115"
          y="-115"
          width="230"
          height="230"
          rx="12"
          fill="url(#c-top)"
          stroke="#7da4d8"
          strokeWidth="2"
        />
        <rect
          x="-105"
          y="-105"
          width="210"
          height="210"
          rx="9"
          stroke="#91b5dc"
          opacity=".4"
        />
        <circle
          cx="-90"
          cy="-90"
          r="6"
          fill="#061832"
          stroke="#5a7195"
          strokeWidth="1.5"
        />
        <g transform="rotate(-90)" textAnchor="middle">
          <text
            y="-10"
            fontFamily="Arial, sans-serif"
            fontWeight="bold"
            fontSize="48"
            letterSpacing="4"
            fill="#d2eeff"
          >
            JS
          </text>
          <text
            y="18"
            fontFamily="Arial, sans-serif"
            fontWeight="bold"
            fontSize="15"
            letterSpacing="4"
            fill="#80d8ff"
          >
            JINGSHI
          </text>
          <path d="M-55 36 H55" stroke="#56c6ff" />
          <text
            y="60"
            fontFamily="monospace"
            fontSize="11"
            letterSpacing="1"
            fill="#9cbbd9"
          >
            ELECTRONICS
          </text>
        </g>
      </g>
      <g stroke="#7dd3fc" strokeWidth="1.2">
        <path d="M345 140L423 62H555" />
        <circle cx="345" cy="140" r="4" fill="#c9feff" />
        <path d="M223 326L143 406H46" />
        <circle cx="223" cy="326" r="4" fill="#c9feff" />
      </g>
      <g fill="#ade3ff" fontFamily="monospace" letterSpacing="2" fontSize="14">
        <text x="436" y="51">
          IC PACKAGE
        </text>
        <text x="46" y="429">
          PCB
        </text>
      </g>
    </svg>
  );
}
