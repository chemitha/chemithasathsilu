'use client';

import React, { useState, useEffect } from 'react';
import Script from 'next/script';
import Image from 'next/image';
import { Calendar, Clock, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { useProspectStore } from '@/hook/useProspectStore';
import { TrialUrgencyBanner } from '@/components/TrialUrgencyBanner';
import { CustomSelect } from '@/components/v1/CustomSelect';
import { SteppedNumberInput } from '@/components/v1/SteppedNumberInput';

interface TelemetryData {
  state: string;
  locked: boolean;
  createdAt?: string;
  firstVisitedAt?: string;
  expiresAt?: string;
  remainingMs?: number;
  dealSigned?: boolean;
}

const EXTENSION_PRESETS = [
  { id: '1d', label: '1 Day', hours: 24 },
  { id: '2d', label: '2 Days', hours: 48 },
  { id: '1w', label: '1 Week', hours: 168 },
  { id: '1m', label: '1 Month', hours: 720 },
  { id: '3m', label: '3 Months', hours: 2160 },
  { id: '6m', label: '6 Months', hours: 4320 },
  { id: '1y', label: '1 Year', hours: 8760 },
  { id: 'custom', label: 'Custom', hours: 0 },
] as const;

type ExtensionUnit = 'hours' | 'days' | 'weeks' | 'months';

const UNIT_MULTIPLIER: Record<ExtensionUnit, number> = {
  hours: 1,
  days: 24,
  weeks: 168,
  months: 720,
};

// Cap custom extension requests to at most 1 year
const UNIT_MAX: Record<ExtensionUnit, number> = {
  hours: 168,
  days: 365,
  weeks: 52,
  months: 12,
};

export function ShowcaseClient({
  uid,
  isAdminPreview = false,
}: {
  uid: string;
  isAdminPreview?: boolean;
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [showReload, setShowReload] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [targetUrl, setTargetUrl] = useState<string | null>(null);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [showAdminBadge, setShowAdminBadge] = useState(isAdminPreview);

  // Telemetry & Paywall States
  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [extensionRequested, setExtensionRequested] = useState(false);
  const [requestReason, setRequestReason] = useState('');
  const [durationPreset, setDurationPreset] = useState<string>('1d');
  const [customAmount, setCustomAmount] = useState<string>('3');
  const [customUnit, setCustomUnit] = useState<ExtensionUnit>('days');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const slug = uid || '';
  const companyName = slug ? slug.replace(/-/g, ' ').toUpperCase() : 'CLIENT';

  // Local Data Trap Initialization (Zero DB overhead)
  const { recordActivity } = useProspectStore(slug, companyName);

  const ENGINE_URL =
    process.env.NEXT_PUBLIC_ENGINE_URL || 'https://b2b-micro-saas-engine.onrender.com';

  // Immediate early anti-devtools & source-code protection before any visuals/functions run
  useEffect(() => {
    const preventInspectKeys = (e: KeyboardEvent) => {
      const key = e.key ? e.key.toUpperCase() : '';
      const code = e.code ? e.code.toUpperCase() : '';
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;

      const isF12 = key === 'F12' || code === 'F12';
      const isDevToolsCombo =
        isCmdOrCtrl && e.shiftKey && ['I', 'J', 'C', 'K', 'E', 'S', 'M'].includes(key);
      const isSourceOrSave = isCmdOrCtrl && ['U', 'S', 'P'].includes(key);

      if (isF12 || isDevToolsCombo || isSourceOrSave) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') {
          e.stopImmediatePropagation();
        }
        return false;
      }
    };

    const blockContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
      }
      return false;
    };

    const blockDrag = (e: DragEvent) => {
      e.preventDefault();
    };

    ['keydown', 'keyup', 'keypress'].forEach((evt) => {
      window.addEventListener(evt, preventInspectKeys as EventListener, true);
      document.addEventListener(evt, preventInspectKeys as EventListener, true);
    });

    window.addEventListener('contextmenu', blockContextMenu, true);
    document.addEventListener('contextmenu', blockContextMenu, true);
    window.addEventListener('dragstart', blockDrag, true);

    return () => {
      ['keydown', 'keyup', 'keypress'].forEach((evt) => {
        window.removeEventListener(evt, preventInspectKeys as EventListener, true);
        document.removeEventListener(evt, preventInspectKeys as EventListener, true);
      });
      window.removeEventListener('contextmenu', blockContextMenu, true);
      document.removeEventListener('contextmenu', blockContextMenu, true);
      window.removeEventListener('dragstart', blockDrag, true);
    };
  }, []);

  // 1. Force dynamic document title update
  useEffect(() => {
    if (!slug) return;

    const formattedTitle = `${slug.toUpperCase()} | Chemitha Sathsilu`;
    document.title = formattedTitle;

    const timeout = setTimeout(() => {
      document.title = formattedTitle;
    }, 100);

    return () => clearTimeout(timeout);
  }, [slug]);

  // Helper to safely append ?slug=<uid> to any URL
  const buildUrlWithSlug = (baseUrlStr: string, slugStr: string): string => {
    try {
      const urlObj = new URL(baseUrlStr);
      urlObj.searchParams.set('slug', slugStr);
      return urlObj.toString();
    } catch {
      const separator = baseUrlStr.includes('?') ? '&' : '?';
      return `${baseUrlStr}${separator}slug=${encodeURIComponent(slugStr)}`;
    }
  };

  // 2. Fetch live deployment, access gatekeeping status, & ping telemetry tracking (once per session)
  useEffect(() => {
    if (!slug) return;

    async function initShowcase() {
      // 2A. Check Access Enforcer Status on Express Backend
      try {
        const accessRes = await fetch(`${ENGINE_URL}/api/access-status`, {
          method: 'GET',
          headers: {
            'x-lead-slug': slug,
          },
        });

        if (accessRes.status === 402 || accessRes.status === 403) {
          setAccessDenied(true);
        } else if (accessRes.ok) {
          const accessData = await accessRes.json();
          const effectiveExpiry =
            accessData?.lead?.extendedUntil ||
            accessData?.lead?.expiresAt ||
            accessData?.expiresAt;
          const isSigned =
            accessData?.lead?.lifecycleState === 'DEAL_CLOSED' ||
            accessData?.lead?.lifecycleState === 'FULLY_ONBOARDED' ||
            Boolean(accessData?.lead?.dealSigned || accessData?.dealSigned);
          if (effectiveExpiry || isSigned) {
            const isExp = effectiveExpiry
              ? new Date(effectiveExpiry).getTime() <= Date.now()
              : false;
            const isLockedState =
              !isSigned && (isExp || accessData?.lead?.lifecycleState === 'EXPIRED');
            setAccessDenied(isLockedState);
            setTelemetry((prev) => ({
              ...(prev || { state: 'ACTIVE', locked: false }),
              expiresAt: effectiveExpiry,
              locked: isLockedState,
              state: isLockedState
                ? 'EXPIRED'
                : accessData?.lead?.lifecycleState || 'ACTIVE',
              dealSigned: isSigned,
            }));
          }
        }
      } catch (err) {
        console.error('Access status check failed:', err);
      }

      // 2B. Ping telemetry endpoint (Skipped during Admin Preview; Session-Guarded otherwise)
      if (!isAdminPreview) {
        const sessionKey = `tracked_session_${slug}`;
        const isAlreadyTracked =
          typeof window !== 'undefined' && sessionStorage.getItem(sessionKey);

        try {
          if (!isAlreadyTracked) {
            const trackRes = await fetch(`${ENGINE_URL}/api/track-view`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ slug }),
            });
            if (trackRes.ok) {
              const trackData = await trackRes.json();
              if (typeof window !== 'undefined') {
                sessionStorage.setItem(sessionKey, 'true');
              }
              const isSigned =
                trackData.dealSigned ||
                trackData.state === 'DEAL_CLOSED' ||
                trackData.state === 'FULLY_ONBOARDED';
              setTelemetry({ ...trackData, dealSigned: isSigned });
              if (!isSigned && (trackData.locked || trackData.state === 'EXPIRED')) {
                setAccessDenied(true);
              }
            }
          }
        } catch (err) {
          console.error('Telemetry tracking failed:', err);
        }
      }

      // Record local view event in browser localStorage
      recordActivity(`Opened showcase session for ${companyName}`);

      // Fetch showcase URL route
      let rawTargetUrl: string | null = null;
      try {
        const res = await fetch(`/api/showcase/${slug}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json();
          if (data.deployedUrl) {
            rawTargetUrl = data.deployedUrl;
          }
        }
      } catch (err) {
        console.warn('Failed to fetch deployed URL from showcase API', err);
      }

      if (!rawTargetUrl) {
        setIsProvisioning(true);
        setIsLoading(false);
      } else {
        setIsProvisioning(false);
        setTargetUrl(buildUrlWithSlug(rawTargetUrl, slug));
      }
    }

    initShowcase();
  }, [slug]);

  // Live Access Status Polling & Expiration Sync
  useEffect(() => {
    if (!slug) return;

    const syncAccessStatus = async () => {
      try {
        const res = await fetch(`${ENGINE_URL}/api/access-status`, {
          method: 'GET',
          headers: { 'x-lead-slug': slug },
          cache: 'no-store',
        });

        if (res.ok) {
          const data = await res.json();
          const effectiveExpiry =
            data?.lead?.extendedUntil || data?.lead?.expiresAt || data?.expiresAt;
          const lifecycleState = data?.lead?.lifecycleState || data?.state;
          const isSigned =
            lifecycleState === 'DEAL_CLOSED' ||
            lifecycleState === 'FULLY_ONBOARDED' ||
            Boolean(data?.lead?.dealSigned || data?.dealSigned);

          if (effectiveExpiry || lifecycleState) {
            const isExpired = effectiveExpiry
              ? new Date(effectiveExpiry).getTime() <= Date.now()
              : false;
            const isLockedState =
              !isSigned && (isExpired || lifecycleState === 'EXPIRED');

            if (!isLockedState && (accessDenied || extensionRequested)) {
              setAccessDenied(false);
              setExtensionRequested(false);
              window.location.reload();
              return;
            }

            setAccessDenied(isLockedState);
            setTelemetry((prev) => ({
              ...(prev || { state: 'ACTIVE', locked: false }),
              expiresAt: effectiveExpiry || prev?.expiresAt,
              locked: isLockedState,
              state: isLockedState ? 'EXPIRED' : lifecycleState || 'ACTIVE',
              dealSigned: isSigned,
            }));
          }
        } else if (res.status === 402 || res.status === 403) {
          setAccessDenied(true);
        }
      } catch (err) {
        console.error('Failed to sync live access status:', err);
      }
    };

    const interval = setInterval(syncAccessStatus, 3000);
    return () => clearInterval(interval);
  }, [slug, ENGINE_URL, accessDenied, extensionRequested]);

  // Timeout logic for iframe loading
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isLoading) {
      setShowReload(false);
      timer = setTimeout(() => {
        setShowReload(true);
        setIsLoading(false);
      }, 8000);
    }
    return () => clearTimeout(timer);
  }, [isLoading, reloadKey]);

  const handleReload = () => {
    setIsLoading(true);
    setShowReload(false);
    setReloadKey((prev) => prev + 1);
  };

  const handleIframeLoad = () => {
    setIsLoading(false);
  };

  const getSelectedDuration = (): { hours: number; label: string } => {
    if (durationPreset !== 'custom') {
      const preset = EXTENSION_PRESETS.find((p) => p.id === durationPreset);
      if (preset) return { hours: preset.hours, label: preset.label };
      return { hours: 24, label: '1 Day' };
    }
    const maxForUnit = UNIT_MAX[customUnit];
    const parsed = Math.max(1, Math.min(maxForUnit, Math.floor(Number(customAmount) || 1)));
    const hours = Math.min(8760, parsed * UNIT_MULTIPLIER[customUnit]);
    const unitSingular = customUnit.slice(0, -1);
    const unitLabel = parsed === 1 ? unitSingular : customUnit;
    const capUnit = unitLabel.charAt(0).toUpperCase() + unitLabel.slice(1);
    return { hours, label: `${parsed} ${capUnit}` };
  };

  const handleRequestExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestReason.trim() || isSubmitting) return;

    const { hours, label } = getSelectedDuration();
    setIsSubmitting(true);
    try {
      const res = await fetch(`${ENGINE_URL}/api/request-extension`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          reason: `[${label}] ${requestReason.trim()}`,
          durationHours: hours,
          durationLabel: label,
        }),
      });

      if (res.ok) {
        setExtensionRequested(true);
        recordActivity(`Submitted +${label} extension request: "${requestReason}"`);
      }
    } catch (err) {
      console.error('Failed to request extension:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLocked = accessDenied || telemetry?.locked || telemetry?.state === 'EXPIRED';
  const showTrialBanner = Boolean(
    telemetry?.expiresAt && telemetry.state !== 'FULLY_ONBOARDED'
  );

  return (
    <div className="native-cursor-root relative w-screen h-screen overflow-hidden bg-black select-none">
      {showTrialBanner && (
          <TrialUrgencyBanner
            expiresAt={telemetry?.expiresAt}
            isExtended={telemetry?.state === 'EXTENDED'}
            isTrial={
              telemetry?.state !== 'DEAL_CLOSED' &&
              telemetry?.state !== 'EXTENDED'
            }
            isLocked={isLocked}
            onResolveClick={() => {
              const inputEl = document.querySelector(
                'input[name="reason"]'
              ) as HTMLInputElement;
              if (inputEl) inputEl.focus();
            }}
          />
        )}

      {isLoading && !isProvisioning && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black transition-opacity duration-300 !cursor-default pointer-events-auto">
          <div className="flex flex-col items-center !cursor-default pointer-events-none">
            <div className="w-[30px] h-[30px] border-2 border-white/20 border-t-white rounded-full animate-spin mb-3 pointer-events-none !cursor-default" />
            <span className="text-sm text-neutral-400 font-sans tracking-wider pointer-events-none !cursor-default">
              LOADING {companyName}...
            </span>
          </div>

          {showReload && (
            <div className="absolute bottom-12 flex flex-col items-center animate-fade-in !cursor-default pointer-events-auto">
              <p className="text-xs text-neutral-400 font-mono tracking-wider !cursor-default pointer-events-none">
                Taking long?
              </p>
              <button
                onClick={handleReload}
                className="mt-2 text-white border-none text-sm font-medium underline !cursor-pointer pointer-events-auto transition-all duration-150 ease-in-out hover:decoration-dotted active:scale-95"
              >
                Click to Reload
              </button>
            </div>
          )}
        </div>
      )}

      {isProvisioning && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black px-6 text-center select-none pointer-events-none !cursor-default">
          <div className="w-14 h-14 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mb-5 shadow-2xl pointer-events-none">
            <span className="text-amber-400 text-xl animate-pulse pointer-events-none">
              ⚡
            </span>
          </div>
          <h2 className="text-xl font-medium text-white mb-2 tracking-tight pointer-events-none">
            Environment Provisioning
          </h2>
          <p className="text-xs text-neutral-400 max-w-sm leading-relaxed mb-6 font-mono pointer-events-none">
            The personalized interactive showcase for{' '}
            <span className="text-neutral-200 font-semibold pointer-events-none">
              {companyName}
            </span>{' '}
            is queued for deployment. Run{' '}
            <code className="text-neutral-300 font-semibold px-1.5 py-0.5 rounded bg-neutral-800 border border-neutral-700 pointer-events-none">
              /deploy
            </code>{' '}
            in the bot to build this preview.
          </p>
          <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-neutral-900/80 border border-neutral-800 text-[11px] text-neutral-400 backdrop-blur-md pointer-events-none">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shadow-[0_0_8px_rgba(251,191,36,0.6)] pointer-events-none" />
            Awaiting Vercel build
          </div>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 text-xs text-neutral-500 hover:text-white transition-colors underline underline-offset-4 decoration-neutral-700 hover:decoration-white pointer-events-auto !cursor-pointer"
          >
            Refresh status
          </button>
        </div>
      )}

      {targetUrl && !isProvisioning && (
        <iframe
          key={reloadKey}
          src={targetUrl}
          className={`w-full h-full border-0 relative z-10 !cursor-default ${
            isLocked ? 'blur-md pointer-events-none' : 'pointer-events-auto'
          }`}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-storage-access-by-user-activation allow-top-navigation allow-top-navigation-by-user-activation"
          allow="geolocation; microphone; camera; clipboard-write; clipboard-read; autoplay"
          title={`Showcase - ${slug}`}
          onLoad={handleIframeLoad}
          onError={() => setIsLoading(false)}
        />
      )}

      {isLocked && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-lg px-4 !cursor-default pointer-events-auto">
          <div className="max-w-md w-full bg-neutral-900/90 border border-neutral-800 rounded-2xl p-6 text-center shadow-2xl !cursor-default pointer-events-auto">
            <div className="w-12 h-12 bg-red-500/10 border border-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4 !cursor-default pointer-events-none">
              <span className="text-red-400 text-xl font-bold !cursor-default pointer-events-none">
                !
              </span>
            </div>
            <h2 className="text-xl font-semibold text-white mb-2 !cursor-default pointer-events-none">
              Trial Period Expired
            </h2>
            <p className="text-sm text-neutral-400 mb-6 !cursor-default pointer-events-none">
              The preview window for {companyName} has ended. Request an extension or
              unlock permanent access.
            </p>

            {extensionRequested ? (
              <div className="space-y-3 !cursor-default pointer-events-auto">
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 text-xs font-mono text-center leading-relaxed !cursor-default pointer-events-none">
                  Request submitted! Our team has been notified via Telegram. Once
                  approved, this preview will automatically restore.
                </div>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={(e) => {
                    setExtensionRequested(false);
                    handleRequestExtension(e);
                  }}
                  className="w-full py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-medium rounded-xl transition-colors !cursor-pointer pointer-events-auto disabled:opacity-50"
                >
                  {isSubmitting ? 'Resending...' : 'Resend Request'}
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleRequestExtension}
                className="space-y-3 !cursor-default pointer-events-auto"
              >
                <div className="space-y-2 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                      Duration
                    </label>
                    <CustomSelect
                      value={durationPreset}
                      onChange={setDurationPreset}
                      ariaLabel="Extension duration"
                      className="flex-1 max-w-[200px]"
                      options={EXTENSION_PRESETS.map((opt) => ({
                        value: opt.id,
                        label: opt.label,
                        icon:
                          opt.id === 'custom' ? (
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                          ) : opt.hours <= 48 ? (
                            <Clock className="h-3.5 w-3.5" />
                          ) : (
                            <Calendar className="h-3.5 w-3.5" />
                          ),
                      }))}
                    />
                  </div>

                  {durationPreset === 'custom' && (
                    <div className="flex items-center gap-2">
                      <SteppedNumberInput
                        value={Math.max(1, Math.min(UNIT_MAX[customUnit], Math.floor(Number(customAmount) || 1)))}
                        onChange={(n) => setCustomAmount(String(n))}
                        min={1}
                        max={UNIT_MAX[customUnit]}
                        ariaLabel="Custom duration amount"
                        className="w-28 shrink-0"
                      />
                      <CustomSelect
                        value={customUnit}
                        onChange={(val) => {
                          const nextUnit = val as ExtensionUnit;
                          setCustomUnit(nextUnit);
                          const curr = Math.floor(Number(customAmount) || 1);
                          if (curr > UNIT_MAX[nextUnit]) {
                            setCustomAmount(String(UNIT_MAX[nextUnit]));
                          }
                        }}
                        ariaLabel="Custom duration unit"
                        className="flex-1"
                        options={[
                          { value: 'hours', label: `Hours (max ${UNIT_MAX.hours})` },
                          { value: 'days', label: `Days (max ${UNIT_MAX.days})` },
                          { value: 'weeks', label: `Weeks (max ${UNIT_MAX.weeks})` },
                          { value: 'months', label: `Months (max ${UNIT_MAX.months})` },
                        ]}
                      />
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  name="reason"
                  placeholder="Reason for extension (e.g. Need more time to test API integration)"
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-neutral-950 border border-neutral-800 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-neutral-600 transition-colors !cursor-text pointer-events-auto"
                  required
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 bg-white text-black text-xs font-medium rounded-xl hover:bg-neutral-200 active:scale-[0.98] transition-all disabled:opacity-50 !cursor-pointer pointer-events-auto"
                >
                  {isSubmitting
                    ? 'Submitting...'
                    : `Request +${getSelectedDuration().label} Extension`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {isAdminPreview && showAdminBadge && (
        <div
          className={`group fixed left-4 z-40 flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-neutral-950/80 px-3 py-1.5 font-mono text-[11px] text-emerald-300 shadow-lg backdrop-blur-md pointer-events-auto select-none transition-all ${
            showTrialBanner ? 'bottom-16' : 'bottom-4'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>Admin Preview</span>
          <span className="text-neutral-500">·</span>
          <span className="text-neutral-400">Not tracked</span>
          <button
            type="button"
            onClick={() => setShowAdminBadge(false)}
            aria-label="Dismiss Admin Preview badge"
            className="ml-0.5 flex h-4 w-0 overflow-hidden items-center justify-center rounded-full text-neutral-400 opacity-0 transition-all duration-150 group-hover:w-4 group-hover:opacity-100 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      <div
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          return false;
        }}
        className="fixed bottom-4 right-4 z-40 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-neutral-200/50 backdrop-blur-md border border-white/10 text-xs text-white/80 shadow-md opacity-100 hover:opacity-30 transition-opacity duration-200 !cursor-default pointer-events-auto select-none"
      >
        <Image
          src="/favicon.ico"
          alt="Logo"
          width={18}
          height={18}
          className="brightness-200 opacity-90 object-contain pointer-events-none !cursor-default select-none"
        />
        <span className="text-black font-light pointer-events-none !cursor-default select-none">
          App by
        </span>
        <Image
          src="/signature-cropped.svg"
          alt="Logo"
          width={40}
          height={14}
          className="brightness-200 opacity-90 object-contain pointer-events-none !cursor-default select-none"
        />
      </div>

      <Script src="/anti-devtools.js" strategy="beforeInteractive" />
    </div>
  );
}
