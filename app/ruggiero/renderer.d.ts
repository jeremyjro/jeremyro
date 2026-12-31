export type RuggieroOptions = {
  fontFamily?: string;
};

export type RuggieroHandle = {
  crop: () => number[];
  seek: (t: number) => void;
  setTug: (x: number, y: number, dx: number, dy: number) => void;
  destroy: () => void;
};

export function mountRuggiero(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  root: HTMLElement,
  options?: RuggieroOptions,
): RuggieroHandle;
