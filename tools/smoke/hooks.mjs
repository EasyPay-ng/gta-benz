// Redirect the bare specifier "three" to a shim with a stubbed WebGLRenderer so
// the real game can boot inside Node (no GPU / no browser).
export async function resolve(specifier, context, next) {
  if (specifier === 'three') {
    return { url: new URL('./three-shim.mjs', import.meta.url).href, shortCircuit: true };
  }
  return next(specifier, context);
}
