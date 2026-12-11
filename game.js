
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const $ = id => document.getElementById(id);

const screens = ["mainMenu", "modeMenu", "settingsMenu", "gameScreen", "pauseMenu"];

function showScreen(id) {
  screens.forEach(name => $(name).classList.toggle("hidden", name !== id));
}

let game = null;
let messageTimer = null;

function message(text) {
  const box = $("message");
  box.textContent = text;
  box.classList.remove("hidden");
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => box.classList.add("hidden"), 2400);
}

$("playButton").onclick = () => showScreen("modeMenu");
$("settingsButton").onclick = () => showScreen("settingsMenu");
$("backButton").onclick = () => showScreen("mainMenu");
$("settingsBackButton").onclick = () => showScreen("mainMenu");
$("exitButton").onclick = () => message("Чтобы выйти, закройте приложение.");
$("sandboxButton").onclick = startGame;

document.querySelectorAll(".comingButton").forEach(button => {
  button.onclick = () => message("Этот режим ещё в разработке.");
});

$("pauseButton").onclick = () => {
  if (game) game.pause();
  showScreen("pauseMenu");
};

$("continueButton").onclick = () => {
  showScreen("gameScreen");
  if (game) game.resume();
};

$("returnMenuButton").onclick = () => {
  if (game) game.destroy();
  game = null;
  showScreen("mainMenu");
};

$("cameraButton").onclick = () => {
  if (!game) return;
  const mode = game.toggleCamera();
  $("cameraButton").textContent = mode === "first" ? "1 ЛИЦО" : "3 ЛИЦО";
};

function startGame() {
  showScreen("gameScreen");

  if (game) game.destroy();

  game = createWorld({
    container: $("gameCanvas"),
    quality: () => $("graphicsQuality").value,
    sensitivity: () => Number($("cameraSensitivity").value)
  });
}

// --------------------------------------------------
// ИГРОВОЙ МИР
// --------------------------------------------------

