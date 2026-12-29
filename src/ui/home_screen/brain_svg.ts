import type { GameDefinition, GameId } from '../../core/game_types';

interface BrainSliceConfig {
  id: GameId;
  clipInset: string;
  originY: string;
  hitX: number;
  hitY: number;
  hitW: number;
  hitH: number;
}

const SLICES: readonly BrainSliceConfig[] = [
  { id: 1, clipInset: 'inset(0% 0% 67.5% 0%)', originY: '27%', hitX: 24, hitY: 22, hitW: 50, hitH: 10.5 },
  { id: 2, clipInset: 'inset(32.5% 0% 58.8% 0%)', originY: '37%', hitX: 18, hitY: 32.5, hitW: 61, hitH: 8.7 },
  { id: 3, clipInset: 'inset(41.2% 0% 50.2% 0%)', originY: '45.5%', hitX: 16, hitY: 41.2, hitW: 68, hitH: 8.6 },
  { id: 4, clipInset: 'inset(49.8% 0% 41.5% 0%)', originY: '54%', hitX: 16, hitY: 49.8, hitW: 68, hitH: 8.7 },
  { id: 5, clipInset: 'inset(58.5% 0% 32.8% 0%)', originY: '63%', hitX: 20, hitY: 58.5, hitW: 64, hitH: 8.7 },
  { id: 6, clipInset: 'inset(67.2% 0% 0% 0%)', originY: '75%', hitX: 32, hitY: 67.2, hitW: 44, hitH: 17 }
];

export function renderBrainSvg(games: readonly GameDefinition[], activeGameId: GameId): string {
  const visualSlicesMarkup = SLICES.map((slice) => {
    const isActive = slice.id === activeGameId;
    return `
      <img
        class="brain-slice-img ${isActive ? 'is-active' : ''}"
        data-brain-slice="${slice.id}"
        src="./assets/beyin.webp"
        width="768"
        height="768"
        decoding="sync"
        loading="eager"
        fetchpriority="high"
        alt=""
        draggable="false"
        style="clip-path: ${slice.clipInset}; transform-origin: 50% ${slice.originY};"
      />
    `;
  }).join('');

  const hotspotsMarkup = SLICES.map((slice) => {
    const game = games.find((g) => g.id === slice.id);
    if (!game) return '';
    const isActive = game.id === activeGameId;

    return `
      <g
        class="brain-layer ${isActive ? 'is-active' : ''}"
        role="button"
        tabindex="0"
        data-game-id="${game.id}"
        aria-label="0${game.id} ${game.title}"
        aria-pressed="${isActive}"
      >
        <rect
          class="brain-hotspot-rect"
          x="${slice.hitX}"
          y="${slice.hitY}"
          width="${slice.hitW}"
          height="${slice.hitH}"
        />
      </g>
    `;
  }).join('');

  return `
    <div class="brain-artwork-box" aria-label="Altı renkli katmana ayrılmış insan beyni">
      ${visualSlicesMarkup}
      <svg
        class="brain-hotspot-svg"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        role="group"
        aria-label="KORTEKS6 altı katmanlı beyin menüsü"
      >
        ${hotspotsMarkup}
      </svg>
    </div>
  `;
}
