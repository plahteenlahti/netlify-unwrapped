const common = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  float a=h21(i), b=h21(i+vec2(1.,0.)), c=h21(i+vec2(0.,1.)), d=h21(i+vec2(1.,1.));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
`;

export const bgVertex = /* glsl */ `
varying vec2 vW;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const bgFragment = /* glsl */ `
precision highp float;
varying vec2 vW;
uniform float uTime, uAspect, uHorizon, uAurora, uBase, uPx, uReduce, uStars;
uniform sampler2D uData;
uniform vec3 uPole;
${common}
float fell(float x){ return 1.-2.*abs(fract(x*.89+.18)-.5); }
float farR(float x){ return uHorizon+.12+.23*fell(x)+.027*sin(13.*x)+.015*sin(31.*x); }
float midR(float x){ return uHorizon+0.07+0.05*sin(1.4*x+2.2)+0.022*sin(3.7*x+0.9); }
float nearR(float x){ return uHorizon-0.08+0.035*sin(1.1*x+0.5)+0.015*sin(4.1*x+2.0); }

vec3 aurora(vec2 p, float t){
  float u = clamp((p.x/uAspect)*0.5+0.5, 0., 1.);
  float d = texture2D(uData, vec2(u, .5)).r;
  vec3 acc = vec3(0.);
  for(int i=0;i<3;i++){
    float fi = float(i);
    float base = uBase + fi*0.085 + 0.17*sin(p.x*1.6+fi*1.4+t*0.065)
               + 0.085*sin(p.x*3.1+fi*1.5+t*0.10)
               + 0.06*(fbm(vec2(p.x*0.45+fi*4.0, t*0.025+fi))-0.5);
    float dy = p.y - base;
    float hgt = mix(0.14, 0.78, d)*(1.0-0.18*fi);
    float ray = fbm(vec2(p.x*16.0+fi*7.0+t*0.07, dy*0.5-t*0.02));
    ray = 0.12 + 2.4*pow(ray, 2.3);
    float up = exp(-max(dy,0.)/hgt*2.2);
    float down = exp(min(dy,0.)*75.);
    float edge = exp(-abs(dy)*110.)*0.55;
    float a = (up*down*ray + edge*ray)*mix(0.22,1.0,d)*(1.15-0.3*fi);
    float hh = max(dy,0.)/hgt;
    vec3 c = mix(vec3(0.35,0.95,0.69), vec3(0.18,0.83,0.79), smoothstep(0.05,0.5,hh));
    c = mix(c, vec3(0.78,0.48,1.0), smoothstep(0.4,1.15,hh));
    c = mix(c, vec3(1.,0.61,0.31), 0.38*smoothstep(0.55, 1., sin(p.x*1.3+fi*2.1))*exp(-abs(dy)*12.));
    acc += c*a;
  }
  return acc*uAurora;
}

void main(){
  vec2 p = vW;
  float t = uTime;
  float sky = clamp((p.y-uHorizon)/(1.0-uHorizon), 0., 1.);
  vec3 col = mix(vec3(0.102,0.169,0.373), vec3(0.027,0.043,0.141), pow(sky, 0.55));

  vec2 g = gl_FragCoord.xy/4.5; vec2 id = floor(g); float hs = h21(id);
  if(hs > 0.968){
    vec2 o = vec2(h21(id+3.1), h21(id+9.7))-0.5;
    float d = length(fract(g)-0.5-o*0.6);
    float b = (hs-0.968)/0.032;
    float tw = mix(1.0, 0.6+0.4*sin(t*(0.7+b*2.3)+hs*60.), 1.0-uReduce);
    col += vec3(0.82,0.88,1.0)*smoothstep(0.3,0.0,d)*b*b*tw*smoothstep(0.05,0.35,sky)*uStars;
  }
  float pd = length(p-uPole.xy);
  col += vec3(0.92,0.96,1.0)*(exp(-pd*pd*9000.)*1.1 + exp(-pd*38.)*0.12)*uPole.z;

  float e = uPx*1.5;
  float fy = farR(p.x), my = midR(p.x), ny = nearR(p.x);
  if (p.y > my - 0.02) col += aurora(p, t);

  float du = texture2D(uData, vec2(clamp((p.x/uAspect)*0.5+0.5, 0., 1.), .5)).r;
  vec3 glow = vec3(0.3,0.9,0.66)*uAurora*(0.12+0.5*du);
  float gl = dot(glow, vec3(0.33));

  vec3 farC = mix(vec3(0.115,0.17,0.36), vec3(0.16,0.22,0.43), smoothstep(fy-0.05, fy, p.y)) + glow*0.1;
  farC += vec3(0.6,0.7,0.85)*0.12*smoothstep(0.012, 0.0, fy-p.y)*smoothstep(-e, e, fy-p.y);
  float face = smoothstep(-.3,.5, sin(p.x*5.59+1.13) + .25*sin(p.x*31.));
  float cap = .014 + .060*face + .024*abs(sin(p.x*20.));
  farC = mix(farC, vec3(.43,.48,.66)+glow*.1, .72 * smoothstep(fy-cap-e, fy-cap+e, p.y));
  col = mix(col, farC, smoothstep(-e, e, fy-p.y));

  vec3 midC = mix(vec3(0.05,0.075,0.18), vec3(0.075,0.11,0.245), smoothstep(my-0.08, my, p.y)) + glow*0.05;
  midC += vec3(0.6,0.7,0.85)*0.07*smoothstep(0.008, 0.0, my-p.y);
  // Each hash fixes a tree's height and lean in world space.
  float cell = floor(p.x*46.);
  float localX = fract(p.x*46.)-.5;
  float treeH = .018+.061*h21(vec2(cell,7.));
  float treeY = (p.y-my)/treeH;
  float width = (.51-.45*clamp(treeY,0.,1.))*(.76+.24*fract(treeY*3.));
  float needles = (1.-smoothstep(width-.07,width+.07,abs(localX+.09*treeY))) * (1.-smoothstep(.95,1.,treeY));
  col = mix(col, midC*.76, needles*smoothstep(-e,e,p.y-my));
  col = mix(col, midC, smoothstep(-e, e, my-p.y));

  float depth = clamp((ny-p.y)/(ny+1.0), 0., 1.);
  vec3 snow = mix(vec3(0.2,0.27,0.5), vec3(0.06,0.09,0.2), pow(depth, 0.7));
  snow += glow*mix(0.32, 0.08, depth) + vec3(0.2,0.9,0.6)*gl*0.04;
  snow += vec3(0.79,0.84,0.93)*0.22*smoothstep(0.01, 0.0, ny-p.y);
  float glint = step(0.9965, h21(floor(gl_FragCoord.xy/2.0)));
  snow += vec3(0.8,0.9,1.0)*glint*0.35*(1.0-depth)*mix(1.0, 0.5+0.5*sin(t*2.0+p.x*40.), 1.0-uReduce);
  col = mix(col, snow, smoothstep(-e, e, ny-p.y));

  col += (h21(gl_FragCoord.xy+fract(t))-0.5)/255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

export const sparkVertex = /* glsl */ `
attribute vec4 aA;
attribute vec4 aB;
attribute float aSeed;
uniform float uMix, uTime, uPx, uReduce, uScale;
varying vec3 vColor;
varying float vAlpha;
void main(){
  float D = 0.55;
  float m = clamp(uMix*(1.0+D) - aSeed*D, 0., 1.);
  m = m*m*(3.0-2.0*m);
  vec2 pa = aA.xy, pb = aB.xy;
  vec2 p = mix(pa, pb, m);
  vec2 dir = pb - pa;
  p += vec2(-dir.y, dir.x) * sin(m*3.14159) * (aSeed-0.5) * 0.7;
  float ph = aSeed*6.2831;
  p += vec2(sin(uTime*0.55+ph*3.0), cos(uTime*0.45+ph*5.0)) * 0.0035 * (1.0-uReduce);
  float b = mix(aA.z, aB.z, m);
  float c = mix(aA.w, aB.w, m);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
  float tw = mix(1.0, 0.75+0.25*sin(uTime*(1.3+aSeed*2.2)+ph*7.0), 1.0-uReduce);
  gl_PointSize = uPx * uScale * (0.55 + 0.9*b) * tw;
  vec3 cool = mix(vec3(0.35,0.95,0.69), vec3(0.18,0.83,0.79), fract(aSeed*7.31));
  cool = mix(cool, vec3(0.62,0.5,1.0), step(0.86, fract(aSeed*13.7))*0.7);
  vColor = mix(cool, vec3(1.0,0.545,0.24), c);
  vAlpha = b;
}
`;

export const sparkFragment = /* glsl */ `
precision highp float;
uniform float uIntensity;
varying vec3 vColor;
varying float vAlpha;
void main(){
  float r = length(gl_PointCoord-0.5)*2.0;
  float a = exp(-r*r*5.0) + 0.6*exp(-r*r*40.0);
  if(r > 1.0) discard;
  gl_FragColor = vec4(mix(vColor, vec3(1.0), 0.35*exp(-r*r*40.0)) * a * vAlpha * uIntensity, 1.0);
}
`;

export const emberVertex = /* glsl */ `
attribute float aSeed;
uniform float uTime, uPx, uReduce;
uniform vec2 uTail;
uniform float uSpan;
varying float vAlpha;
varying float vWarm;
void main(){
  float life = fract(uTime*(0.05+aSeed*0.05) + aSeed*17.0);
  float s = life;
  vec2 c1 = uTail + vec2(0.05, 0.25)*uSpan;
  vec2 c2 = uTail + vec2(-0.35, 0.75)*uSpan;
  vec2 c3 = uTail + vec2(-0.9, 1.05)*uSpan;
  float it = 1.0-s;
  vec2 p = it*it*it*uTail + 3.0*it*it*s*c1 + 3.0*it*s*s*c2 + s*s*s*c3;
  float spread = 0.01 + 0.22*s*uSpan;
  p += vec2(fract(aSeed*91.7)-0.5, fract(aSeed*53.3)-0.5) * spread * 2.0;
  p += vec2(sin(uTime*1.3+aSeed*40.0), cos(uTime*1.1+aSeed*30.0))*0.006*s;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
  gl_PointSize = uPx * (2.5 + 3.0*(1.0-s));
  vAlpha = smoothstep(0.0, 0.06, s) * (1.0-s) * (1.0-uReduce);
  vWarm = 1.0 - smoothstep(0.0, 0.35, s);
}
`;

export const emberFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
varying float vAlpha;
varying float vWarm;
void main(){
  float r = length(gl_PointCoord-0.5)*2.0;
  if(r > 1.0) discard;
  float a = exp(-r*r*5.0);
  vec3 c = mix(vec3(0.35,0.95,0.69), vec3(1.0,0.62,0.3), vWarm);
  gl_FragColor = vec4(c*a*vAlpha*uStrength, 1.0);
}
`;
