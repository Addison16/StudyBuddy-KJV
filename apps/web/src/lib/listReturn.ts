import { useEffect, useRef, type MouseEvent } from 'react';

// Keep the offset with this history entry, including lists populated asynchronously.
export function useListReturn() {
  const offset = useRef<number>(window.history.state?.listOffset ?? 0);
  useEffect(() => {
    const y = offset.current;
    if (!y) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        window.scrollTo(0, y);
        if (Math.abs(scrollY - y) < 2) observer.disconnect();
      });
    });
    observer.observe(document.body);
    const stop = () => { observer.disconnect(); cancelAnimationFrame(frame); };
    const timer = window.setTimeout(stop, 2500);
    window.addEventListener('pointerdown', stop);
    window.addEventListener('wheel', stop);
    return () => {
      stop();
      clearTimeout(timer);
      window.removeEventListener('pointerdown', stop);
      window.removeEventListener('wheel', stop);
    };
  }, []);
  return (event: MouseEvent) => {
    if ((event.target as Element).closest('a')) {
      history.replaceState({ ...history.state, listOffset: window.scrollY }, '');
    }
  };
}
