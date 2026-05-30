import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const ANGEL_LEAN_MAX_DEGREES = 3.2;

// Integer cycles-per-loop so frame N == frame 0.
const WING_CYCLES_PER_LOOP = 1;
const LIMB_CYCLES_PER_LOOP = 1;
const BOUNCE_IDLE_CYCLES_PER_LOOP = 1;
const BOUNCE_MOVING_CYCLES_PER_LOOP = 2;

function drawAngelHead(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east'): void {
  ctx.fillStyle = '#ffedd5';
  ctx.beginPath();
  ctx.arc(0, -20, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, -35, 12, 4, 0, 0, Math.PI * 2);
  ctx.shadowColor = '#fde68a';
  ctx.shadowBlur = 4;
  ctx.strokeStyle = '#fde68a';
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (facing === 'south') {
    ctx.fillStyle = '#020617';
    ctx.beginPath(); ctx.arc(-3, -20, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3, -20, 1.8, 0, Math.PI * 2); ctx.fill();
  } else if (facing === 'east') {
    ctx.fillStyle = '#020617';
    ctx.beginPath(); ctx.arc(4, -20, 1.8, 0, Math.PI * 2); ctx.fill();
  }
}

function renderAngelFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';

  const twoPi = Math.PI * 2;
  const flap = Math.cos(phase * twoPi * WING_CYCLES_PER_LOOP) * 0.35 + 0.65;
  const limbSwing = Math.sin(phase * twoPi * LIMB_CYCLES_PER_LOOP) * 6;
  const bounceY = isMoving
    ? Math.sin(phase * twoPi * BOUNCE_MOVING_CYCLES_PER_LOOP) * -5 - 15
    : Math.sin(phase * twoPi * BOUNCE_IDLE_CYCLES_PER_LOOP) * 4 - 15;
  // Lean: only when moving east. No dt smoothing — a crisp discrete state.
  const tilt = isMoving && facing === 'east' ? ANGEL_LEAN_MAX_DEGREES : 0;

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);

  ctx.save();
  ctx.scale(flap, 1);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.8;
  ctx.shadowColor = '#fde68a';
  ctx.shadowBlur = 6;
  ctx.beginPath(); ctx.moveTo(-5, -10); ctx.bezierCurveTo(-35, -40, -45, 10, -5, 20); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5, -10); ctx.bezierCurveTo(35, -40, 45, 10, 5, 20); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();

  const handsBehind = facing === 'north';
  // Both hands bob in sync (same Y), both feet bob in sync (same Y, no X drift).
  const limbBob = limbSwing * 0.4;
  const handLX = -11;
  const handRX = facing === 'east' ? 6 : 11;
  const handLY = 15 + limbBob;
  const handRY = 15 + limbBob;
  const footLX = -8;
  const footRX = 8;
  const footY = 35 + limbBob * 0.8;
  const drawLimbs = (): void => {
    ctx.fillStyle = '#ffedd5';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(handLX, handLY, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (facing !== 'east') {
      ctx.beginPath(); ctx.arc(handRX, handRY, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(footLX, footY, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(footRX, footY, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  };
  if (handsBehind) drawLimbs();

  ctx.fillStyle = '#fef08a';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(20, 35);
  ctx.lineTo(-20, 35);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawAngelHead(ctx, facing);

  if (!handsBehind) drawLimbs();

  ctx.restore();
}

export const angelAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.22,
  footAnchorRatio: 0.35,
  overscan: 1.6,
  render: renderAngelFrame,
});
