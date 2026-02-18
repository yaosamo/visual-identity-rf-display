const NS = 'http://www.w3.org/2000/svg';

const W = 960;
const H = 720;
const CHART_W = 720;
const PANEL_W = 240;
const CENTER = { x: 340.5, y: 360.5 };
const R = 300;

const app = document.querySelector('#app');

function el(tag, attrs = {}) {
  const node = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
  return node;
}

function html(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
  if (text) node.textContent = text;
  return node;
}

function complexDiv(a, b) {
  const d = b.re * b.re + b.im * b.im;
  return {
    re: (a.re * b.re + a.im * b.im) / d,
    im: (a.im * b.re - a.re * b.im) / d
  };
}

function zToGamma(re, im) {
  const num = { re: re - 1, im };
  const den = { re: re + 1, im };
  return complexDiv(num, den);
}

function gammaToPx(g) {
  return {
    x: CENTER.x + g.re * R,
    y: CENTER.y - g.im * R
  };
}

function sampleResistancePath(r, xMin = -12, xMax = 12, steps = 180) {
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / steps;
    const g = zToGamma(r, x);
    if (g.re * g.re + g.im * g.im <= 1.0005) {
      pts.push(gammaToPx(g));
    }
  }
  return pts;
}

function sampleReactancePath(x, rMin = 0, rMax = 16, steps = 180) {
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const r = rMin + ((rMax - rMin) * i) / steps;
    const g = zToGamma(r, x);
    if (g.re * g.re + g.im * g.im <= 1.0005) {
      pts.push(gammaToPx(g));
    }
  }
  return pts;
}

function toPath(points) {
  if (!points.length) return '';
  const [first, ...rest] = points;
  return `M ${first.x.toFixed(1)} ${first.y.toFixed(1)} ${rest
    .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')}`;
}

function distanceToPoints(x, y, pts) {
  let min = Infinity;
  for (let i = 0; i < pts.length; i += 1) {
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < min) min = d;
  }
  return min;
}

function addText(svg, attrs, text, cls = '') {
  const t = el('text', attrs);
  if (cls) t.setAttribute('class', cls);
  t.textContent = text;
  svg.appendChild(t);
  return t;
}

