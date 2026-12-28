/** The names of programs that draw without a graphics card. */
const PROGRAMS = /swiftshader|llvmpipe|software|basic render/i;

/** Without one, everything is worked out by the processor, which is many times slower. */
export function hasGraphicsCard(): boolean {
  const graphics = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!graphics) return false;
  // Some browsers do not say so when asked, but name the program.
  const names = graphics.getExtension('WEBGL_debug_renderer_info');
  const name = names ? String(graphics.getParameter(names.UNMASKED_RENDERER_WEBGL)) : '';
  // iPads only allow a few of these at a time.
  graphics.getExtension('WEBGL_lose_context')?.loseContext();
  return !PROGRAMS.test(name);
}
