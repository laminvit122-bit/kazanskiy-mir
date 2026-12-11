
const screens = {
  main: document.getElementById("mainMenu"),
  modes: document.getElementById("modeMenu"),
  settings: document.getElementById("settingsMenu"),
  game: document.getElementById("gameScreen"),
  pause: document.getElementById("pauseMenu")
};

let gameInstance = null;
let notificationTimer = null;

function showScreen(name) {
  Object.values(screens).forEach(screen => screen.classList.add("hidden"));
  screens[name].classList.remove("hidden");
}

function notify(message) {
  const box = document.getElementById("notification");
  box.textContent = message;
  box.classList.remove("hidden");

  clearTimeout(notificationTimer);
  notificationTimer = setTimeout(() => {
    box.classList.add("hidden");
  }, 2300);
}

document.getElementById("playButton").addEventListener("click", () => {
  showScreen("modes");
});

document.getElementById("settingsButton").addEventListener("click", () => {
  showScreen("settings");
});

document.getElementById("exitButton").addEventListener("click", () => {
  notify("Чтобы выйти, закрой игру через меню телефона.");
});

document.getElementById("backButton").addEventListener("click", () => {
  showScreen("main");
});

document.getElementById("settingsBackButton").addEventListener("click", () => {
  showScreen("main");
});

document.querySelectorAll("[data-coming]").forEach(button => {
  button.addEventListener("click", () => {
    notify("Этот режим ещё в разработке.");
  });
});

document.getElementById("sandboxButton").addEventListener("click", async () => {
  showScreen("game");

  try {
    if (!gameInstance) {
      const module = await import("./game.js");
      gameInstance = module.createGame({
        container: document.getElementById("gameCanvas"),
        getQuality: () => document.getElementById("graphicsQuality").value,
        getSensitivity: () => Number(document.getElementById("cameraSensitivity").value)
      });
    } else {
      gameInstance.resume();
    }
  } catch (error) {
    console.error(error);
    notify("Не удалось загрузить 3D-мир. Проверь интернет и обнови страницу.");
  }
});

document.getElementById("pauseButton").addEventListener("click", () => {
  if (gameInstance) gameInstance.pause();
  showScreen("pause");
});

document.getElementById("continueButton").addEventListener("click", () => {
  showScreen("game");
  if (gameInstance) gameInstance.resume();
});

document.getElementById("returnMenuButton").addEventListener("click", () => {
  if (gameInstance) gameInstance.pause();
  showScreen("main");
});

document.getElementById("cameraButton").addEventListener("click", () => {
  if (gameInstance) {
    const mode = gameInstance.toggleCamera();
    document.getElementById("cameraButton").textContent =
      mode === "first" ? "КАМЕРА: 1 ЛИЦО" : "КАМЕРА: 3 ЛИЦО";
  }
});
