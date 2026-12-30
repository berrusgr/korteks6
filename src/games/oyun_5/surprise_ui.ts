import { COMMAND_LABELS_TR, MAX_COMMAND_BLOCKS, MAX_COMMAND_REPEAT } from './command_engine';
import { renderQuizSealSvg } from './ui_markup';
import type { SealId } from './types';
import type { CommandBlock, CommandType, SurpriseModeId } from './surprise_types';

export function renderCommandIconSvg(type: CommandType): string {
  switch (type) {
    case 'UP':
      return `<svg class="kup-cmd-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>`;
    case 'DOWN':
      return `<svg class="kup-cmd-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M6 13l6 6 6-6"/></svg>`;
    case 'LEFT':
      return `<svg class="kup-cmd-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></svg>`;
    case 'RIGHT':
      return `<svg class="kup-cmd-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>`;
    case 'CHANGE_FACE':
      return `<svg class="kup-cmd-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"/><path d="M4 7.5L12 12l8-4.5M12 12v9"/></svg>`;
  }
}

/** Crisp compact SVG illustrations matching KORTEKS⁶ style for each surprise intro card */
function renderSurpriseIllustration(mode: SurpriseModeId): string {
  if (mode === 'EASY_SURPRISE_MISSING_SEAL') {
    return `<svg class="kup-s-intro-svg" viewBox="0 0 100 84" aria-hidden="true">
      <polygon points="50,12 82,28 50,44 18,28" fill="#9BC4FA" stroke="#1E3A8A" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="18,28 50,44 50,74 18,58" fill="#5A9BF5" stroke="#1E3A8A" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="82,28 50,44 50,74 82,58" fill="#3B7CE0" stroke="#1E3A8A" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="50" cy="28" rx="14" ry="9" fill="#FFF8E8" stroke="#432711" stroke-width="2.2"/>
      <text x="50" y="33" text-anchor="middle" font-size="14" font-weight="800" fill="#2563EB">?</text>
    </svg>`;
  }
  if (mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH') {
    return `<svg class="kup-s-intro-svg" viewBox="0 0 100 84" aria-hidden="true">
      <rect x="14" y="14" width="72" height="56" rx="10" fill="#2B645C" stroke="#432711" stroke-width="2.5"/>
      <rect x="22" y="46" width="16" height="16" rx="3" fill="#FFF3A8" stroke="#B45309" stroke-width="1.8"/>
      <rect x="42" y="46" width="16" height="16" rx="3" fill="#FFE066" stroke="#B45309" stroke-width="1.8"/>
      <rect x="42" y="26" width="16" height="16" rx="3" fill="#FFF3A8" stroke="#B45309" stroke-width="1.8"/>
      <rect x="62" y="26" width="16" height="16" rx="3" fill="#3B7D73" stroke="#1E4B45" stroke-width="1.5" stroke-dasharray="3 2"/>
      <circle cx="30" cy="40" r="6" fill="#FFCF33" stroke="#432711" stroke-width="1.8"/>
    </svg>`;
  }
  return `<svg class="kup-s-intro-svg" viewBox="0 0 100 84" aria-hidden="true">
    <rect x="14" y="12" width="72" height="18" rx="6" fill="#EFF6FF" stroke="#3B82F6" stroke-width="2"/>
    <text x="28" y="25" font-size="11" font-weight="700" fill="#1E3A8A">↑ ×2</text>
    <rect x="14" y="34" width="72" height="18" rx="6" fill="#DCFCE7" stroke="#22C55E" stroke-width="2"/>
    <text x="28" y="47" font-size="11" font-weight="700" fill="#14532D">→ ×1</text>
    <rect x="14" y="56" width="72" height="18" rx="6" fill="#FEF3C7" stroke="#D97706" stroke-width="2"/>
    <text x="24" y="69" font-size="10" font-weight="700" fill="#78350F">Yüz Değiştir</text>
  </svg>`;
}

