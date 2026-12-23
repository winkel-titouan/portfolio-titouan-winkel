import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Valeurs animées par GSAP depuis la page. */
export interface BoosterState {
    /** Déchirure de la languette (0 = fermé, 1 = détachée) */
    tear: number;
    /** Envol de la languette une fois détachée (0 → 1) */
    fly: number;
    /** Mouvement au repos : flottement, balancement, suivi de la souris (1 = actif, 0 = de face) */
    idle: number;
    /** Survol du booster */
    hover: number;
    /** Secousse, en radians */
    shake: number;
    /** Chute du sachet vide (0 → 1) */
    drop: number;
}

// Dimensions du sachet en unités 3D
const W = 2;
const H = 3;
const CRIMP = 0.2; // bandes serties en haut et en bas
const CUT = H / 2 - 0.36; // hauteur de la ligne de déchirure
const SEG_X = 144;
const FOV = 28;

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Ligne de déchirure irrégulière : la même pour le corps et la languette, qui s'emboîtent donc parfaitement. */
const cutLine = (u: number) => CUT + 0.016 * Math.sin(u * 31) + 0.011 * Math.sin(u * 73 + 1);

/** Une face du sachet entre deux lignes horizontales. Tout est calculé : aucun modèle à télécharger. */
function createFace(side: 1 | -1, bottom: (u: number) => number, top: (u: number) => number, segY: number) {
    const geometry = new THREE.PlaneGeometry(1, 1, SEG_X, segY);
    const pos = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
        const col = i % (SEG_X + 1);
        const u = (col / SEG_X) * 2 - 1;
        const y = THREE.MathUtils.lerp(bottom(u), top(u), pos.getY(i) + 0.5);

        // Gonflement : nul sur les bords et les bandes serties, presque plat au centre (paquet de cartes)
        const t = clamp01((y + H / 2 - CRIMP) / (H - 2 * CRIMP));
        const swell = Math.pow(Math.sin(Math.PI * t), 0.45);
        const puff = Math.pow(1 - Math.pow(Math.abs(u), 2.6), 0.7) * swell;

        // Plis du plastique, plus marqués près des bandes serties
        const edge = Math.exp(-Math.min(t, 1 - t) * 9);
        const creases = Math.sin(u * 17 + Math.sin(u * 6 + side) * 2) * 0.03 * edge;
        const folds = Math.sin(u * 4 + y * 5 + side) * Math.sin(u * 7 - y * 3) * 0.012;
        // Stries verticales des bandes serties
        const ribs = t <= 0 || t >= 1 ? Math.cos(col * (Math.PI / 2)) * 0.012 : 0;

        pos.setXYZ(i, u * (W / 2) * (1 - 0.045 * swell), y, side * (0.2 * puff + (creases + folds) * puff) + ribs);
        uv.setXY(i, (u + 1) / 2, (y + H / 2) / H);
    }
    // Face arrière : on inverse les triangles pour que les normales pointent vers l'extérieur
    if (side < 0) {
        const index = geometry.index!;
        for (let i = 0; i < index.count; i += 3) {
            const a = index.getX(i);
            index.setX(i, index.getX(i + 1));
            index.setX(i + 1, a);
        }
    }
    geometry.computeVertexNormals();
    return geometry;
}

function loadImage(src: string) {
    return new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

/** Illustration imprimée sur le sachet, dessinée dans un canvas. */
async function createArtwork(count: number) {
    const [logo] = await Promise.all([
        loadImage("/logo_perso.svg"),
        document.fonts.load('400 100px "Russo One"').catch(() => {}),
    ]);

    const w = 768;
    const h = 1152;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;

    const bg = ctx.createLinearGradient(0, 0, w * 0.6, h);
    bg.addColorStop(0, "#d5b9ff");
    bg.addColorStop(0.45, "#a983e2");
    bg.addColorStop(1, "#5b21b6");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Rayons derrière le logo
    const cx = w / 2;
    const cy = h * 0.42;
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, h, a, a + Math.PI / 18);
        ctx.fill();
    }
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 400);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    if (logo) {
        const lw = 590;
        const lh = (lw * 341) / 1139;
        ctx.drawImage(logo, cx - lw / 2, cy - lh / 2, lw, lh);
    }

    // Bandeau noir incliné, comme les boutons du site
    ctx.save();
    ctx.translate(cx, h * 0.7);
    ctx.transform(1, 0, -0.2126, 1, 0, 0);
    ctx.fillStyle = "#d5b9ff";
    ctx.fillRect(-278, -58, 580, 140);
    ctx.fillStyle = "#0b0710";
    ctx.fillRect(-290, -70, 580, 140);
    ctx.restore();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff";
    ctx.font = '400 76px "Russo One", sans-serif';
    ctx.fillText("MES PROJETS", cx, h * 0.7 + 4, 520);
    ctx.font = '400 44px "Russo One", sans-serif';
    ctx.fillText(`${count} CARTE${count > 1 ? "S" : ""}`, cx, h * 0.825);

    // Bandes serties et ligne de déchirure
    const px = h / H;
    ctx.fillStyle = "rgba(11, 7, 16, 0.22)";
    ctx.fillRect(0, 0, w, CRIMP * px);
    ctx.fillRect(0, h - CRIMP * px, w, CRIMP * px);
    ctx.strokeStyle = "#0b0710";
    ctx.lineWidth = 5;
    ctx.setLineDash([20, 14]);
    ctx.beginPath();
    ctx.moveTo(0, (H / 2 - CUT) * px);
    ctx.lineTo(w, (H / 2 - CUT) * px);
    ctx.stroke();

    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

/**
 * @param target élément HTML dont le sachet prend exactement la place et la hauteur
 */
