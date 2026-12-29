"use client";

import { useEffect, useRef } from "react";
import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MapLibreMap,
} from "maplibre-gl";

import { useMap } from "@/components/ui/map";
import { NIGHT_LIGHTS_TILES } from "@/registry/flight";
import { getSubsolarPoint } from "@/registry/flight-sun";

import { clock, prefersReducedMotion } from "./clock";

type GL = WebGLRenderingContext | WebGL2RenderingContext;
type RGB = [number, number, number];

export type NightLook = {
  /** Colour and strength of the deepest night. */
  color: string;
  opacity: number;
  /** The band of low sun along the edge of the night. */
  dusk: string;
  duskOpacity: number;
  /** City lights. */
  lights: string;
};

const RAD = Math.PI / 180;
const LAYER_ID = "home-night-sky";
const COLUMNS = 180;
const ROWS = 90;
/** Tile zoom of the city lights: 8 × 8 tiles, 2048 pixels around the world. */
const LIGHTS_ZOOM = 3;
const LIGHTS_TILES = 2 ** LIGHTS_ZOOM;
const TILE = 256;
/** Tiles sent to the GPU per frame, so loading never holds one up. */
const UPLOADS_PER_FRAME = 3;
/** Time constant of the fades, in milliseconds. */
const FADE = 220;

const VERTEX = `
attribute vec2 a_lnglat;
uniform mat4 u_matrix;
uniform vec4 u_horizon;
varying vec3 v_position;
varying float v_column;
void main() {
  float flat_radius = cos(a_lnglat.y);
  vec3 position = vec3(
    sin(a_lnglat.x) * flat_radius,
    sin(a_lnglat.y),
    cos(a_lnglat.x) * flat_radius
  );
  v_position = position;
  v_column = a_lnglat.x / 6.283185307 + 0.5;
  gl_Position = u_matrix * vec4(position, 1.0);
  // MapLibre's own trick: whatever is past the horizon falls out of clip space.
  gl_Position.z =
    (1.0 - dot(position, u_horizon.xyz) - u_horizon.w) * gl_Position.w;
}`;

const FRAGMENT = `
precision highp float;
uniform vec3 u_sun;
uniform vec4 u_night;
uniform vec4 u_dusk;
uniform vec4 u_lights;
uniform sampler2D u_cities;
varying vec3 v_position;
varying float v_column;
void main() {
  vec3 normal = normalize(v_position);
  float sun = degrees(asin(clamp(dot(normal, u_sun), -1.0, 1.0)));
  float night = u_night.a * (1.0 - smoothstep(-16.0, 3.0, sun));
  float low = (sun + 2.0) / 4.5;
  float dusk = u_dusk.a * exp(-low * low);

  float latitude = clamp(normal.y, -0.9963, 0.9963);
  float row = 0.5 - log((1.0 + latitude) / (1.0 - latitude)) / 12.566370614;
  float glow = texture2D(u_cities, vec2(v_column, row), -0.6).r;
  float city = pow(max(0.0, (glow - 0.17) / 0.83), 0.75);
  float lights = u_lights.a * min(1.0, city) * (1.0 - smoothstep(-9.0, -0.8, sun));

  // Night, then dusk, then cities, each over the last (premultiplied).
  vec4 color = vec4(u_night.rgb * night, night);
  color = vec4(u_dusk.rgb * dusk, dusk) + color * (1.0 - dusk);
  color = vec4(u_lights.rgb * lights, lights) + color * (1.0 - lights);
  gl_FragColor = color;
}`;

const parseColor = (hex: string): RGB => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  ];
};

