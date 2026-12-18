/* eslint-disable */
'use client';

// Verbatim module bodies from the user-provided www.deepseek.com-assets bundle.
// Module 38161: pixel-ratio-aware canvas resize observer.
// Module 49107: homepage grid. Only module imports/exports are adapted here.
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';

const resizeModule = (() => {
let r=(e,t)=>null!==e&&e.cssWidth===t.cssWidth&&e.cssHeight===t.cssHeight&&e.pixelWidth===t.pixelWidth&&e.pixelHeight===t.pixelHeight&&e.dpr===t.dpr&&e.deviceDpr===t.deviceDpr,o=(e,t)=>{let{maxDpr:n,viewport:o=!1,onResize:a}=t,s=!1,l=0,i=null,c=null,u=null,d=null,h=e=>{"function"==typeof e.addEventListener?e.addEventListener("change",y,{once:!0}):e.addListener(y)},f=e=>{e&&("function"==typeof e.removeEventListener?e.removeEventListener("change",y):e.removeListener(y))},p=()=>{let t=window.devicePixelRatio||1,r=Math.min(t,n);if(o){let e=window.innerWidth,n=window.innerHeight;return e<=0||n<=0?null:{cssWidth:e,cssHeight:n,pixelWidth:Math.max(1,Math.round(e*r)),pixelHeight:Math.max(1,Math.round(n*r)),dpr:r,deviceDpr:t}}let a=e.getBoundingClientRect();return a.width<=0||a.height<=0?null:{cssWidth:a.width,cssHeight:a.height,pixelWidth:Math.max(1,Math.round(a.width*r)),pixelHeight:Math.max(1,Math.round(a.height*r)),dpr:r,deviceDpr:t}},m=()=>{i=null,!c||r(u,c)||(u=c,a(c))},g=()=>{if(l=0,s)return;let e=p();!e||r(c,e)||(c=e,u?(i&&clearTimeout(i),i=setTimeout(m,100)):(i&&clearTimeout(i),m()))},v=()=>{s||l||(l=requestAnimationFrame(g))},y=()=>{j(),v()},j=()=>{f(d),h(d=window.matchMedia("(resolution: ".concat(window.devicePixelRatio||1,"dppx)")))},_=o||void 0===window.ResizeObserver?null:new window.ResizeObserver(v);if(null==_||_.observe(e),!_){var C,w;window.addEventListener("resize",v),window.addEventListener("orientationchange",v),null===(C=window.visualViewport)||void 0===C||C.addEventListener("resize",v),o||null===(w=document.fonts)||void 0===w||w.ready.then(v)}return j(),g(),{dispose:()=>{if(s=!0,l&&cancelAnimationFrame(l),i&&clearTimeout(i),null==_||_.disconnect(),!_){var e;window.removeEventListener("resize",v),window.removeEventListener("orientationchange",v),null===(e=window.visualViewport)||void 0===e||e.removeEventListener("resize",v)}f(d)}}}
return { z: o };
})();

const DeepSeekGrid = (() => {
var r = jsxRuntime, l = resizeModule, i = React;
let a=(0,i.memo)(e=>{let{color:t="60, 100, 160",spacing:n=90,lineOpacity:a=.1,dotOpacity:s=.04}=e,o=(0,i.useRef)(null);return(0,i.useEffect)(()=>{let e=o.current;if(!e)return;let r=e.getContext("2d");if(!r)return;let i=[],c=0,d=0,u=0,h=0,f=()=>{c=Math.ceil(u/n)+1,d=Math.ceil(h/n)+1;let e=(u-(c-1)*n)/2,t=(h-(d-1)*n)/2;i=[];for(let r=0;r<d;r++)for(let l=0;l<c;l++)i.push({x:e+l*n,y:t+r*n})},p=(e,t)=>{let n=t.x-e.x,l=t.y-e.y,i=Math.hypot(n,l);if(i<=20)return;let a=n/i*10,s=l/i*10;r.beginPath(),r.moveTo(e.x+a,e.y+s),r.lineTo(t.x-a,t.y-s),r.stroke()},m=()=>{r.clearRect(0,0,u,h),r.strokeStyle="rgba(".concat(t,", ").concat(a,")"),r.lineWidth=.5;for(let e=0;e<d;e++)for(let t=0;t<c-1;t++){let n=i[e*c+t],r=i[e*c+t+1];p(n,r)}for(let e=0;e<c;e++)for(let t=0;t<d-1;t++){let n=i[t*c+e],r=i[(t+1)*c+e];p(n,r)}for(let e of(r.fillStyle="rgba(".concat(t,", ").concat(s,")"),i))r.beginPath(),r.arc(e.x,e.y,1.8,0,2*Math.PI),r.fill()},x=(0,l.z)(e,{maxDpr:2,onResize:t=>{u=t.cssWidth,h=t.cssHeight,e.width=t.pixelWidth,e.height=t.pixelHeight,r.setTransform(t.dpr,0,0,t.dpr,0,0),f(),m()}});return()=>{x.dispose()}},[t,n,a,s]),(0,r.jsx)("canvas",{ref:o,"aria-hidden":"true",className:"ds-flow-field-canvas",style:{position:"absolute",top:0,left:0,width:"100%",height:"100%",background:"transparent",pointerEvents:"none"}})})
return a;
})();

export default DeepSeekGrid;

