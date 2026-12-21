import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

export class Stage {
  constructor(scene) {
    this.scene = scene;
    this.mode = 'folded'; // 'folded' | 'glass'
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this._buildLights();
    this._buildFloor();
    this._buildFoldedBack();
  }

  _buildLights() {
    // Soft ambient fill
    const hemi = new THREE.HemisphereLight(0xdce6ff, 0x1a1e28, 0.9);
    this.scene.add(hemi);

    // Main studio key light (top-right-front, matching reference photo)
    const keyLight = new THREE.DirectionalLight(0xfff8f0, 2.5);
    keyLight.position.set(2.4, 4.5, 2.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    const d = 2.6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 4;
    this.scene.add(keyLight);

    // Cool cyan/blue rim light from back-left for 3D separation
    const rimLight = new THREE.DirectionalLight(0x6ecbff, 1.15);
    rimLight.position.set(-2.6, 2.4, -2.2);
    this.scene.add(rimLight);

    // Subtle warm bounce from front-left
    const fillLight = new THREE.PointLight(0xffd8c2, 0.7, 8);
    fillLight.position.set(-2.0, 1.1, 2.2);
    this.scene.add(fillLight);
  }

  _buildFloor() {
    const floorGeo = new THREE.PlaneGeometry(14, 14);

    // Real-time planar mirror reflector
    this.reflector = new Reflector(floorGeo, {
      clipBias: 0.003,
      textureWidth: Math.min(1024, window.innerWidth * window.devicePixelRatio),
      textureHeight: Math.min(1024, window.innerHeight * window.devicePixelRatio),
      color: 0x3b404c,
    });
    this.reflector.rotation.x = -Math.PI / 2;
    this.reflector.position.y = -0.002;
    this.group.add(this.reflector);

    // Tinted glossy glass surface over reflector to catch shadows & soften reflection
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e222b,
      transparent: true,
      opacity: 0.62,
      roughness: 0.16,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    this.glassFloor = new THREE.Mesh(floorGeo, glassMat);
    this.glassFloor.rotation.x = -Math.PI / 2;
    this.glassFloor.position.y = 0;
    this.glassFloor.receiveShadow = true;
    this.group.add(this.glassFloor);
  }

  _buildFoldedBack() {
    this.foldedGroup = new THREE.Group();
    this.group.add(this.foldedGroup);

    // Angled back screen panel (like half-folded Samsung Fold)
    const backGeo = new THREE.PlaneGeometry(14, 5.5);
    const backMat = new THREE.MeshPhysicalMaterial({
      color: 0x222630,
      roughness: 0.24,
      metalness: 0.22,
      clearcoat: 0.75,
      clearcoatRoughness: 0.18,
    });
    const backPanel = new THREE.Mesh(backGeo, backMat);
    backPanel.position.set(0, 2.45, -1.55);
    backPanel.rotation.x = -0.16;
    backPanel.receiveShadow = true;
    this.foldedGroup.add(backPanel);

    // Subtle fold crease highlight line
    const creaseGeo = new THREE.PlaneGeometry(14, 0.035);
    const creaseMat = new THREE.MeshBasicMaterial({
      color: 0x454c5c,
      transparent: true,
      opacity: 0.55,
    });
    const crease = new THREE.Mesh(creaseGeo, creaseMat);
    crease.position.set(0, 0.01, -1.12);
    crease.rotation.x = -Math.PI / 2;
    this.foldedGroup.add(crease);
  }

  setMode(mode) {
    this.mode = mode;
    this.foldedGroup.visible = mode === 'folded';
  }

  resize(width, height) {
    const rt = this.reflector.getRenderTarget();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    rt.setSize(Math.floor(width * dpr * 0.75), Math.floor(height * dpr * 0.75));
  }
}
