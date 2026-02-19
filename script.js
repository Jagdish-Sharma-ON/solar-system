// ════════════════════════════════════════════
//   SOLAR SYSTEM — script.js
// ════════════════════════════════════════════

// ── STARFIELD ──────────────────────────────
const starCanvas = document.getElementById('starfield');
const starCtx = starCanvas.getContext('2d');
let stars = [];

function initStars() {
  starCanvas.width  = window.innerWidth;
  starCanvas.height = window.innerHeight;
  stars = Array.from({ length: 380 }, () => ({
    x:     Math.random() * starCanvas.width,
    y:     Math.random() * starCanvas.height,
    r:     Math.random() * 1.5 + 0.2,
    alpha: Math.random() * 0.75 + 0.1,
    speed: Math.random() * 0.003 + 0.001,
    phase: Math.random() * Math.PI * 2,
    color: Math.random() > 0.9
      ? `hsl(${180 + Math.random()*60},80%,90%)`
      : 'white'
  }));
}

function animateStars(t) {
  starCtx.clearRect(0, 0, starCanvas.width, starCanvas.height);
  stars.forEach(s => {
    const a = s.alpha * (0.55 + 0.45 * Math.sin(t * s.speed + s.phase));
    starCtx.beginPath();
    starCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    starCtx.fillStyle = s.color === 'white'
      ? `rgba(255,255,255,${a})`
      : s.color.replace(')', `,${a})`).replace('hsl', 'hsla');
    starCtx.fill();
  });
  requestAnimationFrame(animateStars);
}

initStars();
requestAnimationFrame(animateStars);
window.addEventListener('resize', initStars);


// ── 3D SUN (WebGL via Canvas 2D sphere shading) ──────────────────────────────
const sunCanvas = document.getElementById('sun-canvas');
const sunCtx = sunCanvas.getContext('2d');
const SUN_SIZE = 220;  // logical px, matches CSS width/height
sunCanvas.width  = SUN_SIZE * 2; // 2x for retina
sunCanvas.height = SUN_SIZE * 2;

let sunTime = 0;
let noiseOffset = 0;

// Simple pseudo-noise for texture
function hash(x, y, seed) {
  let n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.3) * 43758.5453;
  return n - Math.floor(n);
}

function smoothNoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix,   iy,   seed);
  const b = hash(ix+1, iy,   seed);
  const c = hash(ix,   iy+1, seed);
  const d = hash(ix+1, iy+1, seed);
  return a + (b-a)*ux + (c-a)*uy + (d-a)*ux*uy - (d-b-c+a)*ux*uy;
}

function fbm(x, y, seed, octaves = 4) {
  let v = 0, amp = 0.5, freq = 1, max = 0;
  for (let i = 0; i < octaves; i++) {
    v += smoothNoise(x * freq, y * freq, seed + i) * amp;
    max += amp;
    amp *= 0.5;
    freq *= 2.2;
  }
  return v / max;
}

