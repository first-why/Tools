// The logo and the header share the same folded layers.
export function Mark() {
  return (
    <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="mark" x1="0" y1="0" x2=".85" y2="1">
          <stop stopColor="#7889ff" />
          <stop offset="1" stopColor="#3e45eb" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11.5" fill="url(#mark)" />
      <path fill="#fff" d="M7 16q-1.6-1 0-2l11-6.4q2-1.2 4 0L33 14q1.6 1 0 2l-11 6.4q-2 1.2-4 0Z" />
      <path
        fill="#fff"
        d="M6.3 20.2 18 27q2 1 4 0l11.7-6.8v4.2q0 1.2-1.2 1.8L22 32.4q-2 1.2-4 0L7.5 26.2q-1.2-.6-1.2-1.8Z"
      />
    </svg>
  )
}

export function Toolbox() {
  return (
    <svg className="hero-art" aria-hidden="true" viewBox="0 0 420 192" fill="none">
      <defs>
        <linearGradient id="front" x2=".3" y2="1">
          <stop stopColor="#829cff" />
          <stop offset=".4" stopColor="#5972ff" />
          <stop offset="1" stopColor="#4450ed" />
        </linearGradient>
        <linearGradient id="rim" x2=".2" y2="1">
          <stop stopColor="#c4d8ff" />
          <stop offset="1" stopColor="#7487ff" />
        </linearGradient>
        <linearGradient id="side" x2=".5" y2="1">
          <stop stopColor="#627afa" />
          <stop offset="1" stopColor="#2937cb" />
        </linearGradient>
        <linearGradient id="sheet" x2=".2" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#d3e0ff" />
        </linearGradient>
        <linearGradient id="tile" x2="0.8" y2="1">
          <stop stopColor="#83eeec" />
          <stop offset="1" stopColor="#13b5b7" />
        </linearGradient>
        <linearGradient id="lilac" x2=".4" y2="1">
          <stop stopColor="#c1a5ff" />
          <stop offset="1" stopColor="#7747ea" />
        </linearGradient>
        <linearGradient id="sun" x2=".4" y2="1">
          <stop stopColor="#ffdf83" />
          <stop offset="1" stopColor="#ff9631" />
        </linearGradient>
        <filter id="soft" x="-60%" y="-100%" width="220%" height="330%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="lift" x="-60%" y="-60%" width="230%" height="260%">
          <feDropShadow dx="1" dy="5" stdDeviation="4" floodColor="#2933ad" floodOpacity=".23" />
        </filter>
        <path id="twinkle" d="M0-10Q1-1 10 0Q1 1 0 10Q-1 1-10 0Q-1-1 0-10" />
      </defs>
      <path
        d="M24 137Q94 34 245 58T388 88Q391 118 308 139"
        stroke="#8a9ffc"
        strokeWidth="1.4"
        strokeDasharray="4 6"
        opacity=".58"
      />
      <ellipse cx="219" cy="164" rx="108" ry="13" fill="#5163e6" opacity=".24" filter="url(#soft)" />
      <g transform="translate(3 -3)">
        <path d="m128 97 43-26q5-4 13-3l120 8q10 .5 10 10l-4 49-52 33-125-16Z" fill="url(#rim)" />
        <path d="m139 99 42-24 123 8-45 30Z" fill="#313dba" />
        <path d="M259 111q5-1 9-4l42-25q5-1 4 7l-3 46q0 8-6 11l-38 25q-6 5-13 4Z" fill="url(#side)" />
        <g transform="translate(223 16) rotate(12)" filter="url(#lift)">
          <rect width="66" height="95" rx="8" fill="#b7caf9" y="4" x="2" />
          <rect width="66" height="95" rx="8" fill="url(#sheet)" />
          <path
            d="M13 16h25m-25 10h41m-41 10h33"
            stroke="#8caafe"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>
        <g transform="translate(139 55) rotate(-16)" filter="url(#lift)">
          <rect width="69" height="65" x="2" y="4" rx="13" fill="#169dac" />
          <rect width="69" height="65" rx="13" fill="url(#tile)" stroke="#a8ffff" strokeWidth="1.6" />
          <rect width="45" height="38" x="12" y="13" rx="6" stroke="#fff" strokeWidth="3.6" />
          <path d="m13 42 10-9q3-3 6 0l9 8 5-5q3-3 6 0l7 8v5H14Z" fill="white" />
          <circle r="4.6" cx="42" cy="25" fill="#fff" />
        </g>
        <g transform="translate(229 63) rotate(10)" filter="url(#lift)">
          <rect width="61" height="57" x="1" y="4" rx="13" fill="#7241d2" />
          <rect width="61" height="57" rx="13" fill="url(#lilac)" stroke="#dbc6ff" strokeWidth="1.5" />
          <path
            d="m20 17-10 9 10 8m21-17 10 9-10 8m-7-22-8 27"
            stroke="#fff"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
        <path
          d="m124 105q-1-11 10-10l120 11q12 1 12 12l-2 46q-1 13-13 12l-112-13q-10-1-11-12Z"
          fill="url(#front)"
        />
        <path d="M126 100q1-5 9-4l119 11q10 1 11 10" stroke="#afc4ff" strokeWidth="2.5" />
        <path d="m129 126 133 14" stroke="#2f42db" opacity=".64" strokeWidth="2" />
        <path d="m129 128 133 14" stroke="#adbbff" opacity=".32" strokeWidth="2" />
        <g transform="translate(184 121) skewY(6)" filter="url(#lift)">
          <rect width="27" height="24" y="2" rx="6" fill="#c4d1ff" />
          <rect width="27" height="23" rx="6" fill="url(#sheet)" />
          <path d="M9 11h9" stroke="#5260e9" strokeWidth="4" strokeLinecap="round" />
        </g>
      </g>
      <g transform="translate(75 74) rotate(-12)" filter="url(#lift)">
        <rect width="37" height="37" rx="10" fill="#c4d2ff" y="3" />
        <rect width="37" height="37" rx="10" fill="url(#sheet)" />
        <path
          d="M10 11h17m-8.5 1v16M15 27h7"
          stroke="#6271f6"
          strokeLinecap="round"
          strokeWidth="3.2"
        />
      </g>
      <g transform="translate(348 99) rotate(16)" filter="url(#lift)">
        <rect width="35" height="35" y="3" rx="10" fill="#f38f36" />
        <rect width="35" height="35" rx="10" fill="url(#sun)" />
        <path d="M10 18h15m-7.5-7.5v15" stroke="white" strokeLinecap="round" strokeWidth="3.5" />
      </g>
      <use href="#twinkle" x="117" y="39" fill="#7489f6" />
      <use href="#twinkle" x="332" y="52" fill="#fff" transform="translate(-75 -12) scale(1.23)" />
      <use href="#twinkle" x="81" y="149" fill="#91a4ff" />
      <circle cx="354" cy="66" r="4.5" fill="#43cdd0" />
      <circle cx="107" cy="132" r="3" fill="#fff" />
      <circle cx="193" cy="20" r="5" fill="url(#sun)" />
    </svg>
  )
}
