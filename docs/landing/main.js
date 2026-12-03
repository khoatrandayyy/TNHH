const sections = [...document.querySelectorAll('main > section')];
const links = [...document.querySelectorAll('.nav nav a')];

// Mục đang xem được tô trên thanh điều hướng.
function current() {
  const middle = window.scrollY + window.innerHeight / 2;
  return Math.max(0, sections.findLastIndex((s) => s.offsetTop <= middle));
}
function mark() {
  const id = sections[current()].id;
  links.forEach((a) => a.setAttribute('aria-current', String(a.hash === `#${id}`)));
}
window.addEventListener('scroll', mark, { passive: true });

// ← → hoặc PageUp / PageDown để chuyển mục khi thuyết trình.
window.addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
  if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  sections[Math.min(sections.length - 1, Math.max(0, current() + step))].scrollIntoView();
});

// Thu phóng sơ đồ cho vừa bề ngang và phần cao còn lại của màn hình.
const stage = document.getElementById('stage');
const box = stage.parentElement;
function fit() {
  box.style.width = '100%';
  const zoom = Number(getComputedStyle(box.parentElement).zoom) || 1;
  const room = (window.innerHeight - 68) / zoom - 250; // trừ thanh điều hướng, tiêu đề, chú thích, dải công cụ
  const scale = Math.min(box.clientWidth / 1200, Math.max(room, 300) / 520, 1.35);
  stage.style.transform = `scale(${scale})`;
  box.style.width = `${1200 * scale}px`;
  box.style.height = `${520 * scale}px`;
}
window.addEventListener('resize', () => { fit(); mark(); });

// Rê chuột, focus hoặc bấm vào một khối: sáng đường nối và hiện vai trò.
const nodes = [...stage.querySelectorAll('.node')];
const wires = [...stage.querySelectorAll('.wire')];
const info = document.getElementById('info');
const hint = info.textContent;
function show(node) {
  const id = node?.dataset.node;
  stage.classList.toggle('focus', Boolean(node));
  const linked = new Set();
  wires.forEach((w) => {
    const ends = w.dataset.ends.split(' ');
    const hit = ends.includes(id);
    w.classList.toggle('hit', hit);
    if (hit) ends.forEach((x) => linked.add(x));
  });
  nodes.forEach((n) => {
    n.classList.toggle('on', n === node);
    n.classList.toggle('linked', linked.has(n.dataset.node));
  });
  info.textContent = node ? node.dataset.info : hint;
}
nodes.forEach((n) => {
  n.addEventListener('mouseenter', () => show(n));
  n.addEventListener('focus', () => show(n));
  n.addEventListener('click', () => show(n));
  n.addEventListener('mouseleave', () => show(null));
  n.addEventListener('blur', () => show(null));
});

fit();
mark();
