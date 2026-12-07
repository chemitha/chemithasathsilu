"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Crosshair,
  ExternalLink,
  Eye,
  EyeOff,
  FolderPlus,
  GripVertical,
  Lock,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { EngineLead } from "@/lib/engine";

function slugifyGroup(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function formatCountdown(lead: EngineLead, nowMs: number): {
  label: string;
  tone: "emerald" | "amber" | "red" | "zinc";
} {
  const state = (lead.lifecycleState || lead.status || "").toUpperCase();
  if (lead.dealSigned || state === "DEAL_CLOSED" || state === "FULLY_ONBOARDED") {
    return { label: "Deal Closed", tone: "emerald" };
  }

  const targetIso = lead.extendedUntil || lead.expiresAt;
  if (!targetIso) {
    return { label: "No expiry", tone: "zinc" };
  }

  const diff = new Date(targetIso).getTime() - nowMs;
  if (Number.isNaN(diff)) {
    return { label: "—", tone: "zinc" };
  }
  if (diff <= 0 || state === "EXPIRED") {
    return { label: "Expired", tone: "red" };
  }

  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) {
    return { label: `${days}d ${hours}h left`, tone: "emerald" };
  }
  if (hours > 0) {
    return {
      label: `${hours}h ${mins}m left`,
      tone: hours < 6 ? "amber" : "emerald",
    };
  }
  return { label: `${mins}m left`, tone: "amber" };
}

function getStatusBadge(lead: EngineLead): {
  label: string;
  className: string;
} {
  const raw = (lead.lifecycleState || lead.status || "").toUpperCase();
  if (lead.dealSigned || raw === "DEAL_CLOSED" || raw === "FULLY_ONBOARDED") {
    return {
      label: raw || "DEAL_CLOSED",
      className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    };
  }
  if (raw === "EXPIRED") {
    return {
      label: "EXPIRED",
      className: "border-red-500/30 bg-red-500/10 text-red-300",
    };
  }
  if (raw === "EXTENDED") {
    return {
      label: "EXTENDED",
      className: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    };
  }
  if (!lead.deployedUrl) {
    return {
      label: raw || "PROVISIONING",
      className: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    };
  }
  return {
    label: raw || "ACTIVE",
    className: "border-white/15 bg-white/5 text-zinc-300",
  };
}

