(() => {
  // src/config.js
  var WORLD_HEIGHT = 800;
  var LEVEL_WIDTH = 5e3;
  var GROUND_HEIGHT = 40;
  var BLOCKADE_WIDTH = 40;
  var BLOCKADE_HEIGHT = 200;
  var GROUND_Y = WORLD_HEIGHT - GROUND_HEIGHT;
  var GRAVITY = 2200;
  var MOVE_SPEED = 300;
  var JUMP_SPEED = 1650;
  var COYOTE_TIME = 0.12;
  var JUMP_BUFFER_TIME = 0.12;
  var MAX_FRAME_TIME = 0.05;
  var GameState = Object.freeze({
    READY: "ready",
    PLAYING: "playing",
    PAUSED: "paused",
    FINISHED: "finished",
    ERROR: "error"
  });
  var calculateViewport = (width, height, pixelRatio = 1) => {
    const renderScale = Math.min(1, height / WORLD_HEIGHT);
    return {
      devicePixelRatio: Math.min(pixelRatio || 1, 2),
      renderScale,
      viewportWidth: width / renderScale,
      viewportHeight: height / renderScale
    };
  };

  // src/assets.js
  var spriteSources = {
    player: "./assets/sprites/player.png",
    playerLeft: "./assets/sprites/player-left.png",
    playerRight: "./assets/sprites/player-right.png",
    fly: "./assets/sprites/fly.png",
    hazardsAtlas: "./assets/sprites/hazards-atlas.png",
    toilet: "./assets/sprites/toilet.png",
    platform: "./assets/sprites/platform.png",
    bathroomBackground: "./assets/themes/bathroom-background.png",
    bathroomAtlas: "./assets/themes/bathroom-atlas.png",
    sewerBackground: "./assets/themes/sewer-background.png",
    sewerAtlas: "./assets/themes/sewer-atlas.png",
    festivalBackground: "./assets/themes/festival-background.png",
    festivalAtlas: "./assets/themes/festival-atlas.png",
    royalBackground: "./assets/themes/royal-background.png",
    royalAtlas: "./assets/themes/royal-atlas.png",
    porcelainBackground: "./assets/themes/porcelain-background.png",
    porcelainAtlas: "./assets/themes/porcelain-atlas.png",
    pipeBackground: "./assets/themes/pipe-background.png",
    pipeAtlas: "./assets/themes/pipe-atlas.png"
  };
  var loadSprites = (ImageConstructor = Image, onProgress = () => {
  }) => {
    const sprites = {};
    const total = Object.keys(spriteSources).length;
    let loaded = 0;
    const ready = Promise.all(
      Object.entries(spriteSources).map(
        ([name, source]) => new Promise((resolve, reject) => {
          const image = new ImageConstructor();
          sprites[name] = image;
          image.addEventListener("load", () => {
            loaded += 1;
            onProgress({ loaded, total, percent: Math.round(loaded / total * 100) });
            resolve();
          }, { once: true });
          image.addEventListener(
            "error",
            () => reject(new Error(`Sprite konnte nicht geladen werden: ${source}`)),
            { once: true }
          );
          image.src = source;
        })
      )
    );
    return { sprites, ready, total };
  };

  // src/input.js
  var InputController = class {
    constructor() {
      this.left = false;
      this.right = false;
      this.jumpBufferRemaining = 0;
      this.heldMovement = /* @__PURE__ */ new Set();
      this.touchResetters = [];
    }
    get hasBufferedJump() {
      return this.jumpBufferRemaining > 0;
    }
    queueJump() {
      this.jumpBufferRemaining = JUMP_BUFFER_TIME;
    }
    consumeJump() {
      this.jumpBufferRemaining = 0;
    }
    tick(deltaTime) {
      this.jumpBufferRemaining = Math.max(0, this.jumpBufferRemaining - deltaTime);
    }
    reset() {
      this.heldMovement.clear();
      this.touchResetters.forEach((clear) => clear());
      this.left = false;
      this.right = false;
      this.jumpBufferRemaining = 0;
    }
    updateMovement() {
      this.left = this.heldMovement.has("arrowleft") || this.heldMovement.has("a") || this.heldMovement.has("touch-left");
      this.right = this.heldMovement.has("arrowright") || this.heldMovement.has("d") || this.heldMovement.has("touch-right");
    }
    bind(windowObject, touchControls = [], {
      onPause = () => {
      },
      onRestart = () => {
      },
      onFullscreen = () => {
      },
      onCheckpoint = () => {
      },
      onFocus = () => {
      },
      shouldHandleKeyboard = () => true
    } = {}) {
      windowObject.addEventListener("keydown", (event) => {
        var _a, _b, _c, _d, _e;
        if (!shouldHandleKeyboard() || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        if (((_a = event.target) == null ? void 0 : _a.isContentEditable) || ((_c = (_b = event.target) == null ? void 0 : _b.closest) == null ? void 0 : _c.call(_b, "input, select, textarea"))) return;
        if (event.key === " " && ((_e = (_d = event.target) == null ? void 0 : _d.closest) == null ? void 0 : _e.call(_d, "button, a, summary"))) return;
        const key = event.key.toLowerCase();
        if (["ArrowLeft", "ArrowRight", "ArrowUp", " ", "Escape"].includes(event.key) || ["a", "d", "w"].includes(key)) {
          event.preventDefault();
        }
        if (["arrowleft", "arrowright", "a", "d"].includes(key)) {
          this.heldMovement.add(key);
          this.updateMovement();
        }
        if (!event.repeat && (event.key === "Escape" || key === "p")) {
          onPause();
        }
        if (!event.repeat && key === "r") onRestart();
        if (!event.repeat && key === "f") onFullscreen();
        if (!event.repeat && key === "c") onCheckpoint();
        if (!event.repeat && key === "h") onFocus();
        if (!event.repeat && (event.key === "ArrowUp" || event.key === " " || event.code === "Space" || key === "w")) {
          this.queueJump();
        }
      });
      windowObject.addEventListener("keyup", (event) => {
        const key = event.key.toLowerCase();
        if (this.heldMovement.delete(key)) this.updateMovement();
      });
      windowObject.addEventListener("blur", () => this.reset());
      touchControls.forEach((button) => {
        const control = button.dataset.control;
        const pointers = /* @__PURE__ */ new Set();
        button.setAttribute("aria-pressed", "false");
        this.touchResetters.push(() => {
          pointers.clear();
          button.setAttribute("aria-pressed", "false");
        });
        const press = (event) => {
          var _a;
          event.preventDefault();
          if (pointers.has(event.pointerId)) return;
          pointers.add(event.pointerId);
          (_a = button.setPointerCapture) == null ? void 0 : _a.call(button, event.pointerId);
          button.setAttribute("aria-pressed", "true");
          if (control === "left" || control === "right") {
            this.heldMovement.add(`touch-${control}`);
            this.updateMovement();
          }
          if (control === "jump") this.queueJump();
        };
        const release = (event) => {
          if (!pointers.delete(event.pointerId) || pointers.size > 0) return;
          event.preventDefault();
          button.setAttribute("aria-pressed", "false");
          if (this.heldMovement.delete(`touch-${control}`)) this.updateMovement();
        };
        button.addEventListener("pointerdown", press);
        button.addEventListener("pointerup", release);
        button.addEventListener("pointercancel", release);
        button.addEventListener("lostpointercapture", release);
        button.addEventListener("pointerleave", (event) => {
          var _a;
          if (!((_a = button.hasPointerCapture) == null ? void 0 : _a.call(button, event.pointerId))) release(event);
        });
      });
    }
  };

  // src/entities.js
  var drawThemeSprite = (ctx, sprites, theme, cropName, fallbackName, x, y, width, height) => {
    const atlas = (theme == null ? void 0 : theme.atlas) ? sprites[theme.atlas] : null;
    const crop = theme == null ? void 0 : theme[cropName];
    if (atlas && crop) {
      ctx.drawImage(atlas, ...crop, x, y, width, height);
    } else {
      ctx.drawImage(sprites[fallbackName], x, y, width, height);
    }
  };
  var Player = class {
    constructor(spawn = { x: 100, y: 400 }, options = {}) {
      var _a, _b;
      this.position = { ...spawn };
      this.previousPosition = { ...this.position };
      this.velocity = { x: 0, y: 0 };
      this.width = 40;
      this.height = 40;
      this.isGrounded = false;
      this.coyoteTimeRemaining = 0;
      this.lookDirection = "neutral";
      this.worldWidth = (_a = options.worldWidth) != null ? _a : LEVEL_WIDTH;
      this.groundY = (_b = options.groundY) != null ? _b : GROUND_Y;
      this.supportPlatform = null;
      this.hazardGraceRemaining = 0;
    }
    followSupportPlatform(deltaTime = 0) {
      var _a, _b;
      if (!((_a = this.supportPlatform) == null ? void 0 : _a.active)) return;
      this.position.x += this.supportPlatform.movementDelta.x;
      this.position.y += this.supportPlatform.movementDelta.y;
      this.position.x += ((_b = this.supportPlatform.surfaceSpeed) != null ? _b : 0) * deltaTime;
      this.position.x = Math.max(0, Math.min(this.position.x, this.worldWidth - this.width));
    }
    update(deltaTime, input, canMove = true) {
      this.previousPosition = { ...this.position };
      this.hazardGraceRemaining = Math.max(0, this.hazardGraceRemaining - deltaTime);
      const horizontalInput = Number(input.right) - Number(input.left);
      this.velocity.x = canMove ? horizontalInput * MOVE_SPEED : 0;
      if (horizontalInput < 0) this.lookDirection = "left";
      if (horizontalInput > 0) this.lookDirection = "right";
      if (this.isGrounded) {
        this.coyoteTimeRemaining = COYOTE_TIME;
      } else {
        this.coyoteTimeRemaining = Math.max(0, this.coyoteTimeRemaining - deltaTime);
      }
      input.tick(deltaTime);
      if (input.hasBufferedJump && this.coyoteTimeRemaining > 0 && canMove) {
        this.velocity.y = -JUMP_SPEED;
        this.isGrounded = false;
        this.coyoteTimeRemaining = 0;
        input.consumeJump();
      }
      this.velocity.y += GRAVITY * deltaTime;
      this.position.x += this.velocity.x * deltaTime;
      this.position.y += this.velocity.y * deltaTime;
      this.position.x = Math.max(0, Math.min(this.position.x, this.worldWidth - this.width));
      this.isGrounded = false;
      const floorY = this.groundY - this.height;
      if (this.position.y >= floorY) {
        this.position.y = floorY;
        this.velocity.y = 0;
        this.isGrounded = true;
      }
      if (this.position.y < 0) {
        this.position.y = 0;
        this.velocity.y = Math.max(0, this.velocity.y);
      }
    }
    draw(ctx, cameraX, sprites) {
      const sprite = this.lookDirection === "left" ? sprites.playerLeft : this.lookDirection === "right" ? sprites.playerRight : sprites.player;
      ctx.drawImage(sprite, this.position.x - cameraX, this.position.y, this.width, this.height);
    }
  };
  var Platform = class {
    constructor(x, y, type = "normal", options = {}) {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i;
      this.position = { x, y };
      this.previousPosition = { ...this.position };
      this.origin = { ...this.position };
      this.width = 200;
      this.height = 40;
      this.type = type;
      this.active = true;
      this.range = (_a = options.range) != null ? _a : 140;
      this.speed = (_b = options.speed) != null ? _b : 110;
      this.phase = (_c = options.phase) != null ? _c : 0;
      this.elapsed = 0;
      this.activeDuration = (_d = options.activeDuration) != null ? _d : 2.4;
      this.inactiveDuration = (_e = options.inactiveDuration) != null ? _e : 1.2;
      this.respawnDuration = (_f = options.respawnDuration) != null ? _f : 2.5;
      this.breakDelay = (_g = options.breakDelay) != null ? _g : 0.45;
      this.breakRemaining = 0;
      this.inactiveRemaining = 0;
      this.surfaceSpeed = type === "conveyor-left" ? -((_h = options.surfaceSpeed) != null ? _h : 150) : type === "conveyor-right" ? (_i = options.surfaceSpeed) != null ? _i : 150 : 0;
      this.movementDelta = { x: 0, y: 0 };
      this.movementVelocity = { x: 0, y: 0 };
    }
    update(deltaTime) {
      this.previousPosition = { ...this.position };
      this.elapsed += deltaTime;
      if (this.type === "fragile" && !this.active) {
        this.inactiveRemaining = Math.max(0, this.inactiveRemaining - deltaTime);
        this.active = this.inactiveRemaining === 0;
        this.movementDelta = { x: 0, y: 0 };
        this.movementVelocity = { x: 0, y: 0 };
        return;
      }
      if (this.type === "fragile" && this.breakRemaining > 0) {
        this.breakRemaining = Math.max(0, this.breakRemaining - deltaTime);
        if (this.breakRemaining === 0) {
          this.active = false;
          this.inactiveRemaining = this.respawnDuration;
        }
        this.movementDelta = { x: 0, y: 0 };
        this.movementVelocity = { x: 0, y: 0 };
        return;
      }
      if (this.type === "timed") {
        const cycleDuration = this.activeDuration + this.inactiveDuration;
        this.active = (this.elapsed + this.phase) % cycleDuration < this.activeDuration;
        this.movementDelta = { x: 0, y: 0 };
        this.movementVelocity = { x: 0, y: 0 };
        return;
      }
      if (this.type !== "moving-x" && this.type !== "moving-y") {
        this.movementDelta = { x: 0, y: 0 };
        this.movementVelocity = { x: 0, y: 0 };
        return;
      }
      const offset = Math.sin(this.phase + this.elapsed * this.speed / this.range) * this.range;
      if (this.type === "moving-x") this.position.x = this.origin.x + offset;
      if (this.type === "moving-y") this.position.y = this.origin.y + offset;
      this.movementDelta = {
        x: this.position.x - this.previousPosition.x,
        y: this.position.y - this.previousPosition.y
      };
      this.movementVelocity = {
        x: this.movementDelta.x / deltaTime,
        y: this.movementDelta.y / deltaTime
      };
    }
    draw(ctx, cameraX, sprites, theme) {
      if (!this.active && this.type !== "timed") return;
      if (this.type === "timed") {
        const cycleTime = (this.elapsed + this.phase) % (this.activeDuration + this.inactiveDuration);
        const remaining = this.activeDuration - cycleTime;
        ctx.save();
        ctx.globalAlpha = this.active ? remaining < 0.55 ? 0.42 : 1 : 0.12;
      }
      drawThemeSprite(
        ctx,
        sprites,
        theme,
        "platformCrop",
        "platform",
        this.position.x - cameraX,
        this.position.y,
        this.width,
        this.height
      );
      if (this.type === "timed") ctx.restore();
      if (this.type === "bounce" || this.type === "fragile") {
        ctx.save();
        const breakProgress = this.type === "fragile" && this.breakRemaining > 0 ? 1 - this.breakRemaining / this.breakDelay : 0;
        ctx.globalAlpha = this.type === "fragile" ? 0.3 + breakProgress * 0.45 : 0.36;
        ctx.fillStyle = this.type === "bounce" ? "#55e6ff" : breakProgress > 0.5 ? "#ff6b35" : "#fff3a0";
        ctx.fillRect(this.position.x - cameraX, this.position.y, this.width, this.height);
        ctx.restore();
      }
      if (this.type === "conveyor-left" || this.type === "conveyor-right") {
        ctx.save();
        ctx.beginPath();
        ctx.rect(this.position.x - cameraX, this.position.y, this.width, this.height);
        ctx.clip();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = "#101010";
        const direction = this.type === "conveyor-left" ? -1 : 1;
        const animationOffset = this.elapsed * Math.abs(this.surfaceSpeed) * direction % 40;
        for (let x = -40; x < this.width + 40; x += 40) {
          ctx.fillRect(this.position.x - cameraX + x + animationOffset, this.position.y + 29, 20, 4);
        }
        ctx.restore();
      }
    }
  };
  var Blockade = class {
    constructor(x, y) {
      this.position = { x, y };
      this.width = BLOCKADE_WIDTH;
      this.height = BLOCKADE_HEIGHT;
    }
    draw(ctx, cameraX, sprites, theme) {
      ctx.save();
      ctx.translate(this.position.x - cameraX + this.width, this.position.y);
      ctx.rotate(Math.PI / 2);
      drawThemeSprite(ctx, sprites, theme, "platformCrop", "platform", 0, 0, this.height, this.width);
      ctx.restore();
    }
  };
  var CheckPoint = class {
    constructor(x, y, order) {
      this.position = { x, y };
      this.width = 40;
      this.height = 70;
      this.order = order;
      this.claimed = false;
    }
    draw(ctx, cameraX, sprites, theme) {
      if (!this.claimed) {
        drawThemeSprite(
          ctx,
          sprites,
          theme,
          "toiletCrop",
          "toilet",
          this.position.x - cameraX,
          this.position.y,
          this.width,
          this.height
        );
      }
    }
  };
  var Fly = class {
    constructor(x, y, type = "normal") {
      this.position = { x, y };
      this.bodySize = 10;
      this.collected = false;
      this.type = type;
    }
    draw(ctx, cameraX, sprites) {
      if (!this.collected) {
        const size = this.bodySize * 4;
        if (this.type !== "normal") {
          ctx.save();
          ctx.fillStyle = this.type === "gold" ? "#ffd700" : "#6ee7ff";
          ctx.globalAlpha = 0.55;
          ctx.beginPath();
          ctx.arc(this.position.x - cameraX, this.position.y, size * 0.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.drawImage(sprites.fly, this.position.x - cameraX - size / 2, this.position.y - size / 2, size, size);
      }
    }
    collectIfTouching(player) {
      if (this.collected) return false;
      const x = player.position.x + player.width / 2 - this.position.x;
      const y = player.position.y + player.height / 2 - this.position.y;
      if (Math.hypot(x, y) < player.width / 2 + this.bodySize) {
        this.collected = true;
        return true;
      }
      return false;
    }
  };

  // src/level-validation.js
  var PLATFORM_TYPES = /* @__PURE__ */ new Set([
    void 0,
    "normal",
    "bounce",
    "fragile",
    "moving-x",
    "moving-y",
    "timed",
    "conveyor-left",
    "conveyor-right",
    "one-way"
  ]);
  var MISSION_TYPES = /* @__PURE__ */ new Set(["time", "flies", "combo", "score"]);
  var FLY_TYPES = /* @__PURE__ */ new Set([void 0, "normal", "gold", "time"]);
  var HAZARD_TYPES = /* @__PURE__ */ new Set(["brush", "water"]);
  var validOptions = (options = {}, positive = [], nonnegative = []) => positive.every((key) => options[key] === void 0 || Number.isFinite(options[key]) && options[key] > 0) && nonnegative.every((key) => options[key] === void 0 || Number.isFinite(options[key]) && options[key] >= 0);
  var assertPointInLevel = (level, point, label) => {
    var _a;
    const [x, y] = point;
    const height = (_a = level.height) != null ? _a : WORLD_HEIGHT;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > level.width || y < 0 || y > height) {
      throw new Error(`${label} liegt au\xDFerhalb des Levels: ${level.id}`);
    }
  };
  var validateLevelDefinitions = (levels) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m;
    if (!Array.isArray(levels) || !levels.length) throw new Error("Die Kampagne ben\xF6tigt mindestens ein Level.");
    const ids = /* @__PURE__ */ new Set();
    for (const level of levels) {
      if (!level || typeof level !== "object" || Array.isArray(level)) {
        throw new Error("Ung\xFCltige Leveldefinition.");
      }
      if (typeof level.id !== "string" || !level.id.trim() || ids.has(level.id)) {
        throw new Error(`Ung\xFCltige oder doppelte Level-ID: ${level.id}`);
      }
      ids.add(level.id);
      if (level.description !== void 0 && (typeof level.description !== "string" || !level.description.trim())) {
        throw new Error(`Ung\xFCltiger Levelbeschreibung: ${level.id}`);
      }
      if (level.name !== void 0 && (typeof level.name !== "string" || !level.name.trim())) {
        throw new Error(`Ung\xFCltiger Levelname: ${level.id}`);
      }
      if (level.mode !== void 0 && level.mode !== "horizontal" && level.mode !== "vertical") {
        throw new Error(`Unbekannte Levelrichtung: ${level.id}`);
      }
      const height = (_a = level.height) != null ? _a : WORLD_HEIGHT;
      if (!Number.isFinite(level.width) || level.width <= 0 || !Number.isFinite(height) || height <= 0) {
        throw new Error(`Ung\xFCltige Levelgr\xF6\xDFe: ${level.id}`);
      }
      if (height <= GROUND_HEIGHT) {
        throw new Error(`Kein Spielraum oberhalb des Bodens: ${level.id}`);
      }
      if (!Number.isInteger(level.difficulty) || level.difficulty < 1 || level.difficulty > 5) {
        throw new Error(`Ung\xFCltiger Schwierigkeitsgrad: ${level.id}`);
      }
      if (![(_b = level.theme) == null ? void 0 : _b.background, (_c = level.theme) == null ? void 0 : _c.atlas].every((asset) => typeof asset === "string" && asset.trim())) {
        throw new Error(`Unvollst\xE4ndiges Levelthema: ${level.id}`);
      }
      for (const key of ["platformCrop", "toiletCrop"]) {
        const crop = level.theme[key];
        if (crop === void 0) continue;
        if (!Array.isArray(crop) || crop.length !== 4 || Array.from(crop).some((value, index) => !Number.isFinite(value) || (index < 2 ? value < 0 : value <= 0))) {
          throw new Error(`Ung\xFCltiger Grafikausschnitt (${key}): ${level.id}`);
        }
      }
      if (!Array.isArray(level.missions) || level.missions.length !== 3) {
        throw new Error(`Jedes Level ben\xF6tigt drei Missionen: ${level.id}`);
      }
      const missionIds = new Set(Array.from(level.missions, (mission) => mission == null ? void 0 : mission.id));
      if (level.missions.some((mission) => (mission == null ? void 0 : mission.label) !== void 0 && (typeof mission.label !== "string" || !mission.label.trim()))) {
        throw new Error(`Ung\xFCltige Missionsbeschreibung: ${level.id}`);
      }
      if (missionIds.size !== level.missions.length || missionIds.has(void 0) || level.missions.some(
        (mission) => typeof (mission == null ? void 0 : mission.id) !== "string" || !mission.id.trim() || !MISSION_TYPES.has(mission.type) || !Number.isFinite(mission.target) || mission.target <= 0 || mission.type !== "time" && !Number.isInteger(mission.target)
      )) {
        throw new Error(`Ung\xFCltige Missionen: ${level.id}`);
      }
      const groups = {
        platforms: level.platforms,
        flies: level.flies,
        checkpoints: level.checkpoints,
        blockades: (_d = level.blockades) != null ? _d : [],
        hazards: (_e = level.hazards) != null ? _e : []
      };
      for (const [group, entries] of Object.entries(groups)) {
        if (!Array.isArray(entries) || Array.from(entries).some((entry) => !Array.isArray(entry) || entry.length < 2)) {
          throw new Error(`Ung\xFCltige Objektliste (${group}): ${level.id}`);
        }
      }
      if (level.platforms.some((platform) => !PLATFORM_TYPES.has(platform[2]))) {
        throw new Error(`Unbekannter Plattformtyp: ${level.id}`);
      }
      if (level.flies.some((fly) => !FLY_TYPES.has(fly[2]))) {
        throw new Error(`Unbekannter Fliegentyp: ${level.id}`);
      }
      if (((_f = level.hazards) != null ? _f : []).some((hazard) => !HAZARD_TYPES.has(hazard[2]))) {
        throw new Error(`Unbekannter Gefahrentyp: ${level.id}`);
      }
      assertPointInLevel(level, [(_g = level.spawn) == null ? void 0 : _g.x, (_h = level.spawn) == null ? void 0 : _h.y], "Spawnpunkt");
      level.platforms.forEach((point) => assertPointInLevel(level, point, "Plattform"));
      for (const [x, y] of (_i = level.blockades) != null ? _i : []) {
        if (!Number.isFinite(x) || !Number.isFinite(y) || x <= -BLOCKADE_WIDTH || x >= level.width || y <= -BLOCKADE_HEIGHT || y >= ((_j = level.height) != null ? _j : WORLD_HEIGHT)) {
          throw new Error(`Hindernis liegt au\xDFerhalb des Levels: ${level.id}`);
        }
      }
      level.flies.forEach((point) => assertPointInLevel(level, point, "Fliege"));
      level.checkpoints.forEach((point) => assertPointInLevel(level, point, "Checkpoint"));
      ((_k = level.hazards) != null ? _k : []).forEach((point) => assertPointInLevel(level, point, "Gefahr"));
      for (const [label, entries] of [["Plattform", level.platforms], ["Gefahr", (_l = level.hazards) != null ? _l : []]]) {
        if (entries.some(([, , , options]) => options !== void 0 && (!options || typeof options !== "object" || Array.isArray(options)))) {
          throw new Error(`Ung\xFCltige Optionen f\xFCr ${label}: ${level.id}`);
        }
      }
      if (level.platforms.some(([, , type, options]) => (type === "moving-x" || type === "moving-y") && !validOptions(options, ["range", "speed"], ["phase"]))) {
        throw new Error(`Ung\xFCltige Bewegungsparameter: ${level.id}`);
      }
      if (level.platforms.some(([, , type, options]) => type === "timed" && !validOptions(options, ["activeDuration", "inactiveDuration"], ["phase"]))) {
        throw new Error(`Ung\xFCltiger Plattform-Zeitzyklus: ${level.id}`);
      }
      if (level.platforms.some(([, , type, options]) => type === "fragile" && !validOptions(options, ["respawnDuration"], ["breakDelay"]))) {
        throw new Error(`Ung\xFCltige Bruchplattform-Zeiten: ${level.id}`);
      }
      if (level.platforms.some(([, , type, options]) => (type === "conveyor-left" || type === "conveyor-right") && !validOptions(options, ["surfaceSpeed"], []))) {
        throw new Error(`Ung\xFCltige F\xF6rderband-Geschwindigkeit: ${level.id}`);
      }
      if (((_m = level.hazards) != null ? _m : []).some(([, , type, options]) => !validOptions(options, ["width", "height", ...type === "water" ? ["activeDuration", "inactiveDuration"] : []], ["phase"]))) {
        throw new Error(`Ung\xFCltige Gefahrenparameter: ${level.id}`);
      }
      if (!level.checkpoints.length) throw new Error(`Level ben\xF6tigt einen Ziel-Checkpoint: ${level.id}`);
      const checkpointOrders = level.checkpoints.map((checkpoint) => checkpoint[2]);
      if (checkpointOrders.some((order, index) => order !== index + 1)) {
        throw new Error(`Checkpoint-Reihenfolge ist ung\xFCltig: ${level.id}`);
      }
    }
    return levels;
  };

  // src/levels.js
  var LEVELS = Object.freeze(validateLevelDefinitions([
    {
      id: "bathroom-run",
      name: "Badezimmer-Sprint",
      description: "Der klassische horizontale Lauf zur letzten Toilette.",
      difficulty: 1,
      missions: [
        { id: "bathroom-collector", label: "Sammle alle 20 Fliegen", type: "flies", target: 20 },
        { id: "bathroom-speed", label: "Schaffe das Level in 100 Sekunden", type: "time", target: 100 },
        { id: "bathroom-combo", label: "Erreiche eine \xD73-Combo", type: "combo", target: 3 }
      ],
      theme: {
        background: "bathroomBackground",
        atlas: "bathroomAtlas",
        platformCrop: [0, 600, 850, 300],
        toiletCrop: [850, 250, 404, 680]
      },
      width: 5e3,
      spawn: { x: 100, y: 400 },
      platforms: [
        [500, 450],
        [700, 400],
        [850, 350],
        [900, 350],
        [1050, 150],
        [2500, 450, "bounce"],
        [2900, 400],
        [3150, 350],
        [3900, 450, "moving-y", { range: 110, speed: 90 }],
        [4200, 400, "fragile"],
        [4400, 200],
        [4550, 200],
        [4700, 150]
      ],
      blockades: [[1210, -10], [2860, 240], [2860, 0], [4860, -10]],
      flies: [
        [550, 350],
        [700, 250],
        [1100, 450, "gold"],
        [1450, 350],
        [1800, 250],
        [2e3, 450],
        [2300, 350],
        [2500, 150, "time"],
        [2875, 220],
        [3e3, 450],
        [3250, 250],
        [3400, 450],
        [3600, 250],
        [3780, 750],
        [3900, 550],
        [4050, 600],
        [4300, 250],
        [4500, 100, "gold"],
        [4700, 20],
        [4800, 500]
      ],
      checkpoints: [[1170, 80, 1], [2900, 330, 2], [4800, 80, 3]],
      hazards: [[2050, 630, "water", { phase: 0.4 }]]
    },
    {
      id: "sewer-shortcut",
      name: "Kanal-K\xFCrzel",
      description: "K\xFCrzer, aber mit Sprungpolstern und zerbrechlichen Steinen.",
      difficulty: 2,
      missions: [
        { id: "sewer-collector", label: "Sammle alle 10 Fliegen", type: "flies", target: 10 },
        { id: "sewer-speed", label: "Schaffe das Level in 75 Sekunden", type: "time", target: 75 },
        { id: "sewer-score", label: "Erreiche 12.000 Punkte", type: "score", target: 12e3 }
      ],
      theme: {
        background: "sewerBackground",
        atlas: "sewerAtlas",
        platformCrop: [0, 560, 810, 310],
        toiletCrop: [800, 240, 454, 650]
      },
      width: 3600,
      spawn: { x: 80, y: 600 },
      platforms: [
        [380, 560],
        [650, 430, "bounce"],
        [930, 260],
        [1250, 430, "fragile"],
        [1550, 600, "conveyor-right", { surfaceSpeed: 170 }],
        [1850, 420, "bounce"],
        [2200, 230, "timed", { activeDuration: 2.7, inactiveDuration: 1.1 }],
        [2550, 420, "fragile"],
        [2900, 300, "moving-y", { range: 90, speed: 95 }],
        [3250, 160]
      ],
      blockades: [[1100, 560], [2350, 500], [3500, -10]],
      flies: [
        [450, 500],
        [700, 350],
        [980, 190, "gold"],
        [1300, 360],
        [1600, 530],
        [1900, 350, "time"],
        [2250, 160],
        [2600, 350],
        [2950, 230],
        [3300, 90, "gold"]
      ],
      checkpoints: [[1050, 490, 1], [2300, 430, 2], [3400, 90, 3]],
      hazards: [[1680, 650, "brush"], [2750, 610, "water", { phase: 0.8 }]]
    },
    {
      id: "festival-flush",
      name: "Festival-Flucht",
      description: "Ein riskanter Expertenlauf mit wertvollen Fliegen.",
      difficulty: 3,
      missions: [
        { id: "festival-collector", label: "Sammle alle 11 Fliegen", type: "flies", target: 11 },
        { id: "festival-combo", label: "Erreiche eine \xD74-Combo", type: "combo", target: 4 },
        { id: "festival-score", label: "Erreiche 16.000 Punkte", type: "score", target: 16e3 }
      ],
      theme: {
        background: "festivalBackground",
        atlas: "festivalAtlas",
        platformCrop: [0, 510, 930, 390],
        toiletCrop: [900, 230, 354, 680]
      },
      width: 4200,
      spawn: { x: 100, y: 680 },
      platforms: [
        [420, 600, "fragile"],
        [720, 460, "moving-x", { range: 120, speed: 115 }],
        [1050, 300, "bounce"],
        [1400, 180],
        [1750, 420, "fragile"],
        [2100, 260, "conveyor-left", { surfaceSpeed: 190 }],
        [2450, 520, "bounce"],
        [2800, 330, "moving-y", { range: 110, speed: 105 }],
        [3150, 180, "fragile"],
        [3500, 380, "timed", { activeDuration: 2.2, inactiveDuration: 1.2 }],
        [3850, 140]
      ],
      blockades: [[1550, 500], [3e3, 420], [4100, -10]],
      flies: [
        [470, 530],
        [770, 390],
        [1100, 230, "gold"],
        [1450, 110, "gold"],
        [1800, 350],
        [2150, 190, "time"],
        [2500, 450],
        [2850, 260],
        [3200, 110, "gold"],
        [3550, 310],
        [3900, 70, "gold"]
      ],
      checkpoints: [[1500, 430, 1], [2950, 350, 2], [4e3, 70, 3]],
      hazards: [[1620, 650, "brush"], [2670, 610, "water"], [3650, 650, "brush", { width: 70, height: 100 }]]
    },
    {
      id: "royal-flush",
      name: "Royal Flush",
      description: "Vertikaler Aufstieg mit der direkten Steuerung aus den normalen Levels.",
      difficulty: 3,
      missions: [
        { id: "royal-climber", label: "Erreiche das Ziel in 150 Sekunden", type: "time", target: 150 },
        { id: "royal-collector", label: "Sammle mindestens 12 Fliegen", type: "flies", target: 12 },
        { id: "royal-score", label: "Erreiche 15.000 Punkte", type: "score", target: 15e3 }
      ],
      theme: {
        background: "royalBackground",
        atlas: "royalAtlas",
        platformCrop: [0, 500, 840, 360],
        toiletCrop: [820, 160, 434, 750]
      },
      mode: "vertical",
      width: 1e3,
      height: 3200,
      spawn: { x: 100, y: 3100 },
      platforms: [
        [80, 3140],
        [360, 2980, "moving-x", { range: 150, speed: 110 }],
        [680, 2820],
        [300, 2640],
        [40, 2460],
        [430, 2290, "moving-y", { range: 90, speed: 90 }],
        [720, 2100, "conveyor-left", { surfaceSpeed: 160 }],
        [360, 1900, "moving-x", { range: 170, speed: 115 }],
        [60, 1710],
        [500, 1510],
        [750, 1310, "timed", { activeDuration: 2.8, inactiveDuration: 1 }],
        [380, 1110],
        [80, 900],
        [460, 690],
        [720, 470, "conveyor-right", { surfaceSpeed: 160 }],
        [390, 250]
      ],
      blockades: [],
      flies: [
        [460, 2910],
        [780, 2750],
        [400, 2570, "gold"],
        [130, 2390],
        [530, 2220, "time"],
        [820, 2030],
        [460, 1830],
        [150, 1640, "gold"],
        [590, 1440],
        [840, 1240],
        [470, 1040],
        [170, 830],
        [550, 620],
        [810, 400, "gold"]
      ],
      checkpoints: [[790, 2040, 1], [120, 830, 2], [470, 180, 3]],
      hazards: [[590, 2160, "brush"], [250, 1580, "water", { phase: 0.6 }], [600, 760, "brush"]]
    },
    {
      id: "porcelain-panic",
      name: "Porzellan-Panik",
      description: "Ein langer Endspurt durch eine vollautomatische Sanit\xE4rfabrik.",
      difficulty: 4,
      missions: [
        { id: "porcelain-collector", label: "Sammle alle 16 Fliegen", type: "flies", target: 16 },
        { id: "porcelain-speed", label: "Schaffe das Level in 125 Sekunden", type: "time", target: 125 },
        { id: "porcelain-score", label: "Erreiche 24.000 Punkte", type: "score", target: 24e3 }
      ],
      theme: {
        background: "porcelainBackground",
        atlas: "porcelainAtlas",
        platformCrop: [0, 420, 910, 360],
        toiletCrop: [930, 260, 324, 570]
      },
      width: 5600,
      spawn: { x: 80, y: 650 },
      platforms: [
        [300, 610, "conveyor-right", { surfaceSpeed: 210 }],
        [620, 500, "moving-y", { range: 90, speed: 120 }],
        [940, 350, "timed", { activeDuration: 2.1, inactiveDuration: 1.1 }],
        [1260, 210, "fragile"],
        [1590, 410, "moving-x", { range: 140, speed: 130 }],
        [1940, 570, "bounce"],
        [2290, 390, "timed", { activeDuration: 1.9, inactiveDuration: 1.2, phase: 0.6 }],
        [2630, 230, "conveyor-left", { surfaceSpeed: 220 }],
        [2980, 470, "fragile"],
        [3330, 310, "moving-y", { range: 115, speed: 125 }],
        [3700, 550, "bounce"],
        [4060, 380, "timed", { activeDuration: 1.8, inactiveDuration: 1.2, phase: 0.9 }],
        [4420, 220, "moving-x", { range: 150, speed: 140 }],
        [4780, 430, "conveyor-right", { surfaceSpeed: 230 }],
        [5140, 260, "fragile"],
        [5380, 140]
      ],
      blockades: [[1440, 510], [2810, 500], [3900, 500], [5500, -10]],
      flies: [
        [370, 540],
        [680, 420],
        [1e3, 280, "gold"],
        [1320, 140],
        [1650, 340],
        [2e3, 500, "time"],
        [2350, 320],
        [2690, 160, "gold"],
        [3040, 400],
        [3390, 240],
        [3760, 480],
        [4120, 310, "time"],
        [4480, 150, "gold"],
        [4840, 360],
        [5200, 190],
        [5420, 70, "gold"]
      ],
      checkpoints: [[1370, 440, 1], [3190, 580, 2], [5420, 70, 3]],
      hazards: [
        [760, 650, "brush"],
        [1760, 630, "water", { phase: 0.4 }],
        [2720, 650, "brush", { width: 70, height: 100 }],
        [3510, 620, "water", { phase: 0.8 }],
        [4610, 650, "brush"],
        [5220, 610, "water", { phase: 0.2 }]
      ]
    },
    {
      id: "pipe-dream",
      name: "Rohrbruch-Rausch",
      description: "Der h\xE4rteste Aufstieg: ein instabiler Neon-Rohrschacht ohne Abk\xFCrzung.",
      difficulty: 5,
      missions: [
        { id: "pipe-collector", label: "Sammle alle 18 Fliegen", type: "flies", target: 18 },
        { id: "pipe-speed", label: "Schaffe das Level in 210 Sekunden", type: "time", target: 210 },
        { id: "pipe-score", label: "Erreiche 28.000 Punkte", type: "score", target: 28e3 }
      ],
      theme: {
        background: "pipeBackground",
        atlas: "pipeAtlas",
        platformCrop: [0, 350, 900, 520],
        toiletCrop: [900, 180, 354, 750]
      },
      mode: "vertical",
      width: 1200,
      height: 4200,
      spawn: { x: 70, y: 4090 },
      platforms: [
        [60, 4140],
        [390, 3970, "moving-x", { range: 170, speed: 135 }],
        [760, 3800, "conveyor-left", { surfaceSpeed: 210 }],
        [430, 3620, "fragile"],
        [80, 3440, "moving-y", { range: 100, speed: 115 }],
        [470, 3260, "timed", { activeDuration: 2.2, inactiveDuration: 1.1 }],
        [820, 3080, "bounce"],
        [480, 2890, "moving-x", { range: 180, speed: 140 }],
        [110, 2700, "conveyor-right", { surfaceSpeed: 220 }],
        [470, 2510, "fragile"],
        [830, 2320, "timed", { activeDuration: 2, inactiveDuration: 1.2, phase: 0.7 }],
        [500, 2130, "moving-y", { range: 110, speed: 125 }],
        [120, 1940, "bounce"],
        [500, 1750, "conveyor-left", { surfaceSpeed: 230 }],
        [850, 1560, "fragile"],
        [500, 1370, "timed", { activeDuration: 1.9, inactiveDuration: 1.2, phase: 0.4 }],
        [100, 1180, "moving-x", { range: 170, speed: 145 }],
        [470, 990, "bounce"],
        [820, 800, "conveyor-right", { surfaceSpeed: 235 }],
        [470, 610, "moving-y", { range: 100, speed: 130 }],
        [100, 420],
        [330, 330],
        [470, 230]
      ],
      blockades: [],
      flies: [
        [490, 3900],
        [860, 3730],
        [520, 3550, "gold"],
        [170, 3370],
        [570, 3190, "time"],
        [920, 3010],
        [580, 2820],
        [210, 2630, "gold"],
        [570, 2440],
        [930, 2250],
        [600, 2060, "time"],
        [220, 1870],
        [600, 1680, "gold"],
        [950, 1490],
        [600, 1300],
        [200, 1110],
        [570, 920, "gold"],
        [560, 160, "time"]
      ],
      checkpoints: [[900, 3010, 1], [180, 1870, 2], [540, 160, 3]],
      hazards: [
        [650, 3690, "water", { phase: 0.2 }],
        [300, 3180, "brush"],
        [700, 2610, "water", { phase: 0.7 }],
        [270, 2050, "brush"],
        [700, 1490, "water", { phase: 0.4 }],
        [300, 730, "brush"]
      ]
    }
  ]));
  var getLevelDefinition = (levelId) => {
    var _a;
    return (_a = LEVELS.find((level) => level.id === levelId)) != null ? _a : LEVELS[0];
  };

  // src/hazards.js
  var HAZARD_CROPS = {
    brush: [0, 0, 627, 1254],
    water: [627, 0, 627, 1254]
  };
  var Hazard = class {
    constructor(x, y, type, options = {}) {
      var _a, _b, _c, _d, _e;
      this.position = { x, y };
      this.type = type;
      this.width = (_a = options.width) != null ? _a : type === "brush" ? 80 : 70;
      this.height = (_b = options.height) != null ? _b : type === "brush" ? 110 : 130;
      this.phase = (_c = options.phase) != null ? _c : 0;
      this.elapsed = 0;
      this.activeDuration = (_d = options.activeDuration) != null ? _d : 1.5;
      this.inactiveDuration = (_e = options.inactiveDuration) != null ? _e : 1.1;
      this.active = true;
      this.hitCooldown = 0;
    }
    update(deltaTime) {
      this.elapsed += deltaTime;
      this.hitCooldown = Math.max(0, this.hitCooldown - deltaTime);
      if (this.type === "water") {
        const cycle = this.activeDuration + this.inactiveDuration;
        this.active = (this.elapsed + this.phase) % cycle < this.activeDuration;
      }
    }
    touches(player) {
      return this.active && this.hitCooldown === 0 && !(player.hazardGraceRemaining > 0) && player.position.x < this.position.x + this.width && player.position.x + player.width > this.position.x && player.position.y < this.position.y + this.height && player.position.y + player.height > this.position.y;
    }
    applyTo(player) {
      this.hitCooldown = 0.65;
      if (this.type !== "water") return "respawn";
      const playerCenter = player.position.x + player.width / 2;
      const hazardCenter = this.position.x + this.width / 2;
      const direction = playerCenter < hazardCenter ? -1 : 1;
      player.position.x += direction * 35;
      player.velocity.x = direction * 650;
      player.velocity.y = -620;
      player.isGrounded = false;
      player.supportPlatform = null;
      return "push";
    }
    draw(ctx, cameraX, sprites) {
      if (this.type === "water" && !this.active) return;
      const atlas = sprites.hazardsAtlas;
      const crop = HAZARD_CROPS[this.type];
      if (this.type === "brush") {
        ctx.save();
        ctx.translate(this.position.x - cameraX + this.width / 2, this.position.y + this.height / 2);
        ctx.rotate(this.elapsed * 3.2);
        ctx.drawImage(atlas, ...crop, -this.width / 2, -this.height / 2, this.width, this.height);
        ctx.restore();
        return;
      }
      ctx.drawImage(
        atlas,
        ...crop,
        this.position.x - cameraX,
        this.position.y,
        this.width,
        this.height
      );
    }
  };
  var respawnAtCheckpoint = (player, position, stats, input) => {
    player.position = { ...position };
    player.previousPosition = { ...position };
    player.velocity = { x: 0, y: 0 };
    player.supportPlatform = null;
    player.isGrounded = false;
    player.hazardGraceRemaining = 0.9;
    stats.registerFall();
    input.reset();
  };

  // src/level.js
  var createLevel = (levelId) => {
    var _a, _b, _c, _d;
    const definition = getLevelDefinition(levelId);
    const height = (_a = definition.height) != null ? _a : WORLD_HEIGHT;
    return {
      id: definition.id,
      name: definition.name,
      width: definition.width,
      height,
      mode: (_b = definition.mode) != null ? _b : "horizontal",
      spawn: { ...definition.spawn },
      theme: definition.theme,
      missions: definition.missions,
      player: new Player(definition.spawn, {
        worldWidth: definition.width,
        groundY: height - GROUND_HEIGHT
      }),
      platforms: definition.platforms.map(
        ([x, y, type = "normal", options = {}]) => new Platform(x, y, type, options)
      ),
      blockades: ((_c = definition.blockades) != null ? _c : []).map(([x, y]) => new Blockade(x, y)),
      flies: definition.flies.map(([x, y, type = "normal"]) => new Fly(x, y, type)),
      checkpoints: definition.checkpoints.map(([x, y, order]) => new CheckPoint(x, y, order)),
      hazards: ((_d = definition.hazards) != null ? _d : []).map(
        ([x, y, type, options = {}]) => new Hazard(x, y, type, options)
      )
    };
  };

  // src/score.js
  var SCORE_PER_FLY = 500;
  var COMPLETION_BONUS = 2e3;
  var ALL_FLIES_BONUS = 3e3;
  var MAX_TIME_BONUS = 6e3;
  var TIME_BONUS_PER_SECOND = 40;
  var COMBO_WINDOW = 4;
  var GOLD_TIME_LIMIT = 75;
  var SILVER_TIME_LIMIT = 120;
  var silverFlyTarget = (totalFlies) => Math.ceil(totalFlies * 0.75);
  var formatTime = (seconds) => {
    const numeric = Number(seconds);
    const tenths = Number.isFinite(numeric) ? Math.round(Math.max(0, numeric) * 10) : 0;
    const minutes = Math.floor(tenths / 600);
    const remainder = tenths % 600 / 10;
    return `${String(minutes).padStart(2, "0")}:${remainder.toFixed(1).padStart(4, "0")}`;
  };
  var calculateMedal = ({ elapsedSeconds, fliesCollected, totalFlies, falls }) => {
    if (fliesCollected === totalFlies && elapsedSeconds <= GOLD_TIME_LIMIT && falls === 0) return "Gold";
    if (fliesCollected >= silverFlyTarget(totalFlies) && elapsedSeconds <= SILVER_TIME_LIMIT) return "Silber";
    return "Bronze";
  };
  var calculateScoreBreakdown = ({
    elapsedSeconds,
    fliesCollected,
    totalFlies,
    falls,
    flyScore = fliesCollected * SCORE_PER_FLY
  }) => {
    const timeBonus = Math.max(0, Math.round(MAX_TIME_BONUS - elapsedSeconds * TIME_BONUS_PER_SECOND));
    const collectionBonus = fliesCollected === totalFlies ? ALL_FLIES_BONUS : 0;
    const fallPenalty = falls * 250;
    return {
      flyScore,
      timeBonus,
      collectionBonus,
      completionBonus: COMPLETION_BONUS,
      fallPenalty,
      total: Math.max(0, flyScore + timeBonus + collectionBonus + COMPLETION_BONUS - fallPenalty)
    };
  };
  var formatTimeDelta = (seconds) => `${seconds <= 0 ? "\u2212" : "+"}${formatTime(Math.abs(seconds))}`;
  var RunStats = class {
    constructor() {
      this.elapsedSeconds = 0;
      this.playedSeconds = 0;
      this.started = false;
      this.fliesCollected = 0;
      this.specialFlies = { gold: 0, time: 0 };
      this.flyScore = 0;
      this.combo = 0;
      this.bestCombo = 0;
      this.comboRemaining = 0;
      this.falls = 0;
      this.checkpointSplits = [];
      this.lastCheckpointPlayedSeconds = 0;
    }
    update(deltaTime, hasPlayerInput) {
      if (hasPlayerInput) this.started = true;
      if (!this.started) return;
      this.elapsedSeconds += deltaTime;
      this.playedSeconds += deltaTime;
      this.comboRemaining = Math.max(0, this.comboRemaining - deltaTime);
      if (this.comboRemaining === 0) this.combo = 0;
    }
    collectFly(type = "normal") {
      this.fliesCollected += 1;
      if (type === "gold" || type === "time") this.specialFlies[type] += 1;
      this.combo = this.comboRemaining > 0 ? this.combo + 1 : 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.comboRemaining = COMBO_WINDOW;
      const typeMultiplier = type === "gold" ? 3 : 1;
      this.flyScore += SCORE_PER_FLY * Math.min(this.combo, 4) * typeMultiplier;
      if (type === "time") this.elapsedSeconds = Math.max(0, this.elapsedSeconds - 5);
    }
    registerFall() {
      this.falls += 1;
      this.combo = 0;
      this.comboRemaining = 0;
    }
    recordCheckpoint(order) {
      const split = {
        order,
        elapsedSeconds: this.elapsedSeconds,
        sectionSeconds: this.playedSeconds - this.lastCheckpointPlayedSeconds
      };
      this.lastCheckpointPlayedSeconds = this.playedSeconds;
      this.checkpointSplits.push(split);
      return split;
    }
    finish(totalFlies) {
      const result = {
        elapsedSeconds: this.elapsedSeconds,
        playedSeconds: this.playedSeconds,
        fliesCollected: this.fliesCollected,
        totalFlies,
        falls: this.falls,
        bestCombo: this.bestCombo,
        flyScore: this.flyScore,
        specialFlies: { ...this.specialFlies },
        checkpointSplits: this.checkpointSplits.map((split) => ({ ...split }))
      };
      const breakdown = calculateScoreBreakdown(result);
      return {
        ...result,
        medal: calculateMedal(result),
        score: breakdown.total,
        breakdown
      };
    }
  };

  // src/missions.js
  var countLevelMissionStars = (missions, savedIds) => {
    const completed = new Set(Array.isArray(savedIds) ? savedIds : []);
    return missions.filter(({ id }) => completed.has(id)).length;
  };
  var countCampaignMissionStars = (levels, records) => levels.reduce((total, { id, missions }) => {
    var _a;
    return total + countLevelMissionStars(missions, (_a = records == null ? void 0 : records[id]) == null ? void 0 : _a.missions);
  }, 0);
  var countCampaignMissions = (levels) => levels.reduce((total, { missions }) => total + missions.length, 0);
  var evaluateMissions = (missions, result) => missions.map((mission) => ({
    ...mission,
    completed: mission.type === "time" ? result.elapsedSeconds <= mission.target : mission.type === "flies" ? result.fliesCollected >= mission.target : mission.type === "combo" ? result.bestCombo >= mission.target : mission.type === "score" ? result.score >= mission.target : false
  }));
  var completedMissionIds = (missions, result) => evaluateMissions(missions, result).filter(({ completed }) => completed).map(({ id }) => id);
  var formatMissionProgress = (mission, stats, projectedScore = ((_a) => (_a = stats.score) != null ? _a : stats.flyScore)()) => {
    if (mission.type === "flies") return `${stats.fliesCollected}/${mission.target} Fliegen`;
    if (mission.type === "time") return `${formatTime(stats.elapsedSeconds)}/${formatTime(mission.target)}`;
    if (mission.type === "combo") return `\xD7${stats.bestCombo}/\xD7${mission.target}`;
    if (mission.type === "score") return `${projectedScore}/${mission.target} Punkte`;
    return mission.label;
  };
  var getMissionProgressState = (mission, stats, projectedScore = ((_a) => (_a = stats.score) != null ? _a : stats.flyScore)()) => {
    if (mission.type === "time") return stats.elapsedSeconds > mission.target ? "failed" : "active";
    if (mission.type === "flies") return stats.fliesCollected >= mission.target ? "complete" : "active";
    if (mission.type === "combo") return stats.bestCombo >= mission.target ? "complete" : "active";
    if (mission.type === "score") return projectedScore >= mission.target ? "complete" : "active";
    return "active";
  };

  // src/level-mastery.js
  var isLevelMastered = (level, record) => {
    var _a;
    return Boolean(record) && record.medal === "Gold" && level.missions.every(({ id }) => Array.isArray(record.missions) && record.missions.includes(id)) && ((_a = record.bestFlies) != null ? _a : 0) >= level.flies.length;
  };
  var calculateMasteryProgress = (progress, levels) => {
    const masteredLevels = levels.filter((level) => {
      var _a;
      return isLevelMastered(level, (_a = progress.levelRecords) == null ? void 0 : _a[level.id]);
    }).length;
    const totalLevels = levels.length;
    const percent = totalLevels === 0 ? 0 : Math.round(masteredLevels / totalLevels * 100);
    return { masteredLevels, totalLevels, percent };
  };
  var levelMasteryLabel = (level, record) => isLevelMastered(level, record) ? "\u{1F3C6} Level gemeistert" : "Meisterschaft noch offen";

  // src/achievements.js
  var ACHIEVEMENTS = Object.freeze([
    { id: "first-flush", name: "Erste Sp\xFClung", description: "Schlie\xDFe dein erstes Level ab." },
    { id: "fly-hunter", name: "Fliegenj\xE4ger", description: "Sammle insgesamt 50 Fliegen." },
    { id: "combo-master", name: "Combo-Meister", description: "Erreiche eine \xD74-Combo." },
    { id: "golden-pile", name: "Goldst\xFCck", description: "Verdiene eine Goldmedaille." },
    { id: "speed-runner", name: "Ab durch die Sch\xFCssel", description: "Beende ein Level in h\xF6chstens 60 Sekunden." },
    { id: "sure-footed", name: "Trittsicher", description: "Beende ein Level ohne einen Sturz." },
    { id: "campaign-complete", name: "K\xF6nig der Keramik", description: "Schlie\xDFe die gesamte Kampagne ab." },
    { id: "long-haul", name: "Dauersp\xFClung", description: "Spiele insgesamt 30 Minuten." },
    { id: "spotless-five", name: "Saubere Serie", description: "Schlie\xDFe f\xFCnf L\xE4ufe fehlerfrei ab." },
    { id: "all-stars", name: "Sternenhimmel", description: "Schlie\xDFe alle Level-Missionen ab." },
    { id: "perfect-pile", name: "Makelloser Haufen", description: "Schaffe einen perfekten Lauf." },
    { id: "master-one", name: "Level-Legende", description: "Meistere ein Level vollst\xE4ndig." },
    { id: "perfect-three", name: "Dreifach sauber", description: "Schaffe drei perfekte L\xE4ufe in Folge." },
    { id: "record-chaser", name: "Rekordj\xE4ger", description: "Stelle zehn pers\xF6nliche Rekorde auf." },
    { id: "week-regular", name: "Stammgast", description: "Spiele an sieben verschiedenen Tagen." },
    { id: "five-day-streak", name: "Nicht zu stoppen", description: "Spiele an f\xFCnf Tagen in Folge." },
    { id: "daily-five", name: "Tagesordnung", description: "Schlie\xDFe f\xFCnf verschiedene Tageslevel ab." },
    { id: "daily-perfect-three", name: "Perfekter Alltag", description: "Schaffe drei Tageslevel perfekt." },
    { id: "daily-record-ten", name: "Tagesrekordler", description: "Stelle zehn Tageslevel-Rekorde auf." },
    { id: "daily-streak-five", name: "T\xE4gliche Pflicht", description: "Schlie\xDFe f\xFCnf Tageslevel in Folge ab." }
  ]);
  var findNewAchievements = (progress, result) => {
    var _a, _b, _c, _d, _e;
    const unlocked = new Set((_a = progress.achievements) != null ? _a : []);
    const completedMissions = countCampaignMissionStars(LEVELS, progress.levelRecords);
    const qualifies = {
      "first-flush": progress.totalRuns >= 1,
      "fly-hunter": progress.totalFlies >= 50,
      "combo-master": result.bestCombo >= 4,
      "golden-pile": result.medal === "Gold",
      "speed-runner": result.elapsedSeconds <= 60,
      "sure-footed": result.falls === 0,
      "campaign-complete": LEVELS.every(({ id }) => {
        var _a2;
        return (_a2 = progress.levelRecords) == null ? void 0 : _a2[id];
      }),
      "long-haul": progress.totalPlayTime >= 30 * 60,
      "spotless-five": progress.flawlessRuns >= 5,
      "all-stars": completedMissions === countCampaignMissions(LEVELS),
      "perfect-pile": progress.perfectRuns >= 1,
      "master-one": LEVELS.some((level) => {
        var _a2;
        return isLevelMastered(level, (_a2 = progress.levelRecords) == null ? void 0 : _a2[level.id]);
      }),
      "perfect-three": progress.bestPerfectStreak >= 3,
      "record-chaser": ((_b = progress.scoreRecords) != null ? _b : 0) + ((_c = progress.timeRecords) != null ? _c : 0) >= 10,
      "week-regular": progress.activeDays >= 7,
      "five-day-streak": progress.bestActivityStreak >= 5,
      "daily-five": progress.dailyCompletions >= 5,
      "daily-perfect-three": progress.perfectDailyCompletions >= 3,
      "daily-record-ten": ((_d = progress.dailyScoreRecords) != null ? _d : 0) + ((_e = progress.dailyTimeRecords) != null ? _e : 0) >= 10,
      "daily-streak-five": progress.bestDailyStreak >= 5
    };
    return ACHIEVEMENTS.filter(({ id }) => qualifies[id] && !unlocked.has(id));
  };
  var achievementProgressText = (achievementId, progress) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t;
    const completedLevels = Object.keys((_a = progress.levelRecords) != null ? _a : {}).length;
    const fastestTime = Object.values((_b = progress.levelRecords) != null ? _b : {}).reduce((fastest, record) => {
      var _a2;
      return Math.min(fastest, (_a2 = record.bestTime) != null ? _a2 : Infinity);
    }, Infinity);
    const completedMissions = countCampaignMissionStars(LEVELS, progress.levelRecords);
    const missionTotal = countCampaignMissions(LEVELS);
    const values = {
      "first-flush": `${Math.min((_c = progress.totalRuns) != null ? _c : 0, 1)}/1 Level`,
      "fly-hunter": `${Math.min((_d = progress.totalFlies) != null ? _d : 0, 50)}/50 Fliegen`,
      "combo-master": "In einem Lauf \xD74 erreichen",
      "golden-pile": `${Math.min((_f = (_e = progress.medals) == null ? void 0 : _e.Gold) != null ? _f : 0, 1)}/1 Goldmedaille`,
      "speed-runner": fastestTime <= 60 ? "1/1 Speedrun" : "0/1 unter 60 Sekunden",
      "sure-footed": "Ein Level ohne Treffer",
      "campaign-complete": `${Math.min(completedLevels, LEVELS.length)}/${LEVELS.length} Level`,
      "long-haul": `${Math.min(Math.floor(((_g = progress.totalPlayTime) != null ? _g : 0) / 60), 30)}/30 Minuten`,
      "spotless-five": `${Math.min((_h = progress.flawlessRuns) != null ? _h : 0, 5)}/5 fehlerfreie L\xE4ufe`,
      "all-stars": `${Math.min(completedMissions, missionTotal)}/${missionTotal} Sterne`,
      "perfect-pile": `${Math.min((_i = progress.perfectRuns) != null ? _i : 0, 1)}/1 perfekter Lauf`,
      "master-one": `${Math.min(LEVELS.filter((level) => {
        var _a2;
        return isLevelMastered(level, (_a2 = progress.levelRecords) == null ? void 0 : _a2[level.id]);
      }).length, 1)}/1 gemeistertes Level`,
      "perfect-three": `${Math.min((_j = progress.bestPerfectStreak) != null ? _j : 0, 3)}/3 perfekte L\xE4ufe in Folge`,
      "record-chaser": `${Math.min(((_k = progress.scoreRecords) != null ? _k : 0) + ((_l = progress.timeRecords) != null ? _l : 0), 10)}/10 pers\xF6nliche Rekorde`,
      "week-regular": `${Math.min((_m = progress.activeDays) != null ? _m : 0, 7)}/7 aktive Tage`,
      "five-day-streak": `${Math.min((_n = progress.bestActivityStreak) != null ? _n : 0, 5)}/5 Tage in Folge`,
      "daily-five": `${Math.min((_o = progress.dailyCompletions) != null ? _o : 0, 5)}/5 Tageslevel`,
      "daily-perfect-three": `${Math.min((_p = progress.perfectDailyCompletions) != null ? _p : 0, 3)}/3 perfekte Tageslevel`,
      "daily-record-ten": `${Math.min(((_q = progress.dailyScoreRecords) != null ? _q : 0) + ((_r = progress.dailyTimeRecords) != null ? _r : 0), 10)}/10 Tageslevel-Rekorde`,
      "daily-streak-five": `${Math.min((_s = progress.bestDailyStreak) != null ? _s : 0, 5)}/5 Tageslevel in Folge`
    };
    return (_t = values[achievementId]) != null ? _t : "";
  };

  // src/perfect-run.js
  var isPerfectRun = (result) => result.totalFlies > 0 && result.fliesCollected === result.totalFlies && result.falls === 0;

  // src/perfect-streak.js
  var updatePerfectStreak = (current, best, perfect) => {
    const nextCurrent = perfect ? Math.max(0, Number(current) || 0) + 1 : 0;
    return {
      current: nextCurrent,
      best: Math.max(Math.max(0, Number(best) || 0), nextCurrent)
    };
  };

  // src/play-activity.js
  var DATE_PARTS = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Europe/Berlin"
  });
  var playDateKey = (timestamp) => {
    const parts = Object.fromEntries(DATE_PARTS.formatToParts(new Date(timestamp)).filter(({ type }) => type !== "literal").map(({ type, value }) => [type, value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
  var updatePlayActivity = (totalDays, lastDate, timestamp) => {
    const currentDate = playDateKey(timestamp);
    const advanced = !lastDate || currentDate > lastDate;
    return {
      totalDays: Math.max(0, Number(totalDays) || 0) + Number(advanced),
      lastDate: advanced ? currentDate : lastDate
    };
  };
  var formatActivityDate = (dateKey) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey != null ? dateKey : "");
    return match ? `${match[3]}.${match[2]}.${match[1]}` : "\u2013";
  };
  var dayNumber = (dateKey) => Date.parse(`${dateKey}T00:00:00Z`) / 864e5;
  var updateActivityStreak = (current, best, lastDate, currentDate) => {
    const safeCurrent = Math.max(0, Number(current) || 0);
    const difference = lastDate ? dayNumber(currentDate) - dayNumber(lastDate) : null;
    const nextCurrent = difference === 0 ? safeCurrent : difference === 1 ? safeCurrent + 1 : 1;
    return { current: nextCurrent, best: Math.max(Math.max(0, Number(best) || 0), nextCurrent) };
  };

  // src/daily-level.js
  var hashDate = (dateKey) => [...String(dateKey)].reduce((hash, character) => Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0, 2166136261);
  var chooseDailyLevel = (levels, unlockedLevelIds, dateKey) => {
    const unlocked = new Set(unlockedLevelIds != null ? unlockedLevelIds : []);
    const available = levels.filter(({ id }) => unlocked.has(id));
    if (available.length === 0) return null;
    return available[hashDate(dateKey) % available.length].id;
  };
  var updateDailyCompletions = (count, lastDate, completedDate) => {
    const advanced = Boolean(completedDate && (!lastDate || completedDate > lastDate));
    return {
      count: Math.max(0, Number(count) || 0) + Number(advanced),
      lastDate: advanced ? completedDate : lastDate != null ? lastDate : null
    };
  };
  var dailyLevelButtonLabel = (levelName, completed, streak = 0) => `${completed ? "\u2713 " : ""}Tageslevel: ${levelName != null ? levelName : "nicht verf\xFCgbar"}` + (streak > 0 ? ` \xB7 Serie ${streak}` : "");
  var dailyCompletionText = (dailyDate, previousDate) => {
    if (!dailyDate) return "";
    if (previousDate && dailyDate < previousDate) return " \xB7 \xC4lteres Tageslevel geschafft (ohne Serienwertung)";
    return dailyDate === previousDate ? " \xB7 Tageslevel erneut geschafft" : " \xB7 Tageslevel abgeschlossen!";
  };
  var updatePerfectDailyCompletions = (count, lastDate, dailyDate, perfect) => updateDailyCompletions(count, lastDate, perfect ? dailyDate : null);
  var dateDistance = (from, to) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5;
  var visibleDailyStreak = (current, lastDate, today) => {
    const distance = dateDistance(lastDate, today);
    return distance === 0 || distance === 1 ? current : 0;
  };
  var updateDailyCompletionStreak = (current, best, lastDate, dailyDate) => {
    const safeCurrent = Math.max(0, Number(current) || 0);
    const safeBest = Math.max(safeCurrent, Number(best) || 0);
    if (!dailyDate) return { current: safeCurrent, best: safeBest };
    const distance = lastDate ? dateDistance(lastDate, dailyDate) : null;
    const nextCurrent = distance !== null && distance <= 0 ? safeCurrent : distance === 1 ? safeCurrent + 1 : 1;
    return { current: nextCurrent, best: Math.max(safeBest, nextCurrent) };
  };

  // src/daily-records.js
  var updateDailyRecords = (progress, result, isDaily) => {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    if (!isDaily) return {
      bestScore: (_a = progress.bestDailyScore) != null ? _a : 0,
      bestTime: (_b = progress.bestDailyTime) != null ? _b : null,
      scoreRecords: (_c = progress.dailyScoreRecords) != null ? _c : 0,
      timeRecords: (_d = progress.dailyTimeRecords) != null ? _d : 0,
      flags: { score: false, time: false }
    };
    const score = Math.max(0, Number(result.score) || 0);
    const time = Math.max(0, Number(result.elapsedSeconds) || 0);
    const scoreImproved = score > ((_e = progress.bestDailyScore) != null ? _e : 0);
    const timeImproved = progress.bestDailyTime == null || time < progress.bestDailyTime;
    return {
      bestScore: Math.max((_f = progress.bestDailyScore) != null ? _f : 0, score),
      bestTime: progress.bestDailyTime == null ? time : Math.min(progress.bestDailyTime, time),
      scoreRecords: ((_g = progress.dailyScoreRecords) != null ? _g : 0) + (scoreImproved ? 1 : 0),
      timeRecords: ((_h = progress.dailyTimeRecords) != null ? _h : 0) + (timeImproved ? 1 : 0),
      flags: { score: scoreImproved, time: timeImproved }
    };
  };

  // src/storage.js
  var STORAGE_KEY = "dung-dash-progress-v1";
  var emptyProgress = () => ({
    bestScore: 0,
    totalScore: 0,
    bestTime: null,
    totalRuns: 0,
    totalFlies: 0,
    specialFlies: { gold: 0, time: 0 },
    totalPlayTime: 0,
    totalFalls: 0,
    bestCombo: 0,
    flawlessRuns: 0,
    perfectRuns: 0,
    currentPerfectStreak: 0,
    bestPerfectStreak: 0,
    scoreRecords: 0,
    timeRecords: 0,
    activeDays: 0,
    lastActiveDate: null,
    currentActivityStreak: 0,
    bestActivityStreak: 0,
    dailyCompletions: 0,
    lastDailyDate: null,
    currentDailyStreak: 0,
    bestDailyStreak: 0,
    perfectDailyCompletions: 0,
    lastPerfectDailyDate: null,
    bestDailyScore: 0,
    bestDailyTime: null,
    dailyScoreRecords: 0,
    dailyTimeRecords: 0,
    recentRuns: [],
    preferences: { reducedMotion: false, highContrast: false, largeHud: false, focusMode: false },
    medals: { Bronze: 0, Silber: 0, Gold: 0 },
    unlockedLevels: ["bathroom-run"],
    levelRecords: {},
    achievements: [],
    selectedLevelId: "bathroom-run"
  });
  var LEVEL_ORDER = LEVELS.map(({ id }) => id);
  var ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map(({ id }) => id));
  var migrateUnlockedLevels = (progress) => {
    var _a;
    const unlocked = new Set((_a = progress.unlockedLevels) != null ? _a : [LEVEL_ORDER[0]]);
    LEVEL_ORDER.slice(0, -1).forEach((levelId, index) => {
      var _a2;
      if ((_a2 = progress.levelRecords) == null ? void 0 : _a2[levelId]) unlocked.add(LEVEL_ORDER[index + 1]);
    });
    return [...unlocked];
  };
  var countCompletedMissions = (progress, levels = LEVELS) => countCampaignMissionStars(levels, progress.levelRecords);
  var asArray = (value) => Array.isArray(value) ? value : [];
  var savedDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = /* @__PURE__ */ new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
  };
  var savedTime = (value) => {
    if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
    const time = Number(value);
    return Number.isFinite(time) && time >= 0 ? time : null;
  };
  var savedCount = (value) => {
    var _a;
    return Math.min(Number.MAX_SAFE_INTEGER, Math.floor((_a = savedTime(value)) != null ? _a : 0));
  };
  var normalizeProgress = (saved) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    const source = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    const levelRecords = Object.fromEntries(Object.entries((_a = source.levelRecords) != null ? _a : {}).filter(([levelId, record]) => LEVEL_ORDER.includes(levelId) && record && typeof record === "object" && !Array.isArray(record)).map(([levelId, record]) => [levelId, {
      ...record,
      bestTime: savedTime(record.bestTime),
      bestSplits: asArray(record.bestSplits).filter((split) => Number.isInteger(split == null ? void 0 : split.order) && split.order > 0 && savedTime(split.elapsedSeconds) !== null).map((split) => ({ ...split, elapsedSeconds: savedTime(split.elapsedSeconds) })),
      bestScore: savedTime(record.bestScore) === null ? null : savedCount(record.bestScore),
      attempts: record.attempts == null ? 1 : savedCount(record.attempts),
      bestCombo: savedCount(record.bestCombo),
      bestFlies: savedCount(record.bestFlies),
      flawlessRuns: savedCount(record.flawlessRuns),
      missions: [...new Set(asArray(record.missions).filter((id) => typeof id === "string"))]
    }]));
    const base = {
      ...emptyProgress(),
      ...source,
      levelRecords,
      achievements: [...new Set(asArray(source.achievements).filter((id) => ACHIEVEMENT_IDS.has(id)))],
      unlockedLevels: [.../* @__PURE__ */ new Set([
        LEVEL_ORDER[0],
        ...asArray(source.unlockedLevels).filter((id) => LEVEL_ORDER.includes(id))
      ])],
      medals: Object.fromEntries(["Bronze", "Silber", "Gold"].map((medal) => {
        var _a2;
        return [
          medal,
          savedCount((_a2 = source.medals) == null ? void 0 : _a2[medal])
        ];
      }))
    };
    base.totalRuns = savedCount(base.totalRuns);
    base.totalScore = savedCount(base.totalScore);
    base.totalFlies = savedCount(base.totalFlies);
    base.bestScore = savedCount(base.bestScore);
    base.specialFlies = {
      gold: savedCount((_b = source.specialFlies) == null ? void 0 : _b.gold),
      time: savedCount((_c = source.specialFlies) == null ? void 0 : _c.time)
    };
    base.totalPlayTime = (_d = savedTime(base.totalPlayTime)) != null ? _d : 0;
    base.totalFalls = savedCount(base.totalFalls);
    base.bestCombo = Math.max(0, Number(base.bestCombo) || 0);
    base.flawlessRuns = Math.max(0, Number(base.flawlessRuns) || 0);
    base.perfectRuns = Math.max(0, Number(base.perfectRuns) || 0);
    base.currentPerfectStreak = Math.max(0, Number(base.currentPerfectStreak) || 0);
    base.bestPerfectStreak = Math.max(base.currentPerfectStreak, Number(base.bestPerfectStreak) || 0);
    base.scoreRecords = Math.max(0, Number(base.scoreRecords) || 0);
    base.timeRecords = Math.max(0, Number(base.timeRecords) || 0);
    base.activeDays = Math.max(0, Number(base.activeDays) || 0);
    base.lastActiveDate = savedDate(source.lastActiveDate);
    base.currentActivityStreak = savedCount(base.currentActivityStreak);
    base.bestActivityStreak = Math.max(base.currentActivityStreak, savedCount(base.bestActivityStreak));
    base.dailyCompletions = savedCount(base.dailyCompletions);
    base.lastDailyDate = savedDate(source.lastDailyDate);
    base.currentDailyStreak = savedCount((_e = source.currentDailyStreak) != null ? _e : base.lastDailyDate ? 1 : 0);
    base.bestDailyStreak = Math.max(base.currentDailyStreak, savedCount(base.bestDailyStreak));
    base.perfectDailyCompletions = savedCount(base.perfectDailyCompletions);
    base.lastPerfectDailyDate = savedDate(source.lastPerfectDailyDate);
    base.bestDailyScore = savedCount(base.bestDailyScore);
    base.bestTime = savedTime(source.bestTime);
    base.bestDailyTime = savedTime(source.bestDailyTime);
    base.dailyScoreRecords = savedCount(base.dailyScoreRecords);
    base.dailyTimeRecords = savedCount(base.dailyTimeRecords);
    base.recentRuns = (Array.isArray(source.recentRuns) ? source.recentRuns : []).filter((run) => run && LEVEL_ORDER.includes(run.levelId)).slice(0, 5).map((run) => ({
      ...run,
      score: savedCount(run.score),
      medal: ["Bronze", "Silber", "Gold"].includes(run.medal) ? run.medal : null,
      daily: run.daily === true,
      perfect: run.perfect === true,
      fliesCollected: savedCount(run.fliesCollected),
      totalFlies: savedCount(run.totalFlies),
      falls: savedCount(run.falls)
    }));
    base.preferences = {
      reducedMotion: ((_f = source.preferences) == null ? void 0 : _f.reducedMotion) === true,
      highContrast: ((_g = source.preferences) == null ? void 0 : _g.highContrast) === true,
      largeHud: ((_h = source.preferences) == null ? void 0 : _h.largeHud) === true,
      focusMode: ((_i = source.preferences) == null ? void 0 : _i.focusMode) === true
    };
    base.unlockedLevels = migrateUnlockedLevels(base);
    base.selectedLevelId = base.unlockedLevels.includes(source.selectedLevelId) ? source.selectedLevelId : base.unlockedLevels[0];
    return base;
  };
  var ProgressStore = class {
    constructor(storage, now = () => Date.now()) {
      this.storage = storage;
      this.now = now;
    }
    load() {
      var _a, _b;
      try {
        const saved = JSON.parse((_b = (_a = this.storage) == null ? void 0 : _a.getItem(STORAGE_KEY)) != null ? _b : "null");
        return normalizeProgress(saved);
      } catch (e) {
        return emptyProgress();
      }
    }
    clear() {
      var _a;
      try {
        (_a = this.storage) == null ? void 0 : _a.removeItem(STORAGE_KEY);
      } catch (e) {
      }
      return emptyProgress();
    }
    selectLevel(levelId) {
      var _a;
      const progress = this.load();
      if (!LEVEL_ORDER.includes(levelId) || !progress.unlockedLevels.includes(levelId)) return progress;
      const next = { ...progress, selectedLevelId: levelId };
      try {
        (_a = this.storage) == null ? void 0 : _a.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch (e) {
      }
      return next;
    }
    replace(progress) {
      var _a;
      const next = normalizeProgress(progress);
      try {
        (_a = this.storage) == null ? void 0 : _a.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch (e) {
      }
      return next;
    }
    clearRecentRuns() {
      const progress = this.load();
      return this.replace({ ...progress, recentRuns: [] });
    }
    setReducedMotion(enabled) {
      const progress = this.load();
      return this.replace({
        ...progress,
        preferences: { ...progress.preferences, reducedMotion: Boolean(enabled) }
      });
    }
    setHighContrast(enabled) {
      const progress = this.load();
      return this.replace({
        ...progress,
        preferences: { ...progress.preferences, highContrast: Boolean(enabled) }
      });
    }
    setLargeHud(enabled) {
      const progress = this.load();
      return this.replace({
        ...progress,
        preferences: { ...progress.preferences, largeHud: Boolean(enabled) }
      });
    }
    setFocusMode(enabled) {
      const progress = this.load();
      return this.replace({
        ...progress,
        preferences: { ...progress.preferences, focusMode: Boolean(enabled) }
      });
    }
    record(result, levelId = "bathroom-run", nextLevelId = null, completedMissions = [], dailyDate = null) {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B;
      const progress = this.load();
      const previousLevelRecord = (_a = progress.levelRecords) == null ? void 0 : _a[levelId];
      const isNewBestTime = (previousLevelRecord == null ? void 0 : previousLevelRecord.bestTime) == null || result.elapsedSeconds < previousLevelRecord.bestTime;
      const isNewBestScore = result.score > ((_b = previousLevelRecord == null ? void 0 : previousLevelRecord.bestScore) != null ? _b : 0);
      const completedAt = this.now();
      const perfect = isPerfectRun(result);
      const perfectStreak = updatePerfectStreak(progress.currentPerfectStreak, progress.bestPerfectStreak, perfect);
      const activity = updatePlayActivity(progress.activeDays, progress.lastActiveDate, completedAt);
      const activityStreak = updateActivityStreak(
        progress.currentActivityStreak,
        progress.bestActivityStreak,
        progress.lastActiveDate,
        activity.lastDate
      );
      const daily = updateDailyCompletions(progress.dailyCompletions, progress.lastDailyDate, dailyDate);
      const dailyStreak = updateDailyCompletionStreak(
        progress.currentDailyStreak,
        progress.bestDailyStreak,
        progress.lastDailyDate,
        dailyDate
      );
      const perfectDaily = updatePerfectDailyCompletions(
        progress.perfectDailyCompletions,
        progress.lastPerfectDailyDate,
        dailyDate,
        perfect
      );
      const dailyRecords = updateDailyRecords(progress, result, Boolean(dailyDate));
      const next = {
        ...progress,
        bestScore: Math.max(progress.bestScore, result.score),
        totalScore: progress.totalScore + Math.max(0, Number(result.score) || 0),
        bestTime: progress.bestTime === null ? result.elapsedSeconds : Math.min(progress.bestTime, result.elapsedSeconds),
        totalRuns: progress.totalRuns + 1,
        totalFlies: progress.totalFlies + result.fliesCollected,
        specialFlies: {
          gold: progress.specialFlies.gold + Math.max(0, Number((_c = result.specialFlies) == null ? void 0 : _c.gold) || 0),
          time: progress.specialFlies.time + Math.max(0, Number((_d = result.specialFlies) == null ? void 0 : _d.time) || 0)
        },
        totalPlayTime: progress.totalPlayTime + ((_f = (_e = savedTime(result.playedSeconds)) != null ? _e : savedTime(result.elapsedSeconds)) != null ? _f : 0),
        totalFalls: progress.totalFalls + Math.max(0, Number(result.falls) || 0),
        bestCombo: Math.max(progress.bestCombo, Number(result.bestCombo) || 0),
        flawlessRuns: progress.flawlessRuns + (result.falls === 0 ? 1 : 0),
        perfectRuns: progress.perfectRuns + (perfect ? 1 : 0),
        currentPerfectStreak: perfectStreak.current,
        bestPerfectStreak: perfectStreak.best,
        scoreRecords: progress.scoreRecords + (isNewBestScore ? 1 : 0),
        timeRecords: progress.timeRecords + (isNewBestTime ? 1 : 0),
        activeDays: activity.totalDays,
        lastActiveDate: activity.lastDate,
        currentActivityStreak: activityStreak.current,
        bestActivityStreak: activityStreak.best,
        dailyCompletions: daily.count,
        lastDailyDate: daily.lastDate,
        currentDailyStreak: dailyStreak.current,
        bestDailyStreak: dailyStreak.best,
        perfectDailyCompletions: perfectDaily.count,
        lastPerfectDailyDate: perfectDaily.lastDate,
        bestDailyScore: dailyRecords.bestScore,
        bestDailyTime: dailyRecords.bestTime,
        dailyScoreRecords: dailyRecords.scoreRecords,
        dailyTimeRecords: dailyRecords.timeRecords,
        recentRuns: [{
          completedAt: new Date(completedAt).toISOString(),
          levelId,
          score: Math.max(0, Number(result.score) || 0),
          elapsedSeconds: Math.max(0, Number(result.elapsedSeconds) || 0),
          medal: result.medal,
          fliesCollected: Math.max(0, Number(result.fliesCollected) || 0),
          totalFlies: Math.max(0, Number(result.totalFlies) || 0),
          falls: Math.max(0, Number(result.falls) || 0),
          perfect,
          recordFlags: { score: isNewBestScore, time: isNewBestTime },
          daily: Boolean(dailyDate),
          dailyRecordFlags: dailyRecords.flags
        }, ...(_g = progress.recentRuns) != null ? _g : []].slice(0, 5),
        medals: {
          ...progress.medals,
          [result.medal]: ((_h = progress.medals[result.medal]) != null ? _h : 0) + 1
        },
        unlockedLevels: [.../* @__PURE__ */ new Set([
          ...(_i = progress.unlockedLevels) != null ? _i : ["bathroom-run"],
          ...nextLevelId ? [nextLevelId] : []
        ])],
        levelRecords: {
          ...(_j = progress.levelRecords) != null ? _j : {},
          [levelId]: {
            attempts: ((_k = previousLevelRecord == null ? void 0 : previousLevelRecord.attempts) != null ? _k : 0) + 1,
            bestScore: Math.max((_n = (_m = (_l = progress.levelRecords) == null ? void 0 : _l[levelId]) == null ? void 0 : _m.bestScore) != null ? _n : 0, result.score),
            bestTime: ((_p = (_o = progress.levelRecords) == null ? void 0 : _o[levelId]) == null ? void 0 : _p.bestTime) == null ? result.elapsedSeconds : Math.min(progress.levelRecords[levelId].bestTime, result.elapsedSeconds),
            bestSplits: isNewBestTime ? ((_q = result.checkpointSplits) != null ? _q : []).map((split) => ({ ...split })) : (_r = previousLevelRecord.bestSplits) != null ? _r : [],
            medal: this.bestMedal((_t = (_s = progress.levelRecords) == null ? void 0 : _s[levelId]) == null ? void 0 : _t.medal, result.medal),
            bestCombo: Math.max((_u = previousLevelRecord == null ? void 0 : previousLevelRecord.bestCombo) != null ? _u : 0, Number(result.bestCombo) || 0),
            bestFlies: Math.max((_v = previousLevelRecord == null ? void 0 : previousLevelRecord.bestFlies) != null ? _v : 0, Number(result.fliesCollected) || 0),
            flawlessRuns: ((_w = previousLevelRecord == null ? void 0 : previousLevelRecord.flawlessRuns) != null ? _w : 0) + (result.falls === 0 ? 1 : 0),
            missions: [.../* @__PURE__ */ new Set([
              ...(_z = (_y = (_x = progress.levelRecords) == null ? void 0 : _x[levelId]) == null ? void 0 : _y.missions) != null ? _z : [],
              ...completedMissions
            ])]
          }
        }
      };
      const newAchievements = findNewAchievements(next, result);
      next.achievements = [...(_A = progress.achievements) != null ? _A : [], ...newAchievements.map(({ id }) => id)];
      try {
        (_B = this.storage) == null ? void 0 : _B.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch (e) {
      }
      return {
        ...next,
        newAchievements,
        recordFlags: {
          levelScore: isNewBestScore,
          levelTime: isNewBestTime,
          dailyScore: dailyRecords.flags.score,
          dailyTime: dailyRecords.flags.time
        }
      };
    }
    bestMedal(current, candidate) {
      var _a, _b;
      const rank = { Bronze: 1, Silber: 2, Gold: 3 };
      return ((_a = rank[candidate]) != null ? _a : 0) >= ((_b = rank[current]) != null ? _b : 0) ? candidate : current;
    }
  };

  // src/rendering.js
  var clamp01 = (value) => Math.max(0, Math.min(1, value));
  var calculateCoverRect = (imageWidth, imageHeight, viewportWidth, viewportHeight, progressX = 0, progressY = 0) => {
    const scale = Math.max(viewportWidth / imageWidth, viewportHeight / imageHeight);
    const width = imageWidth * scale;
    const height = imageHeight * scale;
    const offsetX = (width - viewportWidth) * clamp01(progressX);
    const offsetY = (height - viewportHeight) * clamp01(progressY);
    return {
      x: offsetX === 0 ? 0 : -offsetX,
      y: offsetY === 0 ? 0 : -offsetY,
      width,
      height
    };
  };

  // src/difficulty.js
  var LABELS = ["Einfach", "Normal", "Anspruchsvoll", "Schwer", "Extrem"];
  var formatDifficulty = (difficulty) => {
    if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > LABELS.length) return "Unbekannt";
    return `${LABELS[difficulty - 1]} ${"\u25CF".repeat(difficulty)}${"\u25CB".repeat(LABELS.length - difficulty)}`;
  };

  // src/level-selection.js
  var chooseRandomUnlockedLevel = (levels, unlockedLevelIds, currentLevelId, random = Math.random) => {
    var _a, _b;
    const unlocked = levels.filter(({ id }) => unlockedLevelIds == null ? void 0 : unlockedLevelIds.includes(id));
    const candidates = unlocked.length > 1 ? unlocked.filter(({ id }) => id !== currentLevelId) : unlocked;
    if (candidates.length === 0) return null;
    return (_b = (_a = candidates[Math.floor(random() * candidates.length)]) == null ? void 0 : _a.id) != null ? _b : candidates[0].id;
  };

  // src/fullscreen.js
  var supportsFullscreen = (documentObject) => {
    var _a;
    return Boolean(((_a = documentObject == null ? void 0 : documentObject.documentElement) == null ? void 0 : _a.requestFullscreen) && (documentObject == null ? void 0 : documentObject.exitFullscreen));
  };
  var fullscreenButtonLabel = (isFullscreen) => isFullscreen ? "Vollbild verlassen" : "Vollbild";

  // src/run-summary.js
  var createRunSummary = (levelName, result, missionResults = []) => {
    var _a;
    const completedMissions = missionResults.filter(({ completed }) => completed).length;
    return [
      `Dung Dash \u2013 ${levelName}`,
      `${result.medal}-Medaille \xB7 ${result.score} Punkte`,
      `Zeit ${formatTime(result.elapsedSeconds)} \xB7 Fliegen ${result.fliesCollected}/${result.totalFlies} \xB7 Treffer ${result.falls}`,
      ...Number.isFinite(result.playedSeconds) && result.playedSeconds > result.elapsedSeconds ? [`Spielzeit ohne Zeitbonus: ${formatTime(result.playedSeconds)}`] : [],
      `Beste Combo \xD7${(_a = result.bestCombo) != null ? _a : 0} \xB7 Missionen ${completedMissions}/${missionResults.length}`
    ].join("\n");
  };
  var copyText = async (text, navigatorObject, documentObject) => {
    var _a;
    if ((_a = navigatorObject == null ? void 0 : navigatorObject.clipboard) == null ? void 0 : _a.writeText) {
      try {
        await navigatorObject.clipboard.writeText(text);
        return true;
      } catch (e) {
      }
    }
    if (!(documentObject == null ? void 0 : documentObject.execCommand)) return false;
    const input = documentObject.createElement("textarea");
    input.value = text;
    input.setAttribute("readonly", "");
    input.style.position = "fixed";
    input.style.opacity = "0";
    documentObject.body.append(input);
    input.select();
    try {
      return documentObject.execCommand("copy");
    } catch (e) {
      return false;
    } finally {
      input.remove();
    }
  };

  // src/collection-mastery.js
  var calculateBestCollection = (collected, total) => {
    const safeTotal = Math.max(0, Number(total) || 0);
    const safeCollected = Math.min(safeTotal, Math.max(0, Number(collected) || 0));
    const complete = safeTotal > 0 && safeCollected === safeTotal;
    return {
      collected: safeCollected,
      percent: safeTotal === 0 ? 0 : Math.min(complete ? 100 : 99, Math.round(safeCollected / safeTotal * 100)),
      complete
    };
  };

  // src/level-record.js
  var buildLevelRecordStats = (record, missions, totalFlies = 0) => {
    var _a, _b, _c, _d, _e;
    if (!record) return null;
    const completedMissions = countLevelMissionStars(missions, record.missions);
    const collection = calculateBestCollection(record.bestFlies, totalFlies);
    return [
      ["Medaille", (_a = record.medal) != null ? _a : "\u2013"],
      ["Highscore", (_b = record.bestScore) != null ? _b : 0],
      ["Bestzeit", record.bestTime == null ? "\u2013" : formatTime(record.bestTime)],
      ["Beste Combo", `\xD7${(_c = record.bestCombo) != null ? _c : 0}`],
      ["Beste Sammelquote", `${collection.collected}/${totalFlies} \xB7 ${collection.percent}%`],
      ["Fehlerfrei", (_d = record.flawlessRuns) != null ? _d : 0],
      ["Versuche", (_e = record.attempts) != null ? _e : 1],
      ["Sterne", `${completedMissions}/${missions.length}`]
    ];
  };

  // src/campaign-progress.js
  var calculateCampaignProgress = (progress, levels) => {
    const completedLevels = levels.filter(({ id }) => {
      var _a;
      return Boolean((_a = progress.levelRecords) == null ? void 0 : _a[id]);
    }).length;
    const totalLevels = levels.length;
    const percent = totalLevels === 0 ? 0 : Math.round(completedLevels / totalLevels * 100);
    return { completedLevels, totalLevels, percent };
  };

  // src/campaign-selection.js
  var chooseCampaignLevel = (levels, progress) => {
    var _a;
    const unlocked = new Set((_a = progress.unlockedLevels) != null ? _a : []);
    const available = levels.filter(({ id }) => unlocked.has(id));
    if (!available.length) return { levelId: null, reason: "unavailable" };
    const unfinished = available.find(({ id }) => {
      var _a2;
      return !((_a2 = progress.levelRecords) == null ? void 0 : _a2[id]);
    });
    if (unfinished) return { levelId: unfinished.id, reason: "unfinished" };
    const missingStars = available.find(
      ({ id, missions }) => {
        var _a2, _b;
        return countLevelMissionStars(missions, (_b = (_a2 = progress.levelRecords) == null ? void 0 : _a2[id]) == null ? void 0 : _b.missions) < missions.length;
      }
    );
    if (missingStars) return { levelId: missingStars.id, reason: "missions" };
    const missingFlies = available.find(
      (level) => {
        var _a2, _b, _c, _d, _e;
        return ((_c = (_b = (_a2 = progress.levelRecords) == null ? void 0 : _a2[level.id]) == null ? void 0 : _b.bestFlies) != null ? _c : 0) < ((_e = (_d = level.flies) == null ? void 0 : _d.length) != null ? _e : 0);
      }
    );
    if (missingFlies) return { levelId: missingFlies.id, reason: "collection" };
    const missingGold = available.find(({ id }) => {
      var _a2, _b;
      return ((_b = (_a2 = progress.levelRecords) == null ? void 0 : _a2[id]) == null ? void 0 : _b.medal) !== "Gold";
    });
    if (missingGold) return { levelId: missingGold.id, reason: "gold" };
    return { levelId: available.at(-1).id, reason: "complete" };
  };
  var campaignButtonLabel = (reason) => {
    var _a;
    return (_a = {
      unfinished: "Kampagne fortsetzen",
      missions: "Offene Missionen spielen",
      collection: "Fehlende Fliegen sammeln",
      gold: "N\xE4chste Goldmedaille holen",
      complete: "Lieblingslevel wiederholen",
      unavailable: "Kein Level verf\xFCgbar"
    }[reason]) != null ? _a : "Kampagne spielen";
  };

  // src/level-goal.js
  var describeNextLevelGoal = (level, record) => {
    var _a, _b;
    if (!record) return "Erstes Ziel: Level abschlie\xDFen";
    const completed = new Set(Array.isArray(record.missions) ? record.missions : []);
    const nextMission = level.missions.find(({ id }) => !completed.has(id));
    if (nextMission) return `N\xE4chstes Ziel: ${nextMission.label}`;
    if (((_a = level.flies) == null ? void 0 : _a.length) && ((_b = record.bestFlies) != null ? _b : 0) < level.flies.length) {
      return `N\xE4chstes Ziel: alle ${level.flies.length} Fliegen sammeln`;
    }
    if (record.medal !== "Gold") return "N\xE4chstes Ziel: Goldmedaille holen";
    return "Alle Ziele dieses Levels erreicht";
  };

  // src/result-comparison.js
  var compareRunWithRecord = (result, previousRecord) => {
    if (!previousRecord) return null;
    const scoreDelta = Number.isFinite(previousRecord.bestScore) && previousRecord.bestScore >= 0 ? result.score - previousRecord.bestScore : null;
    const timeDelta = Number.isFinite(previousRecord.bestTime) && previousRecord.bestTime >= 0 ? previousRecord.bestTime - result.elapsedSeconds : null;
    if (scoreDelta === null && timeDelta === null) return null;
    return {
      score: scoreDelta === null ? null : {
        improved: scoreDelta > 0,
        text: scoreDelta === 0 ? "Highscore eingestellt" : `${scoreDelta > 0 ? "+" : "\u2212"}${Math.abs(scoreDelta)} Punkte`
      },
      time: timeDelta === null ? null : {
        improved: timeDelta > 0,
        text: timeDelta === 0 ? "Bestzeit eingestellt" : `${Math.abs(timeDelta) < 0.05 ? "< 0,1 s" : formatTime(Math.abs(timeDelta))} ${timeDelta > 0 ? "schneller" : "langsamer"}`
      }
    };
  };

  // src/level-preview.js
  var buildLevelPreview = (level) => {
    var _a, _b, _c;
    return [
      ["Route", level.mode === "vertical" ? "Vertikal" : "Horizontal"],
      ["Gr\xF6\xDFe", `${level.width.toLocaleString("de-DE")} \xD7 ${((_a = level.height) != null ? _a : WORLD_HEIGHT).toLocaleString("de-DE")}`],
      ["Fliegen", level.flies.length],
      ["Checkpoints", level.checkpoints.length],
      ["Gefahren", (_c = (_b = level.hazards) == null ? void 0 : _b.length) != null ? _c : 0]
    ];
  };

  // src/route-progress.js
  var clamp = (value) => Math.max(0, Math.min(1, value));
  var calculateRouteProgress = (level) => {
    var _a;
    const goal = (_a = level.checkpoints.reduce((last, checkpoint) => !last || checkpoint.order > last.order ? checkpoint : last, null)) == null ? void 0 : _a.position;
    if (!goal) return 0;
    const start = level.spawn;
    const current = level.player.position;
    const vertical = level.mode === "vertical";
    const distance = vertical ? start.y - goal.y : goal.x - start.x;
    const travelled = vertical ? start.y - current.y : current.x - start.x;
    return distance === 0 ? 0 : Math.round(clamp(travelled / distance) * 100);
  };

  // src/run-history.js
  var resolveReplayLevel = (levels, progress, levelId) => levels.some(({ id }) => id === levelId) && Array.isArray(progress == null ? void 0 : progress.unlockedLevels) && progress.unlockedLevels.includes(levelId) ? levelId : null;

  // src/progress-backup.js
  var BACKUP_FORMAT = "dung-dash-progress";
  var BACKUP_VERSION = 1;
  var serializeProgressBackup = (progress) => JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    progress
  }, null, 2);
  var parseProgressBackup = (text) => {
    let backup;
    try {
      backup = JSON.parse(text);
    } catch (e) {
      throw new Error("Die Sicherung enth\xE4lt kein g\xFCltiges JSON.");
    }
    if ((backup == null ? void 0 : backup.format) !== BACKUP_FORMAT || (backup == null ? void 0 : backup.version) !== BACKUP_VERSION || !backup.progress || typeof backup.progress !== "object" || Array.isArray(backup.progress)) {
      throw new Error("Die Sicherung geh\xF6rt nicht zu dieser Dung-Dash-Version.");
    }
    return backup.progress;
  };

  // src/career-stats.js
  var calculateCareerAverages = (progress) => {
    const runs = Math.max(0, Number(progress.totalRuns) || 0);
    if (runs === 0) return { score: 0, falls: 0 };
    return {
      score: Math.round((Number(progress.totalScore) || 0) / runs),
      falls: Math.round((Number(progress.totalFalls) || 0) / runs * 10) / 10
    };
  };

  // src/checkpoint-progress.js
  var calculateCheckpointProgress = (checkpoints = []) => ({
    reached: checkpoints.filter(({ claimed }) => claimed).length,
    total: checkpoints.length
  });

  // src/fly-preview.js
  var buildFlyBreakdown = (flies = []) => {
    const counts = { normal: 0, gold: 0, time: 0 };
    flies.forEach((fly) => {
      var _a;
      const type = (_a = fly[2]) != null ? _a : "normal";
      if (Object.hasOwn(counts, type)) counts[type] += 1;
    });
    return [
      { type: "normal", label: "Normal", effect: "500 Punkte", count: counts.normal },
      { type: "gold", label: "Gold", effect: "dreifacher Wert", count: counts.gold },
      { type: "time", label: "Zeit", effect: "\u22125 Sekunden", count: counts.time }
    ].filter(({ count }) => count > 0);
  };

  // src/platform-preview.js
  var GROUPS = {
    normal: { label: "Fest", effect: "solide" },
    "one-way": { label: "Einweg", effect: "von unten durchspringbar" },
    bounce: { label: "Sprung", effect: "katapultiert" },
    fragile: { label: "Br\xFCchig", effect: "kehrt zur\xFCck" },
    moving: { label: "Beweglich", effect: "f\xE4hrt eine Route" },
    timed: { label: "Zeit", effect: "verschwindet" },
    conveyor: { label: "F\xF6rderband", effect: "schiebt seitlich" }
  };
  var groupType = (type = "normal") => {
    if (type === "moving-x" || type === "moving-y") return "moving";
    if (type === "conveyor-left" || type === "conveyor-right") return "conveyor";
    return Object.hasOwn(GROUPS, type) ? type : null;
  };
  var buildPlatformBreakdown = (platforms = []) => {
    const counts = Object.fromEntries(Object.keys(GROUPS).map((type) => [type, 0]));
    platforms.forEach((platform) => {
      if (!Array.isArray(platform)) return;
      const type = groupType(platform[2]);
      if (type) counts[type] += 1;
    });
    return Object.entries(GROUPS).filter(([type]) => counts[type] > 0).map(([type, details]) => ({ type, count: counts[type], ...details }));
  };

  // src/pause-summary.js
  var buildPauseSummary = (level, stats) => {
    const checkpoints = calculateCheckpointProgress(level.checkpoints);
    return [
      `Zeit ${formatTime(stats.elapsedSeconds)}`,
      ...stats.playedSeconds > stats.elapsedSeconds ? [`Spielzeit ohne Zeitbonus ${formatTime(stats.playedSeconds)}`] : [],
      `Fliegen ${stats.fliesCollected}/${level.flies.length}`,
      `Toiletten ${checkpoints.reached}/${checkpoints.total}`,
      `Strecke ${calculateRouteProgress(level)}%`,
      `Treffer ${stats.falls}`
    ].join(" \xB7 ");
  };

  // src/split-comparison.js
  var compareCheckpointSplits = (splits = [], bestSplits = []) => splits.map((split) => {
    const best = Array.isArray(bestSplits) && bestSplits.find((entry) => (entry == null ? void 0 : entry.order) === split.order && Number.isFinite(entry.elapsedSeconds) && entry.elapsedSeconds >= 0);
    if (!best) return { ...split, comparison: "Erste Zeit", improved: false };
    const delta = split.elapsedSeconds - best.elapsedSeconds;
    return {
      ...split,
      comparison: delta === 0 ? "PB eingestellt" : Math.abs(delta) < 0.05 ? `PB ${delta < 0 ? "\u2212" : "+"} weniger als 0,1 s` : `PB ${formatTimeDelta(delta)}`,
      improved: delta < 0
    };
  });

  // src/combo-progress.js
  var calculateComboProgress = (remaining) => ({
    active: remaining > 0,
    percent: remaining > 0 ? Math.max(1, Math.round(Math.min(1, remaining / COMBO_WINDOW) * 100)) : 0
  });

  // src/collection-progress.js
  var calculateCollectionProgress = (collected, total) => {
    if (total <= 0) return { percent: 100, complete: true };
    const { percent, complete } = calculateBestCollection(collected, total);
    return { percent, complete };
  };

  // src/medal-projection.js
  var projectCurrentMedal = (stats, totalFlies) => calculateMedal({
    elapsedSeconds: stats.elapsedSeconds,
    fliesCollected: stats.fliesCollected,
    totalFlies,
    falls: stats.falls
  });

  // src/run-tips.js
  var buildRunImprovementTips = (result) => {
    const tips = [];
    const missingFlies = Math.max(0, result.totalFlies - result.fliesCollected);
    if (missingFlies > 0) tips.push(`Noch ${missingFlies} Fliege${missingFlies === 1 ? "" : "n"} sammeln.`);
    if (result.falls > 0) tips.push("Ohne Treffer bleibt die Goldmedaille erreichbar.");
    if (result.totalFlies >= 4 && result.bestCombo < 4) tips.push("Fliegen schneller nacheinander sammeln, um \xD74 zu erreichen.");
    if (result.elapsedSeconds > GOLD_TIME_LIMIT) tips.push(`In h\xF6chstens ${GOLD_TIME_LIMIT} Sekunden abschlie\xDFen, um die Goldzeit zu erf\xFCllen.`);
    return tips.length ? tips.slice(0, 3) : ["Perfekter Lauf \u2013 jetzt z\xE4hlt nur noch ein neuer pers\xF6nlicher Rekord!"];
  };

  // src/score-projection.js
  var calculateProjectedScore = (stats, totalFlies) => calculateScoreBreakdown({
    elapsedSeconds: stats.elapsedSeconds,
    fliesCollected: stats.fliesCollected,
    totalFlies,
    falls: stats.falls,
    flyScore: stats.flyScore
  }).total;

  // src/score-pace.js
  var compareProjectedScore = (projectedScore, bestScore) => {
    if (!Number.isFinite(bestScore) || bestScore < 0) {
      return { hasRecord: false, ahead: false, text: "Noch kein Level-Highscore" };
    }
    const delta = projectedScore - bestScore;
    if (delta === 0) return { hasRecord: true, ahead: false, text: "Highscore eingestellt" };
    return {
      hasRecord: true,
      ahead: delta > 0,
      text: `${delta > 0 ? "+" : "\u2212"}${Math.abs(delta)} zum Highscore`
    };
  };

  // src/medal-guide.js
  var buildMedalRequirements = (totalFlies) => [
    {
      medal: "Gold",
      icon: "\u{1F947}",
      requirement: [
        totalFlies > 0 ? `Alle ${totalFlies} Fliegen` : null,
        `h\xF6chstens ${GOLD_TIME_LIMIT} Sekunden`,
        "keine Treffer"
      ].filter(Boolean).join(" \xB7 ")
    },
    {
      medal: "Silber",
      icon: "\u{1F948}",
      requirement: [
        totalFlies > 0 ? `Mindestens ${silverFlyTarget(totalFlies)} Fliegen` : null,
        `h\xF6chstens ${SILVER_TIME_LIMIT} Sekunden`
      ].filter(Boolean).join(" \xB7 ")
    },
    {
      medal: "Bronze",
      icon: "\u{1F949}",
      requirement: "Level erfolgreich abschlie\xDFen"
    }
  ];

  // src/run-analysis.js
  var analyzeRun = (result) => ({
    collectionPercent: calculateCollectionProgress(result.fliesCollected, result.totalFlies).percent,
    bestCombo: Math.max(0, Number(result.bestCombo) || 0),
    flawless: result.falls === 0,
    perfect: isPerfectRun(result)
  });

  // src/pause-help.js
  var buildPauseHelp = ({ hasCheckpoint = false } = {}) => [
    "P/Escape fortsetzen",
    "R Level neu starten",
    ...hasCheckpoint ? ["C zum Checkpoint"] : [],
    "F Vollbild",
    "H Fokusmodus"
  ].join(" \xB7 ");

  // src/special-fly-summary.js
  var buildSpecialFlySummary = (specialFlies = {}) => [
    ["Goldfliegen", Math.max(0, Number(specialFlies.gold) || 0)],
    ["Zeitfliegen", Math.max(0, Number(specialFlies.time) || 0)]
  ];

  // src/run-date.js
  var RUN_DATE_FORMAT = new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Berlin"
  });
  var formatRunDate = (value) => {
    if (typeof value !== "string" || !value.trim()) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : RUN_DATE_FORMAT.format(date);
  };

  // src/record-badges.js
  var buildRecordBadges = (flags = {}) => [
    ...(flags == null ? void 0 : flags.score) === true ? ["Score-PB"] : [],
    ...(flags == null ? void 0 : flags.time) === true ? ["Zeit-PB"] : []
  ];
  var buildDailyRecordBadges = (flags = {}) => [
    ...(flags == null ? void 0 : flags.score) === true ? ["Tages-Score-PB"] : [],
    ...(flags == null ? void 0 : flags.time) === true ? ["Tages-Zeit-PB"] : []
  ];

  // src/physics.js
  var overlaps = (first, second) => first.position.x < second.position.x + second.width && first.position.x + first.width > second.position.x && first.position.y < second.position.y + second.height && first.position.y + first.height > second.position.y;
  var rangesOverlap = (firstStart, firstEnd, secondStart, secondEnd) => firstEnd > secondStart && firstStart < secondEnd;
  var findPlatformImpact = (player, platform) => {
    var _a;
    const previous = player.previousPosition;
    const current = player.position;
    const platformPrevious = (_a = platform.previousPosition) != null ? _a : platform.position;
    const platformDeltaX = platform.position.x - platformPrevious.x;
    const platformDeltaY = platform.position.y - platformPrevious.y;
    const deltaX = current.x - previous.x - platformDeltaX;
    const deltaY = current.y - previous.y - platformDeltaY;
    const left = platformPrevious.x;
    const right = left + platform.width;
    const top = platformPrevious.y;
    const bottom = top + platform.height;
    const impacts = [];
    if (deltaY > 0) {
      const time = (top - (previous.y + player.height)) / deltaY;
      const xAtImpact = previous.x + deltaX * time;
      if (time >= 0 && time <= 1 && rangesOverlap(xAtImpact, xAtImpact + player.width, left, right)) {
        impacts.push({ side: "top", time });
      }
    }
    if (platform.type !== "one-way" && deltaY < 0) {
      const time = (bottom - previous.y) / deltaY;
      const xAtImpact = previous.x + deltaX * time;
      if (time >= 0 && time <= 1 && rangesOverlap(xAtImpact, xAtImpact + player.width, left, right)) {
        impacts.push({ side: "bottom", time });
      }
    }
    if (platform.type !== "one-way" && deltaX > 0) {
      const time = (left - (previous.x + player.width)) / deltaX;
      const yAtImpact = previous.y + deltaY * time;
      if (time >= 0 && time <= 1 && rangesOverlap(yAtImpact, yAtImpact + player.height, top, bottom)) {
        impacts.push({ side: "left", time });
      }
    }
    if (platform.type !== "one-way" && deltaX < 0) {
      const time = (right - previous.x) / deltaX;
      const yAtImpact = previous.y + deltaY * time;
      if (time >= 0 && time <= 1 && rangesOverlap(yAtImpact, yAtImpact + player.height, top, bottom)) {
        impacts.push({ side: "right", time });
      }
    }
    return impacts.reduce(
      (earliest, impact) => earliest === null || impact.time < earliest.time ? impact : earliest,
      null
    );
  };
  var resolvePlatformCollisions = (player, platforms) => {
    var _a, _b;
    player.supportPlatform = null;
    for (const platform of platforms) {
      if (!platform.active) continue;
      const impact = findPlatformImpact(player, platform);
      if (!impact) continue;
      if (impact.side === "top") {
        player.position.y = platform.position.y - player.height;
        if (platform.type === "bounce") {
          player.velocity.y = -1100;
          player.isGrounded = false;
        } else {
          player.velocity.y = 0;
          player.isGrounded = true;
          player.supportPlatform = platform;
        }
        if (platform.type === "fragile") {
          platform.breakRemaining || (platform.breakRemaining = (_a = platform.breakDelay) != null ? _a : 0.45);
        }
      } else if (impact.side === "bottom") {
        player.position.y = platform.position.y + platform.height;
        if (platform.type === "moving-y" && ((_b = platform.movementVelocity) == null ? void 0 : _b.y) > 0) {
          player.position.y += 0.01;
          player.velocity.y = platform.movementVelocity.y + 180;
        } else {
          player.velocity.y = 0;
        }
      } else if (impact.side === "left") {
        player.position.x = platform.position.x - player.width;
        player.velocity.x = 0;
      } else if (impact.side === "right") {
        player.position.x = platform.position.x + platform.width;
        player.velocity.x = 0;
      }
    }
  };
  var resolveBlockadeCollisions = (player, blockades) => {
    for (const block of blockades) {
      if (!overlaps(player, block)) continue;
      const previousRight = player.previousPosition.x + player.width;
      const previousLeft = player.previousPosition.x;
      const previousBottom = player.previousPosition.y + player.height;
      const previousTop = player.previousPosition.y;
      if (previousBottom <= block.position.y) {
        player.position.y = block.position.y - player.height;
        player.velocity.y = 0;
        player.isGrounded = true;
      } else if (previousTop >= block.position.y + block.height) {
        player.position.y = block.position.y + block.height;
        player.velocity.y = Math.max(0, player.velocity.y);
      } else if (previousRight <= block.position.x) {
        player.position.x = block.position.x - player.width;
        player.velocity.x = 0;
      } else if (previousLeft >= block.position.x + block.width) {
        player.position.x = block.position.x + block.width;
        player.velocity.x = 0;
      }
    }
  };
  var findReachedCheckpoint = (player, checkpoints) => {
    const nextOrder = checkpoints.filter((checkpoint) => checkpoint.claimed).length + 1;
    return checkpoints.find(
      (checkpoint) => !checkpoint.claimed && checkpoint.order === nextOrder && overlaps(player, checkpoint)
    );
  };

  // src/game.js
  var shouldPauseWhenHidden = (state, hidden) => hidden && state === GameState.PLAYING;
  var Game = class {
    constructor(documentObject, windowObject) {
      this.document = documentObject;
      this.window = windowObject;
      this.canvas = documentObject.getElementById("canvas");
      this.ctx = this.canvas.getContext("2d");
      this.startScreen = documentObject.querySelector(".start-screen");
      this.checkpointScreen = documentObject.querySelector(".checkpoint-screen");
      this.checkpointTitle = documentObject.getElementById("checkpoint-title");
      this.checkpointMessage = documentObject.getElementById("checkpoint-message");
      this.score = documentObject.querySelector(".score");
      this.startButton = documentObject.getElementById("start-btn");
      this.continueButton = documentObject.getElementById("continue-btn");
      this.levelSelect = documentObject.getElementById("level-select");
      this.randomLevelButton = documentObject.getElementById("random-level-btn");
      this.dailyLevelButton = documentObject.getElementById("daily-level-btn");
      this.levelDescription = documentObject.getElementById("level-description");
      this.levelPreview = documentObject.getElementById("level-preview");
      this.flyPreview = documentObject.getElementById("fly-preview");
      this.platformPreview = documentObject.getElementById("platform-preview");
      this.medalGuideList = documentObject.getElementById("medal-guide-list");
      this.levelRecordCard = documentObject.getElementById("level-record-card");
      this.missionList = documentObject.getElementById("mission-list");
      this.missionStars = documentObject.getElementById("mission-stars");
      this.careerStats = documentObject.getElementById("career-stats");
      this.campaignProgress = documentObject.getElementById("campaign-progress");
      this.campaignProgressLabel = documentObject.getElementById("campaign-progress-label");
      this.campaignProgressFill = documentObject.getElementById("campaign-progress-fill");
      this.medalSummary = documentObject.getElementById("medal-summary");
      this.recentRunsList = documentObject.getElementById("recent-runs-list");
      this.clearRecentRunsButton = documentObject.getElementById("clear-recent-runs-btn");
      this.achievementList = documentObject.getElementById("achievement-list");
      this.resetProgressButton = documentObject.getElementById("reset-progress-btn");
      this.exportProgressButton = documentObject.getElementById("export-progress-btn");
      this.importProgressButton = documentObject.getElementById("import-progress-btn");
      this.reducedMotionToggle = documentObject.getElementById("reduced-motion-toggle");
      this.highContrastToggle = documentObject.getElementById("high-contrast-toggle");
      this.largeHudToggle = documentObject.getElementById("large-hud-toggle");
      this.focusModeToggle = documentObject.getElementById("focus-mode-toggle");
      this.progressResetStatus = documentObject.getElementById("progress-reset-status");
      this.restartButton = documentObject.getElementById("restart-btn");
      this.nextLevelButton = documentObject.getElementById("next-level-btn");
      this.levelMenuButton = documentObject.getElementById("level-menu-btn");
      this.resultBreakdown = documentObject.getElementById("result-breakdown");
      this.resultComparison = documentObject.getElementById("result-comparison");
      this.resultPerformance = documentObject.getElementById("result-performance");
      this.resultSplits = documentObject.getElementById("result-splits");
      this.resultMissions = documentObject.getElementById("result-missions");
      this.resultTips = documentObject.getElementById("result-tips");
      this.copyResultButton = documentObject.getElementById("copy-result-btn");
      this.pauseButton = documentObject.getElementById("pause-btn");
      this.resetRunButton = documentObject.getElementById("reset-run-btn");
      this.checkpointRetryButton = documentObject.getElementById("checkpoint-retry-btn");
      this.fullscreenButton = documentObject.getElementById("fullscreen-btn");
      this.fliesCollectedElement = documentObject.getElementById("flies-collected");
      this.totalFliesElement = documentObject.getElementById("total-flies");
      this.collectionProgress = documentObject.getElementById("collection-progress");
      this.collectionProgressFill = documentObject.getElementById("collection-progress-fill");
      this.timerElement = documentObject.getElementById("run-time");
      this.runScoreElement = documentObject.getElementById("run-score");
      this.runFallsElement = documentObject.getElementById("run-falls");
      this.medalProjectionElement = documentObject.getElementById("medal-projection");
      this.scorePaceElement = documentObject.getElementById("score-pace");
      this.comboElement = documentObject.getElementById("combo");
      this.comboProgress = documentObject.getElementById("combo-progress");
      this.comboProgressFill = documentObject.getElementById("combo-progress-fill");
      this.currentMissionsElement = documentObject.getElementById("current-missions");
      this.checkpointProgressElement = documentObject.getElementById("checkpoint-progress");
      this.routeProgress = documentObject.getElementById("route-progress");
      this.routeProgressLabel = documentObject.getElementById("route-progress-label");
      this.routeProgressFill = documentObject.getElementById("route-progress-fill");
      this.input = new InputController();
      this.assets = loadSprites(windowObject.Image, ({ loaded, total }) => {
        this.startButton.textContent = loaded === total ? "Spiel starten" : `Grafiken laden ${loaded}/${total}`;
      });
      this.startButton.textContent = `Grafiken laden 0/${this.assets.total}`;
      this.state = GameState.READY;
      this.animationFrameId = null;
      this.messageTimeout = null;
      this.previousFrameTime = null;
      this.cameraX = 0;
      this.cameraY = 0;
      this.fliesCollected = 0;
      this.stats = new RunStats();
      this.lastSafePosition = { x: 100, y: 400 };
      this.nextLevelId = null;
      this.activeLevelRecord = null;
      this.lastRunSummary = "";
      this.activeDailyDate = null;
      let storage = null;
      try {
        storage = windowObject.localStorage;
      } catch (e) {
      }
      this.progressStore = new ProgressStore(storage);
      this.viewport = calculateViewport(windowObject.innerWidth, windowObject.innerHeight, windowObject.devicePixelRatio);
      this.selectedLevelId = LEVELS[0].id;
    }
    initialize() {
      var _a, _b, _c, _d;
      const savedProgress = this.progressStore.load();
      if (savedProgress.unlockedLevels.includes(savedProgress.selectedLevelId)) {
        this.selectedLevelId = savedProgress.selectedLevelId;
      }
      this.input.bind(
        this.window,
        [...this.document.querySelectorAll("[data-control]")],
        {
          onPause: () => this.togglePause(),
          onRestart: () => this.restartCurrentLevel(),
          onFullscreen: () => this.toggleFullscreen(),
          onCheckpoint: () => this.retryCheckpoint(),
          onFocus: () => this.toggleFocusMode(),
          shouldHandleKeyboard: () => this.state === GameState.PLAYING || this.state === GameState.PAUSED
        }
      );
      this.startButton.addEventListener("click", () => {
        this.activeDailyDate = null;
        this.start();
      });
      this.continueButton.addEventListener("click", () => this.continueCampaign());
      this.levelSelect.addEventListener("change", () => {
        this.selectedLevelId = this.levelSelect.value;
        this.progressStore.selectLevel(this.selectedLevelId);
        this.updateLevelDescription();
        this.renderMissions();
      });
      this.restartButton.addEventListener("click", () => this.reset());
      this.nextLevelButton.addEventListener("click", () => this.startNextLevel());
      this.levelMenuButton.addEventListener("click", () => this.returnToLevelSelect());
      this.pauseButton.addEventListener("click", () => this.togglePause());
      this.resetRunButton.addEventListener("click", () => this.restartCurrentLevel());
      this.checkpointRetryButton.addEventListener("click", () => this.retryCheckpoint());
      this.copyResultButton.addEventListener("click", () => this.copyRunResult());
      this.fullscreenButton.addEventListener("click", () => this.toggleFullscreen());
      (_b = (_a = this.document).addEventListener) == null ? void 0 : _b.call(_a, "fullscreenchange", () => this.updateFullscreenButton());
      this.resetProgressButton.addEventListener("click", () => this.resetProgress());
      this.exportProgressButton.addEventListener("click", () => this.exportProgress());
      this.importProgressButton.addEventListener("click", () => this.importProgress());
      this.clearRecentRunsButton.addEventListener("click", () => this.clearRecentRuns());
      this.reducedMotionToggle.addEventListener("change", () => {
        this.progressStore.setReducedMotion(this.reducedMotionToggle.checked);
        this.applyMotionPreference(this.reducedMotionToggle.checked);
      });
      this.highContrastToggle.addEventListener("change", () => {
        this.progressStore.setHighContrast(this.highContrastToggle.checked);
        this.applyHighContrastPreference(this.highContrastToggle.checked);
      });
      this.largeHudToggle.addEventListener("change", () => {
        this.progressStore.setLargeHud(this.largeHudToggle.checked);
        this.applyLargeHudPreference(this.largeHudToggle.checked);
      });
      this.focusModeToggle.addEventListener("change", () => this.setFocusMode(this.focusModeToggle.checked));
      (_d = (_c = this.document).addEventListener) == null ? void 0 : _d.call(_c, "visibilitychange", () => {
        if (shouldPauseWhenHidden(this.state, this.document.hidden)) this.togglePause();
        if (!this.document.hidden) this.refreshDailyMenu();
      });
      this.window.setInterval(() => this.refreshDailyMenu(), 15e3);
      this.randomLevelButton.addEventListener("click", () => this.selectRandomLevel());
      this.dailyLevelButton.addEventListener("click", () => this.startDailyLevel());
      this.window.addEventListener("resize", () => this.resize());
      this.resize();
      this.renderLevelOptions();
      this.renderProgress();
      this.renderMissions();
    }
    renderLevelOptions() {
      var _a;
      const progress = this.progressStore.load();
      this.levelSelect.replaceChildren();
      LEVELS.forEach((definition, index) => {
        var _a2;
        const option = this.document.createElement("option");
        const unlocked = progress.unlockedLevels.includes(definition.id);
        const record = (_a2 = progress.levelRecords) == null ? void 0 : _a2[definition.id];
        option.value = definition.id;
        option.disabled = !unlocked;
        const stars = countLevelMissionStars(definition.missions, record == null ? void 0 : record.missions);
        const collection = record ? calculateBestCollection(record.bestFlies, definition.flies.length) : null;
        option.textContent = `${index + 1}. ${definition.name} \xB7 ${formatDifficulty(definition.difficulty)}${record ? ` \xB7 ${record.medal} \xB7 ${formatTime(record.bestTime)}` : ""}${collection ? ` \xB7 ${collection.percent}% Fliegen` : ""}${stars ? ` \xB7 ${stars}/${definition.missions.length} \u2605` : ""}${unlocked ? "" : " \u{1F512}"}`;
        this.levelSelect.append(option);
      });
      if (![...this.levelSelect.options].some((option) => option.value === this.selectedLevelId && !option.disabled)) {
        this.selectedLevelId = (_a = progress.unlockedLevels[0]) != null ? _a : LEVELS[0].id;
      }
      this.levelSelect.value = this.selectedLevelId;
      const campaignChoice = chooseCampaignLevel(LEVELS, progress);
      this.continueButton.textContent = campaignButtonLabel(campaignChoice.reason);
      this.continueButton.disabled = !campaignChoice.levelId;
      this.renderDailyButton(progress, playDateKey(Date.now()));
      this.updateLevelDescription();
    }
    refreshDailyMenu() {
      if (this.state !== GameState.READY || this.document.hidden) return;
      const today = playDateKey(Date.now());
      if (this.dailyMenuDate === today) return;
      this.renderDailyButton(this.progressStore.load(), today);
      this.renderProgress();
    }
    renderDailyButton(progress, today) {
      this.dailyMenuDate = today;
      const dailyLevelId = chooseDailyLevel(LEVELS, progress.unlockedLevels, today);
      const dailyLevel = LEVELS.find(({ id }) => id === dailyLevelId);
      this.dailyLevelButton.textContent = dailyLevelButtonLabel(
        dailyLevel == null ? void 0 : dailyLevel.name,
        progress.lastDailyDate === today,
        visibleDailyStreak(progress.currentDailyStreak, progress.lastDailyDate, today)
      );
      this.dailyLevelButton.disabled = !dailyLevelId;
    }
    continueCampaign() {
      this.activeDailyDate = null;
      const choice = chooseCampaignLevel(LEVELS, this.progressStore.load());
      if (!choice.levelId) return;
      this.selectedLevelId = choice.levelId;
      this.progressStore.selectLevel(choice.levelId);
      this.levelSelect.value = choice.levelId;
      this.updateLevelDescription();
      this.renderMissions();
      this.start();
    }
    startDailyLevel() {
      const progress = this.progressStore.load();
      const dateKey = playDateKey(Date.now());
      const levelId = chooseDailyLevel(LEVELS, progress.unlockedLevels, dateKey);
      if (!levelId) return;
      this.activeDailyDate = dateKey;
      this.selectedLevelId = levelId;
      this.progressStore.selectLevel(levelId);
      this.levelSelect.value = levelId;
      this.updateLevelDescription();
      this.renderMissions();
      this.start();
    }
    updateLevelDescription() {
      var _a, _b;
      const definition = (_a = LEVELS.find((level) => level.id === this.selectedLevelId)) != null ? _a : LEVELS[0];
      const record = (_b = this.progressStore.load().levelRecords) == null ? void 0 : _b[definition.id];
      this.levelDescription.textContent = `${formatDifficulty(definition.difficulty)} \xB7 ${definition.description}`;
      this.levelPreview.replaceChildren(...buildLevelPreview(definition).map(([label, value]) => {
        const item = this.document.createElement("p");
        item.innerHTML = `<span>${label}</span><strong>${value}</strong>`;
        return item;
      }));
      this.flyPreview.replaceChildren(...buildFlyBreakdown(definition.flies).map(({ type, label, effect, count }) => {
        const item = this.document.createElement("p");
        item.className = type;
        item.innerHTML = `<span aria-hidden="true">\u25CF</span><strong>${count}\xD7 ${label}</strong><small>${effect}</small>`;
        return item;
      }));
      this.platformPreview.replaceChildren(...buildPlatformBreakdown(definition.platforms).map(({ type, label, effect, count }) => {
        const item = this.document.createElement("p");
        item.className = type;
        item.innerHTML = `<strong>${count}\xD7 ${label}</strong><small>${effect}</small>`;
        return item;
      }));
      this.medalGuideList.replaceChildren(...buildMedalRequirements(definition.flies.length).map(({ medal, icon, requirement }) => {
        const item = this.document.createElement("p");
        item.innerHTML = `<span aria-hidden="true">${icon}</span><strong>${medal}</strong><small>${requirement}</small>`;
        return item;
      }));
      const stats = buildLevelRecordStats(record, definition.missions, definition.flies.length);
      const nextGoal = describeNextLevelGoal(definition, record);
      this.levelRecordCard.classList.toggle("empty", !stats);
      if (!stats) {
        this.levelRecordCard.innerHTML = `<strong>Dein Levelrekord</strong><span>Noch kein Abschluss</span><small>${nextGoal}</small>`;
        return;
      }
      this.levelRecordCard.innerHTML = `<strong>Dein Levelrekord</strong><span class="mastery-status">${levelMasteryLabel(definition, record)}</span><div>${stats.map(
        ([label, value]) => `<p><span>${label}</span><strong>${value}</strong></p>`
      ).join("")}</div><small>${nextGoal}</small>`;
    }
    selectRandomLevel() {
      const progress = this.progressStore.load();
      const levelId = chooseRandomUnlockedLevel(
        LEVELS,
        progress.unlockedLevels,
        this.selectedLevelId
      );
      if (!levelId) return;
      this.selectedLevelId = levelId;
      this.progressStore.selectLevel(this.selectedLevelId);
      this.levelSelect.value = this.selectedLevelId;
      this.updateLevelDescription();
      this.renderMissions();
      this.levelSelect.focus();
    }
    renderMissions() {
      var _a, _b, _c;
      const definition = (_a = LEVELS.find((level) => level.id === this.selectedLevelId)) != null ? _a : LEVELS[0];
      const savedIds = (_c = (_b = this.progressStore.load().levelRecords) == null ? void 0 : _b[definition.id]) == null ? void 0 : _c.missions;
      const completed = new Set(Array.isArray(savedIds) ? savedIds : []);
      this.missionStars.textContent = `${countLevelMissionStars(definition.missions, savedIds)}/${definition.missions.length} \u2605`;
      this.missionList.replaceChildren(...definition.missions.map((mission) => {
        const item = this.document.createElement("p");
        const isCompleted = completed.has(mission.id);
        item.className = `mission${isCompleted ? " completed" : ""}`;
        item.innerHTML = `<span aria-hidden="true">${isCompleted ? "\u2605" : "\u2606"}</span><span>${mission.label}</span>`;
        return item;
      }));
    }
    renderProgress() {
      var _a, _b, _c, _d, _e, _f;
      const progress = this.progressStore.load();
      this.reducedMotionToggle.checked = ((_a = progress.preferences) == null ? void 0 : _a.reducedMotion) === true;
      this.applyMotionPreference(this.reducedMotionToggle.checked);
      this.highContrastToggle.checked = ((_b = progress.preferences) == null ? void 0 : _b.highContrast) === true;
      this.applyHighContrastPreference(this.highContrastToggle.checked);
      this.largeHudToggle.checked = ((_c = progress.preferences) == null ? void 0 : _c.largeHud) === true;
      this.applyLargeHudPreference(this.largeHudToggle.checked);
      this.focusModeToggle.checked = ((_d = progress.preferences) == null ? void 0 : _d.focusMode) === true;
      this.applyFocusMode(this.focusModeToggle.checked);
      const averages = calculateCareerAverages(progress);
      const campaign = calculateCampaignProgress(progress, LEVELS);
      const mastery = calculateMasteryProgress(progress, LEVELS);
      this.campaignProgress.setAttribute("aria-valuenow", String(campaign.percent));
      this.campaignProgressLabel.textContent = `${campaign.completedLevels}/${campaign.totalLevels} Level abgeschlossen \xB7 ${campaign.percent}% \xB7 Meisterschaft ${mastery.percent}%`;
      this.campaignProgressFill.style.width = `${campaign.percent}%`;
      const stats = [
        ["L\xE4ufe", progress.totalRuns],
        ["Fliegen", progress.totalFlies],
        ["Goldfliegen", progress.specialFlies.gold],
        ["Zeitfliegen", progress.specialFlies.time],
        ["Spielzeit", formatTime(progress.totalPlayTime)],
        ["Aktive Tage", progress.activeDays],
        ["Zuletzt gespielt", formatActivityDate(progress.lastActiveDate)],
        ["Aktuelle Tagesserie", `${progress.currentActivityStreak} Tage`],
        ["Beste Tagesserie", `${progress.bestActivityStreak} Tage`],
        ["Tageslevel", progress.dailyCompletions],
        ["Letztes Tageslevel", formatActivityDate(progress.lastDailyDate)],
        ["Aktuelle Tageslevel-Serie", `${visibleDailyStreak(progress.currentDailyStreak, progress.lastDailyDate, playDateKey(Date.now()))} Tage`],
        ["Beste Tageslevel-Serie", `${progress.bestDailyStreak} Tage`],
        ["Perfekte Tageslevel", progress.perfectDailyCompletions],
        ["Tageslevel-Highscore", progress.bestDailyScore],
        ["Tageslevel-Bestzeit", progress.bestDailyTime == null ? "\u2013" : formatTime(progress.bestDailyTime)],
        ["Treffer", progress.totalFalls],
        ["Beste Combo", `\xD7${progress.bestCombo}`],
        ["Fehlerfrei", progress.flawlessRuns],
        ["Perfekte L\xE4ufe", progress.perfectRuns],
        ["Aktuelle Perfekt-Serie", `\xD7${progress.currentPerfectStreak}`],
        ["Beste Perfekt-Serie", `\xD7${progress.bestPerfectStreak}`],
        ["Score-Rekorde", progress.scoreRecords],
        ["Zeit-Rekorde", progress.timeRecords],
        ["Highscore", progress.bestScore],
        ["\xD8 Score", averages.score],
        ["\xD8 Treffer", averages.falls],
        ["Bestzeit", progress.bestTime === null ? "\u2013" : formatTime(progress.bestTime)],
        ["Sterne", `${countCompletedMissions(progress)}/${countCampaignMissions(LEVELS)}`],
        ["Gemeistert", `${mastery.masteredLevels}/${mastery.totalLevels}`]
      ];
      this.careerStats.replaceChildren(...stats.map(([label, value]) => {
        const item = this.document.createElement("p");
        item.innerHTML = `<span>${label}</span><strong>${value}</strong>`;
        return item;
      }));
      const medalIcons = { Bronze: "\u{1F949}", Silber: "\u{1F948}", Gold: "\u{1F947}" };
      this.medalSummary.replaceChildren(...Object.entries(medalIcons).map(([medal, icon]) => {
        var _a2, _b2;
        const item = this.document.createElement("p");
        item.setAttribute("aria-label", `${medal}: ${(_a2 = progress.medals[medal]) != null ? _a2 : 0}`);
        item.innerHTML = `<span aria-hidden="true">${icon}</span><strong>${(_b2 = progress.medals[medal]) != null ? _b2 : 0}</strong>`;
        return item;
      }));
      const recentRuns = (_e = progress.recentRuns) != null ? _e : [];
      this.clearRecentRunsButton.hidden = recentRuns.length === 0;
      this.recentRunsList.classList.toggle("empty", recentRuns.length === 0);
      this.recentRunsList.replaceChildren(...recentRuns.length ? recentRuns.map((run) => {
        var _a2, _b2, _c2;
        const item = this.document.createElement("p");
        const levelName = (_b2 = (_a2 = LEVELS.find(({ id }) => id === run.levelId)) == null ? void 0 : _a2.name) != null ? _b2 : run.levelId;
        const title = this.document.createElement("strong");
        title.textContent = levelName;
        const completedAt = formatRunDate(run.completedAt);
        if (completedAt) title.textContent += ` \xB7 ${completedAt}`;
        const score = this.document.createElement("span");
        const recordBadges = buildRecordBadges(run.recordFlags);
        recordBadges.push(...buildDailyRecordBadges(run.dailyRecordFlags));
        score.textContent = `${run.daily ? "\u{1F4C5} Tageslevel \xB7 " : ""}${run.perfect ? "\u{1F3C6} Perfekt \xB7 " : ""}${(_c2 = run.medal) != null ? _c2 : "\u2013"} \xB7 ${run.score} Punkte` + (recordBadges.length ? ` \xB7 \u{1F3C5} ${recordBadges.join(" + ")}` : "");
        const details = this.document.createElement("span");
        const flyTotal = run.totalFlies ? `/${run.totalFlies}` : "";
        details.textContent = `${formatTime(run.elapsedSeconds)} \xB7 ${run.fliesCollected}${flyTotal} Fliegen \xB7 ${run.falls} Treffer`;
        const replay = this.document.createElement("button");
        replay.type = "button";
        replay.textContent = "Level wiederholen";
        replay.addEventListener("click", () => this.replayHistoryLevel(run.levelId));
        item.append(title, score, details, replay);
        return item;
      }) : [(() => {
        const item = this.document.createElement("p");
        item.textContent = "Noch keine L\xE4ufe gespeichert.";
        return item;
      })()]);
      const unlocked = new Set((_f = progress.achievements) != null ? _f : []);
      this.achievementList.replaceChildren(...ACHIEVEMENTS.map((achievement) => {
        const item = this.document.createElement("article");
        const isUnlocked = unlocked.has(achievement.id);
        item.className = `achievement${isUnlocked ? " unlocked" : ""}`;
        item.setAttribute("aria-label", `${achievement.name}: ${isUnlocked ? "freigeschaltet" : "gesperrt"}`);
        const progressText = isUnlocked ? "Abgeschlossen" : achievementProgressText(achievement.id, progress);
        item.innerHTML = `<span aria-hidden="true">${isUnlocked ? "\u{1F3C6}" : "\u{1F512}"}</span><div><strong>${achievement.name}</strong><small>${achievement.description}</small><small class="achievement-progress">${progressText}</small></div>`;
        return item;
      }));
    }
    applyMotionPreference(reduced) {
      this.document.body.classList.toggle("reduce-motion", reduced);
    }
    applyHighContrastPreference(enabled) {
      this.document.body.classList.toggle("high-contrast", enabled);
    }
    applyLargeHudPreference(enabled) {
      this.document.body.classList.toggle("large-hud", enabled);
    }
    applyFocusMode(enabled) {
      this.document.body.classList.toggle("focus-mode", enabled);
    }
    setFocusMode(enabled) {
      const progress = this.progressStore.setFocusMode(enabled);
      this.focusModeToggle.checked = progress.preferences.focusMode;
      this.applyFocusMode(progress.preferences.focusMode);
    }
    toggleFocusMode() {
      this.setFocusMode(!this.document.body.classList.contains("focus-mode"));
    }
    replayHistoryLevel(levelId) {
      const replayLevelId = resolveReplayLevel(LEVELS, this.progressStore.load(), levelId);
      if (!replayLevelId) return;
      this.activeDailyDate = null;
      this.selectedLevelId = replayLevelId;
      this.progressStore.selectLevel(replayLevelId);
      this.levelSelect.value = replayLevelId;
      this.updateLevelDescription();
      this.renderMissions();
      this.start();
    }
    clearRecentRuns() {
      if (!this.window.confirm("Nur die Liste der letzten L\xE4ufe leeren? Deine Rekorde bleiben erhalten.")) return;
      this.progressStore.clearRecentRuns();
      this.renderProgress();
      this.progressResetStatus.textContent = "Laufhistorie wurde geleert; Rekorde und Fortschritt bleiben erhalten.";
    }
    resetProgress() {
      if (!this.window.confirm("Wirklich alle Rekorde, Sterne und Freischaltungen l\xF6schen?")) return;
      this.progressStore.clear();
      this.selectedLevelId = LEVELS[0].id;
      this.renderLevelOptions();
      this.renderProgress();
      this.renderMissions();
      this.progressResetStatus.textContent = "Fortschritt wurde zur\xFCckgesetzt.";
      this.levelSelect.focus();
    }
    async exportProgress() {
      try {
        const backup = serializeProgressBackup(this.progressStore.load());
        const copied = await copyText(backup, this.window.navigator, this.document);
        this.progressResetStatus.textContent = copied ? "Spielstand wurde in die Zwischenablage kopiert." : "Spielstand konnte nicht kopiert werden.";
      } catch (e) {
        this.progressResetStatus.textContent = "Spielstand konnte nicht kopiert werden.";
      }
    }
    importProgress() {
      const text = this.window.prompt("F\xFCge hier deine Dung-Dash-Spielstandsicherung ein:");
      if (text === null) return;
      try {
        const imported = parseProgressBackup(text);
        if (!this.window.confirm("Aktuellen Spielstand durch diese Sicherung ersetzen?")) return;
        const progress = this.progressStore.replace(imported);
        this.selectedLevelId = progress.selectedLevelId;
        this.renderLevelOptions();
        this.renderProgress();
        this.renderMissions();
        this.progressResetStatus.textContent = "Spielstand wurde erfolgreich wiederhergestellt.";
      } catch (error) {
        this.progressResetStatus.textContent = error.message;
      }
    }
    async start() {
      if (this.state !== GameState.READY && this.state !== GameState.ERROR) return;
      if (this.startButton.disabled) return;
      const levelId = this.selectedLevelId;
      const dailyDate = this.activeDailyDate;
      this.startButton.disabled = true;
      try {
        await this.assets.ready;
        this.selectedLevelId = levelId;
        this.activeDailyDate = dailyDate;
        this.progressStore.selectLevel(levelId);
        this.startScreen.style.display = "none";
        this.score.style.display = "block";
        this.reset();
      } catch (error) {
        this.state = GameState.ERROR;
        this.startButton.disabled = false;
        this.showMessage("Fehler", error.message, false);
      }
    }
    reset() {
      var _a, _b;
      if (this.animationFrameId !== null) this.window.cancelAnimationFrame(this.animationFrameId);
      if (this.messageTimeout !== null) this.window.clearTimeout(this.messageTimeout);
      this.level = createLevel(this.selectedLevelId);
      this.activeLevelRecord = (_b = (_a = this.progressStore.load().levelRecords) == null ? void 0 : _a[this.selectedLevelId]) != null ? _b : null;
      this.document.body.classList.add("game-running");
      this.input.reset();
      this.cameraX = 0;
      this.cameraY = Math.max(0, this.level.height - this.viewport.viewportHeight);
      this.fliesCollected = 0;
      this.stats = new RunStats();
      this.lastSafePosition = { ...this.level.player.position };
      this.fliesCollectedElement.textContent = "0";
      this.totalFliesElement.textContent = String(this.level.flies.length);
      this.updateHud();
      this.checkpointScreen.style.display = "none";
      this.checkpointScreen.classList.remove("toast");
      this.checkpointScreen.classList.remove("results");
      this.resultBreakdown.hidden = true;
      this.resultComparison.hidden = true;
      this.resultPerformance.hidden = true;
      this.resultSplits.hidden = true;
      this.resultMissions.hidden = true;
      this.resultTips.hidden = true;
      this.copyResultButton.hidden = true;
      this.copyResultButton.textContent = "Ergebnis kopieren";
      this.lastRunSummary = "";
      this.restartButton.style.display = "none";
      this.nextLevelButton.style.display = "none";
      this.levelMenuButton.style.display = "none";
      this.pauseButton.hidden = false;
      this.resetRunButton.hidden = false;
      this.checkpointRetryButton.hidden = false;
      this.pauseButton.textContent = "Pause";
      this.pauseButton.setAttribute("aria-pressed", "false");
      this.previousFrameTime = null;
      this.state = GameState.PLAYING;
      this.updateFullscreenButton();
      this.animationFrameId = this.window.requestAnimationFrame((time) => this.animate(time));
    }
    resize() {
      var _a, _b, _c, _d;
      this.viewport = calculateViewport(
        this.window.innerWidth,
        this.window.innerHeight,
        this.window.devicePixelRatio
      );
      this.canvas.width = Math.round(this.window.innerWidth * this.viewport.devicePixelRatio);
      this.canvas.height = Math.round(this.window.innerHeight * this.viewport.devicePixelRatio);
      this.canvas.style.width = `${this.window.innerWidth}px`;
      this.canvas.style.height = `${this.window.innerHeight}px`;
      const levelWidth = (_b = (_a = this.level) == null ? void 0 : _a.width) != null ? _b : LEVELS[0].width;
      const levelHeight = (_d = (_c = this.level) == null ? void 0 : _c.height) != null ? _d : 800;
      this.cameraX = Math.min(this.cameraX, Math.max(0, levelWidth - this.viewport.viewportWidth));
      this.cameraY = Math.min(this.cameraY, Math.max(0, levelHeight - this.viewport.viewportHeight));
    }
    update(deltaTime) {
      var _a;
      const { player, platforms, blockades, flies, checkpoints, hazards } = this.level;
      this.stats.update(deltaTime, this.input.left || this.input.right || this.input.hasBufferedJump);
      platforms.forEach((platform) => platform.update(deltaTime));
      player.followSupportPlatform(deltaTime);
      player.update(deltaTime, this.input, this.state === GameState.PLAYING);
      resolvePlatformCollisions(player, platforms);
      resolveBlockadeCollisions(player, blockades);
      hazards.forEach((hazard) => hazard.update(deltaTime));
      for (const hazard of hazards) {
        if (!hazard.touches(player)) continue;
        const effect = hazard.applyTo(player);
        if (effect === "respawn") {
          respawnAtCheckpoint(player, this.lastSafePosition, this.stats, this.input);
          this.showMessage("Autsch!", "Zur\xFCck zum letzten Checkpoint.");
          this.updateHud();
          return;
        }
      }
      flies.forEach((fly) => {
        if (fly.collectIfTouching(player)) {
          this.fliesCollected += 1;
          this.stats.collectFly(fly.type);
          this.fliesCollectedElement.textContent = String(this.fliesCollected);
        }
      });
      const checkpoint = findReachedCheckpoint(player, checkpoints);
      if (checkpoint) {
        checkpoint.claimed = true;
        const split = this.stats.recordCheckpoint(checkpoint.order);
        if (checkpoint === checkpoints.at(-1)) this.finish();
        else {
          const [comparedSplit] = compareCheckpointSplits([split], (_a = this.activeLevelRecord) == null ? void 0 : _a.bestSplits);
          const comparison = ` \xB7 ${comparedSplit.comparison}`;
          this.lastSafePosition = {
            x: Math.max(0, player.position.x - 60),
            y: player.position.y
          };
          this.showMessage(
            `Checkpoint ${checkpoint.order}/${checkpoints.length}`,
            `Zwischenzeit ${formatTime(split.elapsedSeconds)} \xB7 Abschnitt ${formatTime(split.sectionSeconds)}${comparison}`
          );
        }
      }
      const targetX = player.position.x - this.viewport.viewportWidth * 0.4;
      this.cameraX = Math.max(0, Math.min(targetX, this.level.width - this.viewport.viewportWidth));
      const targetY = player.position.y - this.viewport.viewportHeight * 0.55;
      this.cameraY = Math.max(0, Math.min(targetY, this.level.height - this.viewport.viewportHeight));
      this.updateHud();
    }
    updateHud() {
      var _a, _b, _c, _d, _e, _f, _g;
      const collection = calculateCollectionProgress(this.fliesCollected, (_b = (_a = this.level) == null ? void 0 : _a.flies.length) != null ? _b : 0);
      this.collectionProgress.setAttribute("aria-valuenow", String(collection.percent));
      this.collectionProgress.classList.toggle("complete", collection.complete);
      this.collectionProgressFill.style.width = `${collection.percent}%`;
      this.timerElement.textContent = formatTime(this.stats.elapsedSeconds);
      const projectedScore = calculateProjectedScore(
        this.stats,
        (_d = (_c = this.level) == null ? void 0 : _c.flies.length) != null ? _d : 0
      );
      this.runScoreElement.textContent = String(projectedScore);
      const scorePace = compareProjectedScore(projectedScore, (_e = this.activeLevelRecord) == null ? void 0 : _e.bestScore);
      this.scorePaceElement.textContent = scorePace.text;
      this.scorePaceElement.className = `score-pace${scorePace.ahead ? " ahead" : ""}`;
      this.runFallsElement.textContent = String(this.stats.falls);
      const projectedMedal = projectCurrentMedal(this.stats, (_g = (_f = this.level) == null ? void 0 : _f.flies.length) != null ? _g : 0);
      this.medalProjectionElement.textContent = `Medaille bei Abschluss: ${projectedMedal}`;
      this.medalProjectionElement.className = `medal-projection ${projectedMedal.toLowerCase()}`;
      this.comboElement.textContent = this.stats.combo > 1 ? `Combo \xD7${this.stats.combo}` : "";
      const comboProgress = calculateComboProgress(this.stats.comboRemaining);
      this.comboProgress.hidden = !comboProgress.active;
      this.comboProgressFill.style.width = `${comboProgress.percent}%`;
      if (this.level) {
        const checkpointProgress = calculateCheckpointProgress(this.level.checkpoints);
        this.checkpointProgressElement.textContent = `Toiletten: ${checkpointProgress.reached}/${checkpointProgress.total}`;
        const routePercent = calculateRouteProgress(this.level);
        this.routeProgress.setAttribute("aria-valuenow", String(routePercent));
        this.routeProgressLabel.textContent = `Strecke: ${routePercent}%`;
        this.routeProgressFill.style.width = `${routePercent}%`;
        const missionMarkup = this.level.missions.map((mission) => {
          const state = getMissionProgressState(mission, this.stats, projectedScore);
          return `<span class="${state}">${formatMissionProgress(mission, this.stats, projectedScore)}</span>`;
        }).join("");
        if (this.currentMissionsElement.innerHTML !== missionMarkup) {
          this.currentMissionsElement.innerHTML = missionMarkup;
        }
      }
    }
    finish() {
      var _a, _b, _c, _d;
      this.state = GameState.FINISHED;
      this.input.reset();
      const result = this.stats.finish(this.level.flies.length);
      const missionResults = evaluateMissions(this.level.missions, result);
      const missionsCompletedThisRun = completedMissionIds(this.level.missions, result);
      const levelIndex = LEVELS.findIndex((level) => level.id === this.level.id);
      const nextLevelId = (_b = (_a = LEVELS[levelIndex + 1]) == null ? void 0 : _a.id) != null ? _b : null;
      const previousProgress = this.progressStore.load();
      const previousRecord = (_c = previousProgress.levelRecords) == null ? void 0 : _c[this.level.id];
      const completedBefore = new Set((_d = previousRecord == null ? void 0 : previousRecord.missions) != null ? _d : []);
      const newMissions = missionResults.filter(({ id, completed }) => completed && !completedBefore.has(id));
      const progress = this.progressStore.record(
        result,
        this.level.id,
        nextLevelId,
        missionsCompletedThisRun,
        this.activeDailyDate
      );
      this.runScoreElement.textContent = String(result.score);
      this.showMessage(
        `${result.medal}-Medaille!`,
        `Zeit: ${formatTime(result.elapsedSeconds)} \xB7 Fliegen: ${result.fliesCollected}/${result.totalFlies} \xB7 Treffer: ${result.falls} \xB7 Rekord: ${progress.bestScore}` + (progress.recordFlags.levelScore ? " \xB7 Neuer Level-Highscore!" : "") + (progress.recordFlags.levelTime ? " \xB7 Neue Level-Bestzeit!" : "") + (progress.recordFlags.dailyScore ? " \xB7 Neuer Tageslevel-Highscore!" : "") + (progress.recordFlags.dailyTime ? " \xB7 Neue Tageslevel-Bestzeit!" : "") + dailyCompletionText(this.activeDailyDate, previousProgress.lastDailyDate) + (progress.newAchievements.length ? ` \xB7 Neu: ${progress.newAchievements.map(({ name }) => name).join(", ")}` : ""),
        false
      );
      this.renderRunResult(result, missionResults, newMissions, previousRecord);
      this.nextLevelId = nextLevelId;
      this.restartButton.style.display = "inline-block";
      this.nextLevelButton.style.display = nextLevelId ? "inline-block" : "none";
      this.levelMenuButton.style.display = "inline-block";
      this.pauseButton.hidden = true;
      this.resetRunButton.hidden = true;
      this.checkpointRetryButton.hidden = true;
      this.updateFullscreenButton();
      this.restartButton.focus();
      this.renderLevelOptions();
      this.renderProgress();
      this.renderMissions();
      this.updateFullscreenButton();
    }
    async toggleFullscreen() {
      if (!supportsFullscreen(this.document)) return;
      try {
        if (this.document.fullscreenElement) await this.document.exitFullscreen();
        else await this.document.documentElement.requestFullscreen();
      } catch (e) {
      } finally {
        this.updateFullscreenButton();
      }
    }
    updateFullscreenButton() {
      const supported = supportsFullscreen(this.document);
      const active = Boolean(this.document.fullscreenElement);
      this.fullscreenButton.hidden = !supported || this.state === GameState.READY;
      this.fullscreenButton.textContent = fullscreenButtonLabel(active);
      this.fullscreenButton.setAttribute("aria-pressed", String(active));
    }
    async copyRunResult() {
      if (!this.lastRunSummary) return;
      try {
        const copied = await copyText(this.lastRunSummary, this.window.navigator, this.document);
        this.copyResultButton.textContent = copied ? "Kopiert!" : "Kopieren nicht m\xF6glich";
      } catch (e) {
        this.copyResultButton.textContent = "Kopieren nicht m\xF6glich";
      }
    }
    renderRunResult(result, missionResults, newMissions, previousRecord) {
      this.lastRunSummary = createRunSummary(this.level.name, result, missionResults);
      this.copyResultButton.hidden = false;
      this.copyResultButton.textContent = "Ergebnis kopieren";
      const rows = [
        ["Fliegen & Combo", result.breakdown.flyScore],
        ["Zeitbonus", result.breakdown.timeBonus],
        ["Alle Fliegen", result.breakdown.collectionBonus],
        ["Levelabschluss", result.breakdown.completionBonus],
        ["Trefferabzug", -result.breakdown.fallPenalty]
      ];
      this.checkpointScreen.classList.add("results");
      this.resultBreakdown.hidden = false;
      this.resultBreakdown.innerHTML = rows.map(
        ([label, value]) => `<p><span>${label}</span><strong>${value > 0 ? "+" : ""}${value}</strong></p>`
      ).join("") + `<p class="result-total"><span>Gesamt</span><strong>${result.score}</strong></p>`;
      const comparison = compareRunWithRecord(result, previousRecord);
      this.resultComparison.hidden = !comparison;
      this.resultComparison.innerHTML = comparison ? "<strong>Vergleich zum bisherigen Rekord</strong>" + (comparison.score ? `<p class="${comparison.score.improved ? "improved" : "behind"}">Score: ${comparison.score.text}</p>` : "") + (comparison.time ? `<p class="${comparison.time.improved ? "improved" : "behind"}">Zeit: ${comparison.time.text}</p>` : "") : "";
      const analysis = analyzeRun(result);
      this.resultPerformance.hidden = false;
      this.resultPerformance.innerHTML = [
        ["Sammelquote", `${analysis.collectionPercent}%`],
        ...result.playedSeconds > result.elapsedSeconds ? [["Spielzeit ohne Zeitbonus", formatTime(result.playedSeconds)]] : [],
        ["Beste Combo", `\xD7${analysis.bestCombo}`],
        ...buildSpecialFlySummary(result.specialFlies),
        ["Lauf", analysis.perfect ? "Perfekt \u{1F3C6}" : analysis.flawless ? "Fehlerfrei \u2713" : `${result.falls} Treffer`]
      ].map(([label, value]) => `<p class="${analysis.flawless && label === "Lauf" ? "flawless" : ""}"><span>${label}</span><strong>${value}</strong></p>`).join("");
      const comparedSplits = compareCheckpointSplits(result.checkpointSplits, previousRecord == null ? void 0 : previousRecord.bestSplits);
      this.resultSplits.hidden = comparedSplits.length === 0;
      this.resultSplits.innerHTML = comparedSplits.length ? `<strong>Checkpoint-Zeiten</strong>${comparedSplits.map(
        (split) => `<p class="${split.improved ? "improved" : ""}"><span>Checkpoint ${split.order}</span><strong>${formatTime(split.elapsedSeconds)}</strong><small>Abschnitt ${formatTime(split.sectionSeconds)} \xB7 ${split.comparison}</small></p>`
      ).join("")}` : "";
      this.resultMissions.hidden = false;
      this.resultMissions.innerHTML = `<strong>Missionen dieses Laufs</strong>${missionResults.map(
        (mission) => `<p class="${mission.completed ? "completed" : ""}">${mission.completed ? "\u2605" : "\u2606"} ${mission.label}${newMissions.some(({ id }) => id === mission.id) ? " \xB7 Neu!" : ""}</p>`
      ).join("")}`;
      this.resultTips.hidden = false;
      this.resultTips.innerHTML = `<strong>Tipp f\xFCr den n\xE4chsten Lauf</strong>${buildRunImprovementTips(result).map((tip) => `<p>\u2192 ${tip}</p>`).join("")}`;
    }
    startNextLevel() {
      if (!this.nextLevelId) return;
      this.activeDailyDate = null;
      this.selectedLevelId = this.nextLevelId;
      this.progressStore.selectLevel(this.selectedLevelId);
      this.reset();
    }
    restartCurrentLevel() {
      if (this.state !== GameState.PLAYING && this.state !== GameState.PAUSED) return;
      this.reset();
    }
    retryCheckpoint() {
      if (this.state !== GameState.PLAYING && this.state !== GameState.PAUSED) return;
      respawnAtCheckpoint(this.level.player, this.lastSafePosition, this.stats, this.input);
      this.updateHud();
      if (this.state === GameState.PLAYING) {
        this.showMessage("Checkpoint-Neustart", "Zur letzten sicheren Position zur\xFCckgesetzt \xB7 +1 Treffer");
      }
    }
    returnToLevelSelect() {
      if (this.animationFrameId !== null) {
        this.window.cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = null;
      }
      if (this.messageTimeout !== null) {
        this.window.clearTimeout(this.messageTimeout);
        this.messageTimeout = null;
      }
      this.state = GameState.READY;
      this.input.reset();
      this.document.body.classList.remove("game-running");
      this.checkpointScreen.style.display = "none";
      this.checkpointScreen.classList.remove("results");
      this.resultBreakdown.hidden = true;
      this.resultComparison.hidden = true;
      this.resultPerformance.hidden = true;
      this.resultSplits.hidden = true;
      this.resultMissions.hidden = true;
      this.resultTips.hidden = true;
      this.copyResultButton.hidden = true;
      this.lastRunSummary = "";
      this.score.style.display = "none";
      this.pauseButton.hidden = true;
      this.resetRunButton.hidden = true;
      this.checkpointRetryButton.hidden = true;
      this.updateFullscreenButton();
      this.restartButton.style.display = "none";
      this.nextLevelButton.style.display = "none";
      this.levelMenuButton.style.display = "none";
      this.startButton.disabled = false;
      this.startScreen.style.display = "block";
      this.renderLevelOptions();
      this.renderProgress();
      this.renderMissions();
      this.levelSelect.focus();
    }
    togglePause() {
      if (this.state === GameState.PLAYING) {
        this.state = GameState.PAUSED;
        this.input.reset();
        this.pauseButton.textContent = "Fortsetzen";
        this.pauseButton.setAttribute("aria-pressed", "true");
        this.restartButton.style.display = "inline-block";
        this.levelMenuButton.style.display = "inline-block";
        this.showMessage(
          "Pause",
          `${buildPauseSummary(this.level, this.stats)} \xB7 ${buildPauseHelp({
            hasCheckpoint: this.level.checkpoints.some(({ claimed }) => claimed)
          })}`,
          false
        );
      } else if (this.state === GameState.PAUSED) {
        this.state = GameState.PLAYING;
        this.previousFrameTime = null;
        this.pauseButton.textContent = "Pause";
        this.pauseButton.setAttribute("aria-pressed", "false");
        this.restartButton.style.display = "none";
        this.levelMenuButton.style.display = "none";
        this.checkpointScreen.style.display = "none";
        this.pauseButton.focus();
      }
    }
    showMessage(title, message, autoHide = true) {
      if (this.messageTimeout !== null) this.window.clearTimeout(this.messageTimeout);
      this.messageTimeout = null;
      this.checkpointTitle.textContent = title;
      this.checkpointMessage.textContent = message;
      this.checkpointScreen.classList.toggle("toast", autoHide);
      this.checkpointScreen.style.display = "block";
      if (autoHide) {
        this.messageTimeout = this.window.setTimeout(() => {
          this.checkpointScreen.style.display = "none";
          this.checkpointScreen.classList.remove("toast");
          this.messageTimeout = null;
        }, 2e3);
      }
    }
    drawGround() {
      const tileWidth = 200;
      const firstTileX = Math.floor(this.cameraX / tileWidth) * tileWidth;
      const lastVisibleX = this.cameraX + this.viewport.viewportWidth;
      for (let x = firstTileX; x < lastVisibleX + tileWidth; x += tileWidth) {
        const atlas = this.assets.sprites[this.level.theme.atlas];
        this.ctx.drawImage(
          atlas,
          ...this.level.theme.platformCrop,
          x - this.cameraX,
          this.level.height - GROUND_HEIGHT,
          tileWidth,
          GROUND_HEIGHT
        );
      }
    }
    drawBackground() {
      const background = this.assets.sprites[this.level.theme.background];
      const maxCameraX = Math.max(1, this.level.width - this.viewport.viewportWidth);
      const maxCameraY = Math.max(1, this.level.height - this.viewport.viewportHeight);
      const cover = calculateCoverRect(
        background.width,
        background.height,
        this.viewport.viewportWidth,
        this.viewport.viewportHeight,
        this.cameraX / maxCameraX,
        this.cameraY / maxCameraY
      );
      this.ctx.drawImage(background, cover.x, cover.y, cover.width, cover.height);
      this.ctx.fillStyle = "rgba(20, 20, 24, 0.16)";
      this.ctx.fillRect(0, 0, this.viewport.viewportWidth, this.viewport.viewportHeight);
    }
    draw() {
      const { devicePixelRatio, renderScale } = this.viewport;
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.setTransform(devicePixelRatio * renderScale, 0, 0, devicePixelRatio * renderScale, 0, 0);
      this.drawBackground();
      this.ctx.translate(0, -this.cameraY);
      this.drawGround();
      this.level.platforms.forEach(
        (item) => item.draw(this.ctx, this.cameraX, this.assets.sprites, this.level.theme)
      );
      this.level.blockades.forEach(
        (item) => item.draw(this.ctx, this.cameraX, this.assets.sprites, this.level.theme)
      );
      this.level.checkpoints.forEach(
        (item) => item.draw(this.ctx, this.cameraX, this.assets.sprites, this.level.theme)
      );
      this.level.flies.forEach((item) => item.draw(this.ctx, this.cameraX, this.assets.sprites));
      this.level.hazards.forEach((item) => item.draw(this.ctx, this.cameraX, this.assets.sprites));
      this.level.player.draw(this.ctx, this.cameraX, this.assets.sprites);
    }
    animate(timestamp) {
      if (this.previousFrameTime === null) this.previousFrameTime = timestamp;
      const deltaTime = Math.min((timestamp - this.previousFrameTime) / 1e3, MAX_FRAME_TIME);
      this.previousFrameTime = timestamp;
      if (this.state === GameState.PLAYING) this.update(deltaTime);
      this.draw();
      this.animationFrameId = this.window.requestAnimationFrame((time) => this.animate(time));
    }
  };

  // main.js
  var game = new Game(document, window);
  game.initialize();
})();
