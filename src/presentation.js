// Adapted from the owner's Dreamspace DisplayPass. The WebGL canvas
// is always the input target. A presentation copy only exists on HDR.
export class Presentation {
  constructor(renderer) {
    this.gl=renderer.getContext()
    this.range = matchMedia("(dynamic-range: high)");
    this.refresh = () => {
      this.disable();
      if (this.range.matches && navigator.gpu && this.gl.drawingBufferStorage &&
          this.gl.getExtension("EXT_color_buffer_float")) {
        this.enable(this.generation).catch(() => {});
      }
    };
    this.lost = () => this.disable();
    this.generation = 0;
    this.range.addEventListener("change", this.refresh);
    this.gl.canvas.addEventListener("webglcontextlost", this.lost);
    this.gl.canvas.addEventListener("webglcontextrestored", this.refresh);
    this.refresh();
  }

  async enable(generation) {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter || generation !== this.generation) return;
    const device = await adapter.requestDevice();
    const canvas = document.createElement("canvas");
    const surface = canvas.getContext("webgpu");
    try {
      if (!surface?.getConfiguration || generation !== this.generation) return;
      canvas.id = "hdr";
      canvas.setAttribute("aria-hidden", "true");
      surface.configure({
        device, format: "rgba16float", colorSpace: "srgb", toneMapping: { mode: "extended" },
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      if (surface.getConfiguration()?.toneMapping?.mode !== "extended") return;
      this.surface = surface;
      this.device = device;
      const fallback = () => { if (this.device === device) this.disable(); };
      device.lost.then(fallback);
      device.addEventListener("uncapturederror", fallback);
    } finally {
      if (this.device !== device) device.destroy();
    }
  }

  disable() {
    this.generation++;
    if (!this.surface) return;
    this.surface.canvas.remove();
    this.surface.unconfigure();
    this.device.destroy();
    this.surface = this.device = null;
    const gl = this.gl;
    if (!gl.isContextLost() && gl.drawingBufferFormat === gl.RGBA16F) {
      gl.drawingBufferStorage(gl.RGBA8, gl.canvas.width, gl.canvas.height);
    }
  }

  show(render){
    const gl=this.gl,source=gl.canvas,target=this.surface?.canvas
    if(!target)return render(false)
    try{
      if(target.width!==source.width||target.height!==source.height){
        target.width=source.width;target.height=source.height
      }
      if(gl.drawingBufferFormat!==gl.RGBA16F){
        gl.drawingBufferStorage(gl.RGBA16F,source.width,source.height)
        if(gl.drawingBufferFormat!==gl.RGBA16F)this.disable()
      }
    }catch{this.disable()}
    render(!!this.surface)
    if(!this.surface)return
    try{
      const texture=this.surface.getCurrentTexture()
      this.device.queue.copyExternalImageToTexture({source},{texture},[source.width,source.height])
      if(!target.isConnected)source.after(target)
    }catch{this.disable();render(false)}
  }
}
