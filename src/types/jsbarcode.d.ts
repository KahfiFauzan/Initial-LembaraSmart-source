declare module "jsbarcode" {
  type Barcode128Options = {
    format?: "CODE128";
    displayValue?: boolean;
    background?: string;
    lineColor?: string;
    width?: number;
    height?: number;
    margin?: number;
    fontSize?: number;
  };

  export default function JsBarcode(
    target: SVGSVGElement,
    text: string,
    options?: Barcode128Options
  ): SVGSVGElement;
}
