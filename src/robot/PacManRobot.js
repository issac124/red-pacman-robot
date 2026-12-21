import * as THREE from 'three';

// 14x14 classic Blinky silhouette (row 0 = top, row 13 = bottom)
const BODY_GRID = [
  '....######....', // 0
  '..##########..', // 1
  '.############.', // 2
  '.############.', // 3
  '##############', // 4
  '##############', // 5
  '##############', // 6
  '##############', // 7
  '##############', // 8
  '##############', // 9
  '##############', // 10
  '##############', // 11
  '##..####..####', // 12
  '#....##....##.', // 13
];

// White pixel eye pattern (4 cols x 5 rows)
const EYE_WHITE_GRID = [
  '.##.',
  '####',
  '####',
  '####',
  '.##.',
];

// 13x13 pixel circle for Yellow Pac-Man (upper & lower halves split at row 6)
const PACMAN_UPPER_GRID = [
  '....#####....', // 0 (top)
  '..#########..', // 1
  '.###########.', // 2
  '.###########.', // 3
  '#############', // 4
  '#############', // 5
  '#############', // 6 (upper jaw line)
];

const PACMAN_LOWER_GRID = [
  '#############', // 7 (lower jaw line)
  '#############', // 8
  '#############', // 9
  '.###########.', // 10
  '.###########.', // 11
  '..#########..', // 12
  '....#####....', // 13 (bottom)
];

export const GHOST_COLORS = {
  red: { name: '紅', label: 'BLINKY-01', body: 0xe63315, core: 0xb8220b, hex: '#e63315' },
  orange: { name: '橙', label: 'CLYDE-01', body: 0xf58216, core: 0xbd5b08, hex: '#f58216' },
  cyan: { name: '粉藍', label: 'INKY-01', body: 0x3ab5d9, core: 0x207fa0, hex: '#3ab5d9' },
  pink: { name: '粉紅', label: 'PINKY-01', body: 0xf472b6, core: 0xbe3c7d, hex: '#f472b6' },
};

export class PacManRobot {
  constructor(soundFX) {
    this.soundFX = soundFX;
    this.root = new THREE.Group();

    this.characterType = 'ghost'; // 'ghost' | 'pacman'
    this.ghostColorKey = 'red';

    this.position = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.targetYaw = 0;
    this.lookTarget = new THREE.Vector3(0, 0.85, 3.0);

    this.state = 'idle'; // 'idle' | 'jumping' | 'spinning' | 'walking'
    this.stateTimer = 0;
    this.walkTarget = null;
    this.onArriveCallback = null;

    this.jumpY = 0;
    this.jumpVel = 0;
    this.waveBoost = 0;

    this.blinkTimer = 2.6;
    this.isBlinking = false;
    this.blinkDuration = 0;

    this.pupilOffset = new THREE.Vector2(0, 0);
    this.skirtColumns = [];
    this.pupils = [];

    this._buildMaterials();
    this._buildGhost();
    this._buildPacMan();
    this._syncVisibility();
  }

  _buildMaterials() {
    const c = GHOST_COLORS[this.ghostColorKey];
    this.matGhost = new THREE.MeshPhysicalMaterial({
      color: c.body,
      metalness: 0.08,
      roughness: 0.28,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    });

    this.matGhostCore = new THREE.MeshStandardMaterial({
      color: c.core,
      roughness: 0.5,
    });

    this.matYellow = new THREE.MeshPhysicalMaterial({
      color: 0xf5d716,
      metalness: 0.06,
      roughness: 0.26,
      clearcoat: 0.7,
      clearcoatRoughness: 0.15,
    });

    this.matYellowCore = new THREE.MeshStandardMaterial({
      color: 0xb89606,
      roughness: 0.45,
    });

    this.matWhite = new THREE.MeshPhysicalMaterial({
      color: 0xf5f7fa,
      metalness: 0.04,
      roughness: 0.22,
      clearcoat: 0.5,
    });

    this.matBluePupil = new THREE.MeshPhysicalMaterial({
      color: 0x1d70d8,
      emissive: 0x0b3a82,
      emissiveIntensity: 0.35,
      metalness: 0.12,
      roughness: 0.2,
      clearcoat: 0.8,
    });
  }

