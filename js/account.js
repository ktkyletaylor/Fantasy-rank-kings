// Mock account sign-up and log-in (Kyle's Figma page "1-3 - Login + Create": 0.0, 1.x, 2.x).
// No backend yet: the account lives on this device only (localStorage frk:account:v1) and no password is kept.
// Motion (Kyle): the flow slides up to open and down to close; steps slide sideways, back mirrors forward.
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import * as S from './store.js';

const cx = (...a) => a.filter(Boolean).join(' ');
const AKEY = 'frk:account:v1';
export const getAccount = () => { try { return JSON.parse(localStorage.getItem(AKEY) || 'null'); } catch (e) { return null; } };
const saveAccount = a => { try { a ? localStorage.setItem(AKEY, JSON.stringify(a)) : localStorage.removeItem(AKEY); } catch (e) { } };
export const signOut = () => saveAccount(null);

// ---------------------------------------------------------------- art from Figma (verbatim paths)
const CROWN = 'M18.9945 21.1326L0 0V47.5483H158V0L138.142 21.1326L118.284 0L98.4262 21.1326L78.5683 0L58.7104 21.1326L38.8525 0L18.9945 21.1326ZM33 20.3502L38.6569 14.6273L44.3137 20.3502H33ZM78.6569 14.6273L73 20.3502L78.6569 26.073L84.3137 20.3502L78.6569 14.6273ZM118.657 26.073L124.314 20.3502H113L118.657 26.073ZM20.7568 36.1991C22.1897 36.1991 23.3514 35.024 23.3514 33.5743C23.3514 32.1246 22.1897 30.9494 20.7568 30.9494C19.3238 30.9494 18.1622 32.1246 18.1622 33.5743C18.1622 35.024 19.3238 36.1991 20.7568 36.1991ZM102.054 33.5743C102.054 35.5072 100.505 37.0741 98.5946 37.0741C96.684 37.0741 95.1351 35.5072 95.1351 33.5743C95.1351 31.6414 96.684 30.0745 98.5946 30.0745C100.505 30.0745 102.054 31.6414 102.054 33.5743ZM59.6757 39.699C63.0192 39.699 65.7297 36.9569 65.7297 33.5743C65.7297 30.1917 63.0192 27.4496 59.6757 27.4496C56.3321 27.4496 53.6216 30.1917 53.6216 33.5743C53.6216 36.9569 56.3321 39.699 59.6757 39.699ZM139.189 37.2682C135.88 39.2011 132.302 39.199 131.197 37.2635C130.093 35.328 131.88 32.1921 135.189 30.2592C138.498 28.3263 142.077 28.3284 143.181 30.2639C144.286 32.1994 142.498 35.3353 139.189 37.2682Z';
const WORDS = 'M24.3382 97.6666H19.538V112.295H0V55.6417H23.7487C32.451 55.6417 38.6829 57.0932 42.4445 59.9964C46.2062 62.8995 48.087 68.2829 48.087 76.1468C48.087 84.0106 46.0097 89.6336 41.855 93.0159L47.4132 112.295H27.5384L24.3382 97.6666ZM24.3675 81.7894C27.0138 81.7894 28.337 79.9009 28.337 76.124C28.337 72.3471 26.8518 70.4587 23.8815 70.4587H19.75V81.7894H24.3675ZM51.5217 55.6417V112.295H70.8725V89.2109L84.8017 112.295H103.902V55.6417H84.5514V77.1192L70.5388 55.6417H51.5217ZM128.399 93.4387V112.295H109.054V55.6417H128.399V75.6817L137.988 55.6417H157.166L144.273 83.0382L158 112.295H138.572L128.399 93.4387ZM124.622 157.136V135.265H110.223L110.281 144.739H112.03V147.662L110.048 147.721C107.911 147.721 106.492 147.029 105.793 145.645C105.093 144.261 104.743 142.049 104.743 139.008C104.743 135.967 104.879 133.842 105.151 132.634C105.346 131.776 105.657 131.201 106.084 130.908C106.512 130.616 107.085 130.363 107.804 130.148C108.523 129.934 110.058 129.827 112.409 129.827C114.76 129.827 118.734 130.08 124.33 130.587V120.353L122.115 119.827C120.638 119.515 118.656 119.193 116.169 118.862C113.682 118.531 111.447 118.365 109.465 118.365C102.82 118.365 98.098 119.866 95.2999 122.868C92.5017 125.87 91.1027 131.133 91.1027 138.657C91.1027 142.321 91.365 145.343 91.8897 147.721C92.4143 150.099 93.3567 152.165 94.7169 153.92C96.0771 155.674 97.9522 156.931 100.342 157.691C102.732 158.452 105.618 158.832 108.999 158.832C112.38 158.832 117.587 158.266 124.622 157.136ZM13.5874 157.971V145.075L20.7324 157.971H34.3784L24.5449 137.962L33.7927 119.226H20.3225L13.5874 132.931V119.226H0V157.971H13.5874ZM35.2378 119.226V157.971H48.9892V119.226H35.2378ZM52.427 157.971V119.226H65.5324L75.189 133.914V119.226H88.5243V157.971H75.3615L65.7623 142.184V157.971H52.427ZM157.387 130.325C151.972 129.744 148.035 129.454 145.577 129.454C143.119 129.454 141.689 129.522 141.285 129.657C140.882 129.793 140.68 130.073 140.68 130.499C140.68 130.925 140.911 131.254 141.372 131.486C141.833 131.718 143.282 132.105 145.721 132.647C148.16 133.189 150.157 133.721 151.712 134.244C153.268 134.766 154.67 135.502 155.918 136.45C157.166 137.398 157.992 138.56 158.395 139.934C158.798 141.308 159 143.156 159 145.478C159 150.278 157.733 153.703 155.198 155.755C152.663 157.806 148.842 158.832 143.734 158.832C141.276 158.832 138.693 158.657 135.985 158.309C133.278 157.961 131.194 157.612 129.735 157.264L127.488 156.742L128.064 146.465C133.94 147.317 138.76 147.743 142.524 147.743C144.521 147.743 145.52 147.297 145.52 146.407C145.52 146.02 145.289 145.74 144.828 145.565C144.367 145.391 143.119 145.149 141.084 144.84C135.707 143.988 132.049 142.662 130.109 140.863C128.17 139.063 127.2 136.112 127.2 132.009C127.2 126.783 128.448 123.203 130.945 121.268C133.441 119.333 137.281 118.365 142.466 118.365C146.115 118.365 150.397 118.733 155.313 119.468L157.733 119.875L157.387 130.325Z';
export const Lockup = ({ w = 159 }) => html`<svg class="alock" width=${w} height=${Math.round(w * 189 / 159)} viewBox="0 0 159 189" role="img" aria-label="Rank Kings, Baseball Edition">
  <path d=${CROWN} fill="#FABD1B" fill-rule="evenodd" /><path d=${WORDS} fill="#fff" fill-rule="evenodd" />
  <rect y="165.9" width="158" height="22.3" fill="#fff" /><text x="79" y="181" text-anchor="middle" fill="#2172D1" font-size="12.5" font-weight="900" letter-spacing="1.6">BASEBALL EDITION</text></svg>`;
