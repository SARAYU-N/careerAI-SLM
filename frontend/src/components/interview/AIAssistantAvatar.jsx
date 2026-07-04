/**
 * AIAssistantAvatar — v2
 *
 * Visual upgrade: clean holographic robot face.
 * Props and export are identical to v1 — drop-in replacement.
 *   state: "idle" | "listening" | "speaking" | "thinking"
 *   size:  number (px, default 120)
 *
 * Dependencies: framer-motion (already in project)
 */

import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ── palette ── */
const P = {
  bg:      '#0B0F1E',
  shell:   '#141829',
  panel:   '#0D1120',
  ring:    '#1C2847',
  blue:    '#3B82F6',
  cyan:    '#06B6D4',
  purple:  '#8B5CF6',
  blueDim: 'rgba(59,130,246,0.4)',
  cyanDim: 'rgba(6,182,212,0.4)',
  white:   '#FFFFFF',
};

/* ── speaking waveform bars ── */
function WaveBar({ index, active, color }) {
  const peaks = [5, 9, 14, 18, 14, 9, 5, 9, 14];
  const h = peaks[index % peaks.length];
  return (
    <motion.rect
      x={14 + index * 8} y={0} width={4} rx={2}
      fill={color}
      animate={active
        ? { height: [2, h, 2], y: [h / 2, 0, h / 2], opacity: [0.4, 1, 0.4] }
        : { height: 2, y: h / 2 - 1, opacity: 0.2 }}
      transition={active
        ? { duration: 0.4 + index * 0.07, repeat: Infinity, ease: 'easeInOut' }
        : { duration: 0.3 }}
    />
  );
}

