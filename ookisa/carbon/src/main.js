import { ITEMS, ITEM_MAP } from './items.js';
import { ComparisonStage } from './stage.js';
import { sound } from './audio.js';

const canvas = document.getElementById('stage-canvas');
const slotFirstBtn = document.getElementById('slot-first');
const slotSecondBtn = document.getElementById('slot-second');
const slotFirstImg = document.getElementById('slot-first-img');
const slotSecondImg = document.getElementById('slot-second-img');
const swapOrderBtn = document.getElementById('btn-swap-order');
const sameStackBtn = document.getElementById('btn-same-stack');
const perspBtns = Array.from(document.querySelectorAll('.persp-btn'));
const magicStarBtn = document.getElementById('btn-magic-star');
const replayBtn = document.getElementById('btn-replay');
const zoomBtn = document.getElementById('btn-zoom');
const soundBtn = document.getElementById('btn-sound');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');
const catBtns = Array.from(document.querySelectorAll('.cat-btn[data-cat]'));
const randomPairBtn = document.getElementById('btn-random-pair');
const itemTray = document.getElementById('item-tray');

let firstId = 'dome';
let secondId = 'adult';
let pendingFirstId = null; // When non-null, waiting for 2nd tap!
let activeCategory = 'all';
let thumbnails = {};
let openingTimers = [];
let hasUserActed = false;

const stage = new ComparisonStage(canvas, {
  onStageChange: ({ magicOn, flips }) => {
    magicStarBtn.classList.toggle('is-magic', magicOn);
    magicStarBtn.classList.toggle('is-reality', !magicOn);

    perspBtns.forEach((btn) => {
      const p = btn.dataset.persp;
      btn.classList.toggle('is-active', p === stage.perspective);
      const badge = btn.querySelector('.flip-sparkle');
      if (badge) {
        badge.hidden = !flips[p] || p === stage.perspective;
      }
    });
  }
});

function stopOpeningDemo() {
  if (hasUserActed) return;
  hasUserActed = true;
  for (const t of openingTimers) clearTimeout(t);
  openingTimers = [];
}

function updateSlotUI() {
  const showFirst = pendingFirstId || firstId;
  const showSecond = pendingFirstId ? secondId : secondId;

  slotFirstImg.src = thumbnails[showFirst] || '';
  slotSecondImg.src = thumbnails[showSecond] || '';

  slotFirstBtn.classList.toggle('waiting-next', false);
  slotSecondBtn.classList.toggle('waiting-next', Boolean(pendingFirstId));

  // Highlight cards in tray
  const cards = itemTray.querySelectorAll('.item-card');
  cards.forEach((card) => {
    const id = card.dataset.id;
    const isFirst = id === showFirst;
    const isSecond = !pendingFirstId && id === showSecond;
    card.classList.toggle('selected-both', isFirst && isSecond);
    card.classList.toggle('selected-first', isFirst && !isSecond);
    card.classList.toggle('selected-second', !isFirst && isSecond);
  });
}

function renderItemTray() {
  itemTray.innerHTML = '';
  const filtered = activeCategory === 'all'
    ? ITEMS
    : ITEMS.filter((it) => it.category === activeCategory);

  for (const item of filtered) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'item-card';
    btn.dataset.id = item.id;
    btn.title = item.kana;

    const img = document.createElement('img');
    img.src = thumbnails[item.id];
    img.alt = item.kana;
    btn.appendChild(img);

    btn.addEventListener('click', () => {
      stopOpeningDemo();
      handleItemTap(item.id);
    });
    itemTray.appendChild(btn);
  }
  updateSlotUI();
}

function handleItemTap(tappedId) {
  if (!pendingFirstId) {
    // 1st tap: lock in item #1 and pulse slot #2 invitingly!
    pendingFirstId = tappedId;
    sound.playSelect(0);
    updateSlotUI();
  } else {
    // 2nd tap: launch comparison immediately! (Includes Same x Same if tapped twice!)
    firstId = pendingFirstId;
    secondId = tappedId;
    pendingFirstId = null;
    sound.playSelect(1);
    zoomBtn.classList.remove('is-toggled');
    stage.loadComparison(firstId, secondId, stage.perspective, { isOpening: false });
    updateSlotUI();
  }
}

// Swap order (First <-> Second) in 1 tap to explore order branching!
swapOrderBtn.addEventListener('click', () => {
  stopOpeningDemo();
  pendingFirstId = null;
  const tmp = firstId;
  firstId = secondId;
  secondId = tmp;
  sound.playSelect(1);
  zoomBtn.classList.remove('is-toggled');
  stage.loadComparison(firstId, secondId, stage.perspective, { isOpening: false });
  updateSlotUI();
});

// Stack the same item on itself in 1 tap (e.g. 人×人, 水×水)!
sameStackBtn.addEventListener('click', () => {
  stopOpeningDemo();
  const target = pendingFirstId || firstId;
  pendingFirstId = null;
  firstId = target;
  secondId = target;
  sound.playSelect(1);
  zoomBtn.classList.remove('is-toggled');
  stage.loadComparison(firstId, secondId, stage.perspective, { isOpening: false });
  updateSlotUI();
});