  _buildGhost() {
    const unit = 0.088;
    const cols = 14;
    const rows = 14;
    const depthLayers = 6;

    this.ghostBody = new THREE.Group();
    this.ghostBody.position.y = 0.16;
    this.root.add(this.ghostBody);

    const voxelGeo = new THREE.BoxGeometry(unit * 0.93, unit * 0.93, unit * 0.93);

    const coreGeo = new THREE.BoxGeometry(unit * 10.5, unit * 10.0, unit * (depthLayers - 0.8));
    const coreMesh = new THREE.Mesh(coreGeo, this.matGhostCore);
    coreMesh.position.set(0, unit * 6.8, 0);
    coreMesh.castShadow = true;
    this.ghostBody.add(coreMesh);

    for (let x = 0; x < cols; x++) {
      const colGroup = new THREE.Group();
      this.ghostBody.add(colGroup);
      this.skirtColumns.push({ colIndex: x, group: colGroup });
    }

    const offsetX = (cols - 1) / 2;
    const offsetZ = (depthLayers - 1) / 2;

    for (let r = 0; r < rows; r++) {
      const rowStr = BODY_GRID[r];
      const yIndex = rows - 1 - r;
      const isSkirt = yIndex <= 2;

      for (let c = 0; c < cols; c++) {
        if (rowStr[c] !== '#') continue;

        const wx = (c - offsetX) * unit;
        const wy = yIndex * unit + unit * 0.5;

        for (let d = 0; d < depthLayers; d++) {
          const isCornerCol = c === 0 || c === cols - 1 || r === 0;
          const isOuterDepth = d === 0 || d === depthLayers - 1;
          if (isCornerCol && isOuterDepth) continue;

          const wz = (d - offsetZ) * unit;
          const voxel = new THREE.Mesh(voxelGeo, this.matGhost);
          voxel.position.set(wx, wy, wz);
          voxel.castShadow = true;
          voxel.receiveShadow = true;

          if (isSkirt) {
            this.skirtColumns[c].group.add(voxel);
          } else {
            this.ghostBody.add(voxel);
          }
        }
      }
    }

    const frontZ = (offsetZ + 0.55) * unit;
    const eyeCenters = [
      { colStart: 2, rowTop: 3 },
      { colStart: 8, rowTop: 3 },
    ];

    eyeCenters.forEach(({ colStart, rowTop }) => {
      const eyeSocketGroup = new THREE.Group();
      this.ghostBody.add(eyeSocketGroup);

      const whiteGeo = new THREE.BoxGeometry(unit * 0.94, unit * 0.94, unit * 0.65);
      for (let er = 0; er < EYE_WHITE_GRID.length; er++) {
        for (let ec = 0; ec < 4; ec++) {
          if (EYE_WHITE_GRID[er][ec] !== '#') continue;
          const wx = (colStart + ec - offsetX) * unit;
          const wy = (rows - 1 - (rowTop + er)) * unit + unit * 0.5;
          const wVoxel = new THREE.Mesh(whiteGeo, this.matWhite);
          wVoxel.position.set(wx, wy, frontZ);
          wVoxel.castShadow = true;
          eyeSocketGroup.add(wVoxel);
        }
      }

      const pupilGroup = new THREE.Group();
      const pupilCenterX = (colStart + 1.5 - offsetX) * unit;
      const pupilCenterY = (rows - 1 - (rowTop + 2.0)) * unit + unit * 0.5;
      pupilGroup.position.set(pupilCenterX, pupilCenterY, frontZ + unit * 0.42);

      const pupilGeo = new THREE.BoxGeometry(unit * 0.93, unit * 0.93, unit * 0.45);
      const offsets = [-0.5, 0.5];
      offsets.forEach((ox) => {
        offsets.forEach((oy) => {
          const pVoxel = new THREE.Mesh(pupilGeo, this.matBluePupil);
          pVoxel.position.set(ox * unit, oy * unit, 0);
          pVoxel.castShadow = true;
          pupilGroup.add(pVoxel);
        });
      });

      eyeSocketGroup.add(pupilGroup);
      this.pupils.push({
        group: pupilGroup,
        baseX: pupilCenterX,
        baseY: pupilCenterY,
        maxTravelX: unit * 0.72,
        maxTravelY: unit * 0.85,
      });
    });

    this.unit = unit;
  }

