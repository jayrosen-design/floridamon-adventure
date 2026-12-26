// The map of Florida: a coast drawn like an old chart, a dot for every place, and names in the sea with a line to their dot.
const [WEST, NORTH, LON, LAT] = [-87.75, 31.1, 1000 / 7.95, (1000 / 7.95) * 1.135]; // the map is 1000 units wide
const HIGH = 957;
const MILES = (LAT / 111) * 1.609 * 100; // units for 100 miles
const [PANHANDLE, COAST] = [225, 555]; // the names stand below the one and left of the other
const EAST = 803; // places east of this have their names in the Atlantic when both sides are used

/** From degrees to units on the map. */
export const toMap = (lon, lat) => [(lon - WEST) * LON, (NORTH - lat) * LAT];

/** Puts names of one size in a column, each as close to its wish as it can be without touching another. */
function stack(wishes, step, top, bottom) {
  const at = wishes.map((w) => Math.max(w, top));
  for (let i = 1; i < at.length; i += 1) at[i] = Math.max(at[i], at[i - 1] + step);
  const over = at.length ? Math.max(0, at[at.length - 1] - bottom) : 0;
  if (over) { at[at.length - 1] -= over; for (let i = at.length - 2; i >= 0; i -= 1) at[i] = Math.min(at[i], at[i + 1] - step); }
  return at;
}

/** Where everything stands on a chart wide by tall pixels. Names are w by h. All names go in one column in the Gulf if they fit, or else on both sides. Without a height the chart becomes as tall as it needs to be. */
export function arrange(spots, wide, tall, w, h) {
  const step = h + 4;
  const most = tall ? Math.min(wide / 1000, tall / HIGH) : wide / 1000;
  const needs = (n, k) => PANHANDLE * k + h + step * (n - 1) + 4;
  const both = tall > 0 && needs(spots.length, most) > tall && wide > 2 * w + 100;
  const scale = both ? Math.min((wide - w - 14) / 1000, most) : most;
  const left = (wide - 1000 * scale - (both ? w + 14 : 0)) / 2;
  const far = spots.map(([x]) => x).sort((a, b) => b - a);
  let n = both ? far.filter((x) => x > EAST).length : 0;
  while (both && n < far.length && needs(far.length - n, scale) > tall) n += 1; // what finds no room in the Gulf goes over as well
  const list = spots.map(([x, y], i) => ({ i, x: left + x * scale, y: y * scale, east: n > 0 && x >= far[n - 1] })).sort((a, b) => a.y - b.y);
  const [west, east] = [list.filter((s) => !s.east), list.filter((s) => s.east)];
  const high = Math.max(tall, HIGH * scale, needs(west.length, scale));
  stack(west.map((s) => s.y), step, PANHANDLE * scale + h / 2, high - h / 2 - 2).forEach((y, i) => { west[i].ny = y; west[i].nx = Math.max(left + COAST * scale, w + 2); });
  stack(east.map((s) => s.y), step, h / 2 + 2, high - h / 2 - 2).forEach((y, i) => { east[i].ny = y; east[i].nx = left + 1000 * scale + 12; });
  return { scale, left, high, spots: list.sort((a, b) => a.i - b.i) };
}

