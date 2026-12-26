// メニューに置く絵の窓口。3D なら立体のパグを撮影し、レトロならドット絵を使う。
import { portrait, emblem, sprite } from '../render/sprites.js';
import { pic } from './dom.js';
let studio = null;
export const setStudio = s => { studio = s; };
const put = (c, rem) => { c.className = 'pic cgi'; c.style.width = c.style.height = rem + 'rem'; c.setAttribute('aria-hidden', 'true'); return c; };
export const facePic = (p, uni, rem, mood = 'normal', dim = false) => (studio ? put(studio.face(p, uni, mood, dim, rem), rem) : pic(portrait(p, uni, mood, dim), rem));
export const bodyPic = (p, uni, rem, face, pose, role = 'field') => (studio ? put(studio.body(p, uni, face, pose, role, rem), rem) : pic(sprite(p, uni, face, pose, role), rem));
export const emblemPic = (team, rem) => (studio ? put(studio.emblem(team, rem), rem) : pic(emblem(team), rem));
/** 図鑑の大きいパグ。3D なら指で回せる */
export const livePic = (p, uni, rem, turned) => (studio ? put(studio.live(p, uni, turned), rem) : null);
