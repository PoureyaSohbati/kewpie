// The hub and Grid studio share this self-contained touch control. It can
// also run in a standalone page or an opaque-origin frame, without a host.
if (!customElements.get("rift-stick")) customElements.define("rift-stick", class extends HTMLElement {
  right = 0;
  forward = 0;
  pointer = null;
  run = false;   // a phone controller's Run button (drive below)
  edge = 0;      // seconds a look stick has been pushed all the way (turn below)

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host {
          display:block; width:var(--stick-size,96px); height:var(--stick-size,96px);
          touch-action:none; user-select:none; -webkit-user-select:none;
          -webkit-touch-callout:none; -webkit-tap-highlight-color:transparent;
        }
        button {
          display:grid; place-items:center; width:100%; height:100%; padding:0;
          border-radius:50%; border:1px solid #fffbe5b5; touch-action:none;
          background:radial-gradient(circle,#1029259e 0 43%,#153833df 44% 46%,#18373196 48% 100%);
          box-shadow:inset 0 0 0 3px #1437356b,0 2px 9px #18373130;
          cursor:grab; color:#fffae9;
        }
        button:focus-visible { outline:3px solid #f6ca74; outline-offset:2px; }
        svg, i { grid-area:1/1; pointer-events:none; }
        svg { width:100%; height:100%; fill:none; stroke:currentColor; stroke-width:2.5;
          stroke-linecap:round; stroke-linejoin:round; }
        i {
          width:48%; aspect-ratio:1; display:grid; place-items:center; border-radius:50%;
          background:linear-gradient(#fffef7,#f4e6ca); box-shadow:0 2px 5px #091b1580,inset 0 0 0 2px #fffbeb;
          transition:transform .14s ease-out;
        }
        i svg { width:54%; height:54%; color:#254d45; stroke-width:1.9; }
        :host([look]) .move, :host(:not([look])) .eye { display:none; }
        :host([active]) i { transition:none; background:#fff8e2; }
        :host([active]) button { cursor:grabbing; background-color:#0f453fbf; }
        @media(prefers-reduced-motion:reduce) { i { transition:none; } }
      </style>
      <button type="button" aria-label="Move. Slide in any direction or hold the centre to walk forward.">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path d="M44 16l6-6 6 6 M44 84l6 6 6-6 M16 44l-6 6 6 6 M84 44l6 6-6 6"/>
        </svg>
        <i>
          <svg class="move" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2 21 21 12 16 3 21Z" fill="currentColor"/>
          </svg>
          <svg class="eye" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 12 Q12 -2 22 12 Q12 26 2 12Z"/><circle cx="12" cy="12" r="3.5"/>
          </svg>
        </i>
      </button>`;
    this.knob = root.querySelector("i");
    this.addEventListener("contextmenu", e => e.preventDefault());
    this.addEventListener("pointerdown", e => this.grab(e));
    this.addEventListener("pointermove", e => this.slide(e));
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
      this.addEventListener(event, e => { if (e.pointerId === this.pointer) this.reset(); });
    }
    const button = root.querySelector("button");
    const keys = { ArrowUp:[0,1], ArrowDown:[0,-1], ArrowLeft:[-1,0], ArrowRight:[1,0] };
    button.addEventListener("keydown", e => {
      const axes = Object.hasOwn(keys,e.key) ? keys[e.key] :
        !this.hasAttribute("look") && [" ", "Enter"].includes(e.key) && [0,1];
      if (!axes || ![null, -1, "remote"].includes(this.pointer)) return;
      e.preventDefault();
      e.stopPropagation();
      this.pointer = -1;
      this.key = e.key;
      this.toggleAttribute("active", true);
      this.move(...axes);
    });
    for (const event of ["keyup", "blur"]) {
      button.addEventListener(event, e => {
        if (this.pointer === -1 && (event === "blur" || e.key === this.key)) this.reset();
      });
    }
  }

  connectedCallback() {
    if (this.hasAttribute("look")) this.shadowRoot.querySelector("button")
      .setAttribute("aria-label", "Look around. Slide to turn or tilt the camera.");
  }

  // Take a finger that has just touched down. A page may also hand over one
  // that landed beside the stick, after moving the stick under it.
  grab(e) {
    if ((this.pointer !== null && this.pointer !== "remote") || e.button !== 0) return;
    e.preventDefault();
    this.setPointerCapture(e.pointerId);
    this.pointer = e.pointerId;
    this.toggleAttribute("active", true);
    const rect = this.getBoundingClientRect();
    this.x = rect.left + rect.width / 2;
    this.y = rect.top + rect.height / 2;
    // Looking takes less thumb travel than walking, and starts sooner.
    this.radius = this.hasAttribute("look") ? Math.min(36, rect.width * .30) : rect.width * .30;
    this.dead = this.hasAttribute("look") ? 3 : 7;
    // A centred hold preserves one-finger forward walking. Sliding
    // cancels the delay. Moving back to the centre then means stop.
    // "steady" leaves this out, for a stick held without looking at it.
    if (!this.hasAttribute("look") && !this.hasAttribute("steady")) this.hold = setTimeout(() => this.move(0, 1), 160);
    this.slide(e);
  }

  // Values from a phone controller, in place of a finger here. A real finger
  // or a held key wins. Zero lets go, so reset() works the same for both.
  drive(right, forward) {
    if (this.pointer !== null && this.pointer !== "remote") return;
    if (!right && !forward) return this.reset();
    this.pointer = "remote";
    this.toggleAttribute("active", true);
    if (right !== this.right || forward !== this.forward) this.move(right, forward);
  }

  slide(e) {
    if (e.pointerId !== this.pointer) return;
    let x = e.clientX - this.x, y = this.y - e.clientY, length = Math.hypot(x, y);
    // A look stick's centre comes along with a thumb that goes too far, so turning back starts at once.
    if (length > this.radius && this.hasAttribute("look")) {
      const back = this.radius / length;
      this.x = e.clientX - x * back; this.y = e.clientY + y * back;
      x *= back; y *= back; length = this.radius;
    }
    if (length < this.dead) {
      if (!this.hold) this.move(0, 0);
      return;
    }
    clearTimeout(this.hold);
    this.hold = 0;
    const scale = Math.min(1, (length - this.dead) / (this.radius - this.dead)) / length;
    this.move(x * scale, y * scale);
  }

  // How far to look this frame, in radians: [to the right, up]. The same for a finger here and a phone's stick,
  // in the hub and in every room that asks. Small pushes stay fine, a full one turns quickly, and holding it at
  // the edge turns faster still.
  turn(seconds) {
    const push = Math.min(1, Math.hypot(this.right, this.forward));
    this.edge = push > .92 ? this.edge + seconds : 0;
    if (!push) return [0, 0];
    const more = Math.min(1, Math.max(0, this.edge - .2) / .4), gain = Math.sqrt(push) * seconds;
    return [this.right * gain * (3.2 + 1.4 * more), this.forward * gain * 2];
  }

  move(right, forward) {
    this.right = right;
    this.forward = forward;
    this.knob.style.transform = `translate(${right * 62.5}%,${-forward * 62.5}%)`;
    this.dispatchEvent(new Event("input"));
  }

  reset() {
    if (this.pointer === null) return;
    clearTimeout(this.hold);
    this.hold = 0;
    this.pointer = null;
    this.removeAttribute("active");
    this.move(0, 0);
  }

  disconnectedCallback() { this.reset(); }
});
