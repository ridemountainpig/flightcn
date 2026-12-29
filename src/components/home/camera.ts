import type { Map as MapLibreMap } from "maplibre-gl";

import { prefersReducedMotion, type LngLat } from "./clock";

export type Shot = {
  center: LngLat;
  zoom: number;
  pitch: number;
  bearing: number;
  /** Where the globe's centre sits, as an offset from the screen's middle. */
  shift: [x: number, y: number];
};

const RAD = Math.PI / 180;
const ease = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);

export const wrapLng = (lng: number) =>
  ((((lng + 180) % 360) + 360) % 360) - 180;

/** Zoom that draws the globe with this radius in CSS pixels. */
export function zoomForRadius(radius: number, latitude: number) {
  return Math.log2((radius * 2 * Math.PI * Math.cos(latitude * RAD)) / 512);
}
/** The same globe size, expressed at the equator. */
const level = (zoom: number, latitude: number) =>
  zoom - Math.log2(Math.cos(latitude * RAD));

const toUnit = ([lng, lat]: LngLat) => [
  Math.cos(lat * RAD) * Math.sin(lng * RAD),
  Math.sin(lat * RAD),
  Math.cos(lat * RAD) * Math.cos(lng * RAD),
];

function angleBetween(a: LngLat, b: LngLat) {
  const p = toUnit(a);
  const q = toUnit(b);
  const dot = p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  return Math.acos(Math.min(1, Math.max(-1, dot)));
}

function slerp(a: LngLat, b: LngLat, t: number): LngLat {
  const w = angleBetween(a, b);
  const s = Math.sin(w);
  if (s < 1e-6) return b;
  const p = toUnit(a);
  const q = toUnit(b);
  const i = Math.sin((1 - t) * w) / s;
  const j = Math.sin(t * w) / s;
  const v = p.map((x, k) => x * i + q[k] * j);
  return [
    Math.atan2(v[0], v[2]) / RAD,
    Math.asin(Math.min(1, Math.max(-1, v[1]))) / RAD,
  ];
}

/** Time constant of each of the two smoothing passes, in milliseconds. */
const FOLLOW = 250;

/** The shot `k` of the way from one to another, turning the short way. */
function mix(a: Shot, b: Shot, k: number): Shot {
  const center = slerp(a.center, b.center, k);
  const za = level(a.zoom, a.center[1]);
  const zb = level(b.zoom, b.center[1]);
  const turn = ((b.bearing - a.bearing + 540) % 360) - 180;
  return {
    center,
    zoom: za + (zb - za) * k + Math.log2(Math.cos(center[1] * RAD)),
    pitch: a.pitch + (b.pitch - a.pitch) * k,
    bearing: a.bearing + turn * k,
    shift: [
      a.shift[0] + (b.shift[0] - a.shift[0]) * k,
      a.shift[1] + (b.shift[1] - a.shift[1]) * k,
    ],
  };
}

/** How far apart two shots are, in pixels or so. */
function gap(a: Shot, b: Shot) {
  return (
    angleBetween(a.center, b.center) * 400 +
    Math.abs(level(a.zoom, a.center[1]) - level(b.zoom, b.center[1])) * 400 +
    Math.abs(a.pitch - b.pitch) * 4 +
    Math.abs(((b.bearing - a.bearing + 540) % 360) - 180) * 4 +
    Math.hypot(a.shift[0] - b.shift[0], a.shift[1] - b.shift[1])
  );
}

/** Flies the map between shots, and lets a drag spin it in between. */
export class Camera {
  shot: Shot;
  private frame = 0;
  private resume: ReturnType<typeof setTimeout> | undefined;
  /** Idle spin in degrees of longitude per second; 0 holds still. */
  private drift = 0;
  /** The first smoothing pass of a follow under way. */
  private lead: Shot | null = null;
  private base: Shot;

  constructor(
    private map: MapLibreMap,
    shot: Shot,
  ) {
    this.shot = shot;
    this.base = shot;
    this.apply(shot);
  }

  private apply(shot: Shot) {
    this.shot = shot;
    const [x, y] = shot.shift;
    this.map.jumpTo({
      center: shot.center,
      zoom: shot.zoom,
      pitch: shot.pitch,
      bearing: shot.bearing,
      padding: {
        left: Math.max(0, x * 2),
        right: Math.max(0, -x * 2),
        top: Math.max(0, y * 2),
        bottom: Math.max(0, -y * 2),
      },
    });
  }

