// Headless screenshot of the live page (independent of in-app-browser tab visibility).
import {chromium} from 'playwright';

const url = process.argv[2] || 'http://127.0.0.1:8940/gundam-live.html';
const out = process.argv[3] || 'D:/tmp/rx78-unpack/shot.png';
const wait = Number(process.argv[4] || 15000);

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({viewport: {width: 1600, height: 900}});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 150)); });
await page.goto(url, {waitUntil: 'domcontentloaded'});
await page.waitForTimeout(wait);
const state = await page.evaluate(() => {
  const T = window.LIVE.THREE;
  let root01 = null, sm = null;
  window.LIVE.st.mech.group.traverse((o) => {
    if (o.name === 'Root_01') root01 = o;
    if (o.isSkinnedMesh && !sm) sm = o;
  });
  const wq = root01.getWorldQuaternion(new T.Quaternion()).toArray().map((x) => +x.toFixed(3));
  const chain = [];
  let c = sm.parent;
  while (c) { chain.push(c.name || c.type); c = c.parent; }
  // 蒙皮顶点渲染包围盒(采样)
  const v = new T.Vector3();
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const posA = sm.geometry.attributes.position, wA = sm.geometry.attributes.skinWeight, jA = sm.geometry.attributes.skinIndex;
  for (let i = 0; i < posA.count; i += 37) {
    sm.applyBoneTransform(i, v);
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v.getComponent(k)); hi[k] = Math.max(hi[k], v.getComponent(k)); }
  }
  const hips = Object.values({}).constructor;
  let hipsW = null, hipsParent = null, hipsQ = null;
  window.LIVE.st.mech.group.traverse((o) => { if (o.isBone && o.name.startsWith('Hips')) { hipsW = o.getWorldPosition(new T.Vector3()).toArray().map((x) => +x.toFixed(2)); hipsParent = o.parent.name; hipsQ = o.getWorldQuaternion(new T.Quaternion()).toArray().map((x) => +x.toFixed(2)); } });
  return {
    root01Qlocal: root01.quaternion.toArray().map((x) => +x.toFixed(2)),
    root01WQ: wq,
    chain,
    bounds: {lo: lo.map((x) => +x.toFixed(2)), hi: hi.map((x) => +x.toFixed(2))},
    hipsW, hipsParent, hipsQ,
  };
});
console.log(JSON.stringify(state, null, 1));
