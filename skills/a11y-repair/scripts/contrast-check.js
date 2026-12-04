// Text contrast check for a11y-repair (WCAG 1.4.3). No dependencies.
// Paste the whole file into any page evaluate call: Chrome DevTools MCP evaluate_script,
// Playwright page.evaluate / browser_evaluate, agent-browser eval, or the DevTools console.
// Returns { checked, failures, manual }. "manual" lists text over images or gradients,
// which needs a human or a screenshot check. Run it per route and per state (menu open,
// error shown, dark mode, hover is not covered).
(() => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const toRgba = (value) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const blend = (top, bottom) => {
    const a = top[3];
    return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a)).concat(1);
  };
  const luminance = ([r, g, b]) => {
    const channel = (c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const ratio = (x, y) => {
    const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
    return (hi + 0.05) / (lo + 0.05);
  };
  const background = (element) => {
    const layers = [];
    for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage && style.backgroundImage !== 'none') return null;
      const color = toRgba(style.backgroundColor);
      if (color[3] > 0) layers.push(color);
      if (color[3] >= 1) break;
    }
    let result = [255, 255, 255, 1];
    for (const layer of layers.reverse()) result = blend(layer, result);
    return result;
  };
  const describe = (element) => {
    const id = element.id ? `#${element.id}` : '';
    const cls = typeof element.className === 'string' && element.className.trim()
      ? `.${element.className.trim().split(/\s+/).join('.')}` : '';
    return `${element.tagName.toLowerCase()}${id}${cls}`;
  };
  const failures = [];
  const manual = [];
  let checked = 0;
  for (const element of document.body.querySelectorAll('*')) {
    const text = [...element.childNodes]
      .filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
    if (!text) continue;
    if (element.checkVisibility && !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (element.closest('[aria-hidden="true"], [inert]')) continue;
    const style = getComputedStyle(element);
    let clipped = false;
    for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
      const nodeStyle = getComputedStyle(node);
      if (nodeStyle.clip === 'rect(0px, 0px, 0px, 0px)' || nodeStyle.clipPath === 'inset(50%)') { clipped = true; break; }
    }
    if (clipped) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1) continue;
    checked++;
    if (element.getAnimations && element.getAnimations({ subtree: false }).some((a) => a.playState === 'running')) {
      manual.push({ element: describe(element), text: text.slice(0, 60), reason: 'running animation; check under prefers-reduced-motion or at rest' });
      continue;
    }
    const bg = background(element);
    if (!bg) { manual.push({ element: describe(element), text: text.slice(0, 60), reason: 'background image or gradient' }); continue; }
    let opacity = 1;
    for (let node = element; node && node.nodeType === 1; node = node.parentElement) opacity *= +getComputedStyle(node).opacity;
    const fgRaw = toRgba(style.color);
    const fg = blend([fgRaw[0], fgRaw[1], fgRaw[2], fgRaw[3] * opacity], bg);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && +style.fontWeight >= 700);
    const need = large ? 3 : 4.5;
    const value = ratio(fg, bg);
    if (value < need) {
      failures.push({
        element: describe(element), text: text.slice(0, 60), ratio: +value.toFixed(2), need,
        color: style.color, background: `rgb(${bg.slice(0, 3).map(Math.round).join(', ')})`,
      });
    }
  }
  return { checked, failures, manual };
})();