const IcUser = () => html`<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M16 30C23.732 30 30 23.732 30 16C30 8.26801 23.732 2 16 2C8.26801 2 2 8.26801 2 16C2 23.732 8.26801 30 16 30ZM8.71764 8.4872L10.7539 9.12881L11.2731 7.01179L13.3803 7.61242L13.8996 5.4954L15.9926 6.10422L16.5119 3.9872L18.2824 7.05378L10.4881 11.5538L8.71764 8.4872ZM11.3598 11.8337C11.3423 11.9979 11.3333 12.1646 11.3333 12.3333C11.3333 14.9107 13.4227 17 16 17C18.5773 17 20.6667 14.9107 20.6667 12.3333C20.6667 10.4281 19.5249 8.78951 17.8883 8.06449L11.3598 11.8337ZM24.1667 21.75C24.1667 24.3734 20.5103 26.5 16 26.5C11.4897 26.5 7.83333 24.3734 7.83333 21.75C7.83333 19.1266 11.4897 17 16 17C20.5103 17 24.1667 19.1266 24.1667 21.75Z"/></svg>`;
const IcKey = () => html`<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M16.917 17C16.441 19.8377 13.973 22 11 22C7.68629 22 5 19.3137 5 16C5 12.6863 7.68629 10 11 10C13.6124 10 15.8349 11.6696 16.6586 14H24H27V17V21H24V17H22V20H20H19V17H16.917ZM14 16C14 17.6569 12.6569 19 11 19C9.34315 19 8 17.6569 8 16C8 14.3431 9.34315 13 11 13C12.6569 13 14 14.3431 14 16Z"/></svg>`;
const IcEye = ({ off }) => html`<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M24 12C24 12 18.6274 20 12 20C5.37258 20 0 12 0 12C0 12 5.37258 4 12 4C18.6274 4 24 12 24 12ZM17 12C17 14.7614 14.7614 17 12 17C9.23858 17 7 14.7614 7 12C7 9.23858 9.23858 7 12 7C14.7614 7 17 9.23858 17 12ZM12 14C13.1046 14 14 13.1046 14 12C14 10.8954 13.1046 10 12 10C10.8954 10 10 10.8954 10 12C10 13.1046 10.8954 14 12 14Z"/>${off && html`<path d="M3 21L21 3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`}</svg>`;
const IcBack = () => html`<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M4 16C4 9.37258 9.37258 4 16 4C22.6274 4 28 9.37258 28 16C28 22.6274 22.6274 28 16 28C9.37258 28 4 22.6274 4 16ZM17.7071 19.6689L14.2262 16.188L17.7071 12.7071C18.0976 12.3166 18.0976 11.6834 17.7071 11.2929C17.3166 10.9024 16.6834 10.9024 16.2929 11.2929L12.1049 15.4809C11.7144 15.8714 11.7144 16.5046 12.1049 16.8951L16.2929 21.0831C16.6834 21.4736 17.3166 21.4736 17.7071 21.0831C18.0976 20.6926 18.0976 20.0594 17.7071 19.6689Z"/></svg>`;
const IcX = () => html`<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
const IcCheck = () => html`<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="13" fill="#31A906"/><path d="M8 14.5l4 4 8-8.5" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// ---------------------------------------------------------------- rules
const EMAIL_OK = v => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v.trim());
const strength = p => { if (!p) return null; let n = 0; if (p.length >= 8) n++; if (p.length >= 12) n++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) n++; if (/\d/.test(p)) n++; if (/[^A-Za-z0-9]/.test(p)) n++; return n <= 1 ? ['Weak', 'weak'] : n <= 3 ? ['Good', 'good'] : ['Strong', 'strong']; };
// Pretend these are taken, so the "already in use" screen (Figma 2.6.1/2.6.2) can be seen.
const TAKEN = ['kingoffantasy', 'frank_king', 'rankking', 'rank_king', 'admin', 'kyle', 'brodyjays'];
const isTaken = u => TAKEN.includes(u.trim().toLowerCase());
const suggest = u => { const b = u.trim().replace(/\s+/g, '') || 'RankKing'; const yr = '27'; return [b + '1', b + '81', b + '_Baseball', b + '_Baseball1', b + 'Baseball', b + yr].filter(x => !isTaken(x)); };
const FORMATS = [['Rotisserie', 'Roto', 'Season-long categories, ranked against the league'], ['Head to Head', 'H2H Categories', 'Win categories against one team a week'], ['Points', 'Points', 'Every stat is worth points'], ['Auction', null, 'Bid on players instead of a snake draft']];
const SOURCES = [['Rank Kings Board', 'Our early 2027 top 300, ready to make your own', true], ['Expert Consensus', 'An average of expert ranks', false], ['Average Draft Position', 'Where players are going in drafts', false], ['Blank Slate', 'Rank every player yourself from scratch', false]];

