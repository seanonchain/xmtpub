/**
 * All shader definitions extracted from the HTML file
 */

import type { ShaderDefinition } from './types';

// Shader 0: Phosphor - Original flowing organic shader
const phosphorShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform vec3 colorPhases2;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    for(float i,z,d,s;i++<8e1;o+=(cos(s+vec4(colorPhases,0))+1.)/(d+0.001)){
        vec3 p=z*normalize(vec3(scaledFC,0.)*2.-scaledR.xyy),a=normalize(cos(vec3(5,0,1)+t-d*4.));
        p.z+=5.;
        a=a*dot(a,p)-cross(a,p);
        for(d=1.;d++<9.;)
            a-=sin(a*d+t).zxy/d;
        z+=d=.1*abs(length(p)-3.)+.07*abs(cos(s=a.y));
    }
    o=tanh(o/5e3);
    // Two-color tint: blend by vertical uv for distinct regions,
    // then normalize to preserve perceived brightness
    vec2 uv = (scaledFC - 0.5 * scaledR) / scaledR.y;
    float blend = smoothstep(-0.2, 0.4, uv.y);
    vec3 c1 = 0.5 + 0.5 * cos(vec3(colorPhases));
    vec3 c2 = 0.5 + 0.5 * cos(vec3(colorPhases2));
    vec3 tint = mix(c1, c2, clamp(blend, 0.0, 1.0));
    float tintLum = max(dot(tint, vec3(0.299, 0.587, 0.114)), 0.001);
    float scale = 1.35 / tintLum; // +50% brightness target vs previous 0.9
    vec3 tintAdj = clamp(tint * scale, 0.0, 1.7);
    o.rgb *= tintAdj;
    float a = clamp(dot(o.rgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
    o = vec4(o.rgb, a);
}`;

// Shader 1: Siri - Crystalline/geometric shader
const siriShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    vec3 p,a;
    for(float i,z,d,s;z+i++<2e2;o+=max(cos(p.x*.4+vec4(colorPhases,0)),5./s/s)/d/d)
        p=z*normalize(vec3(scaledFC,0.)*2.-scaledR.xyy),
        p.z+=9.,
        s=length(p=dot(a=normalize(cos(vec3(0,2,4)-t*.5+s*.3)),p)*a-cross(a,p)),
        z+=d=min(abs(dot(p,sin(p).yzx))*.2+max(d=s-5.,.1),abs(--d)+.2)*.2;
    o=tanh(o/3e4);
}`;

// Shader 2: Quantum - Shader with rotation
const quantumShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

mat2 rotate2D(float a) {
    float s = sin(a);
    float c = cos(a);
    return mat2(c, -s, s, c);
}

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    vec3 p,q;
    for(float i=1.,j,z;i>0.;i-=.02) {
        z=p.z+=sqrt(max(z=i-dot(p=vec3(scaledFC.xy*2.-scaledR,0)/scaledR.y,p),-z/1e6));
        p/=2.+p.z;
        p.xz*=rotate2D(t);
        o+=pow(z*z,.2)*i*pow(cos(j=cos(j)*dot(cos(q+=p),sin(q.yzx))/.3)*.5+.5,8.)*(sin(i*3e1+vec4(colorPhases,0))+1.)/8.;
    }
    o*=o;
    // Luminance-preserving tint so the selected swatch hue is clearly expressed
    vec3 base = o.rgb;
    vec3 c1 = 0.5 + 0.5 * cos(vec3(colorPhases));
    vec3 tinted = base * c1;
    float lumBase = max(dot(base, vec3(0.299, 0.587, 0.114)), 0.001);
    float lumTint = max(dot(tinted, vec3(0.299, 0.587, 0.114)), 0.001);
    tinted *= lumBase / lumTint;
    float a = clamp(lumBase, 0.0, 1.0);
    o = vec4(tinted, a);
}`;

// Shader 3: Nebula - Nested sine wave shader
const nebulaShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    for(float i,z,d,s;i++<1e2;){
        vec3 v,p=z*normalize(vec3(scaledFC,0.)*2.-scaledR.xyy);
        p.z+=9.;
        v=p;
        for(d=1.;d<9.;d+=d)
            p+=.5*sin(p.yzx*d+t)/d;
        z+=d=.2*(.01+abs(s=dot(cos(p),sin(p/.7).yzx))-min(d=6.-length(v),-d*.1));
        o+=(cos(s/.1+z+t+vec4(colorPhases,0))+1.2)/d/z;
    }
    o=tanh(o/2e3);
}`;

