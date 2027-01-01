import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  FLOOR_ZONES,
  RACK_DEPTH,
  RACK_HEIGHT,
  RACK_WIDTH,
  buildOrthogonalWalkPath,
  getEntranceSpawnPoint,
  getFloorObstacles,
  getFloorStudyTables,
  getShelfStandingPoint,
  parseShelfTierIndex,
  svgRectToWorldBounds,
  svgToWorldX,
  svgToWorldZ,
  type Point2D,
} from '@/features/shelf-navigation/shelfGeometry'
import type { BookCopyWithShelf, Shelf } from '@/types/database'

export interface SmartShelfMap3DHandle {
  replayWalk: () => void
  resetCamera: () => void
}

interface SmartShelfMap3DProps {
  selectedCopy: BookCopyWithShelf
  shelves: Shelf[]
  onWebGLUnavailable: () => void
}

// Restrained neutral academic spine palette for cohesive architectural racks
const BOOK_SPINE_TONES = [
  '#E5E7EB', // Paper grey
  '#CBD5E1', // Cool slate tint
  '#D6D3D1', // Warm stone
  '#94A3B8', // Muted slate
  '#A8A29E', // Warm taupe
  '#E2E8F0', // Mist
]

const ZONE_FLOOR_TINTS = ['#EFECE4', '#EBEFF2', '#ECE9E2']
const TIER_Y_LEVELS = [0.34, 0.84, 1.34]

const DEFAULT_CAMERA_POS = new THREE.Vector3(8.6, 13.6, 17.4)
const DEFAULT_TARGET = new THREE.Vector3(0, 0.45, 0.45)

function hashString(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

class SampledRouteCurve extends THREE.Curve<THREE.Vector3> {
  private readonly pts: THREE.Vector3[]
  private readonly cumDist: number[]
  private readonly totalLen: number
  private readonly _p1 = new THREE.Vector3()
  private readonly _p2 = new THREE.Vector3()

  constructor(points: THREE.Vector3[]) {
    super()
    this.pts = points
    this.cumDist = [0]
    let sum = 0
    for (let i = 1; i < points.length; i++) {
      sum += points[i].distanceTo(points[i - 1])
      this.cumDist.push(sum)
    }
    this.totalLen = sum
  }

  override getLength(): number {
    return this.totalLen
  }

  override getPoint(
    t: number,
    optionalTarget = new THREE.Vector3()
  ): THREE.Vector3 {
    if (this.pts.length === 0) return optionalTarget.set(0, 0, 0)
    if (this.pts.length === 1 || this.totalLen <= 1e-6) {
      return optionalTarget.copy(this.pts[0])
    }

    const clamped = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0))
    const targetDist = clamped * this.totalLen

    let lo = 0
    let hi = this.cumDist.length - 1
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (this.cumDist[mid] <= targetDist) lo = mid
      else hi = mid
    }

    const d0 = this.cumDist[lo]
    const d1 = this.cumDist[hi]
    const segLen = d1 - d0
    const alpha =
      segLen > 1e-7
        ? Math.max(0, Math.min(1, (targetDist - d0) / segLen))
        : 0

    return optionalTarget.lerpVectors(this.pts[lo], this.pts[hi], alpha)
  }

  override getPointAt(
    u: number,
    optionalTarget = new THREE.Vector3()
  ): THREE.Vector3 {
    return this.getPoint(u, optionalTarget)
  }

  override getTangent(
    t: number,
    optionalTarget = new THREE.Vector3()
  ): THREE.Vector3 {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0))
    const eps = 0.0025
    const t1 = Math.max(0, clamped - eps)
    const t2 = Math.min(1, clamped + eps)
    this.getPoint(t1, this._p1)
    this.getPoint(t2, this._p2)
    const diff = optionalTarget.subVectors(this._p2, this._p1)
    if (diff.lengthSq() <= 1e-10) {
      return optionalTarget.set(0, 0, 1)
    }
    return diff.normalize()
  }

  override getTangentAt(
    u: number,
    optionalTarget = new THREE.Vector3()
  ): THREE.Vector3 {
    return this.getTangent(u, optionalTarget)
  }
}

function buildRoundedRouteCurve(
  waypoints: Point2D[],
  yHeight: number
): THREE.Curve<THREE.Vector3> | null {
  const deduped: Point2D[] = []
  for (const pt of waypoints) {
    const last = deduped[deduped.length - 1]
    if (!last || Math.hypot(pt.x - last.x, pt.z - last.z) > 0.03) {
      deduped.push(pt)
    }
  }
  if (deduped.length < 2) return null

  const toVec = (p: Point2D) => new THREE.Vector3(p.x, yHeight, p.z)
  const sampled: THREE.Vector3[] = []
  const pushPoint = (vec: THREE.Vector3) => {
    const prev = sampled[sampled.length - 1]
    if (!prev || prev.distanceToSquared(vec) > 1e-5) {
      sampled.push(vec)
    }
  }

  pushPoint(toVec(deduped[0]))

  if (deduped.length === 2) {
    pushPoint(toVec(deduped[1]))
    return sampled.length >= 2 ? new SampledRouteCurve(sampled) : null
  }

  let cursor = deduped[0]

  for (let i = 1; i < deduped.length - 1; i++) {
    const curr = deduped[i]
    const next = deduped[i + 1]

    const inDx = curr.x - cursor.x
    const inDz = curr.z - cursor.z
    const inLen = Math.hypot(inDx, inDz)

    const outDx = next.x - curr.x
    const outDz = next.z - curr.z
    const outLen = Math.hypot(outDx, outDz)

    if (inLen < 0.04 || outLen < 0.04) {
      pushPoint(toVec(curr))
      cursor = curr
      continue
    }

    const r = Math.min(0.28, inLen * 0.42, outLen * 0.42)
    const enterPt: Point2D = {
      x: curr.x - (inDx / inLen) * r,
      z: curr.z - (inDz / inLen) * r,
    }
    const exitPt: Point2D = {
      x: curr.x + (outDx / outLen) * r,
      z: curr.z + (outDz / outLen) * r,
    }

    pushPoint(toVec(enterPt))
    const corner = new THREE.QuadraticBezierCurve3(
      toVec(enterPt),
      toVec(curr),
      toVec(exitPt)
    )
    for (const pt of corner.getPoints(10)) {
      pushPoint(pt)
    }
    cursor = exitPt
  }

  const endPt = deduped[deduped.length - 1]
  pushPoint(toVec(endPt))

  if (sampled.length < 2) return null
  const curve = new SampledRouteCurve(sampled)
  return curve.getLength() > 0.02 ? curve : null
}

