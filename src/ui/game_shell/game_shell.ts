import type { AudioManager } from '../../core/audio';
import type {
  Difficulty,
  GameDefinition,
  GameModule,
  GameResult
} from '../../core/game_types';
import { getMascotSrc, preloadMascotSprites } from '../../core/mascot';

export interface GameShellOptions {
  game: GameDefinition;
  module: GameModule;
  audio: AudioManager;
  onExitToMenu: () => void;
}

type ShellPhase = 'intro' | 'playing' | 'result';

export function mountGameShell(container: HTMLElement, options: GameShellOptions): () => void {
  const { game, module, audio, onExitToMenu } = options;

  preloadMascotSprites([game.id], ['03_dusunen', '04_heyecanlanan', '05_mutlu', '06_gulen']);

  let phase: ShellPhase = 'intro';
  let difficulty: Difficulty = 'orta';
  let isMounted = false;
  let helpOpen = false;
  let helpTypingTimer: number | null = null;
  let dynamicHelpRules: string[] | null = null;
  const helpToggleListeners = new Set<(open: boolean) => void>();

  const shell = document.createElement('div');
  shell.className = 'game-shell';
  shell.style.setProperty('--game-accent', game.color);
  shell.style.setProperty('--game-accent-dark', game.colorDark);
  shell.style.setProperty('--game-accent-soft', game.colorSoft);

  shell.innerHTML = `
    <header class="shell-header">
      <div class="shell-game-identity">
        <span class="shell-num-badge">${game.id}</span>
        <span class="shell-icon">${game.iconSvg}</span>
        <h1 class="shell-title">${game.title}</h1>
      </div>
      <div class="shell-brand-mini" aria-hidden="true">KORTEKS<sup>6</sup></div>
    </header>

    <main class="shell-stage" data-stage></main>

    <footer class="shell-dock" aria-label="Oyun kontrolleri">
      <div class="shell-dock-pill">
        <button type="button" class="dock-btn dock-btn-home" data-action="home">
          <svg class="ctrl-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>
          <span>Ana Menü</span>
        </button>

        <span class="dock-divider" aria-hidden="true"></span>

        <button type="button" class="dock-btn" data-action="intro" title="Zorluk seçimine dön" aria-label="Zorluk seçimine dön">
          <svg class="ctrl-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2.2" fill="#FFFFFF"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2.2" fill="#FFFFFF"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="11" cy="17" r="2.2" fill="#FFFFFF"/></svg>
          <span>Zorluk</span>
        </button>

        <span class="dock-divider" aria-hidden="true"></span>

        <button type="button" class="dock-btn" data-action="restart">
          <svg class="ctrl-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
          <span>Yeniden Başlat</span>
        </button>

        <span class="dock-divider" aria-hidden="true"></span>

        <button type="button" class="dock-btn" data-action="help">
          <svg class="ctrl-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <span>Yönerge</span>
        </button>

        <span class="dock-divider" aria-hidden="true"></span>

        <button type="button" class="dock-btn" data-action="sound" aria-pressed="${audio.isMuted()}">
          ${renderSoundSvg(audio.isMuted())}
          <span data-sound-label>${audio.isMuted() ? 'Ses Kapalı' : 'Ses'}</span>
        </button>

        <span class="dock-divider" aria-hidden="true"></span>

        <button type="button" class="dock-btn" data-action="fullscreen">
          <svg class="ctrl-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
          <span>Tam Ekran</span>
        </button>
      </div>
    </footer>

    <div class="modal-backdrop" data-help-modal hidden>
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="help-modal-title">
        <h2 id="help-modal-title" class="modal-title">${game.title} — Nasıl Oynanır?</h2>
        <div class="help-mascot-dialog">
          <img class="card-mascot-img help-mascot-img" src="${getMascotSrc(game.id, '03_dusunen')}" alt="" draggable="false" />
          <div class="help-speech-bubble" data-help-bubble aria-live="polite"></div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-primary" data-action="close-help">Anladım</button>
        </div>
      </div>
    </div>
  `;

  const stageEl = shell.querySelector<HTMLElement>('[data-stage]')!;
  const helpModalEl = shell.querySelector<HTMLElement>('[data-help-modal]')!;
  const introDockBtn = shell.querySelector<HTMLButtonElement>('[data-action="intro"]');

  const syncDockPhase = (): void => {
    if (!introDockBtn) return;
    const isIntro = phase === 'intro';
    introDockBtn.classList.toggle('is-current', isIntro);
    if (isIntro) {
      introDockBtn.setAttribute('aria-current', 'page');
    } else {
      introDockBtn.removeAttribute('aria-current');
    }
  };

  const safeUnmountModule = (): void => {
    if (isMounted) {
      module.unmount();
      isMounted = false;
    }
    dynamicHelpRules = null;
    helpToggleListeners.clear();
  };

  const renderIntro = (): void => {
    safeUnmountModule();
    phase = 'intro';
    syncDockPhase();

    const difficultyMarkup = game.supportsDifficulty
      ? `
        <div class="difficulty-picker" role="radiogroup" aria-label="Zorluk seviyesi">
          ${(['kolay', 'orta', 'zor'] as const)
            .map((level) => {
              const label = level === 'kolay' ? 'Kolay' : level === 'orta' ? 'Orta' : 'Zor';
              const active = difficulty === level;
              return `
                <button
                  type="button"
                  class="diff-btn ${active ? 'is-active' : ''}"
                  role="radio"
                  aria-checked="${active}"
                  data-difficulty="${level}"
                >
                  ${label}
                </button>
              `;
            })
            .join('')}
        </div>
      `
      : '';

    stageEl.innerHTML = `
      <div class="intro-card">
        <img
          class="card-mascot-img"
          data-intro-mascot
          src="${getMascotSrc(game.id, '03_dusunen')}"
          alt=""
          draggable="false"
        />
        <h2 class="intro-title">${game.title}</h2>
        <p class="intro-desc">${game.shortDescription}</p>
        <ul class="rules-list rules-list-compact">
          ${game.rules.map((rule) => `<li>${rule}</li>`).join('')}
        </ul>
        ${difficultyMarkup}
        <button type="button" class="btn btn-primary btn-large" data-action="start-game">
          Başla
        </button>
      </div>
    `;

    const startBtn = stageEl.querySelector<HTMLButtonElement>('[data-action="start-game"]');
    const introMascot = stageEl.querySelector<HTMLImageElement>('[data-intro-mascot]');
    startBtn?.addEventListener('pointerenter', () => {
      if (introMascot) introMascot.src = getMascotSrc(game.id, '04_heyecanlanan');
    });
    startBtn?.addEventListener('pointerleave', () => {
      if (introMascot) introMascot.src = getMascotSrc(game.id, '03_dusunen');
    });
  };

  const startPlaying = (): void => {
    safeUnmountModule();
    phase = 'playing';
    syncDockPhase();
    stageEl.innerHTML = '';

    module.mount(stageEl, {
      game,
      difficulty,
      audio,
      finishGame: (result: GameResult) => {
        renderResult(result);
      },
      restartGame: () => {
        audio.play('start');
        startPlaying();
      },
      exitToMenu: () => {
        audio.play('click');
        onExitToMenu();
      },
      setHelpRules: (rules: string[]) => {
        dynamicHelpRules = rules;
      },
      onHelpToggle: (cb: (open: boolean) => void) => {
        helpToggleListeners.add(cb);
        return () => {
          helpToggleListeners.delete(cb);
        };
      }
    });
    isMounted = true;
  };

  const renderResult = (result: GameResult): void => {
    safeUnmountModule();
    phase = 'result';
    syncDockPhase();

    stageEl.innerHTML = `
      <div class="result-card">
        <img
          class="card-mascot-img card-mascot-happy"
          src="${getMascotSrc(game.id, '06_gulen')}"
          alt=""
          draggable="false"
        />
        <h2 class="result-title">${result.title}</h2>
        ${result.scoreLabel ? `<div class="result-score">${result.scoreLabel}</div>` : ''}
        <p class="result-summary">${result.summary}</p>
        <p class="result-feedback">${result.feedback}</p>
        <div class="result-actions">
          <button type="button" class="btn btn-primary" data-action="play-again">Tekrar Oyna</button>
          <button type="button" class="btn btn-secondary" data-action="home">Ana Menüye Dön</button>
        </div>
      </div>
    `;
  };

  const stopHelpTyping = (): void => {
    if (helpTypingTimer !== null) {
      window.clearInterval(helpTypingTimer);
      helpTypingTimer = null;
    }
  };

  const setHelpModal = (open: boolean): void => {
    helpOpen = open;
    helpModalEl.hidden = !open;
    stopHelpTyping();
    helpToggleListeners.forEach((cb) => cb(open));

    if (!open) return;

    const bubbleEl = helpModalEl.querySelector<HTMLElement>('[data-help-bubble]');
    if (!bubbleEl) return;

    const rules = dynamicHelpRules ?? game.rules;
    const fullText = rules.join('\n\n');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      bubbleEl.textContent = fullText;
      return;
    }

    bubbleEl.textContent = '';
    let idx = 0;
    helpTypingTimer = window.setInterval(() => {
      idx += 1;
      bubbleEl.textContent = fullText.slice(0, idx);
      if (idx >= fullText.length) {
        stopHelpTyping();
      }
    }, 20);
  };

  const toggleFullscreen = (): void => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleClick = (event: Event): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target === helpModalEl) {
      setHelpModal(false);
      return;
    }

    const diffBtn = target.closest<HTMLButtonElement>('[data-difficulty]');
    if (diffBtn && phase === 'intro') {
      const nextDiff = diffBtn.dataset.difficulty as Difficulty;
      if (nextDiff === 'kolay' || nextDiff === 'orta' || nextDiff === 'zor') {
        difficulty = nextDiff;
        audio.play('click');
        renderIntro();
      }
      return;
    }

    const actionEl = target.closest<HTMLElement>('[data-action]');
    if (!actionEl) return;

    switch (actionEl.dataset.action) {
      case 'home':
        audio.play('click');
        onExitToMenu();
        break;
      case 'intro':
        audio.play('click');
        if (phase !== 'intro') {
          renderIntro();
        }
        break;
      case 'start-game':
      case 'play-again':
        audio.play('start');
        startPlaying();
        break;
      case 'restart':
        audio.play('start');
        if (phase === 'intro') {
          renderIntro();
        } else {
          startPlaying();
        }
        break;
      case 'help':
        audio.play('click');
        setHelpModal(true);
        break;
      case 'close-help':
        audio.play('click');
        setHelpModal(false);
        break;
      case 'sound':
        audio.toggleMute();
        break;
      case 'fullscreen':
        audio.play('click');
        toggleFullscreen();
        break;
    }
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && helpOpen) {
      setHelpModal(false);
    }
  };

  const unsubscribeAudio = audio.subscribe((muted) => {
    const soundBtn = shell.querySelector<HTMLButtonElement>('[data-action="sound"]');
    if (!soundBtn) return;
    soundBtn.setAttribute('aria-pressed', String(muted));
    soundBtn.innerHTML = `${renderSoundSvg(muted)}<span data-sound-label>${muted ? 'Ses Kapalı' : 'Ses'}</span>`;
  });

  shell.addEventListener('click', handleClick);
  window.addEventListener('keydown', handleKeyDown);

  container.replaceChildren(shell);
  renderIntro();

  return () => {
    stopHelpTyping();
    safeUnmountModule();
    unsubscribeAudio();
    shell.removeEventListener('click', handleClick);
    window.removeEventListener('keydown', handleKeyDown);
    shell.remove();
  };
}

function renderSoundSvg(muted: boolean): string {
  if (muted) {
    return '<svg class="ctrl-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  }
  return '<svg class="ctrl-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
}
