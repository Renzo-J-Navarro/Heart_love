/*
  Corazón de partículas — Three.js + GSAP
  --------------------------------------------------------------
  Idea (la misma del video de referencia):
   1) Un <path> SVG define la silueta del corazón.
   2) Se muestrean puntos a lo largo de ese contorno con
      getPointAtLength(). Cada punto será una partícula.
   3) Cada partícula empieza en el CENTRO y viaja hasta su lugar
      en el corazón, con una duración aleatoria (2–5 s), un
      easing "power2.inOut" y un desfase progresivo a lo largo del
      contorno -> eso crea el "barrido" con el que se dibuja.
   4) Three.js dibuja todo como una nube de puntos (THREE.Points).
*/

// ---- Ajustes que puedes tocar ----------------------------------
const NUM_PARTICULAS = 6000;      // más = corazón más denso (y más pesado)
const ALTURA_MUNDO = 520;       // "tamaño" del corazón en pantalla
const DISPERSION_XY = 8;         // grosor difuso del contorno
const DISPERSION_Z = 45;        // profundidad (efecto 3D)
const BARRIDO_SEG = 3.0;       // cuánto tarda el desfase de un extremo a otro
const DUR_MIN = 2.0;       // duración mínima de vuelo de una partícula
const DUR_MAX = 5.0;       // duración máxima
const PAUSA_LOOP = 0.8;       // pausa antes de repetir
// ----------------------------------------------------------------

const container = document.getElementById('scene');

// --- Escena, cámara y render ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
    60, window.innerWidth / window.innerHeight, 1, 5000
);
camera.position.z = 900;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

// --- 1 y 2: muestrear el contorno del corazón desde el SVG ---
const path = document.querySelector('#heart-path');
const totalLength = path.getTotalLength();
const step = totalLength / NUM_PARTICULAS;

const targets = [];   // posición FINAL de cada partícula
for (let i = 0; i < totalLength; i += step) {
    const p = path.getPointAtLength(i);
    // en SVG la Y crece hacia abajo; en Three.js crece hacia arriba -> se invierte
    targets.push({ x: p.x, y: -p.y, frac: i / totalLength });
}

// Centrar el corazón en el origen y escalarlo al tamaño deseado
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
for (const t of targets) {
    minX = Math.min(minX, t.x); maxX = Math.max(maxX, t.x);
    minY = Math.min(minY, t.y); maxY = Math.max(maxY, t.y);
}
const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
const escala = ALTURA_MUNDO / (maxY - minY);

for (const t of targets) {
    t.x = (t.x - cx) * escala + (Math.random() - 0.5) * DISPERSION_XY;
    t.y = (t.y - cy) * escala + (Math.random() - 0.5) * DISPERSION_XY;
    t.z = (Math.random() - 0.5) * DISPERSION_Z;
}

// --- 4: construir la nube de puntos ---
// Estado ACTUAL de cada partícula (arranca en el centro)
const particulas = targets.map(() => ({ x: 0, y: 0, z: 0 }));

const positions = new Float32Array(particulas.length * 3);
const colors = new Float32Array(particulas.length * 3);

// Color: variaciones de rosa/magenta para que "brille"
const color = new THREE.Color();
for (let i = 0; i < particulas.length; i++) {
    const h = 0.92 + (Math.random() - 0.5) * 0.05;   // ~tono rosa/magenta
    const s = 0.9;
    const l = 0.55 + Math.random() * 0.15;
    color.setHSL(h % 1, s, l);
    colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
}

const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

const material = new THREE.PointsMaterial({
    size: 6,
    map: hacerTexturaCircular(),
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,   // brillo al encimarse
    sizeAttenuation: true,
});

const puntos = new THREE.Points(geometry, material);
scene.add(puntos);

// --- Escala responsive ---
// El corazón se adapta al ancho y alto disponibles.
function actualizarEscalaResponsive() {
    const ancho = window.innerWidth;
    const alto = window.innerHeight;

    const factorAncho = ancho / 720;
    const factorAlto = alto / 820;
    let escalaResponsive = Math.min(factorAncho, factorAlto);

    if (ancho <= 600) {
        escalaResponsive *= 0.88;
    } else if (ancho <= 900) {
        escalaResponsive *= 0.94;
    }

    escalaResponsive = Math.max(0.42, Math.min(1.35, escalaResponsive));

    puntos.scale.set(escalaResponsive, escalaResponsive, escalaResponsive);
}

actualizarEscalaResponsive();

// --- 3: animación (GSAP) ---
// Tiempos del mensaje (segundos)
const MSG_APARECE = 0.8;   // cuánto tarda en aparecer
const MSG_QUEDA = 2.2;   // cuánto se queda visible
const MSG_DESAPARECE = 0.7;

// (a) ARMAR: cada partícula viaja del centro a su lugar
const armar = gsap.timeline();
particulas.forEach((pt, idx) => {
    const t = targets[idx];
    armar.to(pt, {
        x: t.x, y: t.y, z: t.z,
        ease: 'power2.inOut',
        duration: gsap.utils.random(DUR_MIN, DUR_MAX),
    }, t.frac * BARRIDO_SEG);   // desfase: según su posición en el contorno
});
const finArmado = armar.duration();   // instante en que el corazón queda formado

// (b) DISPERSAR: las partículas regresan al centro
const dispersar = gsap.timeline();
particulas.forEach((pt, idx) => {
    dispersar.to(pt, {
        x: 0, y: 0, z: 0,
        ease: 'power2.in',
        duration: gsap.utils.random(1.2, 2.4),
    }, (1 - targets[idx].frac) * 1.2);
});

const mensaje = document.getElementById('mensaje');

// (c) LÍNEA DE TIEMPO MAESTRA que repite todo el ciclo
const master = gsap.timeline({ repeat: -1, repeatDelay: PAUSA_LOOP });
master.add(armar, 0);
// el mensaje aparece justo cuando el corazón termina de formarse
master.to(mensaje, { opacity: 1, duration: MSG_APARECE, ease: 'power2.out' }, finArmado - 0.25);
// ...se queda un momento y se desvanece
master.to(mensaje, { opacity: 0, duration: MSG_DESAPARECE, ease: 'power2.in' },
    finArmado - 0.25 + MSG_APARECE + MSG_QUEDA);
// y entonces las partículas se dispersan para reiniciar el ciclo
master.add(dispersar, finArmado - 0.25 + MSG_APARECE + MSG_QUEDA + MSG_DESAPARECE);

// --- Bucle de dibujo ---
function animate() {
    requestAnimationFrame(animate);

    const arr = geometry.attributes.position.array;
    for (let i = 0; i < particulas.length; i++) {
        arr[i * 3] = particulas[i].x;
        arr[i * 3 + 1] = particulas[i].y;
        arr[i * 3 + 2] = particulas[i].z;
    }
    geometry.attributes.position.needsUpdate = true;

    // leve balanceo para lucir la profundidad
    puntos.rotation.y = Math.sin(Date.now() * 0.0003) * 0.25;

    renderer.render(scene, camera);
}
animate();

// --- Responsivo ---
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);

    actualizarEscalaResponsive();
});

// --- Utilidad: textura circular suave para cada partícula ---
function hacerTexturaCircular() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0.0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.85)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    return tex;
}