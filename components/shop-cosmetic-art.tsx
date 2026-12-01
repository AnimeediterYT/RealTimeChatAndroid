'use client'

import React, { useId } from 'react'

type CosmeticCategory = 'avatar-decorations' | 'profile-effects' | 'profile-frames' | 'nameplates' | 'bundles'

const palettes = [
  ['#bca7ff','#6d5ce7','#f3d9ff'],['#79e7f1','#287da8','#d7fbff'],['#ff9acb','#bd397d','#ffe0f0'],['#f6d58a','#a86a28','#fff1c8'],
  ['#8de5bf','#267e65','#d7ffec'],['#91b9ff','#3d64c4','#e0eaff'],['#d1a2ff','#8050c8','#f1ddff'],['#ffa58f','#c34f39','#ffe2d8'],
  ['#f1b8ed','#a64d9c','#ffe4fa'],['#a4d5ff','#347da9','#e1f5ff'],['#d7e4ff','#6c82b2','#f2f6ff'],['#b7f28b','#5d9b37','#edffdb'],
  ['#ff8fa6','#bd435d','#ffe2e8'],['#c4c9db','#67738c','#f5f7ff'],['#c4a4ff','#7448b5','#f0e4ff'],['#9ee7e1','#378e8a','#e0fffb'],
  ['#ffc1a1','#b75e3c','#ffeadf'],['#a4b5ff','#5365c6','#e8ebff'],['#f1a7d8','#a54283','#ffe3f4'],['#e9d6a6','#9b7838','#fff4d6'],
  ['#d6b8ff','#7b4ec7','#f4eaff'],['#8fe8e2','#278e91','#e0fffb'],['#ffd59a','#bd7532','#fff1d1'],['#ffaec4','#bb5277','#ffe6ef'],['#a8b8ff','#4e61b8','#e7edff'],
] as const

const ornaments = [
  'M90 8 C106 34 128 38 150 45 C128 57 107 72 90 92 C73 72 52 57 30 45 C52 38 74 34 90 8Z',
  'M90 12 C110 25 126 44 154 48 C128 64 110 78 90 91 C70 78 52 64 26 48 C54 44 70 25 90 12Z',
  'M90 8 L105 42 L142 31 L119 63 L151 90 L111 96 L90 132 L69 96 L29 90 L61 63 L38 31 L75 42Z',
  'M90 12 Q115 44 150 42 Q119 62 128 96 Q98 78 90 132 Q82 78 52 96 Q61 62 30 42 Q65 44 90 12Z',
  'M90 8 L111 54 L160 60 L123 91 L135 139 L90 113 L45 139 L57 91 L20 60 L69 54Z',
  'M90 8 C126 38 143 52 158 90 C122 80 108 102 90 144 C72 102 58 80 22 90 C37 52 54 38 90 8Z',
  'M90 10 Q112 42 151 30 Q129 67 160 90 Q120 113 151 150 Q112 138 90 170 Q68 138 29 150 Q60 113 20 90 Q51 67 29 30 Q68 42 90 10Z',
  'M90 12 L108 52 L150 50 L118 82 L128 126 L90 103 L52 126 L62 82 L30 50 L72 52Z',
  'M90 8 C120 35 130 56 164 66 C130 80 112 103 90 150 C68 103 50 80 16 66 C50 56 60 35 90 8Z',
  'M90 12 L116 42 L151 32 L135 68 L166 90 L128 108 L119 148 L90 121 L61 148 L52 108 L14 90 L45 68 L29 32 L64 42Z',
  'M90 9 Q106 40 142 40 Q111 61 125 92 Q95 80 90 143 Q85 80 55 92 Q69 61 38 40 Q74 40 90 9Z',
  'M90 10 L102 49 L143 25 L119 65 L160 90 L119 115 L143 155 L102 131 L90 170 L78 131 L37 155 L61 115 L20 90 L61 65 L37 25 L78 49Z',
  'M90 8 Q125 25 152 60 Q125 70 152 120 Q111 111 90 160 Q69 111 28 120 Q55 70 28 60 Q55 25 90 8Z',
  'M90 10 L113 48 L155 42 L126 75 L145 116 L103 105 L90 150 L77 105 L35 116 L54 75 L25 42 L67 48Z',
  'M90 8 C105 34 142 35 159 63 C128 72 120 113 90 150 C60 113 52 72 21 63 C38 35 75 34 90 8Z',
  'M90 10 L110 45 L150 35 L130 75 L160 100 L116 108 L100 150 L80 117 L40 140 L55 96 L22 67 L65 58Z',
  'M90 8 Q120 40 155 35 Q130 70 162 100 Q120 105 90 160 Q60 105 18 100 Q50 70 25 35 Q60 40 90 8Z',
  'M90 8 L122 52 L165 50 L130 88 L150 135 L103 112 L75 160 L68 110 L20 92 L60 65 L52 25Z',
  'M90 8 C122 40 148 43 160 90 C121 87 111 118 90 160 C69 118 59 87 20 90 C32 43 58 40 90 8Z',
  'M90 8 L108 40 L146 28 L128 66 L160 90 L128 114 L146 152 L108 140 L90 172 L72 140 L34 152 L52 114 L20 90 L52 66 L34 28 L72 40Z',
  'M90 6 Q104 38 138 24 L119 58 Q158 66 166 96 L124 104 Q116 140 90 174 Q64 140 56 104 L14 96 Q22 66 61 58 L42 24 Q76 38 90 6Z',
  'M90 8 C112 30 144 28 158 58 C132 70 148 104 166 122 C130 118 112 140 90 172 C68 140 50 118 14 122 C32 104 48 70 22 58 C36 28 68 30 90 8Z',
  'M90 8 L104 46 L144 30 L124 68 L164 90 L124 112 L144 150 L104 134 L90 172 L76 134 L36 150 L56 112 L16 90 L56 68 L36 30 L76 46Z',
  'M90 8 Q120 36 158 42 Q126 72 150 104 Q116 104 90 170 Q64 104 30 104 Q54 72 22 42 Q60 36 90 8Z',
  'M90 8 C116 36 148 44 160 80 C132 88 124 118 90 170 C56 118 48 88 20 80 C32 44 64 36 90 8Z',
] as const

