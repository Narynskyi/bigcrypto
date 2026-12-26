var e=(function(){var e=Math.min(screen.width,screen.height)<800||navigator.deviceMemory&&navigator.deviceMemory<=4?512:1024,t=e/1024,n=null,r=null,i=null,a=null,o={},s={},c=!1,l=null,u=[],d={},f=!1,p=function(){};function m(){s={},u=[],d={},i=null,a=n.getExtension(`KHR_parallel_shader_compile`);var e=n.createProgram(),t=0,r=[[n.VERTEX_SHADER,`attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`],[n.FRAGMENT_SHADER,`precision highp float;
uniform vec3 uCoin;
uniform mat3 uM;
uniform vec3 uTintA, uTintB;
uniform vec2 uFx;
uniform sampler2D uA, uB;
const float D = 5.5, HT = .085, PI = 3.14159265, BUMP = 1.25;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cr(vec2 a, vec2 b) { return a.x * b.y - a.y * b.x; }
float pseg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-7), 0., 1.)); }
float sseg(vec2 p, vec2 q, vec2 a, vec2 b) {
  vec2 r = q - p, s = b - a; float den = cr(r, s);
  if (abs(den) > 1e-6) { float t = cr(a - p, s) / den, u = cr(a - p, r) / den; if (t > 0. && t < 1. && u > 0. && u < 1.) return 0.; }
  return min(min(pseg(p, a, b), pseg(q, a, b)), min(pseg(a, p, q), pseg(b, p, q)));
}
float tube(vec2 h0, vec2 h1, vec2 a, vec2 b, float w, float blur) { float d = sseg(h0, h1, a, b), ww = w + blur; return exp(-d * d / (ww * ww)) * (w / ww); }
float studio(vec3 R, vec3 W, float blur) {
  float L = mix(.06, .82, smoothstep(-.34 - blur, .92 + blur, R.y));
  float hz = (R.y - .06) / (.06 + blur * .6); L -= .12 * exp(-hz * hz);
  float f = smoothstep(.02, .3, R.z);
  if (f > 0.) {
    vec3 Ra = R - W, Rb = R + W;
    vec2 h0 = Ra.xy / max(Ra.z, .08), h1 = Rb.xy / max(Rb.z, .08);
    float sp = 1. / (1. + length(h1 - h0) * 1.6);
    float t = tube(h0, h1, vec2(-1.7, 1.2), vec2(1.3, .78), .05, blur) * 3.2;
    t += tube(h0, h1, vec2(.75, -1.5), vec2(1.3, 1.05), .07, blur) * 2.6;
    t += tube(h0, h1, vec2(-1.35, -1.1), vec2(-.7, .75), .07, blur) * 2.2;
    L += t * f * sp;
  }
  return max(L, 0.);
}
vec3 metal(float L, vec3 tint) {
  vec3 deep = tint * tint * tint * tint * .3;
  vec3 c = mix(deep, tint, smoothstep(.04, .8, L));
  return mix(c, vec3(1.), smoothstep(.6, 1.5, L) * .94);
}
bool hit(vec3 o, vec3 d) {
  float tc = ((d.z < 0. ? HT : -HT) - o.z) / d.z; vec2 pc = o.xy + d.xy * tc;
  if (tc > 0. && dot(pc, pc) < 1.) return true;
  float A = dot(d.xy, d.xy), B = dot(o.xy, d.xy), C = dot(o.xy, o.xy) - 1., Dq = B * B - A * C;
  if (Dq > 0. && A > 1e-7) { float ts = (-B - sqrt(Dq)) / A; if (ts > 0. && abs(o.z + d.z * ts) < HT) return true; }
  return false;
}
vec3 shade(vec3 rd, vec3 o, vec3 d, vec4 txA, vec4 txB) {
  vec3 n, tint; float blur = .05, an = 0., ao = 0., top = 0., field = 0.; vec2 rh = vec2(1., 0.);
  float zc = d.z < 0. ? HT : -HT, tc = (zc - o.z) / d.z; vec3 p = o + d * tc; float r = length(p.xy);
  if (tc > 0. && r < 1.) {
    float s = zc > 0. ? 1. : -1.; rh = p.xy / max(r, 1e-4);
    vec4 tx = s > 0. ? txA : txB; tint = s > 0. ? uTintA : uTintB;
    float inr = step(r, .89);
    vec2 g = (tx.rg * 2. - 1.) * inr; g.x *= s; float dev = tx.b * inr;
    vec2 nxy = p.xy * .2 + vec2(-g.x, g.y) * BUMP;
    float rin = clamp((r - .895) / .03, 0., 1.);
    nxy -= rh * 4. * rin * (1. - rin) * 1.1;
    nxy += rh * smoothstep(.955, 1., r) * 1.9;
    float xr = (r - .655) / .007; nxy += rh * 2. * xr * exp(-xr * xr) * .8;
    float cell = atan(p.y, p.x) / (2. * PI) * 96., fa = fract(cell) - .5;
    vec2 bl = vec2(fa * (2. * PI / 96.) * .874, r - .874) / .0135; float bd = dot(bl, bl), bead = 0.;
    if (bd < 1.) { bead = 1.; nxy += (rh * bl.y + vec2(-rh.y, rh.x) * bl.x) / sqrt(max(1. - bd, .06)); }
    nxy += vec2(-rh.y, rh.x) * sin(atan(p.y, p.x) * 120.) * .05 * smoothstep(.1, .3, r) * step(r, .648) * (1. - smoothstep(.02, .2, dev)) * smoothstep(110., 260., uCoin.z);
    n = normalize(vec3(nxy, 1.)); n.z *= s;
    top = smoothstep(.5, .85, dev);
    blur = mix(.03, .42, top);
    an = (1. - smoothstep(.03, .25, dev)) * (1. - bead) * (r < .9 ? .17 : .1);
    field = (1. - smoothstep(.03, .25, dev)) * (1. - bead) * inr;
    ao = tx.a * (1. - smoothstep(.1, .6, dev)) * step(r, .89);
  } else {
    float A = dot(d.xy, d.xy), B = dot(o.xy, d.xy), C = dot(o.xy, o.xy) - 1.;
    float ts = (-B - sqrt(max(B * B - A * C, 0.))) / A; p = o + d * ts;
    n = vec3(p.xy, 0.) + vec3(-p.y, p.x, 0.) * sin(atan(p.y, p.x) * 150.) * .5 * smoothstep(50., 110., uCoin.z);
    n.z = sign(p.z) * smoothstep(HT * .45, HT, abs(p.z)) * 1.3;
    n = normalize(n); blur = .08; tint = mix(uTintB, uTintA, smoothstep(-.4, .4, -d.z));
  }
  vec3 N = normalize(uM * n), R = reflect(rd, N), Uw = uM * vec3(rh, 0.);
  vec3 W = -2. * (dot(Uw, rd) * N + dot(N, rd) * Uw) * an;
  float L = studio(R, W, blur) * uFx.x;
  L = mix(L, L * .55 + .5, top);
  L *= (1. - .5 * ao) * (1. - .28 * field);
  L += pow(1. - clamp(dot(N, -rd), 0., 1.), 3.) * .35;
  return metal(L, tint);
}
void main() {
  vec2 fc = gl_FragCoord.xy, q = (fc - uCoin.xy) / uCoin.z;
  float cov = 0., got = 0.; vec2 so = vec2(0.); vec3 o = vec3(0., 0., D) * uM;
  for (int i = 0; i < 4; i++) {
    vec2 off = vec2(mod(float(i), 2.), floor(float(i) * .5)) * .5 - .25;
    if (hit(o, normalize(vec3((q + off / uCoin.z) / D, -1.)) * uM)) { cov += .25; if (got < .5) { so = off; got = 1.; } }
  }
  if (cov <= 0.) { gl_FragColor = vec4(0.); return; }
  vec3 rd = normalize(vec3((q + so / uCoin.z) / D, -1.)), d = rd * uM;
  float zc = d.z < 0. ? HT : -HT; vec3 pf = o + d * ((zc - o.z) / d.z);
  vec4 txA = texture2D(uA, vec2(.5 + pf.x * .5, .5 - pf.y * .5)), txB = texture2D(uB, vec2(.5 - pf.x * .5, .5 - pf.y * .5));
  cov *= uFx.y;
  vec3 c = shade(rd, o, d, txA, txB) + (hash(fc) - .5) / 255.;
  gl_FragColor = vec4(c * cov, cov);
}`]].map(function(t){var r=n.createShader(t[0]);return n.shaderSource(r,t[1]),n.compileShader(r),n.attachShader(e,r),r});return n.bindAttribLocation(e,0,`a`),n.linkProgram(e),(function s(){c||n.isContextLost()||((a?!n.getProgramParameter(e,a.COMPLETION_STATUS_KHR):!t)?t++<400&&setTimeout(s,a?40:1200):function(e,t){if(!n.getProgramParameter(e,n.LINK_STATUS))console.error(`coin: `+t.map(function(e){return n.getShaderInfoLog(e)}).join(` `)+n.getProgramInfoLog(e));else{i=e,o={};for(var r=n.getProgramParameter(e,n.ACTIVE_UNIFORMS),a=0;a<r;a++){var s=n.getActiveUniform(e,a);o[s.name]=n.getUniformLocation(e,s.name)}n.bindBuffer(n.ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),n.STATIC_DRAW),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,2,n.FLOAT,!1,0,0),n.useProgram(i),n.uniform1i(o.uA,0),n.uniform1i(o.uB,1),n.disable(n.BLEND),n.disable(n.DEPTH_TEST),n.clearColor(0,0,0,0),l=n.getExtension(`EXT_texture_filter_anisotropic`),p()}}(e,r))})(),!0}function h(e,t,n){e.font=`800 `+t+` `+n+`px FlexD, Arial, sans-serif`,e.textAlign=`center`,e.textBaseline=`middle`}function g(e,t){var n,r=0,i=[],a;for(h(e,`expanded`,100),n=0;n<t.length;n++)r+=e.measureText(t.charAt(n)).width;for(a=Math.min(88,180*Math.PI*392/r),h(e,`expanded`,a),n=r=0;n<t.length;n++)i[n]=e.measureText(t.charAt(n)).width,r+=i[n];e.fillStyle=`#fff`;var o=0;for(n=0;n<t.length;n++)e.save(),e.rotate((o+i[n]/2)/r*2*Math.PI),e.fillText(t.charAt(n),0,-392),e.restore(),o+=i[n]}function _(e,t,n){e.fillStyle=function(e){return e=Math.round(e*255),`rgb(`+e+`,`+e+`,`+e+`)`}(n),e.beginPath(),t.forEach(function(t,n){n?e.lineTo(t[0],t[1]):e.moveTo(t[0],t[1])}),e.closePath(),e.fill()}var v={usdt:function(e){g(e,`БИГ КРИПТО • TETHER USD • БИГ КРИПТО • TETHER USD • `),e.fillStyle=`#fff`,e.fillRect(-196,-206,392,88),e.fillRect(-52,-206,104,436),e.strokeStyle=`#fff`,e.lineWidth=30,e.beginPath(),e.ellipse(0,-34,238,60,0,0,7),e.stroke()},btc:function(e){g(e,`БИГ КРИПТО • BITCOIN • БИГ КРИПТО • BITCOIN • `),e.rotate(.23),e.fillStyle=`#fff`,h(e,`normal`,440),e.fillText(`B`,8,16),[-64,14].forEach(function(t){e.fillRect(t,-212,40,66),e.fillRect(t,146,40,66)})},eth:function(e){g(e,`БИГ КРИПТО • ETHEREUM • БИГ КРИПТО • ETHEREUM • `),_(e,[[0,-238],[146,6],[0,-56]],.72),_(e,[[0,-238],[-146,6],[0,-56]],1),_(e,[[0,-56],[146,6],[0,90]],.56),_(e,[[0,-56],[-146,6],[0,90]],.86),_(e,[[0,238],[146,46],[0,130]],.72),_(e,[[0,238],[-146,46],[0,130]],1)},som:function(e){g(e,`БИГ КРИПТО • КЫРГЫЗСКИЙ СОМ • БИГ КРИПТО • КЫРГЫЗСКИЙ СОМ • `),e.fillStyle=`#fff`,h(e,`normal`,400),e.fillText(`С`,0,-20),e.fillRect(-150,168,300,46)},seal:function(e){g(e,`БИГ КРИПТО • ЛИЦЕНЗИЯ • БИГ КРИПТО • ЛИЦЕНЗИЯ • `),e.fillStyle=`#fff`,h(e,`normal`,120),e.fillText(`№`,0,-150),h(e,`normal`,250),e.fillText(`222`,0,40)},any:function(e){g(e,`БИГ КРИПТО • ОБМЕН • БИГ КРИПТО • ОБМЕН • `),e.strokeStyle=`#fff`,e.lineWidth=46,e.lineCap=`round`,e.lineJoin=`round`,e.beginPath(),e.moveTo(-170,-70),e.lineTo(170,-70),e.lineTo(90,-150),e.moveTo(170,70),e.lineTo(-170,70),e.lineTo(-90,150),e.stroke()}};function*y(e,t,n,r){for(var i=new Float32Array(e),a=new Float32Array(t*t),o,s,c,l,u=2*n+1,d=t-1;r--;){for(s=0;s<t;s++){for(c=s*t,l=0,o=-n;o<=n;o++)l+=i[c+(o<0?0:o>d?d:o)];for(o=0;o<t;o++)a[c+o]=l/u,l+=i[c+(o+n+1>d?d:o+n+1)]-i[c+(o-n<0?0:o-n)];s&127||(yield)}for(o=0;o<t;o++){for(l=0,s=-n;s<=n;s++)l+=a[(s<0?0:s>d?d:s)*t+o];for(s=0;s<t;s++)i[s*t+o]=l/u,l+=a[(s+n+1>d?d:s+n+1)*t+o]-a[(s-n<0?0:s-n)*t+o];o&127||(yield)}}return i}function*b(n,r){var i=document.createElement(`canvas`);i.width=i.height=e;var a=i.getContext(`2d`,{willReadFrequently:!0});a.fillStyle=`#000`,a.fillRect(0,0,e,e),a.translate(e/2,e/2),a.scale(t,t),(v[n]||v.any)(a,r),yield;for(var o=a.getImageData(0,0,e,e).data,s=new Float32Array(e*e),c=0,l,u;c<e*e;c++)s[c]=o[c*4]/255;yield;var d=yield*y(s,e,Math.max(2,Math.round(3*t)),2),f=e/4,p=new Float32Array(f*f);for(u=0;u<f;u++)for(l=0;l<f;l++){for(var m=0,h=0;h<4;h++)for(var g=0;g<4;g++)m+=s[(u*4+h)*e+l*4+g];p[u*f+l]=m/16}yield;var _=yield*y(p,f,Math.max(3,Math.round(6*t)),3),b=new Uint8Array(e*e*4),x=635/t;for(u=0;u<e;u++){for(l=0;l<e;l++){c=u*e+l;var S=(d[u*e+(l<e-1?l+1:l)]-d[u*e+(l>0?l-1:l)])*.5,C=(d[(u<e-1?u+1:u)*e+l]-d[(u>0?u-1:u)*e+l])*.5,w=Math.min(f-1.001,Math.max(0,(l-1.5)/4)),T=Math.min(f-1.001,Math.max(0,(u-1.5)/4)),E=w|0,D=T|0,O=w-E,k=T-D,A=(_[D*f+E]*(1-O)+_[D*f+E+1]*O)*(1-k)+(_[(D+1)*f+E]*(1-O)+_[(D+1)*f+E+1]*O)*k;b[c*4]=Math.max(0,Math.min(255,128+S*x)),b[c*4+1]=Math.max(0,Math.min(255,128+C*x)),b[c*4+2]=d[c]*255,b[c*4+3]=Math.min(1,A*2.2)*255}u&63||(yield)}return b}function x(t,r){if(n&&!c){var i=n.createTexture();n.bindTexture(n.TEXTURE_2D,i),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!1),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,e,e,0,n.RGBA,n.UNSIGNED_BYTE,r),n.generateMipmap(n.TEXTURE_2D),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR_MIPMAP_LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),l&&n.texParameterf(n.TEXTURE_2D,l.TEXTURE_MAX_ANISOTROPY_EXT,4),s[t]=i}}function S(){f=!1;for(var e=performance.now(),t;(t=u[0])&&performance.now()-e<6;){var n;try{n=t.gen.next()}catch(e){console.error(`coin bake: `+e),u.shift(),delete d[t.key];continue}n.done&&(u.shift(),delete d[t.key],x(t.key,n.value),p())}u.length&&!f&&(f=!0,setTimeout(S,0))}function C(e,t){var r=e+(t?`:`+t:``);return s[r]?s[r]:(!d[r]&&n&&!c&&(d[r]=1,u.push({key:r,gen:b(e,t)}),f||(f=!0,setTimeout(S,0))),null)}function w(e,t){for(var n=[],r,i=0,a;i<3;i++)for(r=0;r<3;r++)for(n[i*3+r]=0,a=0;a<3;a++)n[i*3+r]+=e[a*3+r]*t[i*3+a];return n}function T(e){var t=Math.cos(e),n=Math.sin(e);return[t,0,-n,0,1,0,n,0,t]}return{init:function(e,t){r=e,t&&(p=t);try{n=r.getContext(`webgl`,{alpha:!0,premultipliedAlpha:!0,antialias:!1,powerPreference:`low-power`})}catch{n=null}return n?(r.addEventListener(`webglcontextlost`,function(e){e.preventDefault(),c=!0,u=[],d={},p()}),r.addEventListener(`webglcontextrestored`,function(){c=!1,m(),p()}),m()):!1},draw:function(e){if(!n||c||!i)return!1;var t=C(e.a,e.aArg),a=C(e.b,e.bArg);if(!t||!a)return!1;var s=r.width,l=r.height;return n.viewport(0,0,s,l),n.clear(n.COLOR_BUFFER_BIT),n.useProgram(i),n.uniform3f(o.uCoin,e.x,l-e.y,e.r),n.uniformMatrix3fv(o.uM,!1,new Float32Array(function(e){return w(function(e){var t=Math.cos(e),n=Math.sin(e);return[1,0,0,0,t,n,0,-n,t]}(e.pitch||0),w(T(e.tilt||0),w(function(e){var t=Math.cos(e),n=Math.sin(e);return[t,n,0,-n,t,0,0,0,1]}(e.roll||0),T(e.yaw||0))))}(e))),n.uniform3fv(o.uTintA,e.tintA||[1,1,1]),n.uniform3fv(o.uTintB,e.tintB||[1,1,1]),n.uniform2f(o.uFx,e.gain==null?1:e.gain,e.alpha==null?1:e.alpha),n.activeTexture(n.TEXTURE0),n.bindTexture(n.TEXTURE_2D,t),n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,a),n.drawArrays(n.TRIANGLES,0,3),!0},clear:function(){n&&!c&&(n.viewport(0,0,r.width,r.height),n.clear(n.COLOR_BUFFER_BIT))},face:C,ok:function(){return!!n&&!c&&!!i},busy:function(){return u.length>0}}})();export{e as Coin};