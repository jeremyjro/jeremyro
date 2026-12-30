export type RuggieroOptions = {
  fontFamily?: string;
};

export type RuggieroHandle = {
  crop: () => number[];
  seek: (t: number) => void;
  setPull: (x: number, y: number, v: number) => void;
  destroy: () => void;
};

export function mountRuggiero(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  root: HTMLElement,
  options?: RuggieroOptions,
): RuggieroHandle;
