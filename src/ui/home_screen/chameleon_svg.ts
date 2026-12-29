import { getMascotSrc } from '../../core/mascot';
import type { GameId } from '../../core/game_types';

export function renderChameleonSvg(initialGameId: GameId): string {
  const initialSrc = getMascotSrc(initialGameId, '01_bekleyen');

  return `
    <div class="mascot-mood-stage" data-mascot-mood="01_bekleyen">
      <button
        type="button"
        class="chameleon-btn"
        data-action="cycle-mascot"
        aria-label="Renk değiştiren bukalemun maskot — sıradaki oyuna geçmek için tıkla"
      >
        <span class="chameleon-layer-box">
          <img
            class="chameleon-img is-visible"
            data-mascot-layer="a"
            data-emotion="01_bekleyen"
            src="${initialSrc}"
            alt="KORTEKS6 bukalemun maskotu"
            draggable="false"
          />
          <img
            class="chameleon-img"
            data-mascot-layer="b"
            data-emotion="01_bekleyen"
            src="${initialSrc}"
            alt=""
            aria-hidden="true"
            draggable="false"
          />
        </span>
      </button>
    </div>
  `;
}
