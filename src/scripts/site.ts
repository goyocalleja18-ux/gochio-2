// Comportamiento común. Sin librerías: todo cabe en unos pocos KB.
import { initCart } from './cart';
import { enviar } from './api';
import { initTienda } from './tienda';

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Animaciones al hacer scroll: un poco de scroll las dispara y se reproducen enteras, una vez. */
function reveals() {
  const els = document.querySelectorAll<HTMLElement>('[data-reveal], .lines, [data-play]');
  if (reduce || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        el.classList.add('in');
        el.dispatchEvent(new CustomEvent('play'));
        io.unobserve(el);
      }
    },
    { rootMargin: '0px 0px -12% 0px', threshold: 0.12 },
  );
  els.forEach((el) => io.observe(el));
}

/* Cabecera: se vuelve sólida al bajar; menú móvil accesible. */
function header() {
  const h = document.querySelector<HTMLElement>('[data-header]');
  if (!h) return;
  const onScroll = () => h.toggleAttribute('data-scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const btn = h.querySelector<HTMLButtonElement>('[data-menu-btn]');
  const panel = document.querySelector<HTMLDialogElement>('[data-menu-panel]');
  if (!btn || !panel) return;
  // «Atrás» en el móvil cierra el menú: al abrirlo se apunta un paso en el historial.
  const cerrar = () => { if (panel.open) panel.close(); };
  btn.addEventListener('click', () => {
    panel.showModal();
    panel.focus(); // no en el logo, que saldría con recuadro
    document.documentElement.setAttribute('data-menu', '');
    history.pushState({ menu: true }, '');
  });
  // También salta con Escape.
  panel.addEventListener('close', () => {
    document.documentElement.removeAttribute('data-menu');
    if (history.state?.menu) history.back();
  });
  window.addEventListener('popstate', cerrar);
  panel.querySelector('[data-menu-close]')!.addEventListener('click', cerrar);
  panel.addEventListener('click', (e) => {
    if (e.target === panel) { cerrar(); return; } // fuera del panel
    const a = (e.target as Element).closest('a');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    // Ocupa el paso del menú: volver atrás desde la página nueva lleva aquí de una vez.
    e.preventDefault();
    location.replace(a.href);
  });
  // Al volver a esta página, el menú no se queda abierto.
  window.addEventListener('pageshow', cerrar);
  window.matchMedia('(min-width: 960px)').addEventListener('change', cerrar);
}

/* Formularios: validación clara y envío a nuestro servidor. */
function forms() {
  document.querySelectorAll<HTMLFormElement>('form[data-form]').forEach((form) => {
    const msg = form.querySelector<HTMLElement>('[data-msg]');
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    form.setAttribute('novalidate', '');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let firstBad: HTMLElement | null = null;
      form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select').forEach((el) => {
        if (el.type === 'hidden' || el.name === '_gotcha') return;
        const ok = el.checkValidity();
        el.setAttribute('aria-invalid', String(!ok));
        if (!ok && !firstBad) firstBad = el;
      });
      if (firstBad) {
        if (msg) {
          msg.dataset.state = 'error';
          const bad = firstBad as HTMLInputElement;
          msg.textContent =
            bad.type === 'checkbox'
              ? 'Falta marcar la casilla obligatoria.'
              : bad.type === 'email'
                ? 'Revisa el email: parece que le falta algo.'
                : 'Falta un dato obligatorio. Revisa los campos marcados.';
        }
        (firstBad as HTMLElement).focus();
        return;
      }
      if (submit) {
        submit.disabled = true;
        submit.dataset.label = submit.textContent || '';
        submit.textContent = 'Enviando…';
      }
      try {
        const r = await enviar('formulario', Object.fromEntries(new FormData(form)));
        if (!r.ok) throw new Error(r.data.error);
        const done = form.dataset.done || 'Recibido. Te escribimos pronto.';
        if (msg) {
          msg.dataset.state = 'ok';
          msg.textContent = done;
        }
        form.reset();
        form.dispatchEvent(new CustomEvent('sent'));
      } catch (e) {
        if (msg) {
          msg.dataset.state = 'error';
          msg.textContent = (e as Error).message;
        }
      } finally {
        if (submit) {
          submit.disabled = false;
          submit.textContent = submit.dataset.label || 'Enviar';
        }
      }
    });
    form.addEventListener('input', (e) => {
      const t = e.target as HTMLElement;
      if (t.getAttribute('aria-invalid') === 'true' && (t as HTMLInputElement).checkValidity()) t.setAttribute('aria-invalid', 'false');
    });
  });
}

/* Elegir por actividad: respuesta inmediata, sin recargar. */
function chooser() {
  document.querySelectorAll<HTMLElement>('[data-chooser]').forEach((root) => {
    const buttons = root.querySelectorAll<HTMLButtonElement>('[data-act]');
    const panels = root.querySelectorAll<HTMLElement>('[data-answer]');
    const live = root.querySelector<HTMLElement>('[data-live]');
    buttons.forEach((b) =>
      b.addEventListener('click', () => {
        buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        panels.forEach((p) => {
          const show = p.dataset.answer === b.dataset.act;
          p.hidden = !show;
          if (show) {
            p.classList.remove('in');
            requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('in')));
          }
        });
        if (live) live.textContent = `${b.textContent?.trim()}: ${root.querySelector<HTMLElement>(`[data-answer="${b.dataset.act}"] [data-family-name]`)?.textContent ?? ''}`;
      }),
    );
  });
}

/* Simulador de lente: cambia el filtro sobre la misma escena. */
function lensSim() {
  document.querySelectorAll<HTMLElement>('[data-lens-sim]').forEach((root) => {
    const tabs = root.querySelectorAll<HTMLButtonElement>('[data-lens]');
    const caption = root.querySelector<HTMLElement>('[data-lens-caption]');
    tabs.forEach((t) =>
      t.addEventListener('click', () => {
        tabs.forEach((x) => x.setAttribute('aria-pressed', String(x === t)));
        root.style.setProperty('--lens-filter', t.dataset.filter || 'none');
        root.dataset.active = t.dataset.lens;
        if (caption) caption.textContent = t.dataset.caption || '';
      }),
    );
  });
}

reveals();
header();
forms();
chooser();
lensSim();
initCart();
initTienda();
