import './yansima.css';
import type { GameContext, GameModule } from '../../core/game_types';
import { getMascotSrc, type MascotEmotion } from '../../core/mascot';
import { generateProceduralLevel } from './generator';
import { LEVELS_BY_DIFFICULTY } from './levels';
import { cellKey, createGridFromLevel, traceBeams } from './ray_engine';
import {
  BEAM_COLOR_HEX,
  BEAM_COLOR_NAME,
  type CellState,
  type Dir,
  type LevelDef,
  type TraceResult
} from './types';

const CELL_SIZE = 100;

function calcStarRating(moves: number, parMoves: number): number {
  if (moves <= parMoves) return 3;
  if (moves <= parMoves + 3) return 2;
  return 1;
}

function renderSourceEmitter(dir: Dir, colorHex: string): string {
  const rot = dir === 'E' ? 0 : dir === 'S' ? 90 : dir === 'W' ? 180 : -90;
  return `
    <g transform="translate(50, 50) rotate(${rot})">
      <!-- Arka montaj tabani -->
      <rect x="-42" y="-26" width="16" height="52" rx="7" fill="#FCD31D" stroke="#0F172A" stroke-width="4.5" />
      <circle cx="-34" cy="-16" r="3" fill="#0F172A" />
      <circle cx="-34" cy="16" r="3" fill="#0F172A" />
      <!-- Projektör namlusu -->
      <rect x="-28" y="-19" width="46" height="38" rx="9" fill="#F59E0B" stroke="#0F172A" stroke-width="4.5" />
      <!-- Ust parlama seridi -->
      <rect x="-22" y="-12" width="32" height="7" rx="3.5" fill="#FEF08A" opacity="0.8" />
      <!-- Havalandirma cizgileri -->
      <line x1="-16" y1="3" x2="-4" y2="3" stroke="#0F172A" stroke-width="3.5" stroke-linecap="round" />
      <line x1="-16" y1="10" x2="-4" y2="10" stroke="#0F172A" stroke-width="3.5" stroke-linecap="round" />
      <!-- On lens halkasi & parlayan isik ucu -->
      <rect x="14" y="-22" width="12" height="44" rx="5" fill="#FCD31D" stroke="#0F172A" stroke-width="4.5" />
      <ellipse cx="28" cy="0" rx="6" ry="15" fill="${colorHex}" stroke="#0F172A" stroke-width="3.5" />
      <ellipse cx="28" cy="0" rx="3" ry="9" fill="#FFFFFF" opacity="0.85" />
    </g>
  `;
}

