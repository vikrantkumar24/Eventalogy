"use client";

import { motion } from "framer-motion";
import type { ParsedEventBrief } from "@/lib/briefParser";

export default function MiniFloorplanPreview({ brief }: { brief: ParsedEventBrief }) {
  const guests = brief.guests ?? 120;
  const isSummit = brief.eventType === "Corporate summit";
  const isFestival = brief.eventType === "College fest" || brief.eventType === "Live show";

  // Room dimensions scaled gently inside the SVG viewBox so every event looks balanced
  const roomX = 36;
  const roomY = 12;
  const roomW = 248;
  const roomH = 92;

  // Banquet table count clamped cleanly for legibility (represents density, not exact seat map)
  const rawTables = Math.max(4, Math.ceil(guests / 10));
  const displayTables = Math.min(rawTables, 20);
  const cols = displayTables <= 6 ? 3 : displayTables <= 12 ? 4 : 5;
  const rows = Math.ceil(displayTables / cols);
  const tableR = rows >= 4 ? 4.2 : 5.2;

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0D0E12] px-3 pb-2 pt-2">
      <div className="mb-1 flex items-center justify-between text-[10px] font-semibold">
        <span className="uppercase tracking-[0.14em] text-[#F5D77A]">2D starter sketch</span>
        <span className="text-white/55">
          {brief.guests ? `${brief.lengthM} × ${brief.widthM}m (rough)` : "Scaled draft"}
        </span>
      </div>

      <svg
        viewBox="0 0 320 118"
        role="img"
        aria-label={`Illustrative 2D starter floorplan for ${brief.eventType}`}
        className="h-[108px] w-full"
      >
        <defs>
          <pattern id="miniGrid" width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M 12 0 L 0 0 0 12" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.6" />
          </pattern>
        </defs>

        {/* Drafting grid inside room */}
        <rect x={roomX} y={roomY} width={roomW} height={roomH} rx="3" fill="url(#miniGrid)" stroke="rgba(212,175,55,0.45)" strokeWidth="1" strokeDasharray="3 2" />

        {/* Dimension labels */}
        <text x={roomX + roomW / 2} y={roomY + roomH + 10} textAnchor="middle" fill="rgba(255,255,255,0.45)" fontSize="7.5" fontFamily="system-ui, sans-serif">
          {brief.widthM}m · Main Entry ↓
        </text>
        <text
          x={roomX - 10}
          y={roomY + roomH / 2}
          textAnchor="middle"
          fill="rgba(255,255,255,0.45)"
          fontSize="7.5"
          fontFamily="system-ui, sans-serif"
          transform={`rotate(-90 ${roomX - 10} ${roomY + roomH / 2})`}
        >
          {brief.lengthM}m
        </text>

        {/* Exit markers (green like real 2D Space Planner) */}
        <rect x={roomX + roomW / 2 - 14} y={roomY + roomH - 2} width="28" height="3.5" rx="1" fill="#34D399" />
        <rect x={roomX + roomW - 2} y={roomY + roomH / 2 - 10} width="3.5" height="20" rx="1" fill="#34D399" />
        <text x={roomX + roomW + 5} y={roomY + roomH / 2 + 2.5} fill="#6EE7B7" fontSize="6.5" fontWeight="700" fontFamily="system-ui, sans-serif">
          EXIT
        </text>

        {/* Stage / Mandap header */}
        <rect
          x={isFestival ? roomX + 52 : roomX + 74}
          y={roomY + 7}
          width={isFestival ? 144 : 100}
          height={isFestival ? 18 : 15}
          rx="2.5"
          fill="rgba(139,92,246,0.35)"
          stroke="rgba(167,139,250,0.85)"
          strokeWidth="0.9"
        />
        <text
          x={roomX + roomW / 2}
          y={isFestival ? roomY + 18.5 : roomY + 17}
          textAnchor="middle"
          fill="#EDE9FE"
          fontSize="7.2"
          fontWeight="700"
          fontFamily="system-ui, sans-serif"
          letterSpacing="0.8"
        >
          {isFestival ? "MAIN CONCERT STAGE" : brief.eventType === "Wedding" ? "STAGE / MANDAP" : "MAIN STAGE"}
        </text>

        {/* Adaptive floor layout with smooth GPU entrance transition */}
        <motion.g
          key={`${brief.eventType}-${guests}`}
          initial={{ opacity: 0.2, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: "160px 58px" }}
        >
        {isSummit ? (
          <g>
            {[0, 1, 2, 3].map((r) => (
              <g key={r}>
                <rect x={roomX + 38} y={roomY + 31 + r * 12} width="72" height="5.5" rx="1.5" fill="rgba(212,175,55,0.28)" stroke="rgba(212,175,55,0.75)" strokeWidth="0.6" />
                <rect x={roomX + 138} y={roomY + 31 + r * 12} width="72" height="5.5" rx="1.5" fill="rgba(212,175,55,0.28)" stroke="rgba(212,175,55,0.75)" strokeWidth="0.6" />
              </g>
            ))}
            <text x={roomX + roomW / 2} y={roomY + 90 - 4} textAnchor="middle" fill="rgba(255,255,255,0.45)" fontSize="6.5" fontFamily="system-ui, sans-serif">
              Central aisle · delegate seating
            </text>
          </g>
        ) : isFestival ? (
          <g>
            <rect
              x={roomX + 34}
              y={roomY + 32}
              width="180"
              height="38"
              rx="3"
              fill="rgba(212,175,55,0.12)"
              stroke="rgba(212,175,55,0.55)"
              strokeWidth="0.8"
              strokeDasharray="2.5 2"
            />
            <text x={roomX + roomW / 2} y={roomY + 53} textAnchor="middle" fill="#F5D77A" fontSize="7.5" fontWeight="600" fontFamily="system-ui, sans-serif">
              OPEN CROWD ZONE · {guests.toLocaleString("en-IN")} PAX
            </text>
            <rect x={roomX + roomW / 2 - 22} y={roomY + 76} width="44" height="10" rx="2" fill="rgba(34,211,238,0.28)" stroke="rgba(103,232,249,0.8)" strokeWidth="0.8" />
            <text x={roomX + roomW / 2} y={roomY + 83.2} textAnchor="middle" fill="#CFFAFE" fontSize="6.2" fontWeight="700" fontFamily="system-ui, sans-serif">
              FOH / MIX
            </text>
          </g>
        ) : (
          <g>
            {Array.from({ length: displayTables }).map((_, i) => {
              const r = Math.floor(i / cols);
              const c = i % cols;
              const startX = roomX + 46;
              const endX = roomX + roomW - 46;
              const spanX = cols > 1 ? (endX - startX) / (cols - 1) : 0;
              const startY = roomY + 33;
              const endY = roomY + 78;
              const spanY = rows > 1 ? (endY - startY) / (rows - 1) : 0;
              const cx = cols > 1 ? startX + c * spanX : roomX + roomW / 2;
              const cy = rows > 1 ? startY + r * spanY : (startY + endY) / 2;
              return (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={tableR}
                  fill="rgba(212,175,55,0.26)"
                  stroke="rgba(245,215,122,0.88)"
                  strokeWidth="0.85"
                />
              );
            })}
          </g>
        )}
        </motion.g>
      </svg>

      <p className="mt-0.5 text-center text-[9.5px] text-white/40">
        Illustrative starter layout · confirm exact geometry &amp; exits in 2D Studio
      </p>
    </div>
  );
}
