// Original pixel artwork. Integer scanlines keep every sprite and rooftop on the same grid.
const TAU = Math.PI * 2;
export function surface(width, height) {
  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  return sheet;
}

function pixelTools(ctx) {
  function rect(color, x, y, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function disk(color, x, y, r, ry = r) {
    for (let i = -ry; i <= ry; i++) {
      const dx = Math.round(Math.sqrt(1 - (i / (ry + 0.3)) ** 2) * r);
      rect(color, x - dx, y + i, 2 * dx + 1);
    }
  }
  function poly(color, ...points) {
    const ys = points.filter((_, i) => i % 2);
    for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
      const edges = [];
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const x1 = points[j], y1 = points[j + 1], x2 = points[i], y2 = points[i + 1];
        if ((y1 > y) !== (y2 > y)) edges.push(Math.round(x1 + (y - y1) / (y2 - y1) * (x2 - x1)));
      }
      edges.sort((a, b) => a - b);
      for (let i = 0; i < edges.length; i += 2) rect(color, edges[i], y, edges[i + 1] - edges[i]);
    }
  }
  return { rect, disk, poly };
}

export function star(ctx, x, y, size, color = '#fffcda') {
  const { rect } = pixelTools(ctx);
  rect(color, x, y - size, 1, 2 * size + 1);
  rect(color, x - size, y, 2 * size + 1);
  if (size >= 3) rect(color, x - 1, y - 1, 3, 3);
  if (size >= 5) {
    rect(color, x - 2, y - 1, 5, 3);
    rect(color, x - 1, y - 2, 3, 5);
    rect('#fff', x - 1, y - 1, 3, 3);
  }
}

export function glow(ctx, x, y, r, color) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function skyGradient(ctx, h, colors) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [stop, rgb] of colors) g.addColorStop(stop, rgb);
  return g;
}

function clouds(ctx, w, h, random, baseline, amplitude, palette) {
  const { rect } = pixelTools(ctx);
  // Build ranks of offset, flat-bottomed cumulonimbus clouds on a two-pixel grid.
  let x = -22;
  while (x < w + 22) {
    const y = Math.floor(h * baseline + (random() - 0.5) * amplitude);
    const length = Math.floor(24 + random() * 65);
    const lumps = Array.from({ length: 5 + Math.floor(random() * 4) }, () =>
      [x + random() * length, (0.27 + random() * 0.73) * amplitude, 6 + random() * 20]);
    const outline = [];
    for (let u = x - 17; u < x + length + 17; u += 2) {
      let thick = 0;
      for (const [cx, tall, rad] of lumps) {
        thick = Math.max(thick, tall * Math.sqrt(Math.max(0, 1 - ((u - cx) / rad) ** 2)));
      }
      if (thick > 0) outline.push([u, Math.ceil(thick / 2) * 2]);
    }
    for (const [u, thick] of outline) {
      rect(palette[0], u, y - thick, 2, thick);
      if (thick > 2) rect(palette[1], u, y - thick + 2, 2, thick - 2);
      if (thick > 6) rect(palette[2], u, y - thick * 0.52, 2, Math.ceil(thick * 0.52));
    }
    for (let i = 0; i < 10; i++) {
      rect(palette[i % 3], x + random() * length - 16, y + Math.floor(random() * 5), 5 + random() * 32);
    }
    x += length + random() * 50;
  }
}

