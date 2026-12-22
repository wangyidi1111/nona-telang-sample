{
  // ---- settings the restaurant can change ----
  const MENU_URL = 'menu.csv';          // or the CSV link of a published Google Sheet
  const WHATSAPP = '';                  // e.g. 60123456789; empty lets the visitor choose a contact (sample only)
  const ZONE = 'Asia/Kuala_Lumpur';
  const HOURS = [['10:30', '22:00'], ['11:30', '21:30'], null, ['11:30', '21:30'], ['11:30', '21:30'], ['11:30', '21:30'], ['10:30', '22:00']]; // Sunday first
  const LAST_BOOKING = 90;              // minutes before closing

  const SECTIONS = { all: ['Everything', '全部'], rice: ['Rice and noodles', '饭和面'], pot: ['From the pot', '锅里的菜'], small: ['Small plates', '小菜'], sweet: ['Kuih and drinks', '糕点和饮料'] };
  const DIET = { veg: ['Vegetarian', '素'], mild: ['Not spicy', '不辣'] };
  const TAGS = { veg: ['Vegetarian', '素'], spicy: ['Spicy', '辣'] };
  const DAYS = [['Sunday', '星期日'], ['Monday', '星期一'], ['Tuesday', '星期二'], ['Wednesday', '星期三'], ['Thursday', '星期四'], ['Friday', '星期五'], ['Saturday', '星期六']];
  const GROUND = ['#BFE9DE', '#FFE39A', '#FFD3DC', '#CBD7FF', '#D9EFB0', '#FFD0B0', '#E3D3FF'];

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const zh = () => document.documentElement.dataset.lang === 'zh';
  const t = pair => pair[zh() ? 1 : 0];
  let menu = [], section = 'all', diet = null;

  // ---- menu ----
  function readCsv(text) {
    const rows = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
      else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(x => x.trim())) rows.push(row); row = []; }
      else cell += c;
    }
    row.push(cell); if (row.some(x => x.trim())) rows.push(row);
    const head = rows.shift().map(h => h.trim().toLowerCase());
    return rows.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
  }
  const tidy = m => ({ ...m, price: parseFloat(String(m.price).replace(/[^\d.]/g, '')), tags: (m.tags || '').toLowerCase().split(/[\s;]+/).filter(Boolean), out: /^(yes|y|true|1|x|卖完|是)$/i.test(m.sold_out || '') });

  function drawPick() {
    const b = (key, pair, on, cls) => `<button type="button" class="${cls}" data-key="${key}" aria-pressed="${on}">${esc(t(pair))}</button>`;
    $('pick').innerHTML = Object.entries(SECTIONS).map(([k, p]) => b(k, p, k === section, '')).join('') + '<span></span>' + Object.entries(DIET).map(([k, p]) => b(k, p, k === diet, 'diet')).join('');
  }
  function drawMenu() {
    const shown = menu.filter(m => (section === 'all' || m.section === section) && (!diet || (diet === 'veg' ? m.tags.includes('veg') : !m.tags.includes('spicy'))));
    $('grid').innerHTML = shown.map(m => {
      const [name, other, desc] = zh() ? [m.name_zh, m.name_en, m.desc_zh] : [m.name_en, m.name_zh, m.desc_en];
      const src = /^(https:|img\/)/.test(m.image || '') ? m.image : `img/${m.id}.svg`;
      return `<li class="dish${m.out ? ' out' : ''}" style="--g:${GROUND[menu.indexOf(m) % GROUND.length]}"><div class="pic" data-out="${zh() ? '今天卖完了' : 'Sold out today'}"><img src="${esc(src)}" width="640" height="640" loading="lazy" alt="${esc(name)}"></div>
        <h3>${esc(name)}</h3><div class="other">${esc(other)}</div><p class="d">${esc(desc)}</p>
        <div class="row"><b>${Number.isFinite(m.price) ? 'RM ' + m.price.toFixed(2) : ''}</b>${m.tags.filter(x => TAGS[x]).map(x => `<span class="tag">${esc(t(TAGS[x]))}</span>`).join('')}</div></li>`;
    }).join('') || `<li class="none">${zh() ? '这一类没有符合的菜，换个筛选看看。' : 'Nothing here matches. Try another filter.'}</li>`;
  }
  $('pick').addEventListener('click', e => {
    const k = e.target.closest('button')?.dataset.key; if (!k) return;
    if (DIET[k]) diet = diet === k ? null : k; else section = k;
    drawPick(); drawMenu(); $('pick').querySelector(`[data-key=${k}]`).focus();
  });

  // ---- hours, always in Malaysian time ----
  const mins = s => +s.slice(0, 2) * 60 + +s.slice(3);
  const clock = s => { const h = +s.slice(0, 2), m = s.slice(3); return `${h % 12 || 12}${m === '00' ? '' : '.' + m}${h < 12 ? 'am' : 'pm'}`; };
  const nowKL = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value])); const date = `${p.year}-${p.month}-${p.day}`; return { date, day: dayOf(date), min: +p.hour * 60 + +p.minute }; };
  const dayOf = d => new Date(d + 'T00:00:00Z').getUTCDay();
  const addDay = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  function drawHours() {
    const { day, min } = nowKL(), today = HOURS[day];
    $('hours').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(i => `<tr${i === day ? ' class="now"' : ''}><td>${t(DAYS[i])}${i === day ? (zh() ? '（今天）' : ' (today)') : ''}</td><td>${HOURS[i] ? HOURS[i].map(clock).join(' – ') : zh() ? '休息' : 'Closed'}</td></tr>`).join('');
    const isOpen = !!today && min >= mins(today[0]) && min < mins(today[1]); let text;
    if (isOpen) text = zh() ? `现在营业，到 ${clock(today[1])}` : `Open now, until ${clock(today[1])}`;
    else {
      let k = today && min < mins(today[0]) ? 0 : 1; while (!HOURS[(day + k) % 7]) k++;
      const next = (day + k) % 7, when = k === 0 ? ['today', '今天'] : k === 1 ? ['tomorrow', '明天'] : [`on ${DAYS[next][0]}`, DAYS[next][1]];
      text = zh() ? `现在休息，${when[1]} ${clock(HOURS[next][0])} 开门` : `Closed now, opens ${when[0]} at ${clock(HOURS[next][0])}`;
    }
    $('open').className = 'open' + (isOpen ? ' yes' : ''); $('open').lastElementChild.textContent = text;
  }

  // ---- booking: builds a WhatsApp message, nothing is stored ----
  function times() {
    const d = $('b-date').value, h = d && HOURS[dayOf(d)], keep = $('b-time').value, n = nowKL(); let o = '';
    if (h) for (let m = mins(h[0]); m <= mins(h[1]) - LAST_BOOKING; m += 30) { if (d === n.date && m < n.min + 30) continue; const v = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; o += `<option value="${v}">${clock(v)}</option>`; }
    $('b-time').innerHTML = o; if ([...$('b-time').options].some(x => x.value === keep)) $('b-time').value = keep; else if (h && $('b-time').querySelector('[value="19:00"]')) $('b-time').value = '19:00';
  }
  function book() {
    const d = $('b-date').value, time = $('b-time').value, pax = +$('b-pax').value, name = $('b-name').value.trim(), note = $('b-note').value.trim(), n = nowKL(); let warn = '';
    if (!d) warn = zh() ? '请选一个日期。' : 'Please pick a day.';
    else if (d < n.date) warn = zh() ? '这一天已经过了，请选别的日期。' : 'That day has passed. Please pick another.';
    else if (!HOURS[dayOf(d)]) warn = zh() ? `${DAYS[dayOf(d)][1]}休息，请选别的日期。` : `We are closed on ${DAYS[dayOf(d)][0]}s. Please pick another day.`;
    else if (!time) warn = zh() ? '今天的订位时间已过，请选明天或以后。' : 'Too late for a booking that day. Please pick another.';
    else if (!(pax >= 1 && pax <= 32 && Number.isInteger(pax))) warn = zh() ? '人数请填 1 到 32。' : 'Please enter between 1 and 32 people.';
    const day = d ? new Intl.DateTimeFormat(zh() ? 'zh-CN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z')) : '';
    const text = warn ? '' : zh() ? `你好，我想订位。\n${day} ${clock(time)}，${pax} 位${name ? `\n姓名：${name}` : ''}${note ? `\n备注：${note}` : ''}` : `Hello, I would like to book a table.\n${day}, ${clock(time)}, ${pax} ${pax === 1 ? 'person' : 'people'}${name ? `\nName: ${name}` : ''}${note ? `\nNote: ${note}` : ''}`;
    $('b-text').textContent = text; $('b-text').hidden = !text; $('b-warn').textContent = warn; $('b-warn').hidden = !warn;
    const a = $('b-send'); a.setAttribute('aria-disabled', !!warn); if (warn) a.removeAttribute('href'); else a.href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;
  }
  $('book').addEventListener('input', e => { if (e.target.id === 'b-date') times(); book(); });
  $('book').addEventListener('submit', e => { e.preventDefault(); $('b-send').click(); });

  // ---- owner demo ----
  const SHOWN = 6;
  function drawSheet() {
    $('sheet').innerHTML = `<header>${zh() ? '我的菜单' : 'My menu'}<span id="saved"></span></header><div class="r h"><span>${zh() ? '菜名' : 'Dish'}</span><span style="text-align:right">RM</span><span style="text-align:center">${zh() ? '卖完' : 'Sold out'}</span></div>` +
      menu.slice(0, SHOWN).map((m, i) => `<div class="r"><span>${esc(zh() ? m.name_zh : m.name_en)}</span><input id="p-${esc(m.id)}" data-i="${i}" type="number" inputmode="decimal" min="0" step="0.1" value="${m.price.toFixed(2)}" aria-label="${esc(m.name_en)} price"><label><input id="o-${esc(m.id)}" data-i="${i}" type="checkbox"${m.out ? ' checked' : ''} aria-label="${esc(m.name_en)} sold out"></label></div>`).join('');
  }
  $('sheet').addEventListener('input', e => {
    const m = menu[e.target.dataset.i]; if (!m) return;
    if (e.target.type === 'checkbox') m.out = e.target.checked; else if (e.target.value !== '' && +e.target.value >= 0) m.price = +e.target.value; else return;
    drawMenu(); $('saved').textContent = zh() ? '菜单已更新' : 'Menu updated';
  });

  // ---- language ----
  function speak(l) {
    document.documentElement.dataset.lang = l; document.documentElement.lang = l === 'zh' ? 'zh-Hans' : 'en';
    $('to-en').setAttribute('aria-pressed', l === 'en'); $('to-zh').setAttribute('aria-pressed', l === 'zh');
    drawPick(); drawMenu(); drawHours(); drawSheet(); book();
    try { localStorage.setItem('nona-lang', l); } catch {}
  }
  $('to-en').onclick = () => speak('en'); $('to-zh').onclick = () => speak('zh');

  // ---- start ----
  // On claude.ai a new version reloads the page: this puts back what was typed. It does nothing on a normal website.
  const hot = window.claude?.hot, FIELDS = ['b-name', 'b-date', 'b-time', 'b-pax', 'b-note']; let kept = null;
  hot?.snapshot?.(() => ({ form: FIELDS.map(i => $(i).value), section, diet, edits: menu.map(m => [m.id, m.price, m.out]) }));
  function back(d) {
    if (!d?.form) return;
    d.form.forEach((v, i) => { $(FIELDS[i]).value = v; if (FIELDS[i] === 'b-date') times(); });
    if (SECTIONS[d.section]) section = d.section; if (DIET[d.diet]) diet = d.diet;
    for (const [id, price, out] of d.edits ?? []) { const m = menu.find(x => x.id === id); if (m) { m.price = +price; m.out = !!out; } }
  }
  let first = nowKL().date; while (!HOURS[dayOf(first)] || (first === nowKL().date && nowKL().min > mins(HOURS[dayOf(first)][1]) - LAST_BOOKING - 30)) first = addDay(first, 1);
  $('b-date').min = nowKL().date; $('b-date').value = first; times();
  let saved; try { saved = localStorage.getItem('nona-lang'); } catch {}
  const lang = saved || (/^zh/i.test(navigator.language) ? 'zh' : 'en');
  const start = d => { kept = d; fetch(MENU_URL, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('menu ' + r.status); return r.text(); }).then(x => { menu = readCsv(x).map(tidy); })
    .catch(() => { menu = readCsv($('menu-copy').textContent.trim()).map(tidy); document.documentElement.dataset.menu = 'copy'; }) // sheet unreachable: show the copy saved in the page
    .finally(() => { back(kept); speak(lang); }); };
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
  setInterval(drawHours, 60000);
}
