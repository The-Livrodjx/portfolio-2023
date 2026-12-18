// Procedural layered-landscape wallpaper: stars, far mountain ridges and nearer
// hills covered in pines. Every shape is filled through a CSS variable, so a
// theme change recolours the whole scene without redrawing it.

const NS = 'http://www.w3.org/2000/svg';
const W = 1600;
const H = 900;

function rng(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const tri = (t) => 1 - Math.abs((((t % 1) + 1) % 1) * 2 - 1);

function node(tag, attrs) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function pine(x, y, h) {
  const w = h * 0.3;
  const f = (n) => n.toFixed(1);
  const left = [[1, 0], [0.42, 0.34], [0.74, 0.34], [0.26, 0.67], [0.5, 0.67]];
  let d = '';
  for (const [dx, dy] of left) d += `L${f(x - w * dx)},${f(y - h * dy)}`;
  d += `L${f(x)},${f(y - h)}`;
  for (const [dx, dy] of left.slice().reverse()) d += `L${f(x + w * dx)},${f(y - h * dy)}`;
  return d;
}

export function drawScene(svg) {
  if (!svg) return;
  const rand = rng(20261218);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMax slice');

  const stars = node('g', { class: 'stars' });
  for (let i = 0; i < 90; i++) {
    stars.append(
      node('circle', {
        cx: (rand() * W).toFixed(1),
        cy: (rand() * H * 0.55).toFixed(1),
        r: (0.5 + rand() * 1.1).toFixed(2),
        opacity: (0.15 + rand() * 0.65).toFixed(2),
      })
    );
  }
  svg.append(stars);

  const layers = [
    { base: 0.6, amp: 150, peaks: true },
    { base: 0.68, amp: 110, peaks: true },
    { base: 0.74, amp: 46, tree: 22 },
    { base: 0.82, amp: 40, tree: 38 },
    { base: 0.92, amp: 34, tree: 62 },
  ];

  layers.forEach((layer, i) => {
    const p = [rand() * 10, rand() * 10, rand() * 10];
    const ridge = (x) => {
      if (layer.peaks) {
        const t = 0.62 * tri(x / 520 + p[0]) + 0.28 * tri(x / 190 + p[1]) + 0.1 * tri(x / 70 + p[2]);
        return layer.base * H - layer.amp * (t - 0.5);
      }
      const t = 0.6 * Math.sin(x / 210 + p[0]) + 0.3 * Math.sin(x / 83 + p[1]) + 0.1 * Math.sin(x / 31 + p[2]);
      return layer.base * H - layer.amp * t;
    };

    let d = `M0,${H}L0,${ridge(0).toFixed(1)}`;
    if (layer.tree) {
      let x = 0;
      while (x < W) {
        const h = layer.tree * (0.55 + rand() * 0.9);
        d += pine(x, ridge(x) + 2, h);
        x += h * (0.34 + rand() * 0.5);
      }
    } else {
      for (let x = 10; x <= W; x += 10) d += `L${x},${ridge(x).toFixed(1)}`;
    }
    d += `L${W},${ridge(W).toFixed(1)}L${W},${H}Z`;
    svg.append(node('path', { d, class: `m m${i + 1}` }));
  });
}
