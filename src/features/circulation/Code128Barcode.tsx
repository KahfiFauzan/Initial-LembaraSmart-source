import { useLayoutEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

/** Linear Code128 on the same ID as the printed QR, for ordinary 1D laser scanners. */
export default function Code128Barcode({ value }: { value: string }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    JsBarcode(svg, value, {
      format: "CODE128",
      margin: 0,
      width: 1.6,
      height: 31,
      displayValue: false,
      background: "#FFFFFF",
      lineColor: "#112D46",
    });
  }, [value]);

  return <svg ref={svgRef} className="ls-code128" role="img"
    aria-label={`Barcode Code 128 ${value}`} />;
}