// Shader 4: Accretion - Complex warping shader
const accretionShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform vec3 colorPhases2;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    vec2 p=(scaledFC.xy*2.-scaledR)/scaledR.y/.7,d=vec2(-1,1),c=p*mat2(1,1,d/(.1+5./dot(5.*p-d,5.*p-d))),v=c;
    v*=mat2(cos(log(length(v))+t*.2+vec4(0,33,11,0)))*5.;
    for(float i;i++<9.;o+=sin(v.xyyx)+1.)
        v+=.7*sin(v.yx*i+t)/i+.5;
    // Use two random hues INSIDE the original expression to preserve the mixing field
    vec3 colA = 0.5 + 0.5 * cos(vec3(colorPhases));
    vec3 colB = 0.5 + 0.5 * cos(vec3(colorPhases2));
    float w = clamp(0.5 + 0.5 * (c.x + c.y) / max(length(c), 1e-3), 0.0, 1.0);
    vec3 col = mix(colA, colB, w);
    vec3 signedCol = col * 2.0 - 1.0; // map to [-1, 1] similar to (.6,-.4,-1)
    o=1.-exp(-exp(c.x*vec4(signedCol,0.0))/o/(.1+.1*pow(length(sin(v/.3)*.2+c*vec2(1,2))-1.,2.))/(1.+7.*exp(.3*c.y-dot(c,c)))/(.03+abs(length(p)-.7))*.2);
}`;

// Shader 5: Cube - Box/cube shader
const cubeShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    for(float i,z,d,s,c;i++<5e1;){
        vec3 p=z*normalize(vec3(scaledFC,0.)*2.-scaledR.xyy);
        p.z+=8.;
        p.xz*=mat2(cos(t/4.+vec4(0,33,11,0)));
        z+=d=max(length(cos(p/.2))/8.,length(clamp(p,-3.,3.)-p));
        o+=(cos(dot(cos(p),sin(p/.6).yzx)+t+vec4(colorPhases,0))+1.1)/d/z;
    }
    o=tanh(o/7e1);
}`;

// Shader 7: Orbital - Geometric orbital shader
const orbitalShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    for(float i,z,d;i++<1e2;o+=(cos(z+vec4(colorPhases,0))+1.)/d/z){
        vec3 p=z*normalize(vec3(scaledFC,0.)*2.-scaledR.xyy);
        p.z+=8.;
        p.xz*=mat2(cos(.5*t+vec4(0,33,11,0)));
        z+=d=.1*(.1+abs(length(p)-3.-dot(cos(p=round(p+.6*sin(p))),sin(p/.6).yzx)));
    }
    o=tanh(o/8e2);
}`;

// Shader 8: Orb - Layered orb shader
const orbShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    for(float i,z,d,s;i++<1e2;){
        vec3 v,p=z*normalize(vec3(scaledFC,0.)*2.-scaledR.xyy);
        p.z+=2.;
        p.zx*=mat2(cos(p.y+t+vec4(0,11,33,0)));
        v=p;
        for(d=1.;d<i;d+=d)
            p+=sin(p.yzx*d)/d;
        z+=d=.2*max(.03+abs(s=cos(3.*p.y))*.1,length(v)-1.);
        o+=(cos(s/.4+p.y+vec4(colorPhases,0))+1.5)/d/z;
    }
    o=tanh(o/1e4);
}`;