/* ── main ── */
export default function AIAssistantAvatar({ state = 'idle', size = 120 }) {
  const isListening = state === 'listening';
  const isSpeaking  = state === 'speaking';
  const isThinking  = state === 'thinking';
  const isActive    = isListening || isSpeaking;

  /* random blink */
  const [blink, setBlink] = useState(false);
  const blinkTimer = useRef(null);
  useEffect(() => {
    const schedule = () => {
      blinkTimer.current = setTimeout(() => {
        setBlink(true);
        setTimeout(() => { setBlink(false); schedule(); }, 150);
      }, 2000 + Math.random() * 3500);
    };
    schedule();
    return () => clearTimeout(blinkTimer.current);
  }, []);

  const eyeColor  = isListening ? P.cyan  : P.blue;
  const glowColor = isListening ? P.cyanDim : P.blueDim;
  const ringColor = isListening ? P.cyan  : isSpeaking ? P.blue : isThinking ? P.purple : P.ring;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>

      {/* glow pulse ring */}
      <motion.div
        animate={{ boxShadow: isActive
          ? [`0 0 0 0px ${glowColor}`, `0 0 0 16px ${glowColor}`, `0 0 0 0px ${glowColor}`]
          : '0 0 0 0px transparent' }}
        transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
        style={{ borderRadius: '50%' }}
      >
        {/* breathing */}
        <motion.div
          animate={isSpeaking
            ? { scale: [1, 1.026, 1], y: [0, -2, 0] }
            : { scale: [1, 1.008, 1], y: [0, -1, 0] }}
          transition={{ duration: isSpeaking ? 0.65 : 4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <svg width={size} height={size} viewBox="0 0 100 100" fill="none"
            aria-label={`AI avatar — ${state}`} role="img">
            <defs>
              <radialGradient id="avHeadGrad" cx="50%" cy="38%" r="58%">
                <stop offset="0%"   stopColor="#1E2845" />
                <stop offset="100%" stopColor="#080B14" />
              </radialGradient>
              <radialGradient id="avEyeGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%"   stopColor={eyeColor} stopOpacity="1" />
                <stop offset="100%" stopColor={eyeColor} stopOpacity="0" />
              </radialGradient>
              <filter id="avBlur">
                <feGaussianBlur stdDeviation="1.8" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>

            {/* ── rotating orbit ── */}
            <motion.circle cx="50" cy="50" r="46"
              stroke={ringColor} strokeWidth="0.6" strokeDasharray="6 5" fill="none"
              animate={{ rotate: 360 }}
              transition={{ duration: 22, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '50px 50px' }}
            />
            <motion.circle cx="50" cy="50" r="43"
              stroke={ringColor} strokeWidth="0.35" strokeDasharray="3 9" fill="none"
              animate={{ rotate: -360 }}
              transition={{ duration: 34, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '50px 50px' }}
            />

            {/* ── head body ── */}
            <rect x="16" y="17" width="68" height="68" rx="18"
              fill="url(#avHeadGrad)" stroke={ringColor} strokeWidth="1.5" />

            {/* ── horizontal rule lines ── */}
            <line x1="16" y1="34" x2="84" y2="34" stroke={P.ring} strokeWidth="0.5" />
            <line x1="16" y1="70" x2="84" y2="70" stroke={P.ring} strokeWidth="0.5" />

            {/* ── corner accent dots ── */}
            {[{x:16,y:17},{x:84,y:17},{x:16,y:85},{x:84,y:85}].map((p,i)=>(
              <motion.circle key={i} cx={p.x} cy={p.y} r="2.2"
                fill={isActive ? eyeColor : P.ring}
                animate={{ opacity: isActive ? [0.3,1,0.3] : 0.4 }}
                transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.25 }}
              />
            ))}

            {/* ── eye sockets ── */}
            <rect x="25" y="37" width="20" height="18" rx="6" fill={P.panel} />
            <rect x="55" y="37" width="20" height="18" rx="6" fill={P.panel} />

            {/* ── left eye ── */}
            <motion.ellipse cx="35" cy="46"
              rx="5" ry={blink ? 0.4 : 5.5}
              fill="url(#avEyeGlow)"
              animate={{ ry: blink ? 0.4 : 5.5 }} transition={{ duration: 0.1 }}
            />
            <motion.ellipse cx="35" cy="46"
              rx="4" ry={blink ? 0.3 : 4.5}
              fill={eyeColor} opacity={0.92} filter="url(#avBlur)"
              animate={{ ry: blink ? 0.3 : 4.5 }} transition={{ duration: 0.1 }}
            />
            {!blink && (
              <motion.circle cx="36.5" cy="44.5" r="1.4" fill={P.white}
                animate={{ opacity: isActive ? [0.4,0.9,0.4] : 0.65 }}
                transition={{ duration: 1.1, repeat: Infinity }}
              />
            )}

            {/* ── right eye ── */}
            <motion.ellipse cx="65" cy="46"
              rx="5" ry={blink ? 0.4 : 5.5}
              fill="url(#avEyeGlow)"
              animate={{ ry: blink ? 0.4 : 5.5 }} transition={{ duration: 0.1 }}
            />
            <motion.ellipse cx="65" cy="46"
              rx="4" ry={blink ? 0.3 : 4.5}
              fill={eyeColor} opacity={0.92} filter="url(#avBlur)"
              animate={{ ry: blink ? 0.3 : 4.5 }} transition={{ duration: 0.1 }}
            />
            {!blink && (
              <motion.circle cx="66.5" cy="44.5" r="1.4" fill={P.white}
                animate={{ opacity: isActive ? [0.4,0.9,0.4] : 0.65 }}
                transition={{ duration: 1.1, repeat: Infinity }}
              />
            )}

            {/* ── mouth panel ── */}
            <rect x="24" y="73" width="52" height="8" rx="4" fill={P.panel} />

            {/* speaking waveform */}
            {isSpeaking && (
              <g transform="translate(0 73)">
                {Array.from({length: 9}).map((_,i) => (
                  <WaveBar key={i} index={i} active={true} color={P.blue} />
                ))}
              </g>
            )}
            {/* listening waveform (cyan) */}
            {isListening && (
              <g transform="translate(0 73)">
                {Array.from({length: 9}).map((_,i) => (
                  <WaveBar key={i} index={i} active={true} color={P.cyan} />
                ))}
              </g>
            )}
            {/* thinking dots */}
            {isThinking && (
              <g>
                {[36,50,64].map((x,i) => (
                  <motion.circle key={x} cx={x} cy="77" r="2.5" fill={P.purple}
                    animate={{ y: [0,-5,0], opacity: [0.3,1,0.3] }}
                    transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.18 }}
                  />
                ))}
              </g>
            )}
            {/* idle smile */}
            {!isSpeaking && !isListening && !isThinking && (
              <motion.path d="M 32 77 Q 50 82 68 77"
                stroke={P.blue} strokeWidth="2" strokeLinecap="round" fill="none"
                animate={{ opacity: [0.4, 0.7, 0.4] }}
                transition={{ duration: 3.5, repeat: Infinity }}
              />
            )}

            {/* ── antenna ── */}
            <line x1="50" y1="17" x2="50" y2="7"
              stroke={P.ring} strokeWidth="1.8" strokeLinecap="round" />
            <motion.circle cx="50" cy="5" r="3.5"
              fill={isActive ? eyeColor : P.ring}
              filter="url(#avBlur)"
              animate={{ r: isActive ? [3.5, 4.8, 3.5] : 3.5, opacity: isActive ? [0.5,1,0.5] : 0.5 }}
              transition={{ duration: 1, repeat: Infinity }}
            />

            {/* ── ear stubs ── */}
            <rect x="8" y="41" width="8" height="14" rx="3"
              fill={P.shell} stroke={ringColor} strokeWidth="0.8" />
            <rect x="84" y="41" width="8" height="14" rx="3"
              fill={P.shell} stroke={ringColor} strokeWidth="0.8" />
            {isListening && (
              <>
                {[0,1,2].map(i => (
                  <motion.circle key={`l${i}`} cx="12" cy="48" r={5 + i * 4} fill="none"
                    stroke={P.cyan} strokeWidth="0.8"
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: [0.5, 0], scale: [1, 1.8] }}
                    transition={{ duration: 1.2, delay: i * 0.3, repeat: Infinity }}
                  />
                ))}
                {[0,1,2].map(i => (
                  <motion.circle key={`r${i}`} cx="88" cy="48" r={5 + i * 4} fill="none"
                    stroke={P.cyan} strokeWidth="0.8"
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: [0.5, 0], scale: [1, 1.8] }}
                    transition={{ duration: 1.2, delay: i * 0.3, repeat: Infinity }}
                  />
                ))}
              </>
            )}
          </svg>
        </motion.div>
      </motion.div>

      {/* ── state label ── */}
      <AnimatePresence mode="wait">
        <motion.span key={state}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2 }}
          style={{
            fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase',
            fontFamily: 'var(--font-mono, monospace)',
            color: isListening ? P.cyan : isSpeaking ? P.blue : isThinking ? P.purple : '#6b7280',
            display: 'flex', alignItems: 'center', gap: 5,
          }}
        >
          {isListening && (
            <motion.span style={{ width: 6, height: 6, borderRadius: '50%', background: P.cyan, display: 'inline-block' }}
              animate={{ scale: [1,1.5,1], opacity: [1,0.5,1] }} transition={{ duration: 0.9, repeat: Infinity }} />
          )}
          {isSpeaking && (
            <motion.span style={{ width: 6, height: 6, borderRadius: '50%', background: P.blue, display: 'inline-block' }}
              animate={{ scale: [1,1.4,1] }} transition={{ duration: 0.6, repeat: Infinity }} />
          )}
          {state === 'idle'      && 'Standby'}
          {state === 'listening' && 'Listening'}
          {state === 'speaking'  && 'Speaking'}
          {state === 'thinking'  && '… Thinking'}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}
