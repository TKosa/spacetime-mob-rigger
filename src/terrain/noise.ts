/**
 * Procedural noise generation for infinite terrain
 *
 * This module implements a simple, deterministic noise function for terrain generation.
 * The algorithm MUST be identical to the Rust implementation in spacetime/src/noise.rs
 * to ensure server and client generate matching terrain.
 *
 * Algorithm: Perlin-like noise using gradient interpolation
 * - Deterministic: Same seed + coordinates always produce same value
 * - Continuous: Smooth transitions between values
 * - Range: -1.0 to 1.0
 */

/**
 * Generate 2D noise value for world coordinates
 *
 * @param x - World X coordinate
 * @param y - World Y coordinate
 * @param seed - World seed for deterministic generation
 * @returns Noise value in range approximately -1.0 to 1.0
 */
export function noise2D(x: number, y: number, seed: number): number {
  // Scale down coordinates for broader features
  const scale = 0.1;
  const scaledX = x * scale;
  const scaledY = y * scale;

  // Get integer grid coordinates
  const x0 = Math.floor(scaledX);
  const y0 = Math.floor(scaledY);
  const x1 = x0 + 1;
  const y1 = y0 + 1;

  // Get fractional position within grid cell
  const fx = scaledX - x0;
  const fy = scaledY - y0;

  // Smooth interpolation curve (fade function)
  const sx = smooth(fx);
  const sy = smooth(fy);

  // Get gradient values at grid corners
  const n00 = gradient(x0, y0, fx, fy, seed);
  const n10 = gradient(x1, y0, fx - 1.0, fy, seed);
  const n01 = gradient(x0, y1, fx, fy - 1.0, seed);
  const n11 = gradient(x1, y1, fx - 1.0, fy - 1.0, seed);

  // Interpolate along x-axis
  const nx0 = lerp(n00, n10, sx);
  const nx1 = lerp(n01, n11, sx);

  // Interpolate along y-axis
  return lerp(nx0, nx1, sy);
}

/**
 * Smooth interpolation curve (6t^5 - 15t^4 + 10t^3)
 * This produces smooth transitions without visible grid artifacts
 */
function smooth(t: number): number {
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

/**
 * Linear interpolation
 */
function lerp(a: number, b: number, t: number): number {
  return a + t * (b - a);
}

/**
 * Compute gradient contribution from grid corner
 *
 * Uses pseudo-random gradient vector based on grid coordinates and seed
 */
function gradient(gridX: number, gridY: number, dx: number, dy: number, seed: number): number {
  // Generate deterministic hash from grid coordinates and seed
  const hash = hashCoords(gridX, gridY, seed);

  // Use hash to select gradient vector (8 directions)
  const gradientIdx = hash & 7;

  // Gradient vectors (8 directions around unit circle)
  const gradients: Array<[number, number]> = [
    [1.0, 0.0],
    [0.707, 0.707],   // ~45 degrees
    [0.0, 1.0],
    [-0.707, 0.707],  // ~135 degrees
    [-1.0, 0.0],
    [-0.707, -0.707], // ~225 degrees
    [0.0, -1.0],
    [0.707, -0.707],  // ~315 degrees
  ];

  const [gx, gy] = gradients[gradientIdx];

  // Dot product of gradient and distance vectors
  return gx * dx + gy * dy;
}

/**
 * Hash function for grid coordinates
 *
 * Produces deterministic pseudo-random hash from coordinates and seed.
 * Uses simple multiplicative hashing with prime numbers for good distribution.
 *
 * CRITICAL: Must match Rust implementation exactly (including overflow behavior)
 */
function hashCoords(x: number, y: number, seed: number): number {
  // JavaScript uses 32-bit integers for bitwise operations
  // | 0 forces to signed 32-bit integer (matches Rust i32/u32 wrapping)

  let hash = seed | 0;

  // Mix in x coordinate
  hash ^= x | 0;
  hash = Math.imul(hash, 0x45d9f3b); // Math.imul for 32-bit multiply
  hash ^= hash >>> 16;

  // Mix in y coordinate
  hash ^= y | 0;
  hash = Math.imul(hash, 0x45d9f3b);
  hash ^= hash >>> 16;

  // Final mixing
  hash = Math.imul(hash, 0x3335b369);
  hash ^= hash >>> 16;

  // Return as unsigned 32-bit value
  return hash >>> 0;
}
