// Real Three.js, minus the WebGL renderer: everything else (scenes, geometry,
// materials, textures, math) runs headless in Node.
export * from '../../web-openworld-game/vendor/three.module.min.js';

const canvasStub = () => ({
  width: 1280, height: 720, style: {},
  addEventListener() {}, removeEventListener() {},
  setAttribute() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
});

export class WebGLRenderer {
  constructor(params = {}) {
    this.domElement = params.canvas || canvasStub();
    this.shadowMap = { enabled: false, type: 0, needsUpdate: false };
    this.capabilities = { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 };
    this.info = { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 }, reset() {} };
    this.outputColorSpace = '';
    this.toneMapping = 0;
    this.toneMappingExposure = 1;
    this.xr = { enabled: false, isPresenting: false, setAnimationLoop() {} };
    this.debug = { checkShaderErrors: false };
    this.frame = 0;
  }
  setPixelRatio() {}
  setSize() {}
  setClearColor() {}
  setViewport() {}
  setScissor() {}
  setScissorTest() {}
  clear() {}
  compile() {}
  setAnimationLoop() {}
  render() { this.frame += 1; this.info.render.calls = 42; }
  dispose() {}
  forceContextLoss() {}
}
