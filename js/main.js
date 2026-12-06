import { createScene } from './scene.js';

const slides = [...document.querySelectorAll('.slide')];
const total = slides.length;
const counter = document.querySelector('[data-counter]');
const bar = document.querySelector('[data-bar]');
const dots = document.querySelector('[data-dots]');
const notesPanel = document.querySelector('[data-notes]');
const notesWho = document.querySelector('[data-notes-who]');
const notesText = document.querySelector('[data-notes-text]');
let index = 0;
let scene = null;

try {
  scene = createScene(document.getElementById('scene'));
} catch (err) {
  document.body.classList.add('no-webgl');
  console.warn('WebGL indisponible, repli sans scène 3D.', err);
}

slides.forEach((slide, i) => {
  slide.querySelectorAll('[data-r]').forEach((el, n) => el.style.setProperty('--i', n));
  const dot = document.createElement('button');
  dot.type = 'button';
  dot.className = 'dot';
  dot.setAttribute('aria-label', `Aller à la slide ${i + 1}`);
  dot.addEventListener('click', () => go(i));
  dots.appendChild(dot);
});

function go(next) {
  index = Math.min(total - 1, Math.max(0, next));
  slides.forEach((slide, i) => {
    slide.classList.toggle('active', i === index);
    slide.setAttribute('aria-hidden', i === index ? 'false' : 'true');
  });
  [...dots.children].forEach((dot, i) => dot.classList.toggle('on', i === index));
  const current = slides[index];
  const { cam, mode, side } = current.dataset;
  if (scene) scene.setState(cam, mode, side);
  counter.textContent = `${index + 1} / ${total}`;
  const note = current.querySelector('.notes');
  notesWho.textContent = `Intervenant ${current.dataset.speaker} · ${current.dataset.time}`;
  notesText.textContent = note ? note.textContent : '';
  bar.style.transform = `scaleX(${(index + 1) / total})`;
  history.replaceState(null, '', `#${index + 1}`);
}

const next = () => go(index + 1);
const prev = () => go(index - 1);

document.querySelector('[data-next]').addEventListener('click', next);
document.querySelector('[data-prev]').addEventListener('click', prev);

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  switch (e.key) {
    case 'ArrowRight': case 'PageDown': case ' ': case 'Enter': e.preventDefault(); next(); break;
    case 'ArrowLeft': case 'PageUp': case 'Backspace': e.preventDefault(); prev(); break;
    case 'Home': go(0); break;
    case 'End': go(total - 1); break;
    case 'n': case 'N': notesPanel.hidden = !notesPanel.hidden; break;
    case 'f': case 'F':
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.();
      break;
    default:
  }
});

let touchX = null;
window.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
window.addEventListener('touchend', (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  touchX = null;
  if (Math.abs(dx) > 60) (dx < 0 ? next : prev)();
}, { passive: true });

const start = parseInt(location.hash.slice(1), 10);
go(Number.isNaN(start) ? 0 : start - 1);
