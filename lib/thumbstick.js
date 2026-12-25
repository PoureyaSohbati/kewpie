// The hub and Grid studio share this self-contained touch control. It can
// also run in a standalone page or an opaque-origin frame, without a host.
if (!customElements.get("rift-stick")) customElements.define("rift-stick", class extends HTMLElement {
  right = 0;
  forward = 0;
  pointer = null;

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
    this.addEventListener("pointerdown", e => {
      if (this.pointer !== null || e.button !== 0) return;
      e.preventDefault();
      this.setPointerCapture(e.pointerId);
      this.pointer = e.pointerId;
      this.toggleAttribute("active", true);
      const rect = this.getBoundingClientRect();
      this.x = rect.left + rect.width / 2;
      this.y = rect.top + rect.height / 2;
      this.radius = rect.width * .30;
      // A centred hold preserves one-finger forward walking. Sliding
      // cancels the delay. Moving back to the centre then means stop.
      if (!this.hasAttribute("look")) this.hold = setTimeout(() => this.move(0, 1), 160);
      this.slide(e);
    });
    this.addEventListener("pointermove", e => this.slide(e));
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
      this.addEventListener(event, e => { if (e.pointerId === this.pointer) this.reset(); });
    }
    const button = root.querySelector("button");
    const keys = { ArrowUp:[0,1], ArrowDown:[0,-1], ArrowLeft:[-1,0], ArrowRight:[1,0] };
    button.addEventListener("keydown", e => {
      const axes = Object.hasOwn(keys,e.key) ? keys[e.key] :
        !this.hasAttribute("look") && [" ", "Enter"].includes(e.key) && [0,1];
      if (!axes || (this.pointer !== null && this.pointer !== -1)) return;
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

  slide(e) {
    if (e.pointerId !== this.pointer) return;
    const x = e.clientX - this.x, y = this.y - e.clientY;
    const length = Math.hypot(x, y);
    if (length < 7) {
      if (!this.hold) this.move(0, 0);
      return;
    }
    clearTimeout(this.hold);
    this.hold = 0;
    const scale = Math.min(1, (length - 7) / (this.radius - 7)) / length;
    this.move(x * scale, y * scale);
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