  stop() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.resume);
    this.frame = 0;
    this.lead = null;
  }

  /** Draws fewer pixels on machines that cannot keep up. */
  private pace(ms: number) {
    const ratio = this.map.getPixelRatio();
    if (ms > 24 && ratio > 1) {
      this.map.setPixelRatio(Math.max(1, ratio * 0.75));
      // Resizing empties the canvas; fill it before anyone sees that.
      this.map.redraw();
    }
  }

  /**
   * Heads for a shot and keeps following it. Two low-pass filters in a row
   * start and stop softly, and a new shot halfway bends the path without
   * losing speed, so scrolling through sections is one movement.
   */
  follow(
    to: Shot,
    { drift = 0, onArrive }: { drift?: number; onArrive?: () => void } = {},
  ) {
    if (prefersReducedMotion()) return this.go(to, 0, { onArrive });
    let lead = this.lead ?? this.shot;
    // Undo the pull-back below, or it would be applied twice.
    let base = this.lead ? this.base : this.shot;
    this.stop();
    this.drift = drift;
    let target = to;
    let arrived = false;
    let last = performance.now();
    let frames = 0;
    let spent = 0;
    const step = (now: number) => {
      // Judge the pace by a stretch of frames, past the first few.
      frames += 1;
      if (frames > 5 && frames <= 35) spent += now - last;
      if (frames === 35) this.pace(spent / 30);
      const dt = Math.min(50, Math.max(0, now - last));
      last = now;
      const k = 1 - Math.exp(-dt / FOLLOW);
      if (drift) {
        const [lng, lat] = target.center;
        target = {
          ...target,
          center: [wrapLng(lng - (drift * dt) / 1000), lat],
        };
      }
      lead = mix(lead, target, k);
      base = mix(base, lead, k);
      this.lead = lead;
      this.base = base;
      const left = gap(base, target);
      if (!arrived && left < 12) {
        arrived = true;
        onArrive?.();
      }
      if (!drift && left < 0.2) {
        this.apply(target);
        this.lead = null;
        this.frame = 0;
        return;
      }
      // Pull back a little while the globe turns fast.
      const pull = 0.45 * angleBetween(base.center, lead.center);
      this.apply({ ...base, zoom: base.zoom - pull });
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  /** Reads the camera back after MapLibre's own gestures moved it. */
  sync() {
    const center = this.map.getCenter();
    this.shot = {
      center: [center.lng, center.lat],
      zoom: this.map.getZoom(),
      pitch: this.map.getPitch(),
      bearing: this.map.getBearing(),
      shift: this.shot.shift,
    };
  }

  go(
    to: Shot,
    ms: number,
    { drift = 0, onArrive }: { drift?: number; onArrive?: () => void } = {},
  ) {
    this.stop();
    this.drift = prefersReducedMotion() ? 0 : drift;
    const arrive = () => {
      onArrive?.();
      this.idle();
    };
    if (ms <= 0 || prefersReducedMotion()) {
      this.apply(to);
      return arrive();
    }
    const from = this.shot;
    const angle = angleBetween(from.center, to.center);
    const za = level(from.zoom, from.center[1]);
    const zb = level(to.zoom, to.center[1]);
    // Pull back on the way, so a long trip reads as a flight, not a smear.
    const top = Math.min(za, zb, Math.max(1.4, 4.4 - angle * 2.4));
    const dip = Math.max(0, Math.min(za, zb) - top);
    const turn = ((to.bearing - from.bearing + 540) % 360) - 180;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      const k = ease(t);
      const center = slerp(from.center, to.center, k);
      const zoom = za + (zb - za) * k - dip * Math.sin(Math.PI * k) ** 1.2;
      this.apply({
        center,
        zoom: zoom + Math.log2(Math.cos(center[1] * RAD)),
        pitch: from.pitch + (to.pitch - from.pitch) * k,
        bearing: from.bearing + turn * k,
        shift: [
          from.shift[0] + (to.shift[0] - from.shift[0]) * k,
          from.shift[1] + (to.shift[1] - from.shift[1]) * k,
        ],
      });
      if (t < 1) this.frame = requestAnimationFrame(step);
      else arrive();
    };
    this.frame = requestAnimationFrame(step);
  }

  /** Turns the globe slowly while nobody is touching it. */
  private idle() {
    if (!this.drift) return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(64, Math.max(0, now - last));
      last = now;
      const { center } = this.shot;
      this.apply({
        ...this.shot,
        center: [wrapLng(center[0] - (this.drift * dt) / 1000), center[1]],
      });
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  /** Turns the globe under the pointer. */
  spin(dx: number, dy: number) {
    const { center, zoom } = this.shot;
    const cos = Math.cos(center[1] * RAD);
    const radius = (512 * 2 ** zoom) / (2 * Math.PI * cos);
    const degrees = 1 / (radius * RAD);
    const lat = Math.max(-70, Math.min(70, center[1] + dy * degrees));
    this.apply({
      ...this.shot,
      center: [wrapLng(center[0] - (dx * degrees) / cos), lat],
      zoom: zoom + Math.log2(Math.cos(lat * RAD) / cos),
    });
  }

  /** Lets go at the speed of the drag, in pixels per millisecond. */
  release(vx: number, vy: number) {
    this.stop();
    const rest = () => {
      if (this.drift) this.resume = setTimeout(() => this.idle(), 2500);
    };
    if (prefersReducedMotion() || Math.hypot(vx, vy) < 0.05) return rest();
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.max(0, Math.min(40, now - last));
      last = now;
      this.spin(vx * dt, vy * dt);
      const decay = Math.exp(-dt / 420);
      vx *= decay;
      vy *= decay;
      if (Math.hypot(vx, vy) > 0.01) this.frame = requestAnimationFrame(step);
      else rest();
    };
    this.frame = requestAnimationFrame(step);
  }
}
