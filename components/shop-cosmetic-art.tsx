'use client'

import React from 'react'

type CosmeticCategory = 'avatar-decorations' | 'profile-effects' | 'profile-frames' | 'nameplates' | 'bundles'

const palettes = [
  ['#bca7ff', '#6d5ce7', '#f3d9ff'],
  ['#79e7f1', '#3b8fcb', '#d7fbff'],
  ['#ff9acb', '#c64f94', '#ffe0f0'],
  ['#f6d58a', '#b77a36', '#fff1c8'],
  ['#8de5bf', '#348e78', '#d7ffec'],
] as const

function Star({ x, y, size = 8 }: { x: number; y: number; size?: number }) {
  return <path d={\`M \${x} \${y-size} Q \${x+1} \${y-1} \${x+size} \${y} Q \${x+1} \${y+1} \${x} \${y+size} Q \${x-1} \${y+1} \${x-size} \${y} Q \${x-1} \${y-1} \${x} \${y-size}Z\`} />
}

export function ShopCosmeticArt({ category, index = 0, name = '', className = '' }: {
  category: CosmeticCategory
  index?: number
  name?: string
  className?: string
}) {
  const palette = palettes[index % palettes.length]
  const [a, b, c] = palette
  const id = \`cosmetic-\${category}-\${index}\`
  const frame = category === 'profile-frames'
  const avatar = category === 'avatar-decorations'
  const effect = category === 'profile-effects'
  const plate = category === 'nameplates'
  const bundle = category === 'bundles'

  return <div className={\`cosmetic-artwork cosmetic-artwork-\${category} \${className}\`} aria-label={name || category}>
    <svg viewBox={avatar ? '0 0 180 180' : plate ? '0 0 320 92' : '0 0 320 190'} role="img" aria-hidden="true">
      <defs>
        <linearGradient id={\`\${id}-metal\`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c}/><stop offset=".42" stopColor={a}/><stop offset="1" stopColor={b}/>
        </linearGradient>
        <radialGradient id={\`\${id}-glow\`}>
          <stop offset="0" stopColor={a} stopOpacity=".8"/><stop offset="1" stopColor={b} stopOpacity="0"/>
        </radialGradient>
        <filter id={\`\${id}-blur\`}><feGaussianBlur stdDeviation="5"/></filter>
      </defs>

      {avatar && <>
        <circle cx="90" cy="90" r="63" fill="none" stroke={b} strokeOpacity=".35" strokeWidth="13" filter={\`url(#\${id}-blur)\`}/>
        <circle cx="90" cy="90" r="67" fill="none" stroke={\`url(#\${id}-metal)\`} strokeWidth="3.5" strokeDasharray={index%2?'7 4':'2 3'}/>
        <circle cx="90" cy="90" r="57" fill="none" stroke={a} strokeOpacity=".8" strokeWidth="1.5"/>
        <g className="cosmetic-orbit"><ellipse cx="90" cy="90" rx="77" ry="35" fill="none" stroke={c} strokeWidth="2" strokeDasharray="24 8 3 8"/><circle cx="20" cy="70" r="5" fill={c}/><circle cx="151" cy="111" r="4" fill={a}/></g>
        <g fill={\`url(#\${id}-metal)\`} stroke={c} strokeWidth="1.5">
          <path d="M90 10 C102 28 111 35 127 40 C111 48 103 58 90 76 C77 58 69 48 53 40 C69 35 78 28 90 10Z"/>
          <path d="M90 170 C102 152 111 145 127 140 C111 132 103 122 90 104 C77 122 69 132 53 140 C69 145 78 152 90 170Z"/>
          <path d="M10 90 C28 78 35 69 40 53 C48 69 58 77 76 90 C58 103 48 111 40 127 C35 111 28 102 10 90Z"/>
          <path d="M170 90 C152 78 145 69 140 53 C132 69 122 77 104 90 C122 103 132 111 140 127 C145 111 152 102 170 90Z"/>
        </g>
        <g fill={c}><Star x={90} y={22} size={6}/><Star x={158} y={90} size={5}/><Star x={90} y={158} size={6}/><Star x={22} y={90} size={5}/></g>
        <circle cx="90" cy="90" r="43" fill="#10172a" fillOpacity=".9" stroke={a} strokeWidth="2"/>
        <circle cx="90" cy="90" r="36" fill="none" stroke={c} strokeOpacity=".55" strokeWidth="1"/>
      </>}

      {effect && <>
        <ellipse cx="160" cy="102" rx="138" ry="74" fill={\`url(#\${id}-glow)\`} opacity=".9"/>
        <g className="cosmetic-effect-ribbons" fill="none" strokeLinecap="round">
          <path d="M-15 132 C52 12 122 8 170 84 S273 164 337 40" stroke={a} strokeWidth="7" opacity=".9"/>
          <path d="M-20 153 C57 56 102 30 162 96 S272 180 340 76" stroke={c} strokeWidth="2.5"/>
          <path d="M-10 93 C65 170 113 172 168 93 S270 18 330 112" stroke={b} strokeWidth="4" opacity=".8"/>
        </g>
        <g className="cosmetic-particles" fill={c}><Star x={48} y={42} size={9}/><Star x={250} y={45} size={7}/><Star x={275} y={142} size={10}/><circle cx="95" cy="150" r="3"/><circle cx="207" cy="25" r="4"/></g>
        <circle cx="160" cy="94" r="25" fill="none" stroke={a} strokeWidth="1.5" opacity=".75"/>
        <circle cx="160" cy="94" r="14" fill={\`url(#\${id}-glow)\`}/>
      </>}

      {frame && <>
        <rect x="20" y="16" width="280" height="158" rx="25" fill="none" stroke={b} strokeWidth="13" opacity=".35" filter={\`url(#\${id}-blur)\`}/>
        <rect x="20" y="16" width="280" height="158" rx="25" fill="#121a2e" fillOpacity=".4" stroke={\`url(#\${id}-metal)\`} strokeWidth="5"/>
        <rect x="30" y="26" width="260" height="138" rx="18" fill="none" stroke={c} strokeWidth="1.5" strokeDasharray="3 5"/>
        <g fill={\`url(#\${id}-metal)\`} stroke={c} strokeWidth="1">
          <path d="M20 58 Q20 16 62 16 L82 16 Q48 35 39 66Z"/><path d="M300 58 Q300 16 258 16 L238 16 Q272 35 281 66Z"/>
          <path d="M20 132 Q20 174 62 174 L82 174 Q48 155 39 124Z"/><path d="M300 132 Q300 174 258 174 L238 174 Q272 155 281 124Z"/>
        </g>
        <g className="cosmetic-frame-sparkles" fill={c}><Star x={52} y={36} size={7}/><Star x={268} y={36} size={7}/><Star x={52} y={154} size={7}/><Star x={268} y={154} size={7}/></g>
        <path d="M72 16 Q160 42 248 16 M72 174 Q160 148 248 174" fill="none" stroke={a} strokeWidth="1.5" opacity=".85"/>
      </>}

      {plate && <>
        <path d="M28 14 H292 L312 46 L292 78 H28 L8 46Z" fill={\`url(#\${id}-metal)\`} opacity=".28"/>
        <path d="M31 18 H289 L305 46 L289 74 H31 L15 46Z" fill="#161c32" stroke={a} strokeWidth="2.5"/>
        <path d="M43 25 H277 L291 46 L277 67 H43 L29 46Z" fill="none" stroke={c} strokeOpacity=".8" strokeWidth="1.2"/>
        <g fill={c}><Star x={51} y={46} size={8}/><Star x={269} y={46} size={8}/></g>
        <path d="M78 46 H112 M208 46 H242" stroke={a} strokeWidth="2" strokeLinecap="round"/>
        <path d="M160 23 L168 46 L160 69 L152 46Z" fill={\`url(#\${id}-metal)\`}/>
        <circle cx="160" cy="46" r="3.5" fill={c}/>
      </>}

      {bundle && <>
        <rect x="34" y="30" width="112" height="130" rx="15" fill="#11182b" stroke={a} strokeWidth="2" transform="rotate(-9 90 95)"/>
        <rect x="103" y="21" width="112" height="130" rx="15" fill="#11182b" stroke={c} strokeWidth="2" transform="rotate(5 159 86)"/>
        <rect x="174" y="34" width="112" height="130" rx="15" fill="#11182b" stroke={b} strokeWidth="2" transform="rotate(10 230 99)"/>
        <g fill={\`url(#\${id}-metal)\`}><circle cx="89" cy="91" r="29"/><path d="M160 54 L190 92 L160 130 L130 92Z"/><rect x="207" y="70" width="48" height="48" rx="10"/></g>
        <g fill={c}><Star x={90} y={91} size={14}/><Star x={160} y={92} size={13}/><Star x={231} y={94} size={13}/></g>
        <path d="M35 160 Q160 180 285 160" fill="none" stroke={a} strokeWidth="2" strokeDasharray="4 6"/>
      </>}
    </svg>
  </div>
}