function buildings(ctx, w, h, random, layer) {
  const { rect, poly } = pixelTools(ctx);
  const [facade, shadow, edge, lit, alt] = [
    ['#63569e', '#544890', '#9670ae', '#ec9dbb', '#9c90db'],
    ['#34357e', '#292965', '#6355c4', '#c077ca', '#6493ec'],
    ['#162362', '#11194a', '#32389f', '#419afa', '#cc6ec9'],
    ['#091b47', '#081238', '#19327a', '#1f70ce', '#5761c5'],
    ['#07112c', '#050e28', '#112656', '#1554a0', '#413a92']
  ][layer];
  const base = [0.8, 0.854, 0.917, 0.977, 1.065][layer] * h;
  let x = -4;
  while (x < w) {
    const width = Math.floor(5 + layer * 3 + random() * (6 + layer * 6));
    const high = Math.floor(random() * (36 + layer * 7));
    const y = Math.floor(base - high);
    const front = Math.round(width * (0.42 + random() * 0.4));
    if (random() < 0.66) {
      const a = Math.floor(x + width * 0.6);
      const antenna = Math.floor(4 + random() * 17);
      rect(shadow, a, y - antenna, 1, antenna);
      rect(random() < 0.6 ? '#ff6baf' : alt, a, y - antenna);
      rect(facade, x + 3, y - 3, width - 5, 4);
    }
    rect(shadow, x, y, width, h - y);
    rect(facade, x, y, front, h - y);
    rect(edge, x, y, width, 1);
    rect(edge, x, y, 1, high);
    const r = random();
    if (r < 0.16) {
      rect(lit, x + 1, y + 2, front - 2);
      if (width > 15) rect(alt, x + 2, y + 4, front - 4);
    } else if (r < 0.36) {
      for (let i = x + 2; i < x + front - 1; i += 3) rect(shadow, i, y + 1, 2, high + 15);
    }
    const spacing = layer > 2 ? 4 : 3;
    const style = random();
    for (let j = y + 4; j < h; j += spacing) {
      if (style > 0.7 && random() < 0.44) {
        rect(edge, x + 1, j, width - 2);
        if (random() < 0.42) rect(lit, x + 1, j, front - 1);
      } else {
        for (let i = x + 2; i < x + width - 1; i += spacing) {
          if (random() < (i < x + front ? 0.44 : 0.17)) {
            rect(random() < 0.65 ? lit : alt, i, j, layer > 1 ? 2 : 1, style < 0.3 ? 2 : 1);
          }
        }
      }
    }
    if (layer > 1 && high > 25 && random() < 0.36) {
      poly(edge, x + 2,y, x + 2,y - 6, x + width - 3,y - 2, x + width - 3,y);
      rect(lit, x + 2, y, 1, Math.floor(12 + 15 * random()));
    }
    x += width - Math.floor(random() * 3);
  }
}

function spire(ctx, x, y, tint, wide = false) {
  const { rect, poly } = pixelTools(ctx);
  const dark = '#0a1440', blue = '#192d79', bright = '#3549b5';
  rect(dark, x - 1, y - 26, 2, 28);
  rect(bright, x - 1, y - 24, 1, 23);
  rect('#ffd9fb', x - 1, y - 27, 2, 2);
  glow(ctx, x, y - 26, 6, '#ff4daddd');
  rect(dark, x - 3, y - 10, 6, 13);
  rect(blue, x - 4, y - 5, 8, 5);
  rect(tint, x - 4, y - 3, 8);
  const k = wide ? 16 : 10;
  poly(blue, x - k,y + 14, x - 5,y, x + 5,y, x + k,y + 9, x + k,y + 130, x - k,y + 130);
  poly(dark, x,y, x + 5,y, x + k,y + 9, x + k,y + 130, x,y + 130);
  for (let i = 3; i < 105; i += 5) {
    const m = Math.min(k - 1, 4 + Math.floor(i * 0.45));
    rect(i < 15 ? tint : bright, x - m, y + i, m + 2);
    rect(blue, x + 3, y + i, m - 4);
  }
  rect(dark, x - k - 2, y + 21, 4, 85);
  rect(tint, x - k - 1, y + 21, 1, 40);
  rect(blue, x + k - 2, y + 9, 4, 94);
  rect(bright, x + k - 2, y + 9, 1, 67);
  rect(tint, x + k - 2, y + 17, 1, 26);
  if (wide) {
    rect('#040e35', x - 9, y + 20, 16, 27);
    rect('#2367c0', x - 8, y + 21, 14, 25);
    rect('#07205c', x - 7, y + 22, 12, 23);
    poly(tint, x + 1,y + 24, x - 6,y + 34, x - 2,y + 34, x - 4,y + 43,
      x + 4,y + 31, x,y + 31, x + 4,y + 24);
    glow(ctx, x, y + 33, 14, tint + '44');
  }
}

