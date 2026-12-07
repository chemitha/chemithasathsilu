"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  description?: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
  triggerIcon?: React.ReactNode;
  ariaLabel?: string;
}

interface MenuCoords {
  top: number;
  left: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
  placement: "bottom" | "top";
  align: "left" | "right";
}

const VIEWPORT_MARGIN = 10;
const MENU_GAP = 6;
const MAX_MENU_HEIGHT = 260;

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Select...",
  disabled = false,
  size = "md",
  className = "",
  triggerIcon,
  ariaLabel,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<MenuCoords>({
    top: 0,
    left: 0,
    minWidth: 160,
    maxWidth: 280,
    maxHeight: MAX_MENU_HEIGHT,
    placement: "bottom",
    align: "left",
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selectedOption = options.find((o) => o.value === value);

  useEffect(() => {
    setMounted(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setActiveIndex(-1);
  }, []);

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN - MENU_GAP;
    const spaceAbove = rect.top - VIEWPORT_MARGIN - MENU_GAP;

    const estimatedMenuHeight = Math.min(
      MAX_MENU_HEIGHT,
      options.length * (size === "sm" ? 34 : 38) + 12
    );

    const openTop =
      spaceBelow < Math.min(estimatedMenuHeight, 180) &&
      spaceAbove > spaceBelow;

    const placement: "bottom" | "top" = openTop ? "top" : "bottom";
    const availableVertical = Math.max(
      100,
      Math.min(MAX_MENU_HEIGHT, openTop ? spaceAbove : spaceBelow)
    );

    const minWidth = Math.max(rect.width, size === "sm" ? 148 : 176);
    const maxWidth = Math.min(320, vw - VIEWPORT_MARGIN * 2);
    const menuWidth = menuRef.current
      ? Math.min(maxWidth, Math.max(minWidth, menuRef.current.offsetWidth))
      : Math.min(maxWidth, minWidth);

    // Prefer left-aligned with trigger; shift left if it would overflow right edge
    let left = rect.left;
    let align: "left" | "right" = "left";
    if (left + menuWidth > vw - VIEWPORT_MARGIN) {
      left = Math.max(VIEWPORT_MARGIN, rect.right - menuWidth);
      align = "right";
    }
    if (left < VIEWPORT_MARGIN) {
      left = VIEWPORT_MARGIN;
    }

    const actualMenuHeight = menuRef.current
      ? Math.min(availableVertical, menuRef.current.scrollHeight)
      : Math.min(availableVertical, estimatedMenuHeight);

    const top =
      placement === "bottom"
        ? rect.bottom + MENU_GAP
        : Math.max(VIEWPORT_MARGIN, rect.top - MENU_GAP - actualMenuHeight);

    setCoords({
      top,
      left,
      minWidth,
      maxWidth,
      maxHeight: availableVertical,
      placement,
      align,
    });
  }, [options.length, size]);

  useLayoutEffect(() => {
    if (!open) return;
    computePosition();
    const raf = requestAnimationFrame(() => computePosition());
    return () => cancelAnimationFrame(raf);
  }, [open, computePosition]);

  // Close on outside click, page/container scroll, Escape, window blur/unfocus, or resize
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      close();
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      // Allow scrolling inside the dropdown menu itself without closing it
      if (target && menuRef.current?.contains(target)) {
        return;
      }
      close();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) =>
          options.length === 0 ? -1 : (prev + 1) % options.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          options.length === 0
            ? -1
            : (prev - 1 + options.length) % options.length
        );
      } else if (e.key === "Enter" && activeIndex >= 0 && options[activeIndex]) {
        e.preventDefault();
        onChange(options[activeIndex].value);
        close();
        triggerRef.current?.focus();
      }
    };

    const handleBlur = () => close();
    const handleVisibility = () => {
      if (document.hidden) close();
    };
    const handleResize = () => close();

    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("resize", handleResize);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [open, close, options, activeIndex, onChange]);

  const handleToggle = () => {
    if (disabled) return;
    if (!open) {
      const currentIdx = options.findIndex((o) => o.value === value);
      setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
      setOpen(true);
    } else {
      close();
    }
  };

  const sizeClasses =
    size === "sm"
      ? "px-2.5 py-1 text-[11px] rounded-lg gap-1.5"
      : "px-3 py-2 text-xs rounded-xl gap-2";

  const originX = coords.align === "right" ? "right" : "left";
  const originY = coords.placement === "top" ? "bottom" : "top";

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={handleToggle}
        className={`flex w-full items-center justify-between border transition-all duration-150 focus:outline-none ${sizeClasses} ${
          open
            ? "border-white/30 bg-neutral-900 text-white shadow-[0_0_0_1px_rgba(255,255,255,0.08)]"
            : "border-white/10 bg-neutral-950/90 text-zinc-200 hover:border-white/25 hover:bg-neutral-900/90"
        } ${disabled ? "opacity-50 pointer-events-none" : ""}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          {(selectedOption?.icon || triggerIcon) && (
            <span className="shrink-0 text-zinc-400">
              {selectedOption?.icon || triggerIcon}
            </span>
          )}
          <span className="truncate font-mono">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`shrink-0 text-zinc-400 transition-transform duration-200 ${
            size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"
          } ${open ? "rotate-180 text-white" : ""}`}
        />
      </button>

      {mounted &&
        createPortal(
          <div className="native-cursor-root">
            <AnimatePresence>
              {open && (
                <motion.div
                  ref={menuRef}
                  role="listbox"
                  initial={{
                    opacity: 0,
                    scale: 0.95,
                    y: coords.placement === "top" ? 6 : -6,
                    filter: "blur(6px)",
                  }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                    y: 0,
                    filter: "blur(0px)",
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.96,
                    y: coords.placement === "top" ? 4 : -4,
                    filter: "blur(4px)",
                  }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    position: "fixed",
                    top: coords.top,
                    left: coords.left,
                    minWidth: coords.minWidth,
                    maxWidth: coords.maxWidth,
                    maxHeight: coords.maxHeight,
                    transformOrigin: `${originY} ${originX}`,
                    zIndex: 9999,
                  }}
                  className="overflow-y-auto rounded-2xl border border-white/15 bg-neutral-950/95 p-1.5 shadow-2xl backdrop-blur-xl"
                >
                  {options.map((opt, idx) => {
                    const isSelected = opt.value === value;
                    const isHighlighted = idx === activeIndex;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          onChange(opt.value);
                          close();
                          triggerRef.current?.focus();
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 text-left font-mono transition-colors ${
                          size === "sm" ? "py-1.5 text-[11px]" : "py-2 text-xs"
                        } ${
                          isSelected
                            ? "bg-white/15 text-white font-semibold"
                            : isHighlighted
                            ? "bg-white/[0.08] text-white"
                            : "text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {opt.icon && (
                            <span className="shrink-0 text-zinc-400">
                              {opt.icon}
                            </span>
                          )}
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        )}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>,
          document.body
        )}
    </div>
  );
}
