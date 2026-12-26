'use client';

import React from 'react';

interface ButterflyBackdropProps {
  orb1?: string;
  orb2?: string;
  orb3?: string;
}

const FLOATING_BUTTERFLIES = [
  { top: '6%',  left: '2.5%',  size: 108, rotate: -18, flip: false, opacity: 0.24, anim: 'bb-bf-a', delay: '0s' },
  { top: '12%', right: '3%',   size: 92,  rotate: 22,  flip: true,  opacity: 0.22, anim: 'bb-bf-b', delay: '1.4s' },
  { top: '31%', left: '1.5%',  size: 74,  rotate: 16,  flip: true,  opacity: 0.20, anim: 'bb-bf-c', delay: '0.8s' },
  { top: '38%', right: '2%',   size: 118, rotate: -20, flip: false, opacity: 0.21, anim: 'bb-bf-a', delay: '2.2s' },
  { top: '57%', left: '3%',    size: 98,  rotate: -24, flip: false, opacity: 0.20, anim: 'bb-bf-b', delay: '1.1s' },
  { top: '64%', right: '3.5%', size: 78,  rotate: 25,  flip: true,  opacity: 0.22, anim: 'bb-bf-c', delay: '2.6s' },
  { top: '81%', left: '2%',    size: 86,  rotate: 14,  flip: true,  opacity: 0.20, anim: 'bb-bf-a', delay: '0.5s' },
  { top: '87%', right: '2.5%', size: 106, rotate: -16, flip: false, opacity: 0.22, anim: 'bb-bf-b', delay: '1.9s' },
];

export default function ButterflyBackdrop({
  orb1 = 'radial-gradient(circle, rgba(236,72,153,0.18) 0%, rgba(236,72,153,0) 70%)',
  orb2 = 'radial-gradient(circle, rgba(245,158,11,0.18) 0%, rgba(245,158,11,0) 70%)',
  orb3 = 'radial-gradient(circle, rgba(131,2,131,0.14) 0%, rgba(131,2,131,0) 70%)',
}: ButterflyBackdropProps) {
  return (
    <>
      <style>{`
        @keyframes bbOrbDrift1 {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(20px, -22px, 0) scale(1.06); }
        }
        @keyframes bbOrbDrift2 {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(-22px, 18px, 0) scale(1.07); }
        }
        @keyframes bbButterflyFloatA {
          0%, 100% { transform: translate3d(0, 0, 0) rotate(var(--bf-rot)); }
          50% { transform: translate3d(8px, -14px, 0) rotate(calc(var(--bf-rot) + 5deg)); }
        }
        @keyframes bbButterflyFloatB {
          0%, 100% { transform: translate3d(0, 0, 0) rotate(var(--bf-rot)); }
          50% { transform: translate3d(-10px, 12px, 0) rotate(calc(var(--bf-rot) - 6deg)); }
        }
        @keyframes bbButterflyFloatC {
          0%, 100% { transform: translate3d(0, 0, 0) rotate(var(--bf-rot)); }
          50% { transform: translate3d(6px, 10px, 0) rotate(calc(var(--bf-rot) + 4deg)); }
        }
        .bb-orb-drift-1 { animation: bbOrbDrift1 11s ease-in-out infinite; }
        .bb-orb-drift-2 { animation: bbOrbDrift2 13s ease-in-out infinite; }
        .bb-bf-a { animation: bbButterflyFloatA 8.5s ease-in-out infinite; }
        .bb-bf-b { animation: bbButterflyFloatB 10s ease-in-out infinite; }
        .bb-bf-c { animation: bbButterflyFloatC 9.2s ease-in-out infinite; }
      `}</style>

      {/* Layer 1: Cheerful Drifting Luxury Ambient Glow Orbs */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="bb-orb-drift-1 absolute -top-24 -left-24 h-96 w-96 rounded-full blur-3xl" style={{ background: orb1 }} />
        <div className="bb-orb-drift-2 absolute top-1/3 -right-28 h-[28rem] w-[28rem] rounded-full blur-3xl" style={{ background: orb2 }} />
        <div className="bb-orb-drift-1 absolute bottom-0 left-1/4 h-80 w-80 rounded-full blur-3xl" style={{ background: orb3 }} />
      </div>

      {/* Layer 2: Seamless High-Conversion Scattered Blooming Buy Butterfly Image Wallpaper */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0 select-none"
        style={{
          backgroundImage: "url('/brand/butterfly-wallpaper-bg.png')",
          backgroundRepeat: 'repeat',
          backgroundSize: '680px 680px',
          backgroundPosition: 'top center',
          opacity: 0.92,
        }}
      />

      {/* Layer 3: Sculpted Floating Accent Iconic Blooming Buy Butterflies along viewport flanks */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none">
        {FLOATING_BUTTERFLIES.map((bf, idx) => (
          <div
            key={idx}
            className={`absolute ${bf.anim}`}
            style={{
              top: bf.top,
              left: bf.left,
              right: bf.right,
              width: bf.size,
              opacity: bf.opacity,
              animationDelay: bf.delay,
              ['--bf-rot' as any]: `${bf.rotate}deg`,
              filter: 'drop-shadow(0 8px 18px rgba(131, 2, 131, 0.16))',
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/blooming-butterfly.png"
              alt=""
              className="h-auto w-full object-contain"
              style={bf.flip ? { transform: 'scaleX(-1)' } : undefined}
            />
          </div>
        ))}
      </div>
    </>
  );
}