slotFirstBtn.addEventListener('click', () => {
  stopOpeningDemo();
  pendingFirstId = firstId;
  sound.playSelect(0);
  updateSlotUI();
});

slotSecondBtn.addEventListener('click', () => {
  stopOpeningDemo();
  if (pendingFirstId) {
    // Tapping slot 2 while waiting completes with current slot 2 item
    firstId = pendingFirstId;
    pendingFirstId = null;
    sound.playSelect(1);
    stage.loadComparison(firstId, secondId, stage.perspective, { isOpening: false });
    updateSlotUI();
  }
});

// 4 Perspectives
perspBtns.forEach((btn, idx) => {
  btn.addEventListener('click', () => {
    stopOpeningDemo();
    pendingFirstId = null;
    const nextPersp = btn.dataset.persp;
    sound.playPerspectiveSwitch(idx);
    zoomBtn.classList.remove('is-toggled');
    stage.loadComparison(firstId, secondId, nextPersp, { isOpening: false });
    updateSlotUI();
  });
});

// Magic Star: Toggle Unreal <-> Reality!
magicStarBtn.addEventListener('click', () => {
  stopOpeningDemo();
  stage.toggleMagicReality();
});

// Replay / Fix button: If in Reality, rewinds & plays next reality variant; if in Magic, triggers Reality!
replayBtn.addEventListener('click', () => {
  stopOpeningDemo();
  if (!stage.magicOn) {
    stage.restoreMagic();
  } else {
    stage.loadComparison(firstId, secondId, stage.perspective, { isOpening: false });
  }
});

zoomBtn.addEventListener('click', () => {
  stopOpeningDemo();
  const active = stage.toggleZoomPeek();
  zoomBtn.classList.toggle('is-toggled', active);
});

soundBtn.addEventListener('click', () => {
  const nextMuted = !sound.muted;
  sound.setMuted(nextMuted);
  if (!nextMuted) sound.unlock();
  iconSoundOn.hidden = nextMuted;
  iconSoundOff.hidden = !nextMuted;
});

catBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    stopOpeningDemo();
    activeCategory = btn.dataset.cat;
    catBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
    renderItemTray();
  });
});

// Surprise Fun Pair button (curated mischievous & awe-inspiring combinations + random!)
const CURATED_SURPRISES = [
  ['adult', 'adult'],
  ['water', 'water'],
  ['whale', 'giraffe'],
  ['dome', 'girl'],
  ['elephant', 'strawberry'],
  ['pudding', 'pudding'],
  ['cat', 'water'],
  ['trex', 'bunny'],
  ['car', 'pillow'],
  ['tower', 'dome'],
  ['watermelon', 'soccer'],
  ['snowman', 'water'],
  ['bubble', 'cat']
];
let surpriseIdx = 0;

randomPairBtn.addEventListener('click', () => {
  stopOpeningDemo();
  pendingFirstId = null;
  if (surpriseIdx < CURATED_SURPRISES.length) {
    [firstId, secondId] = CURATED_SURPRISES[surpriseIdx++];
  } else {
    const a = ITEMS[Math.floor(Math.random() * ITEMS.length)].id;
    const b = ITEMS[Math.floor(Math.random() * ITEMS.length)].id;
    firstId = a;
    secondId = b;
  }
  // Auto-pick Width when Whale x Giraffe is chosen so the size-flip shines!
  const nextPersp = (firstId === 'whale' && secondId === 'giraffe') ? 'height' : stage.perspective;
  sound.playSelect(1);
  zoomBtn.classList.remove('is-toggled');
  stage.loadComparison(firstId, secondId, nextPersp, { isOpening: false });
  updateSlotUI();
});

canvas.addEventListener('pointerdown', () => {
  sound.unlock();
  stopOpeningDemo();
});

// Initialize 3D thumbnails, UI, and 60-second Opening Spectacle!
function init() {
  thumbnails = stage.generateItemThumbnails(ITEMS);
  renderItemTray();

  // Opening Hook (< 60s): Immediate giant Tokyo Dome vs 33 stacked Adults in Golden Hour -> Reality Collapse -> Water x Water Splash!
  firstId = 'dome';
  secondId = 'adult';
  updateSlotUI();
  stage.loadComparison('dome', 'adult', 'height', { isOpening: true });

  openingTimers.push(
    setTimeout(() => {
      if (!hasUserActed && stage.magicOn) {
        stage.triggerReality();
      }
    }, 3400),
    setTimeout(() => {
      if (!hasUserActed) {
        firstId = 'water';
        secondId = 'water';
        updateSlotUI();
        stage.loadComparison('water', 'water', 'height', { isOpening: false });
      }
    }, 9200),
    setTimeout(() => {
      if (!hasUserActed && stage.magicOn) {
        stage.triggerReality();
      }
    }, 12200),
    setTimeout(() => {
      if (!hasUserActed) {
        firstId = 'adult';
        secondId = 'adult';
        updateSlotUI();
        stage.loadComparison('adult', 'adult', 'height', { isOpening: false });
      }
    }, 17500),
    setTimeout(() => {
      if (!hasUserActed && stage.magicOn) {
        stage.triggerReality();
      }
    }, 20600)
  );

  function animate() {
    requestAnimationFrame(animate);
    stage.update();
  }
  animate();
}

init();