export function city(width, height, portrait) {
  const backdrop = surface(width, height);
  const ctx = backdrop.getContext('2d');
  const { rect, disk } = pixelTools(ctx);
  const random = rng(77021), w = width, h = height;
  const sky = skyGradient(ctx, h, [[0, '#060e2e'], [0.2, '#0b1c50'], [0.43, '#153879'],
    [0.56, '#2858ac'], [0.656, '#7066cc'], [0.747, '#fa91ae'], [0.81, '#ffc49b'], [1, '#132968']]);
  rect(sky, 0, 0, w, h);
  glow(ctx, w * 0.74, h * 0.48, h * 0.51, '#006ff756');
  for (let i = 0; i < w * h / 443; i++) {
    const x = Math.floor(random() * w), y = Math.floor(random() * h * 0.72);
    const col = ['#b1edff', '#2d70bf', '#6ba5eb', '#425ca6', '#557fc2'][i % 5];
    if (random() < 0.057) star(ctx, x, y, 1 + Math.floor(random() * 2), col);
    else rect(col, x, y);
  }
  const mx = Math.round(w * (portrait ? 0.84 : 0.815));
  const my = Math.round(h * (portrait ? 0.354 : 0.285));
  const radius = Math.round(h * (portrait ? 0.065 : 0.116));
  glow(ctx, mx, my, radius * 2.65, '#83cfff88');
  glow(ctx, mx, my, radius * 1.6, '#81e3ffa1');
  disk('#94d9ff', mx, my, radius);
  disk(skyGradient(ctx, h, [[0, '#fff'], [my / h, '#dcfaff'], [(my + radius) / h, '#8cdcff'], [1, '#40b4ff']]), mx, my - 1, radius - 1);
  for (let i = 0; i < 19; i++) {
    const a = random() * TAU, d = random() * radius * 0.8;
    const cr = Math.max(1, Math.round(random() * radius * 0.16));
    disk('#a0deff67', Math.round(mx + d * Math.cos(a)), Math.round(my + d * Math.sin(a)), cr, Math.ceil(cr * 0.6));
  }
  for (let i = 0; i < 22; i++) {
    const x = random() * w, y = (0.28 + random() * 0.38) * h;
    rect('#56b7ff35', x, y, 6 + random() * 40);
    rect('#4c96f440', x + 7, y - 2, 2 + random() * 17);
  }
  rect('#b3e5ff', mx - radius - 12, my + radius * 0.61, radius);
  rect('#92cdff', mx + 6, my + radius * 0.49, radius + 18, 2);
  rect('#6baff6', mx + 20, my + radius * 0.49 + 2, radius + 30);
  clouds(ctx, w, h, random, 0.665, 23, ['#8583e9', '#546cd1', '#4763bd']);
  clouds(ctx, w, h, random, 0.73, 23, ['#ffa8cc', '#cb87d9', '#9873d6']);
  buildings(ctx, w, h, random, 0);
  buildings(ctx, w, h, random, 1);
  spire(ctx, Math.round(w * 0.53), Math.round(h * 0.69), '#ff9fe0');
  spire(ctx, Math.round(w * 0.05), Math.round(h * 0.67), '#767bff');
  buildings(ctx, w, h, random, 2);
  spire(ctx, Math.round(w * 0.913), Math.round(h * 0.622), '#26eaff', true);
  spire(ctx, Math.round(w * 0.637), Math.round(h * 0.737), '#61abff');
  buildings(ctx, w, h, random, 3);
  buildings(ctx, w, h, random, 4);
  rect(skyGradient(ctx, h, [[0, '#030b2100'], [0.76, '#020b2000'], [0.96, '#020917bd'], [1, '#020a1de6']]), 0, 0, w, h);
  return backdrop;
}

