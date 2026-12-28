/* Flow nav: the header menu as a dark glass bar whose active tab is a bead of liquid glass.
   Adapted from the "Flow Tab Bar" build spec: one WebGL2 fragment shader draws the glass (a rounded bar melted with
   a bead), the icons and labels are DOM over it. Changes for the site header: 6 tabs, the bead hangs BELOW the bar
   (the shader mirrors y about the bar's centre line), the canvas is transparent outside the glass, no demo loop (the
   bead follows the section in view and your clicks), and it only draws while something moves.
   The original <a class="nav__link"> links stay in place as the tab buttons, so links, SEO and no-JS still work. */
(() => {
  const nav = document.querySelector('.nav');
  if (!nav) return;
  const links = [...nav.querySelectorAll('.nav__link')];
  if (links.length !== 6) return;
  const cv = document.createElement('canvas');
  const gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true });
  if (!gl) return;

  /* ---------- geometry (stage px; the bar's centre line is y 600) ---------- */
  /* The stage is W wide (1080 at least): the bar runs from 61 to W - 61 and the six tabs spread evenly along it,
     so the bar fills the header between the logo and the button. layout() sets W and XS. */
  let W = 1080, XS = [165, 315, 465, 615, 765, 915];
  const PAD = 130; // bar edge to the first and last tab's centre
  const BY = 600, Y0 = 430, CH = 310; // the canvas shows stage y 430 – 740
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const eOut = (u) => 1 - Math.pow(1 - clamp(u), 5);
  const eIO = (u) => { u = clamp(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };

  /* Each tab's light: Home violet, Media Walls champagne, Projects cyan, Services amber, About pink, Contact mint. */
  const ACC = [[0.55, 0.4, 1], [0.95, 0.78, 0.45], [0.2, 0.75, 1], [1, 0.62, 0.2], [1, 0.32, 0.6], [0.3, 1, 0.7]];
  const moveLength = (n) => (n <= 1 ? 0.7 : n <= 3 ? 0.9 : 1.0);

  function state(t, moves, rest) {
    let x = XS[rest], rise = 1, sx = 1, acc = ACC[rest], tap = [0, -1], sw = 0, cur = rest, draw = 1;
    for (const { ts, a, b, d } of moves) {
      if (t < ts) break;
      const u = eIO((t - ts) / d), k = clamp((t - ts) / d);
      x = lerp(XS[a], XS[b], u);
      const dive = Math.sin(Math.PI * Math.min(1, k * 1.08));
      rise = 1 - 0.9 * Math.pow(dive, 0.7);
      if (k >= 1) rise = 1 + 0.06 * Math.exp(-(t - ts - d) * 9) * Math.sin((t - ts - d) * 22);
      sx = 1 + 0.55 * Math.sin(Math.PI * k) * (Math.abs(b - a) > 1 ? 1.25 : 1);
      acc = ACC[a].map((v, i) => lerp(v, ACC[b][i], u));
      tap = [XS[b], t - ts];
      sw = clamp((t - ts - d * 0.9) / 0.9);
      cur = b;
      draw = k < 0.5 ? 1 - eIO((k - 0.25) / 0.25) : eOut((t - ts - d * 0.5) / 0.6);
    }
    return { x, rise, sx, acc, tap, sw, cur, draw };
  }

  /* ---------- shader ---------- */
  const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
  const FS = `#version 300 es
precision highp float;
uniform vec2 uRes;uniform float uDpr,uT,uK,uW;uniform vec3 uB,uAcc,uTap;uniform float uSw;
out vec4 o;
const float TAU=6.2831853;
float sq(float x){return x*x;}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.1;a*=.5;}return s;}
float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
vec2 bead(){return vec2(uB.x,572.-uB.y*46.);}
float shape(vec2 p){
 float bar=sdBox(p-vec2(uW*.5,600.),vec2(uW*.5-61.,62.),46.);
 vec2 q=p-bead();float sx=uB.z;q.x/=sx;q.y*=mix(1.,sx,.35);
 float bd=(length(q)-46.)*min(1.,1./mix(1.,sx,.35));
 return smin(bar,bd,38.);}
vec3 bg(vec2 p){
 float ph=TAU*uT/8.;
 vec3 c=vec3(.012,.012,.018);
 vec2 u=p/uW;
 float n=fbm(u*2.2+vec2(cos(ph),sin(ph))*.18);
 c+=vec3(.05,.06,.11)*smoothstep(.35,.85,n)*.7;
 vec2 d=p-vec2(uB.x,650.);
 c+=uAcc*exp(-dot(d*vec2(1.,1.5),d*vec2(1.,1.5))/(2.*230.*230.))*.42;
 vec2 d2=p-vec2(uW-uB.x,430.);
 c+=uAcc.zxy*exp(-dot(d2,d2)/(2.*300.*300.))*.1;
 return c;}
void main(){
 vec2 sc=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uDpr/uK+vec2(0.,${Y0}.);
 vec2 p=vec2(sc.x,1200.-sc.y);
 float d=shape(p);float e=1.5;
 vec2 g=vec2(shape(p+vec2(e,0.))-d,shape(p+vec2(0.,e))-d)/e;
 float inM=smoothstep(.8,-.8,d);
 float sh=.4*exp(-max(d,0.)/12.)*(1.-inM)*smoothstep(520.,640.,sc.y+40.);
 if(inM<=0.){o=vec4(0.,0.,0.,sh);return;}
 float edge=exp(d/15.);
 vec2 off=-g*edge*46.;
 vec3 fr=vec3(0.);
 for(int i=0;i<4;i++){float an=float(i)*1.5708+.6;fr+=bg(p+off+vec2(cos(an),sin(an))*40.);}
 fr*=.25;
 vec3 glass=fr*.5+vec3(.03,.03,.04);
 glass+=fr*edge*.4;
 vec2 b=bead();vec2 q=p-vec2(b.x,b.y+10.);
 float l=length(q*vec2(1./uB.z,1.15));
 glass+=uAcc*(exp(-l/78.)*.5+exp(-l/26.)*.55*uB.y)+vec3(1.)*exp(-l/12.)*.12*uB.y;
 float r=length(p-vec2(uTap.x,600.));
 glass+=(uAcc*.6+.2)*exp(-sq((r-20.-uTap.y*90.)/3.))*max(0.,1.-uTap.y/.45)*.22*step(0.,uTap.y);
 float rim=exp(-sq((d+1.3)/1.1));
 float lit=.2+.8*pow(clamp(dot(normalize(g+1e-4),normalize(vec2(-.35,.94))),0.,1.),1.4);
 glass+=(vec3(1.)*.55+uAcc*.35)*rim*lit;
 float ang=atan(g.y,g.x);
 glass+=(.5+.5*cos(ang*2.+p.x*.006+vec3(0.,2.1,4.2)))*rim*.16;
 float sx=61.+(uW-122.)*uSw+(p.y-600.)*.7;
 glass+=vec3(1.)*exp(-sq((p.x-sx)/46.))*sin(3.14159*uSw)*.06;
 glass+=vec3(1.)*.05*smoothstep(-30.,-4.,d)*clamp((p.y-600.)/62.,0.,1.);
 vec2 s=p-(b+vec2(-14.,-20.)*uB.y);
 glass+=vec3(1.)*exp(-dot(s*vec2(.6,1.4),s*vec2(.6,1.4))/60.)*.22*uB.y;
 glass+=(h21(p)-.5)*.012;
 vec3 col=1.-exp(-glass*1.25);
 col+=(h21(p+fract(uT*7.))-.5)/255.;
 o=vec4(col*inM,inM+sh*(1.-inM));}`;

  const compile = (type, src) => {
    const x = gl.createShader(type);
    gl.shaderSource(x, src);
    gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x));
    return x;
  };
  const pr = gl.createProgram();
  gl.attachShader(pr, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const al = gl.getAttribLocation(pr, 'a');
  gl.enableVertexAttribArray(al);
  gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  ['uRes', 'uDpr', 'uT', 'uK', 'uW', 'uB', 'uAcc', 'uTap', 'uSw'].forEach((n) => (U[n] = gl.getUniformLocation(pr, n)));

  /* ---------- icons (44 × 44, pathLength 1 so they can erase and redraw) ---------- */
  const P = 'pathLength="1" style="stroke-dasharray:1"';
  const ICONS = [
    `<path d="M10 34V20a12 12 0 0 1 24 0v14" ${P}/><path d="M22 34v-8" ${P}/>`,
    `<rect x="8" y="10" width="28" height="18" rx="2" ${P}/><path d="M16 34h12" ${P}/><path d="M22 28v6" ${P}/>`,
    `<rect x="9" y="9" width="11" height="11" rx="2" ${P}/><rect x="24" y="9" width="11" height="11" rx="2" ${P}/><rect x="9" y="24" width="11" height="11" rx="2" ${P}/><rect x="24" y="24" width="11" height="11" rx="2" ${P}/>`,
    `<path d="M10 14h24" ${P}/><path d="M10 22h24" ${P}/><path d="M10 30h24" ${P}/><circle cx="16" cy="14" r="2" fill="currentColor" stroke="none"/><circle cx="28" cy="22" r="2" fill="currentColor" stroke="none"/><circle cx="19" cy="30" r="2" fill="currentColor" stroke="none"/>`,
    `<circle cx="22" cy="22" r="12" ${P}/><path d="M22 21v7" ${P}/><circle cx="22" cy="16" r="1.8" fill="currentColor" stroke="none"/>`,
    `<path d="M10 30V14a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H16l-6 5z" ${P}/>`,
  ];

  /* ---------- DOM: the canvas and a W × 310 stage over it ---------- */
  nav.classList.add('has-flow');
  const wrap = document.createElement('div');
  wrap.className = 'flow';
  wrap.setAttribute('aria-hidden', 'true');
  cv.className = 'flow__gl';
  const stage = document.createElement('div');
  stage.className = 'flow__stage';
  const labels = [], icons = [];
  links.forEach((l) => {
    const lb = document.createElement('div');
    lb.className = 'flow__label';
    lb.textContent = l.textContent.trim();
    stage.appendChild(lb);
    labels.push(lb);
  });
  ICONS.forEach((svg) => {
    const ic = document.createElement('div');
    ic.className = 'flow__icon';
    ic.innerHTML = `<svg viewBox="0 0 44 44">${svg}</svg>`;
    stage.appendChild(ic);
    icons.push(ic);
  });
  wrap.append(cv, stage);
  nav.prepend(wrap);
  links.forEach((l) => { l.title = l.textContent.trim(); });
  const strokes = icons.map((el) => [...el.querySelectorAll('[pathLength]')]);

  let K = 0.5;
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  const layout = () => {
    K = window.innerWidth <= 1240 ? 0.44 : 0.5;
    /* The room the header leaves between the logo and the button, less a gap on each side. */
    const row = nav.parentElement, kids = [...row.children].filter((c) => c !== nav && c.offsetParent !== null);
    const cs = getComputedStyle(row), flexGap = parseFloat(cs.columnGap) || 0; // the header's gap is the air beside the glass
    const rowW = row.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const room = rowW - kids.reduce((n, c) => n + c.getBoundingClientRect().width, 0)
      - kids.length * flexGap + 2 * 61 * K; // the nav box reaches 61 stage px past the glass, into the gaps (CSS margin)
    W = Math.round(Math.max(1080, Math.min(1900, room / K)));
    const step = (W - 2 * PAD) / 5; // first tab at PAD, last at W - PAD
    XS = [0, 1, 2, 3, 4, 5].map((i) => Math.round(PAD + step * i));
    links.forEach((l, i) => l.style.setProperty('--x', String(XS[i])));
    nav.style.setProperty('--flow-k', String(K));
    nav.style.setProperty('--flow-w', String(W));
    cv.width = Math.round(W * K * DPR);
    cv.height = Math.round(CH * K * DPR);
  };

  const draw = (s, t) => {
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.uRes, cv.width, cv.height);
    gl.uniform1f(U.uDpr, DPR);
    gl.uniform1f(U.uK, K);
    gl.uniform1f(U.uW, W);
    gl.uniform1f(U.uT, t);
    gl.uniform3f(U.uB, s.x, s.rise, s.sx);
    gl.uniform3fv(U.uAcc, s.acc);
    gl.uniform3f(U.uTap, s.tap[0], s.tap[1], 0);
    gl.uniform1f(U.uSw, s.sw);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    icons.forEach((el, i) => {
      const w = Math.pow(clamp(1 - Math.abs(s.x - XS[i]) / 96), 1.5), a = w * clamp(s.rise);
      // mirrored: the icon drops DOWN into the bead
      el.style.transform = `translate(${XS[i] - 22}px,${BY - Y0 - 22 + 72 * a}px) scale(${1 + 0.1 * a})`;
      el.style.opacity = String(lerp(0.34, 1, clamp(a * 1.3)));
      const dr = i === s.cur ? s.draw : 1;
      strokes[i].forEach((q) => (q.style.strokeDashoffset = String(1 - dr)));
      const lb = labels[i], la = Math.pow(clamp((a - 0.55) / 0.45), 1.5);
      lb.style.opacity = String(la * 0.92);
      lb.style.transform = `translate(${XS[i] - 100}px,${BY - Y0 - 14 - 10 * (1 - la)}px)`;
      lb.style.filter = `blur(${(1 - la) * 5}px)`;
    });
  };

  /* ---------- motion: the bead follows clicks and the section in view ---------- */
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t0 = performance.now() / 1000;
  const now = () => performance.now() / 1000 - t0;
  const initial = Math.max(0, links.findIndex((l) => l.classList.contains('is-active')));
  let rest = initial, cur = initial, moves = [], pending = null, raf = 0, clickTo = null, clickAt = 0;

  const busyUntil = () => (moves[0] ? moves[0].ts + moves[0].d + 1.6 : 0);
  const frame = () => {
    raf = 0;
    const t = now();
    const last = moves[0];
    if (pending !== null && (!last || t >= last.ts + last.d)) {
      if (pending !== cur) {
        moves = [{ ts: t, a: cur, b: pending, d: moveLength(Math.abs(pending - cur)) }];
        cur = pending;
      }
      pending = null;
    }
    if (nav.offsetParent !== null) draw(state(t, moves, rest), t);
    if (pending !== null || t < busyUntil()) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const go = (i) => {
    if (reduce) {
      cur = rest = i; moves = [];
      draw(state(0, [], i), 0);
      return;
    }
    pending = i;
    kick();
  };

  links.forEach((l, i) => l.addEventListener('click', () => { clickTo = i; clickAt = now(); go(i); }));
  // the existing scroll-spy marks the section in view with .is-active; follow it (but not mid-scroll after a click)
  new MutationObserver(() => {
    const i = links.findIndex((l) => l.classList.contains('is-active'));
    if (i < 0) return;
    if (clickTo !== null && i !== clickTo && now() - clickAt < 2.5) return;
    if (i === clickTo) clickTo = null;
    go(i);
  }).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });

  layout();
  draw(state(0, [], rest), 0);
  let rt = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(rt);
    rt = requestAnimationFrame(() => { layout(); draw(state(now(), moves, rest), now()); });
  });
})();
