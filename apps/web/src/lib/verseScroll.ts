/** Keep the start of a linked verse visible while the chapter lays out. The first
 * user interaction hands scrolling back to the reader, even on a slow download. */
export function keepVerseInView(tools: HTMLElement, verse: number) {
  const reader = tools.closest('.reader')!;
  const viewport = window.visualViewport;
  const controller = new AbortController();
  const { signal } = controller;
  let frame = 0;

  function align() {
    frame = 0;
    const row = document.getElementById(`v${verse}`);
    if (!row || !reader.contains(row)) return;
    // A stacked comparison can be taller than the screen. Aim at the number,
    // reserving room for the sticky tools even when they are sliding away.
    const marker = row.querySelector('.vnum, .chapter-num') ?? row;
    const belowTools = parseFloat(getComputedStyle(tools).top) + tools.offsetHeight + 16;
    const upperThird = (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight) / 3;
    const delta = marker.getBoundingClientRect().top - Math.max(belowTools, upperThird);
    if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' });
  }
  function schedule() {
    if (!signal.aborted && !frame) frame = requestAnimationFrame(align);
  }
  const layout = new ResizeObserver(schedule);
  function stop() {
    controller.abort();
    layout.disconnect();
    cancelAnimationFrame(frame);
  }

  // Hints, fonts and parallel text can change the height above the verse.
  // The phone keyboard can also close after the search page unmounts.
  layout.observe(reader);
  layout.observe(tools);
  window.addEventListener('resize', schedule, { signal });
  viewport?.addEventListener('resize', schedule, { signal });
  for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
    window.addEventListener(event, stop, { signal, passive: true, capture: true });
  }
  align();
  schedule();
  void document.fonts.ready.then(schedule);
  return stop;
}