function buildNavigationPuck() {
  const root = new THREE.Group()

  // Ground animated ripple halo
  const rippleMat = new THREE.MeshBasicMaterial({
    color: '#1E3A5F',
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.3, 32),
    rippleMat
  )
  ripple.rotation.x = -Math.PI / 2
  ripple.position.y = 0.018
  root.add(ripple)

  // Outer crisp white ceramic disc base
  const outerRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.27, 0.045, 32),
    new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.35,
      metalness: 0.05,
    })
  )
  outerRing.position.y = 0.038
  outerRing.castShadow = true
  root.add(outerRing)

  // Crisp subtle hairline border rim around outer puck
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(0.245, 0.265, 32),
    new THREE.MeshBasicMaterial({ color: '#CBD5E1', side: THREE.DoubleSide })
  )
  rim.rotation.x = -Math.PI / 2
  rim.position.y = 0.062
  root.add(rim)

  // Oxford Navy center disc
  const centerDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.165, 0.02, 28),
    new THREE.MeshStandardMaterial({
      color: '#1E3A5F',
      roughness: 0.4,
      metalness: 0.1,
    })
  )
  centerDisc.position.y = 0.065
  centerDisc.castShadow = true
  root.add(centerDisc)

  // Subtle forward directional nose cone pointing along +Z travel tangent
  const arrowCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.16, 16),
    new THREE.MeshStandardMaterial({
      color: '#1E3A5F',
      roughness: 0.35,
    })
  )
  arrowCone.rotation.x = Math.PI / 2
  arrowCone.position.set(0, 0.075, 0.25)
  arrowCone.castShadow = true
  root.add(arrowCone)

  return {
    root,
    ripple,
    rippleMat,
  }
}

function buildSleekChair(
  frameMat: THREE.Material,
  seatMat: THREE.Material,
  backMat: THREE.Material
) {
  const chair = new THREE.Group()

  // 4 slender matte-charcoal tubular legs
  for (const [lx, lz] of [
    [-0.13, -0.12],
    [0.13, -0.12],
    [-0.13, 0.12],
    [0.13, 0.12],
  ]) {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.011, 0.4, 8),
      frameMat
    )
    leg.position.set(lx, 0.2, lz)
    leg.castShadow = true
    chair.add(leg)
  }

  // Slim matte-slate seat shell
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.31, 0.022, 0.29),
    seatMat
  )
  seat.position.set(0, 0.41, 0)
  seat.castShadow = true
  chair.add(seat)

  // Slender upright support spine + angled low pale-oak backrest
  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.21, 0.018),
    frameMat
  )
  spine.position.set(0, 0.51, -0.135)
  spine.rotation.x = -0.1
  chair.add(spine)

  const backrest = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.12, 0.02),
    backMat
  )
  backrest.position.set(0, 0.6, -0.145)
  backrest.rotation.x = -0.12
  backrest.castShadow = true
  chair.add(backrest)

  return chair
}

function buildMinimalStudyDesk(width: number, depth: number) {
  const group = new THREE.Group()

  const topMat = new THREE.MeshStandardMaterial({
    color: '#D4B996',
    roughness: 0.72,
  })
  const legMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.55,
    metalness: 0.25,
  })
  const chairSeatMat = new THREE.MeshStandardMaterial({
    color: '#64748B',
    roughness: 0.75,
  })
  const chairBackMat = new THREE.MeshStandardMaterial({
    color: '#D9C2A3',
    roughness: 0.72,
  })

  const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, depth), topMat)
  top.position.y = 0.68
  top.castShadow = true
  top.receiveShadow = true
  group.add(top)

  const topEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(top.geometry),
    new THREE.LineBasicMaterial({ color: '#B89B75' })
  )
  topEdges.position.copy(top.position)
  group.add(topEdges)

  const insetX = width / 2 - 0.1
  const insetZ = depth / 2 - 0.09
  const legOffsets: Array<[number, number]> = [
    [-insetX, -insetZ],
    [insetX, -insetZ],
    [-insetX, insetZ],
    [insetX, insetZ],
  ]

  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.66, 0.032),
      legMat
    )
    leg.position.set(lx, 0.33, lz)
    leg.castShadow = true
    group.add(leg)
  }

  // 4 sleek architectural chairs tucked slightly under opposite long edges
  const chairOffsets: Array<{ x: number; z: number; yaw: number }> = [
    { x: -width * 0.24, z: -(depth / 2 + 0.06), yaw: 0 },
    { x: width * 0.24, z: -(depth / 2 + 0.06), yaw: 0 },
    { x: -width * 0.24, z: depth / 2 + 0.06, yaw: Math.PI },
    { x: width * 0.24, z: depth / 2 + 0.06, yaw: Math.PI },
  ]
  for (const pos of chairOffsets) {
    const chair = buildSleekChair(legMat, chairSeatMat, chairBackMat)
    chair.position.set(pos.x, 0, pos.z)
    chair.rotation.y = pos.yaw
    group.add(chair)
  }

  return group
}

function buildChevronGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0.065)
  shape.lineTo(0.065, -0.025)
  shape.lineTo(0.04, -0.05)
  shape.lineTo(0, 0.012)
  shape.lineTo(-0.04, -0.05)
  shape.lineTo(-0.065, -0.025)
  shape.closePath()
  const geo = new THREE.ShapeGeometry(shape)
  geo.rotateX(Math.PI / 2)
  return geo
}

function disposeObjectSubtree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.InstancedMesh ||
      obj instanceof THREE.Line
    ) {
      obj.geometry?.dispose()
      const materials = Array.isArray(obj.material)
        ? obj.material
        : [obj.material]
      for (const mat of materials) {
        if (!mat) continue
        if ('map' in mat && mat.map instanceof THREE.Texture) {
          mat.map.dispose()
        }
        mat.dispose()
      }
    }
  })
}