function build() {
  const shell = html('section', { class: 'instrument', id: 'instrument' });
  const top = html('div', { class: 'top-status' });
  top.innerHTML = '<span>D1:REFLECTION&nbsp;&nbsp;D2:OFF</span><span>SMITH&nbsp;&nbsp;1 U FS</span><span class="status-blink">C1</span>';

  const bottom = html('div', { class: 'bottom-status' });
  bottom.innerHTML = '<span>START 100.000 MHz</span><span>STOP 900.000 MHz</span>';

  const display = html('div', { class: 'display' });

  const chartSvg = el('svg', {
    class: 'chart-svg',
    viewBox: `0 0 ${CHART_W} ${H}`,
    role: 'img',
    'aria-label': 'Smith chart display'
  });

  const defs = el('defs');
  const blur = el('filter', { id: 'bloom', x: '-20%', y: '-20%', width: '140%', height: '140%' });
  blur.appendChild(el('feGaussianBlur', { stdDeviation: '8' }));
  defs.appendChild(blur);
  chartSvg.appendChild(defs);

  const scene = el('g', { id: 'scene', class: 'phosphor' });
  const gridGroup = el('g', { id: 'grid-group' });

  const outer = el('circle', {
    cx: CENTER.x,
    cy: CENTER.y,
    r: R,
    class: 'outer-circle'
  });
  gridGroup.appendChild(outer);

  const axis = el('line', {
    x1: CENTER.x - R,
    y1: CENTER.y,
    x2: CENTER.x + R,
    y2: CENTER.y,
    class: 'real-axis'
  });
  gridGroup.appendChild(axis);

  const hoverables = [];
  const resistances = [0.2, 0.5, 1, 2, 5, 10];
  resistances.forEach((rv, i) => {
    const pts = sampleResistancePath(rv);
    const p = el('path', {
      d: toPath(pts),
      class: i < 3 ? 'grid-major' : 'grid-minor'
    });
    p.dataset.baseOpacity = i < 3 ? '0.7' : '0.4';
    gridGroup.appendChild(p);
    hoverables.push({ node: p, points: pts });
  });

  const reactances = [0.2, 0.5, 1, 2, 5];
  reactances.forEach((xv, i) => {
    [xv, -xv].forEach((sx) => {
      const pts = sampleReactancePath(sx);
      const p = el('path', {
        d: toPath(pts),
        class: i < 2 ? 'grid-major' : 'grid-minor'
      });
      p.dataset.baseOpacity = i < 2 ? '0.7' : '0.4';
      gridGroup.appendChild(p);
      hoverables.push({ node: p, points: pts });
    });
  });

  const labels = [
    { t: '0', a: 180 },
    { t: '0.2', a: 140 },
    { t: '0.5', a: 112 },
    { t: '1', a: 90 },
    { t: '2', a: 68 },
    { t: '5', a: 40 },
    { t: 'INF', a: 0 }
  ];

  labels.forEach(({ t, a }) => {
    const rad = (a * Math.PI) / 180;
    const lx = CENTER.x + (R + 9) * Math.cos(rad);
    const ly = CENTER.y - (R + 9) * Math.sin(rad);
    addText(
      gridGroup,
      {
        x: lx.toFixed(1),
        y: ly.toFixed(1),
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
        'font-size': '12'
      },
      t,
      'panel-small'
    );
  });

  scene.appendChild(gridGroup);

  const traceGroup = el('g');
  const zSamplesA = [
    [0.1, -1.2],
    [0.2, -0.8],
    [0.4, -0.5],
    [0.8, -0.25],
    [1.2, 0.0],
    [1.6, 0.35],
    [2.2, 0.8],
    [2.8, 1.2],
    [2.4, 0.9],
    [1.9, 0.55],
    [1.4, 0.2]
  ];
  const zSamplesB = [
    [0.15, -1.0],
    [0.28, -0.65],
    [0.45, -0.35],
    [0.85, -0.1],
    [1.4, 0.15],
    [1.95, 0.5],
    [2.5, 1.0],
    [2.9, 1.5],
    [2.5, 1.12],
    [1.95, 0.75],
    [1.45, 0.35]
  ];

  const traceA = zSamplesA.map(([re, im]) => gammaToPx(zToGamma(re, im)));
  const traceB = zSamplesB.map(([re, im]) => gammaToPx(zToGamma(re, im)));

  const tracePath = el('path', { class: 'trace', d: toPath(traceA) });
  const ring = el('circle', {
    cx: (CENTER.x + R * 0.72).toFixed(1),
    cy: (CENTER.y - R * 0.03).toFixed(1),
    r: (R * 0.14).toFixed(1),
    class: 'highlight-ring'
  });
  const marker = el('g', { class: 'marker-cross status-marker' });
  marker.appendChild(el('line', { x1: -5, y1: 0, x2: 5, y2: 0 }));
  marker.appendChild(el('line', { x1: 0, y1: -5, x2: 0, y2: 5 }));
  marker.setAttribute('transform', `translate(${traceA[4].x.toFixed(1)} ${traceA[4].y.toFixed(1)})`);

  traceGroup.appendChild(ring);
  traceGroup.appendChild(tracePath);
  traceGroup.appendChild(marker);

  const cursor = el('g', { class: 'cursor-cross' });
  cursor.appendChild(el('line', { x1: -5, y1: 0, x2: 5, y2: 0 }));
  cursor.appendChild(el('line', { x1: 0, y1: -5, x2: 0, y2: 5 }));

  scene.appendChild(traceGroup);
  scene.appendChild(cursor);

  const bloom = el('use', {
    href: '#scene',
    filter: 'url(#bloom)',
    opacity: '0.25'
  });

  chartSvg.appendChild(bloom);
  chartSvg.appendChild(scene);

  const panelSvg = el('svg', {
    class: 'panel-svg',
    viewBox: `0 0 ${PANEL_W} ${H}`,
    role: 'img',
    'aria-label': 'Measurement panel'
  });

  const panelGroup = el('g', { class: 'phosphor' });
  addText(panelGroup, { x: 12, y: 44 }, 'MEAS1: MKR1', 'panel-label');
  addText(panelGroup, { x: 12, y: 84 }, '300.733 MHz', 'panel-large');
  addText(panelGroup, { x: 12, y: 126 }, 'R  22.18 kOhm', 'panel-label');
  addText(panelGroup, { x: 12, y: 150 }, 'C  112.65 pF', 'panel-label');
  addText(panelGroup, { x: 12, y: 174 }, 'L  0.000 nH', 'panel-label panel-dim');

  const mkrRows = [
    '1   300.733 MHz',
    '2   445.000 MHz',
    '3   511.204 MHz',
    '4   648.022 MHz'
  ];

  addText(panelGroup, { x: 12, y: 226 }, 'MARKERS', 'panel-label');
  mkrRows.forEach((r, i) => addText(panelGroup, { x: 12, y: 250 + i * 24 }, r, 'panel-label'));

  const actions = ['MORE MARKERS', 'ALL OFF', 'MARKER FUNCTIONS', 'MARKER SEARCH'];
  actions.forEach((r, i) => {
    const t = addText(panelGroup, { x: 12, y: 382 + i * 24, tabindex: 0 }, r, 'panel-label focusable');
    t.setAttribute('data-focusable', '1');
  });

  const disabled = addText(panelGroup, { x: 12, y: 500 }, 'D2: OFF', 'panel-label panel-disabled');
  disabled.setAttribute('aria-disabled', 'true');

  const focusBox = el('rect', { class: 'focus-box', x: 0, y: 0, width: 0, height: 0 });
  panelGroup.appendChild(focusBox);
  panelSvg.appendChild(panelGroup);

  display.appendChild(chartSvg);
  display.appendChild(panelSvg);

  shell.appendChild(display);
  shell.appendChild(top);
  shell.appendChild(bottom);
  shell.appendChild(html('div', { class: 'crt-scanlines' }));
  shell.appendChild(html('div', { class: 'crt-vignette' }));
  shell.appendChild(html('div', { class: 'crt-noise' }));

  app.appendChild(shell);

  let hoverNode = null;
  let active = false;
  let errorMode = false;
  let jitterTimer = null;

  function setFocusBox(node) {
    const b = node.getBBox();
    focusBox.setAttribute('x', (b.x - 2).toFixed(1));
    focusBox.setAttribute('y', (b.y - 2).toFixed(1));
    focusBox.setAttribute('width', (b.width + 4).toFixed(1));
    focusBox.setAttribute('height', (b.height + 4).toFixed(1));
    focusBox.style.display = 'block';
  }

  panelSvg.querySelectorAll('[data-focusable="1"]').forEach((node) => {
    node.addEventListener('focus', () => setFocusBox(node));
    node.addEventListener('blur', () => {
      focusBox.style.display = 'none';
    });
  });

  chartSvg.addEventListener('mousemove', (e) => {
    const rect = chartSvg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * CHART_W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    const dx = px - CENTER.x;
    const dy = py - CENTER.y;

    if (dx * dx + dy * dy <= R * R) {
      cursor.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
      cursor.classList.add('visible');

      let nearest = null;
      let best = Infinity;
      hoverables.forEach((item) => {
        const d = distanceToPoints(px, py, item.points);
        if (d < best) {
          best = d;
          nearest = item.node;
        }
      });

      if (hoverNode && hoverNode !== nearest) hoverNode.classList.remove('grid-hover');
      hoverNode = nearest;
      hoverNode?.classList.add('grid-hover');
    } else {
      cursor.classList.remove('visible');
      if (hoverNode) hoverNode.classList.remove('grid-hover');
      hoverNode = null;
    }
  });

  chartSvg.addEventListener('mouseleave', () => {
    cursor.classList.remove('visible');
    if (hoverNode) hoverNode.classList.remove('grid-hover');
    hoverNode = null;
  });

  function animateTrace(fromPts, toPts) {
    const t0 = performance.now();
    const dur = 300;

    function tick(ts) {
      const p = Math.min(1, (ts - t0) / dur);
      const pts = fromPts.map((a, i) => ({
        x: a.x + (toPts[i].x - a.x) * p,
        y: a.y + (toPts[i].y - a.y) * p
      }));
      tracePath.setAttribute('d', toPath(pts));
      const m = pts[4];
      marker.setAttribute('transform', `translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})`);
      if (p < 1) requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  }

  chartSvg.addEventListener('click', () => {
    active = !active;
    tracePath.classList.toggle('active', active);
    animateTrace(active ? traceA : traceB, active ? traceB : traceA);
  });

  function setErrorMode(on) {
    errorMode = on;
    shell.classList.toggle('error', on);
    if (jitterTimer) {
      clearInterval(jitterTimer);
      jitterTimer = null;
    }
    if (on) {
      jitterTimer = setInterval(() => {
        const v = 0.8 + Math.random() * 0.2;
        shell.style.setProperty('--jitter', v.toFixed(3));
      }, 60);
    } else {
      shell.style.setProperty('--jitter', '1');
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'e') {
      setErrorMode(!errorMode);
    }
  });
}

build();
