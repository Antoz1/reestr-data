// ==UserScript==
// @name        Петрович AI
// @namespace   PAI
// @description Makes Zakupki better.
// @license MIT
// @downloadURL https://github.com/Antoz1/reestr-data/raw/refs/heads/main/PetrovichAI.user.js
// @updateURL https://github.com/Antoz1/reestr-data/raw/refs/heads/main/PetrovichAI.meta.js
// @author      antoz
// @homepage    https://antoz.ru/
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
// @version     0.3.0
// ==/UserScript==

(function () {
    'use strict';

    // ============ PAGE WINDOW ============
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
        try {
            if (hasGM) GM_setValue(key, value);
        } catch (e) {}
        try {
            localStorage.setItem(key, value);
        } catch (e) {}
    }

    // ============ ВСТРОЕННЫЕ РЕСУРСЫ ============

    const EMBEDDED_CSS_MAIN = `
:root {
    --color-bg: #fff;
    --bg-title: #eff0f2;
    --petrovich-btn-bg: #0077ff;
    --border-radius-1: 10px;
    --border-radius-2: 5px;
    --border-base: solid 1px #e0e2e7;
    --font-color-main: #000;
    --font-color-hint: #9aa0a6;
    --font-color-btn: #fff;
}

/* ===== Panel ===== */
#opz-panel {
    position: fixed;
    top: 5px;
    right: 0;
    width: 220px;
    z-index: 2147483645;
    display: flex;
    flex-direction: column;
    font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    pointer-events: none;
    transition: transform 0.3s ease;
}
#opz-panel > * { pointer-events: auto; }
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
    border-color: #e0e2e7;
    border-top-width: 1px;
    border-left-width: 1px;
    border-bottom-width: 0;
    border-right-width: 0;
    border-radius: 10px 0 0 0;
    background: var(--bg-title);
    align-items: center;
    align-content: flex-start;
    justify-content: center;
}

.opz-menu-btn {
    padding: 2px 4px;
    min-width: 26px;
    border: 1px solid rgb(224 226 231);
    border-radius: var(--border-radius-2);
    background: #ffffff;
    color: #20455b !important;
    font: inherit;
    font-size: 14px;
    flex: 0 0 auto;
    cursor: pointer;
    transition: transform .12s;
    white-space: nowrap;
    margin: 0;
}
.opz-menu-btn:disabled { opacity: .55; cursor: wait; }

#opz-panel-settings { padding: 2px 6px; border-radius: var(--border-radius-2); font-size: 14px; }

#opz-panel-settings-popup {
    position: absolute;
    top: 0px;
    right: 223px;
    width: max-content;
    border-radius: 10px;
    background: var(--color-bg);
    border: var(--border-base);
    display: none;
    z-index: 2;
}
#opz-panel-settings-popup.open { display: block; }
.opz-setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    border: var(--border-base);
    margin: 5px;
    border-radius: var(--border-radius-2);
    padding: 5px;
    font-size: 12px;
}
.opz-setting-row label { flex: 1; }
.opz-setting-row input[type="checkbox"] {
    border: 2px solid #00a1f4;
    border-radius: 10px;
    box-shadow: inset 0 0 0 2px #1e8cc5;
    width: 20px;
    height: 20px;
    cursor: pointer; }
.opz-setting-row input[type="range"] { width: 90px; cursor: pointer; padding: 6px 0; flex-shrink: 0; }
#opz-fontsize-val {
    border-radius: var(--border-radius-2);
    background: #eaf6fd;
    padding: 1px 4px; }

/* ===== Info ===== */
#opz-panel-info {
    max-height: calc(100vh - 220px);
    overflow-y: auto;
    padding: 2px 5px;
    border-style: solid;
    border-color: #e0e2e7;
    border-top-width: 0;
    border-bottom-width: 1px;
    border-left-width: 1px;
    border-right-width: 0;
    border-radius: 0 0 0 10px;
    background: var(--color-bg);
}
.opz-info-updated { right: 5px; position: absolute; font-size: 10px; cursor: default; }
.opz-info-section { margin-bottom: 5px; }
.opz-info-section:last-child { margin-bottom: 0; }
.opz-info-section-title { font-weight: 700; margin-bottom: 4px; cursor: default; }
.opz-info-row { font-size: 12px; margin-bottom: 5px; word-wrap: break-word; word-break: break-word; }
.opz-info-row a {
    color: var(--font-color-btn);
    background: #00a1f4;
    padding: 1px 3px 2px 3px;
    border-radius: 4px;
    text-decoration: none;
}
.opz-info-row b { color: var(--font-color-btn); }
.opz-remaining { font-weight: 600; font-size: 11px; cursor: default; }
.opz-remaining.urgent {color: #ff0000; cursor: default; }
.opz-remaining.normal { color: #4caf50; }
.opz-info-empty { font-size: 11px; text-align: center; align-content: center; }
.opz-marker { display: inline-block; padding: 2px; border-radius: 4px; font-size: 11px; }
.opz-marker-sign { background: #ffd83a; cursor: default; border: 1px solid #bfa129; }
.opz-marker-pub { background: #4caf50; cursor: default; }

/* ===== Windows ===== */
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
    border: var(--border-base);
    background: var(--color-bg);
    font-size: 12px;
    font-family: system-ui;
    line-height: 1.45;
}
.opz-window.open { display: flex; }

.opz-window-header {
    flex: 0 0 auto;
    display: flex; align-items: center; justify-content: space-between;
    gap: 10px; padding: 2px 10px;
    cursor: move;
}
.opz-window-title { font-weight: 500; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.opz-window-close {
    min-width: 5px;
    margin: 4px 0 0 0;
    width: 12px;
    height: 12px;
    display: flex;
    align-items: center;
    border: 0;
    border-radius: var(--border-radius-2);
    color: #2c2d2e !important;
    font-size: 25px;
    padding: 5px;
    cursor: pointer;
    background: 0;
}
.opz-window-close:hover { background-color: #ebecf0; }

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
.opz-window-content--push { padding: 0 7px 7px 7px; }

.opz-window-footer {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 7px 7px 7px;
}
.opz-window-footer[hidden] { display: none; }
.opz-window-copy {
min-width: 10px;
    padding: 4px;
    width: 100%;
    display: inline-flex;
    justify-content: center;
    border: 0;
    border-radius: var(--border-radius-2);
    font-weight: 500;
    font-family: inherit;
    font-size: 12px;
    cursor: pointer;
    background: var(--petrovich-btn-bg);
    transition: transform .12s, background .12s;
}


.opz-hc-clear:disabled, .opz-window-copy:disabled, .opz-menu-btn.opz-menu-btn--active:disabled { opacity: .5; cursor: default; transform: none; background: #9aa0a6; box-shadow: none; }

.opz-calc-copy-type.copied, .opz-window-copy.copied, .opz-push-copy.copied, .opz-cn-mini.copied, .opz-percent-result.opz-copied { background: #4caf50; }

.opz-calc-btn:hover, .opz-hc-undo:hover, .opz-menu-btn.opz-menu-btn--active:hover, .opz-hc-add:hover, .opz-hc-btn:hover, .opz-cn-plus:hover, .opz-grbs-refresh:hover,
.opz-grbs-holidays:hover, .opz-window-copy:hover, .opz-push-copy:hover, .opz-menu-btn:hover, .opz-calc-copy-type:hover, .opz-cn-link:hover, .opz-cn-mini:hover,
.opz-cn-mini.danger:hover, .opz-info-row a:hover, .opz-percent-result:hover, .opz-grbs-copy:hover { filter: brightness(0.9); }

.opz-calc-btn:active, .opz-hc-btn:active, .opz-registry-btn:active, .opz-cn-mini.danger:active, .opz-cn-plus:active, .opz-grbs-refresh:active, .opz-grbs-holidays:active,
.opz-window-copy:active, .opz-push-copy:active, .opz-window-close:active, .opz-menu-btn:active, .opz-cn-link:active, .opz-grbs-copy:active { box-shadow: inset 0px 0px 6px -2px #4b4b4b; }

.opz-registry-btn:hover, a.opz-registry-btn:active, a.opz-registry-btn:hover, a.opz-registry-btn:focus { filter: brightness(0.9); color: black; text-decoration: none; }

/* ===== OPZ ===== */
#opz-opz-window .opz-window-content { border: var(--border-base); border-radius: var(--border-radius-1); margin: 0 5px 5px 5px; padding: 5px;}
#opz-opz-window .opz-window-content:focus { box-shadow: inset 0 0 0 2px rgb(204 228 255); }
#opz-opz-window { background: var(--color-bg); }

/* ===== OPZ push ===== */
#opz-push-window .opz-window-content { border: var(--border-base); border-radius: var(--border-radius-1); margin: 0 5px 5px 5px; }
#opz-push-window { background: var(--color-bg); }

/* ===== Push protocol ===== */
.opz-push-layout { display: flex; flex-direction: column; }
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
.opz-push-table td.col-purchase { width: 55%; word-break: break-word; }
.opz-push-table th.col-cb,
.opz-push-table td.col-cb {
    width: 7.5%;
    text-align: center;
    align-content: center;
}
.opz-push-table input[type="checkbox"] {
    border: 2px solid #00a1f4;
    border-radius: 10px;
    box-shadow: inset 0 0 0 2px #1e8cc5;
    width: 20px;
    height: 20px;
    cursor: pointer;
}

.opz-push-footer { margin-top: 5px; }
.opz-push-message {
    padding: 4px 8px; margin: 5px 0 0 0;
    border-radius: var(--border-radius-2);
    background: #eaf6fd;
    white-space: pre-wrap;
    word-break: break-word;
}

.opz-push-section td {
    background: rgb(239 240 242);
    font-weight: 500;
    font-size: 12px;
    padding: 2px 5px !important;
    border-radius: var(--border-radius-2);
}
.opz-push-badge {
    display: inline-block;
    padding: 1px 7px;
    margin-left: 6px;
    float: right;
    border-radius: var(--border-radius-2);
    background: rgb(0 197 42 / 20%);
    color: #067d00;
    font-size: 10px;
    font-weight: 700;
    font-family: inherit;
    vertical-align: middle;
}

/* ===== Scribe ===== */
#opz-scribe {
    position: fixed;
    right: 250px;
    left: auto;
    top: 10px;
    width: 50px; height: 50px;
    z-index: 2147483645;
    opacity: 0;
    transition: opacity .8s ease;
    cursor: pointer;
    pointer-events: none;
}
#opz-scribe.visible { opacity: 1; pointer-events: auto; }
#opz-scribe img { width: 90px; height: 90px; object-fit: contain; display: block; }

#opz-scribe-bubble {
    position: absolute;
    right: 40px;
    left: auto;
    top: 15px;
    min-width: 240px;
    max-width: 280px;
    padding: 8px;
    border-radius: 15px;
    background: var(--color-bg);
    border: solid 2px #bcbec0;
    color: var(--font-color-main);
    font: 12px/1.1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    opacity: 0;
    transition: opacity .3s ease;
    pointer-events: none;
    word-wrap: break-word;
}
#opz-scribe-bubble::after {
    content: '';
    position: absolute;
    right: -8px;
    top: 24%;
    left: auto;
    bottom: 15px;
    width: 0; height: 0;
    border-top: 8px solid transparent;
    border-bottom: 8px solid transparent;
border-left: 8px solid rgb(188 190 192);
    border-right: 0;
}
#opz-scribe-bubble.visible { opacity: 1; }

/* ===== Percent calculator (App504) ===== */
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
    border-radius: var(--border-radius-2);
    cursor: pointer;
    background: none;
}
.opz-percent-eq { font-weight: 700; margin-top: 3px;}
.opz-percent-result {
    cursor: pointer;
    background: #d4d3d3;
    padding: 3px 8px;
    border-radius: var(--border-radius-2);
}
.opz-calc-badge { float: right; padding: 0 6px; border-radius: var(--border-radius-2); background: rgba(0,161,244,.28); }

/* ===== Participant-involvement page highlighting ===== */
.opz-hl-prefix {
    background: #4949494f;
    padding: 1px 3px;
    border-radius: var(--border-radius-2);
    text-decoration: none;
}
.opz-hl-year {
background: #ff8888;
    padding: 1px 3px;
    border-radius: var(--border-radius-2);
    text-decoration: none;
}
.opz-hl-seq {
background: #acdaf3;
    padding: 1px 3px;
    border-radius: var(--border-radius-2);
    text-decoration: none;
}

/* ===== Calculator window ===== */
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
    border: var(--border-base);
    border-radius: var(--border-radius-1);
    scrollbar-width: thin;
    box-sizing: border-box;
    min-height: 0;
}
.opz-calc-right {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 7px;
    border: var(--border-base);
    border-radius: var(--border-radius-1);
    scrollbar-width: thin;
    box-sizing: border-box;
    min-height: 0;
}
.opz-calc-date-row {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    background: var(--bg-title);
    border-radius: var(--border-radius-2);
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
    border-radius: var(--border-radius-2);
    text-align: center;
    font-weight: 500;
    font-size: 13px;
}
#opz-calc-reset-date, #opz-calc-holidays-btn {
    font-size: 12px;
    font-family: inherit;
    font-weight: 600;
}
.opz-calc-btn {
    padding: 2px 5px 3px 5px;
    border: 0 !important;
    border-radius: var(--border-radius-2);
    min-width: 50px;
    background: var(--petrovich-btn-bg);
    border: var(--border-base);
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
    border-radius: var(--border-radius-2);
    text-align: center;
}
.opz-calc-type {
    margin-top: 3px;
    padding: 3px;
    border: 1px solid rgb(224 226 231);
    border-radius: var(--border-radius-2);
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
    border-radius: var(--border-radius-2);
    cursor: pointer;
    background: var(--petrovich-btn-bg);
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
    border-top: dashed 1px #e0e2e7;
}
.opz-calc-stage-label { flex: 1; text-align: end; }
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
.opz-calc-stage-unit { font-size: 10px; color: #555; min-width: 26px; flex-shrink: 0; }
.opz-calc-stage-arrow { font-size: 16px; }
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
    border-radius: var(--border-radius-2);
    border-left: 3px solid #479dff;
}
.opz-calc-group-date {
    font-weight: 500;
    background: var(--bg-title);
    border-radius: var(--border-radius-2);
    padding: 4px 8px;
}
.opz-calc-group-row {
    padding: 4px;
    margin-top: 3px;
    word-break: break-word;
    border-radius: var(--border-radius-2);
    border: var(--border-base);
    line-height: 1.3;
}
.opz-calc-empty {
    text-align: center;
    color: #888;
    padding: 20px;
    font-size: 12px;
}

/* ===== Holidays window ===== */
#opz-holidays-window {
width: 330px;
height: auto;
max-height: 460px;
min-height: 240px;
}
#opz-holidays-window .opz-window-content { scrollbar-width: thin; scrollbar-color: #686868 #e8e8e8; border: var(--border-base); border-radius: var(--border-radius-1); margin: 0 7px 7px 7px; padding-top: 5px;}
#opz-holidays-window .opz-window-content::-webkit-scrollbar { width: 10px; }
#opz-holidays-window .opz-window-content::-webkit-scrollbar-track { background: #e8e8e8; border-radius: 5px; }
#opz-holidays-window .opz-window-content::-webkit-scrollbar-thumb { background: #686868; border-radius: 5px; border: 2px solid #e8e8e8; }
#opz-holidays-window .opz-window-content::-webkit-scrollbar-thumb:hover { background: #00a1f4; }
.opz-hc {
    padding: 5px;
    border: var(--border-base);
    border-radius: var(--border-radius-1);
    background: var(--color-bg);
    word-break: normal;
}
.opz-hc-row { position: relative; display: flex; align-items: flex-start; gap: 2px; }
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
    background: var(--bg-title);
    font-family: inherit;
    font-size: 12px;
    line-height: 1.4;
}
.opz-hc-input:focus { box-shadow: 0 0 0 2px rgb(204 228 255); }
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
    background: #f0f1f3;
    color: #000 !important;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
}
.opz-hc-add {
    border: 0;
    border-radius: 0;
    background: #f0f1f3;}
.opz-hc-native { position: absolute; right: 0; bottom: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none; border: 0; padding: 0; }
.opz-hc-status { min-height: 0; margin-top: 4px; font-size: 11px; line-height: 1.35; color: #555; }
.opz-hc-status.ok { color: #0f7b4d; }
.opz-hc-status.warn { color: #b26a00; }
.opz-hc-status.err { color: #e21e32; }
.opz-hc-undo {
margin-left: 4px;
padding: 0 4px;
border: 1px solid #0aa5f4;
border-radius: var(--border-radius-2);
background: #fff;
color: #0077b6 !important;
font-size: 10px;
cursor: pointer;
}
.opz-hc-head {
display: flex; align-items: center; justify-content: space-between;
gap: 6px;
    border-radius: 5px;
    background: var(--bg-title);
    margin: 2px 0;
    padding: 4px 6px;
font-weight: 700;
}
.opz-hc-clear {
    padding: 2px 8px;
    min-width: 10px;
    border: none;
    background: var(--petrovich-btn-bg);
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
.opz-hc-chips::-webkit-scrollbar { width: 8px; }
.opz-hc-chips::-webkit-scrollbar-track { background: #ececec; border-radius: 4px; }
.opz-hc-chips::-webkit-scrollbar-thumb { background: #9a9a9a; border-radius: 4px; border: 2px solid #ececec; }
.opz-hc-chips::-webkit-scrollbar-thumb:hover { background: #00a1f4; }
.opz-hc-year { display: flex; align-items: flex-start; gap: 4px; margin-bottom: 3px; }
.opz-hc-year-label { flex: 0 0 34px; padding-top: 2px; font-size: 11px; font-weight: 700; color: #343846; }
.opz-hc-year-chips { display: flex; flex-wrap: wrap; gap: 3px; flex: 1; min-width: 0; }
.opz-hc-chip {
display: inline-flex; align-items: center; gap: 2px;
padding: 1px 2px 1px 6px;
border: 1px solid #0aa5f4;
border-radius: var(--border-radius-1);
background: #eaf7ff;
color: #0b3d5c;
font-size: 11px; line-height: 1.4;
}
.opz-hc-chip--mute { border-color: #cfcfcf; background: #f0f0f0; color: #8a8a8a; }
.opz-hc-chip--official { border-color: #f0a3ad; background: #fdeef0; color: #9c1122; }
.opz-hc-chip-x {
    min-width: 5px;
width: 13px; height: 13px;
padding: 0;
display: flex; align-items: center; justify-content: center;
border: none; border-radius: 50%;
background: transparent;
color: inherit !important;
font-size: 13px; line-height: 1;
cursor: pointer;
opacity: .6;
}
.opz-hc-chip-x:hover { opacity: 1; background: #e21e32; color: var(--font-color-btn); }
.opz-hc-empty { padding: 4px; color: #9aa0a6; }
.opz-hc-note { background: #ecf8ff;
    border-radius: var(--border-radius-2);
    padding: 5px;
    font-size: 11px;
    }
.opz-holidays-official-title {
margin: 6px 0 4px; font-weight: 700;
}
.opz-holidays-list { border: var(--border-base);
    border-radius: var(--border-radius-2); }
.opz-holidays-year { margin-bottom: 10px; }
.opz-holidays-year h4 {
margin: 7px 7px 2px 7px;
    font-size: 13px;
padding: 4px 8px;
background: var(--bg-title);
border-radius: var(--border-radius-2);
}
.opz-holidays-month { padding: 0 10px; }

/* ===== Registries window ===== */
#opz-registries-window { width: auto; min-width: 180px; height: auto; min-height: 90px; resize: none; }
.opz-registries { border: var(--border-base);
    border-radius: var(--border-radius-1);
    padding: 5px;
    display: flex;
    flex-direction: column;
    gap: 3px; }
.opz-registry-btn {
    display: block;
    padding: 1px;
    background: #ffffff;
    color: #2b2c2e;
    font-weight: 500;
    text-decoration: none;
    border-radius: var(--border-radius-2);
    text-align: center;
    font-size: 14px;
    border: 1px solid rgb(224 226 231);
    transition: transform .12s, background .12s;
}
`;

    const EMBEDDED_CSS_UPGRADE = `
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

    const EMBEDDED_TIPS = [
        'При помощи обыкновенного фена для волос можно сделать джакузи в домашних условиях.',
        'Зеленка ускоряет рост волос и способствует их укреплению.',
        'Если посмотреть на солнце через лупу можно разглядеть пятно похожее на котенка.',
        'Если кто-то просит совета, делайте вид, что не слышите.',
        'Коровы мычат с региональным акцентом.',
        'В жаркую погоду нектар может забродить, а пчелы напиться. «Пьяных» пчел обратно в улей не пускают.',
        'Человеческое тело может произвести достаточно углерода при кремации, чтобы сделать 200 карандашей.',
        'Муравьи спят 250 раз в день.',
        'Самая длинная женская борода была размером 36 сантиметров.',
        'Единственное число для спагетти — спагетто.',
        'Если съесть полкило миндаля, можно отравиться цианидом.',
        'Писателя Роальда Даля похоронили с кием и шоколадками.',
        'А вы знали, что кофе помогает от альцгеймера?',
        'Крот за одну ночь способен прорыть тоннель длиной 76 метров.',
        'У улитки около 25 000 зубов.',
        'Глаз устрицы больше чем ее мозг.',
        'Водители автомобилей убивают больше людей, птиц, кошек и собак, чем охотники.'
    ];

    const EMBEDDED_ANSWERS = [
        'Нам не о чем больше говорить. До свидания!',
        'Я завидую тем, кто тебя не знает.',
        'Хотел бы я, чтобы мы были незнакомы.',
        'Думаю, будет лучше, если мы оба притворимся, что никогда не встречались.',
        'Я никогда не забываю лиц, но в твоем случае сделаю исключение.',
        'Избавь меня от своей компании.',
        'Я собираюсь свалить отсюда, и тебе советую.',
        'Ты мне больше нравился, как незнакомец.',
        'У меня достаточно средних пальцев, чтобы выразить все мои чувства к тебе.',
        '«Приятно было познакомиться».',
        'Я думаю, нам нет необходимости больше видеться.',
        'Слушай, я сейчас очень занят. Позвоню, когда освобожусь.',
        'Я дам тебе знать, когда ты начнешь что-то значить для меня.',
        'Когда-нибудь и я смогу понажимать на тебя.',
        'Хаватит тыкать.',
        'Я рассказал о тебе своему психологу.',
        'То, что меня не убивает, разочаровывает меня.',
        'Приятного тебя дня, где-то в другом месте.',
        'Подожди 10 секунд. Мне нужно уйти.'
    ];

    // ============ GIF СКРЕПЫША ============
    const SCRIBE_GIF_URL = 'data:image/gif;base64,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';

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
        try {
            const raw = readStorage(STORAGE_SETT);
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            return {};
        }
    }

    function saveSettings(s) {
        try {
            writeStorage(STORAGE_SETT, JSON.stringify(s));
        } catch (e) {}
    }
    let settings = loadSettings();

    // ============ ПРИМЕНЕНИЕ CSS UPGRADE ============
    function applyUpgradeCss() {
        const enabled = settings.upgradeCss !== false;
        if (!isLkPage()) return;
        const style = injectStyles('opz-rts-upgrade-css', EMBEDDED_CSS_UPGRADE);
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
    const PANEL_TOGGLE_CSS = `
.opz-menu-btn.opz-menu-btn--active {
    background: var(--petrovich-btn-bg);
    color: #fff !important;
    font-weight: 500;
}
`;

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
        injectStyles('opz-panel-toggle-css', PANEL_TOGGLE_CSS);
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

        updatePanelVisibility();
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

    // ============ INFO ============
    function loadInfo() {
        try {
            const raw = readStorage(STORAGE_INFO);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    }

    function saveInfo(info) {
        try {
            writeStorage(STORAGE_INFO, JSON.stringify(info));
        } catch (e) {}
    }

    function loadHistory() {
        try {
            const raw = readStorage(STORAGE_HISTORY);
            const parsed = raw ? JSON.parse(raw) : null;
            const list = (parsed && Array.isArray(parsed.purchases)) ? parsed.purchases : [];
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
        try {
            writeStorage(STORAGE_HISTORY, JSON.stringify({
                purchases
            }));
        } catch (e) {}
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

        const bySection = {
            vtor: [],
            itogi: [],
            predpisanie: []
        };
        info.purchases.forEach((p) => {
            p.categories.forEach((cat) => {
                if (cat.type === 'vtor') bySection.vtor.push({ p, suffix: '' });
                if (cat.type === 'itogi') bySection.itogi.push({ p, suffix: cat.suffix || '' });
                if (cat.type === 'predpisanie') bySection.predpisanie.push({ p, suffix: '' });
            });
        });

        const sections = [{
            key: 'vtor',
            title: 'Р2:'
        },
                          {
                              key: 'itogi',
                              title: 'Итоги:'
                          },
                          {
                              key: 'predpisanie',
                              title: 'Предписание:'
                          }
                         ];

        let html = `<div class="opz-info-updated" title="Актуальность данных">${escapeHtml(info.updatedAt)}</div>`;
        sections.forEach((s) => {
            const rows = bySection[s.key];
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
                const rmLink = `<a href="${escapeHtml(rmSearchUrl(p.last3))}" target="_blank" rel="noopener noreferrer" style="background: #c10a1a; font-size: 12px;" title="Найти в Redmine">RM</a>`;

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
        } else if (t.includes('исполните предписание')) {
            cats.push({
                type: 'predpisanie',
                suffix: ''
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
    document.addEventListener('pointerdown', (e) => {
        const t = e.target;
        if (t && t.closest && t.closest('.k-pager-sizes')) tableAutoSize.userLocked = true;
    }, true);
    document.addEventListener('keydown', (e) => {
        const t = e.target;
        if (t && t.closest && t.closest('.k-pager-sizes')) tableAutoSize.userLocked = true;
    }, true);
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

    function waitForTableUpdate(beforeSig, timeoutMs = 35000) {
        return new Promise((resolve) => {
            const started = Date.now();
            let lastSig = '',
                stable = 0;
            const tick = () => {
                const table = getTable();
                if (table) {
                    const sig = getTableSignature();
                    const count = table.querySelectorAll('tbody tr').length;
                    if (count > 0 && sig !== beforeSig) {
                        if (sig === lastSig) stable++;
                        else {
                            lastSig = sig;
                            stable = 0;
                        }
                        if (stable >= 2) return resolve(table);
                    } else if (Date.now() - started > 5000 && count === 0) {
                        if (sig === lastSig) stable++;
                        else {
                            lastSig = sig;
                            stable = 0;
                        }
                        if (stable >= 2) return resolve(table);
                    } else {
                        lastSig = sig;
                        stable = 0;
                    }
                }
                if (Date.now() - started >= timeoutMs) return resolve(getTable());
                setTimeout(tick, 500);
            };
            tick();
        });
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
                clear.click();
                await sleep(400);
            }
            clearDateInput('PublishDateFrom');
            clearDateInput('PublishDateTo');
            const today = new Date();
            setDateInput('ApplicationEndDateFrom', today);
            setDateInput('ApplicationEndDateTo', today);
            await sleep(300);
            const before = getTableSignature();
            const search = document.querySelector('.searchButton') || document.querySelector('input[type="submit"][value="Найти"]');
            if (!search) throw new Error('Не найдена кнопка «Найти».');
            search.click();
            const table = await waitForTableUpdate(before, 35000);
            const rows = parseTable(table);
            showWindow('opz-opz-window', 'ОПЗ на сегодня', buildOpzMessage(rows), {
                contenteditable: true,
                copyTarget: 'self'
            });
            if (clear) {
                const sigAfterClear = getTableSignature();
                clear.click();
                await waitForTableUpdate(sigAfterClear, 20000);
                await sleep(500);
            }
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
            const raw = readStorage(HOLIDAYS_STORAGE_KEY);
            const c = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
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
            writeStorage(HOLIDAYS_STORAGE_KEY, JSON.stringify({
                timestamp: Date.now(),
                years: cache.years,
                meta: cache.meta
            }));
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
            `http://xmlcalendar.ru/data/ru/${year}/calendar.xml`,
            `https://cdn.jsdelivr.net/gh/xmlcalendar/data@master/ru/${year}/calendar.xml`,
            `https://cdn.jsdelivr.net/gh/xmlcalendar/data@main/ru/${year}/calendar.xml`,
            `https://raw.githubusercontent.com/xmlcalendar/data/master/ru/${year}/calendar.xml`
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
            const hadGood = !!(cache.years[year] && m && m.ok);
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
            c.meta = {};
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
        if (!isFinite(y) || !isFinite(m) || !isFinite(d)) return null;
        if (y < 100) y += 2000;
        if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return null;
        const dt = new Date(y, m - 1, d);
        dt.setHours(0, 0, 0, 0);
        if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
        return dt;
    }

    function hcKeyRu(key) {
        return `${key.slice(8, 10)}.${key.slice(5, 7)}.${key.slice(0, 4)}`;
    }

    function loadCustomHolidays() {
        try {
            const raw = readStorage(CUSTOM_HOLIDAYS_STORAGE_KEY);
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (!Array.isArray(parsed)) return [];
            return Array.from(new Set(parsed.filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)))).sort();
        } catch (e) {
            return [];
        }
    }

    function saveCustomHolidays(list) {
        try {
            writeStorage(CUSTOM_HOLIDAYS_STORAGE_KEY, JSON.stringify(Array.from(new Set(list)).sort()));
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
        leftHtml += '<button class="opz-calc-btn" id="opz-calc-reset-days" style="width: 100%; box-sizing: inherit;">Сбросить все дни в калькуляторе</button>';

        ['publish', 'changes'].forEach(mode => {
            leftHtml += `<div class="opz-calc-section-title">${mode === 'publish' ? 'Сроки публикации' : 'Сроки внесения изменений'}</div>`;
            CALC_TYPES.forEach(t => {
                leftHtml += `<div class="opz-calc-type" data-type="${t.key}" data-mode="${mode}">`;
                leftHtml += `<div class="opz-calc-type-title"><span>${escapeHtml(t.name)}</span><button class="opz-calc-copy-type" data-type="${t.key}" data-mode="${mode}" title="Копировать">Скопировать</button></div>`;
                t.stages[mode].forEach(stage => {
                    const unit = stage.source === 'pub' ? 'дн.' : 'р.дн.';
                    leftHtml += `<div class="opz-calc-stage" data-type="${t.key}" data-mode="${mode}" data-code="${stage.code}">`;
                    leftHtml += `<span class="opz-calc-stage-label">${escapeHtml(stage.code)} <span style="background: #ecf8ff;border-radius: var(--border-radius-2);padding: 2px 6px;">${escapeHtml(stage.label)}</span></span>`;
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
                    rightHtml += `<div class="opz-calc-group-row"><b style="background: #acdaf3;padding: 0 4px 2px 4px;border-radius: 5px;">${escapeHtml(display)}</b> · <span style="background: #acdaf3;padding: 0 4px 2px 4px;border-radius: 5px;">${escapeHtml(p.type || '—')}</span> · ${escapeHtml(p.name)} · <b>${escapeHtml(p.customer)}</b></div>`;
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
                try {
                    if (navigator.clipboard) {
                        await navigator.clipboard.writeText(text);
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
                        document.execCommand('copy');
                    } catch (copyErr) {}
                    ta.remove();
                }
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
<button class="opz-hc-btn opz-hc-add" id="opz-hc-add" type="button" title="Добавить (Enter)">➕</button>
<button class="opz-hc-btn" id="opz-hc-pick" type="button" title="Выбрать дату в календаре">📅</button>
<input type="date" class="opz-hc-native" id="opz-hc-native" tabindex="-1" aria-hidden="true">
</div>
<div class="opz-hc-status" id="opz-hc-status"></div>
<div class="opz-hc-head"><span>Мои даты (<span id="opz-hc-count">0</span>)</span><button class="opz-hc-clear" id="opz-hc-clear" type="button">Очистить всё</button></div>
<div class="opz-hc-chips" id="opz-hc-chips"></div>
<div class="opz-hc-note">Эти даты исключаются из расчёта сроков так же, как праздники.${warn ? `<br><b style="color:#b26a00">⚠ ${escapeHtml(warn)}</b>` : ''}</div>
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

    async function onCalcClick() {
        if (!await waitTableLock('calc')) {
            showWindow('opz-calc-window', 'Калькулятор сроков',
                       '<div style="padding:20px;color:#b26a00;">Таблица занята другой операцией. Повторите через несколько секунд.</div>', {
                noCopy: true
            });
            return;
        }
        try {
            const clear = document.querySelector('#ClearFilterButton') || document.querySelector('input[type="reset"].btn_clear');
            if (clear) {
                clear.click();
                await sleep(400);
            }
            setLotStates(['1']);
            await sleep(300);
            const before = getTableSignature();
            const search = document.querySelector('.searchButton') || document.querySelector('input[type="submit"][value="Найти"]');
            if (!search) throw new Error('Не найдена кнопка «Найти».');
            search.click();
            await waitForTableUpdate(before, 35000);
            await ensureTableSize100();
            await sleep(800);
            const rows = parseTable(getTable());
            await showCalcWindow(rows);
            if (clear) {
                const sig = getTableSignature();
                clear.click();
                await waitForTableUpdate(sig, 20000);
                await sleep(500);
            }
        } catch (e) {
            console.error('[Калькулятор]', e);
            showWindow('opz-calc-window', 'Калькулятор сроков',
                       `<div style="padding: 20px; color: red;">Ошибка: ${escapeHtml(e.message || e)}</div>`, {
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
            } else throw new Error('no ClipboardItem');
        } catch {
            const range = document.createRange();
            range.selectNodeContents(el);
            const sel = pageWin.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            try {
                document.execCommand('copy');
            } catch (e) {
                console.error(e);
            }
            sel.removeAllRanges();
        }
        btn.classList.add('copied');
        setTimeout(() => btn.classList.remove('copied'), 900);
    }

    // ============ СКРЕПЫШ ============
    const SCRIBE = {
        minIntervalMs: 5 * 60 * 1000,
        maxIntervalMs: 15 * 60 * 1000,
        tipDelayMs: 5 * 1000,
        tipDurationMs: 15 * 1000,
        hideDelayMs: 5 * 1000,
        answerDurationMs: 5 * 1000
    };
    let scribeEl, scribeBubble, scribeImg, scribeTimers = {
        show: null,
        hide: null,
        tip: null,
        tipHide: null,
        answer: null
    };
    let scribeTips = [],
        scribeAnswers = [];

    function createScribe() {
        if (scribeEl) return;
        scribeEl = document.createElement('div');
        scribeEl.id = 'opz-scribe';
        scribeEl.innerHTML = `<img id="opz-scribe-img" src="${SCRIBE_GIF_URL}" alt="Petrovich">`;
        scribeBubble = document.createElement('div');
        scribeBubble.id = 'opz-scribe-bubble';
        scribeEl.appendChild(scribeBubble);
        document.documentElement.appendChild(scribeEl);
        scribeImg = scribeEl.querySelector('#opz-scribe-img');

        scribeEl.addEventListener('click', onScribeClick);
    }

    function pickRandom(arr) {
        return arr.length ? arr[Math.floor(Math.random() * arr.length)] : '';
    }

    function showScribe() {
        if (!scribeEl) return;
        scribeEl.classList.add('visible');
        scribeTimers.tip = setTimeout(() => {
            const tip = pickRandom(scribeTips);
            if (tip) {
                scribeBubble.textContent = tip;
                scribeBubble.classList.add('visible');
                scribeTimers.tipHide = setTimeout(() => {
                    scribeBubble.classList.remove('visible');
                    scribeTimers.hide = setTimeout(hideScribe, SCRIBE.hideDelayMs);
                }, SCRIBE.tipDurationMs);
            } else {
                scribeTimers.hide = setTimeout(hideScribe, SCRIBE.tipDurationMs + SCRIBE.hideDelayMs);
            }
        }, SCRIBE.tipDelayMs);
    }

    function hideScribe() {
        if (!scribeEl) return;
        scribeEl.classList.remove('visible');
        scribeBubble.classList.remove('visible');
        clearScribeTimers();
        scheduleNextScribe();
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
        if (!scribeEl || !scribeEl.classList.contains('visible')) return;
        clearScribeTimers();
        const ans = pickRandom(scribeAnswers);
        if (ans) {
            scribeBubble.textContent = ans;
            scribeBubble.classList.add('visible');
            scribeTimers.answer = setTimeout(() => {
                scribeBubble.classList.remove('visible');
            }, SCRIBE.answerDurationMs);
        }
        scribeTimers.hide = setTimeout(hideScribe, SCRIBE.hideDelayMs + SCRIBE.answerDurationMs);
    }

    function scheduleNextScribe() {
        clearScribeTimers();
        const delay = SCRIBE.minIntervalMs + Math.random() * (SCRIBE.maxIntervalMs - SCRIBE.minIntervalMs);
        scribeTimers.show = setTimeout(showScribe, delay);
    }

    function initScribe() {
        createScribe();
        scribeTips = EMBEDDED_TIPS;
        scribeAnswers = EMBEDDED_ANSWERS;
        scheduleNextScribe();
    }

    // ============ КАЛЬКУЛЯТОР ПРОЦЕНТОВ + КОПИРОВАНИЕ ЗНАЧЕНИЙ (App504) ============
    const INFO_COPY_CSS = `
.opz-copy-value-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    vertical-align: middle;
    min-width: 0;
    margin: 0 0 0 8px;
    padding: 7px;
    border: 0;
    border-radius: 5px;
    background: #0077ff;
    font-family: inherit;
    cursor: pointer;
}
.opz-copy-value-btn:hover { filter: brightness(0.9); }
.opz-copy-value-btn:active { box-shadow: inset 0 2px 3px 0 rgba(75, 75, 75, .67); }
.opz-copy-value-btn:focus-visible { outline: 2px solid #00a1f4; outline-offset: 1px; }
.opz-copy-value-btn.copied { background: #4caf50; }
.opz-copy-value-btn.copy-fail { background: #e21e32; }
.opz-copy-value-btn .opz-copy-ico { font-size: 11px; line-height: 1; }
`;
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
        injectStyles('opz-info-copy-css', INFO_COPY_CSS);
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
    // 1) «Отклонения» — под dropdown решения комиссии, открывает Google Sheets в новой вкладке.
    // 2) «Реестры»   — под «СМП», открывает то же окно, что и кнопка 📋 в панели.
    const PROTOCOL_REJECTIONS_URL = 'https://docs.google.com/spreadsheets/d/1DPf96_W0rLpAhSfXnZ2ifb0LotZVmiX3tP_j4UMLKGw/edit?usp=sharing';

    const PROTOCOL_BTN_CSS = `
.opz-proto-btn-row { display: inline-block; margin-top: 4px; }
.opz-proto-btn-inline { display: block; }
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
.opz-proto-btn:hover { filter: brightness(0.9); background: #0077ff !important; color: #fff !important; text-decoration: none !important; }
.opz-proto-btn:active { box-shadow: inset 0px 2px 3px 0px #4b4b4bab; background: #0077ff !important; }
.opz-proto-btn:focus-visible { outline: 2px solid #00a1f4; outline-offset: 1px; }
.opz-proto-btn--reg.opz-proto-btn--active { background: #00a1f4 !important; }
.opz-proto-btn--reg.opz-proto-btn--active:hover { background: #1eb2ff !important; }
.opz-proto-btn-ico { font-size: 11px; line-height: 1; }
.opz-proto-btn-ext { font-size: 10px; opacity: .85; }
`;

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
        const a = document.createElement('a');
        a.className = 'opz-proto-btn opz-proto-btn--reject';
        a.href = PROTOCOL_REJECTIONS_URL;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.title = 'Основания отклонений';
        a.innerHTML = '<span class="opz-proto-btn-ico">⚠️</span><span>Отклонения</span>';
        a.addEventListener('click', (e) => e.stopPropagation());
        return a;
    }

    function buildProtocolRegistriesButton() {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'opz-proto-btn opz-proto-btn--reg';
        b.setAttribute('aria-pressed', 'false');
        b.title = 'Реестры';
        b.innerHTML = '<span class="opz-proto-btn-ico">📋</span><span>Реестры</span>';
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
        injectStyles('opz-protocol-buttons-css', PROTOCOL_BTN_CSS);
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

    // ============ PARTICIPANT-INVOLVEMENT ============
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
        if (PARTICIPANT_DEBUG) console.log('[Участие]', ...a);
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
    function participantMakeDate(y, m, d) {
        if (!isFinite(y) || !isFinite(m) || !isFinite(d)) return null;
        if (y < 100) y += 2000;
        if (m < 1 || m > 12 || d < 1 || d > 31) return null;
        const dt = new Date(y, m - 1, d);
        dt.setHours(0, 0, 0, 0);
        if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
        return dt;
    }

    function parseSiteDate(str) {
        const s = norm(str);
        if (!s) return null;
        let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/); // dd.mm.yy(yy)
        if (m) return participantMakeDate(+m[3], +m[2], +m[1]);
        m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); // mm/dd/yy(yy) — дефолт PrimeNG
        if (m) return participantMakeDate(+m[3], +m[1], +m[2]);
        m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (m) return participantMakeDate(+m[1], +m[2], +m[3]);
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
        console.warn('[Участие] Не удалось выставить дату', formatDate(target));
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
            console.warn('[Участие] Ошибка настройки страницы:', e);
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

    const CN_CSS = `
#opz-complaints-window { width: 990px; height: 700px; min-width: 990px; min-height: 700px; }
#opz-complaints-window .opz-window-content { display: flex; gap: 6px; padding: 0 5px 5px 5px; overflow: hidden; }
.opz-cn-left, .opz-cn-right {
padding: 0;
box-sizing: border-box;
min-height: 0;
border: var(--border-base);
border-radius: var(--border-radius-1);
}
.opz-cn-left { flex: 0 0 380px; max-width: 380px; overflow-y: auto; padding: 7px; }
.opz-cn-right { flex: 1 1 auto; display: flex; flex-direction: column; overflow: hidden; }
.opz-cn-left::-webkit-scrollbar, .opz-cn-list-scroll::-webkit-scrollbar, .opz-cn-presc-ta::-webkit-scrollbar, .opz-cn-ta::-webkit-scrollbar { width: 9px; }
.opz-cn-left::-webkit-scrollbar-track, .opz-cn-list-scroll::-webkit-scrollbar-track, .opz-cn-presc-ta::-webkit-scrollbar-track, .opz-cn-ta::-webkit-scrollbar-track { background: #e2e6e9; border-radius: 5px; }
.opz-cn-left::-webkit-scrollbar-thumb, .opz-cn-list-scroll::-webkit-scrollbar-thumb, .opz-cn-presc-ta::-webkit-scrollbar-thumb, .opz-cn-ta::-webkit-scrollbar-thumb { background: #686868; border-radius: 5px; border: 2px solid #e2e6e9; }
.opz-cn-left::-webkit-scrollbar-thumb:hover, .opz-cn-list-scroll::-webkit-scrollbar-thumb:hover { background: #00a1f4; }
.opz-cn-left, .opz-cn-list-scroll { scrollbar-width: thin; scrollbar-color: #686868 #e2e6e9; }
.opz-cn-title {
margin: 0 0 6px; padding: 4px 8px; border-radius: var(--border-radius-2);
background: var(--bg-title);
font-weight: 700;
display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.opz-cn-title.opz-cn-head-fixed {
flex: 0 0 auto;
margin: 7px 7px 0 7px;
    padding: 4px 8px;
}
.opz-cn-title-text { flex: 0 0 auto; }
.opz-cn-badge { flex: 0 0 auto; margin-left: auto; padding: 0 6px; border-radius: var(--border-radius-2); background: rgba(0,161,244,.28); }
.opz-cn-list-status {
flex: 1 1 auto; min-width: 0;
font-size: 11px; line-height: 1.35; color: #0f7b4d;
white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.opz-cn-list-status[hidden] { display: none; }
.opz-cn-list-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 7px; }
.opz-cn-hint { margin-bottom: 5px;
border-radius: var(--border-radius-2);
    padding: 2px 6px;
    font-weight: 600;
    font-size: 11px;
    line-height: 1.2;}
.opz-cn-row { display: flex; align-items: flex-start; gap: 2px; }
.opz-cn-ta, .opz-cn-presc-ta, .opz-cn-mdate {
flex: 1;
min-width: 0;
box-sizing: border-box;
padding: 6px;
border: 0;
border-radius: 5px 0 0 5px;
background: var(--bg-title);
color: var(--font-color-main);
font-family: inherit;
font-size: 12px;
line-height: 1.4;
}
.opz-cn-ta { height: 30px; max-height: 92px; resize: none; overflow-y: auto; }
.opz-cn-ta:focus, .opz-cn-presc-ta:focus, .opz-cn-mdate:focus { box-shadow: 0 0 0 2px rgb(204 228 255); }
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
background: #f0f1f3;
color: #2c2d2e !important;
font-size: 18px;
line-height: 1;
cursor: pointer;
transition: transform .12s, filter .12s;
}
.opz-cn-plus:disabled { opacity: .5; cursor: wait; transform: none; }
.opz-cn-status { margin-top: 4px; font-size: 11px; line-height: 1.35; color: #5a6068; }
.opz-cn-status[hidden] { display: none; }
.opz-cn-status.ok { color: #0f7b4d; }
.opz-cn-status.warn { color: #b26a00; }
.opz-cn-status.err { color: #e21e32; }
.opz-cn-link {
    padding: 3px;
    border: 0;
    width: stretch;
border-radius: var(--border-radius-2);
    font-family: inherit;
    font-weight: 600;
    background: var(--petrovich-btn-bg);
    color: #ffffff !important;
    font-size: 12px;
    cursor: pointer;
}
.opz-cn-manual { margin-top: 6px; padding: 6px; border: 1px dashed #0aa5f4; border-radius: var(--border-radius-2); background: var(--color-bg); }
.opz-cn-manual-title { margin-bottom: 4px; font-size: 10.5px; font-weight: 700; color: #343846; }
.opz-cn-owners { display: flex; flex-wrap: wrap; gap: 4px; margin: 5px 0; }
.opz-cn-owner {
padding: 2px 7px; border: var (--border-base); border-radius: var(--border-radius-1);
background: var(--color-bg); color: #343846 !important; font-size: 11px; cursor: pointer; transition: all .12s;
}
.opz-cn-owner:hover { border-color: #00a1f4; }
.opz-cn-owner.on { background: #00a1f4; border-color: #0aa5f4; color: #fff !important; text-shadow: 0 0 3px rgba(0,0,0,.4); }
.opz-cn-preview {
margin-top: 4px;
padding: 7px;
border-radius: var(--border-radius-2);
background: #eaf6fd;
font-size: 12px;
line-height: 1.5;
word-break: break-word;
min-height: 24px;
}
.opz-cn-preview:empty::before { content: 'Здесь появится текст уведомления'; color: #9aa0a6 !important; font-size: 11px; }
.opz-cn-preview a { color: #0077b6 !important; }
.opz-cn-kind { display: flex; gap: 6px; margin-top: 6px; }
.opz-cn-kind button {
flex: 1;
padding: 7px;
border: 0;
border-radius: var(--border-radius-2);
color: #010101 !important;
font-size: 13px;
font-family: 'ProximaNovaBold';
font-weight: 500;
cursor: pointer;
transition: transform .12s, filter .12s;
}
.opz-cn-kind button:hover { filter: brightness(0.9); }
.opz-cn-kind .k-complaint { background: #ff8c8c; }
.opz-cn-kind .k-inspection { background: var(--petrovich-btn-bg); }
.opz-cn-reset { margin-top: 6px; }
.opz-cn-undo {
margin-left: 5px; padding: 2px 6px; border: 0; border-radius: var(--border-radius-2); min-width: 10px;
background: var(--petrovich-btn-bg); color: var(--font-color-btn); font-size: 11px; cursor: pointer;
}
.opz-cn-undo:hover { filter: brightness(0.9); }
.opz-cn-empty { padding: 24px 10px; text-align: center; color: #8a9099 !important; font-size: 12px; }
.opz-cn-card {
position: relative;
margin-bottom: 7px;
padding: 5px;
border: var(--border-base);
border-radius: var(--border-radius-2);
}
.opz-cn-card.k-complaint { border-left: 3px solid #ff8888; }
.opz-cn-card.k-inspection { border-left: 3px solid #4bb9f3; }
.opz-cn-card-top { display: flex; align-items: center; gap: 5px; margin-bottom: 4px; }
.opz-cn-tag {
padding: 1px 6px;
border-radius: var(--border-radius-2);
font-size: 10px;
font-weight: 500;
}
.opz-cn-tag.k-complaint { background: rgba(226, 30, 50, .30); }
.opz-cn-tag.k-inspection { background: rgba(0, 161, 244, .30); }
.opz-cn-age { font-size: 10px; color: #9aa0a6 !important; }
.opz-cn-conf-hidden {
padding: 2px 5px; border-radius: var(--border-radius-2); background: var(--bg-title);
font-size: 10px; cursor: default;
}
.opz-cn-card-actions { margin-left: auto; display: flex; gap: 4px; }
.opz-cn-mini {
min-width: 0;
padding: 2px 6px;
border: 0;
border-radius: var(--border-radius-2);
background: var(--petrovich-btn-bg);
    font-family: inherit;
    font-weight: 700;
font-size: 11px;
cursor: pointer;
}
.opz-cn-mini.danger { background: #ff5d5d; }
.opz-cn-text { word-break: break-word; }
.opz-cn-text a { color: #0077b6 !important; }
.opz-cn-controls {
display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
margin-top: 6px; padding-top: 5px; border-top: 1px dashed #dcdcdc;
opacity: .38; transition: opacity .15s;
    justify-content: center;
}
.opz-cn-card:hover .opz-cn-controls, .opz-cn-card:focus-within .opz-cn-controls, .opz-cn-card.locked .opz-cn-controls { opacity: 1; }
@media (hover: none) { .opz-cn-controls { opacity: 1; } }
.opz-cn-seg { display: flex; gap: 8px; }
.opz-cn-seg button {
padding: 1px 5px;
border: 1px solid #b9c3cc;
border-radius: var(--border-radius-2);
background: #fff;
color: #343846 !important;
font-size: 12px;
cursor: pointer;
transition: all .12s;
}
.opz-cn-seg button:hover { border-color: #00a1f4; }
.opz-cn-seg button.on { background: #343846; border-color: #343846; color: #fff !important; }
.opz-cn-seg button.on.pos { background: #c10a1a; border-color: #c10a1a; }
.opz-cn-seg button.on.neg { background: #4caf50; border-color: #4caf50; }
.opz-cn-presc-btn {
padding: 1px 5px; border: 1px solid #b26a00;
border-radius: var(--border-radius-2);
background: #fff5e6; color: #8a5200 !important; font-size: 11px; cursor: pointer; transition: all .12s;
}
.opz-cn-presc-btn:hover { background: #ffe6bf; }
.opz-cn-presc-btn.del { border-color: #c10a1a; background: #fdeef0; color: #9c1122 !important; }
.opz-cn-presc-edit { display: flex; gap: 4px; flex: 1 1 240px; min-width: 200px; }
.opz-cn-presc-ta { height: 30px; max-height: 80px; resize: none; overflow-y: auto; }
`;

    // ---- хранилище ----
    function cnLoad() {
        try {
            const raw = readStorage(CN_STORAGE);
            const arr = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : [];
            if (!Array.isArray(arr)) return [];
            const cutoff = Date.now() - CN_TTL_MS;
            return arr.filter((x) => x && x.id && x.notice && (x.createdAt || 0) > cutoff);
        } catch (e) {
            return [];
        }
    }

    function cnSave(list) {
        try {
            writeStorage(CN_STORAGE, JSON.stringify(list));
        } catch (e) {}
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
            const raw = readStorage(CN_DRAFT_STORAGE);
            const d = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
            cnDraft = (d && d.step) ? Object.assign(cnNewDraft(), d) : cnNewDraft();
        } catch (e) {
            cnDraft = cnNewDraft();
        }
        cnDraft.input = '';
    }

    function cnSaveDraft() {
        try {
            writeStorage(CN_DRAFT_STORAGE, JSON.stringify(Object.assign({}, cnDraft, {
                input: ''
            })));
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
            clear.click();
            await sleep(400);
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
        const before = getTableSignature();
        const search = document.querySelector('.searchButton') || document.querySelector('input[type="submit"][value="Найти"]');
        if (!search) throw new Error('Не найдена кнопка «Найти».');
        search.click();
        const table = await waitForTableUpdate(before, 35000);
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
            const sig = getTableSignature();
            clear.click();
            await waitForTableUpdate(sig, 20000);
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
<button class="opz-cn-plus" id="opz-cn-add" type="button" title="Добавить (Enter)">➕</button>
</div>
<div class="opz-cn-kind" id="opz-cn-kind" style="display:none">
<button type="button" class="k-complaint" data-kind="complaint">Жалоба</button>
<button type="button" class="k-inspection" data-kind="inspection">Внеплан</button>
</div>
<div class="opz-cn-status" id="opz-cn-status" hidden></div>
<div style="margin-top:4px"><button class="opz-cn-link" id="opz-cn-manual-toggle" type="button">Ввести дату и контрольнй орган вручную</button></div>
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
    const CN_EDIT_CSS = `
.opz-cn-card.editing { border-color: #00a1f4; }
.opz-cn-mini.edit { background: var(--bg-title); }
.opz-cn-mini.edit.on { background: #4caf50; }
.opz-cn-mini:disabled { opacity: .45; cursor: default; filter: none; }
.opz-cn-seg button:disabled, .opz-cn-presc-btn:disabled { opacity: .6; cursor: default; }
.opz-cn-controls.locked-out { opacity: .3 !important; }
.opz-cn-edit {
display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 5px;
    border-radius: 7px;
    border: var(--border-base);
}
.opz-cn-edit-row { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.opz-cn-edit-label { font-size: 11px; font-weight: 700; letter-spacing: .2px; }
.opz-cn-edit-in, .opz-cn-edit-ta {
width: 100%;
    box-sizing: border-box !important;
    padding: 4px !important;
    border: 0 !important;
    border-radius: var(--border-radius-2);
    background: var(--bg-title);
    box-shadow: none;
    font-family: inherit !important;
    font-size: 12px !important;
    line-height: 1.4 !important;
}
.opz-cn-edit-ta { resize: none; overflow-y: auto; min-height: 34px; max-height: 140px; }
.opz-cn-edit-in:focus, .opz-cn-edit-ta:focus { box-shadow: 0 0 0 2px rgb(204 228 255); }
.opz-cn-edit-in.bad, .opz-cn-edit-ta.bad { box-shadow: inset 0 0 0 2px #e21e32; }
.opz-cn-edit-ta::-webkit-scrollbar { width: 8px; }
.opz-cn-edit-ta::-webkit-scrollbar-track { background: #e2e6e9; border-radius: 4px; }
.opz-cn-edit-ta::-webkit-scrollbar-thumb { background: #9aa5ae; border-radius: 4px; border: 2px solid #e2e6e9; }
.opz-cn-edit-ta::-webkit-scrollbar-thumb:hover { background: #00a1f4; }
.opz-cn-edit-two { display: flex; gap: 6px; }
.opz-cn-edit-two > .opz-cn-edit-row { flex: 1 1 0; }
.opz-cn-edit-owners { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; }
.opz-cn-edit-owner {
padding: 1px 7px; border: 1px solid #b9c3cc; border-radius: 10px;
background: #fff; color: #343846 !important; font-family: inherit; font-size: 10.5px; cursor: pointer;
}
.opz-cn-edit-owner:hover { border-color: #00a1f4; }
.opz-cn-edit-owner.on { background: #00a1f4; border-color: #00a1f4; color: #fff !important; }
.opz-cn-edit-note { font-size: 10px; color: #8c8e93; }
.opz-cn-edit-err { font-size: 11px; font-weight: 600; color: #e21e32; }
.opz-cn-edit-err[hidden] { display: none; }
.opz-cn-edit-foot { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.opz-cn-edit-save {
padding: 3px 12px; border: 0; border-radius: var(--border-radius-2); background: var(--petrovich-btn-bg);
color: #fff !important; font-family: inherit; font-weight: 700; font-size: 11.5px; cursor: pointer;
}
.opz-cn-edit-save:hover { filter: brightness(.9); }
.opz-cn-edit-cancel {
padding: 3px 12px; border: 1px solid #b9c3cc; border-radius: var(--border-radius-2); background: #fff;
color: #343846 !important; font-family: inherit; font-size: 11.5px; cursor: pointer;
}
.opz-cn-edit-cancel:hover { border-color: #00a1f4; }
`;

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
            presc = `<span class="opz-cn-presc-edit"><textarea class="opz-cn-presc-ta" data-role="presc" rows="1" spellcheck="false" placeholder="Суть предписания">${escapeHtml(cnPrescDraft)}</textarea><button class="opz-cn-plus" type="button" data-act="presc-add" title="Добавить предписание">➕</button></span>`;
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
        const ta = win.querySelector('#opz-cn-input');
        if (!left || !right) return;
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
        right.addEventListener('click', (e) => {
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
        });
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
        injectStyles('opz-complaints-css', CN_CSS);
        injectStyles('opz-complaints-edit-css', CN_EDIT_CSS);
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

    const GRBS_CSS = `
#opz-grbs-window { width: 605px; height: auto; min-width: 605px; min-height: 530px; }
#opz-grbs-window .opz-window-content {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    margin: 0 5px 5px 5px;
    padding: 7px;
    border: var(--border-base);
    border-radius: var(--border-radius-1); }
.opz-grbs-bar {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    padding: 6px 8px;
    background: var(--bg-title);
    border-radius: var(--border-radius-2);
}
.opz-grbs-chip {
padding: 1px 6px; border-radius: var(--border-radius-2); font-size: 11px; line-height: 1.6;
background: rgba(255,255,255,.12); color: #000027; border: 1px solid rgba(255,255,255,.18);
white-space: nowrap;
}
.opz-grbs-chip b { font-weight: 700; }
.opz-grbs-chip.k-today { background: rgb(75 185 243); }
.opz-grbs-chip.k-urgent { background: rgb(255 136 136); }
.opz-grbs-chip.k-warn { background: rgb(239 220 175); }
.opz-grbs-stale {
padding: 2px;
    width: 340px;
    position: absolute;
    text-align: center;
    border-radius: var(--border-radius-2);
    font-weight: 700;
    background: rgb(246 187 193);
    border: 1px solid rgb(255 60 60);
}
.opz-grbs-stale[hidden] { display: none; }
.opz-grbs-actions { margin-left: auto; display: flex; align-items: center; gap: 6px; }
.opz-grbs-holidays {
padding: 2px 10px;
    border: 0;
    min-width: 10px;
    border-radius: var(--border-radius-2);
    background: rgb(0 119 255); font-size: 12px; cursor: pointer;
transition: transform .12s, background .12s, border-color .12s;
    font-family: inherit;
    font-weight: 600;
}
.opz-grbs-refresh {
    padding: 2px 10px;
    border-radius: var(--border-radius-2);
    border: 0;
    min-width: 10px;
    background: var(--petrovich-btn-bg);
    font-size: 12px;
    font-family: inherit;
    font-weight: 600;
    cursor: pointer;
    transition: transform .12s, background .12s, box-shadow .12s, border-color .12s;
}
.opz-grbs-refresh:disabled { opacity: .55; cursor: wait; transform: none; }
.opz-grbs-refresh.is-stale { border-color: #ffd27a; }
.opz-grbs-note-holidays {
    flex: 0 0 auto;
    margin-top: 5px;
    padding: 4px 8px;
    font-size: 11px;
    line-height: 1.35;
    background: #eaf6fd;
    border-radius: var(--border-radius-2);
}
.opz-grbs-scroll {
flex: 1 1 auto; min-height: 0; overflow-y: auto;
    padding: 5px 0 0 0;
scrollbar-width: thin; scrollbar-color: #686868 #dfe4e8;
}
.opz-grbs-scroll::-webkit-scrollbar { width: 11px; }
.opz-grbs-scroll::-webkit-scrollbar-track { background: #dfe4e8; border-radius: 6px; }
.opz-grbs-scroll::-webkit-scrollbar-thumb { background: #686868; border-radius: 6px; border: 2px solid #dfe4e8; }
.opz-grbs-scroll::-webkit-scrollbar-thumb:hover { background: #00a1f4; }
.opz-grbs-note {
margin-bottom: 8px; padding: 5px 9px; border-radius: var(--border-radius-2); font-size: 11px;
background: #fff5e6; border: 1px solid #f0c274; border-left: 3px solid #e09000; color: #7a5200;
}
.opz-grbs-block {
position: relative; margin-bottom: 5px; border-radius: var(--border-radius-2); overflow: hidden;
background: #fff; border: var(--border-base); border-left-width: 4px;
}
.opz-grbs-block.k-morning { border-left-color: #4bb9f3; }
.opz-grbs-block.k-warn { border-left-color: #efdcaf; }
.opz-grbs-block.k-urgent { border-left-color: #ff8888; }
.opz-grbs-head {
display: block;
    padding: 4px;
}
.opz-grbs-badge {
padding: 1px 8px;
    border-radius: var(--border-radius-2);
    font-size: 11px;
    font-weight: 500; white-space: nowrap;
}
.k-morning .opz-grbs-badge { background: #a7d9f3; }
.k-warn .opz-grbs-badge { background: #efc357; }
.k-urgent .opz-grbs-badge { background: #ebb1b8; }
.opz-grbs-cat { font-size: 11.5px; font-weight: 700; color: #343846; }
.opz-grbs-count { font-size: 10.5px; color: #8a9099; }
.opz-grbs-copy {
padding: 3px;
    width: stretch;
    border: 0;
    border-radius: var(--border-radius-2);
    background: var(--petrovich-btn-bg);
    font-family: inherit;
    font-weight: 600;
    font-size: 11px;
    cursor: pointer;
    transition: transform .12s, background .12s;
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
.opz-grbs-body:focus { box-shadow: inset 0 0 0px 2px rgb(204 228 255); }
.opz-grbs-load { padding: 40px 20px; text-align: center; color: #4c4c4e; }
.opz-grbs-spin {
width: 34px; height: 34px; margin: 0 auto 12px; border-radius: 50%;
border: 3px solid #cfd8de; border-top-color: #00a1f4; animation: opzGrbsSpin .8s linear infinite;
}
@keyframes opzGrbsSpin { to { transform: rotate(360deg); } }
.opz-grbs-step { font-size: 12.5px; font-weight: 600; }
.opz-grbs-sub { margin-top: 5px; font-size: 11px; color: #8a9099; }
.opz-grbs-err { margin: 16px; padding: 10px 12px; border-radius: var(--border-radius-2); background: #fdeef0; border: 1px solid #f0a3ad; border-left: 3px solid #c10a1a; color: #9c1122; font-size: 12px; }
`;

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
        injectStyles('opz-grbs-css', GRBS_CSS);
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
                clear.click();
                await sleep(400);
            }
            clearDateInput('PublishDateFrom');
            clearDateInput('PublishDateTo');
            grbsSetStep(win, 'Выставляю статусы и диапазоны…');
            setLotStates(GRBS_STATUS_VALUES);
            setDateInput('ApplicationEndDateFrom', today);
            setDateInput('ApplicationEndDateTo', rangeEnd);
            await sleep(300);

            const before = getTableSignature();
            const search = document.querySelector('.searchButton') || document.querySelector('input[type="submit"][value="Найти"]');
            if (!search) throw new Error('Не найдена кнопка «Найти».');
            grbsSetStep(win, 'Ищу закупки…');
            search.click();
            await waitForTableUpdate(before, 35000);
            await ensureTableSize100();
            await grbsWaitStable();

            const rows = grbsParseRows(getTable());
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

            if (clear) {
                const sig = getTableSignature();
                clear.click();
                await waitForTableUpdate(sig, 20000);
                await sleep(500);
            }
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
    function dedupeTradeLotPrices() {
        document.querySelectorAll('span[id^="tradeLotStartPrice_"]').forEach((span) => {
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

        opzTableObserver.observe(table, { childList: true, subtree: true });
    }

    // ============ ИНИЦИАЛИЗАЦИЯ ============
    async function init() {
        // Проверка iframe (через pageWin)
        try {
            if (pageWin.self !== pageWin.top) return;
        } catch (e) {
            if (window.self !== window.top) return;
        }

        injectStyles('opz-main-css', EMBEDDED_CSS_MAIN);

        if (!isLkPage()) return;

        migrateStoredPurchaseNames();
        createPanel();
        applyUpgradeCss();
        applyFontSize();
        renderInfo();
        initScribe();
        ensureApp504Enhancements();

        window.__opzScribeTest = {
            show: () => showScribe(),
            hide: () => hideScribe(),
            click: () => onScribeClick(),
            resetTimer: () => scheduleNextScribe(),
            tips: () => scribeTips,
            answers: () => scribeAnswers,
        };

        if (isTablePage()) {
            autoSetTableSize100('init');
        }

        if (isParticipantPage()) {
            initParticipantInvolvement();
        }

        const onTableNavChange = () => {
            updatePanelVisibility();
            applyUpgradeCss();
            applyFontSize();
            if (!isTablePage()) return;
            autoSetTableSize100('nav');
        };
        pageWin.addEventListener('popstate', onTableNavChange);
        pageWin.addEventListener('hashchange', onTableNavChange);

        pageWin.addEventListener('resize', () => {
            document.querySelectorAll('.opz-window.open').forEach(clampWindow);
        });

        setInterval(() => {
            updatePanelVisibility();
            if (isTablePage()) {
                setupTableObserver();
                autoSetTableSize100('tick');
            }
            if (isApp504Page()) ensureApp504Enhancements();
        }, 1000);
        try {
            pageWin.__opzScribeTest = window.__opzScribeTest;
            pageWin.__opzNameFilters = window.__opzNameFilters;
            pageWin.__opzHolidays = window.__opzHolidays;
        } catch (e) {}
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
    const CHECKO_CSS = `
.opz-checko-wrap { display: block; margin-top: 6px; }
.opz-checko-badge {
display: inline-block;
padding: 2px 9px;
border: 1px solid #7fb3e8;
border-radius: var(--border-radius-2);
background: #eaf3ff;
color: #0b3d5c !important;
font-family: inherit;
font-weight: 600;
font-size: 12px;
line-height: 18px;
text-decoration: none !important;
cursor: pointer;
}
.opz-checko-badge:hover { background: #d9eaff; color: #0b3d5c !important; text-decoration: none !important; }
.opz-checko-badge:active { box-shadow: inset 0 2px 3px 0 rgba(75,75,75,.4); }
`;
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
        injectStyles('opz-checko-css', CHECKO_CSS);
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

    const ND_CSS = `
.opz-nd-wrap{display:block;margin-top:6px;}
.opz-nd-badge{display:inline-block;padding:2px 9px;font-size:12px;line-height:18px;border-radius:var(--border-radius-2);border:1px solid;cursor:pointer;font-family:inherit;font-weight:600;}
.opz-nd-badge--red{background:#fdecea;border-color:#e57373;color:#b71c1c !important;}
.opz-nd-badge--red:hover{background:#fbd9d3;}
.opz-nd-badge--yellow{background:#fff8e1;border-color:#ffd54f;color:#8a6d1a !important;}
.opz-nd-badge--yellow:hover{background:#ffecb3;}
#opz-nd-window{width:980px;height:640px;min-width:820px;min-height:500px;}
#opz-nd-window .opz-window-content{display:flex;flex-direction:column;padding:5px;overflow:hidden;margin:0 5px 5px 5px;border:var(--border-base);border-radius:var(--border-radius-1);}
.opz-nd-body{flex:1 1 auto;display:flex;min-height:0;gap:6px;}
.opz-nd-left{flex:0 0 340px;min-width:280px;border:var(--border-base);border-radius:var(--border-radius-1);display:flex;flex-direction:column;min-height:0;background:var(--color-bg);}
.opz-nd-toolbar{display:flex;align-items:center;gap:4px;padding:6px 8px;
    margin: 5px 5px 0 5px;border-bottom:1px solid #e5e5e5;flex-wrap:wrap;background:var(--bg-title);
    border-radius: var(--border-radius-2);}
.opz-nd-refresh{
    min-width: 10px;padding:3px 8px;border:0;border-radius:var(--border-radius-2);background:var(--petrovich-btn-bg);cursor:pointer;font-family:inherit;font-weight:600;}
.opz-nd-refresh:hover{filter:brightness(.9);}
.opz-nd-refresh:disabled{opacity:.55;cursor:wait;}
.opz-nd-fresh{font-size:11px;color:#555;flex:1 1 auto;}
.opz-nd-cards{flex:1 1 auto;overflow:auto;padding:4px;}
.opz-nd-cards::-webkit-scrollbar{width:9px;}
.opz-nd-cards::-webkit-scrollbar-track{background:#e8e8e8;border-radius:5px;}
.opz-nd-cards::-webkit-scrollbar-thumb{background:#686868;border-radius:5px;border:2px solid #e8e8e8;}
.opz-nd-cards::-webkit-scrollbar-thumb:hover{background:#00a1f4;}
.opz-nd-card{padding:7px 8px 7px 11px;border:var(--border-base);border-left:4px solid transparent;border-radius:var(--border-radius-2);margin-bottom:4px;cursor:pointer;background:var(--color-bg);}
.opz-nd-card:hover{background:#f7f7f7;}
.opz-nd-card.sel{background:#eaf6fd;}
.opz-nd-card--red{border-left-color:#d64541;}
.opz-nd-card--yellow{border-left-color:#f0b429;}
.opz-nd-card-name{font-weight:600;font-size:12px;word-break:break-word;line-height:1.3;}
.opz-nd-card-meta{font-size:11px;color:#666;margin-top:2px;}
.opz-nd-card-type{font-size:10.5px;margin-top:2px;color:#888;}
.opz-nd-right{flex:1 1 auto;overflow:auto;padding:5px;border:var(--border-base);border-radius:var(--border-radius-1);min-width:0;}
.opz-nd-field{    display: flex;
    flex-direction: column;}
.opz-nd-label{
font-size: 11px;
    font-weight: 700;
    padding: 2px 6px;
    background: var(--bg-title);
    border: solid #e0e2e7;
    border-top-width: 1px;
    border-bottom-width: 0;
    border-right-width: 1px;
    border-left-width: 1px;
    border-radius: 5px 5px 0 0;
    letter-spacing: .3px;
    }
.opz-nd-value{font-size: 12px;
    border: var(--border-base);
    border-radius: 0 0 5px 5px;
    margin: 0 0 5px 0;
    padding: 2px 5px;
    word-break: break-word;
    line-height: 1.4;}
.opz-nd-num{display:inline-block;margin:0 6px 4px 0;}
a.opz-nd-num{color:#0077b6 !important;}
.opz-nd-empty{color:#999;padding:20px;text-align:center;font-size:12px;}
.opz-nd-checko{display:inline-block;margin-left:6px;padding:0 7px;border:1px solid #7fb3e8;border-radius:var(--border-radius-2);background:#eaf3ff;color:#0b3d5c !important;font-size:11px;font-weight:600;line-height:17px;text-decoration:none !important;white-space:nowrap;}
.opz-nd-checko:hover{background:#d9eaff;text-decoration:none !important;}
.opz-nd-sources{flex:0 0 auto;margin:5px 5px 0 5px;padding:5px 7px;font-size:11px;line-height:1.35;background:#eaf6fd;border-radius:var(--border-radius-2);color:#343846;}
.opz-nd-sources a{color:#0077b6 !important;text-decoration:underline;}
.opz-nd-sources a:hover{text-decoration:none;}
`;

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

    function ndFetchJson(url) {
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
            const status = await ndFetchJson(ND_STATUS_URL + '?_=' + Date.now());
            writeStorage(ND_CHECK_KEY, String(Date.now()));
            const ver = status && status.last_run;
            if (!cached || (ver && ver !== cached.version)) {
                const data = await ndFetchJson(ND_DATA_URL + '?_=' + Date.now());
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
        } catch (e) {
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
            const raw = readStorage(ND_DATA_KEY);
            const obj = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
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
        injectStyles('opz-nd-css', ND_CSS);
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
        if (btn) btn.addEventListener('click', () => ndEnsureData(true));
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
        injectStyles('opz-nd-css', ND_CSS);
        ndLoadCache();
        scanNdApplications();
        ndEnsureData(false);
    }
    init();
})();