function drawSun3D(timestamp) {
  const W = sunCanvas.width;
  const H = sunCanvas.height;
  const cx = W / 2, cy = H / 2;
  const R  = W * 0.42; // sphere radius in canvas pixels

  sunCtx.clearRect(0, 0, W, H);
  sunTime = timestamp * 0.0003;
  noiseOffset = timestamp * 0.00008;

  // ── Build pixel-level 3D sphere ──
  const imgData = sunCtx.createImageData(W, H);
  const data = imgData.data;

  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const dx = px - cx;
      const dy = py - cy;
      const dist2 = dx * dx + dy * dy;
      if (dist2 > R * R) continue;

      // 3D surface normal on unit sphere
      const z = Math.sqrt(1 - dist2 / (R * R));
      const nx = dx / R;
      const ny = dy / R;
      const nz = z;

      // Spherical coordinates for texture mapping (with time rotation)
      const theta = Math.atan2(ny, nx) + noiseOffset * 2.5;
      const phi   = Math.acos(Math.max(-1, Math.min(1, nz)));

      // Diffuse + specular lighting: light from upper-left
      const lx = -0.45, ly = -0.55, lz = 0.7;
      const len = Math.sqrt(lx*lx+ly*ly+lz*lz);
      const diffuse  = Math.max(0, nx*(lx/len) + ny*(ly/len) + nz*(lz/len));
      const rimLight = Math.pow(1 - nz, 3) * 0.35; // warm rim

      // Specular highlight
      const rz = 2 * nz * (lz/len) - (lz/len);
      const specular = Math.pow(Math.max(0, rz), 18) * 0.7;

      // Surface texture via fBm
      const tx = (theta / (Math.PI * 2) + 1) * 4.5;
      const ty = (phi   / Math.PI)            * 4.5;
      const noise1 = fbm(tx + noiseOffset, ty, 1.0);
      const noise2 = fbm(tx * 2.1 - noiseOffset * 0.7, ty * 1.8, 3.5);
      const granule = fbm(tx * 5, ty * 5, 7.0 + noiseOffset) * 0.15;

      // Combine noises for surface variation
      const surface = noise1 * 0.6 + noise2 * 0.3 + granule;

      // Base color bands (core → corona)
      const coreFactor = Math.pow(nz, 1.6); // brighter at center face
      const edgeFactor = 1 - coreFactor;

      // Color: white-yellow core → orange mid → deep red edges
      let r = 255;
      let g = 200 - edgeFactor * 110 + surface * 35;
      let b = 60  - edgeFactor * 55  + surface * 15;

      // Hot spot granules
      if (surface > 0.62) {
        r = 255;
        g = Math.min(255, g + (surface - 0.62) * 280);
        b = Math.min(180, b + (surface - 0.62) * 180);
      }

      // Darken limb (limb darkening effect)
      const limb = Math.pow(nz, 0.4);
      r *= limb;
      g *= limb;
      b *= limb;

      // Diffuse lighting
      const light = 0.35 + diffuse * 0.65 + rimLight;
      r = Math.min(255, r * light + specular * 255);
      g = Math.min(255, g * light + specular * 220);
      b = Math.min(255, b * light + specular * 80);

      const idx = (py * W + px) * 4;
      data[idx]   = r;
      data[idx+1] = g;
      data[idx+2] = b;
      data[idx+3] = 255;
    }
  }

  sunCtx.putImageData(imgData, 0, 0);

  // ── Soft atmospheric corona overlay ──
  const corona = sunCtx.createRadialGradient(cx, cy, R * 0.78, cx, cy, R * 1.05);
  corona.addColorStop(0,   'rgba(255,180,0,0.18)');
  corona.addColorStop(0.5, 'rgba(255,100,0,0.08)');
  corona.addColorStop(1,   'rgba(255,60,0,0)');
  sunCtx.fillStyle = corona;
  sunCtx.beginPath();
  sunCtx.arc(cx, cy, R * 1.05, 0, Math.PI * 2);
  sunCtx.fill();

  requestAnimationFrame(drawSun3D);
}

requestAnimationFrame(drawSun3D);

// Sun click → open modal
sunCanvas.addEventListener('click', () => openModal('sun'));
sunCanvas.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openModal('sun'); });


// ── PLANET & SUN DATA ──────────────────────────────
const bodies = {
  sun: {
    name: 'The Sun',
    subtitle: 'G-Type Main-Sequence Star · Center of the Solar System',
    color: 'radial-gradient(circle at 35% 35%, #fff7a0, #ffcc00 40%, #ff6b00 75%, #b83200)',
    description: 'The Sun is the star at the heart of our Solar System. A nearly perfect sphere of hot plasma, it generates energy through nuclear fusion, converting hydrogen into helium and releasing the light and heat that makes life possible on Earth.',
    stats: [
      { label: 'Type',         value: 'G2V Star' },
      { label: 'Age',          value: '4.6 billion yrs' },
      { label: 'Diameter',     value: '1,392,700 km' },
      { label: 'Surface Temp', value: '5,778 K' },
      { label: 'Core Temp',    value: '15,000,000 K' },
      { label: 'Mass',         value: '1.989 × 10³⁰ kg' },
      { label: 'Rotation',     value: '25–35 days' },
      { label: 'Luminosity',   value: '3.828 × 10²⁶ W' }
    ],
    fact: 'About 1.3 million Earths could fit inside the Sun. It contains 99.86% of all mass in the entire Solar System, and its light takes just 8 minutes and 20 seconds to reach Earth.'
  }
};

