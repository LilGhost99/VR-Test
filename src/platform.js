// Is this a phone / tablet? (the Quest browser also reports touch, but there people play in VR). ?touch forces it, ?touch=0 turns it off.
const q = new URLSearchParams(location.search), ua = navigator.userAgent || '';
export const TOUCH = q.has('touch') ? q.get('touch') !== '0'
  : !/OculusBrowser|Quest|Wolvic/i.test(ua) && navigator.maxTouchPoints > 0 && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** The right words for the device: how(PC text, phone text). */
export const how = (pc, phone) => (TOUCH ? phone : pc);
