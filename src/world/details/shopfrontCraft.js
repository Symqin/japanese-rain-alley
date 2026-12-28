import * as THREE from 'three';
import { CROSS_SOUTH_Z, EAST_AVE_X } from '../../townMap.js';
import { createRng } from '../../roadPath.js';

// =============================================================================
// GEOMETRY & MATERIAL HELPERS
// =============================================================================

class CatenaryCurve extends THREE.Curve {
  constructor(p0, p1, sag) {
    super();
    this.p0 = p0.clone();
    this.p1 = p1.clone();
    this.sag = sag;
  }

  getPoint(t, target = new THREE.Vector3()) {
    target.lerpVectors(this.p0, this.p1, t);
    target.y -= 4 * this.sag * t * (1 - t);
    return target;
  }
}

function makeTiledMat(texSet, rx, ry, extra = {}) {
  const clone = (t) => {
    if (!t) return null;
    const c = t.clone();
    c.wrapS = THREE.RepeatWrapping;
    c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return c;
  };
  return new THREE.MeshStandardMaterial({
    map: clone(texSet?.map),
    roughnessMap: clone(texSet?.roughnessMap),
    normalMap: clone(texSet?.normalMap),
    roughness: 0.88,
    metalness: 0.04,
    ...extra,
  });
}