const planets = [
  {
    id: 'mercury', name: 'Mercury', subtitle: 'Terrestrial Planet · 1st from Sun',
    size: 16,
    color: 'radial-gradient(circle at 35% 30%, #c8b89a, #9e8c7a 50%, #6e5f50)',
    orbitAU: '0.39 AU', elevation: 30,
    description: "Mercury is the smallest planet and closest to the Sun. Its surface is covered with craters, resembling the Moon. Despite being closest to the Sun, it's not the hottest planet — that title belongs to Venus, thanks to Mercury's lack of atmosphere to retain heat.",
    stats: [
      { label: 'Diameter',    value: '4,879 km' },
      { label: 'Day length',  value: '59 Earth days' },
      { label: 'Year length', value: '88 Earth days' },
      { label: 'Moons',       value: '0' },
      { label: 'Avg Temp',    value: '167°C' },
      { label: 'Gravity',     value: '3.7 m/s²' },
      { label: 'Distance',    value: '0.39 AU' },
      { label: 'Atmosphere',  value: 'Minimal' }
    ],
    fact: 'Mercury has the most extreme temperature swings in the Solar System — ranging from –180°C at night to 430°C during the day. A year on Mercury lasts only 88 Earth days.'
  },
  {
    id: 'venus', name: 'Venus', subtitle: 'Terrestrial Planet · 2nd from Sun',
    size: 26,
    color: 'radial-gradient(circle at 35% 30%, #f5e6b0, #e8c44a 45%, #c9883a)',
    orbitAU: '0.72 AU', elevation: 45,
    description: "Venus is often called Earth's twin due to its similar size and mass, but it's a hellish world shrouded in thick clouds of sulfuric acid. Its runaway greenhouse effect makes it the hottest planet, with surface temperatures hot enough to melt lead.",
    stats: [
      { label: 'Diameter',    value: '12,104 km' },
      { label: 'Day length',  value: '243 Earth days' },
      { label: 'Year length', value: '225 Earth days' },
      { label: 'Moons',       value: '0' },
      { label: 'Avg Temp',    value: '464°C' },
      { label: 'Gravity',     value: '8.87 m/s²' },
      { label: 'Distance',    value: '0.72 AU' },
      { label: 'Atmosphere',  value: '96% CO₂' }
    ],
    fact: 'Venus rotates so slowly — and backwards — that a day on Venus is longer than its year. The Sun rises in the west and sets in the east on Venus.'
  },
  {
    id: 'earth', name: 'Earth', subtitle: 'Terrestrial Planet · 3rd from Sun',
    size: 28,
    color: 'radial-gradient(circle at 35% 30%, #b8e0ff, #4a90d9 40%, #2a6099 65%, #1a8c4e)',
    orbitAU: '1.00 AU', elevation: 50,
    description: "Earth is our home — the only known world to harbor life. Covered 71% by liquid water oceans and wrapped in a life-sustaining atmosphere, Earth's tectonic activity, magnetic field, and just-right distance from the Sun create the perfect conditions for an astonishing diversity of life.",
    stats: [
      { label: 'Diameter',    value: '12,742 km' },
      { label: 'Day length',  value: '24 hours' },
      { label: 'Year length', value: '365.25 days' },
      { label: 'Moons',       value: '1' },
      { label: 'Avg Temp',    value: '15°C' },
      { label: 'Gravity',     value: '9.81 m/s²' },
      { label: 'Distance',    value: '1.00 AU' },
      { label: 'Atmosphere',  value: '78% N₂, 21% O₂' }
    ],
    fact: "Earth is the densest planet in the Solar System. The Moon is thought to have formed from the debris of a Mars-sized object called Theia that collided with early Earth about 4.5 billion years ago."
  },
  {
    id: 'mars', name: 'Mars', subtitle: 'Terrestrial Planet · 4th from Sun',
    size: 22,
    color: 'radial-gradient(circle at 35% 30%, #d47a5a, #c1440e 50%, #8b2500)',
    orbitAU: '1.52 AU', elevation: 40,
    description: "Mars, the Red Planet, has captivated humanity for centuries. Its rust-colored surface, caused by iron oxide, hosts the tallest volcano and deepest canyon in the Solar System. Scientists believe Mars once had liquid water flowing on its surface — and may still have liquid water underground.",
    stats: [
      { label: 'Diameter',    value: '6,779 km' },
      { label: 'Day length',  value: '24.6 hours' },
      { label: 'Year length', value: '687 Earth days' },
      { label: 'Moons',       value: '2' },
      { label: 'Avg Temp',    value: '–65°C' },
      { label: 'Gravity',     value: '3.72 m/s²' },
      { label: 'Distance',    value: '1.52 AU' },
      { label: 'Atmosphere',  value: '95% CO₂' }
    ],
    fact: "Olympus Mons on Mars is the tallest volcano in the Solar System at 21 km high — nearly 3× the height of Mt. Everest. The Valles Marineris canyon stretches 4,000 km — as wide as the United States."
  },
  {
    id: 'jupiter', name: 'Jupiter', subtitle: 'Gas Giant · 5th from Sun',
    size: 72,
    color: 'radial-gradient(circle at 35% 30%, #e8d5b0, #c9a96e 35%, #b87333 55%, #8b5e3c 75%, #6b3e26)',
    orbitAU: '5.20 AU', elevation: 110,
    description: "Jupiter is the largest planet — so massive that all other planets could fit inside it with room to spare. Its iconic Great Red Spot is a storm that has raged for over 350 years. Jupiter acts as the Solar System's vacuum cleaner, its gravity deflecting many would-be asteroid threats away from the inner planets.",
    stats: [
      { label: 'Diameter',    value: '139,820 km' },
      { label: 'Day length',  value: '9.9 hours' },
      { label: 'Year length', value: '11.9 Earth yrs' },
      { label: 'Moons',       value: '95' },
      { label: 'Avg Temp',    value: '–110°C' },
      { label: 'Gravity',     value: '24.79 m/s²' },
      { label: 'Distance',    value: '5.20 AU' },
      { label: 'Atmosphere',  value: 'H₂ & He' }
    ],
    fact: "Jupiter's Great Red Spot is a storm larger than Earth that has been observed for at least 350 years. The four largest of its 95 known moons — Io, Europa, Ganymede, and Callisto — were discovered by Galileo in 1610."
  },
  {
    id: 'saturn', name: 'Saturn', subtitle: 'Gas Giant · 6th from Sun',
    size: 62,
    color: 'radial-gradient(circle at 35% 30%, #f0e0a0, #d4b86a 40%, #b8945a 65%, #9a7545)',
    orbitAU: '9.58 AU', elevation: 95, hasRings: true,
    description: "Saturn is the jewel of the Solar System, renowned for its stunning ring system — made mostly of ice and rock. Despite its massive size, Saturn is the least dense planet; it would float if you could find an ocean large enough. Its rings span hundreds of thousands of kilometers but are less than a kilometer thick.",
    stats: [
      { label: 'Diameter',    value: '116,460 km' },
      { label: 'Day length',  value: '10.7 hours' },
      { label: 'Year length', value: '29.5 Earth yrs' },
      { label: 'Moons',       value: '146' },
      { label: 'Avg Temp',    value: '–140°C' },
      { label: 'Gravity',     value: '10.44 m/s²' },
      { label: 'Distance',    value: '9.58 AU' },
      { label: 'Density',     value: '0.687 g/cm³' }
    ],
    fact: "Saturn is the only planet in the Solar System less dense than water — it would actually float in a hypothetical giant ocean. Its moon Titan has a thick atmosphere and lakes of liquid methane on its surface."
  },
  {
    id: 'uranus', name: 'Uranus', subtitle: 'Ice Giant · 7th from Sun',
    size: 42,
    color: 'radial-gradient(circle at 35% 30%, #c0f0f0, #7bcfcf 40%, #4aacb0 65%, #2a8a8f)',
    orbitAU: '19.2 AU', elevation: 65,
    description: "Uranus is an ice giant with a strikingly blue-green color caused by methane in its atmosphere. The most peculiar thing about Uranus is that it rotates on its side — its axis tilts 98°, meaning it essentially rolls along its orbital path. This creates extreme seasonal swings, with each pole experiencing 42 years of continuous sunlight followed by 42 years of darkness.",
    stats: [
      { label: 'Diameter',    value: '50,724 km' },
      { label: 'Day length',  value: '17.2 hours' },
      { label: 'Year length', value: '84 Earth yrs' },
      { label: 'Moons',       value: '28' },
      { label: 'Avg Temp',    value: '–195°C' },
      { label: 'Gravity',     value: '8.87 m/s²' },
      { label: 'Distance',    value: '19.2 AU' },
      { label: 'Axial Tilt',  value: '97.8°' }
    ],
    fact: "Uranus is the coldest planetary atmosphere in the Solar System at –224°C — even colder than Neptune, despite being closer to the Sun. All 28 of its known moons are named after characters from Shakespeare and Alexander Pope."
  },
  {
    id: 'neptune', name: 'Neptune', subtitle: 'Ice Giant · 8th from Sun',
    size: 40,
    color: 'radial-gradient(circle at 35% 30%, #7090e0, #3060c0 40%, #1a3a99 65%, #0d2070)',
    orbitAU: '30.1 AU', elevation: 62,
    description: "Neptune is the farthest planet from the Sun and one of the windiest places in the Solar System. Its deep blue color comes from methane in its atmosphere. Neptune has the strongest sustained winds of any planet, reaching speeds of 2,100 km/h. Its largest moon, Triton, orbits backwards and is likely a captured Kuiper Belt object.",
    stats: [
      { label: 'Diameter',    value: '49,244 km' },
      { label: 'Day length',  value: '16.1 hours' },
      { label: 'Year length', value: '164.8 Earth yrs' },
      { label: 'Moons',       value: '16' },
      { label: 'Avg Temp',    value: '–200°C' },
      { label: 'Gravity',     value: '11.15 m/s²' },
      { label: 'Distance',    value: '30.1 AU' },
      { label: 'Wind Speed',  value: '2,100 km/h' }
    ],
    fact: "Neptune was the first planet found through mathematical prediction rather than observation. One Neptune year lasts 164.8 Earth years — since its discovery in 1846, it has completed less than two full orbits around the Sun!"
  }
];