export function renderSurpriseIntroCard(mode: SurpriseModeId): string {
  if (mode === 'EASY_SURPRISE_MISSING_SEAL') {
    return `
      <div class="kup-s-intro-card">
        <span class="kup-s-badge">Sürpriz Bölüm</span>
        ${renderSurpriseIllustration(mode)}
        <h3 class="kup-s-title">Kayıp Mühür</h3>
        <p class="kup-s-desc">Altı mührün yerini dikkatlice incele. Biri kaybolacak. Onu bulup yerine geri getir!</p>
        <button type="button" class="kup-bubble-btn is-primary kup-s-start-btn" data-surprise-start>Başla</button>
      </div>
    `;
  }
  if (mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH') {
    return `
      <div class="kup-s-intro-card">
        <span class="kup-s-badge">Sürpriz Bölüm</span>
        ${renderSurpriseIllustration(mode)}
        <h3 class="kup-s-title">Görünmeyen Yol</h3>
        <p class="kup-s-desc">Işıklı yolu dikkatlice izle. Işık söndüğünde hafızana güven!</p>
        <button type="button" class="kup-bubble-btn is-primary kup-s-start-btn" data-surprise-start>Başla</button>
      </div>
    `;
  }
  return `
    <div class="kup-s-intro-card">
      <span class="kup-s-badge">Sürpriz Bölüm</span>
      ${renderSurpriseIllustration(mode)}
      <h3 class="kup-s-title">Planla ve Çalıştır</h3>
      <p class="kup-s-desc">Kâşife gideceği yolu sen tarif et. Komutlarını sırala, çalıştır ve sonucu izle!</p>
      <div class="kup-s-sample">
        <span>Yukarı 2</span> · <span>Sağa 1</span> · <span>Yüz Değiştir</span>
      </div>
      <button type="button" class="kup-bubble-btn is-primary kup-s-start-btn" data-surprise-start>Planlamaya Başla</button>
    </div>
  `;
}

export function renderMissingSealQuizCard(
  options: readonly { sealId: SealId; label: string; isCorrect: boolean }[],
  wrongPicked: ReadonlySet<SealId>,
  shakingId: SealId | null,
  showHintAfterTwoWrong: boolean,
  hintText: string | null
): string {
  return `
    <div class="kup-quiz-head">
      <span class="kup-quiz-tag">Kayıp Mühür</span>
    </div>
    <p class="kup-quiz-prompt">Bir mühür kayboldu! Hangisi?</p>
    <div class="kup-quiz-options">
      ${options
        .map((opt) => {
          const isWrong = wrongPicked.has(opt.sealId);
          const isShaking = shakingId === opt.sealId;
          return `
            <button
              type="button"
              class="kup-quiz-opt-btn ${isWrong ? 'is-wrong-tried' : ''} ${isShaking ? 'is-shaking' : ''}"
              data-missing-opt="${opt.sealId}"
            >
              ${renderQuizSealSvg(opt.sealId)}
              <span>${opt.label}</span>
            </button>
          `;
        })
        .join('')}
    </div>
    ${
      showHintAfterTwoWrong
        ? `<div class="kup-quiz-feedback is-warn">
            <span class="kup-quiz-fb-badge">i</span>
            <span>${hintText ?? 'Küpün altı yüzündeki mühürleri tekrar hatırla.'}</span>
          </div>`
        : ''
    }
  `;
}

export interface CommandPanelState {
  blocks: readonly CommandBlock[];
  selectedIdx: number | null;
  activeBlockIdx: number | null;
  activeRepeatIdx: number | null;
  activeRepeatTotal: number | null;
  completedBlocks: number;
  errorBlockIdx: number | null;
  errorMsg: string | null;
  isRunning: boolean;
  isPaused: boolean;
  canUndo: boolean;
  maxBlocks: number;
}

