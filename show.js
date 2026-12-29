/* JustUs Entertainment: the walk from the back row to the front.
 * One WebGL2 scene. Every picture in it is a Gemini picture listed in window.JU_ART; this file only
 * places, lights and moves them, and sets the type. The scroll position drives the camera directly
 * (no snap, no smoothing, nothing captured). The crowd's jump runs on a clock and can be paused.
 * Light changes stay under three pulses a second so nothing strobes at a rate that can trigger seizures.
 */
(function () {
'use strict';
var ART = window.JU_ART, root = document.documentElement;
var show = document.getElementById('show');
if (!show) return;
var stage = show.querySelector('.stage'), cv = show.querySelector('canvas');
var beats = [].slice.call(show.querySelectorAll('.beat'));
var capEls = beats.map(function (b) { return b.querySelector('.cap'); });
var meter = [].slice.call(document.querySelectorAll('.meter i'));
var pauseBtn = document.querySelector('.pause'), headEl = document.querySelector('header');
var reduceQ = matchMedia('(prefers-reduced-motion: reduce)');
var sideQ = matchMedia('(orientation: landscape) and (max-height: 500px)');

/* ---------- small maths ---------- */
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function step(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function back(t) { t = clamp(t, 0, 1); var c = 1.4, q = t - 1; return 1 + (c + 1) * q * q * q + c * q * q; }
function keys(list, u) {
  if (u <= list[0][0]) return list[0][1];
  for (var i = 1; i < list.length; i++) if (u <= list[i][0]) {
    var a = list[i - 1], b = list[i], t = (u - a[0]) / (b[0] - a[0]);
    return lerp(a[1], b[1], b[2] ? t * t * (3 - 2 * t) : t);
  }
  return list[list.length - 1][1];
}
var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
function rgb(h) { return [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]; }

/* ---------- the show, in screens of scroll ---------- */
var T = {
  /* the gate comes first: shut and guarded, then the two of them turn, push it open, and you walk through into the crowd */
  start: -2, end: 11.7, turn: [-1.74, -1.36], open: [-1.36, -.6], walk: -1.3,
  z: [[0, 0], [4.5, 28.4], [5.0, 29], [6.2, 32.2, 1], [6.9, 32.6], [7.6, 34.4, 1]],
  zPhone: [[0, 0], [4.5, 27.6], [5.0, 28.2], [6.2, 31, 1], [6.9, 31.4], [7.6, 33, 1]],
  y: [[0, 2.7], [2.2, 2.8], [4.3, 3.35, 1], [6.2, 3.6, 1], [7.55, 3.6]],
  world2: 7.5,
  places: [['field', 7.4], ['street', 8.3], ['barn', 8.9], ['park', 9.45], ['night', 10.42]],
  /* the gear stands on the ground wherever it goes; the low stage only comes in, in the dark, for the last crowd */
  tent: [7.62, 7.86], stand: [7.78, 7.96], bass: [7.88, 8.06], dj: [8.0, 8.16], stage: [10.5, 10.55],
  dark: [10.36, 10.5], lights: [10.58, 10.72], crowd: [10.5, 10.52], guests: [8.02, 8.42]
};
/* the whole setup is one tent, a speaker on a stand each side and a bass box beside each stand (Thomas, 2026-12-28) */
var PLACE = 12, PLACE_LY = -.02, RIG = 42.5, EDGE = 1.05, REAR = 1.3, BACKFOOT = .185; /* the tent's back feet sit .145 of its height above the front ones in the picture */
/* measured in the trimmed picture: the tent's front edge, where the name goes */
var FIT = { valanceY: .735, valanceH: .062 };
function gear() { return V.port ? { stageW: 5.7, stageH: 1.75, tent: 3.4, stand: 2.0, bass: 2.3, standH: 2.2, bassH: .72 } : { stageW: 7.8, stageH: 1.5, tent: 3.8, stand: 2.45, bass: 3.15, standH: 2.4, bassH: .86 }; }
var WORDS = [
  { id: 'welcome', font: 'Bungee Inline', wide: ['WELCOME TO', 'THE EVENT'], tall: ['WELCOME', 'TO THE', 'EVENT'], z: 7.4, ny: .6, nyTall: .47, c: '#8b5cff', size: .8, tall_: 1.2 },
  { id: 'crowd', font: 'Anton', wide: ['WE ALWAYS GET', 'THE CROWD GOING'], tall: ['WE ALWAYS', 'GET THE', 'CROWD', 'GOING'], z: 15, ny: .5, c: '#ff2fa0', size: .92 },
  { id: 'talent', font: 'Limelight', wide: ['TRUE TALENT'], tall: ['TRUE', 'TALENT'], z: 22.6, ny: .47, c: '#ffb020', size: 1 },
  { id: 'songs', font: 'Permanent Marker', wide: ['WE PLAY', 'WHAT YOU LIKE'], tall: ['WE PLAY', 'WHAT', 'YOU LIKE'], z: 35.2, until: [5.55, 5.85], ny: .86, nyTall: .56, c: '#19d7ff', size: .65, tall_: 1.14 },
  { id: 'dj', font: 'Monoton', wide: ['WE DO THE DJING'], tall: ['WE DO', 'THE DJING'], on: [5.95, 6.2, 6.95, 7.2], ny: .64, nyTall: .5, c: '#ff2fa0', size: .9 },
  { id: 'setup', font: 'Saira Stencil One', wide: ['WE SET IT UP', 'WHEREVER YOU’RE AT'], tall: ['WE SET', 'IT UP', 'WHEREVER', 'YOU’RE AT'], on: [7.72, 7.95, 9.25, 9.45], ny: .56, nyTall: .5, c: '#ff7a1a', size: .84, tall_: .88 },
  { id: 'spot', font: 'Syncopate', wide: ['THE RIGHT PARTY', 'FOR YOUR SPOT'], tall: ['THE RIGHT', 'PARTY FOR', 'YOUR SPOT'], on: [9.6, 9.8, 10.28, 10.4], ny: .6, nyTall: .6, c: '#19d7ff', size: .8 },
  { id: 'party', font: 'Shrikhand', wide: ['We bring the party to you!'], tall: ['We bring', 'the party', 'to you!'], on: [10.62, 10.85, 12.5, 13], ny: .6, nyTall: .53, c: '#ff2fa0', size: 1.06, tall_: .82 }
];
var PLACE_CAPS = { field: 'In a field.', street: 'On Main Street.', barn: 'In a barn.', park: 'In the park.' };
var LIGHT = [[0, '#6f7dff', '#8b5cff'], [1.5, '#ff2fa0', '#8b5cff'], [2.8, '#ffb020', '#ff4d6d'], [4.4, '#19d7ff', '#8b5cff'],
  [6.0, '#ff2fa0', '#19d7ff'], [7.4, '#b45cff', '#ff2fa0'], [10.5, '#ff2fa0', '#19d7ff'], [11.05, '#ffb020', '#ff2fa0'], [11.7, '#ff2fa0', '#19d7ff']];
function light(u, k) {
  for (var i = 1; i < LIGHT.length; i++) if (u <= LIGHT[i][0]) {
    var a = rgb(LIGHT[i - 1][k]), b = rgb(LIGHT[i][k]), t = clamp((u - LIGHT[i - 1][0]) / (LIGHT[i][0] - LIGHT[i - 1][0]), 0, 1);
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }
  return rgb(LIGHT[LIGHT.length - 1][k]);
}

/* ---------- WebGL ---------- */
var gl = null, P = {}, tex = {}, V = { w: 0, h: 0 }, quality = 1, phone = false, ready = false;
var CROWD_V = '#version 300 es\nprecision highp float;' +
  'layout(location=0) in vec2 q;layout(location=1) in vec3 ip;layout(location=2) in vec4 iuv;layout(location=3) in vec4 ia;layout(location=4) in vec3 ib;' +
  'uniform vec3 cam;uniform vec2 f;uniform vec2 look;uniform float beat,time,energy,rise,zoff,fall,span;' +
  'out vec2 uv;out float hgt,near,shade,sx,d;' +
  'void main(){vec3 p=ip;p.z+=zoff;vec2 o;float a=1.;' +
  'if(ia.w<.5||ia.w>1.5){float dd=p.z-cam.z;float part=smoothstep(4.2,.9,dd)*max(0.,1.-abs(p.x-cam.x)/1.1)*.95;p.x+=(p.x<cam.x?-1.:1.)*part;}' +
  'if(ia.w>1.5){p.x+=q.x*ia.x;p.z+=(q.y-.5)*ia.y;p.y=.004;o=vec2(0.);a=rise;}' +
  'else if(ia.w<.5){float j=pow(abs(sin(3.14159*(beat+ia.z))),.85)*ib.x*energy;' +
  ' float lean=sin(3.14159*beat*.5+ia.z*6.283)*.05*energy;float up=q.y*q.y,arm=max(0.,q.y-.6);float g=ia.z*17.;float sway=(sin(3.14159*beat*.5+g)*.085+sin(3.14159*beat+g*1.7)*.035)*up+sin(3.14159*beat+g*2.3)*.34*arm*arm;o=vec2(q.x*ia.x*ib.z+lean*q.y*ia.y+sway*ia.y*energy*.6,q.y*ia.y*(1.-j)+arm*sin(3.14159*beat+g*.9)*.07*energy);a=rise;}' +
  'else{float t=time*ib.x+ia.z*9.;float y=mod(p.y-t*.9,fall);p.y=y;p.x+=sin(t*1.7+ia.z*20.)*.35;float r=t*2.2+ia.z*30.;float s=cos(t*3.1+ia.z*11.);' +
  ' vec2 k=vec2(q.x*ia.x*s,(q.y-.5)*ia.y);o=vec2(k.x*cos(r)-k.y*sin(r),k.x*sin(r)+k.y*cos(r));a=smoothstep(0.,.5,y)*smoothstep(fall,fall-.6,y)*rise;}' +
  'if(ia.w<.5||ia.w>1.5)a*=smoothstep(span+.02,span-.02,abs(ip.x));d=p.z-cam.z;vec2 e=vec2(p.x+o.x-cam.x,p.y+o.y-cam.y)*f;gl_Position=vec4(e+look*d,0.,d);sx=e.x/max(d,.05);' +
  'uv=ia.w>1.5?vec2(q.x*2.,q.y*2.-1.):vec2(mix(iuv.x,iuv.z,q.x+.5),mix(iuv.w,iuv.y,q.y));hgt=ia.w>1.5?-1.:ia.w<.5?q.y*ia.y:9.;shade=ib.y;near=smoothstep(.45,1.15,d)*a;}';
var CROWD_F = '#version 300 es\nprecision highp float;in vec2 uv;in float hgt,near,shade,sx,d;out vec4 c;' +
  'uniform sampler2D tex;uniform vec3 cA,cB,fog;uniform float amb,tint,fogk;' +
  'void main(){if(hgt<-.5){c=vec4(0.,0.,0.,.72*smoothstep(1.,.05,length(uv))*near);return;}vec4 t=texture(tex,uv);if(t.a*near<.004)discard;float l=dot(t.rgb,vec3(.3,.59,.11));vec3 g=mix(cA,cB,smoothstep(-.9,.9,sx));' +
  'vec3 r=mix(t.rgb,l*(g*1.7+.25),tint)*shade*amb;r*=mix(.62,1.,smoothstep(0.,1.1,hgt));r=mix(r,fog*t.a,clamp((d-3.)*fogk,0.,.62));c=vec4(r,t.a)*near;}';
var QUAD_V = '#version 300 es\nprecision highp float;layout(location=0) in vec2 q;' +
  'uniform vec3 cam,pos;uniform vec2 f,look,size,anchor;uniform float roll,yaw,flat_;uniform vec4 box;out vec2 uv,lq;out float sx,d;' +
  'void main(){vec2 k=vec2(q.x+.5,q.y)-anchor;k*=size;k=vec2(k.x*cos(roll)-k.y*sin(roll),k.x*sin(roll)+k.y*cos(roll));vec3 p=pos;' +
  'if(flat_>.5){p.x+=k.x;p.z+=k.y;}else{p.x+=k.x*cos(yaw);p.z+=k.x*sin(yaw);p.y+=k.y;}' +
  'd=p.z-cam.z;vec2 e=vec2(p.x-cam.x,p.y-cam.y)*f;gl_Position=vec4(e+look*d,0.,d);sx=e.x;lq=vec2(q.x+.5,q.y);' +
  'uv=vec2(mix(box.x,box.z,q.x+.5),mix(box.w,box.y,q.y));}';
var QUAD_F = '#version 300 es\nprecision highp float;in vec2 uv,lq;in float sx,d;out vec4 c;uniform sampler2D tex;' +
  'uniform vec3 cA,cB,flatc;uniform vec4 fog;uniform float tint,amb,alpha,add,time;uniform int mode;uniform vec2 edge;' +
  'void main(){vec2 w=uv;' +
  'vec4 t=texture(tex,w);vec3 r=t.rgb;' +
  'if(mode==1){c=vec4(flatc*t.a,t.a)*alpha;return;}' +
  'if(mode==3){float s=fract(time*.09)*2.4-.7;float k=smoothstep(.16,0.,abs(uv.x+uv.y*.35-s));r+=k*t.a*.55;}' +
  'float l=dot(r,vec3(.3,.59,.11));vec3 g=mix(cA,cB,smoothstep(-.9,.9,sx/max(d,.05)));r=mix(r,l*(g*1.7+.25),tint)*amb;r=mix(r,fog.rgb*t.a,fog.a);' +
  'float a=alpha;if(edge.x>0.)a*=smoothstep(0.,edge.x,lq.x)*smoothstep(0.,edge.x,1.-lq.x);if(edge.y>0.)a*=smoothstep(0.,edge.y,1.-lq.y);' +
  'c=vec4(r*a,t.a*a*(1.-add));}';

/* a place: its photograph laid back over the ground and the walls it shows, so when the camera moves, the ground under
   the crowd, the buildings and the gear all move together. Every point keeps its spot in the photograph from the first camera position. */
var ROOM_V = '#version 300 es\nprecision highp float;layout(location=0) in vec3 p;uniform vec3 cam;uniform vec2 f,look;out vec3 w;' +
  'void main(){w=p;float d=p.z-cam.z;gl_Position=vec4((p.xy-cam.xy)*f+look*d,0.,d);}';
var ROOM_F = '#version 300 es\nprecision highp float;in vec3 w;out vec4 c;uniform sampler2D tex;uniform vec3 map;uniform vec2 size;uniform float amb,alpha;' +
  'void main(){vec2 uv=vec2(w.x/w.z/size.x+.5,map.y-(w.y-map.x)/w.z/size.y);c=vec4(texture(tex,uv).rgb*amb,1.)*alpha;}';
function program(vs, fs) {
  var p = gl.createProgram();
  [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) {
    var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, nm); }
  return { p: p, u: u };
}
function upload(src, o) {
  o = o || {};
  var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  var w = o.repeat ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
  return t;
}
function picture(key, info, o) {
  return new Promise(function (ok) {
    var im = new Image(); im.decoding = 'async';
    im.onload = function () {
      var go = function () { if (gl) { try { tex[key] = { t: upload(im, o), a: phone && info.am ? info.am : info.a || im.naturalWidth / im.naturalHeight }; dirty = true; } catch (e) { console.error(e); } } ok(true); };
      (im.decode ? im.decode() : Promise.resolve()).then(go, go);
    };
    im.onerror = function () { ok(false); };
    im.src = phone && info.m ? info.m : info.src;
  });
}

/* ---------- crowd ---------- */
var rows = [], crowdVAO, crowdBuf, quadVAO, confRange = [0, 0], partyRange = [0, 0], placeRange = [0, 0], shade = [[0, 0], [0, 0]], FLOATS = 14;
function buildCrowd() {
  seed = 7; rows = [];
  var pit = false, feet = [], data = [], inner = [], uv = phone ? ART.atlas.uvm : ART.atlas.uv, n = 0;
  function add(piece, x, y, z, phase, kind, a, b, flip) { data.push(x, y, z, uv[piece[0]][0], uv[piece[0]][1], uv[piece[0]][2], uv[piece[0]][3], piece[1], piece[2], phase, kind, a, b, flip); n++; }
  /* a packed row, shoulder to shoulder. from/to are the two edges; nobody has a twin close by, in this row or the one before */
  var before = [];
  function row(z, from, to, loose, low) {
    var a = n, x = from + rnd() * .4, now = [];
    while (x < to) {
      var k, pc, tries = 0;
      do { k = Math.floor(rnd() * ART.people.length); pc = ART.people[k]; }
      while (++tries < 60 && ((pc[2] > 2.75 && (low || Math.abs(x) < 3 || rnd() < .6)) || now.slice(-5).some(function (q) { return q[0] === k; }) || before.some(function (q) { return q[0] === k && Math.abs(q[1] - x) < 1.7; })));
      var s = .92 + rnd() * .16, w = pc[1] * s, b = Math.min(w, .95), px = x + b / 2, pz = z + rnd() * .45;
      feet.push([px, pz, w]); now.push([k, x]); add([pc[0], w, pc[2] * s], px, 0, pz, rnd() * .22 - .11 + (rnd() < .2 ? .5 : 0), 0, .02 + rnd() * .026, .72 + rnd() * .4, rnd() < .5 ? -1 : 1);
      x += b * (.56 + rnd() * .18) * (loose || 1);
    }
    before = now; return { z: z, a: a, n: n - a };
  }
  function add2(list) { list.forEach(function (q) { rows.push(q); }); }
  /* where each pair of shoes meets the ground, drawn under everybody */
  function ground2(k) { var a = n; feet.forEach(function (q) { data.push(q[0], 0, q[1], 0, 0, 0, 0, Math.min(1.5, q[2] * .8), .46, 0, 2, 0, 1, 1); n++; }); feet = []; shade[k] = [a, n - a]; }
  var half = phone ? 6.6 : 13, G = gear(), side = G.stageW / 2 + .25;
  /* one mob from the back row to the lip of the stage, and around both ends of it: no open floor anywhere */
  for (var z = 2.4; z < RIG - EDGE - .7; z += z < 24 ? 1.3 : 1.12) add2([row(z, -half, half, 1, z > 27)]);
  for (z = RIG - EDGE + .1; z < RIG + 6; z += 1.3) { add2([row(z, -half - 3, -side, 1, true)]); add2([row(z + .02, side, half + 3, 1, true)]); }
  ground2(0); var f = n;
  for (var i = 0; i < (phone ? 90 : 190); i++) { var c = ART.conf[i % ART.conf.length]; add(c, (rnd() - .5) * (phone ? 8 : 16), rnd() * 8, 2 + rnd() * 9, rnd(), 1, .55 + rnd() * .5, 1.3, 1); }
  confRange = [f, n - f];
  f = rows.length; before = [];
  var far = V.port ? 13.2 : 13.4;
  for (z = 5.2; z < far - EDGE - .6; z += 1.05) add2([row(z, -half, half, 1, true)]);
  for (z = far - EDGE + .1; z < far + 6; z += 1.3) { add2([row(z, -half - 3, -side, 1, true)]); add2([row(z + .02, side, half + 3, 1, true)]); }
  partyRange = [f, rows.length]; ground2(1);
  /* the crowd at every place we set up: close in front, and packed down both sides of the gear */
  f = rows.length; before = []; var off = G.bass + .55;
  var last = V.port ? 11.4 : PLACE;
  add2([row(5.8, -half, half, .92, true)]);
  /* a gap in the middle behind the first row, so the DJ and his table show */
  for (z = 6.7; z < 7.9; z += .9) { add2([row(z, -half, -1.5, .92, true)]); add2([row(z + .02, 1.5, half, .92, true)]); }
  for (; z < last + 3; z += .95) { add2([row(z, -half, -off, 1, true)]); add2([row(z + .02, off, half, 1, true)]); }
  placeRange = [f, rows.length]; ground2(7);
  /* and where the stage, the tent legs, the speakers, the bass boxes and the DJ stand touch it */
  for (var k = -4; k <= 4; k++) feet.push([k * G.stageW / 8.6, -EDGE, 1.3]); ground2(2);
  [[[G.tent * .485, 0, .5]], [[G.stand, .1, 1.05]], [[G.bass, -.35, 1.15]]].forEach(function (l, i) { l.forEach(function (q) { feet.push([-q[0], q[1], q[2]], q); }); ground2(3 + i); });
  [-.62, 0, .62].forEach(function (x) { feet.push([x, .2, 1.2]); }); ground2(6);
  gl.bindVertexArray(crowdVAO); gl.bindBuffer(gl.ARRAY_BUFFER, crowdBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
}
function crowdDraw(from, count) {
  gl.bindVertexArray(crowdVAO); gl.bindBuffer(gl.ARRAY_BUFFER, crowdBuf);
  var s = FLOATS * 4, o = from * s;
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, s, o); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, s, o + 12);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, s, o + 28); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, s, o + 44);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 18, count);
}

