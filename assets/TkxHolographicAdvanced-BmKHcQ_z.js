import{n as e}from"./rolldown-runtime-Dl_DZoUm.js";import{c as t,u as n}from"./vendor-react-7HhRE06h.js";import{a as r,i}from"./themes-Y63IMwdA.js";import{i as a}from"./index-DrSal74L.js";var o=e(n(),1),s=t(),c=!1,l=`tkx-holographic-styles`;function u(){if(c||typeof document>`u`)return;if(document.getElementById(l)){c=!0;return}c=!0;let e=document.createElement(`style`);e.id=l,e.textContent=`
@keyframes tkx-holo-shimmer {
  0%   { background-position:   0% 50%; }
  50%  { background-position: 100% 50%; }
  100% { background-position:   0% 50%; }
}
@keyframes tkx-holo-snapback {
  to { --tkx-holo-rx: 0deg; --tkx-holo-ry: 0deg; --tkx-holo-mx: 50%; --tkx-holo-my: 50%; }
}
.tkx-holo-root {
  --tkx-holo-rx: 0deg;
  --tkx-holo-ry: 0deg;
  --tkx-holo-mx: 50%;
  --tkx-holo-my: 50%;
  position: relative;
  transform-style: preserve-3d;
  transform: perspective(1000px) rotateX(var(--tkx-holo-rx)) rotateY(var(--tkx-holo-ry));
  transition: transform 280ms cubic-bezier(.2,.8,.2,1);
  will-change: transform;
  isolation: isolate;
}
.tkx-holo-root.tkx-holo-tracking {
  transition: none;
}
.tkx-holo-foil {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background:
    radial-gradient(circle at var(--tkx-holo-mx) var(--tkx-holo-my),
      rgba(255,255,255,0.32) 0%,
      rgba(255,255,255,0.08) 22%,
      transparent 55%),
    conic-gradient(from calc(var(--tkx-holo-mx) * 3.6deg) at 50% 50%,
      #ff006e, #ffbe0b, #06d6a0, #00f5d4, #3a86ff, #7b2ff7, #ff006e);
  background-size: 100% 100%, 280% 280%;
  background-position: 0 0, var(--tkx-holo-mx) var(--tkx-holo-my);
  mix-blend-mode: color-dodge;
  opacity: 0.55;
  filter: saturate(1.4) contrast(1.1);
}
.tkx-holo-foil.tkx-holo-foil-soft {
  mix-blend-mode: overlay;
  opacity: 0.35;
}
.tkx-holo-scan {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: repeating-linear-gradient(
    180deg,
    rgba(255,255,255,0.06) 0px,
    rgba(255,255,255,0.06) 1px,
    transparent 1px,
    transparent 3px
  );
  mix-blend-mode: overlay;
  opacity: 0.5;
}
.tkx-holo-content {
  position: relative;
  z-index: 1;
  transform: translateZ(20px);
}
.tkx-holo-root:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 4px;
}
@media (prefers-reduced-motion: reduce) {
  .tkx-holo-root, .tkx-holo-root.tkx-holo-tracking {
    transform: none !important;
    transition: none;
  }
  .tkx-holo-content { transform: none !important; }
  .tkx-holo-foil { animation: tkx-holo-shimmer 8s ease infinite; }
}`,document.head.appendChild(e)}function d(e={}){let{maxTilt:t=14,disabled:n=!1}=e,r=o.useRef(null),i=a(),s=o.useRef(null),c=o.useRef({rx:0,ry:0,mx:50,my:50});return o.useEffect(()=>{u()},[]),o.useEffect(()=>{let e=r.current;if(!e||n||i)return;function a(){if(!e)return;let{rx:t,ry:n,mx:r,my:i}=c.current;e.style.setProperty(`--tkx-holo-rx`,`${t}deg`),e.style.setProperty(`--tkx-holo-ry`,`${n}deg`),e.style.setProperty(`--tkx-holo-mx`,`${r}%`),e.style.setProperty(`--tkx-holo-my`,`${i}%`),s.current=null}function o(){s.current??=requestAnimationFrame(a)}function l(n){let r=e.getBoundingClientRect(),i=(n.clientX-r.left)/r.width,a=(n.clientY-r.top)/r.height,s=Math.max(0,Math.min(1,i)),l=Math.max(0,Math.min(1,a));c.current={rx:(.5-l)*t*2,ry:(s-.5)*t*2,mx:s*100,my:l*100},e.classList.add(`tkx-holo-tracking`),o()}function u(){c.current={rx:0,ry:0,mx:50,my:50},e.classList.remove(`tkx-holo-tracking`),o()}return e.addEventListener(`pointermove`,l),e.addEventListener(`pointerleave`,u),()=>{e.removeEventListener(`pointermove`,l),e.removeEventListener(`pointerleave`,u),s.current!=null&&cancelAnimationFrame(s.current)}},[t,n,i]),r}var f=o.forwardRef(function({children:e,maxTilt:t=14,scanLines:n=!0,foilIntensity:i=`strong`,radius:a=16,disabled:c=!1,className:l,style:u,...f},p){let m=r(),h=d({maxTilt:t,disabled:c});o.useEffect(()=>{if(!p)return;let e=h.current;typeof p==`function`?p(e):p.current=e},[p,h]);let g={borderRadius:typeof a==`number`?`${a}px`:a,background:`linear-gradient(135deg, ${m.css.surface}cc, ${m.css.surfaceAlt}cc)`,border:`1px solid ${m.css.border}`,backdropFilter:`blur(12px)`,WebkitBackdropFilter:`blur(12px)`,color:m.css.text,...u};return s.jsxs(`div`,{ref:h,className:[`tkx-holo-root`,l].filter(Boolean).join(` `),style:g,...f,children:[i!==`none`&&s.jsx(`div`,{className:`tkx-holo-foil ${i===`soft`?`tkx-holo-foil-soft`:``}`,"aria-hidden":`true`}),n&&s.jsx(`div`,{className:`tkx-holo-scan`,"aria-hidden":`true`}),s.jsx(`div`,{className:`tkx-holo-content`,children:e})]})}),p=o.forwardRef(function({title:e,subtitle:t,badge:n,children:i,padding:a=24,...c},l){let u=r(),d=o.useId(),p=typeof a==`number`?`${a}px`:a;return s.jsx(f,{ref:l,role:`article`,"aria-labelledby":e?d:void 0,...c,style:{minHeight:200,...c.style},children:s.jsxs(`div`,{style:{padding:p},children:[(e||n)&&s.jsxs(`header`,{style:{display:`flex`,justifyContent:`space-between`,alignItems:`flex-start`,gap:12,marginBottom:t?4:12},children:[e&&s.jsx(`h3`,{id:d,style:{margin:0,fontSize:20,fontWeight:700,letterSpacing:`-0.01em`,color:u.css.text},children:e}),n]}),t&&s.jsx(`p`,{style:{margin:`0 0 16px`,color:u.css.textMuted,fontSize:14},children:t}),i]})})}),m=o.forwardRef(function({src:e,alt:t,size:n=96,initials:i,scanLines:a=!1,...o},c){let l=r();return s.jsx(f,{ref:c,radius:`50%`,scanLines:a,...o,style:{width:n,height:n,...o.style},children:e?s.jsx(`img`,{src:e,alt:t,style:{width:`100%`,height:`100%`,borderRadius:`50%`,objectFit:`cover`,display:`block`}}):s.jsx(`div`,{role:`img`,"aria-label":t,style:{width:`100%`,height:`100%`,display:`flex`,alignItems:`center`,justifyContent:`center`,fontSize:n*.36,fontWeight:700,color:l.css.text},children:i??t.charAt(0).toUpperCase()})})}),h={sm:`4px 10px`,md:`6px 14px`,lg:`8px 18px`},g={sm:11,md:13,lg:15},_={neutral:{fg:`#c4a8ff`,bg:`rgba(196,168,255,0.10)`,bd:`rgba(196,168,255,0.30)`},success:{fg:`#00f5d4`,bg:`rgba(0,245,212,0.10)`,bd:`rgba(0,245,212,0.40)`},info:{fg:`#7b8eff`,bg:`rgba(123,142,255,0.10)`,bd:`rgba(123,142,255,0.40)`},warning:{fg:`#ffbe0b`,bg:`rgba(255,190,11,0.10)`,bd:`rgba(255,190,11,0.40)`},danger:{fg:`#ff7eaf`,bg:`rgba(255,0,110,0.10)`,bd:`rgba(255,0,110,0.40)`}},v=o.forwardRef(function({children:e,size:t=`md`,tone:n=`neutral`,scanLines:r=!1,...i},a){let o=_[n];return s.jsx(f,{ref:a,radius:999,scanLines:r,maxTilt:6,...i,style:{display:`inline-flex`,padding:h[t],fontSize:g[t],fontWeight:700,letterSpacing:`0.04em`,textTransform:`uppercase`,color:o.fg,background:o.bg,border:`1px solid ${o.bd}`,...i.style},children:e})}),y=o.forwardRef(function({children:e,onClick:t,isDisabled:n=!1,type:i=`button`,maxTilt:c=8,...l},u){let f=r(),p=a(),m=o.useRef(null),h=d({maxTilt:c,disabled:n});return o.useEffect(()=>{let e=m.current;e&&(h.current=e,typeof u==`function`?u(e):u&&(u.current=e))},[u,h]),s.jsxs(`button`,{ref:m,type:i,onClick:n?void 0:t,disabled:n,className:`tkx-holo-root`,style:{position:`relative`,padding:`14px 28px`,fontSize:15,fontWeight:700,letterSpacing:`0.02em`,color:f.css.text,background:`linear-gradient(135deg, ${f.css.surface}, ${f.css.surfaceAlt})`,border:`1px solid ${f.css.primary}55`,borderRadius:12,cursor:n?`not-allowed`:`pointer`,opacity:n?.5:1,minHeight:44,transformStyle:`preserve-3d`,...l.style},...l,children:[s.jsx(`span`,{className:`tkx-holo-foil`,"aria-hidden":`true`}),s.jsx(`span`,{className:`tkx-holo-content`,style:{display:`inline-block`},children:e}),!p&&!n&&s.jsx(`span`,{"aria-hidden":`true`,style:{position:`absolute`,inset:-1,borderRadius:12,border:`1px solid ${f.css.primary}88`,boxShadow:`0 0 24px ${f.css.primary}44`,pointerEvents:`none`,opacity:.6}})]})});function b(){o.useEffect(()=>{u()},[])}var x=o.forwardRef(function({header:e,footer:t,tabs:n,activeTabId:a,onTabChange:o,accent:c=`#00f5d4`,children:l,style:u,...d},f){b();let p=r();return s.jsxs(`div`,{ref:f,className:`tkx-holo-root`,style:{...i(p),position:`relative`,display:`flex`,flexDirection:`column`,padding:0,borderRadius:14,background:`linear-gradient(180deg, rgba(13,13,20,0.85), rgba(8,8,14,0.85))`,border:`1px solid ${c}33`,boxShadow:`0 0 0 1px ${c}11, 0 12px 40px rgba(0,0,0,0.5)`,overflow:`hidden`,color:p.css.text,...u},...d,children:[s.jsx(`span`,{className:`tkx-holo-foil`,"aria-hidden":`true`}),e&&s.jsx(`div`,{style:{padding:`12px 16px`,borderBottom:`1px solid ${c}22`,display:`flex`,alignItems:`center`,justifyContent:`space-between`,gap:12,position:`relative`,zIndex:1},children:e}),n&&n.length>0&&s.jsx(`div`,{role:`tablist`,style:{display:`flex`,gap:0,borderBottom:`1px solid ${c}22`,position:`relative`,zIndex:1},children:n.map(e=>{let t=e.id===a;return s.jsx(`button`,{type:`button`,role:`tab`,"aria-selected":t,onClick:()=>o?.(e.id),style:{padding:`10px 14px`,minHeight:38,border:`none`,background:`transparent`,color:t?c:p.css.textMuted,fontWeight:600,fontSize:12,cursor:`pointer`,borderBottom:`2px solid ${t?c:`transparent`}`},children:e.label},e.id)})}),s.jsx(`div`,{style:{padding:16,flex:1,position:`relative`,zIndex:1,minHeight:0},children:l}),t&&s.jsx(`div`,{style:{padding:`12px 16px`,borderTop:`1px solid ${c}22`,position:`relative`,zIndex:1},children:t})]})});function S({value:e,size:t=140,thickness:n=.12,accent:a=`#00f5d4`,label:c,caption:l,ariaValueText:u,className:d,style:f}){b();let p=r(),m=Math.max(0,Math.min(100,e)),h=t*n,g=(t-h)/2,_=t/2,v=t/2,y=2*Math.PI*g,x=m/100*y,S=o.useRef(`holo-gauge-${Math.random().toString(36).slice(2,8)}`).current;return s.jsxs(`div`,{role:`meter`,"aria-valuenow":m,"aria-valuemin":0,"aria-valuemax":100,"aria-valuetext":u??`${m.toFixed(0)} percent`,className:d,style:{...i(p),position:`relative`,width:t,height:t,display:`inline-flex`,alignItems:`center`,justifyContent:`center`,...f},children:[s.jsxs(`svg`,{width:t,height:t,"aria-hidden":`true`,style:{position:`absolute`,inset:0},children:[s.jsx(`defs`,{children:s.jsxs(`linearGradient`,{id:S,x1:`0`,y1:`0`,x2:`1`,y2:`1`,children:[s.jsx(`stop`,{offset:`0%`,stopColor:a,stopOpacity:.95}),s.jsx(`stop`,{offset:`50%`,stopColor:`#7b2ff7`,stopOpacity:.95}),s.jsx(`stop`,{offset:`100%`,stopColor:a,stopOpacity:.95})]})}),s.jsx(`circle`,{cx:_,cy:v,r:g,fill:`none`,stroke:`${a}1a`,strokeWidth:h}),s.jsx(`circle`,{cx:_,cy:v,r:g,fill:`none`,stroke:`url(#${S})`,strokeWidth:h,strokeLinecap:`round`,strokeDasharray:`${x} ${y}`,transform:`rotate(-90 ${_} ${v})`,style:{filter:`drop-shadow(0 0 6px ${a}aa)`,transition:`stroke-dasharray 600ms cubic-bezier(.2,.8,.2,1)`}})]}),s.jsxs(`div`,{style:{position:`relative`,textAlign:`center`,zIndex:1,color:p.css.text},children:[s.jsx(`div`,{style:{fontSize:t*.22,fontWeight:800,fontFamily:`ui-monospace, SFMono-Regular, Menlo, monospace`,fontVariantNumeric:`tabular-nums`,color:a,lineHeight:1,textShadow:`0 0 16px ${a}88`},children:c??`${m.toFixed(0)}%`}),l&&s.jsx(`div`,{style:{fontSize:10,color:p.css.textMuted,marginTop:4,textTransform:`uppercase`,letterSpacing:`0.08em`},children:l})]})]})}function C({value:e,label:t,valueLabel:n,height:a=8,accent:o=`#00f5d4`,shimmer:c=!0,ariaLabel:l,className:u,style:d}){b();let f=r(),p=Math.max(0,Math.min(1,e)),m=l??(typeof t==`string`?t:void 0)??`Progress`;return s.jsxs(`div`,{className:u,style:{...i(f),...d},children:[(t||n)&&s.jsxs(`div`,{style:{display:`flex`,justifyContent:`space-between`,alignItems:`baseline`,marginBottom:6,fontSize:12},children:[s.jsx(`span`,{style:{color:f.css.textMuted,fontWeight:600},children:t}),s.jsx(`span`,{style:{color:o,fontFamily:`ui-monospace, monospace`,fontVariantNumeric:`tabular-nums`},children:n??`${(p*100).toFixed(0)}%`})]}),s.jsx(`div`,{role:`progressbar`,"aria-label":m,"aria-valuenow":Math.round(p*100),"aria-valuemin":0,"aria-valuemax":100,style:{position:`relative`,height:a,width:`100%`,borderRadius:a,background:`${o}14`,overflow:`hidden`},children:s.jsx(`div`,{style:{position:`absolute`,inset:0,width:`${p*100}%`,background:`linear-gradient(90deg, ${o}, #7b2ff7, ${o})`,backgroundSize:`200% 100%`,animation:c?`tkx-holo-shimmer 3s linear infinite`:void 0,boxShadow:`0 0 12px ${o}88`,transition:`width 600ms cubic-bezier(.2,.8,.2,1)`,borderRadius:a}})})]})}function w({lines:e=[],typeSpeed:t=12,prompt:n=`$ `,maxLines:a=10,height:c=220,accent:l=`#00f5d4`,className:u,style:d}){b();let f=r(),p=o.useRef(null),[m,h]=o.useState(()=>t===0?e:[]),g=o.useRef(0);o.useEffect(()=>{if(t===0){h(e);return}if(e.length<=g.current){h(e),g.current=e.length;return}let n=!1,r=g.current,i=e[r]??``,a=0;h(e=>[...e.slice(0,r),``]);let o=()=>{n||(a+=1,h(e=>{let t=e.slice();return t[r]=i.slice(0,a),t}),a<i.length?setTimeout(o,t):(g.current=r+1,e.length>g.current&&h(e=>[...e,``])))};return o(),()=>{n=!0}},[e,t]),o.useEffect(()=>{let e=p.current;e&&(e.scrollTop=e.scrollHeight)},[m]);let _=m.slice(-a);return s.jsxs(`div`,{ref:p,role:`log`,"aria-live":`polite`,className:u,style:{...i(f),position:`relative`,height:c,padding:12,borderRadius:10,background:`linear-gradient(180deg, rgba(0,10,20,0.7), rgba(0,5,10,0.9))`,border:`1px solid ${l}33`,color:l,fontFamily:`ui-monospace, SFMono-Regular, Menlo, monospace`,fontSize:12,lineHeight:1.5,overflowY:`auto`,boxShadow:`inset 0 0 24px ${l}14`,...d},children:[s.jsx(`span`,{className:`tkx-holo-foil`,"aria-hidden":`true`,style:{borderRadius:10}}),s.jsx(`pre`,{style:{margin:0,position:`relative`,whiteSpace:`pre-wrap`,wordBreak:`break-word`},children:_.map((e,t)=>s.jsxs(`div`,{children:[s.jsx(`span`,{style:{color:f.css.textMuted},children:n}),s.jsx(`span`,{style:{color:l},children:e}),t===_.length-1&&s.jsx(`span`,{"aria-hidden":`true`,style:{display:`inline-block`,width:`0.6ch`,height:`1em`,marginLeft:2,background:l,verticalAlign:`text-bottom`,animation:`tkx-holo-cursor 1.1s steps(2) infinite`}})]},t))}),s.jsx(`style`,{children:`
        @keyframes tkx-holo-cursor {
          0%, 49% { opacity: 1; }
          50%, 100% { opacity: 0; }
        }
      `})]})}export{m as a,p as c,w as i,f as l,x as n,v as o,C as r,y as s,S as t};