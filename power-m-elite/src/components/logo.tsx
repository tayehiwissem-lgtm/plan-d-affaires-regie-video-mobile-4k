import { useId } from "react";
import { BODY_PATH, ELITE_PATH, E_PATH, M_PATH, POWER_PATH } from "./logo-paths";

export function Logo({ className, title = "Power M Elite" }: { className?: string; title?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 30 1790 1170" className={className} role="img" aria-label={title}>
      <mask id={id + "k"} maskUnits="userSpaceOnUse" x="0" y="0" width="1800" height="1200"><rect width="1800" height="1200" fill="#fff" /><path d={ELITE_PATH} stroke="#000" strokeWidth="18" /></mask>
      <mask id={id + "q"} maskUnits="userSpaceOnUse" x="0" y="0" width="1800" height="1200"><rect width="1800" height="1200" fill="#fff" /><path d={POWER_PATH + M_PATH} stroke="#000" strokeWidth="22" /></mask>
      <path mask={`url(#${id}q)`} fill="var(--stone)" d={BODY_PATH} />
      <g mask={`url(#${id}k)`}><path fill="var(--stone)" d={POWER_PATH} /><path fill="currentColor" d={M_PATH} /></g>
      <path fill="#e3c81a" fillRule="evenodd" d={ELITE_PATH} />
    </svg>
  );
}
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="70 36 420 430" className={className} aria-hidden>
      <path transform="translate(72 30) scale(.4)" fill="var(--stone)" d={BODY_PATH} />
      <path transform="translate(-196 -186) scale(.55)" fill="#e3c81a" stroke="var(--surface)" strokeWidth="34" paintOrder="stroke" d={E_PATH} />
    </svg>
  );
}
