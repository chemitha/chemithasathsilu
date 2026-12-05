"use client";

import { Check, Mail, Calendar } from 'lucide-react';
import { Tooltip } from './Tooltip';

export function FastTrackCard() {
  return (
    <div className="w-full flex justify-center items-center bg-transparent">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-white/[0.02] backdrop-blur-md p-5 sm:p-[clamp(18px,3.2dvh,32px)] shadow-2xl transition-all duration-500 hover:border-white/20 hover:bg-white/[0.03]">
        
        {/* Top Badge & Turnaround Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 sm:pb-[clamp(10px,1.8dvh,16px)] border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="font-mono text-[10px] xs:text-xs tracking-widest text-zinc-300 uppercase font-semibold whitespace-nowrap">
              Fast-Track Build
            </span>
          </div>
          <span className="font-mono text-[10px] xs:text-xs px-2 py-0.5 xs:px-2.5 xs:py-1 rounded-full border border-white/10 bg-white/5 text-zinc-400 whitespace-nowrap">
            1–3 Day Turnaround
          </span>
        </div>

        {/* Header & Value Proposition */}
        <div className="mt-4 sm:mt-[clamp(12px,2.2dvh,20px)] space-y-2 sm:space-y-[clamp(6px,1.2dvh,10px)]">
          <h3 className="text-xl sm:text-[clamp(20px,3.2dvh,30px)] font-extrabold tracking-tight text-white leading-tight">
            Production-Ready Software Built in Days
          </h3>
          <p className="text-xs sm:text-[clamp(12px,1.6dvh,14px)] leading-relaxed text-zinc-400">
            Custom web applications, AI integration, and automated internal tools engineered to solve your exact operational bottleneck—deployed at speed.
          </p>
        </div>

        {/* Deliverables Checklist */}
        <div className="mt-5 pt-4 sm:mt-[clamp(12px,2.5dvh,24px)] sm:pt-[clamp(10px,2dvh,20px)] border-t border-white/10 space-y-2.5 sm:space-y-[clamp(8px,1.4dvh,12px)]">
          <span className="font-mono text-xs tracking-wider text-zinc-500 uppercase font-semibold block">
            What's Included
          </span>
          <ul className="space-y-2 sm:space-y-[clamp(6px,1.2dvh,10px)] text-xs sm:text-[clamp(12px,1.6dvh,14px)] text-zinc-300 font-sans">
            {[
              "Full-stack MVP built and deployed in days",
              "Plug-and-play integration with your team's existing stack",
              "Production-grade backend, database & cloud setup",
              "7-day trial period & 30-day post-launch support",
              "Direct access to the builder — zero agency bloat",
            ].map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5 sm:gap-3">
                <div className="mt-0.5 rounded-full p-0.5 bg-white/10 text-white shrink-0">
                  <Check className="h-3 w-3" />
                </div>
                <span className="text-zinc-300 leading-snug">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Call to Action Buttons */}
        <div className="mt-5 pt-4 sm:mt-[clamp(12px,2.5dvh,24px)] sm:pt-[clamp(10px,2dvh,20px)] border-t border-white/10 grid grid-cols-1 [@media(max-height:640px)]:grid-cols-2 gap-2.5 sm:gap-[clamp(8px,1.4dvh,12px)]">
          
          {/* Schedule Intro Button */}
          <Tooltip content="Schedule a 15 minute Call" side="up" delay={150} className="w-full">
            <a
              href="https://cal.com/chemithasathsilu/15min" 
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 sm:py-[clamp(9px,1.5dvh,12px)] text-xs font-semibold text-black transition hover:bg-zinc-200 active:scale-[0.98]"
            >
              <Calendar className="h-4 w-4" />
              Schedule Intro
            </a>
          </Tooltip>

          {/* Direct Email Button */}
          <Tooltip content="Send me an Email" side="up" delay={150} className="w-full">
            <a
              href="mailto:me@chemitha.com"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 sm:py-[clamp(9px,1.5dvh,12px)] text-xs font-semibold text-zinc-300 transition hover:bg-white/10 hover:text-white active:scale-[0.98]"
            >
              <Mail className="h-4 w-4" />
              Direct Email
            </a>
          </Tooltip>

        </div>

        {/* Footer Note */}
        <div className="mt-3 sm:mt-[clamp(10px,1.8dvh,16px)] text-center">
          <span className="font-mono text-[10px] sm:text-[11px] text-zinc-500">
            Custom scope built per project · Direct response &lt; 12 hrs
          </span>
        </div>

      </div>
    </div>
  );
}