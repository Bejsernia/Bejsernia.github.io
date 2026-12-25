const stack = document.querySelector('.stack');
const tracks = stack.querySelector('.tracks');
const en = document.documentElement.lang === 'en';

// Illustrative fields, in normalized coordinates shared with the H&E layer.
// The paired arcs follow the hippocampal folds of the underlying illustration.
function regions(x, y) {
  const u = Math.abs(x - .5);
  const radius = Math.hypot(u / .48, (y - .5) / .49);
  const arc = Math.hypot((u - .175) / .14, (y - .45) / .19);
  const core = Math.hypot((u - .16) / .135, (y - .69) / .18);
  const inner = Math.hypot((u - .175) / .065, (y - .52) / .078);
  return {radius, arc, core, inner};
}

// Stable local variation keeps the simulated maps identical on every visit.
function jitter(x, y) {
  const value = Math.sin(x * 85.1 + y * 63.32) * 4317.57;
  return value - Math.floor(value);
}

function cluster(x, y) {
  const {radius, arc, core, inner} = regions(x, y);
  const noise = (jitter(x, y) - .5) * .09;
  if (radius > .91 + noise) return '#4789be';
  if (arc < 1.09 + noise && y < .51 + noise) {
    if (arc > .79 + noise) return '#f6b652';
    return '#5461ab';
  }
  if (inner < .98 + noise) return '#da6273';
  if (core < .95 + noise) return '#137c8a';
  if (y > .55 + noise && Math.abs(x - .5) < .09) return '#d78ea4';
  if (y < .21 + noise) return '#2a659f';
  if (y > .45 + noise && Math.abs(x - .5) > .30) return '#a6be73';
  return '#69b6be';
}

const transcriptome = stack.querySelector('.transcriptome canvas');
const st = transcriptome.getContext('2d');
const pitch = 1 / 52;
const step = pitch * Math.sqrt(3) / 2;
function spot(column, row) {
  return [(column + .5 + .5 * (row % 2)) * pitch, (row + .5) * step * 2];
}
for (let row = 0; row * step < .5; row++) {
  for (let column = 0; column < 52; column++) {
    const [x, y] = spot(column, row);
    if (jitter(x * 12, y * 9) < .014) continue;
    st.fillStyle = cluster(x, y);
    st.beginPath();
    st.arc(x * transcriptome.width, y * transcriptome.height, pitch * transcriptome.width * .275, 0, 2 * Math.PI);
    st.fill();
  }
}

const metabolome = stack.querySelector('.metabolome canvas');
const sm = metabolome.getContext('2d');
const palette = ['#172d4c', '#21436a', '#2d6489', '#4086a2', '#66b1b4', '#b3ceab', '#ffd56f', '#f58f3d', '#ef513b'];
for (let row = 0; row < metabolome.height; row++) {
  for (let col = 0; col < metabolome.width; col++) {
    const x = (col + .5) / metabolome.width;
    const y = (row + .5) / metabolome.height;
    const {radius, arc, core, inner} = regions(x, y);
    const noise = jitter(col, row);
    const cortex = radius > .8 && y < .55 ? .17 : 0;
    const hippocampus = arc > .82 && arc < 1.1 && y < .5 ? .34 : 0;
    const signal = .12 + .18 * noise + cortex + hippocampus +
      (inner < .88 ? .38 : 0) + (core < .86 ? .15 : 0) +
      (Math.abs(x - .5) > .23 && y > .65 ? .14 : 0);
    const level = Math.floor(signal * palette.length + (noise > .96 ? 2 : 0));
    sm.fillStyle = palette[Math.min(palette.length - 1, level)];
    sm.fillRect(col, row, 1, 1);
  }
}

// All three marks project the same spot centre through the plane transform.
for (const [index, [column, row]] of [[9, 14], [24, 21], [39, 12]].entries()) {
  const [x, y] = spot(column, row);
  const track = document.createElement('button');
  track.type = 'button';
  track.className = 'track';
  track.setAttribute('aria-pressed', 'false');
  track.setAttribute('aria-label', en ? 'Corresponding position ' + (index + 1) : '对应位置 ' + (index + 1));
  track.style.left = 50 + 82 * (.96 * (x - .5) + .36 * (y - .5) / 2) + '%';
  track.style.top = 50 + 82 * 1.25 * (-.13 * (x - .5) + .46 * (y - .5) / 2) + '%';
  track.style.setProperty('--order', index);
  for (let i = 0; i < 3; i++) track.append(document.createElement('i'));
  track.onclick = () => {
    const selected = track.getAttribute('aria-pressed') !== 'true';
    for (const other of tracks.children) other.setAttribute('aria-pressed', String(selected && other === track));
  };
  tracks.append(track);
}
tracks.hidden = false;
