import React from "react";

export default function PersonPhoto({ src, name, size = "w-9 h-9", textClass = "text-sm" }) {
  const initial = String(name || "?").trim().charAt(0).toUpperCase() || "?";
  if (src) {
    return <img src={src} alt="" className={`${size} rounded-full object-cover shrink-0 bg-crm-bg-hover`} />;
  }
  return (
    <div className={`${size} rounded-full bg-gradient-to-br from-crm-primary to-purple-500 flex items-center justify-center text-white font-bold ${textClass} shrink-0`}>
      {initial}
    </div>
  );
}
