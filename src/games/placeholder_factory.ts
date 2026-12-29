import type { Difficulty, GameContext, GameModule } from '../core/game_types';

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  kolay: 'Kolay',
  orta: 'Orta',
  zor: 'Zor'
};

export function createPlaceholderGame(gameNumber: number): GameModule {
  let timerId: number | null = null;
  let rootEl: HTMLElement | null = null;

  return {
    mount(container: HTMLElement, context: GameContext): void {
      let elapsedSeconds = 0;
      let taps = 0;

      rootEl = document.createElement('div');
      rootEl.className = 'placeholder-game';
      rootEl.style.setProperty('--game-accent', context.game.color);
      rootEl.style.setProperty('--game-accent-soft', context.game.colorSoft);

      rootEl.innerHTML = `
        <div class="placeholder-card">
          <div class="placeholder-badge">
            <span class="placeholder-icon">${context.game.iconSvg}</span>
            <span>Modül #${gameNumber} • ${DIFFICULTY_LABELS[context.difficulty]}</span>
          </div>
          <h2 class="placeholder-title">${context.game.title} — Oyun Sahnesi</h2>
          <p class="placeholder-text">
            Bu ekran <strong>${context.game.title}</strong> için izole edilmiş bağımsız oyun alanıdır.
            Ana menüye döndüğünüzde veya yeniden başlattığınızda sayaç ve geçici durum tamamen sıfırlanır.
          </p>
          <div class="placeholder-metrics" aria-live="polite">
            <div class="metric-box">
              <span class="metric-label">Geçen Süre</span>
              <strong class="metric-value" data-timer>0 sn</strong>
            </div>
            <div class="metric-box">
              <span class="metric-label">Deneme Dokunuşu</span>
              <strong class="metric-value" data-taps>0</strong>
            </div>
          </div>
          <div class="placeholder-actions">
            <button type="button" class="btn btn-secondary" data-action="tap">
              Etkileşim Testi (+1)
            </button>
            <button type="button" class="btn btn-primary" data-action="finish">
              Örnek Turu Tamamla
            </button>
          </div>
        </div>
      `;

      const timerEl = rootEl.querySelector<HTMLElement>('[data-timer]');
      const tapsEl = rootEl.querySelector<HTMLElement>('[data-taps]');
      const tapBtn = rootEl.querySelector<HTMLButtonElement>('[data-action="tap"]');
      const finishBtn = rootEl.querySelector<HTMLButtonElement>('[data-action="finish"]');

      timerId = window.setInterval(() => {
        elapsedSeconds += 1;
        if (timerEl) timerEl.textContent = `${elapsedSeconds} sn`;
      }, 1000);

      tapBtn?.addEventListener('click', () => {
        taps += 1;
        context.audio.play('click');
        if (tapsEl) tapsEl.textContent = String(taps);
      });

      finishBtn?.addEventListener('click', () => {
        context.audio.play('success');
        context.finishGame({
          title: 'Tur Tamamlandı!',
          scoreLabel: `${taps} etkileşim • ${elapsedSeconds} sn`,
          summary: `${context.game.title} (${DIFFICULTY_LABELS[context.difficulty]}) deneme turunu başarıyla bitirdin.`,
          feedback:
            'Harika! Bu ekran tüm oyunların ortak sonuç şablonudur. Ana menüye döndüğünde veriler sıfırlanır.'
        });
      });

      container.replaceChildren(rootEl);
    },

    unmount(): void {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
      if (rootEl) {
        rootEl.remove();
        rootEl = null;
      }
    }
  };
}