// Shader 9: Radiant - Volumetric shader
const radiantShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    vec3 p,v;
    for(float i,z,d,l;i++<5e1;o+=(cos(i*.1+t+vec4(colorPhases,0))+1.)/d/z)
        p=z*normalize(vec3(scaledFC,0.)*2.-scaledR.xyy),
        p.z+=9.,
        v=abs(p=dot(v=normalize(cos(t+vec3(0,3,0))),p)*v+cross(v,p)),
        z+=d=abs(d=(l=length(v))-4.)/8.+.2*length(max(v=sin(v/l*15.+t),v.yzx)-.9);
    o=tanh(o/2e2);
}`;

// Shader 10: Gimbal - Zoomed out geometric shader with vignette
const gimbalShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform vec3 colorPhases2;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

float vignette(vec2 uv, float radius, float softness) {
    float dist = length(uv);
    return smoothstep(radius, radius - softness, dist);
}

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    
    vec2 uv = (scaledFC * 2. - scaledR) / scaledR.y;
    float vig = vignette(uv, 0.75, 0.375);
    
    o = vec4(0.0);
    
    for(float i,d,z,l;i++<1e2;o+=(cos(l+vec4(colorPhases,0))+1.5)/d/l){
        vec3 p=z*normalize(vec3(scaledFC,0.)*2.-scaledR.xyy);
        p.z+=8.;
        z+=d=.01+.1*abs(dot(p,normalize(sin(t*.2+ceil(l=4.*length(p))*vec3(7,8,9)))));
    }
    o=tanh(o/7e2);
    o *= vig;
    // Two-color, luminance-preserving tint for greater color expression
    vec3 c1 = 0.5 + 0.5 * cos(vec3(colorPhases));
    vec3 c2 = 0.5 + 0.5 * cos(vec3(colorPhases2));
    float ang = atan(uv.y, uv.x);
    float w = 0.5 + 0.5 * sin(ang * 2.0 + slowTime * 0.5);
    vec3 tint = mix(c1, c2, w);
    vec3 base = o.rgb;
    vec3 tinted = base * tint;
    float lumBase = max(dot(base, vec3(0.299, 0.587, 0.114)), 0.001);
    float lumTint = max(dot(tinted, vec3(0.299, 0.587, 0.114)), 0.001);
    tinted *= lumBase / lumTint;
    o.rgb = tinted;
}`;

// Shader 11: Cosmic - Concentric circles viewed straight-on
const cosmicShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord.xy

void main() {
    vec2 scaledFC = FC * scale;
    vec2 scaledR = r * scale;
    vec2 p,q;
    for(float i,a;i++<3e1;o+=5e-3/(abs(length(p)-i/4e1)+1./scaledR.y)*clamp(cos(a=atan(p.y,p.x)*ceil(i*.1)+t*sin(i*i)+i*i),.0,.6)*(cos(a-i+vec4(colorPhases,0))+1.))
        p=(scaledFC.xy-scaledR*.5)/scaledR.y*2.;
    // Enforce chosen hue while preserving luminance so swatch color is visible
    vec3 base = o.rgb;
    vec3 c1 = 0.5 + 0.5 * cos(vec3(colorPhases));
    vec3 tinted = base * c1;
    float lumBase = max(dot(base, vec3(0.299, 0.587, 0.114)), 0.001);
    float lumTint = max(dot(tinted, vec3(0.299, 0.587, 0.114)), 0.001);
    tinted *= lumBase / lumTint;
    float a = clamp(lumBase, 0.0, 1.0);
    o = vec4(tinted, a);
}`;

// Shader: Storm - Provided formula with two-color tint
const stormShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord

void main() {
    // Exact provided loop/shape
    o = vec4(0.0);
    for(float i,z,d,s;i++<1e2;o+=vec4(.2/d,9,2,1)/d){
        vec3 p=z*normalize(FC.rgb*2.-r.xyy),a=p; p.z+=7.; s=length(p);
        for(d=0.;d++<9.;a+=sin(a*d-t).yzx/d);
        z+=d=length(vec4(sin(s+s-t/.1+a*sin(a.yzx/3.+t))+.9,min(s-=4.,-s/.1)*.4))*.1;
    }
    o = tanh(o/8e3);
    // Single-color tint to match swatch
    vec3 c1 = 0.5 + 0.5 * cos(vec3(colorPhases));
    vec3 base = o.rgb;
    vec3 tinted = base * c1;
    float lumBase = max(dot(base, vec3(0.299, 0.587, 0.114)), 0.001);
    float lumTint = max(dot(tinted, vec3(0.299, 0.587, 0.114)), 0.001);
    tinted *= lumBase / lumTint;
    float a = clamp(lumBase, 0.0, 1.0);
    o = vec4(tinted, a);
}
`;


// Shader 0: Blank - Purchasable hexagon shader
const blankShader = `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;  // not used (kept for uniform layout consistency)
uniform float slowTime;    // not used
uniform float scale;

out vec4 o;

#define FC gl_FragCoord

// Deterministic, identical across blanks. No random inputs.
void main() {
    vec2 scaledFC = FC.xy * scale;
    vec2 scaledR = r * scale;

    vec3 p, a;
    vec3 acc = vec3(0.0);
    for (float z = 0.0, d = 0.0, i = 0.0; i++ < 1e2; ) {
        p = z * normalize(vec3(scaledFC, 0.0) * 2.0 - scaledR.xyy);
        a = normalize(cos(vec3(0.0, 1.0, 2.0) + t));
        p.z += 4.0;
        a = abs(a * dot(a, p) - cross(a, p)) - i / 2e2;
        z += d = 0.01 + 0.2 * abs(max(max(a += 0.6 * a.yzx, a.y).x, a.z) - 2.0);
        acc += (cos(i * 0.2 + vec3(0.0, 1.0, 2.0)) * a + 1.0) / d * i;
    }

    vec3 col = 1.0 - tanh((acc * acc) / 4e11);

    // Transparent background: derive alpha from deviation away from white
    float avg = (col.r + col.g + col.b) / 3.0;
    float alpha = clamp((1.0 - avg) * 1.5, 0.0, 1.0);
    // Always-gray output
    vec3 gray = vec3(0.70);
    o = vec4(gray, alpha);
}`;