function makeCanvasTexture(width, height, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

// =============================================================================
// PROCEDURAL CANVAS ARTWORKS
// =============================================================================

/**
 * Procedural Japanese A-frame menu board (tate-kanban) textures:
 * 6 distinct authentic street-food & cafe themes with custom illustrations & kanji.
 */
function createMenuBoardTexture(theme) {
  return makeCanvasTexture(256, 384, (ctx, w, h) => {
    if (theme === 'izakaya') {
      // Warm dark timber & washi paper izakaya menu
      ctx.fillStyle = '#241a16';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f3e5c8';
      ctx.fillRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = '#7c241c';
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, w - 40, h - 40);

      // Header crimson banner
      ctx.fillStyle = '#9e261d';
      ctx.fillRect(26, 26, w - 52, 58);
      ctx.fillStyle = '#fff5df';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('居酒屋 呑み処', w * 0.5, 55);

      // Stylized frothy beer mug (left)
      ctx.fillStyle = '#d98a1e';
      drawRoundedRect(ctx, 42, 134, 54, 72, 6);
      ctx.fill();
      ctx.strokeStyle = '#6b3e0d';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Mug handle
      ctx.beginPath();
      ctx.arc(98, 168, 15, -Math.PI * 0.48, Math.PI * 0.48);
      ctx.stroke();
      // Beer foam top
      ctx.fillStyle = '#fffaf0';
      for (const [fx, fy, fr] of [[52, 132, 12], [69, 128, 15], [86, 133, 12]]) {
        ctx.beginPath();
        ctx.arc(fx, fy, fr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stylized yakitori skewers on dark ceramic plate (right)
      ctx.fillStyle = '#2a2d36';
      ctx.beginPath();
      ctx.ellipse(174, 198, 48, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let s = 0; s < 2; s++) {
        const sx = 148 + s * 22;
        ctx.strokeStyle = '#b98f56';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx - 6, 198);
        ctx.lineTo(sx + 26, 122);
        ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const t = 0.25 + k * 0.2;
          const kx = sx - 6 + 32 * t;
          const ky = 198 - 76 * t;
          ctx.fillStyle = k % 2 === 0 ? '#7e3b1b' : '#4a7a34';
          ctx.beginPath();
          ctx.ellipse(kx, ky, 9, 6, -0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Menu items & prices
      ctx.fillStyle = '#241814';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('・炭火焼鳥', 38, 250);
      ctx.fillText('・生ビール', 38, 286);
      ctx.fillText('・特製もつ煮', 38, 322);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#a3261d';
      ctx.fillText('¥380', 218, 250);
      ctx.fillText('¥480', 218, 286);
      ctx.fillText('¥520', 218, 322);

      // Red hanko seal
      ctx.fillStyle = '#b82820';
      ctx.fillRect(188, 336, 26, 22);
      ctx.fillStyle = '#fff5df';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('営', 201, 347);
    } else if (theme === 'ramen') {
      // Bold vermilion & warm cream ramen board
      ctx.fillStyle = '#b8261c';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fbf0d8';
      ctx.fillRect(14, 78, w - 28, h - 94);

      ctx.fillStyle = '#fff7e2';
      ctx.font = 'bold 36px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('中華そば', w * 0.5, 42);

      // Steaming ramen bowl illustration
      // Rising steam curls
      ctx.strokeStyle = 'rgba(180, 145, 110, 0.72)';
      ctx.lineWidth = 4;
      for (const sx of [92, 128, 164]) {
        ctx.beginPath();
        ctx.moveTo(sx, 140);
        ctx.bezierCurveTo(sx - 10, 124, sx + 10, 112, sx - 4, 96);
        ctx.stroke();
      }
      // Broth & bowl rim
      ctx.fillStyle = '#d48d2b';
      ctx.beginPath();
      ctx.ellipse(128, 174, 74, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      // Noodles hint
      ctx.strokeStyle = '#f2c968';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(118 + i * 6, 174, 24 + i * 4, 0.2, 1.8);
        ctx.stroke();
      }
      // Chashu slice
      ctx.fillStyle = '#7e3c22';
      ctx.beginPath();
      ctx.ellipse(92, 168, 22, 13, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // Narutomaki fishcake with pink spiral
      ctx.fillStyle = '#fff9f2';
      ctx.beginPath();
      ctx.arc(154, 166, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e56484';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(154, 166, 7, 0, Math.PI * 1.65);
      ctx.stroke();
      // Green negi scallions
      ctx.fillStyle = '#3d8a3b';
      for (const [nx, ny] of [[122, 162], [130, 170], [116, 173], [136, 162]]) {
        ctx.beginPath();
        ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Dark red/black ramen bowl body
      ctx.fillStyle = '#1f1c1e';
      ctx.beginPath();
      ctx.arc(128, 178, 76, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#c83424';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(56, 194);
      ctx.lineTo(200, 194);
      ctx.stroke();
      // Chopsticks across bowl
      ctx.strokeStyle = '#5c341a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(64, 152);
      ctx.lineTo(212, 138);
      ctx.moveTo(64, 160);
      ctx.lineTo(212, 150);
      ctx.stroke();

      // Bold Kanji & price
      ctx.fillStyle = '#201816';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('ラーメン', w * 0.5, 290);
      ctx.fillStyle = '#b8261c';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('濃厚味噌  ¥850', w * 0.5, 330);
      ctx.fillStyle = '#4c3e32';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('替玉・餃子あり', w * 0.5, 356);
    } else if (theme === 'coffee') {
      // Kissaten warm espresso chalkboard style
      ctx.fillStyle = '#2b2019';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d4a35a';
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = 'rgba(212,163,90,0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(22, 22, w - 44, h - 44);

      ctx.fillStyle = '#f8e6c2';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('純喫茶 珈琲', w * 0.5, 58);

      ctx.fillStyle = '#d4a35a';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('HAND DRIP COFFEE', w * 0.5, 88);

      // Steaming porcelain coffee cup & saucer
      ctx.strokeStyle = 'rgba(248,230,194,0.75)';
      ctx.lineWidth = 3.5;
      for (const sx of [108, 128, 148]) {
        ctx.beginPath();
        ctx.moveTo(sx, 148);
        ctx.bezierCurveTo(sx - 8, 132, sx + 8, 120, sx - 2, 106);
        ctx.stroke();
      }
      // Saucer
      ctx.fillStyle = '#e7dcc8';
      ctx.beginPath();
      ctx.ellipse(128, 222, 66, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cup body
      ctx.fillStyle = '#f5efe2';
      ctx.beginPath();
      ctx.moveTo(86, 160);
      ctx.lineTo(170, 160);
      ctx.quadraticCurveTo(166, 218, 128, 220);
      ctx.quadraticCurveTo(90, 218, 86, 160);
      ctx.closePath();
      ctx.fill();
      // Handle
      ctx.strokeStyle = '#f5efe2';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(170, 184, 15, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      // Coffee surface
      ctx.fillStyle = '#4a2612';
      ctx.beginPath();
      ctx.ellipse(128, 161, 39, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Chalkboard menu copy
      ctx.fillStyle = '#fff0d2';
      ctx.font = 'bold 23px sans-serif';
      ctx.fillText('ブレンド珈琲  ¥480', w * 0.5, 272);
      ctx.fillText('モーニング  ¥550', w * 0.5, 308);
      ctx.fillStyle = '#e0b068';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('自家製プリン・トースト', w * 0.5, 344);
    } else if (theme === 'konbini') {
      // Crisp bright Konbini Cafe / Oden promo A-frame
      ctx.fillStyle = '#f5f8fa';
      ctx.fillRect(0, 0, w, h);
      // Signature tri-color header stripes matching ROJI MART 24H
      ctx.fillStyle = '#148554';
      ctx.fillRect(0, 0, w, 18);
      ctx.fillStyle = '#f2871d';
      ctx.fillRect(0, 22, w, 14);
      ctx.fillStyle = '#1e6ec7';
      ctx.fillRect(0, 40, w, 16);

      ctx.fillStyle = '#192634';
      ctx.font = 'bold 27px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('淹れたてカフェ', w * 0.5, 84);

      // Takeout hot coffee cup (left)
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#2a3746';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(46, 134);
      ctx.lineTo(106, 134);
      ctx.lineTo(98, 226);
      ctx.lineTo(54, 226);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Kraft sleeve
      ctx.fillStyle = '#c48d52';
      ctx.fillRect(50, 164, 52, 34);
      // Cup lid
      ctx.fillStyle = '#25313e';
      drawRoundedRect(ctx, 40, 122, 72, 14, 4);
      ctx.fill();

      // Warm Japanese Oden skewer (right)
      ctx.strokeStyle = '#a87d44';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(182, 232);
      ctx.lineTo(182, 114);
      ctx.stroke();
      // Konnyaku triangle
      ctx.fillStyle = '#6c7278';
      ctx.beginPath();
      ctx.moveTo(182, 120);
      ctx.lineTo(206, 152);
      ctx.lineTo(158, 152);
      ctx.closePath();
      ctx.fill();
      // Daikon radish disc
      ctx.fillStyle = '#f0ddb2';
      drawRoundedRect(ctx, 158, 156, 48, 26, 6);
      ctx.fill();
      ctx.strokeStyle = '#c4a66a';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Boiled egg
      ctx.fillStyle = '#d9b578';
      ctx.beginPath();
      ctx.ellipse(182, 204, 20, 15, 0, 0, Math.PI * 2);
      ctx.fill();

      // Price pills
      ctx.fillStyle = '#148554';
      drawRoundedRect(ctx, 26, 254, w - 52, 46, 10);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 25px sans-serif';
      ctx.fillText('HOT / ICE  ¥120', w * 0.5, 278);

      ctx.fillStyle = '#e86820';
      drawRoundedRect(ctx, 26, 312, w - 52, 46, 10);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('あったかおでん  ¥110~', w * 0.5, 336);
    } else if (theme === 'udon') {
      // Indigo & cream traditional Udon/Tempura board
      ctx.fillStyle = '#1c2f4f';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f6eedc';
      ctx.fillRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = '#1c2f4f';
      ctx.lineWidth = 4;
      ctx.strokeRect(22, 22, w - 44, h - 44);

      ctx.fillStyle = '#1c2f4f';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('手打ちうどん', w * 0.5, 60);

      // Ceramic bowl + wavy thick udon + tempura ebi
      ctx.fillStyle = '#25395c';
      ctx.beginPath();
      ctx.arc(128, 174, 70, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c89b52';
      ctx.beginPath();
      ctx.ellipse(128, 174, 68, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      // Thick white udon strokes
      ctx.strokeStyle = '#fffbf0';
      ctx.lineWidth = 6;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(82, 168 + i * 8);
        ctx.quadraticCurveTo(128, 156 + i * 8, 172, 170 + i * 6);
        ctx.stroke();
      }
      // Golden crispy tempura shrimp
      ctx.fillStyle = '#e09d32';
      ctx.beginPath();
      ctx.ellipse(134, 152, 34, 12, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d4482a';
      ctx.beginPath();
      ctx.moveTo(164, 144);
      ctx.lineTo(182, 134);
      ctx.lineTo(176, 154);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1c2f4f';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('天ぷらうどん', w * 0.5, 282);
      ctx.fillStyle = '#b43020';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('¥780', w * 0.5, 322);
      ctx.fillStyle = '#3b4a62';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('打ちたて・揚げたて', w * 0.5, 352);
    } else {
      // Bakery & Wagashi warm matcha/dango board
      ctx.fillStyle = '#f8eedc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#9c4e28';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, w - 20, h - 20);

      ctx.fillStyle = '#8a3e1c';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('焼きたてパン', w * 0.5, 52);
      ctx.fillStyle = '#3d6e36';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('・和菓子・抹茶・', w * 0.5, 86);

      // Golden melonpan (left)
      ctx.fillStyle = '#df9c44';
      ctx.beginPath();
      ctx.arc(88, 176, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b87224';
      ctx.lineWidth = 2.5;
      for (let d = -24; d <= 24; d += 16) {
        ctx.beginPath();
        ctx.moveTo(56, 176 + d);
        ctx.lineTo(120, 176 + d);
        ctx.moveTo(88 + d, 144);
        ctx.lineTo(88 + d, 208);
        ctx.stroke();
      }

      // Hanami tri-color dango skewer (right)
      ctx.strokeStyle = '#9b7444';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(160, 224);
      ctx.lineTo(192, 126);
      ctx.stroke();
      const dango = [
        { x: 186, y: 144, col: '#f2a2b8' },
        { x: 178, y: 168, col: '#fffdf6' },
        { x: 170, y: 192, col: '#76b05c' },
      ];
      for (const b of dango) {
        ctx.fillStyle = b.col;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(60,40,25,0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.fillStyle = '#4a2c1c';
      ctx.font = 'bold 23px sans-serif';
      ctx.fillText('メロンパン  ¥220', w * 0.5, 276);
      ctx.fillText('三色だんご  ¥180', w * 0.5, 314);
      ctx.fillStyle = '#3d6e36';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('お持ち帰り歓迎', w * 0.5, 348);
    }
  });
}

/**
 * Ribbed paper chochin lantern texture with horizontal bamboo hoops & dual kanji.
 */
function createChochinTexture(isRed, kanjiFront, kanjiBack) {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (isRed) {
      grad.addColorStop(0.0, '#961914');
      grad.addColorStop(0.22, '#d83022');
      grad.addColorStop(0.5, '#e8442a');
      grad.addColorStop(0.78, '#d42c1e');
      grad.addColorStop(1.0, '#8c1712');
    } else {
      grad.addColorStop(0.0, '#d89b44');
      grad.addColorStop(0.2, '#f9d88c');
      grad.addColorStop(0.5, '#fff0c4');
      grad.addColorStop(0.8, '#f6d080');
      grad.addColorStop(1.0, '#cc8e3a');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal bamboo rib lines
    ctx.strokeStyle = isRed ? 'rgba(60, 8, 4, 0.34)' : 'rgba(130, 84, 24, 0.28)';
    ctx.lineWidth = 1.6;
    for (let y = 10; y < h; y += 11) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Gold/red trim bands near top & bottom collar
    ctx.fillStyle = isRed ? '#f2c45a' : '#c22a1e';
    ctx.fillRect(0, 7, w, 4);
    ctx.fillRect(0, h - 11, w, 4);

    // Bold brush calligraphy on front & back faces of the cylindrical UV
    ctx.fillStyle = isRed ? '#fff6de' : '#241812';
    ctx.font = 'bold 42px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(kanjiFront, w * 0.25, h * 0.52);
    ctx.fillText(kanjiBack, w * 0.75, h * 0.52);
  });
}

/**
 * Classic Japanese Red Pillar Postbox (yubin posuto) wraparound chest texture
 * featuring the crisp white 〒 emblem and collection schedule card.
 */
function createPostboxBodyTexture() {
  return makeCanvasTexture(512, 256, (ctx, w, h) => {
    // Rich lacquered Japan Post crimson red
    ctx.fillStyle = '#c41e1a';
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical cast-iron sheen & rain-weathered lower shading
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.08)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.0)');
    g.addColorStop(1, 'rgba(30,6,4,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Front face centered at u = 0.25 (x = 128) — aligns with +Z when rotated cleanly
    const cx = w * 0.25;

    // White border stripe near top
    ctx.fillStyle = 'rgba(255,255,255,0.90)';
    ctx.fillRect(0, 12, w, 5);

    // Iconic bold white Japanese postal mark 〒
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 28, 34, 56, 9);
    ctx.fillRect(cx - 28, 52, 56, 8);
    ctx.fillRect(cx - 5, 52, 10, 46);

    // Small crisp "POST 郵便" text
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('郵 便  POST', cx, 118);

    // Authentic enameled white pickup timetable card (集荷時刻)
    ctx.fillStyle = '#f4f6f8';
    drawRoundedRect(ctx, cx - 44, 140, 88, 86, 4);
    ctx.fill();
    ctx.fillStyle = '#1b3d7a';
    ctx.fillRect(cx - 44, 140, 88, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('集荷時刻', cx, 152);
    ctx.fillStyle = '#1b2028';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('10:30  14:15', cx, 178);
    ctx.fillText('17:20  19:00', cx, 198);
    ctx.fillStyle = '#c41e1a';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('路地町郵便局', cx, 216);

    // Back-side subtle secondary 〒 mark at u = 0.75
    const bx = w * 0.75;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(bx - 22, 54, 44, 7);
    ctx.fillRect(bx - 22, 68, 44, 6);
    ctx.fillRect(bx - 4, 68, 8, 36);
  });
}

/**
 * Japanese Neighborhood Wooden Notice Board (keijiban) corkboard with tiny
 * colorful community posters, flyers, schedules & pushpins!
 */
function createKeijibanPosterTexture() {
  return makeCanvasTexture(512, 320, (ctx, w, h) => {
    // Classic Japanese felt-green / cork neighborhood board backing
    ctx.fillStyle = '#2d4c3e';
    ctx.fillRect(0, 0, w, h);

    // Subtle fabric texture stipple
    const rng = createRng(5521);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(rng() * w, rng() * h, 3, 3);
    }

    const drawPoster = (x, y, pw, ph, rot, drawContent) => {
      ctx.save();
      ctx.translate(x + pw * 0.5, y + ph * 0.5);
      ctx.rotate(rot);
      // Drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(-pw * 0.5 + 4, -ph * 0.5 + 5, pw, ph);
      // Paper sheet
      ctx.fillStyle = '#f8f5ec';
      ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
      drawContent(-pw * 0.5, -ph * 0.5, pw, ph);
      // Colored pushpin at top center
      ctx.fillStyle = rng() < 0.5 ? '#d93228' : '#2872c8';
      ctx.beginPath();
      ctx.arc(0, -ph * 0.5 + 8, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Poster 1: Summer Lantern Festival (夏祭り)
    drawPoster(18, 18, 118, 146, -0.025, (px, py, pw, ph) => {
      ctx.fillStyle = '#1b2642';
      ctx.fillRect(px + 4, py + 4, pw - 8, ph - 8);
      ctx.fillStyle = '#e03a28';
      ctx.beginPath();
      ctx.arc(px + pw * 0.5, py + 58, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd562';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('夏祭り', px + pw * 0.5, py + 66);
      ctx.fillStyle = '#fff5dc';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('盆踊り大会', px + pw * 0.5, py + 112);
      ctx.fillText('稲荷神社境内', px + pw * 0.5, py + 130);
    });

    // Poster 2: Recycling & Garbage Calendar (ゴミ収集)
    drawPoster(148, 16, 134, 134, 0.018, (px, py, pw) => {
      ctx.fillStyle = '#1f8a54';
      ctx.fillRect(px + 4, py + 4, pw - 8, 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ゴミ収集日程', px + pw * 0.5, py + 23);
      const rows = [
        { col: '#e25838', label: '燃える  月・木' },
        { col: '#2878c4', label: '資源    水曜' },
        { col: '#2ca25f', label: 'ペット  金曜' },
      ];
      rows.forEach((r, i) => {
        ctx.fillStyle = r.col;
        ctx.fillRect(px + 10, py + 44 + i * 26, 12, 16);
        ctx.fillStyle = '#20262e';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(r.label, px + 28, py + 56 + i * 26);
      });
    });

    // Poster 3: Traffic Safety (交通安全)
    drawPoster(296, 18, 96, 132, -0.02, (px, py, pw) => {
      ctx.fillStyle = '#f2c22e';
      ctx.fillRect(px + 4, py + 4, pw - 8, 124);
      ctx.fillStyle = '#1b3e78';
      ctx.fillRect(px + 4, py + 4, pw - 8, 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('交通安全', px + pw * 0.5, py + 23);
      ctx.fillStyle = '#c82820';
      ctx.beginPath();
      ctx.moveTo(px + pw * 0.5, py + 44);
      ctx.lineTo(px + pw - 18, py + 92);
      ctx.lineTo(px + 18, py + 92);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1b2028';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('止まれ・徐行', px + pw * 0.5, py + 114);
    });

    // Poster 4: Lost Cat Flyer (迷い猫)
    drawPoster(404, 22, 90, 126, 0.032, (px, py, pw) => {
      ctx.fillStyle = '#e86828';
      ctx.fillRect(px + 4, py + 4, pw - 8, 24);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('迷い猫', px + pw * 0.5, py + 21);
      // Cute stylized cat head silhouette
      ctx.fillStyle = '#c47b34';
      ctx.beginPath();
      ctx.arc(px + pw * 0.5, py + 64, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(px + pw * 0.5 - 15, py + 54);
      ctx.lineTo(px + pw * 0.5 - 12, py + 38);
      ctx.lineTo(px + pw * 0.5 - 3, py + 48);
      ctx.moveTo(px + pw * 0.5 + 15, py + 54);
      ctx.lineTo(px + pw * 0.5 + 12, py + 38);
      ctx.lineTo(px + pw * 0.5 + 3, py + 48);
      ctx.fill();
      ctx.fillStyle = '#26201c';
      ctx.font = '11px sans-serif';
      ctx.fillText('茶トラ・首輪赤', px + pw * 0.5, py + 102);
      // Tear-off strip lines
      ctx.strokeStyle = '#9aa0a8';
      ctx.lineWidth = 1;
      for (let t = 14; t < pw - 10; t += 14) {
        ctx.beginPath();
        ctx.moveTo(px + t, py + 110);
        ctx.lineTo(px + t, py + 124);
        ctx.stroke();
      }
    });

    // Poster 5: Community Cleanup (町内清掃)
    drawPoster(24, 178, 138, 122, 0.015, (px, py, pw) => {
      ctx.fillStyle = '#e0f2f0';
      ctx.fillRect(px + 4, py + 4, pw - 8, 114);
      ctx.fillStyle = '#186c68';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('町内一斉清掃', px + pw * 0.5, py + 32);
      ctx.fillStyle = '#2a383a';
      ctx.font = '12px sans-serif';
      ctx.fillText('毎月第2日曜日 8:00~', px + pw * 0.5, py + 60);
      ctx.fillText('集合: 桜ポケット公園', px + pw * 0.5, py + 82);
      ctx.fillText('ご協力お願いします', px + pw * 0.5, py + 102);
    });

    // Poster 6: Night Watch Patrol (防犯パトロール)
    drawPoster(178, 166, 152, 132, -0.018, (px, py, pw) => {
      ctx.fillStyle = '#203864';
      ctx.fillRect(px + 4, py + 4, pw - 8, 32);
      ctx.fillStyle = '#ffd558';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('防犯パトロール', px + pw * 0.5, py + 25);
      ctx.fillStyle = '#262b34';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('火の用心・戸締り確認', px + pw * 0.5, py + 62);
      ctx.fillStyle = '#c83424';
      ctx.fillRect(px + 18, py + 80, pw - 36, 30);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('路地町 自治会', px + pw * 0.5, py + 100);
    });

    // Poster 7: Local Clinic / Library Hours (お知らせ)
    drawPoster(346, 164, 144, 134, 0.022, (px, py, pw) => {
      ctx.fillStyle = '#f6e4ea';
      ctx.fillRect(px + 4, py + 4, pw - 8, 126);
      ctx.fillStyle = '#b43a68';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('商店街セール', px + pw * 0.5, py + 32);
      ctx.fillStyle = '#3a222c';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('スタンプ2倍!', px + pw * 0.5, py + 68);
      ctx.font = '12px sans-serif';
      ctx.fillText('雨の日サービス実施中', px + pw * 0.5, py + 98);
      ctx.fillText('路地商店街振興組合', px + pw * 0.5, py + 116);
    });

    // Subtle glass glare diagonal streak across entire board
    const glare = ctx.createLinearGradient(0, 0, w, h);
    glare.addColorStop(0.0, 'rgba(255,255,255,0.10)');
    glare.addColorStop(0.35, 'rgba(255,255,255,0.02)');
    glare.addColorStop(0.55, 'rgba(255,255,255,0.09)');
    glare.addColorStop(1.0, 'rgba(0,0,0,0.06)');
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, w, h);
  });
}

function createKeijibanHeaderTexture() {
  return makeCanvasTexture(256, 48, (ctx, w, h) => {
    ctx.fillStyle = '#2d2018';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b89460';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#f8eed8';
    ctx.font = 'bold 22px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('路地町 町内会掲示板', w * 0.5, h * 0.52);
  });
}

/**
 * Konbini outdoor magazine rack shelves packed with vibrant Japanese magazines!
 */
function createMagazineRackTexture() {
  return makeCanvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1f262e';
    ctx.fillRect(0, 0, w, h);

    const covers = [
      { bg: '#e6342a', accent: '#ffe14c', title: '週刊', sub: 'MANGA' },
      { bg: '#1e6ec4', accent: '#ffffff', title: '東京', sub: 'WALK' },
      { bg: '#f2a428', accent: '#241812', title: '麺魂', sub: 'RAMEN' },
      { bg: '#2c965c', accent: '#fff8d4', title: '旅人', sub: 'KYOTO' },
      { bg: '#d45a88', accent: '#fff4f8', title: '花暦', sub: 'STYLE' },
      { bg: '#2b384c', accent: '#62d4ff', title: '電脳', sub: 'TECH' },
      { bg: '#c84226', accent: '#ffe8b8', title: '食彩', sub: 'GOURMET' },
      { bg: '#f4f0e4', accent: '#c42420', title: '新聞', sub: 'DAILY' },
    ];

    const rows = 2;
    const cols = 6;
    const padX = 10;
    const padY = 12;
    const cellW = (w - padX * 2) / cols;
    const cellH = (h - padY * 2) / rows;

    for (let r = 0; r < rows; r++) {
      // Shelf chrome rail bar
      ctx.fillStyle = '#adb5be';
      ctx.fillRect(0, padY + (r + 1) * cellH - 8, w, 7);

      for (let c = 0; c < cols; c++) {
        const spec = covers[(r * 5 + c) % covers.length];
        const mx = padX + c * cellW + 5;
        const my = padY + r * cellH + 4;
        const mw = cellW - 10;
        const mh = cellH - 14;

        ctx.fillStyle = spec.bg;
        ctx.fillRect(mx, my, mw, mh);

        // Magazine photo block
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(mx + 6, my + 30, mw - 12, mh - 46);

        // Bold masthead
        ctx.fillStyle = spec.accent;
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(spec.title, mx + mw * 0.5, my + 22);

        // Bottom caption strip
        ctx.fillStyle = 'rgba(0,0,0,0.52)';
        ctx.fillRect(mx + 4, my + mh - 18, mw - 8, 14);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px sans-serif';
        ctx.fillText(spec.sub, mx + mw * 0.5, my + mh - 8);
      }
    }
  });
}

/**
 * Crisp Japanese Konbini recycling bin 3-in-1 sorting label atlas (1 draw call for all 3 bins!).
 */
function createRecyclingLabelAtlas(specs) {
  return makeCanvasTexture(384, 192, (ctx, totalW, h) => {
    const cellW = totalW / 3;
    specs.forEach((sp, idx) => {
      const ox = idx * cellW;
      ctx.fillStyle = '#f2f5f7';
      ctx.fillRect(ox, 0, cellW, h);

      // Top color band
      ctx.fillStyle = sp.bandHex;
      ctx.fillRect(ox, 0, cellW, 54);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 21px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sp.kanji, ox + cellW * 0.5, 22);
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(sp.en, ox + cellW * 0.5, 42);

      // Clean pictogram icon
      ctx.fillStyle = sp.bandHex;
      ctx.strokeStyle = sp.bandHex;
      ctx.lineWidth = 4;
      if (sp.icon === 'pet') {
        drawRoundedRect(ctx, ox + 50, 86, 28, 62, 7);
        ctx.fill();
        ctx.fillRect(ox + 57, 72, 14, 15);
        ctx.fillStyle = '#f2f5f7';
        ctx.fillRect(ox + 52, 108, 24, 14);
      } else if (sp.icon === 'can') {
        drawRoundedRect(ctx, ox + 44, 86, 40, 62, 6);
        ctx.fill();
        ctx.fillStyle = '#f2f5f7';
        ctx.fillRect(ox + 46, 106, 36, 18);
        ctx.fillStyle = sp.bandHex;
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText('CAN', ox + 64, 116);
      } else {
        ctx.beginPath();
        ctx.moveTo(ox + 42, 88);
        ctx.lineTo(ox + 86, 88);
        ctx.lineTo(ox + 78, 148);
        ctx.lineTo(ox + 50, 148);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f2f5f7';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText('♻', ox + 64, 118);
      }

      // Bottom thin accent bar
      ctx.fillStyle = sp.bandHex;
      ctx.fillRect(ox + 14, 168, cellW - 28, 6);
    });
  });
}

// =============================================================================
// MAIN EXPORT: SHOPFRONT CRAFT DETAILS
// =============================================================================

export function createShopfrontDetails(textures = {}, rngInput = null, lightPool = null) {
  const rng = typeof rngInput === 'function' ? rngInput : createRng(4819);
  const group = new THREE.Group();
  group.name = 'shopfrontCraftDetails';

  // Track night-controlled emissive materials & optional glow sprites
  const emissiveControls = []; // { mat, dayIntensity, nightIntensity }
  const glowSprites = []; // { sprite, baseOpacity }

  // =========================================================================
  // SHARED MATERIALS
  // =========================================================================
  const cedarDarkMat = makeTiledMat(textures.woodPlankDark, 1.2, 1.2, {
    color: 0x3b281c,
    roughness: 0.84,
  });
  const cedarWarmMat = makeTiledMat(textures.woodPlankAged, 1.2, 1.2, {
    color: 0x7b563a,
    roughness: 0.82,
  });
  const roofShingleMat = makeTiledMat(textures.kawaraTile, 2.2, 1.4, {
    color: 0x2c3340,
    roughness: 0.48,
    metalness: 0.08,
  });
  const concreteFootMat = makeTiledMat(textures.concreteGutter, 1.0, 1.0, {
    color: 0x747980,
    roughness: 0.90,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x20252d,
    roughness: 0.44,
    metalness: 0.68,
  });
  const stainlessMat = new THREE.MeshStandardMaterial({
    color: 0xbac2ca,
    roughness: 0.30,
    metalness: 0.82,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb58d42,
    roughness: 0.36,
    metalness: 0.78,
  });
  const wireBlackMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.50,
    metalness: 0.35,
  });
  const postRedMat = new THREE.MeshStandardMaterial({
    color: 0xc41e1a,
    roughness: 0.34,
    metalness: 0.16,
  });
  const postBodyTex = createPostboxBodyTexture();
  const postBodyMat = new THREE.MeshStandardMaterial({
    map: postBodyTex,
    roughness: 0.34,
    metalness: 0.14,
  });
  const whiteEnamelMat = new THREE.MeshStandardMaterial({
    color: 0xedf1f4,
    roughness: 0.36,
    metalness: 0.12,
  });
  const binGreenMat = new THREE.MeshStandardMaterial({
    color: 0x158652,
    roughness: 0.38,
    metalness: 0.10,
  });
  const binTealMat = new THREE.MeshStandardMaterial({
    color: 0x1a7f78,
    roughness: 0.38,
    metalness: 0.10,
  });
  const binForestMat = new THREE.MeshStandardMaterial({
    color: 0x1e649c,
    roughness: 0.38,
    metalness: 0.10,
  });
  const warmLedStripMat = new THREE.MeshStandardMaterial({
    color: 0xffe8c2,
    emissive: new THREE.Color(0xffbe68),
    emissiveIntensity: 3.6,
    roughness: 0.25,
  });
  emissiveControls.push({ mat: warmLedStripMat, dayIntensity: 0.15, nightIntensity: 4.0 });

  // =========================================================================
  // 1. GLOWING A-FRAME JAPANESE MENU BOARDS (tate-kanban)
  // =========================================================================
  const boardLegGeo = new THREE.BoxGeometry(0.042, 1.12, 0.036);
  const boardCrossGeo = new THREE.BoxGeometry(0.56, 0.045, 0.036);
  const boardPanelBackGeo = new THREE.BoxGeometry(0.52, 0.78, 0.022);
  const boardFaceGeo = new THREE.PlaneGeometry(0.48, 0.73);
  const boardBraceGeo = new THREE.BoxGeometry(0.018, 0.018, 0.33);
  const boardHoodGeo = new THREE.BoxGeometry(0.46, 0.028, 0.065);
  const boardLedGeo = new THREE.BoxGeometry(0.42, 0.012, 0.025);
  const boardHingeGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.05, 6);
  const menuFaceMatCache = new Map();

  function addAFrameMenuBoard({ x, z, rotY, theme, glowHex = 0xffd290, yBase = 0.085 }) {
    const bg = new THREE.Group();
    // Sidewalk curb top sits at y ≈ 0.09; legs extend cleanly to ground
    bg.position.set(x, yBase, z);
    bg.rotation.y = rotY;

    let faceMat = menuFaceMatCache.get(theme);
    if (!faceMat) {
      const tex = createMenuBoardTexture(theme);
      faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color(glowHex),
        emissiveMap: tex,
        emissiveIntensity: 1.0,
        roughness: 0.34,
        metalness: 0.04,
      });
      menuFaceMatCache.set(theme, faceMat);
      emissiveControls.push({ mat: faceMat, dayIntensity: 0.12, nightIntensity: 1.08 });
    }

    const tilt = 0.20;
    // Front & back hinged wooden A-frame wings
    for (const side of [1, -1]) {
      const wing = new THREE.Group();
      wing.position.set(0, 0.51, side * 0.115);
      wing.rotation.x = -side * tilt;

      for (const lx of [-0.26, 0.26]) {
        const leg = new THREE.Mesh(boardLegGeo, cedarDarkMat);
        leg.position.set(lx, 0, 0);
        leg.castShadow = true;
        wing.add(leg);
      }

      // Top & bottom frame crossbars
      for (const cy of [0.47, -0.34]) {
        const bar = new THREE.Mesh(boardCrossGeo, cedarDarkMat);
        bar.position.set(0, cy, 0);
        wing.add(bar);
      }

      // Backing panel & glowing menu artwork face
      const backing = new THREE.Mesh(boardPanelBackGeo, cedarWarmMat);
      backing.position.set(0, 0.07, 0);
      backing.castShadow = true;
      wing.add(backing);

      const face = new THREE.Mesh(boardFaceGeo, faceMat);
      face.position.set(0, 0.07, side * 0.014);
      if (side === -1) face.rotation.y = Math.PI;
      wing.add(face);

      // Slim hooded LED light bar mounted above the graphic
      const hood = new THREE.Mesh(boardHoodGeo, darkMetalMat);
      hood.position.set(0, 0.48, side * 0.042);
      wing.add(hood);

      const led = new THREE.Mesh(boardLedGeo, warmLedStripMat);
      led.position.set(0, 0.464, side * 0.045);
      wing.add(led);

      bg.add(wing);
    }

    // Brass top hinges & side spreader braces
    for (const sx of [-0.24, 0.24]) {
      const hinge = new THREE.Mesh(boardHingeGeo, brassMat);
      hinge.rotation.z = Math.PI * 0.5;
      hinge.position.set(sx, 1.04, 0);
      bg.add(hinge);

      const brace = new THREE.Mesh(boardBraceGeo, darkMetalMat);
      brace.position.set(sx, 0.26, 0);
      bg.add(brace);
    }

    group.add(bg);
  }

  // Place 6 A-frame menu boards neatly on Shotengai sidewalks (strictly clear of z ∈ [-23.8, -18.2])
  addAFrameMenuBoard({ x: -7.25, z: CROSS_SOUTH_Z + 3.64, rotY: Math.PI + 0.28, theme: 'izakaya', glowHex: 0xffb868 });
  addAFrameMenuBoard({ x: 7.25, z: CROSS_SOUTH_Z + 3.62, rotY: Math.PI - 0.30, theme: 'konbini', glowHex: 0xe6f4ff });
  addAFrameMenuBoard({ x: -12.5, z: CROSS_SOUTH_Z - 3.55, rotY: -0.24, theme: 'ramen', glowHex: 0xffa060 });
  addAFrameMenuBoard({ x: 12.6, z: CROSS_SOUTH_Z - 3.55, rotY: 0.24, theme: 'coffee', glowHex: 0xffc882 });
  addAFrameMenuBoard({ x: -22.8, z: CROSS_SOUTH_Z + 3.62, rotY: Math.PI + 0.20, theme: 'udon', glowHex: 0xffd296 });
  addAFrameMenuBoard({ x: 22.1, z: CROSS_SOUTH_Z + 3.62, rotY: Math.PI - 0.22, theme: 'bakery', glowHex: 0xffd8a4 });

  // =========================================================================
  // 2. FESTIVE OVERHEAD SHOTENGAI LANTERN GARLANDS (chochin)
  // =========================================================================
  // Sculpted oblong ribbed paper chochin geometry via LatheGeometry
  const chochinProfile = [
    new THREE.Vector2(0.001, -0.19),
    new THREE.Vector2(0.068, -0.185),
    new THREE.Vector2(0.118, -0.14),
    new THREE.Vector2(0.146, -0.06),
    new THREE.Vector2(0.152, 0.0),
    new THREE.Vector2(0.146, 0.06),
    new THREE.Vector2(0.118, 0.14),
    new THREE.Vector2(0.068, 0.185),
    new THREE.Vector2(0.001, 0.19),
  ];
  const chochinGeo = new THREE.LatheGeometry(chochinProfile, 10);
  const chochinCapGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.026, 10);
  const chochinBailGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.09, 4);
  const chochinTasselGeo = new THREE.ConeGeometry(0.016, 0.085, 6);

  // 2 shared chochin materials (red festival + warm cream-amber) with dual kanji for lean draw calls!
  const chochinSpecs = [
    { red: true, kanjiFront: '祭', kanjiBack: '酒', glow: 0xff5a32 },
    { red: false, kanjiFront: '味', kanjiBack: '福', glow: 0xffb650 },
  ];
  const chochinMats = chochinSpecs.map((sp) => {
    const tex = createChochinTexture(sp.red, sp.kanjiFront, sp.kanjiBack);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(sp.glow),
      emissiveMap: tex,
      emissiveIntensity: sp.red ? 2.6 : 2.3,
      roughness: 0.48,
      metalness: 0.02,
    });
    emissiveControls.push({
      mat,
      dayIntensity: 0.14,
      nightIntensity: sp.red ? 2.85 : 2.45,
    });
    return mat;
  });

  const tasselRedMat = new THREE.MeshStandardMaterial({ color: 0x981f1a, roughness: 0.85 });

  function addLanternGarlandSpan({
    x,
    zSouth,
    zNorth,
    ySouth = 4.82,
    yNorth = 4.86,
    sag = 0.62,
    lanternCount = 9,
    southStanchionBaseY = null,
    registerGlowLight = false,
  }) {
    const sg = new THREE.Group();

    const pSouth = new THREE.Vector3(x, ySouth, zSouth);
    const pNorth = new THREE.Vector3(x, yNorth, zNorth);

    // Wall anchor brackets (or roof-edge steel stanchion if spanning from lower Konbini parapet)
    const addBracket = (px, py, pz, dirZ) => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.04), darkMetalMat);
      plate.position.set(px, py, pz);
      sg.add(plate);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.24), darkMetalMat);
      arm.position.set(px, py, pz + dirZ * 0.11);
      sg.add(arm);
    };

    if (southStanchionBaseY !== null) {
      const postH = ySouth - southStanchionBaseY + 0.18;
      const stanchion = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.042, postH, 8),
        darkMetalMat
      );
      stanchion.position.set(x, southStanchionBaseY + postH * 0.5 - 0.06, zSouth + 0.04);
      sg.add(stanchion);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), brassMat);
      finial.position.set(x, ySouth + 0.14, zSouth + 0.04);
      sg.add(finial);
    } else {
      addBracket(x, ySouth, zSouth, -1);
    }
    addBracket(x, yNorth, zNorth, 1);

    // Main curved catenary support cable + slightly deeper festive cord
    const curveMain = new CatenaryCurve(pSouth, pNorth, sag);
    const wireMain = new THREE.Mesh(new THREE.TubeGeometry(curveMain, 18, 0.013, 5, false), wireBlackMat);
    sg.add(wireMain);

    const pSouthTop = pSouth.clone().add(new THREE.Vector3(0, 0.14, 0));
    const pNorthTop = pNorth.clone().add(new THREE.Vector3(0, 0.14, 0));
    const curveGuy = new CatenaryCurve(pSouthTop, pNorthTop, sag * 0.42);
    const wireGuy = new THREE.Mesh(new THREE.TubeGeometry(curveGuy, 14, 0.008, 4, false), wireBlackMat);
    sg.add(wireGuy);

    // Hang sculpted glowing paper chochin lanterns evenly along the sagging wire
    for (let i = 0; i < lanternCount; i++) {
      const t = (i + 0.75) / (lanternCount + 0.5);
      const anchor = curveMain.getPoint(t);
      const swayZ = (rng() - 0.5) * 0.06;
      const swayX = (rng() - 0.5) * 0.06;

      const lg = new THREE.Group();
      lg.position.set(anchor.x, anchor.y - 0.25, anchor.z);
      lg.rotation.set(swayX, rng() * Math.PI * 2, swayZ);

      const bail = new THREE.Mesh(chochinBailGeo, wireBlackMat);
      bail.position.y = 0.215;
      lg.add(bail);

      const matIdx = (i + Math.abs(Math.round(x))) % chochinMats.length;
      const body = new THREE.Mesh(chochinGeo, chochinMats[matIdx]);
      lg.add(body);

      const topCap = new THREE.Mesh(chochinCapGeo, darkMetalMat);
      topCap.position.y = 0.185;
      lg.add(topCap);

      const botCap = new THREE.Mesh(chochinCapGeo, darkMetalMat);
      botCap.position.y = -0.185;
      lg.add(botCap);

      const tassel = new THREE.Mesh(chochinTasselGeo, tasselRedMat);
      tassel.position.y = -0.24;
      lg.add(tassel);

      sg.add(lg);
    }

    // Soft warm glow sprites & dynamic LightPool anchor at center of entrance spans
    if (registerGlowLight) {
      const midPt = curveMain.getPoint(0.5);
      if (lightPool) {
        lightPool.registerLight({
          position: new THREE.Vector3(midPt.x, midPt.y - 0.35, midPt.z),
          color: 0xff8c3e,
          intensity: 14,
          distance: 17,
          decay: 1.85,
          nightOnly: true,
          dayScale: 0.0,
        });
      }
      if (textures.glowSprite) {
        for (const tFrac of [0.28, 0.5, 0.72]) {
          const gp = curveMain.getPoint(tFrac);
          const spMat = new THREE.SpriteMaterial({
            map: textures.glowSprite,
            color: 0xff9244,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const sp = new THREE.Sprite(spMat);
          sp.position.set(gp.x, gp.y - 0.26, gp.z);
          sp.scale.set(1.65, 1.65, 1);
          sp.userData.noMerge = true;
          sg.add(sp);
          glowSprites.push({ sprite: sp, baseOpacity: 0.42 });
        }
      }
    }

    group.add(sg);
  }

  // Span festive garlands across Shotengai west & east entrances near x = -14 and x = +14, plus mid-block companions!
  addLanternGarlandSpan({
    x: -14.0,
    zSouth: -16.80,
    zNorth: -25.10,
    ySouth: 4.80,
    yNorth: 4.86,
    sag: 0.58,
    lanternCount: 9,
    registerGlowLight: true,
  });
  addLanternGarlandSpan({
    x: -21.0,
    zSouth: -17.00,
    zNorth: -25.00,
    ySouth: 4.92,
    yNorth: 4.92,
    sag: 0.62,
    lanternCount: 9,
    registerGlowLight: false,
  });
  addLanternGarlandSpan({
    x: 14.0,
    zSouth: -16.70,
    zNorth: -25.10,
    ySouth: 4.74,
    yNorth: 4.84,
    sag: 0.56,
    lanternCount: 9,
    southStanchionBaseY: 3.96, // Rises cleanly from Konbini parapet roof
    registerGlowLight: true,
  });
  addLanternGarlandSpan({
    x: 21.0,
    zSouth: -17.00,
    zNorth: -25.00,
    ySouth: 4.92,
    yNorth: 4.92,
    sag: 0.62,
    lanternCount: 9,
    registerGlowLight: false,
  });

  // =========================================================================
  // 3. CLASSIC JAPANESE RED PILLAR POSTBOX (yubin posuto) WITH 〒 EMBLEM
  // =========================================================================
  {
    const pg = new THREE.Group();
    // Placed neatly at the NE Shotengai corner sidewalk, clear of tenji strip & street lane
    pg.position.set(7.05, 0.085, CROSS_SOUTH_Z - 3.55);
    pg.rotation.y = -0.35;

    // Concrete foundation slab extending cleanly below curb top
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.33, 0.14, 12), concreteFootMat);
    slab.position.y = -0.02;
    slab.receiveShadow = true;
    pg.add(slab);

    // Sculpted cast-iron lower pedestal (LatheGeometry)
    const pedProfile = [
      new THREE.Vector2(0.24, 0.05),
      new THREE.Vector2(0.22, 0.11),
      new THREE.Vector2(0.165, 0.18),
      new THREE.Vector2(0.145, 0.44),
      new THREE.Vector2(0.18, 0.49),
      new THREE.Vector2(0.222, 0.54),
    ];
    const pedMesh = new THREE.Mesh(new THREE.LatheGeometry(pedProfile, 16), postRedMat);
    pedMesh.castShadow = true;
    pedMesh.receiveShadow = true;
    pg.add(pedMesh);

    // Main cylindrical postbox drum with crisp 〒 emblem & collection timetable texture
    // Rotating by -PI/2 aligns u=0.25 (emblem & schedule) directly with the +Z mail slot
    const drumGeo = new THREE.CylinderGeometry(0.215, 0.215, 0.74, 18);
    const drum = new THREE.Mesh(drumGeo, postBodyMat);
    drum.position.y = 0.91;
    drum.rotation.y = -Math.PI * 0.5;
    drum.castShadow = true;
    drum.receiveShadow = true;
    pg.add(drum);

    // Raised decorative cast-iron neck collar & classic domed rain cap
    const capProfile = [
      new THREE.Vector2(0.215, 1.26),
      new THREE.Vector2(0.238, 1.28),
      new THREE.Vector2(0.262, 1.31),
      new THREE.Vector2(0.255, 1.35),
      new THREE.Vector2(0.205, 1.40),
      new THREE.Vector2(0.115, 1.445),
      new THREE.Vector2(0.032, 1.465),
      new THREE.Vector2(0.038, 1.495),
      new THREE.Vector2(0.001, 1.505),
    ];
    const capMesh = new THREE.Mesh(new THREE.LatheGeometry(capProfile, 16), postRedMat);
    capMesh.castShadow = true;
    pg.add(capMesh);

    // Protruding curved rain-hood mail slot housing facing +Z
    const slotHousing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.085), postRedMat);
    slotHousing.position.set(0, 1.19, 0.21);
    slotHousing.castShadow = true;
    pg.add(slotHousing);

    const rainVisor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.115), postRedMat);
    rainVisor.position.set(0, 1.245, 0.225);
    rainVisor.rotation.x = 0.22;
    pg.add(rainVisor);

    // Dark recessed mail aperture + stainless trim lip
    const slotTrim = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.048, 0.02), stainlessMat);
    slotTrim.position.set(0, 1.185, 0.25);
    pg.add(slotTrim);

    const slotHole = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.028, 0.024), darkMetalMat);
    slotHole.position.set(0, 1.185, 0.254);
    pg.add(slotHole);

    // Subtle side mail-collection door seam & keyhole brass plate
    const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.08, 0.045), brassMat);
    lockPlate.position.set(0.215, 0.88, 0.0);
    pg.add(lockPlate);

    group.add(pg);
  }

  // =========================================================================
  // 4. JAPANESE NEIGHBORHOOD WOODEN NOTICE BOARD (keijiban)
  // =========================================================================
  {
    const kg = new THREE.Group();
    // NW Shotengai corner sidewalk — cleanly clears shop corner (-7.60, -25.10), tenji & street lane
    kg.position.set(-6.72, 0.085, CROSS_SOUTH_Z - 3.64);
    kg.rotation.y = 0.04;

    const boardW = 1.48;
    const boardH = 0.90;
    const postSpan = 1.56;
    const postH = 2.18;

    // Twin concrete footings + dark cedar support posts + diagonal knee braces
    for (const sx of [-1, 1]) {
      const px = sx * (postSpan * 0.5);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.18), concreteFootMat);
      foot.position.set(px, 0.05, 0);
      foot.receiveShadow = true;
      kg.add(foot);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.095, postH, 0.095), cedarDarkMat);
      post.position.set(px, postH * 0.5 + 0.04, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      kg.add(post);

      // Front/back roof-support brackets
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.56), cedarDarkMat);
      corbel.position.set(px, 2.04, 0.03);
      kg.add(corbel);

      // Angled wooden brace under eave
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.30, 0.045), cedarDarkMat);
      brace.position.set(px - sx * 0.10, 1.94, 0);
      brace.rotation.z = sx * 0.65;
      kg.add(brace);
    }

    // Wooden notice cabinet box & deep cedar frame
    const cabY = 1.38;
    const cabBack = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.08, boardH + 0.08, 0.09), cedarDarkMat);
    cabBack.position.set(0, cabY, -0.02);
    cabBack.castShadow = true;
    cabBack.receiveShadow = true;
    kg.add(cabBack);

    // Frame perimeter rails
    for (const fy of [cabY + boardH * 0.5 + 0.03, cabY - boardH * 0.5 - 0.03]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.12, 0.065, 0.12), cedarWarmMat);
      rail.position.set(0, fy, 0.01);
      kg.add(rail);
    }
    for (const fx of [-boardW * 0.5 - 0.03, boardW * 0.5 + 0.03]) {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.065, boardH + 0.12, 0.12), cedarWarmMat);
      stile.position.set(fx, cabY, 0.01);
      kg.add(stile);
    }

    // Community posters corkboard face (softly lit from under-eave tube lamp at night!)
    const posterTex = createKeijibanPosterTexture();
    const posterMat = new THREE.MeshStandardMaterial({
      map: posterTex,
      emissive: new THREE.Color(0xfff0d4),
      emissiveMap: posterTex,
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.05,
    });
    emissiveControls.push({ mat: posterMat, dayIntensity: 0.04, nightIntensity: 0.78 });

    const posterPlane = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), posterMat);
    posterPlane.position.set(0, cabY, 0.032);
    kg.add(posterPlane);

    // Slim aluminum center sliding-glass rail divider
    const glassDivider = new THREE.Mesh(new THREE.BoxGeometry(0.018, boardH, 0.018), stainlessMat);
    glassDivider.position.set(0, cabY, 0.048);
    kg.add(glassDivider);

    // Wooden neighborhood association header plaque above cabinet
    const headerTex = createKeijibanHeaderTexture();
    const headerMat = new THREE.MeshStandardMaterial({
      map: headerTex,
      roughness: 0.72,
    });
    const headerPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.18, 0.035), headerMat);
    headerPlaque.position.set(0, 1.98, 0.06);
    kg.add(headerPlaque);

    // Mini gabled shingled roof (hisashi) with kawara tiles, gable triangles & ridge cap
    const roofW = 1.84;
    const roofHalfD = 0.42;
    const ridgeH = 0.30;
    const slopeLen = Math.hypot(roofHalfD, ridgeH);
    const slopeAng = Math.atan2(ridgeH, roofHalfD);
    const roofBaseY = 2.08;

    const slopeGeo = new THREE.BoxGeometry(roofW, 0.055, slopeLen);
    for (const sgn of [-1, 1]) {
      const slope = new THREE.Mesh(slopeGeo, roofShingleMat);
      slope.position.set(0, roofBaseY + ridgeH * 0.5, sgn * roofHalfD * 0.5 + 0.03);
      slope.rotation.x = sgn * slopeAng;
      slope.castShadow = true;
      kg.add(slope);
    }

    // Solid triangular gable wall fillers at left & right roof ends
    const gShape = new THREE.Shape();
    gShape.moveTo(-roofHalfD + 0.04, 0);
    gShape.lineTo(roofHalfD - 0.04, 0);
    gShape.lineTo(0, ridgeH - 0.02);
    gShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gShape, { depth: roofW - 0.16, bevelEnabled: false });
    gableGeo.rotateY(Math.PI * 0.5);
    gableGeo.translate(-(roofW - 0.16) * 0.5, roofBaseY + 0.01, 0.03);
    kg.add(new THREE.Mesh(gableGeo, cedarDarkMat));

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.08, 0.08, 0.09), darkMetalMat);
    ridge.position.set(0, roofBaseY + ridgeH + 0.025, 0.03);
    kg.add(ridge);

    // Warm under-eave fluorescent tube illuminating the notice posters at night
    const tubeHousing = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.032, 0.045), darkMetalMat);
    tubeHousing.position.set(0, 2.06, 0.24);
    kg.add(tubeHousing);

    const tubeGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.04, 6), warmLedStripMat);
    tubeGlow.rotation.z = Math.PI * 0.5;
    tubeGlow.position.set(0, 2.042, 0.24);
    kg.add(tubeGlow);

    group.add(kg);
  }

  // =========================================================================
  // 5. KONBINI STOREFRONT DETAILS (x = 10.8, z = -13.6, glass front z = -16.70)
  // =========================================================================
  // Flush concrete storefront apron bridging Konbini glass front (-16.70) to south curb (-17.025)
  {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.11, 0.42), concreteFootMat);
    apron.position.set(10.65, 0.035, -16.90);
    apron.receiveShadow = true;
    group.add(apron);
  }

  // 5a. Warm-Lit Outdoor Magazine Display Stand right outside west glass window
  {
    const mg = new THREE.Group();
    mg.position.set(8.55, 0.09, -16.98);
    mg.rotation.y = Math.PI; // Faces -Z toward Shotengai sidewalk

    const standW = 1.42;
    // Lower enclosed storage cabinet & steel side frames
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(standW, 0.34, 0.36), whiteEnamelMat);
    plinth.position.set(0, 0.17, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    mg.add(plinth);

    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(standW, 0.92, 0.05), whiteEnamelMat);
    backPanel.position.set(0, 0.78, -0.14);
    backPanel.castShadow = true;
    mg.add(backPanel);

    for (const sx of [-standW * 0.5 + 0.02, standW * 0.5 - 0.02]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.92, 0.34), stainlessMat);
      side.position.set(sx, 0.78, 0);
      mg.add(side);
    }

    // Angled magazine showcase panel with vibrant Japanese magazine covers
    const magTex = createMagazineRackTexture();
    const magMat = new THREE.MeshStandardMaterial({
      map: magTex,
      emissive: new THREE.Color(0xfff1d6),
      emissiveMap: magTex,
      emissiveIntensity: 0.78,
      roughness: 0.30,
      metalness: 0.04,
    });
    emissiveControls.push({ mat: magMat, dayIntensity: 0.10, nightIntensity: 0.85 });

    const magDisplay = new THREE.Mesh(new THREE.PlaneGeometry(standW - 0.08, 0.78), magMat);
    magDisplay.position.set(0, 0.74, 0.035);
    magDisplay.rotation.x = -0.24;
    mg.add(magDisplay);

    // Chrome horizontal magazine retaining bars
    for (const [ry, rz] of [[0.50, 0.11], [0.86, 0.02]]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, standW - 0.06, 6), stainlessMat);
      rail.rotation.z = Math.PI * 0.5;
      rail.position.set(0, ry, rz);
      mg.add(rail);
    }

    // Warm backlit canopy header above magazines
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(standW + 0.04, 0.06, 0.36), binGreenMat);
    canopy.position.set(0, 1.24, 0.02);
    mg.add(canopy);

    const shelfGlow = new THREE.Mesh(new THREE.BoxGeometry(standW - 0.12, 0.018, 0.04), warmLedStripMat);
    shelfGlow.position.set(0, 1.202, 0.11);
    mg.add(shelfGlow);

    group.add(mg);
  }

  // 5b. Stainless Umbrella Stand (kasa-tate) with parked folded Japanese umbrellas
  {
    const ug = new THREE.Group();
    ug.position.set(9.72, 0.09, -17.00);
    ug.rotation.y = Math.PI;

    const uw = 0.48;
    const ud = 0.24;
    const uh = 0.52;

    // Drip tray base
    const tray = new THREE.Mesh(new THREE.BoxGeometry(uw, 0.06, ud), darkMetalMat);
    tray.position.y = 0.03;
    ug.add(tray);

    // Corner stainless posts
    for (const sx of [-uw * 0.5 + 0.015, uw * 0.5 - 0.015]) {
      for (const sz of [-ud * 0.5 + 0.015, ud * 0.5 - 0.015]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, uh, 6), stainlessMat);
        post.position.set(sx, uh * 0.5, sz);
        ug.add(post);
      }
    }

    // Top perimeter rim & divider bars
    for (const sz of [-ud * 0.5 + 0.015, 0, ud * 0.5 - 0.015]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(uw, 0.018, 0.016), stainlessMat);
      hBar.position.set(0, uh, sz);
      ug.add(hBar);
    }
    for (let i = 0; i <= 4; i++) {
      const dx = -uw * 0.5 + 0.015 + ((uw - 0.03) * i) / 4;
      const dBar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.018, ud), stainlessMat);
      dBar.position.set(dx, uh, 0);
      ug.add(dBar);
    }

    // 5 folded Japanese umbrellas sharing cached palette materials (zero per-loop material bloat!)
    const umbVinylMat = new THREE.MeshStandardMaterial({ color: 0xdce8f0, roughness: 0.36, metalness: 0.08 });
    const umbNavyMat = new THREE.MeshStandardMaterial({ color: 0x1e3256, roughness: 0.52, metalness: 0.04 });
    const umbYellowMat = new THREE.MeshStandardMaterial({ color: 0xe6b424, roughness: 0.48, metalness: 0.04 });
    const umbrellaItems = [
      { canopyMat: umbVinylMat, handleMat: whiteEnamelMat, x: -0.17, z: -0.04, tx: 0.07, tz: 0.05 },
      { canopyMat: umbNavyMat, handleMat: cedarDarkMat, x: -0.07, z: 0.05, tx: -0.06, tz: -0.04 },
      { canopyMat: umbVinylMat, handleMat: whiteEnamelMat, x: 0.03, z: -0.05, tx: 0.05, tz: -0.06 },
      { canopyMat: postRedMat, handleMat: darkMetalMat, x: 0.11, z: 0.04, tx: -0.08, tz: 0.04 },
      { canopyMat: umbYellowMat, handleMat: cedarWarmMat, x: 0.18, z: -0.02, tx: 0.06, tz: 0.07 },
    ];
    const foldGeo = new THREE.ConeGeometry(0.026, 0.58, 7);
    const shaftGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.72, 5);
    const hookGeo = new THREE.TorusGeometry(0.032, 0.009, 5, 8, Math.PI);

    for (const u of umbrellaItems) {
      const um = new THREE.Group();
      um.position.set(u.x, 0.06, u.z);
      um.rotation.set(u.tx, rng() * Math.PI * 2, u.tz);

      const fold = new THREE.Mesh(foldGeo, u.canopyMat);
      fold.rotation.x = Math.PI; // Narrow ferrule tip pointing down into tray
      fold.position.y = 0.34;
      um.add(fold);

      const shaft = new THREE.Mesh(shaftGeo, stainlessMat);
      shaft.position.y = 0.38;
      um.add(shaft);

      const hook = new THREE.Mesh(hookGeo, u.handleMat);
      hook.position.set(0.032, 0.73, 0);
      um.add(hook);

      ug.add(um);
    }

    group.add(ug);
  }

  // 5c. Crisp Green/White Konbini Recycling Bin Trio (燃えるゴミ / ペットボトル / 缶・びん)
  {
    const rg = new THREE.Group();
    // Cleanly positioned east of Konbini doorway (x=11.5) and west of existing white box (x=14.4)
    rg.position.set(12.65, 0.09, -17.04);
    rg.rotation.y = Math.PI; // Faces -Z toward Shotengai sidewalk

    const binSpecs = [
      {
        offsetX: -0.42,
        kanji: '燃えるゴミ',
        en: 'BURNABLE',
        bandHex: '#158652',
        hoodMat: binGreenMat,
        icon: 'burn',
        roundSlots: false,
      },
      {
        offsetX: 0.0,
        kanji: 'ペットボトル',
        en: 'PET BOTTLE',
        bandHex: '#1a7f78',
        hoodMat: binTealMat,
        icon: 'pet',
        roundSlots: true,
      },
      {
        offsetX: 0.42,
        kanji: '缶・びん',
        en: 'CANS / GLASS',
        bandHex: '#1e649c',
        hoodMat: binForestMat,
        icon: 'can',
        roundSlots: true,
      },
    ];

    // Unified neat steel base runner keeping all 3 bins perfectly aligned
    const baseRunner = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.06, 0.40), darkMetalMat);
    baseRunner.position.set(0, 0.03, 0);
    baseRunner.receiveShadow = true;
    rg.add(baseRunner);

    const bodyGeo = new THREE.BoxGeometry(0.39, 0.66, 0.36);
    const hoodGeo = new THREE.BoxGeometry(0.40, 0.16, 0.38);
    const capSlopeGeo = new THREE.BoxGeometry(0.40, 0.045, 0.24);
    const rectSlotGeo = new THREE.BoxGeometry(0.24, 0.085, 0.022);
    const roundHoleGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.02, 10);
    roundHoleGeo.rotateX(Math.PI * 0.5);

    // Single shared 3-bin label atlas material (1 draw call for all 3 bin fronts!)
    const recyclingLabelMat = new THREE.MeshStandardMaterial({
      map: createRecyclingLabelAtlas(binSpecs),
      roughness: 0.40,
      metalness: 0.04,
    });

    binSpecs.forEach((bs, idx) => {
      const bg = new THREE.Group();
      bg.position.set(bs.offsetX, 0.06, 0);

      // Crisp off-white steel body
      const body = new THREE.Mesh(bodyGeo, whiteEnamelMat);
      body.position.y = 0.33;
      body.castShadow = true;
      body.receiveShadow = true;
      bg.add(body);

      // Color-coded sloped top sorting hood
      const hood = new THREE.Mesh(hoodGeo, bs.hoodMat);
      hood.position.set(0, 0.72, 0.0);
      hood.castShadow = true;
      bg.add(hood);

      const capSlope = new THREE.Mesh(capSlopeGeo, bs.hoodMat);
      capSlope.position.set(0, 0.81, -0.06);
      capSlope.rotation.x = 0.18;
      bg.add(capSlope);

      // Authentic sorting slot cutouts (circular for PET/cans, rectangular flap for burnable)
      if (bs.roundSlots) {
        for (const hx of [-0.075, 0.075]) {
          const hole = new THREE.Mesh(roundHoleGeo, darkMetalMat);
          hole.position.set(hx, 0.72, 0.186);
          bg.add(hole);
        }
      } else {
        const rectSlot = new THREE.Mesh(rectSlotGeo, darkMetalMat);
        rectSlot.position.set(0, 0.72, 0.186);
        bg.add(rectSlot);
      }

      // Crisp Japanese sorting label mapped to its 1/3 UV slice of the shared atlas
      const labelGeo = new THREE.PlaneGeometry(0.32, 0.46);
      const uvAttr = labelGeo.attributes.uv;
      const u0 = idx / 3;
      const u1 = (idx + 1) / 3;
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setX(i, uvAttr.getX(i) < 0.5 ? u0 : u1);
      }
      const label = new THREE.Mesh(labelGeo, recyclingLabelMat);
      label.position.set(0, 0.35, 0.184);
      bg.add(label);

      rg.add(bg);
    });

    group.add(rg);
  }

  // Subtle East Avenue commercial accent: cozy corner Kissaten A-frame
  // tucked neatly against the west storefront facade of East Avenue (clear of road, tree & lamp)
  addAFrameMenuBoard({
    x: EAST_AVE_X - 3.96,
    z: -10.1,
    rotY: Math.PI * 0.5 - 0.18,
    theme: 'coffee',
    glowHex: 0xffc882,
    yBase: 0.02,
  });

  // =========================================================================
  // NIGHT / DAY LIGHTING CONTROLLER
  // =========================================================================
  function setNightFactor(nightFactor = 1.0) {
    const f = Math.max(0, Number(nightFactor) || 0);
    for (let i = 0; i < emissiveControls.length; i++) {
      const ctrl = emissiveControls[i];
      ctrl.mat.emissiveIntensity = THREE.MathUtils.lerp(ctrl.dayIntensity, ctrl.nightIntensity, f);
    }
    const showSprites = f > 0.12;
    for (let i = 0; i < glowSprites.length; i++) {
      const gs = glowSprites[i];
      gs.sprite.visible = showSprites;
      gs.sprite.material.opacity = gs.baseOpacity * Math.min(1.25, f);
    }
  }

  // Initialize to pleasant twilight/senja default
  setNightFactor(0.85);

  return {
    group,
    setNightFactor,
  };
}
