import {
  resumePreviewEvaluation,
  setupLiveVideoPreviews,
  startHoverPreview,
  stopAllPreviews,
  stopHoverPreview,
} from './live-video-preview';

const LANDSCAPE_DIALOG_WIDTH = 'w-[min(92vw,56rem)]';
const PORTRAIT_DIALOG_WIDTH = 'w-[min(92vw,24rem)]';
const LANDSCAPE_FRAME_CLASSES = ['aspect-video', 'max-h-[78vh]'];
const PORTRAIT_FRAME_CLASSES = ['aspect-[9/16]', 'max-h-[78vh]'];

function applyOrientationLayout(
  dialog: HTMLDialogElement,
  frame: HTMLElement,
  orientation: string
): void {
  const isPortrait = orientation === 'portrait';

  dialog.classList.remove(LANDSCAPE_DIALOG_WIDTH, PORTRAIT_DIALOG_WIDTH);
  dialog.classList.add(isPortrait ? PORTRAIT_DIALOG_WIDTH : LANDSCAPE_DIALOG_WIDTH);

  frame.classList.remove(...LANDSCAPE_FRAME_CLASSES, ...PORTRAIT_FRAME_CLASSES);
  frame.classList.add(...(isPortrait ? PORTRAIT_FRAME_CLASSES : LANDSCAPE_FRAME_CLASSES));
}

function pauseMainAudioPlayer(): void {
  const audioEl = document.getElementById('audio-element') as HTMLAudioElement | null;
  if (audioEl && !audioEl.paused) {
    audioEl.pause();
  }
}

function setupLightDismissFallback(dialog: HTMLDialogElement): void {
  if ('closedBy' in HTMLDialogElement.prototype) return;

  const isOutsideDialog = (e: PointerEvent): boolean => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutsideDialog(e);
  });
  dialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutsideDialog(e)) {
      dialog.close();
    }
    pressedOutside = false;
  });
}

function initLiveVideos(): void {
  const grid = document.getElementById('live-videos-grid');
  const dialog = document.getElementById('live-video-dialog') as HTMLDialogElement | null;
  const frame = document.getElementById('live-video-dialog-frame');
  const titleEl = document.getElementById('live-video-dialog-title');
  const locationEl = document.getElementById('live-video-dialog-location');
  const player = document.getElementById('live-video-dialog-player') as HTMLVideoElement | null;

  if (!grid || !dialog || !frame || !player) return;

  setupLiveVideoPreviews(grid);
  setupLightDismissFallback(dialog);

  const openVideoDialog = (trigger: HTMLElement): void => {
    const videoSrc = trigger.dataset.videoSrc;
    const title = trigger.dataset.videoTitle || 'Live performance';
    const location = trigger.dataset.videoLocation || '';
    const orientation = trigger.dataset.orientation || 'landscape';
    if (!videoSrc) return;

    stopAllPreviews();
    pauseMainAudioPlayer();
    applyOrientationLayout(dialog, frame, orientation);

    if (titleEl) titleEl.textContent = title;
    if (locationEl) locationEl.textContent = location;

    player.src = videoSrc;
    player.setAttribute('aria-label', `${title} (${location})`);
    player.muted = false;
    player.currentTime = 0;

    if (!dialog.open) {
      dialog.showModal();
    }
    player.play().catch((err) => {
      console.warn('Video playback interrupted or awaiting gesture:', err);
    });
  };

  const cards = grid.querySelectorAll<HTMLElement>('[data-live-video-card]');
  cards.forEach((card) => {
    card.addEventListener('mouseenter', () => startHoverPreview(card));
    card.addEventListener('mouseleave', () => stopHoverPreview(card));

    const trigger = card.querySelector<HTMLElement>('[data-live-video-trigger]');
    trigger?.addEventListener('click', () => openVideoDialog(trigger));
  });

  dialog.addEventListener('close', () => {
    player.pause();
    player.currentTime = 0;
    player.removeAttribute('src');
    player.load();
    dialog.returnValue = '';
    resumePreviewEvaluation();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLiveVideos);
} else {
  initLiveVideos();
}
