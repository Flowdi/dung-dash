import { JUMP_BUFFER_TIME } from "./config.js";

export class InputController {
  constructor() {
    this.left = false;
    this.right = false;
    this.jumpBufferRemaining = 0;
    this.heldMovement = new Set();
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
    onPause = () => {}, onRestart = () => {}, onFullscreen = () => {}, onCheckpoint = () => {}, onFocus = () => {},
    shouldHandleKeyboard = () => true,
  } = {}) {
    windowObject.addEventListener("keydown", (event) => {
      if (!shouldHandleKeyboard() || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.target?.isContentEditable || event.target?.closest?.("input, select, textarea")) return;
      if (event.key === " " && event.target?.closest?.("button, a, summary")) return;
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
      const pointers = new Set();
      button.setAttribute("aria-pressed", "false");
      this.touchResetters.push(() => {
        pointers.clear();
        button.setAttribute("aria-pressed", "false");
      });
      const press = (event) => {
        event.preventDefault();
        if (pointers.has(event.pointerId)) return;
        pointers.add(event.pointerId);
        button.setPointerCapture?.(event.pointerId);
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
        if (!button.hasPointerCapture?.(event.pointerId)) release(event);
      });
    });
  }
}
