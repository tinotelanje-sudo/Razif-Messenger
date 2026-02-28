import React from 'react';

export const RazifIcon = ({ size = 48 }: { size?: number }) => (
  <div 
    className="relative flex items-center justify-center rounded-full bg-blue-600 shadow-[0_0_15px_rgba(37,99,235,0.6)] overflow-hidden group"
    style={{ width: size, height: size }}
  >
    {/* Glossy overlay */}
    <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-white/40 pointer-events-none" />
    
    {/* Inner glow */}
    <div className="absolute inset-[2px] rounded-full border border-white/20" />
    
    <span className="text-white font-black tracking-tighter select-none" style={{ fontSize: size * 0.3 }}>
      RAZIF
    </span>
    
    {/* Animated shine */}
    <div className="absolute -inset-full bg-gradient-to-r from-transparent via-white/10 to-transparent rotate-45 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000 ease-in-out" />
  </div>
);