// ---------------------------------------------------------------- pieces
function Field({ icon, label, value, onInput, type = 'text', error, focus, right, name, auto, onEnter }) {
  const ref = useRef();
  const [on, setOn] = useState(false);
  useEffect(() => { if (focus && ref.current) setTimeout(() => ref.current && ref.current.focus({ preventScroll: true }), 420); }, [focus]);
  const filled = !!value;
  return html`<label class=${cx('afield', on && 'on', filled && 'filled', error && 'err')}>
    <span class="aic">${icon}</span>
    <span class="abox"><small>${label}</small><input ref=${ref} name=${name} type=${type} value=${value} autocomplete=${auto} autocapitalize="off" spellcheck="false" enterkeyhint="next"
      placeholder=${on ? (type === 'email' ? 'email' : 'type') : label}
      onFocus=${() => setOn(true)} onBlur=${() => setOn(false)} onInput=${e => onInput(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); } }} /></span>
    ${right}</label>`;
}
const Progress = ({ step, of = 4 }) => html`<div class="aprog" aria-label=${`Step ${step} of ${of}`}>${Array.from({ length: of }, (_, i) => html`<i class=${cx(i < step && 'on')}></i>`)}</div>`;
const Cta = ({ show, label, onClick }) => html`<div class=${cx('acta', show && 'on')}><button onClick=${onClick} tabindex=${show ? 0 : -1}>${label}</button></div>`;

