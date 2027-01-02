var PetrovichClippy = (() => {
    'use strict';

    // ============ СКРЕПЫШ ============
    const SCRIBE = {
        assetBase: 'https://raw.githubusercontent.com/Antoz1/reestr-data/main/clippy/',
        regular: Array.from({ length: 9 }, (_, i) => (i + 1) + '.gif'),
        exits: Array.from({ length: 4 }, (_, i) => 'out_' + (i + 1) + '.gif'),
        minIntervalMs: 5 * 60 * 1000,
        maxIntervalMs: 15 * 60 * 1000,
        minOffenseMs: 20 * 60 * 1000,
        maxOffenseMs: 30 * 60 * 1000,
        idleMs: 5 * 60 * 1000,
        typingPauseMs: 5000,
        hideDelayMs: 5 * 1000,
        answerDurationMs: 5 * 1000
    };
    let scribeEl, scribeBubble, scribeImg, scribeTimers = {
        show: null,
        hide: null,
        tip: null,
        tipHide: null,
        animation: null,
        hover: null,
        stare: null,
        hoverEnd: null,
        answer: null
    };
    let scribeTips = [],
        scribeAnswers = [];

    function createScribe() {
        if (scribeEl) return;
        scribeEl = document.createElement('div');
        scribeEl.id = 'opz-scribe';
        scribeEl.innerHTML = '<img id="opz-scribe-img" alt="Petrovich">';
        scribeBubble = document.createElement('div');
        scribeBubble.id = 'opz-scribe-bubble';
        scribeEl.appendChild(scribeBubble);
        document.documentElement.appendChild(scribeEl);
        scribeImg = scribeEl.querySelector('#opz-scribe-img');

        scribeImg.draggable = false;
        initScribePosition();
        scribeEl.addEventListener('mouseenter', onHover);
        scribeEl.addEventListener('mouseleave', leaveHover);
    }

    function initScribePosition() {
        const key = 'opz_clippy_position_v1';
        let position, drag, moved = false;
        try {
            const saved = JSON.parse(GM_getValue(key, 'null'));
            if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) position = saved;
        } catch { /* Без GM используем исходное положение. */ }

        function place() {
            const width = document.documentElement.clientWidth;
            const height = document.documentElement.clientHeight;
            const size = scribeEl.offsetWidth;
            const margin = 10;
            const x = Math.max(0, Math.min(position?.x ?? width - size - margin, width - size));
            const y = Math.max(0, Math.min(position?.y ?? height - size - margin, height - size));
            scribeEl.style.left = x + 'px';
            scribeEl.style.top = y + 'px';
            const right = x + size / 2 < width / 2;
            scribeEl.classList.toggle('bubble-right', right);
            const space = right ? width - x - size : x;
            scribeBubble.style.maxWidth = Math.max(20, Math.min(300, space)) + 'px';
            alignBubble();
        }

        scribeEl.addEventListener('pointerdown', e => {
            if (e.button !== 0 || !e.isPrimary) return;
            moved = false;
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY,
                left: scribeEl.offsetLeft, top: scribeEl.offsetTop };
            scribeEl.setPointerCapture(e.pointerId);
        });
        scribeEl.addEventListener('pointermove', e => {
            if (!drag || drag.id !== e.pointerId) return;
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (!moved && dx * dx + dy * dy < 25) return;
            if (!moved) leaveHover();
            moved = true;
            position = { x: drag.left + dx, y: drag.top + dy };
            place();
        });
        scribeEl.addEventListener('lostpointercapture', e => {
            if (!drag || drag.id !== e.pointerId) return;
            drag = null;
            if (!moved) return;
            position = { x: scribeEl.offsetLeft, y: scribeEl.offsetTop };
            try { GM_setValue(key, JSON.stringify(position)); }
            catch { /* Положение сохранится до перезагрузки. */ }
        });
        scribeEl.addEventListener('click', () => {
            if (!moved) onScribeClick();
        });
        window.addEventListener('resize', place, { signal: listeners.signal });
        place();
    }

    function alignBubble() {
        const room = document.documentElement.clientHeight - scribeEl.offsetTop;
        scribeBubble.style.top = Math.min(15, room - scribeBubble.offsetHeight) + 'px';
    }

    // Каждая группа проходит собственный цикл. Храним значения, а не позиции в JSON.
    const historyPrefix = 'opz_clippy_seen_v1_';
    const localHistory = new Map();
    const localGroups = new Set();

    function readHistory(group) {
        if (!localGroups.has(group)) {
            try {
                const seen = JSON.parse(GM_getValue(historyPrefix + group, '[]'));
                if (Array.isArray(seen)) return seen;
            } catch { /* Используем последнюю доступную копию вкладки. */ }
        }
        return localHistory.get(group) || [];
    }

    function chooseUnused(group, items, previous) {
        if (!items.length) return null;
        const pool = new Map(items.map(item => [JSON.stringify(item), item]));
        const history = previous ? previous.seen : readHistory(group);
        const used = new Set(history.map(item => JSON.stringify(item)).filter(key => pool.has(key)));
        let available = [...pool.keys()].filter(key => !used.has(key));
        if (!available.length) {
            const last = JSON.stringify(history[history.length - 1]);
            available = [...pool.keys()].filter(key => pool.size === 1 || key !== last);
            used.clear();
        }
        const value = pool.get(available[Math.floor(Math.random() * available.length)]);
        const seen = [...used].map(key => pool.get(key));
        seen.push(value);
        return { group, value, seen };
    }

    function remember({ group, seen }) {
        localHistory.set(group, seen);
        if (!localGroups.has(group)) {
            try { GM_setValue(historyPrefix + group, JSON.stringify(seen)); }
            catch { localGroups.add(group); }
        }
    }

    function nextPhrase(group, items) {
        const choice = chooseUnused(group, items);
        if (!choice) return '';
        remember(choice);
        return choice.value;
    }

    const scribeCache = new Map();
    let scribeLoading = false, scribePlaying = false, scribeLeaving = false, scribeExit;

    // Обходим блоки GIF, пропуская сжатые данные кадров и удаляя команды повтора.
    function parseScribeGif(buffer) {
        const bytes = new Uint8Array(buffer);
        const ascii = (pos, size) => String.fromCharCode(...bytes.subarray(pos, pos + size));
        if (!/^GIF8[79]a$/.test(ascii(0, 6))) throw Error('Invalid GIF');
        const palette = flags => flags & 128 ? 6 << (flags & 7) : 0;
        const parts = [];
        let pos = 13 + palette(bytes[10]), start = 0, ms = 0, delay = 100;
        while (pos < bytes.length) {
            const block = pos;
            const type = bytes[pos++];
            if (type === 0x3b && ms) {
                parts.push(bytes.subarray(start, pos));
                return { ms, blob: new Blob(parts, { type: 'image/gif' }) };
            }
            let loop = false;
            if (type === 0x21) {
                const label = bytes[pos++];
                if (label === 0xf9 && bytes[pos] === 4) {
                    const ticks = bytes[pos + 2] | (bytes[pos + 3] << 8);
                    delay = ticks < 2 ? 100 : ticks * 10;
                }
                loop = label === 0xff && ['NETSCAPE2.0', 'ANIMEXTS1.0'].includes(ascii(pos + 1, 11));
            } else if (type === 0x2c) {
                pos += 9 + palette(bytes[pos + 8]) + 1; // описание, палитра и размер кода LZW
                ms += delay;
                delay = 100;
            } else break;
            while (bytes[pos]) pos += 1 + bytes[pos];
            pos++;
            if (loop) {
                parts.push(bytes.subarray(start, block));
                start = pos;
            }
        }
        throw Error('Incomplete GIF');
    }

    function loadScribeGif(name) {
        if (!scribeCache.has(name)) {
            const request = new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'GET', url: SCRIBE.assetBase + name,
                    responseType: 'arraybuffer', timeout: 15000, anonymous: true,
                    onload: res => res.status === 200 ? resolve(res.response) : reject(Error('HTTP ' + res.status)),
                    onerror: reject, ontimeout: reject, onabort: reject
                });
            }).then(parseScribeGif).catch(error => {
                scribeCache.delete(name);
                throw error;
            });
            scribeCache.set(name, request);
        }
        return scribeCache.get(name);
    }

    let frameTimer, activeUrl;

    function releaseImage() {
        scribeImg.onload = scribeImg.onerror = null;
        if (activeUrl) URL.revokeObjectURL(activeUrl);
        activeUrl = null;
    }

    function playScribeGif({ gif, choice }, done) {
        scribePlaying = true;
        const finish = () => {
            scribePlaying = false;
            done();
        };
        activeUrl = URL.createObjectURL(gif.blob);
        scribeImg.onload = () => {
            releaseImage();
            remember(choice);
            frameTimer = setTimeout(finish, gif.ms);
        };
        scribeImg.onerror = () => {
            scribeCache.clear();
            finishScribe();
        };
        scribeImg.src = activeUrl;
    }

    const visitWeights = { tip: 35, watch: 20, talk: 15, idle: 10, comment: 10, pass: 5, special: 5 };
    const moodWeights = { normal: 45, cheerful: 20, sleepy: 15, sarcastic: 15, grumpy: 5 };
    const moodTiming = {
        normal: { delay: [2, 7], second: 0.5, hover: 0.35 },
        cheerful: { delay: [1, 3], second: 0.8, hover: 0.6 },
        sleepy: { delay: [7, 11], second: 0.2, hover: 0.15 }
    };
    const eggNames = ['wrong', 'silence', 'invisible', 'forgot'];
    let moods = {}, eggs = {}, currentMood = null, currentEgg = null;
    let visitPhrases = { dialogues: [], specials: [], table: [], app504: [], protocols: [] };
    let currentVisit = null, interrupted = false;
    let clickCount = 0, firstClickAt = 0, clickPhrases = {};

    function pageComments() {
        const path = location.pathname.toLowerCase();
        if (path.startsWith('/customer/lk/auctions/table')) return nextPhrase('table', visitPhrases.table);
        if (path.startsWith('/customer/lk/app504/')) return nextPhrase('app504', visitPhrases.app504);
        if (path.startsWith('/customer/lk/protocols')) return nextPhrase('protocols', visitPhrases.protocols);
        return '';
    }

    function chooseWeighted(weights) {
        let roll = Math.random() * 100;
        for (const [name, weight] of Object.entries(weights)) {
            roll -= weight;
            if (roll < 0) return name;
        }
        return Object.keys(weights)[0];
    }

    function seconds(min, max) {
        return Math.floor((min + Math.random() * (max - min)) * 1000);
    }

    let hoverPhrases = {}, hover;

    function leaveHover() {
        clearTimeout(scribeTimers.hover);
        clearTimeout(scribeTimers.stare);
        if (hover) {
            hover.inside = false;
            hover.pending = null;
        }
    }

    function reactToHover(group) {
        if (!hover?.inside || !group || !hoverPhrases[group] || hover.done.has(group) || hover.done.size >= 2) return;
        // Пока не назначен уход, ещё не закончился основной диалог.
        if (!scribeTimers.hide || scribeTimers.hoverEnd) {
            hover.pending = group;
            return;
        }
        hover.pending = null;
        hover.done.add(group);
        scribeBubble.textContent = nextPhrase('hover_' + group, hoverPhrases[group]);
        alignBubble();
        scribeBubble.classList.add('visible');
        scribeTimers.hoverEnd = setTimeout(() => {
            scribeTimers.hoverEnd = null;
            scribeBubble.classList.remove('visible');
            if (!scribeTimers.hide) hideScribe();
            else reactToHover(hover?.pending);
        }, 4000);
    }

    function onHover() {
        if (!hover || hover.inside || hover.done.size >= 2) return;
        hover.inside = true;
        const now = Date.now();
        hover.entries = hover.entries.filter(time => now - time <= 4000);
        hover.entries.push(now);
        if (hover.entries.length >= 3 && !hover.done.has('repeat')) {
            reactToHover('repeat');
        } else {
            scribeTimers.hover = setTimeout(() => reactToHover('notice'), seconds(3, 5));
        }
        scribeTimers.stare = setTimeout(() => reactToHover('stare'), 10000);
    }

    function scheduleDeparture(delay) {
        scribeTimers.hide = setTimeout(() => {
            if (scribeTimers.hoverEnd) {
                // Дочитываем последнюю реакцию, новые наведения уход не продлевают.
                hover = null;
                scribeTimers.hide = null;
            } else hideScribe();
        }, delay);
        reactToHover(hover?.pending);
    }

    const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const periods = [
        [6, 'early'], [9, 'morning'], [12, 'lunch'], [14, 'afternoon'],
        [16, 'late'], [18, 'evening'], [22, 'night']
    ];
    let timePhrases = {};

    function currentThemes() {
        const now = new Date();
        let period = 'night';
        for (const [hour, name] of periods) {
            if (now.getHours() < hour) break;
            period = name;
        }
        return [period, weekdays[now.getDay()]];
    }

    function timeTip(theme) {
        if (!theme && Math.random() >= 0.4) return '';
        const candidates = theme && theme !== 'now' ? [theme] : currentThemes();
        const available = candidates.filter(key => Object.hasOwn(timePhrases, key));
        if (!available.length) return '';
        const key = available[Math.floor(Math.random() * available.length)];
        return nextPhrase('time_' + key, timePhrases[key]);
    }

    const eventNames = ['calc', 'again', 'empty', 'large', 'slow', 'copy', 'cached'];
    const eventPauseKey = 'opz_clippy_events_after_v1';
    let eventPhrases = {}, eventsAfter = 0, lastEvent = null;

    function pauseEvents() {
        eventsAfter = Date.now() + SCRIBE.minIntervalMs;
        try { GM_setValue(eventPauseKey, eventsAfter); } catch { /* Пауза действует в этой вкладке. */ }
    }

    function eventAllowed() {
        if (!canShow() || Date.now() < quietUntil || readOffense()) return false;
        const shared = readTime(eventPauseKey, eventsAfter, SCRIBE.minIntervalMs);
        if (Date.now() < Math.max(shared, eventsAfter)) return false;
        return !document.querySelector('dialog[open], [aria-modal="true"]:not([aria-hidden="true"]), ' +
            '#opz-complaints-window.open, #opz-push-window.open, #opz-holidays-window.open, ' +
            '.opz-window.open .opz-error, .opz-window.open .opz-warning, .opz-window.open .opz-grbs-err');
    }

    function notify(event) {
        if (!scribeEl || !eventNames.includes(event)) return;
        lastEvent = event;
        if (!eventPhrases[event] || scribeLoading || currentVisit || Math.random() >= 0.08 || !eventAllowed()) return;
        return showScribe(false, readDeadline(), 'tip', { event }).catch(error => {
            console.warn('[Скрепыш] Ошибка реакции на событие', error);
            syncSchedule();
        });
    }

    function startDialogue(mode, theme, event, previewMood, eggChoice) {
        if (mode === 'pass') return; // Уход сразу после первого GIF.
        if (mode === 'watch' || mode === 'idle') {
            scheduleDeparture(mode === 'idle' ? seconds(32, 48) : seconds(9, 17));
            return;
        }
        let lines = [];
        function speak(index) {
            const line = lines[index];
            if (!line) {
                scheduleDeparture(seconds(9, 17));
                return;
            }
            if (index === 0 && mode === 'egg' && eggChoice) remember(eggChoice);
            scribeBubble.textContent = line;
            alignBubble();
            scribeBubble.classList.add('visible');
            const duration = currentEgg === 'wrong' ? 2500 : Math.min(15000, Math.max(5000, 2000 + line.length * 80));
            scribeTimers.tipHide = setTimeout(() => {
                scribeBubble.classList.remove('visible');
                if (index + 1 < lines.length) {
                    const pause = currentEgg === 'forgot' ? 8000 : mode === 'special' ? seconds(7, 11) : seconds(2, 5);
                    scribeTimers.tip = setTimeout(() => speak(index + 1), pause);
                } else if (mode === 'egg') {
                    hideScribe();
                } else {
                    scheduleDeparture(seconds(2, 8));
                }
            }, duration);
        }
        if (mode === 'egg') {
            lines = eggs[currentEgg];
            if (currentEgg === 'silence') scribeTimers.tip = setTimeout(() => speak(0), 20000);
            else speak(0);
            return;
        }
        if (mode === 'returning' || mode === 'event') {
            lines = [mode === 'returning' ? nextPhrase('returning', clickPhrases.returning)
                : nextPhrase('event_' + event, eventPhrases[event])];
            speak(0);
            return;
        }
        scribeTimers.tip = setTimeout(() => {
            // За время паузы пользователь мог перейти в другой раздел РТС.
            if (mode === 'tip') {
                const timed = previewMood ? '' : timeTip(theme);
                const pool = moods[currentMood]?.tips;
                if (timed) lines = [timed];
                else if (pool && (previewMood || Math.random() < 0.5)) {
                    lines = [nextPhrase('mood_' + currentMood, pool)];
                }
            }
            if (mode === 'comment') lines = [pageComments()];
            if (mode === 'talk') lines = nextPhrase('dialogues', visitPhrases.dialogues);
            if (mode === 'special') lines = nextPhrase('specials', visitPhrases.specials);
            if (!lines[0]) lines = [nextPhrase('tips', scribeTips)];
            speak(0);
        }, seconds(...(moodTiming[currentMood] || moodTiming.normal).delay));
    }

    async function showScribe(manual, expected, mode = chooseWeighted(visitWeights),
        { forgive, forceHover, theme, event, mood, egg } = {}) {
        if (!Object.hasOwn(visitWeights, mode)) throw Error('Unknown visit: ' + mode);
        if (!scribeEl || document.hidden || scribeLoading || scribeEl.classList.contains('visible')) return;
        const offense = readOffense();
        if (offense > Date.now() && !forgive) return;
        const scheduled = !manual && !event && !offense;
        const eggChoice = scheduled && Math.random() < 0.02 ? chooseUnused('eggs', Object.keys(eggs)) : null;
        const surprise = offense ? null : egg || eggChoice?.value;
        const selected = scheduled && !surprise && mode !== 'pass' ? chooseWeighted(moodWeights) : mood;
        const feeling = !offense && moods[selected] ? selected : 'normal';
        const timing = moodTiming[feeling] || moodTiming.normal;
        const visit = visibilityId;
        const path = location.pathname;
        clearScribeTimers();
        scribeLoading = true;
        const first = chooseUnused('regular', SCRIBE.regular);
        const choices = [first, chooseUnused('exits', SCRIBE.exits)];
        if (!event && !surprise && (mode === 'idle' || (mode !== 'pass' && Math.random() < timing.second))) {
            choices.push(chooseUnused('regular', SCRIBE.regular, first));
        }
        let gifs;
        try {
            gifs = await Promise.all(choices.map(async choice => ({
                choice, gif: await loadScribeGif(choice.value)
            })));
        } catch {
            // Сбой загрузки пропускает один визит.
        } finally {
            scribeLoading = false;
        }
        // Пока загружались GIF, пользователь мог переключиться или начать ввод.
        if (visit !== visibilityId || document.hidden || readDeadline() !== expected ||
            (event && (!gifs || path !== location.pathname || !eventPhrases[event] || (!manual && !eventAllowed()))) ||
            (!manual && (!canShow() || Date.now() < quietUntil))) {
            syncSchedule();
            return;
        }
        // Резервируем следующий визит до показа на случай перезагрузки страницы.
        reservedUntil = planNext();
        if (!gifs) {
            syncSchedule();
            return;
        }
        const [regular, exit, second] = gifs;
        if (event) mode = 'event';
        if (surprise && eggs[surprise]) {
            mode = 'egg';
            currentEgg = surprise;
        }
        pauseEvents();
        if (offense) {
            saveOffense(0);
            if (clickPhrases.returning) mode = 'returning';
        }
        currentVisit = mode;
        currentMood = feeling;
        hover = mode !== 'pass' && mode !== 'returning' && mode !== 'egg' && Object.keys(hoverPhrases).length &&
            (forceHover || Math.random() < timing.hover)
            ? { inside: false, entries: [], done: new Set(), pending: null } : null;
        clickCount = 0;
        interrupted = false;
        scribeExit = exit;
        playScribeGif(regular, () => {
            if (scribeLeaving) playScribeExit();
            else if (interrupted) return;
            else if (mode === 'pass') hideScribe();
            else if (second) {
                scribeTimers.animation = setTimeout(() => playScribeGif(second, () => {
                    if (scribeLeaving) playScribeExit();
                }), hover?.inside ? 0 : seconds(1, 5));
            }
        });
        scribeEl.classList.add('visible');
        startDialogue(mode, theme, event, !!mood, eggChoice);
    }

    function hideScribe() {
        if (!scribeEl || scribeLeaving || !scribeEl.classList.contains('visible')) return;
        scribeLeaving = true;
        hover = null;
        scribeBubble.classList.remove('visible');
        clearScribeTimers();
        if (!scribePlaying) playScribeExit();
    }

    function playScribeExit() {
        playScribeGif(scribeExit, finishScribe);
    }

    function finishScribe() {
        pauseEvents();
        currentVisit = null;
        currentMood = currentEgg = null;
        hover = null;
        clearTimeout(frameTimer);
        clearScribeTimers();
        scribePlaying = false;
        scribeEl.classList.remove('visible');
        scribeBubble.classList.remove('visible');
        releaseImage();
        scribeImg.removeAttribute('src');
        scribeLeaving = false;
        if (readDeadline() === reservedUntil) planNext();
        syncSchedule();
    }

    function clearScribeTimers() {
        Object.keys(scribeTimers).forEach((k) => {
            if (scribeTimers[k]) {
                clearTimeout(scribeTimers[k]);
                scribeTimers[k] = null;
            }
        });
    }

    function onScribeClick() {
        if (!scribeEl || scribeLeaving || clickCount >= 5 || !scribeEl.classList.contains('visible')) return;
        interrupted = true;
        hover = null;
        clearScribeTimers();
        const now = Date.now();
        clickCount++;
        if (clickCount === 1) firstClickAt = now;
        const offended = clickCount === 5;
        const rapid = now - firstClickAt <= 2000 && clickPhrases.rapid;
        const group = ['friendly', 'puzzled', 'annoyed', 'answers', rapid ? 'rapid' : 'offended'][clickCount - 1];
        const firstReply = clickCount === 1 && moods[currentMood]?.click;
        const ans = firstReply ? nextPhrase('mood_click_' + currentMood, firstReply)
            : clickPhrases[group] ? nextPhrase(group, clickPhrases[group]) : nextPhrase('answers', scribeAnswers);
        if (offended) {
            // Сохраняем сразу, даже если вкладку закроют до окончания GIF.
            const range = SCRIBE.maxOffenseMs - SCRIBE.minOffenseMs;
            saveOffense(now + SCRIBE.minOffenseMs + Math.floor(Math.random() * range));
        }
        if (ans) {
            scribeBubble.textContent = ans;
            alignBubble();
            scribeBubble.classList.add('visible');
            scribeTimers.answer = setTimeout(() => {
                scribeBubble.classList.remove('visible');
            }, SCRIBE.answerDurationMs);
        }
        scribeTimers.hide = setTimeout(hideScribe, SCRIBE.answerDurationMs + (offended ? 0 : SCRIBE.hideDelayMs));
    }

    // GM общий для вкладок и поддоменов РТС. При отказе остаётся таймер вкладки.
    const deadlineKey = 'opz_clippy_next_at_v1';
    const offenseKey = 'opz_clippy_offended_until_v1';
    let localOffense = 0;
    let localDeadline = 0, reservedUntil = 0, localOnly = false;
    let lastActivity = Date.now(), quietUntil = 0, visibilityId = 0;

    function readTime(key, fallback, maxDelay) {
        if (localOnly) return fallback;
        try {
            const value = GM_getValue(key, 0);
            return Number.isSafeInteger(value) && value > 0 && value <= Date.now() + maxDelay ? value : 0;
        } catch {
            localOnly = true;
            return fallback;
        }
    }

    // Истёкший срок сохраняется до первого успешно загруженного визита.
    function readOffense() {
        localOffense = readTime(offenseKey, localOffense, SCRIBE.maxOffenseMs);
        return localOffense;
    }

    function saveOffense(value) {
        localOffense = value;
        if (!localOnly) {
            try { GM_setValue(offenseKey, value); } catch { localOnly = true; }
        }
    }

    function readDeadline() {
        localDeadline = readTime(deadlineKey, localDeadline, SCRIBE.maxIntervalMs);
        return Math.max(localDeadline, readOffense());
    }

    function planNext() {
        const range = SCRIBE.maxIntervalMs - SCRIBE.minIntervalMs;
        localDeadline = Date.now() + SCRIBE.minIntervalMs + Math.floor(Math.random() * range);
        if (!localOnly) {
            try { GM_setValue(deadlineKey, localDeadline); } catch { localOnly = true; }
        }
        return localDeadline;
    }

    function canShow() {
        return !document.hidden && document.hasFocus() && Date.now() - lastActivity < SCRIBE.idleMs;
    }

    function syncSchedule() {
        clearTimeout(scribeTimers.show);
        scribeTimers.show = null;
        if (!scribeEl || scribeLoading || scribeEl.classList.contains('visible') || !canShow()) return;
        const due = readDeadline() || planNext();
        const wait = Math.max(due, quietUntil) - Date.now();
        if (wait <= 0) return showScribe(false, due);
        scribeTimers.show = setTimeout(syncSchedule, wait);
    }

    function onActivity(event) {
        if (document.hidden) return;
        const now = Date.now();
        const returning = now - lastActivity >= SCRIBE.idleMs;
        lastActivity = now;
        if (returning || event.type === 'input' || event.type === 'compositionupdate' ||
            (event.type === 'keydown' && event.target?.matches?.('input, textarea, [contenteditable]'))) {
            quietUntil = now + SCRIBE.typingPauseMs;
        }
        if (returning || event.type === 'focus' || event.type === 'pageshow' ||
            event.type === 'visibilitychange') syncSchedule();
    }

    function onVisibility(event) {
        if (!document.hidden && event.type !== 'pagehide') return onActivity(event);
        visibilityId++;
        clearTimeout(scribeTimers.show);
        if (scribeEl.classList.contains('visible')) finishScribe();
    }

    function initSchedule() {
        const { signal } = listeners;
        lastActivity = Date.now();
        quietUntil = lastActivity + 5000;
        for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'input', 'compositionupdate']) {
            document.addEventListener(type, onActivity, { passive: true, capture: true, signal });
        }
        document.addEventListener('visibilitychange', onVisibility, { signal });
        window.addEventListener('pagehide', onVisibility, { signal });
        window.addEventListener('pageshow', onActivity, { signal });
        window.addEventListener('focus', onActivity, { signal });
        syncSchedule();
    }

    const phraseKey = 'opz_clippy_phrases_v1';

    function usePhrases(data) {
        const valid = list => Array.isArray(list) && list.length > 0 &&
            list.every(text => typeof text === 'string' && text.trim());
        if (!valid(data?.tips) || !valid(data?.answers)) return false;
        scribeTips = data.tips;
        scribeAnswers = data.answers;
        moods = {};
        for (const key of Object.keys(moodWeights)) {
            const set = data.moods?.[key];
            if (key !== 'normal' && valid(set?.tips) && valid(set?.click)) moods[key] = set;
        }
        eggs = {};
        for (const key of eggNames) {
            if (valid(data.eggs?.[key])) eggs[key] = data.eggs[key];
        }
        eventPhrases = {};
        for (const key of eventNames) {
            if (valid(data.events?.[key])) eventPhrases[key] = data.events[key];
        }
        timePhrases = {};
        for (const key of [...weekdays, ...periods.map(([, name]) => name)]) {
            if (valid(data.time?.[key])) timePhrases[key] = data.time[key];
        }
        hoverPhrases = {};
        for (const key of ['notice', 'stare', 'repeat']) {
            if (valid(data.hover?.[key])) hoverPhrases[key] = data.hover[key];
        }
        clickPhrases = {};
        for (const key of ['friendly', 'puzzled', 'annoyed', 'offended', 'rapid', 'returning']) {
            if (valid(data.click?.[key])) clickPhrases[key] = data.click[key];
        }
        const pairs = list => Array.isArray(list) ? list.filter(pair => valid(pair) && pair.length === 2) : [];
        visitPhrases = {
            dialogues: pairs(data.dialogues),
            specials: pairs(data.specials),
            table: valid(data.table) ? data.table : [],
            app504: valid(data.app504) ? data.app504 : [],
            protocols: valid(data.protocols) ? data.protocols : []
        };
        return true;
    }

    function loadPhrases() {
        // DEV читает локальный JSON и не меняет кеш рабочей версии.
        if (typeof GM_getResourceText === 'function') {
            let local;
            try { local = GM_getResourceText('clippyPhrases'); }
            catch { /* В стабильной версии зарегистрированы только ресурсы CSS. */ }
            if (local) {
                if (!usePhrases(JSON.parse(local))) throw Error('Invalid local phrases.json');
                return;
            }
        }
        try {
            const cached = JSON.parse(GM_getValue(phraseKey, 'null'));
            if (usePhrases(cached?.data) && clickPhrases.returning && Date.now() - cached.savedAt < 86400000) return;
        } catch { /* При недоступном кеше пробуем сеть. */ }

        const failed = () => console.warn('[Скрепыш] Не удалось обновить phrases.json');
        GM_xmlhttpRequest({
            method: 'GET', url: SCRIBE.assetBase + 'phrases.json',
            timeout: 15000, anonymous: true,
            onerror: failed, onabort: failed, ontimeout: failed,
            onload(res) {
                if (res.status !== 200) return failed();
                let data;
                try { data = JSON.parse(res.responseText); } catch { return failed(); }
                if (!usePhrases(data)) return failed();
                try {
                    GM_setValue(phraseKey, JSON.stringify({ savedAt: Date.now(), data }));
                } catch { /* Реплики доступны до закрытия вкладки. */ }
            }
        });
    }

    let listeners;

    function stop(pageWin) {
        if (!scribeEl) return;
        visibilityId++;
        listeners.abort();
        clearTimeout(frameTimer);
        clearScribeTimers();
        releaseImage();
        scribeEl.remove();
        scribeEl = scribeBubble = scribeImg = null;
        currentVisit = currentMood = currentEgg = hover = lastEvent = null;
        scribePlaying = scribeLeaving = false;
        delete pageWin.__opzScribeTest;
        delete window.__opzScribeTest;
    }

    function init({ pageWin }) {
        if (scribeEl) return;
        listeners = new AbortController();
        createScribe();
        try { loadPhrases(); } catch (error) {
            console.warn('[Скрепыш] Ошибка загрузки реплик', error);
        }
        initSchedule();
        window.__opzScribeTest = {
            show: mode => showScribe(true, readDeadline(), mode),
            showHover: () => showScribe(true, readDeadline(), 'idle', { forceHover: true }),
            mood: () => currentMood,
            egg: () => currentEgg,
            showMood: mood => {
                if (mood !== 'normal' && !Object.hasOwn(moods, mood)) throw Error('Нет настроения в phrases.json: ' + mood);
                return showScribe(true, readDeadline(), 'tip', { mood });
            },
            showEgg: egg => {
                if (!Object.hasOwn(eggs, egg)) throw Error('Нет пасхалки в phrases.json: ' + egg);
                return showScribe(true, readDeadline(), 'tip', { egg });
            },
            lastEvent: () => lastEvent,
            showEvent: event => {
                if (!eventNames.includes(event) || !eventPhrases[event]) throw Error('Нет события в phrases.json: ' + event);
                return showScribe(true, readDeadline(), 'tip', { event });
            },
            themes: currentThemes,
            showTime: (theme = 'now') => {
                if (theme !== 'now' && !Object.hasOwn(timePhrases, theme)) {
                    throw Error('Нет темы в phrases.json: ' + theme);
                }
                return showScribe(true, readDeadline(), 'tip', { theme });
            },
            forgive: () => {
                if (readOffense()) return showScribe(true, readDeadline(), 'tip', { forgive: true });
            },
            offendedUntil: () => readOffense(),
            scenario: () => currentVisit,
            animations: () => ({ regular: readHistory('regular'), exits: readHistory('exits') }),
            hide: () => hideScribe(),
            click: () => onScribeClick(),
            resetTimer: () => {
                if (!scribeLoading && !scribeEl.classList.contains('visible')) {
                    planNext();
                    syncSchedule();
                }
            },
            nextAt: () => readDeadline(),
            tips: () => scribeTips,
            answers: () => scribeAnswers,
        };
        pageWin.__opzScribeTest = window.__opzScribeTest;
    }

    return { init, stop, notify };
})();
