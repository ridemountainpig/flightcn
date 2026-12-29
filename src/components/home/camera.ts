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

/** Flies the map between shots, and lets a drag spin it in between. */
export class Camera {
  shot: Shot;
  private frame = 0;
  private resume: ReturnType<typeof setTimeout> | undefined;
  /** Idle spin in degrees of longitude per second; 0 holds still. */
  private drift = 0;

  constructor(
    private map: MapLibreMap,
    shot: Shot,
  ) {
    this.shot = shot;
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