  _buildPacMan() {
    const unit = 0.088;
    const cols = 13;
    const depthLayers = 5;
    const offsetX = (cols - 1) / 2;
    const offsetZ = (depthLayers - 1) / 2;

    this.pacmanBody = new THREE.Group();
    // Center of Pac-Man sphere sits at y = 0.74
    this.pacmanBody.position.y = 0.74;
    this.root.add(this.pacmanBody);

    const voxelGeo = new THREE.BoxGeometry(unit * 0.93, unit * 0.93, unit * 0.93);

    // Hinge pivot at the back-left (-X) so the mouth opens on the right (+X) like the photo!
    const hingeX = -unit * 1.2;

    this.pacUpperJaw = new THREE.Group();
    this.pacUpperJaw.position.set(hingeX, 0, 0);
    this.pacmanBody.add(this.pacUpperJaw);

    this.pacLowerJaw = new THREE.Group();
    this.pacLowerJaw.position.set(hingeX, 0, 0);
    this.pacmanBody.add(this.pacLowerJaw);

    // Helper to populate upper or lower voxel half relative to hingeX
    const buildHalf = (grid, rowStartIdx, targetGroup) => {
      for (let r = 0; r < grid.length; r++) {
        const rowStr = grid[r];
        const totalRow = rowStartIdx + r; // 0..13
        const wy = (6.5 - totalRow) * unit;

        for (let c = 0; c < cols; c++) {
          if (rowStr[c] !== '#') continue;
          const wx = (c - offsetX) * unit - hingeX;

          for (let d = 0; d < depthLayers; d++) {
            const isOuterCorner = (c === 0 || c === cols - 1 || totalRow === 0 || totalRow === 13) && (d === 0 || d === depthLayers - 1);
            if (isOuterCorner) continue;

            const wz = (d - offsetZ) * unit;
            const voxel = new THREE.Mesh(voxelGeo, this.matYellow);
            voxel.position.set(wx, wy, wz);
            voxel.castShadow = true;
            voxel.receiveShadow = true;
            targetGroup.add(voxel);
          }
        }
      }
    };

    buildHalf(PACMAN_UPPER_GRID, 0, this.pacUpperJaw);
    buildHalf(PACMAN_LOWER_GRID, 7, this.pacLowerJaw);

    // Subtle inner core sphere at center so opening mouth looks solid
    const innerCore = new THREE.Mesh(
      new THREE.BoxGeometry(unit * 5.2, unit * 5.2, unit * 3.8),
      this.matYellowCore
    );
    innerCore.position.set(-unit * 1.4, 0, 0);
    this.pacmanBody.add(innerCore);
  }

  _syncVisibility() {
    this.ghostBody.visible = this.characterType === 'ghost';
    this.pacmanBody.visible = this.characterType === 'pacman';
  }

  setGhostColor(colorKey) {
    if (!GHOST_COLORS[colorKey]) return;
    this.ghostColorKey = colorKey;
    const c = GHOST_COLORS[colorKey];
    this.matGhost.color.setHex(c.body);
    this.matGhostCore.color.setHex(c.core);
    this.characterType = 'ghost';
    this._syncVisibility();
    this.triggerWaveBoost();
  }

  setCharacterType(type) {
    this.characterType = type === 'pacman' ? 'pacman' : 'ghost';
    this._syncVisibility();
    this.triggerJump();
    if (this.characterType === 'pacman') {
      this.soundFX?.playChomp();
    }
  }

  triggerWaveBoost() {
    this.waveBoost = 1.0;
    if (this.characterType === 'pacman') {
      this.soundFX?.playChomp();
    } else {
      this.soundFX?.playHappyChirp();
    }
  }

  triggerJump() {
    if (this.jumpY <= 0.01) {
      this.jumpVel = 3.4;
      this.waveBoost = 0.8;
      this.soundFX?.playJump();
    }
  }

  triggerSpin() {
    this.state = 'spinning';
    this.stateTimer = 0.65;
    this.waveBoost = 0.8;
    this.soundFX?.playHappyChirp();
  }

  pet() {
    this.triggerJump();
    this.waveBoost = 1.0;
  }

  walkTo(targetVec, onArrive) {
    this.walkTarget = targetVec.clone();
    this.walkTarget.y = 0;
    this.onArriveCallback = onArrive;
    this.state = 'walking';
  }

  setLookTarget(worldVec) {
    this.lookTarget.copy(worldVec);
  }

