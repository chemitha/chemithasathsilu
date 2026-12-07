"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface SteppedNumberInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  pixelsPerStep?: number;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function SteppedNumberInput({
  value,
  onChange,
  min = 1,
  max = 100,
  step = 1,
  pixelsPerStep = 8,
  disabled = false,
  className = "",
  ariaLabel = "Number value",
}: SteppedNumberInputProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const [isScrubbing, setIsScrubbing] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrubRef = useRef<{
    startX: number;
    startValue: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraft(String(value));
    }
  }, [value, isEditing]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const clamp = (n: number) => Math.max(min, Math.min(max, n));

  const stepBy = (delta: number) => {
    if (disabled) return;
    onChange(clamp(value + delta * step));
  };

  const commitDraft = () => {
    const parsed = Math.floor(Number(draft));
    if (Number.isFinite(parsed)) {
      onChange(clamp(parsed));
    } else {
      setDraft(String(value));
    }
    setIsEditing(false);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || isEditing || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubRef.current = {
      startX: e.clientX,
      startValue: value,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubRef.current || disabled) return;
    const dx = e.clientX - scrubRef.current.startX;
    if (!scrubRef.current.moved && Math.abs(dx) >= 3) {
      scrubRef.current.moved = true;
      setIsScrubbing(true);
    }
    if (scrubRef.current.moved) {
      // Shift slows down scrubbing for finer control (Blender convention)
      const sensitivity = e.shiftKey ? pixelsPerStep * 3 : pixelsPerStep;
      const stepsDelta = Math.round(dx / sensitivity);
      const next = clamp(scrubRef.current.startValue + stepsDelta * step);
      if (next !== value) {
        onChange(next);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubRef.current) return;
    const wasMoved = scrubRef.current.moved;
    scrubRef.current = null;
    setIsScrubbing(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!wasMoved && !disabled) {
      setDraft(String(value));
      setIsEditing(true);
    }
  };

  const progressPct =
    max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;

  return (
    <div
      className={`group relative flex items-center justify-between overflow-hidden rounded-xl border transition-all duration-150 select-none ${
        isScrubbing || isEditing
          ? "border-white/30 bg-neutral-900 shadow-[0_0_0_1px_rgba(255,255,255,0.08)]"
          : "border-white/10 bg-neutral-950/90 hover:border-white/25 hover:bg-neutral-900/90"
      } ${disabled ? "opacity-50 pointer-events-none" : ""} ${className}`}
    >
      {/* Subtle Blender-style fill indicator */}
      {!isEditing && (
        <div
          aria-hidden="true"
          style={{ width: `${progressPct}%` }}
          className={`pointer-events-none absolute inset-y-0 left-0 transition-opacity duration-150 ${
            isScrubbing
              ? "bg-white/[0.10] opacity-100"
              : "bg-white/[0.04] opacity-0 group-hover:opacity-100"
          }`}
        />
      )}

      {/* Left < step button */}
      {!isEditing && (
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || value <= min}
          onClick={(e) => {
            e.stopPropagation();
            stepBy(-1);
          }}
          aria-label="Decrease value"
          className="relative z-10 flex h-full items-center justify-center px-1.5 py-2 text-zinc-400 opacity-60 sm:opacity-0 transition-all hover:bg-white/10 hover:text-white group-hover:opacity-100 disabled:opacity-20"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Center value (click to type, drag horizontally to scrub) */}
      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          aria-label={ariaLabel}
          value={draft}
          onChange={(e) => {
            const cleaned = e.target.value.replace(/[^0-9]/g, "");
            setDraft(cleaned);
          }}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitDraft();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setDraft(String(value));
              setIsEditing(false);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              stepBy(1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              stepBy(-1);
            }
          }}
          className="relative z-10 w-full bg-transparent px-3 py-2 text-center font-mono text-xs text-white focus:outline-none"
        />
      ) : (
        <div
          role="spinbutton"
          tabIndex={disabled ? -1 : 0}
          aria-label={ariaLabel}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowRight") {
              e.preventDefault();
              stepBy(1);
            } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
              e.preventDefault();
              stepBy(-1);
            } else if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setDraft(String(value));
              setIsEditing(true);
            }
          }}
          title="Drag horizontally to scrub (Shift for fine) or click to type"
          className="cursor-ew-resize-force relative z-10 flex-1 py-2 text-center font-mono text-xs font-medium text-white touch-none focus:outline-none"
        >
          {value}
        </div>
      )}

      {/* Right > step button */}
      {!isEditing && (
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || value >= max}
          onClick={(e) => {
            e.stopPropagation();
            stepBy(1);
          }}
          aria-label="Increase value"
          className="relative z-10 flex h-full items-center justify-center px-1.5 py-2 text-zinc-400 opacity-60 sm:opacity-0 transition-all hover:bg-white/10 hover:text-white group-hover:opacity-100 disabled:opacity-20"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