// Reordered so that Blank is index 0; all others keep order starting at 1
export const shaderDefinitions: ShaderDefinition[] = [
  { name: 'Blank', scale: 0.7, weight: 0, fragmentShader: blankShader, colorCount: 0 },           // Index 0 - not randomly selected
  { name: 'Phosphor', scale: 1.0, weight: 15, fragmentShader: phosphorShader, colorCount: 2 },
  { name: 'Siri', scale: 0.6, weight: 3, fragmentShader: siriShader, colorCount: 1 },
  { name: 'Quantum', scale: 1.0, weight: 7, fragmentShader: quantumShader, colorCount: 1 },
  { name: 'Nebula', scale: 1.0, weight: 7, fragmentShader: nebulaShader, colorCount: 1 },
  { name: 'Accretion', scale: 0.7, weight: 3, fragmentShader: accretionShader, colorCount: 2 },
  { name: 'Cube', scale: 0.7, weight: 3, fragmentShader: cubeShader, colorCount: 1 },
  { name: 'Orbital', scale: 1.0, weight: 3, fragmentShader: orbitalShader, colorCount: 1 },
  { name: 'Orb', scale: 1.0, weight: 16, fragmentShader: orbShader, colorCount: 1 },
  { name: 'Radiant', scale: 1.0, weight: 19, fragmentShader: radiantShader, colorCount: 1 },
  { name: 'Gimbal', scale: 0.25, weight: 4, fragmentShader: gimbalShader, colorCount: 2 },
  { name: 'Cosmic', scale: 1.0, weight: 9, fragmentShader: cosmicShader, colorCount: 1 },
  { name: 'Auroral', scale: 1.0, weight: 4, fragmentShader: (function(){
    // Auroral with two random color tints (colorPhases and colorPhases2)
    return `#version 300 es
precision highp float;

uniform float t;
uniform vec2 r;
uniform vec3 colorPhases;
uniform vec3 colorPhases2;
uniform float slowTime;
uniform float scale;

out vec4 o;

#define FC gl_FragCoord

void main() {
    vec3 p;
    // Accumulate RGB per provided loops
    for(float i,z,f;i++<5e1; z += f = .003 + .1*abs(length(p) - 5.), o.rgb += (p/z + .8)/f)
    for(p = z*(FC.rgb*2. - r.xyy)/r.y, p.z += 9., f = 1.; f++ < 7.; p += sin(round(p.zxy/.1)*.1*f - t)/f);
    // Normalize
    o = tanh(o/2e3);
    // Two-color tint, with +100% brightness
    vec3 c1 = 0.5 + 0.5 * cos(vec3(colorPhases));
    vec3 c2 = 0.5 + 0.5 * cos(vec3(colorPhases2));
    float blend = 0.5 + 0.5 * sin(t * 0.3);
    vec3 tint = mix(c1, c2, blend);
    o.rgb *= tint * 2.0;
    // Alpha from luminance
    float alpha = clamp(dot(o.rgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
    o = vec4(o.rgb, alpha);
}`;
  })(), colorCount: 2 },
  { name: 'Storm', scale: 1.0, weight: 5, fragmentShader: stormShader, colorCount: 1 }
];

// Log shader definitions for debugging
console.log('Shader definitions loaded:', shaderDefinitions.map((s, i) => `${i}: ${s.name}`));

/**
 * Get a random shader index based on weighted distribution
 */
export function getWeightedRandomShader(): number {
  const weightedArray: number[] = [];
  shaderDefinitions.forEach((shader, index) => {
    if (shader.weight > 0) {
      for (let i = 0; i < shader.weight; i++) {
        weightedArray.push(index);
      }
    }
  });
  if (weightedArray.length === 0) {
    throw new Error("No weighted shaders available");
  }
  const chosenIndex = Math.floor(Math.random() * weightedArray.length);
  return weightedArray[chosenIndex]!;
}