/* ---------- type: set by the browser, given real thickness in the scene ---------- */
function setWord(w) {
  var tall = V.port, lines = tall ? w.tall : w.wide, S = phone ? 150 : 210, c = document.createElement('canvas'), x = c.getContext('2d');
  var font = (w.font === 'Syncopate' ? '700 ' : '') + S + 'px "' + w.font + '"';
  x.font = font; var wide = 0; lines.forEach(function (l) { wide = Math.max(wide, x.measureText(l).width); });
  var lead = S * (w.font === 'Permanent Marker' ? 1.05 : w.font === 'Anton' ? 1.16 : 1.08), pad = S * .32;
  c.width = Math.ceil(wide + pad * 2); c.height = Math.ceil(lead * lines.length + pad * 2);
  x = c.getContext('2d'); x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach(function (l, i) {
    var cy = pad + lead * (i + .5), g = x.createLinearGradient(0, cy - S * .5, 0, cy + S * .5);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.42, '#d5dae2'); g.addColorStop(.5, '#8d95a3'); g.addColorStop(.58, '#eef1f6'); g.addColorStop(1, '#aeb6c4');
    x.fillStyle = g; x.fillText(l, c.width / 2, cy);
  });
  var face = upload(c), b = document.createElement('canvas'), k = .25; b.width = Math.ceil(c.width * k); b.height = Math.ceil(c.height * k);
  var bx = b.getContext('2d'); bx.filter = 'blur(' + Math.round(S * k * .16) + 'px)'; bx.drawImage(c, 0, 0, b.width, b.height);
  if (w.tex) { gl.deleteTexture(w.tex); gl.deleteTexture(w.glow); }
  w.tex = face; w.glow = upload(b); w.asp = c.width / c.height; w.vis = 1 - 1.5 * pad / c.height;
}
function setSign() {
  var c = document.createElement('canvas'), x = c.getContext('2d'), S = 120, t = 'JUSTUS ENTERTAINMENT';
  x.font = S + 'px "Anton"'; try { x.letterSpacing = '10px'; } catch (e) { /* older browsers set it tight */ }
  c.width = Math.ceil(x.measureText(t).width + 60); c.height = 170;
  x = c.getContext('2d'); x.font = S + 'px "Anton"'; try { x.letterSpacing = '10px'; } catch (e) { /* same */ }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#eef1f6'; x.fillText(t, c.width / 2, 90);
  if (tex.sign) gl.deleteTexture(tex.sign.t);
  tex.sign = { t: upload(c), a: c.width / c.height };
}
/* the same name on the gate, ten letters to a door, so the doors part between two letters and never through one */
function setGateSign() {
  var S = 150, half = ['JUSTUS ENT', 'ERTAINMENT'], c = document.createElement('canvas'), x = c.getContext('2d'), f = S + 'px "Anton"', wide = 0;
  x.font = f; half.forEach(function (t) { wide = Math.max(wide, x.measureText(t).width); });
  c.width = Math.ceil(wide + 14) * 2; c.height = 200; x = c.getContext('2d'); x.font = f; x.textBaseline = 'middle'; x.fillStyle = '#eef1f6';
  x.textAlign = 'right'; x.fillText(half[0], c.width / 2 - 4, 106); x.textAlign = 'left'; x.fillText(half[1], c.width / 2 + 4, 106);
  if (tex.gsign) gl.deleteTexture(tex.gsign.t);
  tex.gsign = { t: upload(c), a: c.width / c.height };
}
function setType() { WORDS.forEach(setWord); setSign(); setGateSign(); }

