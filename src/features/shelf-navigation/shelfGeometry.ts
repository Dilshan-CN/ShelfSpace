import type { Shelf } from '@/types/database'

export interface FloorZone {
  label: string
  x: number
  y: number
  width: number
  height: number
}

export interface Point2D {
  x: number
  z: number
}

export interface ObstacleRect {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface StudyTableSpec {
  code: string
  x: number
  z: number
  width: number
  depth: number
  reservable: boolean
}

export const FLOOR_ZONES: Record<string, FloorZone[]> = {
  'floor-1': [
    { label: 'LIT · HUMANITIES', x: 48, y: 36, width: 148, height: 170 },
    { label: 'GEN · REFERENCE', x: 208, y: 36, width: 124, height: 170 },
    { label: 'MAT · MATHEMATICS', x: 344, y: 36, width: 168, height: 170 },
  ],
  'floor-2': [
    { label: 'CS · COMPUTER SCIENCE', x: 48, y: 36, width: 290, height: 176 },
    { label: 'CLD · CLOUD SYSTEMS', x: 352, y: 36, width: 160, height: 176 },
  ],
}

export const SVG_WIDTH = 560
export const SVG_HEIGHT = 280
export const WORLD_SCALE = 0.04

export const RACK_WIDTH = 1.92
export const RACK_DEPTH = 0.56
export const RACK_HEIGHT = 1.72

export function svgToWorldX(svgX: number): number {
  return (svgX - SVG_WIDTH / 2) * WORLD_SCALE
}

export function svgToWorldZ(svgY: number): number {
  return (svgY - SVG_HEIGHT / 2) * WORLD_SCALE
}

export function svgRectToWorldBounds(
  x: number,
  y: number,
  width: number,
  height: number
): { centerX: number; centerZ: number; width: number; depth: number } {
  return {
    centerX: svgToWorldX(x + width / 2),
    centerZ: svgToWorldZ(y + height / 2),
    width: width * WORLD_SCALE,
    depth: height * WORLD_SCALE,
  }
}

/**
 * Maps S01 / S02 / S03 shelf codes to zero-based tier index (0 = bottom, 2 = top).
 */
export function parseShelfTierIndex(shelfCode: string): number {
  const match = shelfCode.match(/\d+/)
  if (!match) return 0
  const parsed = Number.parseInt(match[0], 10)
  if (Number.isNaN(parsed) || parsed < 1) return 0
  return (parsed - 1) % 3
}

/**
 * Computes walkable standing position directly south of a shelf unit (+Z front).
 */
export function getShelfStandingPoint(shelf: Shelf): Point2D {
  const cx = svgToWorldX(Number(shelf.map_x))
  const cz = svgToWorldZ(Number(shelf.map_y))
  return {
    x: cx,
    z: cz + RACK_DEPTH / 2 + 0.56,
  }
}

export function getEntranceSpawnPoint(): Point2D {
  // Just north of Main Entrance / Stairs & Lift block (x = 100, y = 224)
  return {
    x: svgToWorldX(100),
    z: svgToWorldZ(216),
  }
}

export function getFloorStudyTables(floorId: string): StudyTableSpec[] {
  if (floorId === 'floor-1') {
    return [
      { code: 'F1-T01', x: 8.4, z: -1.6, width: 1.95, depth: 0.84, reservable: true },
      { code: 'F1-T02', x: 8.4, z: 1.1, width: 1.95, depth: 0.84, reservable: true },
      { code: 'F1-T03', x: 4.5, z: 4.1, width: 1.95, depth: 0.84, reservable: false },
      { code: 'F1-T04', x: 8.0, z: 4.1, width: 1.95, depth: 0.84, reservable: false },
    ]
  }

  return [
    { code: 'F2-T01', x: -2.6, z: 4.12, width: 1.95, depth: 0.84, reservable: true },
    { code: 'F2-T02', x: 1.0, z: 4.12, width: 1.95, depth: 0.84, reservable: true },
    { code: 'F2-T03', x: 4.6, z: 4.12, width: 1.95, depth: 0.84, reservable: false },
    { code: 'F2-T04', x: 8.2, z: 4.12, width: 1.95, depth: 0.84, reservable: false },
  ]
}

export function getFloorObstacles(
  floorId: string,
  floorShelves: Shelf[]
): ObstacleRect[] {
  const obstacles: ObstacleRect[] = []
  const padX = RACK_WIDTH / 2 + 0.28
  const padZ = RACK_DEPTH / 2 + 0.26

  for (const shelf of floorShelves) {
    const cx = svgToWorldX(Number(shelf.map_x))
    const cz = svgToWorldZ(Number(shelf.map_y))
    obstacles.push({
      minX: cx - padX,
      maxX: cx + padX,
      minZ: cz - padZ,
      maxZ: cz + padZ,
    })
  }

  // Entrance / Stairs plinth footprint
  obstacles.push({
    minX: svgToWorldX(48) - 0.15,
    maxX: svgToWorldX(152) + 0.15,
    minZ: svgToWorldZ(224) - 0.1,
    maxZ: svgToWorldZ(252) + 0.2,
  })

  if (floorId === 'floor-1') {
    // Circulation Desk
    obstacles.push({
      minX: svgToWorldX(208) - 0.2,
      maxX: svgToWorldX(332) + 0.2,
      minZ: svgToWorldZ(224) - 0.2,
      maxZ: svgToWorldZ(252) + 0.2,
    })
  }

  // Study tables + tucked minimalist chairs
  for (const table of getFloorStudyTables(floorId)) {
    obstacles.push({
      minX: table.x - table.width / 2 - 0.22,
      maxX: table.x + table.width / 2 + 0.22,
      minZ: table.z - table.depth / 2 - 0.36,
      maxZ: table.z + table.depth / 2 + 0.36,
    })
  }

  return obstacles
}

/**
 * Finds a clean orthogonal aisle path avoiding all bookshelves, desks, and walls.
 */
export function buildOrthogonalWalkPath(
  start: Point2D,
  goal: Point2D,
  obstacles: ObstacleRect[]
): Point2D[] {
  const minX = -10.0
  const maxX = 10.0
  const minZ = -4.6
  const maxZ = 4.6
  const step = 0.4

  const cols = Math.round((maxX - minX) / step) + 1
  const rows = Math.round((maxZ - minZ) / step) + 1

  const toGrid = (pt: Point2D) => ({
    gx: Math.max(0, Math.min(cols - 1, Math.round((pt.x - minX) / step))),
    gz: Math.max(0, Math.min(rows - 1, Math.round((pt.z - minZ) / step))),
  })

  const toWorld = (gx: number, gz: number): Point2D => ({
    x: minX + gx * step,
    z: minZ + gz * step,
  })

  const startCell = toGrid(start)
  const goalCell = toGrid(goal)

  const blocked = new Uint8Array(cols * rows)
  for (let gz = 0; gz < rows; gz++) {
    for (let gx = 0; gx < cols; gx++) {
      const wx = minX + gx * step
      const wz = minZ + gz * step
      if (wx <= -9.8 || wx >= 9.8 || wz <= -4.45 || wz >= 4.45) {
        blocked[gz * cols + gx] = 1
        continue
      }
      for (const rect of obstacles) {
        if (
          wx >= rect.minX &&
          wx <= rect.maxX &&
          wz >= rect.minZ &&
          wz <= rect.maxZ
        ) {
          blocked[gz * cols + gx] = 1
          break
        }
      }
    }
  }

  blocked[startCell.gz * cols + startCell.gx] = 0
  blocked[goalCell.gz * cols + goalCell.gx] = 0

  // Dijkstra over (gx, gz, dir) with slight turn penalty so aisles stay crisp
  const dirs = [
    { dx: 1, dz: 0 },
    { dx: -1, dz: 0 },
    { dx: 0, dz: 1 },
    { dx: 0, dz: -1 },
  ]

  const totalStates = cols * rows * 4
  const dist = new Float32Array(totalStates).fill(Infinity)
  const parent = new Int32Array(totalStates).fill(-1)
  const visited = new Uint8Array(totalStates)

  const queue: number[] = []
  for (let d = 0; d < 4; d++) {
    const idx = (startCell.gz * cols + startCell.gx) * 4 + d
    dist[idx] = 0
    queue.push(idx)
  }

  let bestGoalState = -1
  let bestGoalCost = Infinity

  while (queue.length > 0) {
    let bestPos = 0
    let bestState = queue[0]
    let minD = dist[bestState]
    for (let i = 1; i < queue.length; i++) {
      const s = queue[i]
      if (dist[s] < minD) {
        minD = dist[s]
        bestState = s
        bestPos = i
      }
    }
    queue[bestPos] = queue[queue.length - 1]
    queue.pop()

    if (visited[bestState]) continue
    visited[bestState] = 1

    const dir = bestState % 4
    const cellIdx = (bestState - dir) / 4
    const gx = cellIdx % cols
    const gz = Math.floor(cellIdx / cols)

    if (gx === goalCell.gx && gz === goalCell.gz) {
      if (minD < bestGoalCost) {
        bestGoalCost = minD
        bestGoalState = bestState
      }
      break
    }

    for (let nd = 0; nd < 4; nd++) {
      const nx = gx + dirs[nd].dx
      const nz = gz + dirs[nd].dz
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue
      if (blocked[nz * cols + nx]) continue

      const nextState = (nz * cols + nx) * 4 + nd
      if (visited[nextState]) continue

      const stepCost = 1 + (nd === dir ? 0 : 0.35)
      const nextDist = minD + stepCost
      if (nextDist < dist[nextState]) {
        dist[nextState] = nextDist
        parent[nextState] = bestState
        queue.push(nextState)
      }
    }
  }

  if (bestGoalState === -1) {
    // Fallback L-path if custom layout isolates grid
    return [
      start,
      { x: start.x, z: svgToWorldZ(214) },
      { x: goal.x, z: svgToWorldZ(214) },
      goal,
    ]
  }

  const rawPoints: Point2D[] = []
  let curr = bestGoalState
  while (curr !== -1) {
    const dir = curr % 4
    const cellIdx = (curr - dir) / 4
    const gx = cellIdx % cols
    const gz = Math.floor(cellIdx / cols)
    rawPoints.push(toWorld(gx, gz))
    curr = parent[curr]
  }
  rawPoints.reverse()

  if (rawPoints.length > 0) {
    rawPoints[0] = start
    rawPoints[rawPoints.length - 1] = goal
  }

  // Collapse strictly collinear intermediate grid points
  const simplified: Point2D[] = []
  for (const pt of rawPoints) {
    if (simplified.length < 2) {
      simplified.push(pt)
      continue
    }
    const prev = simplified[simplified.length - 1]
    const prev2 = simplified[simplified.length - 2]
    const sameX =
      Math.abs(prev2.x - prev.x) < 0.01 && Math.abs(prev.x - pt.x) < 0.01
    const sameZ =
      Math.abs(prev2.z - prev.z) < 0.01 && Math.abs(prev.z - pt.z) < 0.01
    if (sameX || sameZ) {
      simplified[simplified.length - 1] = pt
    } else {
      simplified.push(pt)
    }
  }

  return simplified
}
