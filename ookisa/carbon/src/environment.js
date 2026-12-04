import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getSurfaceTextures } from './textures.js';

export class StageEnvironment {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;

    // PMREM studio environment for crisp metallic, glass, and wet clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = 0.85;
    roomEnv.dispose();
    pmrem.dispose();

    this.root = new THREE.Group();
    scene.add(this.root);

    this.buildSky();
    this.buildLights();
    this.buildStageGround();
    this.buildAtmosphereFX();
    this.buildPostProcess();
  }

  buildSky() {
    const skyGeo = new THREE.SphereGeometry(260, 32, 20);
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color('#3a86ff') },
      uBottomColor: { value: new THREE.Color('#fefae0') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.5).normalize() },
      uSunColor: { value: new THREE.Color('#fff4df') }
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uBottomColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 0.65 + 0.25, 0.0, 1.0);
          vec3 col = mix(uBottomColor, uTopColor, pow(h, 0.78));
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 18.0) * 0.42;
          col += uSunColor * pow(sunAmt, 160.0) * 0.65;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.root.add(this.skyMesh);
    this.scene.fog = new THREE.FogExp2('#e2f1f8', 0.005);
  }

  buildLights() {
    this.hemiLight = new THREE.HemisphereLight('#90dbf4', '#588157', 1.15);
    this.hemiLight.position.set(0, 40, 0);
    this.root.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fffaf0', 2.9);
    this.sunLight.position.set(18, 26, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 110;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.root.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#ffffff', 1.3);
    this.rimLight.position.set(-16, 14, -18);
    this.root.add(this.rimLight);

    // Dappled leaf gobo light ("木漏れ日")
    this.goboLight = new THREE.SpotLight('#fff5cc', 0, 65, Math.PI * 0.34, 0.55, 1.0);
    this.goboLight.position.set(6, 26, 8);
    this.goboLight.map = getSurfaceTextures('dappledGobo').map;
    this.root.add(this.goboLight);
  }

  buildStageGround() {
    this.groundGroup = new THREE.Group();
    this.root.add(this.groundGroup);

    const meadowTex = getSurfaceTextures('groundMeadow');
    this.worldGroundMat = new THREE.MeshPhysicalMaterial({
      map: meadowTex.map,
      normalMap: meadowTex.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.78,
      metalness: 0.02,
      clearcoat: 0.0,
      clearcoatRoughness: 0.12
    });

    this.worldGround = new THREE.Mesh(new THREE.CylinderGeometry(85, 85, 1.2, 64), this.worldGroundMat);
    this.worldGround.position.y = -0.6;
    this.worldGround.receiveShadow = true;
    this.groundGroup.add(this.worldGround);

    // Crafted Diorama / Specimen / Tabletop plinth block ("ジオラマ・ミニチュア感" / "図鑑的・博物画的")
    this.plinthGroup = new THREE.Group();
    this.plinthTopMat = new THREE.MeshPhysicalMaterial({
      map: meadowTex.map,
      normalMap: meadowTex.normalMap,
      roughness: 0.65,
      clearcoat: 0.15
    });
    this.plinthSideMat = new THREE.MeshPhysicalMaterial({
      color: '#6f4e37',
      roughness: 0.75
    });
    const plinthTop = new THREE.Mesh(new RoundedBoxGeometry(28, 0.55, 20, 4, 0.16), this.plinthTopMat);
    plinthTop.position.y = -0.275;
    plinthTop.receiveShadow = true;
    const plinthEarth = new THREE.Mesh(new RoundedBoxGeometry(28.5, 1.4, 20.5, 4, 0.2), this.plinthSideMat);
    plinthEarth.position.y = -0.95;
    plinthEarth.receiveShadow = true;
    this.plinthGroup.add(plinthTop, plinthEarth);
    this.plinthGroup.visible = false;
    this.groundGroup.add(this.plinthGroup);

    // Animated Water Caustics projection plane ("反射光・コースティクス")
    const causticsTex = getSurfaceTextures('caustics').map;
    this.causticsTexA = causticsTex;
    this.causticsTexB = causticsTex.clone();
    this.causticsTexB.needsUpdate = true;
    this.causticsTexA.repeat.set(4, 4);
    this.causticsTexB.repeat.set(3.3, 3.3);

    this.causticsMatA = new THREE.MeshBasicMaterial({
      map: this.causticsTexA,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.causticsMatB = new THREE.MeshBasicMaterial({
      map: this.causticsTexB,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const cPlaneA = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), this.causticsMatA);
    cPlaneA.rotation.x = -Math.PI * 0.5;
    cPlaneA.position.y = 0.015;
    const cPlaneB = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), this.causticsMatB);
    cPlaneB.rotation.x = -Math.PI * 0.5;
    cPlaneB.position.y = 0.02;
    this.causticsGroup = new THREE.Group();
    this.causticsGroup.add(cPlaneA, cPlaneB);
    this.root.add(this.causticsGroup);
  }

  buildAtmosphereFX() {
    // Volumetric God-Ray light shafts ("体積光")
    this.raysGroup = new THREE.Group();
    this.rayMats = [];
    const rayGeo = new THREE.ConeGeometry(4.5, 36, 18, 1, true);
    for (let i = 0; i < 4; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: '#fff4d6',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ray = new THREE.Mesh(rayGeo, rMat);
      ray.position.set(-10 + i * 7, 15, -6 + (i % 2) * 4);
      ray.rotation.z = -0.32;
      ray.rotation.x = 0.14;
      this.raysGroup.add(ray);
      this.rayMats.push(rMat);
    }
    this.root.add(this.raysGroup);

    // Floating dust / ocean micro-bubble motes
    const moteCount = 140;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 34;
      motePos[i * 3 + 1] = Math.random() * 18 + 0.3;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    this.moteMat = new THREE.PointsMaterial({
      color: '#ffffff',
      size: 0.14,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.motes = new THREE.Points(moteGeo, this.moteMat);
    this.root.add(this.motes);
  }

  buildPostProcess() {
    this.rt = new THREE.WebGLRenderTarget(1024, 768, {
      samples: 4,
      type: THREE.HalfFloatType
    });
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.postUniforms = {
      tDiffuse: { value: this.rt.texture },
      uResolution: { value: new THREE.Vector2(1024, 768) },
      uTime: { value: 0 },
      uDofStrength: { value: 0.15 },
      uFisheye: { value: 0.0 },
      uUnderwater: { value: 0.0 },
      uSaturation: { value: 1.1 },
      uContrast: { value: 1.08 },
      uTintShadow: { value: new THREE.Vector3(0.15, 0.18, 0.25) },
      uTintHighlight: { value: new THREE.Vector3(1.0, 1.0, 1.0) }
    };

    const postMat = new THREE.ShaderMaterial({
      uniforms: this.postUniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uResolution;
        uniform float uTime;
        uniform float uDofStrength;
        uniform float uFisheye;
        uniform float uUnderwater;
        uniform float uSaturation;
        uniform float uContrast;
        uniform vec3 uTintShadow;
        uniform vec3 uTintHighlight;
        varying vec2 vUv;

        void main() {
          vec2 uv = vUv;
          vec2 centered = uv * 2.0 - 1.0;

          // Subtle fisheye barrel lens when active
          if (uFisheye > 0.001) {
            float r2 = dot(centered, centered);
            centered *= (1.0 + uFisheye * r2 * 0.35);
            uv = centered * 0.5 + 0.5;
          }

          // Underwater wave distortion when active
          if (uUnderwater > 0.001) {
            uv.x += sin(uv.y * 14.0 + uTime * 2.1) * 0.0045 * uUnderwater;
            uv.y += cos(uv.x * 11.0 + uTime * 1.7) * 0.0035 * uUnderwater;
          }

          uv = clamp(uv, 0.002, 0.998);

          // Tilt-shift / Macro Depth-of-Field blur at upper/lower edges
          float focusBand = abs(uv.y - 0.46);
          float blurAmt = smoothstep(0.16, 0.52, focusBand) * uDofStrength;
          vec2 texel = (1.0 / uResolution) * blurAmt * 5.5;

          vec3 col = texture2D(tDiffuse, uv).rgb * 0.28;
          col += texture2D(tDiffuse, clamp(uv + vec2(texel.x, 0.0), 0.002, 0.998)).rgb * 0.12;
          col += texture2D(tDiffuse, clamp(uv - vec2(texel.x, 0.0), 0.002, 0.998)).rgb * 0.12;
          col += texture2D(tDiffuse, clamp(uv + vec2(0.0, texel.y), 0.002, 0.998)).rgb * 0.12;
          col += texture2D(tDiffuse, clamp(uv - vec2(0.0, texel.y), 0.002, 0.998)).rgb * 0.12;
          col += texture2D(tDiffuse, clamp(uv + texel * 0.7, 0.002, 0.998)).rgb * 0.06;
          col += texture2D(tDiffuse, clamp(uv - texel * 0.7, 0.002, 0.998)).rgb * 0.06;
          col += texture2D(tDiffuse, clamp(uv + vec2(texel.x, -texel.y) * 0.7, 0.002, 0.998)).rgb * 0.06;
          col += texture2D(tDiffuse, clamp(uv + vec2(-texel.x, texel.y) * 0.7, 0.002, 0.998)).rgb * 0.06;

          // ACES filmic shoulder + tone curve & color grading
          col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(luma), col, uSaturation);
          col = (col - 0.5) * uContrast + 0.5;
          col = clamp(col, 0.0, 1.0);

          // Split shadow / highlight tint
          vec3 shadowMix = mix(col, col + uTintShadow * 0.14, 1.0 - smoothstep(0.0, 0.5, luma));
          col = mix(shadowMix, shadowMix * uTintHighlight, smoothstep(0.35, 1.0, luma));

          if (uUnderwater > 0.001) {
            col = mix(col, col * vec3(0.76, 0.98, 1.08), uUnderwater * 0.45);
          }

          // Gentle natural lens vignette
          float vig = 1.0 - dot(centered, centered) * 0.11;
          col *= clamp(vig, 0.78, 1.0);

          // Linear -> sRGB output
          col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
    this.postScene.add(quad);
  }

  resize(width, height, pixelRatio) {
    const w = Math.max(2, Math.floor(width * pixelRatio));
    const h = Math.max(2, Math.floor(height * pixelRatio));
    this.rt.setSize(w, h);
    this.postUniforms.uResolution.value.set(w, h);
  }

  applyStyle(styleProfile) {
    const r = styleProfile.render;
    this.currentRender = r;

    // Sky & Aerial Perspective Fog
    this.skyUniforms.uTopColor.value.set(r.skyTop);
    this.skyUniforms.uBottomColor.value.set(r.skyBottom);
    this.skyUniforms.uSunColor.value.set(r.sunColor);
    this.scene.fog.color.set(r.fogColor);
    this.scene.fog.density = r.fogDensity;

    // Sun position from azimuth / elevation
    const az = THREE.MathUtils.degToRad(r.sunAzimuth);
    const el = THREE.MathUtils.degToRad(r.sunElevation);
    const dist = 36;
    const sx = Math.cos(el) * Math.sin(az) * dist;
    const sy = Math.sin(el) * dist;
    const sz = Math.cos(el) * Math.cos(az) * dist;
    this.sunLight.position.set(sx, Math.max(5, sy), sz);
    this.sunLight.color.set(r.sunColor);
    this.sunLight.intensity = r.sunIntensity;
    this.skyUniforms.uSunDir.value.set(sx, sy, sz).normalize();

    this.hemiLight.color.set(r.hemiSky);
    this.hemiLight.groundColor.set(r.hemiGround);
    this.hemiLight.intensity = r.hemiIntensity;

    this.rimLight.color.set(r.rimColor);
    this.rimLight.intensity = r.rimIntensity;
    this.rimLight.position.set(-sx * 0.7, Math.max(8, sy * 0.65), -sz * 0.7);

    // Dappled leaf gobo ("木漏れ日")
    this.goboLight.intensity = r.goboType ? 42 : 0;

    // Ground & Plinth staging ("ジオラマ" / "図鑑的" / "濡れ感" / "フォトリアル")
    const gTex = getSurfaceTextures(r.groundKind);
    const usePlinth = r.plinthMode === 'diorama' || r.plinthMode === 'specimen' || r.plinthMode === 'tabletop';
    this.plinthGroup.visible = usePlinth;
    this.worldGround.visible = !usePlinth;

    if (usePlinth) {
      this.plinthTopMat.map = gTex.map;
      this.plinthTopMat.normalMap = gTex.normalMap;
      this.plinthTopMat.needsUpdate = true;
      if (r.plinthMode === 'specimen') {
        this.plinthSideMat.color.set('#3d2b1f');
      } else if (r.plinthMode === 'tabletop') {
        this.plinthSideMat.color.set('#8d5b3c');
      } else {
        this.plinthSideMat.color.set('#6f4e37');
      }
    } else {
      this.worldGroundMat.map = gTex.map;
      this.worldGroundMat.normalMap = gTex.normalMap;
      this.worldGroundMat.clearcoat = r.plinthMode === 'wet_stage' ? 0.92 : 0.05;
      this.worldGroundMat.roughness = r.plinthMode === 'wet_stage' ? 0.16 : 0.78;
      this.worldGroundMat.needsUpdate = true;
    }

    // Caustics & Volumetric light shafts
    this.causticsTarget = r.causticsStrength || 0;
    for (const rm of this.rayMats) {
      rm.color.set(r.underwater > 0 ? '#90e0ef' : r.sunColor);
      rm.opacity = (r.volumetricRays || 0) * 0.13;
    }
    this.raysGroup.visible = (r.volumetricRays || 0) > 0.02;
    this.moteMat.color.set(r.underwater > 0 ? '#caf0f8' : '#fff8e7');
    this.moteMat.opacity = r.underwater > 0 ? 0.65 : 0.35;

    // Post-processing lens & color uniforms
    this.postUniforms.uDofStrength.value = r.dofStrength;
    this.postUniforms.uFisheye.value = r.fisheye;
    this.postUniforms.uUnderwater.value = r.underwater;
    this.postUniforms.uSaturation.value = r.saturation;
    this.postUniforms.uContrast.value = r.contrast;
    this.postUniforms.uTintShadow.value.set(...r.tintShadow);
    this.postUniforms.uTintHighlight.value.set(...r.tintHighlight);
  }

  update(time) {
    this.postUniforms.uTime.value = time;
    if (this.causticsTarget > 0.01) {
      this.causticsGroup.visible = true;
      this.causticsMatA.opacity = this.causticsTarget * 0.28;
      this.causticsMatB.opacity = this.causticsTarget * 0.22;
      this.causticsTexA.offset.set(time * 0.045, time * 0.032);
      this.causticsTexB.offset.set(-time * 0.036, time * 0.051);
    } else {
      this.causticsGroup.visible = false;
    }

    if (this.goboLight.intensity > 0) {
      this.goboLight.position.x = 6 + Math.sin(time * 0.9) * 1.4;
      this.goboLight.position.z = 8 + Math.cos(time * 0.7) * 1.2;
    }

    this.motes.rotation.y = time * 0.025;
    this.motes.position.y = Math.sin(time * 0.5) * 0.25;
  }

  render(camera) {
    this.renderer.setRenderTarget(this.rt);
    this.renderer.render(this.scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }
}