export const SmartShelfMap3D = forwardRef<
  SmartShelfMap3DHandle,
  SmartShelfMap3DProps
>(function SmartShelfMap3D({ selectedCopy, shelves, onWebGLUnavailable }, ref) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const targetPillRef = useRef<HTMLDivElement | null>(null)
  const entrancePillRef = useRef<HTMLDivElement | null>(null)
  const shelfLabelRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const tableLabelRefs = useRef<Map<string, HTMLDivElement>>(new Map())

  const onWebGLUnavailableRef = useRef(onWebGLUnavailable)
  onWebGLUnavailableRef.current = onWebGLUnavailable

  const floorId = selectedCopy.shelf?.map_floor_id ?? 'floor-2'
  const targetShelfId = selectedCopy.shelf?.id ?? ''
  const targetShelfCode = selectedCopy.shelf?.shelf_code ?? 'S01'

  const otherFloorShelves = useMemo(
    () =>
      shelves.filter(
        (item) =>
          item.map_floor_id === floorId &&
          item.map_x !== null &&
          item.map_y !== null &&
          item.id !== targetShelfId
      ),
    [floorId, shelves, targetShelfId]
  )

  const floorStudyTables = useMemo(
    () => getFloorStudyTables(floorId),
    [floorId]
  )

  const sceneStateRef = useRef<{
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    renderer: THREE.WebGLRenderer
    staticFloorGroup: THREE.Group
    shelvesGroup: THREE.Group
    pathGroup: THREE.Group
    targetBookMesh: THREE.Mesh | null
    targetBookRestZ: number
    targetBookSlideProgress: number
    targetLabelWorldPos: THREE.Vector3 | null
    entranceLabelWorldPos: THREE.Vector3
    shelfAnchors: Array<{ id: string; pos: THREE.Vector3 }>
    tableAnchors: Array<{ code: string; pos: THREE.Vector3 }>
    puck: ReturnType<typeof buildNavigationPuck>
    routeCurve: THREE.Curve<THREE.Vector3> | null
    guideCurve: THREE.Curve<THREE.Vector3> | null
    chevrons: Array<{ mesh: THREE.Mesh; offset: number }>
    puckTotalLen: number
    puckDist: number
    isMoving: boolean
    lastStandingPos: Point2D | null
    currentFloorId: string | null
    cameraLerp: {
      active: boolean
      posGoal: THREE.Vector3
      targetGoal: THREE.Vector3
    } | null
  } | null>(null)

  function rebuildDiorama(
    activeFloorId: string,
    activeShelfId: string,
    activeShelfCode: string,
    allShelves: Shelf[],
    startFromCurrentPos: boolean
  ) {
    const state = sceneStateRef.current
    if (!state) return

    const floorShelves = allShelves.filter(
      (s) =>
        s.map_floor_id === activeFloorId &&
        s.map_x !== null &&
        s.map_y !== null
    )
    const targetShelf =
      floorShelves.find((s) => s.id === activeShelfId) ?? null

    // 1. Rebuild floor maquette slab & enclosure if floor changed
    if (state.currentFloorId !== activeFloorId) {
      for (const child of state.staticFloorGroup.children) {
        disposeObjectSubtree(child)
      }
      state.staticFloorGroup.clear()
      state.currentFloorId = activeFloorId

      const floorSlabGeo = new THREE.BoxGeometry(22.2, 0.22, 11.1)
      const floorSlab = new THREE.Mesh(
        floorSlabGeo,
        new THREE.MeshStandardMaterial({
          color: '#F8F7F4',
          roughness: 0.9,
        })
      )
      floorSlab.position.set(0, -0.11, 0)
      floorSlab.receiveShadow = true
      state.staticFloorGroup.add(floorSlab)

      const floorEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(floorSlabGeo),
        new THREE.LineBasicMaterial({ color: '#D1D5DB' })
      )
      floorEdges.position.copy(floorSlab.position)
      state.staticFloorGroup.add(floorEdges)

      const plinthGeo = new THREE.BoxGeometry(22.5, 0.14, 11.4)
      const plinth = new THREE.Mesh(
        plinthGeo,
        new THREE.MeshStandardMaterial({
          color: '#EAE7DF',
          roughness: 0.92,
        })
      )
      plinth.position.set(0, -0.22, 0)
      plinth.receiveShadow = true
      state.staticFloorGroup.add(plinth)

      // Subtle zone floor inlays
      const zones = FLOOR_ZONES[activeFloorId] ?? []
      zones.forEach((zone, zIdx) => {
        const bounds = svgRectToWorldBounds(
          zone.x,
          zone.y,
          zone.width,
          zone.height
        )
        const inlayGeo = new THREE.BoxGeometry(bounds.width, 0.012, bounds.depth)
        const inlay = new THREE.Mesh(
          inlayGeo,
          new THREE.MeshStandardMaterial({
            color: ZONE_FLOOR_TINTS[zIdx % ZONE_FLOOR_TINTS.length],
            roughness: 0.94,
          })
        )
        inlay.position.set(bounds.centerX, 0.006, bounds.centerZ)
        inlay.receiveShadow = true
        state.staticFloorGroup.add(inlay)

        const borderLine = new THREE.LineSegments(
          new THREE.EdgesGeometry(inlayGeo),
          new THREE.LineBasicMaterial({ color: '#D1D5DB' })
        )
        borderLine.position.copy(inlay.position)
        state.staticFloorGroup.add(borderLine)
      })

      // Translucent matte architectural perimeter walls (N, W, E) with fine linework
      const glassWallMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.68,
        roughness: 0.35,
      })
      const wallSpecs: Array<{
        w: number
        h: number
        d: number
        x: number
        z: number
      }> = [
        { w: 22.2, h: 0.88, d: 0.12, x: 0, z: -5.49 },
        { w: 0.12, h: 0.88, d: 11.1, x: -11.04, z: 0 },
        { w: 0.12, h: 0.88, d: 11.1, x: 11.04, z: 0 },
      ]
      for (const ws of wallSpecs) {
        const geo = new THREE.BoxGeometry(ws.w, ws.h, ws.d)
        const mesh = new THREE.Mesh(geo, glassWallMat)
        mesh.position.set(ws.x, ws.h / 2, ws.z)
        mesh.castShadow = true
        mesh.receiveShadow = true
        state.staticFloorGroup.add(mesh)

        const edge = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({ color: '#D1D5DB' })
        )
        edge.position.copy(mesh.position)
        state.staticFloorGroup.add(edge)
      }

      // Main Entrance / Stairs & Lift architectural zone
      const entGeo = new THREE.BoxGeometry(4.0, 0.08, 1.15)
      const entPlatform = new THREE.Mesh(
        entGeo,
        new THREE.MeshStandardMaterial({ color: '#E9ECEF', roughness: 0.85 })
      )
      entPlatform.position.set(svgToWorldX(100), 0.04, svgToWorldZ(238))
      entPlatform.receiveShadow = true
      state.staticFloorGroup.add(entPlatform)

      const entEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(entGeo),
        new THREE.LineBasicMaterial({ color: '#CBD5E1' })
      )
      entEdges.position.copy(entPlatform.position)
      state.staticFloorGroup.add(entEdges)

      if (activeFloorId === 'floor-2') {
        // Minimal architectural step treads
        for (let t = 0; t < 4; t++) {
          const stepGeo = new THREE.BoxGeometry(1.15, 0.05, 0.22)
          const stepMesh = new THREE.Mesh(
            stepGeo,
            new THREE.MeshStandardMaterial({
              color: '#CBD5E1',
              roughness: 0.8,
            })
          )
          stepMesh.position.set(
            svgToWorldX(100) - 1.05,
            0.105 + t * 0.05,
            svgToWorldZ(238) + 0.22 - t * 0.22
          )
          stepMesh.receiveShadow = true
          state.staticFloorGroup.add(stepMesh)
        }
      }

      state.entranceLabelWorldPos.set(
        svgToWorldX(100),
        0.24,
        svgToWorldZ(238)
      )

      // Circulation desk (Floor 1) + 4 Quiet Study Tables with sleek chairs
      if (activeFloorId === 'floor-1') {
        const deskBaseGeo = new THREE.BoxGeometry(4.3, 0.72, 0.88)
        const deskBase = new THREE.Mesh(
          deskBaseGeo,
          new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.85 })
        )
        deskBase.position.set(svgToWorldX(270), 0.36, svgToWorldZ(238))
        deskBase.castShadow = true
        deskBase.receiveShadow = true
        state.staticFloorGroup.add(deskBase)

        const deskEdge = new THREE.LineSegments(
          new THREE.EdgesGeometry(deskBaseGeo),
          new THREE.LineBasicMaterial({ color: '#D1D5DB' })
        )
        deskEdge.position.copy(deskBase.position)
        state.staticFloorGroup.add(deskEdge)

        const deskTop = new THREE.Mesh(
          new THREE.BoxGeometry(4.42, 0.045, 0.98),
          new THREE.MeshStandardMaterial({ color: '#C8A882', roughness: 0.72 })
        )
        deskTop.position.set(svgToWorldX(270), 0.74, svgToWorldZ(238))
        deskTop.castShadow = true
        state.staticFloorGroup.add(deskTop)
      }

      const studyTables = getFloorStudyTables(activeFloorId)
      state.tableAnchors = []
      for (const tbl of studyTables) {
        const deskUnit = buildMinimalStudyDesk(tbl.width, tbl.depth)
        deskUnit.position.set(tbl.x, 0, tbl.z)
        state.staticFloorGroup.add(deskUnit)
        state.tableAnchors.push({
          code: tbl.code,
          pos: new THREE.Vector3(tbl.x, 0.86, tbl.z),
        })
      }
    }

    // 2. Rebuild slim architectural shelves + packed InstancedMesh book spines
    for (const child of state.shelvesGroup.children) {
      disposeObjectSubtree(child)
    }
    state.shelvesGroup.clear()
    state.targetBookMesh = null
    state.targetLabelWorldPos = null
    state.shelfAnchors = []

    const targetTierIndex = parseShelfTierIndex(activeShelfCode)

    const slimFrameMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.55,
      metalness: 0.25,
    })
    const targetFrameMat = new THREE.MeshStandardMaterial({
      color: '#1E3A5F',
      roughness: 0.42,
      metalness: 0.2,
    })
    const oakShelfMat = new THREE.MeshStandardMaterial({
      color: '#C8A882',
      roughness: 0.74,
    })
    const dividerMat = new THREE.MeshStandardMaterial({
      color: '#E7E4DC',
      roughness: 0.88,
    })
    const targetHighlightBarMat = new THREE.MeshStandardMaterial({
      color: '#1E3A5F',
      roughness: 0.45,
    })

    // Gather all non-target books to render via one fast InstancedMesh
    const bookPlacements: Array<{
      matrix: THREE.Matrix4
      colorHex: string
    }> = []
    const dummy = new THREE.Object3D()

    const booksPerTier = 18
    const usableWidth = RACK_WIDTH - 0.14
    const slotStep = usableWidth / booksPerTier
    const startSlotX = -usableWidth / 2 + slotStep / 2
    const targetSlotIdx = 9

    for (const item of floorShelves) {
      const isTargetRack = item.id === activeShelfId
      const cx = svgToWorldX(Number(item.map_x))
      const cz = svgToWorldZ(Number(item.map_y))

      const rackGroup = new THREE.Group()
      rackGroup.position.set(cx, 0, cz)

      const activeFrame = isTargetRack ? targetFrameMat : slimFrameMat

      // Crisp ground architectural perimeter under target rack
      if (isTargetRack) {
        const footprintGeo = new THREE.PlaneGeometry(
          RACK_WIDTH + 0.3,
          RACK_DEPTH + 0.3
        )
        const footprint = new THREE.Mesh(
          footprintGeo,
          new THREE.MeshBasicMaterial({
            color: '#1E3A5F',
            transparent: true,
            opacity: 0.1,
            side: THREE.DoubleSide,
          })
        )
        footprint.rotation.x = -Math.PI / 2
        footprint.position.y = 0.015
        rackGroup.add(footprint)

        const footprintEdges = new THREE.LineSegments(
          new THREE.EdgesGeometry(footprintGeo),
          new THREE.LineBasicMaterial({ color: '#1E3A5F' })
        )
        footprintEdges.rotation.x = -Math.PI / 2
        footprintEdges.position.y = 0.017
        rackGroup.add(footprintEdges)
      }

      // Slim upright end posts (4 corners, 0.032 thickness) + top tie bars
      const postPositions: Array<[number, number]> = [
        [-RACK_WIDTH / 2 + 0.025, -RACK_DEPTH / 2 + 0.025],
        [RACK_WIDTH / 2 - 0.025, -RACK_DEPTH / 2 + 0.025],
        [-RACK_WIDTH / 2 + 0.025, RACK_DEPTH / 2 - 0.025],
        [RACK_WIDTH / 2 - 0.025, RACK_DEPTH / 2 - 0.025],
      ]
      for (const [px, pz] of postPositions) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.034, RACK_HEIGHT, 0.034),
          activeFrame
        )
        post.position.set(px, RACK_HEIGHT / 2, pz)
        post.castShadow = true
        rackGroup.add(post)
      }

      // Slim architectural backing plate + top cap
      const backPlate = new THREE.Mesh(
        new THREE.BoxGeometry(RACK_WIDTH - 0.04, RACK_HEIGHT - 0.06, 0.016),
        dividerMat
      )
      backPlate.position.set(0, RACK_HEIGHT / 2, -RACK_DEPTH / 2 + 0.02)
      backPlate.castShadow = true
      backPlate.receiveShadow = true
      rackGroup.add(backPlate)

      const topBar = new THREE.Mesh(
        new THREE.BoxGeometry(RACK_WIDTH, 0.028, RACK_DEPTH),
        activeFrame
      )
      topBar.position.set(0, RACK_HEIGHT - 0.014, 0)
      topBar.castShadow = true
      topBar.receiveShadow = true
      rackGroup.add(topBar)

      const seedBase = hashString(item.id)

      for (let tierIdx = 0; tierIdx < TIER_Y_LEVELS.length; tierIdx++) {
        const plankY = TIER_Y_LEVELS[tierIdx]
        const isTargetTier = isTargetRack && tierIdx === targetTierIndex

        const plank = new THREE.Mesh(
          new THREE.BoxGeometry(RACK_WIDTH - 0.04, 0.028, RACK_DEPTH - 0.03),
          oakShelfMat
        )
        plank.position.set(0, plankY, 0)
        plank.castShadow = true
        plank.receiveShadow = true
        rackGroup.add(plank)

        // Subtle #1E3A5F highlight bar exclusively on the target shelf tier
        if (isTargetTier) {
          const highlightBar = new THREE.Mesh(
            new THREE.BoxGeometry(RACK_WIDTH - 0.02, 0.036, 0.026),
            targetHighlightBarMat
          )
          highlightBar.position.set(0, plankY, RACK_DEPTH / 2 - 0.004)
          rackGroup.add(highlightBar)
        }

        for (let bIdx = 0; bIdx < booksPerTier; bIdx++) {
          const bookSeed = (seedBase + tierIdx * 43 + bIdx * 19) >>> 0
          const isTargetBook = isTargetTier && bIdx === targetSlotIdx

          // Natural clustered gap every ~9 slots except center target slot
          if (!isTargetBook && bookSeed % 13 === 0) continue

          const bx = startSlotX + bIdx * slotStep
          const restZ = 0.04

          if (isTargetBook) {
            const targetBookHeight = 0.34
            const targetBookThick = 0.078
            const targetBookDepth = 0.29

            const targetBook = new THREE.Mesh(
              new THREE.BoxGeometry(
                targetBookThick,
                targetBookHeight,
                targetBookDepth
              ),
              new THREE.MeshStandardMaterial({
                color: '#1E3A5F',
                roughness: 0.4,
              })
            )
            const by = plankY + 0.015 + targetBookHeight / 2
            targetBook.position.set(bx, by, restZ)
            targetBook.castShadow = true

            // Crisp cream/gold architectural spine band on front edge
            const spineBand = new THREE.Mesh(
              new THREE.BoxGeometry(targetBookThick + 0.003, 0.038, 0.012),
              new THREE.MeshStandardMaterial({
                color: '#EAD7A4',
                roughness: 0.55,
              })
            )
            spineBand.position.set(0, 0.08, targetBookDepth / 2 - 0.003)
            targetBook.add(spineBand)

            rackGroup.add(targetBook)
            state.targetBookMesh = targetBook
            state.targetBookRestZ = restZ
            state.targetBookSlideProgress = 0

            // World anchor directly above the protruding target book for crisp HTML pill projection
            state.targetLabelWorldPos = new THREE.Vector3(
              cx + bx,
              Math.max(RACK_HEIGHT + 0.16, by + targetBookHeight / 2 + 0.24),
              cz + restZ + 0.26
            )
          } else {
            const bh = 0.22 + (bookSeed % 6) * 0.022
            const bt = 0.052 + (bookSeed % 3) * 0.009
            const bd = 0.23 + (bookSeed % 3) * 0.015
            const by = plankY + 0.015 + bh / 2
            const bz = restZ - (0.02 - (bookSeed % 3) * 0.012)

            dummy.position.set(cx + bx, by, cz + bz)
            dummy.scale.set(bt, bh, bd)
            dummy.rotation.set(0, 0, 0)
            dummy.updateMatrix()

            bookPlacements.push({
              matrix: dummy.matrix.clone(),
              colorHex: BOOK_SPINE_TONES[bookSeed % BOOK_SPINE_TONES.length],
            })
          }
        }
      }

      state.shelvesGroup.add(rackGroup)
      if (!isTargetRack) {
        state.shelfAnchors.push({
          id: item.id,
          pos: new THREE.Vector3(cx, RACK_HEIGHT + 0.12, cz + 0.05),
        })
      }
    }

    // Create single InstancedMesh for all neutral book spines
    if (bookPlacements.length > 0) {
      const unitBookGeo = new THREE.BoxGeometry(1, 1, 1)
      const instancedMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        roughness: 0.72,
      })
      const instancedBooks = new THREE.InstancedMesh(
        unitBookGeo,
        instancedMat,
        bookPlacements.length
      )
      instancedBooks.castShadow = true
      instancedBooks.receiveShadow = true

      const tempColor = new THREE.Color()
      for (let i = 0; i < bookPlacements.length; i++) {
        instancedBooks.setMatrixAt(i, bookPlacements[i].matrix)
        tempColor.set(bookPlacements[i].colorHex)
        instancedBooks.setColorAt(i, tempColor)
      }
      instancedBooks.instanceMatrix.needsUpdate = true
      if (instancedBooks.instanceColor) {
        instancedBooks.instanceColor.needsUpdate = true
      }
      state.shelvesGroup.add(instancedBooks)
    }

    // 3. Build rounded orthogonal route ribbon, animated chevrons & navigation puck
    for (const child of state.pathGroup.children) {
      disposeObjectSubtree(child)
    }
    state.pathGroup.clear()
    state.chevrons = []

    if (!targetShelf) {
      state.routeCurve = null
      state.guideCurve = null
      state.isMoving = false
      return
    }

    const entrancePt = getEntranceSpawnPoint()
    const goalStandingPt = getShelfStandingPoint(targetShelf)
    const startPt =
      startFromCurrentPos && state.lastStandingPos
        ? state.lastStandingPos
        : entrancePt

    const obstacles = getFloorObstacles(activeFloorId, floorShelves)
    const guideWaypoints = buildOrthogonalWalkPath(
      entrancePt,
      goalStandingPt,
      obstacles
    )
    const travelWaypoints =
      startPt === entrancePt
        ? guideWaypoints
        : buildOrthogonalWalkPath(startPt, goalStandingPt, obstacles)

    const guideCurve = buildRoundedRouteCurve(guideWaypoints, 0.028)
    const travelCurve = buildRoundedRouteCurve(travelWaypoints, 0.028)

    state.guideCurve = guideCurve
    state.routeCurve = travelCurve

    if (guideCurve) {
      // Sleek rounded elevated #1E3A5F route ribbon
      const tubeGeo = new THREE.TubeGeometry(guideCurve, 96, 0.058, 10, false)
      const ribbonMesh = new THREE.Mesh(
        tubeGeo,
        new THREE.MeshStandardMaterial({
          color: '#1E3A5F',
          roughness: 0.45,
        })
      )
      ribbonMesh.scale.y = 0.28
      ribbonMesh.position.y = 0.018
      ribbonMesh.receiveShadow = true
      state.pathGroup.add(ribbonMesh)

      // Rounded ribbon start dot
      const startCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.068, 0.028, 16),
        new THREE.MeshBasicMaterial({ color: '#1E3A5F' })
      )
      startCap.position.set(entrancePt.x, 0.022, entrancePt.z)
      state.pathGroup.add(startCap)

      // Destination halo ring
      const destRing = new THREE.Mesh(
        new THREE.RingGeometry(0.18, 0.26, 28),
        new THREE.MeshBasicMaterial({
          color: '#1E3A5F',
          side: THREE.DoubleSide,
        })
      )
      destRing.rotation.x = -Math.PI / 2
      destRing.position.set(goalStandingPt.x, 0.02, goalStandingPt.z)
      state.pathGroup.add(destRing)

      // Animated crisp white directional chevrons flowing along route ribbon
      const totalGuideLen = guideCurve.getLength()
      const chevronCount = Math.max(4, Math.min(10, Math.floor(totalGuideLen / 1.4)))
      const chevronGeo = buildChevronGeometry()
      const chevronMat = new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })

      for (let c = 0; c < chevronCount; c++) {
        const mesh = new THREE.Mesh(
          chevronGeo,
          c === 0 ? chevronMat : chevronMat.clone()
        )
        state.pathGroup.add(mesh)
        state.chevrons.push({ mesh, offset: c / chevronCount })
      }
    }

    state.puckTotalLen = travelCurve ? travelCurve.getLength() : 0
    state.puckDist = 0
    state.isMoving = Boolean(travelCurve && state.puckTotalLen > 0.05)

    if (travelCurve) {
      const startPos = travelCurve.getPointAt(0)
      state.puck.root.position.set(startPos.x, 0, startPos.z)
    } else {
      state.puck.root.position.set(goalStandingPt.x, 0, goalStandingPt.z)
    }
    state.lastStandingPos = goalStandingPt

    // Subtle eased camera focus transition toward active aisle & rack
    const targetCx = svgToWorldX(Number(targetShelf.map_x))
    const targetCz = svgToWorldZ(Number(targetShelf.map_y))
    const focusTarget = new THREE.Vector3(
      targetCx * 0.42,
      0.55,
      targetCz * 0.42 + 0.35
    )
    const offset = state.camera.position.clone().sub(state.controls.target)
    state.cameraLerp = {
      active: true,
      targetGoal: focusTarget,
      posGoal: focusTarget.clone().add(offset),
    }
  }

  useImperativeHandle(
    ref,
    () => ({
      replayWalk() {
        const state = sceneStateRef.current
        if (!state) return
        state.lastStandingPos = null
        rebuildDiorama(floorId, targetShelfId, targetShelfCode, shelves, false)
      },
      resetCamera() {
        const state = sceneStateRef.current
        if (!state) return
        state.cameraLerp = {
          active: true,
          posGoal: DEFAULT_CAMERA_POS.clone(),
          targetGoal: DEFAULT_TARGET.clone(),
        }
      },
    }),
    [floorId, shelves, targetShelfCode, targetShelfId]
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const probeCanvas = document.createElement('canvas')
    const hasWebGL = Boolean(
      probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl')
    )
    if (!hasWebGL) {
      onWebGLUnavailableRef.current()
      return
    }

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      })
    } catch {
      onWebGLUnavailableRef.current()
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.04
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap

    const initWidth = Math.max(container.clientWidth, 300)
    const initHeight = Math.max(container.clientHeight, 300)
    const initAspect = initWidth / initHeight
    renderer.setSize(initWidth, initHeight, false)
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.display = 'block'
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#FAF9F6')

    const camera = new THREE.PerspectiveCamera(
      initAspect < 1.35 ? 38 : 28,
      initAspect,
      0.2,
      100
    )
    camera.position.copy(DEFAULT_CAMERA_POS)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(DEFAULT_TARGET)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.minDistance = 8
    controls.maxDistance = 32
    controls.minPolarAngle = 0.25
    controls.maxPolarAngle = Math.PI / 2 - 0.1
    controls.update()

    // Soft studio lighting for warm architectural maquette
    const hemiLight = new THREE.HemisphereLight('#FFFFFF', '#ECE9E1', 1.25)
    hemiLight.position.set(0, 18, 0)
    scene.add(hemiLight)

    const keyLight = new THREE.DirectionalLight('#FFFDF9', 1.08)
    keyLight.position.set(10, 18, 12)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(2048, 2048)
    keyLight.shadow.camera.near = 4
    keyLight.shadow.camera.far = 42
    keyLight.shadow.camera.left = -14
    keyLight.shadow.camera.right = 14
    keyLight.shadow.camera.top = 12
    keyLight.shadow.camera.bottom = -12
    keyLight.shadow.bias = -0.0004
    keyLight.shadow.radius = 2.5
    scene.add(keyLight)

    const bounceLight = new THREE.DirectionalLight('#F1F5F9', 0.35)
    bounceLight.position.set(-10, 10, -8)
    scene.add(bounceLight)

    const staticFloorGroup = new THREE.Group()
    const shelvesGroup = new THREE.Group()
    const pathGroup = new THREE.Group()
    scene.add(staticFloorGroup, shelvesGroup, pathGroup)

    const puck = buildNavigationPuck()
    scene.add(puck.root)

    sceneStateRef.current = {
      scene,
      camera,
      controls,
      renderer,
      staticFloorGroup,
      shelvesGroup,
      pathGroup,
      targetBookMesh: null,
      targetBookRestZ: 0.04,
      targetBookSlideProgress: 0,
      targetLabelWorldPos: null,
      entranceLabelWorldPos: new THREE.Vector3(
        svgToWorldX(100),
        0.24,
        svgToWorldZ(238)
      ),
      shelfAnchors: [],
      tableAnchors: [],
      puck,
      routeCurve: null,
      guideCurve: null,
      chevrons: [],
      puckTotalLen: 0,
      puckDist: 0,
      isMoving: false,
      lastStandingPos: null,
      currentFloorId: null,
      cameraLerp: null,
    }

    // Never fight user orbit drag
    const handleControlsStart = () => {
      if (sceneStateRef.current) {
        sceneStateRef.current.cameraLerp = null
      }
    }
    controls.addEventListener('start', handleControlsStart)

    const handleContextLost = (e: Event) => {
      e.preventDefault()
      onWebGLUnavailableRef.current()
    }
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost)

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 280)
        const h = Math.max(entry.contentRect.height, 260)
        const aspect = w / h
        camera.fov = aspect < 1.35 ? 38 : 28
        camera.aspect = aspect
        camera.updateProjectionMatrix()
        renderer.setSize(w, h, false)
      }
    })
    resizeObserver.observe(container)

    const projectVec = new THREE.Vector3()
    const tempPoint = new THREE.Vector3()
    const tempTan = new THREE.Vector3()

    let rafId = 0
    let prevTime = performance.now()

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate)
      const dt = Math.min((now - prevTime) / 1000, 0.05)
      prevTime = now

      const state = sceneStateRef.current
      if (!state) return

      // 1. Slide target Oxford Navy book smoothly out of its shelf slot
      if (state.targetBookMesh) {
        state.targetBookSlideProgress = Math.min(
          1,
          state.targetBookSlideProgress + dt * 1.35
        )
        const eased = 1 - Math.pow(1 - state.targetBookSlideProgress, 3)
        state.targetBookMesh.position.z =
          state.targetBookRestZ + eased * 0.26
      }

      // 2. Smoothly ease camera focus when copy changes / Replay Route / Reset View
      if (state.cameraLerp?.active) {
        const lerpRate = Math.min(1, dt * 4.2)
        state.controls.target.lerp(state.cameraLerp.targetGoal, lerpRate)
        state.camera.position.lerp(state.cameraLerp.posGoal, lerpRate)
        if (
          state.controls.target.distanceTo(state.cameraLerp.targetGoal) < 0.03 &&
          state.camera.position.distanceTo(state.cameraLerp.posGoal) < 0.05
        ) {
          state.cameraLerp.active = false
        }
      }

      // 3. Flow directional chevrons continuously along route ribbon
      if (state.guideCurve && state.chevrons.length > 0) {
        for (const item of state.chevrons) {
          const u = (item.offset + now * 0.00018) % 1
          state.guideCurve.getPointAt(u, tempPoint)
          state.guideCurve.getTangentAt(u, tempTan)
          item.mesh.position.set(tempPoint.x, 0.038, tempPoint.z)
          item.mesh.rotation.set(0, Math.atan2(tempTan.x, tempTan.z), 0)

          const edgeFade = Math.min(u * 12, (1 - u) * 12, 1)
          const mat = item.mesh.material as THREE.MeshBasicMaterial
          mat.opacity = 0.88 * edgeFade
        }
      }

      // 4. Glide 3D Navigation Puck cleanly along route curve & pulse ground halo
      const rippleProgress = (now * 0.00085) % 1
      const rippleScale = 1 + rippleProgress * 1.15
      state.puck.ripple.scale.set(rippleScale, rippleScale, 1)
      state.puck.rippleMat.opacity = (1 - rippleProgress) * 0.36

      if (state.isMoving && state.routeCurve && state.puckTotalLen > 0.05) {
        const speed = 3.1
        state.puckDist += dt * speed
        if (state.puckDist >= state.puckTotalLen) {
          state.puckDist = state.puckTotalLen
          state.isMoving = false
        }
        const u = Math.min(1, state.puckDist / state.puckTotalLen)
        state.routeCurve.getPointAt(u, tempPoint)
        state.routeCurve.getTangentAt(u, tempTan)

        state.puck.root.position.set(tempPoint.x, 0, tempPoint.z)
        const targetYaw = Math.atan2(tempTan.x, tempTan.z)
        let deltaYaw = targetYaw - state.puck.root.rotation.y
        while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2
        while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2
        state.puck.root.rotation.y += deltaYaw * Math.min(1, dt * 12)
      } else {
        // Settle facing north (-Z -> yaw = Math.PI) directly toward target shelf
        const facingYaw = Math.PI
        let deltaYaw = facingYaw - state.puck.root.rotation.y
        while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2
        while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2
        state.puck.root.rotation.y += deltaYaw * Math.min(1, dt * 8)
      }

      controls.update()
      renderer.render(scene, camera)

      // 5. Project 3D world anchors into crisp 2D HTML pill coordinates
      const cw = container.clientWidth
      const ch = container.clientHeight

      if (targetPillRef.current) {
        if (state.targetLabelWorldPos) {
          projectVec.copy(state.targetLabelWorldPos).project(camera)
          if (projectVec.z < 1) {
            const sx = (projectVec.x * 0.5 + 0.5) * cw
            const sy = (-projectVec.y * 0.5 + 0.5) * ch
            targetPillRef.current.style.opacity = '1'
            targetPillRef.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`
          } else {
            targetPillRef.current.style.opacity = '0'
          }
        } else {
          targetPillRef.current.style.opacity = '0'
        }
      }

      if (entrancePillRef.current) {
        projectVec.copy(state.entranceLabelWorldPos).project(camera)
        const sx = (projectVec.x * 0.5 + 0.5) * cw
        const sy = (-projectVec.y * 0.5 + 0.5) * ch
        if (projectVec.z < 1 && sx >= -20 && sx <= cw + 20 && sy >= -20 && sy <= ch + 20) {
          entrancePillRef.current.style.opacity = '1'
          entrancePillRef.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`
        } else {
          entrancePillRef.current.style.opacity = '0'
        }
      }

      for (const anchor of state.shelfAnchors) {
        const el = shelfLabelRefs.current.get(anchor.id)
        if (!el) continue
        projectVec.copy(anchor.pos).project(camera)
        const sx = (projectVec.x * 0.5 + 0.5) * cw
        const sy = (-projectVec.y * 0.5 + 0.5) * ch
        if (projectVec.z < 1 && sx >= -20 && sx <= cw + 20 && sy >= -20 && sy <= ch + 20) {
          el.style.opacity = '1'
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`
        } else {
          el.style.opacity = '0'
        }
      }

      for (const anchor of state.tableAnchors) {
        const el = tableLabelRefs.current.get(anchor.code)
        if (!el) continue
        projectVec.copy(anchor.pos).project(camera)
        const sx = (projectVec.x * 0.5 + 0.5) * cw
        const sy = (-projectVec.y * 0.5 + 0.5) * ch
        if (projectVec.z < 1 && sx >= -20 && sx <= cw + 20 && sy >= -20 && sy <= ch + 20) {
          el.style.opacity = '1'
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`
        } else {
          el.style.opacity = '0'
        }
      }
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      controls.removeEventListener('start', handleControlsStart)
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        handleContextLost
      )
      controls.dispose()
      disposeObjectSubtree(scene)
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
      sceneStateRef.current = null
    }
  }, [])

  useEffect(() => {
    const state = sceneStateRef.current
    if (!state) return
    const switchingSameFloor =
      state.currentFloorId === floorId && Boolean(state.lastStandingPos)

    rebuildDiorama(
      floorId,
      targetShelfId,
      targetShelfCode,
      shelves,
      switchingSameFloor
    )
  }, [floorId, shelves, targetShelfCode, targetShelfId])

  const shelfCodePill = selectedCopy.shelf
    ? `${selectedCopy.shelf.rack_code} · ${selectedCopy.shelf.shelf_code}`
    : ''

  return (
    <div className="relative h-[320px] w-full overflow-hidden bg-[#FAF9F6] sm:h-[390px] md:h-[430px]">
      <div
        ref={containerRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label={`Interactive 3D architectural floor map highlighting ${selectedCopy.shelf?.display_label ?? 'target shelf'}`}
      />

      {/* Crisp projected 2D HTML labels pinned over the WebGL canvas */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {floorStudyTables.map((tbl) => (
          <div
            key={tbl.code}
            ref={(el) => {
              if (el) tableLabelRefs.current.set(tbl.code, el)
              else tableLabelRefs.current.delete(tbl.code)
            }}
            style={{ opacity: 0, left: 0, top: 0 }}
            className="absolute z-10 inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#6B7280]"
          >
            {tbl.reservable ? (
              <span className="h-1.5 w-1.5 rounded-full bg-[#1E3A5F]" />
            ) : null}
            <span>{tbl.reservable ? `${tbl.code} · Project` : tbl.code}</span>
          </div>
        ))}

        {otherFloorShelves.map((item) => (
          <div
            key={item.id}
            ref={(el) => {
              if (el) shelfLabelRefs.current.set(item.id, el)
              else shelfLabelRefs.current.delete(item.id)
            }}
            style={{ opacity: 0, left: 0, top: 0 }}
            className="absolute z-10 flex flex-col items-center"
          >
            <div className="rounded border border-[#D1D5DB] bg-white px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#374151] shadow-xs">
              {item.rack_code} · {item.shelf_code}
            </div>
            <div className="h-2 w-px bg-[#9CA3AF]" />
            <div className="h-1 w-1 rounded-full bg-[#9CA3AF]" />
          </div>
        ))}

        <div
          ref={entrancePillRef}
          style={{ opacity: 0, left: 0, top: 0 }}
          className="absolute z-20 rounded border border-[#D1D5DB] bg-white px-2 py-0.5 text-[10px] font-medium tracking-tight text-[#4B5563] shadow-xs"
        >
          {floorId === 'floor-1' ? 'Main Entrance' : 'Stairs & Lift'}
        </div>

        {shelfCodePill ? (
          <div
            ref={targetPillRef}
            style={{ opacity: 0, left: 0, top: 0 }}
            className="absolute z-30 flex flex-col items-center"
          >
            <div className="flex items-center gap-1.5 rounded-md border border-[#152943] bg-[#1E3A5F] px-2.5 py-1 text-[11px] font-medium text-white shadow-sm">
              <span className="font-mono tabular-nums">{shelfCodePill}</span>
              <span className="text-[#CBD5E1]">·</span>
              <span className="font-mono tabular-nums text-[#E2E8F0]">
                {selectedCopy.accession_number}
              </span>
            </div>
            <div className="h-2.5 w-px bg-[#1E3A5F]" />
            <div className="h-1.5 w-1.5 rounded-full bg-[#1E3A5F]" />
          </div>
        ) : null}
      </div>

      <div className="pointer-events-none absolute right-3 bottom-3 rounded border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] text-[#6B7280]">
        Drag to rotate · Scroll to zoom
      </div>
    </div>
  )
})