function renderCellContent(
  cell: CellState,
  r: number,
  c: number,
  trace: TraceResult,
  showBeams: boolean
): string {
  const x = c * CELL_SIZE;
  const y = r * CELL_SIZE;
  const k = cellKey(r, c);
  const interactive =
    (cell.kind === 'mirror' && !cell.fixed && !(cell.fragile && cell.used)) ||
    cell.kind === 'splitter';
  const isAlt = (r + c) % 2 === 1;

  let inner = '';

  switch (cell.kind) {
    case 'source': {
      const hex = BEAM_COLOR_HEX[cell.color ?? 3];
      inner = renderSourceEmitter(cell.dir ?? 'E', hex);
      break;
    }

    case 'block': {
      // Koyu tahta uzerinde net okunan modern kabartmali geometrik blok
      inner = `
        <rect x="11" y="13" width="78" height="78" rx="16" fill="#0F172A" opacity="0.35" />
        <rect x="11" y="9" width="78" height="78" rx="16" fill="#E2E8F0" stroke="#0F172A" stroke-width="4.5" />
        <rect x="19" y="17" width="62" height="62" rx="10" fill="#F8FAFC" stroke="#94A3B8" stroke-width="2.5" />
        <!-- Modern geometrik orta motif -->
        <polygon points="50,28 62,48 50,68 38,48" fill="#CBD5E1" stroke="#0F172A" stroke-width="3" stroke-linejoin="round" />
        <polygon points="30,48 50,36 70,48 50,60" fill="#CBD5E1" stroke="#0F172A" stroke-width="3" stroke-linejoin="round" />
        <circle cx="50" cy="48" r="6" fill="#94A3B8" stroke="#0F172A" stroke-width="2.8" />
      `;
      break;
    }

    case 'mirror': {
      const angle = cell.orientation === '/' ? -45 : 45;
      const locked = Boolean(cell.fixed || (cell.fragile && cell.used));
      const pivotColor = cell.fixed ? '#94A3B8' : cell.fragile ? '#F96D1F' : '#FCD31D';
      const bladeBg = locked ? '#CBD5E1' : '#E0F2FE';
      const backColor = cell.fixed ? '#64748B' : cell.fragile ? '#FDBA74' : '#5A9BF5';

      inner = `
        <g transform="translate(50, 50) rotate(${angle})">
          <!-- Arka yuvarlak pivot tutacagi -->
          <circle cx="0" cy="11" r="14" fill="${pivotColor}" stroke="#0F172A" stroke-width="4" />
          <circle cx="0" cy="11" r="5" fill="#0F172A" opacity="0.35" />
          <!-- Ayna govdesi (ince, modern yansitici cam) -->
          <rect x="-41" y="-6" width="82" height="16" rx="7" fill="${backColor}" stroke="#0F172A" stroke-width="4.2" />
          <rect x="-37" y="-8" width="74" height="10" rx="5" fill="${bladeBg}" stroke="#0F172A" stroke-width="3.2" />
          <!-- Cam parlama cizgisi -->
          <line x1="-26" y1="-3" x2="26" y2="-3" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" />
        </g>
        ${
          cell.fixed
            ? `<g transform="translate(70, 10)">
                <rect x="0" y="7" width="18" height="14" rx="4" fill="#94A3B8" stroke="#0F172A" stroke-width="2.8"/>
                <path d="M 4 7 V 3.5 C 4 0.5, 14 0.5, 14 3.5 V 7" fill="none" stroke="#FFFFFF" stroke-width="2.8"/>
              </g>`
            : ''
        }
        ${
          cell.fragile
            ? `<g transform="translate(68, 10)">
                <circle cx="11" cy="11" r="11" fill="${cell.used ? '#94A3B8' : '#F96D1F'}" stroke="#0F172A" stroke-width="2.8"/>
                <text x="11" y="15.5" text-anchor="middle" font-size="13" font-weight="900" fill="#FFFFFF">${cell.used ? '0' : '1'}</text>
              </g>`
            : ''
        }
      `;
      break;
    }

    case 'splitter': {
      const angle = cell.orientation === '/' ? -45 : 45;
      inner = `
        <g transform="translate(50, 50) rotate(${angle})">
          <circle cx="0" cy="0" r="15" fill="#C59AE8" fill-opacity="0.35" stroke="#C59AE8" stroke-width="2.5" />
          <rect x="-40" y="-7" width="80" height="14" rx="7" fill="#C59AE8" fill-opacity="0.88" stroke="#0F172A" stroke-width="4" stroke-dasharray="11 4" />
          <polygon points="0,-13 13,0 0,13 -13,0" fill="#FFFFFF" stroke="#0F172A" stroke-width="3.5" />
        </g>
      `;
      break;
    }

    case 'filter': {
      const hex = BEAM_COLOR_HEX[cell.color ?? 4];
      inner = `
        <circle cx="50" cy="50" r="29" fill="${hex}" fill-opacity="0.24" stroke="#FFFFFF" stroke-width="3" />
        <circle cx="50" cy="50" r="21" fill="${hex}" fill-opacity="0.8" stroke="#0F172A" stroke-width="3.8" />
        <path d="M 40 42 C 44 37, 52 36, 58 39" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" opacity="0.8" />
      `;
      break;
    }

    case 'star': {
      const lit = showBeams && trace.collectedStars.has(k);
      inner = `
        <g class="${lit ? 'ys-star-lit' : ''}">
          ${lit ? `<circle cx="50" cy="50" r="34" fill="#FCD31D" opacity="0.28" />` : ''}
          <polygon
            points="50,18 59,38 81,41 65,56 69,78 50,67 31,78 35,56 19,41 41,38"
            fill="${lit ? '#FCD31D' : '#FEF3C7'}"
            stroke="#0F172A"
            stroke-width="4.2"
            stroke-linejoin="round"
          />
          ${lit ? `<circle cx="50" cy="50" r="6" fill="#FFFFFF" />` : ''}
        </g>
      `;
      break;
    }

    case 'crystal': {
      const reqHex = BEAM_COLOR_HEX[cell.color ?? 3];
      const lit = showBeams && trace.litCrystals.has(k);
      const received = showBeams ? (trace.crystalColors.get(k) ?? 0) : 0;
      const fillHex = lit ? reqHex : received > 0 ? BEAM_COLOR_HEX[received] : '#94A3B8';

      inner = `
        <g class="${lit ? 'ys-crystal-lit' : ''}">
          ${
            lit
              ? `
                <circle cx="50" cy="48" r="42" fill="${reqHex}" opacity="0.32" />
                <circle cx="50" cy="48" r="28" fill="#FFFFFF" opacity="0.28" />
              `
              : `<circle cx="50" cy="48" r="35" fill="none" stroke="${reqHex}" stroke-width="3.5" stroke-dasharray="6 5" opacity="0.85" />`
          }
          <!-- Modern kristal kaidesi -->
          <rect x="24" y="72" width="52" height="16" rx="8" fill="#FCD31D" stroke="#0F172A" stroke-width="4" />
          <ellipse cx="50" cy="72" rx="22" ry="6" fill="#FEF08A" stroke="#0F172A" stroke-width="3.2" />
          <!-- Cok yuzeyli kristal -->
          <polygon
            points="50,13 72,33 66,70 34,70 28,33"
            fill="${fillHex}"
            stroke="#0F172A"
            stroke-width="4.5"
            stroke-linejoin="round"
          />
          <polygon
            points="50,13 62,34 57,70 43,70 38,34"
            fill="#FFFFFF"
            opacity="${lit ? '0.45' : '0.22'}"
          />
          ${
            lit
              ? `
                <path d="M 80 14 L 83 21 L 90 24 L 83 27 L 80 34 L 77 27 L 70 24 L 77 21 Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.2" />
                <path d="M 20 18 L 22 23 L 27 25 L 22 27 L 20 32 L 18 27 L 13 25 L 18 23 Z" fill="#FEF08A" stroke="#0F172A" stroke-width="2" />
              `
              : ''
          }
        </g>
      `;
      break;
    }
  }

  return `
    <g
      class="ys-cell-group ${interactive ? 'is-interactive' : ''}"
      transform="translate(${x}, ${y})"
      data-r="${r}"
      data-c="${c}"
      ${interactive ? `role="button" tabindex="0" aria-label="Satır ${r + 1}, Sütun ${c + 1} aynayı çevir"` : ''}
    >
      <rect class="ys-cell-bg ${isAlt ? 'is-alt' : ''}" x="0" y="0" width="100" height="100" />
      ${inner}
    </g>
  `;
}

