type ArrowIconProps = { direction?: "right" | "up-right" | "left"; size?: number };
export default function ArrowIcon({ direction = "up-right", size = 18 }: ArrowIconProps) {
  const path = direction === "right" ? "M4 12h16m-7-7 7 7-7 7" : direction === "left" ? "M20 12H4m7-7-7 7 7 7" : "M5 19 19 5M8 5h11v11";
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}