export function renderCommandPanel(st: CommandPanelState): string {
  const locked = st.isRunning;
  const cmdBtns: CommandType[] = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'CHANGE_FACE'];

  const listMarkup =
    st.blocks.length === 0
      ? `<div class="kup-cmd-empty">Komut eklemek için yukarıdaki düğmelere dokun.</div>`
      : st.blocks
          .map((b, i) => {
            const num = String(i + 1).padStart(2, '0');
            const isSel = st.selectedIdx === i;
            const isAct = st.activeBlockIdx === i;
            const isErr = st.errorBlockIdx === i;
            const isDone = st.activeBlockIdx !== null && i < st.completedBlocks && !isErr;
            const cls = [
              'kup-cmd-row',
              isSel ? 'is-selected' : '',
              isAct ? 'is-active' : '',
              isErr ? 'is-error' : '',
              isDone ? 'is-done' : ''
            ]
              .filter(Boolean)
              .join(' ');

            const repLabel =
              b.type === 'CHANGE_FACE'
                ? ''
                : isAct && st.activeRepeatIdx !== null && st.activeRepeatTotal !== null
                  ? `<span class="kup-cmd-rep">${st.activeRepeatIdx}/${st.activeRepeatTotal}</span>`
                  : `<span class="kup-cmd-rep">×${b.repeat}</span>`;

            return `
              <div class="${cls}" data-cmd-select="${i}" role="listitem">
                <span class="kup-cmd-num">${num}</span>
                ${renderCommandIconSvg(b.type)}
                <span class="kup-cmd-name">${COMMAND_LABELS_TR[b.type]}</span>
                ${repLabel}
                ${isDone ? '<span class="kup-cmd-check" aria-label="Tamamlandı">✓</span>' : ''}
                ${
                  !locked
                    ? `<div class="kup-cmd-row-ctrls">
                        ${
                          b.type !== 'CHANGE_FACE'
                            ? `<button type="button" class="kup-mini-btn" data-cmd-dec="${i}" ${b.repeat <= 1 ? 'disabled' : ''} aria-label="Tekrar azalt">−</button>
                               <button type="button" class="kup-mini-btn" data-cmd-inc="${i}" ${b.repeat >= MAX_COMMAND_REPEAT ? 'disabled' : ''} aria-label="Tekrar artır">+</button>`
                            : ''
                        }
                        <button type="button" class="kup-mini-btn" data-cmd-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Yukarı taşı">↑</button>
                        <button type="button" class="kup-mini-btn" data-cmd-down="${i}" ${i === st.blocks.length - 1 ? 'disabled' : ''} aria-label="Aşağı taşı">↓</button>
                        <button type="button" class="kup-mini-btn is-del" data-cmd-del="${i}" aria-label="Sil">×</button>
                      </div>`
                    : ''
                }
              </div>
            `;
          })
          .join('');

  return `
    <div class="kup-cmd-head">
      <strong class="kup-cmd-title">PLANIM</strong>
      <span class="kup-cmd-count">${st.blocks.length} / ${st.maxBlocks || MAX_COMMAND_BLOCKS}</span>
    </div>

    <div class="kup-cmd-palette" aria-label="Komut ekle">
      ${cmdBtns
        .map(
          (t) => `
        <button
          type="button"
          class="kup-cmd-add-btn ${t === 'CHANGE_FACE' ? 'is-face' : ''}"
          data-cmd-add="${t}"
          ${locked ? 'disabled' : ''}
          title="${COMMAND_LABELS_TR[t]}"
        >
          ${renderCommandIconSvg(t)}
          <span>${t === 'CHANGE_FACE' ? 'Yüz' : COMMAND_LABELS_TR[t]}</span>
        </button>`
        )
        .join('')}
    </div>

    <div class="kup-cmd-list" data-cmd-list role="list">${listMarkup}</div>

    ${
      st.errorMsg
        ? `<div class="kup-cmd-err-box">
            <span>${st.errorMsg}</span>
            <div class="kup-cmd-err-actions">
              <button type="button" class="kup-bubble-btn is-primary" data-cmd-edit-retry>Planımı Düzenle</button>
              <button type="button" class="kup-bubble-btn" data-cmd-run>Yeniden Çalıştır</button>
            </div>
          </div>`
        : ''
    }

    <div class="kup-cmd-controls">
      <button type="button" class="kup-ctrl-btn is-run" data-cmd-run ${st.blocks.length === 0 || (st.isRunning && !st.isPaused) ? 'disabled' : ''}>Çalıştır</button>
      <button type="button" class="kup-ctrl-btn" data-cmd-step ${st.blocks.length === 0 || (st.isRunning && !st.isPaused) ? 'disabled' : ''}>Adım Adım</button>
      <button type="button" class="kup-ctrl-btn" data-cmd-stop ${!st.isRunning && !st.isPaused ? 'disabled' : ''}>Durdur</button>
      <button type="button" class="kup-ctrl-btn" data-cmd-undo ${locked || !st.canUndo ? 'disabled' : ''}>Geri Al</button>
      <button type="button" class="kup-ctrl-btn" data-cmd-clear ${locked || st.blocks.length === 0 ? 'disabled' : ''}>Temizle</button>
    </div>
  `;
}