// Three-quarter view of the racing drone. A single master sprite drives both the
// cabinet flyby and the in-game craft. Thrusters and the antenna lamp animate separately.
export function makeDrone(rival = false) {
  const sheet = surface(136, 100);
  const ctx = sheet.getContext('2d');
  const { rect: box, disk: oval, poly: shape } = pixelTools(ctx);
  const ink = '#050f33', deep = '#10215a', navy = '#143374', blue = rival ? '#9d298b' : '#0856c7';
  const mid = rival ? '#e04798' : '#008bed', cyan = rival ? '#ff7ac2' : '#00e0ff';
  const ice = rival ? '#ffc3ed' : '#8bfaff', white = '#ffffff', snow = '#dbf5ff';
  const steel = '#8fc6f8', cobalt = '#4c86dc', gold = '#ffbe20', amber = '#ec6816';
  // Far stabilizer, wing and rear turbine.
  shape(ink, 28,45, 9,29, 5,29, 4,36, 11,57, 27,69, 50,58);
  shape(blue, 29,48, 8,33, 13,54, 28,64, 45,58);
  shape(cyan, 8,33, 23,48, 13,46);
  shape(ink, 80,37, 114,35, 131,46, 131,57, 117,67, 89,64);
  shape(navy, 93,40, 113,38, 128,47, 128,56, 116,63, 95,61);
  shape(mid, 97,43, 114,40, 123,45, 110,46);
  shape(ink, 119,45, 125,46, 130,49, 130,56, 123,60, 116,59);
  box(cyan, 124, 48, 5, 8);
  box(white, 127, 50, 3, 4);
  // Tail fin with a sun-yellow tip and a recessed blue racing stripe.
  shape(ink, 72,35, 91,24, 116,12, 128,12, 128,18, 110,43, 97,51, 77,50);
  shape(cobalt, 80,35, 117,15, 125,15, 107,42, 91,46);
  shape(white, 82,33, 117,15, 125,15, 113,29, 95,37);
  shape(gold, 110,19, 117,15, 125,15, 119,23, 114,23);
  shape(blue, 93,37, 117,24, 106,39, 90,45);
  shape(cyan, 97,37, 108,32, 104,37, 95,41);
  // Undercarriage and far engine.
  shape(ink, 26,56, 75,48, 103,68, 88,81, 70,86, 48,85, 28,76, 20,67);
  shape(navy, 29,61, 75,55, 98,68, 81,81, 50,81, 29,73);
  shape(blue, 27,64, 57,66, 70,76, 51,81, 29,73);
  shape(cyan, 37,72, 58,74, 54,78, 43,76);
  shape(ink, 9,58, 26,56, 40,69, 34,78, 22,82, 7,78, 3,72, 3,65);
  shape(cobalt, 9,61, 27,60, 36,70, 31,76, 20,79, 8,75, 6,68);
  shape(white, 9,61, 26,58, 34,68, 13,72, 6,68);
  shape(gold, 7,66, 18,63, 14,68, 6,70);
  shape(steel, 13,73, 26,69, 19,76, 11,75);
  // A flexible radio mast and its bright tip.
  shape(ink, 56,23, 68,4, 73,7, 65,25);
  shape(cobalt, 60,21, 69,6, 71,8, 63,23);
  oval(ink, 71, 6, 6);
  oval(amber, 71, 6, 4);
  oval(gold, 71, 5, 4, 3);
  box('#ffffbc', 69, 3, 3, 2);
  // Pressure shell.
  shape(ink, 13,40, 16,32, 24,23, 35,17, 49,13, 67,13, 80,16, 89,22, 95,31,
    98,46, 95,58, 84,68, 65,75, 40,75, 25,70, 16,62, 12,54);
  shape(cobalt, 16,41, 19,33, 26,25, 36,20, 49,16, 67,16, 79,19, 87,24, 92,32,
    95,46, 92,56, 81,66, 64,72, 41,72, 26,67, 19,60, 15,53);
  shape(steel, 17,40, 21,32, 28,24, 47,17, 69,16, 82,21, 87,28, 89,50, 77,62,
    58,70, 39,70, 25,65, 17,55);
  shape(snow, 18,38, 24,28, 36,21, 51,16, 67,16, 80,20, 85,27, 75,44,
    71,57, 59,66, 50,68, 35,67, 22,61);
  shape(white, 18,38, 23,29, 34,22, 49,16, 67,16, 78,19, 83,23, 67,23, 55,26, 54,34, 25,41);
  shape(blue, 33,29, 40,21, 50,16, 61,16, 52,21, 48,29);
  shape(cyan, 33,29, 40,21, 50,16, 56,16, 46,21, 40,29);
  shape(ice, 37,25, 40,21, 46,18, 48,18, 41,25);
  shape(steel, 65,21, 75,21, 82,24, 78,26);
  shape(ink, 23,33, 37,29, 57,27, 70,30, 76,36, 76,51, 70,60, 57,66, 35,67,
    23,63, 16,57, 13,49, 14,41);
  shape(navy, 24,35, 38,31, 56,29, 68,32, 73,37, 73,50, 67,58, 56,63, 35,64, 24,61, 18,55, 16,48, 17,42);
  shape('#061638', 24,37, 40,33, 57,31, 68,34, 72,40, 70,50, 65,57, 55,62, 35,63,
    24,60, 19,55, 18,45);
  shape('#103468', 19,46, 23,38, 39,33, 58,31, 64,33, 41,36);
  shape('#245696', 22,42, 25,38, 39,34, 34,38);
  shape('#1c4983', 48,35, 56,32, 64,33, 58,35);
  shape(blue, 24,59, 32,61, 53,61, 65,57, 55,63, 33,64);
  box(cyan, 33, 63, 13);
  // Eye lights are visibly separate from the blue glass.
  for (const [x, y] of [[29, 44], [53, 41]]) {
    glow(ctx, x + 3, y + 6, 11, cyan + '80');
    box(mid, x - 1, y, 9, 11);
    box(cyan, x, y - 1, 7, 13);
    box(cyan, x + 1, y - 2, 5, 15);
    box(ice, x + 1, y - 1, 5, 11);
    box(white, x + 2, y, 3, 5);
  }
  box('#4ec9ee', 42, 55, 2, 2);
  box('#4ec9ee', 47, 54, 2, 2);
  box('#4ec9ee', 44, 56, 3, 2);
  shape(white, 26,66, 36,68, 52,68, 42,71, 35,70);
  shape(blue, 59,68, 68,64, 65,68, 57,71);
  // Side-mounted pulse coil.
  oval(ink, 87, 45, 17, 19);
  oval(cobalt, 87, 45, 14, 16);
  oval(snow, 86, 43, 13, 14);
  oval(white, 86, 41, 12, 12);
  oval(deep, 88, 45, 10, 12);
  oval(blue, 88, 45, 8, 10);
  oval(mid, 88, 44, 7, 8);
  shape(gold, 88,36, 83,46, 87,46, 85,54, 95,42, 90,42, 94,36);
  shape('#fff7a3', 88,36, 83,46, 86,45, 91,36);
  box(white, 78, 33, 4, 2);
  // Near swept wing, large engine and vents.
  shape(ink, 60,74, 74,64, 92,61, 110,65, 118,72, 117,80, 109,86, 91,89,
    75,94, 62,92, 56,87, 56,79);
  shape(navy, 64,75, 76,67, 94,64, 108,68, 115,74, 113,80, 107,83, 89,86,
    73,91, 62,88, 59,80);
  shape(cobalt, 64,75, 76,67, 94,64, 106,68, 99,77, 85,85, 73,90, 63,88, 59,80);
  shape(steel, 61,78, 77,67, 93,64, 104,68, 88,76, 79,85, 67,86, 59,82);
  shape(white, 60,78, 74,68, 93,64, 104,68, 80,75, 71,82, 59,82);
  shape(gold, 60,78, 69,73, 80,72, 70,79, 59,82);
  shape(amber, 59,82, 70,79, 79,73, 70,82, 61,84);
  shape(blue, 81,80, 91,74, 100,73, 90,81, 77,87);
  shape(cyan, 82,80, 91,75, 95,75, 87,81, 78,85);
  shape(ink, 104,68, 112,70, 117,75, 113,82, 103,84, 99,81);
  shape(mid, 106,71, 113,74, 114,78, 110,81, 103,81);
  box(cyan, 108, 74, 6, 6);
  box(white, 111, 75, 4, 4);
  return sheet;
}