/* ---------- drawing ---------- */
var U = {}, list = [];
function common(pr) {
  var u = pr.u; gl.useProgram(pr.p);
  gl.uniform3fv(u.cam, U.cam); gl.uniform2f(u.f, V.fx, V.fy); gl.uniform2f(u.look, U.lx, U.ly);
  gl.uniform3fv(u.cA, U.cA); gl.uniform3fv(u.cB, U.cB); gl.uniform1f(u.time, U.time);
}
var on = null;
function use(pr) { if (on !== pr) { on = pr; common(pr); } }
/* q: key or texture, x,y,z, w,h, plus options */
function quad(o) {
  var t = o.t || (tex[o.key] && tex[o.key].t); if (!t) return;
  use(P.quad); gl.bindVertexArray(quadVAO); var u = P.quad.u;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.uniform3f(u.pos, o.x, o.y, o.z); gl.uniform2f(u.size, o.w, o.h);
  gl.uniform2f(u.anchor, o.ax === undefined ? .5 : o.ax, o.ay || 0); gl.uniform1f(u.roll, o.roll || 0); gl.uniform1f(u.yaw, o.yaw || 0);
  gl.uniform1f(u.flat_, o.flat ? 1 : 0); var b = o.box; if (b) gl.uniform4f(u.box, b[0], b[1], b[2], b[3]); else gl.uniform4f(u.box, 0, 0, 1, 1);
  gl.uniform1i(u.mode, o.mode || 0); if (o.color) gl.uniform3fv(u.flatc, o.color);
  gl.uniform1f(u.tint, o.tint || 0); gl.uniform1f(u.amb, o.amb === undefined ? 1 : o.amb); gl.uniform1f(u.alpha, o.alpha === undefined ? 1 : o.alpha);
  gl.uniform1f(u.add, o.add ? 1 : 0); gl.uniform4f(u.fog, U.fog[0], U.fog[1], U.fog[2], o.fog || 0);
  gl.uniform2f(u.edge, o.ex || 0, o.ey || 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function put(z, fn) { list.push([z, fn]); }
function flush() { list.sort(function (a, b) { return b[0] - a[0]; }); for (var i = 0; i < list.length; i++) list[i][1](); list.length = 0; }
function crowd(rowList, zoff, rise, amb, k) {
  put(U.cam[2] + 59, function () {
    if (!tex.atlas) return; use(P.crowd); var u = P.crowd.u; gl.bindTexture(gl.TEXTURE_2D, tex.atlas.t);
    gl.uniform1f(u.rise, rise); gl.uniform1f(u.span, U.span); gl.uniform1f(u.zoff, zoff); crowdDraw(shade[k][0], shade[k][1]);
  });
  rowList.forEach(function (r) {
    var z = r.z + zoff, d = z - U.cam[2]; if (d < .3 || d > (U.cam[2] < 0 ? 40 : 34)) return;
    put(z, function () {
      if (!tex.atlas) return; use(P.crowd); var u = P.crowd.u; gl.bindTexture(gl.TEXTURE_2D, tex.atlas.t);
      gl.uniform1f(u.beat, U.beat); gl.uniform1f(u.energy, U.energy); gl.uniform1f(u.rise, rise); gl.uniform1f(u.span, U.span); gl.uniform1f(u.zoff, zoff); gl.uniform1f(u.fall, 8);
      gl.uniform1f(u.amb, amb * (1 + U.pulse * .25)); gl.uniform1f(u.tint, U.day ? .34 : U.party ? .66 : .74); gl.uniform3fv(u.fog, U.fog); gl.uniform1f(u.fogk, U.fogk); crowdDraw(r.a, r.n);
    });
  });
}
function confetti(zoff, amount) {
  if (amount <= 0) return;
  put(zoff + 5, function () {
    if (!tex.atlas) return; use(P.crowd); var u = P.crowd.u; gl.bindTexture(gl.TEXTURE_2D, tex.atlas.t);
    gl.uniform1f(u.beat, U.beat); gl.uniform1f(u.energy, 1); gl.uniform1f(u.span, 99); gl.uniform1f(u.rise, amount); gl.uniform1f(u.zoff, zoff); gl.uniform1f(u.fall, 8);
    gl.uniform1f(u.amb, 1.5); gl.uniform1f(u.tint, .45); gl.uniform3fv(u.fog, U.fog); gl.uniform1f(u.fogk, 0); crowdDraw(confRange[0], confRange[1]);
  });
}
function sky(key, alpha, amb, zoom, far) {
  var t = tex[key]; if (!t || alpha <= 0) return;
  var D = 80, need = 2 * D / V.fx, hz = ART.bg[key] ? ART.bg[key].hz : .5;
  var tall = 2 * D / V.fy * Math.max((1 - U.ly) / 2 / hz, (1 + U.ly) / 2 / (1 - hz)) * 1.03, h = Math.max(tall, need / t.a) * zoom;
  put(U.cam[2] + D + (far || 0), function () { quad({ key: key, x: U.cam[0] * .6, y: U.cam[1], z: U.cam[2] + D, w: h * t.a, h: h, ay: 1 - hz, amb: amb, alpha: alpha }); });
}
var rooms = {}, NX = 72, NY = 56;
function room(key) {
  var g = ART.bg[key], t = tex[key], id = [V.w, V.h, V.port].join(); if (!g.cam || !t) return null; if (rooms[key] && rooms[key].id === id) return rooms[key];
  /* how big the photograph is, in tangents, from the first camera position */
  var hz = g.hz, fy = V.fy0, fx = V.fx0, ly = PLACE_LY, tall = 2 / fy * Math.max((1 - ly) / 2 / hz, (1 + ly) / 2 / (1 - hz)) * 1.05, h = Math.max(tall, 2.1 / fx / t.a), w = h * t.a, crop = phone && g.am ? t.a / g.a : 1, v = [], ix = [];
  function wall(x) { x = .5 + (x - .5) * crop; var b = g.base, i = 1; while (i < b.length - 1 && x > b[i][0]) i++; return lerp(b[i - 1][1], b[i][1], clamp((x - b[i - 1][0]) / (b[i][0] - b[i - 1][0]), 0, 1)); }
  for (var j = 0; j <= NY; j++) for (var i = 0; i <= NX; i++) {
    var x = i / NX, y = j / NY, tx = (x - .5) * w, ty = (hz - y) * h, z = Math.min(70, g.cam / Math.max(1e-4, Math.max(wall(x), y - hz) * h)); v.push(tx * z, g.cam + ty * z, z);
    if (i < NX && j < NY) { var a = j * (NX + 1) + i; ix.push(a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1); }
  }
  var r = rooms[key] || { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer() }; r.id = id; r.n = ix.length; r.size = [w, h];
  gl.bindVertexArray(r.vao); gl.bindBuffer(gl.ARRAY_BUFFER, r.vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null);
  return rooms[key] = r;
}
/* moved: metres the camera has gone forward since the first position */
function place(key, alpha, amb, moved, order) {
  if (alpha <= 0) return; put(U.cam[2] + 80 + order, function () {
    var r = room(key); if (!r) return; var u = P.room.u, g = ART.bg[key]; on = null; gl.useProgram(P.room.p); gl.bindVertexArray(r.vao); gl.bindTexture(gl.TEXTURE_2D, tex[key].t);
    gl.uniform3f(u.cam, U.cam[0], U.cam[1], moved); gl.uniform2f(u.f, V.fx, V.fy); gl.uniform2f(u.look, U.lx, U.ly); gl.uniform3f(u.map, g.cam, g.hz, 0); gl.uniform2f(u.size, r.size[0], r.size[1]);
    gl.uniform1f(u.amb, amb); gl.uniform1f(u.alpha, alpha); gl.drawElements(gl.TRIANGLES, r.n, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(null);
  });
}
function ground(z0, amb) {
  if (!tex.floor) return; var L = 34, W = 44, s = 3, a = Math.floor((U.cam[2] - 1) / (2 * s)) * 2 * s;
  put(U.cam[2] + 60, function () { quad({ key: 'floor', flat: true, x: 0, y: 0, z: a, w: W, h: L + 12, box: [0, (L + 12) / s, W / s, 0], amb: amb, tint: .5, fog: .25, ey: .35 }); });
}
/* the setup: every piece has its own arrival, 0 = not here yet, 1 = in place */
function rig(z, g, lit, unlit, open) {
  var A = ART.cut, G = gear(), amb = lerp(unlit, 1.25, lit), near = function (zz) { return step(.9, 3.4, zz - U.cam[2]); };
  put(U.cam[2] + 59, function () {
    if (!tex.atlas) return; use(P.crowd); var u = P.crowd.u; gl.bindTexture(gl.TEXTURE_2D, tex.atlas.t);
    gl.uniform1f(u.span, 99); gl.uniform1f(u.zoff, z); ['stage', 'tent', 'stand', 'bass', 'dj'].forEach(function (k, i) { var a = step(.5, 1, g[k]) * (k === 'tent' ? open : 1) * (i && g.stage > 0 ? 0 : 1); if (a > 0) { gl.uniform1f(u.rise, a); crowdDraw(shade[2 + i][0], shade[2 + i][1]); } });
  });
  /* the low stage: its front, and its floor drawn exactly as deep as this camera height would show it */
  var up = G.stageH * g.stage, zf = z - EDGE, df = zf - U.cam[2], dz = z - U.cam[2], high = Math.max(.2, U.cam[1] - up), foot = G.tent / A.tent.a * BACKFOOT, db = Math.max(dz + REAR, dz * high / Math.max(.12, high - foot));
  if (g.stage > 0) {
    var sa = step(0, .3, g.stage) * near(zf), deep = Math.max(0, (U.cam[1] - up) * (1 - df / db));
    if (deep > .01) put(z + REAR + 5, function () { quad({ key: 'top', x: 0, y: up, z: zf, w: G.stageW, h: deep, amb: amb * .9, tint: .3 * lit, alpha: sa }); });
    put(zf, function () { quad({ key: 'face', x: 0, y: 0, z: zf, w: G.stageW, h: up, amb: amb, tint: .3 * lit, alpha: sa }); });
  }
  if (g.tent * open > 0) {
    var tw = G.tent, th = tw / A.tent.a, pop = back(g.tent), ty = up + (1 - pop) * 1.6;
    put(z, function () { quad({ key: 'tent', x: 0, y: ty, z: z, w: tw, h: th * lerp(.35, 1, pop), amb: amb, tint: .3 * lit, alpha: step(0, .25, g.tent) * near(z) * open }); });
    if (tex.sign && g.tent > .8) put(z - .02, function () { var sh = th * FIT.valanceH, sw2 = Math.min(tw * .8, sh * tex.sign.a); quad({ key: 'sign', x: 0, y: ty + th * FIT.valanceY, z: z - .02, w: sw2, h: sw2 / tex.sign.a, ay: .5, amb: .75 + .35 * lit, alpha: step(.8, 1, g.tent) * near(z) * open }); });
  }
  if (g.dj > 0) put(z + .2, function () {
    var h = 2.25, hop = Math.abs(Math.sin(Math.PI * U.beat)) * .012 * lit; quad({ key: 'dj', x: 0, y: up + hop, z: z + .2, w: h * A.dj.a, h: h, amb: amb * lerp(1.1, .9, lit), tint: .22 * lit, alpha: step(0, .6, g.dj) * near(z + .2) });
  });
  [['stand', G.stand, G.standH, .1], ['bass', G.bass, G.bassH, -.35]].forEach(function (s) {
    if (!(g[s[0]] > 0) || !A[s[0]]) return; var q = back(g[s[0]]);
    [-1, 1].forEach(function (d) { put(z + s[3], function () { quad({ key: s[0], x: d * (s[1] + (1 - q) * 4), y: up, z: z + s[3], w: s[2] * A[s[0]].a, h: s[2] * (1 + U.kick * .006 * lit), amb: amb * (1 + .3 * lit), tint: .3 * lit, alpha: step(0, .3, g[s[0]]) * near(z + s[3]) }); }); });
  });
}
function haze(z, y, a, s) { if (!tex.haze || a <= 0) return; put(z, function () { quad({ key: 'haze', x: Math.sin(U.time * .07 + z) * 1.6, y: y, z: z, w: s * tex.haze.a, h: s, tint: .9, amb: 1.2, alpha: a, add: true, ex: .12 }); }); }

var cans = []; for (var ci = 0; ci < 5; ci++) cans.push({ n: -1, ph: ci * .43 + (ci % 3) * .9, per: 3.1 + (ci % 4) * .55, x: 0, z: 0 });
function throwCans(z, amt) {
  if (!tex.atlas || amt <= 0) return; var uv = phone ? ART.atlas.uvm : ART.atlas.uv;
  cans.forEach(function (c, i) {
    var t = (U.time + c.ph) / c.per, n = Math.floor(t), f = t - n; if (n !== c.n) { c.n = n; c.x = (rnd() - .5) * (phone ? 4 : 9); c.z = z + (phone ? 5.6 : 6.2) + rnd() * 3.6; c.v = (rnd() - .5) * 3; c.h = 1.3 + rnd() * 1.6; }
    if (f > .62) return; var q = f / .62, y = 1.6 + c.h * 4 * q * (1 - q), pc = ART.cans[i % ART.cans.length], b = uv[pc[0]];
    put(c.z, function () { quad({ t: tex.atlas.t, x: c.x + c.v * q, y: y, z: c.z, w: pc[1], h: pc[2], ay: .5, roll: q * 9 + i, box: b, amb: U.amb * 1.3, tint: .55, alpha: amt * step(0, .08, q) * step(1, .9, q) }); });
  });
}
/* ---------- the gate ---------- */
var GATE = { z: -2.5, h: 5.2, man: 4.5 };
function gateGap() { return Math.max(8.7 * V.fy / 2, (V.port ? 7.9 : 11) * V.fx / 2); }
/* from standing in front of the shut gate to the back row, arriving at the pace the walk goes on with */
function approach(u) {
  var a = GATE.z - gateGap(), t = clamp((u - T.walk) / -T.walk, 0, 1), v = -T.walk * (V.port ? T.zPhone : T.z)[1][1] / 4.5;
  return a - .25 * (1 - step(T.start, T.walk, u)) + (0 - a) * (3 * t * t - 2 * t * t * t) + v * (t * t * t - t * t);
}
/* the scroll picks the picture, a short clock finishes the change: nobody can stop the scroll halfway and see two of him */
var pose = {}, busy = false;
function posed(m, want) {
  var p = pose[m] || (pose[m] = { now: want, was: want, t: -1e9 }), n = performance.now();
  if (want !== p.now) { p.was = p.now; p.now = want; p.t = n; }
  p.k = clamp((n - p.t) / 110, 0, 1); if (p.k < 1) busy = true; return p;
}
/* which of his six pictures this is: 0 on guard, 1 and 2 turning, 3 hands on the door, 4 shoving, 5 door wide open */
function moment(t, o) {
  var k = [[0, 0], [.22, 0], [.3, 1], [.5, 1], [.58, 2], [.78, 2], [.88, 3]], q = [[0, 3], [.06, 3], [.14, 4], [.62, 4], [.72, 5]];
  return o > 0 ? keys(q, o) : keys(k, t);
}
function gate(u) {
  var C = ART.cut; if (!tex.wall || !tex.doorl || !tex.doorr || GATE.z < U.cam[2] - 3) return;
  var s = GATE.h / .655, W = s * 16 / 9, z = GATE.z, hw = GATE.h * C.doorl.a, o = step(T.open[0], T.open[1], u), th = 1.48 * o, amb = 1.5, t = step(T.turn[0], T.turn[1], u), y0 = .1;
  var show1 = function (key, box, x, w, h, y) { quad({ key: key, x: x, y: y, z: z, w: w, h: h, box: box, amb: amb, tint: .16 }); };
  put(z, function () {
    show1('wall', null, 0, W, s * .8, -.06);
    /* more of the same fence for very wide screens */
    if (1 / V.fx * (z - U.cam[2]) > W / 2 - .3) [-1, 1].forEach(function (d) { show1('wall', d < 0 ? [.2, 0, 0, 1] : [1, 0, .8, 1], d * W * .6, W * .2, s * .8, -.06); show1('wall', d < 0 ? [0, 0, .2, 1] : [.8, 0, 1, 1], d * W * .8, W * .2, s * .8, -.06); });
  });
  [-1, 1].forEach(function (d) {
    var key = d < 0 ? 'doorl' : 'doorr', hx = d * (hw + .02), far = z + hw * Math.sin(th);
    put(far + .02, function () {
      var q = { key: key, x: hx, y: y0, z: z + .02, w: hw, h: GATE.h, ax: d < 0 ? 0 : 1, yaw: -d * th, amb: amb * lerp(1, 1.5, o), tint: lerp(.16, .5, o) }; quad(q);
      if (!tex.gsign) return;
      /* the name runs across both doors and parts in the middle */
      var full = hw * 2 * (V.port ? .7 : .92), half = full / 2, k = hw / half; quad({ key: 'gsign', x: hx, y: y0 + GATE.h * .505, z: z + .005, w: half, h: full / tex.gsign.a, ax: d < 0 ? 1 - k : k, ay: .5, yaw: -d * th, box: d < 0 ? [0, 0, .5, 1] : [.5, 0, 1, 1], amb: 1.35, mode: 3 });
    });
    /* he stands guard, turns round, sets his hands on the steel and walks it open. Every moment is its own picture, always
       facing the camera squarely, and from the push on his palms are pinned to one spot on the door: the door moves with him. */
    var m = d < 0 ? 1 : 2, tall = ART.tall, grip = Math.min(hw * .66, .72 / Math.max(.05, Math.cos(th))), hold = hx - d * grip * Math.cos(th), deep = z + grip * Math.sin(th) - .06;
    var rest = V.port ? 2.72 : 3.55, stand = 1.42, shots = ['guard' + m, 'push' + m + 1, 'push' + m + 2, 'push' + m + 3, 'push' + m + 4, 'push' + m + 5], at = posed(m, Math.round(moment(t, o)));
    shots.forEach(function (s, i) {
      /* the next picture comes in on top before the last one leaves, so he never thins out in between */
      var a = i === at.now ? clamp(at.k * 2, 0, 1) : i === at.was ? clamp(2 - at.k * 2, 0, 1) : 0, key = s; if (a <= 0 || !tex[key]) return;
      var h = GATE.man * tall[key] / tall.guard1, w = h * C[key].a, push = i > 3, walk = t * (1 - o), px = push ? hold : d * lerp(rest, stand, t), pz = push ? deep : lerp(z - .75, z - .3, t) + (i === 3 ? grip * Math.sin(th) : 0);
      var close = step(.35, 1.3, pz - U.cam[2]), bob = Math.abs(Math.sin(u * 24)) * .035 * (walk > .02 && walk < .98 || o > .02 && o < .98 ? 1 : 0); if (close <= 0) return;
      put(z + 8 - i * .001, function () { quad({ t: soft(), flat: true, x: push ? px - d * w * .5 : px, y: .01, z: pz - .4, w: w * 1.15, h: 1.1, alpha: .75 * close * a }); });
      put(pz - (i === at.now ? .002 : 0), function () { quad({ key: key, x: px, y: bob, z: pz, w: w, h: h * (1 + Math.sin(U.time * 1.5 + d) * .003), ax: push ? (d < 0 ? 0 : 1) : .5, amb: 1.25, tint: lerp(.1, .3, o), alpha: a * close }); });
    });
  });
  haze(z + 2.3, -.2, .5 * o * step(-.1, -.5, u), 4.4);
}
/* a soft contact shadow, so nobody floats */
function soft() {
  if (tex.soft) return tex.soft.t; var n = 64, c = document.createElement('canvas'), x, d; c.width = c.height = n; x = c.getContext('2d'); d = x.createImageData(n, n);
  for (var i = 0; i < n * n; i++) d.data[i * 4 + 3] = 255 * Math.pow(Math.max(0, 1 - Math.hypot(i % n - 31.5, Math.floor(i / n) - 31.5) / 31.5), 1.3);
  x.putImageData(d, 0, 0); tex.soft = { t: upload(c), a: 1 }; return tex.soft.t;
}
/* a word: glow, then its sides back to front, then the silver face */
function word(w, x, y, z, width, a, yaw) {
  if (a <= .01 || !w.tex || JU.bare) return; var h = width / w.asp, N = phone ? 8 : 12, deep = width * .055, c = rgb(w.c), s = 1 + U.pulse * .018;
  put(z, function () {
    quad({ t: w.glow, x: x, y: y, z: z + deep, w: width * 1.03, h: h * 1.05, ay: .5, yaw: yaw, mode: 1, color: c, alpha: a * (.55 + .35 * U.pulse), add: false });
    for (var i = N; i >= 1; i--) { var k = i / N, m = lerp(.95, .22, k); quad({ t: w.tex, x: x + Math.sin(yaw) * -deep * k, y: y - deep * k * .16, z: z + deep * k * Math.cos(yaw), w: width * s, h: h * s, ay: .5, yaw: yaw, mode: 1, color: [c[0] * m, c[1] * m, c[2] * m], alpha: a }); }
    quad({ t: w.tex, x: x, y: y, z: z, w: width * s, h: h * s, ay: .5, yaw: yaw, mode: 3, alpha: a });
  });
}
function wordWidth(w, d) { return Math.min(2 * d / V.fx * (V.port ? .92 : .8), 2 * d / V.fy * (V.port ? .5 : .46) * w.asp) * w.size * (V.port && w.tall_ ? w.tall_ : 1); }
/* never let the top of a word reach the header, whatever the screen shape */
function wordY(w, d) {
  var ny = V.port && w.nyTall ? w.nyTall : w.ny, half = wordWidth(w, d) / w.asp * .5 * w.vis * V.fy / d;
  return U.cam[1] + (Math.min(ny, 1 - 2 * (V.head + 8) / V.h - half) - U.ly) * d / V.fy;
}
/* the same promise while the camera flies toward a word that stands still: the highest it may sit at distance d */
function under(w, k, d) {
  var half = wordWidth(w, k) / w.asp * .5 * w.vis * V.fy / d;
  return U.cam[1] + (1 - 2 * (V.head + 8) / V.h - half - U.ly) * d / V.fy;
}

/* ---------- one frame ---------- */
var beatClock = 0, lastT = 0, paused = false, dirty = true, lastScroll = -1, onScreen = true, wobble = [0, 0], aim = [0, 0];
function scrollU() { var r = show.getBoundingClientRect(), span = show.offsetHeight - V.h; return lerp(T.start, T.end, clamp(-r.top / Math.max(1, span), 0, 1)); }
function frame(u) {
  var second = u >= T.world2, z = second ? 0 : keys(V.port ? T.zPhone : T.z, u), y = keys(T.y, u), A = light(u, 1), B = light(u, 2);
  var b = U.beat; U.kick = Math.pow(1 - (b - Math.floor(b)), 3); var half = b / 2; U.pulse = Math.pow(Math.max(0, 1 - (half - Math.floor(half)) * 2), 2);
  U.cA = A; U.cB = B; U.fog = [(A[0] + B[0]) * .13, (A[1] + B[1]) * .11, (A[2] + B[2]) * .15];
  /* a little wider wherever there is a crowd, so the higher camera still sees everybody down to their shoes */
  var wide = V.port ? .94 : .87; wide = second ? lerp(1, V.port ? .95 : .9, step(10.5, 11.3, u)) : lerp(wide, 1, step(5, 6.2, u)); V.fy = V.fy0 * wide; V.fx = V.fx0 * wide;
  if (!second && u < 0) z = approach(u);
  U.lx = 0; U.span = 99; on = null; U.energy = 1; U.party = second; U.day = false;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(.012, .012, .02, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  if (!second) {
    var bright = step(0, 36, z);
    U.ly = lerp(V.port ? -.04 : .04, V.port ? 0 : .06, step(3, 6.2, u)); U.cam = [wobble[0] * .22 + Math.sin(U.beat * .39) * .05, y + Math.abs(Math.sin(Math.PI * U.beat * .5)) * .012, z];
    U.amb = lerp(.62, 1.3, bright); U.fogk = lerp(.03, .05, bright);
    sky('night', 1, lerp(.6, 1, bright), 1 + Math.max(0, z) * .0022);
    ground(0, lerp(.25, .8, bright) + .14 * step(.2, -1, u)); if (u < .4) gate(u);
    rig(RIG, { stage: 1, tent: 1, stand: 1, bass: 1, dj: 1 }, 1, 1, 1);
    haze(RIG + 1.6, .8, .6, 5.5); haze(24, -.2, .2 * step(30, 20, z), 4); haze(12, 0, .16 * step(16, 8, z), 3.6);
    crowd(rows.slice(0, partyRange[0]), 0, 1, U.amb, 0);
    if (z < 24) throwCans(z, step(23, 19, z) * step(-.35, -.1, u));
    confetti(z, step(4.6, 6, u) * .9);
    WORDS.forEach(function (w) {
      if (w.z) { var d = w.z - z, k = 5.5; if (d < 3.4 || d > 11) return; word(w, 0, Math.min(wordY(w, k) + (d - k) * .04, under(w, k, d)), w.z, wordWidth(w, k), step(11, 9, d) * step(3.5, 4.5, d) * (w.until ? step(w.until[1], w.until[0], u) : 1), wobble[0] * .16 + (d - 6) * .02); }
      else if (w.id === 'dj') own(w, u);
    });
  } else {
    var moved = (V.port ? 1.7 : 2.2) * step(7.5, 10.5, u), dark = step(T.dark[0], T.dark[1], u), lit = step(T.lights[0], T.lights[1], u), show2 = u > (T.dark[1] + T.lights[0]) / 2,
      /* the camera steps back in the dark to let the crowd in */
      dist = show2 ? (V.port ? lerp(14, 13.2, step(10.5, 11.5, u)) : lerp(14.2, 13.4, step(10.5, 11.5, u))) : (V.port ? 11.4 : PLACE) - moved;
    var lift = step(10.5, 11.3, u); U.ly = lerp(V.port ? -.02 : -.02, V.port ? 0 : .1, lift); U.cam = [wobble[0] * .25, lerp(3.25, 3.8, lift) + wobble[1] * .05, 0]; U.amb = lerp(1, 1.35, lit); U.fogk = .02 * lit;
    var g = {}; ['stage', 'tent', 'stand', 'bass', 'dj'].forEach(function (k) { g[k] = clamp((u - T[k][0]) / (T[k][1] - T[k][0]), 0, 1); });
    var high = 3.25, span = 99;
    for (var i = 0; i < T.places.length; i++) {
      var pl = T.places[i], s = i ? step(pl[1], pl[1] + .14, u) : 1, nx = T.places[i + 1]; if (s <= 0 || (nx && u > nx[1] + .16)) continue;
      if (pl[0] === 'night') sky('night', s, lerp(.35, 1, lit), 1 + (u - pl[1]) * .035, -i * .01);
      else { place(pl[0], s, 1 - dark * .8, moved, -i * .01); var bg = ART.bg[pl[0]]; high = i ? lerp(high, bg.cam, s) : bg.cam; span = i ? lerp(span, bg.span, s) : bg.span; }
    }
    if (dark > 0) ground(0, lerp(.1, .8, lit) * dark);
    /* nobody puts a tent up indoors: it folds away for the barn */
    if (!show2) U.cam[1] = high + wobble[1] * .05;
    var barn = T.places[2][1], park = T.places[3][1];
    rig(dist, g, lit, lerp(.92, .05, dark), 1 - step(barn, barn + .14, u) * step(park + .14, park, u));
    var gs = show2 ? 0 : step(T.guests[0], T.guests[1], u);
    if (gs > 0) {
      var day = [[.5, .55, .85], [1, .66, .4], [1, .68, .36], [.95, .86, .6]], pi = u < T.places[1][1] ? 0 : u < barn ? 1 : u < park ? 2 : 3, t2 = pi ? step(T.places[pi][1], T.places[pi][1] + .14, u) : 1, was = day[Math.max(0, pi - 1)], is = day[pi], tone = is.map(function (v, i) { return lerp(was[i], v, t2); });
      U.day = true; U.span = span; U.cA = tone; U.cB = tone; crowd(rows.slice(placeRange[0], placeRange[1]), (gs - 1) * 12.5 - moved, 1, lerp(.86, .05, dark), 7);
    }
    var cr = step(T.crowd[0], T.crowd[1], u);
    if (cr > 0) { crowd(rows.slice(partyRange[0], partyRange[1]), 0, cr, lerp(.06, 1.25, lit), 1); confetti(0, lit); haze(dist + 1.6, .9, .75 * lit, 6); }
    WORDS.forEach(function (w) { if (w.on && w.id !== 'dj') own(w, u); });
    /* out of the dark and into the first place */
    sky('night', 1 - step(T.world2, T.world2 + .24, u), 0, 1, -79);
  }
  if (!second) sky('night', step(7.2, 7.48, u), 0, 1, -79);
  flush();
  gl.bindVertexArray(null);
}
/* words that hold in front of the camera instead of standing in the crowd */
function own(w, u) {
  var o = w.on; if (u < o[0] || u > o[3]) return; var a = step(o[0], o[1], u) * step(o[3], o[2], u), k = 5.2, grow = lerp(.72, 1, step(o[0], o[1], u)) * (1 + .05 * (u - o[1]));
  word(w, 0, wordY(w, k), U.cam[2] + k, wordWidth(w, k) * Math.min(grow, 1.06), a, wobble[0] * .16 + Math.sin(U.time * .5) * .035);
}

/* ---------- words and captions in the page itself ---------- */
var shown = -1;
function captions(u) {
  var live = -1, a = 0;
  beats.forEach(function (b, i) { var s = +b.dataset.from, e = +b.dataset.to; if (u >= s && u < e) { live = i; a = (i ? step(s, s + .16, u) : 1) * (e > 90 ? 1 : step(e, e - .16, u)); } });
  if (live !== shown) { capEls.forEach(function (c, i) { if (c) c.style.visibility = i === live ? 'visible' : 'hidden'; }); shown = live; }
  if (live >= 0 && capEls[live]) {
    capEls[live].style.opacity = a.toFixed(3);
    if (beats[live].id === 'b-setup') { var now = 'field'; T.places.forEach(function (p) { if (u >= p[1] + .06 && PLACE_CAPS[p[0]]) now = p[0]; }); if (capEls[live].textContent !== PLACE_CAPS[now]) capEls[live].textContent = PLACE_CAPS[now]; }
  }
  var n = Math.round((u - T.start) / (T.end - T.start) * 7); meter.forEach(function (m, i) { m.classList.toggle('on', i < n || i === 0); });
}

/* ---------- running ---------- */
var raf = 0, slow = 0, count = 0, mode = 'still';
function tick(now) {
  raf = 0; if (mode !== 'gl') return;
  var dt = Math.min(.05, (now - lastT) / 1000 || 0), gap = now - lastT; lastT = now;
  var y = window.scrollY, moved = y !== lastScroll; lastScroll = y;
  if (!paused) { beatClock += dt; wobble[0] += (aim[0] - wobble[0]) * Math.min(1, dt * 5); wobble[1] += (aim[1] - wobble[1]) * Math.min(1, dt * 5); }
  if (onScreen && ready && (moved || dirty || !paused) && !(window.visualViewport && visualViewport.scale > 1.01)) {
    var u = scrollU(); U.time = beatClock; U.beat = beatClock * 2.1; busy = false; frame(u); if (moved || dirty) captions(u); dirty = busy;
    /* a slow phone gets a slightly softer picture, never a stuttering one */
    if (gap < 200) { slow = slow * .92 + gap * .08; if (++count > 50 && slow > 23 && quality > .55) { quality *= .82; count = 0; slow = 16; size(true); } }
  }
  raf = requestAnimationFrame(tick);
}
function wake() { if (!raf && mode === 'gl' && !document.hidden) { lastT = performance.now(); raf = requestAnimationFrame(tick); } }
function size(keep) {
  var w = stage.clientWidth, h = stage.clientHeight, port = w / h < .82, turned = port !== V.port;
  V.w = w; V.h = h; V.port = port; V.head = headEl ? headEl.offsetHeight : 64; var deg = port ? 62 : w / h < 1.3 ? 56 : 50; V.fy = 1 / Math.tan(deg * Math.PI / 360); V.fx = V.fy * h / w; V.fy0 = V.fy; V.fx0 = V.fx;
  var dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.75 : 1.8, 2600 / w) * quality; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  dirty = true; if (!keep && turned && ready) setType();
}
function begin() {
  phone = Math.min(screen.width, screen.height) < 700 || window.innerWidth < 700;
  gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) { gl = null; return false; }
  try { P.crowd = program(CROWD_V, CROWD_F); P.quad = program(QUAD_V, QUAD_F); P.room = program(ROOM_V, ROOM_F); } catch (e) { console.error(e); gl = null; return false; }
  var qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, 0, .5, 0, -.5, 1, .5, 1]), gl.STATIC_DRAW);
  quadVAO = gl.createVertexArray(); gl.bindVertexArray(quadVAO); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  var bend = []; for (var bi = 0; bi < 9; bi++) bend.push(-.5, bi / 8, .5, bi / 8);
  var bb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(bend), gl.STATIC_DRAW);
  crowdVAO = gl.createVertexArray(); gl.bindVertexArray(crowdVAO); gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  crowdBuf = gl.createBuffer(); [1, 2, 3, 4].forEach(function (i) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); });
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); gl = null; ready = false; broken = true; choose(); });
  size(); buildCrowd();
  var fonts = document.fonts && document.fonts.load ? Promise.all(WORDS.map(function (w) { return document.fonts.load((w.font === 'Syncopate' ? '700 ' : '') + '80px "' + w.font + '"', 'We'); })) : Promise.resolve();
  var C = ART.cut, G = ART.bg;
  /* first what the opening needs, then the stage, then the places */
  Promise.all([fonts, picture('atlas', ART.atlas), picture('night', G.night)].concat(['wall', 'doorl', 'doorr', 'guard1', 'guard2'].concat([1, 2, 3, 4, 5].map(function (i) { return 'push1' + i; }), [1, 2, 3, 4, 5].map(function (i) { return 'push2' + i; })).map(function (k) { return picture(k, C[k]); }))).then(function (r) {
    if (!gl) return; if (!r[1]) { broken = true; choose(); return; }
    setType(); soft(); ready = true; dirty = true; root.classList.add('live');
    return Promise.all(['top', 'face', 'tent', 'dj', 'stand', 'bass', 'haze'].map(function (k) { return picture(k, C[k]); }).concat(picture('floor', C.floor, { repeat: true })));
  }).then(function () { if (!gl) return; return Promise.all(['field', 'street', 'barn', 'park'].map(function (k) { return picture(k, G[k]); })); }).then(function () { if (gl) root.classList.add('loaded'); });
  return true;
}
var broken = false, begun = false;
function choose() {
  var still = reduceQ.matches || sideQ.matches || broken || !ART || !ART.people || !ART.people.length;
  if (!still && !begun) { root.classList.add('gl'); begun = begin(); if (!begun) { broken = true; still = true; } }
  mode = still ? 'still' : 'gl'; root.classList.toggle('gl', !still);
  if (!still) { size(); wake(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  if (still) capEls.forEach(function (c) { if (c) { c.style.visibility = ''; c.style.opacity = ''; } }); else shown = -2;
}
[reduceQ, sideQ].forEach(function (q) { q.addEventListener ? q.addEventListener('change', choose) : q.addListener(choose); });
var lastW = 0, lastH = 0;
addEventListener('resize', function () {
  var w = window.innerWidth, h = window.innerHeight; if (mode !== 'gl') { choose(); return; }
  if (w === lastW && Math.abs(h - lastH) < 160) { dirty = true; if (stage.clientHeight !== V.h) size(); return; } lastW = w; lastH = h; size();
});
document.addEventListener('visibilitychange', wake);
if (window.IntersectionObserver) new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; dirty = true; }, { rootMargin: '10% 0px' }).observe(show);
if (matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', function (e) { aim[0] = (e.clientX / window.innerWidth - .5) * 2; aim[1] = (e.clientY / window.innerHeight - .5) * 2; }, { passive: true });
if (pauseBtn) pauseBtn.addEventListener('click', function () { paused = !paused; pauseBtn.setAttribute('aria-pressed', paused); pauseBtn.querySelector('span').textContent = paused ? 'Play motion' : 'Pause motion'; root.classList.toggle('paused', paused); dirty = true; });
window.JU = { T: T, FIT: FIT, state: function () { return { mode: mode, u: scrollU(), quality: quality, ms: Math.round(slow * 10) / 10, tex: Object.keys(tex).length, px: [cv.width, cv.height] }; }, beat: function () { return U.beat || 0; }, isPaused: function () { return paused; },
  /* QA: hold the clock at a fixed moment so two captures match */
  hold: function (t) { beatClock = t; paused = true; dirty = true; } };
choose(); lastW = window.innerWidth; lastH = window.innerHeight;
})();