  update(dt, elapsed) {
    const delta = Math.min(dt, 0.05);

    if (this.waveBoost > 0) {
      this.waveBoost = Math.max(0, this.waveBoost - delta * 1.1);
    }

    // Blinking animation (Ghost)
    if (this.isBlinking) {
      this.blinkDuration -= delta;
      if (this.blinkDuration <= 0) {
        this.isBlinking = false;
      }
    } else {
      this.blinkTimer -= delta;
      if (this.blinkTimer <= 0) {
        this.isBlinking = true;
        this.blinkDuration = 0.11;
        this.blinkTimer = 2.4 + Math.random() * 2.6;
      }
    }

    // Gliding toward Pac-Dot
    let isMoving = false;
    if (this.state === 'walking' && this.walkTarget) {
      const toTarget = new THREE.Vector3().subVectors(this.walkTarget, this.position);
      toTarget.y = 0;
      const dist = toTarget.length();
      if (dist < 0.18) {
        this.walkTarget = null;
        this.state = 'idle';
        this.triggerJump();
        this.soundFX?.playEatDot();
        if (this.onArriveCallback) {
          this.onArriveCallback();
          this.onArriveCallback = null;
        }
      } else {
        isMoving = true;
        const moveStep = Math.min(dist, delta * 2.2);
        toTarget.normalize();
        this.position.addScaledVector(toTarget, moveStep);
        // Pac-Man's mouth faces +X, so rotate -PI/2 offset when walking!
        const walkAngle = Math.atan2(toTarget.x, toTarget.z);
        this.targetYaw = this.characterType === 'pacman' ? walkAngle - Math.PI / 2 : walkAngle;
      }
    }

    // Smooth yaw rotation
    if (this.state === 'spinning') {
      this.stateTimer -= delta;
      this.yaw += delta * Math.PI * 3.2;
      if (this.stateTimer <= 0) {
        this.state = 'idle';
      }
    } else {
      if (this.state !== 'walking') {
        const dx = this.lookTarget.x - this.position.x;
        const dz = this.lookTarget.z - this.position.z;
        const baseAim = Math.atan2(dx, dz) * 0.45;
        this.targetYaw = THREE.MathUtils.clamp(baseAim, -0.55, 0.55);
      }
      let diff = this.targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, delta * 6.5);
    }

    // Jump physics
    if (this.jumpY > 0 || this.jumpVel > 0) {
      this.jumpY += this.jumpVel * delta;
      this.jumpVel -= 11.5 * delta;
      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.jumpVel = 0;
      }
    }

    if (this.characterType === 'ghost') {
      // Ghost hover bob
      const hoverAmp = isMoving ? 0.045 : 0.032;
      const hoverY = 0.16 + Math.sin(elapsed * 3.2) * hoverAmp;
      this.ghostBody.position.y = hoverY;

      this.ghostBody.rotation.x = THREE.MathUtils.lerp(
        this.ghostBody.rotation.x,
        isMoving ? 0.08 : 0,
        Math.min(1, delta * 8)
      );

      // Wave animation on bottom skirt columns
      const waveSpeed = 6.2 + (isMoving ? 4.5 : 0) + this.waveBoost * 6.0;
      const waveAmp = 0.048 + (isMoving ? 0.025 : 0) + this.waveBoost * 0.035;
      for (const col of this.skirtColumns) {
        const phase = elapsed * waveSpeed - col.colIndex * 0.62;
        col.group.position.y = Math.sin(phase) * waveAmp;
      }

      // Eye pupil tracking toward 3D lookTarget
      const localTarget = this.lookTarget.clone().sub(this.position);
      localTarget.applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.yaw);

      const desiredPx = THREE.MathUtils.clamp(localTarget.x * 0.65, -1, 1);
      const desiredPy = THREE.MathUtils.clamp((localTarget.y - 0.8) * 0.75, -1, 1);

      this.pupilOffset.x = THREE.MathUtils.lerp(this.pupilOffset.x, desiredPx, Math.min(1, delta * 14));
      this.pupilOffset.y = THREE.MathUtils.lerp(this.pupilOffset.y, desiredPy, Math.min(1, delta * 14));

      const blinkScaleY = this.isBlinking ? 0.15 : 1.0;
      for (const p of this.pupils) {
        p.group.position.x = p.baseX + this.pupilOffset.x * p.maxTravelX;
        p.group.position.y = p.baseY + this.pupilOffset.y * p.maxTravelY;
        p.group.scale.y = THREE.MathUtils.lerp(p.group.scale.y, blinkScaleY, Math.min(1, delta * 28));
      }
    } else {
      // Yellow Pac-Man chomping mouth animation ("動畫擘下個口")
      const hoverY = 0.74 + Math.sin(elapsed * 3.6) * 0.03;
      this.pacmanBody.position.y = hoverY;

      const chompSpeed = 6.5 + (isMoving ? 7.0 : 0) + this.waveBoost * 8.0;
      const chompMax = 0.42 + this.waveBoost * 0.12;
      const mouthAngle = (Math.sin(elapsed * chompSpeed) * 0.5 + 0.5) * chompMax + 0.04;

      this.pacUpperJaw.rotation.z = mouthAngle;
      this.pacLowerJaw.rotation.z = -mouthAngle;
    }

    // Apply root transform
    this.root.position.set(this.position.x, this.jumpY, this.position.z);
    this.root.rotation.y = this.yaw;
  }
}