// Merge planets into bodies lookup
planets.forEach(p => { bodies[p.id] = p; });


// ── RENDER PLANET SLOTS ─────────────────────────────
const track = document.getElementById('orbit-track');

planets.forEach((p, i) => {
  const slot = document.createElement('div');
  slot.className = 'planet-slot';
  slot.setAttribute('data-id', p.id);
  slot.setAttribute('role', 'button');
  slot.setAttribute('tabindex', '0');
  slot.setAttribute('aria-label', p.name);

  const elev = p.elevation;

  // Float keyframe per planet
  const kf = document.createElement('style');
  kf.textContent = `@keyframes pFloat${i} {
    0%,100%{transform:translateY(0px)} 50%{transform:translateY(-6px)}
  }`;
  document.head.appendChild(kf);

  const body = document.createElement('div');
  body.className = 'planet-body';
  body.style.cssText = `
    width: ${p.size}px;
    height: ${p.size}px;
    background: ${p.color};
    box-shadow: inset -${Math.round(p.size*0.12)}px -${Math.round(p.size*0.1)}px ${Math.round(p.size*0.35)}px rgba(0,0,0,0.55),
                0 0 ${Math.round(p.size*0.35)}px rgba(255,255,255,0.05);
    margin-bottom: ${elev}px;
    animation: pFloat${i} ${3.2 + i * 0.45}s ease-in-out infinite;
  `;

  if (p.hasRings) {
    const ring = document.createElement('div');
    ring.className = 'planet-ring';
    ring.style.width  = `${p.size * 2.1}px`;
    ring.style.height = `${p.size * 0.55}px`;
    body.appendChild(ring);
  }

  const line = document.createElement('div');
  line.className = 'planet-line';
  line.style.height = `${elev}px`;

  const name = document.createElement('div');
  name.className = 'planet-name';
  name.textContent = p.name;

  const dist = document.createElement('div');
  dist.className = 'orbit-dist';
  dist.textContent = p.orbitAU;

  slot.appendChild(body);
  slot.appendChild(line);
  slot.appendChild(name);
  slot.appendChild(dist);
  track.appendChild(slot);
});