function compile(gl: GL, type: number, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

/**
 * Night, dusk and city lights in one draw call. The sun's position is a
 * uniform, so moving the clock redraws nothing on the CPU and the edge of
 * the night stays soft and continuous at any speed.
 */
class NightSkyLayer implements CustomLayerInterface {
  id = LAYER_ID;
  type = "custom" as const;
  private map: MapLibreMap | null = null;
  private program: WebGLProgram | null = null;
  private vertices: WebGLBuffer | null = null;
  private indices: WebGLBuffer | null = null;
  private cities: WebGLTexture | null = null;
  private count = 0;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private position = 0;
  private queue: { x: number; y: number; image: ImageBitmap }[] = [];
  private pending = LIGHTS_TILES ** 2;
  private abort = new AbortController();
  private last = 0;
  /** Eased values: night, dusk and lights as RGBA. */
  private now: number[] | null = null;
  private goal: number[] = [];

  /** Fades to a look; zero opacity switches a part off. */
  set(look: NightLook, night: boolean, lights: boolean) {
    this.goal = [
      ...parseColor(look.color),
      night ? look.opacity : 0,
      ...parseColor(look.dusk),
      night ? look.duskOpacity : 0,
      ...parseColor(look.lights),
      lights ? 1 : 0,
    ];
    this.map?.triggerRepaint();
  }

  onAdd(map: MapLibreMap, gl: GL) {
    this.map = map;
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    this.program = program;
    for (const name of [
      "matrix",
      "horizon",
      "sun",
      "night",
      "dusk",
      "lights",
      "cities",
    ]) {
      this.uniforms[name] = gl.getUniformLocation(program, `u_${name}`);
    }
    this.position = gl.getAttribLocation(program, "a_lnglat");

    const points: number[] = [];
    const triangles: number[] = [];
    for (let row = 0; row <= ROWS; row += 1) {
      for (let column = 0; column <= COLUMNS; column += 1) {
        points.push(
          ((column / COLUMNS) * 360 - 180) * RAD,
          (90 - (row / ROWS) * 180) * RAD,
        );
        if (row === ROWS || column === COLUMNS) continue;
        const a = row * (COLUMNS + 1) + column;
        const b = a + COLUMNS + 1;
        triangles.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    this.count = triangles.length;
    this.vertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertices);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    this.indices = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indices);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint16Array(triangles),
      gl.STATIC_DRAW,
    );

    this.cities = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.cities);
    const size = LIGHTS_TILES * TILE;
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.LUMINANCE,
      size,
      size,
      0,
      gl.LUMINANCE,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.load();
  }

  private load() {
    const { signal } = this.abort;
    for (let y = 0; y < LIGHTS_TILES; y += 1) {
      for (let x = 0; x < LIGHTS_TILES; x += 1) {
        const url = NIGHT_LIGHTS_TILES.replace("{z}", String(LIGHTS_ZOOM))
          .replace("{y}", String(y))
          .replace("{x}", String(x));
        fetch(url, { signal })
          .then((response) => {
            if (!response.ok) throw new Error(String(response.status));
            return response.blob();
          })
          .then((blob) => createImageBitmap(blob))
          .then((image) => {
            if (signal.aborted) image.close();
            else this.queue.push({ x, y, image });
          })
          .catch(() => {
            // A missing tile only leaves its own cities dark.
            this.pending -= 1;
          })
          .finally(() => {
            if (!signal.aborted) this.map?.triggerRepaint();
          });
      }
    }
  }

  private upload(gl: GL) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (const { x, y, image } of this.queue.splice(0, UPLOADS_PER_FRAME)) {
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        x * TILE,
        y * TILE,
        gl.LUMINANCE,
        gl.UNSIGNED_BYTE,
        image,
      );
      image.close();
      this.pending -= 1;
    }
    if (this.pending === 0) {
      this.pending = -1;
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
    }
    this.map?.triggerRepaint();
  }

  render(gl: GL, { defaultProjectionData }: CustomRenderMethodInput) {
    if (!this.program || !this.map) return;
    const time = performance.now();
    const step = Math.min(64, time - this.last);
    this.last = time;
    if (!this.now) {
      this.now = this.goal.slice();
      this.now[11] = 0;
    }
    // Hold the cities back until every tile is there, then fade them in.
    const goal = this.goal.slice();
    if (this.pending >= 0) goal[11] = 0;
    const ease = prefersReducedMotion() ? 1 : 1 - Math.exp(-step / FADE);
    let moving = false;
    this.now = this.now.map((value, i) => {
      const gap = goal[i] - value;
      if (Math.abs(gap) < 0.002) return goal[i];
      moving = true;
      return value + gap * ease;
    });

    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.cities);
    if (this.queue.length > 0 || this.pending === 0) this.upload(gl);

    const sun = getSubsolarPoint(clock.time);
    const flat = Math.cos(sun.latitude * RAD);
    const { uniforms, now } = this;
    gl.uniformMatrix4fv(
      uniforms.matrix,
      false,
      new Float32Array(defaultProjectionData.mainMatrix as Iterable<number>),
    );
    gl.uniform4fv(uniforms.horizon, defaultProjectionData.clippingPlane);
    gl.uniform3f(
      uniforms.sun,
      Math.sin(sun.longitude * RAD) * flat,
      Math.sin(sun.latitude * RAD),
      Math.cos(sun.longitude * RAD) * flat,
    );
    gl.uniform4fv(uniforms.night, now.slice(0, 4));
    gl.uniform4fv(uniforms.dusk, now.slice(4, 8));
    gl.uniform4fv(uniforms.lights, now.slice(8, 12));
    gl.uniform1i(uniforms.cities, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertices);
    gl.enableVertexAttribArray(this.position);
    gl.vertexAttribPointer(this.position, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indices);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    if (moving) this.map.triggerRepaint();
  }

  onRemove(_map: MapLibreMap, gl: GL) {
    this.abort.abort();
    this.queue.forEach(({ image }) => image.close());
    this.queue = [];
    gl.deleteProgram(this.program);
    gl.deleteBuffer(this.vertices);
    gl.deleteBuffer(this.indices);
    gl.deleteTexture(this.cities);
    this.map = null;
  }
}

/** Night and city lights under every scene, driven by the page's clock. */
export function NightSky({
  look,
  night,
  lights,
}: {
  look: NightLook;
  night: boolean;
  lights: boolean;
}) {
  const { map, isLoaded } = useMap();
  const layer = useRef<NightSkyLayer | null>(null);

  useEffect(() => {
    if (!map || !isLoaded) return;
    const next = new NightSkyLayer();
    layer.current = next;
    map.addLayer(next);
    const unsubscribe = clock.subscribe(() => map.triggerRepaint());
    return () => {
      unsubscribe();
      layer.current = null;
      try {
        if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
      } catch {
        // The map or its style may already be disposed.
      }
    };
  }, [map, isLoaded]);

  useEffect(() => {
    layer.current?.set(look, night, lights);
  }, [map, isLoaded, look, night, lights]);

  return null;
}