// ---------------------------------------------------------------- the flow
// Steps: choose -> email -> user -> format -> source (create); choose -> login (-> forgot) (log in)
export function AccountFlow({ mode: mode0 = 'create', s, set, leaving, onClose, toast }) {
  const [mode, setMode] = useState(mode0);
  const [hist, setHist] = useState(['choose']);
  const step = hist[hist.length - 1];
  const go = st => { setHist(h => [...h, st]); };
  const back = () => { if (hist.length < 2) return onClose(); setHist(h => h.slice(0, -1)); };
  const [shown, setShown] = useState(false);
  useEffect(() => { let r2; const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setShown(true)); }); return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); }; }, []);

  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [see, setSee] = useState(false), [tried, setTried] = useState(false);
  const [user, setUser] = useState(''), [fmt, setFmt] = useState(null), [src, setSrc] = useState(SOURCES[0][0]);
  const [via, setVia] = useState('Email');
  const [loginErr, setLoginErr] = useState('');

  const emailBad = tried && email && !EMAIL_OK(email), pwShort = pw.length > 0 && pw.length < 8;
  const emailDone = EMAIL_OK(email) && pw.length >= 8;
  const st = strength(pw);
  const at = email.indexOf('@'), domainHints = email && (at < 0 || !email.slice(at + 1).includes('.')) ? ['@gmail.com', '@icloud.com', '@aol.com'].filter(d => at < 0 || d.startsWith(email.slice(at))) : [];
  const taken = user && isTaken(user);
  const userOk = user.trim().length >= 3 && !taken && /^[A-Za-z0-9_.]+$/.test(user.trim());

  const social = name => { setVia(name); if (mode === 'login') { finishLogin(`${name} player`); return; } toast(`Pretend sign-in with ${name}. No real account is made.`); go('user'); };
  const finishCreate = () => {
    const acct = { username: user.trim(), email: via === 'Email' ? email.trim() : '', via, format: fmt, source: src, since: new Date().toISOString().slice(0, 10) };
    saveAccount(acct);
    const f = FORMATS.find(x => x[0] === fmt);
    set(S.update(s, x => { if (f && f[1]) x.format = f[1]; if (!x.name || x.name === 'Rank King') x.name = acct.username; }));
    toast(`Welcome, ${acct.username}! Your account lives on this phone for now.`, 'green');
    onClose();
  };
  const finishLogin = who => {
    const have = getAccount();
    if (have && who && ![have.username, have.email].filter(Boolean).map(x => x.toLowerCase()).includes(who.trim().toLowerCase()) && via === 'Email') { setLoginErr('Email and password do not match.'); return; }
    if (!have) saveAccount({ username: who.includes('@') ? who.split('@')[0] : who, email: who.includes('@') ? who : '', via, since: new Date().toISOString().slice(0, 10) });
    toast(`Logged in as ${(getAccount() || {}).username}`, 'green');
    onClose();
  };
  const login = () => { setTried(true); setLoginErr(''); if (!email.trim()) return; if (pw.length < 8) { setLoginErr('Email and password do not match.'); return; } finishLogin(email); };

  const dark = mode === 'login';
  const titles = {
    email: ['Create Your Account', 'Enter your email and password.', 1], user: ['Create Username', 'Enter your username', 2],
    format: ['League Format', 'What format is your league?', 3], source: ['Rankings', 'Base my initial rankings off…', 4],
    login: ['Login to your Account', 'Enter your email/username and password', 0], forgot: ['Forgot Password', 'Try again or reset your password', 0],
  };

  const chooser = html`<div class="achoose">
    <h2>${dark ? 'Login to your Account' : 'Create Your Account'}</h2>
    <div class="alogo"><${Lockup} /></div>
    <div class="abtns">${['Email', 'Apple', 'Facebook', 'Twitter'].map(n => html`<button class="abtn" onClick=${() => n === 'Email' ? (setVia('Email'), go(dark ? 'login' : 'email')) : social(n)}>Continue with ${n}</button>`)}</div>
    <button class="aswap" onClick=${() => { setMode(dark ? 'create' : 'login'); }}>${dark ? 'New here? Create an account' : 'Have an account? Log in'}</button>
    <button class="aclose" aria-label="Close" onClick=${onClose}><${IcX} /></button>
  </div>`;

  const head = id => { const [t, d, n] = titles[id]; return html`<header class="ahead">
    <button class="aback" aria-label="Back" onClick=${back}><${IcBack} /></button>
    ${n ? html`<${Progress} step=${n} />` : html`<span></span>`}
    <h2>${t}</h2><p>${d}</p></header>`; };

  const emailStep = html`${head('email')}<div class="asheet">
    <${Field} icon=${html`<${IcUser} />`} label="Email" name="email" type="email" auto="email" value=${email} onInput=${v => { setEmail(v); }} error=${emailBad} focus=${step === 'email'} onEnter=${() => setTried(true)} />
    ${emailBad && html`<p class="aerr">Not a valid email address</p>`}
    <div class=${cx('ahints', domainHints.length && 'on')}>${domainHints.map(d => html`<button onClick=${() => setEmail((at < 0 ? email : email.slice(0, at)) + d)}>${d}</button>`)}</div>
    <${Field} icon=${html`<${IcKey} />`} label="Password" name="new-password" type=${see ? 'text' : 'password'} auto="new-password" value=${pw} onInput=${v => { setPw(v); setTried(true); }} error=${tried && pwShort}
      right=${html`<button class="aeye" type="button" aria-label=${see ? 'Hide password' : 'Show password'} onClick=${e => { e.preventDefault(); setSee(!see); }}><${IcEye} off=${!see} /></button>`} onEnter=${() => emailDone && go('user')} />
    <p class="ameter"><span class=${cx(tried && pwShort && 'bad')}>Password must be 8 characters in length</span>${st && html`<b class=${st[1]}>${st[0]}</b>`}</p>
  </div><${Cta} show=${emailDone} label="Next" onClick=${() => go('user')} />`;

  const userStep = html`${head('user')}<div class="asheet">
    <${Field} icon=${html`<${IcUser} />`} label="Username" name="username" auto="username" value=${user} onInput=${setUser} error=${taken} focus=${step === 'user'} onEnter=${() => userOk && go('format')} />
    ${taken && html`<p class="aerr">This Username is already in use. Try another one.</p>`}
    <div class=${cx('asugs', taken && 'on')}><h4>Available Usernames</h4>${suggest(user).map(u => html`<button onClick=${() => setUser(u)}>${u}</button>`)}</div>
    ${!taken && html`<p class="ahint">3 or more letters, numbers, dots or underscores. Try “KingofFantasy” to see a taken name.</p>`}
  </div><${Cta} show=${userOk} label="Create Account" onClick=${() => go('format')} />`;

  const formatStep = html`${head('format')}<div class="abody">
    ${FORMATS.map(([l, , d]) => html`<button class=${cx('aopt', fmt === l && 'on')} onClick=${() => setFmt(l)}><span><b>${l}</b><small>${d}</small></span><i class="aradio"></i></button>`)}
  </div><${Cta} show=${!!fmt} label="Next" onClick=${() => go('source')} />`;

  const sourceStep = html`${head('source')}<div class="abody">
    <button class=${cx('aopt brand', src === SOURCES[0][0] && 'on')} onClick=${() => setSrc(SOURCES[0][0])}><span class="amini"><${Lockup} w=${40} /></span><span><b>Rank Kings Board</b><small>${SOURCES[0][1]}</small></span>${src === SOURCES[0][0] ? html`<${IcCheck} />` : html`<i class="aradio"></i>`}</button>
    ${SOURCES.slice(1).map(([l, d]) => html`<button class="aopt soon" onClick=${() => toast(`${l} comes with a live data source.`)}><span><b>${l}</b><small>${d}</small></span><em>Soon</em></button>`)}
  </div><${Cta} show=${true} label="Let’s Go" onClick=${finishCreate} />`;

  const loginStep = html`${head('login')}<div class="asheet">
    <${Field} icon=${html`<${IcUser} />`} label="Email or Username" name="username" auto="username" value=${email} onInput=${v => { setEmail(v); setLoginErr(''); }} error=${!!loginErr} focus=${step === 'login'} />
    <div class=${cx('ahints', domainHints.length && email.includes('@') && 'on')}>${domainHints.map(d => html`<button onClick=${() => setEmail((at < 0 ? email : email.slice(0, at)) + d)}>${d}</button>`)}</div>
    <${Field} icon=${html`<${IcKey} />`} label="Password" name="password" type=${see ? 'text' : 'password'} auto="current-password" value=${pw} onInput=${v => { setPw(v); setLoginErr(''); }} error=${!!loginErr}
      right=${html`<button class="aeye" type="button" aria-label=${see ? 'Hide password' : 'Show password'} onClick=${e => { e.preventDefault(); setSee(!see); }}><${IcEye} off=${!see} /></button>`} onEnter=${login} />
    ${loginErr && html`<p class="aerr">${loginErr}</p>`}
    <button class="aforgot" onClick=${() => go('forgot')}>Forgot Password</button>
  </div><${Cta} show=${!!email.trim() && !!pw} label="Log In" onClick=${login} />`;

  const forgotStep = html`${head('forgot')}<div class="asheet">
    <${Field} icon=${html`<${IcUser} />`} label="Email or Username" name="username" auto="username" value=${email} onInput=${setEmail} />
    <${Field} icon=${html`<${IcKey} />`} label="Password" name="password" type=${see ? 'text' : 'password'} auto="current-password" value=${pw} onInput=${setPw}
      right=${html`<button class="aeye" type="button" aria-label="Show password" onClick=${e => { e.preventDefault(); setSee(!see); }}><${IcEye} off=${!see} /></button>`} />
    <p class="ameter"><span>Password must be 8 characters in length</span></p>
  </div><div class="acta on two"><button class="ghost" onClick=${() => { back(); setTimeout(login, 50); }}>Try This Password</button><button onClick=${() => { toast(email ? `Pretend reset email sent to ${email}` : 'Enter your email first'); if (email) back(); }}>Send Email</button></div>`;

  const steps = { choose: chooser, email: emailStep, user: userStep, format: formatStep, source: sourceStep, login: loginStep, forgot: forgotStep };
  const order = mode === 'login' ? ['choose', 'login', 'forgot'] : ['choose', 'email', 'user', 'format', 'source'];
  return html`<div class=${cx('acct', dark && 'dark', shown && !leaving && 'in', leaving && 'leaving')} role="dialog" aria-label=${dark ? 'Log in' : 'Create account'}>
    ${order.map(id => {
      const i = hist.indexOf(id), pos = id === step ? 'cur' : i >= 0 && i < hist.length - 1 ? 'past' : 'next';
      return html`<section key=${id} class=${cx('apage', pos, (id === 'format' || id === 'source' || id === 'choose') && 'blue')} aria-hidden=${id !== step}>${steps[id]}</section>`;
    })}
  </div>`;
}