export default function AppBoardPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [leads, setLeads] = useState<EngineLead[]>([]);
  const [serverGroups, setServerGroups] = useState<string[]>([]);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [leadsError, setLeadsError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [draggedSlug, setDraggedSlug] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  const [draggedGroup, setDraggedGroup] = useState<string | null>(null);
  const [dragOverGroupBox, setDragOverGroupBox] = useState<string | null>(null);
  const [savingSlugs, setSavingSlugs] = useState<Record<string, boolean>>({});
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const [renamingGroup, setRenamingGroup] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState<string | null>(null);
  const [collapsedCards, setCollapsedCards] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Scrollable whiteboard pan state (keeps native scrollbars + grab-to-pan)
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    const target = e.target as HTMLElement | null;
    const vp = viewportRef.current;
    if (!target || !vp) return;

    // Don't start panning if user clicked an interactive element, scrollbar, or draggable card
    if (
      e.button === 0 &&
      target.closest(
        'button, a, input, select, textarea, form, [draggable="true"]'
      )
    ) {
      return;
    }

    // Ignore clicks on the native scrollbar track/thumb
    if (
      e.clientX >= vp.getBoundingClientRect().left + vp.clientWidth ||
      e.clientY >= vp.getBoundingClientRect().top + vp.clientHeight
    ) {
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanning(true);
    panStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      scrollLeft: vp.scrollLeft,
      scrollTop: vp.scrollTop,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning || !panStartRef.current || !viewportRef.current) return;
    const dx = e.clientX - panStartRef.current.clientX;
    const dy = e.clientY - panStartRef.current.clientY;
    viewportRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
    viewportRef.current.scrollTop = panStartRef.current.scrollTop - dy;
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsPanning(false);
    panStartRef.current = null;
  };

  // Tick every 30s for expiry countdowns
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const fetchLeads = useCallback(async () => {
    setLoadingLeads(true);
    setLeadsError(null);
    try {
      const res = await fetch("/api/board/leads", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setLeadsError(data?.error || "Failed to load leads from engine");
        return;
      }
      setLeads(Array.isArray(data?.leads) ? data.leads : []);
      if (Array.isArray(data?.groups)) {
        setServerGroups(
          data.groups.filter((g: unknown): g is string => typeof g === "string" && g !== "board")
        );
      }
    } catch {
      setLeadsError("Network error while fetching leads");
    } finally {
      setLoadingLeads(false);
    }
  }, []);

  // Initial auth check
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/board/auth", { cache: "no-store" });
        const data = await res.json();
        setConfigured(Boolean(data?.configured));
        setAuthenticated(Boolean(data?.authenticated));
        if (data?.authenticated) {
          fetchLeads();
        }
      } catch {
        setAuthError("Unable to verify session");
      } finally {
        setAuthChecked(true);
      }
    }
    checkAuth();
  }, [fetchLeads]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim() || isLoggingIn) return;
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/board/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data?.error || "Invalid passcode");
        return;
      }
      setAuthenticated(true);
      setPasscode("");
      fetchLeads();
    } catch {
      setAuthError("Failed to sign in");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/board/auth", { method: "DELETE" });
    setAuthenticated(false);
    setLeads([]);
  };

  // Preserve exact group order from serverGroups, appending any lead.group not yet in serverGroups
  const allGroups = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    for (const g of serverGroups) {
      if (g && !seen.has(g)) {
        seen.add(g);
        ordered.push(g);
      }
    }
    for (const lead of leads) {
      if (lead.group && !seen.has(lead.group)) {
        seen.add(lead.group);
        ordered.push(lead.group);
      }
    }
    return ordered;
  }, [serverGroups, leads]);

  // Filtered leads by search query
  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter((lead) => {
      return (
        lead.slug.toLowerCase().includes(q) ||
        (lead.group || "").toLowerCase().includes(q) ||
        (lead.deployedUrl || "").toLowerCase().includes(q) ||
        (lead.lifecycleState || lead.status || "").toLowerCase().includes(q)
      );
    });
  }, [leads, searchQuery]);

  const ungroupedLeads = useMemo(
    () => filteredLeads.filter((l) => !l.group),
    [filteredLeads]
  );

  const assignGroup = async (slug: string, nextGroup: string | null) => {
    const normalized = nextGroup ? slugifyGroup(nextGroup) : null;
    if (normalized === "board") return;

    const currentLead = leads.find((l) => l.slug === slug);
    if (currentLead && (currentLead.group || null) === normalized) {
      return;
    }

    const previousLeads = leads;
    setLeads((prev) =>
      prev.map((l) => (l.slug === slug ? { ...l, group: normalized } : l))
    );
    setSavingSlugs((prev) => ({ ...prev, [slug]: true }));
    setLeadsError(null);

    if (normalized && !serverGroups.includes(normalized)) {
      setServerGroups((prev) => Array.from(new Set([...prev, normalized])));
    }

    try {
      const res = await fetch(
        `/api/board/leads/${encodeURIComponent(slug)}/group`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ group: normalized }),
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `Failed to move ${slug}`);
      }
    } catch (err: unknown) {
      setLeads(previousLeads);
      setLeadsError(
        err instanceof Error ? err.message : "Failed to update group"
      );
    } finally {
      setSavingSlugs((prev) => {
        const copy = { ...prev };
        delete copy[slug];
        return copy;
      });
    }
  };

  const sanitizedNewGroup = useMemo(
    () => slugifyGroup(newGroupName),
    [newGroupName]
  );
  const isValidNewGroup = Boolean(
    sanitizedNewGroup &&
      sanitizedNewGroup !== "board" &&
      !allGroups.includes(sanitizedNewGroup)
  );

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidNewGroup) return;

    const name = sanitizedNewGroup;
    const prevGroups = serverGroups;
    setServerGroups((prev) => Array.from(new Set([...prev, name])));
    setNewGroupName("");
    setLeadsError(null);

    try {
      const res = await fetch("/api/board/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `Failed to create group "${name}"`);
      }
    } catch (err: unknown) {
      setServerGroups(prevGroups);
      setNewGroupName(name);
      setLeadsError(
        err instanceof Error ? err.message : "Failed to create group"
      );
    }
  };

  const handleRenameGroup = async (oldName: string) => {
    const nextName = slugifyGroup(renameValue);
    setRenamingGroup(null);
    setRenameValue("");
    if (!nextName || nextName === oldName || nextName === "board") return;

    const affected = leads.filter((l) => l.group === oldName);
    setLeadsError(null);

    try {
      const createRes = await fetch("/api/board/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextName }),
      });
      if (!createRes.ok) {
        const data = await createRes.json().catch(() => ({}));
        throw new Error(data?.error || `Failed to create group "${nextName}"`);
      }

      setServerGroups((prev) =>
        Array.from(new Set(prev.filter((g) => g !== oldName).concat(nextName)))
      );

      for (const lead of affected) {
        await assignGroup(lead.slug, nextName);
      }

      await fetch(`/api/board/groups/${encodeURIComponent(oldName)}`, {
        method: "DELETE",
      });
    } catch (err: unknown) {
      setLeadsError(
        err instanceof Error ? err.message : "Failed to rename group"
      );
      fetchLeads();
    }
  };

  const handleDeleteGroup = async (groupName: string) => {
    setConfirmDeleteGroup(null);
    const prevGroups = serverGroups;
    const prevLeads = leads;

    setServerGroups((prev) => prev.filter((g) => g !== groupName));
    setLeads((prev) =>
      prev.map((l) => (l.group === groupName ? { ...l, group: null } : l))
    );
    setLeadsError(null);

    try {
      const res = await fetch(
        `/api/board/groups/${encodeURIComponent(groupName)}`,
        { method: "DELETE" }
      );
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `Failed to delete group "${groupName}"`);
      }
    } catch (err: unknown) {
      setServerGroups(prevGroups);
      setLeads(prevLeads);
      setLeadsError(
        err instanceof Error ? err.message : "Failed to delete group"
      );
    }
  };

  const persistGroupOrder = async (nextOrder: string[]) => {
    const prevGroups = serverGroups;
    setServerGroups(nextOrder);
    setLeadsError(null);

    try {
      const res = await fetch("/api/board/groups/order", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groups: nextOrder }),
      });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || "Failed to save group order");
      }
    } catch (err: unknown) {
      setServerGroups(prevGroups);
      setLeadsError(
        err instanceof Error ? err.message : "Failed to save group order"
      );
    }
  };

  const moveGroup = (groupName: string, delta: -1 | 1) => {
    const idx = allGroups.indexOf(groupName);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= allGroups.length) return;
    const next = [...allGroups];
    const [item] = next.splice(idx, 1);
    next.splice(targetIdx, 0, item);
    persistGroupOrder(next);
  };

  const reorderGroupTo = (sourceGroup: string, targetGroup: string) => {
    if (sourceGroup === targetGroup) return;
    const fromIdx = allGroups.indexOf(sourceGroup);
    const toIdx = allGroups.indexOf(targetGroup);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...allGroups];
    const [item] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, item);
    persistGroupOrder(next);
  };

  const toggleCardCollapse = (slug: string) => {
    setCollapsedCards((prev) => ({ ...prev, [slug]: !prev[slug] }));
  };

  const areAllCollapsed = (targetLeads: EngineLead[]) =>
    targetLeads.length > 0 && targetLeads.every((l) => Boolean(collapsedCards[l.slug]));

  const toggleGroupCollapse = (targetLeads: EngineLead[]) => {
    if (targetLeads.length === 0) return;
    const nextState = !areAllCollapsed(targetLeads);
    setCollapsedCards((prev) => {
      const copy = { ...prev };
      for (const l of targetLeads) {
        copy[l.slug] = nextState;
      }
      return copy;
    });
  };

  const allBoardCollapsed = useMemo(
    () => areAllCollapsed(filteredLeads),
    [filteredLeads, collapsedCards]
  );

  const toggleAllCollapse = () => {
    toggleGroupCollapse(filteredLeads);
  };

  const getCanonicalPath = (lead: EngineLead) =>
    lead.group ? `/app/${lead.group}/${lead.slug}` : `/app/${lead.slug}`;

  const handleCopyUrl = async (lead: EngineLead) => {
    const path = getCanonicalPath(lead);
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedSlug(lead.slug);
      setTimeout(() => {
        setCopiedSlug((curr) => (curr === lead.slug ? null : curr));
      }, 1500);
    } catch {
      // ignore clipboard error
    }
  };

  const renderCard = (lead: EngineLead) => {
    const badge = getStatusBadge(lead);
    const countdown = formatCountdown(lead, nowMs);
    const canonicalPath = getCanonicalPath(lead);
    const isSaving = Boolean(savingSlugs[lead.slug]);
    const isDragging = draggedSlug === lead.slug;
    const isCollapsed = Boolean(collapsedCards[lead.slug]);

    const countdownColor =
      countdown.tone === "emerald"
        ? "text-emerald-400"
        : countdown.tone === "amber"
        ? "text-amber-400"
        : countdown.tone === "red"
        ? "text-red-400"
        : "text-zinc-500";

    return (
      <div
        key={lead.slug}
        draggable={!isSaving}
        onDragStart={(e) => {
          setDraggedSlug(lead.slug);
          e.dataTransfer.setData("text/plain", lead.slug);
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => {
          setDraggedSlug(null);
          setDragOverColumn(null);
        }}
        className={`group rounded-2xl border border-white/10 bg-white/[0.03] transition-all hover:border-white/20 hover:bg-white/[0.05] !cursor-grab active:!cursor-grabbing ${
          isCollapsed ? "px-3 py-2" : "p-3.5"
        } ${isDragging ? "opacity-40 scale-[0.98]" : ""} ${
          isSaving ? "pointer-events-none" : ""
        }`}
      >
        {/* Top row: grip + slug + status badge + collapse button */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <GripVertical className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
            <span className="font-mono text-xs font-semibold text-white truncate">
              {lead.slug}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${badge.className}`}
            >
              {badge.label}
            </span>
            <button
              type="button"
              onClick={() => toggleCardCollapse(lead.slug)}
              title={isCollapsed ? "Expand card" : "Collapse card"}
              className="rounded-lg p-0.5 text-zinc-500 hover:bg-white/10 hover:text-white transition-colors"
            >
              {isCollapsed ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {!isCollapsed && (
          <>
            {/* Expiry & deployedUrl */}
            <div className="mt-2.5 space-y-1 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 font-mono">Expiry</span>
                <span className={`font-mono ${countdownColor}`}>
                  {countdown.label}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 font-mono shrink-0">Target</span>
                {lead.deployedUrl ? (
                  <a
                    href={lead.deployedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate font-mono text-zinc-400 hover:text-white transition-colors !cursor-pointer"
                    title={lead.deployedUrl}
                  >
                    {lead.deployedUrl.replace(/^https?:\/\//, "")}
                  </a>
                ) : (
                  <span className="font-mono text-zinc-600">Not deployed</span>
                )}
              </div>
            </div>

            {/* Canonical URL + Copy + Open */}
            <div className="mt-3 flex items-center justify-between gap-1.5 rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5">
              <span
                className="truncate font-mono text-[11px] text-zinc-300"
                title={canonicalPath}
              >
                {canonicalPath}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopyUrl(lead)}
                  title="Copy canonical URL"
                  className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition-colors !cursor-pointer"
                >
                  {copiedSlug === lead.slug ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
                <a
                  href={canonicalPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open in new tab"
                  className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition-colors !cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Inline group selector (mobile fallback & quick move) */}
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Group
              </label>
              <select
                value={lead.group || ""}
                onChange={(e) => assignGroup(lead.slug, e.target.value || null)}
                disabled={isSaving}
                className="max-w-[160px] rounded-lg border border-white/10 bg-zinc-900 px-2 py-1 font-mono text-[11px] text-zinc-200 focus:border-white/30 focus:outline-none !cursor-pointer"
              >
                <option value="">Ungrouped</option>
                {allGroups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>
    );
  };

  if (!authChecked) {
    return (
      <div className="board-cursor-root min-h-screen bg-[#0a0a0a] text-white flex items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-white" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="board-cursor-root min-h-screen bg-[#0a0a0a] text-white flex items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-white/[0.02] p-6 sm:p-8 backdrop-blur-md shadow-2xl">
          <div className="flex items-center gap-3 mb-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
              <Lock className="h-4 w-4 text-zinc-300" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight">App Board</h1>
              <p className="font-mono text-[11px] text-zinc-400">
                /app/[group]/[uid] manager
              </p>
            </div>
          </div>

          {!configured ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200 font-mono leading-relaxed">
              Set <code className="text-white">ADMIN_DASHBOARD_KEY</code> in your
              environment variables to enable `/app/board`.
            </div>
          ) : (
            <form onSubmit={handleLogin} className="space-y-3">
              <div className="relative">
                <input
                  type={showPasscode ? "text" : "password"}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter admin passcode"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-white/10 bg-black/50 pl-3.5 pr-10 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-white/30 focus:outline-none"
                  autoFocus
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={showPasscode ? "Hide passcode" : "Show passcode"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition-colors"
                >
                  {showPasscode ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {authError && (
                <p className="text-xs font-mono text-red-400">{authError}</p>
              )}
              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full rounded-xl bg-white py-2.5 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-50"
              >
                {isLoggingIn ? "Verifying..." : "Unlock Board"}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="board-cursor-root h-screen overflow-hidden bg-[#0a0a0a] text-white flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0a0a0a]/90 backdrop-blur-md px-3 sm:px-6 py-2.5 sm:py-4">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-3">
          {/* Row 1: Title + mobile action icons */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-bold tracking-tight flex items-center gap-2 truncate">
                <span className="truncate">App Groups Board</span>
                <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] sm:text-[11px] font-normal text-zinc-400">
                  {leads.length}
                  <span className="hidden sm:inline"> UIDs</span>
                </span>
              </h1>
              <p className="hidden sm:block font-mono text-[11px] text-zinc-500">
                Drag &amp; drop UIDs into groups to route /app/[uid] → /app/[group]/[uid]
              </p>
            </div>

            {/* Mobile-only compact action icons */}
            <div className="flex items-center gap-1.5 md:hidden shrink-0">
              <button
                type="button"
                onClick={toggleAllCollapse}
                disabled={filteredLeads.length === 0}
                title={
                  allBoardCollapsed
                    ? "Expand all UID cards"
                    : "Collapse all UID cards (slugs only)"
                }
                className="rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                {allBoardCollapsed ? (
                  <ChevronsUpDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronsDownUp className="h-3.5 w-3.5" />
                )}
              </button>
              {isScrolled && (
                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.scrollTo({
                      top: 0,
                      left: 0,
                      behavior: "smooth",
                    });
                  }}
                  title="Reset canvas scroll"
                  className="rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-zinc-300 transition hover:bg-white/10 hover:text-white"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={fetchLeads}
                disabled={loadingLeads}
                title="Refresh leads"
                className="rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingLeads ? "animate-spin" : ""}`}
                />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                title="Lock board"
                className="rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-zinc-300 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Row 2 (mobile) / Right side (desktop): Search + New Group + Desktop Actions */}
          <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center md:gap-2.5">
            {/* Search */}
            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute left-2.5 sm:left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="w-full md:w-56 rounded-xl border border-white/10 bg-white/[0.03] pl-8 pr-2.5 py-1.5 sm:py-2 text-xs text-white placeholder-zinc-500 focus:border-white/30 focus:outline-none"
              />
            </div>

            {/* New Group (inline button inside input) */}
            <form onSubmit={handleCreateGroup} className="relative flex items-center min-w-0">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="New group..."
                className="w-full md:w-56 rounded-xl border border-white/10 bg-white/[0.03] pl-2.5 sm:pl-3 pr-10 sm:pr-16 py-1.5 sm:py-2 font-mono text-xs text-white placeholder-zinc-500 focus:border-white/30 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!isValidNewGroup}
                title={
                  isValidNewGroup
                    ? `Create group "${sanitizedNewGroup}"`
                    : "Enter valid URL characters (a-z, 0-9, -, _)"
                }
                className={`absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1 text-[11px] font-semibold transition ${
                  isValidNewGroup
                    ? "bg-white text-black hover:bg-zinc-200"
                    : "bg-white/5 text-zinc-500 border border-white/10 opacity-60 !cursor-not-allowed"
                }`}
              >
                <FolderPlus className="h-3 w-3" />
                <span className="hidden sm:inline">Add</span>
              </button>
            </form>

            {/* Desktop-only action buttons */}
            <div className="hidden md:flex items-center gap-2">
              <button
                type="button"
                onClick={toggleAllCollapse}
                disabled={filteredLeads.length === 0}
                title={
                  allBoardCollapsed
                    ? "Expand all UID cards"
                    : "Collapse all UID cards (slugs only)"
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 font-mono text-[11px] text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                {allBoardCollapsed ? (
                  <>
                    <ChevronsUpDown className="h-3.5 w-3.5" />
                    Expand All
                  </>
                ) : (
                  <>
                    <ChevronsDownUp className="h-3.5 w-3.5" />
                    Collapse All
                  </>
                )}
              </button>

              {isScrolled && (
                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.scrollTo({
                      top: 0,
                      left: 0,
                      behavior: "smooth",
                    });
                  }}
                  title="Reset canvas scroll"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 font-mono text-[11px] text-zinc-300 transition hover:bg-white/10 hover:text-white"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}

              <button
                type="button"
                onClick={fetchLeads}
                disabled={loadingLeads}
                title="Refresh leads"
                className="rounded-xl border border-white/10 bg-white/[0.03] p-2 text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingLeads ? "animate-spin" : ""}`}
                />
              </button>

              <button
                type="button"
                onClick={handleLogout}
                title="Lock board"
                className="rounded-xl border border-white/10 bg-white/[0.03] p-2 text-zinc-300 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {leadsError && (
          <div className="mx-auto mt-3 max-w-[1600px] rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 font-mono text-xs text-red-300 flex items-center justify-between gap-2">
            <span>{leadsError}</span>
            <button
              type="button"
              onClick={() => setLeadsError(null)}
              className="text-red-300 hover:text-white !cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </header>

      {/* Scrollable + Grab-to-Pan Whiteboard Canvas */}
      <main
        ref={viewportRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIsScrolled(el.scrollLeft > 4 || el.scrollTop > 4);
        }}
        className={`board-canvas relative flex-1 overflow-auto ${
          isPanning ? "is-panning" : ""
        }`}
      >
        <div
          style={{
            backgroundImage:
              "radial-gradient(rgba(255, 255, 255, 0.14) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
          className="inline-flex min-w-full min-h-full items-start gap-4 p-6 pb-12"
        >
          {/* Ungrouped Column */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverColumn("__ungrouped__");
            }}
            onDragLeave={() => setDragOverColumn(null)}
            onDrop={(e) => {
              e.preventDefault();
              const slug = e.dataTransfer.getData("text/plain") || draggedSlug;
              setDraggedSlug(null);
              setDragOverColumn(null);
              if (slug) assignGroup(slug, null);
            }}
            className={`w-80 shrink-0 rounded-3xl border p-4 transition-colors ${
              dragOverColumn === "__ungrouped__"
                ? "border-white/40 bg-white/[0.06]"
                : "border-white/10 bg-[#0d0d0d]/95"
            }`}
          >
            <div className="mb-3 flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div>
                <h2 className="text-sm font-semibold text-white">Ungrouped</h2>
                <p className="font-mono text-[10px] text-zinc-500">
                  /app/[uid]
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono text-xs text-zinc-300">
                  {ungroupedLeads.length}
                </span>
                {ungroupedLeads.length > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapse(ungroupedLeads)}
                    title={
                      areAllCollapsed(ungroupedLeads)
                        ? "Expand all in Ungrouped"
                        : "Collapse all in Ungrouped"
                    }
                    className="rounded-lg p-1 text-zinc-500 hover:bg-white/10 hover:text-white transition-colors"
                  >
                    {areAllCollapsed(ungroupedLeads) ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronUp className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5 min-h-[120px]">
              {ungroupedLeads.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center font-mono text-xs text-zinc-500">
                  {loadingLeads ? "Loading..." : "No ungrouped UIDs"}
                </div>
              ) : (
                ungroupedLeads.map(renderCard)
              )}
            </div>
          </section>

          {/* Group Columns */}
          {allGroups.map((groupName, groupIndex) => {
            const groupLeads = filteredLeads.filter(
              (l) => l.group === groupName
            );
            const isUidDropTarget = dragOverColumn === groupName;
            const isGroupDropTarget =
              dragOverGroupBox === groupName && draggedGroup !== groupName;
            const isGroupDragging = draggedGroup === groupName;
            const isRenaming = renamingGroup === groupName;
            const isConfirmingDelete = confirmDeleteGroup === groupName;
            const groupAllCollapsed = areAllCollapsed(groupLeads);

            return (
              <section
                key={groupName}
                onDragOver={(e) => {
                  e.preventDefault();
                  const isGroupDrag =
                    Boolean(draggedGroup) ||
                    e.dataTransfer.types.includes("application/x-board-group");
                  if (isGroupDrag) {
                    setDragOverGroupBox(groupName);
                    setDragOverColumn(null);
                  } else {
                    setDragOverColumn(groupName);
                    setDragOverGroupBox(null);
                  }
                }}
                onDragLeave={() => {
                  setDragOverColumn(null);
                  setDragOverGroupBox(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const sourceGroup =
                    e.dataTransfer.getData("application/x-board-group") ||
                    draggedGroup;
                  setDraggedGroup(null);
                  setDragOverGroupBox(null);

                  if (sourceGroup) {
                    setDragOverColumn(null);
                    reorderGroupTo(sourceGroup, groupName);
                    return;
                  }

                  const slug =
                    e.dataTransfer.getData("text/plain") || draggedSlug;
                  setDraggedSlug(null);
                  setDragOverColumn(null);
                  if (slug) assignGroup(slug, groupName);
                }}
                className={`w-80 shrink-0 rounded-3xl border p-4 transition-all ${
                  isGroupDragging ? "opacity-40 scale-[0.98]" : ""
                } ${
                  isGroupDropTarget
                    ? "border-sky-400/60 bg-sky-500/[0.07]"
                    : isUidDropTarget
                    ? "border-emerald-400/50 bg-emerald-500/[0.06]"
                    : "border-white/10 bg-[#0d0d0d]/95"
                }`}
              >
                <div
                  draggable={!isRenaming && !isConfirmingDelete}
                  onDragStart={(e) => {
                    e.stopPropagation();
                    setDraggedGroup(groupName);
                    e.dataTransfer.setData(
                      "application/x-board-group",
                      groupName
                    );
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    setDraggedGroup(null);
                    setDragOverGroupBox(null);
                  }}
                  className={`mb-3 flex items-center justify-between gap-2 pb-3 border-b border-white/10 ${
                    !isRenaming && !isConfirmingDelete
                      ? "!cursor-grab active:!cursor-grabbing"
                      : ""
                  }`}
                >
                  {isRenaming ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleRenameGroup(groupName);
                      }}
                      className="flex flex-1 items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="w-full rounded-lg border border-white/20 bg-black/60 px-2 py-1 font-mono text-xs text-white focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="rounded-lg p-1 text-emerald-400 hover:bg-white/10"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingGroup(null)}
                        className="rounded-lg p-1 text-zinc-400 hover:bg-white/10"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : isConfirmingDelete ? (
                    <div className="flex min-w-0 w-full flex-1 items-center justify-between gap-2">
                      <span
                        title={`Delete "${groupName}"?`}
                        className="min-w-0 flex-1 font-mono text-[11px] text-red-300 truncate"
                      >
                        Delete &ldquo;{groupName}&rdquo;?
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteGroup(groupName)}
                          className="rounded-lg border border-red-500/40 bg-red-500/20 px-2 py-1 font-mono text-[10px] font-semibold text-red-200 hover:bg-red-500/30"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGroup(null)}
                          className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 font-mono text-[10px] text-zinc-300 hover:bg-white/10"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <GripVertical className="h-3.5 w-3.5 text-zinc-600 shrink-0" />
                        <div className="min-w-0">
                          <h2
                            title={groupName}
                            className="font-mono text-sm font-semibold text-white truncate"
                          >
                            {groupName}
                          </h2>
                          <p
                            title={`/app/${groupName}/[uid]`}
                            className="font-mono text-[10px] text-zinc-500 truncate"
                          >
                            /app/{groupName}/[uid]
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-xs text-zinc-300 mr-0.5">
                          {groupLeads.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => moveGroup(groupName, -1)}
                          disabled={groupIndex === 0}
                          title="Move group left"
                          className="rounded-lg p-1 text-zinc-500 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-25"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveGroup(groupName, 1)}
                          disabled={groupIndex === allGroups.length - 1}
                          title="Move group right"
                          className="rounded-lg p-1 text-zinc-500 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-25"
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                        {groupLeads.length > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleGroupCollapse(groupLeads)}
                            title={
                              groupAllCollapsed
                                ? `Expand all in ${groupName}`
                                : `Collapse all in ${groupName}`
                            }
                            className="rounded-lg p-1 text-zinc-500 hover:bg-white/10 hover:text-white transition-colors"
                          >
                            {groupAllCollapsed ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronUp className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteGroup(null);
                            setRenamingGroup(groupName);
                            setRenameValue(groupName);
                          }}
                          title="Rename group"
                          className="rounded-lg p-1 text-zinc-500 hover:bg-white/10 hover:text-white transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingGroup(null);
                            setConfirmDeleteGroup(groupName);
                          }}
                          title="Delete group"
                          className="rounded-lg p-1 text-zinc-500 hover:bg-red-500/10 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-2.5 min-h-[120px]">
                  {groupLeads.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center font-mono text-xs text-zinc-500">
                      Drop UIDs here
                    </div>
                  ) : (
                    groupLeads.map(renderCard)
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
