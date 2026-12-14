import React, { useState } from 'react';
import { SvgDiagramType } from '../types/store';

interface TechnicalSvgProps {
  type: SvgDiagramType;
  oemCode: string;
  title: string;
}

export const PartTechnicalSvg: React.FC<TechnicalSvgProps> = ({ type, oemCode, title }) => {
  return (
    <div
      className="relative w-full h-full bg-[#0F172A] flex flex-col items-center justify-center p-6 select-none overflow-hidden"
      role="img"
      aria-label={title}
    >
      {/* Subtle CAD technical grid lines */}
      <svg
        className="w-full h-full max-h-48 text-slate-300"
        viewBox="0 0 320 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id={`grid-${oemCode}`} width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1E293B" strokeWidth="0.75" />
          </pattern>
        </defs>
        <rect width="320" height="200" fill={`url(#grid-${oemCode})`} />

        {type === 'clutch' && (
          <g stroke="currentColor" strokeWidth="2">
            <circle cx="160" cy="100" r="68" stroke="#94A3B8" strokeWidth="3" />
            <circle cx="160" cy="100" r="52" stroke="#FFCC00" strokeDasharray="8 5" strokeWidth="2.5" />
            <circle cx="160" cy="100" r="24" fill="#1E293B" stroke="#E2E8F0" strokeWidth="2.5" />
            <circle cx="160" cy="100" r="10" fill="#0F172A" stroke="#FFCC00" strokeWidth="2" />
            <line x1="160" y1="32" x2="160" y2="56" stroke="#64748B" />
            <line x1="160" y1="144" x2="160" y2="168" stroke="#64748B" />
            <line x1="92" y1="100" x2="116" y2="100" stroke="#64748B" />
            <line x1="204" y1="100" x2="228" y2="100" stroke="#64748B" />
          </g>
        )}

        {type === 'turbo' && (
          <g stroke="currentColor" strokeWidth="2">
            <path
              d="M155 42 C205 42 232 76 232 108 C232 145 198 168 156 168 C115 168 88 140 88 104 C88 68 115 58 135 58 L135 28 L185 28 L185 45"
              stroke="#E2E8F0"
              strokeWidth="2.5"
              fill="#1E293B"
            />
            <circle cx="160" cy="106" r="36" stroke="#FFCC00" strokeWidth="2.5" />
            <circle cx="160" cy="106" r="12" fill="#FFCC00" />
            <path d="M160 70 L168 94 M196 106 L172 114 M160 142 L152 118 M124 106 L148 98" stroke="#F8FAFC" strokeWidth="2" />
          </g>
        )}

        {type === 'radiator' && (
          <g stroke="currentColor" strokeWidth="2">
            <rect x="64" y="38" width="192" height="124" rx="6" fill="#1E293B" stroke="#E2E8F0" strokeWidth="2.5" />
            <rect x="82" y="48" width="156" height="104" stroke="#64748B" strokeWidth="1.5" />
            <line x1="82" y1="64" x2="238" y2="64" stroke="#FFCC00" strokeWidth="1.5" />
            <line x1="82" y1="82" x2="238" y2="82" stroke="#94A3B8" strokeWidth="1.5" />
            <line x1="82" y1="100" x2="238" y2="100" stroke="#94A3B8" strokeWidth="1.5" />
            <line x1="82" y1="118" x2="238" y2="118" stroke="#94A3B8" strokeWidth="1.5" />
            <line x1="82" y1="136" x2="238" y2="136" stroke="#FFCC00" strokeWidth="1.5" />
            <rect x="242" y="26" width="14" height="12" fill="#FFCC00" />
          </g>
        )}

        {type === 'alternator' && (
          <g stroke="currentColor" strokeWidth="2">
            <rect x="86" y="48" width="124" height="104" rx="22" fill="#1E293B" stroke="#E2E8F0" strokeWidth="2.5" />
            <rect x="210" y="72" width="22" height="56" rx="4" fill="#334155" stroke="#94A3B8" strokeWidth="2" />
            <rect x="232" y="62" width="18" height="76" rx="3" fill="#FFCC00" stroke="#0F172A" strokeWidth="1.5" />
            <circle cx="148" cy="100" r="30" stroke="#FFCC00" strokeDasharray="6 4" strokeWidth="2" />
            <circle cx="148" cy="100" r="10" fill="#E2E8F0" />
          </g>
        )}

        {(type === 'timing' ||
          type === 'brakes' ||
          type === 'suspension' ||
          type === 'filters' ||
          type === 'ignition') && (
          <g stroke="currentColor" strokeWidth="2">
            <circle cx="122" cy="100" r="44" stroke="#E2E8F0" strokeWidth="3" />
            <circle cx="122" cy="100" r="18" stroke="#FFCC00" strokeWidth="2" />
            <circle cx="212" cy="100" r="28" stroke="#E2E8F0" strokeWidth="3" />
            <path d="M122 56 L212 72 M122 144 L212 128" stroke="#FFCC00" strokeWidth="2.5" strokeDasharray="6 3" />
          </g>
        )}
      </svg>

      <div className="mt-2 flex items-center justify-between w-full text-[11px] font-mono text-slate-400 border-t border-slate-800 pt-2">
        <span>CAD SPEC · RENAULT DIALOGYS</span>
        <span className="text-[#FFCC00] font-semibold">OEM {oemCode}</span>
      </div>
    </div>
  );
};

interface PartMediaProps {
  imageUrl?: string;
  svgType: SvgDiagramType;
  oemCode: string;
  title: string;
  className?: string;
}

export const PartMediaBox: React.FC<PartMediaProps> = ({
  imageUrl,
  svgType,
  oemCode,
  title,
  className = 'h-56',
}) => {
  const [imgError, setImgError] = useState(false);

  if (!imageUrl || imgError) {
    return (
      <div className={`w-full ${className} bg-[#0F172A] overflow-hidden`}>
        <PartTechnicalSvg type={svgType} oemCode={oemCode} title={title} />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${className} bg-gradient-to-b from-white to-[#F1F5F9] flex items-center justify-center p-6 overflow-hidden`}
    >
      <img
        src={imageUrl}
        alt={title}
        width={420}
        height={420}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="max-w-full max-h-full w-auto h-auto object-contain object-center mix-blend-multiply transition-transform duration-200 group-hover:scale-[1.03]"
      />
    </div>
  );
};
