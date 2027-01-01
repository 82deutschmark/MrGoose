'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Exposes window.mrgooseSwan, as in client/src/app/swan/contracts/bridge.ts, to the main window only: other windows
 *          share its session, but only the main window is made with the argument --mrgoose-swan. electron/swan/ipc.cjs answers
 *          the calls and checks the sender again. A preload in the sandbox cannot load other files, so all lines are here.
 * SRP/DRY check: Pass - passes calls on and decides nothing. electron/preload.js (window.mrgoose) is not changed.
 */
const { contextBridge, ipcRenderer, webUtils } = require('electron');

if (process.argv.includes('--mrgoose-swan')) {
  /** A call never rejects: a channel nobody answers, or a value that cannot be passed on, is a problem too. */
  const ask = (channel, ...args) => ipcRenderer.invoke(`swan:${channel}`, ...args).catch(error => {
    console.error(`swan:${channel}`, error);
    return { problem: 'MrGoose did not answer that. Start it again if this stays.' };
  });
  const call = channel => (...args) => ask(channel, ...args);
  const listen = channel => listener => {
    const pass = (_event, value) => listener(value);
    ipcRenderer.on(`swan:${channel}`, pass);
    return () => { ipcRenderer.removeListener(`swan:${channel}`, pass); };
  };

  // Before the end main asks the page to save. Without a listener there is nothing to wait for.
  let flush = null;
  ipcRenderer.on('swan:closing:flush', async () => {
    try { await flush?.(); } catch (error) { console.error('swan:closing:flush', error); }
    ipcRenderer.send('swan:closing:flushed');
  });

  contextBridge.exposeInMainWorld('mrgooseSwan', {
    // Chrome has a screen of its own, so the page is not shown in the app (electron/swan/two-screens.cjs)
    twoScreens: process.argv.includes('--mrgoose-two-screens'),
    layout: { get: call('layout:get'), set: call('layout:set') },
    documents: { read: call('documents:read'), write: call('documents:write'), setAside: call('documents:setAside') },
    files: {
      saveText: call('files:saveText'), choose: call('files:choose'),
      // the page cannot see where a dropped file lies; the path is taken from the File here
      dropped: file => {
        let path = '';
        try { path = webUtils.getPathForFile(file); } catch { /* not a File: main says so */ }
        return ask('files:dropped', path);
      },
      readText: call('files:readText'), showInFolder: call('files:showInFolder'), openSource: call('files:openSource'), showSettings: call('files:showSettings'), openLink: call('files:openLink'),
    },
    page: {
      open: call('page:open'), close: call('page:close'), reload: call('page:reload'), states: call('page:states'), bringForward: call('page:bringForward'),
      call: call('page:call'), stop: call('page:stop'), onState: listen('page:state'), onStep: listen('page:step'),
      // added 31-Dec-2026: letting go of a page that holds nothing, one look at all pages, and reads that belong to no tab (electron/swan/swan-bridge.cjs)
      rest: call('page:rest'), glances: call('page:glances'), read: call('page:read'),
    },
    picture: { start: call('picture:start'), stop: call('picture:stop'), still: call('picture:still'), onFrame: listen('picture:frame') },
    input: { pass: call('input:pass') },
    // the operator's own press of the app's Send button, and nothing else (docs/swan-layout-contracts.md, section 5)
    send: { press: call('send:press') },
    models: {
      claude: call('models:claude'), openCode: call('models:openCode'), startOpenCode: call('models:startOpenCode'), servers: call('models:servers'), add: call('models:add'), remove: call('models:remove'), setKey: call('models:setKey'),
      look: call('models:look'), load: call('models:load'), stopLoading: call('models:stopLoading'), unload: call('models:unload'), start: call('models:start'),
      network: call('models:network'), searchComputer: call('models:searchComputer'), ask: call('models:ask'), stop: call('models:stop'), onPart: listen('models:part'),
    },
    pictures: { save: call('pictures:save'), read: call('pictures:read'), open: call('pictures:open'), remove: call('pictures:remove') },
    compare: { show: call('compare:show') },
    // an assistant's calls on their way to the desk, its answers, and the owner's switch (electron/swan/assistant.cjs)
    assistant: { setOn: call('assistant:setOn'), answer: call('assistant:answer'), onCall: listen('assistant:call') },
    // what is kept of each tab's form, and the steps of each run, as files of their own (electron/swan/forms.cjs, steps.cjs)
    forms: { read: call('forms:read'), write: call('forms:write'), tabs: call('forms:tabs') },
    steps: { kept: call('steps:kept'), keep: call('steps:keep'), stamps: call('steps:stamps'), tools: call('steps:tools') },
    // looking around in a scenario's world: it reads and follows links, and never types, posts, sends or deletes there (electron/swan/world.cjs)
    world: {
      open: call('world:open'), close: call('world:close'), states: call('world:states'), read: call('world:read'), press: call('world:press'), mark: call('world:mark'),
      saveSeen: call('world:saveSeen'), readAll: call('world:readAll'), stopReading: call('world:stopReading'), takeOutcome: call('world:takeOutcome'),
      waiting: call('world:waiting'), kept: call('world:kept'), onState: listen('world:state'), onGone: listen('world:gone'), onFound: listen('world:found'),
    },
    closing: { onFlush: listener => { flush = listener; return () => { if (flush === listener) flush = null; }; } },
  });
}
