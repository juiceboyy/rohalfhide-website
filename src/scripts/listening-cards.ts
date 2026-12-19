function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const min = Math.floor(seconds / 60);
  const sec = Math.floor(seconds % 60);
  return `${min}:${sec < 10 ? '0' : ''}${sec}`;
}

interface CardControls {
  audio: HTMLAudioElement;
  setPlayingState: (isPlaying: boolean) => void;
}

function initListeningCards() {
  const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-listening-card]'));
  if (cards.length === 0) return;

  const registry: CardControls[] = [];

  function pauseOthers(activeAudio: HTMLAudioElement) {
    registry.forEach((entry) => {
      if (entry.audio !== activeAudio && !entry.audio.paused) {
        entry.audio.pause();
        entry.setPlayingState(false);
      }
    });
  }

  cards.forEach((card) => {
    const audio = card.querySelector<HTMLAudioElement>('[data-audio-el]');
    const playBtn = card.querySelector<HTMLButtonElement>('[data-play-btn]');
    const playIcon = card.querySelector<SVGElement>('[data-play-icon]');
    const pauseIcon = card.querySelector<SVGElement>('[data-pause-icon]');
    const progressContainer = card.querySelector<HTMLElement>('[data-progress-container]');
    const progressBar = card.querySelector<HTMLElement>('[data-progress-bar]');
    const currentTimeEl = card.querySelector<HTMLElement>('[data-current-time]');
    const totalDurationEl = card.querySelector<HTMLElement>('[data-total-duration]');
    const placeholderNote = card.querySelector<HTMLElement>('[data-audio-placeholder-note]');

    if (!audio || !playBtn) return;

    let isDragging = false;
    let isMissing = false;

    const showPlaceholderNote = () => {
      isMissing = true;
      placeholderNote?.classList.remove('hidden');
      setPlayingState(false);
    };

    const hidePlaceholderNote = () => {
      isMissing = false;
      placeholderNote?.classList.add('hidden');
    };

    const setPlayingState = (isPlaying: boolean) => {
      if (isPlaying) {
        playIcon?.classList.add('hidden');
        pauseIcon?.classList.remove('hidden');
        playBtn.setAttribute('aria-label', 'Pauzeer track');
        playBtn.setAttribute('aria-pressed', 'true');
      } else {
        playIcon?.classList.remove('hidden');
        pauseIcon?.classList.add('hidden');
        playBtn.setAttribute('aria-label', 'Speel track af');
        playBtn.setAttribute('aria-pressed', 'false');
      }
    };

    registry.push({ audio, setPlayingState });

    const seekToClientX = (clientX: number) => {
      if (!progressContainer || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
      const rect = progressContainer.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      audio.currentTime = ratio * audio.duration;
      const pct = ratio * 100;
      if (progressBar) progressBar.style.width = `${pct}%`;
      progressContainer.setAttribute('aria-valuenow', String(Math.round(pct)));
      if (currentTimeEl) currentTimeEl.textContent = formatTime(audio.currentTime);
    };

    const sources = Array.from(audio.querySelectorAll<HTMLSourceElement>('source'));
    const lastSource = sources[sources.length - 1];
    if (lastSource) {
      lastSource.addEventListener('error', () => {
        showPlaceholderNote();
      });
    }

    audio.addEventListener('error', () => {
      showPlaceholderNote();
    });

    audio.addEventListener('loadedmetadata', () => {
      hidePlaceholderNote();
      if (totalDurationEl && Number.isFinite(audio.duration) && audio.duration > 0) {
        totalDurationEl.textContent = formatTime(audio.duration);
      }
    });

    audio.addEventListener('timeupdate', () => {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
      const pct = (audio.currentTime / audio.duration) * 100;
      if (!isDragging && progressBar) {
        progressBar.style.width = `${pct}%`;
      }
      progressContainer?.setAttribute('aria-valuenow', String(Math.round(pct)));
      if (currentTimeEl) currentTimeEl.textContent = formatTime(audio.currentTime);
    });

    audio.addEventListener('play', () => {
      pauseOthers(audio);
      setPlayingState(true);
    });

    audio.addEventListener('pause', () => {
      setPlayingState(false);
    });

    audio.addEventListener('ended', () => {
      setPlayingState(false);
      if (progressBar) progressBar.style.width = '0%';
      progressContainer?.setAttribute('aria-valuenow', '0');
      if (currentTimeEl) currentTimeEl.textContent = '0:00';
      audio.currentTime = 0;
    });

    playBtn.addEventListener('click', () => {
      if (isMissing || audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
        showPlaceholderNote();
        return;
      }

      if (audio.paused) {
        pauseOthers(audio);
        audio
          .play()
          .then(() => {
            hidePlaceholderNote();
            setPlayingState(true);
          })
          .catch(() => {
            showPlaceholderNote();
          });
      } else {
        audio.pause();
        setPlayingState(false);
      }
    });

    if (progressContainer) {
      progressContainer.addEventListener('pointerdown', (e) => {
        if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
        isDragging = true;
        progressContainer.setPointerCapture(e.pointerId);
        seekToClientX(e.clientX);
      });

      progressContainer.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        seekToClientX(e.clientX);
      });

      const endDrag = (e: PointerEvent) => {
        if (!isDragging) return;
        isDragging = false;
        if (progressContainer.hasPointerCapture(e.pointerId)) {
          progressContainer.releasePointerCapture(e.pointerId);
        }
      };

      progressContainer.addEventListener('pointerup', endDrag);
      progressContainer.addEventListener('pointercancel', endDrag);

      progressContainer.addEventListener('keydown', (e) => {
        if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          audio.currentTime = Math.max(0, audio.currentTime - 5);
        }
      });
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initListeningCards);
} else {
  initListeningCards();
}
