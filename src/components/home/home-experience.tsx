"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Pause, Play } from "lucide-react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { Mona_Sans } from "next/font/google";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { preconnect } from "react-dom";

import { AppHeader } from "@/components/app-header";
import type {
  FlightChaseCameraMode,
  RouteWindComparison,
} from "@/registry/flight";

import { Camera, wrapLng } from "./camera";
import {
  clock,
  DAY,
  playhead,
  prefersReducedMotion,
  useProgress,
  type LngLat,
} from "./clock";
import { CodePanel } from "./code-panel";
import {
  DEFAULT_LAYERS,
  departureOf,
  exploreShot,
  isWide,
  LAYERS,
  NIGHT_FLIGHTS,
  PLACES,
  RIDES,
  shotFor,
  WIND_ROUTES,
  type LayerId,
  type Layers,
  type RideFlight,
  type SceneId,
} from "./scenes";
import { Stars } from "./stars";
import { TimeRail } from "./time-rail";
import "./home.css";

/** The wide cut of Mona Sans, for this page's headlines. */
const display = Mona_Sans({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-home-display",
});

const HomeGlobe = dynamic(
  () => import("./home-globe").then((module) => module.HomeGlobe),
  { ssr: false, loading: () => null },
);

const HOUR = 3_600_000;
/** Spin of the first screen's globe, in degrees of longitude per second. */
const HERO_DRIFT = 1.5;
/** Seconds a whole flight takes when you ride along. */
const RIDE_SECONDS = 90;

const RIDE_MODES: readonly { id: FlightChaseCameraMode; name: string }[] = [
  { id: "chase", name: "Chase" },
  { id: "orbit", name: "Orbit" },
  { id: "forward", name: "Forward" },
];

function formatMinutes(minutes: number) {
  const total = Math.round(Math.abs(minutes));
  const hours = Math.floor(total / 60);
  return hours > 0 ? `${hours} h ${total % 60} min` : `${total} min`;
}

function Choice({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="home-chip pressable"
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: SceneId;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="home-section">
      <div className="home-copy">
        <h2>{title}</h2>
        {children}
      </div>
    </section>
  );
}

