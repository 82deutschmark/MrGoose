'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Exposes window.mrgooseSwanCompare, all that the Compare window can do (CompareWindowApi in bridge.ts).
 *          electron/swan/compare-window.cjs answers it, for that window's main frame only.
 * SRP/DRY check: Pass - passes calls on and decides nothing. The Compare window gets neither window.mrgoose nor window.mrgooseSwan.
 */
const { contextBridge, ipcRenderer } = require('electron');

const call = name => (...args) => ipcRenderer.invoke(`swan-compare:${name}`, ...args).catch(error => {
  console.error(`swan-compare:${name}`, error);
  return { problem: 'MrGoose did not answer that. Start it again if this stays.' };
});

contextBridge.exposeInMainWorld('mrgooseSwanCompare', {
  take: call('take'),
  onContent: listener => {
    const pass = (_event, content) => listener(content);
    ipcRenderer.on('swan-compare:content', pass);
    return () => { ipcRenderer.removeListener('swan-compare:content', pass); };
  },
  saveEvidence: call('saveEvidence'),
  showInFolder: call('showInFolder'),
});
