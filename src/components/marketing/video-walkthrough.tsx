"use client";

import { useEffect, useRef, useState } from "react";
import {
  Maximize,
  Pause,
  Play,
  PlayCircle,
  Volume2,
  VolumeX,
} from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Case study walkthrough: one player and a list of recordings beside it.
 * Choosing a recording swaps the source and plays it from the start.
 *
 * Auto mode: the player starts muted (browsers only autoplay muted video) once
 * half of it is on screen, pauses when it scrolls away, and moves on to the
 * next recording when one ends. Pressing pause turns auto mode off until the
 * visitor plays again, and visitors who ask for reduced motion get no
 * autoplay. The files
 * live in public/ and are excluded from the proxy matcher (src/proxy.ts), so
 * they are served as plain static files.
 *
 * The controls sit in a light bar below the video rather than over it: the
 * recordings are mostly white app screens, where the browser's white overlay
 * controls can't be seen without a dark gradient behind them.
 */

export type Walkthrough = {
  src: string;
  title: string;
  role: string;
  body: string;
};

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, "0")}`;
}

const CONTROL_BUTTON =
  "flex size-9 shrink-0 sm:size-8 items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-none";

export function VideoWalkthrough({ videos }: { videos: Walkthrough[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  // Whether auto mode may start or resume playback on its own.
  const autoRef = useRef(true);
  // Whether the active recording should be playing once it has loaded.
  const wantsPlayRef = useRef(false);
  const active = videos[activeIndex];

  // The <video> remounts on each source change; carry the mute setting over.
  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = isMuted;
  }, [activeIndex, isMuted]);

  // Start the active recording when it should be playing, including after a
  // remount for a new source. Runs after the mute effect above.
  useEffect(() => {
    if (wantsPlayRef.current) void videoRef.current?.play().catch(() => {});
  }, [activeIndex]);

  // Play while the player is on screen, pause when it scrolls away.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      autoRef.current = false;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        const video = videoRef.current;
        if (!video) return;
        if (entry.isIntersecting) {
          if (!autoRef.current) return;
          wantsPlayRef.current = true;
          void video.play().catch(() => {});
        } else if (!video.paused) {
          video.pause();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  // The browser can read the metadata before hydration attaches onLoadedMetadata,
  // so pick up a duration that is already known.
  useEffect(() => {
    const video = videoRef.current;
    if (video && video.readyState >= 1) setDuration(video.duration);
  }, [activeIndex]);

  function choose(index: number) {
    autoRef.current = true;
    wantsPlayRef.current = true;
    setActiveIndex(index);
    setCurrentTime(0);
    setDuration(0);
  }

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      autoRef.current = true;
      wantsPlayRef.current = true;
      void video.play().catch(() => {});
    } else {
      // A visitor's pause turns auto mode off until they play again.
      autoRef.current = false;
      wantsPlayRef.current = false;
      video.pause();
    }
  }

  function seek(value: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = value;
    setCurrentTime(value);
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    const frame = frameRef.current;
    if (frame?.requestFullscreen) {
      void frame.requestFullscreen();
      return;
    }
    // iPhone Safari has no element fullscreen, only the video's own player.
    const video = videoRef.current as
      (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    video?.webkitEnterFullscreen?.();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <figure className="lg:col-span-8">
        <div
          ref={frameRef}
          className="overflow-hidden rounded-xl border border-border bg-white [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:justify-center [&:fullscreen]:rounded-none"
        >
          <video
            // A new key remounts the element so the new source loads cleanly.
            key={active.src}
            ref={videoRef}
            // #t=0.1 makes browsers show the first frame before play.
            src={`${active.src}#t=0.1`}
            playsInline
            preload="metadata"
            muted={isMuted}
            onClick={togglePlay}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false);
              if (!autoRef.current) return;
              // Auto mode: go on to the next recording, back to the first
              // after the last.
              wantsPlayRef.current = true;
              setActiveIndex((index) => (index + 1) % videos.length);
              setCurrentTime(0);
              setDuration(0);
            }}
            onLoadedMetadata={(event) =>
              setDuration(event.currentTarget.duration)
            }
            onDurationChange={(event) =>
              setDuration(event.currentTarget.duration)
            }
            onTimeUpdate={(event) =>
              setCurrentTime(event.currentTarget.currentTime)
            }
            className="block aspect-video w-full cursor-pointer bg-white object-contain [:fullscreen_&]:aspect-auto [:fullscreen_&]:h-[calc(100dvh-3.25rem)]"
            aria-label={`${active.title} walkthrough`}
          >
            Your browser can&apos;t play this video.{" "}
            <a href={active.src}>Download it</a> instead.
          </video>

          <div className="flex items-center gap-1.5 border-t border-border bg-white px-2 py-1.5 sm:gap-2 sm:px-3 sm:py-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              className={CONTROL_BUTTON}
            >
              {isPlaying ? (
                <Pause className="size-4" aria-hidden />
              ) : (
                <Play className="size-4" aria-hidden />
              )}
            </button>
            <span className="shrink-0 font-mono text-xs text-slate-600 tabular-nums">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(currentTime, duration || 0)}
              onChange={(event) => seek(Number(event.target.value))}
              aria-label="Seek"
              aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
              disabled={!duration}
              className="mx-1 h-1.5 min-w-0 flex-1 cursor-pointer accent-brand-600 disabled:cursor-default"
            />
            <button
              type="button"
              onClick={() => setIsMuted((muted) => !muted)}
              aria-label={isMuted ? "Unmute" : "Mute"}
              className={CONTROL_BUTTON}
            >
              {isMuted ? (
                <VolumeX className="size-4" aria-hidden />
              ) : (
                <Volume2 className="size-4" aria-hidden />
              )}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Full screen"
              className={CONTROL_BUTTON}
            >
              <Maximize className="size-4" aria-hidden />
            </button>
          </div>
        </div>
        <figcaption className="mt-4">
          <p className="font-mono text-[11px] font-medium tracking-wider text-brand-accent uppercase">
            {active.role}
          </p>
          <p className="mt-1 text-base font-semibold text-foreground">
            {active.title}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            {active.body}
          </p>
        </figcaption>
      </figure>

      <ol
        className="grid content-start gap-2 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1"
        aria-label="Walkthroughs"
      >
        {videos.map((video, index) => {
          const isActive = index === activeIndex;
          return (
            <li key={video.src}>
              <button
                type="button"
                aria-current={isActive ? "true" : undefined}
                onClick={() => choose(index)}
                className={cn(
                  "flex h-full w-full items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-none",
                  isActive
                    ? "border-brand-200 bg-brand-50"
                    : "border-border bg-white hover:bg-slate-50",
                )}
              >
                <PlayCircle
                  className={cn(
                    "mt-0.5 size-5 shrink-0",
                    isActive ? "text-brand-700" : "text-slate-400",
                  )}
                  aria-hidden
                />
                <span>
                  <span className="block text-sm font-semibold text-foreground">
                    {video.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {video.role}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