function createWorld(settings) {
  const container = settings.container;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xaabdc9);
  scene.fog = new THREE.Fog(0xaabdc9, 65, 220);

  const camera = new THREE.PerspectiveCamera(
    68, container.clientWidth / container.clientHeight, 0.1, 400
  );

  const quality = settings.quality();

  const renderer = new THREE.WebGLRenderer({
    antialias: quality !== "low",
    powerPreference: "high-performance"
  });

  renderer.setPixelRatio(Math.min(
    window.devicePixelRatio,
    quality === "high" ? 1.5 : 1.1
  ));

  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = quality === "high";
  container.appendChild(renderer.domElement);

  const clock = new THREE.Clock();
  const obstacles = [];
  const cars = [];
  const pedestrians = [];
  const collidableRadius = 0.42;

  let paused = false;
  let destroyed = false;
  let cameraMode = "third";
  let cameraAngle = 0;
  let cameraPitch = 0.22;
  let moveX = 0;
  let moveY = 0;
  let running = false;
  let jumping = false;
  let verticalSpeed = 0;
  let playerSpeed = 3.5;
  let walkingTime = 0;
  let joystickPointer = null;
  let cameraPointer = null;
  let jumpRequested = false;
  let interactRequested = false;

  const keys = {};

  // Свет
  scene.add(new THREE.HemisphereLight(0xe9f5ff, 0x56616a, 2.0));

  const sunlight = new THREE.DirectionalLight(0xffedda, 2.0);
  sunlight.position.set(-35, 55, 30);
  sunlight.castShadow = quality === "high";
  sunlight.shadow.mapSize.set(1024, 1024);
  sunlight.shadow.camera.left = -90;
  sunlight.shadow.camera.right = 90;
  sunlight.shadow.camera.top = 90;
  sunlight.shadow.camera.bottom = -90;
  scene.add(sunlight);

  // Материалы
  function material(color, roughness = 1, extra = {}) {
    return new THREE.MeshStandardMaterial({
      color, roughness, ...extra
    });
  }

  const snowMat = material(0xe1e9ed);
  const roadMat = material(0x424b50);
  const sidewalkMat = material(0xb8c5cb);
  const brickMat = material(0x796658);
  const concreteMat = material(0x858d91);
  const darkMat = material(0x202a31);
  const windowMat = material(0x344d5c, 0.4);
  const litWindowMat = material(0xffd69a, 0.4, {
    emissive: 0x8a501c,
    emissiveIntensity: 0.6
  });

  // Процедурные текстуры
  function noiseTexture(base, light, dark) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 2200; i++) {
      ctx.globalAlpha = Math.random() * 0.3;
      ctx.fillStyle = Math.random() > 0.5 ? light : dark;
      const size = 1 + Math.random() * 4;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, size, size);
    }

    ctx.globalAlpha = 1;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  }

  const snowTexture = noiseTexture("#e1e9ed", "#ffffff", "#c3d0d7");
  const asphaltTexture = noiseTexture("#424b50", "#667177", "#252e34");
  const brickTexture = noiseTexture("#796658", "#a18a78", "#4d4038");

  snowMat.map = snowTexture;
  roadMat.map = asphaltTexture;
  brickMat.map = brickTexture;

  function addMesh(geometry, mat, x, y, z, cast = true) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  // Земля
  const ground = addMesh(
    new THREE.PlaneGeometry(360, 360),
    snowMat, 0, -0.15, 0, false
  );
  ground.rotation.x = -Math.PI / 2;

  // Дороги и тротуары
  function road(x, z, width, length, rotation = 0) {
    const mesh = addMesh(
      new THREE.PlaneGeometry(width, length),
      roadMat, x, -0.07, z, false
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rotation;
  }

  function sidewalk(x, z, width, length) {
    const mesh = addMesh(
      new THREE.PlaneGeometry(width, length),
      sidewalkMat, x, -0.03, z, false
    );
    mesh.rotation.x = -Math.PI / 2;
  }

  // Сетка городских улиц
  for (let z = -120; z <= 120; z += 48) {
    road(0, z, 16, 42);
    sidewalk(-10, z, 3, 42);
    sidewalk(10, z, 3, 42);
  }

  for (let x = -96; x <= 96; x += 48) {
    road(x, 0, 16, 42, Math.PI / 2);
    sidewalk(x, -10, 3, 42);
    sidewalk(x, 10, 3, 42);
  }

  // Столкновения с прямоугольными объектами
  function addObstacle(x, z, width, depth) {
    obstacles.push({
      minX: x - width / 2,
      maxX: x + width / 2,
      minZ: z - depth / 2,
      maxZ: z + depth / 2
    });
  }

  function collides(x, z, radius = collidableRadius) {
    for (const box of obstacles) {
      const cx = THREE.MathUtils.clamp(x, box.minX, box.maxX);
      const cz = THREE.MathUtils.clamp(z, box.minZ, box.maxZ);
      const dx = x - cx;
      const dz = z - cz;

      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  // Дома
  function createBuilding(x, z, width, depth, height, mat) {
    addMesh(
      new THREE.BoxGeometry(width, height, depth),
      mat, x, height / 2, z
    );

    // Крыша и снег
    addMesh(
      new THREE.BoxGeometry(width + 0.5, 0.3, depth + 0.5),
      snowMat, x, height + 0.12, z
    );

    addObstacle(x, z, width + 0.5, depth + 0.5);

    // Окна с двух сторон
    const floors = Math.max(2, Math.floor(height / 3));

    for (let floor = 0; floor < floors; floor++) {
      for (let col = -1; col <= 1; col++) {
        const y = 1.7 + floor * 2.6;
        const wx = x + col * width * 0.27;
        const lit = Math.random() > 0.78;

        const winMat = lit ? litWindowMat : windowMat;

        addMesh(
          new THREE.BoxGeometry(1.05, 1.25, 0.08),
          winMat, wx, y, z + depth / 2 + 0.05, false
        );

        addMesh(
          new THREE.BoxGeometry(1.05, 1.25, 0.08),
          winMat, wx, y, z - depth / 2 - 0.05, false
        );
      }
    }

    // Вход
    addMesh(
      new THREE.BoxGeometry(1.25, 2.1, 0.12),
      darkMat, x, 1.05, z + depth / 2 + 0.08
    );
  }

  // Несколько кварталов
  for (let blockX = -2; blockX <= 2; blockX++) {
    for (let blockZ = -2; blockZ <= 2; blockZ++) {
      const centerX = blockX * 48;
      const centerZ = blockZ * 48;

      if (Math.abs(centerX) < 20 && Math.abs(centerZ) < 20) continue;

      const buildingCount = 2 + Math.floor(Math.random() * 3);

      for (let i = 0; i < buildingCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = centerX + side * (13 + Math.random() * 4);
        const z = centerZ + (Math.random() - 0.5) * 27;

        const width = 9 + Math.random() * 4;
        const depth = 9 + Math.random() * 4;
        const height = 8 + Math.random() * 12;
        const mat = Math.random() > 0.5 ? brickMat : concreteMat;

        createBuilding(x, z, width, depth, height, mat);
      }
    }
  }

  // Фонари
  const poleMat = material(0x26333b);
  const lampMat = material(0xffd89b, 0.4, {
    emissive: 0xffb75d,
    emissiveIntensity: 1.2
  });

  for (let z = -110; z <= 110; z += 24) {
    for (const side of [-1, 1]) {
      const x = side * 9;

      addMesh(
        new THREE.CylinderGeometry(0.09, 0.13, 5, 8),
        poleMat, x, 2.5, z
      );

      addMesh(
        new THREE.BoxGeometry(0.8, 0.12, 0.15),
        poleMat, x + side * 0.35, 4.8, z
      );

      addMesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        lampMat, x + side * 0.7, 4.7, z
      );
    }
  }

  // Снег
  const snowCount = quality === "low" ? 250 : quality === "medium" ? 500 : 850;
  const snowPositions = new Float32Array(snowCount * 3);

  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 100;
    snowPositions[i * 3 + 1] = Math.random() * 30;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 130;
  }

  const snowGeometry = new THREE.BufferGeometry();
  snowGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(snowPositions, 3)
  );

  scene.add(new THREE.Points(
    snowGeometry,
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.13,
      transparent: true,
      opacity: 0.8
    })
  ));

  // --------------------------------------------------
  // ПЕРСОНАЖ
  // --------------------------------------------------

  function makePerson(clothesColor, skinColor = 0xc99575, scale = 1) {
    const group = new THREE.Group();

    const skin = material(skinColor);
    const clothes = material(clothesColor);
    const pants = material(0x252b32);
    const shoes = material(0x171b20);
    const hair = material(0x30251f);

    function part(parent, geometry, mat, x, y, z) {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    // Ноги
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.17, 0.86, 0);
    group.add(leftLeg);

    part(leftLeg, new THREE.CapsuleGeometry(0.12, 0.53, 4, 8),
      pants, 0, -0.27, 0);
    part(leftLeg, new THREE.BoxGeometry(0.25, 0.14, 0.4),
      shoes, 0, -0.62, -0.08);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.17, 0.86, 0);
    group.add(rightLeg);

    part(rightLeg, new THREE.CapsuleGeometry(0.12, 0.53, 4, 8),
      pants, 0, -0.27, 0);
    part(rightLeg, new THREE.BoxGeometry(0.25, 0.14, 0.4),
      shoes, 0, -0.62, -0.08);

    // Тело и куртка
    part(group, new THREE.CapsuleGeometry(0.34, 0.45, 5, 12),
      clothes, 0, 1.3, 0);

    part(group, new THREE.CylinderGeometry(0.12, 0.14, 0.2, 12),
      skin, 0, 1.69, 0);

    // Руки
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.4, 1.55, 0);
    group.add(leftArm);

    part(leftArm, new THREE.CapsuleGeometry(0.105, 0.5, 4, 8),
      clothes, 0, -0.3, 0);
    part(leftArm, new THREE.SphereGeometry(0.1, 10, 8),
      skin, 0, -0.62, 0);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.4, 1.55, 0);
    group.add(rightArm);

    part(rightArm, new THREE.CapsuleGeometry(0.105, 0.5, 4, 8),
      clothes, 0, -0.3, 0);
    part(rightArm, new THREE.SphereGeometry(0.1, 10, 8),
      skin, 0, -0.62, 0);

    // Голова
    part(group, new THREE.SphereGeometry(0.25, 20, 16),
      skin, 0, 1.98, 0);

    // Волосы и шапка
    part(group, new THREE.SphereGeometry(0.255, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      hair, 0, 2.07, 0);

    part(group, new THREE.CylinderGeometry(0.26, 0.27, 0.12, 16),
      shoes, 0, 2.19, 0);

    // Глаза
    const eyes = material(0x211b18);
    part(group, new THREE.SphereGeometry(0.022, 8, 8),
      eyes, -0.08, 2.0, -0.23);
    part(group, new THREE.SphereGeometry(0.022, 8, 8),
      eyes, 0.08, 2.0, -0.23);

    group.scale.setScalar(scale);

    return { group, leftLeg, rightLeg, leftArm, rightArm };
  }

  const player = makePerson(0x263e55);
  scene.add(player.group);
  player.group.position.set(0, 0, 4);

  // --------------------------------------------------
  // ПРОХОЖИЕ
  // --------------------------------------------------

  const pedestrianColors = [
    0x425b68, 0x6a4c40, 0x35483e,
    0x51515b, 0x6a6470, 0x8a755d
  ];

  function createPedestrian(index) {
    const person = makePerson(
      pedestrianColors[index % pedestrianColors.length],
      0xb98569,
      0.95
    );

    scene.add(person.group);

    const npc = {
      ...person,
      x: (Math.random() - 0.5) * 55,
      z: (Math.random() - 0.5) * 100,
      direction: Math.random() * Math.PI * 2,
      speed: 0.5 + Math.random() * 0.4,
      mood: Math.random() > 0.5 ? "shy" : "confident",
      state: "walking",
      stateTime: Math.random() * 5,
      phase: Math.random() * 6
    };

    person.group.position.set(npc.x, 0, npc.z);
    pedestrians.push(npc);
  }

  for (let i = 0; i < 16; i++) {
    createPedestrian(i);
  }

  function updatePedestrians(delta) {
    for (const npc of pedestrians) {
      npc.stateTime -= delta;

      const dx = npc.x - player.group.position.x;
      const dz = npc.z - player.group.position.z;
      const distance = Math.hypot(dx, dz);

      if (distance < 3.2 && npc.state === "walking") {
        if (npc.mood === "shy") {
          npc.state = "flee";
          npc.stateTime = 3.5;
          npc.direction = Math.atan2(dx, dz);
        } else {
          npc.state = "surprised";
          npc.stateTime = 1.8;
        }
      }

      if (npc.stateTime <= 0) {
        if (npc.state === "flee" || npc.state === "surprised") {
          npc.state = "walking";
          npc.direction = Math.random() * Math.PI * 2;
          npc.stateTime = 3 + Math.random() * 5;
        } else {
          npc.stateTime = 3 + Math.random() * 5;
          if (Math.random() < 0.3) {
            npc.state = "idle";
          } else {
            npc.state = "walking";
            npc.direction += (Math.random() - 0.5) * 1.5;
          }
        }
      }

      let speed = npc.speed;

      if (npc.state === "flee") speed = 3.2;
      if (npc.state === "idle" || npc.state === "surprised") speed = 0;

      const nx = npc.x + Math.sin(npc.direction) * speed * delta;
      const nz = npc.z + Math.cos(npc.direction) * speed * delta;

      if (!collides(nx, nz, 0.35)) {
        npc.x = nx;
        npc.z = nz;
      } else {
        npc.direction += Math.PI * (0.5 + Math.random());
      }

      npc.group.position.set(npc.x, 0, npc.z);
      npc.group.rotation.y = npc.direction + Math.PI;

      if (speed > 0) {
        npc.phase += delta * (npc.state === "flee" ? 13 : 7);
        npc.leftLeg.rotation.x = Math.sin(npc.phase) * 0.45;
        npc.rightLeg.rotation.x = -Math.sin(npc.phase) * 0.45;
        npc.leftArm.rotation.x = -Math.sin(npc.phase) * 0.25;
        npc.rightArm.rotation.x = Math.sin(npc.phase) * 0.25;
      } else {
        npc.leftLeg.rotation.x = 0;
        npc.rightLeg.rotation.x = 0;
      }
    }
  }

  // --------------------------------------------------
  // МАШИНЫ
  // --------------------------------------------------

  const carColors = [0x293c4c, 0x7a332d, 0xaaaaaa, 0x25282d, 0x4a594a];

  function createCar(z, lane, direction) {
    const group = new THREE.Group();
    const color = carColors[Math.floor(Math.random() * carColors.length)];

    const bodyMat = material(color, 0.5);
    const glassMat = material(0x263d4c, 0.3);
    const wheelMat = material(0x17191b);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.65, 3.8),
      bodyMat
    );
    body.position.y = 0.75;
    body.castShadow = true;
    group.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.65, 1.9),
      glassMat
    );
    cabin.position.set(0, 1.35, -0.1);
    group.add(cabin);

    const wheelGeometry = new THREE.CylinderGeometry(0.34, 0.34, 0.18, 12);

    for (const x of [-0.92, 0.92]) {
      for (const zz of [-1.2, 1.2]) {
        const wheel = new THREE.Mesh(wheelGeometry, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.42, zz);
        group.add(wheel);
      }
    }

    const headlightMat = material(0xffe6b4, 0.3, {
      emissive: 0xffd28a,
      emissiveIntensity: 0.5
    });

    for (const x of [-0.58, 0.58]) {
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.18, 0.08),
        headlightMat
      );
      lamp.position.set(x, 0.8, -1.94);
      group.add(lamp);
    }

    group.position.set(lane, 0, z);
    if (direction > 0) group.rotation.y = Math.PI;

    scene.add(group);

    cars.push({
      group,
      z,
      lane,
      direction,
      speed: 5 + Math.random() * 2
    });
  }

  for (let i = 0; i < 8; i++) {
    createCar(-120 + i * 32, i % 2 === 0 ? -4 : 4, i % 2 === 0 ? 1 : -1);
  }

  function updateCars(delta) {
    for (const car of cars) {
      car.z += car.direction * car.speed * delta;

      if (car.z > 145) car.z = -145;
      if (car.z < -145) car.z = 145;

      car.group.position.z = car.z;
    }
  }

  // --------------------------------------------------
  // УПРАВЛЕНИЕ
  // --------------------------------------------------

  const joystickArea = $("joystickArea");
  const joystickKnob = $("joystickKnob");
  const canvas = renderer.domElement;

  function joystickUpdate(e) {
    const rect = joystickArea.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = e.clientX - cx;
    let dy = e.clientY - cy;

    const max = 42;
    const length = Math.hypot(dx, dy);

    if (length > max) {
      dx = dx / length * max;
      dy = dy / length * max;
    }

    moveX = dx / max;
    moveY = dy / max;
    joystickKnob.style.transform = `translate(${dx}px,${dy}px)`;
  }

  joystickArea.addEventListener("pointerdown", e => {
    e.preventDefault();
    joystickPointer = e.pointerId;
    joystickArea.setPointerCapture(e.pointerId);
    joystickUpdate(e);
  });

  joystickArea.addEventListener("pointermove", e => {
    if (e.pointerId === joystickPointer) joystickUpdate(e);
  });

  function releaseJoystick(e) {
    if (e.pointerId !== joystickPointer) return;
    joystickPointer = null;
    moveX = 0;
    moveY = 0;
    joystickKnob.style.transform = "translate(0,0)";
  }

  joystickArea.addEventListener("pointerup", releaseJoystick);
  joystickArea.addEventListener("pointercancel", releaseJoystick);

  canvas.addEventListener("pointerdown", e => {
    if (e.clientX < window.innerWidth * 0.35) return;
    cameraPointer = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", e => {
    if (e.pointerId !== cameraPointer) return;

    const sensitivity = settings.sensitivity() * 0.0025;
    cameraAngle -= e.movementX * sensitivity;
    cameraPitch += e.movementY * sensitivity;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch, -0.2, 0.85);
  });

  canvas.addEventListener("pointerup", () => cameraPointer = null);
  canvas.addEventListener("pointercancel", () => cameraPointer = null);

  window.addEventListener("keydown", e => {
    keys[e.key.toLowerCase()] = true;
    if (e.code === "Space") jumpRequested = true;
  });

  window.addEventListener("keyup", e => {
    keys[e.key.toLowerCase()] = false;
  });

  // Бег
  $("runButton").addEventListener("pointerdown", e => {
    e.preventDefault();
    running = true;
    $("runButton").classList.add("active");
  });

  function stopRunning() {
    running = false;
    $("runButton").classList.remove("active");
  }

  $("runButton").addEventListener("pointerup", stopRunning);
  $("runButton").addEventListener("pointercancel", stopRunning);
  $("runButton").addEventListener("pointerleave", stopRunning);

  // Прыжок
  $("jumpButton").onclick = () => {
    jumpRequested = true;
  };

  // Общение с ближайшим NPC
  $("interactButton").onclick = () => {
    interactRequested = true;
  };

  function interact() {
    let nearest = null;
    let bestDistance = 3.5;

    for (const npc of pedestrians) {
      const distance = Math.hypot(
        npc.x - player.group.position.x,
        npc.z - player.group.position.z
      );

      if (distance < bestDistance) {
        bestDistance = distance;
        nearest = npc;
      }
    }

    if (!nearest) {
      message("Рядом никого нет.");
      return;
    }

    const responses = [
      "Прохожий: «Привет. Холодно сегодня...»",
      "Прохожий: «Извините, я спешу.»",
      "Прохожий: «Вы что-то хотели?»",
      "Прохожий: «Не задерживайте меня, пожалуйста.»"
    ];

    message(responses[Math.floor(Math.random() * responses.length)]);
    nearest.state = "surprised";
    nearest.stateTime = 1.5;
  }

  // --------------------------------------------------
  // ДВИЖЕНИЕ И ПРЫЖОК
  // --------------------------------------------------

  function movePlayer(dx, dz) {
    const nextX = player.group.position.x + dx;
    const nextZ = player.group.position.z + dz;

    if (!collides(nextX, player.group.position.z)) {
      player.group.position.x = nextX;
    }

    if (!collides(player.group.position.x, nextZ)) {
      player.group.position.z = nextZ;
    }
  }

  function updatePlayer(delta) {
    let x = moveX;
    let y = moveY;

    if (keys.w || keys.arrowup) y -= 1;
    if (keys.s || keys.arrowdown) y += 1;
    if (keys.a || keys.arrowleft) x -= 1;
    if (keys.d || keys.arrowright) x += 1;

    const length = Math.hypot(x, y);

    if (length > 1) {
      x /= length;
      y /= length;
    }

    const moving = Math.hypot(x, y) > 0.1;
    const speed = running ? 6.2 : 3.5;

    const forwardX = -Math.sin(cameraAngle);
    const forwardZ = -Math.cos(cameraAngle);
    const rightX = Math.cos(cameraAngle);
    const rightZ = -Math.sin(cameraAngle);

    movePlayer(
      (rightX * x - forwardX * y) * speed * delta,
      (rightZ * x - forwardZ * y) * speed * delta
    );

    if (moving) {
      player.group.rotation.y = Math.atan2(-x, -y) + cameraAngle;

      walkingTime += delta * (running ? 14 : 8);
      const swing = Math.sin(walkingTime) * (running ? 0.8 : 0.48);

      player.leftLeg.rotation.x = swing;
      player.rightLeg.rotation.x = -swing;
      player.leftArm.rotation.x = -swing * 0.6;
      player.rightArm.rotation.x = swing * 0.6;
    } else {
      player.leftLeg.rotation.x = THREE.MathUtils.damp(
        player.leftLeg.rotation.x, 0, 8, delta
      );
      player.rightLeg.rotation.x = THREE.MathUtils.damp(
        player.rightLeg.rotation.x, 0, 8, delta
      );
      player.leftArm.rotation.x = THREE.MathUtils.damp(
        player.leftArm.rotation.x, 0, 8, delta
      );
      player.rightArm.rotation.x = THREE.MathUtils.damp(
        player.rightArm.rotation.x, 0, 8, delta
      );
    }

    if (jumpRequested && !jumping) {
      jumping = true;
      verticalSpeed = 5.5;
    }

    jumpRequested = false;

    if (jumping) {
      player.group.position.y += verticalSpeed * delta;
      verticalSpeed -= 13 * delta;

      if (player.group.position.y <= 0) {
        player.group.position.y = 0;
        verticalSpeed = 0;
        jumping = false;
      }
    }
  }

  // --------------------------------------------------
  // КАМЕРА
  // --------------------------------------------------

  function updateCamera() {
    const px = player.group.position.x;
    const py = player.group.position.y;
    const pz = player.group.position.z;

    if (cameraMode === "first") {
      camera.position.set(px, py + 1.8, pz);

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
        px + Math.sin(cameraAngle) * horizontal,
        py + 2.7 + Math.sin(cameraPitch) * distance,
        pz + Math.cos(cameraAngle) * horizontal
      );

      camera.position.lerp(target, 0.16);
      camera.lookAt(px, py + 1.2, pz);
    }
  }

  // --------------------------------------------------
  // СНЕГ И ОБНОВЛЕНИЕ
  // --------------------------------------------------

  function updateSnow(delta) {
    const positions = snowGeometry.attributes.position.array;

    for (let i = 0; i < snowCount; i++) {
      positions[i * 3 + 1] -= delta * 2.2;
      positions[i * 3] += Math.sin(clock.elapsedTime + i) * delta * 0.1;

      if (positions[i * 3 + 1] < 0) {
        positions[i * 3 + 1] = 25 + Math.random() * 5;
      }
    }

    snowGeometry.attributes.position.needsUpdate = true;
  }

  function animate() {
    if (destroyed) return;

    animationId = requestAnimationFrame(animate);

    if (paused) return;

    const delta = Math.min(clock.getDelta(), 0.05);

    updatePlayer(delta);
    updatePedestrians(delta);
    updateCars(delta);
    updateSnow(delta);
    updateCamera();

    if (interactRequested) {
      interact();
      interactRequested = false;
    }

    renderer.render(scene, camera);
  }

  let animationId = 0;
  animate();

  function resize() {
    if (destroyed) return;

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
    },

    destroy() {
      destroyed = true;
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", resize);
      renderer.dispose();
      scene.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];

          materials.forEach(mat => mat.dispose());
        }
      });
      container.innerHTML = "";
    }
  };
}