function renderBeamsSvg(trace: TraceResult): string {
  const lines = trace.segments
    .map((seg) => {
      const x1 = seg.c1 * CELL_SIZE + CELL_SIZE / 2;
      const y1 = seg.r1 * CELL_SIZE + CELL_SIZE / 2;
      const x2 = seg.c2 * CELL_SIZE + CELL_SIZE / 2;
      const y2 = seg.r2 * CELL_SIZE + CELL_SIZE / 2;
      const hex = BEAM_COLOR_HEX[seg.color] ?? '#FACC15';

      return `
        <g pointer-events="none">
          <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${hex}" stroke-width="24" stroke-linecap="round" opacity="0.28" />
          <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${hex}" stroke-width="11" stroke-linecap="round" opacity="0.92" />
          <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" opacity="0.95" />
          <line class="ys-beam-flow" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${hex}" stroke-width="3" stroke-linecap="round" opacity="0.65" />
          <circle cx="${x2}" cy="${y2}" r="7" fill="#FFFFFF" opacity="0.8" />
        </g>
      `;
    })
    .join('');

  return lines;
}

const oyun1: GameModule = {
  mount(container: HTMLElement, context: GameContext): void {
    const curatedLevels = LEVELS_BY_DIFFICULTY[context.difficulty];
    let currentIndex = 0;
    let proceduralCounter = 0;
    let currentLevel: LevelDef = curatedLevels[0];
    let grid: CellState[][] = createGridFromLevel(currentLevel);
    let moves = 0;
    let darkRevealed = false;
    let levelSolved = false;
    let levelFailed = false;
    let completedCount = 0;
    let totalEarnedStars = 0;
    const completedIds = new Set<string>();

    let mascotEmotion: MascotEmotion = '03_dusunen';
    let mascotMessage = currentLevel.hint;
    let lastTypedMessage = '';
    let typingTimerId: number | null = null;

    const root = document.createElement('div');
    root.className = 'yansima-root';
    container.replaceChildren(root);

    const stopTyping = (): void => {
      if (typingTimerId !== null) {
        window.clearInterval(typingTimerId);
        typingTimerId = null;
      }
    };

    const runTypingBubble = (text: string): void => {
      const bubbleEl = root.querySelector<HTMLElement>('[data-mascot-bubble]');
      if (!bubbleEl) return;

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion || text === lastTypedMessage) {
        stopTyping();
        bubbleEl.textContent = text;
        bubbleEl.classList.remove('is-typing');
        lastTypedMessage = text;
        return;
      }

      stopTyping();
      lastTypedMessage = text;
      bubbleEl.textContent = '';
      bubbleEl.classList.add('is-typing');

      let idx = 0;
      typingTimerId = window.setInterval(() => {
        idx += 1;
        bubbleEl.textContent = text.slice(0, idx);
        if (idx >= text.length) {
          stopTyping();
          bubbleEl.classList.remove('is-typing');
        }
      }, 24);
    };

    const loadLevel = (level: LevelDef): void => {
      currentLevel = level;
      grid = createGridFromLevel(level);
      moves = 0;
      darkRevealed = !level.darkMode;
      levelSolved = false;
      levelFailed = false;
      lastTypedMessage = '';
      mascotEmotion = '03_dusunen';
      mascotMessage = level.hint;
      render();
    };

    const handleRotateAt = (r: number, c: number): void => {
      if (levelSolved || levelFailed) return;
      if (moves >= currentLevel.parMoves) {
        if (currentLevel.darkMode) {
          darkRevealed = true;
          evaluateAndReact();
        }
        return;
      }
      const cell = grid[r]?.[c];
      if (!cell) return;

      if (cell.kind === 'mirror') {
        if (cell.fixed) {
          context.audio.play('error');
          mascotEmotion = '07_sasirmis';
          mascotMessage = 'Bu ayna kilitli! Diğer aynaları buna göre çevirmelisin.';
          render();
          return;
        }
        if (cell.fragile && cell.used) {
          context.audio.play('error');
          mascotEmotion = '07_sasirmis';
          mascotMessage = 'Kırılgan ayna hakkı doldu! İstersen bölümü sıfırlayabilirsin.';
          render();
          return;
        }

        cell.orientation = cell.orientation === '/' ? '\\' : '/';
        if (cell.fragile) {
          cell.used = true;
        }
        moves += 1;
        context.audio.play('click');
      } else if (cell.kind === 'splitter') {
        cell.orientation = cell.orientation === '/' ? '\\' : '/';
        moves += 1;
        context.audio.play('click');
      } else {
        return;
      }

      if (currentLevel.darkMode) {
        darkRevealed = false;
        mascotEmotion = moves >= currentLevel.parMoves ? '04_heyecanlanan' : '03_dusunen';
        mascotMessage =
          moves >= currentLevel.parMoves
            ? 'Tüm hamlelerini yaptın! Şimdi "Işığı Gönder" butonuna bas ve sonucu gör!'
            : 'Hazır olduğunda "Işığı Gönder" butonuna bas!';
        render();
        return;
      }

      evaluateAndReact();
    };

    const evaluateAndReact = (): void => {
      const trace = traceBeams(grid);

      if (trace.solved) {
        levelSolved = true;
        levelFailed = false;
        completedIds.add(currentLevel.id);
        const stars = calcStarRating(moves, currentLevel.parMoves);
        completedCount += 1;
        totalEarnedStars += stars;
        context.audio.play('success');
        mascotEmotion = stars === 3 ? '06_gulen' : '05_mutlu';
        mascotMessage =
          stars === 3
            ? 'Mükemmel! En az hamleyle tüm kristalleri aydınlattın!'
            : 'Harika iş! Kristaller parladı, sıradaki düzeneğe geçebilirsin.';
      } else if (moves >= currentLevel.parMoves) {
        levelFailed = true;
        context.audio.play('error');
        mascotEmotion = '08_bayilmis';
        mascotMessage =
          'Eyvah! Hamle hakkın doldu ve kristale ulaşamadık... Başım döndü, bayılıyorum!';
      } else if (trace.collectedStars.size > 0 || trace.litCrystals.size > 0) {
        mascotEmotion = '04_heyecanlanan';
        mascotMessage =
          trace.litCrystals.size > 0
            ? 'Bir kristal aydınlandı! Diğer kristale de ışığı ulaştır.'
            : 'Süper, bonus yıldızı yakaladın! Şimdi kristale odaklan.';
      } else {
        let wrongColorMsg = '';
        for (let r = 0; r < grid.length; r++) {
          for (let c = 0; c < grid.length; c++) {
            const cell = grid[r][c];
            if (cell.kind === 'crystal') {
              const rec = trace.crystalColors.get(cellKey(r, c)) ?? 0;
              const req = cell.color ?? 3;
              if (rec > 0 && rec !== req) {
                wrongColorMsg = `Kristale ${BEAM_COLOR_NAME[rec]} ulaştı, ama ${BEAM_COLOR_NAME[req]} gerekiyor!`;
              }
            }
          }
        }
        mascotEmotion = wrongColorMsg ? '07_sasirmis' : '03_dusunen';
        mascotMessage = wrongColorMsg || currentLevel.hint;
      }

      render();
    };

    const goNextLevel = (): void => {
      context.audio.play('select');
      if (currentIndex + 1 < curatedLevels.length) {
        currentIndex += 1;
        loadLevel(curatedLevels[currentIndex]);
      } else {
        proceduralCounter += 1;
        loadLevel(generateProceduralLevel(context.difficulty, proceduralCounter));
      }
    };

    const render = (): void => {
      const trace = traceBeams(grid);
      const showBeams = !currentLevel.darkMode || darkRevealed;
      const viewSize = currentLevel.size * CELL_SIZE;

      const cellsMarkup = grid
        .map((row, r) =>
          row.map((cell, c) => renderCellContent(cell, r, c, trace, showBeams)).join('')
        )
        .join('');

      const beamsMarkup = showBeams ? renderBeamsSvg(trace) : '';
      const earnedStars = calcStarRating(moves, currentLevel.parMoves);

      const levelDotsMarkup = curatedLevels
        .map((lvl, idx) => {
          const isCur = lvl.id === currentLevel.id;
          const isDone = completedIds.has(lvl.id);
          return `
            <button
              type="button"
              class="yansima-dot-btn ${isCur ? 'is-current' : ''} ${isDone ? 'is-done' : ''}"
              data-select-level="${idx}"
              aria-label="Bölüm ${idx + 1}: ${lvl.title}"
            >${idx + 1}</button>
          `;
        })
        .join('');

      root.innerHTML = `
        <!-- Sol Sutun: Sol Alt Kosede Iri Bukalemun + Typing Konusma Balonu -->
        <aside class="yansima-left-col" aria-label="Maskot yönergesi">
          <div class="yansima-speech-bubble ${levelSolved ? 'is-win' : ''} ${levelFailed ? 'is-fail' : ''}" aria-live="polite">
            <div class="yansima-bubble-text" data-mascot-bubble></div>
            ${
              levelSolved
                ? `
                  <div class="yansima-bubble-stars" aria-label="${earnedStars} yıldız">
                    ${'⭐'.repeat(earnedStars)}${'☆'.repeat(3 - earnedStars)}
                  </div>
                  <div class="yansima-bubble-actions">
                    <button type="button" class="yansima-mini-btn yansima-mini-btn-accent" data-action="next-level">
                      Sonraki Bölüm →
                    </button>
                    <button type="button" class="yansima-mini-btn" data-action="finish-session">
                      Turu Bitir
                    </button>
                  </div>
                `
                : ''
            }
            ${
              levelFailed
                ? `
                  <div class="yansima-bubble-actions">
                    <button type="button" class="yansima-mini-btn yansima-mini-btn-retry" data-action="reset-level">
                      🔄 Tekrar Dene
                    </button>
                  </div>
                `
                : ''
            }
          </div>
          <img
            class="yansima-big-mascot"
            data-emotion="${mascotEmotion}"
            src="${getMascotSrc(1, mascotEmotion)}"
            alt="YANSIMA bukalemun maskotu"
            draggable="false"
          />
        </aside>

        <!-- Orta Sutun: Ekranda Ortali Oyun Alani (Ustte Hamle/Kristal, Ortada Tahta, Altta Bolumler) -->
        <div class="yansima-center-col">
          <div class="yansima-top-stats">
            <div class="yansima-stat-box ${levelFailed ? 'is-limit' : ''}">
              <span class="yansima-stat-label">Hamle</span>
              <strong class="yansima-stat-val">${moves}/${currentLevel.parMoves}</strong>
            </div>
            <div class="yansima-stat-box">
              <span class="yansima-stat-label">Kristal</span>
              <strong class="yansima-stat-val">${showBeams ? trace.litCrystals.size : '?'}/${trace.totalCrystals}</strong>
            </div>
          </div>

          <section class="yansima-board-card ${currentLevel.darkMode && !darkRevealed ? 'is-dark-mode' : ''} ${levelFailed ? 'is-locked' : ''}">
            <span class="ys-bolt ys-bolt-tl" aria-hidden="true"></span>
            <span class="ys-bolt ys-bolt-tr" aria-hidden="true"></span>
            <span class="ys-bolt ys-bolt-bl" aria-hidden="true"></span>
            <span class="ys-bolt ys-bolt-br" aria-hidden="true"></span>

            <div class="yansima-board-inner">
              <svg
                class="yansima-svg"
                viewBox="0 0 ${viewSize} ${viewSize}"
                role="grid"
                aria-label="YANSIMA ${currentLevel.size}x${currentLevel.size} ayna tahtası"
              >
                ${cellsMarkup}
                ${beamsMarkup}
              </svg>
            </div>
          </section>

          ${
            currentLevel.darkMode && !levelSolved && !levelFailed
              ? `
                <button type="button" class="yansima-dark-btn" data-action="send-light">
                  ⚡ Işığı Gönder
                </button>
              `
              : ''
          }

          <div class="yansima-bottom-bar">
            <div class="yansima-level-dots" aria-label="Bölüm seçimi">
              ${levelDotsMarkup}
            </div>
            <div class="yansima-controls-row">
              <button type="button" class="yansima-mini-btn" data-action="reset-level">
                Bölümü Sıfırla
              </button>
              <button type="button" class="yansima-mini-btn yansima-mini-btn-accent" data-action="random-level">
                ∞ Rastgele
              </button>
            </div>
          </div>
        </div>
      `;

      runTypingBubble(mascotMessage);
    };

    const handleClick = (event: Event): void => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const cellEl = target.closest<SVGElement>('.ys-cell-group[data-r][data-c]');
      if (cellEl) {
        handleRotateAt(Number(cellEl.dataset.r), Number(cellEl.dataset.c));
        return;
      }

      const levelBtn = target.closest<HTMLButtonElement>('[data-select-level]');
      if (levelBtn) {
        const idx = Number(levelBtn.dataset.selectLevel);
        if (idx >= 0 && idx < curatedLevels.length) {
          currentIndex = idx;
          context.audio.play('click');
          loadLevel(curatedLevels[idx]);
        }
        return;
      }

      const actionEl = target.closest<HTMLElement>('[data-action]');
      if (!actionEl) return;

      switch (actionEl.dataset.action) {
        case 'send-light':
          darkRevealed = true;
          context.audio.play('select');
          evaluateAndReact();
          break;
        case 'reset-level':
          context.audio.play('click');
          loadLevel(currentLevel);
          break;
        case 'random-level':
          proceduralCounter += 1;
          context.audio.play('select');
          loadLevel(generateProceduralLevel(context.difficulty, proceduralCounter));
          break;
        case 'next-level':
          goNextLevel();
          break;
        case 'finish-session':
          context.audio.play('success');
          context.finishGame({
            title: 'Harika Optik Yolculuk!',
            scoreLabel: `${completedCount} Bölüm • ${totalEarnedStars} ⭐`,
            summary: `YANSIMA oyununda ${completedCount} farklı ayna düzeneğini başarıyla çözdün.`,
            feedback:
              'Işığı yönlendirme ve uzamsal planlama becerin harika! İstersen yeni rastgele düzeneklerle tekrar oynayabilirsin.'
          });
          break;
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target as HTMLElement | null;
      const cellEl = target?.closest<SVGElement>('.ys-cell-group[data-r][data-c]');
      if (cellEl) {
        event.preventDefault();
        handleRotateAt(Number(cellEl.dataset.r), Number(cellEl.dataset.c));
      }
    };

    root.addEventListener('click', handleClick);
    root.addEventListener('keydown', handleKeyDown);
    render();

    this.unmount = () => {
      stopTyping();
      root.removeEventListener('click', handleClick);
      root.removeEventListener('keydown', handleKeyDown);
      root.remove();
    };
  },

  unmount(): void {
    // mount icinde guncellenir
  }
};

export default oyun1;
