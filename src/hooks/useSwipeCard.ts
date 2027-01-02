import { useCallback, useEffect, useRef } from "react";
import type { SwipeDirection } from "@/lib/types";

// A deliberate horizontal gesture, not a vertical scroll or tiny fast movement.
const DISTANCE_RATIO = 0.28;
const MIN_FLICK_DISTANCE = 56;
const FLY_OUT_MS = 180;
const SPRING_BACK_MS = 200;
const TAP_SLOP_PX = 8;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value,min),max);

interface Options {
  enabled: boolean;
  onSwiped: (direction: SwipeDirection) => void;
  onTap: () => void;
  beforeSwipe?: (direction: SwipeDirection) => boolean;
}

export function useSwipeCard({ enabled, onSwiped, onTap, beforeSwipe }: Options) {
  const ref = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | null>(null);
  const drag = useRef({ active:false, pointerId:-1, startX:0, startY:0, startTime:0, dx:0, dy:0, settled:false });
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

  const paint = useCallback((dx: number, dy: number, ms: number, opacity = 1) => {
    const el=ref.current;
    if(!el) return;
    const width=el.offsetWidth || 320;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;
    el.style.transition=motion ? `transform ${motion}ms ease-out, opacity ${motion}ms ease-out` : "none";
    el.style.transform=`translate3d(${dx}px,${dy}px,0) rotate(${clamp(dx/width,-1,1)*5}deg)`;
    el.style.opacity=String(opacity);
    el.style.setProperty("--apply-op",String(clamp(dx/(width*DISTANCE_RATIO),0,1)));
    el.style.setProperty("--skip-op",String(clamp(-dx/(width*DISTANCE_RATIO),0,1)));
  }, []);

  const cancel = useCallback((event?: React.PointerEvent<HTMLDivElement>) => {
    const current=drag.current;
    if(current.settled || (event && current.pointerId!==event.pointerId)) return;
    current.active=false;
    current.dx=0; current.dy=0;
    const el=ref.current;
    if(el?.hasPointerCapture(current.pointerId)) el.releasePointerCapture(current.pointerId);
    paint(0,0,SPRING_BACK_MS);
  }, [paint]);

  const flyOut = useCallback((direction: SwipeDirection) => {
    const current=drag.current;
    const el=ref.current;
    if(!el || !enabled || current.settled) return;
    // Latch synchronously, including while confirmation is open.
    current.settled=true;
    current.active=false;
    if(el.hasPointerCapture(current.pointerId)) el.releasePointerCapture(current.pointerId);
    if(beforeSwipe && !beforeSwipe(direction)) {
      current.settled=false;
      cancel();
      return;
    }
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    paint((direction==="right"?1:-1)*Math.min(el.offsetWidth*0.45,180),0,FLY_OUT_MS,0);
    timer.current=window.setTimeout(()=>{timer.current=null;onSwiped(direction);},reduced?0:FLY_OUT_MS);
  }, [beforeSwipe, cancel, enabled, onSwiped, paint]);

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const current=drag.current;
    if(!enabled || current.settled || current.active || event.button!==0 || !event.isPrimary) return;
    if(event.target instanceof Element && event.target.closest("button,a,input,textarea,select")) return;
    const el=ref.current;
    if(!el) return;
    el.setPointerCapture(event.pointerId);
    Object.assign(current,{active:true,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,startTime:event.timeStamp,dx:0,dy:0});
  }, [enabled]);

  const onPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const current=drag.current;
    if(!current.active || current.settled || current.pointerId!==event.pointerId) return;
    current.dx=event.clientX-current.startX;
    current.dy=event.clientY-current.startY;
    if(Math.abs(current.dy)>TAP_SLOP_PX && Math.abs(current.dy)>Math.abs(current.dx)*1.2) {
      cancel(event); return;
    }
    paint(current.dx,clamp(current.dy,-20,20),0);
  }, [cancel,paint]);

  const onPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const current=drag.current;
    if(!current.active || current.settled || current.pointerId!==event.pointerId) return;
    current.active=false;
    const el=ref.current;
    if(el?.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
    // Use the actual release coordinates even when pointermove was coalesced.
    const dx=event.clientX-current.startX,dy=event.clientY-current.startY;
    if(Math.abs(dx)<TAP_SLOP_PX && Math.abs(dy)<TAP_SLOP_PX) {
      paint(0,0,0);onTap();return;
    }
    const distance=Math.abs(dx), elapsed=Math.max(1,event.timeStamp-current.startTime);
    const deliberate=distance>Math.abs(dy)*1.2 && (distance>=(el?.offsetWidth||320)*DISTANCE_RATIO || (distance>=MIN_FLICK_DISTANCE && distance/elapsed>0.7));
    if(deliberate) flyOut(dx>0?"right":"left"); else cancel();
  }, [cancel,flyOut,onTap,paint]);

  return {ref,handlers:{onPointerDown,onPointerMove,onPointerUp,onPointerCancel:cancel,onLostPointerCapture:(event:React.PointerEvent<HTMLDivElement>)=>{if(drag.current.active)cancel(event);}},flyOut};
}
