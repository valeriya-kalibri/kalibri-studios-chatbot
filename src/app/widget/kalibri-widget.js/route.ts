import { NextResponse } from 'next/server';

export async function GET() {
  let apiBase = process.env.NEXT_PUBLIC_CHATBOT_API_URL?.replace(/\/$/, '') ?? '';
  if (apiBase && !/^https?:\/\//.test(apiBase)) apiBase = 'https://' + apiBase;
  apiBase = apiBase.replace(/^http:\/\//, 'https://');

  const js = buildWidgetJs(apiBase);

  return new NextResponse(js, {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  });
}

function buildWidgetJs(apiBase: string): string {
  return `(function () {
  var API_BASE = ${JSON.stringify(apiBase)};

  var script = document.currentScript || document.querySelector('script[data-widget-key]');
  var widgetKey = script && script.getAttribute('data-widget-key');

  if (!widgetKey) {
    console.warn('[Kalibri Widget] Missing data-widget-key attribute.');
    return;
  }

  // Allow per-embed API override (useful for local testing / staging)
  var apiOverride = script && script.getAttribute('data-api-url');
  if (apiOverride) API_BASE = apiOverride.replace(/\\/$/, '');

  // Ensure API_BASE is always an absolute URL — guards against missing protocol in env var
  if (API_BASE && !/^https?:\\/\\//.test(API_BASE)) API_BASE = 'https://' + API_BASE;

  var SESSION_KEY = 'kalibri_session_' + widgetKey;

  function newUuid() {
    if (crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  function getSessionId() {
    var id = sessionStorage.getItem(SESSION_KEY);
    if (!id) { id = newUuid(); sessionStorage.setItem(SESSION_KEY, id); }
    return id;
  }

  function clearSession() { sessionStorage.removeItem(SESSION_KEY); }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Escapes HTML then makes URLs into clickable links
  function linkifySafe(text) {
    var escaped = escapeHtml(text);
    return escaped.replace(/\\bhttps?:\\/\\/[^\\s<]+[^\\s<\\.\\)\\],!?:;"']/g, function (url) {
      return '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + '</a>';
    });
  }

  // Extracts first URL from plain text (used to pull booking link out of response)
  function extractUrl(text) {
    var m = text.match(/https?:\\/\\/[^\\s)>\\]]+/);
    return m ? m[0] : null;
  }

  fetch(API_BASE + '/widget-config?key=' + encodeURIComponent(widgetKey))
    .then(function (r) { return r.json(); })
    .then(function (cfg) {
      if (!cfg.widget_enabled) return;
      initWidget(cfg);
    })
    .catch(function (err) { console.warn('[Kalibri Widget] Config fetch failed:', err); });

  function initWidget(cfg) {
    var businessName = cfg.business_name || 'Assistant';
    var primaryColor = cfg.primary_color || '#0A0A0A';
    var logoUrl = cfg.logo_url || null;

    var host = document.createElement('div');
    host.id = 'kalibri-widget-host';
    host.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:2147483647;display:flex;flex-direction:column;align-items:flex-end;';
    document.body.appendChild(host);

    var shadow = host.attachShadow({ mode: 'open' });

    var styleEl = document.createElement('style');
    styleEl.textContent = buildStyles(primaryColor);
    shadow.appendChild(styleEl);

    var root = document.createElement('div');
    root.innerHTML = buildTemplate(businessName, logoUrl);
    shadow.appendChild(root);

    var elBubble   = shadow.getElementById('kw-bubble');
    var elPanel    = shadow.getElementById('kw-panel');
    var elMessages = shadow.getElementById('kw-messages');
    var elInput    = shadow.getElementById('kw-input');
    var elSend     = shadow.getElementById('kw-send');
    var elClose    = shadow.getElementById('kw-close');
    var elEnd      = shadow.getElementById('kw-end');

    var isLoading = false;

    elBubble.addEventListener('click', function () {
      elPanel.style.display  = 'flex';
      elBubble.style.display = 'none';
      setTimeout(function () { elInput.focus(); }, 100);
    });

    elClose.addEventListener('click', function () {
      elPanel.style.display  = 'none';
      elBubble.style.display = 'flex';
    });

    elEnd.addEventListener('click', function () {
      clearSession();
      elMessages.innerHTML = '';
      appendMessage('bot', 'Hi! How can I help you today?', false, null);
    });

    elSend.addEventListener('click', sendMessage);

    elInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });

    elInput.addEventListener('input', function () {
      elInput.style.height = 'auto';
      elInput.style.height = Math.min(elInput.scrollHeight, 100) + 'px';
    });

    appendMessage('bot', 'Hi! How can I help you today?', false, null);

    function sendMessage() {
      var text = elInput.value.trim();
      if (!text || isLoading) return;

      elInput.value = '';
      elInput.style.height = 'auto';
      appendMessage('visitor', text, false, null);
      setLoading(true);

      var sid = getSessionId();

      fetch(API_BASE + '/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ widget_key: widgetKey, session_id: sid, message: text }),
      })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          setLoading(false);
          if (data.session_id) sessionStorage.setItem(SESSION_KEY, data.session_id);

          // Accept multiple response shapes for forward/backward compatibility
          var reply = data.response || data.output || data.reply || data.message || '';
          var usedBookingLink = data.used_booking_link || false;

          // Booking URL lives in the response text — never hardcoded here
          var bookingUrl = usedBookingLink ? extractUrl(reply) : null;

          appendMessage('bot', reply, usedBookingLink, bookingUrl);
        })
        .catch(function () {
          setLoading(false);
          appendMessage('bot', "Sorry, I'm having trouble connecting. Please try again.", false, null);
        });
    }

    function appendMessage(role, text, usedBookingLink, bookingUrl) {
      var wrap = document.createElement('div');
      wrap.className = 'kw-msg kw-msg--' + role;

      var bubble = document.createElement('div');
      bubble.className = 'kw-bubble';

      if (role === 'bot') {
        if (usedBookingLink && bookingUrl) {
          // Strip markdown [label](url) links and any bare URL, show styled CTA instead
          var cleanText = text
            .replace(/\\[[^\\]]*\\]\\([^)]*\\)/g, '')
            .split(bookingUrl).join('')
            .replace(/ {2,}/g, ' ')
            .trim();
          bubble.innerHTML = cleanText ? linkifySafe(cleanText) : '';
        } else {
          bubble.innerHTML = linkifySafe(text);
        }
      } else {
        bubble.textContent = text;
      }

      wrap.appendChild(bubble);

      if (usedBookingLink && bookingUrl) {
        var cta = document.createElement('a');
        cta.className = 'kw-cta';
        cta.href = bookingUrl;
        cta.target = '_blank';
        cta.rel = 'noopener noreferrer';
        cta.textContent = 'Book a Call';
        cta.addEventListener('click', function () {
          if (cta.getAttribute('data-clicked')) return;
          cta.setAttribute('data-clicked', '1');
          fetch(API_BASE + '/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ widget_key: widgetKey, session_id: getSessionId(), message: '__booking_link_clicked__' }),
          })
            .then(function (r) { return r.json(); })
            .then(function (data) {
              var reply = data.response || data.output || data.reply || data.message || '';
              if (reply) appendMessage('bot', reply, false, null);
            })
            .catch(function () {});
        });
        wrap.appendChild(cta);
      }

      elMessages.appendChild(wrap);
      elMessages.scrollTo({ top: elMessages.scrollHeight, behavior: 'smooth' });
    }

    function setLoading(val) {
      isLoading = val;
      elSend.disabled  = val;
      elInput.disabled = val;

      if (val) {
        var wrap = document.createElement('div');
        wrap.id = 'kw-typing';
        wrap.className = 'kw-msg kw-msg--bot';
        wrap.innerHTML = '<div class="kw-bubble kw-typing"><span class="kw-dot"></span><span class="kw-dot"></span><span class="kw-dot"></span></div>';
        elMessages.appendChild(wrap);
        elMessages.scrollTo({ top: elMessages.scrollHeight, behavior: 'smooth' });
      } else {
        var el = elMessages.querySelector('#kw-typing');
        if (el) el.remove();
      }
    }
  }

  function buildTemplate(businessName, logoUrl) {
    var headerBrand = logoUrl
      ? '<img id="kw-logo" src="' + logoUrl + '" alt="' + escapeHtml(businessName) + '">' +
        '<span id="kw-title">' + escapeHtml(businessName) + '</span>'
      : '<span id="kw-title">' + escapeHtml(businessName) + '</span>';
    return '<button id="kw-bubble" aria-label="Open chat">' +
        '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>' +
        '</svg>' +
      '</button>' +
      '<div id="kw-panel" style="display:none;">' +
        '<div id="kw-header">' +
          '<div id="kw-brand">' + headerBrand + '</div>' +
          '<div id="kw-actions">' +
            '<button id="kw-end" title="New conversation" aria-label="Start new conversation">' +
              '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
                '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.5"/>' +
              '</svg>' +
            '</button>' +
            '<button id="kw-close" title="Close" aria-label="Close chat">' +
              '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
                '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>' +
              '</svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div id="kw-messages"></div>' +
        '<div id="kw-footer">' +
          '<textarea id="kw-input" placeholder="Type a message…" rows="1" aria-label="Message"></textarea>' +
          '<button id="kw-send" aria-label="Send">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>' +
          '</button>' +
        '</div>' +
      '</div>';
  }

  function buildStyles(c) {
    return [
      '*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}',

      '#kw-bubble{width:56px;height:56px;border-radius:50%;background:' + c + ';color:#fff;border:none;cursor:pointer;',
      'display:flex;align-items:center;justify-content:center;',
      'box-shadow:0 4px 16px rgba(0,0,0,.20);transition:transform .15s,box-shadow .15s}',
      '#kw-bubble:hover{transform:scale(1.07);box-shadow:0 6px 22px rgba(0,0,0,.26)}',

      '#kw-panel{width:360px;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.16);',
      'background:#fff;flex-direction:column;overflow:hidden;margin-bottom:12px;',
      'font-family:system-ui,-apple-system,sans-serif}',

      '#kw-header{background:' + c + ';color:#fff;padding:14px 16px;display:flex;',
      'align-items:center;justify-content:space-between;flex-shrink:0}',
      '#kw-brand{display:flex;align-items:center;gap:8px;min-width:0}',
      '#kw-logo{width:30px;height:30px;object-fit:contain;border-radius:6px;flex-shrink:0}',
      '#kw-title{font-weight:600;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#kw-actions{display:flex;gap:6px}',
      '#kw-actions button{background:none;border:none;color:rgba(255,255,255,.75);cursor:pointer;',
      'padding:4px;border-radius:4px;display:flex;align-items:center;justify-content:center;',
      'transition:color .15s,background .15s}',
      '#kw-actions button:hover{color:#fff;background:rgba(255,255,255,.15)}',

      '#kw-messages{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;',
      'gap:10px;min-height:280px;max-height:360px;scroll-behavior:smooth}',

      '.kw-msg{display:flex;flex-direction:column;max-width:82%}',
      '.kw-msg--bot{align-self:flex-start;align-items:flex-start}',
      '.kw-msg--visitor{align-self:flex-end;align-items:flex-end}',

      '.kw-bubble{padding:10px 14px;border-radius:16px;font-size:14px;line-height:1.55;',
      'white-space:pre-wrap;word-break:break-word}',
      '.kw-msg--bot .kw-bubble{background:#f1f1f1;color:#1a1a1a;border-bottom-left-radius:4px}',
      '.kw-msg--visitor .kw-bubble{background:' + c + ';color:#fff;border-bottom-right-radius:4px}',
      '.kw-msg--bot .kw-bubble a{color:' + c + ';word-break:break-all}',

      '.kw-cta{margin-top:7px;display:inline-block;padding:8px 18px;background:' + c + ';',
      'color:#fff;border-radius:20px;text-decoration:none;font-size:13px;font-weight:600;',
      'transition:opacity .15s}',
      '.kw-cta:hover{opacity:.82}',

      '.kw-typing{display:flex!important;align-items:center;gap:5px;padding:12px 16px!important}',
      '.kw-dot{width:7px;height:7px;background:#b0b0b0;border-radius:50%;display:inline-block;',
      'animation:kw-bounce 1.2s ease-in-out infinite}',
      '.kw-dot:nth-child(2){animation-delay:.18s}',
      '.kw-dot:nth-child(3){animation-delay:.36s}',
      '@keyframes kw-bounce{0%,60%,100%{transform:translateY(0);opacity:.6}30%{transform:translateY(-5px);opacity:1}}',

      '#kw-footer{padding:10px 12px;border-top:1px solid #ebebeb;display:flex;',
      'gap:8px;align-items:flex-end;flex-shrink:0}',
      '#kw-input{flex:1;border:1px solid #ddd;border-radius:10px;padding:9px 12px;',
      'font-size:14px;font-family:inherit;resize:none;outline:none;line-height:1.45;',
      'max-height:100px;overflow-y:auto;transition:border-color .15s}',
      '#kw-input:focus{border-color:' + c + '}',
      '#kw-input:disabled{opacity:.5;cursor:default}',
      '#kw-send{width:38px;height:38px;border-radius:10px;background:' + c + ';color:#fff;',
      'border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;',
      'flex-shrink:0;transition:opacity .15s}',
      '#kw-send:hover{opacity:.85}',
      '#kw-send:disabled{opacity:.35;cursor:default}',
    ].join('');
  }
})();`;
}