const stroke = (x1, y1, x2, y2) => `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;

/** The line from a name to its dot. A dot above its own name is reached from the top of the tag. */
const lead = (s, h) => (!s.east && s.x < s.nx ? stroke(s.x, s.ny - h / 2, s.x, s.y) : `${stroke(s.nx, s.ny, s.nx + (s.east ? -9 : 9), s.ny)}L${s.x.toFixed(1)} ${s.y.toFixed(1)}`);

/** Draws the chart into its box and keeps it right when the size of the box or of the letters changes. */
export default class Chart {
  constructor(box, { line: coast, other }, places, act) {
    Object.assign(this, { box, coast, other, places });
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.names = places.map((p) => { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'name', textContent: p.name, tabIndex: -1 }); b.dataset.place = p.id; return b; });
    box.append(this.svg, ...this.names);
    // a tap on a dot, or close to it, counts as well
    const near = (e) => { const r = box.getBoundingClientRect(); const k = box.offsetWidth / r.width; const [x, y] = [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; const d = this.at.spots.map((s) => Math.hypot(s.x - x, s.y - y)); const i = d.indexOf(Math.min(...d)); return d[i] < 26 ? places[i].id : null; };
    const find = (e) => e.target.dataset?.place ?? near(e);
    box.addEventListener('click', (e) => { const id = find(e); if (id) act(id); });
    box.addEventListener('pointermove', (e) => { const id = find(e); if (id !== this.over) { this.over = id; box.classList.toggle('hand', Boolean(id)); this.onOver?.(id); } });
    box.addEventListener('pointerleave', () => { this.over = null; this.onOver?.(null); });
    new ResizeObserver(() => this.draw()).observe(box);
    this.draw();
  }

  light(id) { this.box.querySelectorAll('[data-place]').forEach((e) => e.classList.toggle('on', e.dataset.place === id)); }

  draw() {
    const { box, svg, names, places } = this;
    box.style.height = ''; // eslint-disable-line no-param-reassign
    const [wide, tall] = [box.clientWidth, box.clientHeight];
    if (!wide) return;
    names.forEach((n) => { Object.assign(n.style, { left: 0, top: 0 }); });
    const w = Math.max(...names.map((n) => n.offsetWidth));
    const h = Math.max(...names.map((n) => n.offsetHeight));
    const at = arrange(places.map(({ at: [lat, lon] }) => toMap(lon, lat)), wide, tall, w, h);
    this.at = at;
    if (at.high > tall) box.style.height = `${at.high}px`; // eslint-disable-line no-param-reassign
    const { scale: k, left, high } = at;
    const [X, Y] = [(lon) => left + toMap(lon, 0)[0] * k, (lat) => toMap(0, lat)[1] * k];
    let grid = '';
    let degrees = '';
    const free = (x, y) => !at.spots.some((s) => Math.abs(y - s.ny) < h / 2 + 12 && (s.east ? x + 42 > s.nx && x < s.nx + w : x < s.nx + 4 && x + 42 > s.nx - w));
    const mark = (x, y, text) => { if (x + 42 < wide && free(x, y)) degrees += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${text}</text>`; };
    for (let lon = -95; X(lon) < wide; lon += 1) if (X(lon) > 0) { grid += stroke(X(lon), 0, X(lon), high); if (lon % 2 === 0) mark(X(lon) + 3, high - 5, `${-lon}° W`); }
    for (let lat = 32; Y(lat) < high; lat -= 1) if (Y(lat) > 0) { grid += stroke(0, Y(lat), wide, Y(lat)); if (lat === 30 || lat === 24) mark(wide - 44, Y(lat) - 3, `${lat}° N`); } // between them the land reaches the edge
    // the scale and the north arrow stand left of the names if there is room, or else in the other corner
    const room = Math.min(...at.spots.map((s) => (s.east ? wide : s.nx - w)));
    const [sx, sy] = [room > MILES * k + 24 ? 14 : wide - MILES * k - 14, high - 34];
    const corner = `<g class="scale"><path d="M${sx} ${sy - 6}v6h${(MILES * k).toFixed(1)}v-6"/><text x="${sx + (MILES * k) / 2}" y="${sy - 8}" text-anchor="middle">100 miles</text><path class="north" d="M${sx + (MILES * k) / 2} ${sy - 62}l9 30-9-6-9 6z"/><text x="${sx + (MILES * k) / 2}" y="${sy - 66}" text-anchor="middle">N</text></g>`;
    const coast = (c) => `<path class="${c}" d="${c === 'other' ? this.other : this.coast}" transform="translate(${left} 0) scale(${k})"/>`;
    svg.setAttribute('viewBox', `0 0 ${wide} ${high}`);
    svg.innerHTML = `<path class="grid" d="${grid}"/>${degrees}${['deep', 'mid', 'near', 'other', 'land'].map(coast).join('')}${corner}${at.spots.map((s, i) => `<g class="spot" data-place="${places[i].id}"><path d="${lead(s, h)}"/><circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="6.5"/></g>`).join('')}`;
    at.spots.forEach((s, i) => { Object.assign(names[i].style, { left: `${s.nx}px`, top: `${s.ny}px` }); names[i].classList.toggle('east', s.east); });
  }
}
