const marker = '__daasCanvasMeasure';

function installCanvasMeasure(): void {
  if (typeof HTMLCanvasElement === 'undefined') {
    return;
  }
  const proto = HTMLCanvasElement.prototype as HTMLCanvasElement & { [marker]?: boolean };
  if (proto[marker]) {
    return;
  }
  proto[marker] = true;
  proto.getContext = function getContext(type: string) {
    if (type !== '2d') {
      return null;
    }
    return {
      font: '14px sans-serif',
      measureText(text: string) {
        return { width: Math.max(1, text.length) * 8 };
      },
    } as CanvasRenderingContext2D;
  } as typeof HTMLCanvasElement.prototype.getContext;
}

installCanvasMeasure();
