import { SEAL_COLORS, SEAL_LABELS_TR } from './difficulty_config';
import { TURN_META } from './rotation_quiz';
import type {
  DebugSnapshot,
  DifficultyLevel,
  LevelStatus,
  MentalRotationQuestion,
  SealId,
  SealStatus
} from './types';

export const SEAL_ORDER: readonly { id: SealId; label: string }[] = [
  { id: 'star', label: 'Yıldız' },
  { id: 'moon', label: 'Ay' },
  { id: 'drop', label: 'Damla' },
  { id: 'flame', label: 'Alev' },
  { id: 'leaf', label: 'Yaprak' },
  { id: 'crystal', label: 'Kristal' }
];

function renderSealShapePaths(id: SealId, fill: string, stroke: string, sw: string): string {
  switch (id) {
    case 'star':
      return `<path d="M16 4 L19.6 11.4 L27.8 12.6 L21.8 18.4 L23.3 26.5 L16 22.7 L8.7 26.5 L10.2 18.4 L4.2 12.6 L12.4 11.4 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    case 'moon':
      return `<path d="M21.5 22.5 A9.5 9.5 0 1 1 17 5.6 A7.6 7.6 0 1 0 21.5 22.5 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    case 'drop':
      return `<path d="M16 4 C16 4 7 14 7 20 A9 9 0 0 0 25 20 C25 14 16 4 16 4 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    case 'flame':
      return `<path d="M16.5 4 C20 9 24.5 14 23.5 21 C22.5 26 19 28 15.5 28 C11 28 8 24.5 8 20 C8 15.5 11 12.5 13 10.5 C12.8 13.2 14.2 14 14.2 14 C13.8 10 14.5 6.8 16.5 4 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    case 'leaf':
      return `<path d="M25.5 6.5 C14 5.5 6.5 13 7 25 C19 25.5 26.5 18 25.5 6.5 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
        <path d="M8.5 23.5 Q15.5 16.5 23 9" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'crystal':
      return `<polygon points="16,4 25.5,14 16,28 6.5,14" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
        <path d="M6.5 14 H25.5 M16 4 L12.5 14 L16 28 L19.5 14 Z" fill="none" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round" opacity="0.65"/>`;
  }
}

/** Crisp inline SVG seal icon for HUD, never relying on color alone (check/lock badges + outlines) */
export function renderHudSealSvg(
  id: SealId,
  status: SealStatus = 'INACTIVE',
  hideIdentity = false
): string {
  const effective: SealStatus = hideIdentity && status === 'ACTIVE' ? 'INACTIVE' : status;
  const color = SEAL_COLORS[id];
  const label = SEAL_LABELS_TR[id];

  let fill = 'none';
  let stroke = '#8A96A8';
  let sw = '1.8';
  let badge = '';

  if (effective === 'ACTIVE') {
    fill = color;
    stroke = '#432711';
    sw = '2.1';
  } else if (effective === 'COLLECTED') {
    fill = color;
    stroke = '#15803D';
    sw = '2.0';
    badge = `
      <circle cx="25" cy="25" r="6.5" fill="#22C55E" stroke="#FFFFFF" stroke-width="1.4"/>
      <path d="M22.2 25.1 L24.2 27.1 L28 22.8" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    `;
  } else if (effective === 'LOCKED') {
    fill = '#E2E8F0';
    stroke = '#64748B';
    sw = '1.8';
    badge = `
      <circle cx="25" cy="25" r="6.5" fill="#64748B" stroke="#FFFFFF" stroke-width="1.4"/>
      <path d="M23.2 24.4 V23.1 A1.8 1.8 0 0 1 26.8 23.1 V24.4" fill="none" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round"/>
      <rect x="22.1" y="24.4" width="5.8" height="4.2" rx="1" fill="#FFFFFF"/>
    `;
  }

  const cls =
    effective === 'ACTIVE'
      ? 'is-active'
      : effective === 'COLLECTED'
        ? 'is-collected'
        : effective === 'LOCKED'
          ? 'is-locked'
          : 'is-inactive';

  const titleText =
    effective === 'ACTIVE'
      ? `${label} (Aktif hedef)`
      : effective === 'COLLECTED'
        ? `${label} (Toplandı)`
        : effective === 'LOCKED'
          ? `${label} (Sırası bekleniyor)`
          : `${label}`;

  return `<span class="kup-seal-chip ${cls}" title="${titleText}" aria-label="${titleText}">
    <svg class="kup-seal-svg ${cls}" viewBox="0 0 32 32" aria-hidden="true">
      ${renderSealShapePaths(id, fill, stroke, sw)}
      ${badge}
    </svg>
  </span>`;
}

