
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

export function createGame(options) {
  const container = options.container;
  container.innerHTML = "";

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xaabdc8);
  scene.fog = new THREE.Fog(0xaabdc8, 45, 135);

  const camera = new THREE.PerspectiveCamera(
    68, container.clientWidth / container.clientHeight, 0.1, 250
  );

  const quality = options.getQuality();
  const renderer = new THREE.WebGLRenderer({
    antialias: quality !== "low",
    powerPreference: "high-performance"
  });

  renderer.setPixelRatio(Math.min(
    window.devicePixelRatio,
    quality === "high" ? 1.7 : 1.2
  ));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = quality === "high";
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.appendChild(renderer.domElement);

  const clock = new THREE.Clock();

  // Генерация текстур прямо в игре
  function makeTexture(type) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");

    if (type === "snow") {
      ctx.fillStyle = "#e2e9ed";
      ctx.fillRect(0, 0, 256, 256);

      for (let i = 0; i < 2400; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        const shade = Math.random() > 0.5 ? "#ffffff" : "#c5d2d9";
        ctx.fillStyle = shade;
        ctx.globalAlpha = Math.random() * 0.5;
        ctx.fillRect(x, y, 1 + Math.random() * 3, 1 + Math.random() * 2);
      }
      ctx.globalAlpha = 1;
    }

    if (type === "road") {
      ctx.fillStyle = "#444d53";
      ctx.fillRect(0, 0, 256, 256);

      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? "#697177" : "#30383e";
        ctx.globalAlpha = Math.random() * 0.35;
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    if (type === "wall") {
      ctx.fillStyle = "#858b8d";
      ctx.fillRect(0, 0, 256, 256);

      for (let y = 0; y < 256; y += 32) {
        ctx.strokeStyle = "#6f777a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }

      for (let i = 0; i < 500; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? "#a4a8a8" : "#697174";
        ctx.globalAlpha = Math.random() * 0.3;
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
      }
      ctx.globalAlpha = 1;
    }

    if (type === "brick") {
      ctx.fillStyle = "#806e62";
      ctx.fillRect(0, 0, 256, 256);

      for (let y = 0; y < 256; y += 32) {
        const offset = (y / 32) % 2 ? 32 : 0;
        for (let x = -32; x < 256; x += 64) {
          ctx.strokeStyle = "#514840";
          ctx.lineWidth = 3;
          ctx.strokeRect(x + offset, y, 64, 32);
        }
      }
    }

    if (type === "roof") {
      ctx.fillStyle = "#d7e0e5";
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1500; i++) {
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = Math.random() * 0.5;
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
      }
      ctx.globalAlpha = 1;
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  }

  const snowTexture = makeTexture("snow");
  const roadTexture = makeTexture("road");
  const wallTexture = makeTexture("wall");
  const brickTexture = makeTexture("brick");
  const roofTexture = makeTexture("roof");

  // Свет
  scene.add(new THREE.HemisphereLight(0xe7f3ff, 0x58636b, 2.1));

  const sun = new THREE.DirectionalLight(0xffe9c8, 2.1);
  sun.position.set(-25, 40, 20);
  sun.castShadow = quality === "high";
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -35;
  sun.shadow.camera.right = 35;
  sun.shadow.camera.top = 35;
  sun.shadow.camera.bottom = -35;
  scene.add(sun);

  // Материалы
  const snowMat = new THREE.MeshStandardMaterial({
    map: snowTexture, roughness: 1
  });
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTexture, roughness: 0.95
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTexture, roughness: 0.95
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: brickTexture, roughness: 1
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTexture, roughness: 1
  });

  // Пол и дорога
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    snowMat
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  scene.add(ground);

  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 160),
    roadMat
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.04, -25);
  road.receiveShadow = true;
  scene.add(road);

  // Сугробы
  for (let i = 0; i < 35; i++) {
    const side = Math.random() > 0.5 ? 1 : -1;
    const mound = new THREE.Mesh(
      new THREE.SphereGeometry(1, 8, 6),
      snowMat
    );
    mound.scale.set(
      1.2 + Math.random(),
      0.25 + Math.random() * 0.2,
      1.2 + Math.random()
    );
    mound.position.set(
      side * (8 + Math.random() * 3),
      0.05,
      -70 + Math.random() * 110
    );
    mound.receiveShadow = true;
    scene.add(mound);
  }

  // Коллизии зданий
  const obstacles = [];

  function addBox(x, y, z, w, h, d, material, collision = false) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      material
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    if (collision) {
      obstacles.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2
      });
    }

    return mesh;
  }

  // Дома с фасадами, окнами и крышами
  const buildingColors = [wallMat, brickMat, wallMat, brickMat];

  for (let i = 0; i < 12; i++) {
    const z = -65 + i * 12;
    const height = 8 + (i % 3) * 2;

    for (const side of [-1, 1]) {
      const x = side * 15;
      const material = buildingColors[i % buildingColors.length];

      addBox(x, height / 2, z, 10, height, 10, material, true);
      addBox(x, height + 0.12, z, 10.4, 0.25, 10.4, roofMat);

      // Окна на фасаде
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const lit = (i + row + col) % 4 === 0;

          const windowMaterial = new THREE.MeshStandardMaterial({
            color: lit ? 0xffd69a : 0x334b5a,
            emissive: lit ? 0x66401b : 0x000000,
            roughness: 0.45
          });

          addBox(
            x + (col - 1) * 2.8,
            2.1 + row * 2.3,
            z + side * 5.06,
            1.15,
            1.35,
            0.08,
            windowMaterial
          );
        }
      }

      // Входная дверь
      addBox(
        x,
        1.05,
        z + side * 5.07,
        1.3,
        2.1,
        0.1,
        new THREE.MeshStandardMaterial({ color: 0x44372f })
      );
    }
  }

  // Фонари
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x30383d });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffd89a,
    emissive: 0xffa93d,
    emissiveIntensity: 1.2
  });

  for (let z = -55; z < 45; z += 18) {
    for (const side of [-1, 1]) {
      const x = side * 7.5;

      addBox(x, 2.3, z, 0.16, 4.6, 0.16, poleMat);
      addBox(x + side * 0.45, 4.55, z, 1.1, 0.12, 0.12, poleMat);
      addBox(x + side * 0.9, 4.45, z, 0.5, 0.2, 0.35, lampMat);

      const light = new THREE.PointLight(0xffd29a, 0.7, 9);
      light.position.set(x + side * 0.9, 4.3, z);
      scene.add(light);
    }
  }

  // Персонаж с отдельными частями тела
  const player = new THREE.Group();
  scene.add(player);

  const skin = new THREE.MeshStandardMaterial({
    color: 0xc99575, roughness: 0.85
  });
  const jacket = new THREE.MeshStandardMaterial({
    color: 0x293d50, roughness: 0.95
  });
  const jacketLight = new THREE.MeshStandardMaterial({
    color: 0x3c566b, roughness: 0.9
  });
  const pants = new THREE.MeshStandardMaterial({
    color: 0x252c35, roughness: 1
  });
  const boots = new THREE.MeshStandardMaterial({
    color: 0x171a1d, roughness: 1
  });
  const hair = new THREE.MeshStandardMaterial({
    color: 0x30251f, roughness: 1
  });

  function bodyPart(parent, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Ноги и обувь
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.19, 0.88, 0);
  player.add(leftLeg);

  bodyPart(leftLeg, new THREE.CapsuleGeometry(0.115, 0.58, 4, 8),
    pants, 0, -0.32, 0);

  bodyPart(leftLeg, new THREE.BoxGeometry(0.25, 0.15, 0.42),
    boots, 0, -0.72, -0.1);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.19, 0.88, 0);
  player.add(rightLeg);

  bodyPart(rightLeg, new THREE.CapsuleGeometry(0.115, 0.58, 4, 8),
    pants, 0, -0.32, 0);

  bodyPart(rightLeg, new THREE.BoxGeometry(0.25, 0.15, 0.42),
    boots, 0, -0.72, -0.1);

  // Корпус
  bodyPart(player, new THREE.BoxGeometry(0.72, 0.82, 0.4),
    jacket, 0, 1.25, 0);

  // Куртка и воротник
  bodyPart(player, new THREE.BoxGeometry(0.75, 0.12, 0.43),
    jacketLight, 0, 1.68, 0);

  // Молния куртки
  bodyPart(player, new THREE.BoxGeometry(0.025, 0.62, 0.015),
    new THREE.MeshStandardMaterial({ color: 0x9caab1 }),
    0, 1.25, -0.207);

  // Руки
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.43, 1.55, 0);
  player.add(leftArm);

  bodyPart(leftArm, new THREE.CapsuleGeometry(0.12, 0.53, 4, 8),
    jacket, 0, -0.34, 0);
  bodyPart(leftArm, new THREE.SphereGeometry(0.12, 12, 8),
    skin, 0, -0.72, 0);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.43, 1.55, 0);
  player.add(rightArm);

  bodyPart(rightArm, new THREE.CapsuleGeometry(0.12, 0.53, 4, 8),
    jacket, 0, -0.34, 0);
  bodyPart(rightArm, new THREE.SphereGeometry(0.12, 12, 8),
    skin, 0, -0.72, 0);

  // Шея
  bodyPart(player, new THREE.CylinderGeometry(0.12, 0.14, 0.2, 12),
    skin, 0, 1.75, 0);

  // Голова
  bodyPart(player, new THREE.SphereGeometry(0.27, 20, 16),
    skin, 0, 2.02, 0);

  // Волосы
  bodyPart(player, new THREE.SphereGeometry(0.275, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    hair, 0, 2.12, 0);

  // Уши
  bodyPart(player, new THREE.SphereGeometry(0.065, 10, 8),
    skin, -0.27, 2.02, 0);
  bodyPart(player, new THREE.SphereGeometry(0.065, 10, 8),
    skin, 0.27, 2.02, 0);

  // Глаза и лицо направлены в сторону -Z
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x201c19 });
  bodyPart(player, new THREE.SphereGeometry(0.025, 8, 8),
    eyeMat, -0.09, 2.05, -0.25);
  bodyPart(player, new THREE.SphereGeometry(0.025, 8, 8),
    eyeMat, 0.09, 2.05, -0.25);

  // Шапка
  bodyPart(player, new THREE.CylinderGeometry(0.28, 0.29, 0.12, 16),
    boots, 0, 2.27, 0);
  bodyPart(player, new THREE.SphereGeometry(0.25, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    boots, 0, 2.3, 0);

  player.position.set(0, 0, 5);

  // Снежинки
  const snowCount = quality === "low" ? 250 : quality === "medium" ? 500 : 850;
  const snowPositions = new Float32Array(snowCount * 3);

  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 75;
    snowPositions[i * 3 + 1] = Math.random() * 30;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 100;
  }

  const snowGeometry = new THREE.BufferGeometry();
  snowGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(snowPositions, 3)
  );

  const snowParticles = new THREE.Points(
    snowGeometry,
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.12,
      transparent: true,
      opacity: 0.8
    })
  );
  scene.add(snowParticles);

  // Управление
  let moveX = 0;
  let moveY = 0;
  let cameraMode = "third";
  let paused = false;
  let joystickPointer = null;
  let cameraPointer = null;
  let cameraAngle = 0;
  let cameraPitch = 0.18;
  let walkingTime = 0;

  const keys = {};

  window.addEventListener("keydown", e => {
    keys[e.key.toLowerCase()] = true;
  });

  window.addEventListener("keyup", e => {
    keys[e.key.toLowerCase()] = false;
  });

  // Виртуальный джойстик
  const joystickArea = document.getElementById("joystickArea");
  const joystickKnob = document.getElementById("joystickKnob");

  function updateJoystick(e) {
    const rect = joystickArea.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    let dx = e.clientX - centerX;
    let dy = e.clientY - centerY;

    const max = 42;
    const distance = Math.hypot(dx, dy);

    if (distance > max) {
      dx = dx / distance * max;
      dy = dy / distance * max;
    }

    moveX = dx / max;
    moveY = dy / max;
    joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  joystickArea.addEventListener("pointerdown", e => {
    e.preventDefault();
    joystickPointer = e.pointerId;
    joystickArea.setPointerCapture(e.pointerId);
    updateJoystick(e);
  });

  joystickArea.addEventListener("pointermove", e => {
    if (e.pointerId === joystickPointer) updateJoystick(e);
  });

  function releaseJoystick(e) {
    if (e.pointerId !== joystickPointer) return;
    joystickPointer = null;
    moveX = 0;
    moveY = 0;
    joystickKnob.style.transform = "translate(0px, 0px)";
  }

  joystickArea.addEventListener("pointerup", releaseJoystick);
  joystickArea.addEventListener("pointercancel", releaseJoystick);

  // Свободное вращение камеры пальцем
  renderer.domElement.addEventListener("pointerdown", e => {
    if (e.clientX < window.innerWidth * 0.35) return;
    cameraPointer = e.pointerId;
    renderer.domElement.setPointerCapture(e.pointerId);
  });

  renderer.domElement.addEventListener("pointermove", e => {
    if (e.pointerId !== cameraPointer) return;

    const sensitivity = options.getSensitivity() * 0.0025;
    cameraAngle -= e.movementX * sensitivity;
    cameraPitch += e.movementY * sensitivity;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch, -0.25, 0.85);
  });

  function releaseCamera(e) {
    if (e.pointerId === cameraPointer) cameraPointer = null;
  }

  renderer.domElement.addEventListener("pointerup", releaseCamera);
  renderer.domElement.addEventListener("pointercancel", releaseCamera);

  // Проверка столкновений персонажа со зданиями
  const playerRadius = 0.42;

  function collides(x, z) {
    for (const box of obstacles) {
      const closestX = THREE.MathUtils.clamp(x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(z, box.minZ, box.maxZ);

      const dx = x - closestX;
      const dz = z - closestZ;

      if (dx * dx + dz * dz < playerRadius * playerRadius) {
        return true;
      }
    }
    return false;
  }

  function movePlayer(dx, dz) {
    const nextX = player.position.x + dx;
    const nextZ = player.position.z + dz;

    // Раздельная проверка позволяет скользить вдоль стен
    if (!collides(nextX, player.position.z)) {
      player.position.x = nextX;
    }

    if (!collides(player.position.x, nextZ)) {
      player.position.z = nextZ;
    }
  }

  // Камера
  function updateCamera() {
    if (cameraMode === "first") {
      camera.position.set(
        player.position.x,
        1.85,
        player.position.z
      );

      const direction = new THREE.Vector3(
        -Math.sin(cameraAngle),
        cameraPitch,
        -Math.cos(cameraAngle)
      );

      camera.lookAt(
        camera.position.x + direction.x * 8,
        camera.position.y + direction.y * 8,
        camera.position.z + direction.z * 8
      );
    } else {
      const distance = 6.5;
      const horizontal = Math.cos(cameraPitch) * distance;

      const target = new THREE.Vector3(
        player.position.x + Math.sin(cameraAngle) * horizontal,
        player.position.y + 2.5 + Math.sin(cameraPitch) * distance,
        player.position.z + Math.cos(cameraAngle) * horizontal
      );

      camera.position.lerp(target, 0.18);
      camera.lookAt(
        player.position.x,
        player.position.y + 1.25,
        player.position.z
      );
    }
  }

  // Движение и анимация
  function updatePlayer(delta) {
    let x = moveX;
    let y = moveY;

    if (keys["w"] || keys["arrowup"]) y -= 1;
    if (keys["s"] || keys["arrowdown"]) y += 1;
    if (keys["a"] || keys["arrowleft"]) x -= 1;
    if (keys["d"] || keys["arrowright"]) x += 1;

    const length = Math.hypot(x, y);

    if (length > 1) {
      x /= length;
      y /= length;
    }

    const speed = 3.7;
    const forward = new THREE.Vector3(
      -Math.sin(cameraAngle),
      0,
      -Math.cos(cameraAngle)
    );

    const right = new THREE.Vector3(
      Math.cos(cameraAngle),
      0,
      -Math.sin(cameraAngle)
    );

    const dx = (right.x * x - forward.x * y) * speed * delta;
    const dz = (right.z * x - forward.z * y) * speed * delta;

    movePlayer(dx, dz);

    const moving = length > 0.12;

    if (moving) {
      player.rotation.y = Math.atan2(-x, -y) + cameraAngle;
      walkingTime += delta * 9;
      leftLeg.rotation.x = Math.sin(walkingTime) * 0.55;
      rightLeg.rotation.x = -Math.sin(walkingTime) * 0.55;
      leftArm.rotation.x = -Math.sin(walkingTime) * 0.35;
      rightArm.rotation.x = Math.sin(walkingTime) * 0.35;
    } else {
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 8, delta);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 8, delta);
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 0, 8, delta);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 0, 8, delta);
    }
  }

  function updateSnow(delta) {
    const positions = snowGeometry.attributes.position.array;

    for (let i = 0; i < snowCount; i++) {
      positions[i * 3 + 1] -= delta * 2.1;
      positions[i * 3] += Math.sin(clock.elapsedTime + i) * delta * 0.12;

      if (positions[i * 3 + 1] < 0) {
        positions[i * 3 + 1] = 25 + Math.random() * 6;
      }
    }

    snowGeometry.attributes.position.needsUpdate = true;
  }

  let animationId;

  function animate() {
    animationId = requestAnimationFrame(animate);

    if (paused) return;

    const delta = Math.min(clock.getDelta(), 0.05);

    updatePlayer(delta);
    updateCamera();
    updateSnow(delta);

    renderer.render(scene, camera);
  }

  animate();

  function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  window.addEventListener("resize", resize);

  return {
    pause() {
      paused = true;
    },

    resume() {
      paused = false;
      clock.getDelta();
    },

    toggleCamera() {
      cameraMode = cameraMode === "third" ? "first" : "third";
      return cameraMode;
    }
  };
}
