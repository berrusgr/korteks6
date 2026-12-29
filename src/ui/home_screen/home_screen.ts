import { getOyunById, OYUNLAR } from '../../config/oyunlar';
import type { AudioManager } from '../../core/audio';
import type { GameId } from '../../core/game_types';
import { getMascotSrc, preloadMascotSprites, type MascotEmotion } from '../../core/mascot';
import { renderBrainSvg } from './brain_svg';
import { renderChameleonSvg } from './chameleon_svg';

export interface HomeScreenOptions {
  audio: AudioManager;
  onSelectGame: (gameId: GameId) => void;
}

const ALL_GAME_IDS: readonly GameId[] = [1, 2, 3, 4, 5, 6];

export function mountHomeScreen(container: HTMLElement, options: HomeScreenOptions): () => void {
  const { audio, onSelectGame } = options;

  let activeGameId: GameId = 1;
  let currentEmotion: MascotEmotion = '01_bekleyen';
  let activeLayer: 'a' | 'b' = 'a';
  let pokeToggle = false;
  let isLaunching = false;
  let boredTimerId: number | null = null;
  let faintTimerId: number | null = null;
  let launchTimerId: number | null = null;
  let exitFadeTimerId: number | null = null;

  // Sik kullanilan duygu gorsellerini arka planda onceden yukle (aninda gecis)
  preloadMascotSprites(ALL_GAME_IDS, [
    '01_bekleyen',
    '02_sikilan',
    '04_heyecanlanan',
    '05_mutlu',
    '06_gulen',
    '07_sasirmis',
    '08_bayilmis'
  ]);

  const wrapper = document.createElement('div');
  wrapper.className = 'home-screen';

  const listItemsMarkup = OYUNLAR.map((game) => {
    const numStr = String(game.id).padStart(2, '0');
    const isActive = game.id === activeGameId;
    return `
      <li class="game-menu-item ${isActive ? 'is-active' : ''}" data-menu-item="${game.id}">
        <button
          type="button"
          class="game-menu-btn"
          data-game-id="${game.id}"
          style="--item-color: ${game.color}; --item-soft: ${game.colorSoft}; --item-dark: ${game.colorDark};"
          aria-current="${isActive ? 'true' : 'false'}"
        >
          <span class="game-menu-icon">${game.iconSvg}</span>
          <span class="game-menu-num">${numStr}</span>
          <span class="game-menu-title">${game.title}</span>
          <span class="game-menu-play" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5z"/></svg>
          </span>
        </button>
      </li>
    `;
  }).join('');

  wrapper.innerHTML = `
    <div class="home-canvas">
      <div class="home-top-tools">
        <button
          type="button"
          class="tool-icon-btn"
          data-action="toggle-sound"
          aria-pressed="${audio.isMuted()}"
          aria-label="${audio.isMuted() ? 'Sesi aç' : 'Sesi kapat'}"
        >
          ${renderSoundIcon(audio.isMuted())}
        </button>
      </div>

      <div class="home-grid">
        <!-- Sol Sutun: Logo + 6 Katmanli Beyin + Renk & Duygu Degistiren Bukalemun -->
        <section class="home-visual-col" aria-label="KORTEKS6 etkileşimli beyin ve maskot">
          <header class="brand-header">
            <div class="brand-title-wrap">
              <svg class="brand-burst" viewBox="0 0 32 36" fill="none" aria-hidden="true">
                <line x1="26" y1="6" x2="14" y2="2" stroke="#0F172A" stroke-width="4" stroke-linecap="round"/>
                <line x1="22" y1="18" x2="6" y2="12" stroke="#0F172A" stroke-width="4" stroke-linecap="round"/>
                <line x1="20" y1="30" x2="4" y2="30" stroke="#0F172A" stroke-width="4" stroke-linecap="round"/>
              </svg>
              <h1 class="brand-logo" aria-label="KORTEKS 6">
                <span class="brand-word">KORTEKS</span><sup class="brand-sup">6</sup>
              </h1>
            </div>
            <svg class="brand-underline" viewBox="0 0 280 14" fill="none" aria-hidden="true">
              <path d="M6 10 Q140 2 274 7" stroke="#0F172A" stroke-width="4" stroke-linecap="round"/>
            </svg>
            <p class="home-subtitle">Zihnin altı katmanını keşfet.</p>
          </header>

          <div class="illustration-stage">
            <div class="brain-wrap">
              ${renderBrainSvg(OYUNLAR, activeGameId)}
            </div>
            <div class="mascot-wrap" data-mascot>
              ${renderChameleonSvg(activeGameId)}
            </div>
          </div>
        </section>

        <!-- Sag Sutun: 6 Oyun Listesi + OYNA Butonu -->
        <aside class="home-menu-col" aria-label="Oyun seçimi">
          <nav class="game-menu-nav">
            <ul class="game-menu-list">
              ${listItemsMarkup}
            </ul>
          </nav>

          <button type="button" class="play-cta-btn" data-action="play-selected">
            <svg class="play-cta-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 4.5v15l13-7.5-13-7.5z"/>
            </svg>
            <span>OYNA</span>
          </button>
        </aside>
      </div>
    </div>

    <!-- Tiklaninca mutlu bukalemun tam ekran gecis sahnesi -->
    <div class="mascot-transition-overlay" data-transition-overlay hidden aria-hidden="true">
      <div class="transition-circle"></div>
      <div class="transition-hero">
        <div class="transition-sparks">
          <span>★</span><span>✦</span><span>★</span>
        </div>
        <img class="transition-mascot-img" data-transition-img src="${getMascotSrc(1, '05_mutlu')}" alt="" draggable="false" />
        <div class="transition-label" data-transition-label></div>
      </div>
    </div>
  `;

  const clearIdleTimers = (): void => {
    if (boredTimerId !== null) {
      window.clearTimeout(boredTimerId);
      boredTimerId = null;
    }
    if (faintTimerId !== null) {
      window.clearTimeout(faintTimerId);
      faintTimerId = null;
    }
  };

  const scheduleIdleMoods = (): void => {
    clearIdleTimers();
    if (isLaunching) return;

    // 4.5 saniye hareket olmazsa sikilan bukalemun
    boredTimerId = window.setTimeout(() => {
      if (!isLaunching) {
        updateMascotSprite(activeGameId, '02_sikilan', false);
      }
    }, 4500);

    // 12 saniye hareket olmazsa beklemekten bayilan bukalemun
    faintTimerId = window.setTimeout(() => {
      if (!isLaunching) {
        updateMascotSprite(activeGameId, '08_bayilmis', false);
      }
    }, 12000);
  };

  const updateMascotSprite = (id: GameId, emotion: MascotEmotion, morph = false): void => {
    currentEmotion = emotion;
    const stage = wrapper.querySelector<HTMLElement>('[data-mascot-mood]');
    const layerA = wrapper.querySelector<HTMLImageElement>('[data-mascot-layer="a"]');
    const layerB = wrapper.querySelector<HTMLImageElement>('[data-mascot-layer="b"]');

    if (stage) {
      stage.dataset.mascotMood = emotion;
    }

    if (layerA && layerB) {
      const nextSrc = getMascotSrc(id, emotion);
      const currentImg = activeLayer === 'a' ? layerA : layerB;
      const incomingImg = activeLayer === 'a' ? layerB : layerA;

      if (currentImg.getAttribute('src') !== nextSrc) {
        incomingImg.setAttribute('src', nextSrc);
        incomingImg.dataset.emotion = emotion;
        requestAnimationFrame(() => {
          incomingImg.classList.add('is-visible');
          currentImg.classList.remove('is-visible');
          activeLayer = activeLayer === 'a' ? 'b' : 'a';
        });
      }
    }

    if (morph) {
      const mascot = wrapper.querySelector<HTMLElement>('[data-mascot]');
      if (mascot) {
        mascot.classList.remove('is-morphing');
        void mascot.offsetWidth;
        mascot.classList.add('is-morphing');
      }
    }
  };

  const applyActiveTheme = (id: GameId, emotion?: MascotEmotion, pop = false): void => {
    const game = getOyunById(id);
    if (!game) return;

    activeGameId = id;

    wrapper.style.setProperty('--cham-body', game.color);
    wrapper.style.setProperty('--cham-dark', game.colorDark);
    wrapper.style.setProperty('--cham-soft', game.colorSoft);

    wrapper.querySelectorAll<SVGGElement>('.brain-layer[data-game-id]').forEach((layer) => {
      const layerId = Number(layer.dataset.gameId) as GameId;
      const isCurrent = layerId === id;
      layer.classList.toggle('is-active', isCurrent);
      layer.setAttribute('aria-pressed', String(isCurrent));
    });

    wrapper.querySelectorAll<HTMLImageElement>('[data-brain-slice]').forEach((slice) => {
      const sliceId = Number(slice.dataset.brainSlice) as GameId;
      slice.classList.toggle('is-active', sliceId === id);
    });

    wrapper.querySelectorAll<HTMLLIElement>('.game-menu-item[data-menu-item]').forEach((li) => {
      const itemId = Number(li.dataset.menuItem) as GameId;
      const isCurrent = itemId === id;
      li.classList.toggle('is-active', isCurrent);
      const btn = li.querySelector<HTMLButtonElement>('.game-menu-btn');
      btn?.setAttribute('aria-current', isCurrent ? 'true' : 'false');
    });

    updateMascotSprite(id, emotion ?? currentEmotion, pop);
    scheduleIdleMoods();
  };

  const launchGame = (id: GameId): void => {
    if (isLaunching) return;
    const game = getOyunById(id);
    if (!game) return;

    isLaunching = true;
    clearIdleTimers();
    applyActiveTheme(id, '05_mutlu', true);
    audio.play('start');

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      onSelectGame(id);
      return;
    }

    const overlay = wrapper.querySelector<HTMLElement>('[data-transition-overlay]');
    const transitionImg = wrapper.querySelector<HTMLImageElement>('[data-transition-img]');
    const labelEl = wrapper.querySelector<HTMLElement>('[data-transition-label]');

    if (overlay && transitionImg && labelEl) {
      overlay.style.setProperty('--transition-color', game.color);
      overlay.style.setProperty('--transition-soft', game.colorSoft);
      transitionImg.src = getMascotSrc(id, '05_mutlu');
      labelEl.textContent = `0${game.id} ${game.title}`;
      overlay.hidden = false;
      requestAnimationFrame(() => {
        overlay.classList.add('is-active');
      });

      exitFadeTimerId = window.setTimeout(() => {
        overlay.classList.add('is-leaving');
      }, 760);

      launchTimerId = window.setTimeout(() => {
        onSelectGame(id);
      }, 1020);
    } else {
      onSelectGame(id);
    }
  };

  const handlePointerOver = (event: PointerEvent): void => {
    if (isLaunching || event.pointerType === 'touch') return;
    const target = event.target as HTMLElement | null;
    const el = target?.closest<HTMLElement>('[data-game-id], [data-action="play-selected"]');
    if (!el) return;

    if (el.dataset.action === 'play-selected') {
      updateMascotSprite(activeGameId, '05_mutlu', true);
      scheduleIdleMoods();
      return;
    }

    const id = Number(el.dataset.gameId) as GameId;
    if (id >= 1 && id <= 6) {
      applyActiveTheme(id, '04_heyecanlanan', true);
    }
  };

  const handleClick = (event: Event): void => {
    if (isLaunching) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target.closest('[data-action="toggle-sound"]')) {
      audio.toggleMute();
      return;
    }

    if (target.closest('[data-action="play-selected"]')) {
      launchGame(activeGameId);
      return;
    }

    if (target.closest('[data-action="cycle-mascot"]')) {
      const nextId = ((activeGameId % 6) + 1) as GameId;
      pokeToggle = !pokeToggle;
      audio.play('click');
      applyActiveTheme(nextId, pokeToggle ? '07_sasirmis' : '06_gulen', true);
      return;
    }

    const gameTrigger = target.closest<HTMLElement>('[data-game-id]');
    if (gameTrigger) {
      const id = Number(gameTrigger.dataset.gameId) as GameId;
      if (id >= 1 && id <= 6) {
        if (id === activeGameId) {
          launchGame(id);
        } else {
          audio.play('click');
          applyActiveTheme(id, '04_heyecanlanan', true);
        }
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (isLaunching) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target.closest('[data-action="cycle-mascot"]')) {
      event.preventDefault();
      const nextId = ((activeGameId % 6) + 1) as GameId;
      pokeToggle = !pokeToggle;
      audio.play('click');
      applyActiveTheme(nextId, pokeToggle ? '07_sasirmis' : '06_gulen', true);
      return;
    }

    const brainLayer = target.closest<SVGElement>('.brain-layer[data-game-id]');
    if (brainLayer) {
      event.preventDefault();
      const id = Number(brainLayer.dataset.gameId) as GameId;
      if (id >= 1 && id <= 6) {
        launchGame(id);
      }
    }
  };

  const handleFocusIn = (event: FocusEvent): void => {
    if (isLaunching) return;
    const target = event.target as HTMLElement | null;
    const el = target?.closest<HTMLElement>('[data-game-id]');
    if (!el) return;
    const id = Number(el.dataset.gameId) as GameId;
    if (id >= 1 && id <= 6) {
      applyActiveTheme(id, '04_heyecanlanan', false);
    }
  };

  wrapper.addEventListener('pointerover', handlePointerOver);
  wrapper.addEventListener('click', handleClick);
  wrapper.addEventListener('keydown', handleKeyDown);
  wrapper.addEventListener('focusin', handleFocusIn);

  const unsubscribeAudio = audio.subscribe((muted) => {
    const soundBtn = wrapper.querySelector<HTMLButtonElement>('[data-action="toggle-sound"]');
    if (!soundBtn) return;
    soundBtn.setAttribute('aria-pressed', String(muted));
    soundBtn.setAttribute('aria-label', muted ? 'Sesi aç' : 'Sesi kapat');
    soundBtn.innerHTML = renderSoundIcon(muted);
  });

  applyActiveTheme(activeGameId, '01_bekleyen', false);
  container.replaceChildren(wrapper);

  return () => {
    clearIdleTimers();
    if (launchTimerId !== null) window.clearTimeout(launchTimerId);
    if (exitFadeTimerId !== null) window.clearTimeout(exitFadeTimerId);
    unsubscribeAudio();
    wrapper.removeEventListener('pointerover', handlePointerOver);
    wrapper.removeEventListener('click', handleClick);
    wrapper.removeEventListener('keydown', handleKeyDown);
    wrapper.removeEventListener('focusin', handleFocusIn);
    wrapper.remove();
  };
}

function renderSoundIcon(muted: boolean): string {
  if (muted) {
    return '<svg class="tool-svg" viewBox="0 0 28 28" fill="none" stroke="#0F172A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7.5 10.5H3.5v7h4L13 22V6z"/><line x1="24" y1="10.5" x2="18" y2="16.5"/><line x1="18" y1="10.5" x2="24" y2="16.5"/></svg>';
  }
  return '<svg class="tool-svg" viewBox="0 0 28 28" fill="none" stroke="#0F172A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7.5 10.5H3.5v7h4L13 22V6z"/><path d="M17.5 10a5.5 5.5 0 0 1 0 8"/><path d="M21 7a9.5 9.5 0 0 1 0 14"/></svg>';
}
