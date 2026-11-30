/**
 * Single-active live video preview controller.
 * Plays silent 6-second loop on desktop hover or when centered in mobile viewport.
 */

let activeCard: HTMLElement | null = null;
let isHovering = false;
let rafId: number | null = null;
const visibleCardsSet = new Set<HTMLElement>();
const pauseTimers = new WeakMap<HTMLVideoElement, number>();
const playingHandlers = new WeakMap<HTMLVideoElement, () => void>();

const reducedMotionQuery =
  typeof window !== 'undefined'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

function prefersReducedMotion(): boolean {
  return Boolean(reducedMotionQuery?.matches);
}

function clearCardTimers(video: HTMLVideoElement): void {
  const timerId = pauseTimers.get(video);
  if (timerId !== undefined) {
    window.clearTimeout(timerId);
    pauseTimers.delete(video);
  }
  const handler = playingHandlers.get(video);
  if (handler) {
    video.removeEventListener('playing', handler);
    playingHandlers.delete(video);
  }
}

function startCardPreview(card: HTMLElement): void {
  if (prefersReducedMotion()) return;
  const video = card.querySelector('video');
  const posterImg = card.querySelector<HTMLElement>('.live-video-poster');
  if (!video) return;

  clearCardTimers(video);

  video.muted = true;
  video.defaultMuted = true;
  video.playbackRate = 1.0;

  // Reveal video only once actual frames render to prevent a black flash.
  const onPlaying = () => {
    if (posterImg) {
      posterImg.style.opacity = '0';
    }
    playingHandlers.delete(video);
  };

  playingHandlers.set(video, onPlaying);
  video.addEventListener('playing', onPlaying, { once: true });

  const playPromise = video.play();
  if (playPromise !== undefined) {
    playPromise.catch(() => {
      if (posterImg) posterImg.style.opacity = '1';
    });
  }
}

function stopCardPreview(card: HTMLElement): void {
  const video = card.querySelector('video');
  const posterImg = card.querySelector<HTMLElement>('.live-video-poster');
  if (!video) return;

  clearCardTimers(video);

  if (posterImg) {
    posterImg.style.opacity = '1';
  }

  const timerId = window.setTimeout(() => {
    video.pause();
    pauseTimers.delete(video);
  }, 400);
  pauseTimers.set(video, timerId);
}

function evaluateBestVisibleCard(): void {
  rafId = null;
  if (isHovering || prefersReducedMotion() || document.hidden) return;

  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const viewportCenter = viewportHeight / 2;

  let bestCard: HTMLElement | null = null;
  let minDistance = Infinity;

  visibleCardsSet.forEach((card) => {
    const rect = card.getBoundingClientRect();
    if (rect.height <= 0) return;

    const visibleTop = Math.max(0, rect.top);
    const visibleBottom = Math.min(viewportHeight, rect.bottom);
    const visibleHeight = Math.max(0, visibleBottom - visibleTop);
    const visibleRatio = visibleHeight / rect.height;

    if (visibleRatio >= 0.2) {
      const cardCenter = rect.top + rect.height / 2;
      const distance = Math.abs(cardCenter - viewportCenter);
      if (distance < minDistance) {
        minDistance = distance;
        bestCard = card;
      }
    }
  });

  if (bestCard !== activeCard) {
    if (activeCard) stopCardPreview(activeCard);
    if (bestCard) startCardPreview(bestCard);
    activeCard = bestCard;
  }
}

function scheduleEvaluation(): void {
  if (isHovering || prefersReducedMotion()) return;
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  rafId = window.requestAnimationFrame(evaluateBestVisibleCard);
}

export function setupLiveVideoPreviews(container: HTMLElement): void {
  const cards = Array.from(
    container.querySelectorAll<HTMLElement>('[data-live-video-card]')
  ).filter((card) => Boolean(card.querySelector('video')));

  if (cards.length === 0) return;

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const target = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            visibleCardsSet.add(target);
          } else {
            visibleCardsSet.delete(target);
          }
        });
        scheduleEvaluation();
      },
      { threshold: [0.15, 0.4, 0.7] }
    );

    cards.forEach((card) => observer.observe(card));
  }

  window.addEventListener('scroll', scheduleEvaluation, { passive: true });
  window.addEventListener('resize', scheduleEvaluation, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && activeCard) {
      stopCardPreview(activeCard);
      activeCard = null;
    } else if (!document.hidden) {
      scheduleEvaluation();
    }
  });

  reducedMotionQuery?.addEventListener('change', (event) => {
    if (event.matches) {
      stopAllPreviews();
    } else {
      scheduleEvaluation();
    }
  });

  scheduleEvaluation();
}

export function startHoverPreview(card: HTMLElement): void {
  if (prefersReducedMotion()) return;
  isHovering = true;
  if (activeCard && activeCard !== card) {
    stopCardPreview(activeCard);
  }
  activeCard = card;
  startCardPreview(card);
}

export function stopHoverPreview(card: HTMLElement): void {
  isHovering = false;
  if (activeCard === card) {
    stopCardPreview(card);
    activeCard = null;
  }
  scheduleEvaluation();
}

export function stopAllPreviews(): void {
  if (activeCard) {
    stopCardPreview(activeCard);
    activeCard = null;
  }
  isHovering = false;
}

export function resumePreviewEvaluation(): void {
  scheduleEvaluation();
}