export async function createBoosterScene(canvas: HTMLCanvasElement, target: HTMLElement, state: BoosterState, count: number) {
    const artwork = await createArtwork(count);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.NeutralToneMapping;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.9;
    scene.environmentRotation.y = 1.2; // écarte le reflet du plafonnier quand le sachet est de face
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50);
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-3, 4, 5);
    scene.add(key);

    // Plastique métallisé aux reflets irisés
    const foil = { metalness: 0.4, roughness: 0.42, iridescence: 0.15, iridescenceIOR: 1.5, side: THREE.DoubleSide };
    const front = new THREE.MeshPhysicalMaterial({ ...foil, map: artwork });
    const back = new THREE.MeshPhysicalMaterial({ ...foil, color: 0x8b5fd0 });

    const pack = new THREE.Group();
    const strip = new THREE.Group();
    scene.add(pack);
    pack.add(strip);

    // Dents de scie du haut et du bas
    const teeth = (u: number) => (Math.round(((u + 1) / 2) * SEG_X) % 4 < 2 ? 0 : 0.03);
    const bottomEdge = (u: number) => -H / 2 + teeth(u);
    const topEdge = (u: number) => H / 2 - teeth(u);
    for (const side of [1, -1] as const) {
        const material = side > 0 ? front : back;
        pack.add(new THREE.Mesh(createFace(side, bottomEdge, cutLine, 72), material));
        strip.add(new THREE.Mesh(createFace(side, cutLine, topEdge, 12), material));
    }
    const stripMeshes = strip.children as THREE.Mesh<THREE.PlaneGeometry>[];
    const stripRest = stripMeshes.map((mesh) => mesh.geometry.attributes.position.array.slice());

    /** La languette s'enroule vers l'avant de gauche à droite, au fil de la déchirure. */
    let lastTear = 0;
    function bendStrip(tear: number) {
        if (tear === lastTear) return;
        lastTear = tear;
        const radius = 0.42;
        const tip = -W / 2 + tear * W * 1.02;
        stripMeshes.forEach((mesh, m) => {
            const rest = stripRest[m];
            const pos = mesh.geometry.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const x = rest[i * 3];
                const y = rest[i * 3 + 1];
                const z = rest[i * 3 + 2];
                const d = tip - x;
                if (d <= 0) {
                    pos.setXYZ(i, x, y, z);
                    continue;
                }
                const angle = Math.min(d / radius, 2.1);
                const straight = d - angle * radius;
                pos.setXYZ(
                    i,
                    tip - Math.sin(angle) * (radius - z) - Math.cos(angle) * straight,
                    y + d * 0.16,
                    radius - Math.cos(angle) * (radius - z) + Math.sin(angle) * straight,
                );
            }
            pos.needsUpdate = true;
            mesh.geometry.computeVertexNormals();
        });
    }

    // Cadrage : le sachet occupe exactement la place de `target` dans la page
    let centerX = 0;
    let centerY = 0;
    function resize() {
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height || !target.offsetHeight) return;
        const a = canvas.getBoundingClientRect();
        const b = target.getBoundingClientRect();
        const unit = H / b.height; // unités 3D par pixel
        centerX = (b.left + b.width / 2 - a.left - a.width / 2) * unit;
        centerY = -(b.top + b.height / 2 - a.top - a.height / 2) * unit;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.position.z = (height * unit) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
        camera.updateProjectionMatrix();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    observer.observe(target);
    resize();

    const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    const onPointer = (e: PointerEvent) => {
        const r = target.getBoundingClientRect();
        pointer.x = THREE.MathUtils.clamp((e.clientX - r.left - r.width / 2) / (r.width * 2), -1, 1);
        pointer.y = THREE.MathUtils.clamp((e.clientY - r.top - r.height / 2) / r.height, -1, 1);
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    function render() {
        const t = performance.now() / 1000;
        pointer.sx += (pointer.x - pointer.sx) * 0.08;
        pointer.sy += (pointer.y - pointer.sy) * 0.08;
        const { idle, hover, shake, fly } = state;
        const drop = smooth(clamp01(state.drop));

        pack.position.set(centerX, centerY + Math.sin(t * 1.6) * 0.05 * idle - drop * 1.6, 0);
        pack.rotation.set(
            (Math.sin(t * 1.1) * 0.05 + pointer.sy * 0.3) * idle + drop * 0.5,
            (Math.sin(t * 0.8) * 0.32 * (1 - hover * 0.6) + pointer.sx * 0.6) * idle,
            Math.sin(t * 1.3) * 0.025 * idle + shake - drop * 0.35,
        );
        pack.scale.setScalar(1 + hover * 0.05 * idle);

        bendStrip(state.tear);
        strip.visible = fly < 1;
        strip.position.set(fly * 1.5, fly * 0.9 - fly * fly * 0.7, fly * 0.8);
        strip.rotation.set(-fly * 1.2, 0, -fly * 1.5);
        strip.scale.setScalar(1 - fly * fly); // rétrécit avant d'atteindre le bord du canvas

        renderer.render(scene, camera);
    }

    // Compile les shaders en tâche de fond pour ne pas figer le scroll à la première image
    await renderer.compileAsync(scene, camera);
    render();

    return {
        start: () => renderer.setAnimationLoop(render),
        stop: () => renderer.setAnimationLoop(null),
        /** Libère toute la mémoire graphique : la scène ne sert plus une fois le booster ouvert. */
        dispose() {
            renderer.setAnimationLoop(null);
            observer.disconnect();
            window.removeEventListener("pointermove", onPointer);
            pack.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
            front.dispose();
            back.dispose();
            artwork.dispose();
            environment.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
        },
    };
}