// ── MODAL LOGIC ─────────────────────────────────────
const overlay      = document.getElementById('modal-overlay');
const modalName    = document.getElementById('modal-name');
const modalSub     = document.getElementById('modal-subtitle-text');
const modalDesc    = document.getElementById('modal-description');
const modalStats   = document.getElementById('modal-stats');
const modalFact    = document.getElementById('modal-funfact-text');
const modalIcon    = document.getElementById('modal-planet-icon');

function openModal(id) {
  const d = bodies[id];
  if (!d) return;

  modalName.textContent = d.name;
  modalSub.textContent  = d.subtitle;
  modalDesc.textContent = d.description;
  modalIcon.style.cssText = `
    width: 64px; height: 64px; border-radius: 50%;
    background: ${d.color};
    box-shadow: inset -4px -4px 10px rgba(0,0,0,0.5), 0 0 14px rgba(255,180,0,0.2);
  `;

  modalStats.innerHTML = d.stats.map(s => `
    <div class="stat-card">
      <div class="stat-label">${s.label}</div>
      <div class="stat-value">${s.value}</div>
    </div>
  `).join('');

  modalFact.textContent = d.fact;
  overlay.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  overlay.classList.remove('active');
  document.body.style.overflow = '';
}

// Planet click/keyboard
document.querySelectorAll('.planet-slot').forEach(el => {
  el.addEventListener('click', () => openModal(el.dataset.id));
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') openModal(el.dataset.id);
  });
});

// Close modal
document.getElementById('modal-close').addEventListener('click', closeModal);
overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
