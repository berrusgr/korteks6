import { getOyunById } from '../config/oyunlar';
import { audioManager } from './audio';
import type { GameId } from './game_types';
import { mountGameShell } from '../ui/game_shell/game_shell';
import { mountHomeScreen } from '../ui/home_screen/home_screen';

export class KorteksApp {
  private root: HTMLElement;
  private cleanupCurrentView: (() => void) | null = null;
  private loadToken = 0;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  public start(): void {
    this.showHome();
  }

  private clearView(): void {
    if (this.cleanupCurrentView) {
      this.cleanupCurrentView();
      this.cleanupCurrentView = null;
    }
  }

  private showHome(): void {
    this.loadToken += 1;
    this.clearView();
    document.title = 'KORTEKS⁶ — Eğitsel Web Oyunları';

    this.cleanupCurrentView = mountHomeScreen(this.root, {
      audio: audioManager,
      onSelectGame: (gameId: GameId) => {
        void this.openGame(gameId);
      }
    });
  }

  private async openGame(gameId: GameId): Promise<void> {
    const game = getOyunById(gameId);
    if (!game) return;

    const currentToken = ++this.loadToken;
    this.clearView();

    this.root.innerHTML = `
      <div class="loading-screen" role="status" aria-live="polite">
        <div class="loading-spinner" style="border-top-color: ${game.color};"></div>
        <p>${game.title} yükleniyor...</p>
      </div>
    `;

    try {
      const loaded = await game.load();
      if (currentToken !== this.loadToken) return;

      document.title = `${game.title} — KORTEKS⁶`;
      this.cleanupCurrentView = mountGameShell(this.root, {
        game,
        module: loaded.default,
        audio: audioManager,
        onExitToMenu: () => this.showHome()
      });
    } catch {
      if (currentToken !== this.loadToken) return;
      this.root.innerHTML = `
        <div class="loading-screen">
          <p>Oyun yüklenirken bir sorun oluştu.</p>
          <button type="button" class="btn btn-primary" data-retry-home>Ana Menüye Dön</button>
        </div>
      `;
      this.root.querySelector('[data-retry-home]')?.addEventListener('click', () => {
        this.showHome();
      });
    }
  }
}