/** Controls over the map while you ride along with a flight. */
function RideControls({
  ride,
  mode,
  locked,
  onMode,
  onLeave,
}: {
  ride: RideFlight;
  mode: FlightChaseCameraMode;
  locked: boolean;
  onMode: (mode: FlightChaseCameraMode) => void;
  onLeave: () => void;
}) {
  const progress = useProgress();
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const leave = useRef<HTMLButtonElement>(null);
  const arrived = progress >= 1;

  useEffect(() => {
    leave.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      if (playhead.progress < 1) {
        playhead.set(playhead.progress + dt / RIDE_SECONDS);
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  return (
    <div
      className="home-overlay"
      role="region"
      aria-label={`Flight, ${ride.name}`}
    >
      <div className="home-overlay-top">
        <button
          ref={leave}
          type="button"
          className="home-button pressable"
          onClick={onLeave}
        >
          Leave flight
        </button>
        <div className="home-segments" role="group" aria-label="Camera">
          {RIDE_MODES.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={locked && mode === id}
              onClick={() => onMode(id)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="home-ride">
        <p aria-live="polite">
          {arrived
            ? `Arrived at ${ride.to}`
            : locked
              ? ride.name
              : "You have the camera. Pick a view to follow again."}
        </p>
        <div className="home-ride-row">
          <button
            type="button"
            className="home-play pressable"
            aria-label={
              arrived ? "Fly again" : playing ? "Pause flight" : "Play flight"
            }
            onClick={() => {
              if (arrived) {
                playhead.set(0);
                setPlaying(true);
              } else setPlaying(!playing);
            }}
          >
            {playing && !arrived ? (
              <Pause size={20} fill="currentColor" aria-hidden="true" />
            ) : (
              <Play size={20} fill="currentColor" aria-hidden="true" />
            )}
          </button>
          <span>{ride.from}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={progress}
            aria-label="Position on the route"
            aria-valuetext={`${Math.round(progress * 100)} percent`}
            onChange={(event) => playhead.set(Number(event.target.value))}
          />
          <span>{ride.to}</span>
          <span className="home-ride-left">
            {Math.round(ride.km * (1 - progress)).toLocaleString("en-US")} km to
            go
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * The home page: one globe fixed behind the whole page. The section in the
 * middle of the screen owns its camera, its clock and its layers. The
 * children follow on solid ground, over the globe.
 */
export function HomeExperience({ children }: { children: ReactNode }) {
  preconnect("https://basemaps.cartocdn.com", { crossOrigin: "anonymous" });
  preconnect("https://tiles.basemaps.cartocdn.com", {
    crossOrigin: "anonymous",
  });
  preconnect("https://gibs.earthdata.nasa.gov", { crossOrigin: "anonymous" });

  const stage = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const camera = useRef<Camera | null>(null);
  const [scene, setScene] = useState<SceneId>("hero");
  /** The solid part of the page is in view, or hides the globe completely. */
  const [reached, setReached] = useState(false);
  const [covered, setCovered] = useState(false);
  const [explore, setExplore] = useState(false);
  const [settled, setSettled] = useState(false);
  const [spun, setSpun] = useState(false);
  const [layers, setLayers] = useState<Layers>(DEFAULT_LAYERS);
  const [nightFlight, setNightFlight] = useState(NIGHT_FLIGHTS[0]);
  const [windRoute, setWindRoute] = useState(WIND_ROUTES[0]);
  const [winds, setWinds] = useState<Record<string, RouteWindComparison>>({});
  const [windFailed, setWindFailed] = useState(false);
  const [routeLate, setRouteLate] = useState(false);
  const [windAttempt, setWindAttempt] = useState(0);
  const [ride, setRide] = useState<RideFlight | null>(null);
  const [rideMode, setRideMode] = useState<FlightChaseCameraMode>("chase");
  const [rideLocked, setRideLocked] = useState(true);
  const riding = ride !== null;
  const busy = explore || riding;

  useEffect(() => clock.start(), []);
  useEffect(
    () => () => {
      camera.current?.stop();
      camera.current = null;
    },
    [],
  );

  const onReady = useCallback((next: MapLibreMap) => setMap(next), []);
  const onWinds = useCallback(
    (route: string, value: RouteWindComparison) =>
      setWinds((old) => ({ ...old, [route]: value })),
    [],
  );
  const onWindStatus = useCallback(
    (loaded: boolean) => setWindFailed(!loaded),
    [],
  );

  /** What the current section looks at; null leaves the camera's longitude. */
  const focus: LngLat | null =
    scene === "night"
      ? nightFlight.center
      : scene === "wind"
        ? windRoute.center
        : null;
  const [focusLng, focusLat] = focus ?? [null, null];

  const frame = useCallback(
    (jump = false) => {
      const cam = camera.current;
      if (!cam) return;
      const at: LngLat | null =
        focusLng === null || focusLat === null ? null : [focusLng, focusLat];
      const shot = shotFor(scene, at, cam.shot.center);
      const options = {
        drift: scene === "hero" ? HERO_DRIFT : 0,
        onArrive: () => setSettled(true),
      };
      setSettled(false);
      if (jump) cam.go(shot, 0, options);
      else cam.follow(shot, options);
    },
    [scene, focusLng, focusLat],
  );

  // The section in the middle of the screen owns the camera.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.findLast((each) => each.isIntersecting);
        if (!entry) return;
        // A jump down the page passes sections it should not stop to draw.
        clearTimeout(timer);
        timer = setTimeout(() => setScene(entry.target.id as SceneId), 90);
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    document
      .querySelectorAll(".home-section")
      .forEach((section) => observer.observe(section));
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  // Once the page has scrolled over the globe, nothing on it needs to run.
  const ground = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ground.current;
    if (!element) return;
    const watch = (set: (on: boolean) => void, rootMargin: string) => {
      const observer = new IntersectionObserver(
        ([entry]) => set(entry.isIntersecting),
        { rootMargin },
      );
      observer.observe(element);
      return observer;
    };
    const observers = [
      watch(setReached, "0px 0px -10% 0px"),
      watch(setCovered, "0px 0px -100% 0px"),
    ];
    return () => observers.forEach((observer) => observer.disconnect());
  }, []);

  // Fly to each section, and back to it after Explore or a flight.
  useEffect(() => {
    if (!map || busy) return;
    if (covered) {
      camera.current?.stop();
      return;
    }
    if (!camera.current) {
      const shot = shotFor(scene, null, [126, 24]);
      camera.current = new Camera(map, {
        ...shot,
        center: [wrapLng(shot.center[0] + 38), shot.center[1] - 8],
        zoom: shot.zoom - 0.3,
      });
      clock.run(Date.now(), 1800, { from: Date.now() - 8 * HOUR, live: true });
    }
    const id = requestAnimationFrame(() => frame());
    return () => cancelAnimationFrame(id);
  }, [map, busy, covered, frame, scene]);

  // Each section starts at an hour that shows what it is about.
  const started = useRef<SceneId>("hero");
  useEffect(() => {
    if (!map || busy || started.current === scene) return;
    started.current = scene;
    if (scene === "hero") clock.goLive(1800);
    else if (scene === "code") clock.run(clock.solar(168, 17.4), 1600);
    else if (scene === "wind") clock.run(clock.solar(178, 14), 1600);
    else if (scene === "ride") clock.run(clock.solar(150, 20), 1600);
  }, [map, busy, scene]);

  // An overnight flight plays itself once; then the rail is yours.
  useEffect(() => {
    if (!map || busy || scene !== "night") return;
    const departure = departureOf(nightFlight, Date.now());
    // Turn to the hour of departure first, skipping any whole days between.
    clock.run(departure, 1200, {
      from: departure + ((clock.time - departure) % DAY),
    });
    const { moves } = clock;
    const timer = setTimeout(() => {
      // Someone took the time rail meanwhile; it is theirs.
      if (clock.moves !== moves) return;
      clock.run(
        departure + nightFlight.minutes * 60_000 * nightFlight.rest,
        7000,
      );
    }, 1400);
    return () => clearTimeout(timer);
  }, [map, busy, scene, nightFlight]);

  useEffect(() => {
    let width = window.innerWidth;
    const onResize = () => {
      // Phones resize when the address bar hides; only width matters there.
      if (window.innerWidth === width && !isWide()) return;
      width = window.innerWidth;
      if (!busy) frame(true);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [busy, frame]);

  // On the page a drag turns the globe, and a vertical swipe still scrolls.
  useEffect(() => {
    const element = stage.current;
    if (!element || !map || busy) return;
    let last: { x: number; y: number; t: number } | null = null;
    let velocity = [0, 0];
    const down = (event: PointerEvent) => {
      const target = event.target as Element;
      if (event.button !== 0 || target.closest(".maplibregl-ctrl")) return;
      camera.current?.stop();
      last = { x: event.clientX, y: event.clientY, t: event.timeStamp };
      velocity = [0, 0];
      element.setPointerCapture(event.pointerId);
      element.dataset.drag = "";
    };
    const move = (event: PointerEvent) => {
      if (!last) return;
      const dx = event.clientX - last.x;
      const dy = event.pointerType === "touch" ? 0 : event.clientY - last.y;
      const dt = Math.max(1, event.timeStamp - last.t);
      velocity = [
        velocity[0] * 0.6 + (dx / dt) * 0.4,
        velocity[1] * 0.6 + (dy / dt) * 0.4,
      ];
      last = { x: event.clientX, y: event.clientY, t: event.timeStamp };
      if (Math.abs(dx) > 2) setSpun(true);
      camera.current?.spin(dx, dy);
    };
    const up = (event: PointerEvent) => {
      if (!last) return;
      const flung = event.type === "pointerup" && event.timeStamp - last.t < 60;
      camera.current?.release(flung ? velocity[0] : 0, flung ? velocity[1] : 0);
      // The drag cut any flight short, so what follows it can start.
      setSettled(true);
      last = null;
      delete element.dataset.drag;
    };
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    return () => {
      delete element.dataset.drag;
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
    };
  }, [map, busy]);

  // Explore and flights hand the camera to MapLibre's own gestures.
  const opener = useRef<HTMLElement | null>(null);
  const exit = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!map || !busy) return;
    const root = document.documentElement;
    const gestures = [
      map.dragPan,
      map.scrollZoom,
      map.dragRotate,
      map.touchZoomRotate,
      map.touchPitch,
      map.doubleClickZoom,
      map.keyboard,
    ];
    root.classList.add("home-busy");
    gestures.forEach((gesture) => gesture.enable());
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setExplore(false);
      setRide(null);
    };
    const canvas = map.getCanvasContainer();
    const grab = () => {
      camera.current?.stop();
      setSettled(true);
    };
    // Lets the keyboard reach the map while it is what the page is about.
    map.getCanvas().tabIndex = 0;
    canvas.addEventListener("pointerdown", grab);
    canvas.addEventListener("wheel", grab, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      root.classList.remove("home-busy");
      gestures.forEach((gesture) => gesture.disable());
      map.getCanvas().tabIndex = -1;
      canvas.removeEventListener("pointerdown", grab);
      canvas.removeEventListener("wheel", grab);
      window.removeEventListener("keydown", onKey);
      map.stop();
      camera.current?.sync();
      opener.current?.focus({ preventScroll: true });
    };
  }, [map, busy]);

  const enterExplore = (event: React.MouseEvent<HTMLElement>) => {
    const cam = camera.current;
    if (!cam) return;
    opener.current = event.currentTarget;
    setExplore(true);
    setSettled(false);
    cam.follow(exploreShot(cam.shot.center), {
      onArrive: () => setSettled(true),
    });
    requestAnimationFrame(() => exit.current?.focus({ preventScroll: true }));
  };

  const flyTo = (center: LngLat, zoom: number) => {
    const cam = camera.current;
    if (!cam) return;
    cam.sync();
    setSettled(false);
    cam.go({ center, zoom, pitch: 0, bearing: 0, shift: [0, 0] }, 2400, {
      onArrive: () => setSettled(true),
    });
  };

  const board = (flight: RideFlight, target: HTMLElement) => {
    const cam = camera.current;
    if (!cam) return;
    opener.current = target;
    // The chase camera frames the whole screen, so drop the page's offset.
    cam.go({ ...cam.shot, shift: [0, 0] }, 0);
    playhead.set(flight.start);
    setRideMode("chase");
    setRideLocked(true);
    setRide(flight);
  };

  const toggle = (id: LayerId) => {
    if (id === "wind") setWindFailed(false);
    setLayers((old) => ({ ...old, [id]: !old[id] }));
  };

  const getCenter = useCallback((): LngLat => {
    const center = map?.getCenter();
    return center ? [center.lng, center.lat] : [0, 0];
  }, [map]);

  const wind = winds[windRoute.id];
  // The route's own forecast reports no failure, so stop waiting for it.
  const windMissing = windFailed || (routeLate && !wind);
  const waiting = scene === "wind" && !busy && !wind && !windMissing;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setRouteLate(true), 15_000);
    return () => clearTimeout(timer);
  }, [waiting, windRoute]);

  return (
    <div className={`${display.variable} home`}>
      <div
        ref={stage}
        className="home-stage"
        data-ready={map ? "" : undefined}
        data-covered={covered ? "" : undefined}
        aria-hidden={busy ? undefined : true}
      >
        <Stars />
        <HomeGlobe
          scene={scene}
          explore={explore}
          covered={covered}
          settled={settled}
          layers={layers}
          nightFlight={nightFlight}
          windRoute={windRoute}
          windAttempt={windAttempt}
          ride={ride}
          rideMode={rideMode}
          rideLocked={rideLocked}
          onReady={onReady}
          onWinds={onWinds}
          onWindStatus={onWindStatus}
          onRideLockedChange={setRideLocked}
        />
      </div>
      <div className="home-scrim" aria-hidden="true" />

      <div
        className="home-header"
        data-solid={covered ? "" : undefined}
        inert={busy}
      >
        <AppHeader className="border-0" />
      </div>

      <div id="page-content" tabIndex={-1} className="home-main" inert={busy}>
        <section id="hero" className="home-section">
          <div className="home-copy">
            <h1>Every flight, beautifully mapped</h1>
            <p>
              React components for flight maps: routes, live tracking, jet
              streams and a camera that flies along. Start with two airport
              codes.
            </p>
            <div className="home-actions">
              <button
                type="button"
                className="home-button pressable"
                onClick={enterExplore}
              >
                Explore the globe
              </button>
              <Link
                href="/docs/install/flight"
                className="home-button home-quiet pressable"
              >
                Get started
              </Link>
            </div>
            <nav className="home-uses" aria-labelledby="home-uses">
              <h2 id="home-uses">See what you can build</h2>
              <div>
                <a className="home-chip" href="#ride">
                  Flight tracker
                </a>
                <a className="home-chip" href="#night">
                  Red-eye map
                </a>
                <a className="home-chip" href="#wind">
                  Jet stream map
                </a>
                <a className="home-chip" href="#showcase">
                  All examples
                </a>
              </div>
            </nav>
          </div>
        </section>

        <Section id="code" title="Put flights on your map">
          <p>
            Each layer is a React component. Switch one on or off to see what it
            adds.
          </p>
          <CodePanel layers={layers} onToggle={toggle} />
          {layers.wind && windFailed ? (
            <p role="alert">
              The wind forecast didn’t load. Switch it off and on to try again.
            </p>
          ) : null}
        </Section>

        <Section id="night" title="Fly into the night">
          <p>
            For overnight flights. The route marks where passengers see the sun
            set and rise. Drag the time below to move the plane and the night
            together.
          </p>
          <div className="home-choices" role="group" aria-label="Flight">
            {NIGHT_FLIGHTS.map((flight) => (
              <Choice
                key={flight.id}
                pressed={flight.id === nightFlight.id}
                onClick={() => setNightFlight(flight)}
              >
                {flight.name}
              </Choice>
            ))}
          </div>
          <Link className="home-more" href="/recipes/day-night-flight-map">
            Build this map
          </Link>
        </Section>

        <Section id="wind" title="See why the way back is slower">
          <p>
            For flight times and weather maps. The jet stream comes from the
            latest NOAA forecast, and the route adds up the wind along the way.
          </p>
          <div className="home-choices" role="group" aria-label="Ocean">
            {WIND_ROUTES.map((route) => (
              <Choice
                key={route.id}
                pressed={route.id === windRoute.id}
                onClick={() => {
                  if (windMissing) setWindAttempt(windAttempt + 1);
                  setRouteLate(false);
                  setWindFailed(false);
                  setWindRoute(route);
                }}
              >
                {route.name}
              </Choice>
            ))}
          </div>
          <p className="home-readout" aria-live="polite">
            {wind ? (
              <>
                {windRoute.back} takes{" "}
                <strong>
                  {formatMinutes(wind.differenceMinutes)}{" "}
                  {wind.differenceMinutes >= 0 ? "longer" : "less"}
                </strong>{" "}
                in this wind.
              </>
            ) : windMissing ? null : (
              "Loading the wind forecast…"
            )}
            {windMissing
              ? " The wind forecast didn’t load. Wait a minute, then pick an ocean to try again."
              : null}
          </p>
          <Link className="home-more" href="/recipes/jet-stream-flight-map">
            Build this map
          </Link>
        </Section>

        <Section id="ride" title="Ride along">
          <p>
            For flight trackers. Pick a flight and the camera follows the plane.
            Drag to look around.
          </p>
          <div className="home-trips" role="group" aria-label="Flight">
            {RIDES.map((flight) => (
              <button
                key={flight.id}
                type="button"
                className="home-chip pressable"
                onClick={(event) => board(flight, event.currentTarget)}
              >
                {flight.name}
                <small>{flight.km.toLocaleString("en-US")} km</small>
              </button>
            ))}
          </div>
          <Link className="home-more" href="/recipes/flight-chase-camera">
            Build this map
          </Link>
        </Section>

        <div ref={ground} className="home-ground">
          <div className="site-shell">{children}</div>
        </div>
      </div>

      {map && !busy ? (
        <p
          className="home-hint"
          data-on={scene === "hero" && !reached && !spun ? "" : undefined}
          aria-hidden="true"
        >
          Drag to spin the globe
        </p>
      ) : null}

      {explore ? (
        <div
          className="home-overlay"
          role="region"
          aria-label="Explore the globe"
        >
          <div className="home-overlay-top">
            <button
              ref={exit}
              type="button"
              className="home-button pressable"
              onClick={() => setExplore(false)}
            >
              Back to page
            </button>
            <div className="home-choices" role="group" aria-label="Layers">
              {LAYERS.map((layer) => (
                <Choice
                  key={layer.id}
                  pressed={layers[layer.id]}
                  onClick={() => toggle(layer.id)}
                >
                  {layer.name}
                </Choice>
              ))}
            </div>
          </div>
          <div
            className="home-choices home-places"
            role="group"
            aria-label="Fly to"
          >
            {PLACES.map((place) => (
              <button
                key={place.name}
                type="button"
                className="home-chip pressable"
                onClick={() => flyTo(place.center, place.zoom)}
              >
                {place.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {ride ? (
        <RideControls
          key={ride.id}
          ride={ride}
          mode={rideMode}
          locked={rideLocked}
          onMode={(mode) => {
            setRideMode(mode);
            setRideLocked(true);
          }}
          onLeave={() => setRide(null)}
        />
      ) : null}

      {map && !riding && (explore || (scene !== "hero" && !reached)) ? (
        <TimeRail getCenter={getCenter} />
      ) : null}
    </div>
  );
}