// A hand-lettered, forward-leaning arcade wordmark. Each band is colored separately.
const letters = {
  S: ['01111110','11111111','11100111','11100000','11111110','01111111','00000111','11100111','11111111','01111110'],
  K: ['11100111','11100111','11101110','11111100','11111000','11111100','11111110','11101111','11100111','11100111'],
  Y: ['11100111','11100111','11100111','11100111','01111110','00111100','00111000','00111000','00111000','00111000'],
  L: ['1110000','1110000','1110000','1110000','1110000','1110000','1110000','1110000','1111111','1111111'],
  I: Array(10).fill('111'),
  N: ['111000111','111100111','111100111','111110111','111111111','111111111','111011111','111001111','111001111','111000111'],
  E: ['1111111','1111111','1110000','1110000','1111110','1111110','1110000','1110000','1111111','1111111'],
  P: ['11111110','11111111','11100111','11100111','11100111','11111111','11111110','11100000','11100000','11100000'],
  U: ['11100111','11100111','11100111','11100111','11100111','11100111','11100111','11100111','11111111','01111110']
};

export function wordmark(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = 328;
  canvas.height = 150;
  function word(text, top, size, start, colors) {
    const cells = [];
    let col = 0;
    for (const c of text) {
      const rows = letters[c];
      rows.forEach((row, i) => [...row].forEach((bit, j) => {
        if (bit === '0') return;
        for (let n = 0; n < size; n++) {
          const y = i * size + n;
          cells.push([start + (col + j) * size - Math.floor(y / 4), top + y, y, !n && rows[i - 1]?.[j] !== '1']);
        }
      }));
      col += rows[0].length + 1;
    }
    for (const [expand, dx, dy, color] of [[6,-3,8,'#040c29'], [5,0,0,'#040c29'], [2,-1,6,colors[4]], [1,0,3,colors[3]]]) {
      ctx.fillStyle = color;
      for (const [x, y] of cells) ctx.fillRect(x + dx - expand, y + dy - expand, size + expand * 2, 1 + expand * 2);
    }
    for (const [x, y, row, shine] of cells) {
      ctx.fillStyle = shine ? colors[0] : row < size * 5.4 ? colors[1] : row < size * 8 ? colors[2] : colors[3];
      ctx.fillRect(x, y, size, 1);
    }
  }
  word('SKYLINE', 7, 5, 37, ['#ffffff', '#ffffff', '#e3f5ff', '#b4defe', '#3473d9']);
  word('PULSE', 65, 7, 27, ['#a6ffff', '#35faff', '#00d9ff', '#00aeff', '#1354c2']);
  star(ctx, 22, 24, 7, '#c7fdff');
  star(ctx, 9, 37, 3, '#33eaff');
  star(ctx, 314, 82, 4, '#65faff');
  star(ctx, 311, 128, 8, '#fffacd');
}

