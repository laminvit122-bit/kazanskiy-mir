
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

export function createGame(options) {
  const container = options.container;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa9bdc9);
  scene.fog = new THREE.Fog(0xa9bdc9, 35, 115);

  const camera = new THREE.PerspectiveCamera(
    70,
    container.clientWidth / container.clientHeight,
    0.1,
    250
  );

  const renderer = new THREE.WebGLRenderer({
    antialias: options.getQuality() !== "low"
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, options.getQuality() === "high" ? 2 : 1.3)
  );

  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = options.getQuality() === "high";
  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  const clock = new THREE.Clock();

  // Освещение
  const ambient = new THREE.HemisphereLight(0xe3f2ff, 0x53616b, 2);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xfff3dc, 2);
  sun.position.set(-20, 35, 15);
  sun.castShadow = options.getQuality() === "high";
  scene.add(sun);

  // Земля
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    new THREE.MeshStandardMaterial({ color: 0xd8e0e4, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.08;
  ground.receiveShadow = true;
  scene.add(ground);

  // Дорога
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 150),
    new THREE.MeshStandardMaterial({ color: 0x59636a, roughness: 1 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -25);
  road.receiveShadow = true;
  scene.add(road);

  // Снежные обочины
  function makeBox(x, y, z, w, h, d, color) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 1 })
    );

    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  // Дома вдоль улицы
  const buildingColors = [0x777e82, 0x9b9a91, 0x777b86, 0x9b8171];

  for (let i = 0; i < 12; i++) {
    const z = -65 + i * 12;
    const color = buildingColors[i % buildingColors.length];

    for (const side of [-1, 1]) {
      const x = side * 14;

      const height = 7 + (i % 3) * 2;
      const width = 9;

      makeBox(x, height / 2, z, width, height, 9, color);

      // Снег на крыше
      makeBox(x, height + 0.12, z, width + 0.25, 0.25, 9.2, 0xe9f0f2);

      // Окна
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const windowMesh = new THREE.Mesh(
            new THREE.BoxGeometry(1.25, 1.3, 0.12),
            new THREE.MeshStandardMaterial({
              color: (i + row + col) % 4 === 0 ? 0xffd99b : 0x354c5a,
              emissive: (i + row + col) % 4 === 0 ? 0x49300d : 0x000000
            })
          );

          windowMesh.position.set(
            x + (col - 1) * 2.5,
            2.3 + row * 2,
            z + side * 4.57
          );

          scene.add(windowMesh);
        }
      }
    }
  }

  // Фонари
  for (let z = -55; z < 45; z += 18) {
    for (const side of [-1, 1]) {
      const x = side * 7.5;

      makeBox(x, 2.4, z, 0.16, 4.8, 0.16, 0x30383d);
      makeBox(x, 4.8, z, 1.1, 0.12, 0.12, 0x30383d);

      const lamp = new THREE.PointLight(0xffd59a, 0.8, 9);
      lamp.position.set(x, 4.5, z);
      scene.add(lamp);
    }
  }

  // Персонаж
  const player = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.42, 0.75, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x344a5b })
  );
  body.position.y = 1.05;
  body.castShadow = true;
  player.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.29, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xc49b7b })
  );
  head.position.y = 1.8;
  head.castShadow = true;
  player.add(head);

  const hat = new THREE.Mesh(
    new THREE.SphereGeometry(0.31, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x222b32 })
  );
  hat.position.y = 2.02;
  player.add(hat);

  scene.add(player);
  player.position.set(0, 0, 5);

  // Снежинки
  const snowCount = options.getQuality() === "low" ? 350 : 900;
  const snowPositions = new Float32Array(snowCount * 3);

  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 80;
    snowPositions[i * 3 + 1] = Math.random() * 35;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 100;
  }

  const snowGeometry = new THREE.BufferGeometry();
  snowGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(snowPositions, 3)
  );

  const snow = new THREE.Points(
    snowGeometry,
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.12,
      transparent: true,
      opacity: 0.85
    })
  );

  scene.add(snow);

  // Управление
  let moveX = 0;
  let moveY = 0;
  let cameraMode = "third";
  let paused = false;
  let joystickPointer = null;
  let cameraAngle = 0;

  const keys = {};

  window.addEventListener("keydown", e => {
    keys[e.key.toLowerCase()] = true;
  });

  window.addEventListener("keyup", e => {
    keys[e.key.toLowerCase()] = false;
  });

  const joystickArea = document.getElementById("joystickArea");
  const joystickKnob = document.getElementById("joystickKnob");

  function updateJoystick(e) {
    const rect = joystickArea.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    let dx = e.clientX - centerX;
    let dy = e.clientY - centerY;

    const max = 43;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance > max) {
      dx = dx / distance * max;
      dy = dy / distance * max;
    }

    moveX = dx / max;
    moveY = dy / max;

    joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  joystickArea.addEventListener("pointerdown", e => {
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

  // Камера
  function updateCamera() {
    if (cameraMode === "third") {
      const distance = 6;

      const target = new THREE.Vector3(
        player.position.x + Math.sin(cameraAngle) * distance,
        4,
        player.position.z + Math.cos(cameraAngle) * distance
      );

      camera.position.lerp(target, 0.12);
      camera.lookAt(player.position.x, 1.2, player.position.z);
    } else {
      const forward = new THREE.Vector3(
        -Math.sin(cameraAngle),
        0,
        -Math.cos(cameraAngle)
      );

      camera.position.set(
        player.position.x,
        1.65,
        player.position.z
      );

      camera.lookAt(
        player.position.x + forward.x * 5,
        1.55,
        player.position.z + forward.z * 5
      );
    }
  }

  // Движение
  function updatePlayer(delta) {
    let x = moveX;
    let y = moveY;

    if (keys["w"] || keys["arrowup"]) y -= 1;
    if (keys["s"] || keys["arrowdown"]) y += 1;
    if (keys["a"] || keys["arrowleft"]) x -= 1;
    if (keys["d"] || keys["arrowright"]) x += 1;

    const length = Math.sqrt(x * x + y * y);

    if (length > 1) {
      x /= length;
      y /= length;
    }

    const speed = 4.2;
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

    player.position.addScaledVector(forward, -y * speed * delta);
    player.position.addScaledVector(right, x * speed * delta);

    if (length > 0.1) {
      player.rotation.y = Math.atan2(-x, y) + cameraAngle;
    }
  }

  // Анимация
  function animateSnow(delta) {
    const positions = snowGeometry.attributes.position.array;

    for (let i = 0; i < snowCount; i++) {
      positions[i * 3 + 1] -= delta * 2.2;
      positions[i * 3] += Math.sin(clock.elapsedTime + i) * delta * 0.15;

      if (positions[i * 3 + 1] < 0) {
        positions[i * 3 + 1] = 30 + Math.random() * 5;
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
    animateSnow(delta);

    renderer.render(scene, camera);
  }

  animate();

  // Размер экрана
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
