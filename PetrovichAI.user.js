// ==UserScript==
// @name        Петрович AI
// @namespace   PAI
// @description Makes Zakupki better.
// @license MIT
// @downloadURL https://raw.githubusercontent.com/Antoz1/reestr-data/refs/heads/main/PetrovichAI.user.js
// @updateURL   https://raw.githubusercontent.com/Antoz1/reestr-data/refs/heads/main/PetrovichAI.meta.js
// @author      antoz
// @homepage    https://antoz.ru/
// @require     https://raw.githubusercontent.com/Antoz1/reestr-data/863baeea2f473e55a59a94622d4e136c3d00bba3/clippy/clippy.js#sha256=0be326613b4e105f86d70bafdcd36d8617fedae4647e0a55a09badbfb10fc694
// @grant       GM_setValue
// @grant       GM_getValue
// @grant       unsafeWindow
// @grant       GM_xmlhttpRequest
// @connect     xmlcalendar.ru
// @connect     trueconf.ru
// @connect     fas1.trueconf.ru
// @connect     *.trueconf.ru
// @connect     cdn.jsdelivr.net
// @connect     raw.githubusercontent.com
// @connect     self
// @run-at      document-idle
// @match       https://*.rts-tender.ru/*
// @version     0.3.7
// ==/UserScript==

(function () {
    'use strict';

    /*
     * Карта файла. Для перехода ищите имя функции или константы.
     * Хранилище и конфигурация           readStorage, FIELD, CALC_TYPES
     * Нормализация названий              PURCHASE_CLEANUP_RULES, CUSTOMER_CLEANUP_RULES
     * Панель, окна и блокировка таблицы  createPanel, showWindow, acquireTableLock
     * Таблица закупок и ОПЗ              parseDateTime, autoSetTableSize100, waitForTableUpdate
     * Сроки и рабочие дни                calcStagesFor, isWorkday, loadCustomHolidays
     * Скрепыш и проценты                 PetrovichClippy.init, initPercentCalculator
     * Заявки и «История»                 ensureApp504Enhancements, initParticipantInvolvement
     * Основания отклонений              ensureRejections, openRejections
     * Жалобы и уведомления               cnSubmit, cnBind
     * ГРБС и проверка участников         grbsWeekdayDate, checkoLinkHtml, initNdRegistry
     * Запуск и навигация                 init, bindPageEvents, refreshPage
     * Общие стили                        MAIN_CSS
     */

    // ============ ОКНО СТРАНИЦЫ ============
    let pageWin;
    try {
        pageWin = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
    } catch (e) {
        pageWin = window;
    }

    // ============ GM STORAGE HELPERS ============
    const hasGM = (typeof GM_setValue === 'function' && typeof GM_getValue === 'function');

    function readStorage(key) {
        try {
            if (hasGM) {
                const gm = GM_getValue(key, null);
                if (gm !== null && gm !== undefined && gm !== '') return gm;
            }
        } catch (e) {}
        try {
            return localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    }

    function writeStorage(key, value) {
        let saved = false;
        try {
            if (hasGM) {
                GM_setValue(key, value);
                saved = true;
            }
        } catch (e) {}
        try {
            localStorage.setItem(key, value);
            saved = true;
        } catch (e) {}
        return saved;
    }

    // Часть старых записей GM уже хранится в виде объектов.
    // Для сводки и истории сохраняем исходный режим чтения JSON.
    function readJson(key, fallback = null, { allowObject = false } = {}) {
        try {
            const raw = readStorage(key);
            if (!raw) return fallback;
            if (allowObject && typeof raw !== 'string') return raw;
            return JSON.parse(raw);
        } catch {
            return fallback;
        }
    }

    function writeJson(key, value) {
        try {
            writeStorage(key, JSON.stringify(value));
        } catch {
            // Ошибка сериализации не должна останавливать работу панели.
        }
    }

    // Только настройки и черновик. У старых копий без номера версии приоритет остаётся за GM.
    function latestUserCopy(key) {
        let latest = null;
        function consider(raw) {
            const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (!data || typeof data !== 'object' || Array.isArray(data)) return;
            if (key !== STORAGE_SETT && !data.step) return;
            const { _opzRevision = 0, ...value } = data;
            if (!Number.isSafeInteger(_opzRevision) || _opzRevision < 0) return;
            if (!latest || _opzRevision > latest.revision) latest = { revision: _opzRevision, value };
        }
        try {
            if (hasGM) consider(GM_getValue(key, null));
        } catch (e) {}
        try {
            consider(localStorage.getItem(key));
        } catch (e) {}
        return latest;
    }

    function saveUserCopy(key, value) {
        let saved = false;
        try {
            const previous = latestUserCopy(key);
            const revision = Math.max(Date.now(), (previous?.revision || 0) + 1);
            saved = writeStorage(key, JSON.stringify({ ...value, _opzRevision: revision }));
        } catch (e) {}
        const id = 'opz-save-error-' + key;
        const warning = document.getElementById(id);
        if (saved) {
            warning?.remove();
            return;
        }
        if (warning) return;
        const settingsFailed = key === STORAGE_SETT;
        const button = document.createElement('button');
        button.type = 'button';
        button.id = id;
        button.setAttribute('aria-live', 'assertive');
        button.style.cssText = 'position:fixed;left:2%;width:96%;z-index:2147483647;padding:10px;' +
            'color:white;background:#922020;border:0;cursor:pointer;font:14px sans-serif;' +
            (settingsFailed ? 'top:8px' : 'bottom:8px');
        button.textContent = (settingsFailed ? 'Настройки не сохранены.' : 'Черновик не сохранён.') +
            ' При перезагрузке изменения потеряются. Закрыть ×';
        button.onclick = () => button.remove();
        document.body.appendChild(button);
    }

    // ============ КОНФИГ ============
    const STORAGE_HISTORY = 'opz_panel_history_v1';
    const HISTORY_TTL_HOURS = 12;
    const HOLIDAYS_STORAGE_KEY = 'opz_holidays_cache_v1';
    const HOLIDAYS_TTL_MS = 24 * 60 * 60 * 1000;

    const LK_PATH_RE = /^\/customer\/lk\//;
    const TABLE_PATH_RE = /^\/customer\/lk\/Auctions\/Table/;
    const APP504_PATH_RE = /^\/customer\/lk\/App504\//i;
    const PARTICIPANT_PATH_RE = /^\/customer\/lk\/participant-involvement\//;

    const TABLE_SELECTOR = 'table[data-gridid="MyAuctionsGrid"]';
    const STORAGE_INFO = 'opz_panel_info_v1';
    const STORAGE_SETT = 'opz_panel_settings_v1';

    const FIELD = {
        NotificationNumber: 'NotificationNumber',
        PurchaseName: 'PurchaseName',
        CustomerNames: 'CustomerNames',
        ApplicationEndDate: 'ApplicationEndDate',
        ApplicationAmount: 'ApplicationAmount',
        PurchaseMethodTypeStringShort: 'PurchaseMethodTypeStringShort',
        LotStateString: 'LotStateString',
        Countdown: 'Countdown'
    };

    // ============ РЕЕСТРЫ ============
    // Универсально: добавляйте/удаляйте записи в массиве ниже.
    const REGISTRIES = [
        { name: 'Недост.св.', url: 'https://fas.gov.ru/pages/reestr_kompanij_nedostoverno' },
        { name: 'Росгвардия', url: 'https://rosguard.gov.ru/ru/page/index/proverka-otkrytyx-dannyx-licenzij' },
        { name: 'НОПРИЗ', url: 'https://reestr.nopriz.ru/' },
        { name: 'НОСТРОЙ', url: 'https://reestr.nostroy.ru/' },
        { name: 'БФО', url: 'https://bo.nalog.gov.ru/' },
        { name: 'ЕГРЮЛ', url: 'https://egrul.nalog.ru/' }
    ];

    // ============ КОНФИГ КАЛЬКУЛЯТОРА СРОКОВ ============
    const CALC_TYPES = [{
        key: 'short',
        name: 'КОРОТКИЙ КОНКУРС',
        stages: {
            publish: [{
                code: 'ОПЗ',
                label: 'не менее 15 дн.',
                days: 15,
                source: 'pub'
            },
                      {
                          code: 'РИО',
                          label: 'не позднее 2 р.дн.',
                          days: 2,
                          source: 'prev'
                      },
                      {
                          code: 'Итоги',
                          label: 'не позднее 1 р.дн. от Р2',
                          days: 1,
                          source: 'prev'
                      }
                     ],
            changes: [{
                code: 'ОПЗ',
                label: 'не менее 10 дн.',
                days: 10,
                source: 'pub'
            },
                      {
                          code: 'РИО',
                          label: 'не позднее 2 р.дн.',
                          days: 2,
                          source: 'prev'
                      },
                      {
                          code: 'Итоги',
                          label: 'не позднее 1 р.дн. от Р2',
                          days: 1,
                          source: 'prev'
                      }
                     ]
        }
    },
                        {
                            key: 'auction',
                            name: 'АУКЦИОН',
                            stages: {
                                publish: [{
                                    code: 'ОПЗ',
                                    label: 'не менее 7 дн.',
                                    days: 7,
                                    source: 'pub'
                                },
                                          {
                                              code: 'Итоги',
                                              label: 'не позднее 2 р.дн. от ОПЗ',
                                              days: 2,
                                              source: 'prev'
                                          }
                                         ],
                                changes: [{
                                    code: 'ОПЗ',
                                    label: 'не менее 3 дн.',
                                    days: 3,
                                    source: 'pub'
                                },
                                          {
                                              code: 'Итоги',
                                              label: 'не позднее 2 р.дн. от ОПЗ',
                                              days: 2,
                                              source: 'prev'
                                          }
                                         ]
                            }
                        },
                        {
                            key: 'auction-large',
                            name: 'АУКЦИОН > 300 млн. / СМР > 2 млрд.',
                            stages: {
                                publish: [{
                                    code: 'ОПЗ',
                                    label: 'Не менее 15 дн.',
                                    days: 15,
                                    source: 'pub'
                                },
                                          {
                                              code: 'Итоги',
                                              label: 'Не позднее 2 р.дн. от ОПЗ',
                                              days: 2,
                                              source: 'prev'
                                          }
                                         ],
                                changes: [{
                                    code: 'ОПЗ',
                                    label: 'Не менее 7 дн.',
                                    days: 7,
                                    source: 'pub'
                                },
                                          {
                                              code: 'Итоги',
                                              label: 'Не позднее 2 р.дн. от ОПЗ',
                                              days: 2,
                                              source: 'prev'
                                          }
                                         ]
                            }
                        }
                       ];

    // ============ УТИЛИТЫ ============
    // Месяцы нумеруются с 1. Проверка после создания отсекает даты вроде 31 апреля.
    function makeLocalDate(y, m, d, minYear = -Infinity, maxYear = Infinity) {
        if (!isFinite(y) || !isFinite(m) || !isFinite(d)) return null;
        if (y < 100) y += 2000;
        if (y < minYear || y > maxYear || m < 1 || m > 12 || d < 1 || d > 31) return null;
        const dt = new Date(y, m - 1, d);
        dt.setHours(0, 0, 0, 0);
        if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
        return dt;
    }

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const pad = (n) => String(n).padStart(2, '0');
    const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    } [c]));
    const norm = (v) => String(v ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const todayStr = () => {
        const d = new Date();
        return `${pad(d.getDate())}.${pad(d.getMonth()+1)}.${d.getFullYear()}`;
    };
    const nowStr = () => {
        const d = new Date();
        return `${pad(d.getDate())}.${pad(d.getMonth()+1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    const formatDate = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
    const formatDateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    const isTablePage = () => location.hostname.endsWith('rts-tender.ru') && TABLE_PATH_RE.test(location.pathname);
    const isApp504Page = () => location.hostname.endsWith('rts-tender.ru') && APP504_PATH_RE.test(location.pathname);
    const isParticipantPage = () => location.hostname.endsWith('rts-tender.ru') && PARTICIPANT_PATH_RE.test(location.pathname);
    const isLkPage = () => location.hostname.endsWith('rts-tender.ru') && LK_PATH_RE.test(location.pathname);

    const displayShort = (notice) => {
        if (!notice || notice.length < 4) return notice || '—';
        const last4 = notice.slice(-4);
        return last4[0] === '0' ? notice.slice(-3) : last4;
    };

    const formatMoney = (value) => {
        const rounded = Math.round(value * 100) / 100;
        const [intPart, decPart] = rounded.toFixed(2).split('.');
        const formatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
        return `${formatted},${decPart}`;
    };

    // ============ ФИЛЬТРЫ НАИМЕНОВАНИЙ (порт правил ТГ-бота) ============
    const NAME_FILTERS_VERSION = 1;

    // Python \w и \b юникодные, JS — нет. Транслируем в кириллические классы и границы.
    const RE_WORD_CHARS = '0-9A-Za-zА-Яа-яЁё_';
    const RE_BOUNDARY = '(?:(?<![' + RE_WORD_CHARS + '])(?=[' + RE_WORD_CHARS + '])|(?<=[' +
          RE_WORD_CHARS + '])(?![' + RE_WORD_CHARS + ']))';
    const RE_NOT_BOUNDARY = '(?:(?<=[' + RE_WORD_CHARS + '])(?=[' + RE_WORD_CHARS + '])|(?<![' +
          RE_WORD_CHARS + '])(?![' + RE_WORD_CHARS + ']))';

    function pyPatternToJs(src) {
        let out = '';
        for (let i = 0; i < src.length; i++) {
            const ch = src[i];
            if (ch !== '\\') {
                out += ch;
                continue;
            }
            const next = src[i + 1];
            i++;
            if (next === 'w') out += '[' + RE_WORD_CHARS + ']';
            else if (next === 'W') out += '[^' + RE_WORD_CHARS + ']';
            else if (next === 'b') out += RE_BOUNDARY;
            else if (next === 'B') out += RE_NOT_BOUNDARY;
            else out += '\\' + (next === undefined ? '' : next);
        }
        return out;
    }

    function compileNameRules(rules) {
        return rules.slice()
            .sort((a, b) => (b.pr || 0) - (a.pr || 0))
            .map((r) => ({
            re: new RegExp(pyPatternToJs(r.p), 'gi'),
            rep: r.r
        }));
    }

    function applyNameRules(text, compiled) {
        let out = String(text ?? '');
        for (const rule of compiled) {
            out = typeof rule.rep === 'function' ?
                out.replace(rule.re, (...args) => rule.rep(args)) :
            out.replace(rule.re, () => rule.rep);
        }
        return out.trim();
    }

    function instRule(phrase, rep, pr) {
        return {
            p: '\\b(?:' + phrase.trim().split(/\s+/).join('\\s+') + ')\\b',
            r: rep,
            pr: pr
        };
    }

    // ---- сокращения объекта закупки ----
    const WORK_ABBR = {
        'строительству': 'СМР',
        'реконструкции': 'РЕК',
        'капитальному ремонту': 'КАП',
        'замене и модернизации': 'Замена и модернизация',
        'замене': 'Замена',
        'модернизации': 'Модернизация',
        'установке': 'Установка',
        'реновации': 'Реновация',
        'созданию': 'Создание',
        'развитию': 'Развитие',
        'сохранению': 'Сохранение',
        'подготовке': 'Подготовка'
    };

    function getWorkAbbr(workType) {
        const s = String(workType ?? '').replace(/\s+/g, ' ').trim();
        const key = s.toLowerCase();
        return WORK_ABBR[key] !== undefined ? WORK_ABBR[key] : s;
    }

    const PURCHASE_CLEANUP_RULES = [{
        p: String.raw`Выполнение\s+работ\s+и\s+оказание\s+услуг,\s+связанных\s+с(\s+одновременн\w+)?\s+выполнением\s+инженерных\s+изысканий,\s+подготовкой\s+проектной\s+документации(\s+\(путем\s+внесения\s+изменений\))?,\s+разработкой\s+рабочей\s+документации,\s+выполнением\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)(,)?`,
        r: (m) => 'ПИР+' + getWorkAbbr(m[3]),
        pr: 115
    },
                                    {
                                        p: String.raw`Выполнение\s+работ\s+и\s+оказан\w+\s+услуг\s*,\s*связанных\s+с(\s+одновременн\w+)?\s+выполнением\s+инженерных\s+изысканий\s*,\s*подготовкой\s+проектной\s+документации(\s*,\s*разработкой\s+рабочей\s+документации)?(\s+\(путем\s+внесения\s+изменений\))?\s*,\s*(завершением|выполнени\w+)\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)(,)?`,
                                        r: (m) => 'ПИР+' + getWorkAbbr(m[5]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ\s+и\s+оказание\s+услуг\s+по\s+подготовке\s+проектной\s+документации(\s+\(путем\s+внесения\s+изменений\))?,\s+(завершением|выполнени\w+)\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)(,)?`,
                                        r: (m) => 'ПИР+' + getWorkAbbr(m[3]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ(\s+и\s+оказание\s+услуг)?(,\s+связанных)?\s+с(\s+одновременн\w+)?(\s+выполнением\s+инженерных\s+изысканий,)?(\s+подготовкой\s+проектной\s+документации|\s+разработкой\s+проектной\s+и\s+рабочей документации),(\s+выполнением\s+строительно-монтажных\s+работ|\s+выполнением\s+работ)(,)?\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)(,)?`,
                                        r: (m) => 'ПИР+' + getWorkAbbr(m[8]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ(\s+и\s+оказание\s+услуг)?,\s+связанных\s+с(\s+одновременн\w+)?\s+подготовкой\s+проектной\s+документации,\s+разработкой\s+рабочей\s+документации(\s+\(путем\s+внесения\s+изменений\))?,\s+(завершением|выполнени\w+)\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)(,)?`,
                                        r: (m) => 'ПИР+' + getWorkAbbr(m[5]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ(\s+и\s+оказание\s+услуг)?\s*,\s*связанных\s+с(\s+одновременн\w+)?\s+выполнением\s+работ\s+по\s+(подготовке|разработке)\s+проектной\s+документации(\s+\(путем\s+внесения\s+изменен\w+\))?\s*,\s*(завершением|выполнени\w+)\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)`,
                                        r: (m) => 'ПИР+' + getWorkAbbr(m[6]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ(\s+и\s+оказание\s+услуг)?\s*,\s*связанных\s+с(\s+одновременн\w+)?\s+выполнением(\s+инженерных\s+изысканий,)?((\s+работ\s+по)?\s+подготовк\w+\s+проектной\s+документации,)?(\s+рабочей\s+документации(\s+\(путем\s+внесения\s+изменений\))?)?(\s+и\s+|\s*,\s*)(завершением|выполнени\w+)\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)`,
                                        r: (m) => 'ПИР+' + getWorkAbbr(m[10]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)(\s+объекта\s+капитального\s+строительства|\s+местных\s+трубопроводов\s+воды\s+или\s+сточных\s+вод|\s+местных\s+трубопроводов\s+горячей\s+воды)?(,\s+связанных)?\s+с\s+одновременным\s+выполнением\s+инженерных\s+изысканий,\s+подготовкой\s+проектной\s+документации,\s+разработкой\s+рабочей\s+документации(,)?`,
                                        r: (m) => 'ПИР+' + getWorkAbbr(m[1]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)(\s*,\s*)?\s+выполнение\s+работ\s+по\s+подготовке\s+проектной\s+документации\s+и\s+выполнению\s+инженерных\s+изысканий`,
                                        r: (m) => 'ПИР+' + getWorkAbbr(m[1]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)(\s+и\s+оказание\s+услуг)?\s*,\s*связанных\s+с(\s+одновременн\w+)?\s+выполнением\s+инженерных\s+изысканий\s*,\s*((\s+работ\s+по)?\s+подготовк\w+\s+проектной\s+документации)?(\s+и\s+|\s*,\s*)\s+разработкой\s+рабочей\s+документации(\s+\(путем\s+внесения\s+изменений\))?`,
                                        r: (m) => 'ПИР+' + getWorkAbbr(m[1]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ\s+по\s+подготовке\s+проектной\s+документации(\s+и\s+выполнению\s+инженерных\s+изысканий)?(\s+\(путем\s+внесения\s+изменений\))?,\s+(выполнени\w+|завершени\w+)\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)`,
                                        r: (m) => 'ПИР+' + getWorkAbbr(m[4]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`(Выполнени\w+|Завершени\w+)\s+работ\s+по\s+(капитальному\s+ремонту|строительству|реконструкции)`,
                                        r: (m) => getWorkAbbr(m[2]),
                                        pr: 115
                                    },
                                    {
                                        p: String.raw`(Выполнени\w+|Завершени\w+)\s+проектных(\s*,\s*|\s+и\s+)изыскательских(\s+работ)?(\s+\(путем\s+внесения\s+изменений\))?(\s*,\s*|\s+и\s+)(выполнение\s+)?(строительно-монтажных\s+работ|работ\s+по\s+строительству\s+объекта)`,
                                        r: 'ПИР+СМР',
                                        pr: 110
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ\s+по\s+разработке\s+рабочей\s+документации,\s+строительств\w+`,
                                        r: 'ПИР+СМР',
                                        pr: 110
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ\s+по\s+корректировке\s+проектной\s+документации(\s+\(путем\s+внесения\s+изменений\))?(,)?`,
                                        r: 'ПИР+',
                                        pr: 110
                                    },
                                    {
                                        p: String.raw`Выполнение\s+строительно-монтажных\s+работ|Выполнение\s+работ\s+по\s+завершению\s+строительства`,
                                        r: 'СМР',
                                        pr: 110
                                    },
                                    {
                                        p: String.raw`Выполнение\s+работ\s+по\s+разработке\s+архитектурно-планировочной\s+концепции,\s+проекта\s+благоустройства,\s+проекта\s+освоения\s+лесов`,
                                        r: 'ПИР на благоустройство',
                                        pr: 110
                                    },
                                    {
                                        p: String.raw`(\s*,\s*)?(\s+с|\s+включая)\s+разработк\w+\s+архитектурно-планировочной\s+концепции(,|\s+и)\s+проекта\s+благоустройства(,\s+проекта\s+освоения\s+лесов)?|(\s*,\s*)?\s+включая\s+разработку\s+проекта\s+благоустройства(\s+территории\s+лесопарковой\s+зоны)`,
                                        r: '+ПИР',
                                        pr: 100
                                    },
                                    {
                                        p: String.raw`выполнение(\s+комплекса)?\s+работ\s+по(\s+круглогодичному)?\s+содержан\w+`,
                                        r: 'Содержание',
                                        pr: 100
                                    },
                                    {
                                        p: String.raw`выполнение(\s+комплекса)?\s+работ\s+по(\s+круглогодичному)?\s+текущ\w+\s+ремон\w+`,
                                        r: 'Текущий ремонт',
                                        pr: 100
                                    },
                                    {
                                        p: String.raw`выполнение(\s+комплекса)?\s+работ\s+по\s+благоустр\w+(\s+территории\s+лесопарковой\s+зоны)?`,
                                        r: 'Благоустройство',
                                        pr: 100
                                    },
                                    {
                                        p: String.raw`выполнение(\s+комплекса)?\s+работ\s+по\s+(замене\s+и\s+модернизации|замене|модернизации|реновации|установке|созданию|развитию|сохранению|подготовке)(\s+территории\s+лесопарковой\s+зоны)?`,
                                        r: (m) => getWorkAbbr(m[2]),
                                        pr: 100
                                    },
                                    {
                                        p: String.raw`выполнение\s+работ,\s+связанных\s+с\s+осуществлением\s+регулярных\s+перевозок`,
                                        r: 'Регулярные перевозки',
                                        pr: 100
                                    },
                                    {
                                        p: String.raw`оказан\w+\s+услуг\s+по`,
                                        r: 'Услуги по',
                                        pr: 100
                                    },
                                    {
                                        p: String.raw`(\s*,\s*)?и\s+поставке\s+и\s+вводу\s+в\s+эксплуатацию`,
                                        r: '+поставка',
                                        pr: 100
                                    },
                                    {
                                        p: String.raw`\b(?:средн\w+\s+общеобразовательн\w+\s+школ\w+)\b`,
                                        r: 'СОШ',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`\b(?:детск\w+\s+сад\w*)\b`,
                                        r: 'ДС',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`\b(?:государственн\w+\s+бюджетн\w+\s+учрежден\w+\s+здравоохранения)\b`,
                                        r: 'ГБУЗ',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`\b(?:муниципальн\w+\s+учрежден\w+\s+дополнительного\s+образования)\b`,
                                        r: 'МУ ДО',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`детск\w+\s+игров\w+\s+площад\w+`,
                                        r: 'ДИП',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`блочно-модульн\w+\s+котельн\w+`,
                                        r: 'БМК',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`\b(?:(городск\w+|муниципальн\w+)\s+округ\w*)\b`,
                                        r: 'го',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`\b(?:улиц(ы|а|е|ей))\b`,
                                        r: 'ул.',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`\b(?:микрорайон(а|е|у|ом))\b`,
                                        r: 'мкр.',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`\b(?:город(а|е|у|ом)?)\b`,
                                        r: 'г.',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`шоссе`,
                                        r: 'ш.',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`\b(?:деревн\w+)\b`,
                                        r: 'дер.',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`водозаборн\w+\s+уз\w+`,
                                        r: 'ВЗУ',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`автомобильн\w+\s+дорог\w*`,
                                        r: 'а/д',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`железнодорожн\w+\s+пут\w+`,
                                        r: 'ж/д',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`на\s+железнодорожн\w+`,
                                        r: 'ж/д',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`транспортн\w+\s*-\s*пересадочн\w+\s*уз\w+`,
                                        r: 'ТПУ',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`един\w+\s+региональн\w+\s+информационн\w+\s+систем\w+`,
                                        r: 'ЕРИС',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`пар\w+\s+культуры\s+и\s+отдыха`,
                                        r: 'ПКиО',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`объект\w+\s+культурн\w+\s+наследия`,
                                        r: 'ОКН',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`канализац\w+(\s*-\s*|\s+)насосн\w+\s+станц\w+`,
                                        r: 'КНС',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`(участк\w+\s+)?теплов\w+\s+сет\w+|(участк\w+\s+)?сет\w+\s+теплоснаб\w+`,
                                        r: 'теплосетей',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`программн\w+\s*-\s*аппаратн\w+\s*комплекс\w+`,
                                        r: 'ПАК',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`программн\w+\s*обеспеч\w+`,
                                        r: 'ПО',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`един\w+\s+информационн\w+\s*-\s*аналитическ\w+\s+систем\w+`,
                                        r: 'ЕИАС',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`жилищн\w+\s*-\s*коммунально\w+\s+хозяйств\w+`,
                                        r: 'ЖКХ',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`государственн\w+\s+информационн\w+\s+систем\w+`,
                                        r: 'ГИС',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`един\w+\s+медицинск\w+\s+информационн\w+\s*-\s*аналитическ\w+\s+систем\w+`,
                                        r: 'ЕМИАС',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`научн\w+\s*-\s*исслед\w+\s+работ\w+`,
                                        r: 'НИР',
                                        pr: 90
                                    },
                                    {
                                        p: String.raw`(\s+и|\s+с)?\s+поставк\w+\s+оборудования(\s*,\s*)?`,
                                        r: '',
                                        pr: 25
                                    },
                                    {
                                        p: String.raw`местных\s+трубопроводов\s+горячей\s+воды`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`и\s+багажа\s+автомобильным\s+транспортом\s+по\s+регулируемым\s+тарифам(\s+по\s+маршрутам\s+регулярных\s+перевозок)?`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`регионального\s+или\s+межмуниципального\s+значения`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`осуществляемому\s+в\s+целях\s+оборудования\s+и\s+модернизации\s+систем\s+противопожарной\s+защиты`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`необходимого\s+для\s+обеспечения\s+эксплуатации(\s+такого)?\s+объекта(\s*,\s*)?`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`по\s+меропр\w+`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`на территории|муниципальных образований`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`\(развитие\s+инфраструктуры\s+парков\s+культуры\s+и\s+отдыха\)|\(развитие\s+инфраструктуры\s+парка\s*-\s*санитарная\s+расчистка\s+территории\)`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`в\s+рамках\s+реализации\s+проекта\s+«Светлый город»`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`оборудованных\s+автоматизированной\s+системой\s+управления\s+наружным\s+освещением`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`\b(?:московск\w+\s+област(ь|и))(\s*,\s*)\b`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`\b(\s*,\s*|\s*|в)(?:московск\w+\s+област(ь|и))\b`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`\b(?:московск\w+\s+област(ь|и))\b`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`(линейного\s+)?объекта\s+капитального\s+строительства(\s+в\s+сфере\s+образования)?(,)?`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`\b(?:(по|линейного)?\s+объект\w+)\b`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`в \d{4}\s*-\s*\d{4}\s*гг\.?`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`на \d{4}\s*-\s*\d{4}\s*гг\.?`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`на период \d{4}\s*-\s*\d{4}\s*гг\.?`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`в \d{4}\s*году`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`в \d{4}\s*-\s*\d{4}\s*годах`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`на \d{4}\s*год`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`на \d{4}\s*-\s*\d{4}\s*годы`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`в\s+целях\s+расширения\s+мощностей\s+проекта\s+«Прогрессивный\s+ЦОД»`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`(,\s*)?для\s+(нужд\s+)подсистемы\s+унифицированного\s+хранения\s+данных`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`(\s*,\s*)?для(\s+нужд)?(\s+государственных|\s+муниципальных|\s+образовательных)?\s+учреждений(\s+здравоохранения)?`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`для\s+(эндопротезирования|лечения\s+ишемического\s+инсульта|травматологии\s+и\s+остеосинтеза|анестезиологии\s+и\s+реанимации|эндоваскулярной\s+и\s+сосудистой\s+хирургии|электрохирургии|проведения\s+офтальмологических\s+хирургических\s+вмешательств|внутрисосудистых\s+ультразвуковых\s+исследований)`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`для\s+проведения\s+(офтальмологических\s+хирургических\s+|эндоскопических\s+диагностических\s+и\s+оперативных\s+)вмешательств`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`(,\s*)?для\s+органов\s+государственной\s+власти`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`(\s*)\(в т\.ч\. ПИР\)|\(в т\.ч\. ПИР и ТП\)`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`круглогодичному`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`(,\s*)?(расположенн\w+)?\s+по\s+адресу`,
                                        r: '',
                                        pr: 20
                                    },
                                    {
                                        p: String.raw`\s+`,
                                        r: ' ',
                                        pr: 10
                                    },
                                    {
                                        p: String.raw`:{2,}`,
                                        r: ':',
                                        pr: 10
                                    },
                                    {
                                        p: String.raw`\s*(-|–)\s*`,
                                        r: '-',
                                        pr: 10
                                    },
                                    {
                                        p: String.raw`\s*:\s*`,
                                        r: ': ',
                                        pr: 10
                                    },
                                    {
                                        p: String.raw`^\s*|\s*$`,
                                        r: '',
                                        pr: 10
                                    }
                                   ];

    // ---- округа ----
    const ORIGINAL_DISTRICT_NAMES = [
        'Балашиха', 'Богородский', 'Бронницы', 'Власиха', 'Воскресенск', 'Восход',
        'Долгопрудный', 'Домодедово', 'Дубна', 'Жуковский', 'Звёздный городок', 'Кашира',
        'Клин', 'Коломна', 'Королёв', 'Котельники', 'Красногорск', 'Краснознаменск',
        'Ленинский', 'Лобня', 'Лосино-Петровский', 'Лыткарино', 'Люберцы', 'Молодёжный',
        'Мытищи', 'Наро-Фоминский', 'Одинцовский', 'Орехово-Зуевский', 'Павлово-Посадский',
        'Подольск', 'Пушкинский', 'Реутов', 'Сергиево-Посадский', 'Серпухов', 'Солнечногорск',
        'Ступино', 'Талдомский', 'Фрязино', 'Химки', 'Черноголовка', 'Щёлково', 'Электросталь',
        'Волоколамский', 'Дмитровский', 'Егорьевск', 'Зарайск', 'Истра', 'Лотошино',
        'Луховицы', 'Можайский', 'Раменский', 'Рузский', 'Серебряные Пруды', 'Чехов',
        'Шатура', 'Шаховская'
    ];

    function generateDistrictForms(name) {
        const upper = name.toUpperCase();
        const forms = new Set([upper]);
        if (upper.endsWith('ИЙ')) {
            const base = upper.slice(0, -2);
            ['ИЙ', 'ОГО', 'ОМУ', 'ИМ', 'ОМ'].forEach((e) => forms.add(base + e));
        } else if (upper.endsWith('АЯ')) {
            const base = upper.slice(0, -2);
            ['АЯ', 'ОЙ', 'УЮ', 'Е'].forEach((e) => forms.add(base + e));
        } else if (upper.endsWith('А')) {
            const base = upper.slice(0, -1);
            ['А', 'И', 'У', 'ОЙ', 'Е'].forEach((e) => forms.add(base + e));
        }
        if (name.includes('-')) {
            const parts = upper.split('-');
            const last = parts[parts.length - 1];
            const head = parts.slice(0, -1);
            if (last.endsWith('ИЙ')) {
                const b = last.slice(0, -2);
                ['ИЙ', 'ОГО', 'ОМУ', 'ИМ', 'ОМ'].forEach((e) => forms.add(head.concat(b + e).join('-')));
            } else if (last.endsWith('А')) {
                const b = last.slice(0, -1);
                ['А', 'И', 'У', 'ОЙ', 'Е'].forEach((e) => forms.add(head.concat(b + e).join('-')));
            }
            forms.add(parts.join('-'));
        }
        return forms;
    }

    const districtKey = (s) => String(s).toUpperCase().replace(/Е/g, 'Ё');
    const DISTRICT_FORM_MAP = new Map();
    ORIGINAL_DISTRICT_NAMES.forEach((name) => {
        generateDistrictForms(name).forEach((form) => {
            DISTRICT_FORM_MAP.set(districtKey(form), name);
        });
    });
    ['ОДИНЦОВСКОГО', 'ОДИНЦОВСКОМУ', 'ОДИНЦОВСКИМ', 'ОДИНЦОВСКОМ'].forEach((form) => {
        DISTRICT_FORM_MAP.set(districtKey(form), 'Одинцовский');
    });

    function districtFormPattern(formKey) {
        let out = '';
        for (const ch of formKey) {
            out += ch === 'Ё' ? '[ЁЕ]' : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }
        return out;
    }

    const DISTRICT_RE = new RegExp(
        RE_BOUNDARY + '(?:' +
        Array.from(DISTRICT_FORM_MAP.keys())
        .sort((a, b) => b.length - a.length)
        .map(districtFormPattern)
        .join('|') +
        ')' + RE_BOUNDARY, 'gi');

    const DISTRICT_RULES_COMPILED = [{
        re: DISTRICT_RE,
        rep: (m) => DISTRICT_FORM_MAP.get(districtKey(m[0])) || m[0]
    }];

    // ---- заказчики ----
    const CUSTOMER_CLEANUP_RULES = [
        instRule('АВТОНОМНОЕ УЧРЕЖДЕНИЕ', 'АУ', 1),
        instRule('АВТОНОМНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'АУК', 2),
        instRule('БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ', 'БУ', 1),
        instRule('БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'БУК', 2),
        instRule('ГОСУДАРСТВЕННОЕ АВТОНОМНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ ВЫСШЕГО ОБРАЗОВАНИЯ', 'ГАОУ ВО', 5),
        instRule('ГОСУДАРСТВЕННОЕ АВТОНОМНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ ДОПОЛНИТЕЛЬНОГО ПРОФЕССИОНАЛЬНОГО ОБРАЗОВАНИЯ', 'ГАОУ ДПО', 6),
        instRule('ГОСУДАРСТВЕННОЕ АВТОНОМНОЕ ПРОФЕССИОНАЛЬНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'ГАПОУ', 4),
        instRule('ГОСУДАРСТВЕННОЕ АВТОНОМНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ГАУК', 3),
        instRule('ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'ГБОУ', 3),
        instRule('ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ ПРОФЕССИОНАЛЬНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'ГБПОУ', 4),
        instRule('ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ', 'ГБУ', 2),
        instRule('ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ ЗДРАВООХРАНЕНИЯ', 'ГБУЗ', 3),
        instRule('ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ГБУК', 3),
        instRule('ГОСУДАРСТВЕННОЕ КРАЕВОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ', 'ГКБУ', 3),
        instRule('ГОСУДАРСТВЕННОЕ КРАЕВОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ГКБУК', 4),
        instRule('ГОСУДАРСТВЕННОЕ КАЗ[ЕЁ]ННОЕ УЧРЕЖДЕНИЕ', 'ГКУ', 1),
        instRule('ГОСУДАРСТВЕННОЕ КАЗ[ЕЁ]ННОЕ УЧРЕЖДЕНИЕ ЗДРАВООХРАНЕНИЯ', 'ГКУЗ', 3),
        instRule('ГОСУДАРСТВЕННОЕ КАЗ[ЕЁ]ННОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ГКУК', 3),
        instRule('ГОСУДАРСТВЕННОЕ ОБРАЗОВАТЕЛЬНОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ГОБУК', 4),
        instRule('ГОСУДАРСТВЕННОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ ВЫСШЕГО ОБРАЗОВАНИЯ', 'ГОУ ВО', 4),
        instRule('ГОСУДАРСТВЕННОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ ВЫСШЕГО ПРОФЕССИОНАЛЬНОГО ОБРАЗОВАНИЯ', 'ГОУ ВПО', 5),
        instRule('ГОСУДАРСТВЕННОЕ ПРОФЕССИОНАЛЬНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'ГПОУ', 3),
        instRule('ГОСУДАРСТВЕННОЕ УНИТАРНОЕ ПРЕДПРИЯТИЕ', 'ГУП', 2),
        instRule('ГОСУДАРСТВЕННОЕ УЧРЕЖДЕНИЕ', 'ГУ', 1),
        instRule('ГОСУДАРСТВЕННОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ГУК', 2),
        instRule('КРАЕВОЕ ГОСУДАРСТВЕННОЕ АВТОНОМНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'КГАУК', 4),
        instRule('КРАЕВОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ НАУЧНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'КГБНУК', 5),
        instRule('КРАЕВОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ', 'КГБУ', 3),
        instRule('КРАЕВОЕ ГОСУДАРСТВЕННОЕ КАЗ[ЕЁ]ННОЕ УЧРЕЖДЕНИЕ', 'КГКУ', 3),
        instRule('КРАЕВОЕ ГОСУДАРСТВЕННОЕ УЧРЕЖДЕНИЕ', 'КГУ', 2),
        instRule('МУНИЦИПАЛЬНОЕ АВТОНОМНОЕ ОБЩЕОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'МАОУ', 3),
        instRule('МУНИЦИПАЛЬНОЕ АВТОНОМНОЕ УЧРЕЖДЕНИЕ', 'МАУ', 2),
        instRule('МУНИЦИПАЛЬНОЕ АВТОНОМНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'МАУК', 3),
        instRule('МУНИЦИПАЛЬНОЕ БЮДЖЕТНОЕ ОБЩЕОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'МБОУ', 3),
        instRule('МУНИЦИПАЛЬНОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ', 'МБУ', 2),
        instRule('МУНИЦИПАЛЬНОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ ДОПОЛНИТЕЛЬНОГО ОБРАЗОВАНИЯ', 'МБУДО', 4),
        instRule('МУНИЦИПАЛЬНОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'МБУК', 3),
        instRule('МУНИЦИПАЛЬНОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ ДОПОЛНИТЕЛЬНОГО ОБРАЗОВАНИЯ', 'МБУКДО', 5),
        instRule('МУНИЦИПАЛЬНОЕ КАЗ[ЕЁ]ННОЕ УЧРЕЖДЕНИЕ', 'МКУ', 2),
        instRule('МУНИЦИПАЛЬНОЕ КАЗ[ЕЁ]ННОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'МКУК', 3),
        instRule('МУНИЦИПАЛЬНОЕ УЧРЕЖДЕНИЕ', 'МУ', 1),
        instRule('МУНИЦИПАЛЬНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'МУК', 2),
        instRule('НЕГОСУДАРСТВЕННОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ ВЫСШЕГО ПРОФЕССИОНАЛЬНОГО ОБРАЗОВАНИЯ', 'НОУ ВПО', 5),
        instRule('ОБЩЕОБРАЗОВАТЕЛЬНАЯ АВТОНОМНАЯ НЕКОММЕРЧЕСКАЯ ОРГАНИЗАЦИЯ', 'ОАНО', 3),
        instRule('ОБЛАСТНОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ОБУК', 3),
        instRule('ОБЛАСТНОЕ ГОСУДАРСТВЕННОЕ АВТОНОМНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ОГАУК', 4),
        instRule('ОБЛАСТНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ОГБУК', 4),
        instRule('ОБЛАСТНОЕ ГОСУДАРСТВЕННОЕ КАЗ[ЕЁ]ННОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ОГКУК', 4),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ АВТОНОМНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ ВЫСШЕГО ОБРАЗОВАНИЯ', 'ФГАОУ ВО', 6),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ АВТОНОМНОЕ УЧРЕЖДЕНИЕ ВЫСШЕГО ПРОФЕССИОНАЛЬНОГО ОБРАЗОВАНИЯ', 'ФГАОУ ВПО', 7),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ ВОЕННОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ ВЫСШЕГО ОБРАЗОВАНИЯ', 'ФГБВОУ ВО', 7),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ НАУЧНО-ИССЛЕДОВАТЕЛЬСКОЕ УЧРЕЖДЕНИЕ', 'ФГБНИУ', 5),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ НАУЧНОЕ УЧРЕЖДЕНИЕ', 'ФГБНУ', 4),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'ФГБОУ', 4),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ', 'ФГБУ', 3),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ФГБУК', 4),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ НАУКИ', 'ФГБУН', 4),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ КАЗ[ЕЁ]ННОЕ ВОЕННОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'ФГКВОУ', 5),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ КАЗ[ЕЁ]ННОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'ФГКОУ', 4),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'ФГОУ', 3),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ УЧРЕЖДЕНИЕ', 'ФГУ', 2),
        instRule('ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ УНИТАРНОЕ ПРЕДПРИЯТИЕ', 'ФГУП', 3),
        instRule('ФЕДЕРАЛЬНОЕ КАЗ[ЕЁ]ННОЕ УЧРЕЖДЕНИЕ', 'ФКУ', 2),
        instRule('ФЕДЕРАЛЬНОЕ КАЗ[ЕЁ]ННОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ', 'ФКУК', 3),
        instRule('ЧАСТНОЕ ПРОФЕССИОНАЛЬНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ', 'ЧПОУ', 3),
        instRule('УПРАВЛЕНИЕ ЖИЛИЩНО-КОММУНАЛЬНОГО ХОЗЯЙСТВА И СОДЕРЖАНИЕ МУНИЦИПАЛЬНОГО ИМУЩЕСТВА', 'УЖКХиСМ', 10),
        instRule('ОДИНЦОВСКИЙ ПАРК КУЛЬТУРЫ, СПОРТА И ОТДЫХА', 'ОПКСИО', 10),
        instRule('ПАРКИ КУЛЬТУРЫ И ОТДЫХА', 'ПКО', 10),
        instRule('ПАРКИ ГОРОДСКОГО ОКРУГА ВОСКРЕСЕНСК', 'ПГО', 10),
        instRule('СЛУЖБА ДОРОЖНОГО ХОЗЯЙСТВА И БЛАГОУСТРОЙСТВА', 'СДХиБ', 10),
        instRule('ДИРЕКЦИЯ ОБСЛУЖИВАНИЯ ДОРОЖНОГО ХОЗЯЙСТВА И БЛАГОУСТРОЙСТВА', 'ДОДХиБ', 10),
        instRule('ДИРЕКЦИЯ заказчика капитального строительства', 'ДЗКС', 10),
        instRule('БЛАГОУСТРОЙСТВО, ЖИЛИЩНО-КОММУНАЛЬНОЕ ХОЗЯЙСТВО И ДОРОЖНОЕ ХОЗЯЙСТВО', 'БЖКХиДХ', 10),
        instRule('УПРАВЛЕНИЕ КАПИТАЛЬНОГО СТРОИТЕЛЬСТВА', 'УКС', 10),
        {
            p: String.raw`\b(?:управление(?:\s+по)?\s+образовани(?:я|ю))\b`,
            r: 'УпрОбр',
            pr: 10
        },
        {
            p: String.raw`\b(?:управление\s+(жилищно-коммунального\s+хозяйства|жкх))\b`,
            r: 'УЖКХ',
            pr: 10
        },
        instRule('УПРАВЛЕНИЕ ДОРОЖНОГО ХОЗЯЙСТВА', 'УДХ', 10),
        instRule('УПРАВЛЕНИЕ ТРАНСПОРТНОГО ОБСЛУЖИВАНИЯ НАСЕЛЕНИЯ', 'УТОН', 10),
        {
            p: String.raw`\b(?:УПРАВЛЕНИЕ\s+ГОРОДСКОГО(\s+ЖИЛИЩНОГО\s+И\s+КОММУНАЛЬНОГО\s+ХОЗЯЙСТВА|\s+ЖКХ))\b`,
            r: 'УГЖКХ',
            pr: 10
        },
        instRule('УПРАВЛЕНИЕ МАТЕРИАЛЬНО-ТЕХНИЧЕСКОГО, ТРАНСПОРТНОГО И САНАТОРНОГО ОБЕСПЕЧЕНИЯ', 'УМТСО', 10),
        instRule('УПРАВЛЕНИЕ ТЕХНИЧЕСКОГО НАДЗОРА КАПИТАЛЬНОГО РЕМОНТА', 'УТНКР', 10),
        instRule('КОМИТЕТ ПО БЛАГОУСТРОЙСТВУ И ДОРОЖНОМУ ХОЗЯЙСТВУ', 'КБиДХ', 10),
        {
            p: String.raw`\b(?:КОМИТЕТ\s+ПО(\s+ЖИЛИЩНО-КОММУНАЛЬНОМУ\s+ХОЗЯЙСТВУ|\s+ЖКХ)\s+И\s+ДОРОЖНОЙ\s+ДЕЯТЕЛЬНОСТИ)\b`,
            r: 'КЖКХиДД',
            pr: 10
        },
        instRule('КОМИТЕТ ПО КОНКУРЕНТНОЙ ПОЛИТИКЕ', 'ККП', 10),
        instRule('КОМИТЕТ КОМПЛЕКСНОГО РАЗВИТИЯ ИНЖЕНЕРНОЙ ИНФРАСТРУКТУРЫ', 'ККРИ', 10),
        instRule('МИНИСТЕРСТВО ГОСУДАРСТВЕННОГО УПРАВЛЕНИЯ, ИНФОРМАЦИОННЫХ ТЕХНОЛОГИЙ И СВЯЗИ', 'МинГос', 10),
        {
            p: String.raw`\b(?:МИНИСТЕРСТВО(\s+ЖИЛИЩНО-КОММУНАЛЬНОГО\s+ХОЗЯЙСТВА|\s+ЖКХ))\b`,
            r: 'МинЖКХ',
            pr: 10
        },
        instRule('МИНИСТЕРСТВО СТРОИТЕЛЬНОГО КОМПЛЕКСА', 'МинСтрой', 10),
        instRule('МИНИСТЕРСТВО ПО СОДЕРЖАНИЮ ТЕРРИТОРИЙ И ГОСУДАРСТВЕННОМУ ЖИЛИЩНОМУ НАДЗОРУ', 'МинЧистоты', 10),
        instRule('МИНИСТЕРСТВО ТРАНСПОРТА И ДОРОЖНОЙ ИНФРАСТРУКТУРЫ', 'МТДИ', 10),
        instRule('МИНИСТЕРСТВО ИНФОРМАЦИИ И МОЛОДЕЖНОЙ ПОЛИТИКИ', 'МИМП', 10),
        instRule('ДОМ КУЛЬТУРЫ', 'ДК', 10),
        instRule('ГЛАВНОЕ УПРАВЛЕНИЕ', 'ГУ', 10),
        instRule('УПРАВЛЕНИЕ ДЕЛАМИ', 'УправДелами', 10),
        instRule('ФИНАНСОВО-КАЗНАЧЕЙСКОЕ УПРАВЛЕНИЕ', 'ФКУ', 10),
        instRule('ФИНАНСОВОЕ УПРАВЛЕНИЕ', 'ФинУпр', 10),
        instRule('ДЕТСКАЯ ШКОЛА ИСКУССТВ', 'ДШИ', 10),
        instRule('МОСАВТОДОР', 'МАД', 10),
        instRule('УПРАВЛЕНИЕ ЭКОЛОГИИ, ОРГАНИЗАЦИИ СБОРА И УТИЛИЗАЦИИ ОТХОДОВ', 'УЭОСиУО', 10),
        {
            p: String.raw`\b (?:МОСКОВСК\w+\s+ОБЛАСТ\w+|МО)\b`,
            r: '',
            pr: 1
        },
        {
            p: String.raw`\b (?:М.О.)\b`,
            r: 'м.о.',
            pr: 1
        },
        {
            p: String.raw`\b(?:муниципальн\w+\s+образован\w+)\b`,
            r: '',
            pr: 1
        },
        {
            p: String.raw`\b(?:,\s+РАБОТЕ\s+С\s+ДЕТЬМИ\s+И\s+МОЛОДЕЖЬЮ)\b`,
            r: '',
            pr: 1
        },
        {
            p: String.raw`\b(?:администрац\w+)\b`,
            r: 'Адм.',
            pr: 1
        },
        {
            p: String.raw`\b(?:город(а|е|у|ом)?)\b`,
            r: 'г.',
            pr: 1
        },
        {
            p: String.raw`\b(?:закрыт\w+\s+АДМИНИСТРАТИВНО-ТЕРРИТОРИАЛЬН\w+\s+ОБРАЗОВАН\w+)\b`,
            r: 'ЗАТО',
            pr: 1
        },
        {
            p: String.raw`\b(?:(городск\w+|муниципальн\w+)\s+округ\w*)\b`,
            r: 'го',
            pr: 1
        }
    ];

    const PURCHASE_RULES_COMPILED = compileNameRules(PURCHASE_CLEANUP_RULES);
    const CUSTOMER_RULES_COMPILED = compileNameRules(CUSTOMER_CLEANUP_RULES);

    function analyzeAndTransformPurchaseObject(text) {
        if (!text) return text;
        let result = applyNameRules(text, PURCHASE_RULES_COMPILED);
        result = result.replace(/(?:(?<=\+)|(?<=-))\s+(?=[a-zA-Zа-яА-ЯёЁ0-9])/g, '');
        return result.replace(/\s+/g, ' ').trim();
    }

    function analyzeAndTransformCustomerName(text) {
        if (!text) return text;
        let result = applyNameRules(String(text).trim(), DISTRICT_RULES_COMPILED);
        result = applyNameRules(result, CUSTOMER_RULES_COMPILED);
        result = result.replace(/(?:(?<=\+)|(?<=-))\s+(?=[a-zA-Zа-яА-ЯёЁ0-9])/g, '');
        return result.replace(/\s+/g, ' ').trim();
    }

    const nameFilterCache = new Map();
    const NAME_FILTER_CACHE_MAX = 3000;

    function runNameFilter(kind, src, fn) {
        const key = kind + '\u0000' + src;
        if (nameFilterCache.has(key)) return nameFilterCache.get(key);
        let res;
        try {
            res = fn(src);
        } catch (e) {
            console.warn('[Фильтры] Ошибка обработки:', src, e);
            res = src;
        }
        if (!res) res = src;
        if (nameFilterCache.size >= NAME_FILTER_CACHE_MAX) nameFilterCache.clear();
        nameFilterCache.set(key, res);
        return res;
    }

    function filterPurchaseName(value) {
        const src = norm(value);
        if (!src || src === '—') return src;
        return runNameFilter('o', src, analyzeAndTransformPurchaseObject);
    }

    function filterCustomerName(value) {
        const src = norm(value);
        if (!src || src === '—') return src;
        return runNameFilter('c', src, analyzeAndTransformCustomerName);
    }

    // Разовая перефильтрация уже сохранённых закупок и истории.
    function migrateStoredPurchaseNames() {
        try {
            if (settings.nameFiltersVersion === NAME_FILTERS_VERSION) return;
            const info = loadInfo();
            if (info && Array.isArray(info.purchases)) {
                info.purchases.forEach((p) => {
                    p.name = filterPurchaseName(p.name);
                    p.customer = filterCustomerName(p.customer);
                });
                saveInfo(info);
            }
            const history = loadHistory();
            if (Array.isArray(history) && history.length) {
                history.forEach((p) => {
                    p.name = filterPurchaseName(p.name);
                    p.customer = filterCustomerName(p.customer);
                });
                saveHistory(history);
            }
            settings.nameFiltersVersion = NAME_FILTERS_VERSION;
            saveSettings(settings);
        } catch (e) {
            console.warn('[Фильтры] Не удалось обновить сохранённые наименования:', e);
        }
    }

    window.__opzNameFilters = {
        object: filterPurchaseName,
        customer: filterCustomerName,
        clearCache: () => nameFilterCache.clear()
    };

    // ============ ВНЕДРЕНИЕ СТИЛЕЙ ============
    function initStyles() {
        injectStyles('opz-main-css', MAIN_CSS);
    }

    function injectStyles(id, css) {
        let style = document.getElementById(id);
        if (!style) {
            style = document.createElement('style');
            style.id = id;
            style.textContent = css;
            document.documentElement.appendChild(style);
        }
        return style;
    }

    // ============ НАСТРОЙКИ ============
    function loadSettings() {
        return latestUserCopy(STORAGE_SETT)?.value || {};
    }

    function saveSettings(settings) {
        saveUserCopy(STORAGE_SETT, settings);
    }

    let settings = loadSettings();

    // ============ ПРИМЕНЕНИЕ CSS UPGRADE ============
    function applyUpgradeCss() {
        const enabled = settings.upgradeCss !== false;
        if (!isLkPage()) return;
        const style = injectStyles('opz-rts-upgrade-css', UPGRADE_CSS);
        style.disabled = !enabled;
    }

    // ============ ПРИМЕНЕНИЕ РАЗМЕРА ШРИФТА ============
    let fontSizeStyleEl = null;

    function applyFontSize() {
        const size = (settings.fontSize != null) ? settings.fontSize : 16;
        if (!isLkPage()) return;
        if (!fontSizeStyleEl) {
            fontSizeStyleEl = document.createElement('style');
            fontSizeStyleEl.id = 'opz-fontsize';
            document.documentElement.appendChild(fontSizeStyleEl);
        }
        fontSizeStyleEl.textContent = `
            body { font-size: ${size}px !important; }
            .table7 { font-size: ${size}px !important; }
        `;
    }

    // ============ ПЕРЕКЛЮЧЕНИЕ ОКОН КНОПКАМИ ПАНЕЛИ ============
    // Повторное нажатие кнопки меню закрывает её окно, первое — открывает как обычно.
    // Кнопка настроек (#opz-panel-settings) не затрагивается — у неё своя логика попапа.
    const PANEL_WINDOW_TOGGLES = [{
        btnId: 'opz-btn-opz',
        windowId: 'opz-opz-window',
        action: () => onOpzClick()
    },
                                  {
                                      btnId: 'opz-btn-calc',
                                      windowId: 'opz-calc-window',
                                      action: () => onCalcClick()
                                  },
                                  {
                                      btnId: 'opz-btn-grbs',
                                      windowId: 'opz-grbs-window',
                                      action: () => onGrbsClick()
                                  },
                                  {
                                      btnId: 'opz-btn-complaints',
                                      windowId: 'opz-complaints-window',
                                      action: () => onComplaintsClick()
                                  },
                                  {
                                      btnId: 'opz-btn-push',
                                      windowId: 'opz-push-window',
                                      action: () => onPushClick()
                                  },
                                  {
                                      btnId: 'opz-btn-registries',
                                      windowId: 'opz-registries-window',
                                      action: () => onRegistriesClick()
                                  }
                                 ];

    function isWindowOpen(id) {
        const win = document.getElementById(id);
        return !!win && win.classList.contains('open');
    }

    function closeWindowById(id) {
        const win = document.getElementById(id);
        if (!win) return false;
        win.classList.remove('open');
        return true;
    }

    function syncPanelWindowButtons() {
        if (!panelEl) return;
        PANEL_WINDOW_TOGGLES.forEach((cfg) => {
            const btn = document.getElementById(cfg.btnId);
            if (!btn) return;
            const open = isWindowOpen(cfg.windowId);
            btn.classList.toggle('opz-menu-btn--active', open);
            btn.setAttribute('aria-pressed', open ? 'true' : 'false');
            if (btn.dataset.opzTitle === undefined) {
                btn.dataset.opzTitle = btn.getAttribute('title') || '';
            }
            const base = btn.dataset.opzTitle;
            btn.setAttribute('title', open ? (base ? `${base} — закрыть окно` : 'Закрыть окно') : base);
        });
    }

    function bindPanelWindowToggles(panel) {
        if (!panel || panel.__opzTogglesBound) return;
        panel.__opzTogglesBound = true;
        PANEL_WINDOW_TOGGLES.forEach((cfg) => {
            const btn = panel.querySelector('#' + cfg.btnId);
            if (!btn) return;
            btn.dataset.opzTitle = btn.getAttribute('title') || '';
            btn.setAttribute('aria-pressed', 'false');
            btn.addEventListener('click', () => {
                if (btn.disabled) return;
                if (isWindowOpen(cfg.windowId)) {
                    closeWindowById(cfg.windowId);
                    syncPanelWindowButtons();
                    return;
                }
                const res = cfg.action();
                if (res && typeof res.then === 'function') {
                    res.then(syncPanelWindowButtons, syncPanelWindowButtons);
                }
                syncPanelWindowButtons();
            });
        });
        // мгновенная синхронизация подсветки при закрытии окна крестиком
        document.addEventListener('click', (e) => {
            const t = e.target;
            if (t && t.closest && t.closest('.opz-window-close')) {
                setTimeout(syncPanelWindowButtons, 0);
            }
        }, true);
        syncPanelWindowButtons();
    }

    // ============ ЕДИНАЯ БЛОКИРОВКА ТАБЛИЦЫ ============
    // Один владелец на всех: 'opz' | 'calc' | 'cn' | 'nav'.
    // Пока таблица занята: кнопки сценариев заблокированы, фоновый сбор данных панели не работает.
    let tableLockOwner = null;
    let tableLockDepth = 0;
    const TABLE_LOCK_BUTTONS = ['opz-btn-opz', 'opz-btn-calc', 'opz-btn-complaints'];

    function isTableAutomationBusy() {
        return !!tableLockOwner;
    }

    function syncTableLockButtons() {
        const busy = isTableAutomationBusy();
        TABLE_LOCK_BUTTONS.forEach((id) => {
            const btn = document.getElementById(id);
            if (btn) btn.disabled = busy;
        });
    }

    // Реентерабельная: один и тот же владелец может войти повторно (calc -> ensureTableSize100).
    function acquireTableLock(owner) {
        if (tableLockOwner && tableLockOwner !== owner) return false;
        tableLockOwner = owner;
        tableLockDepth++;
        syncTableLockButtons();
        return true;
    }

    function releaseTableLock(owner) {
        if (tableLockOwner !== owner) return;
        tableLockDepth = Math.max(0, tableLockDepth - 1);
        if (tableLockDepth > 0) return;
        tableLockOwner = null;
        syncTableLockButtons();
    }

    async function waitTableLock(owner, timeoutMs = 90000) {
        const started = Date.now();
        while (Date.now() - started < timeoutMs) {
            if (acquireTableLock(owner)) return true;
            await sleep(250);
        }
        return false;
    }

    // ============ ПАНЕЛЬ ============
    let panelEl = null,
        infoEl = null,
        opzBtn = null,
        calcBtn = null;
    let autoHideHover = false;
    let lastAutoHideCheck = 0;

    function isPreviewModalOpen() {
        const candidates = document.querySelectorAll(
            '#ViewerWindow, .modal-window-pdf-viewer, .pdf-viewer'
        );
        for (const el of candidates) {
            if (el.offsetWidth > 0 && el.offsetHeight > 0) return true;
        }
        return false;
    }

    function createPanel() {
        if (panelEl) return;
        panelEl = document.createElement('div');
        panelEl.id = 'opz-panel';
        panelEl.innerHTML = `
            <div id="opz-panel-menu">
                <button class="opz-menu-btn" id="opz-btn-opz" style="display:none" title="Пуш ОПЗ на Сегодня">ОПЗ</button>
<button class="opz-menu-btn" id="opz-btn-grbs" style="display:none" title="Пуш по ГРБС">ГРБС</button>
                <button class="opz-menu-btn" id="opz-btn-calc" style="display:none" title="Калькулятор сроков">🗓️</button>
<button class="opz-menu-btn" id="opz-btn-complaints" style="display:none" title="Жалобы и внепланы">🐞</button>
<button class="opz-menu-btn" id="opz-btn-push" title="Пуш Опубликован протокол">📣</button>
                <button class="opz-menu-btn" id="opz-btn-registries" title="Реестры">📑</button>
                <button class="opz-menu-btn" id="opz-panel-settings" title="Настройки">⚙️</button>
                <div id="opz-panel-settings-popup">
                    <div class="opz-setting-row">
                        <label for="opz-set-upgrade">Новый стиль сайта</label>
                        <input type="checkbox" id="opz-set-upgrade">
                    </div>
                    <div class="opz-setting-row">
                        <label for="opz-set-fontsize">Размер шрифта сайта <span id="opz-fontsize-val">16</span>px</label>
                        <input type="range" id="opz-set-fontsize" min="12" max="16" step="1" value="16">
                    </div>
                    <div class="opz-setting-row">
                        <label for="opz-set-autohide">Автоматически скрывать панель</label>
                        <input type="checkbox" id="opz-set-autohide">
                    </div>
                </div>
            </div>
            <div id="opz-panel-info"></div>
        `;
        document.documentElement.appendChild(panelEl);

        infoEl = panelEl.querySelector('#opz-panel-info');
        opzBtn = panelEl.querySelector('#opz-btn-opz');
        calcBtn = panelEl.querySelector('#opz-btn-calc');

        bindPanelWindowToggles(panelEl);
        bindPanelSettings();
        bindPanelAutoHide();
        updatePanelVisibility();
    }

    function bindPanelSettings() {
        const gear = panelEl.querySelector('#opz-panel-settings');
        const popup = panelEl.querySelector('#opz-panel-settings-popup');
        gear.addEventListener('click', (e) => {
            e.stopPropagation();
            popup.classList.toggle('open');
        });
        document.addEventListener('click', (e) => {
            if (!popup.contains(e.target) && e.target !== gear) popup.classList.remove('open');
        });

        const upgradeCb = panelEl.querySelector('#opz-set-upgrade');
        upgradeCb.checked = settings.upgradeCss !== false;
        upgradeCb.addEventListener('change', () => {
            settings.upgradeCss = upgradeCb.checked;
            saveSettings(settings);
            const style = document.getElementById('opz-rts-upgrade-css');
            if (style) style.disabled = !upgradeCb.checked;
        });

        const fontSizeSlider = panelEl.querySelector('#opz-set-fontsize');
        const fontSizeVal = panelEl.querySelector('#opz-fontsize-val');
        const curFontSize = (settings.fontSize != null) ? settings.fontSize : 16;
        fontSizeSlider.value = curFontSize;
        fontSizeVal.textContent = curFontSize;
        fontSizeSlider.addEventListener('input', () => {
            settings.fontSize = parseInt(fontSizeSlider.value, 10);
            fontSizeVal.textContent = settings.fontSize;
            saveSettings(settings);
            applyFontSize();
        });
    }

    function bindPanelAutoHide() {
        const autoHideCb = panelEl.querySelector('#opz-set-autohide');
        autoHideCb.checked = settings.autoHide === true;
        if (settings.autoHide) panelEl.classList.add('opz-panel-auto-hide');
        autoHideCb.addEventListener('change', () => {
            settings.autoHide = autoHideCb.checked;
            saveSettings(settings);
            if (settings.autoHide) {
                panelEl.classList.add('opz-panel-auto-hide');
            } else {
                panelEl.classList.remove('opz-panel-auto-hide');
            }
        });

        // mousemove для auto-hide (с троттлингом)
        document.addEventListener('mousemove', (e) => {
            if (!panelEl || !settings.autoHide) return;
            const now = Date.now();
            if (now - lastAutoHideCheck < 50) return;
            lastAutoHideCheck = now;

            const rect = panelEl.getBoundingClientRect();
            const inside = e.clientX >= rect.left && e.clientX <= rect.right &&
                  e.clientY >= rect.top && e.clientY <= rect.bottom;
            if (inside && !autoHideHover) {
                autoHideHover = true;
                panelEl.classList.remove('opz-panel-auto-hide');
            } else if (!inside && autoHideHover) {
                autoHideHover = false;
                panelEl.classList.add('opz-panel-auto-hide');
            }
        });
    }


    function updatePanelVisibility() {
        if (!panelEl) return;
        if (!document.documentElement.contains(panelEl)) {
            document.documentElement.appendChild(panelEl);
        }
        const show = isLkPage() && !isPreviewModalOpen();
        panelEl.style.display = show ? 'flex' : 'none';
        const onTable = isTablePage();
        if (opzBtn) opzBtn.style.display = onTable ? '' : 'none';
        if (calcBtn) calcBtn.style.display = onTable ? '' : 'none';
        const grbsBtn = panelEl.querySelector('#opz-btn-grbs');
        if (grbsBtn) grbsBtn.style.display = onTable ? '' : 'none';
        const cnBtn = panelEl.querySelector('#opz-btn-complaints');
        if (cnBtn) cnBtn.style.display = onTable ? '' : 'none';
        syncPanelWindowButtons();
    }

    // ============ СВОДКА И ИСТОРИЯ ЗАКУПОК ============
    const PANEL_SECTIONS = [
        { key: 'vtor', title: 'Р2:' },
        { key: 'itogi', title: 'Итоги:' }
    ];

    // В старой сводке и истории могут остаться категории, которых уже нет на панели.
    function filterPanelPurchases(purchases) {
        if (!Array.isArray(purchases)) return [];
        return purchases.filter((purchase) => {
            if (!Array.isArray(purchase?.categories)) return false;
            purchase.categories = purchase.categories.filter((cat) =>
                PANEL_SECTIONS.some((section) => section.key === cat?.type)
            );
            return purchase.categories.length > 0;
        });
    }

    function loadInfo() {
        const info = readJson(STORAGE_INFO);
        if (!info || typeof info !== 'object') return null;
        info.purchases = filterPanelPurchases(info.purchases);
        return info;
    }

    function saveInfo(info) {
        writeJson(STORAGE_INFO, info);
    }

    function loadHistory() {
        try {
            const parsed = readJson(STORAGE_HISTORY);
            const list = filterPanelPurchases(parsed?.purchases);
            const cutoff = Date.now() - HISTORY_TTL_HOURS * 60 * 60 * 1000;
            return list.filter((h) => {
                const t = Date.parse(h.disappearedAt);
                return isFinite(t) && t > cutoff;
            });
        } catch (e) {
            return [];
        }
    }

    function saveHistory(purchases) {
        writeJson(STORAGE_HISTORY, { purchases });
    }

    function rmSearchUrl(last3) {
        return 'https://invent.rm.mosreg.ru/projects/komissii_po_zakupkam/search?utf8=%E2%9C%93' +
            '&q=' + encodeURIComponent(last3) +
            '&scope=&all_words=&all_words=1&titles_only=&titles_only=1' +
            '&issues=1&attachments=0&options=0' +
            '&commit=%D0%9F%D0%BE%D0%B8%D1%81%D0%BA';
    }

    function renderInfo() {
        if (!infoEl) return;
        const info = loadInfo();
        if (!info || !info.purchases || !info.purchases.length) {
            infoEl.innerHTML = `<div class="opz-info-empty">Нет закупок на рассмотрении.<br>Для обновления откройте или обновите страницу "Закупки".</div>`;
            return;
        }

        const bySection = new Map(PANEL_SECTIONS.map(({ key }) => [key, []]));
        for (const p of info.purchases) {
            for (const cat of p.categories) {
                bySection.get(cat.type).push({ p, suffix: cat.suffix || '' });
            }
        }

        let html = `<div class="opz-info-updated" title="Актуальность данных">${escapeHtml(info.updatedAt)}</div>`;
        PANEL_SECTIONS.forEach((s) => {
            const rows = bySection.get(s.key);
            if (!rows.length) return;
            html += `<div class="opz-info-section"><div class="opz-info-section-title">${s.title}</div>`;
            rows.forEach(({
                p,
                suffix
            }) => {
                const rem = p.remaining ?
                      (() => {
                          const cls = p.remainingSeconds <= 86400 ? 'urgent' : 'normal';
                          return `<span class="opz-remaining ${cls}">${escapeHtml(p.remaining)}</span>`;
                      })() :
                '';
                const displayText = displayShort(p.notice);
                const link = p.url ?
                      `<a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" title="Открыть в RTS">${escapeHtml(displayText)}</a>` :
                escapeHtml(displayText);
                const rmLink = `<a href="${escapeHtml(rmSearchUrl(p.last3))}" target="_blank" rel="noopener noreferrer" class="opz-rm-link" title="Найти в Redmine">RM</a>`;

                const markers = [];
                if (p.protocolMarkers && p.protocolMarkers.hasYellow) markers.push('<span class="opz-marker opz-marker-sign" title="Протокол на подписи">✏️</span>');
                if (p.protocolMarkers && p.protocolMarkers.hasGreen) markers.push('<span class="opz-marker opz-marker-pub" title="Протокол готов к публ.">✔️</span>');
                const markerHtml = markers.join(' ');

                html += `<div class="opz-info-row">${link}${markerHtml ? ' ' + markerHtml : ''}${suffix ? ' ' + escapeHtml(suffix) : ''} · ${escapeHtml(p.type || '—')} · ${rem} · ${rmLink}</div>`;
            });
            html += `</div>`;
        });
        infoEl.innerHTML = html;
    }

    // ============ ПАРСИНГ ============
    function getTable() {
        return document.querySelector(TABLE_SELECTOR);
    }

    function getFieldIndexes(table) {
        const idx = {};
        table.querySelectorAll('thead th').forEach((th, i) => {
            const f = th.getAttribute('data-field');
            if (f) idx[f] = i;
        });
        return idx;
    }

    function getCell(row, i) {
        return (i === undefined || i < 0) ? null : (row.cells[i] || null);
    }

    function getCellText(cell) {
        return cell ? norm(cell.innerText || cell.textContent) : '';
    }

    function parseDateTime(cell) {
        if (!cell) return null;
        const t = (cell.innerText || cell.textContent || '').replace(/\u00a0/g, ' ');
        const m = t.match(/(\d{1,2}\.\d{2}\.\d{4})[\s\S]*?(\d{1,2}:\d{2})/);
        if (!m) return null;
        const [h, mm] = m[2].split(':');
        return {
            date: m[1],
            time: `${pad(h)}:${mm}`
    };
    }

    function parseRemainingSeconds(str) {
        if (!str) return Infinity;
        let s = 0,
            m;
        if ((m = str.match(/(\d+)\s*д/))) s += +m[1] * 86400;
        if ((m = str.match(/(\d+)\s*ч/))) s += +m[1] * 3600;
        if ((m = str.match(/(\d+)\s*м/))) s += +m[1] * 60;
        return s;
    }

    function detectProtocolMarkers(row) {
        const navCells = row.querySelectorAll('td.navigation');
        let hasYellow = false,
            hasGreen = false;

        navCells.forEach((cell) => {
            cell.querySelectorAll('span').forEach((span) => {
                const text = (span.textContent || '').trim();
                if (!/^(?:Протокол(?:\s*2)?|Итоги)$/.test(text)) return;

                let bg = '';
                if (span.style && span.style.backgroundColor) bg = span.style.backgroundColor;
                if (!bg) {
                    try {
                        bg = pageWin.getComputedStyle(span).backgroundColor || '';
                    } catch (e) {}
                }
                if (!bg) return;

                const bgLower = String(bg).toLowerCase().trim();
                if (bgLower === 'yellow') {
                    hasYellow = true;
                    return;
                }
                if (bgLower === 'green' || bgLower === 'lime') {
                    hasGreen = true;
                    return;
                }

                const m = bgLower.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
                if (!m) return;

                const r = parseInt(m[1]),
                      g = parseInt(m[2]),
                      b = parseInt(m[3]);

                if (r > 200 && g > 200 && b < 100) {
                    hasYellow = true;
                } else if (g > 100 && g > r && g > b) {
                    hasGreen = true;
                }
            });
        });

        return {
            hasYellow,
            hasGreen
        };
    }

    function parseTable(table) {
        if (!table) return [];
        const idx = getFieldIndexes(table);
        const rows = Array.from(table.querySelectorAll('tbody tr')).filter((tr) => tr.cells && tr.cells.length > 5);

        return rows.map((row) => {
            const noticeCell = getCell(row, idx[FIELD.NotificationNumber]);
            let notice = '',
                url = '';
            if (noticeCell) {
                const link = noticeCell.querySelector('[id^="auctionNumberLink"]');
                if (link) {
                    notice = norm(link.textContent);
                    const onclick = link.getAttribute('onclick') || '';
                    const m = onclick.match(/window\.open\('([^']+)'/);
                    if (m) url = m[1];
                }
                if (!notice) {
                    const m = (noticeCell.textContent || '').match(/\d{10,}/);
                    if (m) notice = m[0];
                }
            }

            const nameCell = getCell(row, idx[FIELD.PurchaseName]);
            const nameNode = nameCell ? nameCell.querySelector('.PurchaseName_collapsible') : null;
            const name = filterPurchaseName(norm(nameNode ? nameNode.textContent : getCellText(nameCell)));
            const customer = filterCustomerName(getCellText(getCell(row, idx[FIELD.CustomerNames])));
            const end = parseDateTime(getCell(row, idx[FIELD.ApplicationEndDate]));
            const lotState = getCellText(getCell(row, idx[FIELD.LotStateString]));

            const attentionCell = getCell(row, idx[FIELD.Countdown]);
            const attention = getCellText(attentionCell);
            const attentionText = attention.toLowerCase();

            const remMatch = (attentionCell ? attentionCell.textContent : '').match(/Осталось[:\s]+((?:\d+\s*[дчм]\.?\s*)+)/i);
            const remaining = remMatch ? norm(remMatch[1]) : '';

            const amountCell = getCell(row, idx[FIELD.ApplicationAmount]);
            let apps = '',
                appsBeforeSlash = '';
            if (amountCell) {
                const node = amountCell.querySelector('[id^="applicationAmount"]');
                if (node) apps = norm(node.textContent);
                if (!apps) {
                    const m = (amountCell.textContent || '').match(/(\d+)\s*\/\s*\d+/);
                    if (m) apps = m[1];
                }
                if (apps) appsBeforeSlash = apps.split('/')[0].trim();
            }

            return {
                notice,
                last3: notice ? notice.slice(-3) : '—',
                url,
                name: name || '—',
                customer: customer || '—',
                end,
                lotState,
                attention,
                attentionText,
                remaining,
                remainingSeconds: parseRemainingSeconds(remaining),
                applications: apps,
                appsBeforeSlash,
                type: getCellText(getCell(row, idx[FIELD.PurchaseMethodTypeStringShort])),
                protocolMarkers: detectProtocolMarkers(row)
            };
        });
    }

    function detectCategories(row) {
        const t = row.attentionText;
        const cats = [];
        if (t.includes('рассмотрите и оцените вторые части')) {
            cats.push({
                type: 'vtor',
                suffix: ''
            });
        } else if (t.includes('рассмотрите заявку')) {
            cats.push({
                type: 'itogi',
                suffix: '1з'
            });
        } else if (t.includes('подведите итоги')) {
            if (row.appsBeforeSlash === '0') cats.push({ type: 'itogi', suffix: '0з' });
            else cats.push({ type: 'itogi', suffix: '' });
        }
        return cats;
    }

    function collectInfo() {
        if (typeof isTableAutomationBusy === 'function' && isTableAutomationBusy()) return;
        const table = getTable();
        if (!table) return;
        const rows = parseTable(table);
        const newActive = [];
        const seen = new Map();

        rows.forEach((row) => {
            if (!row.notice) return;
            const cats = detectCategories(row);
            if (!cats.length) return;
            const key = row.notice;
            let p = seen.get(key);
            if (!p) {
                p = {
                    notice: row.notice,
                    last3: row.last3,
                    url: row.url,
                    type: row.type,
                    name: row.name,
                    customer: row.customer,
                    remaining: row.remaining,
                    remainingSeconds: row.remainingSeconds,
                    applications: row.applications,
                    protocolMarkers: row.protocolMarkers,
                    categories: []
                };
                seen.set(key, p);
                newActive.push(p);
            }
            cats.forEach((c) => {
                if (!p.categories.some((x) => x.type === c.type && x.suffix === c.suffix)) {
                    p.categories.push(c);
                }
            });
        });

        const prevInfo = loadInfo();
        const prevActive = (prevInfo && Array.isArray(prevInfo.purchases)) ? prevInfo.purchases : [];
        const newNotices = new Set(newActive.map((p) => p.notice));
        const nowIso = new Date().toISOString();

        let history = loadHistory();

        prevActive.forEach((p) => {
            if (!newNotices.has(p.notice)) {
                const existing = history.find((h) => h.notice === p.notice);
                if (existing) {
                    existing.disappearedAt = nowIso;
                } else {
                    history.push({
                        ...p,
                        disappearedAt: nowIso
                    });
                }
            }
        });

        history = history.filter((h) => !newNotices.has(h.notice));

        const cutoff = Date.now() - HISTORY_TTL_HOURS * 60 * 60 * 1000;
        history = history.filter((h) => {
            const t = Date.parse(h.disappearedAt);
            return isFinite(t) && t > cutoff;
        });

        saveHistory(history);
        saveInfo({
            updatedAt: nowStr(),
            purchases: newActive
        });
    }

    // ============ УСТАНОВКА РАЗМЕРА ТАБЛИЦЫ = 100 ============
    // Истина — dataSource грида, подписи дропдаунов врут.
    // На странице ДВА пейджера: верхний .pagerTop и нижний .k-grid-pager (родной пейджер грида).
    // kendoPager слушает нативный bubbling change на <select>, а не change виджета DropDownList,
    // поэтому рабочий путь — dataSource.pageSize(N): он сам делает read() с текущими фильтрами.
    let tableSizeBusy = false;
    let tableSizePromise = null;
    function pageJQuery() {
        try {
            return pageWin.jQuery || pageWin.$ || null;
        } catch (e) {
            return null;
        }
    }
    function kendoWidget(el, name) {
        const $ = pageJQuery();
        if (!$ || !el) return null;
        try {
            const w = $(el).data(name);
            if (w) return w;
            const k = pageWin.kendo;
            if (k && k.widgetInstance) {
                const inst = k.widgetInstance($(el));
                const want = String(name || '').replace(/^kendo/, '');
                if (inst && (!want || inst.options.name === want)) return inst;
            }
        } catch (e) {}
        return null;
    }
    function sameCalendarDate(a, b) {
        if (!a || !b) return false;
        return a.getFullYear() === b.getFullYear() &&
            a.getMonth() === b.getMonth() &&
            a.getDate() === b.getDate();
    }
    function sameValueSet(a, b) {
        const x = (a || []).map(String).slice().sort();
        const y = (b || []).map(String).slice().sort();
        return x.length === y.length && x.every((v, i) => v === y[i]);
    }
    const TABLE_SIZE_VALUE = '100';
    const TABLE_SIZE_NUM = 100;
    function getGridWrap() {
        const table = getTable();
        return document.querySelector('#CustomKendoGrid') || (table ? table.closest('.k-grid') : null);
    }
    function getAuctionsGrid() {
        const wrap = getGridWrap();
        return wrap ? kendoWidget(wrap, 'kendoGrid') : null;
    }
    function gridPagerInfo() {
        const grid = getAuctionsGrid();
        const ds = grid && grid.dataSource;
        if (!ds) return null;
        let size = 0, total = 0, pages = 0;
        try { size = Number(ds.pageSize()) || 0; } catch (e) {}
        try { total = Number(ds.total()) || 0; } catch (e) {}
        try { pages = Number(ds.totalPages()) || 0; } catch (e) {}
        return { grid, ds, size, total, pages };
    }
    // Родной пейджер грида — нижний. Верхний .pagerTop живёт своей жизнью.
    function getPagerSizeEl() {
        const wrap = getGridWrap();
        const boxes = [
            wrap && wrap.querySelector('.k-grid-pager .k-pager-sizes'),
            wrap && wrap.querySelector('.k-pager-wrap:not(.pagerTop) .k-pager-sizes'),
            document.querySelector('.k-grid-pager .k-pager-sizes'),
            document.querySelector('.k-pager-sizes')
        ];
        const box = boxes.find(Boolean);
        if (!box) return null;
        return box.querySelector('select') ||
            box.querySelector('input[data-role="dropdownlist"]') ||
            box.querySelector('input') || null;
    }
    function readPagerSize(el) {
        if (!el) return '';
        const dd = kendoWidget(el, 'kendoDropDownList');
        if (dd) return String(dd.value() ?? '');
        if (el.tagName === 'SELECT') return String(el.value ?? '');
        const box = el.closest('.k-pager-sizes') || el.parentElement;
        const lbl = box && box.querySelector('.k-input-value-text, .k-input-inner, .k-dropdown-value, .k-input');
        return lbl ? norm(lbl.textContent) : '';
    }
    function tableRowsCount() {
        const table = getTable();
        return table ? table.querySelectorAll('tbody tr').length : 0;
    }
    // Kendo урезает pageSize до total, если записей меньше 100 — это тоже «всё на одной странице».
    // total = 0 (грид ещё не читал) считаем «ок»: через секунду тик перепроверит уже с данными.
    function tableSizeIs100() {
        const info = gridPagerInfo();
        if (info) return info.size >= TABLE_SIZE_NUM || info.total <= info.size;
        const el = getPagerSizeEl();
        return !!el && readPagerSize(el) === TABLE_SIZE_VALUE;
    }
    function writeTableSize100() {
        const info = gridPagerInfo();
        if (info) {
            try {
                info.ds.pageSize(TABLE_SIZE_NUM); // → read() с текущими фильтрами/сортировкой, страница 1
                return true;
            } catch (e) {}
        }
        // Фолбэк: нативный change — его ловит делегированный обработчик kendoPager.
        const el = getPagerSizeEl();
        if (!el || el.tagName !== 'SELECT') return false;
        const opt = Array.from(el.options).find((o) => o.value === TABLE_SIZE_VALUE || norm(o.textContent) === TABLE_SIZE_VALUE);
        if (!opt) return false;
        el.value = opt.value;
        const E = (pageWin && pageWin.Event) || Event;
        el.dispatchEvent(new E('change', { bubbles: true }));
        return true;
    }
    // Ждём реальную отрисовку строк, а не только смену pageSize в dataSource.
    async function waitTableRowsRendered(timeoutMs = 8000) {
        const started = Date.now();
        for (;;) {
            const info = gridPagerInfo();
            const expected = info ? Math.min(info.total || 0, info.size || 0) : 0;
            if (tableRowsCount() >= expected) return true;
            if (Date.now() - started >= timeoutMs) return false;
            await sleep(200);
        }
    }
    // Повторный вызов не отваливается в false, а ждёт уже идущую установку.
    async function ensureTableSize100(opts = {}) {
        if (tableSizePromise) return tableSizePromise;
        const waitMs = (opts.waitMs != null) ? opts.waitMs : 20000;
        tableSizeBusy = true;
        tableSizePromise = (async () => {
            const started = Date.now();
            let lastWrite = 0;
            let changed = false;
            for (;;) {
                if (tableSizeIs100()) {
                    if (changed) await waitTableRowsRendered(8000);
                    return true;
                }
                const now = Date.now();
                if (now - lastWrite >= 2500 && writeTableSize100()) {
                    lastWrite = now;
                    changed = true;
                }
                if (Date.now() - started >= waitMs) {
                    const ok = tableSizeIs100();
                    if (ok && changed) await waitTableRowsRendered(3000);
                    return ok;
                }
                await sleep(400);
            }
        })();
        try {
            return await tableSizePromise;
        } finally {
            tableSizeBusy = false;
            tableSizePromise = null;
        }
    }
    // ============ АВТОУСТАНОВКА 100 СТРОК ============
    // Вход на «Закупки», SPA-навигация, пересоздание грида, сброс размера площадкой.
    // Ручной выбор пользователя не перетирается до пересоздания грида/смены страницы.
    const tableAutoSize = {
        anchor: null,
        running: false,
        failAt: 0,
        userLocked: false,
        sets: 0,
        winStart: 0,
        blockUntil: 0
    };

    function lockManualPageSize(event) {
        const target = event.target;
        if (target?.closest?.('.k-pager-sizes')) tableAutoSize.userLocked = true;
    }

    document.addEventListener('pointerdown', lockManualPageSize, true);
    document.addEventListener('keydown', lockManualPageSize, true);

    async function autoSetTableSize100(reason) {
        if (!isTablePage()) {
            tableAutoSize.anchor = null;
            tableAutoSize.userLocked = false;
            return false;
        }
        if (isTableAutomationBusy()) return false; // сценарии сами управляют таблицей
        if (Date.now() < tableAutoSize.blockUntil) return false;
        const anchor = getGridWrap() || getPagerSizeEl();
        if (anchor !== tableAutoSize.anchor) {
            tableAutoSize.anchor = anchor;
            tableAutoSize.userLocked = false;
            tableAutoSize.failAt = 0;
            tableAutoSize.sets = 0;
            tableAutoSize.blockUntil = 0;
        }
        if (tableAutoSize.userLocked || tableAutoSize.running) return false;
        if (tableSizeIs100()) return true;
        if (Date.now() - tableAutoSize.failAt < 5000) return false;
        tableAutoSize.running = true;
        try {
            const ok = await ensureTableSize100({ waitMs: 20000 });
            if (!ok) {
                tableAutoSize.failAt = Date.now();
                console.warn('[Таблица] Не удалось выставить 100 строк:', reason, tableAutoSize);
                return false;
            }
            const now = Date.now();
            if (now - tableAutoSize.winStart > 60000) {
                tableAutoSize.winStart = now;
                tableAutoSize.sets = 0;
            }
            tableAutoSize.sets++;
            if (tableAutoSize.sets > 6) {
                tableAutoSize.blockUntil = now + 60000;
                console.warn('[Таблица] Площадка сбрасывает размер страницы — пауза 60 с.');
            }
            await sleep(500);
            if (!isTableAutomationBusy()) {
                collectInfo();
                renderInfo();
            }
            return true;
        } finally {
            tableAutoSize.running = false;
        }
    }
    try {
        const tableSizeApi = {
            ensure: (ms) => ensureTableSize100({ waitMs: ms || 20000 }),
            auto: () => autoSetTableSize100('manual'),
            unlock: () => { tableAutoSize.userLocked = false; tableAutoSize.failAt = 0; tableAutoSize.blockUntil = 0; return true; },
            grid: () => getAuctionsGrid(),
            // __opzTableSize.state() → gridPageSize:100, pages:2, rows:100, ok:true, pagerLabels:["100","100"]
            state: () => {
                const info = gridPagerInfo();
                return {
                    busy: tableSizeBusy,
                    running: tableAutoSize.running,
                    userLocked: tableAutoSize.userLocked,
                    sets: tableAutoSize.sets,
                    gridPageSize: info ? info.size : null,
                    total: info ? info.total : null,
                    pages: info ? info.pages : null,
                    rows: tableRowsCount(),
                    ok: tableSizeIs100(),
                    pagerLabels: Array.from(document.querySelectorAll('.k-pager-sizes')).map((b) => {
                        const l = b.querySelector('.k-input-value-text, .k-input-inner, .k-input');
                        return l ? norm(l.textContent) : '';
                    })
                };
            }
        };
        window.__opzTableSize = tableSizeApi;
        pageWin.__opzTableSize = tableSizeApi;
    } catch (e) {}

    // ============ УСТАНОВКА СТАТУСОВ ============
    function setLotStates(values) {
        const select = document.getElementById('lotStateMultiselect');
        if (!select) return;
        const want = (values || []).map(String);
        const ms = kendoWidget(select, 'kendoMultiSelect');
        if (ms) {
            if (sameValueSet(ms.value(), want)) return;
            ms.value(want);
            ms.trigger('change');
            return;
        }
        const cur = Array.from(select.options).filter((o) => o.selected).map((o) => o.value);
        if (sameValueSet(cur, want)) return;
        Array.from(select.options).forEach((o) => { o.selected = want.includes(o.value); });
        select.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // ============ ОПЗ ============
    // Ровно одно событие на поле и только если значение реально меняется.
    function clearDateInput(id) {
        const input = document.getElementById(id);
        if (!input) return;
        const dp = kendoWidget(input, 'kendoDatePicker');
        if (dp) {
            if (dp.value() == null) return;
            dp.value(null);
            dp.trigger('change');
            return;
        }
        if (!input.value) return;
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function setDateInput(id, date) {
        const input = document.getElementById(id);
        if (!input) return;
        const dp = kendoWidget(input, 'kendoDatePicker');
        if (dp) {
            if (sameCalendarDate(dp.value(), date)) return;
            dp.value(date);
            dp.trigger('change');
            return;
        }
        const val = `${pad(date.getDate())}.${pad(date.getMonth()+1)}.${String(date.getFullYear()).slice(-2)}`;
        if (input.value === val) return;
        input.value = val;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function getTableSignature() {
        const table = getTable();
        if (!table) return '';
        return Array.from(table.querySelectorAll('tbody tr'))
            .map((tr) => tr.getAttribute('data-uid') || norm(tr.textContent).slice(0, 120))
            .join('|');
    }

    function waitForTableUpdate(button, timeoutMs = 35000) {
        const grid = getAuctionsGrid();
        const ds = grid && grid.dataSource;
        let cleanup = () => {};
        return new Promise((resolve, reject) => {
            if (![grid, ds].every(obj => obj && typeof obj.bind === 'function' && typeof obj.unbind === 'function')) {
                return reject(new Error('Не удалось подключиться к таблице РТС. Обновите страницу.'));
            }
            const action = button.matches('#ClearFilterButton, .btn_clear') ? 'Очистка фильтров' : 'Поиск';
            const deadline = Date.now() + timeoutMs;
            let started = false, received = false;
            const fail = message => reject(new Error(action + ': ' + message));
            const timeout = () => fail('таблица не обновилась за ' + timeoutMs / 1000 + ' с. Повторите попытку.');
            const onStart = e => {
                if (e.type && e.type !== 'read') return;
                if (started) return fail('начался другой запрос. Повторите попытку.');
                started = true;
            };
            const onEnd = e => {
                if (started && (!e.type || e.type === 'read')) received = true;
            };
            const onError = () => fail('не удалось загрузить данные с РТС. Повторите попытку.');
            const onBound = () => {
                if (!received) return;
                if (Date.now() >= deadline) return timeout();
                const table = getTable();
                if (!table || grid.dataSource !== ds || getAuctionsGrid() !== grid) {
                    return fail('не удалось подтвердить обновление таблицы. Повторите попытку.');
                }
                resolve(table);
            };

            // Подписываемся до клика, чтобы не пропустить синхронный requestStart.
            const timer = setTimeout(timeout, timeoutMs);
            cleanup = () => {
                clearTimeout(timer);
                ds.unbind('requestStart', onStart);
                ds.unbind('requestEnd', onEnd);
                ds.unbind('error', onError);
                grid.unbind('dataBound', onBound);
            };
            ds.bind('requestStart', onStart);
            ds.bind('requestEnd', onEnd);
            ds.bind('error', onError);
            grid.bind('dataBound', onBound);
            button.click();
        }).finally(() => cleanup());
    }

    function buildOpzMessage(rows) {
        const today = todayStr();
        const filtered = rows.filter((r) => r.end && r.end.date === today && !/отмен/i.test(r.lotState));
        const lines = [`<b>ОПЗ в 10:00 ${today}.</b>`, `<b>Подано заявок на 09:00 ${today}:</b>`, ''];
        if (!filtered.length) {
            lines.push('ОПЗ на СЕГОДНЯ нет 🕯️⚰️🕯️');
            return lines.join('<br>');
        }
        filtered.forEach((r, i) => {
            const add = r.end.time !== '10:00' ? ` <b>ОПЗ - ${escapeHtml(r.end.time)}</b>` : '';
            lines.push(`<b>${escapeHtml(displayShort(r.notice))}</b> - ${escapeHtml(r.name)}${add}`);
            lines.push(`<b>${escapeHtml(r.customer)} - ${escapeHtml(r.appsBeforeSlash || r.applications || '—')}</b>`);
            if (i < filtered.length - 1) lines.push('');
        });
        return lines.join('<br>');
    }

    // Комментарии не блокируют операции панели и не получают данные закупок.
    function notifyClippy(event) {
        try {
            if (typeof PetrovichClippy !== 'undefined') PetrovichClippy.notify?.(event);
        } catch (error) {
            console.warn('[Скрепыш] Не удалось передать событие', error);
        }
    }

    function notifySearchResult(count, elapsed) {
        if (!count) notifyClippy('empty');
        else if (count >= 50) notifyClippy('large');
        else if (elapsed >= 8000) notifyClippy('slow');
    }

    async function onOpzClick() {
        if (!await waitTableLock('opz')) {
            showWindow('opz-opz-window', 'ОПЗ на сегодня',
                       '<b>Таблица занята другой операцией.</b><br>Повторите через несколько секунд.', {
                contenteditable: false,
                copyTarget: 'self'
            });
            return;
        }
        try {
            const clear = document.querySelector('#ClearFilterButton') || document.querySelector('input[type="reset"].btn_clear');
            if (clear) {
                await waitForTableUpdate(clear, 20000);
            }
            clearDateInput('PublishDateFrom');
            clearDateInput('PublishDateTo');
            const today = new Date();
            setDateInput('ApplicationEndDateFrom', today);
            setDateInput('ApplicationEndDateTo', today);
            await sleep(300);
            const search = document.querySelector('.searchButton') || document.querySelector('input[type="submit"][value="Найти"]');
            if (!search) throw new Error('Не найдена кнопка «Найти».');
            const started = Date.now();
            const table = await waitForTableUpdate(search);
            const rows = parseTable(table);
            showWindow('opz-opz-window', 'ОПЗ на сегодня', buildOpzMessage(rows), {
                contenteditable: true,
                copyTarget: 'self'
            });
            const elapsed = Date.now() - started;
            if (clear) {
                await waitForTableUpdate(clear, 20000);
                await sleep(500);
            }
            if (isTablePage()) notifySearchResult(rows.length, elapsed);
        } catch (e) {
            console.error('[ОПЗ]', e);
            showWindow('opz-opz-window', 'ОПЗ на сегодня', `<b>Ошибка:</b><br>${escapeHtml(e.message || e)}`, {
                contenteditable: false,
                copyTarget: 'self'
            });
        } finally {
            releaseTableLock('opz');
            if (isTablePage()) {
                collectInfo();
                renderInfo();
            }
        }
    }

    // ============ КАЛЬКУЛЯТОР СРОКОВ ============
    let calcState = null;
    let calcDebounceTimer = null;

    function parseCalendarXml(xmlStr, year) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(xmlStr, 'application/xml');

        const holidaysMap = {};
        doc.querySelectorAll('holidays > holiday').forEach(h => {
            const id = h.getAttribute('id');
            const title = h.getAttribute('title');
            if (id && title) holidaysMap[id] = title;
        });

        const explicitHolidays = [];
        const explicitWorkdays = [];

        doc.querySelectorAll('days > day').forEach(day => {
            const d = day.getAttribute('d');
            const t = day.getAttribute('t');
            const h = day.getAttribute('h');
            if (!d) return;
            const [mm, dd] = d.split('.');
            const key = `${year}-${mm}-${dd}`;

            if (t === '1') {
                explicitHolidays.push({
                    key,
                    title: h && holidaysMap[h] ? holidaysMap[h] : ''
                });
            } else if (t === '2' || t === '3') {
                explicitWorkdays.push({
                    key,
                    type: t
                });
            }
        });

        return {
            year,
            explicitHolidays,
            explicitWorkdays
        };
    }

    function getFallbackHolidays(year) {
        return [
            `${year}-01-01`, `${year}-01-02`, `${year}-01-03`, `${year}-01-04`,
            `${year}-01-05`, `${year}-01-06`, `${year}-01-07`, `${year}-01-08`,
            `${year}-02-23`, `${year}-03-08`, `${year}-05-01`, `${year}-05-09`,
            `${year}-06-12`, `${year}-11-04`
    ];
    }

    // ============ ПРОИЗВОДСТВЕННЫЙ КАЛЕНДАРЬ: ЗАГРУЗКА ============
    // Успех кэшируется на 24 ч, ошибка — на 30 мин (чтобы не сидеть сутки на fallback).
    // Последние удачные данные не теряются. Параллельные вызовы делят один запрос.
    const HOLIDAYS_FAIL_TTL_MS = 30 * 60 * 1000;
    let holidaysInFlight = null;
    let holidaysMeta = {};

    function holidaysReadCache() {
        try {
            const c = readJson(HOLIDAYS_STORAGE_KEY, null, { allowObject: true });
            if (!c || typeof c !== 'object') return { years: {}, meta: {} };
            const years = (c.years && typeof c.years === 'object') ? c.years : {};
            let meta = (c.meta && typeof c.meta === 'object') ? c.meta : null;
            if (!meta) {
                meta = {};
                Object.keys(years).forEach((y) => {
                    meta[y] = { ok: true, fetchedAt: c.timestamp || 0, source: 'cache' };
                });
            }
            return { years, meta };
        } catch (e) {
            return { years: {}, meta: {} };
        }
    }

    function holidaysWriteCache(cache) {
        try {
            writeJson(HOLIDAYS_STORAGE_KEY, {
                timestamp: Date.now(),
                years: cache.years,
                meta: cache.meta
            });
        } catch (e) {}
    }

    function holidaysFresh(m) {
        if (!m || !m.fetchedAt) return false;
        const age = Date.now() - m.fetchedAt;
        return m.ok ? age < HOLIDAYS_TTL_MS : age < HOLIDAYS_FAIL_TTL_MS;
    }

    // http через GM_xmlhttpRequest не проходит проверку отзыва сертификата браузером —
    // это обход ERR_CERT_UNABLE_TO_CHECK_REVOCATION. Плюс зеркала на всякий случай.
    function holidaySources(year) {
        return [
            `https://xmlcalendar.ru/data/ru/${year}/calendar.xml`,
            `https://cdn.jsdelivr.net/gh/xmlcalendar/data@master/ru/${year}/calendar.xml`,
            `https://raw.githubusercontent.com/xmlcalendar/data/master/ru/${year}/calendar.xml`,
            // Последний резерв на случай проблем с доверием к сертификатам в рабочей сети.
            `http://xmlcalendar.ru/data/ru/${year}/calendar.xml`
        ];
    }

    async function holidayFetchText(url) {
        if (typeof GM_xmlhttpRequest === 'function' && typeof cnFetchRaw === 'function') {
            try {
                const r = await cnFetchRaw(url, { accept: 'application/xml,text/xml,*/*', timeout: 12000 });
                if (r.ok && r.text && r.text.indexOf('<') >= 0) return r.text;
            } catch (e) {}
        }
        try {
            const resp = await fetch(url, { cache: 'no-store', credentials: 'omit' });
            if (resp.ok) {
                const t = await resp.text();
                if (t && t.indexOf('<') >= 0) return t;
            }
        } catch (e) {}
        return null;
    }

    async function holidaysFetchYear(year) {
        for (const url of holidaySources(year)) {
            const text = await holidayFetchText(url);
            if (!text) continue;
            let data = null;
            try { data = parseCalendarXml(text, year); } catch (e) { continue; }
            if (!data || !Array.isArray(data.explicitHolidays) || data.explicitHolidays.length < 5) continue;
            return { data, source: url };
        }
        return null;
    }

    function holidayStatusText() {
        const meta = holidaysMeta || {};
        const bad = Object.keys(meta).filter((y) => meta[y] && !meta[y].ok).sort();
        if (!bad.length) return '';
        return bad.map((y) => meta[y].stale ?
                       `${y}: календарь не обновился (сеть/сертификат) — используются ранее загруженные данные` :
                       `${y}: календарь недоступен — учтены только базовые праздники, переносы рабочих дней неизвестны`
    ).join('; ');
    }

    async function holidaysLoad() {
        const now = new Date();
        const y = now.getFullYear();
        const wanted = [y];
        if (now.getMonth() >= 10) wanted.push(y + 1);
        const cache = holidaysReadCache();
        let changed = false;
        for (const year of wanted) {
            const m = cache.meta[year];
            if (cache.years[year] && holidaysFresh(m)) continue;
            const got = await holidaysFetchYear(year);
            if (got) {
                cache.years[year] = got.data;
                cache.meta[year] = { ok: true, fetchedAt: Date.now(), source: got.source };
                changed = true;
                continue;
            }
            const hadGood = !!(cache.years[year] && m && (m.ok || m.stale));
            if (!hadGood) {
                cache.years[year] = {
                    year,
                    explicitHolidays: getFallbackHolidays(year).map((key) => ({ key, title: '' })),
                    explicitWorkdays: []
                };
            }
            cache.meta[year] = {
                ok: false,
                fetchedAt: Date.now(),
                source: (m && m.source) || '',
                stale: hadGood
            };
            changed = true;
            console.warn('[Календарь] ' + year + ': источники недоступны — ' +
                         (hadGood ? 'оставлены ранее загруженные данные' : 'использован базовый список праздников'));
        }
        if (changed) holidaysWriteCache(cache);
        holidaysMeta = cache.meta;
        const out = {};
        wanted.forEach((yy) => { if (cache.years[yy]) out[yy] = cache.years[yy]; });
        return out;
    }

    async function loadHolidays() {
        if (holidaysInFlight) return holidaysInFlight;
        holidaysInFlight = holidaysLoad().finally(() => { holidaysInFlight = null; });
        return holidaysInFlight;
    }

    window.__opzHolidays = {
        status: () => holidaysMeta,
        warning: () => holidayStatusText(),
        retry: async () => {
            const c = holidaysReadCache();
            Object.values(c.meta).forEach(m => { if (m) m.fetchedAt = 0; });
            holidaysWriteCache(c);
            return loadHolidays();
        }
    };

    // ============ ПОЛЬЗОВАТЕЛЬСКИЕ ВЫХОДНЫЕ ДАТЫ ============
    const CUSTOM_HOLIDAYS_STORAGE_KEY = 'opz_custom_holidays_v1';
    const CUSTOM_HOLIDAYS_MAX_RANGE = 400;
    const CUSTOM_HOLIDAYS_MAX_TOTAL = 2000;
    const HC_WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
    const HC_ATOM = '(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}\\.\\d{1,2}\\.\\d{4}|\\d{1,2}\\.\\d{1,2}\\.\\d{2}|\\d{1,2}\\.\\d{1,2})';

    let hcUndoSnapshot = null;
    let hcStatusTimer = null;

    function holidayMakeDate(y, m, d) {
        return makeLocalDate(y, m, d, 1900, 2200);
    }

    function hcKeyRu(key) {
        return `${key.slice(8, 10)}.${key.slice(5, 7)}.${key.slice(0, 4)}`;
    }

    function loadCustomHolidays() {
        try {
            const parsed = readJson(CUSTOM_HOLIDAYS_STORAGE_KEY, null, { allowObject: true });
            if (!Array.isArray(parsed)) return [];
            return Array.from(new Set(parsed.filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)))).sort();
        } catch (e) {
            return [];
        }
    }

    function saveCustomHolidays(list) {
        try {
            writeJson(CUSTOM_HOLIDAYS_STORAGE_KEY, Array.from(new Set(list)).sort());
        } catch (e) {}
    }

    function parseHolidayDateAtom(atom, fallbackYear) {
        let m = atom.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (m) return holidayMakeDate(+m[1], +m[2], +m[3]);
        m = atom.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
        if (m) return holidayMakeDate(+m[3], +m[2], +m[1]);
        m = atom.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2})$/);
        if (m) return holidayMakeDate(2000 + +m[3], +m[2], +m[1]);
        m = atom.match(/^(\d{1,2})\.(\d{1,2})$/);
        if (m) return holidayMakeDate(fallbackYear, +m[2], +m[1]);
        return null;
    }

    function parseHolidayInput(text, defaultYear) {
        const src = String(text || '').replace(/\u00a0/g, ' ').replace(/[–—−]/g, '-');
        const keys = [];
        const invalid = [];
        let tooLong = false;
        const re = new RegExp('(' + HC_ATOM + ')\\s*(?:\\.\\.|-)\\s*(' + HC_ATOM + ')|(' + HC_ATOM + ')', 'g');
        const residue = (chunk) => {
            chunk.split(/[^0-9A-Za-zА-Яа-яё]+/).forEach((tok) => {
                if (tok) invalid.push(tok);
            });
        };
        let last = 0,
            m;
        while ((m = re.exec(src)) !== null) {
            residue(src.slice(last, m.index));
            last = m.index + m[0].length;
            if (m[3]) {
                const d = parseHolidayDateAtom(m[3], defaultYear);
                if (d) keys.push(formatDateKey(d));
                else invalid.push(m[3]);
                continue;
            }
            const right = parseHolidayDateAtom(m[2], defaultYear);
            const left = parseHolidayDateAtom(m[1], right ? right.getFullYear() : defaultYear);
            if (!left || !right) {
                invalid.push(m[0]);
                continue;
            }
            const end = new Date(right);
            if (end < left) end.setFullYear(end.getFullYear() + 1);
            const span = Math.round((end - left) / 86400000) + 1;
            if (span > CUSTOM_HOLIDAYS_MAX_RANGE) {
                tooLong = true;
                invalid.push(m[0]);
                continue;
            }
            for (let i = 0; i < span; i++) {
                const cur = new Date(left);
                cur.setDate(cur.getDate() + i);
                keys.push(formatDateKey(cur));
            }
        }
        residue(src.slice(last));
        return {
            keys: Array.from(new Set(keys)),
            invalid: Array.from(new Set(invalid)),
            tooLong
        };
    }

    function addCustomHolidayKeys(keys) {
        const set = new Set(loadCustomHolidays());
        let added = 0;
        keys.forEach((k) => {
            if (!set.has(k)) {
                set.add(k);
                added++;
            }
        });
        const list = Array.from(set).sort();
        if (list.length > CUSTOM_HOLIDAYS_MAX_TOTAL) {
            return {
                added: 0,
                existed: keys.length,
                overflow: true
            };
        }
        saveCustomHolidays(list);
        return {
            added,
            existed: keys.length - added,
            overflow: false
        };
    }

    function refreshCalcHolidaySets() {
        if (!calcState) return;
        calcState.holidaySets = buildHolidayCalcSets(calcState.yearsData || {});
        if (typeof calcState.recalculate === 'function') {
            try {
                calcState.recalculate();
            } catch (e) {}
        }
        // Сводка ГРБС зависит от «+2 р.д.» — помечаем её как устаревшую.
        grbsStale = true;
        grbsRefreshHolidayNote();
    }

    function buildHolidayCalcSets(yearsData) {
        const holidays = new Set();
        const workdays = new Set();
        const official = new Set();
        const officialWork = new Set();
        Object.values(yearsData || {}).forEach(data => {
            data.explicitHolidays.forEach(h => {
                holidays.add(h.key);
                official.add(h.key);
            });
            data.explicitWorkdays.forEach(w => {
                workdays.add(w.key);
                officialWork.add(w.key);
            });
        });
        const custom = new Set(loadCustomHolidays());
        custom.forEach(k => {
            holidays.add(k);
            workdays.delete(k);
        });
        return {
            holidays,
            workdays,
            custom,
            official,
            officialWork
        };
    }

    function isWorkday(date, sets) {
        const key = formatDateKey(date);
        if (sets.holidays.has(key)) return false;
        if (sets.workdays.has(key)) return true;
        const dow = date.getDay();
        return dow >= 1 && dow <= 5;
    }

    function workday(start, days, sets) {
        const result = new Date(start);
        result.setHours(0, 0, 0, 0);

        if (days === 0) {
            while (!isWorkday(result, sets)) {
                result.setDate(result.getDate() + 1);
            }
            return result;
        }

        const direction = days > 0 ? 1 : -1;
        let remaining = Math.abs(days);

        while (remaining > 0) {
            result.setDate(result.getDate() + direction);
            if (isWorkday(result, sets)) {
                remaining--;
            }
        }
        return result;
    }

    function calcStagesFor(typeConfig, mode, daysConfig, publishDate, holidaySets) {
        const stages = typeConfig.stages[mode];
        const result = [];
        let prevDate = null;

        stages.forEach((stage) => {
            const days = daysConfig[stage.code] != null ? daysConfig[stage.code] : stage.days;
            let date;
            if (stage.source === 'pub') {
                const start = new Date(publishDate);
                start.setDate(start.getDate() + days);
                date = workday(start, 1, holidaySets);
            } else if (stage.source === 'prev' && prevDate) {
                date = workday(prevDate, days, holidaySets);
            } else {
                date = publishDate;
            }
            result.push({
                code: stage.code,
                label: stage.label,
                days,
                date
            });
            prevDate = date;
        });

        return result;
    }

    function buildCalcContent(sortedDates, grouped) {
        let leftHtml = '<div class="opz-calc-left">';
        leftHtml += '<div class="opz-calc-date-row">';
        leftHtml += '<label>Дата публикации:</label>';
        leftHtml += '<input type="date" class="opz-calc-date-input" id="opz-calc-pubdate">';
        leftHtml += '<button class="opz-calc-btn" id="opz-calc-reset-date" title="Сбросить дату на сегодня">🔄 Сбросить</button>';
        leftHtml += '<button class="opz-calc-btn" id="opz-calc-holidays-btn" title="Праздничные даты - официальные и добавленные вручную">📅 Праздники</button>';
        leftHtml += '</div>';
        leftHtml += '<button class="opz-calc-btn" id="opz-calc-reset-days">Сбросить все дни в калькуляторе</button>';

        ['publish', 'changes'].forEach(mode => {
            leftHtml += `<div class="opz-calc-section-title">${mode === 'publish' ? 'Сроки публикации' : 'Сроки внесения изменений'}</div>`;
            CALC_TYPES.forEach(t => {
                leftHtml += `<div class="opz-calc-type" data-type="${t.key}" data-mode="${mode}">`;
                leftHtml += `<div class="opz-calc-type-title"><span>${escapeHtml(t.name)}</span><button class="opz-calc-copy-type" data-type="${t.key}" data-mode="${mode}" title="Копировать">Скопировать</button></div>`;
                t.stages[mode].forEach(stage => {
                    const unit = stage.source === 'pub' ? 'дн.' : 'р.дн.';
                    leftHtml += `<div class="opz-calc-stage" data-type="${t.key}" data-mode="${mode}" data-code="${stage.code}">`;
                    leftHtml += `<span class="opz-calc-stage-label">${escapeHtml(stage.code)} <span class="opz-stage-name">${escapeHtml(stage.label)}</span></span>`;
                    leftHtml += `<input type="text" inputmode="numeric" class="opz-calc-stage-days" data-type="${t.key}" data-mode="${mode}" data-code="${stage.code}" value="${stage.days}">`;
                    leftHtml += `<span class="opz-calc-stage-unit">${unit}</span>`;
                    leftHtml += `<span class="opz-calc-stage-arrow">➡</span>`;
                    leftHtml += `<span class="opz-calc-stage-date" data-type="${t.key}" data-mode="${mode}" data-code="${stage.code}">—</span>`;
                    leftHtml += '</div>';
                });
                leftHtml += '</div>';
            });
        });

        leftHtml += '</div>';

        let rightHtml = '<div class="opz-calc-right">';
        if (!sortedDates.length) {
            rightHtml += '<div class="opz-calc-empty">Нет закупок с датой «Завершение подачи»</div>';
        } else {
            sortedDates.forEach(dateKey => {
                const group = grouped[dateKey];
                rightHtml += '<div class="opz-calc-group">';
                rightHtml += `<div class="opz-calc-group-date">${escapeHtml(dateKey)} <span class="opz-calc-badge">${group.length}</span></div>`;
                group.forEach(p => {
                    const display = displayShort(p.notice);
                    rightHtml += `<div class="opz-calc-group-row"><b class="opz-calc-tag">${escapeHtml(display)}</b> · <span class="opz-calc-tag">${escapeHtml(p.type || '—')}</span> · ${escapeHtml(p.name)} · <b>${escapeHtml(p.customer)}</b></div>`;
                });
                rightHtml += '</div>';
            });
        }
        rightHtml += '</div>';

        return leftHtml + rightHtml;
    }

    function initCalcEvents(win) {
        const pubDateInput = win.querySelector('#opz-calc-pubdate');
        const resetDateBtn = win.querySelector('#opz-calc-reset-date');
        const resetDaysBtn = win.querySelector('#opz-calc-reset-days');
        const holidaysBtn = win.querySelector('#opz-calc-holidays-btn');

        const updatePubDateInput = () => {
            const d = calcState.publishDate;
            pubDateInput.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        };

        const recalculate = () => {
            const holidaySets = calcState.holidaySets;
            const pubDate = calcState.publishDate;

            CALC_TYPES.forEach(t => {
                ['publish', 'changes'].forEach(mode => {
                    const stages = calcStagesFor(t, mode, calcState.days[t.key][mode], pubDate, holidaySets);
                    stages.forEach(s => {
                        const el = win.querySelector(`.opz-calc-stage-date[data-type="${t.key}"][data-mode="${mode}"][data-code="${s.code}"]`);
                        if (el) el.textContent = formatDate(s.date);
                    });
                });
            });
        };

        calcState.recalculate = recalculate;
        updatePubDateInput();
        recalculate();
        pubDateInput.addEventListener('change', () => {
            const val = pubDateInput.value;
            if (!val) return;
            const [y, m, d] = val.split('-').map(Number);
            if (y && m && d) {
                calcState.publishDate = new Date(y, m - 1, d);
                recalculate();
            }
        });

        resetDateBtn.addEventListener('click', () => {
            calcState.publishDate = new Date();
            updatePubDateInput();
            recalculate();
        });

        resetDaysBtn.addEventListener('click', () => {
            CALC_TYPES.forEach(t => {
                t.stages.publish.forEach(s => {
                    calcState.days[t.key].publish[s.code] = s.days;
                });
                t.stages.changes.forEach(s => {
                    calcState.days[t.key].changes[s.code] = s.days;
                });
            });
            win.querySelectorAll('.opz-calc-stage-days').forEach(inp => {
                const t = inp.getAttribute('data-type');
                const m = inp.getAttribute('data-mode');
                const c = inp.getAttribute('data-code');
                inp.value = calcState.days[t][m][c];
            });
            recalculate();
        });

        win.querySelectorAll('.opz-calc-stage-days').forEach(inp => {
            inp.addEventListener('input', () => {
                const digits = inp.value.replace(/\D/g, '');
                if (inp.value !== digits) inp.value = digits;
                const t = inp.getAttribute('data-type');
                const m = inp.getAttribute('data-mode');
                const c = inp.getAttribute('data-code');
                const val = parseInt(digits, 10);
                if (isFinite(val) && val > 0) {
                    calcState.days[t][m][c] = val;
                    if (calcDebounceTimer) clearTimeout(calcDebounceTimer);
                    calcDebounceTimer = setTimeout(recalculate, 150);
                }
            });
        });

        win.querySelectorAll('.opz-calc-copy-type').forEach(btn => {
            btn.addEventListener('click', async () => {
                const typeKey = btn.getAttribute('data-type');
                const mode = btn.getAttribute('data-mode');
                const type = CALC_TYPES.find(x => x.key === typeKey);
                if (!type) return;
                const stages = calcStagesFor(type, mode, calcState.days[typeKey][mode], calcState.publishDate, calcState.holidaySets);
                const text = stages.map(s => `${s.code.toUpperCase()} ${formatDate(s.date)}`).join('\n');
                let copied = false;
                try {
                    if (navigator.clipboard) {
                        await navigator.clipboard.writeText(text);
                        copied = true;
                    } else {
                        throw new Error('no clipboard');
                    }
                } catch (e) {
                    const ta = document.createElement('textarea');
                    ta.value = text;
                    ta.style.position = 'fixed';
                    ta.style.left = '-9999px';
                    document.body.appendChild(ta);
                    ta.select();
                    try {
                        copied = document.execCommand('copy');
                    } catch (copyErr) {}
                    ta.remove();
                }
                if (copied) notifyClippy('copy');
                const oldText = btn.textContent;
                btn.textContent = 'Скопировать';
                btn.classList.add('copied');
                setTimeout(() => {
                    btn.textContent = oldText;
                    btn.classList.remove('copied');
                }, 900);
            });
        });

        holidaysBtn.addEventListener('click', () => {
            showHolidaysWindow();
        });
    }

    function hcDefaultYear() {
        if (calcState && calcState.publishDate) return calcState.publishDate.getFullYear();
        return new Date().getFullYear();
    }

    function buildHolidaysCustomHtml() {
        const warn = holidayStatusText();
        return `
<div class="opz-hc">
<div class="opz-hc-row">
<textarea class="opz-hc-input" id="opz-hc-input" rows="1" spellcheck="false" placeholder="05.05, 01.01-08.01" title="Одна дата или сразу список.
Дата: 05.05.2026 · 05.05 · 2026-05-05
Список: через запятую, пробел или с новой строки
Диапазон: 01.01-08.01.2026 или 01.01..08.01
Enter - добавить, Shift+Enter - новая строка"></textarea>
<button class="opz-hc-btn opz-hc-add" id="opz-hc-add" type="button" title="Добавить (Enter)">✅</button>
<button class="opz-hc-btn" id="opz-hc-pick" type="button" title="Выбрать дату в календаре">📅</button>
<input type="date" class="opz-hc-native" id="opz-hc-native" tabindex="-1" aria-hidden="true">
</div>
<div class="opz-hc-status" id="opz-hc-status"></div>
<div class="opz-hc-head"><span>Мои даты (<span id="opz-hc-count">0</span>)</span><button class="opz-hc-clear" id="opz-hc-clear" type="button">Очистить всё</button></div>
<div class="opz-hc-chips" id="opz-hc-chips"></div>
<div class="opz-hc-note">Эти даты исключаются из расчёта сроков так же, как праздники.${warn ? `<br><b class="opz-warning">⚠ ${escapeHtml(warn)}</b>` : ''}</div>
</div>`;
    }

    function buildOfficialHolidaysHtml() {
        const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
                        'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
                       ];
        let html = '<div class="opz-holidays-official-title">Производственный календарь</div><div class="opz-holidays-list">';
        Object.values(calcState.yearsData).forEach(data => {
            html += `<div class="opz-holidays-year"><h4>${data.year}</h4>`;
            const byMonth = {};
            data.explicitHolidays.forEach(h => {
                const parts = h.key.split('-');
                const m = parseInt(parts[1], 10) - 1;
                const dd = parts[2];
                if (!byMonth[m]) byMonth[m] = [];
                byMonth[m].push({
                    day: dd,
                    title: h.title
                });
            });
            Object.keys(byMonth).sort((a, b) => Number(a) - Number(b)).forEach(m => {
                html += `<div class="opz-holidays-month"><b>${months[m]}:</b> `;
                html += byMonth[m]
                    .sort((a, b) => parseInt(a.day) - parseInt(b.day))
                    .map(h => `${h.day}${h.title ? ' (' + escapeHtml(h.title) + ')' : ''}`)
                    .join(', ');
                html += '</div>';
            });
            html += '</div>';
        });
        html += '</div>';
        return html;
    }

    function hcChipHtml(key) {
        const [y, m, d] = key.split('-').map(Number);
        const dt = holidayMakeDate(y, m, d);
        if (!dt) return '';
        const sets = (calcState && calcState.holidaySets) || null;
        const isOfficial = !!(sets && sets.official && sets.official.has(key));
        const isForcedWork = !!(sets && sets.officialWork && sets.officialWork.has(key));
        const dow = dt.getDay();
        let cls = 'opz-hc-chip';
        let note = 'исключена из расчёта';
        if (isOfficial) {
            cls += ' opz-hc-chip--official';
            note = 'уже официальный праздник';
        } else if (isForcedWork) {
            note = 'перенесённый рабочий день — сделан выходным';
        } else if (dow === 0 || dow === 6) {
            cls += ' opz-hc-chip--mute';
            note = 'и так выходной';
        }
        const label = `${pad(d)}.${pad(m)}`;
        const title = `${pad(d)}.${pad(m)}.${y} · ${HC_WEEKDAYS[dow]} · ${note}`;
        return `<span class="${cls}" title="${escapeHtml(title)}"><span>${label}</span><button class="opz-hc-chip-x" type="button" data-key="${escapeHtml(key)}" title="Удалить">×</button></span>`;
    }

    function renderHolidaysCustom(win) {
        const chipsEl = win.querySelector('#opz-hc-chips');
        const countEl = win.querySelector('#opz-hc-count');
        const clearBtn = win.querySelector('#opz-hc-clear');
        if (!chipsEl) return;
        const list = loadCustomHolidays();
        if (countEl) countEl.textContent = String(list.length);
        if (clearBtn) clearBtn.disabled = !list.length;
        if (!list.length) {
            chipsEl.innerHTML = '<div class="opz-hc-empty">Пока пусто. Добавьте дату или вставьте список.</div>';
            return;
        }
        const byYear = {};
        list.forEach((k) => {
            const y = k.slice(0, 4);
            (byYear[y] = byYear[y] || []).push(k);
        });
        let html = '';
        Object.keys(byYear).sort().forEach((y) => {
            const known = !!(calcState && calcState.yearsData && calcState.yearsData[y]);
            const mark = known ? '' : '*';
            const tip = known ? '' : ' title="Официальный календарь этого года не загружен — учитываются только выходные и ваши даты"';
            html += `<div class="opz-hc-year"><span class="opz-hc-year-label"${tip}>${y}${mark}</span><span class="opz-hc-year-chips">`;
            byYear[y].forEach((k) => {
                html += hcChipHtml(k);
            });
            html += '</span></div>';
        });
        chipsEl.innerHTML = html;
    }

    function initHolidaysEvents(win) {
        const ta = win.querySelector('#opz-hc-input');
        const addBtn = win.querySelector('#opz-hc-add');
        const pickBtn = win.querySelector('#opz-hc-pick');
        const native = win.querySelector('#opz-hc-native');
        const chips = win.querySelector('#opz-hc-chips');
        const clearBtn = win.querySelector('#opz-hc-clear');
        const statusEl = win.querySelector('#opz-hc-status');
        if (!ta || !chips) return;
        if (hcStatusTimer) {
            clearTimeout(hcStatusTimer);
            hcStatusTimer = null;
        }
        const grow = () => {
            ta.style.height = 'auto';
            ta.style.height = Math.min(ta.scrollHeight, 62) + 'px';
        };
        const setStatus = (text, kind, withUndo) => {
            if (!statusEl) return;
            if (hcStatusTimer) clearTimeout(hcStatusTimer);
            statusEl.className = 'opz-hc-status' + (kind ? ' ' + kind : '');
            statusEl.innerHTML = escapeHtml(text) +
                (withUndo && hcUndoSnapshot ? ' <button class="opz-hc-undo" type="button">Вернуть</button>' : '');
            hcStatusTimer = setTimeout(() => {
                statusEl.innerHTML = '';
                statusEl.className = 'opz-hc-status';
                hcUndoSnapshot = null;
                hcStatusTimer = null;
            }, withUndo ? 7000 : 4000);
        };
        const doAdd = () => {
            const raw = ta.value;
            if (!norm(raw)) {
                setStatus('Введите дату', 'warn', false);
                ta.focus();
                return;
            }
            const parsed = parseHolidayInput(raw, hcDefaultYear());
            if (!parsed.keys.length) {
                setStatus(parsed.tooLong ?
                          `Диапазон длиннее ${CUSTOM_HOLIDAYS_MAX_RANGE} дней` :
                          `Не распознано: ${parsed.invalid.slice(0, 3).join(', ')}`, 'err', false);
                ta.focus();
                return;
            }
            const before = loadCustomHolidays();
            const res = addCustomHolidayKeys(parsed.keys);
            if (res.overflow) {
                setStatus(`Превышен лимит ${CUSTOM_HOLIDAYS_MAX_TOTAL} дат`, 'err', false);
                return;
            }
            hcUndoSnapshot = res.added ? before : null;
            refreshCalcHolidaySets();
            renderHolidaysCustom(win);
            ta.value = '';
            grow();
            const parts = [];
            if (res.added) parts.push(`+${res.added}`);
            if (res.existed) parts.push(`${res.existed} уже были`);
            if (parsed.invalid.length) parts.push(`не распознано: ${parsed.invalid.slice(0, 2).join(', ')}`);
            const unknown = parsed.keys.filter((k) => !(calcState.yearsData && calcState.yearsData[k.slice(0, 4)]));
            if (unknown.length) parts.push('год без офиц. календаря');
            setStatus(parts.join(' · '), parsed.invalid.length ? 'warn' : 'ok', !!res.added);
            ta.focus();
        };
        ta.addEventListener('input', grow);
        ta.addEventListener('paste', () => setTimeout(grow, 0));
        ta.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                doAdd();
            }
        });
        if (addBtn) addBtn.addEventListener('click', doAdd);
        if (pickBtn && native) {
            pickBtn.addEventListener('click', () => {
                try {
                    if (typeof native.showPicker === 'function') {
                        native.showPicker();
                        return;
                    }
                } catch (e) {}
                native.style.pointerEvents = 'auto';
                native.focus();
                native.click();
            });
            native.addEventListener('change', () => {
                const v = native.value;
                if (!v) return;
                const [y, m, d] = v.split('-').map(Number);
                const dt = holidayMakeDate(y, m, d);
                if (!dt) return;
                const key = formatDateKey(dt);
                const before = loadCustomHolidays();
                const res = addCustomHolidayKeys([key]);
                hcUndoSnapshot = res.added ? before : null;
                refreshCalcHolidaySets();
                renderHolidaysCustom(win);
                setStatus(res.added ? `Добавлено ${hcKeyRu(key)}` : 'Эта дата уже есть',
                          res.added ? 'ok' : 'warn', !!res.added);
                native.value = '';
            });
        }
        chips.addEventListener('click', (e) => {
            const btn = e.target.closest('.opz-hc-chip-x');
            if (!btn) return;
            const key = btn.getAttribute('data-key');
            const before = loadCustomHolidays();
            if (!before.includes(key)) return;
            saveCustomHolidays(before.filter((k) => k !== key));
            hcUndoSnapshot = before;
            refreshCalcHolidaySets();
            renderHolidaysCustom(win);
            setStatus(`Удалено ${hcKeyRu(key)}`, 'ok', true);
        });
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                const before = loadCustomHolidays();
                if (!before.length) return;
                saveCustomHolidays([]);
                hcUndoSnapshot = before;
                refreshCalcHolidaySets();
                renderHolidaysCustom(win);
                setStatus(`Удалено ${before.length} дат`, 'ok', true);
            });
        }
        if (statusEl) {
            statusEl.addEventListener('click', (e) => {
                if (!e.target.closest('.opz-hc-undo') || !hcUndoSnapshot) return;
                saveCustomHolidays(hcUndoSnapshot);
                hcUndoSnapshot = null;
                refreshCalcHolidaySets();
                renderHolidaysCustom(win);
                setStatus('Восстановлено', 'ok', false);
            });
        }
        grow();
        ta.focus();
    }

    // Окно праздников доступно и из калькулятора, и из ГРБС — контекст календаря создаётся по требованию.
    async function ensureHolidayContext() {
        if (calcState && calcState.yearsData) return calcState;
        const yearsData = await loadHolidays();
        calcState = {
            publishDate: new Date(),
            days: {},
            yearsData,
            holidaySets: buildHolidayCalcSets(yearsData)
        };
        CALC_TYPES.forEach(t => {
            calcState.days[t.key] = {
                publish: {},
                changes: {}
            };
            t.stages.publish.forEach(s => { calcState.days[t.key].publish[s.code] = s.days; });
            t.stages.changes.forEach(s => { calcState.days[t.key].changes[s.code] = s.days; });
        });
        return calcState;
    }

    async function showHolidaysWindow() {
        await ensureHolidayContext();
        if (!calcState || !calcState.yearsData) return;
        const win = showWindow('opz-holidays-window', 'Праздничные даты',
                               buildHolidaysCustomHtml() + buildOfficialHolidaysHtml(), {
            noCopy: true
        });
        initHolidaysEvents(win);
        renderHolidaysCustom(win);
    }

    async function showCalcWindow(rows) {
        const yearsData = await loadHolidays();
        const holidaySets = buildHolidayCalcSets(yearsData);

        calcState = {
            publishDate: new Date(),
            days: {},
            yearsData,
            holidaySets
        };

        CALC_TYPES.forEach(t => {
            calcState.days[t.key] = {
                publish: {},
                changes: {}
            };
            t.stages.publish.forEach(s => { calcState.days[t.key].publish[s.code] = s.days; });
            t.stages.changes.forEach(s => { calcState.days[t.key].changes[s.code] = s.days; });
        });

        const grouped = {};
        rows.forEach(row => {
            if (!row.end) return;
            const dateKey = row.end.date;
            if (!grouped[dateKey]) grouped[dateKey] = [];
            grouped[dateKey].push(row);
        });

        const sortedDates = Object.keys(grouped).sort((a, b) => {
            const [da, ma, ya] = a.split('.').map(Number);
            const [db, mb, yb] = b.split('.').map(Number);
            return new Date(ya, ma - 1, da) - new Date(yb, mb - 1, db);
        });

        const html = buildCalcContent(sortedDates, grouped);

        const win = showWindow('opz-calc-window', 'Калькулятор сроков', html, {
            noCopy: true
        });
        initCalcEvents(win);
    }

    let lastCalcAt = 0;
    async function onCalcClick() {
        if (!await waitTableLock('calc')) {
            showWindow('opz-calc-window', 'Калькулятор сроков',
                       '<div class="opz-message opz-warning">Таблица занята другой операцией. Повторите через несколько секунд.</div>', {
                noCopy: true
            });
            return;
        }
        try {
            const clear = document.querySelector('#ClearFilterButton') || document.querySelector('input[type="reset"].btn_clear');
            if (clear) {
                await waitForTableUpdate(clear, 20000);
            }
            setLotStates(['1']);
            await sleep(300);
            const search = document.querySelector('.searchButton') || document.querySelector('input[type="submit"][value="Найти"]');
            if (!search) throw new Error('Не найдена кнопка «Найти».');
            await waitForTableUpdate(search);
            await ensureTableSize100();
            await sleep(800);
            const rows = parseTable(getTable());
            await showCalcWindow(rows);
            if (clear) {
                await waitForTableUpdate(clear, 20000);
                await sleep(500);
            }
            const now = Date.now();
            if (isTablePage()) notifyClippy(lastCalcAt && now - lastCalcAt < 300000 ? 'again' : 'calc');
            lastCalcAt = now;
        } catch (e) {
            console.error('[Калькулятор]', e);
            showWindow('opz-calc-window', 'Калькулятор сроков',
                       `<div class="opz-message opz-error">Ошибка: ${escapeHtml(e.message || e)}</div>`, {
                noCopy: true
            });
        } finally {
            releaseTableLock('calc');
            if (isTablePage()) {
                collectInfo();
                renderInfo();
            }
        }
    }

    // ============ РЕЕСТРЫ ============
    function onRegistriesClick() {
        let html = '<div class="opz-registries">';
        REGISTRIES.forEach(r => {
            html += `<a class="opz-registry-btn" href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.name)}</a>`;
        });
        html += '</div>';
        showWindow('opz-registries-window', 'Реестры', html, {
            noCopy: true
        });
    }

    // ============ ПУШ-ПРОТОКОЛ ============
    function onPushClick() {
        const info = loadInfo();
        const active = (info && info.purchases) || [];
        const history = loadHistory();
        if (!active.length && !history.length) {
            showWindow('opz-push-window', 'Пуш-протокол',
                       `<div class="opz-push-message">Нет закупок за последние сутки.<br>Для обновления откройте или обновите страницу "Закупки".</div>`, {
                noCopy: true
            });
            return;
        }
        const win = showWindow('opz-push-window', 'Пуш-протокол',
                               buildPushContent(active, history), {
            isPush: true,
            copyTarget: '.opz-push-message'
        });
        bindPushEvents(win, [...active, ...history]);
    }

    function buildPushContent(active, history) {
        const renderRow = (p, isHistory) => {
            const notice = escapeHtml(p.notice);
            const badge = isHistory ?
                  ` <span class="opz-push-badge" title="Завершена ${escapeHtml(p.disappearedAt || '')}">опубл.</span>` :
            '';
            return `
<tr data-notice="${notice}">
<td class="col-purchase"><b>${escapeHtml(displayShort(p.notice))}</b> · ${escapeHtml(p.type || '—')} · <b>${escapeHtml(p.customer)}</b>${badge}</td>
<td class="col-cb"><input type="checkbox" data-notice="${notice}" data-type="z0"    data-label="0 з."></td>
<td class="col-cb"><input type="checkbox" data-notice="${notice}" data-type="z1"    data-label="ед.з."></td>
<td class="col-cb"><input type="checkbox" data-notice="${notice}" data-type="p2"    data-label="Р2"></td>
<td class="col-cb"><input type="checkbox" data-notice="${notice}" data-type="itogi" data-label="итоги"></td>
</tr>`;
        };
        let body = '';
        if (history.length) {
            body += `<tr class="opz-push-section"><td colspan="5">Завершённые протоколы <span class="opz-push-badge">${history.length}</span></td></tr>`;
            history.forEach((p) => {
                body += renderRow(p, true);
            });
        }
        if (active.length) {
            body += `<tr class="opz-push-section"><td colspan="5">Активные закупки <span class="opz-push-badge">${active.length}</span></td></tr>`;
            active.forEach((p) => {
                body += renderRow(p, false);
            });
        }
        return `
<div class="opz-push-layout">
<table class="opz-push-table">
<thead><tr>
<th class="col-purchase">Закупка</th>
<th class="col-cb">0з</th>
<th class="col-cb">1з</th>
<th class="col-cb">Р2</th>
<th class="col-cb">Итоги</th>
</tr></thead>
<tbody>${body}</tbody>
</table>
<div class="opz-push-footer" style="display: none;">
<div class="opz-push-message"></div>
</div>
</div>`;
    }

    function bindPushEvents(win, purchases) {
        const table = win.querySelector('.opz-push-table');
        const msgEl = win.querySelector('.opz-push-message');
        const footerEl = win.querySelector('.opz-push-footer');
        if (!table || !msgEl) return;
        const byNotice = new Map(purchases.map((p) => [p.notice, p]));
        const render = () => {
            const selected = [];
            table.querySelectorAll('tbody tr').forEach((tr) => {
                const notice = tr.getAttribute('data-notice');
                if (!notice) return;
                const checks = Array.from(tr.querySelectorAll('input[type="checkbox"]:checked'));
                if (!checks.length) return;
                selected.push({
                    purchase: byNotice.get(notice),
                    values: checks.map((c) => c.getAttribute('data-label'))
                });
            });
            const copyBtn = win.querySelector('.opz-window-copy');
            if (!selected.length) {
                msgEl.innerHTML = '';
                if (footerEl) footerEl.style.display = 'none';
                if (copyBtn) copyBtn.disabled = true;
                return;
            }
            if (footerEl) footerEl.style.display = '';
            if (copyBtn) copyBtn.disabled = false;
            const totalChecks = selected.reduce((sum, s) => sum + s.values.length, 0);
            // Вар 1: 1 закупка, 1 галка — "Опубликован протокол", текст сразу после заголовка.
            // Вар 2: 1 закупка, >1 галки — "Опубликованы протоколы", текст сразу после заголовка (без <br>).
            // Вар 3: >1 закупки (>=1 галка у каждой) — "Опубликованы протоколы", текст с новой строки.
            let header;
            if (selected.length > 1) {
                header = 'Опубликованы протоколы:<br>';
            } else if (totalChecks > 1) {
                header = 'Опубликованы протоколы: ';
            } else {
                header = 'Опубликован протокол ';
            }
            let html = `${header}`;
            selected.forEach((s, i) => {
                const p = s.purchase;
                if (!p) return;
                html += `${escapeHtml(s.values.join(', '))} ${escapeHtml(p.type || '—')} - <b>${escapeHtml(displayShort(p.notice))}</b><br>${escapeHtml(p.name)}<br><b>${escapeHtml(p.customer)}</b>`;
                if (i < selected.length - 1) html += '<br>';
            });
            msgEl.innerHTML = html;
        };
        table.addEventListener('change', (e) => {
            if (e.target.matches('input[type="checkbox"]')) render();
        });
        render();
    }

    // ============ ОКНА ============
    function makeWindowElement(id, title) {
        let win = document.getElementById(id);
        if (win) return win;
        win = document.createElement('div');
        win.id = id;
        win.className = 'opz-window';
        win.innerHTML = `
<div class="opz-window-header">
<span class="opz-window-title">${escapeHtml(title)}</span>
<button class="opz-window-close" type="button" aria-label="Закрыть">×</button>
</div>
<div class="opz-window-content"></div>
<div class="opz-window-footer" hidden>
<button class="opz-window-copy" type="button" title="Скопировать" aria-label="Скопировать">Скопировать</button>
</div>`;
        document.documentElement.appendChild(win);

        win.querySelector('.opz-window-close').addEventListener('click', () => {
            win.classList.remove('open');
        });

        const header = win.querySelector('.opz-window-header');
        header.addEventListener('pointerdown', (ev) => {
            if (ev.target.closest('button')) return;
            ev.preventDefault();
            const rect = win.getBoundingClientRect();
            const sx = ev.clientX,
                  sy = ev.clientY,
                  sl = rect.left,
                  st = rect.top;
            const move = (e) => {
                const winW = document.documentElement.clientWidth || window.innerWidth;
                const winH = document.documentElement.clientHeight || window.innerHeight;
                const r = win.getBoundingClientRect();
                const maxL = Math.max(0, winW - r.width);
                const maxT = Math.max(0, winH - r.height);
                let nl = sl + e.clientX - sx,
                    nt = st + e.clientY - sy;
                if (nl < 0) nl = 0;
                if (nt < 0) nt = 0;
                if (nl > maxL) nl = maxL;
                if (nt > maxT) nt = maxT;
                win.style.left = nl + 'px';
                win.style.top = nt + 'px';
                win.style.right = 'auto';
            };
            const up = () => {
                document.removeEventListener('pointermove', move);
                document.removeEventListener('pointerup', up);
            };
            document.addEventListener('pointermove', move);
            document.addEventListener('pointerup', up);
        });

        return win;
    }

    function clampWindow(win) {
        if (!win || !win.classList.contains('open')) return;
        const winW = document.documentElement.clientWidth || window.innerWidth;
        const winH = document.documentElement.clientHeight || window.innerHeight;
        if (!winW || !winH) return;
        const r = win.getBoundingClientRect();
        const w = Math.min(r.width, winW);
        const h = Math.min(r.height, winH);
        if (Math.abs(w - r.width) > 0.5) win.style.width = w + 'px';
        if (Math.abs(h - r.height) > 0.5) win.style.height = h + 'px';
        const maxL = Math.max(0, winW - w),
              maxT = Math.max(0, winH - h);
        let l = r.left,
            t = r.top;
        if (l < 0) l = 0;
        if (t < 0) t = 0;
        if (l > maxL) l = maxL;
        if (t > maxT) t = maxT;
        win.style.left = l + 'px';
        win.style.top = t + 'px';
        win.style.right = 'auto';
    }

    function showWindow(id, title, html, opts = {}) {
        const win = makeWindowElement(id, title);
        const content = win.querySelector('.opz-window-content');
        content.classList.toggle('opz-window-content--push', !!opts.isPush);
        content.innerHTML = html;
        content.setAttribute('contenteditable', opts.contenteditable ? 'true' : 'false');
        content.spellcheck = false;
        // Единая кнопка копирования для всех окон: снизу, в футере окна.
        // Отличается только источник текста — opts.copyTarget.
        const footer = win.querySelector('.opz-window-footer');
        const copyBtn = win.querySelector('.opz-window-copy');
        if (copyBtn) {
            if (copyBtn.__opzHandler) {
                copyBtn.removeEventListener('click', copyBtn.__opzHandler);
                copyBtn.__opzHandler = null;
            }
            copyBtn.classList.remove('copied');
            copyBtn.disabled = false;
            if (opts.noCopy) {
                if (footer) footer.hidden = true;
            } else {
                if (footer) footer.hidden = false;
                const handler = () => {
                    let target = content;
                    if (opts.copyTarget && opts.copyTarget !== 'self') {
                        target = win.querySelector(opts.copyTarget) || content;
                    }
                    copyHtml(target, copyBtn);
                };
                copyBtn.__opzHandler = handler;
                copyBtn.addEventListener('click', handler);
            }
        }
        win.classList.add('open');
        clampWindow(win);
        return win;
    }

    async function copyHtml(el, btn) {
        let copied = false;
        const html = el.innerHTML;
        const text = el.innerText;
        try {
            if (navigator.clipboard && pageWin.ClipboardItem) {
                await navigator.clipboard.write([new pageWin.ClipboardItem({
                    'text/html': new Blob([html], {
                        type: 'text/html'
                    }),
                    'text/plain': new Blob([text], {
                        type: 'text/plain'
                    })
                })]);
                copied = true;
            } else throw new Error('no ClipboardItem');
        } catch {
            const range = document.createRange();
            range.selectNodeContents(el);
            const sel = pageWin.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            try {
                copied = document.execCommand('copy');
            } catch (e) {
                console.error(e);
            }
            sel.removeAllRanges();
        }
        if (copied) notifyClippy('copy');
        btn.classList.add('copied');
        setTimeout(() => btn.classList.remove('copied'), 900);
    }

    // ============ КАЛЬКУЛЯТОР ПРОЦЕНТОВ + КОПИРОВАНИЕ ЗНАЧЕНИЙ (App504) ============
    // kinds: notice — полный номер извещения; name — краткое наименование;
    // money — НМЦК / Макс. значение цены контракта / Начальная сумма цен единиц (…):
    // число в формате «1 096 840 000,00», без «руб.».
    const INFO_COPY_ROWS = [{
        re: /^Номер извещения/i,
        kind: 'notice'
    },
                            {
                                re: /^Краткое наименование/i,
                                kind: 'name'
                            },
                            {
                                re: /^(?:НМЦК|Максимальное значение цены контракта)/i,
                                kind: 'money'
                            },
                            {
                                re: /^Начальная сумма цен единиц/i,
                                kind: 'money'
                            }
                           ];
    function infoCopyRowKind(labelText) {
        const hit = INFO_COPY_ROWS.find((r) => r.re.test(labelText));
        return hit ? hit.kind : '';
    }
    async function opzCopyPlainText(text) {
        const value = String(text ?? '');
        if (!value) return false;
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(value);
                return true;
            }
        } catch (e) {}
        try {
            const ta = document.createElement('textarea');
            ta.value = value;
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            ta.style.top = '0';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            const ok = document.execCommand('copy');
            ta.remove();
            return ok;
        } catch (e) {
            return false;
        }
    }
    // Значение читается в момент клика (Angular может обновить текст без пересоздания кнопки).
    // Из клона ячейки убираются наши виджеты и бейджи «ПП-2571» — копируется только само значение.
    function infoCopyValue(cell, kind) {
        if (kind === 'notice') {
            const link = cell.querySelector('.notification-number-container a, a[ng-bind*="NotificationNumber"]') ||
                  cell.querySelector('a');
            if (link) {
                const digits = norm(link.textContent).replace(/\D/g, '');
                if (digits.length >= 10) return digits;
            }
            const text = norm(cell.textContent);
            const m = text.match(/\d{19}/) || text.match(/\d{10,}/);
            return m ? m[0] : text;
        }
        const clone = cell.cloneNode(true);
        clone.querySelectorAll('.opz-percent-widget, .opz-copy-value-btn, .preferences').forEach((n) => n.remove());
        const text = norm(clone.textContent);
        if (kind === 'money') {
            const m = text.match(/(\d[\d\s\u00a0]*\d|\d)(?:[,.](\d{1,2}))?/);
            if (m) {
                const intPart = m[1].replace(/[\s\u00a0]/g, '');
                const decPart = (m[2] || '00').padEnd(2, '0');
                const n = parseFloat(intPart + '.' + decPart);
                if (isFinite(n)) return formatMoney(n);
            }
        }
        return text;
    }
    function attachInfoCopyButton(row) {
        if (!row || !row.cells || row.cells.length < 2) return;
        const label = norm(row.cells[0].textContent);
        const kind = infoCopyRowKind(label);
        if (!kind) return;
        const cell = row.cells[1];
        if (!cell || cell.querySelector('.opz-copy-value-btn')) return;
        const baseTitle = 'Скопировать: ' + label;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'opz-copy-value-btn';
        btn.setAttribute('data-opz-copy', kind);
        btn.title = baseTitle;
        btn.innerHTML = '<span class="opz-copy-ico">📋</span>';
        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            const value = infoCopyValue(cell, kind);
            const ok = await opzCopyPlainText(value);
            if (ok) notifyClippy('copy');
            if (btn.__opzCopyTimer) clearTimeout(btn.__opzCopyTimer);
            const txt = btn.querySelector('.opz-copy-txt');
            btn.classList.remove('copied', 'copy-fail');
            btn.classList.add(ok ? 'copied' : 'copy-fail');
            if (txt) txt.textContent = ok ? 'Скопировано' : 'Ошибка';
            btn.title = ok ? ('Скопировано: ' + value) : 'Не удалось скопировать автоматически - выделите значение вручную';
            try { btn.focus({ preventScroll: true }); } catch (err) {}
            btn.__opzCopyTimer = setTimeout(() => {
                btn.__opzCopyTimer = null;
                btn.classList.remove('copied', 'copy-fail');
                if (txt) txt.textContent = 'Скопировать';
                btn.title = baseTitle;
            }, 1200);
        });
        // Номер извещения: кнопка сразу после ссылки с номером, до бейджей «ПП-2571».
        if (kind === 'notice') {
            const link = cell.querySelector('.notification-number-container a, a[ng-bind*="NotificationNumber"]') ||
                  cell.querySelector('a');
            if (link) link.insertAdjacentElement('afterend', btn);
            else cell.appendChild(btn);
            return;
        }
        // НМЦК / Макс. цена: кнопка после значения, перед блоком расчёта процента.
        const widget = cell.querySelector('.opz-percent-widget');
        if (widget) cell.insertBefore(btn, widget);
        else cell.appendChild(btn);
    }
    function attachPercentWidget(row) {
        if (row.querySelector('.opz-percent-widget')) return;
        const cells = row.querySelectorAll('td');
        if (cells.length < 2) return;
        const labelText = norm(cells[0].textContent);
        if (!/^(НМЦК|Максимальное значение цены контракта)/i.test(labelText)) return;
        const amountText = cells[1].textContent || '';
        const match = amountText.match(/(\d[\d\s\u00a0]*\d)(?:[,.](\d{1,2}))?/);
        if (!match) return;
        const intPart = match[1].replace(/[\s\u00a0]/g, '');
        const decPart = (match[2] || '00').padEnd(2, '0');
        const numeric = parseFloat(intPart + '.' + decPart);
        if (!isFinite(numeric) || numeric <= 0) return;
        const widget = document.createElement('div');
        widget.className = 'opz-percent-widget';
        widget.innerHTML = `
<select class="opz-percent-select" title="Процент от суммы">
<option value="20" selected>20 %</option>
<option value="30">30 %</option>
<option value="40">40 %</option>
<option value="50">50 %</option>
</select>
<span class="opz-percent-eq">=</span>
<span class="opz-percent-result" title="Нажмите, чтобы скопировать">—</span>
`;
        const select = widget.querySelector('.opz-percent-select');
        const resultEl = widget.querySelector('.opz-percent-result');
        const update = () => {
            const pct = parseFloat(select.value);
            const result = numeric * pct / 100;
            const formatted = formatMoney(result);
            resultEl.textContent = formatted + ' руб.';
            resultEl.dataset.copy = formatted;
        };
        select.addEventListener('change', update);
        resultEl.addEventListener('click', async () => {
            const value = resultEl.dataset.copy || resultEl.textContent;
            try {
                await navigator.clipboard.writeText(value);
                notifyClippy('copy');
                resultEl.classList.add('opz-copied');
                setTimeout(() => resultEl.classList.remove('opz-copied'), 900);
            } catch (e) {
                console.error('[Проценты] Не удалось скопировать', e);
            }
        });
        update();
        cells[1].appendChild(widget);
    }
    function scanApp504Enhancements() {
        if (!isApp504Page()) return;
        document.querySelectorAll('table.table-protocols tr').forEach((row) => {
            attachInfoCopyButton(row);
            attachPercentWidget(row);
        });
        scanProtocolApplicationButtons();
        scanNdApplications();
        scanCheckoButtons();
    }
    function initPercentCalculator() {
        if (!isApp504Page()) return;
        scanApp504Enhancements();
        setupProtocolButtonsObserver();
        setInterval(scanApp504Enhancements, 1500);
    }
    let app504Started = false;

    function ensureApp504Enhancements() {
        if (!isApp504Page() || app504Started) return;
        app504Started = true;
        initPercentCalculator();
        initNdRegistry();
    }
    // ============ ПРОТОКОЛ (App504): КНОПКИ В БЛОКЕ ЗАЯВКИ ============
    // ============ ОСНОВАНИЯ ОТКЛОНЕНИЙ ============
    const REJECTIONS_URL = 'https://raw.githubusercontent.com/Antoz1/reestr-data/refs/heads/main/osnovaniya.json';
    const REJECTIONS_KEY = 'opz_rejections_v1';
    const REJECTIONS_PAGE_SIZE = 20;
    const rejectionState = { data: null, request: null, error: false, index: null };

    function validRejections(data) {
        return data && data.tags && typeof data.tags === 'object' && !Array.isArray(data.tags)
            && Object.values(data.tags).every(name => typeof name === 'string')
            && Array.isArray(data.records) && data.records.every(row =>
                row && typeof row.eis === 'string' && typeof row.reason === 'string'
                && Array.isArray(row.tagIds));
    }

    // Один запрос на страницу. При сбое оставляем последнюю рабочую версию.
    function ensureRejections() {
        const state = rejectionState;
        if (state.request) return state.request;
        if (!state.data) {
            const cached = readJson(REJECTIONS_KEY);
            if (validRejections(cached)) state.data = cached;
        }
        const day = todayStr();
        if (state.data?.day === day) return Promise.resolve();
        state.error = false;
        state.request = fetchRegistryJson(REJECTIONS_URL + '?day=' + encodeURIComponent(day))
            .then(data => {
                if (!validRejections(data)) throw new Error('Неверный формат оснований');
                state.data = { day, tags: data.tags, records: data.records };
                state.index = null;
                writeJson(REJECTIONS_KEY, state.data);
            })
            .catch(() => { state.error = true; })
            .finally(() => { state.request = null; });
        return state.request;
    }

    function rejectionText(value) {
        return norm(value).toLowerCase().replace(/ё/g, 'е');
    }

    function findRejections(terms, selected, anyTag) {
        if (!terms.length && !selected.length) return [];
        const state = rejectionState;
        // Индекс строим только при первом поиске, номера ЕИС храним строками.
        if (!state.index) {
            state.index = state.data.records.map(row => ({
                row,
                ids: [...new Set(row.tagIds.map(String))],
                text: rejectionText(row.eis + ' ' + row.reason)
            }));
        }
        return state.index.filter(({ ids, text }) => {
            if (selected.length) {
                const matches = id => ids.includes(id);
                if (!(anyTag ? selected.some(matches) : selected.every(matches))) return false;
            }
            return terms.every(term => text.includes(term));
        });
    }

    // Ищем в исходной строке, чтобы сохранить регистр, переносы и написание «ё».
    // Объединяем пересечения и соседние слова запроса до экранирования HTML.
    function highlightRejection(text, terms) {
        const folded = text.toLowerCase().replace(/ё/g, 'е');
        const ranges = [];
        for (const term of terms) {
            let from = folded.indexOf(term);
            while (from >= 0) {
                ranges.push({ from, end: from + term.length, term });
                from = folded.indexOf(term, from + 1);
            }
        }
        ranges.sort((a, b) => a.from - b.from);
        const hits = [];
        for (const range of ranges) {
            const last = hits[hits.length - 1];
            if (last && (range.from < last.end ||
                (range.term !== last.term && /^\s+$/.test(text.slice(last.end, range.from))))) {
                last.end = Math.max(last.end, range.end);
                last.term = range.term;
            } else {
                hits.push(range);
            }
        }
        let html = '';
        let cursor = 0;
        for (const { from, end } of hits) {
            html += escapeHtml(text.slice(cursor, from));
            html += '<mark>' + escapeHtml(text.slice(from, end)) + '</mark>';
            cursor = end;
        }
        return { html: html + escapeHtml(text.slice(cursor)), count: hits.length };
    }

    function rejectionCard({ row, ids }, terms) {
        const reason = highlightRejection(row.reason.trim(), terms);
        const eis = highlightRejection(row.eis, terms);
        const url = 'https://zakupki.gov.ru/epz/order/notice/ok20/view/documents.html?regNumber=' + encodeURIComponent(row.eis);
        const badges = ids.map(id => {
            const name = rejectionState.data.tags[id];
            if (typeof name !== 'string') return '';
            const danger = rejectionText(name) === 'недостоверка' ? ' opz-rj-danger' : '';
            return `<span class="opz-rj-tag${danger}">${escapeHtml(name)}</span>`;
        }).join('');
        const people = Array.isArray(row.participants) ? row.participants.map(norm).filter(Boolean).join(', ') : '';
        const comment = String(row.comment ?? '').trim();
        return `<article class="opz-rj-card">
            <div class="opz-rj-head">
                <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${eis.html}</a>
                <div class="opz-rj-tags">${badges}</div>
            </div>
            <div class="opz-rj-reason${reason.count ? ' opz-rj-full' : ''}">${reason.html}</div>
            <button type="button" class="opz-rj-expand" aria-expanded="false" hidden>Развернуть</button>
            ${people ? `<div class="opz-rj-meta"><b>Участники</b> ${escapeHtml(people)}</div>` : ''}
            ${comment ? `<div class="opz-rj-meta"><b>Комментарий</b> ${escapeHtml(comment)}</div>` : ''}
        </article>`;
    }

    function openRejections() {
        const win = showWindow('opz-rj-window', 'Основания отклонений', `
            <div class="opz-rj-filters">
                <strong class="opz-rj-tags-left">Фильтр по тегам</strong>
                <div class="opz-rj-mode" role="group" aria-label="Совпадение тегов">
                    <button type="button" data-mode="all" aria-pressed="true">Все теги</button>
                    <button type="button" data-mode="any" aria-pressed="false">Любой тег</button>
                </div>
                <div class="opz-rj-hint" aria-live="polite"></div>
                <div class="opz-rj-options"></div>
            </div>
            <div class="opz-rj-main">
                <div class="opz-rj-head">
                    <input type="search" aria-label="Поиск отклонений" placeholder="🔎 Номер ЕИС или ключевые слова" autocomplete="off">
                    <button type="button" class="opz-rj-reset">Очистить</button>
                </div>
                <div class="opz-rj-status" role="status"></div>
                <div class="opz-rj-count" aria-live="polite"></div>
                <div class="opz-rj-list"></div>
            </div>`, { noCopy: true });
        const input = win.querySelector('input[type=search]');
        const options = win.querySelector('.opz-rj-options');
        const switcher = win.querySelector('.opz-rj-mode');
        let anyTag = false;
        let terms = [];

        function setMode(value) {
            anyTag = value === 'any';
            switcher.querySelectorAll('button').forEach(button => {
                button.setAttribute('aria-pressed', String(button.dataset.mode === value));
            });
            win.querySelector('.opz-rj-hint').textContent = anyTag
                ? 'ищем отклонения имеющие один из выбранных тегов'
                : 'ищем отклонения имеющие выбранные теги вместе';
        }
        setMode('all');
        const status = win.querySelector('.opz-rj-status');
        const count = win.querySelector('.opz-rj-count');
        const list = win.querySelector('.opz-rj-list');
        let matches = [];
        let shown = 0;
        let timer;

        function appendPage() {
            const page = matches.slice(shown, shown + REJECTIONS_PAGE_SIZE);
            list.insertAdjacentHTML('beforeend', page.map(item => rejectionCard(item, terms)).join(''));
            shown += page.length;
            if (shown < matches.length) {
                list.insertAdjacentHTML('beforeend', '<button type="button" class="opz-rj-more">Показать ещё</button>');
            }
            count.textContent = matches.length ? `Показано ${shown} из ${matches.length}` : 'Ничего не найдено';
            updateExpandButtons();
        }

        function updateExpandButtons() {
            if (!win.classList.contains('open')) return;
            const reasons = Array.from(list.querySelectorAll('.opz-rj-reason:not(.opz-rj-full)'));
            const clipped = reasons.map(el => el.scrollHeight > el.clientHeight + 1);
            reasons.forEach((el, i) => { el.nextElementSibling.hidden = !clipped[i]; });
        }

        function search() {
            clearTimeout(timer);
            if (!list.isConnected || !rejectionState.data) return;
            const selected = Array.from(options.querySelectorAll(':checked'), el => el.value);
            list.replaceChildren();
            list.scrollTop = 0;
            shown = 0;
            if (!input.value.trim() && !selected.length) {
                count.textContent = 'Введите запрос или выберите теги';
                return;
            }
            terms = [...new Set(rejectionText(input.value).split(' ').filter(Boolean))];
            matches = findRejections(terms, selected, anyTag);
            appendPage();
        }

        async function load(retryRequested = false) {
            status.textContent = 'Загрузка оснований…';
            if (!rejectionState.error || retryRequested) await ensureRejections();
            if (!options.isConnected) return;
            const { data, error } = rejectionState;
            status.textContent = '';
            if (error) {
                status.textContent = data ? 'Не удалось обновить. Данные за ' + data.day + '. ' : 'Не удалось загрузить основания. ';
                const retry = document.createElement('button');
                retry.type = 'button';
                retry.textContent = 'Повторить';
                retry.onclick = () => load(true);
                status.append(retry);
            }
            if (!data) return;
            const checked = new Set(Array.from(options.querySelectorAll(':checked'), el => el.value));
            options.innerHTML = Object.entries(data.tags).map(([id, name]) =>
                `<label><input type="checkbox" value="${escapeHtml(id)}" ${checked.has(id) ? 'checked' : ''}>${escapeHtml(name)}</label>`
            ).join('');
            search();
        }

        input.oninput = () => {
            clearTimeout(timer);
            timer = setTimeout(search, 180);
        };
        options.onchange = search;
        switcher.onclick = event => {
            const button = event.target.closest('[data-mode]');
            if (!button) return;
            setMode(button.dataset.mode);
            search();
        };
        win.querySelector('.opz-rj-reset').onclick = () => {
            input.value = '';
            setMode('all');
            options.querySelectorAll(':checked').forEach(el => { el.checked = false; });
            search();
            input.focus();
        };
        list.onclick = event => {
            const btn = event.target;
            if (btn.matches('.opz-rj-more')) {
                btn.remove();
                appendPage();
            } else if (btn.matches('.opz-rj-expand')) {
                const expanded = btn.previousElementSibling.classList.toggle('opz-rj-full');
                btn.textContent = expanded ? 'Свернуть' : 'Развернуть';
                btn.setAttribute('aria-expanded', String(expanded));
            }
        };
        // При изменении ширины окна меняется число видимых строк основания.
        if (typeof ResizeObserver === 'function') {
            win.__opzRejectionObserver?.disconnect();
            win.__opzRejectionObserver = new ResizeObserver(updateExpandButtons);
            win.__opzRejectionObserver.observe(list);
        }
        input.focus();
        load();
    }

    // 1) «Отклонения» — под dropdown решения комиссии, открывает поиск оснований.
    // 2) «Реестры»   — под «СМП», открывает то же окно, что и кнопка 📋 в панели.


    let protocolBtnTimer = null;
    let protocolBtnObserver = null;

    function protocolTopChild(cell, el) {
        let node = el;
        while (node && node.parentElement && node.parentElement !== cell) node = node.parentElement;
        return (node && node.parentElement === cell) ? node : null;
    }

    function toggleRegistriesFromProtocol() {
        if (typeof isWindowOpen === 'function' && isWindowOpen('opz-registries-window')) {
            if (typeof closeWindowById === 'function') closeWindowById('opz-registries-window');
        } else {
            onRegistriesClick();
        }
        if (typeof syncPanelWindowButtons === 'function') syncPanelWindowButtons();
    }

    function buildProtocolRejectionsButton() {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'opz-proto-btn opz-proto-btn--reject';
        button.title = 'Основания отклонений';
        button.innerHTML = '<span>Отклонения</span>';
        button.addEventListener('click', event => {
            event.stopPropagation();
            openRejections();
        });
        return button;
    }

    function buildProtocolRegistriesButton() {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'opz-proto-btn opz-proto-btn--reg';
        b.setAttribute('aria-pressed', 'false');
        b.title = 'Реестры';
        b.innerHTML = '<span>Реестры</span>';
        b.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleRegistriesFromProtocol();
            syncProtocolRegistriesButtons();
        });
        return b;
    }

    // Блок выбора комиссии / членов комиссии — не заявка: кнопок там быть не должно.
    // У селекта комиссии тот же id="CommissionSelection", поэтому опознаём только по признакам заявки.
    const PROTOCOL_COMMISSION_SCOPE = 'commission-selection, [commission-selection], .commission__selection, table.comission-members, .comission__container';
    const PROTOCOL_DECISION_CELL_SEL = 'td[ng-include*="commisionDecisionCell"], td[ng-include*="commissionDecisionCell"]';
    const PROTOCOL_DECISION_WIDGET_SEL = [
        'select[name="CommissionMainDecision"]',
        '.commission-decision-select',
        '[k-ng-model*="CommissionDecision"]'
    ].join(',');
    const PROTOCOL_COMMISSION_MARKERS = 'select[name="DealState"], select[k-ng-model="commissionId"], select[k-options="commissionsConfig"], #findCommission, [find-comission-window-content]';

    function isProtocolCommissionCell(cell) {
        if (!cell || cell.nodeType !== 1) return true;
        if (cell.closest(PROTOCOL_COMMISSION_SCOPE)) return true;
        if (cell.querySelector(PROTOCOL_COMMISSION_MARKERS)) return true;
        return false;
    }

    function hasProtocolApplicationDecision(cell) {
        return !!cell && !!cell.querySelector(PROTOCOL_DECISION_WIDGET_SEL);
    }

    function isProtocolApplicationDecisionCell(cell) {
        if (!cell || cell.nodeType !== 1) return false;
        if (isProtocolCommissionCell(cell)) return false;
        return cell.matches(PROTOCOL_DECISION_CELL_SEL) || hasProtocolApplicationDecision(cell);
    }

    function findProtocolDecisionCells() {
        const set = new Set();
        document.querySelectorAll(PROTOCOL_DECISION_CELL_SEL).forEach((td) => set.add(td));
        document.querySelectorAll(PROTOCOL_DECISION_WIDGET_SEL).forEach((el) => {
            const td = el.closest('td');
            if (td) set.add(td);
        });
        return Array.from(set).filter(isProtocolApplicationDecisionCell);
    }

    function findProtocolSupplierCells() {
        const set = new Set();
        document.querySelectorAll('td[ng-if*="isCheckingSupplierVisible"]').forEach((td) => set.add(td));
        document.querySelectorAll('span[ng-click*="showSupplierSmpInfo"]').forEach((el) => {
            const td = el.closest('td');
            if (td) set.add(td);
        });
        return Array.from(set).filter((td) => !isProtocolCommissionCell(td));
    }

    // Убираем кнопку, если она оказалась вне блока заявки (например, у dropdown комиссии).
    function cleanupProtocolRejectionsButtons() {
        document.querySelectorAll('.opz-proto-btn--reject').forEach((btn) => {
            if (isProtocolApplicationDecisionCell(btn.closest('td'))) return;
            const wrap = btn.closest('.opz-proto-btn-row') || btn;
            if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        });
    }

    function attachProtocolRejectionsButton(cell) {
        if (!isProtocolApplicationDecisionCell(cell)) return;
        if (cell.querySelector('.opz-proto-btn--reject')) return;
        const wrap = document.createElement('div');
        wrap.className = 'opz-proto-btn-row';
        wrap.appendChild(buildProtocolRejectionsButton());
        const dd = cell.querySelector(PROTOCOL_DECISION_WIDGET_SEL) || cell.querySelector('.k-dropdown');
        const anchor = dd ? protocolTopChild(cell, dd) : null;
        if (anchor) anchor.insertAdjacentElement('afterend', wrap);
        else cell.appendChild(wrap);
    }

    function attachProtocolRegistriesButton(cell) {
        if (!cell || isProtocolCommissionCell(cell)) return;
        if (cell.querySelector('.opz-proto-btn--reg')) return;
        const btn = buildProtocolRegistriesButton();
        const smp = cell.querySelector('span[ng-click*="showSupplierSmpInfo"]') ||
              Array.from(cell.querySelectorAll('span')).find((s) => norm(s.textContent).toUpperCase() === 'СМП');
        if (smp) {
            let anchor = smp;
            const nxt = smp.nextSibling;
            if (nxt && nxt.nodeType === 1 && nxt.tagName === 'BR') anchor = nxt;
            const wrap = document.createElement('span');
            wrap.className = 'opz-proto-btn-inline';
            wrap.appendChild(btn);
            wrap.appendChild(document.createElement('br'));
            anchor.insertAdjacentElement('afterend', wrap);
        } else {
            const wrap = document.createElement('div');
            wrap.className = 'opz-proto-btn-row';
            wrap.appendChild(btn);
            cell.appendChild(wrap);
        }
    }

    function syncProtocolRegistriesButtons() {
        const open = (typeof isWindowOpen === 'function') && isWindowOpen('opz-registries-window');
        document.querySelectorAll('.opz-proto-btn--reg').forEach((b) => {
            b.classList.toggle('opz-proto-btn--active', open);
            b.setAttribute('aria-pressed', open ? 'true' : 'false');
            b.title = open ? 'Реестры - закрыть окно' : 'Реестры - открыть окно';
        });
    }

    function scanProtocolApplicationButtons() {
        if (!isApp504Page()) return;
        cleanupProtocolRejectionsButtons();
        findProtocolDecisionCells().forEach(attachProtocolRejectionsButton);
        findProtocolSupplierCells().forEach(attachProtocolRegistriesButton);
        syncProtocolRegistriesButtons();
    }

    function setupProtocolButtonsObserver() {
        if (protocolBtnObserver) return;
        const root = document.body || document.documentElement;
        if (!root) return;
        protocolBtnObserver = new MutationObserver(() => {
            if (protocolBtnTimer) return;
            protocolBtnTimer = setTimeout(() => {
                protocolBtnTimer = null;
                scanApp504Enhancements();
            }, 250);
        });
        // только childList: смена классов/атрибутов кнопками не перезапускает наблюдатель
        protocolBtnObserver.observe(root, { childList: true, subtree: true });
    }

    // ============ ИСТОРИЯ (PARTICIPANT-INVOLVEMENT) ============
    // Порядок: дата (сегодня - 2 года) -> "Применить" -> 100 строк -> подсветка номеров.
    // Строки на сайте сбрасываются на 10 при каждом переключении вкладки,
    // поэтому для строк всегда проверяем фактическое значение в DOM и при необходимости ставим заново.

    const PARTICIPANT_DEBUG = false; // true -> подробный лог в консоль
    const PARTICIPANT_YEARS_BACK = 2;
    const PARTICIPANT_ROWS = '100';
    const PARTICIPANT_NOTICE_RE = /^01482000054\d{8}$/;
    const PARTICIPANT_MAX_DATE_FAILS = 3;
    const PARTICIPANT_MONTHS_RU = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
                                   'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'
                                  ];
    const PARTICIPANT_MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june',
                                   'july', 'august', 'september', 'october', 'november', 'december'
                                  ];

    const participantState = {
        initDone: false,
        busy: false,
        pending: false,
        dateDone: false,
        dateFails: 0,
        rowsDropdownEl: null, // дропдаун строк последней обработанной вкладки
        hlTimer: null,
        watchTimer: null,
        observer: null,
        observerRoot: null,
        pollTimer: null
    };

    const pLog = (...a) => {
        if (PARTICIPANT_DEBUG) console.log('[История]', ...a);
    };

    // ---- низкоуровневые помощники (события создаём в контексте страницы) ----
    function pEvent(type, opts) {
        const C = (pageWin && pageWin.Event) || Event;
        return new C(type, opts || { bubbles: true });
    }

    function pKey(el, type, key, keyCode) {
        if (!el) return;
        const C = (pageWin && pageWin.KeyboardEvent) || KeyboardEvent;
        let ev;
        try {
            ev = new C(type, { key: key, bubbles: true, cancelable: true });
        } catch (e) {
            ev = new KeyboardEvent(type, { key: key, bubbles: true, cancelable: true });
        }
        try {
            Object.defineProperty(ev, 'keyCode', { get: () => keyCode });
            Object.defineProperty(ev, 'which', { get: () => keyCode });
        } catch (e) {}
        el.dispatchEvent(ev);
    }

    function pSetInputValue(input, value) {
        try {
            Object.getOwnPropertyDescriptor(pageWin.HTMLInputElement.prototype, 'value').set.call(input, value);
        } catch (e) {
            input.value = value;
        }
    }

    function pSetSelectValue(select, value) {
        try {
            Object.getOwnPropertyDescriptor(pageWin.HTMLSelectElement.prototype, 'value').set.call(select, value);
        } catch (e) {
            select.value = value;
        }
        select.dispatchEvent(pEvent('input', { bubbles: true }));
        select.dispatchEvent(pEvent('change', { bubbles: true }));
    }

    function pVisible(el) {
        return !!el && el.getClientRects().length > 0 && el.offsetHeight > 0;
    }

    function participantWaitFor(check, timeoutMs = 8000, intervalMs = 150) {
        return new Promise((resolve) => {
            const started = Date.now();
            const tick = () => {
                let ok = false;
                try { ok = !!check(); } catch (e) { ok = false; }
                if (ok) return resolve(true);
                if (Date.now() - started >= timeoutMs) return resolve(false);
                setTimeout(tick, intervalMs);
            };
            tick();
        });
    }

    // ---- даты ----


    function parseSiteDate(str) {
        const s = norm(str);
        if (!s) return null;
        let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/); // dd.mm.yy(yy)
        if (m) return makeLocalDate(+m[3], +m[2], +m[1]);
        m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); // mm/dd/yy(yy) — дефолт PrimeNG
        if (m) return makeLocalDate(+m[3], +m[1], +m[2]);
        m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (m) return makeLocalDate(+m[1], +m[2], +m[3]);
        return null;
    }

    function participantTargetDate() {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setFullYear(d.getFullYear() - PARTICIPANT_YEARS_BACK);
        return d;
    }

    function getPeriodFromInput() {
        return document.querySelector('#periodFrom input') ||
            document.querySelector('p-calendar#periodFrom input') || null;
    }

    function readPeriodFromDate() {
        const input = getPeriodFromInput();
        return input ? parseSiteDate(input.value) : null;
    }

    // период уже покрывает >= 2 лет?
    function isParticipantDateOk() {
        const cur = readPeriodFromDate();
        return !!cur && cur.getTime() <= participantTargetDate().getTime();
    }

    function isParticipantDateExact(target) {
        const cur = readPeriodFromDate();
        return !!cur && formatDateKey(cur) === formatDateKey(target);
    }

    function participantDateFormats(sample) {
        const dmy4 = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
        const dmy2 = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${String(d.getFullYear()).slice(-2)}`;
        const mdy4 = (d) => `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
        const mdy2 = (d) => `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${String(d.getFullYear()).slice(-2)}`;
        const s = norm(sample);
        if (/^\d{1,2}\.\d{1,2}\.\d{2}$/.test(s)) return [dmy2, dmy4, mdy4, mdy2];
        if (/^\d{1,2}\/\d{1,2}\//.test(s)) return [mdy4, mdy2, dmy4, dmy2];
        return [dmy4, dmy2, mdy4, mdy2];
    }

    // "печать" даты: без keydown PrimeNG игнорирует input (флаг isKeydown)
    async function typeParticipantDate(input, value) {
        try { input.focus(); } catch (e) {}
        pKey(input, 'keydown', 'Backspace', 8);
        pSetInputValue(input, value);
        input.dispatchEvent(pEvent('input', { bubbles: true }));
        pKey(input, 'keyup', 'Backspace', 8);
        await sleep(120);
        input.dispatchEvent(pEvent('change', { bubbles: true }));
        pKey(input, 'keydown', 'Enter', 13);
        pKey(input, 'keyup', 'Enter', 13);
        await sleep(120);
        try { input.blur(); } catch (e) {}
        input.dispatchEvent(pEvent('blur', { bubbles: true }));
        await sleep(250);
    }

    // ---- панель календаря (fallback) ----
    function getVisibleDatePanel() {
        const panels = document.querySelectorAll('.p-datepicker');
        for (const p of panels) {
            if (p.classList.contains('p-datepicker-inline')) continue;
            if (pVisible(p)) return p;
        }
        return null;
    }

    function participantTriggerBtn(input) {
        const host = input.closest('p-calendar') || input.parentElement;
        return host ? host.querySelector('button.p-datepicker-trigger, button.p-button, button[type="button"]') : null;
    }

    async function openParticipantDatePanel(input) {
        let panel = getVisibleDatePanel();
        if (panel) return panel;
        const btn = participantTriggerBtn(input);
        if (btn) btn.click();
        else input.click();
        await participantWaitFor(() => getVisibleDatePanel(), 3000, 100);
        return getVisibleDatePanel();
    }

    function closeParticipantDatePanel(input) {
        pKey(input, 'keydown', 'Escape', 27);
        if (getVisibleDatePanel()) {
            const btn = participantTriggerBtn(input);
            if (btn) btn.click();
        }
    }

    function participantMonthIndex(text) {
        const tokens = String(text).toLowerCase().split(/[^a-zа-яё]+/).filter(Boolean);
        for (const tok of tokens) {
            let i = PARTICIPANT_MONTHS_RU.indexOf(tok);
            if (i >= 0) return i;
            i = PARTICIPANT_MONTHS_EN.indexOf(tok);
            if (i >= 0) return i;
            if (tok.length >= 3) {
                i = PARTICIPANT_MONTHS_RU.findIndex((m) => m.startsWith(tok));
                if (i >= 0) return i;
                i = PARTICIPANT_MONTHS_EN.findIndex((m) => m.startsWith(tok));
                if (i >= 0) return i;
            }
        }
        return -1;
    }

    function readParticipantPanelMonthIdx(panel) {
        const title = panel.querySelector('.p-datepicker-title');
        if (!title) return null;
        const mSel = title.querySelector('select.p-datepicker-month');
        const ySel = title.querySelector('select.p-datepicker-year');
        if (mSel && ySel) {
            const m = parseInt(mSel.value, 10),
                  y = parseInt(ySel.value, 10);
            if (isFinite(m) && isFinite(y)) return y * 12 + m;
        }
        const text = norm(title.textContent).toLowerCase();
        const ym = text.match(/(19|20)\d{2}/);
        if (!ym) return null;
        const year = parseInt(ym[0], 10);
        let month = participantMonthIndex(text);
        if (month < 0) {
            const nm = text.match(/(\d{1,2})\s*[\/.\-]\s*(?:19|20)\d{2}/);
            if (nm) month = parseInt(nm[1], 10) - 1;
        }
        if (month < 0 || month > 11) return null;
        return year * 12 + month;
    }

    function participantPanelNavBtn(panel, dir) {
        const sel = dir === 'prev' ?
              '.p-datepicker-prev, [data-pc-section="previousbutton"], button[aria-label="Previous Month"]' :
        '.p-datepicker-next, [data-pc-section="nextbutton"], button[aria-label="Next Month"]';
        return panel.querySelector(sel);
    }

    async function participantPanelNavigatorJump(panel, target) {
        const title = panel.querySelector('.p-datepicker-title');
        if (!title) return false;
        let did = false;
        const ySel = title.querySelector('select.p-datepicker-year');
        if (ySel) {
            const val = String(target.getFullYear());
            const opt = Array.from(ySel.options).find((o) => o.value === val || norm(o.textContent) === val);
            if (opt && ySel.value !== opt.value) {
                pSetSelectValue(ySel, opt.value);
                did = true;
                await sleep(100);
            }
        }
        const mSel = title.querySelector('select.p-datepicker-month');
        if (mSel) {
            const opt = Array.from(mSel.options).find((o) => parseInt(o.value, 10) === target.getMonth());
            if (opt && mSel.value !== opt.value) {
                pSetSelectValue(mSel, opt.value);
                did = true;
                await sleep(100);
            }
        }
        return did;
    }

    async function navigateParticipantPanel(panel, target) {
        const targetIdx = target.getFullYear() * 12 + target.getMonth();
        for (let step = 0; step < 48; step++) {
            const curIdx = readParticipantPanelMonthIdx(panel);
            if (curIdx === null) return false;
            if (curIdx === targetIdx) return true;
            if (await participantPanelNavigatorJump(panel, target)) {
                panel = getVisibleDatePanel() || panel;
                continue;
            }
            const btn = participantPanelNavBtn(panel, curIdx > targetIdx ? 'prev' : 'next');
            if (!btn || btn.disabled || btn.classList.contains('p-disabled')) return false;
            btn.click();
            await sleep(70);
            panel = getVisibleDatePanel() || panel;
        }
        return false;
    }

    function clickParticipantPanelDay(panel, day) {
        const cells = panel.querySelectorAll('td');
        for (const td of cells) {
            if (td.classList.contains('p-datepicker-other-month') || td.classList.contains('p-disabled')) continue;
            if (td.getAttribute('aria-disabled') === 'true') continue;
            const span = td.querySelector('span');
            const el = span || td;
            if (el.classList && el.classList.contains('p-disabled')) continue;
            if (norm(el.textContent) === String(day)) {
                el.click();
                return true;
            }
        }
        return false;
    }

    async function pickParticipantDateViaPanel(input, target) {
        const panel = await openParticipantDatePanel(input);
        if (!panel) return false;
        const navigated = await navigateParticipantPanel(panel, target);
        let clicked = false;
        if (navigated) {
            clicked = clickParticipantPanelDay(getVisibleDatePanel() || panel, target.getDate());
        }
        await sleep(300);
        if (getVisibleDatePanel()) closeParticipantDatePanel(input);
        return clicked && (isParticipantDateExact(target) || isParticipantDateOk());
    }

    // ---- главный шаг по дате ----
    async function ensureParticipantDate() {
        const input = getPeriodFromInput();
        if (!input) return false;
        if (isParticipantDateOk()) return true; // уже >= 2 лет — не трогаем
        if (participantState.dateFails >= PARTICIPANT_MAX_DATE_FAILS) return false;

        const target = participantTargetDate();
        const original = input.value;

        for (const fmt of participantDateFormats(original)) {
            const str = fmt(target);
            pLog('Ввод даты:', str);
            await typeParticipantDate(input, str);
            if (isParticipantDateExact(target) || isParticipantDateOk()) {
                pLog('Дата принята:', input.value);
                return true;
            }
        }

        pLog('Ввод не принят, выбираю через календарь');
        if (await pickParticipantDateViaPanel(input, target)) {
            pLog('Дата выбрана в календаре:', input.value);
            return true;
        }

        if (!norm(input.value) && norm(original)) {
            await typeParticipantDate(input, original); // не оставляем поле пустым
        }
        participantState.dateFails++;
        console.warn('[История] Не удалось выставить дату', formatDate(target));
        return false;
    }

    // ---- таблица / "Применить" ----
    function participantTableReady() {
        const busy = document.querySelector('.p-datatable-loading-overlay, .p-progress-spinner, .p-blockui');
        if (pVisible(busy)) return false;
        return !!document.querySelector('.p-datatable-tbody');
    }

    async function applyParticipantFilter() {
        const btn = document.getElementById('searchButton');
        if (!btn) return false;
        pLog('Нажимаю "Применить"');
        btn.click();
        await sleep(600);
        await participantWaitFor(participantTableReady, 10000, 200);
        await sleep(400);
        return true;
    }

    // ---- количество строк ----
    function activeParticipantTab() {
        const el = document.querySelector('.top-actions .top-action--active');
        return el ? (el.id || norm(el.textContent)) : 'default';
    }

    function getRowsDropdown() {
        const list = Array.from(document.querySelectorAll('.p-paginator .p-dropdown'));
        return list.find(pVisible) || null;
    }

    function rowsValue(dd) {
        const label = dd ? dd.querySelector('.p-dropdown-label') : null;
        return label ? norm(label.textContent) : '';
    }

    function rowsDisabled(dd) {
        if (!dd) return true;
        if (dd.classList.contains('p-disabled')) return true;
        const label = dd.querySelector('.p-dropdown-label');
        return !!(label && label.getAttribute('aria-disabled') === 'true');
    }

    function findRowsPanel(dd) {
        const ctrl = dd ? dd.querySelector('[aria-controls]') : null;
        if (ctrl) {
            const id = ctrl.getAttribute('aria-controls');
            const listEl = id ? document.getElementById(id) : null;
            const panel = listEl ? listEl.closest('.p-dropdown-panel') : null;
            if (pVisible(panel)) return panel;
        }
        const panels = Array.from(document.querySelectorAll('.p-dropdown-panel')).filter(pVisible);
        return panels.length ? panels[panels.length - 1] : null;
    }

    // ВАЖНО: страница сама сбрасывает строки на 10 при переключении вкладок,
    // поэтому никаких "флагов памяти" — только проверка фактического значения в DOM.
    async function ensureParticipantRows() {
        for (let attempt = 0; attempt < 3; attempt++) {
            const dd = getRowsDropdown();
            if (!dd) {
                await sleep(300);
                continue;
            }
            participantState.rowsDropdownEl = dd;
            if (rowsDisabled(dd)) {
                pLog('Дропдаун строк задизейблен (нет данных), пропускаю');
                return false; // данные появятся -> MutationObserver/поллинг повторят
            }
            if (rowsValue(dd) === PARTICIPANT_ROWS) {
                pLog('Строки уже 100, вкладка:', activeParticipantTab());
                return true;
            }
            const trigger = dd.querySelector('.p-dropdown-trigger') || dd.querySelector('.p-dropdown-label') || dd;
            trigger.click();
            await participantWaitFor(() => findRowsPanel(dd), 2500, 100);
            const panel = findRowsPanel(dd);
            if (!panel) {
                await sleep(250);
                continue;
            }
            let item = null;
            for (const li of panel.querySelectorAll('li[role="option"], .p-dropdown-item, li')) {
                if (norm(li.textContent) === PARTICIPANT_ROWS) {
                    item = li;
                    break;
                }
            }
            if (!item) {
                pKey(dd, 'keydown', 'Escape', 27);
                await sleep(250);
                continue;
            }
            item.click();
            const ok = await participantWaitFor(() => {
                const d = getRowsDropdown();
                return !!d && rowsValue(d) === PARTICIPANT_ROWS;
            }, 4000, 150);
            if (ok) {
                await participantWaitFor(participantTableReady, 8000, 200);
                await sleep(300);
                pLog('Строки переключены на 100, вкладка:', activeParticipantTab());
                return true;
            }
            await sleep(300);
        }
        const d = getRowsDropdown();
        return !!d && rowsValue(d) === PARTICIPANT_ROWS;
    }

    // ---- подсветка номеров извещений ----
    function highlightParticipantNotifications() {
        let count = 0;
        document.querySelectorAll('a').forEach((link) => {
            if (link.querySelector('.opz-hl-prefix')) return;
            const text = (link.textContent || '').trim().replace(/\s/g, '');
            if (!PARTICIPANT_NOTICE_RE.test(text)) return;
            const prefix = text.slice(0, 11);
            const year = text.slice(11, 13);
            const middle = text.slice(13, -4);
            const last4 = text.slice(-4);
            link.innerHTML =
                `<span class="opz-hl-prefix">${escapeHtml(prefix)}</span>` +
                `<span class="opz-hl-year">${escapeHtml(year)}</span>` +
                escapeHtml(middle) +
                `<span class="opz-hl-seq">${escapeHtml(last4)}</span>`;
            count++;
        });
        if (count) pLog('Подсвечено номеров:', count);
        return count;
    }

    function scheduleParticipantHighlight(delay) {
        clearTimeout(participantState.hlTimer);
        participantState.hlTimer = setTimeout(() => {
            if (!isParticipantPage()) return;
            highlightParticipantNotifications();
        }, delay);
    }

    // ---- оркестратор ----
    function participantNeedsSetup() {
        const dateOk = participantState.dateDone ||
              participantState.dateFails >= PARTICIPANT_MAX_DATE_FAILS ||
              isParticipantDateOk();
        const dd = getRowsDropdown();
        const rowsOk = !dd || rowsDisabled(dd) || rowsValue(dd) === PARTICIPANT_ROWS;
        return !(dateOk && rowsOk);
    }

    function scheduleParticipantWatch(delay) {
        clearTimeout(participantState.watchTimer);
        participantState.watchTimer = setTimeout(() => {
            if (!isParticipantPage() || participantState.busy) return;
            if (participantNeedsSetup()) runParticipantSetup('watch');
        }, delay);
    }

    async function runParticipantSetup(reason) {
        if (!isParticipantPage()) return;
        if (participantState.busy) {
            participantState.pending = true;
            return;
        }
        participantState.busy = true;
        pLog('Настройка страницы:', reason);
        try {
            // 1. ДАТА
            if (!participantState.dateDone) {
                if (isParticipantDateOk()) {
                    participantState.dateDone = true;
                    pLog('Дата уже покрывает 2 года — не меняю');
                } else if (await ensureParticipantDate()) {
                    participantState.dateDone = true;
                    await applyParticipantFilter();
                }
            }
            // 2. СТРОКИ = 100
            await ensureParticipantRows();
            // 3. ПОДСВЕТКА (только после даты и строк)
            await sleep(150);
            highlightParticipantNotifications();
            scheduleParticipantHighlight(700);
        } catch (e) {
            console.warn('[История] Ошибка настройки страницы:', e);
        } finally {
            participantState.busy = false;
            if (participantState.pending) {
                participantState.pending = false;
                setTimeout(() => runParticipantSetup('pending'), 400);
            }
        }
    }

    function setupParticipantTabListeners() {
        const box = document.querySelector('.top-actions');
        if (!box || box.__opzParticipantBound) return;
        box.__opzParticipantBound = true;
        box.addEventListener('click', (e) => {
            const tab = e.target && e.target.closest ? e.target.closest('.top-action') : null;
            if (!tab) return;
            const tabId = tab.id || norm(tab.textContent);
            // клик по уже активной вкладке — переключения нет
            if (tab.classList.contains('top-action--active')) {
                setTimeout(() => runParticipantSetup('tab:' + tabId), 300);
                return;
            }
            const prevDd = participantState.rowsDropdownEl;
            pLog('Переключение вкладки:', tabId);
            (async () => {
                // ждём, пока Angular уничтожит старый компонент (его дропдаун исчезнет из DOM),
                // чтобы не принять "100" из умирающей старой таблицы
                const started = Date.now();
                while (prevDd && document.contains(prevDd) && Date.now() - started < 5000) {
                    await sleep(150);
                }
                await sleep(350);
                await runParticipantSetup('tab:' + tabId);
                scheduleParticipantWatch(1500);
            })();
        });
    }

    function setupParticipantObserver() {
        const root = document.querySelector('app-participant-involvement') ||
              document.querySelector('.wrapper__content');
        if (!root) return;
        if (participantState.observer && participantState.observerRoot === root && document.contains(root)) return;
        if (participantState.observer) {
            try { participantState.observer.disconnect(); } catch (e) {}
        }
        participantState.observerRoot = root;
        participantState.observer = new MutationObserver(() => {
            scheduleParticipantHighlight(400);
            scheduleParticipantWatch(900);
        });
        participantState.observer.observe(root, { childList: true, subtree: true });
    }

    async function initParticipantInvolvement() {
        if (participantState.initDone) return;
        participantState.initDone = true;
        await participantWaitFor(() => getPeriodFromInput(), 20000, 250);
        await sleep(400);
        setupParticipantTabListeners();
        setupParticipantObserver();
        await runParticipantSetup('init');
        if (!participantState.pollTimer) {
            participantState.pollTimer = setInterval(() => {
                if (!isParticipantPage()) return;
                setupParticipantTabListeners();
                setupParticipantObserver();
                scheduleParticipantWatch(0);
            }, 3000);
        }
    }

    // ============ ЖАЛОБЫ И ВНЕПЛАНЫ ============
    const CN_STORAGE = 'opz_complaints_v1';
    const CN_DRAFT_STORAGE = 'opz_complaints_draft_v1';
    const CN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
    const CN_NOTICE_PREFIX = '01482000054';
    const CN_OWNERS = ['ФАС России', 'УФАС МО', 'ГКУ МО'];
    const CN_RESULT_LABEL = {
        full: 'Признана обоснованной',
        partial: 'Признана частично обоснованной',
        none: 'Признана необоснованной',
        viol: 'Нарушения выявлены',
        clean: 'Нарушения не выявлены'
    };
    const CN_HINTS = {
        notice: 'Шаг 1 из 3 — Введите НОМЕР ИЗВЕЩЕНИЯ полностью или 3–4 последние цифры для текущего года.',
        conf: 'Шаг 2 из 3 — Введите ССЫЛКУ на конференцию TrueConf. Данные подтянутся сами. Если сайт недоступен — откроется ручной ввод.',
        args: 'Шаг 3 из 3 — Введите ДОВОДЫ жалобы или внеплановой проверки.',
        kind: 'Готово — Выберите тип уведомления — оно сохранится и переедет в список справа.'
    };

    let cnDraft = null;
    let cnBusy = false;
    let cnEditing = null;
    let cnPrescDraft = '';
    let cnUndo = null;
    let cnUndoTimer = null;
    let cnTableLock = false;
    let cnEditingInfo = null;
    let cnInfoDraft = null;
    let cnInfoErr = '';
    let cnInfoErrField = '';


    // ---- хранилище ----
    function cnLoad() {
        try {
            const arr = readJson(CN_STORAGE, null, { allowObject: true });
            if (!Array.isArray(arr)) return [];
            const cutoff = Date.now() - CN_TTL_MS;
            return arr.filter((x) => x && x.id && x.notice && (x.createdAt || 0) > cutoff);
        } catch (e) {
            return [];
        }
    }

    function cnSave(list) {
        writeJson(CN_STORAGE, list);
    }

    function cnNewDraft() {
        return {
            step: 'notice',
            input: '',
            notice: '',
            name: '',
            customer: '',
            price: null,
            confUrl: '',
            confDate: '',
            confOwner: '',
            arguments: '',
            manual: false,
            manualDate: '',
            manualOwner: ''
        };
    }

    function cnLoadDraft() {
        try {
            const d = latestUserCopy(CN_DRAFT_STORAGE)?.value;
            cnDraft = (d && d.step) ? Object.assign(cnNewDraft(), d) : cnNewDraft();
        } catch (e) {
            cnDraft = cnNewDraft();
        }
        cnDraft.input = '';
    }

    function cnSaveDraft() {
        try {
            saveUserCopy(CN_DRAFT_STORAGE, Object.assign({}, cnDraft, {
                input: ''
            }));
        } catch (e) {}
    }

    // ---- блокировка таблицы: единый замок из раздела «ЕДИНАЯ БЛОКИРОВКА ТАБЛИЦЫ» ----
    function cnAcquireTableLock() {
        return acquireTableLock('cn');
    }
    function cnReleaseTableLock() {
        releaseTableLock('cn');
    }

    // ---- номер / цена / владелец / дата ----
    function cnNormalizeNotice(raw) {
        const s = String(raw || '').replace(/\D/g, '');
        if (s.length === 19) return s;
        if (s.length === 3 || s.length === 4) {
            const yy = String(new Date().getFullYear()).slice(-2);
            return CN_NOTICE_PREFIX + yy + '00' + s.padStart(4, '0');
        }
        return '';
    }

    function cnNoticeDisplay(notice) {
        if (!notice) return '—';
        const yy = String(new Date().getFullYear()).slice(-2);
        return notice.slice(11, 13) === yy ? displayShort(notice) : notice;
    }

    function cnNoticeUrl(notice) {
        return 'https://zakupki.gov.ru/epz/order/notice/ok20/view/common-info.html?regNumber=' + encodeURIComponent(notice);
    }

    function cnFormatPrice(value) {
        const n = Number(value);
        if (!isFinite(n)) return '—';
        return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
    }

    // JS \w — только ASCII, кириллицу не берёт: из-за этого «московское областное уфас»
    // не матчилось, а хвост «уФАС России» ловился веткой ФАС. Классы и границы — кириллические.
    const CN_OWNER_WORD = 'a-zа-я0-9_';
    const CN_OWNER_L = '(?<![' + CN_OWNER_WORD + '])';
    const CN_OWNER_R = '(?![' + CN_OWNER_WORD + '])';
    const CN_OWNER_RULES = [
        ['ГКУ МО', [
            'главн[а-я]*\\s+контрольн[а-я]*\\s+управлен[а-я]*',
            CN_OWNER_L + 'гку\\s*мо' + CN_OWNER_R
        ]],
        ['УФАС МО', [
            'московск[а-я]*\\s+областн[а-я]*\\s+уфас',
            'московск[а-я]*\\s+уфас',
            'уфас\\s+(по\\s+)?московск[а-я]*',
            CN_OWNER_L + 'уфас\\s*мо' + CN_OWNER_R
        ]],
        ['ФАС России', [
            CN_OWNER_L + 'ца\\s+фас',
            'центральн[а-я]*\\s+аппарат[а-я]*\\s+фас',
            CN_OWNER_L + 'фас\\s+россии',
            CN_OWNER_L + 'фас' + CN_OWNER_R
        ]]
    ];
    const CN_OWNER_COMPILED = CN_OWNER_RULES.map(([name, pats]) => ({
        name,
        re: new RegExp('(?:' + pats.join('|') + ')', 'i')
    }));

    function cnNormalizeOwner(raw) {
        const s = norm(raw);
        if (!s) return '';
        const low = s.toLowerCase().replace(/ё/g, 'е');
        for (const rule of CN_OWNER_COMPILED) {
            if (rule.re.test(low)) return rule.name;
        }
        return s;
    }

    try {
        pageWin.__opzOwner = {
            normalize: cnNormalizeOwner,
            fromJson: (conf) => cnOwnerFromConferenceJson(conf)
        };
    } catch (e) {}

    function cnNormalizeConfDate(raw) {
        const s = norm(raw);
        const m = s.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\D*(\d{1,2})[:.\-](\d{2})/);
        if (m) return `${pad(+m[1])}.${pad(+m[2])}.${m[3]} в ${pad(+m[4])}-${m[5]}`;
        return s;
    }

    function cnSentence(text) {
        const s = norm(text).replace(/[.]+$/, '');
        return s ? s + '.' : '';
    }

    // ---- загрузка данных конференции ----
    const CN_EN_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june',
                          'july', 'august', 'september', 'october', 'november', 'december'
                         ];

    function cnFetchRaw(url, opts = {}) {
        return new Promise((resolve) => {
            if (typeof GM_xmlhttpRequest !== 'function') {
                fetch(url, {
                    credentials: 'include'
                })
                    .then(async (r) => resolve({
                    ok: r.ok,
                    status: r.status,
                    text: await r.text(),
                    finalUrl: r.url
                }))
                    .catch((e) => resolve({
                    ok: false,
                    status: 0,
                    text: '',
                    error: String((e && e.message) || e)
                }));
                return;
            }
            GM_xmlhttpRequest({
                method: 'GET',
                url: url,
                timeout: opts.timeout || 20000,
                anonymous: false,
                headers: {
                    'Accept': opts.accept || 'application/json, text/plain, */*'
                },
                onload: (r) => resolve({
                    ok: r.status >= 200 && r.status < 400,
                    status: r.status,
                    text: r.responseText || '',
                    finalUrl: r.finalUrl || url
                }),
                onerror: () => resolve({
                    ok: false,
                    status: 0,
                    text: '',
                    error: 'запрос заблокирован (@connect / сеть)'
                }),
                ontimeout: () => resolve({
                    ok: false,
                    status: 0,
                    text: '',
                    error: 'таймаут'
                })
            });
        });
    }

    async function cnFetchText(url) {
        const r = await cnFetchRaw(url, {
            accept: 'text/html,application/xhtml+xml'
        });
        if (!r.ok) throw new Error(r.error || ('HTTP ' + r.status));
        return r.text;
    }

    function cnConferenceIdFromUrl(url) {
        const s = String(url || '').trim();
        let m = s.match(/\/(?:c|webrtc|join)\/([A-Za-z0-9_.-]+)/i);
        if (m) return m[1];
        m = s.match(/[?&](?:id|conference_id|conf_id)=([A-Za-z0-9_.-]+)/i);
        if (m) return m[1];
        m = s.match(/(\d{6,})/);
        return m ? m[1] : '';
    }

    function cnConferenceOrigin(url) {
        try {
            return new URL(url).origin;
        } catch (e) {
            return '';
        }
    }

    function cnParseIsoStart(value) {
        const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
        if (!m) return '';
        return `${m[3]}.${m[2]}.${m[1]} в ${m[4]}-${m[5]}`;
    }

    // Подтверждение по логину владельца — только когда display_name не найден.
    const CN_OWNER_LOGIN_HINTS = [
        [/^to50([_-]|$)/, 'УФАС МО'],
        [/^ca[_-]?fas/, 'ФАС России'],
        [/^gku([_-]|$)/, 'ГКУ МО']
    ];

    function cnOwnerFromConferenceJson(conf) {
        if (!conf) return '';
        const direct = conf.owner_display_name || conf.owner_name || conf.owner_full_name || '';
        if (norm(direct)) return cnNormalizeOwner(direct);
        const ownerRaw = String(conf.owner || '').trim();
        if (!ownerRaw) return '';
        const login = ownerRaw.split('@')[0].toLowerCase();
        const inv = Array.isArray(conf.invitations) ? conf.invitations : [];
        const byId = inv.find((x) => String((x && x.id) || '').toLowerCase() === login);
        if (byId && norm(byId.display_name)) return cnNormalizeOwner(byId.display_name);
        const byName = inv.find((x) => String((x && x.display_name) || '').toLowerCase() === ownerRaw.toLowerCase());
        if (byName && norm(byName.display_name)) return cnNormalizeOwner(byName.display_name);
        // Без догадок: единственную чужую запись из invitations больше не берём.
        if (!ownerRaw.includes('@')) return cnNormalizeOwner(ownerRaw);
        for (const [re, name] of CN_OWNER_LOGIN_HINTS) {
            if (re.test(login)) return name;
        }
        return '';
    }

    function cnParseConferenceApiJson(text) {
        let data;
        try {
            data = JSON.parse(text);
        } catch (e) {
            return null;
        }
        if (!data || typeof data !== 'object') return null;
        const conf = data.conference || (data.data && (data.data.conference || data.data)) || data;
        if (!conf || typeof conf !== 'object') return null;
        const start = (conf.schedule && (conf.schedule.start_time || conf.schedule.start_at)) || conf.start_time || '';
        const date = cnParseIsoStart(start);
        const owner = cnOwnerFromConferenceJson(conf);
        if (!date && !owner) return null;
        return {
            date,
            owner,
            topic: norm(conf.topic || '')
        };
    }

    function cnParseOgDate(html) {
        const m = String(html || '').match(/property=["']og:description["']\s+content=["']([^"']*)["']/i) ||
              String(html || '').match(/content=["']([^"']*)["']\s+property=["']og:description["']/i);
        if (!m) return '';
        const desc = m[1].replace(/&#43;/g, '+').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
        const ru = desc.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\D*(\d{1,2})[:.](\d{2})/);
        if (ru) return `${pad(+ru[1])}.${pad(+ru[2])}.${ru[3]} в ${pad(+ru[4])}-${ru[5]}`;
        const en = desc.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})[^\d]*(\d{1,2}):(\d{2})/);
        if (en) {
            const idx = CN_EN_MONTHS.indexOf(en[1].toLowerCase());
            if (idx >= 0) return `${pad(+en[2])}.${pad(idx + 1)}.${en[3]} в ${pad(+en[4])}-${en[5]}`;
        }
        return '';
    }

    function cnParseConference(html) {
        let date = '',
            owner = '';
        try {
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const t = doc.querySelector('.conference-not-started__owner-container .conference-main__title');
            if (t) date = norm(t.textContent);
            if (!date) {
                const lbl = Array.from(doc.querySelectorAll('span,div,p,td')).find((el) =>
                                                                                   /дата и время начала/i.test(norm(el.textContent)) && norm(el.textContent).length < 40);
                if (lbl) {
                    const box = lbl.closest('.conference-not-started__owner-container') ||
                          (lbl.parentElement && lbl.parentElement.parentElement);
                    const v = box && box.querySelector('.conference-main__title');
                    if (v) date = norm(v.textContent);
                    else if (lbl.parentElement && lbl.parentElement.nextElementSibling) {
                        date = norm(lbl.parentElement.nextElementSibling.textContent);
                    }
                }
            }
            const own = Array.from(doc.querySelectorAll('span,div,p,td')).find((el) =>
                                                                               /^владелец\s*:/i.test(norm(el.textContent)));
            if (own) owner = norm(own.textContent).replace(/^Владелец\s*:\s*/i, '');
        } catch (e) {}
        if (!owner) {
            const m = String(html || '').match(/Владелец\s*:\s*([^<]{2,120})/i);
            if (m) owner = norm(m[1]);
        }
        if (!date) date = cnParseOgDate(html);
        return {
            date: date ? cnNormalizeConfDate(date) : '',
            owner: cnNormalizeOwner(owner)
        };
    }

    // Основной путь: JSON API конференции (страница — SPA, в сыром HTML данных нет).
    async function cnResolveConference(url) {
        const out = {
            date: '',
            owner: '',
            topic: '',
            source: '',
            error: ''
        };
        const id = cnConferenceIdFromUrl(url);
        const origin = cnConferenceOrigin(url);
        if (!id || !origin) {
            out.error = 'не распознан номер конференции в ссылке';
            return out;
        }
        if (typeof GM_xmlhttpRequest !== 'function') {
            out.error = 'нет GM_xmlhttpRequest — добавьте @grant в шапку скрипта';
            return out;
        }
        const tz = encodeURIComponent('Europe/Moscow');
        const enc = encodeURIComponent(id);
        const paths = [
            `/api/v4.1/conferences/${enc}?url_type=fixed&timezone=${tz}`,
            `/api/v4/conferences/${enc}?url_type=fixed&timezone=${tz}`,
            `/api/v3/conferences/${enc}?url_type=fixed`
    ];
        let lastErr = '';
        for (const p of paths) {
            const r = await cnFetchRaw(origin + p);
            if (!r.ok) {
                lastErr = r.error || ('HTTP ' + r.status);
                continue;
            }
            const info = cnParseConferenceApiJson(r.text);
            if (info && (info.date || info.owner)) {
                out.date = info.date;
                out.owner = info.owner;
                out.topic = info.topic;
                out.source = 'API ' + p.split('/')[2];
                return out;
            }
            lastErr = 'ответ без данных конференции';
        }
        const page = await cnFetchRaw(url, {
            accept: 'text/html,application/xhtml+xml'
        });
        if (page.ok) {
            const parsed = cnParseConference(page.text);
            out.date = parsed.date;
            out.owner = parsed.owner;
            out.source = 'HTML';
            if (out.date || out.owner) return out;
            lastErr = lastErr || 'страница отдаёт только каркас (SPA)';
        } else {
            lastErr = page.error || ('HTTP ' + page.status);
        }
        out.error = lastErr || 'данные не получены';
        return out;
    }

    try {
        const tcApi = {
            gm: () => typeof GM_xmlhttpRequest === 'function',
            id: cnConferenceIdFromUrl,
            resolve: (url) => cnResolveConference(url),
            raw: (url) => cnFetchRaw(url)
        };
        pageWin.__opzTc = tcApi;
        window.__opzTc = tcApi;
    } catch (e) {}

    // ============ ДИАГНОСТИКА TRUECONF ============
    function tcDebugRequest(url, anonymous) {
        return new Promise((resolve) => {
            if (typeof GM_xmlhttpRequest !== 'function') {
                resolve({ ok: false, error: 'GM_xmlhttpRequest недоступен — нет @grant' });
                return;
            }
            const t0 = Date.now();
            GM_xmlhttpRequest({
                method: 'GET',
                url: url,
                timeout: 25000,
                anonymous: !!anonymous,
                headers: { 'Accept': 'text/html,application/xhtml+xml,application/json' },
                onload: (r) => resolve({
                    ok: r.status >= 200 && r.status < 400,
                    status: r.status,
                    ms: Date.now() - t0,
                    finalUrl: r.finalUrl,
                    length: (r.responseText || '').length,
                    text: r.responseText || ''
                }),
                onerror: () => resolve({ ok: false, error: 'onerror: запрет @connect / сеть / редирект' }),
                ontimeout: () => resolve({ ok: false, error: 'timeout 25s' })
            });
        });
    }
    function tcDebugSummary(res, anonymous) {
        const text = res.text || '';
        return {
            anonymous: !!anonymous,
            ok: res.ok,
            status: res.status || null,
            error: res.error || null,
            ms: res.ms || null,
            finalUrl: res.finalUrl || null,
            length: res.length || 0,
            есть_Владелец: /Владелец\s*:/i.test(text),
            есть_ДатаИВремя: /Дата и время начала/i.test(text),
            есть_title_класс: text.indexOf('conference-main__title') >= 0,
            og_description: (text.match(/property="og:description"\s+content="([^"]*)"/i) || [])[1] || null,
            похоже_SPA: /<div id="(app|root)"|data-v-app|__vite_is_modern_browser/i.test(text),
            парсер: cnParseConference(text)
        };
    }
    const tcDebugApi = {
        gm: () => typeof GM_xmlhttpRequest === 'function',
        async probe(url) {
            const res = await tcDebugRequest(url, true);
            const sum = tcDebugSummary(res, true);
            try { pageWin.__opzTcLastRaw = res.text || ''; } catch (e) {}
            console.log('[TC] anonymous=true →', sum);
            return sum;
        },
        async both(url) {
            const a = tcDebugSummary(await tcDebugRequest(url, true), true);
            const resB = await tcDebugRequest(url, false);
            const b = tcDebugSummary(resB, false);
            try { pageWin.__opzTcLastRaw = resB.text || ''; } catch (e) {}
            console.log('[TC] anonymous=true →', a);
            console.log('[TC] anonymous=false →', b);
            return { a, b };
        },
        async save(url) {
            const res = await tcDebugRequest(url, false);
            const blob = new Blob([res.text || ''], { type: 'text/html;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'trueconf-raw.html';
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            return { status: res.status, length: res.length, error: res.error || null };
        },
        parseHtml: (html) => cnParseConference(html)
    };
    try {
        pageWin.__opzTcDebug = tcDebugApi;
        window.__opzTcDebug = tcDebugApi;
    } catch (e) {}

    // ---- поиск закупки в таблице ----
    // Реальная разметка панели фильтров (#FilterBar):
    // <input id="NoticeNumber" name="NoticeNumber" class="w200px only-numeric" maxlength="19" type="text">
    const CN_FILTER_BAR_SEL = '#FilterBar';
    const CN_NOTICE_INPUT_SEL = '#NoticeNumber, input[name="NoticeNumber"]';

    function cnFilterBar() {
        return document.querySelector(CN_FILTER_BAR_SEL) || document;
    }

    function cnIsFilterTextField(el) {
        if (!el || el.tagName !== 'INPUT') return false;
        const t = (el.getAttribute('type') || 'text').toLowerCase();
        if (['checkbox', 'radio', 'hidden', 'submit', 'button', 'reset', 'file'].includes(t)) return false;
        if (el.classList.contains('chkColumn')) return false;
        if (/Top$|Bottom$/.test(el.id || '')) return false;
        if (el.closest('.columnspop, .k-pager-wrap, .k-grid-pager, .k-grid-header, table[data-gridid]')) return false;
        return true;
    }

    function cnFindNoticeInput() {
        const bar = cnFilterBar();
        // 1. Точное поле из разметки площадки
        for (const el of bar.querySelectorAll(CN_NOTICE_INPUT_SEL)) {
            if (cnIsFilterTextField(el)) return el;
        }
        // 2. Страховка на случай переименования — но только настоящие текстовые поля фильтра
        const alt = '#NotificationNumber, input[name="NotificationNumber"], #NoticeNumberSearch, input[name="NoticeNumberSearch"]';
        for (const el of document.querySelectorAll(alt)) {
            if (cnIsFilterTextField(el)) return el;
        }
        // 3. По подписи, строго внутри панели фильтров (в грид не заходим)
        const labels = Array.from(bar.querySelectorAll('label,td,th,span,div,p')).filter((el) => {
            const t = norm(el.textContent);
            return /^номер извещения/i.test(t) && t.length < 40;
        });
        for (const lb of labels) {
            if (lb.htmlFor) {
                const byFor = document.getElementById(lb.htmlFor);
                if (cnIsFilterTextField(byFor)) return byFor;
            }
            let box = lb.parentElement;
            for (let i = 0; i < 4 && box && box !== bar; i++) {
                const cand = Array.from(box.querySelectorAll('input')).find(cnIsFilterTextField);
                if (cand) return cand;
                box = box.parentElement;
            }
        }
        return null;
    }

    // Поле обычное (не Kendo) → ровно одно событие change, и только если значение меняется.
    function cnSetFilterInput(inp, value) {
        const max = parseInt(inp.getAttribute('maxlength') || '0', 10);
        const raw = String(value ?? '');
        const val = max > 0 ? raw.slice(0, max) : raw;
        const $ = pageWin.jQuery;
        if ($) {
            const $i = $(inp);
            const w = $i.data('kendoMaskedTextBox') || $i.data('kendoTextBox');
            if (w) {
                if (String(w.value() ?? '') === val) return;
                w.value(val);
                w.trigger('change');
                return;
            }
            if ($i.val() === val) return;
            $i.val(val).trigger('change');
            return;
        }
        if (inp.value === val) return;
        inp.value = val;
        inp.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function cnRowPrice(table, notice) {
        const idx = getFieldIndexes(table);
        const trs = Array.from(table.querySelectorAll('tbody tr')).filter((tr) => tr.cells && tr.cells.length > 5);
        // Без фолбэка на первую строку: нет точного совпадения — нет данных
        const tr = trs.find((t) => norm(t.textContent).includes(notice));
        if (!tr) return null;
        let cell = (idx.StartPrice !== undefined) ? tr.cells[idx.StartPrice] : null;
        const marker = tr.querySelector('span[id^="tradeLotStartPrice_"]');
        if (!cell && marker) cell = marker.closest('td');
        if (!cell) return null;
        let text = '';
        const stop = cell.querySelector('span[id^="tradeLotStartPrice_"]');
        if (stop) {
            for (const n of cell.childNodes) {
                if (n === stop) break;
                text += n.textContent || '';
            }
        } else {
            text = cell.textContent || '';
        }
        const m = text.replace(/\u00a0/g, ' ').match(/(\d[\d ]*(?:[.,]\d{1,2})?)/);
        if (!m) return null;
        const num = parseFloat(m[1].replace(/\s/g, '').replace(',', '.'));
        return isFinite(num) ? num : null;
    }

    async function cnLookupPurchase(notice) {
        const inp = cnFindNoticeInput();
        if (!inp) throw new Error('Не найдено поле фильтра «Номер извещения» (#NoticeNumber).');
        const clear = document.querySelector('#ClearFilterButton') || document.querySelector('input[type="reset"].btn_clear');
        if (clear) {
            await waitForTableUpdate(clear, 20000);
        }
        // "Очистить" = type=reset: возвращает PublishDateFrom к серверному value по умолчанию,
        // поэтому даты гасим явно — так же, как в ОПЗ и Калькуляторе.
        clearDateInput('PublishDateFrom');
        clearDateInput('PublishDateTo');
        cnSetFilterInput(inp, notice);
        await sleep(250);
        if (norm(inp.value) !== notice) {
            inp.value = notice;
            inp.dispatchEvent(new Event('change', { bubbles: true }));
            await sleep(250);
        }
        const search = document.querySelector('.searchButton') || document.querySelector('input[type="submit"][value="Найти"]');
        if (!search) throw new Error('Не найдена кнопка «Найти».');
        const table = await waitForTableUpdate(search);
        let data = null;
        if (table) {
            const rows = parseTable(table);
            const row = rows.find((r) => r.notice === notice);
            if (row) {
                data = {
                    name: row.name,
                    customer: row.customer,
                    price: cnRowPrice(table, notice)
                };
            }
        }
        // Возврат таблицы пользователя — обязательно дождаться, иначе collectInfo соберёт мусор
        if (clear) {
            await waitForTableUpdate(clear, 20000);
            await sleep(600);
            const after = cnFindNoticeInput();
            if (after && norm(after.value)) cnSetFilterInput(after, '');
        }
        return data;
    }

    // ---- текст уведомления ----
    function cnResultLine(it) {
        let s = '<b>⚖️ Результат:</b> ' + (CN_RESULT_LABEL[it.result] || '') + '.';
        if (it.prescription) s += ' Выдано предписание ' + cnSentence(it.prescription);
        else if (it.result !== 'none' && it.result !== 'clean') s += ' Без предписания.';
        return s;
    }

    function cnNoticeLinkHtml(notice) {
        return `<a href="${escapeHtml(cnNoticeUrl(notice))}" target="_blank" rel="noopener noreferrer">${escapeHtml(cnNoticeDisplay(notice))}</a>`;
    }

    function cnBuildHtml(it) {
        const link = cnNoticeLinkHtml(it.notice);
        const head = it.result ?
              (it.kind === 'complaint' ? `❗️ Жалоба на закупку <b>${link}</b>.` : `❗️ Внеплановая проверка по закупке <b>${link}</b>.`) :
        (it.kind === 'complaint' ? `❗️ Поступила жалоба на закупку <b>${link}</b>.` :
`❗️ Поступило уведомление о внеплановой проверке по закупке <b>${link}</b>.`);
        const lines = [head,
`• <b>Предмет:</b> ${escapeHtml(cnTrimDot(it.name) || '—')}.`,
`• <b>Доводы:</b> ${escapeHtml(cnTrimDot(it.arguments) || '—')}.`,
`• <b>Заказчик:</b> ${escapeHtml(cnTrimDot(it.customer) || '—')}.`,
`• <b>НМЦК:</b> ${escapeHtml(cnFormatPrice(it.price))}.`
              ];
        if (it.result) lines.push(cnResultLine(it));
        // Рассмотрение и ссылка скрываются, пока указан результат. Данные не удаляются:
        // снимем результат — строки вернутся и в тексте, и в копируемом HTML.
        if (!it.result) {
            if (it.confOwner || it.confDate) {
                lines.push(`<b>⏰ Рассмотрение состоится в ${escapeHtml(it.confOwner || '—')} • ${escapeHtml(it.confDate || '—')}</b>`);
            }
            if (it.confUrl) {
                lines.push(`🌍 <a href="${escapeHtml(it.confUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(it.confUrl)}</a>`);
            }
        }
        return lines.join('<br>');
    }

    function cnPreviewHtml(d) {
        const lines = [];
        if (d.notice) lines.push(`Закупка <b>${cnNoticeLinkHtml(d.notice)}</b>.`);
        if (d.name) lines.push(`• <b>Предмет:</b> ${escapeHtml(d.name)}.`);
        if (d.arguments) lines.push(`• <b>Доводы:</b> ${escapeHtml(d.arguments)}.`);
        if (d.customer) lines.push(`• <b>Заказчик:</b> ${escapeHtml(d.customer)}.`);
        if (d.price != null) lines.push(`• <b>НМЦК:</b> ${escapeHtml(cnFormatPrice(d.price))}.`);
        if (d.confOwner || d.confDate) {
            lines.push(`<b>⏰ Рассмотрение состоится в ${escapeHtml(d.confOwner || '—')} • ${escapeHtml(d.confDate || '—')}</b>.`);
        }
        if (d.confUrl) {
            lines.push(`🌍 <a href="${escapeHtml(d.confUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.confUrl)}</a>`);
        }
        return lines.join('<br>');
    }

    // ---- разметка окна ----
    function cnWindowHtml() {
        return `
<div class="opz-cn-left">
<div class="opz-cn-title"><span>Конструктор уведомления</span></div>
<div class="opz-cn-hint" id="opz-cn-hint"></div>
<div class="opz-cn-row" id="opz-cn-inputrow">
<textarea class="opz-cn-ta" id="opz-cn-input" rows="1" spellcheck="false"></textarea>
<button class="opz-cn-plus" id="opz-cn-add" type="button" title="Найти (Enter)">🔎</button>
</div>
<div class="opz-cn-kind" id="opz-cn-kind" style="display:none">
<button type="button" class="k-complaint" data-kind="complaint">Жалоба</button>
<button type="button" class="k-inspection" data-kind="inspection">Внеплан</button>
</div>
<div class="opz-cn-status" id="opz-cn-status" hidden></div>
<div class="opz-cn-manual-actions"><button class="opz-cn-link" id="opz-cn-manual-toggle" type="button">Ввести дату и контрольнй орган вручную</button></div>
<div class="opz-cn-manual" id="opz-cn-manual" style="display:none">
<div class="opz-cn-manual-title">Дата и время (любой текст) и контрольнй орган</div>
<div class="opz-cn-row">
<input type="text" class="opz-cn-mdate" id="opz-cn-mdate" placeholder="22.12.2026 в 11-15" spellcheck="false">
<button class="opz-cn-plus" id="opz-cn-madd" type="button" title="Применить">＋</button>
</div>
<div class="opz-cn-owners" id="opz-cn-owners">
${CN_OWNERS.map((o) => `<button type="button" class="opz-cn-owner" data-owner="${escapeHtml(o)}">${escapeHtml(o)}</button>`).join('')}
</div>
</div>
<div class="opz-cn-preview" id="opz-cn-preview"></div>
<div class="opz-cn-reset"><button class="opz-cn-link" id="opz-cn-reset" type="button">Сбросить черновик</button></div>
</div>
<div class="opz-cn-right">
<div class="opz-cn-title opz-cn-head-fixed">
<span class="opz-cn-title-text">Список уведомлений</span>
<span class="opz-cn-list-status" id="opz-cn-list-status" hidden></span>
<span class="opz-cn-badge" id="opz-cn-count">0</span>
</div>
<div class="opz-cn-list-scroll"><div id="opz-cn-list"></div></div>
</div>`;
    }

    // ============ ПРАВКА УВЕДОМЛЕНИЯ ============
    // Один карандаш слева от «Скопировать». Строки результата и предписания не редактируются.

    function cnTrimDot(v) {
        return norm(v).replace(/[.\s]+$/, '');
    }

    function cnParsePriceInput(raw) {
        const s = norm(raw).replace(/[₽Рр\s]/g, '').replace(',', '.');
        if (!s) return { ok: true, value: null };
        if (!/^\d+(\.\d{1,2})?$/.test(s)) return { ok: false, value: null };
        const n = parseFloat(s);
        return isFinite(n) ? { ok: true, value: n } : { ok: false, value: null };
    }

    function cnGrowEditTa(ta) {
        if (!ta) return;
        ta.style.height = 'auto';
        ta.style.height = Math.min(Math.max(ta.scrollHeight, 34), 140) + 'px';
    }

    function cnInfoCollect(card) {
        if (!card || !cnInfoDraft) return;
        card.querySelectorAll('[data-f]').forEach((el) => {
            cnInfoDraft[el.getAttribute('data-f')] = el.value;
        });
    }

    function cnCloseInfoEdit() {
        cnEditingInfo = null;
        cnInfoDraft = null;
        cnInfoErr = '';
        cnInfoErrField = '';
    }

    function cnInfoEditHtml(it) {
        const d = cnInfoDraft || {};
        const cls = (f) => 'opz-cn-edit-in' + (cnInfoErrField === f ? ' bad' : '');
        const taCls = (f) => 'opz-cn-edit-ta' + (cnInfoErrField === f ? ' bad' : '');
        const note = it.result ?
              '<div class="opz-cn-edit-note">Рассмотрение и ссылка скрыты, пока указан результат — правка их сохранит.</div>' : '';
        return `
<div class="opz-cn-edit">
<div class="opz-cn-edit-row">
<span class="opz-cn-edit-label">Номер извещения</span>
<input type="text" class="${cls('notice')}" data-f="notice" value="${escapeHtml(d.notice || '')}" spellcheck="false" placeholder="0148200005426000519 или 519">
</div>
<div class="opz-cn-edit-row">
<span class="opz-cn-edit-label">Предмет</span>
<textarea class="${taCls('name')}" data-f="name" rows="2" spellcheck="false">${escapeHtml(d.name || '')}</textarea>
</div>
<div class="opz-cn-edit-row">
<span class="opz-cn-edit-label">Доводы</span>
<textarea class="${taCls('arguments')}" data-f="arguments" rows="2" spellcheck="false">${escapeHtml(d.arguments || '')}</textarea>
</div>
<div class="opz-cn-edit-two">
<div class="opz-cn-edit-row">
<span class="opz-cn-edit-label">Заказчик</span>
<input type="text" class="${cls('customer')}" data-f="customer" value="${escapeHtml(d.customer || '')}" spellcheck="false">
</div>
<div class="opz-cn-edit-row">
<span class="opz-cn-edit-label">НМЦК, ₽</span>
<input type="text" class="${cls('price')}" data-f="price" value="${escapeHtml(d.price || '')}" spellcheck="false" placeholder="439 458 965,00">
</div>
</div>
<div class="opz-cn-edit-two">
<div class="opz-cn-edit-row">
<span class="opz-cn-edit-label">Дата и время рассмотрения</span>
<input type="text" class="${cls('confDate')}" data-f="confDate" value="${escapeHtml(d.confDate || '')}" spellcheck="false" placeholder="22.12.2026 в 11-15">
</div>
<div class="opz-cn-edit-row">
<span class="opz-cn-edit-label">Ссылка на конференцию</span>
<input type="text" class="${cls('confUrl')}" data-f="confUrl" value="${escapeHtml(d.confUrl || '')}" spellcheck="false" placeholder="https://fas1.trueconf.ru/c/…">
</div>
</div>
<div class="opz-cn-edit-row">
<span class="opz-cn-edit-label">Контрольный орган</span>
<input type="text" class="${cls('confOwner')}" data-f="confOwner" value="${escapeHtml(d.confOwner || '')}" spellcheck="false">
<div class="opz-cn-edit-owners">
${CN_OWNERS.map((o) => `<button type="button" class="opz-cn-edit-owner${d.confOwner === o ? ' on' : ''}" data-act="edit-owner" data-owner="${escapeHtml(o)}">${escapeHtml(o)}</button>`).join('')}
</div>
</div>
${note}
<div class="opz-cn-edit-err"${cnInfoErr ? '' : ' hidden'}>${escapeHtml(cnInfoErr)}</div>
<div class="opz-cn-edit-foot">
<button type="button" class="opz-cn-edit-save" data-act="edit-save">Сохранить</button>
<button type="button" class="opz-cn-edit-cancel" data-act="edit-cancel">Отмена</button>
</div>
</div>`;
    }

    function cnOpenInfoEdit(win, id) {
        const it = cnLoad().find((x) => x.id === id);
        if (!it) return;
        cnEditing = null;
        cnPrescDraft = '';
        cnEditingInfo = id;
        cnInfoErr = '';
        cnInfoErrField = '';
        const n = Number(it.price);
        cnInfoDraft = {
            notice: it.notice || '',
            name: it.name || '',
            arguments: cnTrimDot(it.arguments),
            customer: it.customer || '',
            price: (it.price == null || !isFinite(n)) ? '' : formatMoney(n),
            confDate: it.confDate || '',
            confOwner: it.confOwner || '',
            confUrl: it.confUrl || ''
        };
        cnRenderCard(win, id);
    }

    function cnCancelInfoEdit(win, id) {
        cnCloseInfoEdit();
        cnRenderCard(win, id);
        cnListStatus(win, 'Правка отменена', false);
    }

    function cnSaveInfoEdit(win, id) {
        const sel = `.opz-cn-card[data-id="${CSS.escape(id)}"]`;
        const card = win.querySelector(sel);
        if (!card || !cnInfoDraft) return;
        cnInfoCollect(card);
        const d = cnInfoDraft;
        const fail = (field, msg) => {
            cnInfoErr = msg;
            cnInfoErrField = field;
            cnRenderCard(win, id);
            const el = win.querySelector(`${sel} [data-f="${field}"]`);
            if (el) el.focus();
        };
        const notice = cnNormalizeNotice(d.notice);
        if (!notice) return fail('notice', 'Номер: 19 цифр полностью или 3–4 последние цифры.');
        const name = cnTrimDot(d.name);
        if (!name) return fail('name', 'Предмет не может быть пустым.');
        const price = cnParsePriceInput(d.price);
        if (!price.ok) return fail('price', 'НМЦК: число, например 439 458 965,00.');
        const url = norm(d.confUrl);
        if (url && !/^https?:\/\/\S+$/i.test(url)) return fail('confUrl', 'Ссылка должна начинаться с http:// или https://');
        const list = cnLoad();
        const it = list.find((x) => x.id === id);
        if (!it) {
            cnCloseInfoEdit();
            cnRenderList(win);
            return;
        }
        it.notice = notice;
        it.name = name;
        it.arguments = cnTrimDot(d.arguments);
        it.customer = cnTrimDot(d.customer);
        it.price = price.value;
        it.confDate = cnNormalizeConfDate(d.confDate);
        it.confOwner = cnNormalizeOwner(d.confOwner);
        it.confUrl = url;
        cnSave(list);
        cnCloseInfoEdit();
        cnRenderCard(win, id);
        cnListStatus(win, 'Изменения сохранены', false);
    }

    function cnControlsHtml(it) {
        const editing = cnEditingInfo === it.id;
        const dis = editing ? ' disabled' : '';
        const opts = it.kind === 'complaint' ?
              [
                  ['full', 'Обоснована', 'pos'],
                  ['partial', 'Частично', 'pos'],
                  ['none', 'Необоснована', 'neg']
              ] :
        [
            ['viol', 'Нарушение', 'pos'],
            ['clean', 'Без нарушений', 'neg']
        ];
        const seg = opts.map(([v, label, tone]) =>
`<button type="button" data-act="result" data-val="${v}" class="${it.result === v ? 'on ' + tone : ''}"${dis}>${label}</button>`
                    ).join('');
        let presc;
        if (editing) {
            presc = `<button type="button" class="opz-cn-presc-btn" disabled>${it.prescription ? 'Удалить предп.' : 'Предписание'}</button>`;
        } else if (cnEditing === it.id) {
            presc = `<span class="opz-cn-presc-edit"><textarea class="opz-cn-presc-ta" data-role="presc" rows="1" spellcheck="false" placeholder="Суть предписания">${escapeHtml(cnPrescDraft)}</textarea><button class="opz-cn-plus" type="button" data-act="presc-add" title="Добавить предписание">✅</button></span>`;
        } else if (it.prescription) {
            presc = `<button type="button" class="opz-cn-presc-btn del" data-act="presc-del">Удалить предп.</button>`;
        } else {
            presc = `<button type="button" class="opz-cn-presc-btn" data-act="presc-open">Предписание</button>`;
        }
        return `<div class="opz-cn-controls${editing ? ' locked-out' : ''}"><span class="opz-cn-seg">${seg}</span>${presc}</div>`;
    }

    function cnCardHtml(it) {
        const kindLabel = it.kind === 'complaint' ? 'Жалоба' : 'Внеплан';
        const age = formatDate(new Date(it.createdAt));
        const editing = cnEditingInfo === it.id;
        const locked = (it.result || it.prescription || cnEditing === it.id || editing) ? ' locked' : '';
        const confHidden = (it.result && (it.confUrl || it.confDate || it.confOwner)) ?
`<span class="opz-cn-conf-hidden" title="Рассмотрение и ссылка на конференцию сохранены, уберите результат - они вернутся.">✔️ Рассмотрена</span>` : '';
        const editBtn = editing ?
`<button type="button" class="opz-cn-mini edit on" data-act="edit-save" title="Сохранить изменения">✅</button>` :
`<button type="button" class="opz-cn-mini edit" data-act="edit" title="Редактировать уведомление">✏️</button>`;
        const dis = editing ? ' disabled' : '';
        const body = editing ? cnInfoEditHtml(it) : `<div class="opz-cn-text">${cnBuildHtml(it)}</div>`;
        return `
<div class="opz-cn-card k-${it.kind}${locked}${editing ? ' editing' : ''}" data-id="${escapeHtml(it.id)}">
<div class="opz-cn-card-top">
<span class="opz-cn-tag k-${it.kind}">${kindLabel}</span>
<span class="opz-cn-age">${escapeHtml(age)}</span>
${confHidden}
<span class="opz-cn-card-actions">
${editBtn}
<button type="button" class="opz-cn-mini" data-act="copy" title="Скопировать"${dis}>Скопировать</button>
<button type="button" class="opz-cn-mini danger" data-act="del" title="Удалить"${dis}>×</button>
</span>
</div>
${body}
${cnControlsHtml(it)}
</div>`;
    }

    function cnRenderList(win) {
        const box = win.querySelector('#opz-cn-list');
        const count = win.querySelector('#opz-cn-count');
        if (!box) return;
        const list = cnLoad().sort((a, b) => b.createdAt - a.createdAt);
        if (count) count.textContent = String(list.length);
        box.innerHTML = list.length ? list.map(cnCardHtml).join('') :
        '<div class="opz-cn-empty">Пока нет уведомлений.<br>Соберите первое слева — оно появится здесь и будет храниться месяц.</div>';
    }

    function cnRenderCard(win, id) {
        const box = win.querySelector('#opz-cn-list');
        if (!box) return;
        const scroller = win.querySelector('.opz-cn-list-scroll');
        const keepScroll = scroller ? scroller.scrollTop : 0;
        const sel = `.opz-cn-card[data-id="${CSS.escape(id)}"]`;
        const it = cnLoad().find((x) => x.id === id);
        const old = box.querySelector(sel);
        if (!it || !old) {
            cnRenderList(win);
            if (scroller) scroller.scrollTop = keepScroll;
            return;
        }
        old.outerHTML = cnCardHtml(it);
        if (scroller) scroller.scrollTop = keepScroll;
        const card = box.querySelector(sel);
        if (!card) return;
        if (cnEditingInfo === id) {
            card.querySelectorAll('textarea.opz-cn-edit-ta').forEach((ta) => cnGrowEditTa(ta));
            const first = card.querySelector('[data-f="name"]') || card.querySelector('[data-f]');
            if (first) {
                first.focus();
                try { first.setSelectionRange(first.value.length, first.value.length); } catch (e) {}
            }
        } else if (cnEditing === id) {
            const ta = card.querySelector('textarea[data-role="presc"]');
            if (ta) {
                ta.focus();
                ta.setSelectionRange(ta.value.length, ta.value.length);
            }
        }
    }

    function cnListStatus(win, text, withUndo) {
        const el = win.querySelector('#opz-cn-list-status');
        if (!el) return;
        if (cnUndoTimer) {
            clearTimeout(cnUndoTimer);
            cnUndoTimer = null;
        }
        const t = String(text ?? '');
        if (!t) {
            el.innerHTML = '';
            el.title = '';
            el.hidden = true;
            cnUndo = null;
            return;
        }
        el.hidden = false;
        el.title = t;
        el.innerHTML = escapeHtml(t) + (withUndo ? ' <button type="button" class="opz-cn-undo" id="opz-cn-undo">Вернуть</button>' : '');
        cnUndoTimer = setTimeout(() => {
            el.innerHTML = '';
            el.title = '';
            el.hidden = true;
            cnUndo = null;
            cnUndoTimer = null;
        }, 7000);
    }

    function cnStatus(win, text, kind) {
        const el = win.querySelector('#opz-cn-status');
        if (!el) return;
        const t = String(text ?? '');
        el.className = 'opz-cn-status' + (kind ? ' ' + kind : '');
        el.textContent = t;
        el.hidden = !t;
    }

    function cnSyncConstructor(win) {
        const d = cnDraft;
        const hint = win.querySelector('#opz-cn-hint');
        const row = win.querySelector('#opz-cn-inputrow');
        const kind = win.querySelector('#opz-cn-kind');
        const ta = win.querySelector('#opz-cn-input');
        const manual = win.querySelector('#opz-cn-manual');
        const mdate = win.querySelector('#opz-cn-mdate');
        const preview = win.querySelector('#opz-cn-preview');
        const toggle = win.querySelector('#opz-cn-manual-toggle');
        if (hint) hint.textContent = CN_HINTS[d.step] || '';
        if (row) row.style.display = d.step === 'kind' ? 'none' : '';
        if (kind) kind.style.display = d.step === 'kind' ? '' : 'none';
        if (ta) {
            ta.value = d.input || '';
            ta.placeholder = d.step === 'notice' ? '01482000054ХХХХХХХХ или ХХХ' :
            d.step === 'conf' ? 'https://fas1.trueconf.ru/c/...' : 'Доводы...';
            ta.style.height = 'auto';
            ta.style.height = Math.min(Math.max(ta.scrollHeight, 30), 92) + 'px';
        }
        if (manual) manual.style.display = (d.manual && d.step === 'conf') ? '' : 'none';
        if (mdate && !mdate.value) mdate.value = d.manualDate || '';
        if (toggle) toggle.style.display = d.step === 'conf' ? '' : 'none';
        win.querySelectorAll('.opz-cn-owner').forEach((b) => {
            b.classList.toggle('on', b.getAttribute('data-owner') === d.manualOwner);
        });
        if (preview) preview.innerHTML = cnPreviewHtml(d);
    }

    function cnSetBusy(win, busy) {
        cnBusy = busy;
        const add = win.querySelector('#opz-cn-add');
        const ta = win.querySelector('#opz-cn-input');
        if (add) add.disabled = busy;
        if (ta) ta.disabled = busy;
    }

    async function cnSubmit(win) {
        if (cnBusy) return;
        const d = cnDraft;
        const ta = win.querySelector('#opz-cn-input');
        const raw = norm(ta ? ta.value : '');
        if (!raw) {
            cnStatus(win, 'Заполните поле', 'warn');
            return;
        }
        if (d.step === 'notice') {
            const notice = cnNormalizeNotice(raw);
            if (!notice) {
                cnStatus(win, 'Нужен полный номер (19 цифр) или 3–4 последние цифры', 'err');
                return;
            }
            if (!cnAcquireTableLock()) {
                cnStatus(win, 'Таблица занята другой операцией — попробуйте через пару секунд', 'warn');
                return;
            }
            cnSetBusy(win, true);
            cnStatus(win, 'Фильтрую таблицу и читаю закупку…', '');
            try {
                const data = await cnLookupPurchase(notice);
                if (!data) {
                    cnStatus(win, 'Закупка ' + notice + ' не найдена. Проверьте номер.', 'err');
                    return;
                }
                d.notice = notice;
                d.name = data.name;
                d.customer = data.customer;
                d.price = data.price;
                d.step = 'conf';
                d.input = '';
                cnSaveDraft();
                cnSyncConstructor(win);
                cnStatus(win, data.price == null ? 'Данные получены, но НМЦ не распознана' : 'Закупка получена',
                         data.price == null ? 'warn' : 'ok');
            } catch (e) {
                cnStatus(win, 'Ошибка: ' + (e.message || e), 'err');
            } finally {
                cnSetBusy(win, false);
                cnReleaseTableLock();
                if (isTablePage()) {
                    collectInfo();
                    renderInfo();
                }
                const t = win.querySelector('#opz-cn-input');
                if (t) t.focus();
            }
            return;
        }
        if (d.step === 'conf') {
            if (!/^https?:\/\/\S+$/i.test(raw)) {
                cnStatus(win, 'Нужна ссылка вида https://fas1.trueconf.ru/c/…', 'err');
                return;
            }
            cnSetBusy(win, true);
            cnStatus(win, 'Получаю данные конференции…', '');
            d.confUrl = raw;
            try {
                const info = await cnResolveConference(raw);
                if (info.date) d.confDate = info.date;
                if (info.owner) d.confOwner = info.owner;
                if (info.date && info.owner) {
                    d.step = 'args';
                    d.manual = false;
                    d.input = '';
                    cnSaveDraft();
                    cnSyncConstructor(win);
                    cnStatus(win, 'Данные получены (' + info.source + ')', 'ok');
                } else {
                    d.manual = true;
                    d.manualDate = info.date || d.manualDate || '';
                    d.manualOwner = info.owner || d.manualOwner || '';
                    cnSaveDraft();
                    cnSyncConstructor(win);
                    const md = win.querySelector('#opz-cn-mdate');
                    if (md) md.value = d.manualDate || '';
                    const missing = (!info.date && !info.owner) ? 'дату и контрольный орган' :
                    (!info.date ? 'дату и время' : 'контрольный орган');
                    cnStatus(win, 'Не удалось определить ' + missing +
                             (info.error ? ' (' + info.error + ')' : '') + ' — заполните вручную ниже', 'warn');
                }
            } catch (e) {
                d.manual = true;
                cnSaveDraft();
                cnSyncConstructor(win);
                cnStatus(win, 'Ошибка: ' + (e.message || e) + ' — заполните вручную', 'warn');
            } finally {
                cnSetBusy(win, false);
                const t = win.querySelector('#opz-cn-input');
                if (t && d.step === 'args') t.focus();
            }
            return;
        }
        if (d.step === 'args') {
            d.arguments = cnSentence(raw);
            d.step = 'kind';
            d.input = '';
            cnSaveDraft();
            cnSyncConstructor(win);
            cnStatus(win, 'Выберите тип уведомления', 'ok');
        }
    }

    function cnApplyManual(win) {
        const d = cnDraft;
        const mdate = win.querySelector('#opz-cn-mdate');
        const value = norm(mdate ? mdate.value : '');
        if (!value) {
            cnStatus(win, 'Введите дату и время (в любом удобном виде)', 'warn');
            return;
        }
        if (!d.manualOwner) {
            cnStatus(win, 'Выберите контрольный орган кнопкой', 'warn');
            return;
        }
        d.confDate = cnNormalizeConfDate(value);
        d.confOwner = d.manualOwner;
        d.manual = false;
        d.step = 'args';
        d.input = '';
        cnSaveDraft();
        cnSyncConstructor(win);
        cnStatus(win, 'Данные сохранены вручную', 'ok');
        const ta = win.querySelector('#opz-cn-input');
        if (ta) ta.focus();
    }

    function cnCreate(win, kind) {
        const d = cnDraft;
        if (!d.notice) return;
        const item = {
            id: 'cn' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            kind: kind,
            notice: d.notice,
            name: d.name,
            customer: d.customer,
            price: d.price,
            confUrl: d.confUrl,
            confDate: d.confDate,
            confOwner: d.confOwner,
            arguments: d.arguments,
            result: null,
            prescription: '',
            createdAt: Date.now()
        };
        const list = cnLoad();
        list.push(item);
        cnSave(list);
        cnDraft = cnNewDraft();
        cnSaveDraft();
        cnEditing = null;
        cnPrescDraft = '';
        cnCloseInfoEdit();
        cnRenderList(win);
        cnSyncConstructor(win);
        cnStatus(win, 'Уведомление сохранено и добавлено в список', 'ok');
        const ta = win.querySelector('#opz-cn-input');
        if (ta) ta.focus();
    }

    function cnBind(win) {
        const left = win.querySelector('.opz-cn-left');
        const right = win.querySelector('.opz-cn-right');
        if (!left || !right) return;
        cnBindEditor(win, left);
        cnBindList(win, right);
    }

    function cnBindEditor(win, left) {
        left.addEventListener('input', (e) => {
            if (e.target.id === 'opz-cn-input') {
                cnDraft.input = e.target.value;
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(Math.max(e.target.scrollHeight, 30), 92) + 'px';
            }
            if (e.target.id === 'opz-cn-mdate') cnDraft.manualDate = e.target.value;
        });
        left.addEventListener('keydown', (e) => {
            if (e.target.id === 'opz-cn-input' && e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                cnSubmit(win);
            }
            if (e.target.id === 'opz-cn-mdate' && e.key === 'Enter') {
                e.preventDefault();
                cnApplyManual(win);
            }
        });
        left.addEventListener('click', (e) => {
            const t = e.target;
            if (t.closest('#opz-cn-add')) return cnSubmit(win);
            if (t.closest('#opz-cn-madd')) return cnApplyManual(win);
            if (t.closest('#opz-cn-manual-toggle')) {
                cnDraft.manual = !cnDraft.manual;
                cnSaveDraft();
                cnSyncConstructor(win);
                return;
            }
            if (t.closest('#opz-cn-reset')) {
                cnDraft = cnNewDraft();
                cnSaveDraft();
                cnSyncConstructor(win);
                cnStatus(win, 'Черновик сброшен', 'ok');
                return;
            }
            const owner = t.closest('.opz-cn-owner');
            if (owner) {
                cnDraft.manualOwner = owner.getAttribute('data-owner');
                cnSaveDraft();
                cnSyncConstructor(win);
                return;
            }
            const kindBtn = t.closest('[data-kind]');
            if (kindBtn) cnCreate(win, kindBtn.getAttribute('data-kind'));
        });
    }

    function cnBindList(win, right) {
        right.addEventListener('input', (e) => {
            const t = e.target;
            if (t.matches('textarea[data-role="presc"]')) {
                cnPrescDraft = t.value;
                return;
            }
            if (t.matches('.opz-cn-edit-ta')) cnGrowEditTa(t);
            if (t.matches('[data-f]') && cnInfoDraft) {
                cnInfoDraft[t.getAttribute('data-f')] = t.value;
            }
        });
        right.addEventListener('keydown', (e) => {
            const t = e.target;
            if (t.matches('textarea[data-role="presc"]') && e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                const card = t.closest('.opz-cn-card');
                if (card) cnPrescAdd(win, card.getAttribute('data-id'));
                return;
            }
            if (!t.matches('[data-f]')) return;
            const card = t.closest('.opz-cn-card');
            if (!card) return;
            const id = card.getAttribute('data-id');
            if (e.key === 'Escape') {
                e.preventDefault();
                cnCancelInfoEdit(win, id);
                return;
            }
            if (e.key === 'Enter' && (t.tagName !== 'TEXTAREA' || e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                cnSaveInfoEdit(win, id);
            }
        });
        right.addEventListener('click', (event) => cnHandleListClick(win, event));
    }

    function cnHandleListClick(win, e) {
        if (e.target.closest('#opz-cn-undo')) {
            if (!cnUndo) return;
            const list = cnLoad();
            list.splice(Math.min(cnUndo.index, list.length), 0, cnUndo.item);
            cnSave(list);
            cnUndo = null;
            cnRenderList(win);
            cnListStatus(win, 'Уведомление восстановлено', false);
            return;
        }
        const btn = e.target.closest('[data-act]');
        if (!btn || btn.disabled) return;
        const card = btn.closest('.opz-cn-card');
        if (!card) return;
        const id = card.getAttribute('data-id');
        const act = btn.getAttribute('data-act');

        if (act === 'edit') return cnOpenInfoEdit(win, id);
        if (act === 'edit-save') return cnSaveInfoEdit(win, id);
        if (act === 'edit-cancel') return cnCancelInfoEdit(win, id);
        if (act === 'edit-owner') {
            cnInfoCollect(card);
            if (cnInfoDraft) cnInfoDraft.confOwner = btn.getAttribute('data-owner');
            const inp = card.querySelector('[data-f="confOwner"]');
            if (inp && cnInfoDraft) inp.value = cnInfoDraft.confOwner;
            card.querySelectorAll('.opz-cn-edit-owner').forEach((b) => b.classList.toggle('on', b === btn));
            return;
        }

        // Пока идёт правка текста, остальные действия по карточке недоступны.
        if (cnEditingInfo === id) return;

        const list = cnLoad();
        const idx = list.findIndex((x) => x.id === id);
        if (idx < 0) return;
        const it = list[idx];
        if (act === 'copy') {
            copyHtml(card.querySelector('.opz-cn-text'), btn);
            return;
        }
        if (act === 'del') {
            cnUndo = {
                item: it,
                index: idx
            };
            list.splice(idx, 1);
            cnSave(list);
            if (cnEditing === id) {
                cnEditing = null;
                cnPrescDraft = '';
            }
            cnRenderList(win);
            cnListStatus(win, 'Уведомление удалено', true);
            return;
        }
        if (act === 'result') {
            const val = btn.getAttribute('data-val');
            it.result = (it.result === val) ? null : val;
            cnSave(list);
            cnRenderCard(win, id);
            return;
        }
        if (act === 'presc-open') {
            cnCloseInfoEdit();
            cnEditing = id;
            cnPrescDraft = it.prescription || '';
            cnRenderCard(win, id);
            return;
        }
        if (act === 'presc-add') {
            cnPrescAdd(win, id);
            return;
        }
        if (act === 'presc-del') {
            it.prescription = '';
            cnSave(list);
            cnRenderCard(win, id);
        }
    }

    function cnPrescAdd(win, id) {
        const text = norm(cnPrescDraft);
        if (!text) return;
        const list = cnLoad();
        const it = list.find((x) => x.id === id);
        if (!it) return;
        it.prescription = cnSentence(text);
        cnSave(list);
        cnEditing = null;
        cnPrescDraft = '';
        cnRenderCard(win, id);
    }

    function onComplaintsClick() {
        cnLoadDraft();
        cnEditing = null;
        cnPrescDraft = '';
        cnCloseInfoEdit();
        const win = showWindow('opz-complaints-window', 'Жалобы и внепланы', cnWindowHtml(), {
            noCopy: true
        });
        cnBind(win);
        cnSyncConstructor(win);
        cnRenderList(win);
        const ta = win.querySelector('#opz-cn-input');
        if (ta) ta.focus();
    }

    // ============ ГРБС ============
    // Один запрос: статусы из списка + диапазон «Завершение подачи» сегодня…max(+2 р.д., +7 дн.).
    // Наименование объекта НЕ сокращается — категоризация и вывод идут по полному тексту.
    const GRBS_STATUS_VALUES = ['1', '24', '9', '8', '3', '10', '2', '14', '5', '22'];
    const GRBS_WEEKDAYS = ['понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу', 'воскресенье'];
    const GRBS_UNCATEGORIZED = 'Не определено';

    const GRBS_CATEGORIES = [{
        name: 'МинЗдрав',
        pr: 10,
        primary: ['учреждений здравоохранения', 'учреждения здравоохранения', 'сфер здравоохранения',
                  'сфере здравоохранения', 'томограф', 'ангиографическ', 'магнитно-резонансн', 'медицинской',
                  'центра службы', 'емиас', 'единая медицинская информационно-аналитическая система',
                  'хирургия', 'эндопротезирован', 'анестезиология', 'рентген', 'медицинского',
                  'офтальмологическ', 'травматолог', 'и поставке и вводу в эксплуатацию'
                 ],
        secondary: [],
        exclude: []
    },
                             {
                                 name: 'МинСпорт',
                                 pr: 9,
                                 primary: ['футбольного', 'мини-стадион'],
                                 secondary: [],
                                 exclude: []
                             },
                             {
                                 name: 'МинКульт',
                                 pr: 9,
                                 primary: ['культурного наследия', 'памятника архитектуры', 'памятника истории', 'исторического здания'],
                                 secondary: ['сохранени', 'реставраци', 'консерваци'],
                                 exclude: []
                             },
                             {
                                 name: 'МинЧистоты',
                                 pr: 8,
                                 primary: ['отходами', 'соли технической'],
                                 secondary: [],
                                 exclude: ['строительств', 'реконструкц', 'капитальн']
                             },
                             {
                                 name: 'МинЖКХ',
                                 pr: 8,
                                 primary: ['водозаборн', 'взу', 'канализационн', 'кнс', 'насосной станции', 'водоотве', 'водоснабжен',
                                           'водоотведен', 'канализац', 'каналопром', 'сточных вод', 'илососн', 'краном-манипулятором',
                                           'экскаватора-погрузчика', 'водорегулир', 'специальный мастерская', 'жилищно-коммунального'
                                          ],
                                 secondary: [],
                                 exclude: ['теплоснабж', 'тепло', 'благоустр', 'газоснаб', 'газифик']
                             },
                             {
                                 name: 'МинЭнерго',
                                 pr: 8,
                                 primary: ['тепловой сети', 'теплоснабжен', 'цтп', 'центральный тепловой пункт', 'блокочно-модульная',
                                           'блочно-модульной', 'горячего водоснабжения', 'горячей воды', 'тепловых сетей', 'бмк', 'котельн'
                                          ],
                                 secondary: [],
                                 exclude: []
                             },
                             {
                                 name: 'МТДИ',
                                 pr: 9,
                                 primary: ['автомобильн', 'мостов', 'моста', 'а/д', 'путепровод', 'транспортн', 'дорожн', 'дорог',
                                           'асфальтобетон', 'строительство подъезда', 'реконструкция ул.', 'строительство ул.', 'нефтепродукт',
                                           'улично-дорожной', 'мостовых сооружений', 'светофорн', 'регулярных перевозок', 'техники с экипажем',
                                           'транспорта с экипажем', 'обхода', 'проездов', 'реконструкция улицы', 'реконструкция подъезда',
                                           'шоссе на участке'
                                          ],
                                 secondary: [],
                                 exclude: ['тепло', 'благоустр', 'водоснаб']
                             },
                             {
                                 name: 'МинСтрой',
                                 pr: 7,
                                 primary: ['капитальному ремонту', 'очистн', 'изыскан', 'проектн', 'рабочая документация',
                                           'строительств', 'реконструкц'
                                          ],
                                 secondary: [],
                                 exclude: ['тепло', 'водоснаб', 'водозаборн', 'взу', 'бмк', 'блочно-модульной', 'ремонту помещени',
                                           'горячего водоснабжения', 'горячей воды', 'тепловых сетей', 'котельн', 'гидроуз', 'полигон'
                                          ]
                             },
                             {
                                 name: 'МинБлаг',
                                 pr: 9,
                                 primary: ['благоустройств', 'наружного освещения', 'шкафов управления наружным', 'дворовых территорий',
                                           'сезонного ледяного', 'парк', 'сквер', 'набережная', 'аллея', 'лесопарк', 'замена светильников',
                                           'детских игровых', 'детской площадки', 'игровой площадки', 'игровых площадок', 'модернизаци',
                                           'архитектурно-планировочной концепции', 'веломаршрут'
                                          ],
                                 secondary: [],
                                 exclude: ['по строительств', 'по капитальном', 'реконструкц', 'теплоснабж', 'сопровожд']
                             },
                             {
                                 name: 'МинГос',
                                 pr: 6,
                                 primary: ['информационных технологий', 'мультисервисн', 'центров обработки', 'центра обработки',
                                           'прогрессивный цод', 'системы управления', 'архивных документов', 'программно-аппаратного комплекса',
                                           'для нужд правительств', 'информационной безопасности', 'каналов связи', 'сканирования в центральных',
                                           'субд', 'межсетевого экранирования', 'технологий', 'информационн', 'единой инфраструктуры',
                                           'телефонии', 'криптографической'
                                          ],
                                 secondary: [],
                                 exclude: ['медицин', 'бюджет', 'социальн']
                             },
                             {
                                 name: 'МинОбр',
                                 pr: 5,
                                 primary: ['образовательных программ', 'образовательные программы', 'школьн', 'учебным предметам',
                                           'программировани', 'оснащению предметных кабинетов', 'реализации образовательных'
                                          ],
                                 secondary: [],
                                 exclude: ['по строительств', 'по капитальном', 'реконструкц', 'теплоснабж', 'благоустройств']
                             },
                             {
                                 name: 'МинСоц',
                                 pr: 5,
                                 primary: ['социальная защита', 'социальное обслуживание', 'социального обслуживания'],
                                 secondary: [],
                                 exclude: []
                             },
                             {
                                 name: 'МинЭкологии',
                                 pr: 5,
                                 primary: ['гидроузл', 'полигон', 'тбо', 'рекультиваци'],
                                 secondary: [],
                                 exclude: []
                             },
                             {
                                 name: 'МЭФ',
                                 pr: 4,
                                 primary: ['возобновляемой кредитной', 'невозобновляемой кредитной', 'бюджет', 'долговые обязательства',
                                           'кредитной линии', 'дефицита бюджета'
                                          ],
                                 secondary: [],
                                 exclude: []
                             },
                             {
                                 name: 'УправДелами',
                                 pr: 3,
                                 primary: ['бульвар строителей', 'административных зданий', 'замещающих государственные',
                                           'служащих московской области'
                                          ],
                                 secondary: [],
                                 exclude: []
                             }
                            ];
    // Стабильная сортировка по убыванию приоритета — порядок как в словаре бота.
    const GRBS_CATEGORIES_SORTED = GRBS_CATEGORIES.slice().sort((a, b) => b.pr - a.pr);

    let grbsBusy = false;

    try {
        if (typeof TABLE_LOCK_BUTTONS !== 'undefined' && Array.isArray(TABLE_LOCK_BUTTONS) &&
            !TABLE_LOCK_BUTTONS.includes('opz-btn-grbs')) {
            TABLE_LOCK_BUTTONS.push('opz-btn-grbs');
        }
    } catch (e) {}


    let grbsStale = false;

    function grbsGreeting() {
        const h = new Date().getHours();
        if (h >= 5 && h < 12) return 'Доброе утро!';
        if (h >= 12 && h < 18) return 'Добрый день!';
        if (h >= 18 && h < 23) return 'Добрый вечер!';
        return 'Доброй ночи!';
    }

    function grbsWeekdayDate(d) {
        return `${GRBS_WEEKDAYS[(d.getDay() + 6) % 7]} ${formatDate(d)}`;
    }

    function grbsCancelledWord(n) {
        return (n % 10 === 1 && n % 100 !== 11) ? 'отменён' : 'отменено';
    }

    function grbsPrice(value) {
        const n = Number(value);
        if (!isFinite(n)) return String(value ?? '—');
        if (n >= 1e9 && n <= 999999999999.99) {
            let s = (n / 1e9).toFixed(1);
            if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
            return s.replace('.', ',') + ' млрд.';
        }
        if (n >= 1e6 && n <= 999999999.99) return Math.floor(n / 1e6) + ' млн.';
        if (n >= 1e3 && n <= 999999.99) return Math.floor(n / 1e3) + ' тыс.';
        return formatMoney(n);
    }

    function grbsCategory(rawName) {
        const text = norm(rawName).toLowerCase();
        if (!text) return GRBS_UNCATEGORIZED;
        if (text.includes('охранные услуги')) {
            if (['административный', 'правительственный', 'управление делами'].some((k) => text.includes(k))) return 'УправДелами';
            if (['социальный', 'социальное обслуживание'].some((k) => text.includes(k))) return 'МинСоц';
            if (['школа', 'лицей', 'гимназия', 'образовательный'].some((k) => text.includes(k))) return 'МинОбр';
            if (text.includes('учреждения здравоохранения') && ['изыск', 'строительств'].some((k) => text.includes(k))) return 'МинСтрой';
        }
        for (const c of GRBS_CATEGORIES_SORTED) {
            if (c.exclude.some((k) => text.includes(k))) continue;
            if (c.primary.some((k) => text.includes(k)) || c.secondary.some((k) => text.includes(k))) return c.name;
        }
        return GRBS_UNCATEGORIZED;
    }

    function grbsRowPrice(tr, idx) {
        let cell = (idx.StartPrice !== undefined) ? tr.cells[idx.StartPrice] : null;
        const marker = tr.querySelector('span[id^="tradeLotStartPrice_"]');
        if (!cell && marker) cell = marker.closest('td');
        if (!cell) return null;
        let text = '';
        const stop = cell.querySelector('span[id^="tradeLotStartPrice_"]');
        if (stop) {
            for (const n of cell.childNodes) {
                if (n === stop) break;
                text += n.textContent || '';
            }
        } else {
            text = cell.textContent || '';
        }
        const m = text.replace(/\u00a0/g, ' ').match(/(\d[\d ]*(?:[.,]\d{1,2})?)/);
        if (!m) return null;
        const num = parseFloat(m[1].replace(/\s/g, '').replace(',', '.'));
        return isFinite(num) ? num : null;
    }

    function grbsParseRows(table) {
        if (!table) return [];
        const idx = getFieldIndexes(table);
        const trs = Array.from(table.querySelectorAll('tbody tr')).filter((tr) => tr.cells && tr.cells.length > 5);
        const out = [];
        trs.forEach((tr) => {
            const noticeCell = getCell(tr, idx[FIELD.NotificationNumber]);
            let notice = '';
            if (noticeCell) {
                const link = noticeCell.querySelector('[id^="auctionNumberLink"]');
                if (link) notice = norm(link.textContent);
                if (!notice) {
                    const m = (noticeCell.textContent || '').match(/\d{10,}/);
                    if (m) notice = m[0];
                }
            }
            if (!notice) return;
            const nameCell = getCell(tr, idx[FIELD.PurchaseName]);
            const nameNode = nameCell ? nameCell.querySelector('.PurchaseName_collapsible') : null;
            const amountCell = getCell(tr, idx[FIELD.ApplicationAmount]);
            let apps = '';
            if (amountCell) {
                const node = amountCell.querySelector('[id^="applicationAmount"]');
                if (node) apps = norm(node.textContent);
                if (!apps) {
                    const m = (amountCell.textContent || '').match(/(\d+)\s*\/\s*\d+/);
                    if (m) apps = m[1];
                }
            }
            const appsNum = parseInt(String(apps).split('/')[0].trim(), 10);
            const lotState = getCellText(getCell(tr, idx[FIELD.LotStateString]));
            out.push({
                notice,
                nameRaw: norm(nameNode ? nameNode.textContent : getCellText(nameCell)),
                end: parseDateTime(getCell(tr, idx[FIELD.ApplicationEndDate])),
                lotState,
                cancelled: /отмен/i.test(lotState),
                apps: isFinite(appsNum) ? appsNum : 0,
                price: grbsRowPrice(tr, idx)
            });
        });
        return out;
    }

    function grbsItemLine(r) {
        return `${escapeHtml(r.nameRaw)}<br><b>${escapeHtml(grbsPrice(r.price))} руб. (ЕИС № ${escapeHtml(r.notice)})</b>`;
    }

    function grbsCancelledSuffix(count, withNote) {
        if (!(count > 0)) return '';
        return `, ${count} ${grbsCancelledWord(count)}${withNote ? ' (после фильтрации по статусу)' : ''}`;
    }

    function grbsBuildMorning(rows, today, plus2) {
        const todayKey = formatDate(today);
        const plus2Key = formatDate(plus2);
        const tAll = rows.filter((r) => r.end && r.end.date === todayKey);
        const tCancelled = tAll.filter((r) => r.cancelled).length;
        const tActive = tAll.filter((r) => !r.cancelled);
        const tZero = tActive.filter((r) => r.apps === 0);
        const greeting = grbsGreeting();
        let part1;
        if (!tActive.length) {
            part1 = `${greeting}<br>На сегодня ${todayKey} - ОПЗ нет${grbsCancelledSuffix(tCancelled, true)}.`;
        } else if (!tZero.length) {
            part1 = `${greeting}<br>На сегодня ${todayKey} - ${tActive.length} ОПЗ${grbsCancelledSuffix(tCancelled, false)}, заявки поданы.`;
        } else {
            const plural = tZero.length > 1 ? 'Не состоялись:' : 'Не состоялся:';
            const details = tZero.map((r) => `• ${grbsItemLine(r)}`).join('<br>');
            part1 = `${greeting}<br>На сегодня ${todayKey} - ${tActive.length} ОПЗ${grbsCancelledSuffix(tCancelled, false)}, по ${tZero.length} заявки не поданы.` +
                `<br><br><b>${plural}</b><br>${details}`;
        }
        const pAll = rows.filter((r) => r.end && r.end.date === plus2Key);
        const pCancelled = pAll.filter((r) => r.cancelled).length;
        const pActive = pAll.filter((r) => !r.cancelled);
        const pZero = pActive.filter((r) => r.apps === 0).length;
        const pDate = grbsWeekdayDate(plus2);
        let part2;
        if (!pActive.length) {
            part2 = `На ${pDate} - ОПЗ нет${grbsCancelledSuffix(pCancelled, true)}.`;
        } else if (!pZero) {
            part2 = `На ${pDate} - ${pActive.length} ОПЗ${grbsCancelledSuffix(pCancelled, false)}, заявки поданы.`;
        } else {
            part2 = `На ${pDate} - ${pActive.length} ОПЗ${grbsCancelledSuffix(pCancelled, false)}, по ${pZero} заявки не поданы.`;
        }
        return part1 + '<br><br>' + part2;
    }

    function grbsBuildCategorized(rows, targetKey, baseHeader, kind, badge) {
        const list = rows.filter((r) => !r.cancelled && r.end && r.end.date === targetKey && r.apps === 0);
        if (!list.length) {
            return [{
                kind,
                badge,
                cat: '',
                count: 0,
                html: baseHeader + '<br>Закупки отсутствуют 💪🏻!'
            }];
        }
        const groups = new Map();
        list.forEach((r) => {
            const cat = grbsCategory(r.nameRaw);
            if (!groups.has(cat)) groups.set(cat, []);
            groups.get(cat).push(r);
        });
        return Array.from(groups.keys()).sort().map((cat) => {
            const items = groups.get(cat);
            const useNum = items.length > 1;
            const lines = items.map((r, i) => useNum ? `${i + 1}) ${grbsItemLine(r)}` : grbsItemLine(r));
            return {
                kind,
                badge,
                cat,
                count: items.length,
                html: baseHeader + `<br><b>${escapeHtml(cat)}</b><br><br>` + lines.join('<br><br>')
            };
        });
    }

    function grbsLoadingHtml(step) {
        return `<div class="opz-grbs-load">
<div class="opz-grbs-spin"></div>
<div class="opz-grbs-step" id="opz-grbs-step">${escapeHtml(step)}</div>
<div class="opz-grbs-sub">Фильтрую таблицу одним запросом и собираю сводку. Таблица вернётся в исходное состояние.</div>
</div>`;
    }

    function grbsSetStep(win, text) {
        const el = win.querySelector('#opz-grbs-step');
        if (el) el.textContent = text;
    }

    function grbsHolidayNoteText() {
        const custom = loadCustomHolidays().length;
        const base = 'Учитываются все праздничные дни - официальные и ваши, добавленные в "Праздничные даты".';
        const warn = holidayStatusText();
        return warn ? base + ' ⚠ ' + warn : base;
    }

    function grbsRefreshHolidayNote() {
        const win = document.getElementById('opz-grbs-window');
        if (!win) return;
        const note = win.querySelector('#opz-grbs-holiday-note');
        if (note) note.textContent = grbsHolidayNoteText();
        const stale = win.querySelector('#opz-grbs-stale');
        if (stale) stale.hidden = !grbsStale;
        const refresh = win.querySelector('#opz-grbs-refresh');
        if (refresh) refresh.classList.toggle('is-stale', grbsStale);
    }

    function grbsRender(win, blocks, meta) {
        grbsStale = false;
        let html = `<div class="opz-grbs-bar">
<span class="opz-grbs-chip k-today">Сегодня <b>${escapeHtml(formatDate(meta.today))}</b></span>
<span class="opz-grbs-chip k-urgent">+2 р.д. <b>${escapeHtml(formatDate(meta.plus2))}</b></span>
<span class="opz-grbs-chip k-warn">+7 дн. <b>${escapeHtml(formatDate(meta.plus7))}</b></span>
<span class="opz-grbs-stale" id="opz-grbs-stale" hidden>Праздники изменены - обновите сводку</span>
<span class="opz-grbs-actions">
<button class="opz-grbs-holidays" id="opz-grbs-holidays" type="button" title="Праздничные даты - официальные и добавленные вручную">📅 Праздники</button>
<button class="opz-grbs-refresh" id="opz-grbs-refresh" type="button" title="Пересобрать сводку">🔄 Обновить</button>
</span>
</div>
<div class="opz-grbs-note-holidays" id="opz-grbs-holiday-note"></div>
<div class="opz-grbs-scroll">`;
        if (meta.rows >= 100) {
            html += `<div class="opz-grbs-note">Получено 100 строк - это предел страницы. Если закупок больше, часть могла не попасть в сводку.</div>`;
        }
        blocks.forEach((b, i) => {
            html += `<div class="opz-grbs-block k-${b.kind}">
<div class="opz-grbs-body" contenteditable="true" spellcheck="false">${b.html}</div>
<div class="opz-grbs-head">
<button class="opz-grbs-copy" type="button" data-idx="${i}" title="Скопировать">Скопировать</button>
</div>
</div>`;
        });
        html += '</div>';
        win.querySelector('.opz-window-content').innerHTML = html;
        win.querySelectorAll('.opz-grbs-copy').forEach((btn) => {
            btn.addEventListener('click', () => {
                const body = btn.closest('.opz-grbs-block').querySelector('.opz-grbs-body');
                copyHtml(body, btn);
            });
        });
        const holidaysBtn = win.querySelector('#opz-grbs-holidays');
        if (holidaysBtn) holidaysBtn.addEventListener('click', () => showHolidaysWindow());
        const refresh = win.querySelector('#opz-grbs-refresh');
        if (refresh) refresh.addEventListener('click', () => grbsRun());
        grbsRefreshHolidayNote();
    }

    async function grbsWaitStable(maxMs = 9000) {
        let last = '',
            stable = 0;
        const started = Date.now();
        while (Date.now() - started < maxMs) {
            const sig = getTableSignature();
            if (sig && sig === last) {
                stable++;
                if (stable >= 2) return;
            } else {
                last = sig;
                stable = 0;
            }
            await sleep(400);
        }
    }

    async function grbsRun() {
        if (grbsBusy) return;
        grbsBusy = true;
        const win = showWindow('opz-grbs-window', 'Пуш по ГРБС', grbsLoadingHtml('Подготавливаю фильтр…'), {
            noCopy: true
        });
        const got = (typeof waitTableLock === 'function') ? await waitTableLock('grbs') : true;
        if (!got) {
            win.querySelector('.opz-window-content').innerHTML =
                '<div class="opz-grbs-err">Таблица занята другой операцией (ОПЗ / Калькулятор / Уведомления). Повторите через несколько секунд.</div>';
            grbsBusy = false;
            return;
        }
        try {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            grbsSetStep(win, 'Загружаю производственный календарь…');
            const holidaySets = buildHolidayCalcSets(await loadHolidays());
            const plus2 = workday(today, 2, holidaySets);
            const plus7 = new Date(today);
            plus7.setDate(plus7.getDate() + 7);
            const rangeEnd = plus2.getTime() > plus7.getTime() ? plus2 : plus7;

            const clear = document.querySelector('#ClearFilterButton') || document.querySelector('input[type="reset"].btn_clear');
            if (clear) {
                await waitForTableUpdate(clear, 20000);
            }
            clearDateInput('PublishDateFrom');
            clearDateInput('PublishDateTo');
            grbsSetStep(win, 'Выставляю статусы и диапазоны…');
            setLotStates(GRBS_STATUS_VALUES);
            setDateInput('ApplicationEndDateFrom', today);
            setDateInput('ApplicationEndDateTo', rangeEnd);
            await sleep(300);

            const search = document.querySelector('.searchButton') || document.querySelector('input[type="submit"][value="Найти"]');
            if (!search) throw new Error('Не найдена кнопка «Найти».');
            grbsSetStep(win, 'Ищу закупки…');
            const started = Date.now();
            await waitForTableUpdate(search);
            await ensureTableSize100();
            await grbsWaitStable();

            const table = getTable();
            const rows = grbsParseRows(table);
            grbsSetStep(win, 'Сортирую по ГРБС…');
            const headerWarn = `<b>⚠️ВНИМАНИЕ⚠️</b><br><br>Не поданы заявки на торги<br>На <b>${escapeHtml(grbsWeekdayDate(plus7))}</b> окончание срока подачи<br>`;
            const headerUrgent = `<b>‼️СРОЧНО‼️</b><br><br>Не поданы заявки на торги<br>На <b>${escapeHtml(grbsWeekdayDate(plus2))}</b> окончание срока подачи<br>`;
            const blocks = [{
                kind: 'morning',
                badge: grbsGreeting().replace('!', ''),
                cat: '',
                count: 0,
                html: grbsBuildMorning(rows, today, plus2)
            }];
            grbsBuildCategorized(rows, formatDate(plus2), headerUrgent, 'urgent', 'СРОЧНО').forEach((b) => blocks.push(b));
            grbsBuildCategorized(rows, formatDate(plus7), headerWarn, 'warn', 'ВНИМАНИЕ').forEach((b) => blocks.push(b));

            grbsRender(win, blocks, {
                today,
                plus2,
                plus7,
                rows: rows.length
            });
            const elapsed = Date.now() - started;

            if (clear) {
                await waitForTableUpdate(clear, 20000);
                await sleep(500);
            }
            if (table && isTablePage()) notifySearchResult(rows.length, elapsed);
        } catch (e) {
            console.error('[ГРБС]', e);
            const content = win.querySelector('.opz-window-content');
            if (content) content.innerHTML = `<div class="opz-grbs-err"><b>Ошибка:</b> ${escapeHtml(e.message || e)}</div>`;
        } finally {
            if (typeof releaseTableLock === 'function') releaseTableLock('grbs');
            grbsBusy = false;
            if (isTablePage()) {
                collectInfo();
                renderInfo();
            }
            if (typeof syncPanelWindowButtons === 'function') syncPanelWindowButtons();
        }
    }

    function onGrbsClick() {
        return grbsRun();
    }

    // ============ НАБЛЮДАТЕЛЬ ЗА ТАБЛИЦЕЙ ============
    let opzTableObserver = null;
    let opzTableObservedEl = null;
    let opzTableDebounce = null;
    let opzTableSlowTimer = null;

    // Площадка дописывает суммы единиц в тот же span. Если копий несколько — оставляем первую.
    const tradeLotPriceSelector = 'span[id^="tradeLotStartPrice_"]';
    function dedupeTradeLotPrices(spans = document.querySelectorAll(tradeLotPriceSelector)) {
        spans.forEach((span) => {
            const html = span.innerHTML;
            if (!/<br/i.test(html)) return;
            const parts = html.split(/<br\s*\/?>\s*<br\s*\/?>/i);
            const head = parts.shift() || '';
            const strip = (s) => norm(s.replace(/<[^>]*>/g, ''));
            const entries = parts.filter((p) => strip(p));
            const seen = new Set();
            const uniq = [];
            entries.forEach((p) => {
                const key = strip(p);
                if (seen.has(key)) return;
                seen.add(key);
                uniq.push(p);
            });
            if (uniq.length === entries.length) return;
            span.innerHTML = head + (uniq.length ? '<br><br>' + uniq.join('<br><br>') : '');
        });
    }

    function setupTableObserver() {
        if (!isTablePage()) return;
        const table = getTable();
        if (!table) return;

        // Медленный опрос: обновляет «Осталось» и снимает дубли. Только когда таблица свободна.
        if (!opzTableSlowTimer) {
            opzTableSlowTimer = setInterval(() => {
                if (!isTablePage() || isTableAutomationBusy()) return;
                const t = getTable();
                if (!t) return;
                dedupeTradeLotPrices();
                collectInfo();
                renderInfo();
            }, 30000);
        }

        if (opzTableObserver && opzTableObservedEl === table && document.contains(table)) return;
        if (opzTableObserver) {
            try { opzTableObserver.disconnect(); } catch (e) {}
        }
        opzTableObservedEl = table;

        opzTableObserver = new MutationObserver((records) => {
            // Суммы могут прийти после dataBound, в том числе во время сброса фильтров.
            const prices = new Set();
            for (const record of records) {
                const target = record.type === 'characterData' ? record.target.parentElement : record.target;
                const price = target?.closest(tradeLotPriceSelector);
                if (price) prices.add(price);
                for (const node of record.addedNodes) {
                    if (node.nodeType !== 1) continue;
                    if (node.matches(tradeLotPriceSelector)) prices.add(node);
                    else if (!price && node.childElementCount) {
                        node.querySelectorAll(tradeLotPriceSelector).forEach(span => prices.add(span));
                    }
                }
            }
            if (prices.size) dedupeTradeLotPrices(prices);

            if (isTableAutomationBusy()) return; // идёт фильтрация — не собираем мусор
            let rowsChanged = false;
            for (const r of records) {
                if (r.type !== 'childList') continue;
                const nodes = Array.from(r.addedNodes).concat(Array.from(r.removedNodes));
                if (nodes.some((n) => n.nodeType === 1 &&
                               (n.tagName === 'TR' || n.tagName === 'TBODY' ||
                                (n.querySelector && n.querySelector('tr'))))) {
                    rowsChanged = true;
                    break;
                }
            }
            if (!rowsChanged) return;
            if (opzTableDebounce) clearTimeout(opzTableDebounce);
            opzTableDebounce = setTimeout(() => {
                opzTableDebounce = null;
                if (!isTablePage() || isTableAutomationBusy()) return;
                const t = getTable();
                if (!t) return;
                dedupeTradeLotPrices();
                collectInfo();
                renderInfo();
            }, 900);
        });

        opzTableObserver.observe(table, { childList: true, characterData: true, subtree: true });
    }


    // ============ ЧЕККО ============
    const CHECKO_URL = 'https://checko.ru/';
    // Ячейка «Участник закупки» отличается по типам протоколов:
    // вторые части — tr.applicationTR td[ng-if="visibilityConfig.isSupplierName"];
    // итоги аукциона — td.supplier-info-col (без applicationTR и без ng-if).
    const CHECKO_TD_SEL = [
        'tr.applicationTR td[ng-if="visibilityConfig.isSupplierName"]',
        'td[ng-if*="visibilityConfig.isSupplierName"]',
        'td.supplier-info-col'
    ].join(',');
    // Общий сборщик для Чекко и Недостоверки. Запасной якорь — span с ИНН
    // (есть во всех шаблонах протоколов), через него ловим прочие типы протоколов.
    function opzSupplierCells() {
        const set = new Set();
        document.querySelectorAll(CHECKO_TD_SEL).forEach((td) => set.add(td));
        document.querySelectorAll('span[ng-if*="application.SupplierInn"]').forEach((el) => {
            const td = el.closest('td');
            if (td) set.add(td);
        });
        return Array.from(set).filter((td) => !isProtocolCommissionCell(td));
    }
    function checkoLinkHtml(cls, title) {
        return `<a class="${cls}" href="${CHECKO_URL}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(title || 'Открыть checko.ru в новой вкладке')}">🔎 Чекко</a>`;
    }
    function attachCheckoButton(td) {
        if (!td || td.querySelector('.opz-checko-wrap')) return;
        const wrap = document.createElement('span');
        wrap.className = 'opz-checko-wrap';
        wrap.innerHTML = checkoLinkHtml('opz-checko-badge');
        const link = wrap.firstChild;
        link.addEventListener('click', (e) => e.stopPropagation());
        const nd = td.querySelector('.opz-nd-wrap');
        if (nd) td.insertBefore(wrap, nd);
        else td.appendChild(wrap);
    }
    // Не зависит от загрузки реестра НД: кнопка есть в каждой заявке всегда.
    function scanCheckoButtons() {
        if (!isApp504Page()) return;
        opzSupplierCells().forEach(attachCheckoButton);
    }

    // ============ НЕДОСТОВЕРНЫЕ ДАННЫЕ (ФАС / СПб) ============
    const ND_STATUS_URL = 'https://raw.githubusercontent.com/Antoz1/reestr-data/refs/heads/main/status.json';
    const ND_DATA_URL   = 'https://raw.githubusercontent.com/Antoz1/reestr-data/refs/heads/main/data.json';
    const ND_DATA_KEY   = 'opz_nd_data_v1';
    const ND_CHECK_KEY  = 'opz_nd_lastcheck_v1';
    // Селектор ячейки участника — общий с Чекко: opzSupplierCells().
    const ND_FORM_STOP  = new Set(['ооо','оао','зао','пао','ао','ано','ип','кфх','нао','тсж','фгуп','гуп','муп','гбу','мбу','мау','мку','чоо','чооп']);
    const ND_REG_LABEL  = { fas: 'ФАС России', spb: 'Закупки СПб' };
    const ND_TYPE_LABEL = { red: 'Обнаружен ИНН', yin: 'Обнаружен ИНН (СПб)', yn: 'По наименованию' };
    const ND_TYPE_RANK  = { red: 0, yin: 1, yn: 2 };


    // Состояние модуля
    const ndState = {
        data: null,          // {version, total, records}
        byInn: new Map(),
        byName: new Map(),
        byPerson: new Map(),
        updating: false,
        error: null,
        open: null,          // {name, inn} текущего открытого окна
        current: [],         // матчи открытого окна
        win: null
    };

    // ---- утилиты ----
    function ndNameKey(s) {
        if (!s) return '';
        return String(s).toLowerCase()
            .replace(/ё/g, 'е')
            .replace(/[«»„“”"'`]/g, ' ')
            .replace(/\u00a0/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    // Ключ «фамилия|инициалы» для ИП/физлиц; null — не человек
    function ndPersonKey(raw) {
        let s = ndNameKey(raw)
        .replace(/^(?:индивидуальный предприниматель|ип|глава крестьянского фермерского хозяйства|глава кфх|кфх)\s+/, '');
        const t = s.split(' ').filter(Boolean);
        if (t.length < 2 || t.length > 4) return null;
        const sur = t[0];
        if (!/^[а-я-]{2,}$/.test(sur) || ND_FORM_STOP.has(sur)) return null;
        const rest = t.slice(1);
        let ini = null;
        if (rest.length === 1 && /^[а-я]\.?[а-я]\.?$/.test(rest[0])) {
            const core = rest[0].replace(/\./g, '');
            ini = [core[0], core[1]];
        } else if (rest.length === 2 && rest.every(x => /^[а-я]\.?$/.test(x))) {
            ini = rest.map(x => x[0]);
        } else if (rest.length === 2 && rest.every(x => /^[а-я-]{2,}$/.test(x))) {
            ini = rest.map(x => x[0]);
        }
        return ini ? sur + '|' + ini.join('') : null;
    }

    function ndPush(map, key, rec) {
        if (!key) return;
        const a = map.get(key);
        if (a) a.push(rec); else map.set(key, [rec]);
    }

    function ndBuildIndexes() {
        ndState.byInn.clear(); ndState.byName.clear(); ndState.byPerson.clear();
        if (!ndState.data) return;
        for (const rec of ndState.data.records) {
            rec._inn = String(rec.inn || '').trim();
            if (/^\d{10}(\d{2})?$/.test(rec._inn)) ndPush(ndState.byInn, rec._inn, rec);
            ndPush(ndState.byName, ndNameKey(rec.organization), rec);
            ndPush(ndState.byPerson, ndPersonKey(rec.organization), rec);
        }
    }

    // Схлопывание одинаковых записей: registry+inn+organization+document+subject → одна карточка, номера объединяются
    function ndFindMatches(name, inn) {
        const picked = [], seen = new Set();
        const add = (rec, type) => { if (!seen.has(rec)) { seen.add(rec); picked.push({ rec, type }); } };
        if (inn) {
            for (const r of ndState.byInn.get(inn) || []) add(r, r.registry === 'fas' ? 'red' : 'yin');
        }
        for (const r of ndState.byName.get(ndNameKey(name)) || []) add(r, 'yn');
        const pk = ndPersonKey(name);
        if (pk) for (const r of ndState.byPerson.get(pk) || []) add(r, 'yn');

        const groups = new Map();
        for (const { rec, type } of picked) {
            const key = [rec.registry, rec._inn, ndNameKey(rec.organization), rec.document || '', rec.subject || ''].join('\u0001');
            let g = groups.get(key);
            if (!g) {
                g = { organization: rec.organization, inn: rec._inn, registry: rec.registry,
                     document: rec.document, subject: rec.subject, numbers: [], _set: new Set(), type };
                groups.set(key, g);
            }
            for (const n of rec.numbers || []) {
                const s = String(n).trim();
                if (s && !g._set.has(s)) { g._set.add(s); g.numbers.push(s); }
            }
        }
        const out = [...groups.values()];
        out.forEach(g => delete g._set);
        out.sort((a, b) => ND_TYPE_RANK[a.type] - ND_TYPE_RANK[b.type]);
        return out;
    }

    function ndNoticeUrl(n) {
        if (/^\d{19}$/.test(n)) return 'https://zakupki.gov.ru/epz/order/notice/ok20/view/common-info.html?regNumber=' + n;
        if (/^\d{11}$/.test(n)) return 'https://zakupki.gov.ru/epz/order/notice/notice223/common-info.html?regNumber=' + n;
        return null;
    }

    function fetchRegistryJson(url) {
        if (typeof GM_xmlhttpRequest === 'function') {
            return new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'GET', url, timeout: 30000,
                    onload: r => {
                        if (r.status >= 200 && r.status < 300) {
                            try { resolve(JSON.parse(r.responseText)); } catch (e) { reject(e); }
                        } else reject(new Error('HTTP ' + r.status));
                    },
                    onerror: () => reject(new Error('сеть недоступна')),
                    ontimeout: () => reject(new Error('таймаут'))
                });
            });
        }
        return fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    }

    function ndFmtVersion(iso) {
        const d = new Date(iso);
        if (isNaN(d)) return String(iso || '—');
        const p = x => String(x).padStart(2, '0');
        return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    // ---- кэш и обновление ----
    async function ndEnsureData(force) {
        if (ndState.updating) return;
        const cached = ndState.data;
        const last = readStorage(ND_CHECK_KEY);
        const sameDay = last && new Date(Number(last)).toDateString() === new Date().toDateString();
        if (!force && cached && sameDay) return;

        ndState.updating = true; ndState.error = null; ndRefreshToolbar();
        try {
            const status = await fetchRegistryJson(ND_STATUS_URL + '?_=' + Date.now());
            const ver = status && status.last_run;
            if (cached && !ver) throw new Error('В status.json отсутствует last_run');
            if (!cached || ver !== cached.version) {
                const data = await fetchRegistryJson(ND_DATA_URL + '?_=' + Date.now());
                if (!data || !Array.isArray(data.records)) throw new Error('некорректный data.json');
                const pack = {
                    version: (data.meta && data.meta.generated_at) || ver || String(Date.now()),
                    total: (data.meta && data.meta.total) || data.records.length,
                    records: data.records
                };
                writeStorage(ND_DATA_KEY, JSON.stringify(pack));
                ndState.data = pack;
                ndBuildIndexes();
                scanNdApplications(true);
                console.info('[ND] реестр обновлён:', pack.version, 'записей:', pack.total);
            }
            writeStorage(ND_CHECK_KEY, String(Date.now()));
        } catch (e) {
            // После неудачного ручного обновления разрешаем повторную проверку сегодня.
            if (sameDay) writeStorage(ND_CHECK_KEY, '0');
            ndState.error = String((e && e.message) || e);
            console.warn('[ND] обновление не удалось, работаем на кэше:', ndState.error);
        } finally {
            ndState.updating = false;
            ndRefreshToolbar();
            if (ndState.open) ndFillWindow();
        }
    }

    function ndLoadCache() {
        try {
            const obj = readJson(ND_DATA_KEY, null, { allowObject: true });
            if (obj && Array.isArray(obj.records) && obj.records.length) {
                ndState.data = obj;
                ndBuildIndexes();
            }
        } catch (e) {}
    }

    // ---- DOM: извлечение участника и вставка метки ----
    function ndExtractParticipant(td) {
        let name = '';
        for (const n of td.childNodes) if (n.nodeType === 3) name += ' ' + n.textContent;
        name = name.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
        const m = (td.textContent || '').match(/ИНН\s*[:№]?\s*(\d{10}|\d{12})(?!\d)/i);
        return { name, inn: m ? m[1] : null };
    }

    function scanNdApplications(force) {
        if (!isApp504Page() || !ndState.data) return;
        const ver = ndState.data.version;
        opzSupplierCells().forEach(td => {
            const done = td.getAttribute('data-opz-nd-ver');
            if (!force && done === ver) return;
            td.querySelectorAll('.opz-nd-wrap').forEach(n => n.remove());
            td.setAttribute('data-opz-nd-ver', ver);
            const p = ndExtractParticipant(td);
            if (!p.name && !p.inn) return;
            const matches = ndFindMatches(p.name, p.inn);
            if (!matches.length) return;
            const wrap = document.createElement('span');
            wrap.className = 'opz-nd-wrap';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'opz-nd-badge ' + (matches.some(m => m.type === 'red') ? 'opz-nd-badge--red' : 'opz-nd-badge--yellow');
            btn.textContent = '⚠ Недостоверка · ' + matches.length;
            btn.title = 'Найдены недостоверные сведения (ФАС/СПб)';
            btn.addEventListener('click', () => ndOpenWindow(p));
            wrap.appendChild(btn);
            td.appendChild(wrap);
        });
    }

    // ---- окно ----
    function ndOpenWindow(p) {
        ndState.open = p;
        ndState.win = showWindow('opz-nd-window', 'Недостоверные данные', ndWindowHtml(), { noCopy: true });
        ndBindWindow();
        ndFillWindow();
    }

    const ND_FAS_URL = 'https://fas.gov.ru/pages/reestr_kompanij_nedostoverno';
    const ND_SPB_URL = 'https://gz-spb.ru/content/3279/inaccurate-info';
    const ND_SOURCES_HTML = `<div class="opz-nd-sources">Данные собраны из реестров недостоверных сведений ` +
`<a href="${ND_FAS_URL}" target="_blank" rel="noopener noreferrer">ФАС России</a> и ` +
`<a href="${ND_SPB_URL}" target="_blank" rel="noopener noreferrer">Закупки Петербурга</a>.</div>`;
    function ndWindowHtml() {
        return `<div class="opz-nd-body">
<div class="opz-nd-left">
<div class="opz-nd-toolbar">
<span class="opz-nd-fresh" id="opz-nd-fresh"></span>
<button class="opz-nd-refresh" id="opz-nd-refresh" type="button" title="Принудительно проверить и обновить кэш реестра">🔄 Обновить</button>
</div>
${ND_SOURCES_HTML}
<div class="opz-nd-cards" id="opz-nd-cards"></div>
</div>
<div class="opz-nd-right" id="opz-nd-right"></div>
</div>`;
    }

    function ndBindWindow() {
        const win = ndState.win;
        if (!win) return;
        const btn = win.querySelector('#opz-nd-refresh');
        if (btn) btn.addEventListener('click', async () => {
            await ndEnsureData(true);
            if (ndState.error && ndState.data) notifyClippy('cached');
        });
    }

    function ndRefreshToolbar() {
        const win = ndState.win;
        if (!win) return;
        const fresh = win.querySelector('#opz-nd-fresh');
        const btn = win.querySelector('#opz-nd-refresh');
        if (!fresh) return;
        let t = ndState.data ? ('Обновлено ' + ndFmtVersion(ndState.data.version) + ' · ' + ndState.data.total + ' записей') : 'нет данных';
        if (ndState.updating) t += ' · обновление…';
        else if (ndState.error) t += ' · ⚠ ' + ndState.error;
        fresh.textContent = t;
        if (btn) btn.disabled = ndState.updating;
    }

    function ndFillWindow() {
        const win = ndState.win;
        if (!win || !ndState.open) return;
        const cards = win.querySelector('#opz-nd-cards');
        const right = win.querySelector('#opz-nd-right');
        if (!cards || !right) return;
        cards.innerHTML = ''; right.innerHTML = '';
        const matches = ndFindMatches(ndState.open.name, ndState.open.inn);
        ndState.current = matches;
        if (!matches.length) {
            cards.innerHTML = '<div class="opz-nd-empty">Совпадений не найдено</div>';
            right.innerHTML = '<div class="opz-nd-empty">—</div>';
            ndRefreshToolbar();
            return;
        }
        matches.forEach((m, i) => {
            const card = document.createElement('div');
            card.className = 'opz-nd-card ' + (m.type === 'red' ? 'opz-nd-card--red' : 'opz-nd-card--yellow');
            card.innerHTML = `<div class="opz-nd-card-name">${escapeHtml(m.organization)}</div>
            <div class="opz-nd-card-meta">ИНН ${escapeHtml(m.inn || '—')} · ${escapeHtml(ND_REG_LABEL[m.registry] || m.registry)}</div>
            <div class="opz-nd-card-type">${escapeHtml(ND_TYPE_LABEL[m.type])}</div>`;
            card.addEventListener('click', () => ndSelectCard(i));
            cards.appendChild(card);
        });
        ndSelectCard(0);
        ndRefreshToolbar();
    }

    function ndSelectCard(i) {
        const win = ndState.win;
        if (!win) return;
        win.querySelectorAll('.opz-nd-card').forEach((c, j) => c.classList.toggle('sel', j === i));
        ndRenderDetails(ndState.current[i]);
    }

    function ndField(label, valueHtml) {
        return `<div class="opz-nd-field"><div class="opz-nd-label">${escapeHtml(label)}</div><div class="opz-nd-value">${valueHtml}</div></div>`;
    }

    function ndClean(v) {
        const s = String(v ?? '').trim();
        return (s && s !== '-') ? s : '—';
    }

    function ndRenderDetails(m) {
        const right = ndState.win && ndState.win.querySelector('#opz-nd-right');
        if (!right || !m) return;
        let numsHtml = '';
        if (m.numbers && m.numbers.length) {
            numsHtml = m.numbers.map(n => {
                const u = ndNoticeUrl(n);
                if (u) {
                    const title = /^\d{19}$/.test(n) ? 'Открыть извещение в 44-ФЗ (ЕИС)' : 'Открыть извещение в 223-ФЗ (ЕИС)';
                    return `<a class="opz-nd-num" href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer" title="${title}">${escapeHtml(n)}</a>`;
                }
                return `<span class="opz-nd-num">${escapeHtml(n)}</span>`;
            }).join('');
        } else numsHtml = '—';

        right.innerHTML =
            ndField('Наименование', escapeHtml(ndClean(m.organization))) +
            ndField('ИНН', escapeHtml(ndClean(m.inn)) + ' ' + checkoLinkHtml('opz-nd-checko')) +
            ndField('Реестр', escapeHtml(ND_REG_LABEL[m.registry] || m.registry)) +
            ndField('Способ обнаружения', escapeHtml(ND_TYPE_LABEL[m.type])) +
            ndField('Реквизиты договора', escapeHtml(ndClean(m.document))) +
            ndField('Предмет договора', escapeHtml(ndClean(m.subject))) +
            ndField('Предоставил в закупках', numsHtml);
        right.scrollTop = 0;
    }

    // ---- точка входа ----
    function initNdRegistry() {
        if (!isApp504Page()) return;
        ndLoadCache();
        scanNdApplications();
        ndEnsureData(false);
    }
    // ============ ИНИЦИАЛИЗАЦИЯ ============
    const PAGE_REFRESH_MS = 1000;

    function initPanel() {
        migrateStoredPurchaseNames();
        createPanel();
        applyUpgradeCss();
        applyFontSize();
        renderInfo();
        try {
            PetrovichClippy.init({ injectStyles, pageWin });
        } catch (error) {
            console.warn('[PetrovichAI] Скрепыш не запущен', error);
        }
        ensureApp504Enhancements();
    }

    function onTableNavChange() {
        updatePanelVisibility();
        applyUpgradeCss();
        applyFontSize();
        if (!isTablePage()) return;
        autoSetTableSize100('nav');
    }

    function refreshPage() {
        updatePanelVisibility();
        if (isTablePage()) {
            setupTableObserver();
            autoSetTableSize100('tick');
        }
        if (isApp504Page()) ensureApp504Enhancements();
    }

    function bindPageEvents() {
        pageWin.addEventListener('popstate', onTableNavChange);
        pageWin.addEventListener('hashchange', onTableNavChange);

        pageWin.addEventListener('resize', () => {
            document.querySelectorAll('.opz-window.open').forEach(clampWindow);
        });

        setInterval(refreshPage, PAGE_REFRESH_MS);
    }

    async function init() {
        // Проверка iframe (через pageWin)
        try {
            if (pageWin.self !== pageWin.top) return;
        } catch (e) {
            if (window.self !== window.top) return;
        }

        initStyles();
        ensureRejections();

        if (!isLkPage()) return;
        initPanel();

        if (isTablePage()) autoSetTableSize100('init');
        if (isParticipantPage()) initParticipantInvolvement();
        bindPageEvents();

        try {
            pageWin.__opzNameFilters = window.__opzNameFilters;
            pageWin.__opzHolidays = window.__opzHolidays;
        } catch (e) {}

        // При запуске через @require метаданные Tampermonkey относятся к DEV.
        const SCRIPT_VERSION = '0.3.7';
        console.info(`Петрович v${SCRIPT_VERSION} успешно загружен.`);
    }

    // ============ ВСТРОЕННЫЕ РЕСУРСЫ ============

    const MAIN_CSS = `
/* === 01. Общие переменные === */

:root {
    --opz-shadow-color: #4b4b4b;
    --opz-border-color: #e0e2e7;
    --opz-warning: #b26a00;
    --opz-success: #4caf50;
    --opz-accent: #00a1f4;
    --opz-color-bg: #fff;
    --opz-bg-title: #eff0f2;
    --opz-petrovich-btn-bg: #0077ff;
    --opz-border-radius-1: 10px;
    --opz-border-radius-2: 5px;
    --opz-border-base: solid 1px var(--opz-border-color);
    --opz-font-color-main: #000;
    --opz-font-color-hint: #9aa0a6;
    --opz-font-color-btn: #fff;
}

/* === 02. Панель и настройки === */
#opz-panel {
    position: fixed;
    top: 5px;
    right: 0;
    width: 220px;
    z-index: 2147483645;
    display: flex;
    flex-direction: column;
    font:
        13px/1.4 -apple-system,
        BlinkMacSystemFont,
        "Segoe UI",
        Roboto,
        Arial,
        sans-serif;
    pointer-events: none;
    transition: transform 0.3s ease;
}
#opz-panel > * {
    pointer-events: auto;
}
#opz-panel.opz-panel-auto-hide {
    transform: translateX(calc(100% - 155px));
}

#opz-panel-menu {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    padding: 5px;
    border-style: solid;
    border-color: var(--opz-border-color);
    border-top-width: 1px;
    border-left-width: 1px;
    border-bottom-width: 0;
    border-right-width: 0;
    border-radius: 10px 0 0 0;
    background: var(--opz-bg-title);
    align-items: center;
    align-content: flex-start;
    justify-content: center;
}

.opz-menu-btn {
    padding: 2px 4px;
    min-width: 26px;
    border: 1px solid rgb(224 226 231);
    border-radius: var(--opz-border-radius-2);
    background: #ffffff;
    color: #20455b !important;
    font: inherit;
    font-size: 14px;
    flex: 0 0 auto;
    cursor: pointer;
    transition: transform 0.12s;
    white-space: nowrap;
    margin: 0;
}
.opz-menu-btn:disabled {
    opacity: 0.55;
    cursor: wait;
}

#opz-panel-settings {
    padding: 2px 6px;
    border-radius: var(--opz-border-radius-2);
    font-size: 14px;
}

#opz-panel-settings-popup {
    position: absolute;
    top: 0px;
    right: 223px;
    width: max-content;
    border-radius: 10px;
    background: var(--opz-color-bg);
    border: var(--opz-border-base);
    display: none;
    z-index: 2;
}
#opz-panel-settings-popup.open {
    display: block;
}
.opz-setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    border: var(--opz-border-base);
    margin: 5px;
    border-radius: var(--opz-border-radius-2);
    padding: 5px;
    font-size: 12px;
}
.opz-setting-row label {
    flex: 1;
}
.opz-setting-row input[type="range"] {
    width: 90px;
    cursor: pointer;
    padding: 6px 0;
    flex-shrink: 0;
}
#opz-fontsize-val {
    border-radius: var(--opz-border-radius-2);
    background: #eaf6fd;
    padding: 1px 4px;
}

/* === 03. Сводка закупок === */
.opz-info-row a.opz-rm-link {
    background: #c10a1a;
    font-size: 12px;
}

#opz-panel-info {
    max-height: calc(100vh - 220px);
    overflow-y: auto;
    padding: 2px 5px;
    border-style: solid;
    border-color: var(--opz-border-color);
    border-top-width: 0;
    border-bottom-width: 1px;
    border-left-width: 1px;
    border-right-width: 0;
    border-radius: 0 0 0 10px;
    background: var(--opz-color-bg);
}
.opz-info-updated {
    right: 5px;
    position: absolute;
    font-size: 10px;
    cursor: default;
}
.opz-info-section {
    margin-bottom: 5px;
}
.opz-info-section:last-child {
    margin-bottom: 0;
}
.opz-info-section-title {
    font-weight: 700;
    margin-bottom: 4px;
    cursor: default;
}
.opz-info-row {
    font-size: 12px;
    margin-bottom: 5px;
    word-wrap: break-word;
    word-break: break-word;
}
.opz-info-row a {
    color: var(--opz-font-color-btn);
    background: var(--opz-accent);
    padding: 1px 3px 2px 3px;
    border-radius: 4px;
    text-decoration: none;
}
.opz-info-row b {
    color: var(--opz-font-color-btn);
}
.opz-remaining {
    font-weight: 600;
    font-size: 11px;
    cursor: default;
}
.opz-remaining.urgent {
    color: #ff0000;
    cursor: default;
}
.opz-remaining.normal {
    color: var(--opz-success);
}
.opz-info-empty {
    font-size: 11px;
    text-align: center;
    align-content: center;
}
.opz-marker {
    display: inline-block;
    padding: 2px;
    border-radius: 4px;
    font-size: 11px;
}
.opz-marker-sign {
    background: #ffd83a;
    cursor: default;
    border: 1px solid #bfa129;
}
.opz-marker-pub {
    background: var(--opz-success);
    cursor: default;
}

/* === 04. Окна и общие состояния кнопок === */
.opz-message {
    padding: 20px;
}
.opz-warning {
    color: var(--opz-warning);
}
.opz-error {
    color: red;
}

.opz-window {
    position: fixed;
    right: 300px;
    left: auto;
    top: 130px;
    width: 420px;
    height: auto;
    min-width: 420px;
    min-height: 110px;
    z-index: 2147483646;
    display: none;
    flex-direction: column;
    overflow: hidden;
    resize: both;
    border-radius: 15px;
    border: var(--opz-border-base);
    background: var(--opz-color-bg);
    font-size: 12px;
    font-family: system-ui;
    line-height: 1.45;
}
.opz-window.open {
    display: flex;
}

.opz-window-header {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 2px 10px;
    cursor: move;
}
.opz-window-title {
    font-weight: 500;
    font-size: 14px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.opz-window-close {
    min-width: 5px;
    margin: 4px 0 0 0;
    width: 12px;
    height: 12px;
    display: flex;
    align-items: center;
    border: 0;
    border-radius: var(--opz-border-radius-2);
    color: #2c2d2e !important;
    font-size: 25px;
    padding: 5px;
    cursor: pointer;
    background: 0;
}
.opz-window-close:hover {
    background-color: #ebecf0;
}

.opz-window-content {
    flex: 1 1 auto;
    overflow: auto;
    overflow-x: hidden;
    outline: none;
    white-space: normal;
    overflow-wrap: break-word;
    word-break: break-word;
    padding: 0 5px 5px 5px;
}
.opz-window-content--push {
    padding: 0 7px 7px 7px;
}

.opz-window-footer {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 7px 7px 7px;
}
.opz-window-footer[hidden] {
    display: none;
}
.opz-window-copy {
    min-width: 10px;
    padding: 4px;
    width: 100%;
    display: inline-flex;
    justify-content: center;
    border: 0;
    border-radius: var(--opz-border-radius-2);
    font-weight: 500;
    font-family: inherit;
    font-size: 12px;
    cursor: pointer;
    background: var(--opz-petrovich-btn-bg);
    transition:
        transform 0.12s,
        background 0.12s;
}

.opz-hc-clear:disabled,
.opz-window-copy:disabled,
.opz-menu-btn.opz-menu-btn--active:disabled {
    opacity: 0.5;
    cursor: default;
    transform: none;
    background: #9aa0a6;
    box-shadow: none;
}

.opz-calc-copy-type.copied,
.opz-window-copy.copied,
.opz-push-copy.copied,
.opz-cn-mini.copied,
.opz-percent-result.opz-copied {
    background: var(--opz-success);
}

.opz-calc-btn:hover,
.opz-hc-undo:hover,
.opz-menu-btn.opz-menu-btn--active:hover,
.opz-hc-add:hover,
.opz-hc-btn:hover,
.opz-cn-plus:hover,
.opz-grbs-refresh:hover,
.opz-grbs-holidays:hover,
.opz-window-copy:hover,
.opz-push-copy:hover,
.opz-menu-btn:hover,
.opz-calc-copy-type:hover,
.opz-cn-link:hover,
.opz-cn-mini:hover,
.opz-cn-mini.danger:hover,
.opz-info-row a:hover,
.opz-percent-result:hover,
.opz-grbs-copy:hover,
.opz-rj-main button:hover {
    filter: brightness(0.9);
}

.opz-calc-btn:active,
.opz-hc-btn:active,
.opz-registry-btn:active,
.opz-cn-mini.danger:active,
.opz-cn-plus:active,
.opz-grbs-refresh:active,
.opz-grbs-holidays:active,
.opz-window-copy:active,
.opz-push-copy:active,
.opz-window-close:active,
.opz-menu-btn:active,
.opz-cn-link:active,
.opz-grbs-copy:active,
.opz-rj-main button:active {
    box-shadow: inset 0px 0px 6px -2px var(--opz-shadow-color);
}

.opz-registry-btn:hover,
a.opz-registry-btn:active,
a.opz-registry-btn:hover,
a.opz-registry-btn:focus {
    filter: brightness(0.9);
    color: black;
    text-decoration: none;
}

/* === 05. ОПЗ === */
#opz-opz-window .opz-window-content {
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
    margin: 0 5px 5px 5px;
    padding: 5px;
}
#opz-opz-window .opz-window-content:focus {
    box-shadow: inset 0 0 0 2px rgb(204 228 255);
}
#opz-opz-window {
    background: var(--opz-color-bg);
}

/* === 06. Отправка ОПЗ === */
#opz-push-window .opz-window-content {
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
    margin: 0 5px 5px 5px;
}
#opz-push-window {
    background: var(--opz-color-bg);
}

/* === 07. Протокол === */
.opz-push-layout {
    display: flex;
    flex-direction: column;
}
.opz-push-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
    table-layout: fixed;
}
.opz-push-table th,
.opz-push-table td {
    padding: 4px;
    vertical-align: middle;
    text-align: left;
}
.opz-push-table th {
    font-weight: 500;
    position: sticky;
    top: 0;
    font-size: 11px;
    z-index: 1;
}
.opz-push-table th.col-purchase,
.opz-push-table td.col-purchase {
    width: 55%;
    word-break: break-word;
}
.opz-push-table th.col-cb,
.opz-push-table td.col-cb {
    width: 7.5%;
    text-align: center;
    align-content: center;
}
.opz-rj-options input[type="checkbox"],
.opz-setting-row input[type="checkbox"],
.opz-push-table input[type="checkbox"] {
    border: 2px solid var(--opz-accent);
    border-radius: 10px;
    box-shadow: inset 0 0 0 2px #1e8cc5;
    width: 17px;
    height: 17px;
    cursor: pointer;
}

.opz-push-footer {
    margin-top: 5px;
}
.opz-push-message {
    padding: 4px 8px;
    margin: 5px 0 0 0;
    border-radius: var(--opz-border-radius-2);
    background: #eaf6fd;
    white-space: pre-wrap;
    word-break: break-word;
}

.opz-push-section td {
    background: rgb(239 240 242);
    font-weight: 500;
    font-size: 12px;
    padding: 2px 5px !important;
    border-radius: var(--opz-border-radius-2);
}
.opz-push-badge {
    display: inline-block;
    padding: 1px 7px;
    margin-left: 6px;
    float: right;
    border-radius: var(--opz-border-radius-2);
    background: rgb(0 197 42 / 20%);
    color: #067d00;
    font-size: 10px;
    font-weight: 700;
    font-family: inherit;
    vertical-align: middle;
}

/* === 09. Калькулятор процентов === */
.opz-percent-widget {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    margin-left: 7px;
    vertical-align: middle;
    align-items: baseline;
}
.opz-percent-select {
    padding: 6px !important;
    border-radius: var(--opz-border-radius-2);
    cursor: pointer;
    background: none;
}
.opz-percent-eq {
    font-weight: 700;
    margin-top: 3px;
}
.opz-percent-result {
    cursor: pointer;
    background: #d4d3d3;
    padding: 3px 8px;
    border-radius: var(--opz-border-radius-2);
}
.opz-calc-badge {
    float: right;
    padding: 0 6px;
    border-radius: var(--opz-border-radius-2);
    background: rgba(0, 161, 244, 0.28);
}

/* === 10. Подсветка номеров извещений === */
.opz-hl-prefix {
    background: #4949494f;
    padding: 1px 3px;
    border-radius: var(--opz-border-radius-2);
    text-decoration: none;
}
.opz-hl-year {
    background: #ff8888;
    padding: 1px 3px;
    border-radius: var(--opz-border-radius-2);
    text-decoration: none;
}
.opz-hl-seq {
    background: #acdaf3;
    padding: 1px 3px;
    border-radius: var(--opz-border-radius-2);
    text-decoration: none;
}

/* === 11. Калькулятор сроков === */
#opz-calc-reset-days {
    width: 100%;
    box-sizing: inherit;
}
.opz-stage-name {
    background: #ecf8ff;
    border-radius: var(--opz-border-radius-2);
    padding: 2px 6px;
}
.opz-calc-tag {
    background: #acdaf3;
    padding: 0 4px 2px;
    border-radius: var(--opz-border-radius-2);
}

#opz-calc-window {
    width: 980px;
    height: 795px;
    min-width: 980px;
    min-height: 795px;
}
#opz-calc-window .opz-window-content {
    display: flex;
    flex-direction: row;
    padding: 5px;
    overflow: hidden;
    gap: 5px;
}
.opz-calc-left {
    flex: 0 0 410px;
    max-width: 410px;
    overflow-y: auto;
    padding: 7px;
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
    scrollbar-width: thin;
    box-sizing: border-box;
    min-height: 0;
}
.opz-calc-right {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 7px;
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
    scrollbar-width: thin;
    box-sizing: border-box;
    min-height: 0;
}
.opz-calc-date-row {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    background: var(--opz-bg-title);
    border-radius: var(--opz-border-radius-2);
    margin-bottom: 5px;
}
.opz-calc-date-row label {
    font-weight: 600;
    font-size: 12px;
    white-space: nowrap;
}
.opz-calc-date-input {
    flex: 1;
    min-width: 90px;
    padding: 1px;
    border: 2px solid #479dff;
    border-radius: var(--opz-border-radius-2);
    text-align: center;
    font-weight: 500;
    font-size: 13px;
}
#opz-calc-reset-date,
#opz-calc-holidays-btn {
    font-size: 12px;
    font-family: inherit;
    font-weight: 600;
}
.opz-calc-btn {
    padding: 2px 5px 3px 5px;
    border: 0 !important;
    border-radius: var(--opz-border-radius-2);
    min-width: 50px;
    background: var(--opz-petrovich-btn-bg);
    font-size: 14px;
    cursor: pointer;
    white-space: nowrap;
}
.opz-calc-section-title {
    font-weight: 700;
    font-family: inherit;
    font-size: 13px;
    margin: 6px 0 0 0;
    padding: 5px 0;
    background: rgb(239 240 242);
    border-radius: var(--opz-border-radius-2);
    text-align: center;
}
.opz-calc-type {
    margin-top: 3px;
    padding: 3px;
    border: 1px solid rgb(224 226 231);
    border-radius: var(--opz-border-radius-2);
}
.opz-calc-type-title {
    font-weight: 700;
    margin-bottom: 4px;
    display: flex;
    align-items: center;
    padding: 0 5px;
}
.opz-calc-copy-type {
    padding: 2px 5px 3px 5px;
    border: 0;
    border-radius: var(--opz-border-radius-2);
    cursor: pointer;
    background: var(--opz-petrovich-btn-bg);
    font-family: inherit;
    font-weight: 700;
    font-size: 11px;
    margin-left: auto;
    flex-shrink: 0;
    line-height: 1.2;
    min-width: 10px;
}
.opz-calc-stage {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border-top: dashed 1px var(--opz-border-color);
}
.opz-calc-stage-label {
    flex: 1;
    text-align: end;
}
.opz-calc-stage-days {
    width: 27px !important;
    margin-left: 3px !important;
    padding: 0 !important;
    border: 2px solid #479dff !important;
    height: 21px;
    border-radius: 5px !important;
    font-size: 13px !important;
    text-align: center;
    flex-shrink: 0;
}
.opz-calc-stage-unit {
    font-size: 10px;
    color: #555;
    min-width: 26px;
    flex-shrink: 0;
}
.opz-calc-stage-arrow {
    font-size: 16px;
}
.opz-calc-stage-date {
    font-weight: 600;
    min-width: 65px;
    font-size: 13px;
    color: #343846;
    white-space: nowrap;
}
.opz-calc-group {
    margin-bottom: 5px;
    padding: 5px;
    border: 1px solid #e1e3e8;
    border-radius: var(--opz-border-radius-2);
    border-left: 3px solid #479dff;
}
.opz-calc-group-date {
    font-weight: 500;
    background: var(--opz-bg-title);
    border-radius: var(--opz-border-radius-2);
    padding: 4px 8px;
}
.opz-calc-group-row {
    padding: 4px;
    margin-top: 3px;
    word-break: break-word;
    border-radius: var(--opz-border-radius-2);
    border: var(--opz-border-base);
    line-height: 1.3;
}
.opz-calc-empty {
    text-align: center;
    color: #888;
    padding: 20px;
    font-size: 12px;
}

/* === 12. Производственный календарь === */
#opz-holidays-window {
    width: 330px;
    height: auto;
    max-height: 460px;
    min-height: 240px;
}
#opz-holidays-window .opz-window-content {
    scrollbar-width: thin;
    scrollbar-color: #686868 #e8e8e8;
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
    margin: 0 7px 7px 7px;
    padding-top: 5px;
}
#opz-holidays-window .opz-window-content::-webkit-scrollbar {
    width: 10px;
}
#opz-holidays-window .opz-window-content::-webkit-scrollbar-track {
    background: #e8e8e8;
    border-radius: var(--opz-border-radius-2);
}
#opz-holidays-window .opz-window-content::-webkit-scrollbar-thumb {
    background: #686868;
    border-radius: var(--opz-border-radius-2);
    border: 2px solid #e8e8e8;
}
#opz-holidays-window .opz-window-content::-webkit-scrollbar-thumb:hover {
    background: var(--opz-accent);
}
.opz-hc {
    padding: 5px;
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
    background: var(--opz-color-bg);
    word-break: normal;
}
.opz-hc-row {
    position: relative;
    display: flex;
    align-items: flex-start;
}
.opz-hc-input {
    flex: 1;
    min-width: 0;
    height: 31px;
    max-height: 62px;
    box-sizing: border-box;
    resize: none;
    overflow-y: auto;
    padding: 6px;
    border: 0;
    border-radius: 5px 0 0 5px;
    background: var(--opz-bg-title);
    font-family: inherit;
    font-size: 12px;
    line-height: 1.4;
}
.opz-hc-input:focus {
    box-shadow: 0 0 0 2px rgb(204 228 255);
}
.opz-hc-btn {
    flex: 0 0 auto;
    width: 30px;
    height: 30px;
    min-width: 10px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 0 5px 5px 0;
    background: var(--opz-petrovich-btn-bg);
    color: #000 !important;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
}
.opz-hc-add {
    border: 0;
    border-radius: 0;
    background: var(--opz-petrovich-btn-bg);
}
.opz-hc-native {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
    border: 0;
    padding: 0;
}
.opz-hc-status {
    min-height: 0;
    margin-top: 4px;
    font-size: 11px;
    line-height: 1.35;
    color: #555;
}
.opz-hc-status.ok {
    color: #0f7b4d;
}
.opz-hc-status.warn {
    color: var(--opz-warning);
}
.opz-hc-status.err {
    color: #e21e32;
}
.opz-hc-undo {
    margin-left: 4px;
    padding: 0 4px;
    border: 1px solid #0aa5f4;
    border-radius: var(--opz-border-radius-2);
    background: #fff;
    color: #0077b6 !important;
    font-size: 10px;
    cursor: pointer;
}
.opz-hc-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    border-radius: var(--opz-border-radius-2);
    background: var(--opz-bg-title);
    margin: 2px 0;
    padding: 4px 6px;
    font-weight: 700;
}
.opz-hc-clear {
    padding: 2px 8px;
    min-width: 10px;
    border: none;
    background: var(--opz-petrovich-btn-bg);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
}
.opz-hc-chips {
    max-height: 132px;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: #686868 #ececec;
}
.opz-hc-chips::-webkit-scrollbar {
    width: 8px;
}
.opz-hc-chips::-webkit-scrollbar-track {
    background: #ececec;
    border-radius: 4px;
}
.opz-hc-chips::-webkit-scrollbar-thumb {
    background: #9a9a9a;
    border-radius: 4px;
    border: 2px solid #ececec;
}
.opz-hc-chips::-webkit-scrollbar-thumb:hover {
    background: var(--opz-accent);
}
.opz-hc-year {
    display: flex;
    align-items: flex-start;
    gap: 4px;
    margin-bottom: 3px;
}
.opz-hc-year-label {
    flex: 0 0 34px;
    padding-top: 2px;
    font-size: 11px;
    font-weight: 700;
    color: #343846;
}
.opz-hc-year-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    flex: 1;
    min-width: 0;
}
.opz-hc-chip {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 1px 2px 1px 6px;
    border: 1px solid #0aa5f4;
    border-radius: var(--opz-border-radius-1);
    background: #eaf7ff;
    color: #0b3d5c;
    font-size: 11px;
    line-height: 1.4;
}
.opz-hc-chip--mute {
    border-color: #cfcfcf;
    background: #f0f0f0;
    color: #8a8a8a;
}
.opz-hc-chip--official {
    border-color: #f0a3ad;
    background: #fdeef0;
    color: #9c1122;
}
.opz-hc-chip-x {
    min-width: 5px;
    width: 13px;
    height: 13px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: inherit !important;
    font-size: 13px;
    line-height: 1;
    cursor: pointer;
    opacity: 0.6;
}
.opz-hc-chip-x:hover {
    opacity: 1;
    background: #e21e32;
    color: var(--opz-font-color-btn);
}
.opz-hc-empty {
    padding: 4px;
    color: #9aa0a6;
}
.opz-hc-note {
    background: #ecf8ff;
    border-radius: var(--opz-border-radius-2);
    padding: 5px;
    font-size: 11px;
}
.opz-holidays-official-title {
    margin: 6px 0 4px;
    font-weight: 700;
}
.opz-holidays-list {
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-2);
}
.opz-holidays-year {
    margin-bottom: 10px;
}
.opz-holidays-year h4 {
    margin: 7px 7px 2px 7px;
    font-size: 13px;
    padding: 4px 8px;
    background: var(--opz-bg-title);
    border-radius: var(--opz-border-radius-2);
}
.opz-holidays-month {
    padding: 0 10px;
}

/* === 13. Реестры === */
#opz-registries-window {
    width: auto;
    min-width: 180px;
    height: auto;
    min-height: 90px;
    resize: none;
}
.opz-registries {
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
    padding: 5px;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.opz-registry-btn {
    display: block;
    padding: 1px;
    background: #ffffff;
    color: #2b2c2e;
    font-weight: 500;
    text-decoration: none;
    border-radius: var(--opz-border-radius-2);
    text-align: center;
    font-size: 14px;
    border: 1px solid rgb(224 226 231);
    transition:
        transform 0.12s,
        background 0.12s;
}

/* === 14. Активные кнопки панели === */

.opz-menu-btn.opz-menu-btn--active {
    background: var(--opz-petrovich-btn-bg);
    color: #fff !important;
    font-weight: 500;
}

/* === 15. Копирование значений === */

.opz-copy-value-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    vertical-align: middle;
    min-width: 0;
    margin: 0 0 0 8px;
    padding: 7px;
    border: 0;
    border-radius: var(--opz-border-radius-2);
    background: #0077ff;
    font-family: inherit;
    cursor: pointer;
}
.opz-copy-value-btn:hover {
    filter: brightness(0.9);
}
.opz-copy-value-btn:active {
    box-shadow: inset 0 2px 3px 0 rgba(75, 75, 75, 0.67);
}
.opz-copy-value-btn:focus-visible {
    outline: 2px solid var(--opz-accent);
    outline-offset: 1px;
}
.opz-copy-value-btn.copied {
    background: var(--opz-success);
}
.opz-copy-value-btn.copy-fail {
    background: #e21e32;
}
.opz-copy-value-btn .opz-copy-ico {
    font-size: 11px;
    line-height: 1;
}

/* === 16. Кнопки протокола === */

.opz-proto-btn-row {
    display: inline-block;
    margin-top: 4px;
}
.opz-proto-btn-inline {
    display: block;
}
.opz-proto-btn {
    display: inline-flex !important;
    align-items: center;
    gap: 4px;
    min-width: auto;
    box-sizing: border-box;
    border-radius: 5px !important;
    margin: 2px 0;
    padding: 4px 6px !important;
    border: 0 !important;
    background: #0077ff !important;
    color: #fff !important;
    font-family: inherit;
    font-size: 12px !important;
    font-weight: 600 !important;
    text-decoration: none !important;
    cursor: pointer;
}
.opz-proto-btn:hover {
    filter: brightness(0.9);
    background: #0077ff !important;
    color: #fff !important;
    text-decoration: none !important;
}
.opz-proto-btn:active {
    box-shadow: inset 0px 2px 3px 0px #4b4b4bab;
    background: #0077ff !important;
}
.opz-proto-btn:focus-visible {
    outline: 2px solid var(--opz-accent);
    outline-offset: 1px;
}
.opz-proto-btn--reg.opz-proto-btn--active {
    background: var(--opz-accent) !important;
}
.opz-proto-btn--reg.opz-proto-btn--active:hover {
    background: #1eb2ff !important;
}
.opz-proto-btn-ico {
    font-size: 11px;
    line-height: 1;
}
.opz-proto-btn-ext {
    font-size: 10px;
    opacity: 0.85;
}

/* === 17. Жалобы и внепланы === */
.opz-cn-manual-actions {
    margin-top: 4px;
}

#opz-complaints-window {
    width: 990px;
    height: 700px;
    min-width: 990px;
    min-height: 700px;
}
#opz-complaints-window .opz-window-content {
    display: flex;
    gap: 6px;
    padding: 0 5px 5px 5px;
    overflow: hidden;
}
.opz-cn-left,
.opz-cn-right {
    padding: 0;
    box-sizing: border-box;
    min-height: 0;
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
}
.opz-cn-left {
    flex: 0 0 380px;
    max-width: 380px;
    overflow-y: auto;
    padding: 7px;
}
.opz-cn-right {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}
.opz-cn-left::-webkit-scrollbar,
.opz-cn-list-scroll::-webkit-scrollbar,
.opz-cn-presc-ta::-webkit-scrollbar,
.opz-cn-ta::-webkit-scrollbar {
    width: 9px;
}
.opz-cn-left::-webkit-scrollbar-track,
.opz-cn-list-scroll::-webkit-scrollbar-track,
.opz-cn-presc-ta::-webkit-scrollbar-track,
.opz-cn-ta::-webkit-scrollbar-track {
    background: #e2e6e9;
    border-radius: var(--opz-border-radius-2);
}
.opz-cn-left::-webkit-scrollbar-thumb,
.opz-cn-list-scroll::-webkit-scrollbar-thumb,
.opz-cn-presc-ta::-webkit-scrollbar-thumb,
.opz-cn-ta::-webkit-scrollbar-thumb {
    background: #686868;
    border-radius: var(--opz-border-radius-2);
    border: 2px solid #e2e6e9;
}
.opz-cn-left::-webkit-scrollbar-thumb:hover,
.opz-cn-list-scroll::-webkit-scrollbar-thumb:hover {
    background: var(--opz-accent);
}
.opz-cn-left,
.opz-cn-list-scroll {
    scrollbar-width: thin;
    scrollbar-color: #686868 #e2e6e9;
}
.opz-cn-title {
    margin: 0 0 6px;
    padding: 4px 8px;
    border-radius: var(--opz-border-radius-2);
    background: var(--opz-bg-title);
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.opz-cn-title.opz-cn-head-fixed {
    flex: 0 0 auto;
    margin: 7px 7px 0 7px;
    padding: 4px 8px;
}
.opz-cn-title-text {
    flex: 0 0 auto;
}
.opz-cn-badge {
    flex: 0 0 auto;
    margin-left: auto;
    padding: 0 6px;
    border-radius: var(--opz-border-radius-2);
    background: rgba(0, 161, 244, 0.28);
}
.opz-cn-list-status {
    flex: 1 1 auto;
    min-width: 0;
    font-size: 11px;
    line-height: 1.35;
    color: #0f7b4d;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.opz-cn-list-status[hidden] {
    display: none;
}
.opz-cn-list-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 7px;
}
.opz-cn-hint {
    margin-bottom: 5px;
    border-radius: var(--opz-border-radius-2);
    padding: 2px 6px;
    font-weight: 600;
    font-size: 11px;
    line-height: 1.2;
}
.opz-cn-row {
    display: flex;
    align-items: flex-start;
}
.opz-cn-ta,
.opz-cn-presc-ta,
.opz-cn-mdate {
    flex: 1;
    min-width: 0;
    box-sizing: border-box;
    padding: 6px;
    border: 0;
    border-radius: 5px 0 0 5px;
    background: var(--opz-bg-title);
    color: var(--opz-font-color-main);
    font-family: inherit;
    font-size: 12px;
    line-height: 1.4;
}
.opz-cn-ta {
    height: 30px;
    max-height: 92px;
    resize: none;
    overflow-y: auto;
}
.opz-cn-ta:focus,
.opz-cn-presc-ta:focus,
.opz-cn-mdate:focus {
    box-shadow: 0 0 0 2px rgb(204 228 255);
}
.opz-cn-plus {
    flex: 0 0 auto;
    width: 30px;
    height: 30px;
    min-width: 10px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 0 5px 5px 0;
    background: var(--opz-petrovich-btn-bg);
    color: #2c2d2e !important;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
    transition:
        transform 0.12s,
        filter 0.12s;
}
.opz-cn-plus:disabled {
    opacity: 0.5;
    cursor: wait;
    transform: none;
}
.opz-cn-status {
    margin-top: 4px;
    font-size: 11px;
    line-height: 1.35;
    color: #5a6068;
}
.opz-cn-status[hidden] {
    display: none;
}
.opz-cn-status.ok {
    color: #0f7b4d;
}
.opz-cn-status.warn {
    color: var(--opz-warning);
}
.opz-cn-status.err {
    color: #e21e32;
}
.opz-cn-link {
    padding: 3px;
    border: 0;
    width: stretch;
    border-radius: var(--opz-border-radius-2);
    font-family: inherit;
    font-weight: 600;
    background: var(--opz-petrovich-btn-bg);
    color: #ffffff !important;
    font-size: 12px;
    cursor: pointer;
}
.opz-cn-manual {
    margin-top: 6px;
    padding: 6px;
    border: 1px dashed #0aa5f4;
    border-radius: var(--opz-border-radius-2);
    background: var(--opz-color-bg);
}
.opz-cn-manual-title {
    margin-bottom: 4px;
    font-size: 10.5px;
    font-weight: 700;
    color: #343846;
}
.opz-cn-owners {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 5px 0;
}
.opz-cn-owner {
    padding: 2px 7px;
    border-radius: var(--opz-border-radius-1);
    background: var(--opz-color-bg);
    color: #343846 !important;
    font-size: 11px;
    cursor: pointer;
    transition: all 0.12s;
}
.opz-cn-owner:hover {
    border-color: var(--opz-accent);
}
.opz-cn-owner.on {
    background: var(--opz-accent);
    border-color: #0aa5f4;
    color: #fff !important;
    text-shadow: 0 0 3px rgba(0, 0, 0, 0.4);
}
.opz-cn-preview {
    margin-top: 4px;
    padding: 7px;
    border-radius: var(--opz-border-radius-2);
    background: #eaf6fd;
    font-size: 12px;
    line-height: 1.5;
    word-break: break-word;
    min-height: 24px;
}
.opz-cn-preview:empty::before {
    content: "Здесь появится текст уведомления";
    color: #9aa0a6 !important;
    font-size: 11px;
}
.opz-cn-preview a {
    color: #0077b6 !important;
}
.opz-cn-kind {
    display: flex;
    gap: 6px;
    margin-top: 6px;
}
.opz-cn-kind button {
    flex: 1;
    padding: 7px;
    border: 0;
    border-radius: var(--opz-border-radius-2);
    color: #010101 !important;
    font-size: 13px;
    font-family: "ProximaNovaBold";
    font-weight: 500;
    cursor: pointer;
    transition:
        transform 0.12s,
        filter 0.12s;
}
.opz-cn-kind button:hover {
    filter: brightness(0.9);
}
.opz-cn-kind .k-complaint {
    background: #ff8c8c;
}
.opz-cn-kind .k-inspection {
    background: var(--opz-petrovich-btn-bg);
}
.opz-cn-reset {
    margin-top: 6px;
}
.opz-cn-undo {
    margin-left: 5px;
    padding: 2px 6px;
    border: 0;
    border-radius: var(--opz-border-radius-2);
    min-width: 10px;
    background: var(--opz-petrovich-btn-bg);
    color: var(--opz-font-color-btn);
    font-size: 11px;
    cursor: pointer;
}
.opz-cn-undo:hover {
    filter: brightness(0.9);
}
.opz-cn-empty {
    padding: 24px 10px;
    text-align: center;
    color: #8a9099 !important;
    font-size: 12px;
}
.opz-cn-card {
    position: relative;
    margin-bottom: 7px;
    padding: 5px;
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-2);
}
.opz-cn-card.k-complaint {
    border-left: 3px solid #ff8888;
}
.opz-cn-card.k-inspection {
    border-left: 3px solid #4bb9f3;
}
.opz-cn-card-top {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-bottom: 4px;
}
.opz-cn-tag {
    padding: 1px 6px;
    border-radius: var(--opz-border-radius-2);
    font-size: 10px;
    font-weight: 500;
}
.opz-cn-tag.k-complaint {
    background: rgba(226, 30, 50, 0.3);
}
.opz-cn-tag.k-inspection {
    background: rgba(0, 161, 244, 0.3);
}
.opz-cn-age {
    font-size: 10px;
    color: #9aa0a6 !important;
}
.opz-cn-conf-hidden {
    padding: 2px 5px;
    border-radius: var(--opz-border-radius-2);
    background: var(--opz-bg-title);
    font-size: 10px;
    cursor: default;
}
.opz-cn-card-actions {
    margin-left: auto;
    display: flex;
    gap: 4px;
}
.opz-cn-mini {
    min-width: 0;
    padding: 2px 6px;
    border: 0;
    border-radius: var(--opz-border-radius-2);
    background: var(--opz-petrovich-btn-bg);
    font-family: inherit;
    font-weight: 700;
    font-size: 11px;
    cursor: pointer;
}
.opz-cn-mini.danger {
    background: #ff5d5d;
}
.opz-cn-text {
    word-break: break-word;
}
.opz-cn-text a {
    color: #0077b6 !important;
}
.opz-cn-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
    padding-top: 5px;
    border-top: 1px dashed #dcdcdc;
    opacity: 0.38;
    transition: opacity 0.15s;
    justify-content: center;
}
.opz-cn-card:hover .opz-cn-controls,
.opz-cn-card:focus-within .opz-cn-controls,
.opz-cn-card.locked .opz-cn-controls {
    opacity: 1;
}
@media (hover: none) {
    .opz-cn-controls {
        opacity: 1;
    }
}
.opz-cn-seg {
    display: flex;
    gap: 8px;
}
.opz-cn-seg button {
    padding: 1px 5px;
    border: 1px solid #b9c3cc;
    border-radius: var(--opz-border-radius-2);
    background: #fff;
    color: #343846 !important;
    font-size: 12px;
    cursor: pointer;
    transition: all 0.12s;
}
.opz-cn-seg button:hover {
    border-color: var(--opz-accent);
}
.opz-cn-seg button.on {
    background: #343846;
    border-color: #343846;
    color: #fff !important;
}
.opz-cn-seg button.on.pos {
    background: #c10a1a;
    border-color: #c10a1a;
}
.opz-cn-seg button.on.neg {
    background: var(--opz-success);
    border-color: var(--opz-success);
}
.opz-cn-presc-btn {
    padding: 1px 5px;
    border: 1px solid var(--opz-warning);
    border-radius: var(--opz-border-radius-2);
    background: #fff5e6;
    color: #8a5200 !important;
    font-size: 11px;
    cursor: pointer;
    transition: all 0.12s;
}
.opz-cn-presc-btn:hover {
    background: #ffe6bf;
}
.opz-cn-presc-btn.del {
    border-color: #c10a1a;
    background: #fdeef0;
    color: #9c1122 !important;
}
.opz-cn-presc-edit {
    display: flex;
    gap: 4px;
    flex: 1 1 240px;
    min-width: 200px;
}
.opz-cn-presc-ta {
    height: 30px;
    max-height: 80px;
    resize: none;
    overflow-y: auto;
}

/* === 18. Редактирование уведомлений === */

.opz-cn-card.editing {
    border-color: var(--opz-accent);
}
.opz-cn-mini.edit {
    background: var(--opz-bg-title);
}
.opz-cn-mini.edit.on {
    background: var(--opz-success);
}
.opz-cn-mini:disabled {
    opacity: 0.45;
    cursor: default;
    filter: none;
}
.opz-cn-seg button:disabled,
.opz-cn-presc-btn:disabled {
    opacity: 0.6;
    cursor: default;
}
.opz-cn-controls.locked-out {
    opacity: 0.3 !important;
}
.opz-cn-edit {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 5px;
    border-radius: 7px;
    border: var(--opz-border-base);
}
.opz-cn-edit-row {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
}
.opz-cn-edit-label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.2px;
}
.opz-cn-edit-in,
.opz-cn-edit-ta {
    width: 100%;
    box-sizing: border-box !important;
    padding: 4px !important;
    border: 0 !important;
    border-radius: var(--opz-border-radius-2);
    background: var(--opz-bg-title);
    box-shadow: none;
    font-family: inherit !important;
    font-size: 12px !important;
    line-height: 1.4 !important;
}
.opz-cn-edit-ta {
    resize: none;
    overflow-y: auto;
    min-height: 34px;
    max-height: 140px;
}
.opz-cn-edit-in:focus,
.opz-cn-edit-ta:focus {
    box-shadow: 0 0 0 2px rgb(204 228 255);
}
.opz-cn-edit-in.bad,
.opz-cn-edit-ta.bad {
    box-shadow: inset 0 0 0 2px #e21e32;
}
.opz-cn-edit-ta::-webkit-scrollbar {
    width: 8px;
}
.opz-cn-edit-ta::-webkit-scrollbar-track {
    background: #e2e6e9;
    border-radius: 4px;
}
.opz-cn-edit-ta::-webkit-scrollbar-thumb {
    background: #9aa5ae;
    border-radius: 4px;
    border: 2px solid #e2e6e9;
}
.opz-cn-edit-ta::-webkit-scrollbar-thumb:hover {
    background: var(--opz-accent);
}
.opz-cn-edit-two {
    display: flex;
    gap: 6px;
}
.opz-cn-edit-two > .opz-cn-edit-row {
    flex: 1 1 0;
}
.opz-cn-edit-owners {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 2px;
}
.opz-cn-edit-owner {
    padding: 1px 7px;
    border: 1px solid #b9c3cc;
    border-radius: 10px;
    background: #fff;
    color: #343846 !important;
    font-family: inherit;
    font-size: 10.5px;
    cursor: pointer;
}
.opz-cn-edit-owner:hover {
    border-color: var(--opz-accent);
}
.opz-cn-edit-owner.on {
    background: var(--opz-accent);
    border-color: var(--opz-accent);
    color: #fff !important;
}
.opz-cn-edit-note {
    font-size: 10px;
    color: #8c8e93;
}
.opz-cn-edit-err {
    font-size: 11px;
    font-weight: 600;
    color: #e21e32;
}
.opz-cn-edit-err[hidden] {
    display: none;
}
.opz-cn-edit-foot {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
}
.opz-cn-edit-save {
    padding: 3px 12px;
    border: 0;
    border-radius: var(--opz-border-radius-2);
    background: var(--opz-petrovich-btn-bg);
    color: #fff !important;
    font-family: inherit;
    font-weight: 700;
    font-size: 11.5px;
    cursor: pointer;
}
.opz-cn-edit-save:hover {
    filter: brightness(0.9);
}
.opz-cn-edit-cancel {
    padding: 3px 12px;
    border: 1px solid #b9c3cc;
    border-radius: var(--opz-border-radius-2);
    background: #fff;
    color: #343846 !important;
    font-family: inherit;
    font-size: 11.5px;
    cursor: pointer;
}
.opz-cn-edit-cancel:hover {
    border-color: var(--opz-accent);
}

/* === 19. ГРБС === */

#opz-grbs-window {
    width: 605px;
    height: auto;
    min-width: 605px;
    min-height: 530px;
}
#opz-grbs-window .opz-window-content {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    margin: 0 5px 5px 5px;
    padding: 7px;
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
}
.opz-grbs-bar {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    padding: 6px 8px;
    background: var(--opz-bg-title);
    border-radius: var(--opz-border-radius-2);
}
.opz-grbs-chip {
    padding: 1px 6px;
    border-radius: var(--opz-border-radius-2);
    font-size: 11px;
    line-height: 1.6;
    background: rgba(255, 255, 255, 0.12);
    color: #000027;
    border: 1px solid rgba(255, 255, 255, 0.18);
    white-space: nowrap;
}
.opz-grbs-chip b {
    font-weight: 700;
}
.opz-grbs-chip.k-today {
    background: rgb(75 185 243);
}
.opz-grbs-chip.k-urgent {
    background: rgb(255 136 136);
}
.opz-grbs-chip.k-warn {
    background: rgb(239 220 175);
}
.opz-grbs-stale {
    padding: 2px;
    width: 340px;
    position: absolute;
    text-align: center;
    border-radius: var(--opz-border-radius-2);
    font-weight: 700;
    background: rgb(246 187 193);
    border: 1px solid rgb(255 60 60);
}
.opz-grbs-stale[hidden] {
    display: none;
}
.opz-grbs-actions {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 6px;
}
.opz-grbs-holidays {
    padding: 2px 10px;
    border: 0;
    min-width: 10px;
    border-radius: var(--opz-border-radius-2);
    background: rgb(0 119 255);
    font-size: 12px;
    cursor: pointer;
    transition:
        transform 0.12s,
        background 0.12s,
        border-color 0.12s;
    font-family: inherit;
    font-weight: 600;
}
.opz-grbs-refresh {
    padding: 2px 10px;
    border-radius: var(--opz-border-radius-2);
    border: 0;
    min-width: 10px;
    background: var(--opz-petrovich-btn-bg);
    font-size: 12px;
    font-family: inherit;
    font-weight: 600;
    cursor: pointer;
    transition:
        transform 0.12s,
        background 0.12s,
        box-shadow 0.12s,
        border-color 0.12s;
}
.opz-grbs-refresh:disabled {
    opacity: 0.55;
    cursor: wait;
    transform: none;
}
.opz-grbs-refresh.is-stale {
    border-color: #ffd27a;
}
.opz-grbs-note-holidays {
    flex: 0 0 auto;
    margin-top: 5px;
    padding: 4px 8px;
    font-size: 11px;
    line-height: 1.35;
    background: #eaf6fd;
    border-radius: var(--opz-border-radius-2);
}
.opz-grbs-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 5px 0 0 0;
    scrollbar-width: thin;
    scrollbar-color: #686868 #dfe4e8;
}
.opz-grbs-scroll::-webkit-scrollbar {
    width: 11px;
}
.opz-grbs-scroll::-webkit-scrollbar-track {
    background: #dfe4e8;
    border-radius: 6px;
}
.opz-grbs-scroll::-webkit-scrollbar-thumb {
    background: #686868;
    border-radius: 6px;
    border: 2px solid #dfe4e8;
}
.opz-grbs-scroll::-webkit-scrollbar-thumb:hover {
    background: var(--opz-accent);
}
.opz-grbs-note {
    margin-bottom: 8px;
    padding: 5px 9px;
    border-radius: var(--opz-border-radius-2);
    font-size: 11px;
    background: #fff5e6;
    border: 1px solid #f0c274;
    border-left: 3px solid #e09000;
    color: #7a5200;
}
.opz-grbs-block {
    position: relative;
    margin-bottom: 5px;
    border-radius: var(--opz-border-radius-2);
    overflow: hidden;
    background: #fff;
    border: var(--opz-border-base);
    border-left-width: 4px;
}
.opz-grbs-block.k-morning {
    border-left-color: #4bb9f3;
}
.opz-grbs-block.k-warn {
    border-left-color: #efdcaf;
}
.opz-grbs-block.k-urgent {
    border-left-color: #ff8888;
}
.opz-grbs-head {
    display: block;
    padding: 4px;
}
.opz-grbs-badge {
    padding: 1px 8px;
    border-radius: var(--opz-border-radius-2);
    font-size: 11px;
    font-weight: 500;
    white-space: nowrap;
}
.k-morning .opz-grbs-badge {
    background: #a7d9f3;
}
.k-warn .opz-grbs-badge {
    background: #efc357;
}
.k-urgent .opz-grbs-badge {
    background: #ebb1b8;
}
.opz-grbs-cat {
    font-size: 11.5px;
    font-weight: 700;
    color: #343846;
}
.opz-grbs-count {
    font-size: 10.5px;
    color: #8a9099;
}
.opz-grbs-copy {
    padding: 3px;
    width: stretch;
    border: 0;
    border-radius: var(--opz-border-radius-2);
    background: var(--opz-petrovich-btn-bg);
    font-family: inherit;
    font-weight: 600;
    font-size: 11px;
    cursor: pointer;
    transition:
        transform 0.12s,
        background 0.12s;
}
.opz-grbs-body {
    padding: 7px;
    line-height: 1.3;
    border-radius: 5px !important;
    outline: none;
    word-break: break-word;
    overflow-wrap: break-word;
    white-space: normal;
}
.opz-grbs-body:focus {
    box-shadow: inset 0 0 0px 2px rgb(204 228 255);
}
.opz-grbs-load {
    padding: 40px 20px;
    text-align: center;
    color: #4c4c4e;
}
.opz-grbs-spin {
    width: 34px;
    height: 34px;
    margin: 0 auto 12px;
    border-radius: 50%;
    border: 3px solid #cfd8de;
    border-top-color: var(--opz-accent);
    animation: opzGrbsSpin 0.8s linear infinite;
}
@keyframes opzGrbsSpin {
    to {
        transform: rotate(360deg);
    }
}
.opz-grbs-step {
    font-size: 12.5px;
    font-weight: 600;
}
.opz-grbs-sub {
    margin-top: 5px;
    font-size: 11px;
    color: #8a9099;
}
.opz-grbs-err {
    margin: 16px;
    padding: 10px 12px;
    border-radius: var(--opz-border-radius-2);
    background: #fdeef0;
    border: 1px solid #f0a3ad;
    border-left: 3px solid #c10a1a;
    color: #9c1122;
    font-size: 12px;
}

/* === 20. Чекко === */

.opz-checko-wrap {
    display: block;
    margin-top: 6px;
}
.opz-checko-badge {
    display: inline-block;
    padding: 2px 9px;
    border: 1px solid #7fb3e8;
    border-radius: var(--opz-border-radius-2);
    background: #eaf3ff;
    color: #0b3d5c !important;
    font-family: inherit;
    font-weight: 600;
    font-size: 12px;
    line-height: 18px;
    text-decoration: none !important;
    cursor: pointer;
}
.opz-checko-badge:hover {
    background: #d9eaff;
    color: #0b3d5c !important;
    text-decoration: none !important;
}
.opz-checko-badge:active {
    box-shadow: inset 0 2px 3px 0 rgba(75, 75, 75, 0.4);
}

/* === 21. Недостоверные данные === */

.opz-nd-wrap {
    display: block;
    margin-top: 6px;
}
.opz-nd-badge {
    display: inline-block;
    padding: 2px 9px;
    font-size: 12px;
    line-height: 18px;
    border-radius: var(--opz-border-radius-2);
    border: 1px solid;
    cursor: pointer;
    font-family: inherit;
    font-weight: 600;
}
.opz-nd-badge--red {
    background: #fdecea;
    border-color: #e57373;
    color: #b71c1c !important;
}
.opz-nd-badge--red:hover {
    background: #fbd9d3;
}
.opz-nd-badge--yellow {
    background: #fff8e1;
    border-color: #ffd54f;
    color: #8a6d1a !important;
}
.opz-nd-badge--yellow:hover {
    background: #ffecb3;
}
#opz-nd-window {
    width: 980px;
    height: 640px;
    min-width: 820px;
    min-height: 500px;
}
#opz-nd-window .opz-window-content {
    display: flex;
    flex-direction: column;
    padding: 5px;
    overflow: hidden;
    margin: 0 5px 5px 5px;
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
}
.opz-nd-body {
    flex: 1 1 auto;
    display: flex;
    min-height: 0;
    gap: 6px;
}
.opz-nd-left {
    flex: 0 0 340px;
    min-width: 280px;
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--opz-color-bg);
}
.opz-nd-toolbar {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 8px;
    margin: 5px 5px 0 5px;
    border-bottom: 1px solid #e5e5e5;
    flex-wrap: wrap;
    background: var(--opz-bg-title);
    border-radius: var(--opz-border-radius-2);
}
.opz-nd-refresh {
    min-width: 10px;
    padding: 3px 8px;
    border: 0;
    border-radius: var(--opz-border-radius-2);
    background: var(--opz-petrovich-btn-bg);
    cursor: pointer;
    font-family: inherit;
    font-weight: 600;
}
.opz-nd-refresh:hover {
    filter: brightness(0.9);
}
.opz-nd-refresh:disabled {
    opacity: 0.55;
    cursor: wait;
}
.opz-nd-fresh {
    font-size: 11px;
    color: #555;
    flex: 1 1 auto;
}
.opz-nd-cards {
    flex: 1 1 auto;
    overflow: auto;
    padding: 4px;
}
.opz-nd-cards::-webkit-scrollbar {
    width: 9px;
}
.opz-nd-cards::-webkit-scrollbar-track {
    background: #e8e8e8;
    border-radius: var(--opz-border-radius-2);
}
.opz-nd-cards::-webkit-scrollbar-thumb {
    background: #686868;
    border-radius: var(--opz-border-radius-2);
    border: 2px solid #e8e8e8;
}
.opz-nd-cards::-webkit-scrollbar-thumb:hover {
    background: var(--opz-accent);
}
.opz-nd-card {
    padding: 7px 8px 7px 11px;
    border: var(--opz-border-base);
    border-left: 4px solid transparent;
    border-radius: var(--opz-border-radius-2);
    margin-bottom: 4px;
    cursor: pointer;
    background: var(--opz-color-bg);
}
.opz-nd-card:hover {
    background: #f7f7f7;
}
.opz-nd-card.sel {
    background: #eaf6fd;
}
.opz-nd-card--red {
    border-left-color: #d64541;
}
.opz-nd-card--yellow {
    border-left-color: #f0b429;
}
.opz-nd-card-name {
    font-weight: 600;
    font-size: 12px;
    word-break: break-word;
    line-height: 1.3;
}
.opz-nd-card-meta {
    font-size: 11px;
    color: #666;
    margin-top: 2px;
}
.opz-nd-card-type {
    font-size: 10.5px;
    margin-top: 2px;
    color: #888;
}
.opz-nd-right {
    flex: 1 1 auto;
    overflow: auto;
    padding: 5px;
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
    min-width: 0;
}
.opz-nd-field {
    display: flex;
    flex-direction: column;
}
.opz-nd-label {
    font-size: 11px;
    font-weight: 700;
    padding: 2px 6px;
    background: var(--opz-bg-title);
    border: solid var(--opz-border-color);
    border-top-width: 1px;
    border-bottom-width: 0;
    border-right-width: 1px;
    border-left-width: 1px;
    border-radius: 5px 5px 0 0;
    letter-spacing: 0.3px;
}
.opz-nd-value {
    font-size: 12px;
    border: var(--opz-border-base);
    border-radius: 0 0 5px 5px;
    margin: 0 0 5px 0;
    padding: 2px 5px;
    word-break: break-word;
    line-height: 1.4;
}
.opz-nd-num {
    display: inline-block;
    margin: 0 6px 4px 0;
}
a.opz-nd-num {
    color: #0077b6 !important;
}
.opz-nd-empty {
    color: #999;
    padding: 20px;
    text-align: center;
    font-size: 12px;
}
.opz-nd-checko {
    display: inline-block;
    margin-left: 6px;
    padding: 0 7px;
    border: 1px solid #7fb3e8;
    border-radius: var(--opz-border-radius-2);
    background: #eaf3ff;
    color: #0b3d5c !important;
    font-size: 11px;
    font-weight: 600;
    line-height: 17px;
    text-decoration: none !important;
    white-space: nowrap;
}
.opz-nd-checko:hover {
    background: #d9eaff;
    text-decoration: none !important;
}
.opz-nd-sources {
    flex: 0 0 auto;
    margin: 5px 5px 0 5px;
    padding: 5px 7px;
    font-size: 11px;
    line-height: 1.35;
    background: #eaf6fd;
    border-radius: var(--opz-border-radius-2);
    color: #343846;
}
.opz-nd-sources a {
    color: #0077b6 !important;
    text-decoration: underline;
}
.opz-nd-sources a:hover {
    text-decoration: none;
}

/* === 22. Основания отклонений === */
#opz-rj-window {
    width: min(990px, 96vw);
    height: min(700px, 92vh);
    min-width: min(560px, 96vw);
    min-height: min(320px, 92vh);
}
#opz-rj-window .opz-window-content {
    display: grid;
    grid-template-columns: clamp(150px, 23%, 225px) minmax(0, 1fr);
    gap: 6px;
    overflow: hidden;
    min-height: 0;
    grid-template-rows: minmax(0, 1fr);
}
.opz-rj-filters,
.opz-rj-main {
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-1);
    padding: 6px;
    min-width: 0;
}
.opz-rj-filters {
    overflow: auto;
}
.opz-rj-main {
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.opz-rj-list {
border-radius: var(--opz-border-radius-2);
    border: var(--opz-border-base);
    overflow: auto;
    min-height: 0;
    scrollbar-gutter: stable;
    scrollbar-width: thin;
    flex: 1;
    padding: 5px 0 5px 5px;
}
.opz-rj-options label {
    display: flex;
    align-items: center;
    gap: 5px;
    cursor: pointer;
    padding: 4px;
    margin: 0 0 3px 0;
}
.opz-rj-options label:hover {
    background: var(--opz-bg-title);
    border-radius: 5px;
}
.opz-rj-options input {
    margin: 0;
    accent-color: var(--opz-petrovich-btn-bg);
}
.opz-rj-head input {
    flex: 1;
    min-width: 0;
    box-sizing: border-box;
    padding: 7px;
    border: 0;
    border-radius: 5px 0 0 5px;
    background: var(--opz-bg-title);
    color: var(--opz-font-color-main);
    font-family: inherit;
    font-size: 12px;
    line-height: 1.4;
}
.opz-rj-mode {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin: 7px 0 4px;
    background: var(--opz-bg-title);
    padding: 2px;
    border-radius: 7px;
}
.opz-rj-mode button {
    border: 0;
    min-width: 10px;
    background: transparent;
    color: #394859 !important;
    font: 600 11px/1.2 system-ui;
    padding: 5px 1px;
    border-radius: var(--opz-border-radius-2);
    cursor: pointer;
    text-wrap: balance;
}
.opz-rj-mode button[aria-pressed="true"] {
    background: var(--opz-petrovich-btn-bg);
    color: white !important;
}
.opz-rj-hint {
    margin: 0 0 5px;
    padding: 5px;
    color: #556578;
    background: #eaf6fd;
    border-radius: var(--opz-border-radius-2);
    font-size: 11px;
    text-align: center;
    line-height: 1;
}
.opz-rj-card mark {
    background: #ffeb94;
    color: inherit;
    padding: 0;
    border-radius: 2px;
}
.opz-rj-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.opz-rj-card .opz-rj-head {
    background: var(--opz-bg-title);
    border-radius: var(--opz-border-radius-2);
    padding: 4px 8px;
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.opz-rj-expand {
    border: none;
    border-radius: var(--opz-border-radius-2);
    background: var(--opz-petrovich-btn-bg);
    cursor: pointer;
    padding: 1px 8px 2px 8px;
    width: stretch;
    margin-bottom: 5px;
    font-family: inherit;
    font-weight: 600;
}
.opz-rj-reset {
    height: 30px;
    min-width: 10px;
    padding: 0 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--opz-petrovich-btn-bg);
    border: 0;
    border-radius: 0 5px 5px 0;
    font-size: 13px;
    cursor: pointer;
}
.opz-rj-main .opz-rj-more {
    background: var(--opz-petrovich-btn-bg);
    border-radius: var(--opz-border-radius-2);
    padding: 4px 5px;
    margin: 0 3px 0 0;
    width: stretch;
}
.opz-rj-status:empty {
    display: none;
}
.opz-rj-status,
.opz-rj-count,
.opz-rj-meta {
    color: #526277;
}
.opz-rj-card {
    border: var(--opz-border-base);
    border-radius: var(--opz-border-radius-2);
    padding: 5px 5px 0 5px;
    margin: 0 3px 5px 0;
}
.opz-rj-head a {
    font-weight: 650;
    color: #0069b8;
    text-decoration: none;
    font-variant-numeric: tabular-nums;
}
.opz-rj-tags {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 3px;
}
.opz-rj-tags-left {
    display: flex;
    padding: 3px 8px;
    background: var(--opz-bg-title);
    border-radius: var(--opz-border-radius-2);
    }
.opz-rj-tag {
padding: 1px 5px;
    font-size: 11px;
    background: #e8f5ff;
    border: 1px solid #b5ddfa;
    color: #135a8b;
    border-radius: var(--opz-border-radius-2);
}
.opz-rj-danger {
    background: #ffedef;
    border-color: #f6bac0;
    color: #a52839;
}
.opz-rj-reason,
.opz-rj-meta {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    margin: 4px 0 4px 0;
    line-height: 1.3;
}
.opz-rj-reason:not(.opz-rj-full) {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 6;
    overflow: hidden;
}
.opz-rj-meta b {
    margin-right: 4px;
}
`;

    // ============ ОФОРМЛЕНИЕ РТС ПО НАСТРОЙКЕ ============
    const UPGRADE_CSS = `
.header {
    margin: 0;
    padding-top: 12px;
    min-height: 60px;
    height: auto !important;
    height: 104px;
    position: relative;
    font: 14px / 21px ProximaNova, Arial;
}
.header__user { left: 0; top: 5px; width: 30%; }
.header__authorization { position: absolute; right: 0; top: 20px; }
.header__table { display: none; }
.header__date { position: absolute; right: 0; font-size: 14px; line-height: 5px; }
.header__logo { display: none; }
.menu_main { padding: 10px 5px; background: #4c4c4e; font: 14px / 14px ProximaNova, Arial; margin-bottom: 0; }
.breadcrumbs { font: 13px / 16px ProximaNova, Arial; margin-bottom: 0; }
.section-links { height: auto; }
.section-links a, .section-links span { font: 16px / 27px ProximaNovaBold, Arial; }
.k-grid-header th.k-header>.k-link { line-height: 12px; }
.helpers_row { padding: 3px 5px 0 5px; }
.box6 { padding: 0 10px 0 5px; margin-bottom: 3px; }
.fs-m { font-size: 12px; line-height: 20px; }
`;

    // Запускаем после инициализации всех констант, включая встроенные ресурсы.
    init();
})();
