import * as THREE from 'three';
// colour grade + vignette (from the mockup renderer)
export const GradeShader={ uniforms:{ tDiffuse:{value:null}, res:{value:new THREE.Vector2(1,1)}, vig:{value:0.25}, grain:{value:0.02}, sat:{value:1.0}, lift:{value:new THREE.Vector3(0,0,0)}, gain:{value:new THREE.Vector3(1,1,1)}, gamma:{value:1.0} },
  vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader:`uniform sampler2D tDiffuse; uniform vec2 res; uniform float vig,grain,sat,gamma; uniform vec3 lift,gain; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,sat); c=pow(max(c,0.0),vec3(gamma)); c=c*gain+lift*(1.0-c);
    vec2 d=vUv-0.5; d.x*=res.x/res.y; float v=smoothstep(1.05,0.3,length(d)); c*=mix(1.0-vig,1.0,v); c+=(h(vUv*res)-0.5)*grain; gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);} ` };