function Star({x,y,size=7}:{x:number;y:number;size?:number}) {
  return <path d={`M ${x} ${y-size} Q ${x+1} ${y-1} ${x+size} ${y} Q ${x+1} ${y+1} ${x} ${y+size} Q ${x-1} ${y+1} ${x-size} ${y} Q ${x-1} ${y-1} ${x} ${y-size}Z`}/>
}

export function ShopCosmeticArt({category,index=0,name='',className=''}:{category:CosmeticCategory;index?:number;name?:string;className?:string}) {
  const safeIndex=((index%25)+25)%25
  const [a,b,c]=palettes[safeIndex]
  const id=`cosmetic-${category}-${safeIndex}-${useId().replace(/:/g,'')}`
  const frame=category==='profile-frames', avatar=category==='avatar-decorations', effect=category==='profile-effects', plate=category==='nameplates', bundle=category==='bundles'
  const ornament=ornaments[safeIndex]
  return <div className={`cosmetic-artwork cosmetic-artwork-${category} cosmetic-artwork-v${safeIndex+1} ${className}`} aria-label={name||category}>
    <svg viewBox={avatar?'0 0 180 180':plate?'0 0 320 92':'0 0 320 190'} role="img" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id+'-metal'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c}/><stop offset=".48" stopColor={a}/><stop offset="1" stopColor={b}/></linearGradient>
        <radialGradient id={id+'-glow'}><stop offset="0" stopColor={a} stopOpacity=".9"/><stop offset="1" stopColor={b} stopOpacity="0"/></radialGradient>
        <filter id={id+'-blur'}><feGaussianBlur stdDeviation="6"/></filter>
      </defs>
      {avatar&&<>
        <circle cx="90" cy="90" r="68" fill="none" stroke={a} strokeWidth="13" opacity=".18" filter={`url(#${id}-blur)`}/>
        <circle cx="90" cy="90" r="72" fill="none" stroke={`url(#${id}-metal)`} strokeWidth={safeIndex%3===0?5:3} strokeDasharray={safeIndex%4===0?'none':safeIndex%4===1?'2 5':safeIndex%4===2?'12 5':'24 5 3 5'}/>
        <circle cx="90" cy="90" r="61" fill="none" stroke={c} strokeWidth="1.4" opacity=".85"/>
        <g className="cosmetic-orbit"><ellipse cx="90" cy="90" rx={safeIndex%2?78:67} ry={safeIndex%3?30:49} fill="none" stroke={a} strokeWidth="2" strokeDasharray={safeIndex%2?'3 7':'18 8'}/><circle cx="17" cy="67" r="4" fill={c}/><circle cx="157" cy="111" r="5" fill={a}/></g>
        <path d={ornament} transform={safeIndex%2?'rotate(12 90 90)':''} fill="none" stroke={`url(#${id}-metal)`} strokeWidth="3.5" strokeLinejoin="round" opacity=".98"/>
        <circle cx="90" cy="90" r="44" fill="none" stroke={a} strokeWidth="2.5"/>
        <circle cx="90" cy="90" r="36" fill="none" stroke={c} strokeWidth="1.5" strokeDasharray={safeIndex%3?'3 4':'none'}/>
        <g fill={c}><Star x={90} y={18} size={6+safeIndex%4}/><Star x={160} y={90} size={5+safeIndex%3}/><Star x={90} y={162} size={6}/><Star x={20} y={90} size={5}/></g>
        {safeIndex%4===0&&<g fill="none" stroke={c} strokeWidth="2"><path d="M90 12 L98 35 L122 43 L98 51 L90 74 L82 51 L58 43 L82 35Z"/><path d="M90 106 L98 129 L122 137 L98 145 L90 168 L82 145 L58 137 L82 129Z"/></g>}
      </>}
      {effect&&<>
        <ellipse cx="160" cy="96" rx="142" ry="83" fill={`url(#${id}-glow)`} opacity=".8"/>
        <g className="cosmetic-effect-ribbons" fill="none" strokeLinecap="round">
          <path d={`M-20 ${40+safeIndex*3%60} C45 -5 105 180 165 82 S270 20 340 145`} stroke={a} strokeWidth={4+safeIndex%5} opacity=".9"/>
          <path d={`M-15 ${145-safeIndex*2%50} C60 185 100 5 166 96 S270 165 340 28`} stroke={c} strokeWidth="2.5" opacity=".9"/>
          <path d="M-10 95 C65 20 112 180 178 86 S265 12 330 110" stroke={b} strokeWidth="3" strokeDasharray={safeIndex%2?'4 8':'none'}/>
        </g>
        <g className="cosmetic-particles" fill={c}><Star x={40+safeIndex%6*9} y={36} size={8}/><Star x={250} y={40+safeIndex%5*8} size={7}/><Star x={278} y={145} size={9}/><circle cx="95" cy="151" r="3"/><circle cx="207" cy="25" r="4"/></g>
        <g className="cosmetic-effect-rings" fill="none" stroke={a} strokeWidth="2"><circle cx="160" cy="94" r={26+safeIndex%5*9} strokeDasharray={safeIndex%2?'5 8':'none'}/><circle cx="160" cy="94" r={58+safeIndex%4*8} strokeDasharray="2 11" opacity=".7"/></g>
        <circle cx="160" cy="94" r="15" fill={`url(#${id}-glow)`}/>
      </>}
      {frame&&<>
        <rect x="17" y="13" width="286" height="164" rx={safeIndex%4===0?4:safeIndex%4===1?36:18} fill="none" stroke={b} strokeWidth="12" opacity=".2" filter={`url(#${id}-blur)`}/>
        <rect x="20" y="16" width="280" height="158" rx={safeIndex%4===0?4:safeIndex%4===1?36:18} fill="none" stroke={`url(#${id}-metal)`} strokeWidth={safeIndex%3===0?7:4}/>
        <rect x="30" y="26" width="260" height="138" rx="13" fill="none" stroke={c} strokeWidth="1.5" strokeDasharray={safeIndex%2?'4 6':'none'}/>
        <path d={ornament} transform="translate(0 0) scale(.42) translate(220 125)" fill={a} opacity=".95"/>
        <g className="cosmetic-frame-sparkles" fill={c}><Star x={48} y={36} size={7}/><Star x={272} y={36} size={7}/><Star x={48} y={154} size={7}/><Star x={272} y={154} size={7}/></g>
        <path d={safeIndex%2?'M20 50 Q80 8 160 35 Q240 8 300 50':'M20 140 Q80 182 160 155 Q240 182 300 140'} fill="none" stroke={a} strokeWidth="2"/>
      </>}
      {plate&&<>
        <path d={safeIndex%4===0?'M18 15 H302 V77 H18Z':safeIndex%4===1?'M22 10 H298 L318 46 L298 82 H22 L2 46Z':safeIndex%4===2?'M8 24 Q160 -2 312 24 V68 Q160 94 8 68Z':'M28 10 H292 L310 46 L292 82 H28 L10 46Z'} fill={`url(#${id}-metal)`} opacity=".34"/>
        <path d="M31 18 H289 L305 46 L289 74 H31 L15 46Z" fill="#161c32" stroke={a} strokeWidth="2.5"/>
        <path d="M43 25 H277 L291 46 L277 67 H43 L29 46Z" fill="none" stroke={c} strokeWidth="1.2" strokeDasharray={safeIndex%2?'3 4':'none'}/>
        <g fill={c}><Star x={51} y={46} size={7+safeIndex%4}/><Star x={269} y={46} size={7+safeIndex%3}/></g>
        <path d={ornament} transform="translate(115 10) scale(.32 .32)" fill={`url(#${id}-metal)`} stroke={c} strokeWidth="2"/>
      </>}
      {bundle&&<>
        <g className="cosmetic-bundle-cards">
          <rect x="28" y="28" width="112" height="132" rx="15" fill="#11182b" stroke={a} strokeWidth="2" transform="rotate(-10 84 94)"/>
          <rect x="104" y="18" width="112" height="132" rx="15" fill="#11182b" stroke={c} strokeWidth="2" transform="rotate(2 160 84)"/>
          <rect x="180" y="28" width="112" height="132" rx="15" fill="#11182b" stroke={b} strokeWidth="2" transform="rotate(10 236 94)"/>
        </g>
        <circle cx="84" cy="92" r={25+safeIndex%5*2} fill={`url(#${id}-metal)`}/>
        <path d={ornament} transform="translate(70 38) scale(.5 .5)" fill={`url(#${id}-metal)`}/>
        <rect x="211" y="67" width="50" height="50" rx={safeIndex%3===0?25:8} fill={`url(#${id}-metal)`}/>
        <g fill={c}><Star x={84} y={92} size={13}/><Star x={160} y={92} size={13}/><Star x={236} y={92} size={13}/></g>
        <path d="M35 160 Q160 180 285 160" fill="none" stroke={a} strokeWidth="2" strokeDasharray="4 6"/>
      </>}
    </svg>
  </div>
}