/** Compact inline seal icon used inside quiz options */
export function renderQuizSealSvg(id: SealId): string {
  return `<svg class="kup-quiz-seal-svg" viewBox="0 0 32 32" aria-hidden="true">
    ${renderSealShapePaths(id, SEAL_COLORS[id], '#432711', '2.1')}
  </svg>`;
}

/** Small blue isometric cube level track reflecting live in-memory progression */
export function renderKupGemTrack(
  statuses: readonly LevelStatus[] = ['active', 'locked', 'locked', 'locked', 'surprise'],
  currentIdx = 0,
  surpriseUnlocked = false,
  surpriseJustUnlocked = false
): string {
  const renderCubeBtn = (label: string, state: LevelStatus, idx: number, uid: string) => {
    const isSurprise = idx === 4;
    const isCurrent = idx === currentIdx && (!isSurprise || surpriseUnlocked);
    let topFill = '#EFF6FF';
    let leftFill = '#DBEAFE';
    let rightFill = '#BFDBFE';
    let stroke = '#93C5FD';
    let textFill = '#64748B';
    let checkOverlay = '';

    if (state === 'completed') {
      topFill = '#BBF7D0';
      leftFill = '#4ADE80';
      rightFill = '#22C55E';
      stroke = '#15803D';
      textFill = '#FFFFFF';
      checkOverlay = `<circle cx="48" cy="14" r="9" fill="#16A34A" stroke="#FFFFFF" stroke-width="2"/><path d="M44 14.2 L46.8 17 L52.2 11.4" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (isSurprise && !surpriseUnlocked) {
      topFill = '#F1F5F9';
      leftFill = '#E2E8F0';
      rightFill = '#CBD5E1';
      stroke = '#94A3B8';
      textFill = '#64748B';
    } else if (isSurprise && surpriseUnlocked) {
      topFill = '#FEF08A';
      leftFill = '#38BDF8';
      rightFill = '#0284C7';
      stroke = '#1D4ED8';
      textFill = '#FFFFFF';
    } else if (isCurrent || state === 'active') {
      topFill = '#9BC4FA';
      leftFill = '#5A9BF5';
      rightFill = '#2D6CDF';
      stroke = '#1D4ED8';
      textFill = '#FFFFFF';
    }

    const disabled = !isSurprise && state === 'locked';
    const extraCls = isSurprise
      ? surpriseUnlocked
        ? `is-surprise-unlocked ${surpriseJustUnlocked ? 'is-unlocking' : ''}`
        : 'is-surprise-locked'
      : '';
    const cls = `${isCurrent ? 'is-current' : `is-${state}`} ${extraCls}`;

    return `
      <button
        type="button"
        class="kup-gem-btn ${cls}"
        data-level-btn="${idx}"
        ${isCurrent ? 'aria-current="step"' : ''}
        ${disabled ? 'disabled aria-disabled="true"' : ''}
        aria-label="${
          isSurprise
            ? surpriseUnlocked
              ? 'Sürpriz bölüm (Açık)'
              : 'Sürpriz bölüm (Kilitli)'
            : `Bölüm ${label}`
        }"
      >
        <svg class="kup-gem-svg" viewBox="0 0 64 64" aria-hidden="true">
          <defs>
            <linearGradient id="kupCubeLeft-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${leftFill}"/>
              <stop offset="100%" stop-color="${rightFill}"/>
            </linearGradient>
          </defs>
          <polygon points="32,8 54,20 32,32 10,20" fill="${topFill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
          <polygon points="10,20 32,32 32,56 10,44" fill="url(#kupCubeLeft-${uid})" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
          <polygon points="54,20 32,32 32,56 54,44" fill="${rightFill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
          <polyline points="12,20 32,31 52,20" fill="none" stroke="#FFFFFF" stroke-width="1.4" opacity="0.68" stroke-linecap="round"/>
          <text x="32" y="34" text-anchor="middle" dominant-baseline="middle" font-size="18" font-weight="800" fill="${textFill}" stroke="${isCurrent || state === 'active' || state === 'completed' ? '#1E3A8A' : 'none'}" stroke-width="${isCurrent || state === 'active' || state === 'completed' ? '0.6' : '0'}">${label}</text>
          ${checkOverlay}
        </svg>
      </button>
    `;
  };

  const link = `
    <svg class="kup-gem-link" viewBox="0 0 36 22" aria-hidden="true">
      <path d="M 0 11 L 36 11" fill="none" stroke="#93C5FD" stroke-width="4" stroke-linecap="round" opacity="0.72"/>
      <path d="M 0 11 L 36 11" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="4 6" opacity="0.85"/>
    </svg>
  `;

  return `
    ${renderCubeBtn('1', statuses[0] ?? 'active', 0, '1')}${link}
    ${renderCubeBtn('2', statuses[1] ?? 'locked', 1, '2')}${link}
    ${renderCubeBtn('3', statuses[2] ?? 'locked', 2, '3')}${link}
    ${renderCubeBtn('4', statuses[3] ?? 'locked', 3, '4')}${link}
    <div class="kup-surprise-group">
      ${renderCubeBtn('?', statuses[4] ?? 'surprise', 4, 's')}
      <span class="kup-surprise-label">Sürpriz<br/>bölüm</span>
    </div>
  `;
}

/** Compact non-fullscreen mental rotation question card keeping the cube visible */
export function renderQuizCardContent(
  question: MentalRotationQuestion,
  feedback: { correct: boolean; message: string } | null
): string {
  const arrowsMarkup =
    question.turns.length > 0
      ? `<div class="kup-quiz-turns">
          ${question.turns
            .map((t, i) => {
              const m = TURN_META[t];
              return `<span class="kup-turn-chip"><span class="kup-turn-arrow">${m.arrow}</span> ${m.hintShort}</span>${
                i < question.turns.length - 1 ? '<span class="kup-turn-sep">→</span>' : ''
              }`;
            })
            .join('')}
        </div>`
      : '';

  const contextMarkup = question.contextSeal
    ? `<div class="kup-quiz-ctx">
        ${renderQuizSealSvg(question.contextSeal)}
        <span>${question.contextLabel ?? SEAL_LABELS_TR[question.contextSeal]}</span>
      </div>`
    : '';

  const optionsMarkup = !feedback
    ? `<div class="kup-quiz-options">
        ${question.options
          .map(
            (opt) => `
          <button type="button" class="kup-quiz-opt-btn" data-quiz-option="${opt.id}">
            ${opt.sealId ? renderQuizSealSvg(opt.sealId) : ''}
            <span>${opt.label}</span>
          </button>`
          )
          .join('')}
      </div>`
    : `<div class="kup-quiz-feedback ${feedback.correct ? 'is-ok' : 'is-warn'}">
        <span class="kup-quiz-fb-badge">${feedback.correct ? '✓' : 'i'}</span>
        <span>${feedback.message}</span>
      </div>
      <div class="kup-quiz-fb-actions">
        <button type="button" class="kup-bubble-btn is-primary" data-quiz-continue>Devam Et</button>
      </div>`;

  return `
    <div class="kup-quiz-head">
      <span class="kup-quiz-tag">Zihinsel Döndürme</span>
      ${contextMarkup}
    </div>
    <p class="kup-quiz-prompt">${question.prompt}</p>
    ${arrowsMarkup}
    ${optionsMarkup}
  `;
}

export function renderDebugPanelContent(snap: DebugSnapshot): string {
  const diffLabel = (d: DifficultyLevel) =>
    d === 'kolay' ? 'Kolay' : d === 'orta' ? 'Orta' : 'Zor';

  return `
    <div class="kup-debug-head">
      <strong>KÜP Debug (F3)</strong>
      <label class="kup-debug-toggle">
        <input type="checkbox" data-debug-unlimited ${snap.unlimitedTurns ? 'checked' : ''} />
        <span>Sınırsız hak</span>
      </label>
    </div>
    <div class="kup-debug-grid">
      <span>Durum:</span><b>${snap.gameState}</b>
      <span>Zorluk / Bölüm:</span><b>${diffLabel(snap.difficulty)} / ${snap.levelId}</b>
      <span>Görev:</span><b>${snap.missionType}</b>
      <span>Hedef mühür:</span><b>${snap.targetSeals.join(', ')}</b>
      <span>Toplanan:</span><b>${snap.collectedSeals.length ? snap.collectedSeals.join(', ') : '-'}</b>
      <span>Sıradaki:</span><b>${snap.nextTargetSeal ?? '-'}</b>
      <span>Seed / Grid:</span><b>${snap.seed} / ${snap.gridSize}×${snap.gridSize}</b>
      <span>Aktif / Konum:</span><b>${snap.activeFace} (${snap.explorer.col},${snap.explorer.row})</b>
      <span>Min / Kalan dönüş:</span><b>${snap.minimumRotations} / ${snap.unlimitedTurns ? '∞' : `${snap.turnsLeft}/${snap.maxTurns}`}</b>
      <span>Kalan min dönüş:</span><b>${Number.isFinite(snap.remainingMinRotations) ? snap.remainingMinRotations : '∞'}</b>
      <span>İnceleme:</span><b>${snap.inspectionCount} / ${Number.isFinite(snap.inspectionLimit) ? snap.inspectionLimit : '∞'}</b>
      <span>İpucu kalan:</span><b>${Number.isFinite(snap.hintLimit) ? `${snap.remainingHints}/${snap.hintLimit}` : '∞'}</b>
      <span>Soru / Doğru:</span><b>${snap.questionCount} / ${snap.correctAnswers}</b>
      <span>Çıkmaz / Aktif kenar:</span><b>${snap.deadEndCount} / ${snap.activeEdgeCount}/12</b>
      <span>Doğrulama:</span><b class="${snap.validationValid ? 'is-ok' : 'is-err'}">${snap.validationValid ? 'GEÇERLİ' : 'HATALI'} (${snap.attempts}d)</b>
      <span>Yedek / Süre:</span><b>${snap.usedFallback ? 'EVET' : 'Hayır'} / ${snap.generationTimeMs.toFixed(1)}ms</b>
      <span>FPS / Draw:</span><b>${snap.fps} / ${snap.drawCalls}</b>
    </div>
    <div class="kup-debug-actions">
      <button type="button" class="kup-debug-btn" data-debug-diff="kolay">Kolay</button>
      <button type="button" class="kup-debug-btn" data-debug-diff="orta">Orta</button>
      <button type="button" class="kup-debug-btn" data-debug-diff="zor">Zor</button>
    </div>
    <div class="kup-debug-actions">
      <button type="button" class="kup-debug-btn" data-debug-lvl="0">B1</button>
      <button type="button" class="kup-debug-btn" data-debug-lvl="1">B2</button>
      <button type="button" class="kup-debug-btn" data-debug-lvl="2">B3</button>
      <button type="button" class="kup-debug-btn" data-debug-lvl="3">B4</button>
      <button type="button" class="kup-debug-btn" data-debug-quiz>Soru Test</button>
    </div>
    <div class="kup-debug-actions">
      <button type="button" class="kup-debug-btn" data-debug-unlock-s>Sürpriz Aç</button>
      <button type="button" class="kup-debug-btn" data-debug-surprise="kolay">K-Sürpriz</button>
      <button type="button" class="kup-debug-btn" data-debug-surprise="orta">O-Sürpriz</button>
      <button type="button" class="kup-debug-btn" data-debug-surprise="zor">Z-Sürpriz</button>
    </div>
    <div class="kup-debug-actions">
      <button type="button" class="kup-debug-btn" data-debug-new>Yeni Görev</button>
      <button type="button" class="kup-debug-btn" data-debug-replay-preview>Önizleme</button>
      <button type="button" class="kup-debug-btn" data-debug-validate>Doğrula</button>
      <button type="button" class="kup-debug-btn" data-debug-solution>Çözüm</button>
    </div>
    <div class="kup-debug-seed-row">
      <input type="number" class="kup-debug-input" data-debug-seed-input value="${snap.seed}" aria-label="Seed değeri" />
      <button type="button" class="kup-debug-btn" data-debug-apply-seed>Seed Üret</button>
    </div>
    ${
      snap.solutionSummary
        ? `<div class="kup-debug-solution" data-debug-solution-out>${snap.solutionSummary}</div>`
        : ''
    }
    ${
      snap.validationErrors.length > 0
        ? `<div class="kup-debug-errors">${snap.validationErrors.join(' • ')}</div>`
        : ''
    }
  `;
}
