// Detect a bright projected slide within a photograph. Fit each edge from
// many samples so a chart, a lamp or a single dark character can't define it.
type Point = [number, number];
type Line = { a: number; b: number };
const val = (l: Line, x: number) => l.a * x + l.b;

function edge(points: Point[], tolerance: number): Line | undefined {
  if (points.length < 16) return;
  let match: Point[] = [];
  for (let i = 0; i < points.length; i += 3) {
    const [x, y] = points[i];
    for (let j = i + 10; j < points.length; j += 3) {
      const [u, v] = points[j];
      const a = (v - y) / (u - x);
      if (Math.abs(a) > 0.42) continue;
      const close = points.filter(([p,q]) => Math.abs(a * (p-x) + y-q) < tolerance);
      if (close.length > match.length) match = close;
    }
  }
  if (match.length < points.length * .65) return;
  let x = 0, y = 0, xy = 0, xx = 0;
  for (const [u,v] of match) {
    x += u;
    y += v;
    xy += u*v;
    xx += u*u;
  }
  const n = match.length;
  const a = (n*xy - x*y) / (n*xx - x*x);
  return { a, b: (y - a*x)/n };
}

export function projectedSlide(data: Uint8ClampedArray, w: number, h: number) {
  if (w < 420 || h < 420) return;
  const samples: number[] = [];
  for (let i = 0; i < data.length; i += 4*397) samples.push((data[i]+2*data[i+1]+data[i+2])/4);
  samples.sort((a,b) => a-b);
  const threshold = Math.max(152, Math.min(215, samples[Math.floor(samples.length*.84)] - 23));
  for (const level of new Set([threshold, 173, 152, 198])) {
    const slide = fitSlide(data,w,h,level);
    if (slide) return slide;
  }
}

function fitSlide(data: Uint8ClampedArray, w: number, h: number, threshold: number) {
  const bright = (x: number,y: number) => {
    const i = 4 * (y*w+x);
    return (data[i]+2*data[i+1]+data[i+2]) > 4*threshold;
  };
  // Strong, contiguous bright region surrounded by a darker background.
  const bounds = (vertical: boolean, start: number, end: number) => {
    const low: Point[] = [], high: Point[] = [];
    const length = vertical ? h : w;
    for (let i=0; i<64; i++) {
      const u = Math.round(start + (end-start)*i/64);
      let first = -1, last = -1, a = 0, b = 0;
      for (let v=0; v<length; v+=2) {
        if (!(vertical ? bright(u,v) : bright(v,u))) continue;
        if (first < 0 || v-last > length*.018) first = v;
        last = v;
        if (v-first > b-a) { a = first; b = v; }
      }
      if (b-a > length*.22) { low.push([u,a]); high.push([u,b]); }
    }
    return [edge(low, length*.009),edge(high, length*.009)];
  };
  const [top,bottom] = bounds(true,w*.14,w*.86);
  if (!top || !bottom) return;
  const t = val(top,w/2), b = val(bottom,w/2);
  if (b-t < h*.24 || b-t > h*.9 || t < h*.025 || b > h*.96) return;
  const [left,right] = bounds(false,t+.17*(b-t),b-.17*(b-t));
  if (!left || !right || val(right,(t+b)/2)-val(left,(t+b)/2) < .52*w) return;
  const corner = (x: Line, y: Line): Point => {
    const u = (x.a*y.b+x.b)/(1-x.a*y.a);
    return [u,val(y,u)];
  };
  const points = [corner(left,top),corner(right,top),corner(right,bottom),corner(left,bottom)];
  if (points.some(([x,y]) => x<-.04*w || y<0 || x>1.04*w || y>=h)) return;
  const [tl,tr,br,bl] = points;
  const width = (tr[0]+br[0]-tl[0]-bl[0])/2;
  const height = (br[1]+bl[1]-tl[1]-tr[1])/2;
  if (width/height < 1.07 || width/height > 2.5) return;
  return { tl, tr, br, bl, width, height };
}

// Inverse projective mapping keeps straight lines straight, including fraction
// bars, and samples the original pixels only once. Keep the original for review.
export function straightenSlide(ctx: CanvasRenderingContext2D, limit: number) {
  const {width:w,height:h} = ctx.canvas;
  const input = ctx.getImageData(0,0,w,h).data;
  const slide = projectedSlide(input,w,h);
  if (!slide) return false;
  const {tl,tr,br,bl,width,height} = slide;
  const x1=tr[0]-br[0], x2=bl[0]-br[0], x3=tl[0]-tr[0]+br[0]-bl[0];
  const y1=tr[1]-br[1], y2=bl[1]-br[1], y3=tl[1]-tr[1]+br[1]-bl[1];
  const det=x1*y2-x2*y1;
  if (Math.abs(det) < .4*width*height) return false;
  const g=(x3*y2-x2*y3)/det, k=(x1*y3-x3*y1)/det;
  const size = Math.min(limit,Math.round(width*1.65)), rows = Math.round(size*height/width);
  const pad = 16;
  const target=ctx.createImageData(size+pad*2,rows+pad*2);
  const out=target.data;
  out.fill(255);
  for (let y=0; y<rows; y++) {
    const v = y/rows;
    for (let x=0; x<size; x++) {
      const u = x/size;
      const d = 1 + g*u + k*v;
      const a = (1-u-v)/d, b=(1+g)*u/d, c=(1+k)*v/d;
      const sx = a*tl[0]+b*tr[0]+c*bl[0], sy = a*tl[1]+b*tr[1]+c*bl[1];
      if (sx<0 || sx>=w-1 || sy<0 || sy>=h-1) continue;
      const i=((sy|0)*w+(sx|0))*4, j=((y+pad)*target.width+x+pad)*4;
      const fx=sx%1, fy=sy%1;
      for (let z=0; z<3; z++) {
        const p=i+z, q=p+4*w;
        out[j+z]=((1-fx)*input[p]+fx*input[p+4])*(1-fy)+((1-fx)*input[q]+fx*input[q+4])*fy;
      }
    }
  }
  ctx.canvas.width=target.width;
  ctx.canvas.height=target.height;
  ctx.putImageData(target,0,0);
  return true;
}
