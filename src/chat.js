// Chat frame: Wix's chat widget look, but messages and files are delivered by e-mail through our own Cloudflare
// Worker (worker/index.js). Visitors type a message, then leave name and e-mail address for the reply.
(() => {
  const ENDPOINT = 'https://chat.papier-restaurierung.workers.dev/';
  // Limits as in the Worker.
  const MAX_FILES_BYTES = 10 * 1024 * 1024;
  const MAX_FILES = 10;
  const FILE_TYPES = /\.(jpe?g|png|gif|webp|avif|heic|heif|tiff?|bmp|pdf|docx?|pptx?|xlsx?)$/i;
  const ACCENT = 'rgb(235, 186, 77)';
  const FONT = 'lato-light, HelveticaNeueW01-45Ligh';
  const variant = document.documentElement.dataset.variant;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const widget = $('[data-hook="chat-widget"]');
  const expanded = $('[data-hook="input-wrapper"]');
  const minimized = $('[data-hook="minimized-chat-wrapper"]');
  const list = $('#chat-messages-list');
  const input = $('[data-hook="input"]');
  const post = (msg) => parent.postMessage(msg, '*');

  // The captured open state still carries the focus ring of the live session.
  document.querySelectorAll('.focus-visible').forEach((el) => {
    el.classList.remove('focus-visible');
    el.removeAttribute('data-focus-visible-added');
  });

  // Desktop: minimized button <-> open panel (370x610). Like Wix, the closed frame is sized to the button as
  // rendered here: its width plus 10px left and 20px right, its height plus 10px (276x66 on Chrome/Linux).
  // Only the button's own size counts: it hangs on the frame's right edge, so its position depends on the frame.
  function closedSize() {
    const r = $('[data-hook="minimized-chat"]').getBoundingClientRect();
    return { type: 'chat-size', width: r.width + 30, height: r.height + 10 };
  }
  function setOpen(open) {
    if (variant === 'mobile') {
      if (!open) post({ type: 'chat-close' });
      return;
    }
    widget.classList.toggle('+6uur', open);
    expanded.style.display = open ? '' : 'none';
    minimized.style.display = open ? 'none' : '';
    post(open ? { type: 'chat-size', width: 370, height: 610 } : closedSize());
    if (open) focusRing(input);
  }
  // Wix focuses the input (desktop) or the close button (mobile) on opening, with its keyboard-focus ring.
  function focusRing(el) {
    el.classList.add('focus-visible');
    el.setAttribute('data-focus-visible-added', '');
    el.addEventListener('blur', () => {
      el.classList.remove('focus-visible');
      el.removeAttribute('data-focus-visible-added');
    }, { once: true });
    el.focus();
  }
  $('[data-hook="minimized-chat"]')?.addEventListener('click', () => setOpen(true));
  $('[data-hook="close-button"]').addEventListener('click', () => setOpen(false));
  addEventListener('message', (e) => { if (e.data?.type === 'chat-open') focusRing($('[data-hook="close-button"]')); });
  if (variant !== 'mobile') {
    // Until the styles are in (Safari may run this earlier) the size given in the page's HTML stays.
    const follow = () => new ResizeObserver(() => {
      if (!widget.classList.contains('+6uur')) post(closedSize());
    }).observe($('[data-hook="minimized-chat"]'));
    if (document.readyState === 'complete') follow(); else addEventListener('load', follow);
  }

  // Wix's CSS halves the phone chat in landscape. Neither the frame nor the page tells that reliably while the
  // keyboard is open (both get wider than tall), so ask the device.
  if (variant === 'mobile') {
    const fitZoom = () => {
      const type = parent.screen.orientation?.type;
      const landscape = type ? type.startsWith('landscape') : Math.abs(parent.orientation) === 90;
      widget.style.zoom = landscape ? 0.5 : 1;
    };
    fitZoom();
    addEventListener('resize', fitZoom);
  }

  // A tap (not a scroll) on a phone, handled before the browser reacts to it, so that the keyboard stays open.
  function onTap(el, handler) {
    let start = null;
    el.addEventListener('touchstart', (e) => { start = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
    el.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0];
      if (start && Math.hypot(t.clientX - start.clientX, t.clientY - start.clientY) < 10) handler(e);
      start = null;
    });
  }
  // Phone: the browser focuses fields itself (doing it by script is unreliable on iOS, e.g. after the file chooser
  // was open). The chat only makes room at that moment, before the keyboard slides in.
  if (variant === 'mobile') {
    const isField = (el) => el?.matches?.('textarea, input:not([type=file])');
    document.addEventListener('focusin', (e) => {
      if (!isField(e.target)) return;
      parent.chatKeyboard?.(true);
      showCurrent();
    });
    document.addEventListener('focusout', (e) => { if (!isField(e.relatedTarget)) parent.chatKeyboard?.(false); });
  }

  // ---------- delivery ----------
  async function deliver({ name, email, honey, message }) {
    const body = new FormData();
    body.append('name', name);
    body.append('email', email);
    body.append('_honey', honey || '');
    body.append('message', message);
    files.forEach((f) => body.append('file', f, f.name));
    const res = await fetch(ENDPOINT, { method: 'POST', body, signal: AbortSignal.timeout(files.length ? 120000 : 30000) });
    if (!res.ok) throw new Error(res.status);
  }

  // ---------- conversation ----------
  const messages = [];
  const files = [];
  let contactAsked = false;
  let contactRow = null; // the contact form's row while it waits for an answer
  let sent = false;

  function bubble(content, mine) {
    const row = document.createElement('div');
    row.style.cssText = `display:flex;justify-content:${mine ? 'flex-end' : 'flex-start'};margin-top:12px;`;
    const b = document.createElement('div');
    b.style.cssText = `max-width:80%;padding:10px 14px;border-radius:8px;font-family:${FONT};font-size:15px;line-height:1.4;` +
      `white-space:pre-wrap;word-wrap:break-word;${mine ? `background:${ACCENT};color:#fff;` : 'background:#fff;color:#000;'}`;
    if (typeof content === 'string') b.textContent = content; else b.append(content);
    row.append(b);
    list.append(row);
    list.scrollTop = list.scrollHeight;
    return b;
  }

  // The keyboard makes the frame smaller: keep the field in use, or else the latest message, in view.
  function showCurrent() {
    const el = document.activeElement;
    if (el && list.contains(el)) el.scrollIntoView({ block: 'nearest' });
    else list.scrollTop = list.scrollHeight;
  }
  addEventListener('resize', showCurrent);

  function askContact() {
    contactAsked = true;
    const form = document.createElement('form');
    form.innerHTML =
      '<div style="margin-bottom:8px">Danke für Ihre Nachricht! Wie können wir Ihnen antworten?</div>' +
      '<input name="name" required placeholder="Name" autocomplete="name">' +
      '<input name="email" type="email" required placeholder="E-Mail" autocomplete="email">' +
      '<input name="_honey" type="text" tabindex="-1" autocomplete="off" style="display:none">' +
      '<button type="submit">Senden</button>';
    for (const el of form.querySelectorAll('input:not([name=_honey])')) {
      el.style.cssText = `display:block;width:100%;box-sizing:border-box;margin:0 0 8px;padding:8px 10px;border:1px solid #e8e6e6;border-radius:6px;font:inherit;font-size:16px;`; // below 16px iOS zooms in on focus
    }
    const btn = form.querySelector('button');
    btn.style.cssText = `width:100%;padding:9px;border:0;border-radius:6px;background:${ACCENT};color:#fff;font:inherit;font-size:15px;cursor:pointer;`;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (input.value.trim()) submitMessage(); // typed but not sent off yet: belongs to this message
      document.activeElement?.blur(); // puts the phone keyboard away
      btn.disabled = true;
      btn.textContent = 'Wird gesendet …';
      const data = Object.fromEntries(new FormData(form));
      try {
        await deliver({ name: data.name, email: data.email, honey: data._honey, message: messages.join('\n\n') });
        sent = true;
        contactRow.remove();
        contactRow = null;
        bubble(`Vielen Dank, ${data.name}! Ihre Nachricht ist angekommen – wir antworten so schnell wie möglich per E-Mail.`, false);
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Senden';
        bubble('Die Nachricht konnte leider nicht gesendet werden. Bitte versuchen Sie es erneut oder schreiben Sie an office@papier-restaurierung.at.', false);
      }
    });
    contactRow = bubble(form, false).parentElement;
    // Desktop: on to the name, unless a message is still being typed. Phone: keyboard away, so all of it shows.
    if (variant === 'mobile') document.activeElement?.blur();
    else (input.value.trim() ? input : form.querySelector('input')).focus();
  }

  function submitMessage() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    input.style.height = '24px';
    updateSendButton();
    bubble(text, true);
    startNewIfSent();
    messages.push(text);
    if (!contactAsked) askContact();
    else if (contactRow) { // keep the form below the latest message
      list.append(contactRow);
      list.scrollTop = list.scrollHeight;
      input.focus({ preventScroll: true });
    }
  }
  function startNewIfSent() { // a further message after delivery starts a new e-mail
    if (!sent) return;
    messages.length = 0;
    files.length = 0;
    sent = false;
    contactAsked = false;
  }
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitMessage(); }
  });
  // Grow the textarea with its content, like the Wix widget (one line = 24px, at most 4 lines).
  input.addEventListener('input', () => {
    input.style.height = '24px';
    input.style.height = Math.min(input.scrollHeight, 96) + 'px';
    updateSendButton();
  });
  // While the input holds text there is a send arrow. Wix puts it in place of the paperclip; here both stay usable.
  const attachBtn = $('[data-hook="attachment-button"]');
  const sendBtn = $('#send-button').content.firstElementChild.cloneNode(true);
  sendBtn.style.marginLeft = '12px';
  sendBtn.addEventListener('click', submitMessage);
  onTap(sendBtn, (e) => { e.preventDefault(); submitMessage(); });
  function updateSendButton() {
    const typing = input.value.trim() !== '';
    if (typing && !sendBtn.isConnected) attachBtn.after(sendBtn);
    if (!typing) sendBtn.remove();
  }

  // ---------- emoji picker (Wix's, desktop only) ----------
  // Picker, category panels and the "open" icon are Wix markup kept in <template>s (see tools/build.py).
  const emojiBtn = $('[data-hook="emoji-keyboard"]');
  const keyboards = $('[data-hook="input-keyboards"]');
  const tpl = (id) => $('#' + id)?.content;
  if (emojiBtn && tpl('emoji-picker')) {
    const iconHolder = $('[data-hook="emoji-button-style"]', emojiBtn);
    const closedIcon = iconHolder.innerHTML;
    const openIcon = $('#emoji-icon-open').innerHTML;
    const SELECTED = '_0t1nU';
    function showCategory(i) {
      $$('[data-hook="emoji-category"]', keyboards).forEach((tab, j) => {
        tab.classList.toggle(SELECTED, i === j);
        tab.setAttribute('aria-selected', String(i === j));
      });
      $('[data-hook="inner-panel"]', keyboards).replaceChildren(tpl('emoji-panel-' + i).cloneNode(true));
    }
    function setPicker(open) {
      keyboards.replaceChildren(...(open ? [tpl('emoji-picker').cloneNode(true)] : []));
      keyboards.classList.toggle('ZN2TR', !open);
      if (open) keyboards.style.borderTop = '1px solid rgb(238, 238, 238)'; else keyboards.removeAttribute('style');
      iconHolder.innerHTML = open ? openIcon : closedIcon;
      if (open) $('#emojis-tab-0', keyboards).focus(); // Wix focuses the first category (browser focus ring)
    }
    emojiBtn.addEventListener('click', () => setPicker(!keyboards.childElementCount));
    keyboards.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-hook="emoji-category"]');
      if (tab) { showCategory(+tab.id.replace('emojis-tab-', '')); return; }
      const em = e.target.closest('[data-hook="emoji"]');
      if (!em) return;
      // Insert at the cursor; the picker stays open, as on Wix.
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? start;
      input.value = input.value.slice(0, start) + em.textContent + input.value.slice(end);
      input.selectionStart = input.selectionEnd = start + em.textContent.length;
      focusRing(input); // focus returns to the input, as on Wix
      updateSendButton();
    });
  }

  // ---------- attachments ----------
  // The paperclip opens the file chooser (same file types as Wix); each file appears in the conversation and
  // is attached to the e-mail.
  const fileInput = $('[data-hook="file-upload-input"]');
  // Leave the text field cleanly before the chooser opens; iOS otherwise keeps it half focused, without a keyboard.
  fileInput?.addEventListener('click', () => { if (variant === 'mobile') document.activeElement?.blur(); });
  fileInput?.addEventListener('change', () => {
    for (const f of fileInput.files) {
      if (!FILE_TYPES.test(f.name) && !/^image\/(?!svg)/.test(f.type)) {
        bubble(`„${f.name}“ kann hier nicht gesendet werden. Möglich sind Bilder, PDF und Office-Dateien.`, false);
        continue;
      }
      if (files.length >= MAX_FILES && !sent) {
        bubble(`Mehr als ${MAX_FILES} Dateien sind leider nicht möglich. Weitere bitte per E-Mail an office@papier-restaurierung.at.`, false);
        continue;
      }
      if (files.reduce((n, x) => n + x.size, 0) + f.size > MAX_FILES_BYTES) {
        bubble(`„${f.name}“ ist zu groß (zusammen höchstens 10 MB). Größere Dateien bitte per E-Mail an office@papier-restaurierung.at.`, false);
        continue;
      }
      startNewIfSent();
      files.push(f);
      if (f.type.startsWith('image/')) {
        const img = document.createElement('img');
        img.src = URL.createObjectURL(f);
        img.alt = f.name;
        img.style.cssText = 'display:block;max-width:100%;max-height:200px;border-radius:4px;';
        bubble(img, true);
      } else {
        bubble('📎 ' + f.name, true);
      }
    }
    fileInput.value = '';
    if (files.length && !contactAsked) askContact();
  });
})();