// Small seven-row display alphabet for the cabinet controls. The original text
// stays in the document as each canvas's accessible name and fallback.
const glyphs = {
  A: '1e 33 33 3f 33 33 33', B: '3e 33 33 3e 33 33 3e',
  C: '1f 30 30 30 30 30 1f', D: '3e 33 33 33 33 33 3e',
  E: '3f 30 30 3e 30 30 3f', H: '33 33 33 3f 33 33 33',
  I: '1e 0c 0c 0c 0c 0c 1e', K: '33 33 36 3c 36 33 33',
  L: '30 30 30 30 30 30 3f', N: '33 3b 3b 3f 37 37 33',
  O: '1e 33 33 33 33 33 1e', P: '3e 33 33 3e 30 30 30',
  R: '3e 33 33 3e 36 33 33', S: '1f 30 30 1e 03 03 3e',
  T: '3f 0c 0c 0c 0c 0c 0c', U: '33 33 33 33 33 33 1e',
  V: '33 33 33 33 33 1e 0c', Y: '33 33 33 1e 0c 0c 0c',
  0: '1e 33 37 3f 3b 33 1e', 2: '3e 03 03 1e 30 30 3f',
  6: '1e 30 30 3e 33 33 1e', s: '00 00 1f 30 1e 03 3e'
};

export function cabinetType(canvas, color) {
  const text = canvas.textContent;
  const gap = c => c === ' ' ? 4 : c === 'I' ? 5 : 7;
  canvas.width = [...text].reduce((w, c) => w + gap(c), -1);
  canvas.height = 7;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  let x = 0;
  for (const c of text) {
    glyphs[c]?.split(' ').forEach((row, y) => {
      const mask = parseInt(row, 16);
      for (let i = 0; i < 6; i++) {
        if (mask & (32 >> i)) ctx.fillRect(x + i - (c === 'I' ? 1 : 0), y, 1, 1);
      }
    });
    x += gap(c);
  }
}