export function ShopCosmeticPreview({category,index=0,name=''}:{category:CosmeticCategory;index?:number;name?:string}) {
  const isBundle=category==='bundles'
  const showAvatar=isBundle||category==='avatar-decorations'
  const showEffect=isBundle||category==='profile-effects'
  const showFrame=isBundle||category==='profile-frames'
  const showNameplate=isBundle||category==='nameplates'
  const label=name||category.replace(/-/g,' ')
  return <div className="shop-real-preview" aria-label={label+" shown on a full profile"}>
    <div className="shop-real-cover"><span>BUBBLE CHAT</span><i/><i/><i/></div>
    <div className="shop-real-body">
      <div className="shop-real-avatar-wrap">
        <div className="shop-real-avatar">B</div>
        {showAvatar&&<ShopCosmeticArt category="avatar-decorations" index={index} name={label+" avatar decoration"} className="shop-real-avatar-art"/>}
      </div>
      <div className="shop-real-identity">
        <div className="shop-real-name-wrap">
          {showNameplate&&<ShopCosmeticArt category="nameplates" index={index} name={label+" nameplate"} className="shop-real-nameplate"/>}
          <strong>Bubble Member</strong>
        </div>
        <small>@bubble_member</small>
        <p>Making conversations feel a little more personal.</p>
      </div>
      <div className="shop-real-status"><span/> ONLINE</div>
    </div>
    {showEffect&&<div className="shop-real-effect"><ShopCosmeticArt category="profile-effects" index={index} name={label+" profile effect"}/></div>}
    {showFrame&&<div className="shop-real-frame"><ShopCosmeticArt category="profile-frames" index={index} name={label+" profile frame"}/></div>}
    <div className="shop-real-caption">PROFILE PREVIEW <span>{isBundle?'COMPLETE LOOK':category.replace(/-/g,' ').toUpperCase()}</span></div>
  </div>
}
