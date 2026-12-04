import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ITEM_MAP, getMetricValue } from './items.js';
import { createItemModel, createInstancedBatch } from './models.js';
import { selectSceneStyle } from './stylesDirector.js';
import { StageEnvironment } from './environment.js';
import { sound } from './audio.js';

export class ComparisonStage {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.08, 520);
    this.camera.position.set(0, 5.5, 17);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 44;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.target.set(0, 3.8, 0);

    // Pause auto-camera glide briefly when the child touches/rotates the stage directly
    this.userInteracting = false;
    this.lastUserTouch = -999;
    this.controls.addEventListener('start', () => {
      this.userInteracting = true;
      this.lastUserTouch = performance.now() * 0.001;
    });
    this.controls.addEventListener('end', () => {
      this.userInteracting = false;
      this.lastUserTouch = performance.now() * 0.001;
    });

    this.env = new StageEnvironment(this.renderer, this.scene);

    this.actorsRoot = new THREE.Group();
    this.fxRoot = new THREE.Group();
    this.scene.add(this.actorsRoot, this.fxRoot);

    this.buildMagicSparkles();

    // Comparison state
    this.firstId = 'dome';
    this.secondId = 'adult';
    this.perspective = 'height';
    this.magicOn = true;
    this.attemptMap = new Map();
    this.units = [];
    this.instancedMesh = null;
    this.bigActor = null;
    this.measureGuide = null;
    this.fxItems = [];

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.quantizedTime = 0;
    this.stageTime = 0;
    this.realityTime = 0;
    this.rewindTime = -1;
    this.cameraShake = 0;
    this.zoomCloseMode = false;

    this.camGoalPos = new THREE.Vector3(0, 5.5, 17);
    this.camGoalTarget = new THREE.Vector3(0, 4.0, 0);
    this.camGoalFov = 46;

    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
  }

  handleResize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.env.resize(w, h, pr);
  }

  buildMagicSparkles() {
    const count = 90;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 10;
      const r = 1.5 + (i % 7) * 0.45;
      pos[i * 3] = Math.cos(ang) * r;
      pos[i * 3 + 1] = (i / count) * 10;
      pos[i * 3 + 2] = Math.sin(ang) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.sparkleMat = new THREE.PointsMaterial({
      color: '#ffe066',
      size: 0.24,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.sparkles = new THREE.Points(geo, this.sparkleMat);
    this.scene.add(this.sparkles);
  }

  clearStage() {
    while (this.actorsRoot.children.length > 0) {
      this.actorsRoot.remove(this.actorsRoot.children[0]);
    }
    while (this.fxRoot.children.length > 0) {
      this.fxRoot.remove(this.fxRoot.children[0]);
    }
    this.units = [];
    this.fxItems = [];
    this.instancedMesh = null;
    this.bigActor = null;
    this.measureGuide = null;
  }

  // Render crisp 3D studio portraits of all 29 items using the SAME WebGLRenderer (0 extra WebGL contexts!)
  generateItemThumbnails(items) {
    const thumbScene = new THREE.Scene();
    thumbScene.environment = this.scene.environment;
    const hemi = new THREE.HemisphereLight('#ffffff', '#d8c3a5', 1.5);
    const key = new THREE.DirectionalLight('#fff8eb', 2.8);
    key.position.set(4, 6, 5);
    const rim = new THREE.DirectionalLight('#bde0fe', 1.8);
    rim.position.set(-4, 4, -4);
    thumbScene.add(hemi, key, rim);

    const thumbCam = new THREE.PerspectiveCamera(34, 1, 0.001, 2000);
    const thumbRT = new THREE.WebGLRenderTarget(144, 144, { type: THREE.UnsignedByteType });
    const pixels = new Uint8Array(144 * 144 * 4);
    const canvas2d = document.createElement('canvas');
    canvas2d.width = 144;
    canvas2d.height = 144;
    const ctx = canvas2d.getContext('2d');
    const urls = {};

    for (const item of items) {
      const model = createItemModel(item.id, 1);
      thumbScene.add(model);
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z);
      const dist = (maxDim / (2 * Math.tan(THREE.MathUtils.degToRad(17)))) * 1.28;
      thumbCam.near = Math.max(0.0002, dist * 0.05);
      thumbCam.far = dist * 12;
      thumbCam.updateProjectionMatrix();
      thumbCam.position.set(center.x + dist * 0.62, center.y + dist * 0.42, center.z + dist * 0.82);
      thumbCam.lookAt(center);

      this.renderer.setRenderTarget(thumbRT);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear();
      this.renderer.render(thumbScene, thumbCam);
      this.renderer.readRenderTargetPixels(thumbRT, 0, 0, 144, 144, pixels);

      const imgData = ctx.createImageData(144, 144);
      // Flip Y from WebGL bottom-left to Canvas top-left and apply sRGB gamma if needed
      for (let y = 0; y < 144; y++) {
        const srcRow = (143 - y) * 144 * 4;
        const dstRow = y * 144 * 4;
        for (let x = 0; x < 144 * 4; x += 4) {
          const a = pixels[srcRow + x + 3];
          imgData.data[dstRow + x] = Math.min(255, Math.round(Math.pow(pixels[srcRow + x] / 255, 1 / 2.0) * 255));
          imgData.data[dstRow + x + 1] = Math.min(255, Math.round(Math.pow(pixels[srcRow + x + 1] / 255, 1 / 2.0) * 255));
          imgData.data[dstRow + x + 2] = Math.min(255, Math.round(Math.pow(pixels[srcRow + x + 2] / 255, 1 / 2.0) * 255));
          imgData.data[dstRow + x + 3] = a;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      urls[item.id] = canvas2d.toDataURL('image/png');
      thumbScene.remove(model);
    }

    this.renderer.setRenderTarget(null);
    thumbRT.dispose();
    return urls;
  }

  getPerspectiveFlipHints(firstId, secondId) {
    if (!firstId || !secondId || firstId === secondId) return {};
    const a = ITEM_MAP[firstId];
    const b = ITEM_MAP[secondId];
    const hWinner = getMetricValue(a, 'height') >= getMetricValue(b, 'height') ? a.id : b.id;
    const flips = {};
    for (const p of ['height', 'width', 'area', 'volume']) {
      const w = getMetricValue(a, p) >= getMetricValue(b, p) ? a.id : b.id;
      flips[p] = w !== hWinner;
    }
    return flips;
  }

  loadComparison(firstId, secondId, perspective = this.perspective, options = {}) {
    this.clearStage();
    this.firstId = firstId;
    this.secondId = secondId;
    this.perspective = perspective;
    this.magicOn = true;
    this.stageTime = 0;
    this.realityTime = 0;
    this.rewindTime = -1;
    this.zoomCloseMode = false;
    this.lastSoundStep = -1;

    const firstItem = ITEM_MAP[firstId];
    const secondItem = ITEM_MAP[secondId];
    const isOpening = Boolean(options.isOpening);

    // 6-Axis Style Director chooses lighting, lens, color grade, textures, motion & realism!
    this.currentStyle = selectSceneStyle(firstItem, secondItem, perspective, isOpening);
    this.env.applyStyle(this.currentStyle);

    const isSame = firstId === secondId;
    const pairKey = `${firstId}:${secondId}:${perspective}`;
    const attempt = this.attemptMap.get(pairKey) || 0;

    let bigItem = firstItem;
    let smallItem = secondItem;
    let smallFirst = false;

    if (!isSame) {
      const v1 = getMetricValue(firstItem, perspective);
      const v2 = getMetricValue(secondItem, perspective);
      if (v1 >= v2) {
        bigItem = firstItem;
        smallItem = secondItem;
        smallFirst = false;
      } else {
        bigItem = secondItem;
        smallItem = firstItem;
        smallFirst = true;
      }
    }

    this.comparisonMeta = {
      firstItem,
      secondItem,
      bigItem,
      smallItem,
      isSame,
      smallFirst,
      pairKey,
      attempt,
      isOpening
    };

    if (perspective === 'height') {
      this.setupHeightStage(bigItem, smallItem, isSame, smallFirst, attempt);
    } else if (perspective === 'width') {
      this.setupWidthStage(bigItem, smallItem, isSame, smallFirst, attempt);
    } else if (perspective === 'area') {
      this.setupAreaStage(bigItem, smallItem, isSame, smallFirst, attempt);
    } else {
      this.setupVolumeStage(bigItem, smallItem, isSame, smallFirst, attempt);
    }

    this.configureCameraForStage(isOpening);

    if (this.callbacks.onStageChange) {
      this.callbacks.onStageChange({
        magicOn: this.magicOn,
        style: this.currentStyle,
        meta: this.comparisonMeta,
        unitCount: this.units.length,
        flips: this.getPerspectiveFlipHints(firstId, secondId)
      });
    }
  }

  setupHeightStage(bigItem, smallItem, isSame, smallFirst, attempt) {
    const rawRatio = isSame ? 6 + (attempt % 3) : bigItem.height / smallItem.height;
    const exactCount = Math.max(1, Math.round(rawRatio));
    const targetRefH = 9.2;
    const totalRealH = isSame ? smallItem.height * exactCount : bigItem.height;
    const sceneScale = targetRefH / Math.max(0.0005, totalRealH);
    this.sceneScale = sceneScale;

    const bigW = Math.min(9.5, bigItem.width * sceneScale);
    const smallW = Math.max(0.18, smallItem.width * sceneScale);
    const gap = Math.max(2.2, (bigW + smallW) * 0.58 + 1.1);

    // Order branching: SmallFirst places Small stack on Left (-X) & Big on Right (+X)!
    const bigX = smallFirst ? gap * 0.52 : -gap * 0.52;
    const stackX = smallFirst ? -gap * 0.52 : gap * 0.52;

    // Place Reference Big Item (or 1 reference companion in Same x Same mode)
    const bigModel = createItemModel(bigItem.id, 0);
    bigModel.scale.setScalar(sceneScale);
    bigModel.position.set(bigX, 0, 0);
    if (smallFirst) bigModel.rotation.y = Math.PI;
    this.actorsRoot.add(bigModel);
    this.bigActor = {
      mesh: bigModel,
      basePos: new THREE.Vector3(bigX, 0, 0),
      baseScale: sceneScale,
      item: bigItem,
      dropOffset: smallFirst ? 8.5 : 0
    };

    // Assemble Small Stack
    const displayCount = Math.min(exactCount, 1400);
    const unitStepH = isSame
      ? smallItem.height * sceneScale
      : (bigItem.height * sceneScale) / displayCount;
    const renderVisualScale = isSame
      ? sceneScale
      : Math.max(sceneScale, (unitStepH / smallItem.height) * 0.98);

    const useInstanced = displayCount > 60;
    if (useInstanced) {
      this.instancedMesh = createInstancedBatch(smallItem.id, displayCount);
      this.actorsRoot.add(this.instancedMesh);
    }

    for (let i = 0; i < displayCount; i++) {
      const unrealPos = new THREE.Vector3(stackX, i * unitStepH, 0);
      let mesh = null;
      // Keep bottom 4 as hero articulated models even in huge instanced stacks for close-up detail!
      if (!useInstanced || i < 4) {
        mesh = createItemModel(smallItem.id, i);
        mesh.scale.setScalar(renderVisualScale);
        mesh.position.copy(unrealPos);
        this.actorsRoot.add(mesh);
      }
      this.units.push({
        index: i,
        item: smallItem,
        mesh,
        useInstanced: useInstanced && i >= 4,
        unrealPos,
        unrealRot: new THREE.Euler(0, smallFirst ? 0 : -0.25, 0),
        baseScale: renderVisualScale,
        pos: unrealPos.clone(),
        rot: new THREE.Euler(0, smallFirst ? 0 : -0.25, 0),
        scaleVec: new THREE.Vector3(1, 1, 1),
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        appearDelay: Math.min(1.05, (i / Math.max(1, displayCount)) * 1.0)
      });
    }

    // Golden alignment light-bridge at exact height of Big Item
    const targetTopY = isSame ? exactCount * unitStepH : bigItem.height * sceneScale;
    this.buildHeightBridge(bigX, stackX, targetTopY);

    // If ratio is extreme (> 80x), place a foreground magnifying ring showing 1 tangible Small item close-up!
    if (rawRatio > 80) {
      this.buildForegroundMagnifier(smallItem);
    }

    this.sparkles.position.set(stackX, 0, 0);
  }

  setupWidthStage(bigItem, smallItem, isSame, smallFirst, attempt) {
    const rawRatio = isSame ? 6 + (attempt % 3) : bigItem.width / smallItem.width;
    const exactCount = Math.max(1, Math.round(rawRatio));
    const totalRealW = isSame ? smallItem.width * exactCount : bigItem.width;
    const targetRefW = 13.5;
    const sceneScale = targetRefW / Math.max(0.0005, totalRealW);
    this.sceneScale = sceneScale;

    const zBack = -Math.max(1.8, bigItem.depth * sceneScale * 0.65 + 0.9);
    const zFront = Math.max(1.4, smallItem.depth * sceneScale * 0.6 + 0.8);

    const bigModel = createItemModel(bigItem.id, 0);
    bigModel.scale.setScalar(sceneScale);
    bigModel.position.set(isSame ? -targetRefW * 0.58 : 0, 0, isSame ? 0 : zBack);
    this.actorsRoot.add(bigModel);
    this.bigActor = {
      mesh: bigModel,
      basePos: bigModel.position.clone(),
      baseScale: sceneScale,
      item: bigItem,
      dropOffset: smallFirst ? 6.0 : 0
    };

    const displayCount = Math.min(exactCount, 900);
    const spanW = isSame ? targetRefW : bigItem.width * sceneScale;
    const stepW = spanW / displayCount;
    const startX = -spanW * 0.5 + stepW * 0.5;
    const renderScale = Math.max(sceneScale, (stepW / smallItem.width) * 0.96);

    const useInstanced = displayCount > 60;
    if (useInstanced) {
      this.instancedMesh = createInstancedBatch(smallItem.id, displayCount);
      this.actorsRoot.add(this.instancedMesh);
    }

    for (let i = 0; i < displayCount; i++) {
      const unrealPos = new THREE.Vector3(startX + i * stepW, 0, isSame ? zFront : zFront);
      let mesh = null;
      if (!useInstanced || i < 3) {
        mesh = createItemModel(smallItem.id, i);
        mesh.scale.setScalar(renderScale);
        mesh.position.copy(unrealPos);
        this.actorsRoot.add(mesh);
      }
      this.units.push({
        index: i,
        item: smallItem,
        mesh,
        useInstanced: useInstanced && i >= 3,
        unrealPos,
        unrealRot: new THREE.Euler(0, 0, 0),
        baseScale: renderScale,
        pos: unrealPos.clone(),
        rot: new THREE.Euler(),
        scaleVec: new THREE.Vector3(1, 1, 1),
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        appearDelay: Math.min(1.0, (i / Math.max(1, displayCount)) * 0.95)
      });
    }

    // Visual span ribbon on the ground (no numbers—pure tactile ticks!)
    const barGeo = new THREE.BoxGeometry(spanW, 0.05, 0.16);
    const barMat = new THREE.MeshBasicMaterial({ color: '#ffd166' });
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.set(0, 0.03, zFront + Math.max(0.6, smallItem.depth * renderScale * 0.7));
    this.fxRoot.add(bar);
    this.sparkles.position.set(0, 0.2, zFront);
  }

  setupAreaStage(bigItem, smallItem, isSame, smallFirst, attempt) {
    const nxRaw = isSame ? 3 + (attempt % 2) : Math.max(1, Math.round(bigItem.width / smallItem.width));
    const nzRaw = isSame ? 3 + (attempt % 2) : Math.max(1, Math.round(bigItem.depth / smallItem.depth));

    // Cap grid at 38x38 = 1444 tiles while preserving aspect ratio visually
    const maxGrid = 38;
    const gridScaleDown = Math.max(1, Math.max(nxRaw, nzRaw) / maxGrid);
    const nx = Math.max(1, Math.round(nxRaw / gridScaleDown));
    const nz = Math.max(1, Math.round(nzRaw / gridScaleDown));

    const refSpan = Math.max(bigItem.width, bigItem.depth) * (isSame ? nx : 1);
    const sceneScale = 8.4 / Math.max(0.0005, refSpan);
    this.sceneScale = sceneScale;

    const matW = (isSame ? smallItem.width * nx : bigItem.width) * sceneScale;
    const matD = (isSame ? smallItem.depth * nz : bigItem.depth) * sceneScale;
    const offsetX = Math.max(5.2, matW * 0.62 + 1.8);

    const bigX = smallFirst ? offsetX * 0.85 : -offsetX * 0.85;
    const gridCenterX = smallFirst ? -offsetX * 0.65 : offsetX * 0.65;

    const bigModel = createItemModel(bigItem.id, 0);
    bigModel.scale.setScalar(sceneScale);
    bigModel.position.set(bigX, 0, 0);
    this.actorsRoot.add(bigModel);
    this.bigActor = {
      mesh: bigModel,
      basePos: bigModel.position.clone(),
      baseScale: sceneScale,
      item: bigItem,
      dropOffset: smallFirst ? 5.0 : 0
    };

    // Glowing footprint carpet showing exact floor area of Big Item
    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(matW, matD),
      new THREE.MeshBasicMaterial({
        color: '#ffe066',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide
      })
    );
    carpet.rotation.x = -Math.PI * 0.5;
    carpet.position.set(gridCenterX, 0.025, 0);
    this.fxRoot.add(carpet);

    const totalTiles = nx * nz;
    const useInstanced = totalTiles > 64;
    if (useInstanced) {
      this.instancedMesh = createInstancedBatch(smallItem.id, totalTiles);
      this.actorsRoot.add(this.instancedMesh);
    }

    const cellW = matW / nx;
    const cellD = matD / nz;
    const tileScale = sceneScale * gridScaleDown * 0.94;

    let idx = 0;
    for (let gz = 0; gz < nz; gz++) {
      for (let gx = 0; gx < nx; gx++) {
        const px = gridCenterX - matW * 0.5 + (gx + 0.5) * cellW;
        const pz = -matD * 0.5 + (gz + 0.5) * cellD;
        const unrealPos = new THREE.Vector3(px, 0, pz);
        let mesh = null;
        if (!useInstanced) {
          mesh = createItemModel(smallItem.id, idx);
          mesh.scale.setScalar(tileScale);
          mesh.position.copy(unrealPos);
          this.actorsRoot.add(mesh);
        }
        this.units.push({
          index: idx,
          item: smallItem,
          mesh,
          useInstanced,
          unrealPos,
          unrealRot: new THREE.Euler(0, 0, 0),
          baseScale: tileScale,
          pos: unrealPos.clone(),
          rot: new THREE.Euler(),
          scaleVec: new THREE.Vector3(1, 1, 1),
          vel: new THREE.Vector3(),
          angVel: new THREE.Vector3(),
          appearDelay: Math.min(1.05, (idx / Math.max(1, totalTiles)) * 1.0)
        });
        idx++;
      }
    }
    this.sparkles.position.set(gridCenterX, 0.2, 0);
  }

  setupVolumeStage(bigItem, smallItem, isSame, smallFirst, attempt) {
    const volBig = getMetricValue(bigItem, 'volume');
    const volSmall = Math.max(1e-12, getMetricValue(smallItem, 'volume'));
    const rawCount = isSame ? (attempt % 2 === 0 ? 12 : 27) : Math.max(1, Math.round(volBig / volSmall));

    const maxRefDim = Math.max(bigItem.height, bigItem.width, bigItem.depth) * (isSame ? 2.6 : 1);
    const sceneScale = 7.8 / Math.max(0.0005, maxRefDim);
    this.sceneScale = sceneScale;

    const boxW = (isSame ? smallItem.width * 3 : bigItem.width * 0.82) * sceneScale;
    const boxH = (isSame ? smallItem.height * 3 : bigItem.height * 0.92) * sceneScale;
    const boxD = (isSame ? smallItem.depth * 3 : bigItem.depth * 0.82) * sceneScale;
    const offsetX = Math.max(4.8, boxW * 0.72 + 2.0);

    const bigX = smallFirst ? offsetX * 0.82 : -offsetX * 0.82;
    const vesselX = smallFirst ? -offsetX * 0.72 : offsetX * 0.72;

    const bigModel = createItemModel(bigItem.id, 0);
    bigModel.scale.setScalar(sceneScale);
    bigModel.position.set(bigX, 0, 0);
    this.actorsRoot.add(bigModel);
    this.bigActor = {
      mesh: bigModel,
      basePos: bigModel.position.clone(),
      baseScale: sceneScale,
      item: bigItem,
      dropOffset: smallFirst ? 5.5 : 0
    };

    // Translucent magic glass specimen container (vanishes when Magic Star turns OFF!)
    const vesselGeo = new THREE.BoxGeometry(boxW, boxH, boxD);
    const vesselMat = new THREE.MeshPhysicalMaterial({
      color: '#caf0f8',
      roughness: 0.06,
      transmission: 0.84,
      ior: 1.45,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const vessel = new THREE.Mesh(vesselGeo, vesselMat);
    vessel.position.set(vesselX, boxH * 0.5, 0);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(vesselGeo),
      new THREE.LineBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.8 })
    );
    vessel.add(edges);
    this.fxRoot.add(vessel);
    this.measureGuide = vessel;

    const displayCount = Math.min(rawCount, 1331); // up to 11x11x11 3D lattice!
    const sideN = Math.max(1, Math.ceil(Math.cbrt(displayCount)));
    const ny = Math.max(1, Math.ceil(displayCount / (sideN * sideN)));
    const useInstanced = displayCount > 55;
    if (useInstanced) {
      this.instancedMesh = createInstancedBatch(smallItem.id, displayCount);
      this.actorsRoot.add(this.instancedMesh);
    }

    const cellW = boxW / sideN;
    const cellH = boxH / ny;
    const cellD = boxD / sideN;
    const unitFitScale = Math.min(
      cellW / smallItem.width,
      cellH / smallItem.height,
      cellD / smallItem.depth
    ) * 0.9;

    for (let i = 0; i < displayCount; i++) {
      const layer = Math.floor(i / (sideN * sideN));
      const rem = i % (sideN * sideN);
      const gx = rem % sideN;
      const gz = Math.floor(rem / sideN);

      const px = vesselX - boxW * 0.5 + (gx + 0.5) * cellW;
      const py = layer * cellH;
      const pz = -boxD * 0.5 + (gz + 0.5) * cellD;
      const unrealPos = new THREE.Vector3(px, py, pz);

      let mesh = null;
      if (!useInstanced) {
        mesh = createItemModel(smallItem.id, i);
        mesh.scale.setScalar(unitFitScale);
        mesh.position.copy(unrealPos);
        this.actorsRoot.add(mesh);
      }
      this.units.push({
        index: i,
        item: smallItem,
        mesh,
        useInstanced,
        unrealPos,
        unrealRot: new THREE.Euler(0, (i % 4) * 0.3, 0),
        baseScale: unitFitScale,
        pos: unrealPos.clone(),
        rot: new THREE.Euler(0, (i % 4) * 0.3, 0),
        scaleVec: new THREE.Vector3(1, 1, 1),
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        appearDelay: Math.min(1.1, (i / Math.max(1, displayCount)) * 1.05)
      });
    }
    this.sparkles.position.set(vesselX, 0, 0);
  }

  buildHeightBridge(x1, x2, topY) {
    const span = Math.abs(x2 - x1);
    const midX = (x1 + x2) * 0.5;
    const group = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, span, 12),
      new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.85 })
    );
    beam.rotation.z = Math.PI * 0.5;
    beam.position.set(midX, topY, 0);
    group.add(beam);

    for (const px of [x1, x2]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.04, 8, 24),
        new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.75 })
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(px, topY, 0);
      group.add(ring);
    }
    this.fxRoot.add(group);
    this.measureGuide = group;
  }

  buildForegroundMagnifier(smallItem) {
    // Tangible 1-item foreground pedestal so microscopic items still have close-up presence!
    const magGroup = new THREE.Group();
    magGroup.position.set(0, 0.55, 6.2);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.08, 0.22, 28),
      new THREE.MeshPhysicalMaterial({ color: '#fff8eb', roughness: 0.3, clearcoat: 0.7 })
    );
    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.02, 0.06, 10, 32),
      new THREE.MeshPhysicalMaterial({ color: '#ffd166', metalness: 0.75, roughness: 0.2 })
    );
    goldRing.rotation.x = Math.PI * 0.5;
    goldRing.position.y = 0.1;

    const heroSmall = createItemModel(smallItem.id, 0);
    const heroScale = 1.05 / Math.max(0.0005, Math.max(smallItem.height, smallItem.width));
    heroSmall.scale.setScalar(heroScale);
    heroSmall.position.y = 0.12;

    magGroup.add(pad, goldRing, heroSmall);
    this.fxRoot.add(magGroup);
  }

  configureCameraForStage(isOpening = false) {
    const r = this.currentStyle.render;
    const p = this.perspective;
    const { smallFirst } = this.comparisonMeta;
    this.camGoalFov = r.fov;

    if (p === 'area') {
      // Overhead diorama angle ("俯瞰")
      this.camGoalTarget.set(0, 0.8, 0);
      this.camGoalPos.set(0, 15.5, 11.2);
    } else if (p === 'width') {
      const dist = r.fov < 32 ? 29 : 18.5;
      this.camGoalTarget.set(0, 2.2, 0);
      this.camGoalPos.set(smallFirst ? -2.2 : 1.5, 3.6, dist);
    } else if (p === 'volume') {
      this.camGoalTarget.set(0, 3.2, 0);
      this.camGoalPos.set(3.5, 9.8, 16.5);
    } else {
      // Height perspective: adapt to low-angle bug's-eye / over-the-shoulder / telephoto / standard!
      const dist = r.fov < 30 ? 31.0 : (r.fov > 55 ? 14.5 : 17.8);
      this.camGoalTarget.set(0, 4.4, 0);
      if (smallFirst) {
        // Over-the-shoulder from Small's side looking up toward Big!
        this.camGoalPos.set(-3.8, 2.4, dist * 0.94);
      } else if (r.fov > 55) {
        // Wide low-angle ("虫の視点" + "広角")
        this.camGoalPos.set(1.8, 2.1, dist);
      } else {
        this.camGoalPos.set(0.8, 4.2, dist);
      }

      if (isOpening) {
        // Opening dramatic sweep starts low at human eye-level, then rises to show the entire tower!
        this.camera.position.set(3.2, 1.3, 9.5);
        this.controls.target.set(1.2, 2.2, 0);
      }
    }
  }

  toggleZoomPeek() {
    this.zoomCloseMode = !this.zoomCloseMode;
    if (this.zoomCloseMode) {
      const focusX = this.units[0] ? this.units[0].unrealPos.x : 0;
      const focusH = this.units[0] ? Math.min(2.4, Math.max(0.6, this.units[0].item.height * this.units[0].baseScale)) : 1.2;
      this.camGoalTarget.set(focusX * 0.7, focusH * 0.85, 0);
      this.camGoalPos.set(focusX * 0.7 + 1.2, focusH * 1.15 + 0.4, 5.2);
    } else {
      this.configureCameraForStage(false);
    }
    return this.zoomCloseMode;
  }

  toggleMagicReality() {
    if (this.magicOn) {
      this.triggerReality();
    } else {
      this.restoreMagic();
    }
    return this.magicOn;
  }

  triggerReality() {
    this.magicOn = false;
    this.realityTime = 0;
    this.rewindTime = -1;

    const { pairKey, smallItem, bigItem, smallFirst } = this.comparisonMeta;
    const nextAttempt = (this.attemptMap.get(pairKey) || 0) + 1;
    this.attemptMap.set(pairKey, nextAttempt);
    const variant = (nextAttempt - 1) % 3;
    this.currentVariant = variant;

    sound.playMagicStar(true);
    setTimeout(() => {
      if (!this.magicOn) {
        sound.playRealityReaction(smallItem.soundType);
      }
    }, 360);

    if (this.measureGuide) {
      this.measureGuide.visible = false;
    }

    const matType = smallItem.materialType;
    const total = this.units.length;

    // Spawn material-specific stage FX (water puddle, cushions, cotton puffs, snowdrifts)
    this.spawnRealityStageFX(matType, smallItem, bigItem, smallFirst, variant);

    // Initialize per-unit physical impulses according to material, perspective, order & variant!
    for (let i = 0; i < total; i++) {
      const u = this.units[i];
      const normI = i / Math.max(1, total - 1);
      const ang = (i * 2.39996) + variant * 2.1; // Golden angle spread + repeat variation

      u.vel.set(0, 0, 0);
      u.angVel.set(0, 0, 0);
      u.settled = false;

      if (matType === 'liquid') {
        const speed = 2.5 + (i % 5) * 0.9;
        u.vel.set(Math.cos(ang) * speed, 1.8 + normI * 1.5, Math.sin(ang) * speed);
      } else if (matType === 'bubble') {
        u.vel.set(
          Math.cos(ang) * (0.8 + (i % 3) * 0.4),
          2.2 + (i % 5) * 0.65,
          Math.sin(ang) * (0.8 + (i % 3) * 0.4)
        );
      } else if (matType === 'human_adult' || matType === 'human_child') {
        // Bottom people show comic grumpy steam puffs first!
        if (u.mesh && u.mesh.userData.parts.angry && i < Math.max(1, Math.ceil(total * 0.25))) {
          u.mesh.userData.parts.angry.visible = true;
        }
        // Variant 0: Domino arc; Variant 1: Pinwheel fan-out; Variant 2: Alternating hop-scatter
        const dirAng = variant === 0
          ? (smallFirst ? -0.35 : 0.35) + normI * 0.4
          : variant === 1
            ? normI * Math.PI * 2
            : (i % 2 === 0 ? 0.2 : Math.PI - 0.2);
        const push = (1.6 + normI * 4.8) * (this.perspective === 'height' ? 1.0 : 0.55);
        u.vel.set(Math.cos(dirAng) * push, 1.4 + normI * 1.2, Math.sin(dirAng) * push * 0.8);
        u.angVel.set(Math.sin(dirAng) * 2.2, 0.8, -Math.cos(dirAng) * 2.6);
      } else if (matType === 'animal_agile' || matType === 'animal_bouncy' || matType === 'animal_friendly') {
        // Cats, bunnies, dogs leap down nimbly & scamper!
        const towardsBig = smallFirst && (bigItem.id === 'car' || bigItem.id === 'house' || bigItem.id === 'pillow');
        const targetAng = towardsBig ? 0.15 + (i % 5 - 2) * 0.18 : ang;
        const leap = matType === 'animal_bouncy' ? 5.2 : 3.8;
        u.vel.set(Math.cos(targetAng) * leap, 3.8 + (i % 3) * 1.1, Math.sin(targetAng) * leap);
      } else if (matType === 'jiggly' || matType === 'soft_fruit') {
        const slip = 1.4 + normI * 3.5;
        u.vel.set(Math.cos(ang) * slip, 0.5, Math.sin(ang) * slip);
        u.angVel.set(Math.sin(ang) * 1.8, 0, -Math.cos(ang) * 1.8);
      } else if (matType === 'bouncy' || matType === 'glass_round' || matType === 'crisp_round' || matType === 'crystal_candy' || matType === 'granular_hard' || matType === 'melon_split') {
        const roll = 3.2 + (i % 7) * 0.85 + normI * 2.4;
        u.vel.set(Math.cos(ang) * roll, 2.2 + (i % 4) * 0.9, Math.sin(ang) * roll);
        u.angVel.set(Math.sin(ang) * 5.5, 2.0, -Math.cos(ang) * 5.5);
      } else if (matType === 'aero_giant') {
        // Planes glide forward across the sky in formation!
        u.vel.set(7.5 + (i % 3) * 1.8, 0.8 + (i % 2) * 0.6, (i % 3 - 1) * 1.6);
      } else {
        // Heavy vehicles, elephants, dinosaurs, buildings, snowmen, pillows
        const tipDir = variant === 0 ? 1 : variant === 1 ? -1 : (i % 2 === 0 ? 1 : -1);
        const slide = 1.2 + normI * 3.6;
        u.vel.set(tipDir * slide * 0.85 + Math.cos(ang) * 1.2, 0.4, Math.sin(ang) * 1.8);
        u.angVel.set(Math.sin(ang) * 1.4, 0.3, -tipDir * (1.2 + normI * 1.4));
      }
    }

    if (this.callbacks.onStageChange) {
      this.callbacks.onStageChange({
        magicOn: this.magicOn,
        style: this.currentStyle,
        meta: this.comparisonMeta,
        unitCount: this.units.length,
        flips: this.getPerspectiveFlipHints(this.firstId, this.secondId)
      });
    }
  }

  spawnRealityStageFX(matType, smallItem, bigItem, smallFirst, variant) {
    const center = this.units[0] ? this.units[0].unrealPos.clone() : new THREE.Vector3();
    center.y = 0.03;

    if (matType === 'liquid' || smallItem.id === 'water' || bigItem.id === 'whale') {
      // Expanding glistening unified water puddle + splash ring ("ビシャーと水が一体化する")
      const puddleMat = new THREE.MeshPhysicalMaterial({
        color: '#2ec4ff',
        roughness: 0.03,
        transmission: 0.85,
        ior: 1.333,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88
      });
      const puddle = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.05, 0.08, 36), puddleMat);
      puddle.position.set(center.x, 0.04, center.z);
      puddle.scale.set(0.1, 1, 0.1);
      this.fxRoot.add(puddle);
      this.fxItems.push({ kind: 'puddle', mesh: puddle, maxR: 5.8 + (variant % 2) * 1.4 });
    }

    if (matType === 'human_adult' || matType === 'human_child') {
      // Gentle pastel safety cushions appear on the turf so every tumble is soft & funny!
      const matCols = ['#ffccd5', '#bde0fe', '#fdffb6', '#caffbf'];
      for (let c = 0; c < 4; c++) {
        const ang = (c / 4) * Math.PI * 2 + 0.4;
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(1.35, 1.45, 0.24, 20),
          new THREE.MeshPhysicalMaterial({ color: matCols[c], roughness: 0.75, sheen: 0.8 })
        );
        pad.position.set(center.x + Math.cos(ang) * 2.2, 0.12, center.z + Math.sin(ang) * 1.8);
        pad.receiveShadow = true;
        this.fxRoot.add(pad);
      }
    }

    if (smallItem.mass >= 250 || bigItem.mass >= 2500) {
      // Heavy ground shockwave dust ring!
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.9, 0.18, 10, 28),
        new THREE.MeshBasicMaterial({ color: '#e6ccb2', transparent: true, opacity: 0.75 })
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(center.x, 0.08, center.z);
      this.fxRoot.add(ring);
      this.fxItems.push({ kind: 'dustRing', mesh: ring });
    }
  }

  restoreMagic() {
    this.magicOn = true;
    this.rewindTime = 0;
    sound.playMagicStar(false);

    while (this.fxRoot.children.length > 0) {
      const child = this.fxRoot.children[0];
      this.fxRoot.remove(child);
    }
    this.fxItems = [];
    if (this.measureGuide) {
      this.fxRoot.add(this.measureGuide);
      this.measureGuide.visible = true;
    }

    for (const u of this.units) {
      u.rewindStartPos = u.pos.clone();
      u.rewindStartRot = u.rot.clone();
      u.rewindStartScale = u.scaleVec.clone();
      if (u.mesh) {
        const parts = u.mesh.userData.parts;
        if (parts.angry) parts.angry.visible = false;
        if (parts.whole) parts.whole.visible = true;
        if (parts.slices) parts.slices.visible = false;
      }
    }

    if (this.callbacks.onStageChange) {
      this.callbacks.onStageChange({
        magicOn: this.magicOn,
        style: this.currentStyle,
        meta: this.comparisonMeta,
        unitCount: this.units.length,
        flips: this.getPerspectiveFlipHints(this.firstId, this.secondId)
      });
    }
  }

  update() {
    const rawDt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += rawDt;
    this.stageTime += rawDt;

    // Support "ストップモーション風" (12fps tactile quantized animation!) while keeping camera smooth
    const stopFps = this.currentStyle?.render?.stopMotionFps || 0;
    const animTime = stopFps > 0 ? Math.floor(this.elapsed * stopFps) / stopFps : this.elapsed;

    this.env.update(this.elapsed);
    this.updateBigActor(rawDt, animTime);
    this.updateUnits(rawDt, animTime);
    this.updateFX(rawDt);
    this.updateCamera(rawDt);

    this.env.render(this.camera);
  }

  updateBigActor(dt, animTime) {
    if (!this.bigActor) return;
    const { mesh, basePos, item } = this.bigActor;
    const parts = mesh.userData.parts;

    // Arrival drop when Small was chosen first ("Small -> Big" dramatic entrance!)
    if (this.bigActor.dropOffset > 0.001) {
      this.bigActor.dropOffset = Math.max(0, this.bigActor.dropOffset - dt * 18);
      if (this.bigActor.dropOffset === 0 && item.mass > 20) {
        this.cameraShake = Math.min(0.45, Math.log10(item.mass + 10) * 0.1);
      }
    }
    mesh.position.copy(basePos);
    mesh.position.y += this.bigActor.dropOffset;

    // Idle breathing & secondary motion on Big Item ("アイドルモーション" + "二次運動")
    if (parts.tail) {
      parts.tail.rotation.y = Math.sin(animTime * 3.2) * 0.24;
    }
    if (parts.secondary) {
      if (item.id === 'whale') {
        const spoutPulse = !this.magicOn ? 1.45 + Math.sin(animTime * 8) * 0.35 : 0.75 + Math.sin(animTime * 2.5) * 0.2;
        parts.secondary.scale.set(spoutPulse * 0.8, spoutPulse, spoutPulse * 0.8);
      } else if (item.id === 'elephant') {
        parts.secondary.rotation.z = (!this.magicOn ? 0.55 : 0.12) + Math.sin(animTime * 2.2) * 0.18;
      } else {
        parts.secondary.rotation.z = Math.sin(animTime * 2.0) * 0.08;
      }
    }
    if (parts.jiggle) {
      if (item.id === 'dome' && !this.magicOn) {
        // Tokyo Dome air-supported membrane trampoline bounce!
        const bounce = 1 + Math.sin(this.realityTime * 11) * Math.exp(-this.realityTime * 1.4) * 0.28;
        parts.jiggle.scale.set(1 / Math.sqrt(bounce), bounce, 1 / Math.sqrt(bounce));
      } else {
        const idle = 1 + Math.sin(animTime * 3.0) * 0.02;
        parts.jiggle.scale.set(1, idle, 1);
      }
    }
    // Comical T-Rex sneeze rock & bespoke pair reactions in Reality mode!
    const smallId = this.comparisonMeta?.smallItem?.id;
    if (item.id === 'trex' && !this.magicOn && this.realityTime > 0.3) {
      const rock = Math.sin((this.realityTime - 0.3) * 7) * Math.exp(-(this.realityTime - 0.3) * 1.8) * 0.32;
      mesh.rotation.z = rock;
    } else if (item.id === 'cat' && smallId === 'water' && !this.magicOn) {
      // Cat jumps comically high when water splashes!
      const hop = Math.abs(Math.sin(this.realityTime * 6.5)) * Math.exp(-this.realityTime * 0.7) * 2.1;
      mesh.position.y += hop;
    } else if (item.id === 'snowman' && smallId === 'water' && !this.magicOn) {
      // Snowman slumps gently in water!
      const melt = Math.min(1, this.realityTime * 0.8);
      const bs = this.bigActor.baseScale;
      mesh.scale.set(bs * (1 + melt * 0.28), bs * (1 - melt * 0.36), bs * (1 + melt * 0.28));
    } else if ((item.id === 'adult' || item.id === 'girl') && !this.magicOn && parts.arms) {
      for (const [ai, arm] of parts.arms.entries()) {
        arm.rotation.z = (ai === 0 ? -0.9 : 0.9) + Math.sin(animTime * 7) * 0.3;
      }
    } else if (this.magicOn) {
      mesh.rotation.z *= 0.88;
      mesh.scale.setScalar(this.bigActor.baseScale);
    }
  }

  updateUnits(dt, animTime) {
    const dummy = new THREE.Object3D();

    if (this.magicOn) {
      this.sparkleMat.opacity = THREE.MathUtils.lerp(this.sparkleMat.opacity, 0.82, 0.08);
      this.sparkles.rotation.y = this.elapsed * 0.55;

      const rewinding = this.rewindTime >= 0 && this.rewindTime < 0.65;
      if (rewinding) this.rewindTime += dt;

      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        let popScale = 1;

        if (rewinding && u.rewindStartPos) {
          const t = Math.min(1, this.rewindTime / 0.62);
          const ease = 1 - Math.pow(1 - t, 3);
          u.pos.lerpVectors(u.rewindStartPos, u.unrealPos, ease);
          u.pos.y += Math.sin(t * Math.PI) * 1.3;
          u.rot.x = THREE.MathUtils.lerp(u.rewindStartRot.x, u.unrealRot.x, ease);
          u.rot.y = THREE.MathUtils.lerp(u.rewindStartRot.y, u.unrealRot.y, ease);
          u.rot.z = THREE.MathUtils.lerp(u.rewindStartRot.z, u.unrealRot.z, ease);
          u.scaleVec.lerpVectors(u.rewindStartScale, new THREE.Vector3(1, 1, 1), ease);
        } else {
          // Initial assembly pop-in with anticipation & follow-through!
          const localT = (this.stageTime - u.appearDelay) / 0.24;
          if (localT <= 0) {
            popScale = 0.0001;
          } else if (localT < 1) {
            popScale = 1 + Math.sin(localT * Math.PI * 1.5) * 0.22;
            const soundBucket = Math.floor((i / Math.max(1, this.units.length)) * 12);
            if (soundBucket > this.lastSoundStep) {
              this.lastSoundStep = soundBucket;
              sound.playStackStep(soundBucket, 12);
            }
          }
          u.pos.copy(u.unrealPos);
          // Subtle magical hover sway in Unreal mode
          if (this.perspective === 'height' && i > 0) {
            u.pos.x += Math.sin(animTime * 2.1 + i * 0.35) * 0.035 * Math.min(4, i * 0.2);
          }
          u.rot.copy(u.unrealRot);
          u.scaleVec.set(popScale, popScale, popScale);
        }

        this.applyUnitTransform(u, dummy, animTime, true);
      }
    } else {
      // REALITY MODE ("非現実 -> 現実"!)
      this.realityTime += dt;
      this.sparkleMat.opacity = THREE.MathUtils.lerp(this.sparkleMat.opacity, 0.0, 0.15);

      const anticipationPhase = this.realityTime < 0.42;

      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        const matType = u.item.materialType;

        if (anticipationPhase) {
          // Phase 1: Comedic Anticipation ("予備動作" — wobble, quiver, angry bottom person!)
          const wobble = Math.sin(this.realityTime * 28 + i * 0.7) * 0.14 * Math.min(2.5, (i + 1) * 0.35);
          u.pos.copy(u.unrealPos);
          u.pos.x += wobble;
          u.rot.z = wobble * 0.85;
          if (matType === 'human_adult' || matType === 'human_child') {
            if (u.mesh && u.mesh.userData.parts.arms && i === 0) {
              // Bottom person waves arms angrily upward at the stack above!
              for (const [ai, arm] of u.mesh.userData.parts.arms.entries()) {
                arm.rotation.z = (ai === 0 ? -2.4 : 2.4) + Math.sin(this.realityTime * 32) * 0.35;
              }
            }
          }
        } else {
          // Phase 2: Full Reality Physics per Material!
          this.stepUnitRealityPhysics(u, dt, animTime);
        }

        this.applyUnitTransform(u, dummy, animTime, false);
      }
    }

    if (this.instancedMesh) {
      this.instancedMesh.instanceMatrix.needsUpdate = true;
    }
  }

  stepUnitRealityPhysics(u, dt, animTime) {
    const matType = u.item.materialType;
    const unitRadius = Math.max(0.06, u.item.height * u.baseScale * 0.45);

    if (matType === 'liquid') {
      // Water loses magic cohesion and splashes flat into the unified puddle!
      u.vel.y -= 18 * dt;
      u.pos.addScaledVector(u.vel, dt);
      if (u.pos.y <= 0.03) {
        u.pos.y = 0.03;
        u.vel.y = 0;
        u.vel.x *= 0.88;
        u.vel.z *= 0.88;
        u.scaleVec.x = THREE.MathUtils.lerp(u.scaleVec.x, 2.4, 0.14);
        u.scaleVec.z = THREE.MathUtils.lerp(u.scaleVec.z, 2.4, 0.14);
        u.scaleVec.y = THREE.MathUtils.lerp(u.scaleVec.y, 0.12, 0.18);
      }
    } else if (matType === 'bubble') {
      // Soap bubbles drift skyward, swaying & occasionally popping!
      u.pos.addScaledVector(u.vel, dt);
      u.pos.x += Math.sin(animTime * 2.5 + u.index) * dt * 0.9;
      const popThreshold = 1.6 + (u.index % 7) * 0.45;
      if (this.realityTime > popThreshold && u.index % 2 === 0) {
        u.scaleVec.multiplyScalar(0.75);
      } else {
        const wobble = 1 + Math.sin(animTime * 7 + u.index) * 0.08;
        u.scaleVec.set(wobble, 2 - wobble, wobble);
      }
    } else if (matType === 'aero_giant') {
      // Airplanes bank smoothly forward into flight!
      u.pos.addScaledVector(u.vel, dt);
      u.rot.z = 0.14;
      u.rot.x = Math.sin(animTime * 2 + u.index) * 0.1;
    } else if (matType === 'soft_fabric' || matType === 'snow') {
      // Pillows compress pancake-flat under weight; snowmen slump softly!
      u.vel.y -= 15 * dt;
      u.pos.addScaledVector(u.vel, dt);
      const stackFloor = u.index * unitRadius * 0.28;
      if (u.pos.y <= stackFloor) {
        u.pos.y = stackFloor;
        u.vel.set(0, 0, 0);
        const squish = matType === 'soft_fabric' ? 0.28 : 0.48;
        u.scaleVec.y = THREE.MathUtils.lerp(u.scaleVec.y, squish, 0.16);
        u.scaleVec.x = THREE.MathUtils.lerp(u.scaleVec.x, 1.38, 0.16);
        u.scaleVec.z = THREE.MathUtils.lerp(u.scaleVec.z, 1.38, 0.16);
      }
    } else if (matType === 'jiggly' || matType === 'soft_fruit') {
      // Pudding & strawberries squish + jiggle wildly!
      u.vel.y -= 17 * dt;
      u.pos.addScaledVector(u.vel, dt);
      if (u.pos.y <= 0) {
        u.pos.y = 0;
        u.vel.y *= -0.25;
        u.vel.x *= 0.9;
        u.vel.z *= 0.9;
      }
      const jig = Math.sin(this.realityTime * 22 + u.index) * Math.exp(-this.realityTime * 0.9) * 0.28;
      const baseSquish = u.index === 0 ? 0.56 : 0.78;
      u.scaleVec.set((1 / Math.sqrt(baseSquish)) + jig, Math.max(0.25, baseSquish - jig * 0.7), (1 / Math.sqrt(baseSquish)) + jig);
    } else if (matType === 'animal_agile' || matType === 'animal_bouncy' || matType === 'animal_friendly') {
      // Cats, bunnies, dogs land on their feet and hop/trot around happily!
      u.vel.y -= 19 * dt;
      u.pos.addScaledVector(u.vel, dt);
      if (u.pos.y <= 0) {
        u.pos.y = 0;
        if (matType === 'animal_bouncy') {
          // Bunnies keep hopping gently!
          u.vel.y = 3.6;
          u.vel.x *= 0.78;
          u.vel.z *= 0.78;
        } else {
          u.vel.y = 0;
          // Trot in cheerful gentle arcs
          const trotAng = animTime * 1.4 + u.index * 1.3;
          u.vel.x = Math.cos(trotAng) * 1.1;
          u.vel.z = Math.sin(trotAng) * 1.1;
          u.rot.y = -trotAng;
        }
      }
      u.rot.x *= 0.85;
      u.rot.z *= 0.85;
    } else {
      // Rigid, bouncy, round, melon, human, heavy vehicles & giant beasts!
      const gravity = u.item.mass > 100 ? 24 : 18.5;
      u.vel.y -= gravity * dt;
      u.pos.addScaledVector(u.vel, dt);
      u.rot.x += u.angVel.x * dt;
      u.rot.y += u.angVel.y * dt;
      u.rot.z += u.angVel.z * dt;

      //Heavy sinking into soft earth slightly!
      const groundY = u.item.mass >= 800 ? -0.14 : 0;

      if (u.pos.y <= groundY) {
        if (u.vel.y < -2.5 && u.item.mass >= 200 && u.index < 3) {
          this.cameraShake = Math.max(this.cameraShake, 0.28);
        }
        u.pos.y = groundY;

        const restitution = matType === 'bouncy' ? 0.76
          : (matType === 'glass_round' || matType === 'crisp_round' || matType === 'crystal_candy') ? 0.58
            : (matType === 'human_adult' || matType === 'human_child') ? 0.42
              : 0.22;

        if (Math.abs(u.vel.y) > 0.8) {
          u.vel.y = -u.vel.y * restitution;
        } else {
          u.vel.y = 0;
        }

        const friction = (matType === 'glass_round' || matType === 'crisp_round' || matType === 'bouncy') ? 0.97 : 0.86;
        u.vel.x *= friction;
        u.vel.z *= friction;
        u.angVel.multiplyScalar(friction * 0.94);

        // Watermelon splits cleanly into cheerful picnic slices on landing!
        if (matType === 'melon_split' && u.mesh) {
          const parts = u.mesh.userData.parts;
          if (parts.whole && parts.slices) {
            parts.whole.visible = false;
            parts.slices.visible = true;
            u.rot.set(0, u.rot.y, 0);
            u.vel.multiplyScalar(0.5);
          }
        }

        // Humans settle sitting upright gently on cushions rather than face-down!
        if ((matType === 'human_adult' || matType === 'human_child') && Math.hypot(u.vel.x, u.vel.z) < 0.8) {
          u.rot.x *= 0.84;
          u.rot.z *= 0.84;
          if (u.mesh && u.mesh.userData.parts.arms) {
            for (const [ai, arm] of u.mesh.userData.parts.arms.entries()) {
              arm.rotation.z = (ai === 0 ? -0.6 : 0.6) + Math.sin(animTime * 5 + u.index) * 0.25;
            }
          }
        }
      }
    }
  }

  applyUnitTransform(u, dummy, animTime, isMagic) {
    const s = u.baseScale;
    if (u.mesh) {
      u.mesh.position.copy(u.pos);
      u.mesh.rotation.copy(u.rot);
      u.mesh.scale.set(s * u.scaleVec.x, s * u.scaleVec.y, s * u.scaleVec.z);

      // Secondary idle motion on articulated unit parts
      const parts = u.mesh.userData.parts;
      if (parts.tail) {
        parts.tail.rotation.y = Math.sin(animTime * (isMagic ? 3.5 : 8.0) + u.index) * 0.3;
      }
      if (parts.wheels && !isMagic) {
        const spin = this.realityTime * 5.0;
        for (const w of parts.wheels) w.rotation.z = -spin;
      }
    }
    if (this.instancedMesh) {
      if (u.useInstanced) {
        dummy.position.copy(u.pos);
        dummy.rotation.copy(u.rot);
        dummy.scale.set(s * u.scaleVec.x, s * u.scaleVec.y, s * u.scaleVec.z);
      } else {
        dummy.position.set(0, -999, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      this.instancedMesh.setMatrixAt(u.index, dummy.matrix);
    }
  }

  updateFX(dt) {
    for (const fx of this.fxItems) {
      if (fx.kind === 'puddle') {
        const cur = fx.mesh.scale.x;
        const next = THREE.MathUtils.lerp(cur, fx.maxR, dt * 3.5);
        fx.mesh.scale.set(next, 1, next);
      } else if (fx.kind === 'dustRing') {
        fx.mesh.scale.addScalar(dt * 6.5);
        fx.mesh.material.opacity = Math.max(0, fx.mesh.material.opacity - dt * 1.1);
      }
    }
  }

  updateCamera(dt) {
    const r = this.currentStyle?.render;
    const nowSec = performance.now() * 0.001;
    const recentlyTouched = this.userInteracting || (nowSec - this.lastUserTouch < 2.8);

    if (!recentlyTouched) {
      let goalX = this.camGoalPos.x;
      let goalY = this.camGoalPos.y;
      let goalZ = this.camGoalPos.z;

      // Drone aerial orbit ("ドローン空撮") gently glides around monumental stacks!
      if (r?.droneSweep && !this.zoomCloseMode) {
        const sweepAng = Math.sin(this.elapsed * 0.28) * 0.36;
        const radius = Math.hypot(goalX, goalZ);
        goalX = Math.sin(sweepAng) * radius;
        goalZ = Math.cos(sweepAng) * radius;
      }

      // Organic handheld breathing ("手持ち感")
      if (r?.handheldAmount > 0) {
        const hh = r.handheldAmount * 0.14;
        goalX += Math.sin(this.elapsed * 1.7) * hh;
        goalY += Math.cos(this.elapsed * 2.3) * hh * 0.8;
      }

      // Impact tremor when heavy objects thud!
      if (this.cameraShake > 0.001) {
        goalX += (Math.random() - 0.5) * this.cameraShake;
        goalY += (Math.random() - 0.5) * this.cameraShake;
        this.cameraShake *= 0.86;
      }

      this.camera.position.lerp(new THREE.Vector3(goalX, goalY, goalZ), 1 - Math.pow(0.03, dt));
      this.controls.target.lerp(this.camGoalTarget, 1 - Math.pow(0.03, dt));
    }

    if (Math.abs(this.camera.fov - this.camGoalFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.camGoalFov, 0.08);
      this.camera.updateProjectionMatrix();
    }

    this.controls.update();
  }
}
