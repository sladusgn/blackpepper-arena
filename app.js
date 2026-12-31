(function () {
  'use strict';

  var E = window.ArenaEngine;
  var CHARS = E.CHARS;
  var DW = 720, DH = 1280;          // design space of the canvas (9:16)
  // A compact square: the arena frame is inset on the canvas and the world
  // inside it is 76 units a side (engine W/H), so the balls fill far more of
  // the floor than before and clash two to three times as often.
  // The HUD keeps its own place (names + HP bars, bottom edge y 70) and the
  // arena hangs right under it: a 28 px breath, then the mat. The card block
  // is pinned just as close under the mat (24 px) — one glance takes in bar,
  // floor and numbers.
  var AR = { x: 50, y: 98, s: 620 };   // arena rect in design space
  // v23.0.0 (A안 · 클래식 슬림 카드): 1v1 카드 116d = 174px @1080×1920; 다인전 슬림 카드는 CARD_H2 (70.67d = 106px), 줄 간격 CARD_ROW (76d = 114px)
  var CARD = { y: 744.33, h: 116, w: 298 };
  var CARD_H2 = 70.67, CARD_ROW = 76;
  // The 9:16 frame is watched full screen on a phone and inside the shorts
  // feed, whose front camera / Dynamic Island and the feed's own top overlay
  // eat the top of it. Everything (HUD, arena, cards) is drawn this many design
  // px lower and the empty band at the bottom of the frame gives that space
  // back — nothing is scaled down. 185 puts the top of the frame under the
  // notch AND the feed's title row, while the compact card block ends well
  // inside the frame's own caption band (910 + 185 = 1095 of 1280).
  var YOFF = 185;
  var DT = E.DT;

  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var stage = document.getElementById('stage');

  var C = {
    left:  '#38bdf8',
    right: '#fb7185',
    ink:   '#e9eef8',
    dim:   '#7b87a8',
    bg:    '#16181d',
    floor: '#2a2e37',
    amber: '#ffb703'
  };

  /* ------------------------------------------------------- signature colours
     Eight characters, eight identities. Each owns a hue that survives the dark
     floor, a bright core for the lights (inner disc, slugs, HP gloss, heavy
     numbers) and a deep shade for the rim, so a disc reads as one solid thing
     instead of a flat chip. Everything drawn for a side — ball, clones, blade
     spine, trail, bullets, sparks, HUD name, HP bar, corner bracket, stat card,
     winner banner — reads from P[side], so a fighter looks the same everywhere.
     A mirror match (same character on both sides) hands the right fighter the
     silver-white twin, so two identical discs never read as one colour. */
  var PAL = {
    sword:   { main:'#5695E1', bright:'#7AB2F8', dark:'#2E4F78', rgb:'86,149,225' },   // 스틸 블루 (매트)
    dagger:  { main:'#2FBE8A', bright:'#50D1A2', dark:'#196549', rgb:'47,190,138' },   // 에메랄드 민트 (매트)
    hammer:  { main:'#DC3955', bright:'#F25F78', dark:'#751E2D', rgb:'220,57,85' },    // 크림슨 레드 (매트)
    spear:   { main:'#E2AC20', bright:'#F8C84A', dark:'#785C11', rgb:'226,172,32' },   // 로열 골드 (매트)
    speedy:  { main:'#1FBED6', bright:'#46D6EC', dark:'#106572', rgb:'31,190,214' },   // 일렉트릭 시안 (매트)
    clone:   { main:'#974DDE', bright:'#B471F5', dark:'#512977', rgb:'151,77,222' },   // 바이올렛 퍼플 (매트)
    thorn:   { main:'#D4418A', bright:'#EA65A6', dark:'#712349', rgb:'212,65,138' },   // 핫 핑크 (매트)
    shooter: { main:'#E28336', bright:'#F8A35D', dark:'#78461D', rgb:'226,131,54' },   // 오렌지 (매트)
    claw:    { main:'#7AE838', bright:'#A8F76A', dark:'#3F7A17', rgb:'122,232,56' },   // 라임 (매트) · 9번째
    // 🧛 VAMPIRE — a deep wine red (the hammer's crimson is a bright pink-red, so
    // this one sits a full shade darker: blood in a glass, not a warning light)
    vampire: { main:'#B01036', bright:'#E11D48', dark:'#430312', rgb:'176,16,54' },   // 블러드 와인 (매트) · 10번째
    // ⚔️ BERSERKER — the brief's own colour (main #F04414 / bright #FF7A3D /
    // dark #6E1A05): a hot iron orange, a full step brighter than the hammer's
    // crimson, so the two reds never read as the same fighter
    berserker: { main:'#F04414', bright:'#FF7A3D', dark:'#6E1A05', rgb:'240,68,20' },  // 버서커 아이언 오렌지 (매트) · 11번째
    // 💣 BOMBER — the brief's own gunmetal (#7A8A9E): the roster has no grey, so
    // the 12th fighter is the one matte ball that reads as STEEL rather than a
    // hue — the only colour left that no blade, spike or flame already owns
    bomber:  { main:'#7A8A9E', bright:'#C3CEDC', dark:'#333B47', rgb:'122,138,158' },   // 건메탈 (매트) · 12번째
    // 🥊 BOXER — the brief's own warm ivory cream (#EDE1C4): the 13th fighter is
    // the one pale, warm body on the dark floor (the mirror match hands it the
    // silver-white twin like every other fighter)
    boxer:   { main:'#EDE1C4', bright:'#FFF8E4', dark:'#8A7850', rgb:'237,225,196' },   // 웜 아이보리 크림 (매트) · 13번째
    // ⛓️ HOOK — the brief's own deep jade (#1C7A52): the one GREEN body on the
    // floor, matte like every other ball, with the black rim the brief asks for.
    // Its weapon's soul-light (the spectral scythe) is a separate, brighter
    // green and is never the ball's own colour, so the steel reads against it.
    hook:    { main:'#1C7A52', bright:'#3FAE7D', dark:'#0B3B28', rgb:'28,122,82' },    // 딥 제이드 (매트) · 14번째
    // 🎲 GAMBLER — the A-2 colour the user approved (2026-12-18): a DEEP AMBER
    // ORANGE body (#D97706) with a gold dashed inner ring (#FDE047, drawn in
    // drawBodies) and the black rim every ball wears
    gambler: { main:'#D97706', bright:'#FBBF24', dark:'#7C3D07', rgb:'217,119,6' },   // 딥 앰버 오렌지 (매트) · 15번째
    // 🐂 MATADOR — B 차콜 블랙 (2026-12-20, 김연후 님 3차 확정): the roster's one
    // neutral matte ball (#2E2E36, bright #5A5A6E, dark #111116) — no ring, no
    // embroidery, no trim, no horns: the only mark it carries is the crimson
    // muleta it swings
    matador: { main:'#2E2E36', bright:'#5A5A6E', dark:'#111116', rgb:'46,46,54' },    // 차콜 블랙 (매트) · 16번째
    // ♜ ROOK — 로열 인디고 (CH17 확정, 2026-12-22): 바디 #383E94 · 브라이트
    // #6B78E8 · 다크 #1A1D52 · 포인트 #C8CFF5. 원이 아닌 1:1 정사각 돌탑 실루엣.
    rook:    { main:'#383E94', bright:'#6B78E8', dark:'#1A1D52', rgb:'56,62,148' },     // 로열 인디고 (매트) · 17번째
    // 🪐 SATURN — 웜 샌드 베이지 (2026-12-25): SPEAR의 채도 높은 로열 골드
    // (#E2AC20)·GAMBLER의 딥 앰버(#D97706)와 겹치지 않는, 탈색된 따뜻한 모래빛
    saturn:  { main:'#D9B074', bright:'#F6DCA8', dark:'#7A5220', rgb:'217,176,116' },    // 웜 샌드 베이지 (매트) · 18번째
    // ⏳ CHRONOS v4 — 아이보리 문자판 (2026-12-28, 19번째 샘플): 회중시계
    // 레퍼런스의 오프화이트 다이얼(#F4F1EA) + 차분한 메탈릭 실버 베젤·기어·
    // 눈금·모래시계. 검정 펜 얼굴(#0a0c10)과 다크 스틸 필리그리 바늘이 아이보리
    // 위에서도 어두운 아레나(#141824)에서도 또렷이 읽히는 밝은 따뜻한 톤
    chronos: { main:'#F4F1EA', bright:'#FFFDF8', dark:'#CFC5B2', rgb:'244,241,234' },    // 아이보리 문자판 (매트) · 19번째
    // 🕷️ SPIDER BOSS (RAID 전용, 로스터 아님) — 검보라: main #3A2B57 / bright #7159A8 / dark #150E28
    spider:  { main:'#3A2B57', bright:'#7159A8', dark:'#150E28', rgb:'58,43,87' },
    // 🔺 PYRAMID BOSS (RAID 전용, 로스터 아님) — 지폐의 탁한 금: main #8A7A4A /
    // bright #C9B26A / dark #3D3319 (셋톡 #85 스펙)
    pyramid: { main:'#8A7A4A', bright:'#C9B26A', dark:'#3D3319', rgb:'138,122,74' },
    // 🌑 HOLLOW MOON BOSS — cratered grey moon / titanium core (settok #132)
    hollowmoon: { main:'#8E97A8', bright:'#D7DEEB', dark:'#2B303C', rgb:'142,151,168' }
  };
  var MIRROR = { main:'#E4EBF7', bright:'#FFFFFF', dark:'#48536C', rgb:'228,235,247',
                 hair:'rgba(56,66,88,.62)' };
  // Each ultimate's own light. The three reworked casts are drawn in these
  // colours instead of the fighter's palette, because the WEAPON is the show:
  // a golden greatsword, a crackling Mjölnir and a blazing crimson lance.
  var ULT_COL = {
    sword:  { a:'#FDE047', b:'#FACC15', c:'#B45309', hot:'#FFFBEB', rgb:'253,224,71' },
    dagger: { a:'#5BE7B0', b:'#2FBE8A', c:'#0C5C46', hot:'#EFFFF9', rgb:'91,231,176' },
    hammer: { a:'#22D3EE', b:'#FDE047', c:'#0E7490', hot:'#FFFFFF', rgb:'34,211,238' },
    spear:  { a:'#EF4444', b:'#DC2626', c:'#7F1D1D', hot:'#FFF1F0', rgb:'239,68,68' },
    speedy: { a:'#7DEFFF', b:'#1FBED6', c:'#07505C', hot:'#F0FDFF', rgb:'125,239,255' },
    clone:  { a:'#C08BFF', b:'#8B3FE0', c:'#3A1A5E', hot:'#F8F1FF', rgb:'192,139,255' },
    thorn:  { a:'#FF8EC4', b:'#D4418A', c:'#6D2145', hot:'#FFF1F7', rgb:'255,142,196' },
    shooter:{ a:'#FDBA74', b:'#FB923C', c:'#8A3410', hot:'#FFF7ED', rgb:'253,186,116' },
    // 🐾 TOXIC BURST — the claw's catmint lime for the charge ring and the
    // venom violet for everything the explosion throws (a hue the roster's
    // clone violet is close to, so the lime always leads)
    claw:   { a:'#B6FF5A', b:'#A855F7', c:'#3B0764', hot:'#F6FFE8', rgb:'182,255,90' },
    // 🧛 PIERCING BLOOD — v5: DARK BLOOD ONLY. The kit used to burn a bright
    // pink-red with a white-hot core; the user asked for the whole character's
    // blood to read as one deep, heavy, clotted red ("밝은 핑크·형광·하얀 백열
    // 테두리 느낌을 모두 제거"), so its ultimate light is the same blood red as
    // its droplets and there is no white in it anywhere.
    vampire:{ a:'#8C0D24', b:'#6B0116', c:'#2A0208', hot:'#A81A33', rgb:'140,13,36' },
    // ⚔️ SELF IMPALE — the cast's own light: the same hot iron orange as the
    // fighter, with a molten core for the blade's glow and the flare at its point
    berserker:{ a:'#FF7A3D', b:'#F04414', c:'#5A0E03', hot:'#FFC24A', rgb:'255,122,61' },
    // 💣 DETONATE — the C4's own fire: a hot amber flame over a deep orange-red
    // body, with a molten white-yellow core for the flash. It is warmer and
    // more YELLOW than the shooter's peach and the berserker's iron orange, so
    // the blast reads as fire and not as another hero's light.
    bomber:  { a:'#FFB03A', b:'#FF5A1F', c:'#6E1600', hot:'#FFF3C4', rgb:'255,176,58' },
    // 🥊 WEAVE DASH — the red leather glove's own light: a bright glove red
    // over the deep leather shade, with a warm ivory-hot core for the ghosts
    boxer:   { a:'#FF5A52', b:'#D2262F', c:'#6B0E15', hot:'#FFF3D8', rgb:'255,90,82' },
    // ⛓️ WALL SLAM — the chain's own light: a spectral mint on the steel and the
    // soul-fire green for everything the grab throws. It is the brightest green
    // on the floor (the claw's lime is a body, this is a light), so a cast reads
    // as the hook's own colour and never as a poison stack.
    hook:    { a:'#7CFFC4', b:'#2FD98A', c:'#0B5B3A', hot:'#EAFFF6', rgb:'124,255,196' },
    // 🎲 DICE ROLL — the casino gold of the die and the chips' halo
    gambler: { a:'#FDE047', b:'#D97706', c:'#7C3D07', hot:'#FFFBEB', rgb:'253,224,71' },
    // 🐂 EL TORO! — the bull's own light: the gold nose ring / OLÉ! accent
    // (#F5C542), the crimson muleta (#EF4353) and the deep wine of its shade
    matador: { a:'#F5C542', b:'#EF4353', c:'#7A0E1C', hot:'#FFFBEB', rgb:'245,197,66' },
    // ♜ CROSS SLAM — the royal indigo point light (#C8CFF5) over the body's
    // bright (#6B78E8) and deep (#1A1D52)
    rook:    { a:'#C8CFF5', b:'#6B78E8', c:'#1A1D52', hot:'#FFFFFF', rgb:'200,207,245' },
    // 🪐 GRAVITY PULL — the ring's own sand-gold light: pale sand a, deep gold b,
    // the umber c and a white-warm hot
    saturn:  { a:'#F8E0A6', b:'#D9A441', c:'#7A5220', hot:'#FFF8E6', rgb:'248,224,166' },
    // ⏳ TIME FREEZE v4 — 쿨 실버/아이스 시간 역장: 밝은 실버-아이스 a(#E2E8F0),
    // 슬레이트 실버 b(#94A3B8), 짙은 슬레이트 c(#1E293B), 흰서리 hot(#F8FAFC)
    chronos: { a:'#E2E8F0', b:'#94A3B8', c:'#1E293B', hot:'#F8FAFC', rgb:'226,232,240' },
    spider: { a:'#B9A6E8', b:'#7159A8', c:'#150E28', hot:'#F3EFFF', rgb:'185,166,232' },
    pyramid:{ a:'#FDE68A', b:'#FACC15', c:'#3D3319', hot:'#FFFBEB', rgb:'250,204,21' },
    hollowmoon:{ a:'#A5F3FC', b:'#22D3EE', c:'#164E63', hot:'#ECFEFF', rgb:'165,243,252' }
  };
  var P = [PAL.sword, PAL.speedy, PAL.sword, PAL.speedy];  // palettes of the current match (2v2: [0..3] = team palettes)
  // Phase 1 — 2v2 TEAM palette: BLACK (idx 0,1) and SILVER (idx 2,3).
  // v23.1.0 — BLACK / SILVER unify. BLACK's BODY stays the v23.0.1 charcoal
  // grey (#414858, bright #C9D3E6 top light, dark #07090E bottom shade) so the
  // black-ink brows and mouth stay crisp on it — rolled back unchanged from
  // v23.0.1 (no bodyHi/bodyLo override: matteBody falls through to bright/dark
  // and the 2v2 BLACK ball gradient is byte-identical to v23.0.1). Only the
  // extra v23.1.0 fields are added: `rim` (teamRim gunmetal band), `rimHi`,
  // `accent` (HUD point grey #9CA3AF). SILVER wears the bright cold metallic
  // silver: #E2E8F0 body / #F8FAFC glow / #94A3B8 slate; its bodyHi/bodyLo
  // drive the matte body.
  var TEAM_BLACK = { main:'#414858', bright:'#C9D3E6', dark:'#07090E', rgb:'65,72,88',
                     rim:'#4B5563', rimHi:'#C9D3E6', accent:'#9CA3AF' };
  var TEAM_SILVER = { main:'#E2E8F0', bright:'#F8FAFC', dark:'#94A3B8', rgb:'226,232,240',
                      bodyHi:'#F8FAFC', bodyLo:'#94A3B8', rim:'#94A3B8', rimHi:'#F8FAFC', accent:'#F8FAFC' };
  var TEAM_BLACK_UI = { main:'#CBD5E1', bright:'#F1F5F9', dark:'#4B5563', rgb:'203,213,225' };
  var TEAM_SILVER_UI = { main:'#E2E8F0', bright:'#F8FAFC', dark:'#94A3B8', rgb:'226,232,240' };
  // v23.1.0 — the 2v2 EFFECT palette (rings / sparks / trails / paint / ult
  // light). Same field names as ULT_COL (a / b / c / hot / rgb): BLACK's light
  // is the point grey #9CA3AF · gunmetal #4B5563 · white-hot #F1F5F9; SILVER's
  // is #E2E8F0 · #94A3B8 · white-hot #F8FAFC.
  // v23.1.1 — BLACK FX = INK (source-over); SILVER FX = LIGHT (lighter): the
  // bright metallic ramp #94A3B8 -> #CBD5E1 -> #E2E8F0 -> #F8FAFC, floor
  // #94A3B8 so a dark source colour (PIERCING BLOOD's clotted wine) still
  // lifts to silver.
  // v23.2.0 — 흑섬 (BLACK ISLAND) style for the BLACK team, still source-over:
  // a DEEP BLACK ink body (c #050608 -> b #080A0F -> a #0D1017) wrapped in a
  // thin SILVER-WHITE rim (bright #CBD5E1 · hot #E2E8F0 · highlight #F1F5F9).
  // The v23.1.1 gunmetal rim #4B5563 sat too close to the #22262F mat; the
  // silver rim is the island's outline and lifts the ink clean off the floor.
  var TEAM_BLACK_FX = { main:'#0D1017', bright:'#CBD5E1', dark:'#050608', rgb:'13,16,23',
                        a:'#0D1017', b:'#080A0F', c:'#050608', hot:'#E2E8F0' };
  var TEAM_SILVER_FX = { main:'#E2E8F0', bright:'#F8FAFC', dark:'#94A3B8', rgb:'226,232,240',
                         a:'#E2E8F0', b:'#CBD5E1', c:'#94A3B8', hot:'#F8FAFC' };
  // HUD accents — the same palette for every fighter except MATADOR: its ball
  // stays charcoal (P), while its name, HP bar, cards, corner brackets and
  // picker chips wear a bright silver so the HUD reads on the dark floor
  var UI_PAL = {
    matador: { main:'#C8CBD6', bright:'#F2F4F8', dark:'#383B47', rgb:'200,203,214' },
    // ♜ ROOK — the ball is deep indigo (#383E94), so the HUD wears its bright
    // (#6B78E8) and point (#C8CFF5) where the text and bars must read
    rook: { main:'#6B78E8', bright:'#C8CFF5', dark:'#1A1D52', rgb:'107,120,232' },
    // 🪐 SATURN — the sand body (#D9B074) is a hair dim for 34px names on the dark
    // page, so the HUD wears a brighter sand (#F2D59B) and the cream point light
    saturn: { main:'#F2D59B', bright:'#FCEBC8', dark:'#7A5220', rgb:'242,213,155' },
    // ⏳ CHRONOS v4 — 아이보리 문자판 바디에 맞춘 쿨 실버 HUD(#CBD5E1) + 아이보리 포인트(#F4F1EA)
    chronos: { main:'#CBD5E1', bright:'#F4F1EA', dark:'#334155', rgb:'203,213,225' },
    spider: { main:'#8B74C9', bright:'#B9A6E8', dark:'#150E28', rgb:'139,116,201' },
    pyramid:{ main:'#C9B26A', bright:'#E8D9A8', dark:'#3D3319', rgb:'201,178,106' },
    hollowmoon:{ main:'#B8C2D4', bright:'#E8EEF8', dark:'#2B303C', rgb:'184,194,212' }
  };
  var U = [P[0], P[1]];                 // the HUD accents of the current match

  function palOf(id) { return PAL[id] || PAL.sword; }
  function uiPalOf(id) { return UI_PAL[id] || palOf(id); }
  function rgba(p, a) { return 'rgba(' + p.rgb + ',' + a + ')'; }
  function hexA(h, a) {
    var n = parseInt(h.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  // deterministic noise, so a scattered pattern (the venom bloom's dots, the
  // cut-in's old streaks) is stable for a given index instead of shimmering
  function awHash(i) {
    var x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // rounded rect with a plain-path fallback (the app never uses ctx.roundRect,
  // and older iOS webviews do not have it)
  function awRR(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    var rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }
  function refreshPal() {
    if (isMulti()) {                    // FFA: own palette per seat
      var roster = multiRoster(), seen = {}, i, id;
      for (i = 0; i < multiN(); i++) {
        id = roster[i];
        var dup = !!seen[id]; seen[id] = true;
        P[i] = dup ? MIRROR : palOf(id);
        U[i] = dup ? MIRROR : uiPalOf(id);
      }
      C.left = P[0].main; C.right = P[1].main;
      if (floorCv) buildFloor();
      return;
    }
    if (S.mode === '2v2') {             // Phase 1 — 2v2 TEAM: team colour replaces the fighter palette
      P[0] = P[1] = TEAM_BLACK; P[2] = P[3] = TEAM_SILVER;
      U[0] = U[1] = TEAM_BLACK_UI; U[2] = U[3] = TEAM_SILVER_UI;
      C.left = TEAM_BLACK.bright; C.right = TEAM_SILVER.main;
      if (floorCv) buildFloor();
      return;
    }
    P[0] = palOf(S.L);
    P[1] = (S.L === S.R) ? MIRROR : palOf(S.R);
    U[0] = (S.L === S.R) ? MIRROR : uiPalOf(S.L);
    U[1] = (S.L === S.R) ? MIRROR : uiPalOf(S.R);
    C.left = P[0].main; C.right = P[1].main;
    if (floorCv) buildFloor();          // the corner brackets wear U's colours
  }

  // ---- Phase 1 · 2v2 helpers -------------------------------------------
  // how many fighters the page loops over: 2 in 1v1 (unchanged), 4 in 2v2
  function nSide() { return (S.st && S.st.b) ? S.st.b.length : 2; }
  // the opponent index of fighter i (1v1: the other seat; 2v2: nearest hostile)
  function foeIdx(i) {
    if (!S.st || S.st.fighters.length === 2) return 1 - i;
    var f = E.foeOf(S.st, S.st.b[i]);
    return f ? f.side : ((i + 1) % S.st.b.length);
  }
  function foeBody(i) {
    if (!S.st || !S.st.b[i]) return null;
    return S.st.b[foeIdx(i)] || null;
  }
  function foePal(i) { return P[foeIdx(i)]; }

  // ---- v23.1.0 · 2v2 TEAM palette helpers (no-ops outside 2v2) -----------
  function team2v2() { return !!(S.st && S.st.mode === '2v2'); }
  function teamFxPal(side) { return side >= 2 ? TEAM_SILVER_FX : TEAM_BLACK_FX; }
  // the effect palette of a side: 2v2 → the team's FX palette, else P[side]
  function fxPal(side) { return team2v2() ? teamFxPal(side) : (P[side] || P[0]); }
  // the ultimate's light (was ULT_COL[id]): 2v2 → the caster's team palette
  function ultCol(id, side) {
    if (team2v2()) return teamFxPal(side | 0);
    return ULT_COL[id];
  }

  // ---- v23.1.0 · 2v2 TEAM FX TINT SCOPE ------------------------------------
  // One colour source for every EFFECT a fighter throws: in 2v2 it is the
  // team's FX light (BLACK point grey / gunmetal / white-hot · SILVER silver /
  // slate / white-hot), in 1v1 / FFA / RAID the character's own hue. A scope
  // (tfxOn(side) … tfxOff()) marks the casting side; while it is on, tfxCol()
  // maps every CHROMATIC literal handed to the canvas by luminance onto the
  // team ramp. Neutrals (white-hot cores, steel, ink) pass through, and the
  // weapon art / faces / status marks are drawn outside any scope.
  var TFX = -1, TFXF = 0;
  // v23.1.1 — 2v2 COMPOSITE LAW.  BLACK effects are INK: they never add light
  // (no 'lighter'), they are laid down source-over.  SILVER effects are LIGHT:
  // additive 'lighter' stays.  fxGCO(side) picks the right one where the side
  // is known explicitly (direct draws outside a tfxOn scope).
  function fxIsBlackSide(side) { return team2v2() && side !== undefined && side !== null && ((side | 0) < 2); }
  function fxGCO(side) { ctx.globalCompositeOperation = fxIsBlackSide(side) ? 'source-over' : 'lighter'; }
  function tfxOn(side, force) {
    TFX = (team2v2() && side !== undefined && side !== null) ? (side | 0) : -1;
    TFXF = force ? 1 : 0;
    // a BLACK scope entered on top of a loop's 'lighter' switches it off at once
    if (TFX >= 0 && TFX < 2 && typeof ctx !== 'undefined' && ctx &&
        ctx.globalCompositeOperation === 'lighter') ctx.globalCompositeOperation = 'source-over';
  }
  function tfxOff() { TFX = -1; TFXF = 0; }
  function tfxRgb(h) { var n = parseInt(h.slice(1), 16); return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); }
  var TFX_RE = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.eE+-]+)\s*)?\)$/;
  function tfxCol(c) {
    if (TFX < 0 || !team2v2() || typeof c !== 'string') return c;
    var r, g, b, a = '1', m;
    if (c.charCodeAt(0) === 35) {                       // '#rrggbb' / '#rgb'
      if (c.length === 7) { r = parseInt(c.slice(1, 3), 16); g = parseInt(c.slice(3, 5), 16); b = parseInt(c.slice(5, 7), 16); }
      else if (c.length === 4) { r = parseInt(c.charAt(1) + c.charAt(1), 16); g = parseInt(c.charAt(2) + c.charAt(2), 16); b = parseInt(c.charAt(3) + c.charAt(3), 16); }
      else return c;
    } else if (c.charCodeAt(0) === 114) {               // 'rgb(…)' / 'rgba(…)'
      m = TFX_RE.exec(c);
      if (!m) return c;
      r = +m[1]; g = +m[2]; b = +m[3];
      if (m[4] !== undefined) a = m[4];
    } else return c;
    if (isNaN(r) || isNaN(g) || isNaN(b)) return c;
    var mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
    var mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    var L = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    var t = teamFxPal(TFX);
    if (TFX < 2) {
      // v23.2.0 — BLACK scope (흑섬): the body is the deep black ramp
      // (a #0D1017 / b #080A0F / c #050608); any bright value (a white core, a
      // hot colour) lands on the SILVER-WHITE rim hot #E2E8F0 — the island's
      // outline; mid/dark neutrals pass untouched.
      if (L >= 0.72) return 'rgba(' + tfxRgb(t.hot) + ',' + a + ')';
      if (mx - mn >= 40 || TFXF) {
        var bkey = L >= 0.50 ? 'a' : (L >= 0.26 ? 'b' : 'c');
        return 'rgba(' + tfxRgb(t[bkey]) + ',' + a + ')';
      }
      return c;
    }
    // v23.1.1 — SILVER scope: the neutral check stays, but every mapped colour
    // lands on the bright metallic ramp (#94A3B8 -> #CBD5E1 -> #E2E8F0 ->
    // #F8FAFC): the low-luminance floor is #94A3B8, so a dark source colour
    // (PIERCING BLOOD #1E0108 .. #9E1430) can no longer sink to a dark grey.
    if (!TFXF) { if (mx - mn < 40) return c; }          // neutral steel / white / ink stays
    else if (mx - mn < 12 && L > 0.92) return c;         // forced scope (ice-silver): pure white stays
    var key = L >= 0.80 ? 'hot' : (L >= 0.50 ? 'a' : (L >= 0.26 ? 'b' : 'c'));
    return 'rgba(' + tfxRgb(t[key]) + ',' + a + ')';
  }
  (function installTeamTintHooks() {
    if (typeof CanvasRenderingContext2D === 'undefined') return;
    var P2 = CanvasRenderingContext2D.prototype;
    ['fillStyle', 'strokeStyle', 'shadowColor'].forEach(function (prop) {
      var d = Object.getOwnPropertyDescriptor(P2, prop);
      if (!d || !d.set || !d.get) return;
      Object.defineProperty(P2, prop, {
        configurable: true,
        get: function () { return d.get.call(this); },
        set: function (v) { d.set.call(this, typeof v === 'string' ? tfxCol(v) : v); }
      });
    });
    if (typeof CanvasGradient !== 'undefined' && CanvasGradient.prototype.addColorStop) {
      var acs = CanvasGradient.prototype.addColorStop;
      CanvasGradient.prototype.addColorStop = function (o, c) { return acs.call(this, o, typeof c === 'string' ? tfxCol(c) : c); };
    }
    // v23.1.1 — inside a BLACK 2v2 scope no effect may add light: every
    // 'lighter' assignment made while TFX is a BLACK side becomes 'source-over'.
    if ('globalCompositeOperation' in P2) {
      var gcoD = Object.getOwnPropertyDescriptor(P2, 'globalCompositeOperation');
      if (gcoD && gcoD.set && gcoD.get) {
        Object.defineProperty(P2, 'globalCompositeOperation', {
          configurable: true,
          get: function () { return gcoD.get.call(this); },
          set: function (v) {
            if (v === 'lighter' && TFX >= 0 && TFX < 2 && team2v2()) v = 'source-over';
            gcoD.set.call(this, v);
          }
        });
      }
    }
  })();
  // v23.2.0 — true when a STORED colour string is one of the BLACK INK values
  // (c #050608 · b #080A0F · a #0D1017 and their rgba forms; paintBurst stores
  // the hex fields of the palette).  The pooled primitives (rings / sparks /
  // paint / impacts) use it to lay a thin silver-white rim around a BLACK ink
  // shape.  A silver-hot (#E2E8F0) primitive is already the rim itself.
  function isBlackFxCol(c) {
    if (!team2v2() || typeof c !== 'string') return false;
    return c.indexOf('(13,16,23,') >= 0 || c.indexOf('(8,10,15,') >= 0 ||
           c.indexOf('(5,6,8,') >= 0 ||
           c === '#050608' || c === '#080A0F' || c === '#0D1017';
  }
  // v23.1.0 — 2v2 team rim: BLACK wears a gunmetal rim band ON the black pen
  // edge (black hairline inside and out) plus a cool-steel keyline outside so the
  // charcoal body never sinks into the dark slate mat; SILVER keeps its cool
  // steel inner line and adds a bright silver glow keyline. Nothing in 1v1,
  // and nothing at all is drawn in 1v1 / FFA / RAID.
  function teamRim(side, x, y, r) {
    if (!S.st || S.st.mode !== '2v2') return;
    ctx.save();
    if (side < 2) {
      // v23.1.0 BLACK — charcoal body on the dark slate mat: a gunmetal
      // rim band laid ON the black pen edge (black hairline inside and out) plus
      // a crisp cool-steel keyline just outside, so BLACK never sinks in.
      ctx.beginPath(); ctx.arc(x, y, Math.max(1, r - EDGE * 0.5), 0, Math.PI * 2);
      ctx.strokeStyle = TEAM_BLACK.rim; ctx.lineWidth = Math.max(1.8, r * 0.085); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r + 0.9, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(203,213,225,.90)'; ctx.lineWidth = 1.7; ctx.stroke();
    } else {
      // SILVER — the cool steel inner line + a bright silver glow keyline
      ctx.beginPath(); ctx.arc(x, y, Math.max(1, r - 1.4), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(148,163,184,.95)'; ctx.lineWidth = Math.max(1.8, r * 0.085); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r + 0.9, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(248,250,252,.92)'; ctx.lineWidth = 1.8; ctx.stroke();
    }
    ctx.restore();
  }
  // pad the per-side page arrays to n fighters (2 in 1v1 — a no-op)
  function padSide(a, n, mk) {
    var out = a.slice();
    while (out.length < n) out.push(mk ? mk(out.length) : null);
    return out;
  }
  function ensureSideState(n) {
    if (n <= 2) { S._sideN = 2; return; }
    S.vampSnd = padSide(S.vampSnd, n, function () { return { charge: null, laser: null, stopAt: 0 }; });
    S.trails = padSide(S.trails, n, function () { return []; });
    S.whooshA = padSide(S.whooshA, n, function (i) { return (S.st && S.st.b[i]) ? S.st.b[i].wep.ang : 0; });
    S.hpGhost = padSide(S.hpGhost, n, function () { return 100; });
    S.bloodDrainUI = padSide(S.bloodDrainUI, n, function () { return 0; });
    S.bloodDrain = padSide(S.bloodDrain, n, function () { return { rem: 0, delay: 0, t: 0, dur: 0, acc: 0, per: 0, left: 0, step: 0, pulse: 0 }; });
    S.cardKey = padSide(S.cardKey, n, function () { return null; });
    S.cardPulse = padSide(S.cardPulse, n, function () { return 0; });
    S.hitrec = padSide(S.hitrec, n, function () { return { t: -9, nx: 1, ny: 0, mag: 0 }; });
    S.venomPulse = padSide(S.venomPulse, n, function () { return 0; });
    S.clawArm = padSide(S.clawArm, n, function () { return { ang: null, aim: 0, t: 9, th: [9, 9], show: 0, swing: 0, hand: 0, pend: 0, pendT: 0 }; });
    S.posTrail = padSide(S.posTrail, n, function () { return []; });
    S.ultSfx = padSide(S.ultSfx, n, function () { return { id: null, fired: false }; });
    S.toroSnd = padSide(S.toroSnd, n, function () { return null; });
    S.rkSlamSnd = padSide(S.rkSlamSnd, n, function () { return null; });
    S.rkSlamSndT = padSide(S.rkSlamSndT, n, function () { return -9; });
    S.tfTickSnd = padSide(S.tfTickSnd, n, function () { return null; });
    S.tfTickSndT = padSide(S.tfTickSndT, n, function () { return -9; });
    S.satRingSnd = padSide(S.satRingSnd, n, function () { return null; });
    S.satPullSnd = padSide(S.satPullSnd, n, function () { return null; });
    S.dashLine = padSide(S.dashLine, n, function () { return null; });
    S.boxArm = padSide(S.boxArm, n, function () { return { ang: null, init: false }; });
    S.boxPunch = padSide(S.boxPunch, n, function () { return { t: -9, st: 0, a: 0, dur: 0.2, hand: 0, ev: 1 }; });
    S.boxWeave = padSide(S.boxWeave, n, function () { return null; });
    S.hookTrail = padSide(S.hookTrail, n, function () { return null; });
    S._sideN = n;
  }

  var KEY = { L: 'ab.L', R: 'ab.R', seed: 'ab.seed', muted: 'ab.muted', mode: 'ab.mode', team: 'ab.team', ffa: 'ab.ffa', ffaN: 'ab.ffaN', raid: 'ab.raid', boss: 'ab.boss' };
  function storeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ------------------------------------------------------------ app state */
  var S = {
    L: 'sword', R: 'speedy', seed: 4821, muted: false,
    mode: '1v1', team: [['sword', 'dagger'], ['speedy', 'hammer']], _sideN: 2,
    n: 4, fighters: ['sword', 'clone', 'hammer', 'speedy', 'dagger', 'spear'],
    raid: ['sword', 'dagger', 'speedy'],   // 🕷️ RAID party
    bossKind: 'spider',                    // RAID boss seat: 'spider' | 'pyramid' | 'hollowmoon' (tap BOSS slot to cycle)
    st: null, phase: 'idle', count: 3, countT: 0,
    rec: false, overAt: 0, now: 0,
    // 🧛 the two clips that must END with the move (see sfxHold/vampSndStep):
    // one slot per side, since a mirror match can have two vampires casting
    vampSnd: [{ charge: null, laser: null, stopAt: 0 },
              { charge: null, laser: null, stopAt: 0 }],
    parts: [], floats: [], rings: [], impacts: [],
    // 🎨 PAINT SPLATTER — the spray a struck body throws in its OWN colour
    // (see paintBurst / drawPaint). Page-side only: it is drawn from the damage
    // events the engine already fires and is never read back by it.
    paint: [], paintHalo: [],
    trails: [[], []],
    // last hammer angle seen per side, so the whoosh fires once per full turn
    whooshA: [0, 0],
    hpGhost: [100, 100],
    // 🩸 BLOOD DRAIN UI (2026-12-14) — PIERCING BLOOD's price is charged in ONE
    // frame by the engine (payBlood → `bloodpay`, e.d = the 20 % it took), so a
    // bar that read `hp` alone would lose its fifth before the jet is even born.
    // This offset is the blood still BURNING as the page shows it: the top bar,
    // the top number and the number under the ball read `actualHp + this`, and it
    // ticks down to 0 over the pour (`bloodbeam` e.dur), one small bite every
    // BLOOD_DRAIN_STEP — 따다다다. Render-only: the engine never reads it.
    bloodDrainUI: [0, 0],
    // per side, the clock behind that offset (`rem` = what is still owed,
    // `left` = whole HP still to take, `step` = seconds a single HP takes,
    // `pulse` = the body's own flash after each bite)
    bloodDrain: [{ rem: 0, delay: 0, t: 0, dur: 0, acc: 0, per: 0, left: 0, step: 0, pulse: 0 },
                 { rem: 0, delay: 0, t: 0, dur: 0, acc: 0, per: 0, left: 0, step: 0, pulse: 0 }],
    cardKey: [null, null], cardPulse: [0, 0],
    flash: 0, hintT: 0, fps: 60, acc: 0,
    // a 1-2 frame white accent on the ARENA for an ultimate's blow / a shield
    // break (0..1, decays in ~0.09 s) — separate from the big cast flash
    hitFlash: 0,
    // impact feel: a short physics freeze-frame and a directional camera kick
    // (`f` / `ft` / `fp` are the FINE buzz under the kick — see fineShake)
    freeze: 0, sk: { amp: 0, dx: 1, dy: 0, t: 0, f: 0, ft: 0, fp: 0 },
    boomArm: false,
    // 🥊 피격 리액션 — the page's own record of the last blow each body took:
    // when, along which axis, how hard. Render-only (see recoilHit /
    // squashBegin / recoilFlash), so no engine value and no match clock moves.
    // (named `hitrec`, NOT `rec` — `rec` above is the 🎬 record-mode flag: same
    // name made the flag an array, so the fight restarted by itself after
    // 2.6 s and toggleRec() broke)
    hitrec: [{ t: -9, nx: 1, ny: 0, mag: 0 }, { t: -9, nx: 1, ny: 0, mag: 0 }],
    chipT: -9,
    // ULTIMATE: the cast banner over the arena, the beams in flight, and a
    // short ring pulse the moment a cast starts
    ultBanner: null, beams: [], ultRing: 0,
    // 🦔 the answer a thorn sends home: the bundle of spikes that tears out of
    // whoever threw the blow, and the hit flash under it (see reflectStrike /
    // drawReflectFx). The counter-beam that used to fly back is gone entirely.
    refHits: [],
    // 🐾 CLAW — the steel rake lines of a cut (one short record per swipe, see
    // clawSwipeFx / drawClawSlashes), the pop each new stack gives the POISON pill,
    // the violet wash a TOXIC BURST leaves on the floor for ~0.20 s, and the
    // expanding venom bloom of its explosion
    claws: [], venomPulse: [0, 0], venomTint: 0, bursts: [],
    // 🐾 and the puff cloud a TOXIC BURST's hit throws out (see venomSmoke /
    // drawVenomSmoke): pure paint, Math.random only, never read by the engine
    venomSmoke: [],
    // 🐾 the PAIR of WOLVERINE KNUCKLE CLAWS every claw body wears all the
    // time: the aim both fists hold, how long ago the last cut was thrown,
    // which fist threw it (`swing & 1` — the pair takes turns) and how visible
    // they are (see clawArmTick / clawHandPose / drawClawArms). Render-only —
    // no engine value and no match clock is touched by any of it.
    clawArm: [{ ang: null, aim: 0, t: 9, th: [9, 9], show: 0, swing: 0, hand: 0,
                pend: 0, pendT: 0 },
              { ang: null, aim: 0, t: 9, th: [9, 9], show: 0, swing: 0, hand: 0,
                pend: 0, pendT: 0 }],
    // a 100 % SPIKE BARRIER answer also tints the WHOLE arena magenta/white
    // for 0.16 s (seconds left, see drawBarTint) — the screen itself reacts
    // to that one hit, which is the loudest beat in the fight
    barTint: 0,
    // ultimate presentation: jagged lightning branches (hammer), the dash
    // streak a caster leaves behind, and the last charge each side showed
    bolts: [], posTrail: [[], []], lock: null,
    // one ultimate voice per cast: which character's file is armed for this
    // side and whether it has already rung (see ultCast / ultStrike)
    ultSfx: [{ id: null, fired: false }, { id: null, fired: false }],
    lastSfx: 0, slope: 0,
    // 🎲 GAMBLER — the last time a chip's own clip rang (throw / bounce), one
    // throttle each so a floor of fifteen chips stays a light clatter
    lastChipSfx: -9, chipBounceSfx: -9,
    // 🐂 MATADOR — the muleta's swing records (one per `matoswing`: the fan the
    // engine cut, its wind-up clock and whether the whip crack has rung), the
    // OLÉ! pops of a grazed EL TORO! (one per `ole`) and the held bull-charge
    // clip per side (a sfxHold handle, closed the frame the engine's toroOn
    // ends — the vampire's held-clip rule). Render-only: the cloth itself is
    // painted from the engine's own Verlet nodes (b.cape).
    matSwings: [], matOles: [], toroSnd: [null, null], rkSlamSnd: [null, null], rkSlamSndT: [-9, -9],
    // ⏳ CHRONOS — the TIME FREEZE tick loop per side: one sfxHold handle
    // (ult_chronos_tick) + the cast's page time, closed at 2.00 s (1.80 s
    // full + 0.20 s fade-out, see tfSndStep) or at once on death / end / reset
    tfTickSnd: [null, null], tfTickSndT: [-9, -9],
    // 🪐 SATURN — the RING SHRED tick records (drawSaturnTicks reads every cut
    // mark from here, `satring` events push them) and the two held clips per
    // side: the ring hum loop (sfxHold, looped while b.satRingOn) and the
    // GRAVITY PULL vortex swirl (sfxHold, closed when the cast ends)
    // 🪐 v13 (2026-12-26) — `satNovas`: one record per `satnova` (the SINGULARITY
    // supernova's shock rings, core flash and rim shards, see satNovaFx /
    // drawSatNovas). Page-side only.
    satTicks: [], satNovas: [], satRingSnd: [null, null], satPullSnd: [null, null],
    // 🕷️ v21.1 — the spider's venom pool gurgle bed (boss_pool, 8.7 s): one
    // HELD handle per `pool` event (sfxHold), so BACK / K.O. / a new match
    // can fade it out at once (stopHeldSfx, startMatch) instead of letting
    // the clip ring on for its whole 8.7 s after the fight is left
    poolSnds: [],
    // ♜ ROOK — the dash WALL-IMPACT records (`rkWalls`: the contact shock
    // rings, flash bar and quake clock `rkQ`) and the CROSS SLAM records (all
    // page-side): the active four-arm ground waves (`rkSlams`), the dust
    // clouds (`rkDust`) and the stone chips (`rkDebris`) of the landing
    rkWalls: [], rkQ: { t0: -9, amp: 0, ph: 0 },
    // ♜ rkHits — the dash BLOW's own impact records (rookHitFeel → drawRkHits:
    // shock ring, core flash, speed streaks and the chip/dust burst), page-side
    rkHits: [],
    rkSlams: [], rkDust: [], rkDebris: [], rkSlamSeq: 0,
    // 🔊 every clip the page actually started, with its world position and
    // time (see logSfx) — the sound side of a recording session
    sounds: [],
    // 🔱 the straight crimson line a CRIMSON THRUST cuts, per side: origin,
    // angle and how long ago it left (see ultdash / drawDashLine)
    dashLine: [null, null],
    // ⚔️ slash marks left where an ultimate's blow landed (see cutMark)
    cuts: [],
    // ⚔️ EXCALIBUR's own hit storm: the golden light pillar, the great gold
    // cross slash and its four shockwaves, all read back out of one short
    // record per blow (see excaliburBurst / drawExcal)
    excal: [],
    // 🧛 the blood a scythe takes: one short record per drain (where it came
    // from, which side drinks, how long ago), drawn as orbs that fly from the
    // body that was cut into the vampire's own body (see drainFx / drawDrainFx)
    drains: [],
    // 🧛 v2 (2026-12-14) — the scythe's own swing arc (one record per swing,
    // see vampSwingFx / drawVampFx) and the PIERCING BLOOD rays a cast leaves
    // leaves behind the ball (one short tail of positions per side)
    vswings: [], bbeams: [], beamPulse: null,
    // ⚔️ and the berserker's own heavy swing (one record per sweep, see
    // gsSwingFx / drawGSFx)
    bswings: [],
    // 💣 the ISAAC BLAST (2026-12-16) — the user's word: "바인딩 오브 아이작
    // 폭탄 터지는 것처럼". One record per pack that goes off: the point, the
    // pack's own size, the clock, and the cluster of blobs it throws (built
    // once, then only drawn). See isaacBoom / drawBooms. Render-only.
    booms: [],
    // 💣 the soot a blast leaves on the mat: one record per blast point, drawn
    // UNDER the bodies straight onto the floor and fading out over ~4.5 s
    // (drawScorch) — the mark the cartoon cloud leaves behind
    scorch: [],
    // 💣 the ash and debris chunks a blast throws (small squares that fly out,
    // fall and go out), drawn over the bodies with the rest of the fx
    ash: [],
    // 💣 and the last frame a stick's own "쩍" rang, so a pile of packs landing
    // inside one second never stacks ten clips on the speaker (see bombWallFx)
    stickT: -9,
    // the faint gold-and-white wash the whole arena takes for ~0.20 s when that
    // blow lands (seconds left, see drawGoldTint)
    goldTint: 0,
    // 🥊 BOXER — the facing each boxer holds (aim smoothed toward the nearest
    // enemy body), the punch the engine last threw per side (t = page time it
    // started, st = 1..4, a = its line, dur, hand = -1 lead / +1 rear), the
    // finisher-straight impacts still fading and the weave ghost trail (one
    // per side).
    // Render-only: no engine value and no match clock is ever written here.
    boxArm: [{ ang: null, init: false }, { ang: null, init: false }],
    boxPunch: [{ t: -9, st: 0, a: 0, dur: 0.2, hand: 0, ev: 1 },
               { t: -9, st: 0, a: 0, dur: 0.2, hand: 0, ev: 1 }],
    boxFinisherHits: [],
    boxWeave: [null, null],
    // ⛓️ HOOK — the cracks the wall slam left (v2; nothing makes new ones since
    // v3), the arcs the swinging chain leaves behind (one per `hookswing`, the
    // vampire's crescent rule), the wide slash of the closing cut, and the
    // AFTERIMAGE TRAIL of the reel (one ring of ghost positions per side)
    hookCracks: [],
    hookSwings: [],
    hookSlashes: [],
    hookTrail: [null, null],
    // ⚓ ANCHOR SLAM (sample build) — the line slam's own records: the crack
    // and white-hot flash along the WHOLE line (`hookAnchors`), the dust clouds
    // rising along it (`hookDust`) and the rock chips thrown up (`hookDebris`).
    // Render-only; nothing here is ever read back by the engine.
    hookAnchors: [], hookDust: [], hookDebris: [],
    // 🌑 HOLLOW MOON v2 fx: mortar landing dust puffs + tide/nova bursts
    // 🌑 v7: queued tide/nova "쾅" (hmBoomAt -> hmSndStep, HM_BOOM_DELAY)
    hmDust: [], hmBursts: [], hmSndQ: []
  };

  function charOf(id) {
    if (id === 'spider') return E.SPIDER_CH;
    if (id === 'pyramid') return E.PYRAMID_CH;
    if (id === 'hollowmoon') return E.HOLLOWMOON_CH;
    return E.BYID[id] || CHARS[0];
  }
  function isLeft(side) { return side === 0; }

  /* ----------------------------------------------------------------- audio */
  // One short mp3 per weapon / ability beside the page — 24 clips, all built
  // the same way: decoded once and played from memory where an AudioContext
  // exists, through a small <audio> pool where it does not (Pickle's iPhone
  // screen has no AudioContext, so a synthesised tone is silent there and an
  // <audio> element is the only voice it has). See THE TWO ENGINES below for
  // which one runs where and why the iPhone path was the laggy one.
  // Every impact is a lightsaber-palette synth: saber hum + plasma crackle,
  // with each character's own pitch, weight and tail.
  var SRC = {
    hit_sword: 'hit_sword.mp3', hit_dagger: 'hit_dagger.mp3',
    hit_hammer: 'hit_hammer.mp3', hit_spear: 'hit_spear.mp3',
    hit_speedy: 'hit_speedy.mp3', hit_clone: 'hit_clone.mp3',
    hit_thorn: 'hit_thorn.mp3', hit_shooter: 'hit_shooter.mp3',
    hit_claw: 'hit_claw.mp3', hit_vampire: 'hit_vampire.mp3',
    // ⚔️ the berserker's own steel (2026-12-15 brief): the user's chosen
    // CC0 take, peak-matched to -1.2 dBTP like every other hit beside it
    hit_berserker: 'hit_berserker.mp3',
    shot: 'shot.mp3', crit: 'crit.mp3', tick: 'tick.mp3', go: 'go.mp3', win: 'win.mp3',
    // 🔨 one air-cut per complete turn of the hammer's head
    whoosh_hammer: 'whoosh_hammer.mp3',
    // ⚔️ greatsword air-cut on every berserker swing (including whiffs)
    whoosh_berserker: 'whoosh_berserker.mp3',
    // 🔊 2026-12-11: the arena wall's own voice — a rubber "통통" for every
    // bounce of a ball off the floor's edge (played at half volume, on a
    // 45 ms cooldown; see bounceSfx)
    wall_bounce: 'wall_bounce.mp3',
    // 🔊 one ultimate per character, plus the wind-up every charged cast shares
    ult_charge: 'ult_charge.mp3',
    ult_sword: 'ult_sword.mp3', ult_dagger: 'ult_dagger.mp3',
    ult_hammer: 'ult_hammer.mp3', ult_spear: 'ult_spear.mp3',
    ult_speedy: 'ult_speedy.mp3', ult_clone: 'ult_clone.mp3',
    ult_thorn: 'ult_thorn.mp3', ult_shooter: 'ult_shooter.mp3',
    ult_claw: 'ult_claw.mp3',
    ult_vampire: 'ult_vampire.mp3',
    // 🧛 the vampire's OWN wind-up (the shared `ult_charge` sting is not used for
    // it since 2026-12-14): the take the user picked, held under the 0.35 s
    // charge and cut on the frame the blood leaves — see vampChargeOn/vampFireOn
    ult_vampire_charge: 'ult_vampire_charge.mp3',
    // ⚔️ SELF IMPALE — the blade going into its own body (the user's chosen
    // CC0 stab, peak-matched to -1.2 dBTP); the raise keeps the shared sting
    ult_berserker: 'ult_berserker.mp3',
    // 💣 BOMBER — three raw CC0 takes (2026-12-15, all #2 of the audition set):
    // the pack's "쩍" (suction cup), the remote's "딸깍" (old switch — the
    // quietest clip in the page, so VOL lifts it) and the blast (a Tannerite
    // charge in a dead tree: the thick "쾅—드르륵")
    stick_bomber: 'stick_bomber.mp3',
    click_bomber: 'click_bomber.mp3',
    boom_bomber: 'boom_bomber.mp3',
    // 🥊 BOXER — three raw CC0 takes (2026-12-16): the jab (1-3 hits, a balanced
    // leather-mitt thud), the uppercut finisher (the thickest punch of the set)
    // and the weave dash's short low whoosh
    hit_boxer_jab: 'hit_boxer_jab.mp3',
    hit_boxer_upper: 'hit_boxer_upper.mp3',
    ult_boxer: 'ult_boxer.mp3',
    // ⛓️ v4 (2026-12-18, 스티어링) — the ult's voice is the CHAIN TAKE the user
    // picked (chain_cand_1) and it rings ONCE, on the impact frame. The folder
    // takes no WAV (the same rule whoosh_hook hit), so the take was encoded to
    // mono 44.1k libmp3lame 192k first — the mp3 decodes sample-aligned with
    // the take, nothing else touched. The old throw/slam pair is no longer used
    // by the ult: the throw take became the ORDINARY SWING below, and the
    // wall-slam take is left to the v3 reel/slash paths only.
    hit_hook: 'hit_hook.mp3',
    ult_hook_throw: 'ult_hook_throw.mp3',
    ult_hook_slam: 'ult_hook_slam.mp3',
    ult_hook_chain: 'ult_hook_chain.mp3',
    // ⛓️ the ordinary swing's air-cut: since v4 it is the CHAIN TAKE from live
    // (ult_hook_throw, the 잘그락 of the chain leaving the hand), still played
    // on the arc's own clock in update — one clip per lap
    whoosh_hook: 'ult_hook_throw.mp3',
    crack: 'crack.mp3', boom: 'boom.mp3',
    // 🎲 GAMBLER — the six confirmed raw CC0 takes (2026-12-18, GAMBLER_SPEC.md):
    // the poker chip (throw / bounce), the CHIP HIT (an armed chip landing on
    // a body — v3, 커리쉴 님 picked candidate 2, Freesound #218460 Wood block
    // hit by thomasjaunism, CC0), the dice shake (roll) and the three dice
    // outcomes (1 = bust, 2-5 = activation, 6 = jackpot)
    gambler_chip: 'gambler_chip.mp3',
    gambler_chip_hit: 'gambler_chip_hit.mp3',
    gambler_roll: 'gambler_roll.mp3',
    gambler_dice1: 'gambler_dice1.mp3',
    gambler_dice_mid: 'gambler_dice_mid.mp3',
    gambler_jackpot: 'gambler_jackpot.mp3',
    // 🐂 MATADOR — the two confirmed raw CC0 takes (2026-12-20, MATADOR_SPEC.md):
    // the muleta's whip crack (#529925 SciFiSounds Whip_Crack, mono 44.1 k) and
    // the bull's own charge (#429846 Camilo_Vargas13 Toro Corriendo, trimmed to
    // the 1.05 s run with a natural fade, mono 44.1 k)
    matador_cape: 'matador_cape.mp3',
    matador_bull: 'matador_bull.mp3',
    // ♜ ROOK — the confirmed CC0 takes: the wall smash (#522099 Concrete
    // SMASH 2, confirmed #1), the heavy body hit (v2 #3, #381591
    // ImpactHeavyWall04, leading 31.8 ms pre-rumble trimmed) and the CROSS
    // SLAM landing take (user pick #3, Freesound #685293 "explosion true main
    // 2.wav", CC0 raw, mono 44.1 k, 4.0 s, onset 0 ms / peak 271 ms — held and
    // stopped at 2.00 s (1.80 s full + 0.20 s fade), see rookSlamFx / rkSlamSndStep)
    rook_wall: 'rook_wall.mp3',
    rook_hit: 'rook_hit.mp3',
    rook_crossslam: 'rook_crossslam.mp3',
    // 🪐 SATURN — the two confirmed raw CC0 takes (2026-12-25): RING SHRED's
    // force-field hum loop (Freesound #883854, 10.000 s, md5 e607fd10…) and
    // GRAVITY PULL's vortex swirl (#880777, 3.278 s, md5 744d5221…) — the
    // Freesound HQ preview mp3 files copied byte for byte (no re-encode)
    saturn_ring: 'saturn_ring.mp3',
    saturn_pull: 'saturn_pull.mp3',
    // 🕷️ SPIDER BOSS — the confirmed raw Public-domain takes (2026-12-27,
    // 셋톡 #70): intro bark/growl, fang-bite crunch, sticky web bind,
    // brood egg-crackle, venom-pool gurgle. Files are the audition takes
    // byte for byte (boss_intro_2 / boss_bite_1 / boss_web_bind_2 /
    // boss_brood_1 / boss_pool_2), renamed to the pattern key. v8
    // (셋톡 #74) completes the set: the web spit (boss_web_shot_4,
    // Spit on Concrete) and the vanish poof (boss_tele_up_3, Fire Poof).
    boss_intro: 'boss_intro.mp3',
    boss_bite: 'boss_bite.mp3',
    boss_web_shot: 'boss_web_shot.mp3',
    boss_web_bind: 'boss_web_bind.mp3',
    boss_brood: 'boss_brood.mp3',
    boss_pool: 'boss_pool.mp3',
    boss_tele_up: 'boss_tele_up.mp3',
    // 🔺 PYRAMID BOSS — 연후 님 확정 (2026-12-27): raw CC0/PD takes byte
    // for byte from pyramid-sfx-candidates/ (pyr_intro_2 gong scrape,
    // pyr_sweep_2 eerie alien tone, pyr_gaze_1 metal zap,
    // pyr_death_2 rock slide; phase 2 silent like the spider).
    // v8 (셋톡 #105, 연후 님 최종 확정): SF candidates3 takes —
    // pyr_barrage_7 Electric Space Zap, pyr_pillar_4 Quick Retro
    // Explosion, pyr_ring_5 Epic Retro Explosion (raw CC0, byte for
    // byte). pyr_seal (desk bell) is no longer played; file/entry kept.
    pyr_intro: 'pyr_intro.mp3',
    pyr_sweep: 'pyr_sweep.mp3',
    pyr_gaze: 'pyr_gaze.mp3',
    pyr_barrage: 'pyr_barrage.mp3',
    pyr_pillar: 'pyr_pillar.mp3',
    pyr_ring: 'pyr_ring.mp3',
    pyr_seal: 'pyr_seal.mp3',
    pyr_death: 'pyr_death.mp3',
    // ⏳ CHRONOS — the four confirmed raw CC0 takes (김연후 님 측 확정, 2026-12-28):
    // Freesound HQ preview MP3s copied byte for byte (no re-encode / trim /
    // gain; md5 kept). The minute hand = the single wall-clock tick (min_1,
    // 0.180 s); the hour hand = the sword slash (hour_1, 1.348 s); TIME
    // FREEZE's cast = the falling tremolo power-down (ult_slow_2, 1.762 s)
    // and its 2.00 s bed = the wall-clock loop (ult_tick_1, 3.963 s = 4 ticks,
    // held 2.00 s — 1.80 s full + 0.20 s fade, see tfSndStep)
    chronosmn: 'min_1_wall_clock_tick.mp3',
    chronoshr: 'hour_1_sword_slash.mp3',
    ult_chronos: 'ult_slow_2_power_down_tremolo.mp3',
    ult_chronos_tick: 'ult_tick_1_wall_clock_loop.mp3',
    // 🌑 HOLLOW MOON BOSS — 연후 님 확정 (2026-12-28, 셋톡 #145/#146):
    // raw CC0/PD takes byte for byte from hollowmoon-sfx-candidates/
    // (intro_1 gong, tide_1 rocket whoosh, mortar_3 bass drum,
    // phase_2 gong scrape = pyr_intro take, gear_2 metal bang,
    // pull_1 scanner whirl, nova_1 firework boom,
    // inversion_2 eerie tone = pyr_sweep take, death_1 rocks tumbling).
    // debris is the existing hit_hammer take reused (셋톡 #146), no file.
    hollow_intro: 'hollow_intro.mp3',
    hollow_tide: 'hollow_tide.mp3',
    hollow_mortar: 'hollow_mortar.mp3',
    hollow_phase: 'hollow_phase.mp3',
    hollow_gear: 'hollow_gear.mp3',
    hollow_pull: 'hollow_pull.mp3',
    hollow_nova: 'hollow_nova.mp3',
    hollow_inversion: 'hollow_inversion.mp3',
    hollow_death: 'hollow_death.mp3'
  };
  // 60 slots (55 + the claw's hit 3 / ultimate 2). The fast weapons get the deepest pools: a dagger flurry or a
  // clone swarm can land three blows inside one clip, and a pool that is full
  // drops the extra blow instead of cutting a tail off (WebKit stalls on
  // pause -> seek -> play). Both sides cast at once often enough that every
  // ultimate carries two slots of its own.
  var POOL_N = { hit_sword: 3, hit_dagger: 4, hit_hammer: 3, hit_spear: 3,
                 hit_speedy: 3, hit_clone: 3, hit_thorn: 3, hit_shooter: 3,
                 hit_claw: 3, hit_vampire: 3, hit_berserker: 3,
                 shot: 2, crit: 1, tick: 1, go: 1, win: 1, whoosh_hammer: 2, whoosh_berserker: 3,
                 wall_bounce: 4,
                 ult_charge: 2, ult_sword: 2, ult_dagger: 2, ult_hammer: 2,
                 ult_spear: 2, ult_speedy: 2, ult_clone: 2, ult_thorn: 2,
                 ult_shooter: 2, ult_claw: 2, ult_vampire: 2, ult_vampire_charge: 2,
                 ult_berserker: 2,
                 // 💣 a run of throws can land two packs inside one clip (and a
                 // detonate can fire the blast under the packs' own sticks)
                 stick_bomber: 4, click_bomber: 2, boom_bomber: 2,
                 // 🥊 the 3-hit jab flurry fires fast (4 slots), the finisher and
                 // the 2 s weave each keep their own two
                 hit_boxer_jab: 4, hit_boxer_upper: 2, ult_boxer: 3,
                 // ⛓️ a whirl can land two blows inside one clip, the throw is
                 // one per cast (two casts can overlap in a mirror), and the
                 // slam is one per cast
                 hit_hook: 3, ult_hook_throw: 2, ult_hook_slam: 2,
                 // ⛓️ the swing's chain take can lap itself in a tight flurry,
                 // and the ult's chain take is one per cast
                 ult_hook_chain: 2,
                 whoosh_hook: 3,
                 // 🎲 the chip's clip is the throw AND the bounce pool (both
                 // throttled), the dice shake is once a cast, the faces ring
                 // once on the activation frame. v3: the chip HIT is its own
                 // take and a jackpot wave can land several armed chips inside
                 // one beat, so it keeps a hit-sized pool of four
                 gambler_chip: 5, gambler_chip_hit: 4, gambler_roll: 2,
                 gambler_dice1: 2, gambler_dice_mid: 2, gambler_jackpot: 2,
                 // 🐂 the muleta's crack is one a swing (two matadors can lap),
                 // the bull charge is one a cast (two slots for a mirror)
                 matador_cape: 3, matador_bull: 2,
                 // ♜ the wall smash can ring from a dash wall (3 slots), the
                 // hit is a blow of its own (3), the CROSS SLAM take is one a
                 // cast held per side (2 a mirror)
                 rook_wall: 3, rook_hit: 3, rook_crossslam: 2,
                 // 🪐 the ring hum is a held LOOP per side (two in a mirror),
                 // the vortex swirl is one held voice per cast (two a mirror)
                 saturn_ring: 2, saturn_pull: 2,
                 // ⏳ CHRONOS — the minute tick can land three a second (3
                 // slots), the hour slash is one per hour pass (2), the TIME
                 // FREEZE cast and its 2.00 s held tick are one per side in a
                 // mirror (2 each)
                 chronosmn: 3, chronoshr: 2, ult_chronos: 2, ult_chronos_tick: 2,
                 // 🕷️ boss patterns are one cast at a time; the bite is
                 // a contact blow and can land on several bodies at once
                 boss_intro: 1, boss_bite: 3, boss_web_shot: 2,
                 boss_web_bind: 2, boss_brood: 1, boss_pool: 2,
                 boss_tele_up: 1,
                 // 🔺 pyramid patterns are one cast at a time too
                 pyr_intro: 1, pyr_sweep: 1, pyr_gaze: 2,
                 pyr_barrage: 2, pyr_pillar: 2, pyr_ring: 1,
                 pyr_seal: 1, pyr_death: 1,
                 // 🌑 hollow moon patterns are one cast at a time;
                 // mortar landings can overlap (3)
                 hollow_intro: 1, hollow_tide: 1, hollow_mortar: 3,
                 hollow_phase: 1, hollow_gear: 1, hollow_pull: 1,
                 hollow_nova: 1, hollow_inversion: 1, hollow_death: 1 };
  // Each sound's own loudness. A wall bounce sits BELOW every hit: a hit is the
  // event, a bounce is just the room answering it, so a fighter pinned to a
  // wall at full speed can never bury a weapon blow (0.50 → 0.34 with the new
  // 2026-12-12 hit set, whose bodies are heavier on a phone speaker).
  var VOL = { wall_bounce: 0.34, whoosh_berserker: 0.65, crack: 1.0, boom: 1.0, shot: 0.65,
              // ⚖️ 2026-12-28 v22.5 — BASIC-ATTACK VOL FLATTENING (18 fighters; files
              // untouched, VOL only). 김연후 님: 「복서랑 버서커가 평타 데시벨이 좀
              // 낮나」 · 「창이랑 가시는 왤케 크지?」 · 「음역대가 높아서 더 크게
              // 들리나 해머는 그렇게 안큰느낌인데」. Each basic-attack clip was
              // measured with BS.1770 K-weighting (48 kHz): effective loudness
              // S = mean of (K-weighted RMS whole clip, K-weighted RMS first
              // 0.12 s) + 20log10(VOL). Every one-shot hit lands at S = -16.0 dB
              // and every swing air-cut (whoosh_*) at S = -19.0 dB (an air-cut
              // stays 3 dB under a blow). Peak ceiling: one play never passes
              // -0.5 dBFS (raw peak + 20log10(VOL)). The boxer jab/uppercut and
              // berserker (raw peak -1.2 dBFS) sit on that ceiling, so the loud
              // cluster (thorn, spear, shooter, claw, matador, gambler chip)
              // came down to meet them; hammer/vampire/speedy/clone/rook rose.
              // Full before/after table: work/v22.5-sfx-flatten/REPORT.md.
              // one-shot basic-hit voices (v22.5 flatten, target S = -16.0)
              hit_sword: 0.92, hit_dagger: 1.00, hit_hammer: 1.15, hit_spear: 0.86,
              hit_speedy: 1.18, hit_clone: 1.14, hit_thorn: 0.75, hit_shooter: 0.80,
              hit_claw: 0.85, hit_vampire: 1.24, hit_berserker: 1.05,
              hit_boxer_jab: 1.08, hit_boxer_upper: 1.08,
              // swing air-cuts (v22.5 flatten, target S = -19.0)
              whoosh_hammer: 1.32,
              // ⛓️ the three HOOK takes are peak-matched by gain only (the brief:
              // no processing, just level): their own peaks are -4.1 / -2.0 /
              // -1.9 dBFS, so 1.35 / 1.1 / 1.1 puts them at a hit's level without
              // pushing a transient over full scale
              // 2026-12-28 v22.5: hit_hook 1.35 → 1.43 (S -16.5 → -16.0)
              hit_hook: 1.43, ult_hook_throw: 1.10, ult_hook_slam: 1.10,
              // ⛓️ v4 — the swing is the chain take at a SWING's level: the take's
              // own peak is -1.4 dBFS / -19.6 dB RMS (a dense, heavy rattle cut
              // for a throw), so 0.65 puts it right where the old air-cut sat
              // (-5.1 dBFS peak) instead of making every ordinary swing sound
              // like a hit. The ult's chain take (chain_cand_1, peak -5.5 dBFS /
              // -26.1 dB RMS) is lifted by the same rule every hit follows: gain
              // only, so its peak lands at -1.2 dBFS — 1.65x.
              // 2026-12-28 v22.5: whoosh_hook 0.65 → 1.59 (chain swing was buried
              // at S -26.8; swing tier S -19.0, peak -0.8 dBFS)
              ult_hook_chain: 1.65, whoosh_hook: 1.59,
              // 💣 the stick sits under a weapon blow (it is an attachment, not a
              // strike); the blast is the loudest thing the bomber has and needs
              // nothing on top of its -13 dB RMS; the CLICK is the quiet one —
              // -28.7 dB RMS, the quietest clip in the page — so it is lifted to
              // 2.0 (a Web Audio gain above unity) to be heard right before the
              // blast. The iPhone's <audio> path clamps volume at 1.0, so there
              // the click plays at its own level and is still the only thing
              // between the pack and the boom.
              // 2026-12-28 v22.5: stick_bomber 0.78 → 1.05 (S -19.3 → -16.7, at
              // the -0.5 dBFS peak ceiling: raw peak -1.0 dBFS)
              stick_bomber: 1.05, click_bomber: 2.0, boom_bomber: 1.0,
              // 🥊 the three boxer takes are peak-normalised like every other
              // hit (≈ -19 dB RMS), so they play at their own level (1.0);
              // the 2 s weave whoosh is kept just under the punches
              ult_boxer: 0.92,
              // 🎲 the six gambler takes are peak-matched by gain only (no
              // processing): the chip's raw take peaks just past 0 dBFS so 0.75
              // puts it at a hit's level (~ -2 dBFS), the shake is hot too
              // (0.70), the 8-bit buzz is quiet on its peak but dense (1.0),
              // and the mid rise / jackpot are lifted to a cast's own level.
              // 2026-12-18 v2 steering (커리쉴 님): the chip's tick-tick was too
              // loud over a whole fight — VOL 0.75 → 0.35 (about half; the
              // steering's 0.35–0.40 band). No file re-encode: throw and bounce
              // still play gambler_chip at 0.35.
              // 2026-12-18 v3 steering (커리쉴 님): an armed chip landing on a
              // body is now its OWN take (chip-hit candidate 2 = Freesound
              // #218460 "Wood block hit", CC0; raw mono-decode peak +0.3 dBFS),
              // peak-matched by gain only to the same hit level: 0.75 → about
              // -2.2 dBFS, the rule the chip take itself followed before v2.
              // 2026-12-20 steering (김연후 님): "겜블러 주사위 굴러가는 소리
              // 볼륨좀 키워줘" — the shake's raw take is peak-hot (+3.8 dBFS on a
              // 2-sample transient) but thin in RMS (-25.4 dB), so at 0.70 its
              // effective RMS was -28.5 dB, under dice_mid and jackpot. VOL 0.70
              // → 1.50 puts effective RMS at -21.9 dB (matches jackpot -22.0 dB).
              // iPhone element path clamps volume at 1.0 (there: 0.70 → 1.0, +3.1 dB).
              // 2026-12-28 v22.5: gambler_chip_hit 0.75 → 0.49 (the densest hit,
              // S -12.2 → -15.9); gambler_chip tick (throw/bounce) stays 0.35
              gambler_chip: 0.35, gambler_chip_hit: 0.49, gambler_roll: 1.50,
              gambler_dice1: 1.0, gambler_dice_mid: 1.15, gambler_jackpot: 1.5,
              // 🐂 the muleta's whip crack is peak-matched like a hit (its raw
              // take came in at -2.7 dBFS and the mono encode rides up to full
              // scale: 0.90 puts it at a hit's own level); the bull's charge is
              // a quiet field recording — 2026-12-21 the FILE itself was lifted
              // +15 dB through a lookahead limiter, then its two silent
              // stretches were cut out (0.08–0.33 s + 0.69–0.87 s, 5 ms fades
              // at every seam, 0.43 s loop, volume -1 dB: mean -19.1 dB, peak
              // -0.9 dBFS) so it repeats as one continuous gallop. The Web
              // Audio gain is unity 1.0: the looping take never clips on the
              // webaudio path, and the element path (clamped at 1.0) plays the
              // same level
              // 2026-12-28 v22.5: matador_cape 0.90 → 0.74 (S -14.4 → -16.1, peak
              // also off the edge: -0.6 → -2.3 dBFS)
              matador_cape: 0.74, matador_bull: 1.0,
              // ♜ the three rook takes, peak-matched by gain only (no
              // processing): the wall smash's raw preview peaks at +2.5 dBFS
              // (0.75 puts it at full scale), the hit sits at -4.2 dBFS (1.15
              // brings it to a hit's own level), the gate slam is already at
              // -3.9 dBFS / -13.6 dB RMS (unity)
              // ♜ rook_crossslam is raw and hot (max 0.0 dBFS / mean -3.0 dB):
              // 0.75 is a playback gain only (the file is untouched), putting
              // its peak at -2.5 dBFS beside rook_wall
              // 2026-12-28 v22.5: rook_hit 1.15 → 1.60 (the low-freq body hit was
              // the quietest at S -21.4 → -18.5, peak -0.7 dBFS) and rook_wall
              // 0.75 → 0.70 (its +2.5 dBFS raw peak sat at 0.0 dBFS at 0.75 — now
              // -0.6 dBFS; S -16.8 → -17.4)
              rook_wall: 0.70, rook_hit: 1.60, rook_crossslam: 0.75,
              // 🪐 the two saturn takes are quiet raw previews — gain only, the
              // files are untouched: the hum loop's mean is -25.3 dB / peak -8.4
              // dBFS, so 1.5 lands its peak at -4.9 dBFS (a soft bed under the
              // blows); the swirl is -31.2 dB mean / -6.1 dBFS peak, so 2.0
              // lifts it to a cast's own level (peak -0.1 dBFS, mean -25.2 dB)
              saturn_ring: 0.5, saturn_pull: 1.0,
              // 🕷️ boss takes, gain only (files untouched): the intro
              // (mean -17.9 / peak -3.5 dB) is already a sting at unity;
              // the bite crunch (peak -6.6) lifts to a hit's level; the
              // web-bind crackle and brood crackle are dense but quiet
              // (mean -34.9 / -36.1, peaks -3.0 / -2.2) so they lift by
              // peak; the pool gurgle (8.7 s, mean -22.7) sits under the
              // blows as a bed. Element path clamps the >1 gains to 1.0.
              // v8: the spit (mean -24.1 / peak -2.4 dB) lifts to a
              // cast's level. v9 (settok #77): the vanish poof at
              // unity (mean -21.8 dB, first 70 ms near-silent, peak
              // at 150 ms) was buried under combat — gain 1.7 lifts
              // its mean to about -17.2 dB, beside the intro sting;
              // the element path clamps >1 gains to 1.0 as with the
              // other boss gains, the recording mix mirrors 1.7.
              boss_intro: 1.10, boss_bite: 1.20, boss_web_shot: 1.35,
              boss_web_bind: 1.60, boss_brood: 1.55, boss_pool: 0.90,
              boss_tele_up: 1.35,
              // 🔊 2026-12-27 volume balance (셋톡 #103): ebur128 integrated
              // LUFS measured per file, VOL only (mp3 untouched). Pattern
              // stings land near -18 LUFS effective; crackle/zap takes are
              // sparse-peak (integrated -26..-29) so they lift further and
              // their sparse peaks pass 0 dBTP — audibility over peak, the
              // tele_up outlier (-13.7 eff) comes down to -15.7. Full table:
              // SFX_VOLUME_BALANCE_2026-12-27.md in the deliverables.
              // 🔺 pyramid takes, gain only (files untouched)
              pyr_intro: 1.6, pyr_sweep: 1.70, pyr_gaze: 1.85,
              // v8 (셋톡 #105): barrage -18.3 LUFS→1.05 (eff -17.9);
              // ring -18.3→1.10 (eff -17.5); pillar -20.0→1.75 per
              // 연후 님 "VOL 많이 키워" (eff -15.1, peak +3.7 dBTP —
              // sparse transient, audibility over peak like #103)
              pyr_barrage: 1.05, pyr_pillar: 1.75, pyr_ring: 1.10,
              pyr_seal: 1.1, pyr_death: 1.35,
              // ⏳ CHRONOS — the four confirmed CC0 takes (2026-12-28, files
              // byte-for-byte untouched; gain only). BS.1770 K-weighting at
              // 48 kHz, measured as the clip is played in stereo (a mono take
              // goes to both speakers at full gain, as Web Audio up-mixes it):
              // effective S = mean(K-weighted loudness of the whole clip,
              // K-weighted loudness of its first 0.12 s) + 20log10(VOL);
              // effL = K-weighted loudness (ungated, LUFS-like) + gain;
              // peak = raw sample peak + gain. In-game takes at their own VOL:
              // hit_sword S -11.1 / L -12.4 / pk -2.4 dBFS, hit_hammer S -7.0 /
              // L -9.6, hit_dagger S -14.0 / L -15.3, ult_spear S -9.5 /
              // L -11.2, ult_charge L -11.7, ult_boxer S -9.1 / L -9.7,
              // ult_berserker L -12.5, ult_vampire (2.4 s) L -13.0, saturn_ring
              // bed L -15.6, saturn_pull bed L -19.0.
              //   chronosmn  0.60 — minute-hand tick (0.180 s): S -12.6 /
              //              L -13.5 / rms -19.6 / peak -5.3 dBFS, true -4.7
              //              dBTP. A light chip, just under hit_sword and
              //              beside stick_bomber / hit_dagger.
              //   chronoshr  0.75 — hour-hand slash: S -10.0 / L -12.0 / rms
              //              -18.2 / peak -1.9 dBFS, true -0.4 dBTP. The take's
              //              raw sample peak is +0.6 dBFS (raw mean -15.7 dB),
              //              so 0.75 keeps the -0.5 dBFS peak ceiling (same
              //              gain as rook_crossslam's hot raw take) and lands
              //              the blow a step above hit_sword, in the ult-cast
              //              band (ult_spear / ult_charge).
              //   ult_chronos 2.80 — TIME FREEZE cast (ult_slow_2): raw mean
              //              -26.8 dB / raw peak -10.4 dBFS (the quietest of
              //              the 4), so +8.9 dB: S -9.8 / L -11.7 / rms -17.9 /
              //              peak -1.4 dBFS, true -1.0 dBTP, ebur128 -22.9 ->
              //              -14.0 LUFS. Beside ult_spear (-11.2) / ult_charge
              //              (-11.7); the iPhone element path clamps >1 gains
              //              to 1.0 (as with saturn_pull 2.0 / click_bomber 2.0).
              //   ult_chronos_tick 0.90 — TIME FREEZE tick loop, held 2.00 s
              //              (1.80 s full + 0.20 s fade, tfSndStep): raw peak
              //              -0.8 dBFS -> -1.8 dBFS, true -1.0 dBTP; over the
              //              played 2.00 s L -18.2 — a bed under the cast and
              //              the blows, beside saturn_ring (-15.6) / saturn_pull
              //              (-19.0).
              chronosmn: 0.60, chronoshr: 0.75, ult_chronos: 2.80, ult_chronos_tick: 0.90,
              // 🌑 hollow moon takes (셋톡 #145/#146, 2026-12-28):
              // BS.1770 ebur128 balance, VOL only (mp3 untouched).
              // tide/gear/pull/inversion/phase land -16.9..-18.1 LUFS
              // effective; intro/nova/death are sparse-peak (integrated
              // -28.7..-29.2, peak already -1.8 dBTP) so they stop at
              // +2.3..+2.8 dBTP effective like the #103 crackles;
              // mortar sits lower (-20.1) for overlapping landings.
              // Full table: HOLLOWMOON_SFX_MAPPING_2026-12-28.md.
              hollow_intro: 2.50, hollow_tide: 1.85, hollow_mortar: 2.05,
              hollow_phase: 2.30, hollow_gear: 1.75, hollow_pull: 1.90,
              hollow_nova: 2.70, hollow_inversion: 2.30,
              hollow_death: 2.50 };
  /* ======================================================= THE TWO ENGINES ══
     2026-12-12 — the user's brief: "소리 켜면 렉 걸려서 못 듣겠다". The page
     used to feed 51 <audio> elements, and on a phone every single play meant
     pause → currentTime → play → playbackRate on the media pipeline: with a
     wall-bounce storm on top of a fight, WebKit spent whole frames there.

     Two engines now, and a sound is still ONE clip the page really started:

       webaudio  AudioContext (window.AudioContext || window.webkitAudioContext)
                 created and resumed inside the FIRST tap. All 26 mp3s are
                 fetched once and decoded once into AudioBuffers, so playing a
                 hit is a BufferSource + Gain and nothing touches the media
                 pipeline. This is the engine that keeps 60 fps under a storm.
                 No <audio> element is ever built or loaded on this path, so the
                 page also stops carrying 51 media decoders.

       element   The <audio> pool, kept as the fallback: Pickle's iOS screen has
                 no AudioContext (the mini-app skill says so, and it is why the
                 MP3s exist at all), so on the user's iPhone this is the engine
                 that actually plays. It is cut down as far as the element API
                 allows: a slot's pitch is FIXED when the slot is made (a
                 playbackRate write per play is what used to cost a frame),
                 volume/muted are set once, and the pool is primed silently in
                 one pass on the first tap.

     Engine choice: iOS webview (iPhone/iPad) → element, ALWAYS, decided at
     boot; anywhere else AudioContext present → webaudio, otherwise → element.
     `?eng=element|webaudio|none` is a test/debug override (none = log only).
     If a file will not decode on the Web Audio path, THAT sound alone falls
     back to its element bank, so a bad file is never a silence bug.

     2026-12-12 (긴급) — the iPhone was SILENT on the build above, and this is
     why: the iOS webview DOES hand out `webkitAudioContext`, so "an
     AudioContext exists" was read as "the fast path is available" and the page
     went `webaudio`. That context is then born suspended and never runs inside
     Pickle's screen, so every voice was created on a clock that does not move:
     no error, no sound. The iPhone is therefore never asked for a context at
     all now (see isIOSWebkit / audioBoot) — it boots straight into the pool it
     has always played through, exactly the backup page that worked, with the
     one change being the slot's own fixed pitch instead of a playbackRate
     write per play.

     What a recording needs — the S.sounds log (logSfx) — is IDENTICAL on both
     engines: name, page time, world position and the pitch that really played.
     The rec-mode / MP4 path never needs an engine at all: before the first tap
     (and with ?eng=none) clips are logged and not played.
     ═══════════════════════════════════════════════════════════════════════ */
  var AUD = {
    eng: 'element',      // 'webaudio' | 'element' — decided once, at boot
    ios: false,          // this is the iPhone/iPad webview (never gets a context)
    forced: null,        // ?eng= override (tests / debugging)
    on: false,           // is the chosen engine live? (no engine = log only)
    ctx: null, master: null,
    // 🎛️ 2026-12-28 v22.6 — Web Audio master bus (built in unlockAudio right
    // before destination): master(GainNode) → hp → glue → limiter → destination
    hp: null, glue: null, limiter: null,
    _unlocked: false,    // 2026-12-25 v4 — a silent 1-sample buffer ran inside a tap gesture
    buf: {},             // name -> decoded AudioBuffer (webaudio)
    bad: {},             // name -> 1 when its file would not decode
    decoding: false, decoded: false,
    voices: [],          // webaudio: the sources sounding right now
    live: {},            // name -> how many of it are sounding right now
    total: 0,
    plays: {},           // name -> clips the page started (probes read this)
    nplays: 0,
    ready: 0, wanting: 0, err: 0
  };
  // Hard ceiling over every name together, so no single frame can stack the
  // speaker. The per-name cap (POOL_N) is what decides an ordinary overlap.
  var MAX_VOICES = 26;
  // 🔫 EVERY BLOW GETS ITS OWN PITCH (2026-12-12, the user's brief): a run of
  // the same hit or wall bounce is played 0.93–1.07× so a dagger flurry never
  // sounds like one clip looping. Only these names get a drift; the musical
  // stings (tick, go, win, the ultimates) keep the pitch they were cut at.
  var RAND_PITCH = { hit_sword: 1, hit_dagger: 1, hit_hammer: 1, hit_spear: 1,
                     hit_shooter: 1, hit_speedy: 1, hit_clone: 1, hit_thorn: 1,
                     hit_claw: 1, wall_bounce: 1,
                     // 💣 a stack lands pack after pack inside half a second, so the
                     // stick drifts like a hit does; the click and the blast are
                     // single events of the cast and keep the pitch they were cut at
                     stick_bomber: 1,
                     // 🥊 a fast 3-jab flurry drifts like any blow; the uppercut
                     // is the finisher and keeps its own weight steady
                     hit_boxer_jab: 1,
                     // ⛓️ v4 — a run of chain swings drifts too (the take is
                     // 0.44 s of chain rattle and would otherwise loop verbatim)
                     whoosh_hook: 1,
                     // 🎲 a chip is thrown twice a second and bounces many
                     // times: the clip drifts like any blow; the v3 chip HIT is
                     // a blow of its own (a jackpot wave lands a run of them)
                     gambler_chip: 1, gambler_chip_hit: 1,
                     // 🐂 a run of muleta snaps drifts like any swing; the bull's
                     // gallop is one ring a cast and keeps the pitch it was cut at
                     matador_cape: 1 };
  // ♜ (ROOK's wall smash and hit drift like any blow; the gate slam is the
  // cast's own sting and keeps the pitch it was cut at)
  RAND_PITCH.rook_wall = 1; RAND_PITCH.rook_hit = 1;
  // ⏳ (CHRONOS's minute tick and hour slash drift like any blow; the TIME
  // FREEZE cast and its held tick are one per cast and keep the pitch they
  // were cut at)
  RAND_PITCH.chronosmn = 1; RAND_PITCH.chronoshr = 1;
  // The fixed pitch of each slot on the FALLBACK engine. A pool of n slots gives
  // n pitches inside the same 0.93-1.07 drift the Web Audio path rolls per play,
  // so a dagger flurry still never sounds like one clip looping — for free,
  // since the element's rate is set once and never touched again.
  var SLOT_PITCH = { 1: [1], 2: [0.955, 1.045], 3: [0.94, 1.0, 1.06],
                     4: [0.935, 0.975, 1.025, 1.065] };
  var BANKS = {}, audioBuilt = false, audioOn = false;

  function AudioCtor() {
    return window.AudioContext || window.webkitAudioContext || null;
  }

  // The phone Pickle's screen runs on. It has an AudioContext and cannot run
  // one: the context this webview hands out starts suspended and stays that
  // way, so a voice played on it is a voice nobody hears. That makes "does
  // AudioContext exist?" the WRONG question here — on iOS the answer is yes and
  // the sound is still gone — so this is checked first, at boot.
  // iPadOS 13+ reports a desktop Mac; a Mac with a touch screen is an iPad.
  // The UA is the main signal, but the app's webview may carry its own string,
  // so the two properties only iOS WebKit has are checked as well: `platform`
  // and `navigator.standalone`. A desktop Safari matches neither (no touch
  // points, and it has no `standalone`), an Android tablet is not an Apple
  // vendor.
  function isIOSWebkit() {
    try {
      var ua = navigator.userAgent || '';
      if (/iPhone|iPad|iPod/i.test(ua)) return true;
      if (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1) return true;
      var plat = navigator.platform || '';
      if (/iPad|iPhone|iPod/.test(plat)) return true;
      if (typeof navigator.standalone !== 'undefined') return true;
      if (/Apple/i.test(navigator.vendor || '') && (navigator.maxTouchPoints || 0) > 1) return true;
    } catch (e) {}
    return false;
  }

  (function readEngOverride() {
    try {
      var m = /[?&]eng=(webaudio|element|none)/.exec(location.search || '');
      if (m) AUD.forced = m[1];
    } catch (e) {}
  })();

  // Where a page lands before the user touches anything: an AudioContext means
  // the low-latency path is available, so nothing is built yet (the decode work
  // waits for the tap — a render job never pays for it). No AudioContext means
  // this IS the iPhone, and its element pool is built right away, exactly when
  // the old page built it.
  function audioBoot() {
    // 2026-12-25 iOS Safari / standalone PWA: declare a playback audio session
    // so sound plays even with the side silent switch ON
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    AUD.ios = isIOSWebkit();
    AUD.eng = AUD.forced === 'none' ? 'none'
            : (AUD.forced || (AudioCtor() ? 'webaudio' : 'element'));
    // the iPhone with no AudioContext at all: build its pool now
    if (AUD.eng === 'element') { buildAllBanks(); AUD.on = true; }
  }

  /* ---- the fallback engine: <audio> slots, one fixed pitch each ------------- */
  function buildBank(name) {
    if (BANKS[name]) return BANKS[name];
    if (!SRC[name]) return null;
    var n = POOL_N[name] || 1, pool = [];
    var pit = RAND_PITCH[name] ? (SLOT_PITCH[n] || [1]) : [1];
    for (var i = 0; i < n; i++) {
      var a = new Audio();
      a.src = SRC[name];
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      // 💣 an element's volume is limited to 0..1 by the platform (setting 2
      // throws IndexSizeError and would kill the whole boot), so the >1 lift a
      // quiet clip gets on the Web Audio path is capped here at the element's
      // own maximum — the iPhone plays the clip at full volume, which is all an
      // <audio> element can give
      a.volume = VOL[name] === undefined ? 1 : Math.min(1, VOL[name]);   // set once, never per play
      a.__rate = pit[i % pit.length];                       // this slot's own pitch
      try { a.playbackRate = a.__rate; } catch (e) {}
      // WebKit may drop a rate set before the media has metadata; put the
      // slot's pitch back once when it arrives (once per slot, never per play)
      (function (el, r) {
        el.addEventListener('loadedmetadata', function () {
          try { if (el.playbackRate !== r) el.playbackRate = r; } catch (e) {}
        }, false);
      })(a, a.__rate);
      try { a.load(); } catch (e) {}
      pool.push(a);
    }
    var bank = { pool: pool, i: 0 };
    BANKS[name] = bank;
    // a bank built AFTER the pool was already unlocked (a file the decoder
    // refused) is primed on the spot: same silent play + pause, and it works
    // because the document itself is unlocked by then
    if (audioOn) primeSlots(pool);
    return bank;
  }

  function buildAllBanks() {
    if (audioBuilt) return;
    audioBuilt = true;
    for (var name in SRC) {
      if (!Object.prototype.hasOwnProperty.call(SRC, name)) continue;
      buildBank(name);
    }
  }

  // iOS only allows a sound after a tap, so the first tap unlocks the pool —
  // but NOT all 60 slots in that one handler. 60 play() + 60 pause() at once
  // is a stall on a phone and a storm on an audio session that is still
  // opening, and it is the one part of the old shape that could lock up the
  // first tap. So: six slots at a time, 50 ms apart, each played MUTED and
  // paused the moment it starts, and the very first batch runs INSIDE the tap
  // (that play is the one iOS counts as the user's). The rest is done inside
  // half a second, while the countdown is still running; a slot that is
  // already ringing is simply left for a later batch.
  var primeQ = [], primeTimer = null, PRIME_BATCH = 6;

  // the first batch runs synchronously, in the caller's tap handler
  function primeSlots(pool) {
    for (var i = 0; i < pool.length; i++) primeQ.push(pool[i]);
    if (primeTimer === null) primeStep();
  }

  function silentStop(a) {
    try { a.pause(); a.currentTime = 0; } catch (e) {}
    a.muted = false;
  }

  // one slot: play it with the speaker off, stop it again. Returns false when
  // the slot is mid-clip, so the caller can try it in a later batch.
  function primeOne(a) {
    try {
      if (!a.paused && !a.ended) return false;
      a.muted = true;
      var p = a.play();
      if (p && p.then) p.then(function () { silentStop(a); },
                              function () { a.muted = false; });
      else silentStop(a);
    } catch (e) { try { a.muted = false; } catch (e2) {} }
    return true;
  }

  function primeStep() {
    primeTimer = null;
    var n = 0, later = [];
    while (primeQ.length && n < PRIME_BATCH) {
      var a = primeQ.shift();
      n++;
      if (!primeOne(a)) later.push(a);
    }
    primeQ = later.concat(primeQ);
    if (primeQ.length) primeTimer = setTimeout(primeStep, 50);
  }

  function primeBanks() {
    buildAllBanks();
    if (audioOn) return;
    audioOn = true;
    var all = [];
    for (var name in BANKS) {
      var pool = BANKS[name].pool;
      for (var i = 0; i < pool.length; i++) all.push(pool[i]);
    }
    primeSlots(all);
  }

  /* ---- the low-latency engine: one decode per file, then pure buffers ------- */
  function decodeOne(name) {
    return fetch(SRC[name]).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.arrayBuffer();
    }).then(function (ab) {
      return new Promise(function (res, rej) {
        var settled = false;
        function ok(b) { if (!settled) { settled = true; res(b); } }
        function no(e) { if (!settled) { settled = true; rej(e || new Error('decode')); } }
        try {
          // Safari's decodeAudioData wants the callback form, Chrome returns a
          // promise — hand it both and settle once
          var p = AUD.ctx.decodeAudioData(ab, ok, no);
          if (p && p.then) p.then(ok, no);
        } catch (e) { no(e); }
      });
    });
  }

  function decodeAll() {
    if (AUD.decoding || AUD.decoded) return;
    AUD.decoding = true;
    var names = [];
    for (var k in SRC) {
      if (Object.prototype.hasOwnProperty.call(SRC, k)) names.push(k);
    }
    AUD.wanting = names.length;
    var at = 0;
    function worker() {
      if (at >= names.length) {
        if (AUD.ready + countKey(AUD.bad) >= names.length) AUD.decoded = true;
        return;
      }
      var name = names[at++];
      decodeOne(name).then(function (b) {
        if (!b) throw new Error('empty');
        AUD.buf[name] = b;
        AUD.ready++;
      }).catch(function () {
        AUD.bad[name] = 1;          // this one sound plays through its element bank
        buildBank(name);
      }).then(function () {
        if (AUD.ready + countKey(AUD.bad) >= names.length) AUD.decoded = true;
        // 2026-12-25 v3 — yield to the frame loop between decodes (3 concurrent
        // workers, 16 ms breather) so the 58-clip batch never freezes a frame
        setTimeout(worker, 16);
      });
    }
    // three files at a time: the decode of 24 clips must not become its own
    // frame drop on the tap that started it
    for (var c = 0; c < 3; c++) worker();
  }

  function countKey(o) { var n = 0; for (var k in o) if (o[k]) n++; return n; }

  // Every voice ends on its own clock; this sweeps the ones that are done so a
  // slot is free again the moment its clip is over (a synchronous test loop
  // that never lets a frame run still gets its slots back through release()).
  function voiceExpire() {
    if (!AUD.ctx || !AUD.voices.length) return;
    var t = AUD.ctx.currentTime, keep = [];
    for (var i = 0; i < AUD.voices.length; i++) {
      var v = AUD.voices[i];
      if (v.end > t) { keep.push(v); continue; }
      voiceFree(v.n);
    }
    AUD.voices = keep;
  }

  function voiceFree(n) {
    if (AUD.live[n]) AUD.live[n]--;
    if (!AUD.live[n]) delete AUD.live[n];
    if (AUD.total > 0) AUD.total--;
  }

  function voiceStart(name, rate) {
    var b = AUD.buf[name];
    if (!b || !AUD.ctx) return null;
    voiceExpire();
    var cap = POOL_N[name] || 1;
    if ((AUD.live[name] || 0) >= cap) return null;      // its pool is full: drop the extra blow
    if (AUD.total >= MAX_VOICES) return null;
    var r = rate || 1;
    var src = null, g = null;
    try {
      src = AUD.ctx.createBufferSource();
      src.buffer = b;
      src.playbackRate.value = r;
      g = AUD.ctx.createGain();
      g.gain.value = VOL[name] === undefined ? 1 : VOL[name];
      src.connect(g);
      g.connect(AUD.master);
      src.start(0);
    } catch (e) {
      AUD.err++;
      try { if (src) src.disconnect(); if (g) g.disconnect(); } catch (e2) {}
      return null;
    }
    AUD.voices.push({ n: name, s: src, g: g, end: AUD.ctx.currentTime + b.duration / r + 0.01 });
    AUD.live[name] = (AUD.live[name] || 0) + 1;
    AUD.total++;
    return r;
  }

  function releaseVoices() {
    for (var i = 0; i < AUD.voices.length; i++) {
      var v = AUD.voices[i];
      try { v.s.stop(0); } catch (e) {}
      try { v.s.disconnect(); v.g.disconnect(); } catch (e) {}
    }
    AUD.voices = []; AUD.live = {}; AUD.total = 0;
  }

  function elementPlay(name, rate) {
    var bank = BANKS[name];
    if (!bank) return null;
    var pool = bank.pool, n = pool.length, a = null, k, c;
    for (k = 0; k < n; k++) {
      c = pool[(bank.i + k) % n];
      if (c.paused || c.ended) { a = c; bank.i = (bank.i + k + 1) % n; break; }
    }
    if (!a) return null;                       // every slot busy: drop, never cut a tail
    try {
      // NO property write here — that is the whole point of this engine now.
      // The slot's pitch was set once when the slot was made (SLOT_PITCH), its
      // volume once with it; a play is a free-slot scan and play(), nothing else.
      if (a.ended) a.currentTime = 0;
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { return null; }
    return a.__rate === undefined ? 1 : a.__rate;
  }

  /* ==================================== 🎛️ WEB AUDIO MASTER BUS (v22.6) ══
     2026-12-28 — every Web Audio voice already lands on AUD.master (one GainNode,
     gain 1). From v22.6 that master no longer goes straight to destination: it
     feeds ONE master chain, so every clip of the page (one-shot hits, held
     voices, boss stings) is summed through the same three stages before the
     speaker:

       highpass  BiquadFilterNode   frequency 35 Hz, Q 0.707
                 (kills the sub-bass a phone speaker cannot reproduce — it only
                  eats headroom and makes the compressor pump)
       glue      DynamicsCompressorNode  threshold -16 dB, knee 10 dB, ratio 3.5,
                 attack 0.010 s, release 0.200 s (slow 10 ms attack lets the first
                 transient of a blow through, then glues the stack together)
       limiter   DynamicsCompressorNode  threshold -1.5 dB, knee 0 dB, ratio 20,
                 attack 0.001 s, release 0.060 s (safety ceiling for a 5-hit stack)

     Mute (AUD.master.gain = 0), the background-return restore (gain = 1) and the
     iOS silent unlock all keep acting on AUD.master / this same context, so they
     are unchanged. If the context is closed and rebuilt in unlockAudio(), this
     function runs again on the fresh context and the old nodes are dropped with
     it. If building the chain ever throws, the master falls back to a direct
     destination edge (sound is never lost to a node error). */
  function buildMasterBus(ctx) {
    var m = ctx.createGain();
    m.gain.value = 1;
    var hp = null, glue = null, lim = null;
    try {
      hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 35;
      hp.Q.value = 0.707;
      glue = ctx.createDynamicsCompressor();
      glue.threshold.value = -16;
      glue.knee.value = 10;
      glue.ratio.value = 3.5;
      glue.attack.value = 0.010;
      glue.release.value = 0.200;
      lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -1.5;
      lim.knee.value = 0;
      lim.ratio.value = 20;
      lim.attack.value = 0.001;
      lim.release.value = 0.060;
      m.connect(hp);
      hp.connect(glue);
      glue.connect(lim);
      lim.connect(ctx.destination);
    } catch (e) {
      AUD.err++;
      try { if (hp) hp.disconnect(); if (glue) glue.disconnect(); if (lim) lim.disconnect(); } catch (e2) {}
      try { m.disconnect(); } catch (e3) {}
      try { m.connect(ctx.destination); } catch (e4) { AUD.err++; }
      hp = glue = lim = null;
    }
    AUD.master = m; AUD.hp = hp; AUD.glue = glue; AUD.limiter = lim;
    return m;
  }

  // The first tap is the only place an engine may be created or resumed.
  function unlockAudio() {
    if (AUD.eng === 'none') { return; }              // ?eng=none: log only
    // 2026-12-25 iOS playback audio session (must be set inside the gesture)
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (AUD.eng === 'element') { primeBanks(); return; }
    // 2026-12-25 v5 — never stay muted after a background trip
    if (AUD.master && AUD.master.gain.value !== 1) AUD.master.gain.value = 1;
    // 2026-12-25 v5 — rare dead context: drop the closed one before building a
    // fresh AudioContext below and re-running decodeAll()
    if (AUD.ctx && AUD.ctx.state === 'closed') {
      AUD.ctx = null; AUD.master = null; AUD.hp = null; AUD.glue = null; AUD.limiter = null;
      AUD.buf = {}; AUD.decoded = false; AUD._unlocked = false;
      // decodeAll() bails out while decoding is still true, and the old counts /
      // voices belong to the dead context: clear them so the fresh context
      // really re-decodes the whole bank
      AUD.decoding = false; AUD.ready = 0; AUD.bad = {}; AUD.voices = []; AUD.live = {}; AUD.total = 0;
    }
    if (!AUD.ctx) {
      var AC = AudioCtor();
      if (!AC) {                                     // no AudioContext after all
        AUD.eng = 'element'; AUD.on = true; primeBanks(); return;
      }
      try {
        AUD.ctx = new AC();
        AUD._unlocked = false;
        // 2026-12-25 v4 — keep _unlocked honest: a context iOS suspends
        // (backgrounding / interruption) must be unlocked again by the next tap.
        AUD.ctx.onstatechange = function () {
          AUD._unlocked = !!(AUD.ctx && AUD.ctx.state === 'running');
        };
        buildMasterBus(AUD.ctx);                  // v22.6: master → highpass → glue → limiter → destination
        AUD.on = true;
      } catch (e) {
        AUD.ctx = null; AUD.master = null; AUD.hp = null; AUD.glue = null; AUD.limiter = null; AUD.err++;
        AUD.eng = 'element'; AUD.on = true; primeBanks(); return;
      }
      decodeAll();
      // 2026-12-25 v3 — NO 900 ms element-pool fallback here. Swapping to the
      // <audio> pool after the tap spawned 100+ element decoders and left iOS
      // Safari / standalone PWA permanently lagging. Stay on webaudio; if the
      // context is still suspended/interrupted, the next tap resumes it below.
    }
    if (AUD.ctx.state === 'suspended' || AUD.ctx.state === 'interrupted') { try { AUD.ctx.resume(); } catch (e) {} }
    // 2026-12-25 v4 — iOS standalone PWA silent unlock: a context can report
    // 'running' and still output nothing until a source has been started
    // synchronously inside a user gesture. Start a 1-sample silent buffer here,
    // in the tap handler itself, on creation and again whenever the context is
    // not running (e.g. after it was interrupted in the background).
    try {
      if (!AUD._unlocked || AUD.ctx.state !== 'running') {
        var _sb = AUD.ctx.createBuffer(1, 1, 22050);
        var _ss = AUD.ctx.createBufferSource();
        _ss.buffer = _sb;
        // v22.6 — the silent unlock probe is silenced but still goes through the
        // one master bus (destination is only ever fed by the limiter)
        _ss.connect(AUD.master || AUD.ctx.destination);
        _ss.start(0);
        if (AUD.ctx.state === 'running') AUD._unlocked = true;
      }
    } catch (e) {}
  }

  // For the probes: everything about the audio engine that is plain data.
  function audioInfo() {
    var out = { eng: AUD.eng, ios: !!AUD.ios, forced: AUD.forced, on: !!AUD.on,
                priming: primeQ.length + (primeTimer === null ? 0 : 1),
                ctxState: AUD.ctx ? AUD.ctx.state : null,
                bus: (AUD.ctx && AUD.master && AUD.hp && AUD.glue && AUD.limiter) ? {
                  chain: 'master → highpass → glue → limiter → destination',
                  masterGain: +AUD.master.gain.value.toFixed(4),
                  highpass: { type: AUD.hp.type, frequency: +AUD.hp.frequency.value.toFixed(3), Q: +AUD.hp.Q.value.toFixed(4) },
                  glue: { threshold: AUD.glue.threshold.value, knee: AUD.glue.knee.value, ratio: AUD.glue.ratio.value,
                          attack: +AUD.glue.attack.value.toFixed(4), release: +AUD.glue.release.value.toFixed(4) },
                  limiter: { threshold: AUD.limiter.threshold.value, knee: AUD.limiter.knee.value, ratio: AUD.limiter.ratio.value,
                             attack: +AUD.limiter.attack.value.toFixed(4), release: +AUD.limiter.release.value.toFixed(4) },
                  nodes: { master: AUD.master.constructor.name, highpass: AUD.hp.constructor.name,
                           glue: AUD.glue.constructor.name, limiter: AUD.limiter.constructor.name },
                  sameCtx: !!(AUD.master.context === AUD.ctx && AUD.hp.context === AUD.ctx &&
                              AUD.glue.context === AUD.ctx && AUD.limiter.context === AUD.ctx)
                } : null,
                ready: AUD.ready, wanting: AUD.wanting, decoded: !!AUD.decoded,
                err: AUD.err, nplays: AUD.nplays, total: AUD.total,
                live: {}, plays: {}, buf: {}, bad: {}, banks: {} };
    for (var k in AUD.live) out.live[k] = AUD.live[k];
    for (var p in AUD.plays) out.plays[p] = AUD.plays[p];
    for (var b in AUD.buf) out.buf[b] = +AUD.buf[b].duration.toFixed(3);
    for (var d in AUD.bad) out.bad[d] = 1;
    for (var n in BANKS) out.banks[n] = BANKS[n].pool.length;
    return out;
  }

  // One clip, started through whichever engine is live. Returns nothing: the
  // only output that matters is the sound and the log entry.
  //
  // `rate` is what a CALLER asked for (nothing in the fight passes one). The
  // 0.93–1.07 drift is not the same thing: the Web Audio path rolls it per play,
  // the fallback engine cannot afford a playbackRate write per play, so there it
  // is the slot's own fixed pitch. Either way the log records what really rang.
  // v6 (settok #148/#149): playback start offsets into the raw takes
  // (files untouched) so the audible onset/peak lands on the trigger
  // frame. Measured onsets: tide 0.30 / pull 0.22 / nova peak 0.22 /
  // intro 0.07 / death 0.36.
  var SFX_OFF = { hollow_tide: 0.28, hollow_pull: 0.20, hollow_nova: 0.12,
                  hollow_intro: 0.05, hollow_death: 0.32 };
  // 🌑 v7 (2026-12-28, 연후 님 "빨아들인 뒤에 쾅소리가 이번엔 빨라" +
  // "2페이즈도 같은 쾅소리 넣어줘 또 안들려"): the tide / nova "쾅" is the
  // tidefling boom take (boom.mp3, rate 1.35, VOL 1.0) — the sound the user
  // asked to repeat for CORE PULL -> OVERLOAD NOVA. It is queued and rung a
  // few frames AFTER the burst frame instead of on it:
  //   v5 recording: boom audible 0.33 s after the burst frame (late), v6:
  //   8.258 s against the burst frame 8.267-8.283 s + sharpened rate 1.35
  //   (early). The flash opens the blast at frame F; the shock ring sweeps
  //   out and reaches the flung party ~0.10-0.15 s later, which is also
  //   where the nova's own hollow_nova peaks (+0.10 s via SFX_OFF 0.12).
  //   HM_BOOM_DELAY = 0.08 s (5 frames @60fps) puts the boom attack (env
  //   peak 15 ms / abs peak 26 ms into the take at 1.35) on that +0.10 s
  //   beat for BOTH bursts. Tick is S.now, so the live loop and the
  //   frame-stepped recording (logSfx stamps the frame that really fires)
  //   ring it at the same moment.
  var HM_BOOM_DELAY = 0.08;          // s — 5 frames at 60 fps
  function hmBoomAt(at) {
    if (!S.hmSndQ) S.hmSndQ = [];
    S.hmSndQ.push({ due: S.now + HM_BOOM_DELAY,
                    x: at && at.x !== undefined ? at.x : null,
                    y: at && at.y !== undefined ? at.y : null });
  }
  function hmSndStep() {
    var q = S.hmSndQ;
    if (!q || !q.length) return;
    for (var i = 0; i < q.length; i++) {
      if (S.now + 1e-6 >= q[i].due) {
        var e = q.splice(i, 1)[0]; i--;
        playSfx('boom', { x: e.x, y: e.y }, 1.35);   // same take/rate/VOL as tidefling
      }
    }
  }
  function playSfx(name, at, rate) {
    if (S.muted) return;
    if (!SRC[name]) return;
    var drift = (rate === undefined && RAND_PITCH[name]) ? 0.93 + Math.random() * 0.14 : 0;
    var played = null;
    var off = SFX_OFF[name] || 0;
    if (AUD.on) {
      if (AUD.eng === 'webaudio') {
        played = off > 0 ? voiceStartAt(name, rate !== undefined ? rate : (drift || 1), off, false)
                         : voiceStart(name, rate !== undefined ? rate : (drift || 1));
        // a file the decoder refused still has a voice, through its element bank
        if (played === null && AUD.bad[name]) played = off > 0 ? elementPlayAt(name, off, false) : elementPlay(name, rate);
      } else {
        played = off > 0 ? elementPlayAt(name, off, false) : elementPlay(name, rate);
      }
      if (played === null) return;      // its pool was full / still decoding: no clip
    } else {
      // no engine yet (a page that is only stepped for a render, or the moment
      // before the first tap): the clip is logged, not played. rec mode and the
      // MP4 jobs read this log.
      played = rate !== undefined ? rate : (drift || 1);
    }
    AUD.plays[name] = (AUD.plays[name] || 0) + 1;
    AUD.nplays++;
    logSfx(name, at, played, off);
  }

  // 🔊 THE SOUND LOG — one entry per clip the page actually started, in world
  // units and page seconds, so a recording (the MP4 render) can put the same
  // clips on the same frames instead of guessing from the picture, and so a
  // headless soak can prove a throttle from the log itself
  // (`window.__arena.S.sounds`). Capped: the log is a session record, not a leak.
  function logSfx(name, at, rate, off) {
    // v22.7 — playSfx hands over whatever the engine returned: a rate NUMBER on
    // the normal paths (voiceStart / elementPlay), but voiceStartAt returns the
    // voice handle {n,r,s,g,loop,end} and elementPlayAt its element slot array
    // (the v6 HOLLOW MOON offset path). Take the rate out of a handle so the
    // sound log never calls .toFixed on an object.
    var rr = rate;
    if (rr && typeof rr === 'object') rr = (typeof rr.r === 'number') ? rr.r : 1;
    S.sounds.push({ n: name, t: +S.now.toFixed(3),
                    x: at && at.x !== undefined ? +at.x.toFixed(2) : null,
                    y: at && at.y !== undefined ? +at.y.toFixed(2) : null,
                    r: rr ? +rr.toFixed(3) : 1,
                    o: off ? +off.toFixed(3) : 0 });
    if (S.sounds.length > 4000) S.sounds.splice(0, 1200);
  }

  /* ============================================ 🧛 THE HELD VOICES (v6) ══
     2026-12-14 — the one place in the game where a clip must END with the move:
     the vampire's charge whistle is cut on the frame the blood leaves, and the
     jet's own hiss is cut when the pour ends (1.50 s at 100 HP, up to 2.40 s
     overhealed). Every other sound is fire-and-forget, so nothing else in the
     page holds a handle. Both engines are served:

       webaudio — the voice's own GainNode ramps to silence over `fade` and its
                  source is stopped, so the cut is a 30 ms dismissal, not a
                  click, and the slot frees on the fade's clock;
       element  — the <audio> slot's volume steps down over the same fade and is
                  paused on the last step, then handed back at full volume. No
                  per-frame property writes: four steps, once per cast.

     One clip each, never re-triggered. `off` cues the clip's own audible part
     (the charge take's first 0.35 s is its quietest stretch — its whistle
     rises later — so the charge starts where the rise is).

     🐂 2026-12-21 — a hold may LOOP (`loop` true). The bull's charge is the one
     clip that rings for the whole move (toroOn, ~1–3 s): its 0.43 s take is two
     hoof beats with the silence cut out and 5 ms fades at the seams, so it
     repeats as one continuous gallop until sfxStop closes it. Both engines set
     their own loop flag (BufferSource.loop / <audio>.loop) and clear it on stop;
     the looping voice has no own clock end (`end: Infinity`) and is only freed
     by sfxStop. The vampire's clips stay single-shot. */
  var VAMP_CHARGE_OFF = 0.55;         // seconds into the approved charge take

  function voiceStartAt(name, rate, off, loop) {
    var b = AUD.buf[name];
    if (!b || !AUD.ctx) return null;
    voiceExpire();
    var cap = POOL_N[name] || 1;
    if ((AUD.live[name] || 0) >= cap) return null;
    if (AUD.total >= MAX_VOICES) return null;
    var r = rate || 1;
    var src = null, g = null;
    var o0 = Math.max(0, Math.min(off || 0, Math.max(0, b.duration - 0.02)));
    try {
      src = AUD.ctx.createBufferSource();
      src.buffer = b;
      src.playbackRate.value = r;
      if (loop) src.loop = true;              // 🐂 rings whole-buffer until sfxStop
      g = AUD.ctx.createGain();
      g.gain.value = VOL[name] === undefined ? 1 : VOL[name];
      src.connect(g);
      g.connect(AUD.master);
      src.start(0, o0);
    } catch (e) {
      AUD.err++;
      try { if (src) src.disconnect(); if (g) g.disconnect(); } catch (e2) {}
      return null;
    }
    // a looping voice has no own clock end — voiceExpire must never sweep it,
    // only sfxStop closes and frees it
    var v = { n: name, r: r, s: src, g: g, loop: !!loop,
              end: loop ? Infinity : AUD.ctx.currentTime + (b.duration - o0) / r + 0.01 };
    AUD.voices.push(v);
    AUD.live[name] = (AUD.live[name] || 0) + 1;
    AUD.total++;
    return v;
  }

  function elementPlayAt(name, off, loop) {
    var bank = BANKS[name];
    if (!bank) return null;
    var pool = bank.pool, n = pool.length, a = null, k, c;
    for (k = 0; k < n; k++) {
      c = pool[(bank.i + k) % n];
      if (c.paused || c.ended) { a = c; bank.i = (bank.i + k + 1) % n; break; }
    }
    if (!a) return null;
    // a slot whose earlier fade is still ticking must not fade/pause the new
    // play: cancel the timer before claiming the slot
    if (a._fadeIv) { clearInterval(a._fadeIv); a._fadeIv = null; }
    // restore the slot's level: a faded slot may have been left at 0, and the
    // >1 Web Audio gain is capped at the element's own 1.0 maximum (a write >1
    // throws IndexSizeError)
    try { a.volume = Math.min(1, Math.max(0, VOL[name] === undefined ? 1 : VOL[name])); } catch (e) {}
    try { a.loop = !!loop; } catch (e) {}       // 🐂 the element repeats until sfxStop
    try { if (off > 0) a.currentTime = off; else if (a.ended) a.currentTime = 0; } catch (e) {}
    try {
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { return null; }
    return [a];
  }

  // start a clip and KEEP the handle of what rang (null when nothing did)
  // `loop` (optional): the clip repeats for as long as it is held (the bull)
  function sfxHold(name, off, loop) {
    if (S.muted || !SRC[name]) return null;
    // v22.9.4 — every hold carries its own id so the sound log can pair the
    // start entry with the stop entry (offline mixer loop cutoff)
    S._holdSeq = (S._holdSeq || 0) + 1;
    var h = { name: name, voice: null, els: null, loop: !!loop, holdId: S._holdSeq,
              vol: VOL[name] === undefined ? 1 : VOL[name], dead: false };
    if (AUD.on) {
      if (AUD.eng === 'webaudio') {
        h.voice = voiceStartAt(name, 1, off || 0, loop);
        if (!h.voice && AUD.bad[name]) h.els = elementPlayAt(name, off || 0, loop);
      } else {
        h.els = elementPlayAt(name, off || 0, loop);
      }
      if (!h.voice && !h.els) return null;      // pool full / still decoding
    }
    AUD.plays[name] = (AUD.plays[name] || 0) + 1;
    AUD.nplays++;
    logSfx(name, null, 1);
    // v22.9.4 — mark the start entry as held (existing fields untouched)
    var hrec = S.sounds[S.sounds.length - 1];
    if (hrec && hrec.n === name) { hrec.holdId = h.holdId; hrec.held = true; hrec.loop = !!loop; }
    return h;
  }

  function elementFadeOut(el, vol, fade) {
    try { el.loop = false; } catch (e) {}       // 🐂 a looping slot stops looping NOW
    // one fade per slot: a second sfxStop on the same element replaces the old
    // timer instead of letting two timers fight over el.volume
    if (el._fadeIv) { clearInterval(el._fadeIv); el._fadeIv = null; }
    // <audio>.volume is 0..1: VOL may exceed 1 for the Web Audio gain (SATURN
    // 1.5 / 2.0), and the old unclamped write threw IndexSizeError on the last
    // step, leaving the slot stuck at volume 0 for every later play
    var v0 = Math.min(1, Math.max(0, vol === undefined ? 1 : vol));
    var steps = 4, k = 0;
    var iv = setInterval(function () {
      k++;
      try { el.volume = Math.max(0, v0 * (1 - k / steps)); } catch (e) {}
      if (k >= steps) {
        clearInterval(iv);
        if (el._fadeIv === iv) el._fadeIv = null;
        try { el.loop = false; el.pause(); el.currentTime = 0; } catch (e) {}
        try { el.volume = v0; } catch (e) {}
      }
    }, Math.max(8, Math.round(fade * 1000 / steps)));
    el._fadeIv = iv;
  }

  // close a held clip — a short fade, then silence; the slot is given back
  function sfxStop(h, fade) {
    if (!h || h.dead) return;
    h.dead = true;
    fade = fade === undefined ? 0.03 : fade;
    // v22.9.4 — log the END of a held clip in the sound log so the offline
    // mixer can cut a held loop (saturn_ring, boss_pool, ...) at the frame the
    // page actually stopped it instead of playing the whole file
    S.sounds.push({ n: h.name, t: +S.now.toFixed(3), stop: true,
                    holdId: h.holdId, fade: +fade.toFixed(3) });
    if (S.sounds.length > 4000) S.sounds.splice(0, 1200);
    if (h.voice && AUD.ctx) {
      var now = AUD.ctx.currentTime;
      try {
        var g = h.voice.g;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(g.gain.value, now);
        g.gain.linearRampToValueAtTime(0.0001, now + fade);
        h.voice.s.stop(now + fade + 0.01);       // also ends a loop=true source
      } catch (e) {}
      // the slot is given back NOW (not on the next voiceStart — voiceExpire is
      // only swept there, and a stale count would refuse the next charge)
      var vi = AUD.voices.indexOf(h.voice);
      if (vi >= 0) AUD.voices.splice(vi, 1);
      voiceFree(h.voice.n);
      h.voice = null;
    }
    if (h.els) {
      // elementFadeOut clears el.loop on its first line, so a looping slot
      // stops repeating on this very call and is paused at the fade's end
      for (var i = 0; i < h.els.length; i++) elementFadeOut(h.els[i], h.vol, fade);
    }
  }

  // 🕷️ v21.1 — the venom pool gurgle bed (boss_pool, 8.7 s) is the one HELD
  // single-shot voice: every `pool` event stores its handle in S.poolSnds so
  // the BACK button, the K.O. and a new match can fade it out the moment the
  // fight ends (v21 played it fire-and-forget, so it rang on after leaving).
  // Drop the handles that already ended on their own clock (their voice is
  // swept by voiceExpire — never voiceFree it a second time here).
  function poolSndsPrune() {
    var arr = S.poolSnds;
    if (!arr || !arr.length) return;
    for (var i = arr.length - 1; i >= 0; i--) {
      var h = arr[i], ended = !h || !!h.dead;
      if (!ended && h.voice) {
        // a Web Audio voice ends on its own clock (end: clip length); the
        // slot is given back by voiceExpire on the next sweep, so only the
        // handle is closed here
        if (!AUD.ctx || !(h.voice.end > AUD.ctx.currentTime)) ended = true;
      } else if (!ended && h.els) {
        var live = false;
        for (var k = 0; k < h.els.length; k++) {
          var el = h.els[k];
          if (el && !el.paused && !el.ended) { live = true; break; }
        }
        if (!live) ended = true;
      } else if (!ended) {
        ended = true;                    // an engine-less handle (AUD.on false): no audio to stop
      }
      if (ended) {
        if (h) h.dead = true;
        arr.splice(i, 1);
      }
    }
  }

  function vampSnd(side) {
    var v = S.vampSnd[side];
    if (!v) v = S.vampSnd[side] = { charge: null, laser: null, stopAt: 0 };
    return v;
  }

  // the charge whistle, held from the cast frame
  function vampChargeOn(side) {
    var v = vampSnd(side);
    if (v.charge) { sfxStop(v.charge, 0.03); v.charge = null; }
    v.charge = sfxHold('ult_vampire_charge', VAMP_CHARGE_OFF);
  }

  // the handover on the fire frame: the whistle is CUT, the jet's hiss starts
  // held and is closed when the pour ends (`e.dur` is the engine's own number)
  function vampFireOn(side, dur) {
    var v = vampSnd(side);
    if (v.charge) { sfxStop(v.charge, 0.03); v.charge = null; }
    if (v.laser) { sfxStop(v.laser, 0.03); v.laser = null; }
    v.laser = sfxHold('ult_vampire', 0);
    v.stopAt = S.now + (dur || 0) + 0.02;
    // the sound log carries HOW LONG this clip is meant to ring, so an MP4 mixer
    // reading `S.sounds` can cut the 2.4 s file at the pour's own length instead
    // of letting it run past a 1.50 s cast
    var e0 = S.sounds[S.sounds.length - 1];
    if (e0 && e0.n === 'ult_vampire') e0.dur = dur || 0;
    return v.laser;
  }

  function vampSndStop(side, fade) {
    var v = S.vampSnd[side];
    if (!v) return;
    if (v.charge) { sfxStop(v.charge, fade); v.charge = null; }
    if (v.laser) { sfxStop(v.laser, fade); v.laser = null; }
  }

  // every frame: the pour's end closes the hiss (the engine clock owns it), and
  // a match that ends mid-cast never leaves a clip ringing
  //
  // 2026-12-17 — the user: 「뱀파이어 필살기 소리가 필살기가 일찍 끝나도 계속 난다」.
  // The held clips used to be closed by their OWN clock only (`stopAt`, set from
  // the `bloodbeam` event's `dur`) and by the beam record's own `live` flag, so
  // a cast that ended EARLY — the vampire killed mid-pour, the KO taking the
  // body, a stun kicking it out of the cast, the match reset — let the hiss run
  // to the end of its file (up to 2.4 s) with nothing casting it. Now the clip
  // is tied to the ENGINE's own cast state, read every frame: `ultOn` + a
  // positive `ultAct` + a living, unstunned body + a fight still running. The
  // moment any of that is false the charge whistle and the jet are faded out
  // (30 ms, no click) on that very frame, whatever their clock says.
  function vampSndStep() {
    var fighting = !!(S.st && !S.st.over && S.phase === 'fight');
    for (var s = 0; s < nSide(); s++) {
      var v = S.vampSnd[s];
      if (!v) continue;
      var b = S.st && S.st.b ? S.st.b[s] : null;
      var live = !!(fighting && b && b.ch && b.ch.id === 'vampire' && b.hp > 0 &&
                    b.ultOn && b.ultAct > 0 && !(b.stunT > 0));
      if (v.charge && !live) {
        sfxStop(v.charge, 0.03); v.charge = null;
      }
      if (v.laser) {
        var done = !live || S.now >= v.stopAt;
        if (!done) {
          for (var i = 0; i < S.bbeams.length; i++) {
            if (S.bbeams[i].side === s && S.bbeams[i].live === false) { done = true; break; }
          }
        }
        if (done) { sfxStop(v.laser, 0.03); v.laser = null; }
      }
    }
  }

  // A cast's own voice rings once per ultimate. The charged casts (EXCALIBUR,
  // THUNDER SMASH, CRIMSON THRUST, MEGA LASER) open with the shared charge and
  // keep their character's file armed until the instant the move leaves — the
  // blade's sweep, the smash, the lock-on, the beam — so the sound lands on the
  // strike, not half a second early. The instant casts (SPINNING SLASH,
  // OVERDRIVE, SHADOW FRENZY, SPIKE BARRIER) ring right at the cast.
  function ultCast(e) {
    var uc = charOf(e.c);
    var qt = S.ultSfx[e.s] || (S.ultSfx[e.s] = { id: null, fired: false });
    qt.id = e.c; qt.fired = false;
    // NO CUT-IN (2026-12-13): with the banner gone there is no half second to
    // sit through, so the two kinds simply say what they are — a charged cast
    // opens with the charge sting and rings its own file on the strike (the
    // wind-up is played on the floor), while an instant cast is live on its
    // first frame and rings right here.
    if ((uc.ultWind || 0) > 0) {
      // 🧛 the vampire's wind-up is its OWN whistle (2026-12-14) — held, so the
      // fire frame can cut it. Every other charged cast keeps the shared sting.
      if (uc.id === 'vampire') vampChargeOn(e.s);
      // 💣 the bomber's charged cast IS the click: the remote's "딸깍" at the
      // cast's own `ultWind` (0.20 s), and nothing else — its blast rings from
      // the `detonate` event on the frame the packs go off
      else if (uc.id === 'bomber') { qt.fired = true; playSfx('click_bomber'); }
      // ⚓ the hook's ANCHOR SLAM is an instant cast now (ultWind 0) and has no
      // cast sting of its own: its voice is the chain take, rung ONCE from the
      // impact event (hookAnchorFx), so nothing rings on the cast frame
      else if (uc.id === 'hook') { qt.fired = true; }
      // 🎲 GAMBLER — the roll is the dice shake on the cast frame (`gambler_roll`,
      // 0.50 s wind); the face's own voice rings from the `dice` event on the
      // activation frame (dice1 / dice_mid / jackpot)
      else if (uc.id === 'gambler') { qt.fired = true; playSfx('gambler_roll'); }
      // ♜ ROOK — CROSS SLAM rises in SILENCE; its landing voice is the user's
      // pick #3 `rook_crossslam` (CC0 raw, onset 0 ms / peak 271 ms), started
      // and held from the `rookslam` event itself (rookSlamFx) so the knock
      // lands on the impact frame and rings for 2.00 s (1.80 + 0.20 fade) (rkSlamSndStep)
      else if (uc.id === 'rook') { qt.fired = true; }
      // 🪐 SATURN — GRAVITY PULL opens its well with the vortex swirl, held on
      // this side (`satPullSnd`) and faded out when the cast ends (satSndStep)
      else if (uc.id === 'saturn') {
        qt.fired = true;
        if (S.satPullSnd[e.s]) { sfxStop(S.satPullSnd[e.s], 0.03); S.satPullSnd[e.s] = null; }
        S.satPullSnd[e.s] = sfxHold('saturn_pull', 0, false);
      }
      else playSfx('ult_charge');
    } else {
      qt.fired = true;
      // ⏳ CHRONOS — TIME FREEZE is an instant cast: the confirmed CC0
      // power-down take (ult_chronos = ult_slow_2_power_down_tremolo.mp3,
      // 1.762 s) rings on the cast frame, and the wall-clock tick loop
      // (ult_chronos_tick = ult_tick_1_wall_clock_loop.mp3) is HELD on this
      // side for the field's 2.00 s — 1.80 s full + 0.20 s fade-out = 2.00 s
      // total (tfSndStep), so its 3rd tick at 2.04 s never sounds; a death,
      // the match end or a reset fades it at once
      if (e.c === 'chronos') {
        playSfx('ult_chronos');
        if (S.tfTickSnd[e.s]) { sfxStop(S.tfTickSnd[e.s], 0.03); S.tfTickSnd[e.s] = null; }
        S.tfTickSnd[e.s] = sfxHold('ult_chronos_tick', 0, false);
        S.tfTickSndT[e.s] = S.now;
        // the sound log carries HOW LONG the tick rings (2.00 s) so the MP4
        // mixer cuts/fades it on the same fence as tfSndStep
        var tfRec = S.sounds[S.sounds.length - 1];
        if (tfRec && tfRec.n === 'ult_chronos_tick') tfRec.dur = 2.00;
      }
      else playSfx('ult_' + e.c);
    }
  }

  // The armed character's file, once. Returns whether it played, so a caller
  // whose visual must never be silent (the beam) can fall back.
  function ultStrike(e) {
    var qt = S.ultSfx[e.s];
    if (!qt || qt.fired || qt.id !== e.c) return false;
    qt.fired = true;
    if (e.c !== 'hammer') playSfx('ult_' + e.c);
    return true;
  }

  // Which file a hit plays. The engine already names the blow: `k` is the
  // damage kind and `c` is the character that dealt it, so a weapon hit is its
  // own character's saber and an ability hit is the ability's.
  var WEAPON_SFX = { sword: 'hit_sword', dagger: 'hit_dagger',
                     hammer: 'hit_hammer', spear: 'hit_spear', claw: 'hit_claw',
                     vampire: 'hit_vampire', berserker: 'hit_berserker',
                     // 💣 the bomber has no saber: the sound of its weapon IS the
                     // pack latching on (the CC0 suction take)
                     bomber: 'stick_bomber',
                     // ⛓️ the chain scythe's own bite (a weapon hit and the
                     // ultimate's blow both read as this steel)
                     hook: 'hit_hook',
                     boxer: 'hit_boxer_jab',
                     // 🎲 an armed chip landing has the chip's own clip
                     gambler: 'gambler_chip',
                     // ♜ the heavy body hit (rook_hit) answers the dash blow,
                     // the CROSS SLAM blow and a swarm cell alike
                     rook: 'rook_hit',
                     // 🪐 SATURN — RING SHRED has no one-shot voice: the held
                     // hum loop carries every tick (see satSndStep / hitSoundFor)
                     saturn: 'saturn_ring',
                     // ⏳ CHRONOS — the two confirmed CC0 clock-hand takes
                     // (2026-12-28, raw byte for byte): the minute hand rings
                     // the wall-clock tick (chronosmn), the heavy hour hand
                     // the sword slash (chronoshr)
                     chronos: 'chronosmn', chronoshr: 'chronoshr' };
  function hitSoundFor(e) {
    var k = e.k, c = e.c;
    // 🪐 SATURN — a RING SHRED tick lands every 0.17 s and its voice is the
    // held hum loop (satSndStep): the tick itself rings no one-shot clip, on a
    // fighter (`ringshred`) or on a CLONE cell (`chip` with w/c saturn)
    if (k === 'ringshred') return null;
    if (k === 'chip' && (e.w === 'saturn' || e.c === 'ringshred')) return null;
    // ⏳ CHRONOS — a hand landing on a CLONE cell (`chip`, c = hand kind,
    // w = 'chronos'): minute hand → chronosmn, hour hand → chronoshr
    if (k === 'chip' && e.c === 'chronoshr') return 'chronoshr';
    if (k === 'chip' && e.c === 'chronos') return 'chronosmn';
    // v15 — SATURN's ultimate blow carries its own satnova / satring voice; the
    // aggregate `ult` hit must not ring a second clip on top of it
    if (k === 'ult' && c === 'saturn') return null;
    // 💣 the blast has its own voice on the detonate frame (`boom_bomber`, played
    // by that event). The aggregate blow the packs deal must not ring again on
    // top of it, so its hit has no clip of its own.
    if (k === 'ult' && c === 'bomber') return null;
    // ⛓️ the slam's voice is the WALL (ult_hook_slam, rung by the `wallslam`
    // event on the same frame), so the blow it pays must not ring a second
    // steel clip on top of it — the bomber's rule, for the hook
    if (k === 'ult' && c === 'hook') return null;
    // 🐂 MATADOR — the bull's blow rings HAMMER's own heavy thump (hit_hammer)
    // on a body and on a swarm cell alike; the 쩌저적 → 쾅 pair (crack → boom)
    // is played by matadorBurst on the same frame, the THUNDER SMASH rule
    if (k === 'ult' && c === 'matador') return 'hit_hammer';
    if (k === 'chip' && c === 'ult' && e.w === 'matador') return 'hit_hammer';
    // the muleta snap's own voice IS matador_cape (the whip crack), rung ONCE
    // by the swing itself when the cloth leaves the cocking — so a hit (body
    // or swarm cell) must not double it on the same swing
    if (k === 'matador') return null;
    if (k === 'chip' && (e.w === 'matador' || e.c === 'matador')) return null;
    // 🎲 an armed chip landing on a body is its own kind (`chipdmg`) — v3 uses
    // the dedicated CHIP HIT take (chip-hit candidate 2, Freesound #218460),
    // while the throw / wall bounce keep gambler_chip; a clone cell hit below
    // rings the same chip-hit take
    if (k === 'chipdmg') return 'gambler_chip_hit';
    // 🥊 the boxer's two voices: the jab/cross/hook ring the jab take, the 4th
    // uppercut rings the heavy finisher take (a clone cell's chip event carries
    // the same engine kind in `c` and the attacker in `w`)
    if (k === 'boxerjab') return 'hit_boxer_jab';
    if (k === 'boxerupper') return 'hit_boxer_upper';
    if (k === 'chip' && e.w === 'boxer') return e.c === 'boxerupper' ? 'hit_boxer_upper' : 'hit_boxer_jab';
    // 🎲 v3 — an armed chip landing on a clone cell (`chip`, attacker in `w`)
    // is the chip-hit take, exactly like a body landing above
    if (k === 'chip' && e.w === 'gambler') return 'gambler_chip_hit';
    // an ultimate's own blow rings like that character's weapon, only heavier
    if (k === 'ult') return WEAPON_SFX[c] || ('hit_' + c) || 'hit_sword';
    if (k === 'bomb') return 'stick_bomber';          // 💣 a pack landing on a body
    if (k === 'berserk') return 'hit_berserker';       // ⚔️ the greatsword's blow
    if (k === 'claw') return 'hit_claw';               // 🐾 the 3-fanged swipe
    if (k === 'bullet') return 'hit_shooter';          // blaster bolt landing
    if (k === 'clone') return 'hit_clone';             // swarm body contact
    if (k === 'reflect') return 'hit_thorn';           // spikes sent it back
    if (k === 'chip' && e.w === 'spider') return 'boss_bite'; // 🕷️ bite on a cell
    if (k === 'chip' && e.w) return WEAPON_SFX[e.w] || ('hit_' + e.w);   // whose blow bit the cell
    if (k === 'chip' && WEAPON_SFX[c]) return WEAPON_SFX[c];   // weapon chip on a clone
    if (k === 'chip' && (c === 'speedy' || c === 'thorn')) return 'hit_' + c;  // an ability bit the clone
    if (k === 'contact') {
      if (c === 'thorn') return 'hit_thorn';           // spike prick
      if (c === 'speedy') return 'hit_speedy';         // ram at speed
      if (c === 'spider') return 'boss_bite';          // 🕷️ fang bite crunch
      if (c === 'hollowmoon') return 'rook_hit';       // 🌑 moon body thud
      return 'hit_clone';
    }
    if (k === 'clone' && c === 'brood') return 'hit_clone';   // 🕷️ brood bite
    if (k === 'teleland') return null;   // 🕷️ rook_wall already rang in the event
    if (k === 'phase2hit') return 'boom'; // 🕷️ phase-2 shockwave
    if (WEAPON_SFX[k]) return WEAPON_SFX[k];
    return WEAPON_SFX[c] || 'hit_sword';               // chip / unknown → its weapon
  }

  // Throttle: each sound has its own minimum gap (so a dagger flurry and a
  // hammer blow in the same second both read), plus one token bucket over all
  // of them so a clone swarm cannot stack ten clips on one frame's speaker.
  var sfxLast = {}, sfxBudget = 9;
  function sfxImpact(e) {
    if (S.muted) return;
    var name = hitSoundFor(e);
    if (!name) return;                                // 💣 the blast rang on its own frame
    var t = S.now;
    var gap = name === 'hit_dagger' ? 0.045 :
              name === 'hit_clone' ? 0.070 :
              name === 'hit_hammer' ? 0.090 :
              name === 'stick_bomber' ? 0.060 :
              name === 'gambler_chip' ? 0.050 :
              name === 'gambler_chip_hit' ? 0.050 :
              name === 'hit_boxer_jab' ? 0.045 :
              name === 'hit_boxer_upper' ? 0.080 : 0.055;
    if (t - (sfxLast[name] || -9) < gap) return;
    if (sfxBudget < 1) return;
    sfxLast[name] = t;
    sfxBudget -= 1;
    playSfx(name, { x: e.x, y: e.y });
  }

  // 🔊 WALL BOUNCE — the floor's edge answering a ball. Two throttles, because
  // this one can fire every few frames: a 45 ms gap of its own and the shared
  // token bucket, plus 0.34 volume (VOL) and playSfx's 0.93–1.07 pitch drift so
  // a fighter ricocheting in a corner reads as a run of bounces, never as one
  // stuck clip.
  var wallSfxT = -9;
  function bounceSfx(e) {
    if (S.muted) return;
    // ♜ ROOK — its ordinary WALK into a wall is SILENT (2026-12-22, the user:
    // 「그냥 이동할때 벽에 부딪히는 소리는 없애줘 돌진할때만 부딪히는소리가 나게」):
    // the walking bounce (`bounce`, c: 'rook') plays nothing — not the ball's
    // wall_bounce and not the old light stone knock — and takes no token from
    // the shared budget. Only the DASH's far-wall hit rings a sound, its own
    // `rookwall` event → rook_wall in rookWallFx. The other 16 characters keep
    // their wall_bounce exactly as before.
    if (e.c === 'rook') return;
    if (S.now - wallSfxT < 0.045) return;
    if (sfxBudget < 1) return;
    wallSfxT = S.now;
    sfxBudget -= 1;
    playSfx('wall_bounce', { x: e.x, y: e.y });   // pitch drift comes from playSfx
  }

  function pauseAllSfx() {
    releaseVoices();                              // Web Audio: every voice, now
    for (var name in BANKS) {                     // elements: pause and rewind
      var pool = BANKS[name].pool;
      for (var i = 0; i < pool.length; i++) {
        try { if (!pool[i].paused) { pool[i].pause(); pool[i].currentTime = 0; } } catch (e) {}
      }
    }
  }

  /* ------------------------------------------------------------ offscreen */
  var floorCv = null;
  var scalePx = 1;      // device px per design px
  var unitPx = 1;       // design px per world unit

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function buildFloor() {
    var w = DW * scalePx, h = DH * scalePx;
    floorCv = makeCanvas(w, h);
    var g = floorCv.getContext('2d');
    g.scale(scalePx, scalePx);

    g.fillStyle = C.bg;
    g.fillRect(0, 0, DW, DH);

    var x = AR.x, y = AR.y, s = AR.s;
    // floor
    g.fillStyle = C.floor;
    g.fillRect(x, y, s, s);
    // subtle centre lift
    var rg = g.createRadialGradient(x + s / 2, y + s / 2, s * 0.05, x + s / 2, y + s / 2, s * 0.72);
    rg.addColorStop(0, 'rgba(255,255,255,.045)');
    rg.addColorStop(0.55, 'rgba(255,255,255,.016)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(x, y, s, s);

    // MATTE GRAIN — a fine paper tooth over the whole mat, so a flat matte
    // surface reads as material instead of a void. Deterministic: drawn once.
    var gs = 1337;
    for (var gi = 0; gi < 5200; gi++) {
      gs = (gs * 1103515245 + 12345) & 0x7fffffff;
      var gx = x + (gs % s);
      gs = (gs * 1103515245 + 12345) & 0x7fffffff;
      var gy = y + (gs % s);
      g.fillStyle = (gi & 1) ? 'rgba(255,255,255,.020)' : 'rgba(0,0,0,.045)';
      g.fillRect(gx, gy, 1.3, 1.3);
    }

    // grid every 10 world units
    var step = s / 10;
    g.fillStyle = 'rgba(255,255,255,.030)';
    for (var i = 1; i < 10; i++) {
      g.fillRect(x + i * step - 0.5, y, 1, s);
      g.fillRect(x, y + i * step - 0.5, s, 1);
    }
    // centre mark
    g.strokeStyle = 'rgba(255,255,255,.07)';
    g.lineWidth = 1;
    g.beginPath(); g.arc(x + s / 2, y + s / 2, s * 0.16, 0, Math.PI * 2); g.stroke();
    g.beginPath();
    g.moveTo(x + s / 2, y + s / 2 - 10); g.lineTo(x + s / 2, y + s / 2 + 10);
    g.moveTo(x + s / 2 - 10, y + s / 2); g.lineTo(x + s / 2 + 10, y + s / 2);
    g.strokeStyle = 'rgba(255,255,255,.10)';
    g.stroke();

    // frame: one hairline around the mat, then the crisp arena edge exactly on
    // the collision wall — solid, 2.4 px, no glow of any kind
    g.strokeStyle = 'rgba(255,255,255,.05)';
    g.lineWidth = 1;
    g.strokeRect(x - 9.5, y - 9.5, s + 19, s + 19);
    g.strokeStyle = 'rgba(255,255,255,.18)';
    g.lineWidth = 2.4;
    g.strokeRect(x + 1.2, y + 1.2, s - 2.4, s - 2.4);

    // corner brackets in the two side colours
    var L = 54;
    g.lineWidth = 4;
    g.strokeStyle = U[0].main;
    g.beginPath();
    g.moveTo(x + 3, y + L); g.lineTo(x + 3, y + 3); g.lineTo(x + L, y + 3);
    g.moveTo(x + 3, y + s - L); g.lineTo(x + 3, y + s - 3); g.lineTo(x + L, y + s - 3);
    g.stroke();
    g.strokeStyle = U[1].main;
    g.beginPath();
    g.moveTo(x + s - 3, y + L); g.lineTo(x + s - 3, y + 3); g.lineTo(x + s - L, y + 3);
    g.moveTo(x + s - 3, y + s - L); g.lineTo(x + s - 3, y + s - 3); g.lineTo(x + s - L, y + s - 3);
    g.stroke();
  }

  /* --------------------------------------------------------------- layout */
  function layout() {
    var rect = stage.getBoundingClientRect();
    var cs = window.getComputedStyle ? getComputedStyle(stage) : null;
    var padT = cs ? parseFloat(cs.paddingTop) || 0 : 0;
    var padB = cs ? parseFloat(cs.paddingBottom) || 0 : 0;
    var padL = cs ? parseFloat(cs.paddingLeft) || 0 : 0;
    var padR = cs ? parseFloat(cs.paddingRight) || 0 : 0;
    // the safe-area padding on #stage is real estate the canvas must not use,
    // or the HUD would end up under the front camera again
    var availW = Math.max(120, rect.width - padL - padR);
    var availH = Math.max(160, rect.height - padT - padB);
    var w = Math.min(availW, availH * 9 / 16);
    var h = w * 16 / 9;
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    // 2026-12-25 v3 — cap iOS at 2.0× DPR (~36% fewer pixels on iPhone Pro,
    // still retina-sharp); desktop keeps 2.5×.
    var dpr = Math.min(AUD.ios ? 2.0 : 2.5, window.devicePixelRatio || 1);
    var bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    scalePx = bw / DW;
    unitPx = AR.s / E.W;
    buildFloor();
  }

  /* ----------------------------------------------------------- world coords */
  function wx(x) { return AR.x + x * unitPx; }
  function wy(y) { return AR.y + y * unitPx; }

  /* ------------------------------------------------------------ particles */
  function spark(x, y, n, col, spd) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var v = (spd || 60) * (0.35 + Math.random() * 0.9);
      S.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
                     life: 0.22 + Math.random() * 0.30, max: 0.5, col: tfxCol(col), r: 1.2 + Math.random() * 1.7 });
    }
    if (S.parts.length > 210) S.parts.splice(0, S.parts.length - 210);
  }

  // Impact sparks: a tight cone along the hit normal, each one a short bright
  // streak (not a soft dot), so the burst reads as a hard crunch. All
  // coordinates are design px.
  function sparkCone(x, y, nx, ny, n, col, spd, spread) {
    var m = Math.sqrt(nx * nx + ny * ny) || 1;
    var base = Math.atan2(ny / m, nx / m);
    for (var i = 0; i < n; i++) {
      var a = base + (Math.random() - 0.5) * spread;
      var v = spd * (0.45 + Math.random() * 0.85);
      S.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
                     life: 0.11 + Math.random() * 0.19, max: 0.30,
                     col: tfxCol(col), r: 1.5 + Math.random() * 1.6, st: 1 });
    }
    if (S.parts.length > 210) S.parts.splice(0, S.parts.length - 210);
  }

  function ring(x, y, col, r0) {
    S.rings.push({ x: x, y: y, r: r0 || 3, life: 0.34, max: 0.34, col: tfxCol(col) });
    if (S.rings.length > 24) S.rings.shift();
  }

  /* ---------------------------------------------------- 🎨 PAINT SPLATTER
     2026-12-14 — the user's brief (@ballthingsim): "캐릭터들이 맞을때마다
     캐릭터들이 자기랑 같은 색의 피?를 흘리는 이펙트" … "페인트처럼 촥 퍼져".
     Whoever TAKES a blow throws a short spray of its own colour — the victim's
     palette, a shade deeper or brighter on some drops — so the eye reads WHO
     was hit before the HP bar does.

     Page-side only. It reads the event the engine already pushed (the contact
     x/y, the victim side `v`, the damage `d`) and touches no engine value, no
     match clock and no `st.rng`: the spray is rolled with Math.random, exactly
     like the sparks this page has always drawn, so a seed still ends where the
     pure simulation ends it.

     Parameters (design px — 1.5 screen px on the 1080-wide frame):
       count 10-14 droplets, 14-18 on a heavy blow
       size  1.4-5.2 r: many small flecks, every fifth drop a fat one
       speed 120-420 px/s, biased ALONG the blow (the way the victim is
             pushed) with a wide fan, plus a couple of back-splash drops
       life  0.30-0.58 s — full colour for the first half, then it dries out
       grav  760 px/s² down, so every droplet arcs and falls before it fades
     One soft halo opening under the spray (0.18 s) is what makes the burst
     read as a single "촥" instead of a handful of floating dots. */
  var PAINT = { g: 720, life0: 0.34, life1: 0.60 };

  // The spray itself: a crescent over the struck body's surface around the
  // side the blow landed on, thrown outward from that body. `base` is the
  // angle from the contact point into the victim (the direction of the blow),
  // so the fan opens around the exact point that was hit.
  function paintBurst(cx, cy, R, base, pal, heavy) {
    if (!pal) return;
    var n = 13 + Math.floor(Math.random() * 5);        // 13-17
    if (heavy) n += 5;                                  // 18-22 on a big blow
    for (var i = 0; i < n; i++) {
      var back = (i % 7 === 6);                         // one splash-back drop
      var spread = back ? 0.55 : 1.30;
      var theta = base + (Math.random() - 0.5) * spread * 2;
      var px = cx + Math.cos(theta) * R * 0.92;
      var py = cy + Math.sin(theta) * R * 0.92;
      var out = theta + (Math.random() - 0.5) * 0.75;
      var v = (back ? 150 : 230) + Math.random() * (back ? 220 : 360);
      var fat = (i % 4 === 0);
      var r = fat ? 4.6 + Math.random() * 3.0 : 2.4 + Math.random() * 2.2;
      var tone = (i % 5 === 1 || i % 5 === 4) ? pal.dark
               : ((i % 5 === 2) ? pal.bright : pal.main);
      var life = PAINT.life0 + Math.random() * (PAINT.life1 - PAINT.life0) + (fat ? 0.05 : 0);
      S.paint.push({
        x: px, y: py,
        vx: Math.cos(out) * v * (back ? -1 : 1), vy: Math.sin(out) * v * (back ? -1 : 1) - 70,
        r: r, col: tone, t: 0, life: life, g: PAINT.g * (fat ? 1 : 1.12)
      });
    }
    if (S.paint.length > 340) S.paint.splice(0, S.paint.length - 340);
    S.paintHalo.push({ x: cx + Math.cos(base) * R * 0.55, y: cy + Math.sin(base) * R * 0.55,
                       r0: 14 + (heavy ? 10 : 0), r1: 78 + (heavy ? 46 : 0),
                       rgb: pal.rgb, t: 0, life: 0.22 });
    if (S.paintHalo.length > 8) S.paintHalo.shift();
  }

  // A blow the engine already resolved: spray off the body that took it, in
  // that body's OWN colour (a mirror match hands the right side the silver
  // twin, so a white splash always means the white body).
  function paintSplat(e, heavy) {
    if (!(e.d > 0)) return;
    var pal = fxPal(e.v);   // v23.1.0 — 2v2: the victim's TEAM paint palette
    if (!pal) return;
    var body = (e.k === 'chip' || e.k === 'clone' || (e.k === 'ult' && !e.cast))
             ? (struckCell(e) || S.st.b[e.v]) : S.st.b[e.v];
    if (!body) return;
    var n = hitNormal(e);
    var base = Math.atan2(n.y, n.x);                    // contact -> victim centre
    paintBurst(wx(body.x), wy(body.y), Math.max(8, (body.r || 4) * unitPx),
               base, pal, heavy || e.k === 'hammer' || e.k === 'ult');
  }

  // A crisp shockwave at the contact point: ONE thin ring in the STRIKER's own
  // colour. 2026-12-15 — the wide white outer ring and the white core this used
  // to draw are gone (the user: "때릴때 흰색 링 뜨는 이펙트가 되게 별로야"): a
  // blow now answers with its paint spray, its sparks and a small coloured
  // wave that never grows into a white circle around the mat.
  function impactRing(x, y, nx, ny, col, big) {
    S.impacts.push({ x: x, y: y, nx: nx, ny: ny, col: tfxCol(col), big: big ? 1 : 0,
                     t: 0, life: big ? 0.30 : 0.21 });
    if (S.impacts.length > 10) S.impacts.shift();
  }

  // camera kick: one direction (the hit normal), a damped sine, capped
  function punch(dx, dy, amp) {
    var m = Math.sqrt(dx * dx + dy * dy) || 1;
    S.sk.dx = dx / m; S.sk.dy = dy / m;
    S.sk.amp = Math.min(24, S.sk.amp * 0.45 + amp);
    S.sk.t = 0;
  }

  // NO FLOATING DAMAGE NUMBERS (2026-12-10, the user's rule: "싸울때 데미지를
  // 띄우지 말자"). Everything else a hit does stays exactly as it was — the
  // sparks, the shockwave ring, the freeze-frame, the camera kick, the hit
  // sound, the HP digits inside the ball and the DMG on the bottom card. Only
  // the rising `-N` over the arena is gone, so a fight reads clean. The list
  // and its lifecycle stay in place (empty) so nothing downstream changes.
  function dmgFloat(x, y, d, side, kind, big) { }

  /* ============================================================ 던파식 타격감
     2026-12-12 — the user's brief: DNF's hit feel on the ORDINARY blow. Four
     page-side layers, all of them presentation only: the engine's circles, its
     damage, its knockback and the match clock are untouched, so a rollback is
     just this file. Nothing here changes what a fight does — only what it says.

       ① micro hit-stop   : 1.5-4 frames of stop, per weapon weight
       ② squash & stretch : the struck ball presses in and springs back
       ③ white flash      : 2-3 frames of white over the ball it landed on
       ④ contact bite     : sharper sparks + a fine 1-5 px camera buzz       */

  // ① MICRO HIT-STOP. The freeze mechanism already existed for ultimates
  // (0.13 / 0.24 s); an ordinary blow now gets its own short stop, scaled by
  // how much mass the weapon carries: a dagger taps, a hammer slams.
  var MICRO_FREEZE = { dagger: 0.028, speedy: 0.030, clone: 0.026, shooter: 0.030,
                       thorn: 0.028, claw: 0.034, sword: 0.045, spear: 0.045, hammer: 0.064,
                       // 🥊 a flick jab stops a hair; the uppercut finisher is the
                       // heaviest ordinary blow on the roster — 0.15 s (9 frames at
                       // 60 fps) of dead clock (2026-12-16, the user: 「4타는
                       // 경직이 좀 쎄고」; the hammer ult's 0.52 s is still far off)
                       boxerjab: 0.028, boxerupper: 0.15,
                       // ⚔️ a two-handed greatsword lands with the hammer's weight
                       berserk: 0.060, berserker: 0.060,
                       // ♜ 2026-12-22 — the ROOK AXIS DASH blow (e.k === 'rook')
                       // gets its own weight: 0.14 s (8-9 frames at 60 fps), one
                       // notch under the boxer uppercut's 0.15 s (the user:
                       // 「평타에 경직 이펙트좀 쎄게 걸어줘 타격감 있게」; see rookHitFeel)
                       rook: 0.14,
                       // ⏳ CHRONOS — the quick minute hand stops a hair, the heavy
                       // gold hour hand lands like the sword/spear (2.5-3.5 frames)
                       chronos: 0.030, chronoshr: 0.058 };
  var microT = -9;

  // The weapon a blow belongs to, read from the engine's own event: `k` is the
  // damage kind (often the weapon id itself) and `c` the body that dealt it.
  function blowWeapon(e) {
    var k = e.k, c = e.c;
    if (k === 'bullet') return 'shooter';
    if (k === 'clone') return 'clone';
    if (k === 'reflect') return 'thorn';
    if (k === 'claw') return 'claw';
    if (k === 'contact' || k === 'ram') {
      return c === 'thorn' ? 'thorn' : (c === 'speedy' ? 'speedy' : 'clone');
    }
    if (MICRO_FREEZE[k]) return k;
    if (MICRO_FREEZE[c]) return c;
    if (e.w && MICRO_FREEZE[e.w]) return e.w;
    return 'sword';
  }

  // A flurry must keep its swing: a blow that lands inside the 95 ms rhythm
  // window gets ONE frame of stop instead of its full weight, and a second one
  // inside 45 ms is swallowed. The hammer is exempt — it never fires that fast,
  // and when it does land it has to feel like a hammer.
  function microStop(e, big) {
    var key = blowWeapon(e);
    var base = MICRO_FREEZE[key] || 0.032;
    if (big) base = Math.max(base, 0.064);
    var since = S.now - microT;
    if (key !== 'hammer' && since < 0.045) return;
    if (key !== 'hammer' && since < 0.095) base = Math.min(base, 0.016);
    microT = S.now;
    if (base > S.freeze) S.freeze = base;
  }

  // ② SQUASH & STRETCH — one record per body, written where the blow lands and
  // read only by the renderer. `n` is the same contact normal the sparks use:
  // the ball is pressed along the line of the blow and swells across it.
  var REC_DUR = 0.115;
  function recoilHit(side, n, mag) {
    var r = S.hitrec[side];
    if (!r) r = S.hitrec[side] = { t: -9, nx: 1, ny: 0, mag: 0 };
    var m = Math.sqrt(n.x * n.x + n.y * n.y) || 1;
    r.t = S.now; r.nx = n.x / m; r.ny = n.y / m;
    r.mag = Math.max(mag, r.mag * 0.55);      // a flurry never piles into a wobble
  }

  // The press/spring curve (0..1.15): in over ~2 frames, then one elastic
  // overshoot so the ball rings like rubber instead of snapping back flat.
  function squashAmt(t) {
    var k = (S.now - t) / REC_DUR;
    if (!(k >= 0) || k >= 1) return 0;
    if (k < 0.16) return k / 0.16;
    var u = (k - 0.16) / 0.84;
    return Math.exp(-u * 3.9) * Math.cos(u * Math.PI * 1.5);
  }

  // Applies the squash about (x, y) for this body. Returns true when it took a
  // transform, so the caller restores exactly once.
  function squashBegin(rec, x, y) {
    if (!rec) return false;
    var a = squashAmt(rec.t);
    if (!a) return false;
    var m = Math.sqrt(rec.nx * rec.nx + rec.ny * rec.ny) || 1;
    var ang = Math.atan2(rec.ny / m, rec.nx / m);
    var amp = rec.mag * a;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(1 - amp, 1 + amp * 0.92);       // 0.16 → 0.84 along / 1.15 across
    ctx.rotate(-ang);
    ctx.translate(-x, -y);
    return true;
  }

  // ③ WHITE FLASH — 3 frames of white over the whole struck ball, under the
  // black rim so the silhouette still reads as one sticker.
  function recoilFlash(rec, x, y, r) {
    if (!rec) return;
    var k = (S.now - rec.t) / 0.068;      // ~4 frames, loudest on the first 3
    if (!(k >= 0) || k >= 1) return;
    var a = 0.92 * Math.pow(1 - k, 1.7) + 0.06;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
    ctx.fill();
  }

  // ④ FINE CAMERA BUZZ — a fast 1-2 px vibration under the directional kick.
  // Design px are 1.5× screen px on a 1080-wide frame, so 1.0-1.3 design px is
  // the brief's 1.5-2 px on a light blow and 2.4-3.2 is the hammer's 3.5-5 px.
  function fineShake(amp) {
    var s = S.sk;
    s.f = Math.min(3.4, (s.f || 0) * 0.5 + amp);
    s.ft = 0;
    s.fp = Math.random() * Math.PI * 2;
  }

  /* --------------------------------------------------------------- events */
  // Where the blow landed, seen from the body that took it: the contact point
  // is the event's (x, y) and the struck body's centre gives the normal.
  function hitNormal(e) {
    var cx = 0, cy = 0, got = false;
    var b = S.st.b[e.v];
    if (b) { cx = b.x; cy = b.y; got = true; }
    if (e.k === 'chip' || (e.k === 'ult' && !e.cast)) {
      // a clone CELL hit (chip, or an ultimate landing on a cell — the engine's
      // k:'ult' on a swarm cell, 2026-12-17): the struck cell gives the normal
      var c0 = struckCell(e);
      if (c0) { cx = c0.x; cy = c0.y; got = true; }
    } else if (e.k === 'clone') {
      var best = 1e9, cl = S.st.clones;
      for (var i = 0; i < cl.length; i++) {
        var c = cl[i];
        if (c.side !== e.v) continue;
        var dx0 = c.x - e.x, dy0 = c.y - e.y, d2 = dx0 * dx0 + dy0 * dy0;
        if (d2 < best) { best = d2; cx = c.x; cy = c.y; got = true; }
      }
    }
    var dx = got ? cx - e.x : 0, dy = got ? cy - e.y : 0;
    if (!dx && !dy) { dx = 0; dy = -1; }
    return { x: dx, y: dy };
  }

  // The cell a chip event landed on. A clone has no main body — the cell in the
  // body slot is a cell like any other — so the nearest living cell of the
  // side that was hit is the one that took the blow, and it is what the sparks,
  // the shockwave and the damage number all anchor to.
  function struckCell(e) {
    var side = e.v, best = null, bd = 1e18;
    var b = S.st.b[side];
    if (b && b.id === 'clone' && b.hp > 0) {
      var dx0 = b.x - e.x, dy0 = b.y - e.y;
      best = b; bd = dx0 * dx0 + dy0 * dy0;
    }
    var cl = S.st.clones;
    for (var i = 0; i < cl.length; i++) {
      var c = cl[i];
      if (c.side !== side || c.dead || c.hp <= 0) continue;
      var dx = c.x - e.x, dy = c.y - e.y, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = c; }
    }
    return best;
  }

  // A weapon, a bolt or an ability landing on a clone CELL. The chip event
  // already names the attacker (`c`) and carries the damage (`d`), so no extra
  // event kind is needed: a hammer chip is heavy, a bolt or a blade is a normal
  // hit, and a mirror match's cell-on-cell bite is the lightest of the three.
  // A swarm is chewed at only ~1-2 chips a second in a real match, so every one
  // of them can afford a full burst; the freeze and the kick still share one
  // budget so a flurry can never strobe the clock or the camera.
  function chipFeel(e) {
    var kind = e.c || '';
    var heavy = kind === 'hammer' || kind === 'boxerupper';
    var cell = struckCell(e);
    var n = hitNormal(e);
    var pal = fxPal(e.s);   // v23.1.0 — 2v2 team sparks/ring
    var col = pal.main;
    var hx = wx(e.x), hy = wy(e.y);
    var d = e.d || 0;

    // the number pops over the cell that was struck, not on the edge where the
    // blade met it — that is where the eye already is
    var fx = cell ? wx(cell.x) : hx;
    var fy = cell ? wy(cell.y) - cell.r * unitPx * 1.14 : hy - 30;
    dmgFloat(fx, fy, d, e.s, e.k, heavy);

    // sparks in the ATTACKER's hue plus a white-hot core cone along the normal,
    // and the same contact shockwave a main body gets (a hammer chip gets the
    // heavy one) — a cell is a hit, so it lands like one
    sparkCone(hx, hy, n.x, n.y, heavy ? 22 : 15, '#ffffff', heavy ? 320 : 260, heavy ? 1.15 : 0.98);
    sparkCone(hx, hy, -n.x, -n.y, heavy ? 8 : 6, pal.bright, heavy ? 170 : 140, 1.9);
    impactRing(e.x, e.y, n.x, n.y, col, heavy);

    // 🎨 a clone cell bleeds its side's colour too, on the same budget as the
    // rest of its feel (a shredded swarm never turns the floor into one smear)
    // 🥊 the cell that took it presses in, flashes white and buzzes the camera
    if (cell) {
      cell._rc = cell._rc || { t: -9, nx: 1, ny: 0, mag: 0 };
      cell._rc.t = S.now; cell._rc.nx = n.x; cell._rc.ny = n.y;
      cell._rc.mag = heavy ? 0.20 : 0.15;
    }

    // weight: a short freeze and a small directional kick, both on a budget so
    // sixteen cells being shredded reads as a flurry instead of a strobe. The
    // stop itself is the weapon's own weight now (microStop), inside the same
    // budget — a swarm cannot stutter the clock.
    if (S.now - S.chipT > (heavy ? 0.07 : 0.05)) {
      S.chipT = S.now;
      paintSplat(e, heavy);              // 🎨 the cell's own colour, throttled
      microStop(e, heavy);
      punch(n.x, n.y, heavy ? 11 : 7);
      zoomPunch(fx, fy, heavy ? 0.060 : ZP_LIGHT);   // 🎥 a chip nudges the camera
      fineShake((heavy ? 2.0 : 0.95) + Math.min(1, d / 16) * 0.4);
      if (heavy) S.flash = Math.min(0.42, S.flash + 0.07);
    }
    // ⚔️ a sword cutting a clone CELL while EXCALIBUR is out IS that blow: the
    // golden pillar and the cross erupt on the cell too, on a 0.10 s budget so
    // a swarm of sixteen can never stack a wall of pillars in one frame
    if (kind === 'sword') {
      var ab = S.st && S.st.b[e.s];
      if (ab && ab.ultAct > 0 && ab.ch && ab.ch.id === 'sword' && S.now - excalT > 0.10) {
        excaliburBurst(e);
      }
    }
    if (e.c === 'clone') surgeBoost(e);
    if (kind === 'boxerupper') boxerFinisherSmear(e, cell);   // 🥊 the finisher straight on a cell
    sfxImpact(e);
  }

  // 🧬 SHADOW FRENZY — a bite thrown while the swarm is surging IS part of the
  // ultimate, so each one gets one extra wave and a spark ring on top of the
  // ordinary hit. One budget (0.075 s) for the whole swarm, so sixteen cells
  // biting at once still reads as a frenzy instead of a strobe.
  var surgeT = -9;
  function surgeBoost(e) {
    var sb = S.st && S.st.b[e.s];
    if (!sb || !(sb.ultAct > 0) || !sb.ch || sb.ch.ultKind !== 'swarm') return;
    if (S.now - surgeT < 0.075) return;
    surgeT = S.now;
    ring(e.x, e.y, P[e.s].bright, 2.5);
    ring(e.x, e.y, '#ffffff', 1.2);
    spark(wx(e.x), wy(e.y), 9, P[e.s].bright, 190);
    S.freeze = Math.max(S.freeze, 0.045);
  }

  /* ============================================================= ZOOM PUNCH
     2026-12-14 — a blow PUSHES THE CAMERA IN on the arena for a heartbeat.
     Presentation only: engine.js, the match clock, the damage numbers and the
     hit-stop are untouched; this is one scale factor read by draw(), so a
     rollback is this block and four call sites.

       ordinary blow            1.050×   (0.105 s back to 1.000)
       tap / bolt / body graze  1.035×
       hammer blow, 6+ HP hit,  1.115×   (0.135 s)
       ultimate blow            1.135×
       the knockout             1.150×

     The push is centred on the contact point but held inside the middle 60 %
     of the mat, so a hit in a corner pushes the fight toward the middle instead
     of jolting the whole plate sideways. A flurry (a dagger combo, a bullet
     stream) keeps ONE push: an ordinary punch only re-arms after the last one
     has mostly fallen, while a heavy blow always takes the camera. */
  var ZP = { x: 0, y: 0, t: -9, mag: 0, dur: 0.130 };
  var ZP_LIGHT = 0.050, ZP_NORMAL = 0.085, ZP_HEAVY = 0.130;
  var ZP_ULT = 0.155, ZP_KO = 0.180;

  function zoomPunch(px, py, mag) {
    if (mag < ZP_HEAVY - 0.005 && zoomEnv() > 0.30) return;
    var cx = AR.x + AR.s / 2, cy = AR.y + AR.s / 2;
    var lim = AR.s * 0.30;
    ZP.x = Math.max(cx - lim, Math.min(cx + lim, px));
    ZP.y = Math.max(cy - lim, Math.min(cy + lim, py));
    ZP.mag = mag;
    ZP.t = S.now;
    ZP.dur = mag >= ZP_HEAVY - 0.005 ? 0.160 : 0.130;
  }

  // 0..1 envelope: full size on the blow's own frame, then a fast settle back
  // to 1.000× — 0.105 s for a tap, 0.135 s for a heavy blow
  function zoomEnv() {
    var k = (S.now - ZP.t) / ZP.dur;
    if (!(k >= 0) || k >= 1) return 0;
    return Math.pow(1 - k, 1.8);
  }

  // One place that decides how a hit feels. The freeze-frame is a cap, not a
  // sum: a hammer inside a dagger flurry still only stops the clock once.
  function hitFeel(e, big) {
    var n = hitNormal(e);
    var col = (S.st && S.st.mode === '2v2') ? (e.s >= 2 ? TEAM_SILVER.bright : TEAM_BLACK.bright)   // v23.1.0 — 2v2 team impact ring (side 1 used to fall through to C.right)
            : (e.s === 0 ? C.left : C.right);
    var hx = wx(e.x), hy = wy(e.y);
    // 🥊 v3 — a HOOK scythe blow now lands with the heavy feel (the user:
    // 「360도 평타도 낫이 꽂힐 때 타격감이 살아있게」): the hammer's own hit-stop
    // weight, its deeper zoom and its spark cone, on the chain's blows only
    var heavy = big || e.k === 'hammer' || (e.k === 'hook' && (e.d || 0) > 0);
    var d = e.d || 0;
    var w = 0.65 + Math.min(1, d / 14) * 0.7;

    // 🎥 the camera's own weight for this blow (see ZOOM PUNCH above)
    zoomPunch(hx, hy, big ? ZP_ULT
              : (e.k === 'hammer' ? ZP_HEAVY
                 : (d >= 6 ? ZP_HEAVY
                    : (e.k === 'bullet' || e.k === 'ram' ? ZP_LIGHT : ZP_NORMAL))));

    // ① the stop: this weapon's own weight (hammer 4 frames, sword/spear ~2.5,
    // dagger/speeder/swarm/bolt ~1.5), throttled so a flurry keeps its swing
    microStop(e, big);

    punch(n.x, n.y, (heavy ? 15 : (e.k === 'ram' ? 7 : (e.k === 'bullet' ? 5 : 10))) * w);
    // ④ the fine buzz under the kick, proportional to the blow
    fineShake((heavy ? 2.4 : (e.k === 'bullet' ? 0.75 : 1.15)) + Math.min(1, d / 16) * 0.5);

    // ②③ the struck ball presses in (along this normal) and flashes white
    // 🧬 an ultimate landing on a clone CELL presses that cell (its own _rc,
    // the same record chipFeel writes); a fighter, or the body-slot cell, uses
    // the body's hitrec as before
    var hitCell = (e.k === 'ult' && !e.cast) ? struckCell(e) : null;
    if (hitCell && hitCell !== S.st.b[e.v]) {
      hitCell._rc = hitCell._rc || { t: -9, nx: 1, ny: 0, mag: 0 };
      hitCell._rc.t = S.now; hitCell._rc.nx = n.x; hitCell._rc.ny = n.y;
      hitCell._rc.mag = heavy ? 0.21 : 0.155;
    } else {
      recoilHit(e.v, n, heavy ? 0.21 : 0.155);
    }

    // 🎨 and it throws its own colour: the paint spray of the brief
    paintSplat(e, heavy);

    // hard, directional sparks + the shockwave + the core flash.
    // 2026-12-12: a tighter, faster cone — the contact now BITES instead of
    // puffing, and the white core carries a step further out.
    sparkCone(hx, hy, n.x, n.y, heavy ? 32 : 18,
              heavy ? '#ffe6b0' : '#ffffff', heavy ? 330 : 245, heavy ? 1.2 : 0.95);
    sparkCone(hx, hy, -n.x, -n.y, heavy ? 8 : 5, col, heavy ? 160 : 120, 2.0);
    impactRing(e.x, e.y, n.x, n.y, col, heavy);

    // a blow that takes whole HP always shows its number; an event with no
    // damage of its own (the OVERDRIVE marker, d: 0) only adds the feel — the
    // real hit right beside it pops the one number
    if (d > 0) dmgFloatOffset(e, hx, hy, d, heavy);
    if (heavy) { S.flash = Math.min(0.55, S.flash + 0.16); }    sfxImpact(e);
  }

  // 🦔 SPIKE BARRIER BREAK — the shield ate a blow and sent 100 % of it home.
  // The burst is the only moment the barrier is loud: a magenta shockwave that
  // travels out, a white core ring, a fan of white/magenta sparks thrown ALONG
  // the blow (toward whoever threw it), one hard kick and the barrier's own
  // voice. The ring itself never shouts — it just breathes while it stands.
  function barrierBreak(e) {
    var pal = fxPal(e.s);
    var hot = '#ff4fd8';
    var hx = wx(e.x), hy = wy(e.y);
    var atk = S.st && S.st.b[e.v];
    var nx = atk ? wx(atk.x) - hx : 0, ny = atk ? wy(atk.y) - hy : -1;
    var m = Math.sqrt(nx * nx + ny * ny) || 1;
    nx /= m; ny /= m;
    impactRing(e.x, e.y, nx, ny, hot, true);
    ring(e.x, e.y, '#ffffff', 5);
    ring(e.x, e.y, hot, 10);
    ring(e.x, e.y, pal.bright, 15);
    sparkCone(hx, hy, nx, ny, 26, '#ffffff', 300, 2.6);
    sparkCone(hx, hy, -nx, -ny, 16, hot, 240, 2.4);
    // THE HIGHLIGHT BEAT: a 0.24 s hit-stop (the clock for the fighters stands
    // still for ~14 frames while the beam, the arcs, the sparks and the camera
    // keep moving), the hardest kick the camera takes (24 is its cap), and the
    // arena tinted magenta/white for 0.16 s. A 100 % answer has to be the
    // loudest thing on screen.
    S.freeze = Math.max(S.freeze, 0.24);   // 14-15 frames at 60 fps
    punch(nx, ny, 24);
    zoomPunch(hx, hy, 0.130);              // 🎥 the shield's answer shoves too
    S.barTint = 0.16;
    S.hitFlash = 1;                        // 1-2 frame white accent
    playSfx('ult_thorn');                  // the barrier's own voice, once
  }

  // 🦔 REFLECT STRIKE — the thorn SENDS THE BLOW HOME, and the page says it
  // with the attacker's own BODY: no counter-beam flies back any more (it read
  // as a laser duel, not as spikes answering). The engine's event names both
  // ends (`e.s` the thorn that reflected, `e.v` whoever threw the blow; `e.bar`
  // says the shield ate it whole at 100 %), so:
  //   1. the ANSWER — a bundle of long magenta spikes tears out through the
  //      attacker's body in every direction. On a 100 % SPIKE BARRIER answer
  //      the main spikes are 4.6 body radii long (≈200 px of a 620 px arena) on
  //      a ~30 px base, so the barbed silhouette is unmistakable even inside a
  //      MEGA LASER's orange ray. An ordinary share only gets a small, clean
  //      set that just clears the body.
  //   2. the FEEL — 0.24 s hit-stop, three arena-sized magenta shockwaves, 14
  //      thorn sparks, the arena tint and the camera kick (all unchanged).
  function reflectStrike(e) {
    var bar = e.bar ? 1 : 0;
    var hot = '#ff4fd8';
    if (bar) barrierBreak(e);              // the shield's own burst at the thorn
    else {
      // the thorn's ordinary share coming back off its spikes: a small magenta
      // snap right where the blow met them
      spark(wx(e.x), wy(e.y), 4, P[e.s].bright, 85);
      ring(e.x, e.y, P[e.s].bright, 1.6);
    }
    var src = S.st.b[e.s];                 // the thorn ...
    var tgt = struckCell(e) || S.st.b[e.v];  // ... and whoever threw the blow
    if (!src || !tgt) return;
    // 🎨 the thorn's answer lands on the attacker: its own colour splashes off
    // the body the spikes came out of
    paintBurst(wx(tgt.x), wy(tgt.y), Math.max(8, (tgt.r || 4) * unitPx),
               Math.atan2(tgt.y - src.y, tgt.x - src.x), fxPal(e.v), bar);

    // the direction the blow came FROM — only the ordinary share's spark cone
    // still uses it (the fired-back beam is gone)
    var ax = wx(tgt.x), ay = wy(tgt.y);
    var dx = ax - wx(src.x), dy = ay - wy(src.y);
    var m = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= m; dy /= m;
    var R = tgt.r * unitPx;

    // the hit AT THE ATTACKER: the magenta rings + the flash under the spikes
    // (drawn in drawReflectFx), and the spike bundle rolled once here
    ring(tgt.x, tgt.y, hot, bar ? 9 : 5);
    if (bar) {
      ring(tgt.x, tgt.y, '#ffffff', 4.5);
      ring(tgt.x, tgt.y, '#ff2ec4', 6.5);
    }
    // 14 thorn wedges thrown out in EVERY direction at 620 px/s on a barrier
    // break (6 in a cone at 380 px/s for an ordinary share)
    spikeBurst(ax, ay, -dx, -dy, bar ? 14 : 6, hot, bar ? 620 : 380,
               R * 0.95, bar ? Math.PI * 2 : 3.0, bar ? 1.25 : 1);
    S.refHits.push({ x: ax, y: ay, r: R, t: 0,
                     life: bar ? 0.28 : 0.14, sl: bar ? 0.34 : 0.16,
                     bar: bar, spk: makeRefSpikes(bar, R) });
    if (S.refHits.length > 8) S.refHits.shift();
    // an ordinary share is a small nudge; the shield already kicked the camera
    if (!bar) punch(-dx, -dy, 7);
  }

  // The spike bundle's geometry is rolled ONCE, the moment the blow lands, so
  // it grows and retracts as one solid object instead of shimmering every
  // frame. `len` is measured from `r0` (behind the centre, so the spike reads
  // as having burst THROUGH the body), `wb` is its half-width at the shoulder.
  // 100 % SPIKE BARRIER: 14 spikes, alternating 4.6 and 3.3 body radii long on
  // a ~26-30 px base — the loudest shape the arena ever shows.
  // An ordinary share: 7 small spikes that barely clear the body.
  function makeRefSpikes(bar, R) {
    var out = [], n, i, long;
    if (bar) {
      n = 14;
      for (i = 0; i < n; i++) {
        long = i % 2 === 0;
        out.push({
          a: i * Math.PI * 2 / n + (Math.random() - 0.5) * 0.24,
          len: (long ? 4.80 : 3.40) * R * (0.90 + Math.random() * 0.20),
          wb: (long ? 0.30 : 0.22) * R * (0.90 + Math.random() * 0.24),
          r0: -R * (0.28 + Math.random() * 0.08)
        });
      }
    } else {
      n = 7;
      for (i = 0; i < n; i++) {
        out.push({
          a: i * Math.PI * 2 / n + (Math.random() - 0.5) * 0.34,
          len: 2.00 * R * (0.82 + Math.random() * 0.34),
          wb: 0.24 * R * (0.85 + Math.random() * 0.30),
          r0: -R * 0.30
        });
      }
    }
    return out;
  }

  // A fan of thorn-shaped sparks: the reflection's own shrapnel. Each one is a
  // small dart thrown outward from the struck body's edge and drawn as a
  // triangle in drawParticles (`spk`), so a burst of them never reads as a
  // round puff — it reads as barbs driven into whoever threw the blow.
  // `spr` is the fan width (2π = every direction) and `sz` a size multiplier,
  // so the 100 % barrier answer can throw a big full circle of wedges.
  function spikeBurst(x, y, nx, ny, n, col, spd, rad, spr, sz) {
    var base = Math.atan2(ny, nx);
    var spread = spr || 3.0;
    var scale = sz || 1;
    for (var i = 0; i < n; i++) {
      var a = base + (Math.random() - 0.5) * spread;
      var v = spd * (0.55 + Math.random() * 0.85);
      var ox = x, oy = y;
      if (rad) { ox += Math.cos(a) * rad; oy += Math.sin(a) * rad; }
      S.parts.push({ x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
                     life: 0.18 + Math.random() * 0.22, max: 0.40,
                     col: i % 4 === 0 ? '#ffffff' : (i % 2 ? '#ff7ae6' : col),
                     r: (3.0 + Math.random() * 1.5) * scale, spk: 1 });
    }
    if (S.parts.length > 210) S.parts.splice(0, S.parts.length - 210);
  }

  /* ---------------------------------------------------------- 🐾 CLAW FX
     The ninth fighter's whole visual identity, read from the engine's events:
     the three rake lines it cuts with, the venom that stacks on the victim, and
     the violet explosion TOXIC BURST leaves behind. Nothing here is drawn at
     rest — a claw with nobody in reach is a clean, bare ball. */
  var CLAW_LIME = '#7AE838', CLAW_LIME_HOT = '#DFFFAC', CLAW_VENOM = '#A855F7';
  var CLAW_VENOM_HOT = '#D8B4FE';

  /* 🐾 THE WORN PAIR — the user's pick: WOLVERINE KNUCKLE CLAWS ("양쪽손이 다
     보이게"). Both fists ride on the body at all times, never spin, and never
     stretch: a `clawswipe` only steps one fist in and sweeps its fixed blades
     through CLAW_FAN, and the two fists take turns. TOXIC BURST throws both.

     Everything here is page-side and render-only: the engine's `clawLast`,
     reach and damage are untouched, so the cut the picture shows is exactly
     the cut the engine already resolved (the crescents in drawClawFx). */
  /* 2026-12-13 — the user, on the live app: "공격모션이 전혀 없는데?". The pair
     was drawn (the fists did move) but the step was 0.22 r and the fan 0.75 rad
     over 0.16 s: on a phone that is a twitch of a 30 px hand inside the ball's
     own silhouette, i.e. nothing. The cut is now a whole-body lunge and one
     wide diagonal, timed so the eye can catch it inside the 0.52 s cooldown:

       windup 0 → 0.06 s · the throwing fist cocks to its own side
       slash 0.06 → 0.26 s · 0.78 r step out + 1.42 rad diagonal across the aim
       recover 0.26 → 0.36 s · back to the guard, still well inside the cd

     Left fist (hand 0) cuts left→right, right fist (hand 1) right→left, so two
     cuts in a row read as an X and the alternation is unmistakable. */
  var CLAW_SWING = 0.50;          // s: the whole cut's state window (cd is 0.52)
  var CLAW_WIND = 0.06;           // s: cock back
  var CLAW_SLASH = 0.26;          // s: windup start → the diagonal has landed
  var CLAW_RECOVER = 0.36;        // s: back in guard (the rest of cd is quiet)
  var CLAW_HAND = 0.74;           // rad: each fist sits this far off the aim line
  var CLAW_FWD = 0.46;            // × ball radius: how far forward the fists ride
  var CLAW_BLADE = 0.85;          // × ball radius: ONE blade — fixed, never stretched
  var CLAW_LUNGE = 0.78;          // × ball radius: the step the throwing fist takes
  var CLAW_FAN = 1.42;            // rad: the diagonal one cut sweeps (~81°)
  var CLAW_ARC_LIFE = 0.36;       // s: the flash arc outlives the slash a little
  var CLAW_COMBO = 0.12;          // s: 왼손 0.00 → 오른손 0.12 (the 2연타 beat)

  /* 🐾 ONE CUT'S CURVE — the single source of the motion. The fist
     (clawHandPose) and the arc it drags (drawClawSwingArc) both read this, so
     the blades and the flash can never disagree.
       rel   -0.5 … +0.5 of CLAW_FAN, signed by `dir` (left fist +1, right −1)
       lunge 0 … 1 of CLAW_LUNGE
       lat   0.22 … −0.62 r: starts on its own side, crosses the aim line
       k     0 … 1 through the whole cut (for fades) */
  function clawCutState(t, h) {
    var dir = h ? -1 : 1, out = { dir: dir, rel: 0, lunge: 0, lat: 0, k: 0, on: 0 };
    if (t === undefined || t === null || t >= CLAW_RECOVER) return out;
    out.on = 1;
    if (t < CLAW_WIND) {                       // cock: load the outside of the arc
      var p = t / CLAW_WIND;
      out.rel = -0.5 * p * p;
      out.lunge = 0.16 * p * p;
      out.lat = 0.22 * p;
      out.k = 0.20 * p;
    } else if (t < CLAW_SLASH) {               // the cut itself
      var q = (t - CLAW_WIND) / (CLAW_SLASH - CLAW_WIND);
      var e = 1 - Math.pow(1 - q, 2.4);        // leaps out of the gate, settles
      out.rel = -0.5 + e;
      out.lunge = 0.16 + 0.84 * Math.min(1, q / 0.42);
      out.lat = 0.22 - 0.62 * e;
      out.k = 0.20 + 0.62 * q;
    } else {                                   // recover to the guard
      var r = (t - CLAW_SLASH) / (CLAW_RECOVER - CLAW_SLASH);
      var e2 = r * r * (3 - 2 * r);
      out.rel = 0.5 * (1 - e2);
      out.lunge = 1 - e2;
      out.lat = -0.40 * (1 - e2);
      out.k = 0.82 + 0.18 * r;
    }
    return out;
  }

  // 🐾 EACH FIST KEEPS ITS OWN CLOCK (arm.th[hand]), so the follow-up can start
  // while the opening fist is still coming back: that overlap is the 2연타.
  function clawHandClock(arm, h) {
    if (!arm) return 9;
    if (arm.th) return arm.th[h ? 1 : 0];
    return arm.hand === h ? arm.t : 9;              // an arm from an older save
  }

  function clawArmSwing(side, aim, hand) {
    var arm = S.clawArm[side];
    if (!arm) return;
    if (!arm.th) arm.th = [9, 9];
    arm.swing = (arm.swing | 0) + 1;
    // no hand given → the LEFT fist (hand 0) opens, then they alternate
    var h = (hand === 0 || hand === 1) ? hand : (1 - (arm.swing & 1));
    arm.hand = h;
    arm.th[h] = 0;
    arm.t = 0;
    arm.aim = (aim === undefined || aim === null)
      ? (arm.ang === null ? 0 : arm.ang) : aim;
    arm.ang = arm.aim;             // the cut is ON the line it was thrown along
  }

  // 🐾 THE 2연타 — one engine swipe, two swings: the left fist cuts at 0.00 s
  // and the right one follows CLAW_COMBO later, with the same clip ringing a
  // second time. Nothing here adds damage or venom: the engine already resolved
  // the one cut (balance untouched), this is the picture and the sound of it.
  function clawCombo(side, aim) {
    var arm = S.clawArm[side];
    if (!arm) return;
    clawArmSwing(side, aim, 0);
    arm.pend = 1;
    arm.pendT = 0;
  }

  // Where the hand WANTS to point: the opponent while it is anywhere near,
  // otherwise the direction of travel, otherwise where it already points.
  function clawArmTick(dt) {
    if (!S.st) return;
    for (var s = 0; s < nSide(); s++) {
      var arm = S.clawArm[s], b = S.st.b[s];
      arm.t += dt;
      if (arm.th) { arm.th[0] += dt; arm.th[1] += dt; }
      // 🐾 the second cut of the combo, 0.12 s after the first one left
      if (arm.pend && b && b.hp > 0) {
        arm.pendT += dt;
        if (arm.pendT >= CLAW_COMBO) {
          arm.pend = 0;
          clawArmSwing(s, arm.aim, 1);
          // the same clip ringing a second time, exactly on the second swing
          sfxImpact({ k: 'claw', c: 'claw', x: b.x, y: b.y, d: 1, s: s, v: foeIdx(s) });
        }
      }
      if (!b || !b.ch || b.ch.id !== 'claw') { arm.show = 0; arm.ang = null; continue; }
      arm.show = Math.min(1, arm.show + dt * 5);
      var o = foeBody(s), tgt = null;
      if (o && o.hp > 0) {
        // "상대 방향" — a claw faces the enemy from anywhere in the arena (that is
        // what its body does too: the swipe turns it to face), so the hand
        // reads as pointing at the fight even before the range is closed
        tgt = Math.atan2(o.y - b.y, o.x - b.x);
      }
      if (tgt === null) {
        var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        if (sp > 7) tgt = Math.atan2(b.vy, b.vx);
      }
      if (tgt === null) tgt = b.ang;
      if (arm.ang === null) arm.ang = tgt;
      else {
        // a brisk but readable turn, and never the long way round
        var da = tgt - arm.ang;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        var st2 = dt * (arm.t < CLAW_SWING ? 26 : 9);
        if (da > st2) da = st2; else if (da < -st2) da = -st2;
        arm.ang += da;
      }
    }
  }

  function clawSwipeFx(e) {
    tfxOn(e.s);
    var b = S.st && S.st.b[e.s];
    var vic = S.st && foeBody(e.s);
    var aim = e.a === undefined || e.a === null ? 0 : e.a;
    var hand = S.clawArm[e.s] ? S.clawArm[e.s].hand : 0;
    // the cut rides on the body it opened, not on the fist that threw it — and
    // since 2026-12-13 that body can be a swarm's DAUGHTER: the engine sends
    // the body the fan was aimed at (`tx/ty/tr`), so the rake is stamped on the
    // cell it actually cut, not on a leader standing across the floor
    var hasT = e.tx !== undefined && e.tx !== null;
    var vx2 = hasT ? e.tx : (vic ? vic.x : e.x + Math.cos(aim) * (e.d || 0));
    var vy2 = hasT ? e.ty : (vic ? vic.y : e.y + Math.sin(aim) * (e.d || 0));
    var vr2 = hasT ? (e.tr || 4.4) : (vic ? vic.r : 4.4);
    S.claws.push({ x: vx2, y: vy2, a: aim, t: 0, life: 0.26,
                   r0: vr2, s: e.s, hand: hand, force: 0 });
    // the three marks the blades leave ON the body, across the cut
    S.claws.push({ x: vx2, y: vy2, a: aim + Math.PI * 0.5, t: 0, life: 0.30,
                   r0: vr2, s: e.s, hand: hand, force: 0, short: 1 });
    if (S.claws.length > 12) S.claws.shift();
    var cxp = vx2 - Math.cos(aim) * vr2 * 0.85;
    var cyp = vy2 - Math.sin(aim) * vr2 * 0.85;
    // the cut throws ONE colour too: poison violet (lime for the mirror's right)
    var mirFx = P[e.s] === MIRROR;
    sparkCone(wx(cxp), wy(cyp), Math.cos(aim), Math.sin(aim), 5,
              mirFx ? CLAW_LIME_HOT : CLAW_VENOM_HOT, 165, 0.65);
    sparkCone(wx(cxp), wy(cyp), Math.cos(aim), Math.sin(aim), 3,
              mirFx ? CLAW_LIME : CLAW_VENOM, 75, 1.35);
    tfxOff();
  }

  function venomFx(e) {
    // a stack landed: the POISON pill pops (the label itself is drawn off the
    // engine's stack count every frame, see drawClawFx)
    var s = e.v === undefined ? 0 : e.v;
    S.venomPulse[s] = 1;
    var cx = wx(e.x), cy = wy(e.y);
    ring(e.x, e.y, CLAW_VENOM, 2.4);
    spark(cx, cy, 5, CLAW_VENOM_HOT, 55);
  }

  function poisonFx(e) {
    // the DoT's own slow beat: two bubbles rising off the body and nothing else
    var b = S.st && S.st.b[e.v];
    if (!b) return;
    var x = wx(b.x), y = wy(b.y);
    for (var i = 0; i < 2; i++) {
      var a = Math.random() * Math.PI * 2;
      var rr = b.r * unitPx * (0.85 + Math.random() * 0.55);
      S.parts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr,
                     vx: Math.cos(a) * 9, vy: -24 - Math.random() * 18,
                     life: 0.34 + Math.random() * 0.24, max: 0.58,
                     col: i ? CLAW_VENOM : CLAW_VENOM_HOT, r: 1.5 + Math.random() * 1.7 });
    }
  }

  function clawBurst(e) {
    var v = e.v === undefined ? foeIdx(e.s) : e.v;
    var b = S.st && S.st.b[v], me = S.st && S.st.b[e.s];
    if (!b) return;
    tfxOn(e.s);
    var ang = me ? Math.atan2(b.y - me.y, b.x - me.x) : 0;
    var cx = wx(b.x), cy = wy(b.y);
    S.claws.push({ x: b.x, y: b.y, a: ang, t: 0, life: 0.46,
                   r0: b.r, s: e.s, hand: 2, force: 1 });
    if (S.claws.length > 10) S.claws.shift();
    S.venomPulse[v] = 1;
    S.venomTint = 0.22;
    S.bursts.push({ x: b.x, y: b.y, t: 0, life: 0.55, r: b.r, s: e.s });
    if (S.bursts.length > 4) S.bursts.shift();
    var bMir = P[e.s] === MIRROR;
    spark(cx, cy, 22, bMir ? CLAW_LIME : CLAW_VENOM, 195);
    spark(cx, cy, 12, bMir ? CLAW_LIME_HOT : CLAW_VENOM_HOT, 150);
    venomSmoke(b.x, b.y, b.r, bMir, e.s);   // 🐾 the purple cloud, big and slow
    punch(e.s === 0 ? 1 : -1, -0.25, 16);
    zoomPunch(cx, cy, ZP_ULT);
    if (S.freeze < 0.05) S.freeze = 0.05;
    tfxOff();
  }

  /* 🐾 TOXIC BURST's VENOM SMOKE (2026-12-14 — the user's brief: "독 클로
     필살기 맞을 때 보라색 독연기가 크게 팡 터지는 효과"). On top of the violet
     spark burst that was already there, the blow now throws a CLOUD: one fat
     puff that opens out of the struck body and a dozen smaller ones that fan
     out and lift, each swelling as it goes and thinning to nothing.

     THREE TONES, so the overlap reads as smoke instead of one flat aura:
       MAIN  #CE9EFF → #A050EE → #5C1EA6   the body of the cloud
       HOT   #F0D6FF → #C478FF → #8C3CDC   the fluorescent crests on top
       DEEP  #965ADC → #6E28B4 → #3E106E   the shadow in the folds
     A mirror match keeps the lime twin the rest of the claw's effects use, so
     the two identical claws never throw the same colour at each other.

     Positions are WORLD units (the space the bodies are in) and radii are
     design px, exactly like the paint droplets: a puff carries where it is born
     and where it ends up in world units and the drawing converts once.

     Page-side and render-only: every roll is Math.random at SPAWN time and
     never `st.rng`, so no seed, no match clock and no damage number can move
     because of it. */
  var VS_MAIN = 0, VS_HOT = 1, VS_DEEP = 2, VS_LIME = 3;
  function venomSmoke(bx, by, R, lime, side) {
    var rpx = Math.max(9, (R || 4.4) * unitPx);
    var R0 = R || 4.4;                                    // body radius, world units
    function puff(sx, sy, ex, ey, r0, r1, life, front, a0, tone) {
      S.venomSmoke.push({ sx: sx, sy: sy, ex: ex, ey: ey, r0: r0, r1: r1,
                          t: 0, life: life, tone: lime ? VS_LIME : tone,
                          front: front, a0: a0, wob: Math.random() * 6.283, s: side });
    }
    // 0 · the fat core: opens at the body's centre and swells past two bodies —
    // it is what makes the burst read as ONE "팡"
    puff(bx, by, bx, by - R0 * 0.18,
         rpx * 0.80, rpx * 2.40, 0.44 + Math.random() * 0.14, 0, 0.78, VS_MAIN);
    // 1 · the puffs: born on the body, each thrown its own distance outward, so
    // a dozen of them fan into lobes. Half of them are drawn IN FRONT of the
    // body (at a reduced alpha) and half behind, so the fighter is visibly
    // inside the cloud while its HP digits still read through it.
    var n = 12 + Math.floor(Math.random() * 4);            // 12-15 puffs
    for (var i = 0; i < n; i++) {
      var th = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
      var born = R0 * (0.24 + Math.random() * 0.34);
      var out = R0 * (0.95 + Math.random() * 0.80);        // how far it fans out
      var up = (0.10 + Math.random() * 0.60) * R0;         // and it lifts as it goes
      var tone = (i % 5 === 0) ? VS_HOT : ((i % 5 === 2 || i % 5 === 3) ? VS_DEEP : VS_MAIN);
      puff(bx + Math.cos(th) * born, by + Math.sin(th) * born * 0.86,
           bx + Math.cos(th) * (born + out), by + Math.sin(th) * (born + out) * 0.86 - up,
           rpx * (0.50 + Math.random() * 0.34),
           rpx * (1.15 + Math.random() * 0.75),
           0.52 + Math.random() * 0.32, (i % 2), 0.80 + Math.random() * 0.16, tone);
    }
    // 2 · three veils over the body itself, so the burst reads as engulfing the
    // fighter without hiding the HP digits inside it
    for (var f = 0; f < 3; f++) {
      puff(bx + (Math.random() - 0.5) * R0 * 0.5, by + (Math.random() - 0.5) * R0 * 0.5,
           bx + (Math.random() - 0.5) * R0 * 0.7, by - R0 * (0.25 + Math.random() * 0.35),
           rpx * 0.55, rpx * (0.95 + Math.random() * 0.40),
           0.38 + Math.random() * 0.16, 1, 0.55, f ? VS_MAIN : VS_HOT);
    }
    if (S.venomSmoke.length > 120) S.venomSmoke.splice(0, S.venomSmoke.length - 120);
  }
  function venomSmokeTick(dt) {
    for (var i = S.venomSmoke.length - 1; i >= 0; i--) {
      var q = S.venomSmoke[i];
      q.t += dt;
      if (q.t >= q.life) S.venomSmoke.splice(i, 1);
    }
  }

  // The damage number pops ABOVE the struck body, never on top of the HP
  // digits that live in the middle of it.
  function dmgFloatOffset(e, hx, hy, d, heavy) {
    var fx = hx, fy = hy - 30;
    if (e.k !== 'clone' && e.k !== 'chip') {
      var vb = S.st.b[e.v];
      if (vb) { fx = wx(vb.x); fy = wy(vb.y) - vb.r * unitPx * 1.15; }
    }
    dmgFloat(fx, fy, d, e.s, e.k, heavy);
  }

  /* 🧛 THE DRAIN — the blood a scythe takes, made visible: a burst of big
     crimson orbs that leaves the body that was cut and flies into the
     vampire's own body, a blood thread behind them, and a hard red swallow on
     the vampire when they arrive. The engine's `drain` event is the only
     input (x/y = the body that was cut, s = the side that drinks, d = the HP
     that came back), so the picture is the rule: if nothing is drained,
     nothing flies.

     2026-12-14 v2 — the user: "흡혈 이펙트가 너무 작아서 잘 안 보여. 피를 흡수하는
     이펙트를 키워줘". Every orb is now 2–3x its old radius with a lit halo and
     a trailing suit of smaller drops, the thread they ride is drawn under
     them, and the arrival is a thick dark-red absorb ring with a white core
     instead of a hairline circle — so "피를 빨아먹는다!" reads on a phone at a
     glance. */
  /* 🩸 THE ONE BLOOD PALETTE (2026-12-14 v5 — the user: "천혈과 흡혈 오브 색상을
     ... 밝은 핑크·형광·하얀 백열 테두리 느낌을 모두 제거하고 ... 깊고 묵직한
     검붉은 선혈 톤으로 통일"). Every droplet, orb, thread, jet, splatter and
     ring this character owns is drawn from these five values, so nothing in
     the kit can drift back to the old hot pink / white-hot look:

       deep   #4A0210  near-black clotted blood (rims, cores, the darkest shade)
       wine   #6B0116  wine — the body of a droplet
       blood  #8C0D24  blood red — the lit part of anything
       warm   #A81A33  the only "highlight" allowed: dull, matte, no glow
       rgb    (the same blood red, for the low-alpha washes)

     NOTHING HERE IS WHITE OR PINK, and nothing is drawn in 'lighter' at a high
     alpha: the point of the wash is wet blood, not a warning light. */
  var BLOOD = { deep: '#4A0210', wine: '#6B0116', blood: '#8C0D24', warm: '#A81A33',
                rgb: '140,13,36', deepRgb: '74,2,16', wineRgb: '107,1,22' };
  var DRAIN_RGB = BLOOD.rgb;              // the drain's own thread / orb body

  // 🩸 SPLATTER — droplets thrown off a point, in DESIGN px (world x/y in), each
  // one a small dark-blood bead with its own gravity, so a splash arcs and
  // falls instead of hanging in the air. `nx/ny` is the direction the burst is
  // travelling (the jet's own line, mirrored for a wall), `spread` its fan.
  function bloodSplat(wx0, wy0, nx, ny, n, spd, spread) {
    var x = wx(wx0), y = wy(wy0);
    var m = Math.sqrt(nx * nx + ny * ny) || 1;
    var base = Math.atan2(ny / m, nx / m);
    var fan = spread === undefined ? 2.3 : spread;
    for (var i = 0; i < n; i++) {
      var a = base + (Math.random() - 0.5) * fan;
      var v = (spd || 200) * (0.35 + Math.random() * 0.95);
      S.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
                     life: 0.26 + Math.random() * 0.34, max: 0.62,
                     col: (i % 3 === 0) ? BLOOD.warm : ((i % 3 === 1) ? BLOOD.blood : BLOOD.wine),
                     r: 2.3 + Math.random() * 3.4, g: 660, st: (i % 2) });
    }
    if (S.parts.length > 210) S.parts.splice(0, S.parts.length - 210);
  }

  // 🩸 the far end of the jet — the WALL. Droplets burst BACK off the stone (and
  // a few to each side), then fall, so a stream sweeping across the arena keeps
  // leaving fresh spatter wherever its end currently sits.
  function bloodWallSplat(e) {
    tfxOn(e.s);
    var a = e.a === undefined ? 0 : e.a;
    var bx = -Math.cos(a), by = -Math.sin(a);      // straight back down the jet
    var sx = -by, sy = bx;                         // across it
    bloodSplat(e.x, e.y, bx, by, 10, 250, 1.5);
    bloodSplat(e.x, e.y, sx, sy, 4, 175, 1.1);
    bloodSplat(e.x, e.y, -sx, -sy, 4, 175, 1.1);
    ring(e.x, e.y, BLOOD.wine, 2.0);
    tfxOff();
  }

  // 🩸 one TICK of the jet on a body — light on purpose (ten land in a cast):
  // droplets thrown off the entry point along the flow, and a thin dark ring.
  function bloodHitFx(e) {
    tfxOn(e.s);
    var n = hitNormal(e);
    var hx = wx(e.x), hy = wy(e.y);
    bloodSplat(e.x, e.y, -n.x, -n.y, 9, 250, 1.9);
    ring(e.x, e.y, BLOOD.blood, 1.7);
    // 🧛 EVERY TICK LANDS (2026-12-14, the user: "그리고 다단히트마다 타격감
    // 적용시켜야해 알지?") — a tick every 0.07 s is a HIT, not a stain. Each one
    // now carries the same reactions a swing's blow does, at the size a 0.07 s
    // cadence can hold:
    //   · the struck body PRESSES along the jet's line and rings itself out
    //     (recoilHit — the squash/wobble a swing writes, at a third of its
    //     travel, so 21 in a row read as a body being rattled, never as a
    //     wobble stuck open), and its face drops to the x_x `hit` face off the
    //     white flash the engine already stamps on it every tick;
    //   · a hard white spark pops at the entry point with a thin white ring, so
    //     the eye catches the tick itself instead of one continuous blur;
    //   · the camera takes a short FINE buzz (fineShake), never a punch — a
    //     punch every 0.07 s would judder the whole screen.
    // NO HIT-STOP rides a tick: a freeze on each of 21 ticks would chop the
    // 1.50 s stream into stutters, so the flow is kept whole and the punch is
    // carried by the body, the sparks and the buzz (the user's own condition).
    recoilHit(e.v, n, 0.075);
    fineShake(0.75);
    sparkCone(hx, hy, n.x, n.y, 5, '#fff1f3', 155, 0.75);
    sparkCone(hx, hy, -n.x, -n.y, 3, BLOOD.warm, 95, 1.4);
    ring(e.x, e.y, '#ffffff', 0.8);
    tfxOff();
  }
  function drainFx(e) {
    if (!(e.d > 0)) return;
    tfxOn(e.s);
    var big = e.d > 5.4 ? 1 : 0;
    var n = Math.max(6, Math.min(14, Math.round(4 + e.d * 1.7)));
    S.drains.push({ x0: e.x, y0: e.y, side: e.s, t: 0, n: n, d: e.d, big: big });
    if (S.drains.length > 40) S.drains.shift();
    // the bite itself: a hot ring where the blood left the body
    ring(e.x, e.y, BLOOD.blood, 1.6 + Math.min(2.8, e.d * 0.24));
    ring(e.x, e.y, BLOOD.wine, 0.7 + Math.min(1.4, e.d * 0.12));
    var hb = S.st.b[e.s];
    if (hb) hb._drainGlow = 1;
    tfxOff();
  }

  function drawDrainFx() {
    if (!S.drains.length || !S.st) return;
    var i, k, d, hb, tx, ty;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (i = 0; i < S.drains.length; i++) {
      d = S.drains[i];
      tfxOn(d.side);
      hb = S.st.b[d.side];
      if (!hb) continue;
      tx = wx(hb.x); ty = wy(hb.y);
      var x0 = wx(d.x0), y0 = wy(d.y0);
      var dx = tx - x0, dy = ty - y0;
      var L = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / L, ny = dx / L;
      var scale = d.big ? 1.55 : 1.15;
      var fade = Math.max(0, 1 - d.t / 0.55);

      // ① THE BLOOD THREAD — the line the whole drop rides: a wide dark red
      // beam that thins as the burst ages, with a hot core on top of it
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0 + nx * 9, y0 + ny * 9);
      ctx.quadraticCurveTo((x0 + tx) / 2 + nx * 26, (y0 + ty) / 2 + ny * 26, tx, ty);
      ctx.strokeStyle = 'rgba(' + DRAIN_RGB + ',' + (0.30 * fade).toFixed(3) + ')';
      ctx.lineWidth = 17 * scale * (0.55 + 0.45 * fade);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(164,22,44,' + (0.46 * fade).toFixed(3) + ')';
      ctx.lineWidth = 7 * scale * (0.5 + 0.5 * fade);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(176,44,62,' + (0.26 * fade).toFixed(3) + ')';
      ctx.lineWidth = 2.2 * scale;
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';

      for (k = 0; k < d.n; k++) {
        var lag = k * 0.040;
        var f = (d.t - lag) / 0.30;
        if (f <= 0) continue;
        if (f > 1) f = 1;
        var e2 = f * f * (3 - 2 * f);                 // smooth in, smooth out
        var arc = Math.sin(Math.PI * f) * (24 + 13 * Math.sin(k * 2.1));
        var side = (k % 2 ? 1 : -1) * 0.62;
        var px = x0 + dx * e2 + nx * arc * side;
        var py = y0 + dy * e2 + ny * arc * side;
        // 2–3x the old radius, biggest on the lead drops
        var rr = (11.5 - 5.2 * f) * scale * (1 + 0.26 * (k % 3 === 0));
        // ② THE TAIL — a short suit of drops behind the orb, along its own path
        var pf = Math.max(0, f - 0.10);
        var pe = pf * pf * (3 - 2 * pf);
        var backX = x0 + dx * pe + nx * Math.sin(Math.PI * pf) * (24 + 13 * Math.sin(k * 2.1)) * side;
        var backY = y0 + dy * pe + ny * Math.sin(Math.PI * pf) * (24 + 13 * Math.sin(k * 2.1)) * side;
        ctx.beginPath();
        ctx.moveTo(backX, backY);
        ctx.lineTo(px, py);
        ctx.strokeStyle = 'rgba(' + DRAIN_RGB + ',' + (0.42 * (1 - f * 0.6)).toFixed(3) + ')';
        ctx.lineWidth = rr * 1.05;
        ctx.lineCap = 'round';
        ctx.stroke();
        // ③ THE ORB — a lit halo, a deep body, a wet highlight
        ctx.beginPath();
        ctx.arc(px, py, rr * 1.85, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + DRAIN_RGB + ',' + (0.26 * (1 - f * 0.45)).toFixed(3) + ')';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, rr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(154,16,38,' + (0.97 - 0.28 * f).toFixed(3) + ')';
        ctx.fill();
        ctx.strokeStyle = 'rgba(184,36,58,' + (0.80 - 0.4 * f).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.3, rr * 0.22);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px - rr * 0.28, py - rr * 0.30, rr * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(186,62,76,' + (0.80 - 0.30 * f).toFixed(3) + ')';
        ctx.fill();
      }

      // ④ THE SWALLOW — the vampire takes it: a thick dark-red absorb ring
      // travelling in, a white flash on the body and a small crown of drops
      if (d.t > 0.22) {
        var g = (d.t - 0.22) / 0.34;
        if (g < 1) {
          var br = hb.r * unitPx;
          var R = br * (1.10 + 0.85 * g);
          ctx.beginPath();
          ctx.arc(tx, ty, R, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(136,8,38,' + (0.85 * (1 - g)).toFixed(3) + ')';
          ctx.lineWidth = 9 * (1 - g * 0.45);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(tx, ty, R * 0.97, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(150,16,38,' + (0.75 * (1 - g)).toFixed(3) + ')';
          ctx.lineWidth = 4.4 * (1 - g * 0.4);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(tx, ty, br * (1.02 + 0.16 * g), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(150,30,46,' + (0.26 * (1 - g)).toFixed(3) + ')';
          ctx.fill();
          if (g < 0.45) {
            var cg = g / 0.45;
            ctx.beginPath();
            ctx.arc(tx, ty, br * (1.06 + 0.30 * cg), 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(150,36,52,' + (0.62 * (1 - cg)).toFixed(3) + ')';
            ctx.lineWidth = 2.6;
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
    tfxOff();
  }

  /* 🧛 THE SWING ARC — the scythe does not turn, so the edge that reads as an
     attack is the crescent the blade leaves behind: the engine's `vampswing`
     event carries where the sweep starts, where it ends, how far the steel
     reaches and how long the swing takes, and the page draws exactly that arc.

     2026-12-14 v3 — the user: "평타 스윙 각도를 확실히 크게, 이펙트도 시원하게".
     The sweep is 3.80 rad (218°) in the engine, so the same function draws a
     far wider band.

     2026-12-14 v4 — the user: "평타 이펙트에 흰색선이 좀 별로야 파워포인트
     느낌이나". v3's band was one filled crescent with a hard WHITE rim line, a
     white gradient stop on its cutting edge and a white-hot point on the
     steel: three drawn boundaries, which is exactly what made 218° of blood
     read as a PowerPoint shape. All three are gone. The same arc is now laid
     down as overlapping angular slices of a blood gradient that is already
     transparent at both rims, thinning out at its tail and ahead of the steel,
     with two thin crimson streams running round inside it, drops flung off the
     edge on their own clock and a crimson bloom where the steel is cutting.
     Nothing in the picture is stroked in white or bounded by a line: the shape
     dissolves into the floor. Every angle still comes from the event's own
     numbers — the picture can never claim an arc the hit test did not sweep. */
  function vampSwingFx(e) {
    S.vswings.push({ x: e.x, y: e.y, s: e.s, a0: e.a0, a1: e.a1, dir: e.dir || 1,
                     aim: e.a, r: e.r || (4.6 + 12), t: 0, life: 0.52,
                     dur: e.dur || 0.20, wind: e.wind || 0.13, arc: e.arc || 3.8,
                     frag: e.x * 3.1 + e.y });
    if (S.vswings.length > 6) S.vswings.shift();
    punch(Math.cos(e.a), Math.sin(e.a), 7.5);
  }

  function drawVampFx() {
    if (!S.st) return;
    var i, k, b, side;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    ctx.lineCap = 'round';

    // the blood wash's own thickness: nothing at the tail, full through the
    // middle, back to nothing at the blade — so the shape ends in points
    // everywhere and never needs a drawn edge or an alpha mask to stop
    function taper(u) {
      var t1 = Math.min(1, u / 0.30), t2 = Math.min(1, (1 - u) / 0.34);
      t1 = t1 * t1 * (3 - 2 * t1); t2 = t2 * t2 * (3 - 2 * t2);
      return t1 * t2;
    }

    // ① THE SWING — the blood the scythe cuts through the air
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < S.vswings.length; i++) {
      var v = S.vswings[i];
      tfxOn(v.s);
      fxGCO(v.s);          // v23.1.1 — BLACK ink (source-over) / SILVER light (lighter)
      // the arc is taken from the engine's own `arc` + `dir`, not re-derived by
      // wrapping the two end angles: a 3.80 rad sweep is wider than half a turn,
      // and wrapping it would fold it into a 2.48 rad arc pointing the other way
      var delta = (v.dir || 1) * (v.arc || 3.8);
      var dur = v.dur || 0.20;                        // the engine's swingDur
      // the event is pushed on the TRIGGER: the steel spends `wind` cocking back
      // to the arc's start first, so the wash must not run ahead of it (this was
      // the one place the picture and the blade disagreed in v3)
      var wnd = v.wind || 0;
      var fT = v.t - wnd;                             // the SWEEP's own clock
      var p = wnd > 0 ? Math.max(0, Math.min(1, fT / dur)) : Math.min(1, v.t / dur);
      var aNow = v.a0 + delta * p;
      var fade = fT < dur ? 1 : Math.max(0, 1 - (fT - dur) / (v.life - dur));
      if (fade <= 0.01 || p <= 0) continue;
      var cx = wx(v.x), cy = wy(v.y);
      var R = v.r * unitPx;
      var ccw = delta < 0;
      var swept = delta * p;                          // the arc the steel covered
      var Rout = R * 1.02, wmax = R * 0.30, NS = 28;

      // ── THE SLASH — ONE continuous shape, no slices, no seams: a band along
      //    the steel's own radius filled with a blood gradient that is already
      //    transparent at both rims. v4 — the user: "평타 이펙트에 흰색선이 좀
      //    별로야 파워포인트 느낌이나": v3's hard white rim line, its white
      //    gradient stop and the white-hot point on the steel are GONE. What is
      //    left is blood thinning into the floor, so there is no outline to see.
      //    TONE (the same day, the user: "좀더 검붉은 색이 좋겠어"): no hot pink,
      //    no bright vermilion, nothing fluorescent. Every stop is a dark
      //    crimson / wine / clotted blood (45,0,10 -> 176,16,36 at most) and the
      //    wash is laid down OPAQUE-ish over the floor (source-over) instead of
      //    glowing additively, so it reads as wet dark blood rather than light.
      var grd = ctx.createRadialGradient(cx, cy, R * 0.55, cx, cy, Rout);
      grd.addColorStop(0.00, 'rgba(45,0,10,0)');
      grd.addColorStop(0.40, 'rgba(84,0,18,' + (0.34 * fade).toFixed(3) + ')');
      grd.addColorStop(0.64, 'rgba(120,0,26,' + (0.58 * fade).toFixed(3) + ')');
      grd.addColorStop(0.82, 'rgba(158,10,32,' + (0.74 * fade).toFixed(3) + ')');
      grd.addColorStop(0.92, 'rgba(176,16,36,' + (0.52 * fade).toFixed(3) + ')');
      grd.addColorStop(1.00, 'rgba(120,0,24,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = grd;
      ctx.beginPath();
      var j, uu, aa, rr;
      for (j = 0; j <= NS; j++) {
        uu = j / NS; aa = v.a0 + swept * uu;
        var ox = cx + Math.cos(aa) * Rout, oy = cy + Math.sin(aa) * Rout;
        if (j === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
      }
      for (j = NS; j >= 0; j--) {
        uu = j / NS; aa = v.a0 + swept * uu; rr = Rout - wmax * taper(uu);
        ctx.lineTo(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // ── the light the wash throws on the floor: one deep-wine band just
      //    outside the steel's radius (round caps, wide, faint — a tint, not a
      //    line)
      ctx.beginPath();
      ctx.arc(cx, cy, Rout * 1.06, v.a0, aNow, ccw);
      ctx.strokeStyle = 'rgba(96,0,20,' + (0.10 * fade).toFixed(3) + ')';
      ctx.lineWidth = R * 0.24;
      ctx.stroke();

      // ── FLOWING BLOOD — two wide but faint ribbons running round inside the
      //    slash, one behind the other, so the band reads as something moving
      //    past rather than one painted arc
      for (var w = 0; w < 2; w++) {
        var rr2 = Rout * (0.90 - 0.13 * w);
        ctx.beginPath();
        ctx.arc(cx, cy, rr2, v.a0 + swept * (0.22 + 0.16 * w), aNow, ccw);
        ctx.strokeStyle = 'rgba(' + (w ? '150,8,30' : '100,0,22') + ','
          + ((w ? 0.13 : 0.20) * fade).toFixed(3) + ')';
        ctx.lineWidth = R * (w ? 0.05 : 0.07);
        ctx.stroke();
      }

      // ── FLUNG BLOOD — drops thrown off the edge as it passes. Each was
      //    spattered at a different moment of the sweep, so the older it is the
      //    further out it has flown and the fainter it is: positions come from
      //    the swing's own geometry and clock (no dice — a recorded take
      //    repaints identically).
      for (var fq = 0; fq < 11; fq++) {
        var tau = v.t * ((fq + 0.5) / 11);            // this drop's age
        var pp = p - tau / dur;                       // where the steel was then
        if (pp <= 0.05) continue;
        var fa = v.a0 + delta * pp;
        var drift = Math.min(1, tau / 0.30);
        var rad = Rout * (0.92 + 0.34 * drift) * (0.94 + 0.09 * Math.sin(fq * 1.9 + v.frag));
        var dsz = R * (0.010 + 0.013 * Math.abs(Math.sin(fq * 2.31 + v.frag)))
          * (1 - 0.30 * drift);
        var dal = fade * (1 - drift) * 0.70;
        if (dal <= 0.02) continue;
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(fa) * rad, cy + Math.sin(fa) * rad, dsz, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + (fq % 3 === 0 ? '150,8,30' : '98,0,20') + ','
          + dal.toFixed(3) + ')';
        ctx.fill();
        ctx.restore();
      }

      // ── the steel's own light where it is cutting: a crimson bloom that dies
      //    into the floor at its own rim — the v3 white-hot point is gone
      if (p > 0 && p < 1) {
        var bx = cx + Math.cos(aNow) * Rout * 0.92;
        var by = cy + Math.sin(aNow) * Rout * 0.92;
        var g2 = ctx.createRadialGradient(bx, by, 0, bx, by, R * 0.32);
        g2.addColorStop(0.00, 'rgba(180,18,40,' + (0.34 * fade).toFixed(3) + ')');
        g2.addColorStop(0.45, 'rgba(130,4,26,' + (0.20 * fade).toFixed(3) + ')');
        g2.addColorStop(1.00, 'rgba(60,0,14,0)');
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.arc(bx, by, R * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.restore();
    tfxOff();
  }

  /* ⚔️ THE GREATSWORD'S SWING (2026-12-15) — the user's brief: "묵직한 호를
     그리며 휘두르는 스윙 공격 + 한날 대검 참격 이펙트 + 줌 펀치 + 페인트
     스플래터". The engine's `bserkswing` carries where the sweep starts, where
     it ends, how far the steel reaches and how long each phase takes, so the
     page draws exactly the arc the hit test walked — no more and no less.

     The look is a CUT, not a blood wash (the vampire owns that one): a steel
     band that is transparent at both rims and hottest on the blade's own radius,
     a fast hot leading edge that runs with the steel, and a little orange
     shrapnel off the point. Nothing is stroked in a hard white outline — the
     band dissolves into the floor at both edges, which is what keeps 170° of
     arc from reading as clip art.

     The zoom punch and the paint splatter are not repeated here: the blow
     itself already carries both (hitFeel → zoomPunch + paintSplat), so the
     swing's own beat only adds the swing (a heavy shove along the aim). */
  var GS_HOT = '#FFD9A8', GS_STEEL = '#FFE9D2', GS_IRON = '#F04414';

  function gsSwingFx(e) {
    tfxOn(e.s);
    var wnd = e.wind || 0.17, durr = e.dur || 0.26;
    S.bswings.push({ x: e.x, y: e.y, s: e.s, a0: e.a0, a1: e.a1, dir: e.dir || 1,
                     aim: e.a, r: e.r || (4.8 + 12.6), t: 0,
                     // 2026-12-15 — the band lives for the full windup + sweep + a
                     // proportional afterglow (capped so rapid awake swings don't
                     // stack, while slow full-HP swings finish the full 169° arc).
                     life: wnd + durr + Math.min(0.18, durr * 0.55 + 0.05),
                     dur: durr, wind: wnd, arc: e.arc || 2.95,
                     rage: e.rage || 1, awake: e.awake || 0, frag: e.x * 2.7 + e.y * 1.3 });
    if (S.bswings.length > 6) S.bswings.shift();
    punch(Math.cos(e.a), Math.sin(e.a), 9);
    // a heavy blade throws a couple of hot chips off its edge at the start
    var rr = (e.r || 17) * unitPx * 0.94;
    for (var i = 0; i < 5; i++) {
      var aa = (e.a0 || 0) + (e.dir || 1) * (e.arc || 2.95) * (0.10 + i * 0.17);
      spark(wx(e.x) + Math.cos(aa) * rr, wy(e.y) + Math.sin(aa) * rr,
            1, i % 2 ? GS_HOT : GS_IRON, 120);
    }
    tfxOff();
  }

  function drawGSFx() {
    if (!S.bswings.length || !S.st) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var i = 0; i < S.bswings.length; i++) {
      var v = S.bswings[i];
      tfxOn(v.s);
      var delta = (v.dir || 1) * (v.arc || 2.95);
      var dur = v.dur || 0.26, wnd = v.wind || 0;
      var fT = v.t - wnd;                          // the SWEEP's own clock
      if (fT <= 0) continue;
      var g = Math.min(1, fT / dur);
      var p = 1 - Math.pow(1 - g, 3);
      var fadeDur = Math.max(0.02, v.life - wnd - dur);
      var fade = fT < dur ? 1 : Math.max(0, 1 - (fT - dur) / fadeDur);
      if (fade <= 0.02) continue;
      var cx = wx(v.x), cy = wy(v.y), R = v.r * unitPx;
      var swept = delta * p;
      var aNow = v.a0 + swept;
      var Rout = R * 0.99, ccw = delta < 0;
      var NS = 26, j, uu, aa, rr;

      // ① THE CUT — bold warm steel & fiery orange crescent along the full swept arc
      function gsTaper(u) {
        var t1 = Math.min(1, u / 0.22), t2 = Math.min(1, (1 - u) / 0.26);
        return t1 * t1 * (3 - 2 * t1) * t2 * t2 * (3 - 2 * t2);
      }
      var grd = ctx.createRadialGradient(cx, cy, R * 0.54, cx, cy, Rout);
      grd.addColorStop(0.00, 'rgba(110,26,5,0)');
      grd.addColorStop(0.35, 'rgba(200,45,10,' + (0.42 * fade).toFixed(3) + ')');
      grd.addColorStop(0.66, 'rgba(255,92,28,' + (0.68 * fade).toFixed(3) + ')');
      grd.addColorStop(0.86, 'rgba(255,172,78,' + (0.82 * fade).toFixed(3) + ')');
      grd.addColorStop(0.95, 'rgba(255,232,188,' + (0.88 * fade).toFixed(3) + ')');
      grd.addColorStop(1.00, 'rgba(255,140,40,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = grd;
      ctx.beginPath();
      for (j = 0; j <= NS; j++) {
        uu = j / NS; aa = v.a0 + swept * uu;
        var ox = cx + Math.cos(aa) * Rout, oy = cy + Math.sin(aa) * Rout;
        if (j === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
      }
      for (j = NS; j >= 0; j--) {
        uu = j / NS; aa = v.a0 + swept * uu;
        rr = Rout - R * 0.36 * gsTaper(uu);
        ctx.lineTo(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr);
      }
      ctx.closePath();
      ctx.fill();

      // ② SHARP CORE EDGE — tapered bright steel edge inside the outer rim
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,236,196,' + (0.62 * fade).toFixed(3) + ')';
      ctx.beginPath();
      for (j = 0; j <= NS; j++) {
        uu = j / NS; aa = v.a0 + swept * (0.12 + 0.88 * uu);
        var ox2 = cx + Math.cos(aa) * (Rout * 0.965), oy2 = cy + Math.sin(aa) * (Rout * 0.965);
        if (j === 0) ctx.moveTo(ox2, oy2); else ctx.lineTo(ox2, oy2);
      }
      for (j = NS; j >= 0; j--) {
        uu = j / NS; aa = v.a0 + swept * (0.12 + 0.88 * uu);
        var tp2 = Math.min(1, uu / 0.25) * Math.min(1, (1 - uu) / 0.18);
        rr = Rout * 0.965 - R * 0.065 * tp2;
        ctx.lineTo(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr);
      }
      ctx.closePath();
      ctx.fill();

      // ③ CUTTING POINT BLOOM — while the blade is actively sweeping
      if (p < 1) {
        var bx = cx + Math.cos(aNow) * Rout * 0.94;
        var by = cy + Math.sin(aNow) * Rout * 0.94;
        var g2 = ctx.createRadialGradient(bx, by, 0, bx, by, R * 0.24);
        g2.addColorStop(0.00, 'rgba(255,244,218,' + (0.70 * fade).toFixed(3) + ')');
        g2.addColorStop(0.42, 'rgba(255,130,45,' + (0.36 * fade).toFixed(3) + ')');
        g2.addColorStop(1.00, 'rgba(240,68,20,0)');
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.arc(bx, by, R * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    tfxOff();
  }

  /* ⚔️ THE AWAKENED BODY (HP ≤ 20) — PASSIVE ②'s own picture, read straight off
     the engine's `b.awake` flag: a red aura ring breathing around the ball, embers
     lifting off it (berserkFxTick) and the greatsword's rune/edge burning
     (paintGreatsword). Render-only: the engine's threshold (awakeAt 20) is the
     only thing that turns it on, and nothing here touches the simulation. */
  function drawBerserkAura(b, x, y, r) {
    if (!b || !b.ch || b.ch.id !== 'berserker' || !(b.hp > 0)) return;
    var t = S.now;
    // v23.1.0 — 2v2: the aura wears the team's light (BLACK point grey / SILVER glow)
    var baRgb = (S.st && S.st.mode === '2v2') ? fxPal(b.side).rgb : null;
    var baLo = baRgb ? 'rgba(' + baRgb + ',' : 'rgba(255,70,25,';
    var baMid = baRgb ? 'rgba(' + baRgb + ',' : 'rgba(255,84,32,';
    var baHi = baRgb ? 'rgba(' + baRgb + ',' : 'rgba(255,122,61,';
    if (!b.awake) {
      if (b.hp >= 85) return;
      var heat = Math.max(0, Math.min(1, (85 - b.hp) / 64)); // 85 → 21 HP
      var hpulse = 0.5 + 0.5 * Math.sin(t * (3.5 + 3.5 * heat) + b.side * 1.7);
      ctx.save();
      fxGCO(b.side);       // v23.1.1 — BLACK aura = source-over ink / SILVER = lighter
      ctx.beginPath();
      ctx.arc(x, y, r + 1.8, 0, Math.PI * 2);
      ctx.strokeStyle = baLo + ((0.06 + 0.22 * heat) * (0.7 + 0.3 * hpulse)).toFixed(3) + ')';
      ctx.lineWidth = 1.2 + 1.6 * heat;
      ctx.stroke();
      if (heat > 0.45) {
        var ph0 = ((t * (0.45 + 0.3 * heat)) % 1);
        ctx.beginPath();
        ctx.arc(x, y, r * (1.06 + 0.34 * ph0), 0, Math.PI * 2);
        ctx.strokeStyle = baMid + (0.22 * heat * (1 - ph0) * (1 - ph0)).toFixed(3) + ')';
        ctx.lineWidth = 1.0 + 1.6 * (1 - ph0);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    ctx.save();
    fxGCO(b.side);         // v23.1.1 — BLACK aura = source-over ink / SILVER = lighter
    // ③ three rings leaving the body on their own clock (a slow, heavy pulse)
    for (var i = 0; i < 3; i++) {
      var ph = ((t * 0.85 + i / 3) % 1);
      var rr = r * (1.10 + 0.62 * ph);
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.strokeStyle = baMid + (0.44 * (1 - ph) * (1 - ph)).toFixed(3) + ')';
      ctx.lineWidth = 1.2 + 3.4 * (1 - ph);
      ctx.stroke();
    }
    // ④ the hot rim that never leaves
    var pulse = 0.5 + 0.5 * Math.sin(t * 7.5 + b.side * 1.7);
    ctx.beginPath();
    ctx.arc(x, y, r + 2.4, 0, Math.PI * 2);
    ctx.strokeStyle = baHi + (0.16 + 0.24 * pulse).toFixed(3) + ')';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  // the embers — a few per second, thrown upward off the awakened body so the
  // state reads even when the camera is pulled back. One particle every other
  // frame at most, so the pool never floods.
  var gsEmberT = 0;
  function berserkFxTick(dt) {
    if (!S.st) return;
    gsEmberT += dt;
    if (gsEmberT < 0.05) return;
    gsEmberT = 0;
    for (var s = 0; s < nSide(); s++) {
      var b = S.st.b[s];
      if (!b || !b.ch || b.ch.id !== 'berserker' || !(b.hp > 0)) continue;
      if (!b.awake) {
        if (b.hp >= 75) continue;
        var heat = Math.max(0, Math.min(1, (75 - b.hp) / 54));
        if (Math.random() > 0.15 + 0.55 * heat) continue;
      }
      var R = b.r * unitPx;
      tfxOn(s);
      var ang = Math.random() * Math.PI * 2;
      var rad = R * (0.35 + Math.random() * 0.75);
      var px = wx(b.x) + Math.cos(ang) * rad;
      var py = wy(b.y) + Math.sin(ang) * rad;
      S.parts.push({ x: px, y: py, vx: (Math.random() - 0.5) * 26,
                     vy: -34 - Math.random() * 46, life: 0.30 + Math.random() * 0.34,
                     max: 0.64, col: tfxCol(Math.random() < 0.4 ? '#FFC24A' : '#FF7A3D'),
                     r: (b.awake ? 1.5 : 1.0) + Math.random() * (b.awake ? 1.9 : 1.2), g: -26, st: 1 });
      if (S.parts.length > 230) S.parts.splice(0, S.parts.length - 230);
    }
    tfxOff();
  }

  /* ⚔️ SELF IMPALE — the price frame (the engine's `selfstab`). The blade is
     already buried (gsPose), so this is the body's answer to it: a dark blood
     burst out of both the entry and the exit, two rings, a white-hot core at the
     point, the camera's heaviest punch short of a K.O. and the stabbing sample.
     No hit-stop beyond a single heavy frame: the fight must keep running (no
     cut-in, no freeze — the user's own rule for this build). */
  function selfStabFx(e) {
    tfxOn(e.s);
    var b = S.st.b[e.s];
    var cost = e.d || 0;
    var big = 1 + Math.min(1.0, cost / 22);
    var pts = b ? gsImpalePts(b) : { ax: e.x, ay: e.y - 4, bx: e.x, by: e.y + 7 };
    var impA = b ? gsImpaleDir(b) : Math.PI * 0.5;
    var ux = Math.cos(impA), uy = Math.sin(impA);
    // massive 360-degree blood explosion + entry & exit geysers
    bloodSplat(e.x, e.y, 0, -1, 26, 260 * big, 6.28);
    bloodSplat(pts.ax, pts.ay, -ux, -uy, 16, 290 * big, 2.0);
    bloodSplat(pts.bx, pts.by, ux, uy, 18, 270 * big, 2.0);
    // character-colored paint burst on both entry & exit wounds (same style as hit splatter)
    var cx0 = wx(e.x), cy0 = wy(e.y);
    var pR = Math.max(8, (b ? b.r : 4.8) * unitPx);
    paintBurst(cx0, cy0, pR, impA, fxPal(e.s), true);
    paintBurst(cx0, cy0, pR, impA + Math.PI, fxPal(e.s), true);
    // dense crimson splatter droplets bursting outward
    for (var i = 0; i < 24; i++) {
      var ba = Math.random() * Math.PI * 2;
      var sp = (90 + Math.random() * 240) * big;
      S.parts.push({ x: cx0, y: cy0, vx: Math.cos(ba) * sp, vy: Math.sin(ba) * sp - 25,
                     life: 0.34 + Math.random() * 0.34, max: 0.68,
                     col: i % 3 === 0 ? '#FF1F3D' : (i % 3 === 1 ? '#B8001A' : '#6E0010'),
                     r: 2.2 + Math.random() * 3.4, g: 380, st: 1 });
    }
    if (S.parts.length > 260) S.parts.splice(0, S.parts.length - 260);
    ring(e.x, e.y, BLOOD.wine, 3.4 * big);
    ring(e.x, e.y, '#FF1F3D', 2.2 * big);
    ring(e.x, e.y, BLOOD.blood, 1.4 * big);
    var cxp = wx(pts.bx), cyp = wy(pts.by);
    spark(cx0, cy0, 18, '#FF1F3D', 220);
    spark(cxp, cyp, 14, GS_HOT, 200);
    S.hitFlash = 1;
    S.flash = Math.min(0.75, S.flash + 0.28);
    punch(ux, uy, 24);
    zoomPunch(cx0, cy0, ZP_HEAVY);
    S.freeze = Math.max(S.freeze, 0.11);
    if (!S.muted) playSfx('ult_berserker');
    var qb = S.ultSfx[e.s];
    if (qb) qb.fired = true;
    tfxOff();
  }

  /* 🧛 PIERCING BLOOD — 천혈(穿血). The cast's first beat, drawn where the bat
     used to be: the 20 % of HP the engine has ALREADY taken (the `bloodpay`
     event) is compressed into a bead at the muzzle, spinning fast, with the
     veins pulled out of the air around it and a dashed line down the firing
     line. Everything about it is sized by the POWER the cast paid for
     (E.bloodPower — 1.0 = a 100 HP bar's own 20 HP), so a hoarded 150 HP bar
     gathers a visibly fatter bead than a dying one: the size IS the damage. */
  function drawBloodCharge(b, side) {
    var ch = b.ch, t = b.ultT, wind = ch.ultWind || 0;
    if (!(wind > 0) || t > wind + 0.02) return;
    tfxOn(side);
    var k = Math.min(1, t / wind), e = k * k;
    var pw = E.bloodPower ? E.bloodPower(b) : 1;
    var aim = b.ultAim === undefined ? b.ang : b.ultAim;
    var ux = Math.cos(aim), uy = Math.sin(aim);
    var cx = wx(b.x), cy = wy(b.y), r = b.r * unitPx;
    // the bead sits at the muzzle: in front of the body, on the firing line
    var mx = cx + ux * (r * 1.18 + 16 * k), my = cy + uy * (r * 1.18 + 16 * k);
    var br = r * (0.20 + 0.34 * e) * (0.62 + 0.38 * pw);
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();

    // ① the firing line — a thin crimson dashed beam the stream will take
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -S.now * 90;
    ctx.strokeStyle = 'rgba(140,13,36,' + (0.26 + 0.34 * k).toFixed(3) + ')';
    ctx.lineWidth = 1.6 + 1.8 * k * pw;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + ux * 1200, cy + uy * 1200);
    ctx.stroke();
    ctx.restore();

    // ② the veins — 7 threads combed out of the air and sucked into the bead
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = 0; i < 7; i++) {
      var aa = aim + (i - 3) * 0.42 + Math.sin(S.now * 3.1 + i) * 0.16;
      var far = r * (2.5 + 0.6 * Math.sin(S.now * 5 + i * 1.7)) * (1.15 - 0.25 * e);
      var near = br * 0.9;
      var ex = mx - Math.cos(aa) * far, ey = my - Math.sin(aa) * far;
      var qx = (mx + ex) / 2 - Math.sin(aa) * far * 0.30;
      var qy = (my + ey) / 2 + Math.cos(aa) * far * 0.30;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.quadraticCurveTo(qx, qy, mx + Math.cos(aa) * near, my + Math.sin(aa) * near);
      ctx.strokeStyle = 'rgba(159,18,57,' + (0.30 + 0.45 * k).toFixed(3) + ')';
      ctx.lineWidth = 2.4 + 2.0 * k;
      ctx.stroke();
    }

    // ③ the bead — a dark crimson core under pressure, lit at its heart,
    //    with two rings of blood whipping round it
    var glow = ctx.createRadialGradient(mx, my, br * 0.2, mx, my, br * 3.6);
    glow.addColorStop(0, 'rgba(140,13,36,' + (0.30 + 0.30 * k).toFixed(3) + ')');
    glow.addColorStop(0.45, 'rgba(136,8,38,' + (0.22 * k).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(136,8,38,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(mx, my, br * 3.6, 0, Math.PI * 2); ctx.fill();

    ctx.beginPath(); ctx.arc(mx, my, br, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(120,8,34,.96)'; ctx.fill();
    ctx.strokeStyle = 'rgba(168,26,51,.90)';
    ctx.lineWidth = Math.max(1.4, br * 0.16);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(mx - br * 0.26, my - br * 0.28, br * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(150,38,54,.86)'; ctx.fill();

    for (var w = 0; w < 2; w++) {
      var spin = S.now * (9 + 5 * w) * (w ? -1 : 1);
      var rr = br * (1.45 + 0.34 * w);
      ctx.beginPath();
      ctx.arc(mx, my, rr, spin, spin + 2.1);
      ctx.strokeStyle = 'rgba(' + (w ? '160,38,54' : '140,13,36') + ',' + (0.55 + 0.3 * k).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.4, br * (w ? 0.10 : 0.20));
      ctx.stroke();
    }
    // the pressure rings closing IN on the bead (it is being compressed)
    for (var g = 0; g < 2; g++) {
      var gg = ((S.now * 1.7 + g * 0.5) % 1);
      ctx.beginPath();
      ctx.arc(mx, my, br * (3.4 - 2.2 * gg), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(150,16,38,' + (0.42 * (1 - gg)).toFixed(3) + ')';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();
    tfxOff();
  }

  /* ==================================================== 🎲 GAMBLER — DICE FX
     The engine owns every GAMBLER rule (engine.js: chipThrow, chipTick,
     diceArmAll, diceEnd, chipsStep). The page only READS what the engine
     already decided: st.chips are the real chips (the drawn radius, the armed
     flag, the face), and the die drawn over the caster is b.diceVal for the
     active window of b.ultAct. Nothing here writes an engine value. */
  var DICE_NAME = ['', 'BUST', 'SMALL', 'BIG', 'RUSH', 'HOMING', 'JACKPOT!'];
  var DICE_RULE = ['', 'SELF HOMING ONLY', 'CHIP DMG ON', 'CHIP SIZE x2',
                   'CHIP SPEED x2', 'CHIPS HOMING', 'x2 + HOMING + DMG'];

  function diceFaceFx(e) {
    tfxOn(e.s);
    var v = e.v || 0;
    if (v === 1) playSfx('gambler_dice1');
    else if (v === 6) playSfx('gambler_jackpot');
    else playSfx('gambler_dice_mid');
    var b = S.st && S.st.b[e.s];
    var col = v === 1 ? '#FB7185' : '#FDE047';
    if (b) {
      ring(b.x, b.y, col, 5.2);
      ring(b.x, b.y, '#FFFBEB', 2.2);
      spark(wx(b.x), wy(b.y), 14, col, 150);
      zoomPunch(wx(b.x), wy(b.y), v === 6 ? ZP_HEAVY : ZP_LIGHT);
    }
    if (v === 6) {
      S.flash = Math.min(0.62, S.flash + 0.20);
      if (S.freeze < 0.06) S.freeze = 0.06;
      punch(e.s === 0 ? 1 : -1, 0, 14);
    } else if (v === 1) {
      punch(e.s === 0 ? -1 : 1, 0, 8);
    } else {
      punch(e.s === 0 ? 1 : -1, 0, 7);
    }
    tfxOff();
  }

  function handleEvents() {
    var ev = S.st.ev;
    if (!ev.length) return;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      var col = (S.st && S.st.mode === '2v2') ? (e.s >= 2 ? TEAM_SILVER.bright : TEAM_BLACK.bright)
              : (e.s === 0 ? C.left : C.right);   // v23.1.0 — 2v2 team sparks
      if (e.k === 'bounce') {
        if (e.sp && e.sp > 1.2) spark(wx(e.x), wy(e.y), 3, '#9fd8ff', 34);
        bounceSfx(e);                       // 🔊 "통통", half volume + 45 ms gap
      } else if (e.k === 'shoot') {
        spark(wx(e.x), wy(e.y), 3, col, 40);
        ring(e.x, e.y, col, 1.5);
        if (S.now - S.lastSfx > 0.09) { S.lastSfx = S.now; playSfx('shot'); }
      } else if (e.k === 'spawn') {
        ring(e.x, e.y, col, 2);
      } else if (e.k === 'pop') {
        spark(wx(e.x), wy(e.y), 6, col, 70);
        ring(e.x, e.y, col, 2);
      } else if (e.k === 'chip') {
        // a weapon, a bolt or an ability landing on a clone cell is a real hit:
        // it gets the number, the sparks, the shockwave, the freeze and the
        // kick — the same feel a main body gets, in the attacker's colour.
        // 🧛 the one exception is PIERCING BLOOD's tick (kind 'blood'): ten of
        // them land per cast, so a cell it slices gets the same light droplet
        // beat a main body gets, not ten full hit-feels.
        if (e.c === 'blood') bloodHitFx(e);
        else if (e.c === 'ringshred' || e.w === 'saturn') { /* 🪐 SATURN's ring tick: its cut mark comes from the `satring` event */ }
        else if (e.d > 0) chipFeel(e);
        if (e.w === 'spider' && e.d > 0) bossBiteFx(e);   // 🕷️ bite on a cell
      } else if (e.k === 'reflect') {
        reflectStrike(e);
      } else if (e.k === 'drain') {
        // 🧛 a scythe drank: the orbs leave the body that was cut (drainFx)
        drainFx(e);
      } else if (e.k === 'vampswing') {
        // 🧛 the scythe's one arc: the crescent it cuts through the air, drawn
        // from the very angles the engine tested (see drawVampFx)
        vampSwingFx(e);
      } else if (e.k === 'bserkswing') {
        // ⚔️ the greatsword's one arc: the steel band it cuts through the air,
        // drawn from the very angles the engine tested (see drawGSFx)
        gsSwingFx(e);
      } else if (e.k === 'selfstab') {
        // ⚔️ SELF IMPALE's price frame — the blade is in, the bar just dropped
        selfStabFx(e);
      } else if (e.k === 'awake') {
        // ⚔️ PASSIVE ② crossed: the body is over the edge. A red ring, a burst
        // of embers and a short camera beat — the same state the aura keeps on
        // showing for the rest of the fight (drawBerserkAura)
        var awb = S.st.b[e.s];
        if (awb) {
          tfxOn(e.s);
          ring(awb.x, awb.y, '#FF4520', 5.0);
          ring(awb.x, awb.y, '#FFC24A', 2.4);
          spark(wx(awb.x), wy(awb.y), 20, '#FF7A3D', 150);
          tfxOff();
          punch(e.s === 0 ? 1 : -1, 0, 12);
          zoomPunch(wx(awb.x), wy(awb.y), ZP_HEAVY);
          S.flash = Math.min(0.6, S.flash + 0.12);
        }
      } else if (e.k === 'bloodpay') {
        // 🧛 PIERCING BLOOD's price — the HP has ALREADY left the bar in the
        // engine; this is that blood leaving the body: a dark burst thrown
        // outward, a hard crimson ring, a spray of droplets and a red wash on
        // the arena, all sized by what was paid. (No number is printed over the
        // floor: the ball's own HP digits drop by exactly this amount.)
        var pb = S.st.b[e.s];
        var px0 = wx(e.x), py0 = wy(e.y);
        var pa = 1 + Math.min(0.8, (e.d || 0) / 26);
        tfxOn(e.s);
        ring(e.x, e.y, '#5C0114', 3.6 * pa);
        ring(e.x, e.y, BLOOD.blood, 2.0 * pa);
        ring(e.x, e.y, BLOOD.wine, 1.0 * pa);
        for (var pd = 0; pd < 12; pd++) {
          var pda = pd * Math.PI * 2 / 12 + S.now * 0.7;
          var pdr = (pb ? pb.r : 5) * unitPx;
          spark(px0 + Math.cos(pda) * pdr, py0 + Math.sin(pda) * pdr,
                2, pd % 3 ? '#6B0116' : '#8C0D24', 150 * pa);
        }
        tfxOff();
        if (pb) punch(e.s === 0 ? 1 : -1, 0, 9);
        S.flash = Math.min(0.55, S.flash + 0.07);
        // 🩸 the BAR MUST NOT JUMP (2026-12-14): the engine has already taken
        // the price, so the page holds that amount as a display offset and keeps
        // showing the pre-pay height through the charge. bloodDrainStep spends
        // it down once the jet opens (`bloodbeam`), so the fifth leaves the bar
        // 따다다다 while the blood pours — not in this one frame.
        if (e.d > 0) bloodDrainStart(e.s, e.d, (pb && pb.ch && pb.ch.ultWind) || 0.35);
      } else if (e.k === 'clawswipe') {
        // 🐾 the cut leaves the fist: three steel rake lines with violet tips,
        // stamped on the body the engine actually cut (drawClawSlashes)
        clawSwipeFx(e);
        clawCombo(e.s, e.a);          // 왼손 → (0.12 s) → 오른손, 같은 소리 두 번
      } else if (e.k === 'venom') {
        // one more stack of poison landed: the pill over the victim pops, the
        // venom bubbles up — no hit-stop and no hit sound, it is a status
        venomFx(e);
      } else if (e.k === 'poison') {
        // the DoT's own 0.20 s beat: a few slow bubbles, nothing that reads as
        // a strike (the HP bar is what carries this damage)
        poisonFx(e);
      } else if (e.k === 'ult') {
        if (e.cast) {
          // a character's ultimate starts: name on the arena, a flash, a ring
          var ub = S.st.b[e.s];
          var uc = charOf(e.c);
          if (e.c === 'thorn') {
            // 🦔 the barrier is not announced and does not flash the screen:
            // it is simply ON, and the magenta ring (drawUltFx) says the rest
            if (ub) ring(ub.x, ub.y, '#ff4fd8', 4);
          } else if (e.c === 'boxer') {
            // 🥊 WEAVE DASH fires every 2.0 s: a short strap and a light ring,
            // no big white flash, so the floor is not strobing every other second
            S.ultBanner = { side: e.s, name: uc.ultName || uc.en, t: 0, dur: 0.58, pal: P[e.s], cid: e.c };
            S.ultRing = 1;
            if (ub) {
              ring(ub.x, ub.y, ultCol('boxer', e.s).a, 3.4);
              ring(ub.x, ub.y, ultCol('boxer', e.s).hot, 1.5);
              spark(wx(ub.x), wy(ub.y), 9, ultCol('boxer', e.s).a, 100);
            }
          } else {
            S.ultBanner = { side: e.s, name: uc.ultName || uc.en, t: 0, dur: 1.05, pal: P[e.s], cid: e.c };
            S.ultRing = 1;
            S.flash = Math.min(0.55, S.flash + 0.16);
            if (ub) {
              ring(ub.x, ub.y, fxPal(e.s).main, 5);
              spark(wx(ub.x), wy(ub.y), 18, ultCol(e.c, e.s) ? ultCol(e.c, e.s).a : P[e.s].bright, 130);
            }
          }
          ultCast(e);                       // charge, or the instant voice —
          if (e.c === 'boxer') punch(e.s === 0 ? 1 : -1, 0, 5);
          else if (e.c !== 'thorn') punch(e.s === 0 ? 1 : -1, 0, 11);
        } else {
          // THE ULTIMATE'S OWN BLOW landing — the heaviest hit in the game:
          // the normal hard-hit feel, then the character's own storm on top
          hitFeel(e, true);
          S.hitFlash = 1;                    // 1-2 frame white accent
          if (e.c === 'hammer') {
            // 🔨 THUNDER SMASH — the biggest discharge in the game: a bundle of
            // thick multi-strand bolts tearing out to the arena's rim, wide
            // electric sparks, three shockwaves, a hard flash and the longest
            // stagger any single blow gets (see thunderBurst)
            thunderBurst(e);
          } else if (e.c === 'spear') {
            // 🔱 the crimson lance opening the floor as it goes THROUGH — the
            // full pierce burst (see spearBurst)
            spearBurst(e);
          } else if (e.c === 'sword') {
            // ⚔️ EXCALIBUR's blow — the golden light pillar and the great gold
            // cross (the whole storm lives in excaliburBurst / drawExcal)
            excaliburBurst(e);
          } else if (e.c === 'claw') {
            // 🐾 TOXIC BURST — the poison explosion: a violet cloud, a wide
            // lime claw fan, and the stacks the bite left behind
            clawBurst(e);
          } else if (e.c === 'vampire') {
            // 🧛 WITCH HUNTER — the crimson crescent's blow and the blood link
            vampireBurst(e);
          } else if (e.c === 'bomber') {
            // 💣 DETONATE's aggregate blow — the fire is already on screen: one
            // white-hot ring on the body the stack went off on, plus the heavy
            // number the bar just lost (the fire itself is per-pack)
            var dbe = S.st.b[e.v];
            if (dbe) {
              ring(dbe.x, dbe.y, ultCol('bomber', e.s).hot, 5.0);
              ring(dbe.x, dbe.y, ultCol('bomber', e.s).b, 2.6);
              spark(wx(dbe.x), wy(dbe.y), 18, ultCol('bomber', e.s).a, 190);
            }
          } else if (e.c === 'matador') {
            // 🐂 EL TORO! — the bull's horn blow (or the 10 % self-hit: the
            // same event, s === v): THUNDER SMASH's own storm of rings, sparks
            // and cut mark in the bull's gold and scarlet, with the same
            // hit-stop + 쩌저적 → 쾅 that follows every hammer smash
            matadorBurst(e);
          } else if (e.c === 'rook') {
            // ♜ CROSS SLAM — the landing's blow on a body: the apex storm in the royal
            // indigo point light (rookUltBurst; hitSoundFor rings rook_hit)
            rookUltBurst(e);
          } else {
            ultHitBurst(e);                  // every other ultimate's blow
          }
        }
      } else if (e.k === 'bombthrow') {
        // 💣 a C4 pack leaves the hand: a small muzzle puff in its own direction
        // (the pack itself is drawn from the engine's list, never from here)
        sparkCone(wx(e.x), wy(e.y), Math.cos(e.a || 0), Math.sin(e.a || 0), 3,
                  (P[e.s] || PAL.bomber).bright, 70, 0.8);
      } else if (e.k === 'bombwall') {
        // 💣 the pack missed the body and latched onto the wall
        bombWallFx(e);
      } else if (e.k === 'detonate') {
        // 💣 DETONATE — the frame the remote's click has been waiting for: every
        // stuck pack goes off together. The blast's own voice rings here (ONE
        // clip for the whole stack, however many packs are on screen), the
        // arena takes the hardest flash a cast can give it, and the clock stops
        // for a beat so the fire is seen before the fight moves again.
        var dbt = S.st.b[e.s];
        if (e.n > 0) {
          playSfx('boom_bomber', dbt ? { x: dbt.x, y: dbt.y } : undefined);
          S.flash = Math.min(0.88, S.flash + 0.30);
          S.hitFlash = 1;
          if (S.freeze < 0.085) S.freeze = 0.085;
          if (dbt) {
            ring(dbt.x, dbt.y, ultCol('bomber', e.s).a, 6);
            ring(dbt.x, dbt.y, ultCol('bomber', e.s).hot, 2.2);
            punch(e.s === 0 ? 1 : -1, 0, 20);
            fineShake(2.6);
          }
          zoomPunch(wx(dbt ? dbt.x : 0), wy(dbt ? dbt.y : 0), ZP_HEAVY);
        }
        var dvt = foeBody(e.s);
        if (dvt) zoomPunch(wx(dvt.x), wy(dvt.y), ZP_HEAVY);
      } else if (e.k === 'bombblast') {
        // 💣 one pack's own fire (see bombBlastFx): no sound, no hit-stop
        bombBlastFx(e);
      } else if (e.k === 'ultstrike') {
        // the smash leaves the wind-up: a floor-cracking pulse at the head (the
        // branch lightning itself is reserved for the IMPACT, so the burst that
        // matters is never split across two places)
        var hb = S.st.b[e.s];
        if (!hb || ultVis(hb)) {        // 🥊 a stunned cast leaves no smash pulse
          ultStrike(e);                       // 🔨 THUNDER SMASH
          if (hb && hb.ch.id === 'hammer') {
            var hAng = hb.wep.ang;
            var hx0 = wx(hb.x + Math.cos(hAng) * (hb.r + E.wepLen(hb)));
            var hy0 = wy(hb.y + Math.sin(hAng) * (hb.r + E.wepLen(hb)));
            ring(hb.x, hb.y, ultCol('hammer', e.s).a, 6);
            spark(hx0, hy0, 10, ultCol('hammer', e.s).a, 120);
            S.flash = Math.min(0.7, S.flash + 0.14);
            punch(1, 0.15, 12);
          } else if (hb) {
            S.flash = Math.min(0.7, S.flash + 0.10);
            punch(e.s === 0 ? 0.5 : -0.5, 0.5, 8);
          }
        }
      } else if (e.k === 'ultdash') {
        // 🔱 THE LINE LEAVES — the engine's first frame of the CRIMSON THRUST
        // dash. The page records the origin and cuts the straight crimson wake
        // from there to wherever the ghost is now (drawDashLine); the cast's
        // own voice already rang at the lock-on (ultlock).
        var db = S.st.b[e.s];
        if (!db || ultVis(db)) {        // 🥊 a stunned cast cuts no wake
          S.dashLine[e.s] = { x0: e.x, y0: e.y, a: e.a, t: 0, live: 1 };
          if (db) {
            sparkCone(wx(e.x), wy(e.y), -Math.cos(e.a), -Math.sin(e.a), 16,
                      ultCol('spear', e.s).hot, 320, 1.5);
            ring(e.x, e.y, ultCol('spear', e.s).a, 3);
            punch(Math.cos(e.a), Math.sin(e.a), 18);
            S.flash = Math.min(0.7, S.flash + 0.10);
          }
        }
      } else if (e.k === 'ultwall') {
        // 🔱 the lance reached the wall: one clean cut, not a ricochet. The wake
        // keeps the end it really reached and fades where it stands.
        if (e.c === 'spear' && !stunHidden(S.st.b[e.s])) {
          var dwl = S.dashLine[e.s];
          if (dwl) { dwl.x1 = e.x; dwl.y1 = e.y; dwl.t = 0; }
          sparkCone(wx(e.x), wy(e.y), 0, 0, 14, ultCol('spear', e.s).hot, 300, 6.28);
          ring(e.x, e.y, ultCol('spear', e.s).a, 4);
          ring(e.x, e.y, '#FFFFFF', 2);
          punch(e.s === 0 ? 1 : -1, 0, 11);
          S.freeze = Math.max(S.freeze, 0.03);
        }
      } else if (e.k === 'ultlock') {
        // CRIMSON THRUST has its line: a hard lock-on gleam down the aim
        var sb = S.st.b[e.s];
        if (!sb || ultVis(sb)) {        // 🥊 a stunned charge draws no lock line
          ultStrike(e);                       // 🔱 the lance leaves the charge
          if (sb) {
            ring(sb.x, sb.y, ultCol('spear', e.s).a, 3);
            spark(wx(sb.x), wy(sb.y), 12, ultCol('spear', e.s).hot, 150);
            if (sb.ultAim !== undefined) {
              S.lock = { x: wx(sb.x), y: wy(sb.y), a: sb.ultAim, t: 0, life: 0.40, s: e.s };
            }
          }
        }
      } else if (e.k === 'beam') {
        // the mega laser: one thick ray from the muzzle to the far wall
        S.beams.push({ x: e.x, y: e.y, ang: e.a, side: e.s, t: 0, life: 0.42 });
        if (S.beams.length > 6) S.beams.shift();
        if (!ultStrike(e)) playSfx('shot');   // 🔫 MEGA LASER, not the blaster pew
        S.flash = Math.min(0.7, S.flash + 0.24);
        S.hitFlash = 1;                        // the laser's blow is a highlight
        punch(Math.cos(e.a), Math.sin(e.a), 17);
        if (S.freeze < 0.05) S.freeze = 0.05;
      } else if (e.k === 'bloodbeam') {
        // 🧛 PIERCING BLOOD — the jet OPENS (v5). `e.hw` is one fixed thin
        // half-width (the very number the engine cuts with — the price sets
        // `e.dur`, not the girth), and `e.dur` is how long it will pour. The
        // record stays LIVE for that whole pour: its angle and origin are
        // re-read off the caster every frame, because the stream chases the foe
        // (see the jet's own drawing). Its own voice rings here, and the arena
        // answers with a blood wash and a kick along the line.
        S.bbeams.push({ x: e.x, y: e.y, ang: e.a, side: e.s, t: 0,
                        life: (e.dur || 0.5) + 0.60, dur: e.dur || 0.5, endT: e.dur || 0.5,
                        live: true, hw: e.hw || 1.22, cost: e.cost || 0 });
        if (S.bbeams.length > 4) S.bbeams.shift();
        // 🩸 THE POUR IS WHERE THE BLOOD IS SPENT (2026-12-14): the offset the
        // `bloodpay` frame registered is now bound to this jet's own length, so
        // the bar, the top number and the number under the ball count down in
        // step with the stream and land on the engine's HP as it closes.
        bloodDrainArm(e.s, e.dur || 0);
        // 🧛 THE HANDOVER — on this very frame the charge whistle is cut and the
        // jet's own hiss starts HELD, to be closed when the pour ends (the
        // engine's `e.dur`: 1.50 s at 100 HP, longer overhealed). A failed start
        // (muted, still decoding) falls back to the ordinary one-shot so the
        // strike is never silent.
        var qtf = S.ultSfx[e.s];
        if (qtf && qtf.id === e.c) qtf.fired = true;      // this clip IS the strike
        if (!vampFireOn(e.s, e.dur)) playSfx('ult_vampire');
        var bb2 = S.st.b[e.s];
        if (bb2) {
          var mbx = wx(bb2.x), mby = wy(bb2.y);
          var mbux = Math.cos(e.a), mbuy = Math.sin(e.a);
          var mpx = mbx + mbux * bb2.r * unitPx * 1.05;
          var mpy = mby + mbuy * bb2.r * unitPx * 1.05;
          var mbw = (e.hw || 1.22) * unitPx;
          ring(bb2.x, bb2.y, BLOOD.blood, 3.0);
          ring(bb2.x, bb2.y, BLOOD.wine, 1.8);
          sparkCone(mpx, mpy, mbux, mbuy, 14, BLOOD.blood, 240, 0.8);
          sparkCone(mpx, mpy, mbux, mbuy, 8, BLOOD.deep, 160, 1.4);
          punch(mbux, mbuy, 19);
          S.beamPulse = { x: mpx, y: mpy, a: e.a, hw: mbw, t: 0, bp: 1 };
        }
        S.hitFlash = 1;
        S.flash = Math.min(0.7, S.flash + 0.16);
        // 🧛 2026-12-14 v6 — the OPENING stagger goes 0.05 s → 0.07 s (the
        // user's brief): the jet has to land as a hit and not a hiss. Only the
        // frame the jet opens carries it — each tick that follows (e.k ===
        // 'blood') still gets NO hit-stop at all, or ten of them inside one
        // cast would chop the pour into a stop-start stutter. Page-side only:
        // the engine's clock and every damage number are untouched.
        S.freeze = Math.max(S.freeze, 0.07);
      } else if (e.k === 'bloodwall') {
        // 🧛 the jet's far end is the WALL: the blood it carries bursts off the
        // stone, back along the line and to both sides, once per tick — so the
        // spatter travels with the chasing stream wherever its end sits now
        bloodWallSplat(e);
      } else if (e.k === 'blood') {
        // 🧛 one TICK of the jet landing on a body. Ten of these land inside one
        // cast, so a tick is deliberately light: droplets off the entry point
        // and a shallow dark ring, no hit-stop, no extra sound (the stream's
        // own voice already carries the cast).
        bloodHitFx(e);
      } else if (e.k === 'ultram') {
        // an OVERDRIVE contact: the same hard hit feel, in the ram's colour, plus
        // the extra beat the other ultimates get (rings, a wide spark cone and
        // a slash mark) so a ram that lands reads as a blow, not a nudge
        var ure = { k: 'ult', x: e.x, y: e.y, d: e.d, s: e.s, v: foeIdx(e.s), c: e.c };
        hitFeel(ure, true);
        S.hitFlash = 1;
        ultHitBurst(ure);
      } else if (e.k === 'spikewave') {
        spark(wx(e.x), wy(e.y), 7, P[e.s].bright, 95);
        impactRing(e.x, e.y, 0, -1, fxPal(e.s).main, false);
        sfxImpact({ k: 'ult', x: e.x, y: e.y, d: e.d, s: e.s, v: foeIdx(e.s), c: e.c });
      } else if (e.k === 'ultend') {
        // 🩸 the cast is over: whatever blood was still on the display is
        // settled at once, so the bar and the body can never disagree
        bloodDrainClear(e.s);
        // 🧛 …and a held vampire clip is cut on this very frame (the user's
        // report: the jet kept hissing after a cast that ended early)
        if (e.c === 'vampire') vampSndStop(e.s, 0.03);
      } else if (e.k === 'ko') {
        S.flash = 1;
        // 🧛 the knockout ends the fight: no held vampire clip may outlive it
        vampSndStop(0, 0.06); vampSndStop(1, 0.06);
        var kbi = 1 - (e.s === 0 ? 0 : 1);
        var kb = S.st.b[kbi];
        var kx = kb ? wx(kb.x) : DW / 2, ky = kb ? wy(kb.y) : AR.y + AR.s / 2;
        spark(kx, ky, 26, col, 190);
        sparkCone(kx, ky, 0, -1, 16, '#ffffff', 230, 6.28);
        impactRing(kb ? kb.x : E.W / 2, kb ? kb.y : E.H / 2, 0, -1, '#ffffff', true);
        punch(1, -0.35, 22);
        zoomPunch(kx, ky, ZP_KO);          // 🎥 the knockout: the deepest push
        if (S.freeze < 0.22) S.freeze = 0.22;
        playSfx('crit');
        if (S.st.boss && S.st.boss.kind === 'pyramid' && S.st.winnerTeam === 0)
          playSfx('pyr_death');      // 🔺 the pyramid crumbles
        if (S.st.boss && S.st.boss.kind === 'hollowmoon' && S.st.winnerTeam === 0)
          playSfx('hollow_death');   // 🌑 확정 death_1 rocks tumbling (셋톡 #145)
      } else if (e.k === 'boxerpunch') {
        // 🥊 the engine threw the next punch of the chain: the glove animation
        // (jab, jab, hook, big straight — alternating hands) starts here
        boxerPunchFx(e);
      } else if (e.k === 'boxerjab') {
        // 🥊 hits 1-3 (jab / jab / hook), each its own light blow
        if (e.d > 0) hitFeel(e, false);
      } else if (e.k === 'boxerupper') {
        // 🥊 hit 4, the big-straight finisher: heavy hit-stop, zoom, the
        //    piercing lane and the burst ring
        boxerFinisherHit(e);
      } else if (e.k === 'weave') {
        // 🥊 WEAVE DASH left a line: the ghost trail is drawn from it
        // (drawBoxerFx); `m` 1 = toward the foe, 2 = to the side
        S.boxWeave[e.s] = { t: 0, dur: e.dur || 0.18, x0: e.x, y0: e.y,
                            a: e.a || 0, len: e.d || 0, mode: e.m || 0 };
      } else if (e.k === 'dodge') {
        // 🥊 a blow arrived inside the weave and passed straight through
        ring(e.x, e.y, P[e.s].bright, 1.6);
      } else if (e.k === 'hookswing') {
        // ⛓️ the chain's ordinary attack is thrown: the arc it cuts through the
        // air (and the whip of its links) is drawn from this event's own angles
        hookSwingFx(e);
      } else if (e.k === 'hookthrow') {
        // ⛓️ the chain leaves the hand (its own voice rings here, and the cast's
        // armed charge clip is closed by it)
        hookFireFx(e);
      } else if (e.k === 'hookcatch') {
        // ⛓️ v3 — the head PLANTED in a body: the steel bites, the chain snaps
        // taut (a cell's plant is the same beat; the cast simply ends there)
        hookCatchFx(e);
      } else if (e.k === 'hookmiss') {
        // ⛓️ nothing on the line: the head comes back off the wall
        hookMissFx(e);
      } else if (e.k === 'hookdash') {
        // ⛓️ v3 — THE REEL: the caster is pulled down its own chain. The line and
        // its start are kept for the afterimage trail (drawHookFx)
        hookDashFx(e);
      } else if (e.k === 'hookslash') {
        // ⛓️ v3 — THE CLOSING CUT: the wide scythe arc, the launch and the ringing
        // steel (the body's own blow is the `ult` event on the same frame)
        hookSlashFx(e);
      } else if (e.k === 'hookanchor') {
        // ⚓ ANCHOR SLAM (sample) — the line is driven home: the flash, the
        // floor crack, the dust and rock chips along the WHOLE line
        hookAnchorFx(e);
      } else if (e.k === 'hookarmor') {
        // ⛓️ SUPER ARMOR — the blow lands and the ground does not move: a hard
        // little spark on the body, no haul, no wall
        var hb2 = S.st.b[e.v];
        if (hb2) {
          ring(hb2.x, hb2.y, ultCol('hook', e.s).a, 2.4);
          spark(wx(hb2.x), wy(hb2.y), 10, ultCol('hook', e.s).hot, 150);
          punch(e.s === 0 ? 1 : -1, 0, 8);
        }
      } else if (e.k === 'hookblock') {
        // ⛓️ a SPIKE BARRIER answered the grab: the shield ate it
        ring(e.x, e.y, '#ff4fd8', 3.2);
        ring(e.x, e.y, ultCol('hook', e.s).a, 1.6);
        spark(wx(e.x), wy(e.y), 10, '#ff4fd8', 140);
      } else if (e.k === 'chipthrow') {
        // 🎲 GAMBLER — a 0-dmg chip leaves along the spinning arm: a small puff
        // and the chip's own clip (throttled: ~2.4 throws a second)
        spark(wx(e.x), wy(e.y), 3, e.s === 0 ? C.left : C.right, 46);
        if (S.now - S.lastChipSfx > 0.055) {
          S.lastChipSfx = S.now;
          playSfx('gambler_chip', { x: e.x, y: e.y });
        }
      } else if (e.k === 'chipbounce') {
        // 🎲 a chip kissing a wall — the same clip at a lighter pitch, its own
        // slower throttle so a full floor reads as a clatter under the hits
        if (S.now - S.chipBounceSfx > 0.11) {
          S.chipBounceSfx = S.now;
          playSfx('gambler_chip', { x: e.x, y: e.y }, 0.86);
        }
      } else if (e.k === 'chipexpire') {
        // 🎲 the 16th throw pushed the oldest chip out of the arena
        spark(wx(e.x), wy(e.y), 4, '#94a3b8', 50);
      } else if (e.k === 'chipdmg') {
        // 🎲 an ARMED chip landed on a body (or, on face 1, on its own owner)
        // — its own voice (gambler_chip_hit) rings from hitFeel → sfxImpact;
        // the throw / wall bounce keep gambler_chip
        if (e.d > 0) hitFeel(e, false);
      } else if (e.k === 'dice') {
        // 🎲 DICE ROLL — the activation frame: the face's own voice rings and
        // a gold ring bursts on the caster (the die itself is drawn from the
        // body's own diceVal / diceOn in drawDiceFx)
        diceFaceFx(e);
      } else if (e.k === 'matoswing') {
        // 🐂 MATADOR — the muleta's swing: the cloth leaves its cocked rest
        // over `wind` and snaps through the fan the engine tested (matSwingFx;
        // the whip crack rings on the sweep frame in update)
        matSwingFx(e);
      } else if (e.k === 'ole') {
        // 🐂 the 90 %: the bull's horns graze past the matador — OLÉ!
        oleFx(e);
      } else if (e.k === 'toro') {
        // 🐂 EL TORO! — the bull breaks out of the wall and charges
        toroFireFx(e);
      } else if (e.k === 'torohit') {
        // 🐂 the 10 % self-hit marker — its damage/knock is the `ult` event the
        // same frame carries (matadorBurst reads s === v); nothing extra here
      } else if (e.k === 'satring') {
        // 🪐 SATURN — one RING SHRED tick landed on a body (or a clone cell):
        // the cut mark the renderer draws (drawSaturnTicks) and a few shavings.
        // No hit-stop and no one-shot sound: the held hum loop carries it.
        satRingTickFx(e);
      } else if (e.k === 'satnova') {
        // 🪐 SATURN v13 — SINGULARITY's supernova: the radial shockwave ring
        // pair + white-gold core flash + rim shards the engine's own `ult`
        // blow (pushed on the same frame) rides on. See satNovaFx /
        // drawSatNovas.
        satNovaFx(e);
      } else if (e.k === 'rookdash') {
        // ♜ ROOK — the ACCEL DASH leaves: a puff behind the stone and the trail
        // record the renderer reads off the body itself
        rookDashFx(e);
      } else if (e.k === 'rookwall') {
        // ♜ the dash (or the corridor charge) reached the far wall: shockwave,
        // stone shards, screen shake and the confirmed wall smash (rook_wall)
        rookWallFx(e);
      } else if (e.k === 'rookslam') {
        // ♜ CROSS SLAM — the landing: the four-arm shockwave, its dust, chips
        // and cracks, the hit-stop and the temporary slam voice (rook_wall)
        rookSlamFx(e);
      } else if (e.k === 'webtele') {
        playSfx('whoosh_hook', { x: e.x, y: e.y }, 0.7);
      } else if (e.k === 'webshot') {
        playSfx('boss_web_shot', { x: e.x, y: e.y });   // 🕷️ spit (Spit on Concrete)
      } else if (e.k === 'webbind') {
        playSfx('boss_web_bind', { x: e.x, y: e.y });   // 🕷️ sticky slime crackle
        spark(wx(e.x), wy(e.y), 8, '#ffffff', 60);
      } else if (e.k === 'webfree') {
        spark(wx(e.x), wy(e.y), 6, '#ffffff', 70);
      } else if (e.k === 'brood') {
        playSfx('boss_brood', { x: e.x, y: e.y });      // 🕷️ egg-hatch crackle
        ring(e.x, e.y, '#B9A6E8', 3);
      } else if (e.k === 'pool') {
        // 🕷️ venom gurgle bed (boss_pool, 8.7 s) — HELD (v21.1): the handle is
        // kept in S.poolSnds so stopHeldSfx fades it out on BACK / K.O. / reset
        poolSndsPrune();
        var poolH = sfxHold('boss_pool', 0, false);
        if (poolH) {
          S.poolSnds.push(poolH);
          // keep the pool's world position in the sound log for the MP4 mixer
          var poolRec = S.sounds[S.sounds.length - 1];
          if (poolRec && poolRec.n === 'boss_pool' && e.x !== undefined && e.y !== undefined) {
            poolRec.x = +e.x.toFixed(2); poolRec.y = +e.y.toFixed(2);
          }
        }
      } else if (e.k === 'televanish') {
        playSfx('boss_tele_up', { x: e.x, y: e.y });    // 🕷️ vanish poof (Fire Poof)
      } else if (e.k === 'teleland') {
        // 🕷️ landing = wall smash (확정), EXACTLY ONCE (v9, settok #76):
        // bossShock books one teleland event per victim (e.v set, e.d =
        // damage) and bossCastResolve adds the aggregate (no e.v, e.d =
        // hits) on the same frame — ringing in this branch for every one
        // stacked rook_wall 1+hits times. Only the aggregate rings/rings
        // the shockwave; victim events keep their hit-feel.
        if (e.v === undefined) {
          playSfx('rook_wall', { x: e.x, y: e.y });
          ring(e.x, e.y, '#E11D48', 6);
        }
        if (e.d > 0) hitFeel(e, false);
      } else if (e.k === 'sweep') {
        playSfx('pyr_sweep', { x: e.x, y: e.y });      // 🔺 eerie alien tone (확정 pyr_sweep_2)
      } else if (e.k === 'gaze') {
        playSfx('pyr_gaze', { x: e.x, y: e.y });       // 🔺 metal zap
      } else if (e.k === 'barrage') {
        playSfx('pyr_barrage', { x: e.x, y: e.y });    // 🔺 electric space zap (확정 pyr_barrage_7)
        ring(e.x, e.y, '#FACC15', 4); spark(wx(e.x), wy(e.y), 14, '#FACC15', 160);
      } else if (e.k === 'ring') {
        playSfx('pyr_ring', { x: e.x, y: e.y });       // 🔺 solar ring (확정 pyr_ring_5)
        ring(e.x, e.y, '#FACC15', 4);
      } else if (e.k === 'pillartele') {
        playSfx('pyr_gaze', { x: e.x, y: e.y }, 0.6);   // 🔺 mark lock-on chirp
      } else if (e.k === 'pillar') {
        playSfx('pyr_pillar', { x: e.x, y: e.y });       // 🔺 columns slam (확정 pyr_pillar_4)
        ring(e.x, e.y, '#FACC15', 5);
        S.flash = Math.min(0.5, S.flash + 0.08);
      } else if (e.k === 'orbbounce') {
        spark(wx(e.x), wy(e.y), 9, '#FACC15', 130);      // 🔺 prism shatter burst
        spark(wx(e.x), wy(e.y), 4, '#FFFBEB', 80);
        ring(e.x, e.y, '#FACC15', 2);
      } else if (e.k === 'sweephit' || e.k === 'gazehit' ||
                 e.k === 'barragehit' || e.k === 'pillarhit') {
        if (e.d > 0) { hitFeel(e, false); spark(wx(e.x), wy(e.y), 10, '#FACC15', 140); }
      } else if (e.k === 'tidetele' || e.k === 'pulltele') {
        playSfx('saturn_pull', { x: e.x, y: e.y }, 0.8);   // 🌑 gravity wind-up (existing take)
      } else if (e.k === 'tide') {
        playSfx('hollow_tide', { x: e.x, y: e.y });        // 🌑 확정 tide_1 whoosh (셋톡 #145)
        ring(e.x, e.y, '#A5F3FC', 4);
      } else if (e.k === 'corepull') {
        playSfx('hollow_pull', { x: e.x, y: e.y });        // 🌑 확정 pull_1 scanner whirl (셋톡 #145)
        ring(e.x, e.y, '#A5F3FC', 4);
      } else if (e.k === 'tidefling') {
        hmBoomAt(e);                                        // 🌑 tide burst (터뜨리기) v7: boom 0.08 s after the flash
        playSfx('whoosh_hook', { x: e.x, y: e.y }, 0.75);
        ring(e.x, e.y, '#A5F3FC', 8);
        spark(wx(e.x), wy(e.y), 30, '#A5F3FC', 240);
        S.hmBursts.push({ x: e.x, y: e.y, t0: S.now, col: '165,243,252', big: 0 });
        S.flash = Math.min(0.6, S.flash + 0.12);
      } else if (e.k === 'mortartele') {
        playSfx('pyr_gaze', { x: e.x, y: e.y }, 0.6);
      } else if (e.k === 'mortar') {
        playSfx('boss_web_shot', { x: e.x, y: e.y }, 0.7); // 🌑 crater launch
      } else if (e.k === 'mortarland') {
        playSfx('hollow_mortar', { x: e.x, y: e.y });      // 🌑 확정 mortar_3 bass drum (셋톡 #145)
        ring(e.x, e.y, '#D7DEEB', 3); spark(wx(e.x), wy(e.y), 12, '#D7DEEB', 140);
        hmDustBurst(e.x, e.y);   // 🌑 흙먼지: landing dust cloud + crater stain
      } else if (e.k === 'debrisbreak') {
        playSfx('hit_hammer', { x: e.x, y: e.y });         // 🌑 debris = 망치 평타 재사용 확정 (셋톡 #146)
        spark(wx(e.x), wy(e.y), 16, '#A5F3FC', 170); ring(e.x, e.y, '#A5F3FC', 3);
      } else if (e.k === 'debrischip') {
        spark(wx(e.x), wy(e.y), 6, '#D7DEEB', 110);
      } else if (e.k === 'dronelaser') {
        playSfx('pyr_gaze', { x: e.x, y: e.y });   // 🌑 drone laser reuses pyramid gaze zap
        spark(wx(e.x), wy(e.y), 8, '#22D3EE', 150);
      } else if (e.k === 'dronebreak') {
        playSfx('hit_hammer', { x: e.x, y: e.y });
        spark(wx(e.x), wy(e.y), 16, '#A5F3FC', 170); ring(e.x, e.y, '#A5F3FC', 3);
      } else if (e.k === 'dronechip') {
        spark(wx(e.x), wy(e.y), 6, '#D7DEEB', 110);
      } else if (e.k === 'dronespawn') {
        ring(e.x, e.y, '#22D3EE', 6);
      } else if (e.k === 'geartele') {
        playSfx('tick', { x: e.x, y: e.y }, 0.7);
      } else if (e.k === 'gearsaw') {
        playSfx('hollow_gear', { x: e.x, y: e.y });        // 🌑 확정 gear_2 metal bang (셋톡 #145)
        ring(e.x, e.y, '#FACC15', 4);
      } else if (e.k === 'nova') {
        playSfx('hollow_nova', { x: e.x, y: e.y });        // 🌑 확정 nova_1 firework boom (셋톡 #145)
        hmBoomAt(e);                                        // 🌑 v7: same 쾅 as tidefling (boom 1.35) on the nova burst
        ring(e.x, e.y, '#22D3EE', 10); spark(wx(e.x), wy(e.y), 40, '#A5F3FC', 280);
        S.hmBursts.push({ x: e.x, y: e.y, t0: S.now, col: '34,211,238', big: 1 });
        S.flash = Math.min(0.75, S.flash + 0.22);
      } else if (e.k === 'invtele') {
        playSfx('pyr_seal', { x: e.x, y: e.y }, 0.8);       // 🌑 bell toll (desk-bell take, reused)
      } else if (e.k === 'inversion') {
        playSfx('hollow_inversion', { x: e.x, y: e.y });   // 🌑 확정 inversion_2 eerie tone (셋톡 #145)
        ring(e.x, e.y, '#A5F3FC', 8);
      } else if (e.k === 'hmbell') {
        if (e.d === 0) { playSfx('hollow_phase', { x: e.x, y: e.y }); } // 🌑 확정 phase_2 gong scrape (셋톡 #145)
      } else if (e.k === 'hmwallfx') {
        spark(wx(e.x), wy(e.y), 10, '#FFFFFF', 150);
      } else if (e.k === 'mortarhit' || e.k === 'rockhit' || e.k === 'debrishit' ||
                 e.k === 'gearhit' || e.k === 'novahit' || e.k === 'dronelaser' ||
                 e.k === 'hmwall') {
        if (e.d > 0) { hitFeel(e, false); spark(wx(e.x), wy(e.y), 9, '#A5F3FC', 140); }
      } else if (e.k === 'hmcrack') {
        playSfx('crack', { x: e.x, y: e.y });   // 🌑 shell starts splitting (HP50%)
        spark(wx(e.x), wy(e.y), 16, '#D7DEEB', 140);
      } else if (e.k === 'phase2') {
        // 🕷️🔺 phase 2 has no sound for either boss (연후 님 확정);
        // 🌑 hollow moon v6: transform-complete shockwave — blue ring
        // expanding across the whole map (phaseR 200) with the knock
        if (e.c === 'hollowmoon') {
          if (S.hmBursts) S.hmBursts.push({ x: e.x, y: e.y, t0: S.now, col: '59,130,246', big: 2 });
          spark(wx(e.x), wy(e.y), 30, '#60A5FA', 260);
        } else {
          ring(e.x, e.y, '#E11D48', 8);
          spark(wx(e.x), wy(e.y), 22, '#E11D48', 170);
        }
        S.flash = Math.min(0.6, S.flash + 0.14);
      } else if (e.k === 'phase2hit') {
        if (e.d > 0) hitFeel(e, false);
      } else if (e.k === 'ram' || e.k === 'contact' || e.k === 'clone' ||
                 e.k === 'sword' || e.k === 'dagger' || e.k === 'hammer' ||
                 e.k === 'spear' || e.k === 'bullet' || e.k === 'reflect' ||
                 e.k === 'claw' || e.k === 'berserk' || e.k === 'bomb' ||
                 e.k === 'hook' || e.k === 'matador' || e.k === 'rook' ||
                 e.k === 'chronos' || e.k === 'chronoshr') {
        // ♜ the ROOK dash blow has its own, heavier feel (0.14 s stop, HEAVY
        // zoom, 3.4 px buzz, white accent, indigo impact burst — rookHitFeel);
        // the other 16 kinds keep the shared hitFeel exactly as it was
        if (e.k === 'rook') { if (e.d > 0) rookHitFeel(e); }
        else if (e.d > 0) hitFeel(e, false);
        if (e.k === 'clone') surgeBoost(e);
        if (e.k === 'contact' && e.c === 'spider' && e.d > 0) bossBiteFx(e);   // 🕷️ fangs on the victim
      }
    }
    ev.length = 0;
  }

  /* ---------------------------------------------------------------- update */
  /* ======================================================================
     NO CUT-IN  (2026-12-13, the user's request: "필살기 컷인 제거")
     ----------------------------------------------------------------------
     The DNF-style awakening banner and the half second of stopped time that
     carried it are GONE. A cast now simply begins: the engine steps every
     frame, the ball's own charge light / ring and the cast's voice carry the
     beat, and the strike lands on its own wind-up with no pause in the flow.
     Only the page was touched — engine.js keeps every number and every rule,
     so a seed still ends exactly as the pure simulation ends it.
     The old implementation is in backups/arena-battle-pre-hp-nocutin/.
     ====================================================================== */
  function startMatch(seed) {
    S.seed = (seed === undefined ? S.seed : seed) >>> 0;
    refreshPal();                       // this pair's colours for this match
    if (isMulti()) S.st = E.createMulti(multiCfg(S.seed));
    else if (S.mode === '2v2') S.st = E.create({ mode: '2v2', L: S.team[0], R: S.team[1], seed: S.seed });
    else S.st = E.create({ L: S.L, R: S.R, seed: S.seed });
    var NSIDE = S.st.b.length;
    S.phase = 'count';
    S.count = 3;
    S.countT = 0;
    S.parts.length = 0; S.floats.length = 0; S.rings.length = 0; S.impacts.length = 0;
    S.paint.length = 0; S.paintHalo.length = 0;
    S.trails = [[], []];
    S.bswings.length = 0;                             // ⚔️ a new match, no old arcs
    S.whooshA = [S.st.b[0].wep.ang, S.st.b[1].wep.ang];
    S.hpGhost = S.st.b.map(function (bb) { return bb.maxHp || 100; });
    for (var bd0 = 0; bd0 < nSide(); bd0++) bloodDrainClear(bd0);      // 🩸 a new match, a clean bar
    S.cardKey = [null, null]; S.cardPulse = [0, 0];
    S.flash = 0;
    S.acc = 0; S.freeze = 0; S.sk.amp = 0; S.sk.f = 0; S.sk.ft = 0;
    S.boomArm = false;
    S.chipT = -9; microT = -9;
    for (var ri = 0; ri < nSide(); ri++) {
      if (S.hitrec[ri]) { S.hitrec[ri].t = -9; S.hitrec[ri].mag = 0; }
    }
    S.beams.length = 0; S.ultBanner = null; S.ultRing = 0;
    S.refHits.length = 0; S.barTint = 0;
    S.claws.length = 0; S.venomPulse = [0, 0]; S.venomTint = 0; S.bursts.length = 0;
    S.venomSmoke.length = 0;                                 // 🐾 the cloud clears too
    S.clawArm[0].ang = S.clawArm[1].ang = null;              // the fists re-aim
    S.clawArm[0].t = S.clawArm[1].t = 9;
    S.clawArm[0].aim = S.clawArm[1].aim = 0;
    S.clawArm[0].show = S.clawArm[1].show = 0;
    S.clawArm[0].swing = S.clawArm[1].swing = 0;
    S.clawArm[0].th = [9, 9]; S.clawArm[1].th = [9, 9];      // both fists re-arm
    S.clawArm[0].pend = S.clawArm[1].pend = 0;
    S.clawArm[0].pendT = S.clawArm[1].pendT = 0;             // the fists re-arm
    S.clawArm[0].hand = S.clawArm[1].hand = 0;
    S.ultSfx[0].id = S.ultSfx[1].id = null;
    S.ultSfx[0].fired = S.ultSfx[1].fired = false;   // a new match arms both ults
    S.bolts.length = 0; S.posTrail = [[], []]; S.lock = null;
    S.dashLine[0] = S.dashLine[1] = null;
    S.cuts.length = 0;
    S.excal.length = 0; S.goldTint = 0;
    S.vswings.length = 0; S.bbeams.length = 0; S.beamPulse = null;   // 🧛 a new match, a clean slate
    S.drains.length = 0;
    S.booms.length = 0; S.scorch.length = 0; S.ash.length = 0;   // 💣 no blast survives a new match
    S.stickT = -9;
    S.boxFinisherHits.length = 0; S.boxWeave[0] = S.boxWeave[1] = null;   // 🥊 a new match, clean gloves
    S.hookCracks.length = 0;                                               // ⛓️ a new wall, no old cracks
    S.hookSwings.length = 0;                                               // ⛓️ and no old arcs
    S.hookSlashes.length = 0;                                              // ⛓️ no slash survives a new match
    S.hookTrail[0] = S.hookTrail[1] = null;                                // ⛓️ …and no reel trail
    S.hookAnchors.length = 0; S.hookDust.length = 0; S.hookDebris.length = 0;   // ⚓ a new match, no old slam
    S.hmDust.length = 0; S.hmBursts.length = 0;           // 🌑 no old moon dust/burst survives
    if (S.hmSndQ) S.hmSndQ.length = 0;                    // 🌑 v7: no queued boom survives a new match
    S.matSwings.length = 0; S.matOles.length = 0;                           // 🐂 a new match, clean muleta
    S.rkWalls.length = 0; S.rkQ.t0 = -9; S.rkQ.amp = 0;                    // ♜ a new match, no old wall impact
    S.rkHits.length = 0;                                                    // ♜ no old dash-blow impact
    S.rkSlams.length = 0; S.rkDust.length = 0; S.rkDebris.length = 0; S.rkSlamSeq = 0;   // ♜ no old slam survives
    S.satTicks.length = 0; S.satNovas.length = 0;                             // 🪐 no old shred mark / supernova survives
    for (var ts0 = 0; ts0 < nSide(); ts0++) {
      if (S.toroSnd[ts0]) { sfxStop(S.toroSnd[ts0], 0.02); S.toroSnd[ts0] = null; }
      if (S.rkSlamSnd[ts0]) { sfxStop(S.rkSlamSnd[ts0], 0.02); S.rkSlamSnd[ts0] = null; }
      S.rkSlamSndT[ts0] = -9;
      if (S.tfTickSnd[ts0]) { sfxStop(S.tfTickSnd[ts0], 0.02); S.tfTickSnd[ts0] = null; }
      S.tfTickSndT[ts0] = -9;
      if (S.satRingSnd[ts0]) { sfxStop(S.satRingSnd[ts0], 0.02); S.satRingSnd[ts0] = null; }
      if (S.satPullSnd[ts0]) { sfxStop(S.satPullSnd[ts0], 0.02); S.satPullSnd[ts0] = null; }
    }
    poolSndsPrune();                                          // 🕷️ v21.1 — no old venom pool bed survives a new match
    for (var ps1 = 0; ps1 < S.poolSnds.length; ps1++) sfxStop(S.poolSnds[ps1], 0.02);
    S.poolSnds.length = 0;
    S.boxPunch[0].t = S.boxPunch[1].t = -9;
    S.boxArm[0].init = S.boxArm[1].init = false; S.boxArm[0].ang = S.boxArm[1].ang = null;
    vampSndStop(0, 0.02); vampSndStop(1, 0.02);        // 🧛 no held clip survives a new match
    S.lastSfx = -1e9;
    S.lastChipSfx = -9; S.chipBounceSfx = -9;
    ensureSideState(NSIDE);                       // 2v2: every per-side page array gains slots 2,3
    var si = document.getElementById('seedIn');
    if (si) si.value = S.seed;
    storeSet(KEY.seed, String(S.seed));
  }

  function nextSeed() { return (S.seed + 1) >>> 0; }

  function update(dt) {
    S.now += dt;
    vampSndStep();                       // 🧛 close a held clip the moment its move ends
    toroSndStep();                       // 🐂 the bull's charge clip ends with toroOn
    rkSlamSndStep();                     // ♜ the CROSS SLAM take ends at 2.00 s (1.80 + 0.20 fade) or on death/end/reset
    tfSndStep();                         // ⏳ the TIME FREEZE tick loop ends at 2.00 s (1.80 + 0.20 fade) or on death/end/reset
    satSndStep();                        // 🪐 the ring hum rides satRingOn, the GRAVITY PULL swirl rides the cast
    if (sfxBudget < 9) sfxBudget = Math.min(9, sfxBudget + dt * 14);
    if (S.hintT > 0) S.hintT -= dt;
    for (var cp = 0; cp < nSide(); cp++) {
      if (S.cardPulse[cp] > 0) S.cardPulse[cp] = Math.max(0, S.cardPulse[cp] - dt * 4);
    }

    if (S.phase === 'count') {
      S.countT += dt;
      var tickIndex = 3 - Math.floor(S.countT / 0.65);
      if (tickIndex !== S.count && tickIndex > 0) { S.count = tickIndex; playSfx('tick'); }
      if (S.countT >= 1.95) {
        S.phase = 'fight';
        playSfx(S.mode === 'raid'
          ? (S.bossKind === 'pyramid' ? 'pyr_intro' : S.bossKind === 'hollowmoon' ? 'hollow_intro' : 'boss_intro') // 🌑 확정 intro_1 gong (셋톡 #145)
          : 'go');                   // boss entrance
      }
    } else if (S.phase === 'fight') {
      // hit-stop: the clock for the fighters stands still for a few frames so
      // the blow lands with weight, while the sparks and the camera kick keep
      // moving. Nothing is simulated twice and the match clock is untouched.
      // (No cut-in freeze any more: a cast never stops the world, the fight
      // runs straight through its wind-up and its strike.)
      if (S.freeze > 0) {
        S.freeze -= dt;
        if (S.freeze <= 0) {
          S.freeze = 0;
          if (S.boomArm) {
            S.boomArm = false;
            playSfx('boom');
          }
        }
      } else {
        S.acc = (S.acc || 0) + dt;
        var guard = 0;
        while (S.acc >= DT && guard < 8) { E.step(S.st, DT); S.acc -= DT; guard++; }
        handleEvents();
        toroSndStep();                 // 🐂 the bull may have hit the far wall on this
                                       // very step — close the clip on the same frame
        rkSlamSndStep();               // ♜ the CROSS SLAM take stops at 2.00 s (1.80 + 0.20 fade) or on death/end/reset
        tfSndStep();                   // ⏳ the TIME FREEZE tick loop stops at 2.00 s (1.80 + 0.20 fade) or on death/end/reset
        satSndStep();                  // 🪐 the ring hum opens/closes on the engine's own satRingOn
      }
      if (S.st.over) {
        S.phase = 'over';
        S.overAt = S.now;
        stopHeldSfx(0.05);             // 🕷️ v21.1 — the venom pool bed (and any held clip) fades out on the KO frame
        if (!S.muted) { playSfx('win'); }
        S.flash = 1;
      }
    } else if (S.phase === 'over') {
      if (S.st && E.coastWinner) E.coastWinner(S.st, dt);
      var elOv = S.now - S.overAt;
      if (S.rec && elOv >= 2.0) returnToSelect();   // v6 — back to SELECT FIGHTERS 2 s after K.O.
    }
    hmSndStep();                       // 🌑 v7: ring the queued tide/nova "쾅" once its 0.08 s beat is up

    // ghost hp bars trail the real value — 🩸 read off the DISPLAYED HP
    // (sideHpUI), so the vampire's bar keeps its trail while the price it paid
    // is being burned away instead of dropping a fifth on the `bloodpay` frame
    if (S.st) {
      for (var i = 0; i < nSide(); i++) {
        var hp = sideHpUI(i);
        if (hp < S.hpGhost[i]) S.hpGhost[i] += (hp - S.hpGhost[i]) * Math.min(1, dt * 3.2);
        else S.hpGhost[i] = hp;
      }
    }
    // 🩸 one frame of PIERCING BLOOD's count-down (see bloodDrainStep)
    for (var bdi = 0; bdi < nSide(); bdi++) bloodDrainStep(bdi, dt);
    // ⚔️ the embers of an awakened berserker (drawBerserkAura's particles)
    berserkFxTick(dt);

    // particles
    for (var p = S.parts.length - 1; p >= 0; p--) {
      var q = S.parts[p];
      q.life -= dt;
      if (q.life <= 0) { S.parts.splice(p, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      // 🩸 a droplet that carries its own gravity falls: without this the
      // damped velocity alone would leave every splash hanging in the air
      if (q.g) q.vy += q.g * dt;
      q.vx *= 1 - Math.min(1, dt * 3.6);
      q.vy *= 1 - Math.min(1, dt * (q.g ? 1.5 : 3.6));
    }
    // 🎨 paint: gravity, a little air drag, and it dries away on its own clock
    for (var pa = S.paint.length - 1; pa >= 0; pa--) {
      var pq = S.paint[pa];
      pq.t += dt;
      if (pq.t >= pq.life) { S.paint.splice(pa, 1); continue; }
      pq.vy += pq.g * dt;
      pq.x += pq.vx * dt; pq.y += pq.vy * dt;
      pq.vx *= 1 - Math.min(1, dt * 0.8);
    }
    for (var ph = S.paintHalo.length - 1; ph >= 0; ph--) {
      S.paintHalo[ph].t += dt;
      if (S.paintHalo[ph].t >= S.paintHalo[ph].life) S.paintHalo.splice(ph, 1);
    }
    // ⛓️ the wall's cracks dry away on their own clock
    for (var hc = S.hookCracks.length - 1; hc >= 0; hc--) {
      S.hookCracks[hc].t += dt;
      if (S.hookCracks[hc].t > 1.55) S.hookCracks.splice(hc, 1);
    }
    // ⛓️ …and so do the arcs a swing left in the air
    for (var hw2 = S.hookSwings.length - 1; hw2 >= 0; hw2--) {
      var hsw = S.hookSwings[hw2];
      hsw.t += dt;
      // ⛓️ the swing's air-cut: the steel only leaves the cocking at `wind`, so
      // the whoosh fires on that read (one clip per lap) — live's 09:54 rule
      if (!hsw.whooshed && hsw.t >= (hsw.wind || 0)) {
        hsw.whooshed = true;
        playSfx('whoosh_hook');
      }
      if (hsw.t > hsw.life) S.hookSwings.splice(hw2, 1);
    }
    // 🐂 the muleta's snap: the whip crack (matador_cape, the confirmed CC0 take)
    // rings ONCE when the cloth leaves the cocking (t >= wind) — one per swing,
    // hit or miss — and a little gold snap spark flies off the cloth's tip
    for (var msi = S.matSwings.length - 1; msi >= 0; msi--) {
      var msw = S.matSwings[msi];
      msw.t += dt;
      if (!msw.whooshed && msw.t >= (msw.wind || 0)) {
        msw.whooshed = true;
        playSfx('matador_cape');
        var tipR = (msw.r || 13.4) * unitPx * 0.97;
        tfxOn(msw.s);
        spark(wx(msw.x) + Math.cos(msw.aim || 0) * tipR,
              wy(msw.y) + Math.sin(msw.aim || 0) * tipR, 4, '#F5C542', 150);
        tfxOff();
      }
      if (msw.t > msw.life) S.matSwings.splice(msi, 1);
    }
    for (var moi = S.matOles.length - 1; moi >= 0; moi--) {
      var mol = S.matOles[moi];
      mol.t += dt;
      if (mol.t > mol.life) S.matOles.splice(moi, 1);
    }
    // ♜ the dash's wall-impact records fade on their own clock
    for (var rkc = S.rkWalls.length - 1; rkc >= 0; rkc--) {
      S.rkWalls[rkc].t += dt;
      if (S.rkWalls[rkc].t >= S.rkWalls[rkc].life) S.rkWalls.splice(rkc, 1);
    }
    // ♜ …and the dash blow's own impact records fade on their clock
    for (var rhi = S.rkHits.length - 1; rhi >= 0; rhi--) {
      S.rkHits[rhi].t += dt;
      if (S.rkHits[rhi].t >= S.rkHits[rhi].life) S.rkHits.splice(rhi, 1);
    }
    // ♜ CROSS SLAM — the four-arm ground wave runs from the centre to the
    // walls over ~0.16 s; every station it passes throws its dust puffs and
    // stone chips, and the wall end gets the fat burst. Paint only.
    for (var rwi = S.rkSlams.length - 1; rwi >= 0; rwi--) {
      var rw = S.rkSlams[rwi];
      rw.t += dt;
      if (rw.t >= rw.life) { S.rkSlams.splice(rwi, 1); continue; }
      var rwp = Math.min(1, rw.t / rw.dur);
      var rwf = 1 - Math.pow(1 - rwp, 1.7);
      for (var rai = 0; rai < 4; rai++) {
        var ra = rw.arms[rai];
        var rfront = ra.len * rwf;
        while (ra.next <= ra.n && (ra.next / ra.n) * ra.len <= rfront + 1e-9) {
          var rf = ra.next / ra.n;
          var rd0 = rf * ra.len;
          var rEndK = rf > 0.86 ? 1.35 : 1.0;
          rookSlamBurst(rw.x + ra.ux * rd0, rw.y + ra.uy * rd0,
                        Math.atan2(ra.uy, ra.ux), rEndK,
                        (ra.next % 2 === 0) ? 4 : 3,
                        (ra.next % 2 === 0 || rf > 0.9) ? (rf > 0.9 ? 2 : 1) : 0);
          ra.next++;
        }
        if (rwp >= 1 && !ra.done) {
          ra.done = true;
          rookSlamBurst(rw.x + ra.ux * ra.len, rw.y + ra.uy * ra.len,
                        Math.atan2(ra.uy, ra.ux), 1.4, 6, 2);
        }
      }
    }
    for (var rdi = S.rkDust.length - 1; rdi >= 0; rdi--) {
      var rdp = S.rkDust[rdi];
      rdp.t += dt;
      if (rdp.t >= rdp.life) { S.rkDust.splice(rdi, 1); continue; }
      rdp.x += rdp.vx * dt; rdp.y += rdp.vy * dt;
      var rdg = Math.max(0, 1 - dt * 1.8);
      rdp.vx *= rdg; rdp.vy *= rdg;
    }
    for (var rbi = S.rkDebris.length - 1; rbi >= 0; rbi--) {
      var rdb = S.rkDebris[rbi];
      rdb.t += dt;
      if (rdb.t >= rdb.life) { S.rkDebris.splice(rbi, 1); continue; }
      rdb.vy += rdb.g * dt;
      rdb.x += rdb.vx * dt; rdb.y += rdb.vy * dt;
      rdb.rot += rdb.vr * dt;
    }
    // ⛓️ the closing cut's own wide arc, and the reel's afterimage
    for (var hs2 = S.hookSlashes.length - 1; hs2 >= 0; hs2--) {
      S.hookSlashes[hs2].t += dt;
      if (S.hookSlashes[hs2].t > S.hookSlashes[hs2].life) S.hookSlashes.splice(hs2, 1);
    }
    for (var htI = 0; htI < nSide(); htI++) {
      var ht = S.hookTrail[htI];
      if (!ht) continue;
      ht.t += dt;
      if (ht.t > ht.life) S.hookTrail[htI] = null;
    }
    // ⚓ ANCHOR SLAM (sample): the crack/flash record, the dust clouds and the
    // rock chips each fade on their own clocks (paint only)
    for (var haI = S.hookAnchors.length - 1; haI >= 0; haI--) {
      S.hookAnchors[haI].t += dt;
      if (S.hookAnchors[haI].t > S.hookAnchors[haI].life) S.hookAnchors.splice(haI, 1);
    }
    for (var hdI = S.hookDust.length - 1; hdI >= 0; hdI--) {
      var hdp = S.hookDust[hdI];
      hdp.t += dt;
      if (hdp.t >= hdp.life) { S.hookDust.splice(hdI, 1); continue; }
      hdp.x += hdp.vx * dt; hdp.y += hdp.vy * dt;
      var hdg = Math.max(0, 1 - dt * 1.8);
      hdp.vx *= hdg; hdp.vy *= hdg;
    }
    for (var hbI = S.hookDebris.length - 1; hbI >= 0; hbI--) {
      var hdb = S.hookDebris[hbI];
      hdb.t += dt;
      if (hdb.t >= hdb.life) { S.hookDebris.splice(hbI, 1); continue; }
      hdb.vy += hdb.g * dt;
      hdb.x += hdb.vx * dt; hdb.y += hdb.vy * dt;
      hdb.rot += hdb.vr * dt;
    }
    for (var lk = (S.links || []).length - 1; lk >= 0; lk--) {
      S.links[lk].t += dt;
      if (S.links[lk].t > S.links[lk].life) S.links.splice(lk, 1);
    }
    for (var dr = S.drains.length - 1; dr >= 0; dr--) {
      var dn = S.drains[dr];
      dn.t += dt;
      if (dn.t > 0.58) S.drains.splice(dr, 1);
    }
    // 💣 the Isaac blast burns on its own clock (see isaacBoom/drawBooms), the
    // soot on the mat outlives it by seconds, and the debris falls on its own
    for (var fbi = S.booms.length - 1; fbi >= 0; fbi--) {
      S.booms[fbi].t += dt;
      if (S.booms[fbi].t > S.booms[fbi].life) S.booms.splice(fbi, 1);
    }
    for (var sci = S.scorch.length - 1; sci >= 0; sci--) {
      S.scorch[sci].t += dt;
      if (S.scorch[sci].t > S.scorch[sci].life) S.scorch.splice(sci, 1);
    }
    for (var asi = S.ash.length - 1; asi >= 0; asi--) {
      var ac = S.ash[asi];
      ac.t += dt;
      ac.vy += 210 * dt;                 // the same downward pull, in screen terms
      ac.x += ac.vx * dt;
      ac.y += ac.vy * dt;
      if (ac.t > ac.life) S.ash.splice(asi, 1);
    }
    for (var r = S.rings.length - 1; r >= 0; r--) {
      var g2 = S.rings[r];
      g2.life -= dt;
      if (g2.life <= 0) S.rings.splice(r, 1);
    }
    for (var f = S.floats.length - 1; f >= 0; f--) {
      var fl = S.floats[f];
      fl.t += dt;
      if (fl.t > fl.life) S.floats.splice(f, 1);
    }
    for (var im = S.impacts.length - 1; im >= 0; im--) {
      var ip = S.impacts[im];
      ip.t += dt;
      if (ip.t > ip.life) S.impacts.splice(im, 1);
    }
    if (S.sk.amp > 0.05) {
      S.sk.t += dt;
      S.sk.amp *= Math.max(0, 1 - dt * 6.5);
      if (S.sk.amp < 0.05) S.sk.amp = 0;
    }
    if (S.sk.f > 0.03) {
      S.sk.ft += dt;
      S.sk.f *= Math.max(0, 1 - dt * 9);
      if (S.sk.f < 0.03) S.sk.f = 0;
    }
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 2.6);
    if (S.hitFlash > 0) S.hitFlash = Math.max(0, S.hitFlash - dt * 11);
    if (S.barTint > 0) S.barTint = Math.max(0, S.barTint - dt);
    // 🐾 the claw's own clocks: the fists' clocks, the pill's pop, the violet wash
    for (var vp = 0; vp < nSide(); vp++) {
      if (S.venomPulse[vp] > 0) S.venomPulse[vp] = Math.max(0, S.venomPulse[vp] - dt * 3.4);
    }
    if (S.venomTint > 0) S.venomTint = Math.max(0, S.venomTint - dt);
      clawArmTick(dt);            // where the worn pair points + the swing clock
    boxerArmTick(dt);             // 🥊 the boxers' guard facing
    for (var cw = S.claws.length - 1; cw >= 0; cw--) {
      S.claws[cw].t += dt;
      if (S.claws[cw].t > S.claws[cw].life) S.claws.splice(cw, 1);
    }
    for (var vb = S.bursts.length - 1; vb >= 0; vb--) {
      S.bursts[vb].t += dt;
      if (S.bursts[vb].t > S.bursts[vb].life) S.bursts.splice(vb, 1);
    }
    venomSmokeTick(dt);            // 🐾 the venom cloud's own clock (paint only)
    if (S.ultBanner) {
      // the cast's name strap on the mat's top edge runs its own ~1 s
      S.ultBanner.t += dt;
      if (S.ultBanner.t > S.ultBanner.dur) S.ultBanner = null;
    }
    if (S.ultRing > 0) S.ultRing = Math.max(0, S.ultRing - dt * 1.6);
    for (var bmi = S.beams.length - 1; bmi >= 0; bmi--) {
      S.beams[bmi].t += dt;
      if (S.beams[bmi].t > S.beams[bmi].life) S.beams.splice(bmi, 1);
    }
    // 🧛 PIERCING BLOOD's stream and the pressure pulse at its muzzle
    for (var bbi = S.bbeams.length - 1; bbi >= 0; bbi--) {
      S.bbeams[bbi].t += dt;
      if (S.bbeams[bbi].t > S.bbeams[bbi].life) S.bbeams.splice(bbi, 1);
    }
    if (S.beamPulse) {
      S.beamPulse.t += dt;
      if (S.beamPulse.t > 0.30) S.beamPulse = null;
    }
    // the reflection's hit burst (flash + spike bundle) fades on its own clock
    for (var rhi = S.refHits.length - 1; rhi >= 0; rhi--) {
      S.refHits[rhi].t += dt;
      var rh = S.refHits[rhi];
      if (rh.t > Math.max(rh.life, rh.sl || 0)) S.refHits.splice(rhi, 1);
    }
    // lightning branches and the lock-on gleam fade on their own clocks
    for (var bo = S.bolts.length - 1; bo >= 0; bo--) {
      S.bolts[bo].t += dt;
      if (S.bolts[bo].t > S.bolts[bo].life) S.bolts.splice(bo, 1);
    }
    if (S.lock) {
      var lkb = S.st && S.st.b[S.lock.s];
      // 🥊 STUN CANCEL — the lock line belongs to the charge that was cut
      if (lkb && !ultVis(lkb)) S.lock = null;
      else {
        S.lock.t += dt;
        if (S.lock.t > S.lock.life) S.lock = null;
      }
    }
    // 🔱 the crimson wake's own clock: live while the dash is, then a 0.30 s fade
    for (var dl = 0; dl < nSide(); dl++) {
      var DL = S.dashLine[dl];
      if (!DL) continue;
      var dlb = S.st && S.st.b[dl];
      var dlive = ultVis(dlb) && (dlb.ultT >= ((dlb.ch && dlb.ch.ultWind) || 0)) && dlb.ultDashOn;
      if (dlive) { DL.t = 0; }
      else { DL.t += dt; if (DL.t > 0.30) S.dashLine[dl] = null; }
    }
    // ⚔️ the slash marks fade on their own clock
    for (var cm = S.cuts.length - 1; cm >= 0; cm--) {
      S.cuts[cm].t += dt;
      if (S.cuts[cm].t > S.cuts[cm].life) S.cuts.splice(cm, 1);
    }
    // ⚔️ EXCALIBUR's pillar and cross fade on their own clock (0.32 s)
    for (var xi = S.excal.length - 1; xi >= 0; xi--) {
      S.excal[xi].t += dt;
      if (S.excal[xi].t > S.excal[xi].life) S.excal.splice(xi, 1);
    }
    if (S.goldTint > 0) S.goldTint = Math.max(0, S.goldTint - dt * 1.2);
    // 🥊 the finisher impacts and the weave ghost trails fade on their own clocks
    for (var bup = S.boxFinisherHits.length - 1; bup >= 0; bup--) {
      S.boxFinisherHits[bup].t += dt;
      if (S.boxFinisherHits[bup].t > S.boxFinisherHits[bup].life) S.boxFinisherHits.splice(bup, 1);
    }
    for (var bwg = 0; bwg < nSide(); bwg++) {
      var BWG = S.boxWeave[bwg];
      if (!BWG) continue;
      BWG.t += dt;
      if (BWG.t > BWG.dur + 0.26) S.boxWeave[bwg] = null;
    }

    // weapon trails (tip positions)
    if (S.st && S.phase !== 'count') {
      // 🧛 the scythe's swings and the bat's dive ghosts (render-only records)
      for (var vi = S.vswings.length - 1; vi >= 0; vi--) {
        S.vswings[vi].t += dt;
        if (S.vswings[vi].t > S.vswings[vi].life) S.vswings.splice(vi, 1);
      }
      // ⚔️ and the greatsword's own sweep (gsSwingFx / drawGSFx) on its clock
      for (var bi = S.bswings.length - 1; bi >= 0; bi--) {
        var bsw = S.bswings[bi];
        bsw.t += dt;
        if (!bsw.whooshed && bsw.t >= (bsw.wind || 0)) {
          bsw.whooshed = true;
          playSfx('whoosh_berserker');
        }
        if (bsw.t < (bsw.wind || 0) + (bsw.dur || 0.26) && S.st && S.st.b[bsw.s]) {
          bsw.x = S.st.b[bsw.s].x; bsw.y = S.st.b[bsw.s].y;
        }
        if (bsw.t > bsw.life) S.bswings.splice(bi, 1);
      }
      for (var s2 = 0; s2 < nSide(); s2++) {
        var b = S.st.b[s2], ch = b.ch;
        // 🧹 v17 — a downed fighter (2v2) leaves no wake: drop its history
        if (!(b.hp > 0)) { S.trails[s2].length = 0; S.posTrail[s2].length = 0; continue; }
        // 🥊 STUN CANCEL — a stunned weapon-cast draws no cast weapon, so any
        // ultimate-sized trail history it had laid down is dropped right here
        // (no leftover giant-radius smear; a clean trail once the stun ends).
        if (b.stunT > 0 && STUN_ULT_HIDE[ch.id] && b.ultAct > 0) {
          S.trails[s2].length = 0; S.posTrail[s2].length = 0;
          continue;
        }
        if (!ch.omega) { S.trails[s2].length = 0; }
        else {
          var tipR = b.r + E.wepLen(wepView(b));
          var tr = S.trails[s2];
          tr.push(b.wep.ang, tipR);
          // an ultimate keeps its arc on screen for a full second (~60 frames)
          // so the eye registers the sweep on 60 fps Shorts; a normal swing
          // keeps the short smear it always had. The hammer spins so fast that
          // a full second would close its arc into a ring, so it gets a short one.
          var cap = 26;
          if (ultVis(b)) cap = (ch.id === 'hammer') ? 11 : 62;
          while (tr.length > cap * 2) { tr.shift(); tr.shift(); }
        }
        // the dash streak an ultimate leaves BEHIND ITS BODY (not its tip) —
        // only for the casts that actually DASH: a hammer thrown across the
        // floor by a blow is not a speed trail
        var pt = S.posTrail[s2];
        if (ultVis(b) && (ch.id === 'spear' ||
                             ch.ultKind === 'contact' || ch.ultKind === 'swarm')) {
          pt.push([wx(b.x), wy(b.y)]);
          while (pt.length > 44) pt.shift();
        } else if (pt.length) pt.length = 0;
      }

      // 🔨 WHOOSH — the engine wraps the hammer's angle into 0..2π every frame,
      // so a full turn shows up as the angle jumping backwards. One air-cut per
      // complete rotation, however fast the head is spinning (1x..3x), and
      // nothing at all when muted. Physics untouched: this only reads wep.ang.
      for (var ws = 0; ws < nSide(); ws++) {
        var wb = S.st.b[ws];
        var wa = wb.wep.ang;
        if (wb.ch.id !== 'hammer') { S.whooshA[ws] = wa; continue; }
        if (wa < S.whooshA[ws] - Math.PI) playSfx('whoosh_hammer');
        S.whooshA[ws] = wa;
      }

      // ⚔️ EXCALIBUR: the engine emits no event when the charge turns into the
      // sweep, so the page reads the cast clock it already draws from. One
      // golden slash per cast, the moment the blade starts through its half
      // turn — the same read-only trick as the hammer's whoosh.
      for (var us = 0; us < nSide(); us++) {
        var ub2 = S.st.b[us];
        if (!ultVis(ub2) || ub2.ch.id !== 'sword') continue;
        if (ub2.ultT < (ub2.ch.ultWind || 0)) continue;
        ultStrike({ s: us, c: 'sword' });
      }

      // 🎲 GAMBLER chips — render-only trail history + homing sparks
      chipTrailTick(dt);
    }
  }

  /* ------------------------------------------------------------------ draw */
  function draw() {
    // the frame's own paper, in device space: the band left above the shifted
    // layout must be painted too, or the previous frame would burn into it
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(scalePx, 0, 0, scalePx, 0, YOFF * scalePx);
    // directional camera kick: applied to the floor and the fight, never to
    // the HUD or the cards, so the numbers on screen stay rock steady
    var sx = 0, sy = 0;
    var sk = S.sk;
    if (sk.amp > 0.05) {
      var a = sk.amp * Math.sin(sk.t * 74) * Math.exp(-sk.t * 13);
      sx = sk.dx * a - sk.dy * a * 0.35;
      sy = sk.dy * a + sk.dx * a * 0.35;
    }
    // ④ the fine buzz of the blow itself, on top of the directional kick
    if (sk.f > 0.03) {
      var fa = sk.f * Math.exp(-sk.ft * 26);
      sx += Math.sin(sk.ft * 205 + sk.fp) * fa;
      sy += Math.cos(sk.ft * 168 + sk.fp * 1.7) * fa * 0.8;
    }
    // ♜ THE WALL QUAKE — only a rook's dash crashing into the wall arms it
    // (rookWallFx): a short damped rumble of the whole plate under the kick,
    // so the crash is FELT and not just seen (S.rkQ, ~0.45 s)
    var rkq = S.rkQ;
    if (rkq && rkq.amp > 0.05) {
      var rqt = S.now - rkq.t0;
      if (rqt >= 0 && rqt < 0.60) {
        var rqe = rkq.amp * Math.exp(-rqt * 7.2);
        sx += Math.sin(rqt * 88 + rkq.ph) * rqe;
        sy += Math.cos(rqt * 71 + rkq.ph * 1.7) * rqe * 0.92;
      }
    }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.drawImage(floorCv, 0, 0, DW, DH);
    // 🎥 ZOOM PUNCH (2026-12-14) — the mat is drawn first, at 1.000×, and it
    // stays: its grain, its grid and the arena's own crisp frame are the fixed
    // plate the camera pushes INTO. Everything on the mat is then drawn under
    // one scale about the contact point, clipped to the mat's rectangle taken
    // in unzoomed design space — so the frame keeps its edge, and no spark,
    // blade, body or HP number can ever spill onto the HUD or the cards while
    // the camera is in.
    var zEnv = zoomEnv();
    var zScl = 1 + ZP.mag * zEnv;
    var zoomed = false;
    if (zScl > 1.0005) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      ctx.translate(ZP.x, ZP.y);
      ctx.scale(zScl, zScl);
      ctx.translate(-ZP.x, -ZP.y);
      zoomed = true;
    }
    if (S.st) {
      // the floor dims while an ultimate is winding up, so the cast is the only
      // lit thing in the arena — the "ULTIMATE ACTIVATED" beat, read instantly
      var dm = ultDim();
      if (dm > 0.01) {
        ctx.fillStyle = 'rgba(3,6,11,' + (0.32 * dm).toFixed(3) + ')';
        ctx.fillRect(AR.x, AR.y, AR.s, AR.s);
      }
      drawBarTint();
      drawScorch();         // 💣 the soot every blast left, on the mat, under everything
      drawTimeField();      // ⏳ CHRONOS: the TIME FREEZE blue time field, under the bodies
      drawVenomTint();
      drawVenomBloom();
      drawVenomSmoke(0);   // 🐾 the venom cloud: under the bodies, with the bloom
      drawSaturnRingUnder();  // 🪐 SATURN: the RING SHRED field (double ring), under the bodies
      // a blade next to a wall can reach past it — no opponent can be there,
      // so the weapon and its trail are clipped to the arena edge and never
      // spill over the stat cards underneath
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      drawTrails();
      drawPosTrail();
      drawWeapon();
      drawMatadorFront();    // 🐂 the muleta cloth, under the bodies (clipped to the mat, like a blade)
      ctx.restore();
      drawGSImpale();        // ⚔️ the impaling blade, under the body but never cut by the mat
      drawBossFloor();  // 🕷️ venom pools + pattern telegraphs
      drawClones();
      drawBodies();
      drawBossFx();     // 🕷️ web binds over the bodies
      drawGSFront();         // ⚔️ the swinging blade, over the bodies
      drawHookFront();       // ⛓️ the chain scythe, over the bodies (it lands on them)
      drawChronosFront();    // ⏳ CHRONOS: its two clock hands + centre hub over the body
      drawToroBull();        // 🦬 EL TORO!'s bull, mid-charge (read off b.toroX/Y)
      drawBoxerArms();       // 🥊 the red gloves over the body (HP numbers land on top)
      drawBombs();           // 💣 the C4 packs: in flight, on a body, on a wall
      drawBooms();           // 💣 and the Isaac cluster of the packs that went off
      drawAsh();             // 💣 the chips those blasts threw
      drawChipLockOn();      // 🎲 homing chips' rotating dashed lock-on ring (5·6 enemy / 1 self)
      drawChips();           // 🎲 the gambler's dice poker chips (armed / 0-dmg)
      drawHpLabels();        // 🔢 every HP number, over every body (2026-12-14)
      drawClawArms();        // 🐾 the worn pair of knuckle claws, over the body
      drawBomberRemotes();   // 💣 the detonator remote in the hand, over the body
      drawBullets();
      drawUltFx();
      drawDrainFx();
      drawLinks();
      drawReflectFx();
      drawChampionCrown();   // 👑 defending champion crown — over the greatsword, under the poison pill (render-only, CHAMPION CROWN block)
      drawClawFx();
      drawClawSlashes();
      drawVampFx();          // 🧛 the scythe's swing arc
      drawGSFx();            // ⚔️ the greatsword's swing arc
      drawBoxerFx();         // 🥊 the weave ghosts + the uppercut's rising arc
      drawHookFx();          // ⛓️ the thrown chain, its head and the wall's cracks
      drawDiceFx();          // 🎲 the rolled die + face name over the caster
      drawMatFx();           // 🐂 the muleta's sweep, the EL TORO! line and OLÉ!
      drawRookFx();          // ♜ ROOK's dash speed lines, telegraph, wall cracks
      drawSaturnFx();        // 🪐 SATURN: RING SHRED tick cuts + GRAVITY PULL vortex
      drawChronosFx();       // ⏳ CHRONOS: TIME FREEZE frost rings + caster halo
      drawVenomSmoke(1);     // 🐾 the few puffs that drift in front of the body
    }
    drawParticles();
    drawPaint();
    drawImpacts();
    drawCuts();
    drawExcal();
    drawGoldTint();
    drawHitFlash();
    if (zoomed) ctx.restore();      // 🎥 the camera settles, the frame never moved
    ctx.restore();
    drawHud();
    drawCards();
    drawWatermark();
    drawOverlays();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // The daggers' cyclone: every recorded sample drawn as an arc at that
  // radius, so a fast spin leaves a smooth ribbon instead of a chorded ring.
  function drawDaggerTrail(b, tr, ultra, side) {
    var n = tr.length / 2;
    if (n < 2) return;
    var cx = wx(b.x), cy = wy(b.y);
    // the buffer holds up to five whole turns in a cast, so the arm drawn is
    // chosen by ANGLE behind the blade, not by sample index: a comet arm of
    // ~3.1 rad in a cast (1.6 rad on a normal swing) instead of a closed ring
    var aNew = tr[(n - 1) * 2];
    var win = ultra ? 3.10 : 1.60;
    // v23.1.0 — 2v2: the cyclone wake wears the team's light instead of emerald/cyan
    var dHead = '#22D3EE', dTail = '#34D399';
    if (S.st && S.st.mode === '2v2') { dHead = fxPal(side).bright; dTail = fxPal(side).a; }
    ctx.lineCap = 'round';
    for (var i = 1; i < n; i++) {
      var a0 = tr[(i - 1) * 2], r0 = tr[(i - 1) * 2 + 1];
      var a1 = tr[i * 2], r1 = tr[i * 2 + 1];
      var da = a1 - a0;
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) > 0.55) continue;
      var back = aNew - a1;
      if (back > Math.PI) back -= Math.PI * 2;
      if (back < -Math.PI) back += Math.PI * 2;
      if (back < 0 || back > win) continue;
      var rad = (r0 + r1) * 0.5 * unitPx;
      // six sub-arcs per sample: at a dagger's cast speed one sample is 30°,
      // and a taper drawn in 30° steps reads as beads instead of a ribbon
      var back0 = back + Math.abs(da);
      for (var h = 0; h < 6; h++) {
        var g0 = h / 6, g1 = (h + 1) / 6;
        // 0 at the tail of the arm, 1 at the live edge behind the blade
        var f = 1 - (back0 - Math.abs(da) * (g0 + g1) * 0.5) / win;
        if (f <= 0.01) continue;
        var fm = Math.min(1, f);
        var ta = Math.min(0.52, 0.05 + 0.46 * Math.pow(fm, 1.7)) * (ultra ? 1.05 : 0.70);
        ctx.beginPath();
        ctx.arc(cx, cy, rad, a0 + da * g0, a0 + da * g1 + (da > 0 ? 0.006 : -0.006));
        ctx.strokeStyle = hexA(fm > 0.45 ? dHead : dTail, ta);
        ctx.lineWidth = (0.8 + 3.6 * Math.pow(fm, 1.4)) * (1 + 0.95 * ultra);
        ctx.stroke();
      }
    }
    // close the one-frame gap between the last sample and where the blade is
    // NOW, so the arm's head sits on the tip instead of a step behind it
    var gap = b.wep.ang - aNew;
    if (gap > Math.PI) gap -= Math.PI * 2;
    if (gap < -Math.PI) gap += Math.PI * 2;
    if (Math.abs(gap) < 1.0) {
      ctx.beginPath();
      ctx.arc(cx, cy, (b.r + E.wepLen(b)) * unitPx, aNew, b.wep.ang + (gap > 0 ? 0.006 : -0.006));
      var taH = Math.min(0.52, 0.05 + 0.46) * (ultra ? 1.05 : 0.70);
      ctx.strokeStyle = hexA(dHead, taH);
      ctx.lineWidth = (0.8 + 3.6) * (1 + 0.95 * ultra);
      ctx.stroke();
    }
  }

  // 🥊 STUN CANCEL — RENDER ONLY (2026-12-23). The four weapon-cast fighters
  // (sword / hammer / spear / dagger) keep their cast clock running in the
  // engine while stunned, but weapon() is gated by `stunT` and the blow never
  // lands. The picture follows the same rule: on the very frame a stunned body
  // is hit, its colossal ultimate weapon and cast effects are gone — the
  // Excalibur greatsword, the thunder aura, the crimson lance and the dagger
  // vortex stop being drawn (the resting weapon is drawn in their place).
  // Every other body (stunT <= 0, or any other character) reads exactly what
  // it read before; engine.js is never touched.
  var STUN_ULT_HIDE = { sword: 1, hammer: 1, spear: 1, dagger: 1 };
  function stunHidden(b) {
    return !!(b && b.stunT > 0 && b.ch && STUN_ULT_HIDE[b.ch.id]);
  }
  function ultVis(b) {
    return !!(b && b.ultAct > 0 && !stunHidden(b));
  }
  // Weapon geometry for a body whose cast is hidden: a thin prototype view
  // with the cast fields zeroed, so E.wepParts / E.wepLen describe the RESTING
  // weapon on the engine's own shape and length — nothing is written to `b`.
  function wepView(b) {
    if (!b || !(b.stunT > 0) || !b.ch || !STUN_ULT_HIDE[b.ch.id]) return b;
    var v = Object.create(b);
    v.ultAct = 0; v.ultLen = 0;
    return v;
  }

  function drawTrails() {
    for (var side = 0; side < nSide(); side++) {
      var tr = S.trails[side];
      if (!tr || tr.length < 6) continue;
      var b = S.st.b[side];
      if (!(b.hp > 0)) continue;               // 🧹 v17 — no wake behind a downed body
      var pal = P[side];
      var ut = ultCol(b.ch.id, side);
      var uv = ultVis(b);
      var col = (uv && ut) ? ut.rgb : pal.rgb;
      var ultra = uv ? 1 : 0;
      // the daggers whirl: a straight chord between two samples reads as a
      // jagged polygon, so their wake follows the sampled ARC instead — emerald
      // where it is old and cooling, cyan at the live edge
      if (b.ch.id === 'dagger') {
        drawDaggerTrail(wepView(b), tr, ultra, side);
        continue;
      }
      // CRIMSON THRUST locks its angle and EXCALIBUR draws its own crescent, so
      // their angular smear would only be a straight spoke or a ragged arc;
      // those two carry their motion with the body streak / the crescent
      if (uv && (b.ch.id === 'spear' || b.ch.id === 'sword')) continue;
      var n = tr.length / 2;
      var cx = wx(b.x), cy = wy(b.y);
      ctx.lineCap = 'round';
      for (var i = 1; i < n; i++) {
        var a0 = tr[(i - 1) * 2], r0 = tr[(i - 1) * 2 + 1];
        var a1 = tr[i * 2], r1 = tr[i * 2 + 1];
        var da = a1 - a0;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) > 0.55) continue;   // swept past 2pi, or a teleport
        var f = i / n;
        // an ultimate blade's sweep is a light arc, not a smear: brighter and
        // thicker than the same trail reads on a normal swing
        var ta = 0.50 * f * f * (1 + 1.5 * ultra);
        if (ta > 0.95) ta = 0.95;
        ctx.strokeStyle = 'rgba(' + col + ',' + ta.toFixed(3) + ')';
        ctx.lineWidth = (0.8 + 3.2 * f) * (1 + 1.6 * ultra);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a0) * r0 * unitPx, cy + Math.sin(a0) * r0 * unitPx);
        ctx.lineTo(cx + Math.cos(a1) * r1 * unitPx, cy + Math.sin(a1) * r1 * unitPx);
        ctx.stroke();
      }
    }
  }

  /* ------------------------------------------------------- ultimate show
     Every cast gets the same beat structure so a viewer watching at 60 fps
     can never miss one: a charge (the floor dims, a crisp ring collapses onto
     the caster), the strike (a trail far longer and brighter than any normal
     swing) and the afterglow. The three reworked casts are drawn as their own
     weapons on top of the engine's hit shape (E.wepParts), so what is drawn is
     still exactly what hits. */
  function bladeGeom(b, ang) {
    var cx = wx(b.x), cy = wy(b.y);
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var r = b.r * unitPx;
    var base = b.r * 0.85 * unitPx;
    var L = (b.r + E.wepLen(b)) * unitPx;
    return { cx: cx, cy: cy, ux: ux, uy: uy, px: -uy, py: ux, r: r, base: base,
             x0: cx + ux * base, y0: cy + uy * base,
             x1: cx + ux * L, y1: cy + uy * L };
  }

  function polyPath(pts) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i += 2) {
      var X = wx(pts[i]), Y = wy(pts[i + 1]);
      if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    }
    ctx.closePath();
  }

  function strokePts(pts, col, w) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(0.8, w);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // one jagged polyline between two points (crackle, not a drawn line)
  function jag(x0, y0, x1, y1, col, w) {
    var n = 4, dx = x1 - x0, dy = y1 - y0;
    var L = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / L, ny = dx / L;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (var i = 1; i < n; i++) {
      var f = i / n, off = (Math.random() - 0.5) * L * 0.30;
      ctx.lineTo(x0 + dx * f + nx * off, y0 + dy * f + ny * off);
    }
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  /* ------------------------------------ the two legendary BASE weapons
     The sword and the spear wear their legend even before an ultimate: the
     normal saber is drawn as EXCALIBUR (a swept golden crossguard with royal
     inlay, a royal-blue crest on the ricasso, silver-white steel with a centre
     ridge) and the normal double lance as GÁE BOLG (a deep crimson shaft
     wrapped in thorns, serrated barbed heads on both ends). Both still fill the
     engine's own hit shape (E.wepParts), so the reach you see is the reach
     that bites; only the barbs' saw-teeth overhang the outline by a hair. */
  function excCol(mir) {
    if (mir) return { o: 'rgba(3,6,12,.95)', g0: '#48536C', g1: '#C7D0DE',
                      g2: '#F8FAFC', g3: '#8D99AE', blue: '#7F1D1D',
                      blueHi: '#F87171', deep: '#111827',
                      s0: '#5F6878', s1: '#D5DEEA', s2: '#FFFFFF',
                      edge: 'rgba(226,232,240,.62)', rune: 'rgba(127,29,29,.62)' };
    return { o: 'rgba(3,6,12,.95)', g0: '#7C4A08', g1: '#FACC15',
             g2: '#FFFBEB', g3: '#D97706', blue: '#1E3A8A',
             blueHi: '#60A5FA', deep: '#0B1B45',
             s0: '#8A8069', s1: '#EFE8D4', s2: '#FFFDF4',
             edge: 'rgba(253,230,138,.58)', rune: 'rgba(38,58,102,.55)' };
  }

  // ---- the hilt: a gold crossguard that sweeps toward the point at its ends,
  // a royal inlay groove along it and a knob on each tip. `at` is the distance
  // from the body's centre along the blade, in design px.
  function paintExcGuard(g, at, halfG, u, col) {
    var ux = g.ux, uy = g.uy, px = g.px, py = g.py;
    var bx = g.cx + ux * at, by = g.cy + uy * at;
    function P(s, t) { return [bx + ux * s + px * t, by + uy * s + py * t]; }
    var bow = 0.95 * u, thick = Math.max(2.6, halfG * 0.155);
    var a = P(bow, -halfG), e = P(bow, halfG), c = P(-0.42 * u, 0);
    // the bar itself: dark under-stroke, then gold read across its length
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo(c[0], c[1], e[0], e[1]);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = col.o; ctx.lineWidth = thick + 3.2; ctx.stroke();
    var gg = ctx.createLinearGradient(a[0], a[1], e[0], e[1]);
    gg.addColorStop(0.00, col.g0);
    gg.addColorStop(0.24, col.g1);
    gg.addColorStop(0.50, col.g2);
    gg.addColorStop(0.76, col.g1);
    gg.addColorStop(1.00, col.g0);
    ctx.strokeStyle = gg; ctx.lineWidth = thick; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,251,235,.40)';
    ctx.lineWidth = thick * 0.30; ctx.stroke();
    // the royal inlay: a groove on the blade side of the same sweep
    var a2 = P(bow + thick * 0.55, -halfG * 0.90), e2 = P(bow + thick * 0.55, halfG * 0.90);
    var c2 = P(0.16 * u, 0);
    ctx.beginPath();
    ctx.moveTo(a2[0], a2[1]);
    ctx.quadraticCurveTo(c2[0], c2[1], e2[0], e2[1]);
    ctx.strokeStyle = col.blue; ctx.lineWidth = thick * 0.34; ctx.stroke();
    ctx.strokeStyle = col.blueHi; ctx.lineWidth = thick * 0.12; ctx.stroke();
    // a knob at each tip, so the guard ends in a jewel and not a cut
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      var k = P(bow, halfG * sgn);
      ctx.beginPath(); ctx.arc(k[0], k[1], thick * 0.66, 0, Math.PI * 2);
      ctx.fillStyle = col.o; ctx.fill();
      ctx.beginPath(); ctx.arc(k[0], k[1], thick * 0.52, 0, Math.PI * 2);
      ctx.fillStyle = col.g1; ctx.fill();
      ctx.beginPath(); ctx.arc(k[0] - ux * thick * 0.13, k[1] - uy * thick * 0.13,
                              thick * 0.20, 0, Math.PI * 2);
      ctx.fillStyle = col.g2; ctx.fill();
    }
  }

  // ---- the crest on the ricasso: a royal-blue shield with a gold rim and a
  // gold fleur inside, sitting on the blade just above the guard
  function paintExcCrest(g, at, halfW, hgt, u, col) {
    var ux = g.ux, uy = g.uy, px = g.px, py = g.py;
    function P(s, t) { return [g.cx + ux * (at + s) + px * t, g.cy + uy * (at + s) + py * t]; }
    var pts = [P(0, -halfW * 0.66), P(0, halfW * 0.66), P(hgt * 0.52, halfW),
               P(hgt, 0), P(hgt * 0.52, -halfW)];
    function path() {
      ctx.beginPath();
      for (var i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]); else ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.closePath();
    }
    path();
    ctx.strokeStyle = col.o; ctx.lineWidth = 5.0; ctx.lineJoin = 'round'; ctx.stroke();
    var m0 = P(0, 0), m1 = P(hgt, 0);
    var cg = ctx.createLinearGradient(m0[0], m0[1], m1[0], m1[1]);
    cg.addColorStop(0.00, col.deep);
    cg.addColorStop(0.52, col.blue);
    cg.addColorStop(1.00, col.blue);
    path();
    ctx.fillStyle = cg; ctx.fill();
    ctx.strokeStyle = col.g1; ctx.lineWidth = 1.8; ctx.stroke();
    // the fleur: a slim gold lozenge on a short stem
    var fc = hgt * 0.42, fw = halfW * 0.34, fh = hgt * 0.24;
    var fl = [P(fc - fh, 0), P(fc, fw), P(fc + fh, 0), P(fc, -fw)];
    ctx.beginPath();
    ctx.moveTo(fl[0][0], fl[0][1]);
    for (var j = 1; j < fl.length; j++) ctx.lineTo(fl[j][0], fl[j][1]);
    ctx.closePath();
    ctx.fillStyle = col.g1; ctx.fill();
    var s0 = P(hgt * 0.10, 0), s1 = P(fc - fh * 0.9, 0);
    ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]);
    ctx.strokeStyle = col.g1; ctx.lineWidth = Math.max(1.2, halfW * 0.16); ctx.stroke();
    for (var hy = -1; hy <= 1; hy += 2) {
      var hp = P(fc + fh * 0.55, halfW * 0.62 * hy);
      ctx.beginPath();
      ctx.arc(hp[0], hp[1], Math.max(1.1, halfW * 0.13), 0, Math.PI * 2);
      ctx.fillStyle = col.g1; ctx.fill();
    }
  }

  // ---- ⚔️ the base sword: EXCALIBUR in its scabbarded, unlit state ----------
  function paintExcaliburSword(b, mir) {
    var ang = b.wep.ang;
    var parts = E.wepParts(b, ang);
    if (!parts.length) return;
    var g = bladeGeom(b, ang), u = unitPx, col = excCol(mir);

    // 1 · the steel: the engine's own blade polygon, cold silver-white with a
    // pale-gold rim, so the drawn reach is the biting reach
    var q = parts[0].p;
    polyPath(q);
    ctx.strokeStyle = col.o; ctx.lineWidth = 4.0;
    ctx.lineJoin = 'round'; ctx.stroke();
    var mx = (g.x0 + g.x1) * 0.5, my = (g.y0 + g.y1) * 0.5;
    var hw = 2.10 * u;
    var bg = ctx.createLinearGradient(mx - g.px * hw, my - g.py * hw,
                                      mx + g.px * hw, my + g.py * hw);
    bg.addColorStop(0.00, col.s0);
    bg.addColorStop(0.24, col.s1);
    bg.addColorStop(0.50, col.s2);
    bg.addColorStop(0.76, col.s1);
    bg.addColorStop(1.00, col.s0);
    polyPath(q);
    ctx.fillStyle = bg; ctx.fill();
    polyPath(q);
    ctx.strokeStyle = col.edge; ctx.lineWidth = 1.5; ctx.stroke();

    // 2 · the centre ridge: a shadowed groove either side of a hot white crest,
    // so the steel reads as a double-edged blade and not a painted leaf
    for (var fd = -1; fd <= 1; fd += 2) {
      ctx.beginPath();
      ctx.moveTo(g.x0 + g.ux * 2.4 * u + g.px * 0.62 * u * fd,
                 g.y0 + g.uy * 2.4 * u + g.py * 0.62 * u * fd);
      ctx.lineTo(g.x1 - g.ux * 2.2 * u + g.px * 0.30 * u * fd,
                 g.y1 - g.uy * 2.2 * u + g.py * 0.30 * u * fd);
      ctx.strokeStyle = 'rgba(84,78,60,.20)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(g.x0 + g.ux * 1.9 * u, g.y0 + g.uy * 1.9 * u);
    ctx.lineTo(g.x1 - g.ux * 1.6 * u, g.y1 - g.uy * 1.6 * u);
    ctx.strokeStyle = 'rgba(255,255,255,.70)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 0.9; ctx.stroke();
    // a glint out on the point
    ctx.beginPath();
    ctx.arc(g.x1 - g.ux * 3.2 * u, g.y1 - g.uy * 3.2 * u, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill();

    // 3 · the crest first, then the guard over its foot (so the hilt reads as
    // one piece): royal blue + gold on the base of the blade
    paintExcCrest(g, 5.05 * u, 1.30 * u, 2.55 * u, u, col);
    paintExcGuard(g, 5.15 * u, 4.05 * u, u, col);

    // 4 · a breath of etched runes just above the crest
    ctx.strokeStyle = col.rune;
    ctx.lineWidth = 1.1;
    for (var r = 0; r < 3; r++) {
      var s = (7.95 + r * 0.62) * u, w = (r === 1 ? 0.30 : 0.22) * u;
      var ax = g.cx + g.ux * s, ay = g.cy + g.uy * s;
      ctx.beginPath();
      ctx.moveTo(ax - g.px * w, ay - g.py * w);
      ctx.lineTo(ax + g.ux * 0.16 * u - g.px * w * 0.35, ay + g.uy * 0.16 * u - g.py * w * 0.35);
      ctx.lineTo(ax + g.ux * 0.16 * u + g.px * w * 0.35, ay + g.uy * 0.16 * u + g.py * w * 0.35);
      ctx.lineTo(ax + g.px * w, ay + g.py * w);
      ctx.stroke();
    }
  }

  // ---- 🔱 GÁE BOLG's head: the engine's own head triangle, drawn as a
  // serrated barbed blade (미늘) with two hooks at its base --------------------
  var BARB = [[0.00, 0.26], [0.13, 1.05], [0.31, 0.24], [0.48, 0.58],
              [0.64, 0.14], [1.00, 0.00],
              [0.64, -0.14], [0.48, -0.58], [0.31, -0.24], [0.13, -1.05],
              [0.00, -0.26]];

  function headGeom(p) {
    var ax = (p[0] + p[4]) / 2, ay = (p[1] + p[5]) / 2;
    var dx = p[2] - ax, dy = p[3] - ay;
    var L = Math.sqrt(dx * dx + dy * dy) || 1;
    var hw = Math.sqrt((p[0] - p[4]) * (p[0] - p[4]) + (p[1] - p[5]) * (p[1] - p[5])) / 2;
    return { x: wx(ax), y: wy(ay), ux: dx / L, uy: dy / L,
             hw: hw * unitPx, len: L * unitPx };
  }

  function barbPath(h, grow) {
    var px = -h.uy, py = h.ux;
    ctx.beginPath();
    for (var i = 0; i < BARB.length; i++) {
      var s = BARB[i][0] * h.len, t = BARB[i][1] * h.hw * (grow || 1);
      var X = h.x + h.ux * s + px * t, Y = h.y + h.uy * s + py * t;
      if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    }
    ctx.closePath();
  }

  // ---- 🔱 the base spear: GÁE BOLG, a crimson thorn-wrapped double lance ----
  function paintGaeBolgSpear(b, mir) {
    var blades = b.ch.blades || 1;
    if (!E.wepParts(b, b.wep.ang).length) return;
    var u = unitPx;
    var col = mir ?
      { o: 'rgba(3,6,12,.95)', d: '#334155', m: '#7B8AA3', h: '#CBD5E1',
        hi: '#F1F5F9', hot: '#FFFFFF', thorn: '#475569' } :
      { o: 'rgba(3,6,12,.95)', d: '#4C0519', m: '#991B1B', h: '#DC2626',
        hi: '#FCA5A5', hot: '#FFF1F0', thorn: '#7F1D1D' };

    for (var bi = 0; bi < blades; bi++) {
      var ang = b.wep.ang + bi * Math.PI * 2 / blades;
      var parts = E.wepParts(b, ang);
      var cap = parts[0];
      var ux = Math.cos(ang), uy = Math.sin(ang);
      var px = -uy, py = ux;
      var x0 = wx(cap.x1), y0 = wy(cap.y1);
      var x1 = wx(cap.x2), y1 = wy(cap.y2);
      var sw = Math.max(3.2, cap.r * 2 * u * 1.18);   // shaft diameter

      // 1 · the shaft: deep crimson, dark at the edge and hot along one flank
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.strokeStyle = col.o; ctx.lineWidth = sw + 6.0; ctx.stroke();
      ctx.strokeStyle = col.d; ctx.lineWidth = sw; ctx.stroke();
      ctx.strokeStyle = col.m; ctx.lineWidth = sw * 0.66; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x0 + px * sw * 0.17, y0 + py * sw * 0.17);
      ctx.lineTo(x1 + px * sw * 0.17, y1 + py * sw * 0.17);
      ctx.strokeStyle = col.h; ctx.lineWidth = sw * 0.22; ctx.stroke();
      ctx.strokeStyle = col.hi; ctx.lineWidth = sw * 0.07; ctx.stroke();

      // 2 · thorns: backward barbs twined round the shaft, alternating sides
      var L = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
      var step = 1.55 * u, n = Math.floor((L / u - 1.6) / 1.55);
      for (var ti = 0; ti < n; ti++) {
        var s = (1.05 + ti * 1.55) * u, sg = (ti % 2) ? 1 : -1;
        var cxp = x0 + ux * s, cyp = y0 + uy * s;
        ctx.beginPath();
        ctx.moveTo(cxp + px * sg * sw * 0.22, cyp + py * sg * sw * 0.22);
        ctx.lineTo(cxp + px * sg * sw * 0.95, cyp + py * sg * sw * 0.95);
        ctx.lineTo(cxp - ux * 0.52 * u + px * sg * sw * 0.34,
                   cyp - uy * 0.52 * u + py * sg * sw * 0.34);
        ctx.closePath();
        ctx.fillStyle = col.thorn; ctx.fill();
        ctx.strokeStyle = 'rgba(3,6,12,.75)'; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cxp + px * sg * sw * 0.60, cyp + py * sg * sw * 0.60);
        ctx.lineTo(cxp - ux * 0.34 * u + px * sg * sw * 0.48,
                   cyp - uy * 0.34 * u + py * sg * sw * 0.48);
        ctx.strokeStyle = col.hi; ctx.lineWidth = 0.9; ctx.stroke();
      }

      // 3 · the two heads: serrated, barbed, crimson-steel with a hot point
      for (var i = 1; i < parts.length; i++) {
        var h = headGeom(parts[i].p);
        var hpx = -h.uy, hpy = h.ux;
        barbPath(h);
        ctx.strokeStyle = col.o; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke();
        var tg = ctx.createLinearGradient(h.x, h.y,
                      h.x + h.ux * h.len, h.y + h.uy * h.len);
        tg.addColorStop(0.00, col.d);
        tg.addColorStop(0.36, col.m);
        tg.addColorStop(0.72, col.h);
        tg.addColorStop(1.00, col.hot);
        barbPath(h);
        ctx.fillStyle = tg; ctx.fill();
        barbPath(h);
        ctx.strokeStyle = col.hi; ctx.lineWidth = 1.2; ctx.stroke();
        // the socket: a bound collar where the head sits on the shaft
        ctx.beginPath();
        ctx.moveTo(h.x - hpx * h.hw * 0.58, h.y - hpy * h.hw * 0.58);
        ctx.lineTo(h.x + hpx * h.hw * 0.58, h.y + hpy * h.hw * 0.58);
        ctx.strokeStyle = 'rgba(3,6,12,.85)'; ctx.lineWidth = 3.6; ctx.stroke();
        ctx.strokeStyle = col.m; ctx.lineWidth = 1.8; ctx.stroke();
        // the ridge, and the white-hot point itself
        ctx.beginPath();
        ctx.moveTo(h.x + h.ux * h.len * 0.16, h.y + h.uy * h.len * 0.16);
        ctx.lineTo(h.x + h.ux * h.len * 0.88, h.y + h.uy * h.len * 0.88);
        ctx.strokeStyle = 'rgba(255,241,240,.60)'; ctx.lineWidth = 1.7; ctx.stroke();
      }
    }
  }

  // ---- ⚔️ EXCALIBUR: a radiant golden Western greatsword ---------------------
  function paintExcalibur(b) {
    var ang = b.wep.ang;
    var parts = E.wepParts(b, ang);
    if (!parts.length) return;
    var g = bladeGeom(b, ang);
    var u = unitPx;

    // 1 · the aura the steel swims in (warm white strokes over gold read as
    // light; wide faint gold over a near-black floor just reads as smudge)
    paintParts(parts, 'rgba(255,246,200,.10)', 46, true);
    paintParts(parts, 'rgba(255,240,150,.18)', 24, true);
    paintParts(parts, 'rgba(255,255,255,.24)', 8, true);

    ctx.lineCap = 'round';

    // 2 · the blade: a dark edge, then gold steel with a white-hot fuller
    var q = parts[0].p;
    polyPath(q);
    ctx.strokeStyle = 'rgba(3,6,12,.95)';
    ctx.lineWidth = 6.0;
    ctx.lineJoin = 'round';
    ctx.stroke();

    var mx = (g.x0 + g.x1) * 0.5, my = (g.y0 + g.y1) * 0.5;
    var hw = 4.6 * u;
    var bg = ctx.createLinearGradient(mx - g.px * hw, my - g.py * hw,
                                      mx + g.px * hw, my + g.py * hw);
    bg.addColorStop(0.00, '#7C4A08');
    bg.addColorStop(0.16, '#EAB308');
    bg.addColorStop(0.36, '#FDE047');
    bg.addColorStop(0.50, '#FFFBEB');
    bg.addColorStop(0.64, '#FDE047');
    bg.addColorStop(0.84, '#EAB308');
    bg.addColorStop(1.00, '#7C4A08');
    polyPath(q);
    ctx.fillStyle = bg;
    ctx.fill();
    polyPath(q);
    ctx.strokeStyle = 'rgba(255,251,235,.85)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // the fuller: one white-hot line down the middle of the steel
    ctx.beginPath();
    ctx.moveTo(g.x0 + g.ux * 7 * u, g.y0 + g.uy * 7 * u);
    ctx.lineTo(g.x1 - g.ux * 10 * u, g.y1 - g.uy * 10 * u);
    ctx.strokeStyle = 'rgba(255,251,235,.9)'; ctx.lineWidth = 4.6; ctx.stroke();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.7; ctx.stroke();

    // 3 · the hilt LAST, so the same Excalibur furniture as the base blade sits
    // on top of the glowing steel: a short royal grip out of the ball, the
    // royal-blue crest on the ricasso, then the swept golden crossguard over it
    var guardAt = g.base + 3.4 * u;
    var gx = g.cx + g.ux * guardAt, gy = g.cy + g.uy * guardAt;
    var hcol = excCol(false);
    ctx.beginPath();
    ctx.moveTo(g.cx + g.ux * g.base * 0.45, g.cy + g.uy * g.base * 0.45);
    ctx.lineTo(gx, gy);
    ctx.strokeStyle = 'rgba(3,6,12,.95)'; ctx.lineWidth = 10.4; ctx.stroke();
    ctx.strokeStyle = hcol.blue; ctx.lineWidth = 6.0; ctx.stroke();
    ctx.strokeStyle = 'rgba(96,165,250,.60)'; ctx.lineWidth = 1.8; ctx.stroke();
    paintExcCrest(g, guardAt + 0.60 * u, 2.70 * u, 7.6 * u, u, hcol);
    paintExcGuard(g, guardAt + 0.65 * u, 9.6 * u, u, hcol);
  }

  // ---- 🔨 THUNDER SMASH: Thor's Mjölnir, crackling before it falls ---------
  function paintMjolnir(b) {
    var ang = b.wep.ang;
    var parts = E.wepParts(b, ang);
    if (parts.length < 2) return;
    var g = bladeGeom(b, ang);
    var u = unitPx;
    var sh = (b.ultAct > 0 && b.ch.ultShape) ? b.ch.ultShape : b.ch.shape, uw = b.ch.ultW || 1;
    var W = sh.headW * uw * u, L = sh.headL * uw * u;
    var hcx = g.x1, hcy = g.y1;         // the head sits on the weapon's far end

    // 1 · aura: cyan and gold, the two poles of the thunder
    paintParts(parts, 'rgba(34,211,238,.09)', 46, true);
    paintParts(parts, 'rgba(253,224,71,.14)', 24, true);

    // 2 · the haft: the same leather wrap as the resting skin, so the weapon
    // is one hammer before and during the cast, with a cyan spine over it
    var rw = parts[0].r * u;
    paintHaft(g, rw, u, mjoCol(false), b.r * u * 0.82,
              (b.r + E.wepLen(b)) * u - L + 0.55 * u);
    paintSpine([parts[0]], 'rgba(34,211,238,.50)', 1.2);

    // 3 · the head: forged steel, read across its width, beveled at the corners
    // like the resting Mjölnir
    var bw = Math.min(W, L) * 0.30;
    var O = [[L - bw, -W], [L, -W + bw], [L, W - bw], [L - bw, W],
             [-L + bw, W], [-L, W - bw], [-L, -W + bw], [-L + bw, -W]];
    ctx.beginPath();
    for (var oi = 0; oi < O.length; oi++) {
      var ox2 = hcx + g.ux * O[oi][0] + g.px * O[oi][1];
      var oy2 = hcy + g.uy * O[oi][0] + g.py * O[oi][1];
      if (oi === 0) ctx.moveTo(ox2, oy2); else ctx.lineTo(ox2, oy2);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(3,6,12,.95)';
    ctx.lineWidth = 6.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    var hg = ctx.createLinearGradient(hcx - g.px * W, hcy - g.py * W,
                                      hcx + g.px * W, hcy + g.py * W);
    hg.addColorStop(0.00, '#070B12');
    hg.addColorStop(0.28, '#16202E');
    hg.addColorStop(0.46, '#41536B');
    hg.addColorStop(0.52, '#6B7F99');
    hg.addColorStop(0.58, '#41536B');
    hg.addColorStop(0.74, '#16202E');
    hg.addColorStop(1.00, '#070B12');
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(167,243,252,.75)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // forged bands either side of the face
    for (var bi = -1; bi <= 1; bi += 2) {
      var ox = hcx + g.ux * (L * 0.58 * bi), oy = hcy + g.uy * (L * 0.58 * bi);
      ctx.beginPath();
      ctx.moveTo(ox + g.px * W * 0.94, oy + g.py * W * 0.94);
      ctx.lineTo(ox - g.px * W * 0.94, oy - g.py * W * 0.94);
      ctx.strokeStyle = 'rgba(3,6,12,.75)'; ctx.lineWidth = 3.4; ctx.stroke();
      ctx.strokeStyle = 'rgba(253,224,71,.85)'; ctx.lineWidth = 1.8; ctx.stroke();
    }

    // the live core on the face of the hammer
    var pulse = 0.5 + 0.5 * Math.sin(S.now * 17);
    ctx.beginPath();
    ctx.arc(hcx, hcy, W * 0.30, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(34,211,238,' + (0.30 + 0.28 * pulse).toFixed(3) + ')';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hcx, hcy, W * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // 4 · the wind-up crackle: arcs snapping around the head, over and over
    if (b.ultAct > 0 && b.ultT < (b.ch.ultWind || 0)) {
      var k = Math.min(1, b.ultT / Math.max(0.001, b.ch.ultWind));
      for (var ai = 0; ai < 4; ai++) {
        var aa = ai * Math.PI * 0.5 + S.now * 3.1 + Math.random() * 0.5;
        var rr = W * (0.58 + Math.random() * 0.42);
        var sx = hcx + Math.cos(aa) * rr, sy = hcy + Math.sin(aa) * rr;
        var ex = hcx - Math.cos(aa) * rr, ey = hcy - Math.sin(aa) * rr;
        jag(sx, sy, ex, ey, 'rgba(34,211,238,' + (0.40 + 0.45 * k).toFixed(3) + ')', 2.6);
        jag(sx, sy, ex, ey, 'rgba(255,255,255,' + (0.30 + 0.45 * k).toFixed(3) + ')', 1.1);
      }
      for (var gi = 0; gi < 2; gi++) {
        var ga = Math.random() * Math.PI * 2, gr = W * (0.62 + Math.random() * 0.5);
        jag(hcx + Math.cos(ga) * gr, hcy + Math.sin(ga) * gr,
            hcx - Math.cos(ga) * gr, hcy - Math.sin(ga) * gr,
            'rgba(253,224,71,' + (0.35 + 0.40 * k).toFixed(3) + ')', 1.8);
      }
    }
  }

  /* ---- 🔨 the base hammer: MJÖLNIR (Uru-steel head, leather haft) --------- */
  // The hammer used to be a plain block on a stick. At rest it now wears
  // Mjölnir: a beveled Uru head with a carved face and fracture lines, and a
  // leather-wrapped haft with silver rings and a pommel loop. Every piece is
  // drawn INSIDE the engine's own hit shape (the haft cap and the head block
  // from E.wepParts), so the steel you see is the steel that bites. `mir` is
  // the silver-white / crimson twin a mirror match hands the right fighter, so
  // two hammers never read as one.
  function mjoCol(mir) {
    if (mir) return {
      o: 'rgba(3,6,12,.95)',
      g0: '#232C3B', g1: '#5D6A80', g2: '#94A3BC', g3: '#EEF4FF',
      f0: '#1B2231', f1: '#414D60', f2: '#77869D',
      edge: 'rgba(248,250,252,.66)', rune: 'rgba(248,113,113,.85)', trim: '#F87171',
      knot: 'rgba(252,165,165,.62)',
      l0: '#402718', l1: '#6E3D22', l2: '#8C4C2A', ring: '#CBD5E1', ringHi: '#F1F5F9'
    };
    return {
      o: 'rgba(3,6,12,.95)',
      g0: '#131A25', g1: '#3B4859', g2: '#64748B', g3: '#BCC9DA',
      f0: '#0E1520', f1: '#2F3D4F', f2: '#5A6A80',
      edge: 'rgba(226,232,240,.60)', rune: 'rgba(125,235,255,.78)', trim: '#22D3EE',
      knot: 'rgba(203,213,225,.60)',
      l0: '#3F2408', l1: '#78350F', l2: '#92400E', ring: '#94A3B8', ringHi: '#F1F5F9'
    };
  }

  // the haft: leather wrap, a silver ring every step, and a pommel band at the
  // hand end
  function paintHaft(g, rw, u, col, aFrom, aTo) {
    if (aTo <= aFrom) return;
    var w = rw * 2;
    var ax = g.cx + g.ux * aFrom, ay = g.cy + g.uy * aFrom;
    var bx2 = g.cx + g.ux * aTo, by2 = g.cy + g.uy * aTo;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2);
    ctx.strokeStyle = col.o; ctx.lineWidth = w + 3.2; ctx.stroke();
    var lg = ctx.createLinearGradient(ax - g.px * rw, ay - g.py * rw,
                                      ax + g.px * rw, ay + g.py * rw);
    lg.addColorStop(0.00, col.l0);
    lg.addColorStop(0.34, col.l1);
    lg.addColorStop(0.58, col.l2);
    lg.addColorStop(0.82, col.l1);
    lg.addColorStop(1.00, col.l0);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2);
    ctx.strokeStyle = lg; ctx.lineWidth = w; ctx.stroke();

    // the silver rings: dark seat, silver band, hot centre line
    var step = Math.max(1.22 * u, 4.8);
    for (var a = aFrom + step * 0.7; a < aTo - step * 0.35; a += step) {
      var sx = g.cx + g.ux * a, sy = g.cy + g.uy * a;
      ctx.beginPath();
      ctx.moveTo(sx - g.px * rw * 1.08, sy - g.py * rw * 1.08);
      ctx.lineTo(sx + g.px * rw * 1.08, sy + g.py * rw * 1.08);
      ctx.strokeStyle = col.o; ctx.lineWidth = Math.max(2.0, w * 0.40); ctx.stroke();
      ctx.strokeStyle = col.ring; ctx.lineWidth = Math.max(1.3, w * 0.24); ctx.stroke();
      ctx.strokeStyle = col.ringHi; ctx.lineWidth = Math.max(0.6, w * 0.06); ctx.stroke();
    }

    // the pommel band, where the hand meets the haft
    var mx0 = g.cx + g.ux * (aFrom + w * 0.55), my0 = g.cy + g.uy * (aFrom + w * 0.55);
    ctx.beginPath();
    ctx.moveTo(mx0 - g.px * rw * 1.24, my0 - g.py * rw * 1.24);
    ctx.lineTo(mx0 + g.px * rw * 1.24, my0 + g.py * rw * 1.24);
    ctx.strokeStyle = col.o; ctx.lineWidth = Math.max(3.0, w * 0.58); ctx.stroke();
    ctx.strokeStyle = col.ring; ctx.lineWidth = Math.max(2.0, w * 0.34); ctx.stroke();
  }

  // the fracture lines on the face, in head-local units (a across the head,
  // c across its width) — fixed, so the hammer does not shimmer as it spins
  var MJO_CRACK = [
    [[-0.62, 0.88], [-0.47, 0.42], [-0.65, 0.04], [-0.35, -0.34], [-0.49, -0.82]],
    [[0.72, -0.62], [0.40, -0.27], [0.49, 0.16], [0.13, 0.52]],
    [[0.02, 0.94], [0.15, 0.50], [-0.06, 0.20]],
    [[0.86, 0.20], [0.58, 0.30], [0.40, 0.62]]
  ];

  function paintMjolnirBase(b, mir) {
    var ang = b.wep.ang;
    var parts = E.wepParts(b, ang);
    if (parts.length < 2) return;
    var u = unitPx, col = mjoCol(mir);
    var g = bladeGeom(b, ang);
    var cap = parts[0];
    var rw = cap.r * u;                       // haft radius, design px
    var sh = b.ch.shape;
    var HW = sh.headW * u, HL = sh.headL * u;  // the hit head's half extents
    var HX = wx(cap.x2), HY = wy(cap.y2);
    var ux = g.ux, uy = g.uy, px = g.px, py = g.py;
    var aHead = (b.r + E.wepLen(b)) * u;       // the head centre, from the body

    // 1 · the haft first, so the head covers its far end
    paintHaft(g, rw, u, col, b.r * u * 0.82, aHead - HL + 0.55 * u);

    function H(a, c) { return [HX + ux * a + px * c, HY + uy * a + py * c]; }
    function pathOf(list) {
      ctx.beginPath();
      for (var i = 0; i < list.length; i++) {
        if (i === 0) ctx.moveTo(list[i][0], list[i][1]);
        else ctx.lineTo(list[i][0], list[i][1]);
      }
      ctx.closePath();
    }
    function screen(list) {
      var o = [];
      for (var i = 0; i < list.length; i++) o.push(H(list[i][0], list[i][1]));
      return o;
    }

    // 2 · the head: a beveled Uru block, a touch narrower where the haft
    // enters, so it reads as a forged head rather than a brick
    var bw = HW * 0.22, nw = HW * 0.74;
    var O = [[HL - bw, -HW], [HL, -HW + bw], [HL, HW - bw], [HL - bw, HW],
             [-HL + bw, nw], [-HL, nw - bw], [-HL, -nw + bw], [-HL + bw, -nw]];
    var outer = screen(O);
    pathOf(outer);
    ctx.strokeStyle = col.o; ctx.lineWidth = 3.8; ctx.lineJoin = 'miter';
    ctx.miterLimit = 3; ctx.stroke();
    var c0 = H(0, -HW), c1 = H(0, HW);
    var eg = ctx.createLinearGradient(c0[0], c0[1], c1[0], c1[1]);
    eg.addColorStop(0.00, col.g0);
    eg.addColorStop(0.14, col.g1);
    eg.addColorStop(0.34, col.g2);
    eg.addColorStop(0.50, col.g3);
    eg.addColorStop(0.70, col.g2);
    eg.addColorStop(0.88, col.g1);
    eg.addColorStop(1.00, col.g0);
    pathOf(outer); ctx.fillStyle = eg; ctx.fill();
    // the rim catches the light on one side and falls into shadow on the other
    var rg = ctx.createLinearGradient(c0[0], c0[1], c1[0], c1[1]);
    rg.addColorStop(0.00, 'rgba(255,255,255,.72)');
    rg.addColorStop(0.45, 'rgba(255,255,255,.10)');
    rg.addColorStop(1.00, 'rgba(3,6,12,.55)');
    pathOf(outer); ctx.strokeStyle = rg; ctx.lineWidth = 1.6; ctx.stroke();

    // 3 · the chamfered sides: a lit facet down one edge and a shadowed one
    // down the other, so the block has thickness and not just an outline
    for (var fd = -1; fd <= 1; fd += 2) {
      var fOut = [H(HL * 0.90, fd * HW), H(HL * 0.90, fd * (HW - 0.90 * u)),
                  H(-HL * 0.90, fd * (nw - 0.90 * u)), H(-HL * 0.90, fd * nw)];
      pathOf(fOut);
      ctx.fillStyle = fd < 0 ? 'rgba(255,255,255,.20)' : 'rgba(3,6,12,.34)';
      ctx.fill();
    }

    // 4 · the recessed face plate: the same silhouette pulled in, filled
    // darker, so the head wears a forged frame around its striking face
    var ka = (HL - 0.62 * u) / HL, kc = (HW - 0.42 * u) / HW;
    var I = [];
    for (var ii = 0; ii < O.length; ii++) I.push([O[ii][0] * ka, O[ii][1] * kc]);
    var inner = screen(I);
    pathOf(inner);
    var fg = ctx.createLinearGradient(c0[0], c0[1], c1[0], c1[1]);
    fg.addColorStop(0.00, col.f0);
    fg.addColorStop(0.30, col.f1);
    fg.addColorStop(0.50, col.f2);
    fg.addColorStop(0.72, col.f1);
    fg.addColorStop(1.00, col.f0);
    pathOf(inner); ctx.fillStyle = fg; ctx.fill();
    pathOf(inner); ctx.strokeStyle = 'rgba(3,6,12,.65)'; ctx.lineWidth = 2.0; ctx.stroke();

    // 5 · the Norse knotwork down both edges of the face, the way Mjölnir's
    // side panels are carved, plus the fracture lines across the middle
    for (var kn = -1; kn <= 1; kn += 2) {
      var kc0 = HW * 0.68 * kn;
      var ka0 = -HL * 0.70, ka1 = HL * 0.62, seg = 8;
      for (var ph = 0; ph < 2; ph++) {
        ctx.beginPath();
        for (var i2 = 0; i2 <= seg; i2++) {
          var aa2 = ka0 + (ka1 - ka0) * (i2 + ph * 0.5) / seg;
          var cq = kc0 + ((i2 + ph) % 2 ? 0.26 * u : -0.26 * u) * kn;
          var pq = H(aa2, cq);
          if (i2 === 0) ctx.moveTo(pq[0], pq[1]); else ctx.lineTo(pq[0], pq[1]);
        }
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (ph === 0) { ctx.strokeStyle = 'rgba(3,6,12,.60)'; ctx.lineWidth = 2.6; ctx.stroke(); }
        ctx.strokeStyle = col.knot;
        ctx.lineWidth = 1.15;
        ctx.stroke();
      }
    }
    for (var ci = 0; ci < MJO_CRACK.length; ci++) {
      var cr = MJO_CRACK[ci];
      for (var pass = 0; pass < 3; pass++) {
        ctx.beginPath();
        for (var k = 0; k < cr.length; k++) {
          var q = H(cr[k][0] * HL * 0.70, cr[k][1] * HW * 0.52);
          if (k === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
        }
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        if (pass === 0) { ctx.strokeStyle = col.rune; ctx.lineWidth = 3.0; ctx.globalAlpha = 0.10; }
        else if (pass === 1) { ctx.strokeStyle = 'rgba(3,6,12,.66)'; ctx.lineWidth = 2.0; }
        else { ctx.strokeStyle = col.edge; ctx.lineWidth = 0.7; }
        ctx.globalAlpha = 1;
        ctx.stroke();
      }
    }

    // 6 · the striking face: the far end of the block, a bright chamfer with
    // two notches bitten out of it
    var e0 = H(HL - 0.08 * u, -HW + bw * 1.10), e1 = H(HL - 0.08 * u, HW - bw * 1.10);
    ctx.beginPath(); ctx.moveTo(e0[0], e0[1]); ctx.lineTo(e1[0], e1[1]);
    ctx.strokeStyle = col.o; ctx.lineWidth = 5.0; ctx.stroke();
    ctx.strokeStyle = col.g3; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.strokeStyle = col.edge; ctx.lineWidth = 1.1; ctx.stroke();
    for (var nt = -1; nt <= 1; nt += 2) {
      var n0 = H(HL - 0.08 * u, HW * 0.36 * nt), n1 = H(HL - 0.95 * u, HW * 0.36 * nt);
      ctx.beginPath(); ctx.moveTo(n0[0], n0[1]); ctx.lineTo(n1[0], n1[1]);
      ctx.strokeStyle = 'rgba(3,6,12,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // 7 · the collar where the haft is wedged into the head, with two rivets
    var chw = Math.min(HW * 0.60, 1.15 * u);
    var col1 = [H(-HL + 0.08 * u, -chw), H(-HL + 0.90 * u, -chw * 0.92),
                H(-HL + 0.90 * u, chw * 0.92), H(-HL + 0.08 * u, chw)];
    var cp = col1;   // col1 is ALREADY in screen space (H applied per corner)
    pathOf(cp);
    ctx.strokeStyle = col.o; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    var cg2 = ctx.createLinearGradient(cp[0][0], cp[0][1], cp[2][0], cp[2][1]);
    cg2.addColorStop(0.00, col.g1);
    cg2.addColorStop(0.50, col.g3);
    cg2.addColorStop(1.00, col.g1);
    pathOf(cp); ctx.fillStyle = cg2; ctx.fill();
    for (var rv = -1; rv <= 1; rv += 2) {
      var rp = H(-HL + 0.50 * u, chw * 0.52 * rv);
      ctx.beginPath(); ctx.arc(rp[0], rp[1], Math.max(1.0, 0.12 * u), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(3,6,12,.55)'; ctx.fill();
    }
  }

  /* ---- 🔫 the shooter's guns ---------------------------------------------- */
  // At rest the shooter carries a DNF Gunner long-barreled revolver: gunmetal
  // frame, a revolving cylinder drum, a long vented barrel with a flared crown,
  // a sleek under-barrel blade and a wrapped grip. The ultimate turns it into
  // the DNF Launcher heavy rail cannon: an armored block, two rails and a
  // glowing cyan-violet energy core running down the bore.
  function gunCol(mir) {
    if (mir) return {
      o: 'rgba(3,6,12,.95)',
      d: '#2A3446', m: '#69788F', h: '#A7B6CC', hi: '#F4F8FF',
      acc: '#EF4444', accHi: '#FECACA', dark: '#0B1220',
      w0: '#2E1F24', w1: '#57333A',
      core0: '#0EA5E9', core1: '#38BDF8', core2: '#C4B5FD', core3: '#FFFFFF'
    };
    return {
      o: 'rgba(3,6,12,.95)',
      d: '#0B1220', m: '#3A4759', h: '#8494AA', hi: '#E6EDF7',
      acc: '#B45309', accHi: '#FBBF24', dark: '#05090F',
      w0: '#241610', w1: '#4E3120',
      core0: '#0891B2', core1: '#22D3EE', core2: '#A78BFA', core3: '#FFFFFF'
    };
  }

  // steel read across the axis: dark → mid → hot → mid → dark
  function metalGrad(P, t0, t1, col) {
    var A = P(0, t0), B = P(0, t1);
    var g = ctx.createLinearGradient(A[0], A[1], B[0], B[1]);
    g.addColorStop(0.00, col.d);
    g.addColorStop(0.22, col.m);
    g.addColorStop(0.44, col.h);
    g.addColorStop(0.53, col.hi);
    g.addColorStop(0.70, col.h);
    g.addColorStop(0.88, col.m);
    g.addColorStop(1.00, col.d);
    return g;
  }

  function paintDnfRevolver(b, ang, mir) {
    // 🔫 Desert Eagle: compact, heavy, unmistakable silhouette
    // (short chunky barrel + angled triangular front nose + dark matte grip)
    var u = unitPx * 0.85, col = gunCol(mir);
    var r = b.r * unitPx;
    var cx = wx(b.x), cy = wy(b.y);
    var ux = Math.cos(ang), uy = Math.sin(ang), px = -uy, py = ux;
    var flip = ux < 0 ? -1 : 1;

    function P(s, t) { return [cx + ux * s + px * (t * flip), cy + uy * s + py * (t * flip)]; }
    function pathOf(list) {
      ctx.beginPath();
      for (var i = 0; i < list.length; i++) {
        if (i === 0) ctx.moveTo(list[i][0], list[i][1]);
        else ctx.lineTo(list[i][0], list[i][1]);
      }
      ctx.closePath();
    }
    function part(list, t0, t1, lw, fill) {
      pathOf(list);
      ctx.strokeStyle = col.o;
      ctx.lineWidth = lw || 2.8;
      ctx.lineJoin = 'round';
      ctx.stroke();
      pathOf(list);
      ctx.fillStyle = fill || metalGrad(P, t0, t1, col);
      ctx.fill();
    }
    function line(a0, a1, c0, c1, style, lw) {
      var q0 = P(a0, c0), q1 = P(a1, c1);
      ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]);
      ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
    }

    var sA = r * 0.86;
    var sMuz = sA + 6.95 * u;

    // 1 · matte dark ergonomic grip (angled back toward the ball)
    var grip = [P(sA + 0.30 * u, 0.35 * u), P(sA - 0.55 * u, 3.35 * u),
                P(sA + 1.65 * u, 3.55 * u), P(sA + 2.55 * u, 0.45 * u)];
    pathOf(grip);
    ctx.strokeStyle = col.o; ctx.lineWidth = 3.2; ctx.lineJoin = 'round'; ctx.stroke();
    pathOf(grip);
    var gpA = P(sA, 0.4 * u), gpB = P(sA, 3.5 * u);
    var gg = ctx.createLinearGradient(gpA[0], gpA[1], gpB[0], gpB[1]);
    gg.addColorStop(0.00, '#363C4A');
    gg.addColorStop(0.45, '#212631');
    gg.addColorStop(1.00, '#13161E');
    ctx.fillStyle = gg; ctx.fill();
    for (var gh = 0; gh < 3; gh++) {
      var ha = sA + (0.55 + gh * 0.55) * u;
      line(ha, ha - 0.35 * u, 1.10 * u, 3.00 * u, 'rgba(255,255,255,.14)', 0.9);
    }

    // 2 · square combat trigger guard + trigger
    var tg = [P(sA + 2.15 * u, 0.70 * u), P(sA + 2.35 * u, 1.95 * u),
              P(sA + 3.95 * u, 1.95 * u), P(sA + 4.10 * u, 0.70 * u)];
    ctx.beginPath();
    ctx.moveTo(tg[0][0], tg[0][1]);
    for (var ti = 1; ti < tg.length; ti++) ctx.lineTo(tg[ti][0], tg[ti][1]);
    ctx.strokeStyle = col.o; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = col.d; ctx.lineWidth = 1.2; ctx.stroke();
    line(sA + 2.95 * u, sA + 2.65 * u, 0.65 * u, 1.55 * u, col.hi, 1.2);

    // 3 · lower frame & heavy under-barrel dust cover
    var frame = [P(sA + 0.15 * u, 0.05 * u), P(sMuz - 0.35 * u, 0.05 * u),
                 P(sMuz - 0.85 * u, 0.92 * u), P(sA + 0.15 * u, 0.92 * u)];
    part(frame, 0.0 * u, 1.0 * u, 3.0);

    // 4 · iconic Desert Eagle heavy angled slide + triangular front barrel
    var slide = [P(sA - 0.15 * u, -1.78 * u),
                 P(sMuz - 2.30 * u, -1.78 * u),
                 P(sMuz - 1.50 * u, -1.25 * u),
                 P(sMuz, -1.22 * u),
                 P(sMuz + 0.18 * u, 0.12 * u),
                 P(sA - 0.15 * u, 0.12 * u)];
    part(slide, -1.8 * u, 0.2 * u, 3.4);

    // top highlight & slide/frame seam
    line(sA + 0.20 * u, sMuz - 2.40 * u, -1.48 * u, -1.48 * u, col.hi, 1.2);
    line(sMuz - 1.45 * u, sMuz - 0.15 * u, -0.95 * u, -0.95 * u, col.hi, 1.1);
    line(sA + 0.10 * u, sMuz - 0.10 * u, 0.08 * u, 0.08 * u, 'rgba(3,6,12,.60)', 1.2);

    // ejection port cutout + rear slide serrations
    var port = [P(sA + 2.35 * u, -1.72 * u), P(sA + 4.15 * u, -1.72 * u),
                P(sA + 4.15 * u, -0.98 * u), P(sA + 2.35 * u, -0.98 * u)];
    pathOf(port);
    ctx.fillStyle = col.dark; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 0.8; ctx.stroke();
    for (var sr = 0; sr < 4; sr++) {
      var sx = sA + (0.40 + sr * 0.40) * u;
      line(sx, sx - 0.14 * u, -1.52 * u, -0.22 * u, 'rgba(3,6,12,.55)', 1.1);
    }

    // 5 · hammer spur + front & rear sights
    var spur = [P(sA - 0.10 * u, -1.65 * u), P(sA - 0.65 * u, -2.20 * u),
                P(sA + 0.30 * u, -2.15 * u), P(sA + 0.45 * u, -1.65 * u)];
    part(spur, -2.2 * u, -1.6 * u, 2.2);
    var rs = [P(sA + 0.25 * u, -1.78 * u), P(sA + 0.40 * u, -2.22 * u),
              P(sA + 0.90 * u, -2.22 * u), P(sA + 0.95 * u, -1.78 * u)];
    part(rs, -2.2 * u, -1.7 * u, 2.0);
    var fs = [P(sMuz - 0.95 * u, -1.22 * u), P(sMuz - 0.72 * u, -1.78 * u),
              P(sMuz - 0.35 * u, -1.74 * u), P(sMuz - 0.25 * u, -1.22 * u)];
    part(fs, -1.8 * u, -1.2 * u, 2.0);

    // 6 · dark heavy bore at the muzzle
    var bore = P(sMuz + 0.08 * u, -0.52 * u);
    ctx.beginPath(); ctx.arc(bore[0], bore[1], Math.max(1.8, 0.45 * u), 0, Math.PI * 2);
    ctx.fillStyle = col.dark; ctx.fill();
    ctx.strokeStyle = col.acc; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.arc(bore[0], bore[1], Math.max(0.7, 0.15 * u), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.80)'; ctx.fill();
  }

  function paintDnfLauncher(b, ang, mir) {
    var u = unitPx, col = gunCol(mir);
    var r = b.r * u;
    var cx = wx(b.x), cy = wy(b.y);
    var ux = Math.cos(ang), uy = Math.sin(ang), px = -uy, py = ux;
    var wind = b.ch.ultWind || 0.36;
    var chg = Math.min(1, Math.max(0, b.ultT) / Math.max(0.001, wind));
    var pulse = 0.5 + 0.5 * Math.sin(S.now * (11 + 15 * chg));
    var heat = 0.5 + 0.5 * chg;

    function P(s, t) { return [cx + ux * s + px * t, cy + uy * s + py * t]; }
    function pathOf(list) {
      ctx.beginPath();
      for (var i = 0; i < list.length; i++) {
        if (i === 0) ctx.moveTo(list[i][0], list[i][1]);
        else ctx.lineTo(list[i][0], list[i][1]);
      }
      ctx.closePath();
    }
    function part(list, t0, t1, lw, fill) {
      pathOf(list);
      ctx.strokeStyle = col.o; ctx.lineWidth = lw || 3.4; ctx.lineJoin = 'round'; ctx.stroke();
      pathOf(list);
      ctx.fillStyle = fill || metalGrad(P, t0, t1, col);
      ctx.fill();
    }

    // 1 · the receiver: a heavy armored block, deep at the shoulder and cut
    // down at the front, so the silhouette is a cannon and not a tube
    var sA = r * 0.20, sB = r + 6.60 * u;
    var body = [P(sA, -2.60 * u), P(sA + 1.05 * u, -3.15 * u),
                P(sB - 1.45 * u, -3.05 * u), P(sB, -2.30 * u),
                P(sB, 2.55 * u), P(sB - 1.20 * u, 3.45 * u),
                P(sA + 1.20 * u, 3.45 * u), P(sA, 2.85 * u)];
    var bA = P(0, -3.2 * u), bB = P(0, 3.5 * u);
    var bgr = ctx.createLinearGradient(bA[0], bA[1], bB[0], bB[1]);
    bgr.addColorStop(0.00, '#3A4760');
    bgr.addColorStop(0.16, '#1E2836');
    bgr.addColorStop(0.62, '#0F1620');
    bgr.addColorStop(1.00, '#070B12');
    part(body, 0, 0, 4.2, bgr);
    // the lit chamfer along the top edge of the armor
    var ch0 = P(sA + 1.05 * u, -3.15 * u), ch1 = P(sB - 1.45 * u, -3.05 * u);
    ctx.beginPath(); ctx.moveTo(ch0[0], ch0[1]); ctx.lineTo(ch1[0], ch1[1]);
    ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 3.2; ctx.stroke();
    // the armor: a raised side plate with three vents, and the panel seams
    var plate = [P(sA + 1.30 * u, -2.30 * u), P(sB - 1.60 * u, -2.20 * u),
                 P(sB - 1.60 * u, 1.55 * u), P(sA + 1.30 * u, 1.70 * u)];
    pathOf(plate);
    ctx.strokeStyle = 'rgba(3,6,12,.55)'; ctx.lineWidth = 1.8; ctx.stroke();
    pathOf(plate);
    ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fill();
    for (var ve = 0; ve < 3; ve++) {
      var va = sA + (2.05 + ve * 1.35) * u;
      var v0 = P(va, -1.85 * u), v1 = P(va + 0.42 * u, 1.25 * u);
      ctx.beginPath(); ctx.moveTo(v0[0], v0[1]); ctx.lineTo(v1[0], v1[1]);
      ctx.strokeStyle = 'rgba(3,6,12,.62)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 0.7; ctx.stroke();
    }
    // the exhaust pods along the shoulder
    for (var pd = 0; pd < 3; pd++) {
      var pc = P(sA + (1.55 + pd * 1.75) * u, 2.72 * u);
      ctx.beginPath(); ctx.arc(pc[0], pc[1], Math.max(2.0, 0.52 * u), 0, Math.PI * 2);
      ctx.fillStyle = col.dark; ctx.fill();
      ctx.strokeStyle = col.m; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(pc[0], pc[1], Math.max(0.9, 0.20 * u), 0, Math.PI * 2);
      ctx.fillStyle = col.acc; ctx.fill();
    }
    // the status light on the shoulder
    var lt = P(sA + 1.45 * u, -2.55 * u);
    ctx.beginPath(); ctx.arc(lt[0], lt[1], Math.max(1.3, 0.22 * u), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(74,222,128,' + (0.55 + 0.45 * pulse).toFixed(2) + ')'; ctx.fill();

    // 2 · the rail housing: a blocky step down to the bore
    var hA = sB - 0.35 * u, hB = r + 8.40 * u;
    var house = [P(hA, -2.20 * u), P(hB, -2.55 * u), P(hB, 2.55 * u), P(hA, 2.20 * u)];
    part(house, -2.55 * u, 2.55 * u, 3.2, bgr);

    // 3 · the dark bore channel the energy core sits inside
    var sR0 = r + 8.10 * u, sR1 = r + 16.90 * u;
    var channel = [P(sR0, -1.85 * u), P(sR1, -1.85 * u), P(sR1, 1.85 * u), P(sR0, 1.85 * u)];
    part(channel, -1.85 * u, 1.85 * u, 2.6, 'rgba(6,11,18,.96)');

    // 4 · the bloom under the hardware
    var gA = P(sR0 + 0.25 * u, 0), gB = P(sR1 - 0.10 * u, 0);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.13 * heat;
    ctx.strokeStyle = col.core1; ctx.lineWidth = 3.6 * u;
    ctx.beginPath(); ctx.moveTo(gA[0], gA[1]); ctx.lineTo(gB[0], gB[1]); ctx.stroke();
    ctx.globalAlpha = 0.26 * heat;
    ctx.lineWidth = 1.9 * u;
    ctx.beginPath(); ctx.moveTo(gA[0], gA[1]); ctx.lineTo(gB[0], gB[1]); ctx.stroke();
    ctx.restore();

    // 5 · the rails: two heavy bars either side of the bore
    for (var sd = -1; sd <= 1; sd += 2) {
      var rail = [P(sR0 - 0.20 * u, sd * 2.55 * u), P(sR1, sd * 2.55 * u),
                  P(sR1, sd * 1.72 * u), P(sR0 - 0.20 * u, sd * 1.72 * u)];
      part(rail, sd * 2.55 * u, sd * 1.72 * u, 2.6);
      var rl0 = P(sR0 + 0.15 * u, sd * 2.40 * u), rl1 = P(sR1 - 0.20 * u, sd * 2.40 * u);
      ctx.beginPath(); ctx.moveTo(rl0[0], rl0[1]); ctx.lineTo(rl1[0], rl1[1]);
      ctx.strokeStyle = 'rgba(255,255,255,.30)'; ctx.lineWidth = 0.9; ctx.stroke();
      // bracing rings across each rail
      for (var bg = 0; bg < 4; bg++) {
        var ba = sR0 + (0.80 + bg * 2.05) * u;
        var q0 = P(ba, sd * 2.60 * u), q1 = P(ba + 0.26 * u, sd * 1.66 * u);
        ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]);
        ctx.strokeStyle = 'rgba(3,6,12,.60)'; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }

    // 6 · the energy core: cyan at the breech, violet at the muzzle
    var core = [P(sR0, -1.05 * u), P(sR1, -0.92 * u), P(sR1, 0.92 * u), P(sR0, 1.05 * u)];
    pathOf(core);
    ctx.strokeStyle = col.o; ctx.lineWidth = 2.0; ctx.lineJoin = 'round'; ctx.stroke();
    var cg = ctx.createLinearGradient(gA[0], gA[1], gB[0], gB[1]);
    cg.addColorStop(0.00, col.core0);
    cg.addColorStop(0.36, col.core1);
    cg.addColorStop(0.72, col.core2);
    cg.addColorStop(1.00, col.core3);
    pathOf(core); ctx.fillStyle = cg;
    ctx.globalAlpha = 0.60 + 0.40 * heat; ctx.fill();
    ctx.globalAlpha = 1;
    // the coil rings across the glowing bore
    for (var cl = 0; cl < 5; cl++) {
      var ca2 = sR0 + (0.65 + cl * 1.72) * u;
      var q2 = P(ca2, -0.96 * u), q3 = P(ca2, 0.96 * u);
      ctx.beginPath(); ctx.moveTo(q2[0], q2[1]); ctx.lineTo(q3[0], q3[1]);
      ctx.strokeStyle = 'rgba(238,250,255,' + (0.30 + 0.35 * heat).toFixed(2) + ')';
      ctx.lineWidth = 1.1; ctx.stroke();
    }
    // the white-hot line down the middle of the bore
    ctx.beginPath(); ctx.moveTo(gA[0], gA[1]); ctx.lineTo(gB[0], gB[1]);
    ctx.strokeStyle = '#FFFFFF';
    ctx.globalAlpha = (0.35 + 0.40 * heat) * (0.6 + 0.4 * pulse);
    ctx.lineWidth = 1.4 + 1.1 * chg; ctx.lineCap = 'round'; ctx.stroke();
    ctx.globalAlpha = 1;

    // 7 · the muzzle: a wide block with two prongs either side of the bore
    var sM0 = sR1 - 0.15 * u, sM1 = r + 18.30 * u;
    var mz = [P(sM0, -2.95 * u), P(sM1 - 0.50 * u, -2.55 * u),
              P(sM1 - 0.50 * u, 2.55 * u), P(sM0, 2.95 * u)];
    part(mz, -2.95 * u, 2.95 * u, 3.4);
    for (var sd2 = -1; sd2 <= 1; sd2 += 2) {
      var prong = [P(sM0, sd2 * 2.60 * u), P(sM1, sd2 * 2.10 * u),
                   P(sM1, sd2 * 1.05 * u), P(sM0, sd2 * 1.55 * u)];
      part(prong, sd2 * 2.5 * u, sd2 * 1.1 * u, 2.6);
    }
    // the charge ring at the bore while it locks on
    if (b.ultT <= wind * 1.15) {
      var mr = (1.45 + 0.60 * chg) * u;
      ctx.beginPath(); ctx.arc(gB[0], gB[1], mr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(167,139,250,' + (0.35 + 0.45 * chg).toFixed(2) + ')';
      ctx.lineWidth = 1.8; ctx.stroke();
      ctx.beginPath();
      ctx.arc(gB[0], gB[1], mr * 0.68, S.now * 6.0, S.now * 6.0 + Math.PI * 1.25);
      ctx.strokeStyle = 'rgba(226,240,255,' + (0.45 + 0.40 * chg).toFixed(2) + ')';
      ctx.lineWidth = 1.2; ctx.stroke();
    }
  }

  // ---- 🔱 CRIMSON THRUST: a blazing lance and its supersonic wake ----------
  // A SPEAR WITH TWO ENDS STAYS TWO ENDS. `blades: 2` means the engine's hit
  // shape is TWO lances, one at b.wep.ang and one at ang+π (the same loop the
  // normal weapon uses below); drawing only E.wepParts(b, b.wep.ang) turned the
  // double-ended spear into a single-sided lance for the whole cast (the bug the
  // user caught). So every blade gets the full crimson treatment: halo, shaft
  // and both points. Only the supersonic wake stays on the FORWARD dash line.
  function paintCrimsonSpear(b) {
    var blades = b.ch.blades || 1;
    var bi, ang, parts;
    if (!E.wepParts(b, b.wep.ang).length) return;

    // pass 1 — the red glow under every blade, so the whole double lance reads
    // as one blazing object before any steel is laid on top
    for (bi = 0; bi < blades; bi++) {
      ang = b.wep.ang + bi * Math.PI * 2 / blades;
      parts = E.wepParts(b, ang);
      paintParts(parts, 'rgba(239,68,68,.10)', 42, true);
      paintParts(parts, 'rgba(220,38,38,.20)', 18, true);
    }

    // pass 2 — shaft and points of each blade
    for (bi = 0; bi < blades; bi++) {
      ang = b.wep.ang + bi * Math.PI * 2 / blades;
      parts = E.wepParts(b, ang);

      // the shaft: a blazing crimson column (drawn fatter than the hit radius
      // so the lance reads as a weapon, with the red-gold core of the brief)
      var cap = parts[0];
      var sx0 = wx(cap.x1), sy0 = wy(cap.y1), sx1 = wx(cap.x2), sy1 = wy(cap.y2);
      var shaftW = 2.3 * unitPx;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(sx1, sy1);
      ctx.strokeStyle = 'rgba(3,6,12,.95)'; ctx.lineWidth = shaftW + 7; ctx.stroke();
      ctx.strokeStyle = '#7F1D1D'; ctx.lineWidth = shaftW; ctx.stroke();
      // a red-gold breath between the deep crimson and the blazing core
      ctx.strokeStyle = 'rgba(253,230,138,.34)'; ctx.lineWidth = shaftW * 0.80; ctx.stroke();
      ctx.strokeStyle = '#DC2626'; ctx.lineWidth = shaftW * 0.62; ctx.stroke();
      ctx.strokeStyle = '#FCA5A5'; ctx.lineWidth = shaftW * 0.28; ctx.stroke();
      ctx.strokeStyle = '#FFF1F0'; ctx.lineWidth = shaftW * 0.11; ctx.stroke();

      // every point of this blade: Gáe Bolg's serrated barbed head, steel red,
      // white-hot at the very tip — the engine's own head triangle, toothed
      for (var i = 1; i < parts.length; i++) {
        var h = headGeom(parts[i].p);
        barbPath(h);
        ctx.strokeStyle = 'rgba(3,6,12,.95)';
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.stroke();
        var tg = ctx.createLinearGradient(h.x, h.y,
                      h.x + h.ux * h.len, h.y + h.uy * h.len);
        tg.addColorStop(0.00, '#7F1D1D');
        tg.addColorStop(0.40, '#EF4444');
        tg.addColorStop(0.78, '#FCA5A5');
        tg.addColorStop(1.00, '#FFF1F0');
        barbPath(h);
        ctx.fillStyle = tg;
        ctx.fill();
        barbPath(h);
        ctx.strokeStyle = 'rgba(255,241,240,.9)';
        ctx.lineWidth = 1.7;
        ctx.stroke();
        // the socket collar where the head is bound onto the blazing shaft
        var hpx = -h.uy, hpy = h.ux;
        ctx.beginPath();
        ctx.moveTo(h.x - hpx * h.hw * 0.66, h.y - hpy * h.hw * 0.66);
        ctx.lineTo(h.x + hpx * h.hw * 0.66, h.y + hpy * h.hw * 0.66);
        ctx.strokeStyle = 'rgba(3,6,12,.95)'; ctx.lineWidth = 6.0; ctx.stroke();
        ctx.strokeStyle = '#DC2626'; ctx.lineWidth = 3.4; ctx.stroke();
        // the red-gold core running out to the point
        ctx.beginPath();
        ctx.moveTo(h.x + h.ux * h.len * 0.10, h.y + h.uy * h.len * 0.10);
        ctx.lineTo(h.x + h.ux * h.len * 0.92, h.y + h.uy * h.len * 0.92);
        ctx.strokeStyle = 'rgba(253,230,138,.50)'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(h.x + h.ux * h.len * 0.62, h.y + h.uy * h.len * 0.62);
        ctx.lineTo(h.x + h.ux * h.len * 0.97, h.y + h.uy * h.len * 0.97);
        ctx.strokeStyle = 'rgba(255,241,240,.95)'; ctx.lineWidth = 2.0; ctx.stroke();
      }
    }

    if (b.ultAct > 0 && b.ultT > (b.ch.ultWind || 0)) spearShock(b);
  }

  // Mach cones + crimson speed streaks behind the lunging lance
  function spearShock(b) {
    tfxOn(b.side);
    var g = bladeGeom(b, b.wep.ang);
    var u = unitPx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var c = 0; c < 2; c++) {
      var j = 1 - c * 0.34;
      var len = 30 * j * u, w = 9.5 * j * u;
      var ax = g.x1 - g.ux * 4 * u, ay = g.y1 - g.uy * 4 * u;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - g.ux * len + g.px * w, ay - g.uy * len + g.py * w);
      ctx.lineTo(ax - g.ux * len - g.px * w, ay - g.uy * len - g.py * w);
      ctx.closePath();
      var cg = ctx.createLinearGradient(ax, ay, ax - g.ux * len, ay - g.uy * len);
      cg.addColorStop(0.00, 'rgba(255,241,240,.42)');
      cg.addColorStop(0.30, 'rgba(239,68,68,.34)');
      cg.addColorStop(1.00, 'rgba(239,68,68,0)');
      ctx.fillStyle = cg;
      ctx.fill();
      // the Mach ring where the cone opens
      ctx.beginPath();
      ctx.ellipse(ax - g.ux * len, ay - g.uy * len, w * 1.04, w * 0.24,
                  Math.atan2(g.uy, g.ux), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,200,200,' + (0.42 - c * 0.16).toFixed(2) + ')';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.lineCap = 'round';
    for (var k = 1; k <= 3; k++) {
      var off = (k - 2) * 3.2 * u;
      var sx = g.cx + g.px * off - g.ux * 5 * u;
      var sy = g.cy + g.py * off - g.uy * 5 * u;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - g.ux * (20 + k * 9) * u, sy - g.uy * (20 + k * 9) * u);
      ctx.strokeStyle = 'rgba(255,241,240,' + (0.38 - k * 0.08).toFixed(2) + ')';
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }
    ctx.restore();
    tfxOff();
  }

  // the streak a lunging ultimate leaves behind its BODY (the angular trail
  // above records the weapon's angle, which says nothing about a dash)
  function drawPosTrail() {
    for (var s = 0; s < nSide(); s++) {
      var tp = S.posTrail[s];
      if (!tp || tp.length < 3) continue;
      var b = S.st.b[s];
      var tint = ultCol(b.ch.id, s) || P[s];
      if (!(b.hp > 0) || !ultVis(b) || !tint) continue;   // 🧹 v17 — no wake from a downed body
      var n = tp.length;
      ctx.lineCap = 'round';
      for (var i = 1; i < n; i++) {
        var f = i / n;
        ctx.beginPath();
        ctx.moveTo(tp[i - 1][0], tp[i - 1][1]);
        ctx.lineTo(tp[i][0], tp[i][1]);
        ctx.strokeStyle = 'rgba(' + tint.rgb + ',' + (0.08 + 0.26 * f).toFixed(3) + ')';
        ctx.lineWidth = 6 + 26 * f;
        ctx.stroke();
        // v23.2.0 — 2v2 BLACK (흑섬): the inner line is the silver-white rim
        ctx.strokeStyle = (team2v2() && s < 2)
          ? ('rgba(226,232,240,' + (0.16 + 0.52 * f).toFixed(3) + ')')
          : ('rgba(255,255,255,' + (0.04 + 0.15 * f).toFixed(3) + ')');
        ctx.lineWidth = 1.4 + 3.6 * f;
        ctx.stroke();
      }
    }
  }

  // how dark the floor goes for a cast in progress (an ulterior light cue)
  function ultDim() {
    var d = 0;
    if (!S.st) return 0;
    for (var i = 0; i < nSide(); i++) {
      var b = S.st.b[i];
      if (!ultVis(b)) continue;
      // 🥊 the weave fires every 2.0 s: it never dims the whole floor
      if (b.ch && b.ch.ultKind === 'weave') continue;
      var span = (b.ch.ultWind || 0) > 0 ? b.ch.ultWind : 0.42;
      var t = b.ultT, v;
      if (t < span) v = Math.min(1, t / (span * 0.8));
      else v = Math.max(0, 1 - (t - span) / 0.30) * 0.55;
      if (v > d) d = v;
    }
    return d;
  }

  // ---- lightning: a discharge is a SNAPSHOT of jagged, forking paths --------
  function spawnBolt(x, y, sc, sd) {
    var n = 9 + Math.floor(Math.random() * 4);
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      var len = (16 + Math.random() * 46) * sc;
      var steps = 4 + Math.floor(Math.random() * 3);
      var pts = [[x, y]];
      var cx = x, cy = y, step = len / steps;
      for (var s2 = 1; s2 <= steps; s2++) {
        var ja = a + (Math.random() - 0.5) * 0.85;
        cx += Math.cos(ja) * step;
        cy += Math.sin(ja) * step;
        pts.push([cx, cy]);
      }
      S.bolts.push({ pts: pts, t: 0, life: 0.26 + Math.random() * 0.34,
                     w: (1.1 + Math.random() * 1.5) * sc, hot: Math.random() < 0.5, s: sd });
      if (pts.length > 3) {
        var mid = pts[1 + Math.floor(Math.random() * (pts.length - 2))];
        var fa = a + (Math.random() < 0.5 ? 1 : -1) * (0.7 + Math.random() * 0.6);
        var fpts = [[mid[0], mid[1]]];
        var fx = mid[0], fy = mid[1], fs = 3, fstep = len * 0.34 / fs;
        for (var s3 = 1; s3 <= fs; s3++) {
          var fja = fa + (Math.random() - 0.5) * 0.9;
          fx += Math.cos(fja) * fstep;
          fy += Math.sin(fja) * fstep;
          fpts.push([fx, fy]);
        }
        S.bolts.push({ pts: fpts, t: 0, life: 0.20 + Math.random() * 0.26,
                       w: (0.8 + Math.random() * 1.0) * sc, hot: Math.random() < 0.5, s: sd });
      }
    }
    if (S.bolts.length > 160) S.bolts.splice(0, S.bolts.length - 160);
  }

  // ---- one jagged strand of lightning -------------------------------------
  function boltStrand(x, y, ang, len, steps, jag, w, life, sd) {
    var pts = [[x, y]], cx = x, cy = y, st = len / Math.max(1, steps);
    for (var i = 1; i <= steps; i++) {
      var a = ang + (Math.random() - 0.5) * jag;
      cx += Math.cos(a) * st; cy += Math.sin(a) * st;
      pts.push([cx, cy]);
    }
    S.bolts.push({ pts: pts, t: 0, life: life, w: w, hot: Math.random() < 0.42, s: sd });
  }

  // 🔨 THUNDER BURST — THUNDER SMASH landing. The old beat was one small
  // "Mjölnir" branch; this one is the storm itself:
  //   · 9 trunk strands out of the hit point, each 0.5-1.0 arena radii long and
  //     2.4-4.6 px thick, every one with 1-2 forks — a bundle, not a spark;
  //   · 3 extra-wide trunks (6 px) that reach most of the way to the rim;
  //   · 12 short crackles right on the body, 26 electric sparks and a white cone;
  //   · four shockwaves and a big impact ring;
  //   · the hardest flash and the longest stagger a single blow gets (0.105 s
  //     of hit-stop, the camera's 24 cap).
  function thunderBurst(e) {
    tfxOn(e.s);
    var x = wx(e.x), y = wy(e.y);
    var n = hitNormal(e);
    var R = AR.s * 0.62;
    var i, a, len;
    for (i = 0; i < 9; i++) {
      a = i / 9 * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
      len = R * (0.55 + Math.random() * 0.55);
      var steps = 8 + Math.floor(Math.random() * 4);
      var w = 2.4 + Math.random() * 2.2;
      var life = 0.30 + Math.random() * 0.20;
      boltStrand(x, y, a, len, steps, 0.62, w, life, e.s);
      // forks: a strand that leaves the trunk halfway out and splits away
      for (var f = 0; f < 2; f++) {
        var fa = a + (Math.random() < 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.7);
        boltStrand(x + Math.cos(a) * len * 0.42, y + Math.sin(a) * len * 0.42,
                   fa, len * (0.30 + Math.random() * 0.25), 4 + Math.floor(Math.random() * 3),
                   0.7, w * 0.55, life * 0.8, e.s);
      }
    }
    // the three wide bolts that carry the eye to the arena's edge
    for (i = 0; i < 3; i++) {
      a = i / 3 * Math.PI * 2 + Math.random() * 0.9;
      boltStrand(x, y, a, AR.s * (0.62 + Math.random() * 0.28), 9, 0.5,
                 5.0 + Math.random() * 1.8, 0.20 + Math.random() * 0.10, e.s);
    }
    spawnBolt(x, y, 1.6, e.s);                 // the crackle on the body itself
    // wide electric sparks: white core cone out of the blow, cyan and yellow burst
    sparkCone(x, y, n.x, n.y, 30, '#ffffff', 380, 1.9);
    sparkCone(x, y, -n.x, -n.y, 16, ultCol('hammer', e.s).a, 260, 2.4);
    spark(x, y, 26, ultCol('hammer', e.s).a, 265);
    spark(x, y, 18, ultCol('hammer', e.s).b, 305);
    // the shockwaves: four rings, the outermost nearly the whole floor
    ring(e.x, e.y, '#ffffff', 4);
    ring(e.x, e.y, ultCol('hammer', e.s).a, 9);
    ring(e.x, e.y, ultCol('hammer', e.s).b, 15);
    ring(e.x, e.y, ultCol('hammer', e.s).c, 22);
    impactRing(e.x, e.y, n.x, n.y, ultCol('hammer', e.s).a, true);
    impactRing(e.x, e.y, -n.y, n.x, ultCol('hammer', e.s).b, true);
    cutMark(e, ultCol('hammer', e.s).hot, 190, 1.4);
    S.flash = Math.min(1, S.flash + 0.34);
    S.hitFlash = 1;
    S.freeze = Math.max(S.freeze, 0.52);   // 0.484s crack + ~36ms beat before boom
    S.boomArm = true;
    playSfx('crack');
    punch(n.x, n.y, 24);
    tfxOff();
  }

  // 🔱 SPEAR BURST — the crimson lance's blow as it passes THROUGH the body:
  // five waves (a white core, a hot inner, three crimson), two crossing cut
  // marks, a white cone along the line and a red one back down it, and the
  // camera kick along the thrust.
  function spearBurst(e) {
    tfxOn(e.s);
    var n = hitNormal(e);
    var x = wx(e.x), y = wy(e.y);
    var pal = ultCol('spear', e.s);
    for (var i = 0; i < 5; i++) {
      ring(e.x, e.y, i === 0 ? '#FFFFFF' : (i === 1 ? pal.hot : pal.a), 3 + i * 4.5);
    }
    impactRing(e.x, e.y, n.x, n.y, pal.a, true);
    impactRing(e.x, e.y, -n.y, n.x, pal.hot, true);
    sparkCone(x, y, n.x, n.y, 30, '#FFFFFF', 360, 1.9);
    sparkCone(x, y, -n.x, -n.y, 18, pal.a, 290, 2.6);
    spark(x, y, 22, pal.hot, 240);
    cutMark(e, '#FFF1F0', 215, 1.3);
    cutMark(e, pal.a, 155, 0.9);
    S.flash = Math.min(0.8, S.flash + 0.18);
    S.hitFlash = 1;
    S.freeze = Math.max(S.freeze, 0.085);
    punch(n.x, n.y, 22);
    tfxOff();
  }

  // ⚔️ EXCALIBUR'S HIT — the blow the user picked: 🌟 황금 십자 검기 + 빛기둥
  // 폭발. One landing plants a full storm at the contact point:
  //   · a vertical golden pillar that punches out of the contact and through
  //     BOTH edges of the floor (a white-hot core inside two gold glows), then
  //     stands and fades in 0.32 s — Fate's Excalibur;
  //   · a great gold cross (+ or X, struck across the blow) whose four arms
  //     run all the way to the arena's rim and taper to a point there;
  //   · four wide gold/white shockwave rings that travel out one after another;
  //   · 36 gold-white sparks along the blade and back through the blow;
  //   · a faint gold-and-white wash over the whole arena and the hit flash;
  //   · 0.13 s of hit-stop, between the hammer's 0.105 and the thorn's 0.24,
  //     and the camera's hardest kick (24, the cap).
  // Nothing here is per-frame particle bookkeeping: drawExcal reads this one
  // record back, so the first frame of the effect costs a few gradients, which
  // is why it can be this loud without dropping a frame.
  var excalT = -9;
  function excaliburBurst(e) {
    var n = hitNormal(e);
    var x = wx(e.x), y = wy(e.y);
    // v23.2.0 — EXCALIBUR by side inside 2v2: BLACK draws 흑섬 (ink core +
    // silver-white rim, source-over); SILVER restores the v23.1.1 silver-white
    // light (TEAM_SILVER_FX + its tfx scope); 1v1 / FFA / RAID keep the gold.
    var xblk = team2v2() && fxIsBlackSide(e.s);
    var xsil = team2v2() && !xblk;
    if (xsil) tfxOn(e.s);
    if (S.now - excalT > 0.02) {          // one pillar per blow, never two stacked
      excalT = S.now;
      S.excal.push({
        x: e.x, y: e.y, blk: xblk, s: e.s,
        // the cross is struck ACROSS the blow (a + for an upright cut, an X for
        // a diagonal one), so it reads as the blade having passed through
        a: Math.atan2(n.y, n.x) + Math.PI * 0.5 + (Math.random() - 0.5) * 0.7,
        t: 0, life: 0.32
      });
      if (S.excal.length > 3) S.excal.shift();
    }
    if (xblk) {
      // 흑섬 — ink sparks (drawParticles wraps each ink dot/streak in a
      // silver-white rim) thrown with silver-white streaks back through the blow
      spark(x, y, 18, '#050608', 300);
      sparkCone(x, y, n.x, n.y, 12, '#F1F5F9', 330, 1.15);
      sparkCone(x, y, -n.x, -n.y, 6, '#CBD5E1', 215, 2.1);
      cutMark(e, '#F1F5F9', 168, 1.1);
    } else if (xsil) {
      // v23.2.0 SILVER — the v23.1.1 silver-white sparks out of the blade
      spark(x, y, 18, ultCol('sword', e.s).a, 300);
      sparkCone(x, y, n.x, n.y, 12, ultCol('sword', e.s).hot, 330, 1.15);
      sparkCone(x, y, -n.x, -n.y, 6, ultCol('sword', e.s).b, 215, 2.1);
      cutMark(e, ultCol('sword', e.s).hot, 168, 1.1);
    } else {
      // the sparks: gold out of the blade, white back through it
      spark(x, y, 18, ULT_COL.sword.a, 300);
      sparkCone(x, y, n.x, n.y, 12, ULT_COL.sword.hot, 330, 1.15);
      sparkCone(x, y, -n.x, -n.y, 6, ULT_COL.sword.b, 215, 2.1);
      cutMark(e, ULT_COL.sword.hot, 168, 1.1);
    }
    S.flash = Math.min(0.78, S.flash + 0.11);
    S.hitFlash = 0.32;
    S.goldTint = xblk ? 0 : 0.22;   // no gold wash on the BLACK (흑섬) side
    S.freeze = Math.max(S.freeze, 0.13);
    punch(n.x, n.y, 24);
    if (xsil) tfxOff();
  }

  // every OTHER ultimate's own blow (the dagger vortex above all): one step
  // louder than an ordinary hit — three rings, a big impact, a wider spark
  // cone, the white accent and a longer kick, on a small budget so a flurry of
  // them cannot strobe the screen.
  var ultHitT = -9;
  function ultHitBurst(e) {
    var n = hitNormal(e), x = wx(e.x), y = wy(e.y);
    var pal = fxPal(e.s);   // v23.1.0 — 2v2 team burst
    for (var i = 0; i < 3; i++) ring(e.x, e.y, i === 1 ? '#ffffff' : pal.bright, 3 + i * 3);
    impactRing(e.x, e.y, n.x, n.y, pal.main, true);
    sparkCone(x, y, n.x, n.y, 22, '#ffffff', 290, 1.3);
    sparkCone(x, y, -n.x, -n.y, 12, pal.bright, 210, 2.2);
    spark(x, y, 14, pal.main, 200);
    cutMark(e, '#ffffff', 130, 0.9);
    S.hitFlash = 1;
    if (S.now - ultHitT > 0.08) {
      ultHitT = S.now;
      S.freeze = Math.max(S.freeze, 0.07);
      punch(n.x, n.y, 19);
      S.flash = Math.min(0.62, S.flash + 0.11);
    }
  }

  // 🧛 PIERCING BLOOD's blow — the stream going THROUGH a body. It is not a
  // blade landing: the mark it leaves is a hole punched along the flow, so the
  // burst is drawn on the beam's own line (the caster's locked `ultAim`) —
  // a crimson shockwave, a white-hot streak through the body, the splatter
  // thrown ahead of it, and a hard kick.
  function vampireBurst(e) {
    tfxOn(e.s);
    var n = hitNormal(e), x = wx(e.x), y = wy(e.y);
    var UC = ultCol('vampire', e.s);
    for (var i = 0; i < 3; i++) ring(e.x, e.y, i === 1 ? '#FFFFFF' : UC.a, 3.4 + i * 3.6);
    impactRing(e.x, e.y, n.x, n.y, UC.a, true);
    var cb = S.st.b[e.s];
    var ba = (cb && cb.ultAim !== undefined) ? cb.ultAim : Math.atan2(-n.y, -n.x);
    var bux = Math.cos(ba), buy = Math.sin(ba);
    var pnx = -buy, pny = bux;
    // the streak through the body, along the flow: white core in a crimson glow
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    var sl = 96 * (1 + 0.35 * Math.min(1, Math.abs(e.d || 0) / 30));
    ctx.beginPath();
    ctx.moveTo(x - bux * sl, y - buy * sl);
    ctx.lineTo(x + bux * sl, y + buy * sl);
    ctx.strokeStyle = 'rgba(159,18,57,.75)'; ctx.lineWidth = 26; ctx.stroke();
    ctx.strokeStyle = 'rgba(140,13,36,.88)'; ctx.lineWidth = 13; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,236,238,.95)'; ctx.lineWidth = 4.4; ctx.stroke();
    ctx.restore();
    sparkCone(x, y, bux, buy, 20, BLOOD.warm, 340, 0.85);
    sparkCone(x, y, -bux, -buy, 12, UC.b, 210, 1.6);
    spark(x + pnx * 10, y + pny * 10, 10, UC.a, 240);
    spark(x - pnx * 10, y - pny * 10, 10, UC.a, 240);
    cutMark(e, BLOOD.warm, 160, 1.1);
    S.hitFlash = 1;
    if (S.now - ultHitT > 0.08) {
      ultHitT = S.now;
      S.freeze = Math.max(S.freeze, 0.075);
      punch(n.x, n.y, 20);
      S.flash = Math.min(0.62, S.flash + 0.12);
    }
    tfxOff();
  }

  // the taut crimson thread a WITCH HUNTER blow leaves behind (0.34 s)
  function drawLinks() {
    if (!S.links || !S.links.length || !S.st) return;
    for (var i = 0; i < S.links.length; i++) {
      var L = S.links[i];
      var cb = S.st.b[L.side];
      if (!cb) continue;
      var f = L.t / L.life;
      if (f >= 1) continue;
      var a = (1 - f) * 0.85;
      var x0 = wx(L.x0), y0 = wy(L.y0), x1 = wx(cb.x), y1 = wy(cb.y);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(140,13,36,' + (a * 0.35).toFixed(3) + ')';
      ctx.lineWidth = 9 * (1 - f * 0.5);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,228,230,' + a.toFixed(3) + ')';
      ctx.lineWidth = 2.4 * (1 - f * 0.4);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.restore();
    }
  }

  // ⚔️ CUT MARK — the slash a blade's blow leaves, struck ACROSS the blow so it
  // reads as cut through the body, full length in ~4 frames, gone by 0.22 s.
  function cutMark(e, col, len, scale) {
    var n = hitNormal(e);
    var a = Math.atan2(n.y, n.x) + Math.PI * 0.5 + (Math.random() - 0.5) * 0.55;
    S.cuts.push({ x: e.x, y: e.y, a: a, len: len || 120, w: (scale || 1) * 10,
                  col: tfxCol(col || '#ffffff'), t: 0, life: 0.22 });
    if (S.cuts.length > 14) S.cuts.shift();
  }

  function drawCuts() {
    if (!S.cuts.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = 0; i < S.cuts.length; i++) {
      var c = S.cuts[i];
      var k = c.t / c.life, f = Math.max(0, 1 - k);
      var grow = Math.min(1, c.t / 0.06);
      var L = c.len * (0.42 + 0.58 * grow) * 0.5;
      var cx = wx(c.x), cy = wy(c.y);
      var ux = Math.cos(c.a) * L, uy = Math.sin(c.a) * L;
      // the glow, then the body, then the white-hot core
      ctx.globalAlpha = f * 0.30;
      ctx.strokeStyle = c.col; ctx.lineWidth = c.w * 2.2;
      ctx.beginPath(); ctx.moveTo(cx - ux, cy - uy); ctx.lineTo(cx + ux, cy + uy); ctx.stroke();
      ctx.globalAlpha = f * 0.85;
      ctx.lineWidth = c.w * 0.75;
      ctx.beginPath(); ctx.moveTo(cx - ux * 0.92, cy - uy * 0.92); ctx.lineTo(cx + ux * 0.92, cy + uy * 0.92); ctx.stroke();
      ctx.globalAlpha = f * 0.95;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, c.w * 0.22);
      ctx.beginPath(); ctx.moveTo(cx - ux, cy - uy); ctx.lineTo(cx + ux, cy + uy); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // how far a ray from (x, y) gets before it leaves the arena, in design px
  function rimDist(x, y, dx, dy) {
    var tx = dx > 0 ? (AR.x + AR.s - x) / dx : (dx < 0 ? (AR.x - x) / dx : 1e9);
    var ty = dy > 0 ? (AR.y + AR.s - y) / dy : (dy < 0 ? (AR.y - y) / dy : 1e9);
    return Math.min(tx, ty);
  }

  // ⚔️ EXCALIBUR'S STORM, DRAWN — every line here is read back out of the one
  // short record excaliburBurst wrote, so the picture can only ever be the blow
  // that really landed. Clipped to the floor, and drawn with 'lighter' because
  // gold paint over the near-black floor turns olive unless it ADDS light.
  // One pillar + one flare + four rings + one cross = six gradient fills and a
  // handful of strokes a frame for a third of a second: nothing at 60 fps.
  function drawExcal() {
    if (!S.excal.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    var top = AR.y, bot = AR.y + AR.s;
    var tfxPrev = TFX, tfxPrevF = TFXF;
    for (var i = 0; i < S.excal.length; i++) {
      var ex = S.excal[i];
      var t = ex.t, k = Math.min(1, t / ex.life);
      var fa = 1 - k * k;                   // full on the first frame, held, then let go
      var fc = Math.pow(fa, 0.45);           // the white cores hold their heat to the end
      if (fa <= 0.01) continue;
      var grow = Math.min(1, t / 0.05);     // out of the contact in three frames
      var cx = wx(ex.x), cy = wy(ex.y);

      if (ex.blk) {
        tfxOff();
        // ================================================================
        // v23.2.0 — 2v2 BLACK (흑섬) EXCALIBUR: source-over, the same geometry
        // and clocks as the gold storm below, but INK wrapped in a thin
        // SILVER-WHITE rim (CBD5E1 haze · E2E8F0 edge · F1F5F9 highlight).
        // ================================================================
        ctx.globalCompositeOperation = 'source-over';

        // ---- the INK pillar: a black column with a silver-white rim on both
        // edges (halo -> rim -> ink body -> ink heart)
        var upB = cy - top, dnB = bot - cy;
        var y0B = cy - upB * grow, y1B = cy + dnB * grow;
        var hwB = 108 * (0.50 + 0.50 * Math.min(1, t / 0.07));
        var hgB = ctx.createLinearGradient(cx - hwB, 0, cx + hwB, 0);
        hgB.addColorStop(0.000, 'rgba(203,213,225,0)');
        hgB.addColorStop(0.120, 'rgba(203,213,225,' + (0.07 * fa).toFixed(3) + ')');
        hgB.addColorStop(0.230, 'rgba(203,213,225,' + (0.30 * fa).toFixed(3) + ')');
        hgB.addColorStop(0.305, 'rgba(226,232,240,' + (0.78 * fa).toFixed(3) + ')');
        hgB.addColorStop(0.345, 'rgba(241,245,249,' + (0.96 * fa).toFixed(3) + ')');
        hgB.addColorStop(0.380, 'rgba(5,6,8,' + (0.97 * fa).toFixed(3) + ')');
        hgB.addColorStop(0.500, 'rgba(13,16,23,' + (0.97 * fa).toFixed(3) + ')');
        hgB.addColorStop(0.620, 'rgba(5,6,8,' + (0.97 * fa).toFixed(3) + ')');
        hgB.addColorStop(0.655, 'rgba(241,245,249,' + (0.96 * fa).toFixed(3) + ')');
        hgB.addColorStop(0.695, 'rgba(226,232,240,' + (0.78 * fa).toFixed(3) + ')');
        hgB.addColorStop(0.770, 'rgba(203,213,225,' + (0.30 * fa).toFixed(3) + ')');
        hgB.addColorStop(0.880, 'rgba(203,213,225,' + (0.07 * fa).toFixed(3) + ')');
        hgB.addColorStop(1.000, 'rgba(203,213,225,0)');
        ctx.fillStyle = hgB;
        ctx.fillRect(cx - hwB, y0B, hwB * 2, y1B - y0B);
        // the deepest ink down the heart of the pillar (never a white-hot line)
        var cwB = 16 * (0.6 + 0.4 * fc);
        ctx.fillStyle = 'rgba(5,6,8,' + (0.85 * fc).toFixed(3) + ')';
        ctx.fillRect(cx - cwB, y0B, cwB * 2, y1B - y0B);

        // ---- the CONTACT FLARE: a silver-white heart bursting into ink
        var frB = 44 + 92 * k;
        var rgB = ctx.createRadialGradient(cx, cy, 0, cx, cy, frB);
        rgB.addColorStop(0.00, 'rgba(241,245,249,' + (0.95 * fa).toFixed(3) + ')');
        rgB.addColorStop(0.18, 'rgba(226,232,240,' + (0.82 * fa).toFixed(3) + ')');
        rgB.addColorStop(0.34, 'rgba(5,6,8,' + (0.95 * fa).toFixed(3) + ')');
        rgB.addColorStop(0.68, 'rgba(13,16,23,' + (0.72 * fa).toFixed(3) + ')');
        rgB.addColorStop(1.00, 'rgba(5,6,8,0)');
        ctx.fillStyle = rgB;
        ctx.beginPath(); ctx.arc(cx, cy, frB, 0, Math.PI * 2); ctx.fill();

        // ---- four ink shockwaves: each a silver-rimmed ink ring (rim, then ink)
        for (var wvB = 0; wvB < 4; wvB++) {
          var wtB = (t - wvB * 0.026) / (ex.life * 0.86);
          if (wtB <= 0 || wtB >= 1) continue;
          var rrB = AR.s * (0.20 + wvB * 0.155) * (1 - Math.pow(1 - wtB, 2.4));
          var waB = Math.pow(1 - wtB, 1.6) * (wvB === 0 ? 0.92 : 0.70);
          var lwB = Math.max(1.3, (6.6 - wvB * 1.3) * (0.65 + 0.35 * (1 - wtB)));
          ctx.beginPath(); ctx.arc(cx, cy, rrB, 0, Math.PI * 2);
          ctx.strokeStyle = wvB === 0 ? 'rgba(241,245,249,' + waB.toFixed(3) + ')'
                          : wvB === 1 ? 'rgba(226,232,240,' + waB.toFixed(3) + ')'
                                      : 'rgba(203,213,225,' + waB.toFixed(3) + ')';
          ctx.lineWidth = lwB * 2.15;
          ctx.stroke();
          ctx.beginPath(); ctx.arc(cx, cy, rrB, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(5,6,8,' + Math.min(1, waB + 0.06).toFixed(3) + ')';
          ctx.lineWidth = lwB;
          ctx.stroke();
        }

        // ---- the great INK cross: silver haze -> silver-white rim -> ink blade
        // -> the blade's own thin silver glint down the middle
        var armB = (18 + 16 * grow) * (0.45 + 0.55 * fa);
        for (var axB = 0; axB < 2; axB++) {
          for (var sgB = -1; sgB <= 1; sgB += 2) {
            var anB = ex.a + axB * Math.PI * 0.5 + (sgB < 0 ? Math.PI : 0);
            var dxB = Math.cos(anB), dyB = Math.sin(anB);
            var RB = rimDist(cx, cy, dxB, dyB);
            var w0B = armB;
            var pxB = -dyB, pyB = dxB;
            var txB = cx + dxB * RB, tyB = cy + dyB * RB;
            // 1 · the silver haze around the arm
            ctx.strokeStyle = 'rgba(203,213,225,' + (0.20 * fa).toFixed(3) + ')';
            ctx.lineWidth = w0B * 1.95;
            ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(txB, tyB); ctx.stroke();
            // 2 · the crisp silver-white rim, tapering out to the floor's edge
            var rmgB = ctx.createLinearGradient(cx, cy, txB, tyB);
            rmgB.addColorStop(0.00, 'rgba(241,245,249,' + (0.96 * fa).toFixed(3) + ')');
            rmgB.addColorStop(0.45, 'rgba(226,232,240,' + (0.86 * fa).toFixed(3) + ')');
            rmgB.addColorStop(0.80, 'rgba(203,213,225,' + (0.42 * fa).toFixed(3) + ')');
            rmgB.addColorStop(1.00, 'rgba(203,213,225,0)');
            ctx.strokeStyle = rmgB;
            ctx.lineWidth = w0B * 1.36;
            ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(txB, tyB); ctx.stroke();
            // 3 · the ink blade itself (black at the contact -> ink -> out at the tip)
            var agB = ctx.createLinearGradient(cx, cy, txB, tyB);
            agB.addColorStop(0.00, 'rgba(5,6,8,' + (0.97 * fa).toFixed(3) + ')');
            agB.addColorStop(0.45, 'rgba(13,16,23,' + (0.95 * fa).toFixed(3) + ')');
            agB.addColorStop(0.80, 'rgba(5,6,8,' + (0.72 * fa).toFixed(3) + ')');
            agB.addColorStop(1.00, 'rgba(5,6,8,0)');
            ctx.fillStyle = agB;
            ctx.beginPath();
            ctx.moveTo(cx + pxB * w0B, cy + pyB * w0B);
            ctx.lineTo(txB + pxB * 1.6, tyB + pyB * 1.6);
            ctx.lineTo(txB - pxB * 1.6, tyB - pyB * 1.6);
            ctx.lineTo(cx - pxB * w0B, cy - pyB * w0B);
            ctx.closePath();
            ctx.fill();
            // 4 · the thin silver glint down the blade (the old white-hot cut line)
            ctx.strokeStyle = 'rgba(226,232,240,' + (0.85 * fc).toFixed(3) + ')';
            ctx.lineWidth = Math.max(1, (axB ? 1.8 : 2.4) * (0.40 + 0.60 * fc));
            ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(txB, tyB); ctx.stroke();
          }
        }
        continue;
      }
      // v23.2.0 — 2v2 SILVER re-enters its team tfx scope here, so tfxCol maps
      // this storm's gold literals onto the SILVER ramp (#94A3B8→#E2E8F0→#F8FAFC,
      // the v23.1.1 silver-white light); 1v1 / FFA / RAID draw the gold storm
      // with no scope.
      if (team2v2() && !fxIsBlackSide(ex.s)) tfxOn(ex.s); else tfxOff();
      ctx.globalCompositeOperation = 'lighter';

      // ---- the light pillar: it PUNCHES out of the contact and through both
      // edges of the floor at once, then stands as a straight column of light
      var up = cy - top, dn = bot - cy;
      var y0 = cy - up * grow, y1 = cy + dn * grow;
      var hw = 108 * (0.50 + 0.50 * Math.min(1, t / 0.07));
      var hg = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
      hg.addColorStop(0.00, 'rgba(250,204,21,0)');
      hg.addColorStop(0.22, 'rgba(250,204,21,' + (0.16 * fa).toFixed(3) + ')');
      hg.addColorStop(0.34, 'rgba(253,196,32,' + (0.42 * fa).toFixed(3) + ')');
      hg.addColorStop(0.42, 'rgba(253,224,71,' + (0.78 * fa).toFixed(3) + ')');
      hg.addColorStop(0.485, 'rgba(255,251,235,' + (0.95 * fa).toFixed(3) + ')');
      hg.addColorStop(0.515, 'rgba(255,251,235,' + (0.95 * fa).toFixed(3) + ')');
      hg.addColorStop(0.58, 'rgba(253,224,71,' + (0.78 * fa).toFixed(3) + ')');
      hg.addColorStop(0.66, 'rgba(253,196,32,' + (0.42 * fa).toFixed(3) + ')');
      hg.addColorStop(0.78, 'rgba(250,204,21,' + (0.16 * fa).toFixed(3) + ')');
      hg.addColorStop(1.00, 'rgba(250,204,21,0)');
      ctx.fillStyle = hg;
      ctx.fillRect(cx - hw, y0, hw * 2, y1 - y0);
      // the white-hot core inside it — a narrow strip the eye reads as a laser
      var cw = 16 * (0.6 + 0.4 * fc);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.62 * fc).toFixed(3) + ')';
      ctx.fillRect(cx - cw, y0, cw * 2, y1 - y0);

      // ---- the CONTACT FLARE: the white heart the whole storm comes out of
      var fr = 44 + 92 * k;
      var rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, fr);
      rg.addColorStop(0.00, 'rgba(255,255,255,' + (0.85 * fa).toFixed(3) + ')');
      rg.addColorStop(0.30, 'rgba(255,251,235,' + (0.52 * fa).toFixed(3) + ')');
      rg.addColorStop(0.66, 'rgba(253,224,71,' + (0.20 * fa).toFixed(3) + ')');
      rg.addColorStop(1.00, 'rgba(250,204,21,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(cx, cy, fr, 0, Math.PI * 2); ctx.fill();

      // ---- four big shockwaves, each setting off a beat after the last
      for (var wv = 0; wv < 4; wv++) {
        var wt = (t - wv * 0.026) / (ex.life * 0.86);
        if (wt <= 0 || wt >= 1) continue;
        var rr = AR.s * (0.20 + wv * 0.155) * (1 - Math.pow(1 - wt, 2.4));
        var wa = Math.pow(1 - wt, 1.6) * (wv === 0 ? 0.92 : 0.70);
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.strokeStyle = wv === 0 ? 'rgba(255,255,255,' + wa.toFixed(3) + ')'
                        : wv === 1 ? 'rgba(255,251,235,' + wa.toFixed(3) + ')'
                                   : 'rgba(253,224,71,' + wa.toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.3, (6.6 - wv * 1.3) * (0.65 + 0.35 * (1 - wt)));
        ctx.stroke();
      }

      // ---- the great gold cross: two arms through the contact, each of the
      // four tips running out to the floor's rim and tapering to a point there.
      // Each arm is three passes — a soft gold aura, the gold blade body, and a
      // white-hot cut line inside it — so it reads as a slash of light, not a
      // painted wedge.
      var arm = (18 + 16 * grow) * (0.45 + 0.55 * fa);
      for (var ax = 0; ax < 2; ax++) {
        for (var sg = -1; sg <= 1; sg += 2) {
          var an = ex.a + ax * Math.PI * 0.5 + (sg < 0 ? Math.PI : 0);
          var dx = Math.cos(an), dy = Math.sin(an);
          var R = rimDist(cx, cy, dx, dy);
          var w0 = arm;
          var px = -dy, py = dx;              // across the arm
          var tx2 = cx + dx * R, ty2 = cy + dy * R;
          // 1 · the aura around the blade
          ctx.strokeStyle = 'rgba(250,204,21,' + (0.26 * fa).toFixed(3) + ')';
          ctx.lineWidth = w0 * 1.9;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx2, ty2); ctx.stroke();
          // 2 · the blade itself
          var ag = ctx.createLinearGradient(cx, cy, tx2, ty2);
          ag.addColorStop(0.00, 'rgba(255,251,235,' + (0.90 * fa).toFixed(3) + ')');
          ag.addColorStop(0.12, 'rgba(253,224,71,' + (0.95 * fa).toFixed(3) + ')');
          ag.addColorStop(0.45, 'rgba(250,204,21,' + (0.80 * fa).toFixed(3) + ')');
          ag.addColorStop(0.80, 'rgba(217,164,6,' + (0.38 * fa).toFixed(3) + ')');
          ag.addColorStop(1.00, 'rgba(180,120,4,0)');
          ctx.fillStyle = ag;
          ctx.beginPath();
          ctx.moveTo(cx + px * w0, cy + py * w0);
          ctx.lineTo(tx2 + px * 1.6, ty2 + py * 1.6);
          ctx.lineTo(tx2 - px * 1.6, ty2 - py * 1.6);
          ctx.lineTo(cx - px * w0, cy - py * w0);
          ctx.closePath();
          ctx.fill();
          // 3 · the white-hot cut line inside the blade
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.92 * fc).toFixed(3) + ')';
          ctx.lineWidth = Math.max(1, (ax ? 2.2 : 3.0) * (0.40 + 0.60 * fc));
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx2, ty2); ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    TFX = tfxPrev; TFXF = tfxPrevF;
  }

  function drawBolts() {
    if (!S.bolts.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < S.bolts.length; i++) {
      var bo = S.bolts[i];
      var a = Math.max(0, 1 - bo.t / bo.life);
      var bblk = fxIsBlackSide(bo.s);      // v23.1.1 — BLACK: ink bolt, source-over
      if (team2v2() && bo.s !== undefined) ctx.globalCompositeOperation = bblk ? 'source-over' : 'lighter';
      if (bblk) {
        // v23.2.0 — BLACK (흑섬) lightning: a deep black stroke wrapped in a
        // thin silver-white rim, so the bolt lifts off the slate floor:
        // CBD5E1 halo -> E2E8F0/F1F5F9 rim -> #050608 core -> #0D1017 glint
        ctx.globalAlpha = a * 0.30;
        strokePts(bo.pts, '#CBD5E1', bo.w * 3.6);
        ctx.globalAlpha = a * 0.96;
        strokePts(bo.pts, bo.hot ? '#F1F5F9' : '#E2E8F0', bo.w * 2.05);
        ctx.globalAlpha = a * 0.99;
        strokePts(bo.pts, '#050608', bo.w * 1.12);
        ctx.globalAlpha = a * 0.85;
        strokePts(bo.pts, '#0D1017', bo.w * 0.34);
        continue;
      }
      var col = bo.hot ? '34,211,238' : '253,224,71';
      // v23.1.0 — 2v2: the bolt wears the caster's team light (BLACK point grey / white-hot, SILVER silver)
      var bHex = 'rgba(' + col + ',1)';
      if (team2v2() && bo.s !== undefined) { var bfx = teamFxPal(bo.s); bHex = bo.hot ? bfx.hot : bfx.a; }
      ctx.globalAlpha = a * 0.18;
      strokePts(bo.pts, bHex, bo.w * 4.2);
      ctx.globalAlpha = a * 0.95;
      strokePts(bo.pts, bHex, bo.w);
      ctx.globalAlpha = a;
      strokePts(bo.pts, 'rgba(255,255,255,1)', bo.w * 0.45);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // ---- the charge every ultimate shows before it strikes -------------------
  function drawUltCharge(b, side) {
    var ch = b.ch, t = b.ultT;
    // 🦔 SPIKE BARRIER has no cast motion at all (the user's rule): the shield
    // is simply on, so the charge beat is skipped for the aura kind.
    if (ch.ultKind === 'aura') return;
    // 🥊 WEAVE DASH fires every 2.0 s and draws its own ghosts (drawBoxerFx)
    if (ch.ultKind === 'weave') return;
    var span = (ch.ultWind || 0) > 0 ? ch.ultWind : 0.42;
    if (t > span + 0.08) return;
    var tint = ultCol(ch.id, side);
    var rgb = tint ? tint.rgb : P[side].rgb;
    var cx = wx(b.x), cy = wy(b.y), r = b.r * unitPx;
    var k = Math.min(1, t / span), e = k * k;
    var R = r * (3.2 - 1.7 * e);
    var a = 0.22 + 0.78 * k;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();

    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(' + rgb + ',' + (a * 0.85).toFixed(3) + ')';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.72, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.42).toFixed(3) + ')';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.lineCap = 'round';
    for (var i = 0; i < 10; i++) {
      var ang2 = i * Math.PI * 0.2 + S.now * 1.7;
      var r0 = R * (0.86 + 0.10 * Math.sin(S.now * 9 + i));
      var r1 = r0 + r * 0.55 * (1 - e);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang2) * r0, cy + Math.sin(ang2) * r0);
      ctx.lineTo(cx + Math.cos(ang2) * r1, cy + Math.sin(ang2) * r1);
      ctx.strokeStyle = 'rgba(' + rgb + ',' + (a * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, r + 3 + 6 * e, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.60).toFixed(3) + ')';
    ctx.lineWidth = 2 + 2.2 * e;
    ctx.stroke();
    ctx.restore();
  }

  // ---- 🐾 TOXIC BURST's charge: three talon arcs that sharpen as it fills ---
  function drawClawCharge(b, side) {
    var ch = b.ch, t = b.ultT, wind = ch.ultWind || 0;
    if (t > wind + 0.02) return;
    tfxOn(side);
    var aim = b.ultAim === undefined ? (b.ang || 0) : b.ultAim;
    var k = wind > 0 ? Math.min(1, t / wind) : 1;
    var cx = wx(b.x), cy = wy(b.y), r = b.r * unitPx;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = -1; i <= 1; i++) {
      var aq = aim + i * 0.22;
      var rOut = r * (2.1 + 1.5 * k) + i * 4;
      ctx.beginPath();
      ctx.arc(cx, cy, rOut, aq - 0.26, aq + 0.26);
      ctx.strokeStyle = 'rgba(168,85,247,' + (0.26 + 0.34 * k).toFixed(3) + ')';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, rOut - 2, aq - 0.22, aq + 0.22);
      ctx.strokeStyle = 'rgba(192,132,252,' + (0.55 + 0.40 * k).toFixed(3) + ')';
      ctx.lineWidth = 3.4;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r + 3 + 5 * k, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(192,132,252,' + (0.40 + 0.40 * k).toFixed(3) + ')';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
    tfxOff();
  }

  // ---- EXCALIBUR's half-turn: one wide luminous golden crescent -------------
  function drawSwordCrescent(b) {
    if (!ultVis(b)) return;
    var wind = b.ch.ultWind || 0;
    if (b.ultT < wind) return;
    var cx = wx(b.x), cy = wy(b.y);
    var rTip = (b.r + E.wepLen(b)) * unitPx;
    // the swept arc is read from the ENGINE's own sweep clock, never from the
    // difference of two normalised angles (a wrapped angle would paint the
    // whole circle instead of half of it)
    var swT = b.ch.ultSweep || 0.42;
    var span = Math.PI * Math.min(1, (b.ultT - wind) / swT);
    if (span < 0.01) return;
    // v23.1.2 — EXCALIBUR crescent restored to original gold + 'lighter' in all
    // modes: step out of the caller's 2v2 team tint scope for this draw only
    var tfxPrev = TFX, tfxPrevF = TFXF;
    tfxOff();
    // v23.2.0 — EXCALIBUR crescent by side inside 2v2: BLACK draws 흑섬 (ink
    // band, silver rim, source-over); SILVER restores the v23.1.1 silver-white
    // light (its tfx scope + 'lighter'); 1v1 / FFA / RAID keep the gold crescent.
    var cblk = fxIsBlackSide(b.side);
    var csil = team2v2() && !cblk;
    var a0 = b.ultBack === undefined ? b.wep.ang - span : b.ultBack;
    var fade = b.ultDone ? Math.max(0, Math.min(1, b.ultAct / 0.34)) : 1;
    var rIn = rTip * 0.70, rOut = rTip * 1.02;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    // light ADDS to what is under it: without this a translucent gold over a
    // near-black floor turns olive instead of glowing
    ctx.globalCompositeOperation = 'lighter';
    if (csil) tfxOn(b.side);   // v23.2.0 SILVER — tfxCol maps the gold → silver-white
    var a1 = a0 + span;
    ctx.beginPath();
    ctx.arc(cx, cy, rOut, a0, a1);
    ctx.arc(cx, cy, rIn, a1, a0, true);
    ctx.closePath();
    var cg = ctx.createRadialGradient(cx, cy, rIn, cx, cy, rOut);
    if (cblk) {
      // ================================================================
      // v23.2.0 — 2v2 BLACK (흑섬) EXCALIBUR crescent: source-over.  The swept
      // band is INK (inner edge #050608 -> #0D1017 heart -> #050608) held
      // between a silver-white rim on its INNER edge and a brighter one on
      // its OUTER (blade-tip) edge — CBD5E1 -> E2E8F0 -> F1F5F9.
      // ================================================================
      ctx.globalCompositeOperation = 'source-over';
      cg.addColorStop(0.000, 'rgba(203,213,225,0)');
      cg.addColorStop(0.030, 'rgba(203,213,225,' + (0.34 * fade).toFixed(3) + ')');
      cg.addColorStop(0.075, 'rgba(226,232,240,' + (0.92 * fade).toFixed(3) + ')');
      cg.addColorStop(0.125, 'rgba(5,6,8,' + (0.82 * fade).toFixed(3) + ')');
      cg.addColorStop(0.300, 'rgba(5,6,8,' + (0.95 * fade).toFixed(3) + ')');
      cg.addColorStop(0.560, 'rgba(13,16,23,' + (0.96 * fade).toFixed(3) + ')');
      cg.addColorStop(0.840, 'rgba(5,6,8,' + (0.97 * fade).toFixed(3) + ')');
      cg.addColorStop(0.885, 'rgba(241,245,249,' + (0.97 * fade).toFixed(3) + ')');
      cg.addColorStop(0.945, 'rgba(226,232,240,' + (0.90 * fade).toFixed(3) + ')');
      cg.addColorStop(1.000, 'rgba(203,213,225,0)');
      ctx.fillStyle = cg;
      ctx.fill();
      // the silver-white outer rim of the slash, brightest where the blade is
      for (var jB = 0; jB < 3; jB++) {
        var fAB = 0.40 + jB * 0.20;
        ctx.beginPath();
        ctx.arc(cx, cy, rOut * (0.94 + jB * 0.02), a0 + span * fAB, a1);
        ctx.strokeStyle = jB === 2 ? 'rgba(241,245,249,' + (0.90 * fade).toFixed(3) + ')'
                                   : 'rgba(203,213,225,' + (0.50 * fade).toFixed(3) + ')';
        ctx.lineWidth = 2.4 + jB * 3.2;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
      TFX = tfxPrev; TFXF = tfxPrevF;
      return;
    }
    cg.addColorStop(0.00, 'rgba(250,204,21,0)');
    cg.addColorStop(0.30, 'rgba(253,224,71,' + (0.62 * fade).toFixed(3) + ')');
    cg.addColorStop(0.60, 'rgba(253,224,71,' + (0.95 * fade).toFixed(3) + ')');
    cg.addColorStop(0.84, 'rgba(255,251,235,' + (fade).toFixed(3) + ')');
    cg.addColorStop(1.00, 'rgba(255,251,235,' + (0.60 * fade).toFixed(3) + ')');
    ctx.fillStyle = cg;
    ctx.fill();

    // the hot outer rim of the slash, brightest where the blade is
    for (var j = 0; j < 3; j++) {
      var fA = 0.40 + j * 0.20;
      ctx.beginPath();
      ctx.arc(cx, cy, rOut * (0.92 + j * 0.02), a0 + span * fA, a1);
      ctx.strokeStyle = j === 2 ? 'rgba(255,251,235,' + (0.80 * fade).toFixed(3) + ')'
                                : 'rgba(253,224,71,' + (0.42 * fade).toFixed(3) + ')';
      ctx.lineWidth = 2.4 + j * 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
    TFX = tfxPrev; TFXF = tfxPrevF;
  }

  var EDGE = 5.4;            // rim thickness in design px — outer edge sits exactly on b.r
  var RIM  = '#0a0c10';      // THE RIM: the same black as the face ink, and the ball's one outline

  /* ===================================================================== FACE
     THE BALL'S FACE IS THE USER'S OWN DOODLE SHEET (attachments/2026-12-11/
     IMG_9690): one black pen on the fighter's colour, nothing filled but a
     mouth cavity and a tongue, no brows, no white stickers — the four meme
     cells the user pointed at, drawn at the ball's own scale.

       기본      무거운 눈꺼풀 밑 흰 반달 눈 2개 + `-` 입        (두 번째 줄 3번)
       피격      굵은 `x x` + 혀 내민 검은 입                     (맨 윗줄 4번)
                                                            a blow + 0.30 s
       어지러움  `@ @` 소용돌이 눈 + `﹏` 물결 입                  (맨 윗줄 1번)
                                                            a HAMMER launch
                                                            and a STUN (`stunT > 0`,
                                                            2026-12-22, the user:
                                                            「스턴걸린 표정은
                                                            빙글눈으로 해줘」)
       필살기    `\` `/` 찌푸린 눈 + `^` 입                       (맨 아랫줄 5번)
                                                            an ultimate, and
                                                            SHADOW FRENZY

     SHADOW FRENZY IS ONE MOOD FOR THE WHOLE SIDE (2026-12-11, the user's
     instruction): the engine stamps `surge = true` on the cell in the body slot
     AND on every daughter cell for the whole cast, so all of them wear the
     필살기 face together — a frenzied swarm is one angry thing, not a big angry
     ball followed by eight blank ones. A cell that is thrown by the hammer
     (`kHold > 0`) keeps `@ @`, and a cell just struck keeps `x x` for its
     0.30 s — the body's own state is the truer picture of that cell.

     and one the sheet already had: `X X` + a small mouth for a KO body.

     NO 빈사 FACE (2026-12-11, the user took the `T^T` out): a body under 30 %
     HP keeps the 기본 face until it is struck, launched or out — so low HP is
     read from the HP bar only, never from the face.

     PRIORITY, and why: a body thrown by the hammer keeps `kHold > 0` for
     STATS.launchHold (0.5 s). The page reads that field straight off the
     engine's own body / cell object — the engine is not touched — so the dizzy
     `@ @` face owns the whole flight and outranks the 0.30 s hit face that
     fires in the same instant. A stunned body (`stunT > 0`, boxer finisher /
     hook slam) wears that same dizzy `@ @` face for the whole stun window
     (2026-12-22, the user: 「스턴걸린 표정은 빙글눈으로 해줘」). KO outranks
     everything (the body is out), then a launch / stun, then a cast's own
     ultimate, then a blow, then the frenzy face, then 기본.

     Every measurement is a fraction of R, the ball's radius, so the same face
     fits a fighter and a clone cell and never reaches the white hitbox ring.
     ----------------------------------------------------------------------- */
  var INK = '#0a0c10';   // THE pen: every line of the face, brows and mouths alike
  var WHT = '#ffffff';              // only an eye's sclera and the teeth / tongue

  function faceState(o) {
    if (!o || !(o.hp > 0)) return 'ko';
    var fl = o.flash || 0;
    if (fl > (o._fl || 0) + 0.22) o._painT = S.now + 0.30;    // a blow just landed
    o._fl = fl;
    // a launched body is still flying: dizzy owns the flight
    if (o.kHold > 0) return 'dizzy';
    // 🥊 a STUNNED body (alive, not KO) wears the same `@ @` dizzy face the
    // hammer launch already wears — the user's 빙글눈 (2026-12-22) — for the
    // whole stun window, outranking the 0.30 s hit face fired in that instant
    if (o.stunT > 0) return 'dizzy';
    if (o.ultAct > 0) return 'ult';
    if (o._painT && S.now < o._painT) return 'hit';
    // ⚔️ an AWAKENED berserker keeps the mad eyes for the rest of the fight (the
    // engine's own flag: hp <= awakeAt). A blow still drops it to `x x` for its
    // 0.30 s, so the hit is never lost
    if (o.awake) return 'ult';
    // SHADOW FRENZY — the engine's own flag, on the body slot and on every cell
    if (o.surge) return 'ult';
    return 'def';
  }

  // ONE PEN, ONE INK: every line of the face is the same solid black (#0a0c10)
  // with nothing white inside it. The only WHITE left on the face is an eye's
  // slit, a tongue or the teeth a mouth shows — exactly the sheet's language: a
  // black pen drawing on the ball, not white stickers on it. Black-only also
  // halves the stroke calls a mark needs, so ten swarm cells stay cheap.
  function bS(R, build, w) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); build();
    ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.stroke();
  }

  // a BLACK fill (a mouth cavity, a lid, a flat mouth): no keyline — it IS the ink
  function bF(R, build) {
    ctx.beginPath(); build();
    ctx.fillStyle = INK; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = 0.024 * R;
    ctx.strokeStyle = INK; ctx.stroke();
  }

  // a WHITE fill ringed in the same black (an eye's slit, a tongue, a tooth)
  function wF(R, build, e) {
    ctx.beginPath(); build();
    ctx.fillStyle = WHT; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = e || 0.030 * R;
    ctx.lineJoin = 'round'; ctx.stroke();
  }

  // one `x` eye — two crossed strokes, round-capped, the same pen as everything
  function xEye(R, cx, cy, d, w) {
    bS(R, function () {
      ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d);
      ctx.moveTo(cx + d, cy - d); ctx.lineTo(cx - d, cy + d);
    }, w);
  }

  // `@`: an Archimedean coil from the rim into the middle — the dizzy eye. A
  // clone cell is a few pixels wide, so it gets half the segments and stays
  // cheap across a 160-cell swarm.
  function coil(R, cx, cy, out, w) {
    // a cell's eye is a few pixels: fewer, wider turns read as a coil there
    // where 2.6 tight turns would ink a solid blob
    var big = R > 26, n = big ? 44 : 16, turns = big ? 2.6 : 1.7;
    bS(R, function () {
      for (var i = 0; i <= n; i++) {
        var f = i / n;
        var a = -Math.PI / 2 + f * turns * Math.PI * 2;
        var rad = out * (1 - f * 0.88);
        var px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
    }, w);
  }

  // ONE CHILL EYE — the sheet's second-row third cell: a white bowl of an eye
  // (flat top, round bottom, the part still showing under the lid), rimmed in
  // the same pen, then a heavy lid laid flat across the top with its pupil
  // hanging off the middle as a black wedge. Nothing mirrors here: the sheet's
  // two eyes are identical, and that sameness is what makes it look 시크 rather
  // than winking.
  function chillEye(R, cx, cy, rx, ry) {
    // THE LID CLOSED OVER THE TOP: the whole eye is ink to begin with and the
    // white is cut back out of it, so the rim keeps the sheet's weight right
    // into the corners, where a pair of thin strokes would go spindly.
    bF(R, function () {
      ctx.moveTo(cx - rx, cy + ry * 0.02);
      ctx.quadraticCurveTo(cx - rx * 0.98, cy + ry * 0.74, cx - rx * 0.38, cy + ry * 0.94);
      ctx.quadraticCurveTo(cx, cy + ry * 1.06, cx + rx * 0.38, cy + ry * 0.94);
      ctx.quadraticCurveTo(cx + rx * 0.98, cy + ry * 0.74, cx + rx, cy + ry * 0.02);
      ctx.quadraticCurveTo(cx, cy - ry * 0.06, cx - rx, cy + ry * 0.02);
      ctx.closePath();
    });
    // what is still open of the eye: one crescent between the sagging lid and
    // the bottom rim — widest across the middle, pinched to nothing at the ends
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.84, cy + ry * 0.20);
    ctx.quadraticCurveTo(cx, cy + ry * 0.44, cx + rx * 0.84, cy + ry * 0.20);
    ctx.quadraticCurveTo(cx + rx * 0.52, cy + ry * 0.82, cx, cy + ry * 0.80);
    ctx.quadraticCurveTo(cx - rx * 0.52, cy + ry * 0.82, cx - rx * 0.84, cy + ry * 0.20);
    ctx.closePath();
    ctx.fillStyle = WHT; ctx.fill();
    // the pupil, pressed up under the lid and tapering down into the crescent
    bF(R, function () {
      ctx.moveTo(cx - rx * 0.38, cy + ry * 0.02);
      ctx.lineTo(cx + rx * 0.38, cy + ry * 0.02);
      ctx.quadraticCurveTo(cx + rx * 0.30, cy + ry * 0.34, cx + rx * 0.13, cy + ry * 0.44);
      ctx.quadraticCurveTo(cx + rx * 0.02, cy + ry * 0.50, cx - rx * 0.13, cy + ry * 0.44);
      ctx.quadraticCurveTo(cx - rx * 0.30, cy + ry * 0.34, cx - rx * 0.38, cy + ry * 0.02);
      ctx.closePath();
    });
  }

  // 기본 — the sheet's second-row third face: the two chill eyes above and one
  // short `-` set a little low between them. The whole face is quieter than the
  // meme ones around it, which is the point: it is the mood the ball wears when
  // nothing is happening to it.
  function faceDef(x, y, R) {
    // 1.35x the first cut of this face (ex .238/.205/.160, mouth ±.035 at .205):
    // the chill eyes are a soft lens, so at the size the other four faces wear
    // they read as a small mark instead of a mood. Every offset and size here is
    // the old one x 1.35, so the proportions (eye gap, the `-` sitting low) are
    // exactly as before — only the footprint grew. Even at 1.35x the ink stops
    // around 0.61 R, well inside the white ring (r - EDGE) on the smallest ball.
    var ex = 0.321 * R, ey = -0.169 * R, rx = 0.277 * R, ry = 0.216 * R;
    chillEye(R, x - ex, y + ey, rx, ry);
    chillEye(R, x + ex, y + ey, rx, ry);
    bS(R, function () {
      ctx.moveTo(x - 0.047 * R, y + 0.277 * R);
      ctx.lineTo(x + 0.047 * R, y + 0.277 * R);
    }, 0.057 * R);
  }

  // 피격 — `x x` and a black open oval mouth with the tongue lolling out of its
  // right corner and down past the lip: the sheet's top fourth cell.
  function faceHit(x, y, R, noTongue) {
    var d = 0.140 * R;
    xEye(R, x - 0.290 * R, y - 0.155 * R, d, 0.088 * R);
    xEye(R, x + 0.290 * R, y - 0.155 * R, d, 0.088 * R);
    var my = y + 0.230 * R;
    bF(R, function () { ctx.ellipse(x - 0.030 * R, my, 0.290 * R, 0.128 * R, 0, 0, Math.PI * 2); });
    // 🕷️ v21.3 — the spider boss and its brood drop the tongue on the hit face:
    // beside the two white fangs (spiderFangs) the white tongue read as a
    // THIRD tooth, so they alone skip it and show exactly two teeth.
    if (!noTongue) {
      // the tongue: white, ringed by the same pen, one crease down its middle
      var tX = x + 0.075 * R, tY = my + 0.070 * R;
      var tong = function () {
        ctx.moveTo(tX - 0.078 * R, tY - 0.010 * R);
        ctx.quadraticCurveTo(tX - 0.090 * R, tY + 0.180 * R, tX - 0.030 * R, tY + 0.228 * R);
        ctx.quadraticCurveTo(tX + 0.032 * R, tY + 0.278 * R, tX + 0.102 * R, tY + 0.238 * R);
        ctx.quadraticCurveTo(tX + 0.158 * R, tY + 0.198 * R, tX + 0.152 * R, tY + 0.085 * R);
        ctx.lineTo(tX + 0.146 * R, tY - 0.010 * R);
        ctx.closePath();
      };
      wF(R, tong, 0.030 * R);
      bS(R, function () {
        ctx.moveTo(tX + 0.058 * R, tY + 0.010 * R);
        ctx.quadraticCurveTo(tX + 0.045 * R, tY + 0.120 * R, tX + 0.022 * R, tY + 0.200 * R);
      }, 0.026 * R);
    }
  }

  // 어지러움 — `@ @` and `﹏`: hit so hard the eyes are spinning coils and the
  // mouth is one wavy line. This is the face that owns a hammer launch.
  function faceDizzy(x, y, R) {
    var out = 0.185 * R, w = 0.048 * R;
    coil(R, x - 0.290 * R, y - 0.125 * R, out, w);
    coil(R, x + 0.290 * R, y - 0.125 * R, out, w);
    var my = y + 0.275 * R, half = 0.290 * R, amp = 0.050 * R, n = 3, dx = (2 * half) / n;
    bS(R, function () {
      ctx.moveTo(x - half, my);
      for (var i = 0; i < n; i++) {
        ctx.quadraticCurveTo(x - half + dx * (i + 0.5), my + (i % 2 ? 2 * amp : -2 * amp),
                             x - half + dx * (i + 1), my);
      }
    }, 0.048 * R);
  }

  // 필살기 — `\` `/` driven down into the nose and a `^` mouth: the sheet's
  // snarling bottom fifth cell, four strokes and nothing else.
  function faceUlt(x, y, R) {
    bS(R, function () {
      ctx.moveTo(x - 0.415 * R, y - 0.345 * R); ctx.lineTo(x - 0.158 * R, y - 0.088 * R);
      ctx.moveTo(x + 0.415 * R, y - 0.345 * R); ctx.lineTo(x + 0.158 * R, y - 0.088 * R);
    }, 0.080 * R);
    bS(R, function () {
      ctx.moveTo(x - 0.205 * R, y + 0.380 * R);
      ctx.quadraticCurveTo(x, y - 0.100 * R, x + 0.205 * R, y + 0.380 * R);
    }, 0.070 * R);
  }

  // KO — `X X` and a small mouth: the body is out, and the ghost under the
  // banner still says so. Wider and heavier than the hit `x`, so the two can
  // never be swapped at a glance.
  function faceKO(x, y, R) {
    var d = 0.160 * R;
    xEye(R, x - 0.270 * R, y - 0.135 * R, d, 0.104 * R);
    xEye(R, x + 0.270 * R, y - 0.135 * R, d, 0.104 * R);
    bF(R, function () { ctx.ellipse(x, y + 0.300 * R, 0.085 * R, 0.072 * R, 0, 0, Math.PI * 2); });
  }

  // 🧛 VAMPIRE — the tenth fighter's 기본 face: two SHARP eyes (a black wedge
  // lid over a narrow white slit whose points turn in toward the nose, with a
  // hot red pin-point pupil) and a short mouth with two WHITE FANGS hanging
  // from it. Same pen as every other face — INK for every line, WHT only for the
  // slit and the fangs — so it belongs to the same sticker set.
  function faceVampire(x, y, R) {
    var ex = 0.300 * R, ey = -0.150 * R, rx = 0.250 * R, ry = 0.165 * R;
    var s, f;
    for (s = -1; s <= 1; s += 2) {
      (function (sgn) {
        var cx = x + sgn * ex, cy = y + ey;
        // the lid: a black wedge, deepest at the OUTER corner, drawn down to a
        // point at the inner one — the slant is the whole expression
        bF(R, function () {
          ctx.moveTo(cx - sgn * rx, cy - ry * 0.30);
          ctx.lineTo(cx + sgn * rx * 1.02, cy - ry * 1.16);
          ctx.lineTo(cx + sgn * rx * 0.94, cy + ry * 0.42);
          ctx.quadraticCurveTo(cx, cy + ry * 0.26, cx - sgn * rx, cy - ry * 0.30);
          ctx.closePath();
        });
        // the slit of the eye: a thin almond between the lid and the cheek
        ctx.beginPath();
        ctx.moveTo(cx - sgn * rx * 0.82, cy + ry * 0.02);
        ctx.quadraticCurveTo(cx + sgn * rx * 0.10, cy + ry * 0.60, cx + sgn * rx * 0.88, cy - ry * 0.26);
        ctx.quadraticCurveTo(cx - sgn * rx * 0.10, cy + ry * 0.14, cx - sgn * rx * 0.82, cy + ry * 0.02);
        ctx.closePath();
        ctx.fillStyle = WHT; ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 0.024 * R; ctx.lineJoin = 'round'; ctx.stroke();
        // the pupil: the one colour on the face — a hot red pin-point
        ctx.beginPath();
        ctx.ellipse(cx + sgn * rx * 0.10, cy + ry * 0.14, rx * 0.16, ry * 0.34, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#E11D48'; ctx.fill();
      })(s);
    }
    // the mouth: one short line and two fangs under it
    bS(R, function () {
      ctx.moveTo(x - 0.190 * R, y + 0.302 * R);
      ctx.quadraticCurveTo(x, y + 0.244 * R, x + 0.190 * R, y + 0.302 * R);
    }, 0.042 * R);
    for (f = -1; f <= 1; f += 2) {
      (function (sgn) {
        var fx = x + sgn * 0.090 * R;
        wF(R, function () {
          ctx.moveTo(fx - 0.038 * R, y + 0.288 * R);
          ctx.lineTo(fx + 0.038 * R, y + 0.288 * R);
          ctx.lineTo(fx, y + 0.432 * R);
          ctx.closePath();
        }, 0.017 * R);
      })(f);
    }
  }

  function faceBerserkAwake(x, y, R) {
    var jitX = Math.sin(S.now * 56) * 0.015 * R;
    var jitY = Math.cos(S.now * 47) * 0.012 * R;
    ctx.strokeStyle = RIM;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Left eye (bigger, wider)
    var lx = x - 0.31 * R, ly = y - 0.13 * R, lr = 0.24 * R;
    ctx.fillStyle = '#FFF7F2';
    ctx.beginPath(); ctx.ellipse(lx, ly, lr * 1.05, lr * 1.18, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 0.065 * R; ctx.stroke();
    ctx.fillStyle = '#B8001A';
    ctx.beginPath(); ctx.arc(lx + 0.035 * R + jitX, ly + 0.025 * R + jitY, 0.072 * R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = RIM;
    ctx.beginPath(); ctx.arc(lx + 0.035 * R + jitX, ly + 0.025 * R + jitY, 0.040 * R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.beginPath(); ctx.arc(lx + 0.012 * R + jitX, ly + jitY, 0.017 * R, 0, Math.PI * 2); ctx.fill();

    // Right eye (slightly smaller, squinted unhinged)
    var rx = x + 0.32 * R, ry = y - 0.16 * R, rr = 0.19 * R;
    ctx.fillStyle = '#FFF7F2';
    ctx.beginPath(); ctx.ellipse(rx, ry, rr * 1.0, rr * 0.92, 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 0.065 * R; ctx.stroke();
    ctx.fillStyle = '#B8001A';
    ctx.beginPath(); ctx.arc(rx - 0.025 * R - jitX, ry - 0.015 * R + jitY, 0.060 * R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = RIM;
    ctx.beginPath(); ctx.arc(rx - 0.025 * R - jitX, ry - 0.015 * R + jitY, 0.033 * R, 0, Math.PI * 2); ctx.fill();

    // Sharp V brows
    ctx.lineWidth = 0.085 * R;
    ctx.beginPath();
    ctx.moveTo(x - 0.56 * R, y - 0.40 * R); ctx.lineTo(x - 0.09 * R, y - 0.21 * R);
    ctx.moveTo(x + 0.54 * R, y - 0.42 * R); ctx.lineTo(x + 0.09 * R, y - 0.21 * R);
    ctx.stroke();

    // Gritted jagged teeth mouth
    ctx.fillStyle = '#1A0406';
    ctx.beginPath();
    ctx.moveTo(x - 0.36 * R, y + 0.21 * R);
    ctx.quadraticCurveTo(x, y + 0.11 * R, x + 0.36 * R, y + 0.21 * R);
    ctx.quadraticCurveTo(x + 0.30 * R, y + 0.53 * R, x, y + 0.51 * R);
    ctx.quadraticCurveTo(x - 0.30 * R, y + 0.53 * R, x - 0.36 * R, y + 0.21 * R);
    ctx.closePath(); ctx.fill();
    ctx.lineWidth = 0.06 * R; ctx.stroke();

    ctx.fillStyle = '#FFF5EE';
    for (var i = -2; i <= 2; i++) {
      var tx = x + i * 0.125 * R;
      ctx.beginPath();
      ctx.moveTo(tx - 0.052 * R, y + 0.19 * R);
      ctx.lineTo(tx + 0.052 * R, y + 0.19 * R);
      ctx.lineTo(tx, y + 0.33 * R);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tx - 0.048 * R, y + 0.49 * R);
      ctx.lineTo(tx + 0.048 * R, y + 0.49 * R);
      ctx.lineTo(tx, y + 0.36 * R);
      ctx.closePath(); ctx.fill();
    }
  }

  // ⛓️ HOOK — no face of its own since v2.2 (2026-12-18, the user: 「얼굴이
  // 너무 무서워 기본 얼굴로」): the 14th fighter wears the same 기본 face as
  // everyone else (faceDef — the two chill eyes and the short flat mouth), so
  // the old faceHook() override (soul-green eyes, heavy lids) is gone. Hit,
  // ult and KO faces are the shared ones every fighter wears.

  // paintFace — the whole face for one ball, on a fighter and on a clone cell
  // alike (every object carries its own `hp`, `flash`, `ultAct`, `kHold`).
  function paintFace(x, y, R, o) {
    var st = faceState(o);
    if (R < 3) return;
    ctx.save();
    // a KO body is drawn at 30 % so the ring under the banner is a ghost — but a
    // black-ink face at 30 % would sink into the floor, so the face alone keeps
    // most of its body: the X and the open mouth still say what happened.
    if (st === 'ko') ctx.globalAlpha = Math.max(ctx.globalAlpha, 0.82);
    var Rs = R * 1.10;                      // the face sits just inside the ring
    var vamp = !!(o && o.ch && o.ch.id === 'vampire');
    var bserkAwake = !!(o && o.ch && o.ch.id === 'berserker' && o.awake);
    if (st === 'ko') faceKO(x, y, Rs);
    else if (bserkAwake) faceBerserkAwake(x, y, Rs);
    else if (st === 'dizzy') faceDizzy(x, y, Rs);
    else if (st === 'hit') faceHit(x, y, Rs, o && (o.boss || o.brood));
    else if (st === 'ult') faceUlt(x, y, Rs);
    else if (vamp) faceVampire(x, y, Rs);
    else faceDef(x, y, Rs);
    if (o && (o.boss || o.brood)) spiderFangs(x, y, Rs);   // 🕷️ venom fangs
    ctx.restore();
  }

  // MATTE BODY — one solid velvet tone with a soft top light and a soft bottom
  // shade, clipped to the circle: no specular point, no rim bloom, nothing
  // bleeding outside. Same call for a fighter and for a clone cell, so a swarm
  // and its leader are the same surface.
  function matteBody(x, y, r, pal) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    // 1 · the flat dye: one solid velvet tone, the whole ball
    ctx.fillStyle = pal.main;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    // 2 · the soft top light: a wide, low-contrast sheen, the way velvet takes a
    //     softbox — a direction, never a specular point
    var pHi = pal.bodyHi || pal.bright, pLo = pal.bodyLo || pal.dark;   // v23.1.0 — 2v2 team bodies carry their own sheen
    var tl = ctx.createLinearGradient(x, y - r, x, y + r * 0.30);
    tl.addColorStop(0, hexA(pHi, 0.60));
    tl.addColorStop(1, hexA(pHi, 0));
    ctx.fillStyle = tl;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    // 3 · the velvet shade: the pile darkens toward the bottom silhouette, so the
    //     ball still sits in the room without any rim light
    var sh = ctx.createLinearGradient(x, y + r * 0.10, x, y + r);
    sh.addColorStop(0, hexA(pLo, 0));
    sh.addColorStop(1, hexA(pLo, 0.95));
    ctx.fillStyle = sh;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  // THE RIM — a thick, flat BLACK outline (#0a0c10), the same pen the face is
  // drawn with, so the ball reads as one sticker: pen ink inside, pen ink on the
  // edge. Its outer radius is exactly r (the collision circle) and its body is
  // inside that, so the outline sits ON the ball instead of floating outside it.
  // A single 1.2 px light keyline just outside keeps the black from sinking into
  // the matte floor — it is a static contour, not a glow.
  function blackRim(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r + 0.7, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.12)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r - EDGE / 2, 0, Math.PI * 2);
    ctx.strokeStyle = RIM;
    ctx.lineWidth = EDGE;
    ctx.stroke();
  }

  // One cell of the clone swarm. Drawn EXACTLY like the leader's ball — same
  // radius, same matte fill, same black rim, same face inside — because in this
  // build there is no main body: every cell IS the fighter.
  function paintCell(x, y, r, pal, hp, flash, cell) {
    matteBody(x, y, r, pal);
    if (flash > 0.02) {
      ctx.beginPath();
      ctx.arc(x, y, r - EDGE * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.26, flash * 0.40) + ')';
      ctx.fill();
    }
    paintFace(x, y, r * 0.94, cell);
    blackRim(x, y, r);
    teamRim(cell ? cell.side : -1, x, y, r);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, r - EDGE - 1.0), 0, Math.PI * 2);
    ctx.strokeStyle = pal.hair || rgba(pal, 0.55);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  /* ============================================================ HP NUMBERS
     The face keeps the middle of the ball — that is its mood — so the HP the
     ball carries is written UNDER it (2026-12-13, the user's request):
     `y + r + margin`, heavy white digits on the same black RIM ink the face is
     drawn with, so the number reads at feed size over any floor tone.

       · the ball's own r sets the type size, so a daughter cell gets a label
         cut to its own body and the pair never looks bolted on
       · 🔢 THE SWARM FLOOR (2026-12-14, the user's report: the clone's cells
         said their HP too small): a daughter's label used to be capped at
         22 design px (≈12 CSS px on a 390-wide phone) while the lead ball of
         the very same size wrote 32 (≈17 px), so a 16-cell swarm read as one
         loud number and fifteen whispers. The small face is now
         max(20, min(29, r × 0.64)) — 29 design px at a clone cell's r 4.8 u
         (≈15.7 px, 91 % of the lead's, so a swarm numbers itself as one voice
         and still stays a touch under the fighter's own label) — with a 20 px
         floor that holds when a cell is ever drawn smaller, plus a thicker
         black edge (0.34 × fs, min 4.6) so two labels that meet on a crowded
         floor still split apart
       · the bottom wall is the one place a label could be cut off (a ball
         resting on the wall is only its r away from the edge), so it is nudged
         back up inside the mat instead of spilling over the stat cards; the
         side walls are treated the same way
       · the POISON ×N pill lives ABOVE the ball, so the two can never meet */
  function drawHpNum(x, y, r, hp, small) {
    var txt = '' + Math.max(0, Math.ceil(hp));
    var fs = small ? Math.max(20, Math.min(29, r * 0.64))
                   : Math.max(19, Math.min(33, r * 0.70));
    var half = fs * 0.54;
    ctx.save();
    ctx.globalAlpha = hp > 0 ? 1 : 0.55;      // a KO'd body keeps a ghostly 0
    ctx.font = '900 ' + fs.toFixed(1) + 'px "Barlow Condensed","Pretendard",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    var tw = ctx.measureText(txt).width;
    // a daughter's label hugs its own rim (gap 0.12 r) so the number never
    // drifts down toward the cell underneath it in a packed swarm; the lead
    // ball keeps the roomier 0.26 r it has always had
    var ty = y + r + (small ? Math.max(4, r * 0.12) : Math.max(6, r * 0.26)) + half;
    ty = Math.max(AR.y + half + 3, Math.min(AR.y + AR.s - half - 4, ty));
    var tx = Math.max(AR.x + tw / 2 + 3, Math.min(AR.x + AR.s - tw / 2 - 3, x));
    // the stray label: a thicker edge on a daughter so a number landing on a
    // neighbour's purple fill is still cut out of it (the swarm's own case)
    ctx.lineWidth = small ? Math.max(4.6, fs * 0.34) : Math.max(3.6, fs * 0.30);
    ctx.strokeStyle = RIM;
    ctx.strokeText(txt, tx, ty);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(txt, tx, ty);
    ctx.restore();
  }

  /* ======================================================== HP NUMBER PASS
     Every ball's HP is written in a SECOND pass, after every body of the floor
     is painted (2026-12-14). Until now each cell wrote its number the moment
     it was drawn, so the cell painted next simply covered it: with 8~16 cells
     the earlier labels were sliced in half by a neighbour's body ("1", "12"
     with the rest hidden) and the swarm could not be read cell by cell.
     Labels now land on top of every body — daughter cells last, because the
     swarm is where the number is hardest to read and it is what the eye is
     chasing. The lead ball's own number is unchanged (drawHpNum, small=false).
     Nothing about the fight changes: this only decides which pixels are on top. */
  function drawHpLabels() {
    for (var s = 0; s < nSide(); s++) {
      var b = S.st.b[s];
      if (!b || !(b.hp > 0)) continue;
      // 🔺 pyramid shows its under-body HP number too, like the spider (user 2026-12-27)
      // 🩸 the vampire's own number carries the blood still burning off, the
      // same total the top bar shows (0 for every other fighter)
      drawHpNum(wx(b.x), wy(b.y), b.r * unitPx,
                b.hp + (S.bloodDrainUI[s] || 0), false);
    }
    var cl = S.st.clones;
    for (var i = 0; i < cl.length; i++) {
      var c = cl[i];
      if (c.dead || c.hp <= 0) continue;
      drawHpNum(wx(c.x), wy(c.y), c.r * unitPx, c.hp, true);
    }
  }

  /* ============================================ 🩸 THE BLEEDING BODY ══
     2026-12-14, the user on the count-down: "그리고 캐릭터도 빨간색으로 빠르게
     반짝이면? 깎이는 느낌이 나려아". While PIERCING BLOOD is being poured the
     vampire's own ball is blood-lit: a crimson wash strobes fast INSIDE the
     circle (under the face, so its mood still reads) and every single bite
     throws its own hot flash (`pulse`, set once per 1 HP in bloodDrainStep) with
     a halo just outside the black rim, so the air around the body burns while
     the ink edge keeps its silhouette. One bite = one flash, so the body and the
     three read-outs pulse on the same clock.

     Render-only: no engine value, no match clock, no st.rng (the strobe is the
     page's `S.now` and the bite's own decay). */
  function drawBleedBody(side, x, y, r) {
    var d = S.bloodDrain[side];
    if (!d) return;
    var bite = Math.max(0, Math.min(1, d.pulse || 0));
    var strobe = 0.5 + 0.5 * Math.sin(S.now * 30);      // the fast blink itself
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, r - EDGE * 0.5), 0, Math.PI * 2);
    ctx.clip();
    // ① the hot flash on every 1 HP bite — bright white-pink flash against red body
    if (bite > 0.04) {
      ctx.fillStyle = 'rgba(255,220,230,' + (bite * 0.75).toFixed(3) + ')';
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    } else {
      // ② dark blood burning shadow when between bites
      ctx.fillStyle = 'rgba(15,0,4,' + (0.38 * strobe).toFixed(3) + ')';
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // ③ glowing blood core
    var core = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 0.95);
    core.addColorStop(0, 'rgba(255,60,95,' + (0.20 + 0.60 * bite).toFixed(3) + ')');
    core.addColorStop(1, 'rgba(120,0,25,0)');
    ctx.fillStyle = core;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
    // ④ outer pulse shockwave ring on every bite — expands outward
    var haloR = r + 1.6 + bite * 7.5;
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,45,85,' + (0.22 + 0.70 * bite).toFixed(3) + ')';
    ctx.lineWidth = 2.2 + 4.8 * bite;
    ctx.stroke();
  }

  /* ===================================================== 🥊 BOXER — GLOVES & WEAVE
     2026-12-16, the 13th fighter. The engine owns the 4-hit combo and the weave
     dash; everything here is the picture of it:
       · the two RED LEATHER GLOVES (drawBoxerArms / paintBoxerGlove) — a
         round barrel mitt with the thumb curled inward, a red wrist strap with
         black piping and a black label patch with yellow/white marks (the
         photo the user sent; no white knuckle stripe). They rest in a guard
         and alternate hands on the chain (odd stages the lead glove, even the
         rear): jab, jab, hook — and the big finisher straight.
       · the WEAVE ghosts and the finisher straight's lane + ring (drawBoxerFx).
     Render-only: no engine value is ever written from here. */
  var BX = {
    red: '#D2262F', hot: '#F25B5E', deep: '#84111B', dark: '#4A0710',
    white: '#FFF7E6', gold: '#FFD24A',
    ink: '#0a0c10'
  };

  // ONE red leather boxing glove, in design px at (gx, gy), rotated `ang`
  // (axis wrist → knuckles). `R` is the ball's radius in design px; `thumb`
  // (+1 / -1) is the local Y side the curled thumb lobe sits on — the side
  // turned toward the body. No white knuckle stripe: the barrel is one red
  // leather mitt, the cuff carries the black piping and label patch.
  function paintBoxerGlove(gx, gy, R, ang, sc, thumb) {
    sc = sc || 1;
    var U = R * sc;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(ang);
    ctx.lineJoin = 'round';
    var lw = Math.max(1.6, 0.075 * U);

    // ── the wrist cuff: red, black piping top & bottom, black label patch
    ctx.beginPath();
    awRR(-0.84 * U, -0.36 * U, 0.42 * U, 0.72 * U, 0.12 * U);
    ctx.fillStyle = BX.deep; ctx.fill();
    ctx.strokeStyle = BX.ink; ctx.lineWidth = lw * 1.15; ctx.stroke();
    ctx.fillStyle = BX.ink;
    ctx.fillRect(-0.80 * U, -0.35 * U, 0.36 * U, 0.065 * U);
    ctx.fillRect(-0.80 * U, 0.285 * U, 0.36 * U, 0.065 * U);
    // the label patch (black plate: yellow bars top/bottom, a white chevron)
    ctx.beginPath();
    awRR(-0.75 * U, -0.245 * U, 0.27 * U, 0.49 * U, 0.045 * U);
    ctx.fillStyle = '#14161B'; ctx.fill();
    ctx.fillStyle = BX.gold;
    ctx.fillRect(-0.71 * U, -0.185 * U, 0.19 * U, 0.055 * U);
    ctx.fillRect(-0.71 * U, 0.115 * U, 0.19 * U, 0.045 * U);
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(1, 0.038 * U); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.675 * U, 0.075 * U); ctx.lineTo(-0.615 * U, -0.075 * U);
    ctx.lineTo(-0.555 * U, 0.075 * U); ctx.stroke();

    // ── the thumb: a big lobe curled in on the body side, under the mitt
    var ts = thumb || -1;
    ctx.save();
    ctx.translate(0.10 * U, ts * 0.40 * U);
    ctx.rotate(ts * 0.24);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.40 * U, 0.26 * U, 0, 0, Math.PI * 2);
    ctx.fillStyle = BX.red; ctx.fill();
    ctx.strokeStyle = BX.ink; ctx.lineWidth = lw * 1.05; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-0.03 * U, ts * 0.07 * U, 0.24 * U, 0.11 * U, 0, 0, Math.PI * 2);
    ctx.fillStyle = hexA(BX.hot, 0.50); ctx.fill();
    ctx.restore();

    // ── the barrel mitt: a big round-ended red leather cylinder, warm light
    //    at the top of the barrel, deep leather at the bottom
    var mx0 = -0.48 * U, mw = 1.30 * U, mh = 0.94 * U;
    var grad = ctx.createLinearGradient(0, -mh * 0.5, 0, mh * 0.5);
    grad.addColorStop(0, BX.hot);
    grad.addColorStop(0.44, BX.red);
    grad.addColorStop(1, BX.deep);
    ctx.beginPath();
    awRR(mx0, -mh * 0.5, mw, mh, 0.38 * U);
    ctx.fillStyle = grad; ctx.fill();
    ctx.save();
    ctx.clip();
    // the knuckle crease across the front third + the thumb-joint crease
    ctx.beginPath();
    ctx.moveTo(0.34 * U, -mh * 0.5);
    ctx.quadraticCurveTo(0.44 * U, 0, 0.34 * U, mh * 0.5);
    ctx.strokeStyle = hexA(BX.dark, 0.52); ctx.lineWidth = lw * 0.55; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.02 * U, ts * -0.02 * U);
    ctx.quadraticCurveTo(0.08 * U, ts * 0.20 * U, 0.04 * U, ts * 0.42 * U);
    ctx.strokeStyle = hexA(BX.dark, 0.40); ctx.lineWidth = lw * 0.45; ctx.stroke();
    // a soft matte gloss on the upper face (no white stripe)
    ctx.beginPath();
    ctx.ellipse(0.14 * U, -0.23 * U, 0.30 * U, 0.115 * U, -0.06, 0, Math.PI * 2);
    ctx.fillStyle = hexA('#FFC7C2', 0.34); ctx.fill();
    ctx.restore();
    ctx.beginPath();
    awRR(mx0, -mh * 0.5, mw, mh, 0.38 * U);
    ctx.strokeStyle = BX.ink; ctx.lineWidth = lw * 1.2; ctx.stroke();
    ctx.restore();
  }

  // the boxer's guard facing: smoothed toward the nearest enemy body (the main
  // one or a clone cell — the same body the engine's own pick looks at)
  function boxerFaceAim(side, b, dt) {
    var arm = S.boxArm[side];
    var o = foeBody(side);
    var tx = null, ty = 0, best = 1e18;
    if (o && o.hp > 0) { tx = o.x; ty = o.y; best = (o.x - b.x) * (o.x - b.x) + (o.y - b.y) * (o.y - b.y); }
    var cl = S.st.clones;
    for (var i = 0; i < cl.length; i++) {
      var c = cl[i];
      if (c.side === side || c.dead || !(c.hp > 0)) continue;
      var d2 = (c.x - b.x) * (c.x - b.x) + (c.y - b.y) * (c.y - b.y);
      if (d2 < best) { best = d2; tx = c.x; ty = c.y; }
    }
    var want = (tx === null) ? (b.ang || 0) : Math.atan2(ty - b.y, tx - b.x);
    if (!arm.init) { arm.ang = want; arm.init = true; }
    else {
      var d = want - arm.ang;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      arm.ang += d * Math.min(1, dt * 16);
    }
    return arm.ang;
  }

  function boxerArmTick(dt) {
    if (!S.st) return;
    for (var s = 0; s < nSide(); s++) {
      var b = S.st.b[s];
      if (!b || !b.ch || b.ch.id !== 'boxer') continue;
      boxerFaceAim(s, b, dt);
    }
  }

  function boxerPunchFx(e) {
    // each stage owns its own beat (2026-12-16; retimed for the user's
    // "1,2타는 그냥 같은 모션 잽모션으로 3타는 훅 4타는 큰모션 스트레이트"):
    // the two jabs flick out in the same 0.16 s, the hook draws its wide arc
    // in 0.30 s, and the finisher's cock -> long heavy thrust reads over 0.46 s
    //
    // 🥊 THE FINISHER'S BEAT IS ALSO THE ENGINE'S CLOCK (2026-12-16, the user:
    // "4타가 뭔가 타격이 먼저 들어가고 모션이 나와"): this rec starts on the
    // `boxerpunch` event, which the engine now fires at the START of the cock
    // and books nothing on — its blow (`boxerupper`) arrives 0.138 s later, the
    // instant this rec reaches p = 0.30 (0.30 x 0.46 s), which is the frame the
    // glove leaves the cock. So the cock is what the eye sees before the ring,
    // the flash and the hit-stop, never after them. If this line and the
    // engine's `punchWind` (CHARS.boxer) ever disagree, the pose finishes its
    // wind-up before or after the blow and the complaint comes back.
    var dur = e.st === 4 ? 0.46 : (e.st === 3 ? 0.30 : 0.16);
    S.boxPunch[e.s] = { t: S.now, st: e.st, a: e.a, dur: dur, hand: e.hand, ev: e.ev };
  }

  // where one glove sits on a given frame: the guard by default, and the
  // stage's own line while that hand is throwing the punch. 2026-12-16, after
  // the four-shapes pass, the user set the chain itself: "1,2타는 그냥 같은
  // 모션 잽모션으로 3타는 훅 4타는 큰모션 스트레이트?" — so the four stages are:
  //   1 JAB       the lead glove snaps out a SHORT quick straight (reach ~1.0 R)
  //   2 JAB       the SAME flick from the rear glove — a mirrored one-two, not
  //               a cross (no deep reach, no free glove dragged back)
  //   3 HOOK      the lead glove leaves the side and carves a WIDE horizontal
  //               arc across the front (radius 2.07 R, sweep 1.95 rad)
  //   4 FINISHER  the rear glove is cocked far back behind the shoulder (the
  //               free glove counter-balances behind it too), then driven down
  //               the centre line in ONE long, heavy straight (reach ~2.3 R),
  //               held a hair, and brought back to the guard. Its 0.00-0.30
  //               cock is the engine's `punchWind` — no damage is judged while
  //               the glove is back there (see boxerPunchFx).
  // `pAt` is an explicit progress (0..1) for the trail samplers; omitted, the
  // current page time decides.
  function boxerPunchPose(rec, R, b, x, y, aim, hand, pAt) {
    var ux = Math.cos(aim), uy = Math.sin(aim);
    var vx = Math.sin(aim), vy = -Math.cos(aim);          // the +side axis
    var bob = Math.sin(S.now * 3.2 + hand * 1.3 + (b.side || 0)) * R * 0.035;
    var gx = x + ux * (R * 0.64) + vx * (hand * (R * 0.86 + bob));
    var gy = y + uy * (R * 0.64) + vy * (hand * (R * 0.86 + bob));
    var ang = aim + hand * 0.44;
    var sc = 1;
    if (!rec) return { x: gx, y: gy, ang: ang, sc: sc };
    var p = pAt === undefined ? (S.now - rec.t) / rec.dur : pAt;
    if (!(p >= 0) || p >= 1) return { x: gx, y: gy, ang: ang, sc: sc };
    var isHand = (((rec.st & 1) ? -1 : 1) === hand);
    if (!isHand) {
      if (rec.st === 4) {
        // FINISHER — while the rear glove is cocked the free glove is drawn
        // back with it (the whole body winds up along the line) and it only
        // returns to the guard as the thrust finishes; it never comes forward
        var cb = p < 0.34 ? p / 0.34 : (p < 0.62 ? 1 : Math.max(0, 1 - (p - 0.62) / 0.38));
        cb = cb * cb * (3 - 2 * cb);
        gx = x + ux * (R * (0.64 - 0.34 * cb)) + vx * (hand * (R * (0.86 + 0.28 * cb) + bob));
        gy = y + uy * (R * (0.64 - 0.34 * cb)) + vy * (hand * (R * (0.86 + 0.28 * cb) + bob));
        ang = aim + hand * (0.44 + 0.26 * cb);
        sc = 1 - 0.03 * cb;
      }
      return { x: gx, y: gy, ang: ang, sc: sc };
    }
    if (rec.st === 1 || rec.st === 2) {
      // 1·2 JAB — the SAME short, fast straight flick on both hits, only
      // mirrored to the hand that throws it (hit 1 the lead glove, hit 2 the
      // rear): the pair reads as a left-right one-two, not two punches
      var o1 = p < 0.22 ? 1 - (1 - p / 0.22) * (1 - p / 0.22) : Math.max(0, 1 - (p - 0.22) / 0.78);
      var reach1 = 1.04;
      gx = x + ux * (R * (0.60 + reach1 * o1)) + vx * (hand * R * (0.84 - 0.58 * o1));
      gy = y + uy * (R * (0.60 + reach1 * o1)) + vy * (hand * R * (0.84 - 0.58 * o1));
      ang = aim + hand * 0.44 * (1 - o1);
      sc = 1 + 0.04 * o1;
    } else if (rec.st === 3) {
      // 3 HOOK — out from the throwing hand's own side (aim - hand*1.45), a wide
      // horizontal arc across the front; phi moves in the +hand direction so the
      // wrist (phi + hand*0.34) leans into the travel
      var sw = Math.min(1, p / 0.46);
      var swE = 1 - (1 - sw) * (1 - sw) * (1 - sw);
      var phi = aim - hand * (1.45 - 1.95 * swE);
      var rad = R * 2.07;
      var hx3 = x + Math.cos(phi) * rad, hy3 = y + Math.sin(phi) * rad;
      var ha3 = phi + hand * 0.34;
      if (p > 0.46) {
        // the sweep is done: the glove retracts smoothly to the guard
        var b3 = (p - 0.46) / 0.54;
        b3 = b3 * b3 * (3 - 2 * b3);
        hx3 += (gx - hx3) * b3; hy3 += (gy - hy3) * b3;
        var da3 = ang - ha3;
        while (da3 > Math.PI) da3 -= Math.PI * 2;
        while (da3 < -Math.PI) da3 += Math.PI * 2;
        ha3 += da3 * b3;
        sc = 1 + 0.07 * (1 - b3);
      } else {
        sc = 1 + 0.07;
      }
      gx = hx3; gy = hy3; ang = ha3;
    } else if (rec.st === 4) {
      // 4 FINISHER — ONE big straight, in four beats (2026-12-16):
      //   0.00-0.30  COCK   the glove is hauled far back behind the shoulder
      //                     (forward -0.90 R, clear of the shoulder at 1.04 R out) and
      //                     twisted to face back — the big wind-up
      //   0.30-0.58  DRIVE  it snaps down the centre line to 2.34 R, the side
      //                     offset closing to 0.06 R so the glove rides the
      //                     punch's own line, the mitt growing to 1.22
      //   0.58-0.74  HOLD   a hair at full stretch with a slow tremble
      //   0.74-1.00  BACK   smooth return to the guard
      var pf4 = 0.30, ph4 = 0.58, pd4 = 0.74;
      var backE = Math.min(1, p / pf4); backE = 1 - (1 - backE) * (1 - backE);
      var hitE = p <= pf4 ? 0 : Math.min(1, (p - pf4) / (ph4 - pf4));
      hitE = 1 - (1 - hitE) * (1 - hitE) * (1 - hitE);       // the thrust lands hard
      var holdE = p <= ph4 ? 0 : Math.min(1, (p - ph4) / (pd4 - ph4));
      var rcE4 = p > pd4 ? (p - pd4) / (1 - pd4) : 0;
      rcE4 = rcE4 * rcE4 * (3 - 2 * rcE4);
      var f4, s4, off4, z4;
      if (p <= pf4) {
        f4 = 0.64 + (-0.90 - 0.64) * backE;
        s4 = 0.86 + (1.04 - 0.86) * backE;
        off4 = 0.44 + (2.62 - 0.44) * backE;
        z4 = 1 - 0.06 * backE;
      } else if (p <= ph4) {
        f4 = -0.90 + (2.34 + 0.90) * hitE;
        s4 = 1.04 + (0.06 - 1.04) * hitE;
        off4 = 2.62 + (0 - 2.62) * hitE;
        z4 = 0.94 + (1.22 - 0.94) * hitE;
      } else if (p <= pd4) {
        f4 = 2.34 + 0.07 * holdE;
        s4 = 0.06 - 0.02 * holdE;
        off4 = 0;
        z4 = 1.22 - 0.05 * holdE + Math.sin(holdE * Math.PI) * 0.035;
      } else {
        f4 = 2.41 + (0.64 - 2.41) * rcE4;
        s4 = 0.04 + (0.86 - 0.04) * rcE4;
        off4 = 0.44 * rcE4;
        z4 = 1.17 + (1 - 1.17) * rcE4;
      }
      gx = x + ux * (R * f4) + vx * (hand * R * s4);
      gy = y + uy * (R * f4) + vy * (hand * R * s4);
      ang = aim + hand * off4;
      sc = z4;
    }
    return { x: gx, y: gy, ang: ang, sc: sc };
  }

  // 1·2 JAB — hits 1 and 2 leave the SAME short, light snap line (the user:
  // "1,2타는 그냥 같은 모션 잽모션으로"), mirrored to the hand that threw it and
  // lit by the visible code's own glove, so the one-two reads as one repeated
  // flick instead of a jab followed by a deeper cross. (2026-12-16)
  function drawBoxerJabTrail(b, x, y, R, rec, aim) {
    var p = (S.now - rec.t) / rec.dur;
    if (!(p >= 0) || p >= 0.50) return;
    var ux = Math.cos(aim), uy = Math.sin(aim);
    var vx = Math.sin(aim), vy = -Math.cos(aim);
    var o1 = p < 0.22 ? 1 - (1 - p / 0.22) * (1 - p / 0.22) : Math.max(0, 1 - (p - 0.22) / 0.78);
    if (o1 < 0.03) return;
    var f1 = Math.max(0, 1 - p / 0.50) * o1;
    var hand1 = (rec.hand === 1) ? 1 : -1;
    var lat1 = hand1 * R * (0.84 - 0.58 * o1);
    var fwd1 = R * (0.60 + 1.04 * o1);
    var sx = x + ux * (fwd1 - R * 0.55) + vx * lat1;
    var sy = y + uy * (fwd1 - R * 0.55) + vy * lat1;
    var ex = x + ux * (fwd1 + R * 1.45) + vx * lat1;
    var ey = y + uy * (fwd1 + R * 1.45) + vy * lat1;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey);
    ctx.strokeStyle = hexA('#FF6A5E', (0.44 * f1).toFixed(3)); ctx.lineWidth = R * 0.20; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey);
    ctx.strokeStyle = 'rgba(255,246,232,' + (0.90 * f1).toFixed(3) + ')'; ctx.lineWidth = R * 0.058; ctx.stroke();
    ctx.restore();
  }

  // 3 HOOK — the wide sweeping arc the lead glove carves. The arc is the same
  // geometry as the glove's own path (starts at the throwing hand's own side
  // aim - hand*1.45, sweeps 1.95 rad across the front, radius 2.07 R) so trail
  // and glove agree, and it is blunt and thick: red band + warm middle
  // + white-hot core, with a thin echo just outside the band.
  function drawBoxerHookTrail(b, x, y, R, rec, aim) {
    var p = (S.now - rec.t) / rec.dur;
    if (!(p >= 0) || p >= 0.62) return;
    var sw = Math.min(1, p / 0.46);
    var swE = 1 - (1 - sw) * (1 - sw) * (1 - sw);
    var hand = (rec.hand === 1) ? 1 : -1;
    var phi0 = aim - hand * 1.45;
    var phi1 = aim - hand * (1.45 - 1.95 * swE);
    var a0 = Math.min(phi0, phi1), a1 = Math.max(phi0, phi1);
    if (a1 - a0 < 0.02) return;
    var f = Math.max(0, 1 - p / 0.62);
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    var rad = R * 2.07;
    ctx.beginPath(); ctx.arc(x, y, rad, a0, a1);
    ctx.strokeStyle = hexA('#FF5A52', (0.46 * f).toFixed(3)); ctx.lineWidth = R * 0.56; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, rad, a0, a1);
    ctx.strokeStyle = hexA('#FFB59E', (0.50 * f).toFixed(3)); ctx.lineWidth = R * 0.32; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, rad, a0, a1);
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.88 * f).toFixed(3) + ')'; ctx.lineWidth = R * 0.11; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, rad + R * 0.34, a0, a1);
    ctx.strokeStyle = hexA('#FF5A52', (0.22 * f).toFixed(3)); ctx.lineWidth = R * 0.07; ctx.stroke();
    ctx.restore();
  }

  // 4 FINISHER STRAIGHT — the heavy straight's own air, in three beats: while
  // the glove is cocked a soft line shows the pull-back from the guard; the
  // thrust lays a BLUNT, thick beam down the centre line that starts behind
  // the body, runs through the glove and on past it, flanked by two speed
  // lines and capped by a heavy wedge (not the cross's needle); the beam then
  // thins out with the glove's recovery. (2026-12-16, was the uppercut streak)
  function drawBoxerFinisherTrail(b, x, y, R, rec, aim) {
    var p = (S.now - rec.t) / rec.dur;
    if (!(p >= 0) || p >= 0.96) return;
    var ux = Math.cos(aim), uy = Math.sin(aim);
    var vx = Math.sin(aim), vy = -Math.cos(aim);
    var hand = (rec.hand === 1) ? 1 : -1;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    if (p < 0.30) {
      // the wind-up: a soft smear from the guard to the cocked glove
      var pz0 = boxerPunchPose(rec, R, b, x, y, aim, hand, p);
      var ggx = x + ux * (R * 0.64) + vx * (hand * R * 0.86);
      var ggy = y + uy * (R * 0.64) + vy * (hand * R * 0.86);
      var wa = 0.28 * (1 - p / 0.30);
      ctx.beginPath(); ctx.moveTo(ggx, ggy); ctx.lineTo(pz0.x, pz0.y);
      ctx.strokeStyle = hexA('#FF5A52', wa.toFixed(3));
      ctx.lineWidth = R * 0.26; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ggx, ggy); ctx.lineTo(pz0.x, pz0.y);
      ctx.strokeStyle = 'rgba(255,196,178,' + Math.min(1, wa * 1.6).toFixed(3) + ')';
      ctx.lineWidth = R * 0.10; ctx.stroke();
      ctx.restore();
      return;
    }
    // the thrust: the glove's own pose gives the beam its line, so the two can
    // never disagree. The beam hangs off the glove itself (a little behind it,
    // a lot ahead) so it never cuts across the boxer's own body
    var th = Math.min(1, (p - 0.30) / 0.28);
    var fade = p < 0.68 ? 1 : Math.max(0, 1 - (p - 0.68) / 0.28);
    var a = fade * Math.min(1, th * 2.6);
    if (a <= 0.02) { ctx.restore(); return; }
    var pz = boxerPunchPose(rec, R, b, x, y, aim, hand, p);
    var sx = pz.x - ux * (R * 1.05), sy = pz.y - uy * (R * 1.05);
    var ex = pz.x + ux * (R * 1.30);
    var ey = pz.y + uy * (R * 1.30);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey);
    ctx.strokeStyle = hexA('#FF4B45', (0.26 * a).toFixed(3)); ctx.lineWidth = R * 0.60; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey);
    ctx.strokeStyle = hexA('#FFB59E', (0.36 * a).toFixed(3)); ctx.lineWidth = R * 0.30; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey);
    ctx.strokeStyle = 'rgba(255,250,240,' + (0.92 * a).toFixed(3) + ')'; ctx.lineWidth = R * 0.105; ctx.stroke();
    // two thin speed lines riding beside the beam
    for (var sp = -1; sp <= 1; sp += 2) {
      var offb = sp * R * 0.62;
      ctx.beginPath();
      ctx.moveTo(sx + vx * offb, sy + vy * offb);
      ctx.lineTo(ex + vx * offb, ey + vy * offb);
      ctx.strokeStyle = 'rgba(255,236,220,' + (0.42 * a).toFixed(3) + ')';
      ctx.lineWidth = R * 0.055; ctx.stroke();
    }
    // the blunt head: a heavy wedge leading the glove
    var hw = R * 0.42;
    ctx.beginPath();
    ctx.moveTo(ex + vx * hw, ey + vy * hw);
    ctx.lineTo(ex + ux * (R * 0.92), ey + uy * (R * 0.92));
    ctx.lineTo(ex - vx * hw, ey - vy * hw);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,248,236,' + (0.80 * a).toFixed(3) + ')';
    ctx.fill();
    ctx.restore();
  }

  function drawBoxerArms() {
    if (!S.st) return;
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!b || !(b.hp > 0) || !b.ch || b.ch.id !== 'boxer') continue;
      var x = wx(b.x), y = wy(b.y), R = b.r * unitPx;
      var arm = S.boxArm[side];
      var aim = (arm && arm.init) ? arm.ang : (b.ang || 0);
      var rec = S.boxPunch[side];
      if (rec && S.now - rec.t > rec.dur + 0.04) rec = null;
      var poses = [boxerPunchPose(rec, R, b, x, y, aim, -1),
                   boxerPunchPose(rec, R, b, x, y, aim, 1)];
      var order = [0, 1];
      if (rec) {
        var punching = (((rec.st & 1) ? -1 : 1) === -1) ? 0 : 1;
        order = [1 - punching, punching];
      }
      for (var oi = 0; oi < 2; oi++) {
        var hi = order[oi];
        var pz = poses[hi];
        var hand = hi === 0 ? -1 : 1;
        // 2026-12-16 the glove lies OFF the body along `hand` x (sin aim, -cos aim)
        // = local -y, so the body (and the thumb that must face it) is on local
        // +y — the thumb takes `hand` itself, NOT its negation.
        paintBoxerGlove(pz.x, pz.y, R, pz.ang, pz.sc, hand);
      }
    }
  }

  // the finisher's finish: the heavy hit-feel, then the straight's impact
  // record — the lane and the ring drawBoxerFx paints around the body it hit.
  // `boxerFinisherSmear` is the clone-cell path (a chip event lands on a cell).
  function boxerFinisherSmear(e, vb) {
    var ab = S.st.b[e.s];
    var vx0 = vb ? vb.x : e.x, vy0 = vb ? vb.y : e.y;
    var vr = vb ? vb.r : 4.5;
    var ang = ab ? Math.atan2(vy0 - ab.y, vx0 - ab.x) : 0;
    S.boxFinisherHits.push({ x: vx0, y: vy0, r: vr, a: ang, s: e.s, v: e.v, t: 0, life: 0.34 });
    if (S.boxFinisherHits.length > 8) S.boxFinisherHits.shift();
    if (S.freeze < MICRO_FREEZE.boxerupper - 0.005) S.freeze = MICRO_FREEZE.boxerupper - 0.005;
    zoomPunch(wx(vx0), wy(vy0), ZP_HEAVY);
    S.flash = Math.min(0.55, S.flash + 0.08);
    fineShake(2.2);
  }

  function boxerFinisherHit(e) {
    hitFeel(e, false);                          // MICRO_FREEZE.boxerupper = 0.15
    if (S.freeze < MICRO_FREEZE.boxerupper) S.freeze = MICRO_FREEZE.boxerupper;
    var hx = wx(e.x), hy = wy(e.y);
    zoomPunch(hx, hy, ZP_HEAVY);
    S.flash = Math.min(0.60, S.flash + 0.10);
    boxerFinisherSmear(e, S.st.b[e.v]);
    fineShake(2.8);
    var ab = S.st.b[e.s], vb = S.st.b[e.v];
    punch(vb && ab ? (vb.x >= ab.x ? 1 : -1) : 1, 0, 15);
  }

  function drawBoxerFx() {
    if (!S.st) return;
    var i, s, b, pal, x, y, R;
    // 0) the four stages' own trails, over the bodies (the glove itself is
    //    under the HP numbers; the trail is air, so it sits on top like every
    //    other fx): 1·2 jab snap line · 3 hook wide arc · 4 finisher beam
    for (s = 0; s < nSide(); s++) {
      var hb = S.st.b[s], hrec = S.boxPunch[s];
      tfxOn(s);
      if (!hb || !(hb.hp > 0) || !hb.ch || hb.ch.id !== 'boxer' || !hrec || !hrec.st) continue;
      var harm = S.boxArm[s];
      var haim = (harm && harm.init) ? harm.ang : (hb.ang || 0);
      var hpx = wx(hb.x), hpy = wy(hb.y), hpr = hb.r * unitPx;
      if (hrec.st === 1 || hrec.st === 2) drawBoxerJabTrail(hb, hpx, hpy, hpr, hrec, haim);
      else if (hrec.st === 3) drawBoxerHookTrail(hb, hpx, hpy, hpr, hrec, haim);
      else if (hrec.st === 4) drawBoxerFinisherTrail(hb, hpx, hpy, hpr, hrec, haim);
    }
    tfxOff();
    // 1) the weave dash: afterimage ghosts along the line already travelled,
    //    plus two white speed lines while the dash is live
    for (s = 0; s < nSide(); s++) {
      var wv = S.boxWeave[s];
      b = S.st.b[s];
      if (!wv || !b) continue;
      pal = P[s];
      var fade = Math.max(0, 1 - Math.max(0, wv.t - wv.dur) / 0.26);
      if (fade <= 0.01) continue;
      var ux = Math.cos(wv.a), uy = Math.sin(wv.a);
      var x0 = wx(wv.x0), y0 = wy(wv.y0);
      R = b.r * unitPx;
      var live = (b.ultAct > 0 && b.ch && b.ch.ultKind === 'weave');
      var covered = Math.min(wv.len, wv.len * Math.min(1, wv.t / wv.dur));
      ctx.save();
      ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
      for (i = 1; i <= 4; i++) {
        var fpos = covered * (i / 5);
        var gx = x0 + ux * fpos * unitPx, gy = y0 + uy * fpos * unitPx;
        var ga = 0.30 * fade * (1 - i / 6);
        ctx.beginPath();
        ctx.arc(gx, gy, R * (1 - 0.06 * i), 0, Math.PI * 2);
        ctx.fillStyle = rgba(pal, ga.toFixed(3));
        ctx.fill();
        ctx.strokeStyle = rgba(pal, (ga * 1.5).toFixed(3));
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (live) {
        ctx.globalCompositeOperation = 'lighter';
        var cx = wx(b.x), cy = wy(b.y);
        var px = -uy, py = ux;
        ctx.lineCap = 'round';
        for (i = -1; i <= 1; i += 2) {
          var off = i * R * 0.60;
          ctx.beginPath();
          ctx.moveTo(cx - ux * R * 2.0 + px * off, cy - uy * R * 2.0 + py * off);
          ctx.lineTo(cx - ux * R * 0.75 + px * off, cy - uy * R * 0.75 + py * off);
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.50 * fade).toFixed(3) + ')';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    // 2) the finisher straight's impact, on the body (or clone cell) it hit:
    //    a shock lane driven THROUGH the body along the punch's own line, two
    //    speed lines riding past it, and the hard burst ring
    for (i = 0; i < S.boxFinisherHits.length; i++) {
      var up = S.boxFinisherHits[i];
      tfxOn(up.s);
      var k = up.t / up.life;
      if (k >= 1) continue;
      var cx2 = wx(up.x), cy2 = wy(up.y);
      var Rv = up.r * unitPx;
      var dx = Math.cos(up.a), dy = Math.sin(up.a);
      var pxn = -dy, pyn = dx;
      var grow = Math.min(1, up.t / 0.070);
      var al = Math.max(0, 1 - Math.max(0, k - 0.28) / 0.72);
      ctx.save();
      ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      // the lane: from behind the point of impact, through it and on past
      var l0 = -2.40 * Rv * grow, l1 = 2.05 * Rv;
      var lane = Rv * (0.24 + 0.30 * grow);
      ctx.beginPath();
      ctx.moveTo(cx2 + dx * l0, cy2 + dy * l0);
      ctx.lineTo(cx2 + dx * l1, cy2 + dy * l1);
      ctx.strokeStyle = hexA('#FF4B45', (0.40 * al).toFixed(3));
      ctx.lineWidth = lane * 2.0; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx2 + dx * l0, cy2 + dy * l0);
      ctx.lineTo(cx2 + dx * l1, cy2 + dy * l1);
      ctx.strokeStyle = 'rgba(255,246,224,' + (0.88 * al).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.4, lane * 0.52); ctx.stroke();
      // two speed lines riding past the body
      for (var sp2 = -1; sp2 <= 1; sp2 += 2) {
        var off = sp2 * Rv * 0.78;
        ctx.beginPath();
        ctx.moveTo(cx2 + dx * (-1.9 * Rv) + pxn * off, cy2 + dy * (-1.9 * Rv) + pyn * off);
        ctx.lineTo(cx2 + dx * (1.5 * Rv) + pxn * off, cy2 + dy * (1.5 * Rv) + pyn * off);
        ctx.strokeStyle = 'rgba(255,240,228,' + (0.40 * al).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.2, Rv * 0.07); ctx.stroke();
      }
      // 🥊 IMPACT RING — a hard ring bursting off the struck body
      var rk = up.t / 0.30;
      if (rk < 1) {
        var rrk = Rv * (1.05 + 1.85 * rk);
        ctx.beginPath(); ctx.arc(cx2, cy2, rrk, 0, Math.PI * 2);
        ctx.strokeStyle = hexA('#FF4B45', (0.50 * (1 - rk)).toFixed(3));
        ctx.lineWidth = Rv * 0.24 * (1 - rk) + 1.5; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx2, cy2, rrk + Rv * 0.03, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,247,230,' + (0.88 * (1 - rk)).toFixed(3) + ')';
        ctx.lineWidth = Rv * 0.08 * (1 - rk) + 1.2; ctx.stroke();
      }
      ctx.restore();
    }
    tfxOff();
  }

  /* ═══════════════════════════════════════════════════════════════════════
     👑 CHAMPION CROWN — RENDER ONLY (v22.9 시안, 2026-12-29)

     The defending tournament champion wears a crown over its ball for the
     whole fight. ONE line names the champion and ONE line picks the look:

        DEFENDING_CHAMP = 'berserker'   ← engine character id (engine CHARS[])
        DEFENDING_CHAMP = null          → no crown anywhere (instant off)
        CROWN_STYLE     = 'A' | 'B' | 'B1' | 'B2' | 'B3'
                                        → 시안 A classic · 시안 B tilted mini (B0)
                                          · B1/B2 arc-cut snug · B3 rigid tangent seat

     Next tournament winner: change DEFENDING_CHAMP to that winner's id
     ('sword', 'dagger', 'hammer', …). Nothing else in this block knows the
     fighter's name.

     Pure visual overlay, same rules as every other page-side ornament:
       · read-only on the body — position, radius and vx (a tiny inertia
         lean of the crown only); it never writes a single field of the
         engine state, so physics / hitbox / balance / RNG are untouched;
       · drawn inside the fight's own transform (zooms with the camera) and
         clipped to the mat, exactly like the greatsword's swing;
       · called after the greatsword's blade pass (drawGSFront), so while the
         fighter swings the blade sweeps BEHIND the crown and never hides it,
         and before drawClawFx, so CLAW's POISON ×N pill stays on top;
       · sits over the top of the ball only — the face (eyes ≥ 0.385 r above
         centre) and the HP number (below the ball) are never covered.
     ----------------------------------------------------------------------- */
  var DEFENDING_CHAMP = 'berserker';   // 👑 ← defending champion's id · null = crown off
  var CROWN_STYLE = 'B3';       // 시안 'A' = classic upright gold crown · 'B' = tilted mini crown

  var CROWN_INK = '#1a1105';           // the thin dark outline (warm near-black)
  var CROWN_GEM = '#E2234B';           // the ruby on the band

  // the crown's own upright angle: it never follows the ball's rotation, only
  // a very small inertia lean behind horizontal speed (render-side state only)
  var crownSway = [0, 0], crownSwayT = -1;
  function crownTilt(side, b) {
    var d = S.now - crownSwayT, dt = 0;
    crownSwayT = S.now;
    if (d > 0 && d < 0.25) dt = Math.min(0.05, d); else crownSway[side] = 0;
    var tv = -(b.vx || 0) * 0.0011;               // vx 55 → ~3.5°
    if (tv < -0.075) tv = -0.075; else if (tv > 0.075) tv = 0.075;
    crownSway[side] += (tv - crownSway[side]) * Math.min(1, dt * 16);
    return crownSway[side];
  }

  /* 시안 A — CLASSIC. Five clean points (centre tallest), a straight band top
     and a band bottom that hugs the ball's own circle (0.97 r at the centre,
     0.83 r at the corners) so the crown reads as sitting ON the head. One gold
     gradient lit from above, a thin dark outline, one ruby + two small pearls
     on the band. Units are body radii (ctx.scale(r, r)); origin = ball centre. */
  function drawCrownClassic(x, y, r, tilt) {
    var SW = 0.60, BT = -1.17;                    // half width · band top
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(r, r);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // ① the whole silhouette: band bottom arc → left side → five points → right side
    function outline() {
      ctx.beginPath();
      ctx.moveTo(-SW, -0.83);
      ctx.lineTo(-SW, BT);
      ctx.lineTo(-0.635, BT - 0.35);              // left outer point
      ctx.lineTo(-0.44, BT - 0.14);               // valley
      ctx.lineTo(-0.315, BT - 0.43);              // left inner point
      ctx.lineTo(-0.15, BT - 0.10);               // valley
      ctx.lineTo(0, BT - 0.62);                   // centre point (tallest)
      ctx.lineTo(0.15, BT - 0.10);
      ctx.lineTo(0.315, BT - 0.43);
      ctx.lineTo(0.44, BT - 0.14);
      ctx.lineTo(0.635, BT - 0.35);
      ctx.lineTo(SW, BT);
      ctx.lineTo(SW, -0.83);
      ctx.quadraticCurveTo(0, -1.11, -SW, -0.83);  // the base follows the head's circle
      ctx.closePath();
    }
    outline();
    var g = ctx.createLinearGradient(0, BT - 0.62, 0, -0.82);
    g.addColorStop(0.00, '#FFE88C');
    g.addColorStop(0.40, '#FFCB4A');
    g.addColorStop(0.78, '#EC9F17');
    g.addColorStop(1.00, '#B9710B');
    ctx.fillStyle = g;
    ctx.fill();

    // ② the band — a deeper gold strip across the foot, its own ink line on top
    ctx.beginPath();
    ctx.moveTo(-SW, BT);
    ctx.lineTo(-SW, -0.83);
    ctx.quadraticCurveTo(0, -1.11, SW, -0.83);
    ctx.lineTo(SW, BT);
    ctx.closePath();
    var bg = ctx.createLinearGradient(0, BT, 0, -0.90);
    bg.addColorStop(0, '#F6BA31');
    bg.addColorStop(1, '#C27B0C');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.038;
    ctx.stroke();
    // a thin light line under the band's rim (upper-left light, like the balls)
    ctx.beginPath();
    ctx.moveTo(-SW + 0.05, BT + 0.052);
    ctx.lineTo(SW - 0.05, BT + 0.052);
    ctx.strokeStyle = 'rgba(255,246,200,.62)';
    ctx.lineWidth = 0.020;
    ctx.stroke();

    // ③ the jewels — one ruby in the middle, two small pearls beside it
    ctx.beginPath();
    ctx.ellipse(0, -1.050, 0.060, 0.070, 0, 0, Math.PI * 2);
    ctx.fillStyle = CROWN_GEM;
    ctx.fill();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.028;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-0.022, -1.070, 0.017, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,246,248,.92)';
    ctx.fill();
    for (var s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.arc(s * 0.300, -1.048, 0.038, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF3C4';
      ctx.fill();
      ctx.strokeStyle = CROWN_INK;
      ctx.lineWidth = 0.024;
      ctx.stroke();
    }

    // ④ the thin dark outline around the whole silhouette
    outline();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.042;
    ctx.stroke();
    ctx.restore();
  }

  /* 시안 B — TILTED MINI. Smaller, rounder, three stubby points with little
     gold beads on the tips; perched on the UPPER-RIGHT shoulder of the ball and
     leaning +14° (0.244 rad). Local units are body radii; origin = the base
     centre on the ball's shoulder. */
  function drawCrownMini(x, y, r, tilt) {
    ctx.save();
    ctx.translate(x + 0.44 * r, y - 0.85 * r);     // the upper-right shoulder
    ctx.rotate(tilt + 14 * Math.PI / 180);         // +14° askew
    ctx.scale(r, r);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // seat the tilt a touch deeper so the left corner stays in the ball
    ctx.translate(0, 0.03);

    // ① the body — three short points on a rounded band
    ctx.beginPath();
    ctx.moveTo(-0.40, -0.02);
    ctx.lineTo(-0.40, -0.17);
    ctx.lineTo(-0.405, -0.40);                     // left point
    ctx.lineTo(-0.17, -0.24);                      // valley
    ctx.lineTo(0, -0.52);                          // centre point
    ctx.lineTo(0.17, -0.24);
    ctx.lineTo(0.405, -0.40);                      // right point
    ctx.lineTo(0.40, -0.17);
    ctx.lineTo(0.40, -0.02);
    ctx.quadraticCurveTo(0, 0.07, -0.40, -0.02);   // bottom follows the head
    ctx.closePath();
    var g = ctx.createLinearGradient(0, -0.56, 0, 0.04);
    g.addColorStop(0.00, '#FFEC9A');
    g.addColorStop(0.45, '#FFD057');
    g.addColorStop(0.82, '#F2A91F');
    g.addColorStop(1.00, '#C27B0C');
    ctx.fillStyle = g;
    ctx.fill();

    // ② the band strip
    ctx.beginPath();
    ctx.moveTo(-0.40, -0.17);
    ctx.lineTo(0.40, -0.17);
    ctx.lineTo(0.40, -0.02);
    ctx.quadraticCurveTo(0, 0.07, -0.40, -0.02);
    ctx.closePath();
    var bg = ctx.createLinearGradient(0, -0.17, 0, 0.04);
    bg.addColorStop(0, '#FFCB4A');
    bg.addColorStop(1, '#C9800E');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.034;
    ctx.stroke();

    // ③ the cute beads on the three tips
    var beads = [[-0.405, -0.425], [0, -0.545], [0.405, -0.425]];
    for (var i = 0; i < beads.length; i++) {
      ctx.beginPath();
      ctx.arc(beads[i][0], beads[i][1], 0.064, 0, Math.PI * 2);
      ctx.fillStyle = '#FFE27A';
      ctx.fill();
      ctx.strokeStyle = CROWN_INK;
      ctx.lineWidth = 0.034;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(beads[i][0] - 0.020, beads[i][1] - 0.022, 0.018, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,250,225,.9)';
      ctx.fill();
    }

    // ④ one small ruby on the band
    ctx.beginPath();
    ctx.ellipse(0, -0.085, 0.052, 0.058, 0, 0, Math.PI * 2);
    ctx.fillStyle = CROWN_GEM;
    ctx.fill();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.026;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-0.018, -0.102, 0.015, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,246,248,.92)';
    ctx.fill();

    // ⑤ the outline
    ctx.beginPath();
    ctx.moveTo(-0.40, -0.02);
    ctx.lineTo(-0.40, -0.17);
    ctx.lineTo(-0.405, -0.40);
    ctx.lineTo(-0.17, -0.24);
    ctx.lineTo(0, -0.52);
    ctx.lineTo(0.17, -0.24);
    ctx.lineTo(0.405, -0.40);
    ctx.lineTo(0.40, -0.17);
    ctx.lineTo(0.40, -0.02);
    ctx.quadraticCurveTo(0, 0.07, -0.40, -0.02);
    ctx.closePath();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.042;
    ctx.stroke();
    ctx.restore();
  }

  /* 시안 B1 / B2 — SNUG TILTED MINI. The same tilted little crown as 시안 B
     (three points, three beads, one ruby · upper-right shoulder · +14° askew),
     but seated ON the ball instead of balanced on its shoulder: the foot of the
     band IS the ball's own circle at radius Rb (B1 0.98 r — the corners land
     0.02 r inside the rim; B2 0.94 r — pulled down over the rim like a cap), so
     both end corners and every point of the foot sit the same distance from the
     centre and no corner lifts off. The band's top edge is a concentric arc
     (Rb + 0.155 r), so the ribbon keeps its thickness all the way round the
     shoulder and the points / valleys / beads ride that edge. Local units are
     body radii; origin = the same shoulder point (0.44 r, −0.85 r) as 시안 B. */
  function drawCrownMiniSnug(x, y, r, tilt, Rb) {
    var ang = tilt + 14 * Math.PI / 180;
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var cu = -0.44 * ca + 0.85 * sa;               // ball centre, crown local frame (units r)
    var cv = 0.44 * sa + 0.85 * ca;
    var W = 0.40, HB = 0.17, Rt = Rb + HB;
    var vB = function (u) { var d = u - cu; return cv - Math.sqrt(Rb * Rb - d * d); };
    var vT = function (u) { var d = u - cu; return cv - Math.sqrt(Rt * Rt - d * d); };
    var aB = function (u) { var d = u - cu; return Math.atan2(-Math.sqrt(Rb * Rb - d * d), d); };
    var aT = function (u) { var d = u - cu; return Math.atan2(-Math.sqrt(Rt * Rt - d * d), d); };
    var PTS = [[-0.405, 0.23], [-0.17, 0.07], [0, 0.35], [0.17, 0.07], [0.405, 0.23]];
    var BEADS = [[-0.405, 0.255], [0, 0.375], [0.405, 0.255]];

    ctx.save();
    ctx.translate(x + 0.44 * r, y - 0.85 * r);
    ctx.rotate(ang);
    ctx.scale(r, r);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    function silhouette() {
      ctx.beginPath();
      ctx.moveTo(-W, vB(-W));
      ctx.lineTo(-W, vT(-W));
      ctx.lineTo(PTS[0][0], vT(PTS[0][0]) - PTS[0][1]);
      ctx.lineTo(PTS[1][0], vT(PTS[1][0]) - PTS[1][1]);
      ctx.lineTo(PTS[2][0], vT(PTS[2][0]) - PTS[2][1]);
      ctx.lineTo(PTS[3][0], vT(PTS[3][0]) - PTS[3][1]);
      ctx.lineTo(PTS[4][0], vT(PTS[4][0]) - PTS[4][1]);
      ctx.lineTo(W, vT(W));
      ctx.lineTo(W, vB(W));
      ctx.arc(cu, cv, Rb, aB(W), aB(-W), true);     // the foot hugs the ball's own circle
      ctx.closePath();
    }
    silhouette();
    var g = ctx.createLinearGradient(0, vT(0) - 0.40, 0, vB(W) + 0.02);
    g.addColorStop(0.00, '#FFEC9A');
    g.addColorStop(0.45, '#FFD057');
    g.addColorStop(0.82, '#F2A91F');
    g.addColorStop(1.00, '#C27B0C');
    ctx.fillStyle = g;
    ctx.fill();

    // ② the band ribbon — top and foot are two concentric arcs around the ball
    ctx.beginPath();
    ctx.moveTo(-W, vT(-W));
    ctx.arc(cu, cv, Rt, aT(-W), aT(W), false);
    ctx.lineTo(W, vB(W));
    ctx.arc(cu, cv, Rb, aB(W), aB(-W), true);
    ctx.closePath();
    var bg = ctx.createLinearGradient(0, vT(0), 0, vB(W));
    bg.addColorStop(0, '#FFCB4A');
    bg.addColorStop(1, '#C9800E');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.034;
    ctx.stroke();

    // ③ the beads on the three tips
    for (var i = 0; i < BEADS.length; i++) {
      var bu = BEADS[i][0], bv = vT(bu) - BEADS[i][1];
      ctx.beginPath();
      ctx.arc(bu, bv, 0.064, 0, Math.PI * 2);
      ctx.fillStyle = '#FFE27A';
      ctx.fill();
      ctx.strokeStyle = CROWN_INK;
      ctx.lineWidth = 0.034;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bu - 0.020, bv - 0.022, 0.018, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,250,225,.9)';
      ctx.fill();
    }

    // ④ one small ruby in the middle of the band
    var rv = (vT(0) + vB(0)) / 2;
    ctx.beginPath();
    ctx.ellipse(0, rv, 0.052, 0.058, 0, 0, Math.PI * 2);
    ctx.fillStyle = CROWN_GEM;
    ctx.fill();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.026;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-0.018, rv - 0.017, 0.015, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,246,248,.92)';
    ctx.fill();

    // ⑤ the outline
    silhouette();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.042;
    ctx.stroke();
    ctx.restore();
  }

  /* 시안 B3 — RIGID TANGENT SEAT. The EXACT 시안 B shape (three points, three
     beads, one ruby — every path coordinate, bead, stroke and the translate(0,
     0.03) are untouched; nothing is stretched, re-cut or scaled), only moved as
     one rigid piece: its own axis is laid on the ball's radial line at
     θc = 25° (upper-right, so the crown's up = the ball's normal there — i.e.
     the base is exactly tangent-aligned to the rim), and it is slid straight
     down that radius to the chord height D so that both bottom corners of the
     band land symmetrically on the ball's rim r:
        corner path vertex (±0.40, +0.01 local) → radius 0.979 r,
        + outline half-width 0.021 r (lineWidth 0.042) → outer edge 1.000 r.
     (chord: sqrt(r² − (w/2)²) with w = 0.842 r corner-to-corner incl. stroke;
      the bare path corners (±0.40) give sqrt(1−0.40²)=0.9165 → +0.01 v).
     The inertia sway tilt now rotates about the ball CENTRE (not the anchor),
     so both corners stay on the circle r for every swing angle. */
  function drawCrownMiniRigid(x, y, r, tilt) {
    var TH = 25 * Math.PI / 180;                   // centre angle: 25° right of top
    var D = 0.9036;                                // base-line radial distance (units r)
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);                              // inertia sway about the ball centre
    ctx.translate(D * r * Math.sin(TH), -D * r * Math.cos(TH));
    ctx.rotate(TH);                                // crown axis = radial line at TH
    ctx.scale(r, r);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.translate(0, 0.03);                        // ← identical to 시안 B — the shape is not touched

    // ① the body — three short points on a rounded band (시안 B verbatim)
    ctx.beginPath();
    ctx.moveTo(-0.40, -0.02);
    ctx.lineTo(-0.40, -0.17);
    ctx.lineTo(-0.405, -0.40);                     // left point
    ctx.lineTo(-0.17, -0.24);                      // valley
    ctx.lineTo(0, -0.52);                          // centre point
    ctx.lineTo(0.17, -0.24);
    ctx.lineTo(0.405, -0.40);                      // right point
    ctx.lineTo(0.40, -0.17);
    ctx.lineTo(0.40, -0.02);
    ctx.quadraticCurveTo(0, 0.07, -0.40, -0.02);   // bottom follows the head
    ctx.closePath();
    var g = ctx.createLinearGradient(0, -0.56, 0, 0.04);
    g.addColorStop(0.00, '#FFEC9A');
    g.addColorStop(0.45, '#FFD057');
    g.addColorStop(0.82, '#F2A91F');
    g.addColorStop(1.00, '#C27B0C');
    ctx.fillStyle = g;
    ctx.fill();

    // ② the band strip
    ctx.beginPath();
    ctx.moveTo(-0.40, -0.17);
    ctx.lineTo(0.40, -0.17);
    ctx.lineTo(0.40, -0.02);
    ctx.quadraticCurveTo(0, 0.07, -0.40, -0.02);
    ctx.closePath();
    var bg = ctx.createLinearGradient(0, -0.17, 0, 0.04);
    bg.addColorStop(0, '#FFCB4A');
    bg.addColorStop(1, '#C9800E');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.034;
    ctx.stroke();

    // ③ the cute beads on the three tips
    var beads = [[-0.405, -0.425], [0, -0.545], [0.405, -0.425]];
    for (var i = 0; i < beads.length; i++) {
      ctx.beginPath();
      ctx.arc(beads[i][0], beads[i][1], 0.064, 0, Math.PI * 2);
      ctx.fillStyle = '#FFE27A';
      ctx.fill();
      ctx.strokeStyle = CROWN_INK;
      ctx.lineWidth = 0.034;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(beads[i][0] - 0.020, beads[i][1] - 0.022, 0.018, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,250,225,.9)';
      ctx.fill();
    }

    // ④ one small ruby on the band
    ctx.beginPath();
    ctx.ellipse(0, -0.085, 0.052, 0.058, 0, 0, Math.PI * 2);
    ctx.fillStyle = CROWN_GEM;
    ctx.fill();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.026;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-0.018, -0.102, 0.015, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,246,248,.92)';
    ctx.fill();

    // ⑤ the outline
    ctx.beginPath();
    ctx.moveTo(-0.40, -0.02);
    ctx.lineTo(-0.40, -0.17);
    ctx.lineTo(-0.405, -0.40);
    ctx.lineTo(-0.17, -0.24);
    ctx.lineTo(0, -0.52);
    ctx.lineTo(0.17, -0.24);
    ctx.lineTo(0.405, -0.40);
    ctx.lineTo(0.40, -0.17);
    ctx.lineTo(0.40, -0.02);
    ctx.quadraticCurveTo(0, 0.07, -0.40, -0.02);
    ctx.closePath();
    ctx.strokeStyle = CROWN_INK;
    ctx.lineWidth = 0.042;
    ctx.stroke();
    ctx.restore();
  }

  // the one pass: every living body that IS the defending champion wears it
  function drawChampionCrown() {
    if (!DEFENDING_CHAMP || !S.st) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);       // the mat's own edge, like the sword's swing
    ctx.clip();
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!b || !b.ch || b.ch.id !== DEFENDING_CHAMP || !(b.hp > 0)) continue;
      var x = wx(b.x), y = wy(b.y), r = b.r * unitPx;
      if (r < 3) continue;
      var tilt = crownTilt(side, b);
      if (CROWN_STYLE === 'B') drawCrownMini(x, y, r, tilt);
      else if (CROWN_STYLE === 'B1') drawCrownMiniSnug(x, y, r, tilt, 0.98);
      else if (CROWN_STYLE === 'B2') drawCrownMiniSnug(x, y, r, tilt, 0.94);
      else if (CROWN_STYLE === 'B3') drawCrownMiniRigid(x, y, r, tilt);
      else drawCrownClassic(x, y, r, tilt);
    }
    ctx.restore();
  }

  function drawBodies() {
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!(b.hp > 0)) continue;
      var x = wx(b.x), y = wy(b.y), r = b.r * unitPx;
      var pal = P[side], col = pal.main;
      ctx.globalAlpha = 1;

      // 🥊 the whole ball (spikes, face and rim with it) is drawn inside the
      // squash frame, so a blow on it presses the silhouette and nothing else
      var sq = squashBegin(S.hitrec[side], x, y);

      // ♜ ROOK — the 17th fighter is a SQUARE stone tower (1:1 side 2r) instead
      // of a ball (CH17 확정): 3-merlon crown 0.26h + body 1.74h = W 2h x H 2h,
      // the ink rim exactly on its edge, the shared faceDef faces inside. The
      // engine's hitbox stays its circle r (the same 2r x 2r box). Its gauge
      // ring is the one the balls wear.
      if (b.ch.id === 'rook') {
        // ♜ CROSS SLAM — the in-place rise: while the cast is up, the tower is
        // lifted by `rkLift` (0..1) and its floor shadow stays at the original
        // spot (a dark ellipse that shrinks with the height and breathes), so
        // "up from in place, then slam down" reads at a glance. On the impact
        // frame (rkSlam) the tower lands with a quick squash that springs back.
        var rkLiftU = Math.max(0, Math.min(1, b.rkLift || 0));
        var rkCast = (b.ultAct > 0 && b.ch.ultKind === 'crossslam');
        var rkLiftPx = 0;
        if (rkCast) {
          rkLiftPx = r * 1.25 * rkLiftU;
          var rkShS = 1.06 - 0.22 * rkLiftU + 0.05 * Math.sin(S.now * 19);
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(x, y + r * 0.92, r * 1.02 * rkShS, r * 0.34 * rkShS, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(4,7,14,' + (0.46 - 0.14 * rkLiftU).toFixed(3) + ')';
          ctx.fill();
          ctx.restore();
        }
        var rkSlamAge = -1;
        if (rkCast && b.rkSlam) rkSlamAge = Math.max(0, (b.ultT || 0) - (b.ch.ultWind || 0.5));
        if (rkSlamAge >= 0 && rkSlamAge < 0.15) {
          var rkSq = 1 - 0.16 * (1 - rkSlamAge / 0.15);
          ctx.save();
          ctx.translate(x, y + r);
          ctx.scale(1 + (1 - rkSq) * 0.6, rkSq);
          ctx.translate(-x, -(y + r));
          drawRookTower(x, y - rkLiftPx, r, b, side);
          ctx.restore();
        } else {
          drawRookTower(x, y - rkLiftPx, r, b, side);
        }
        if (sq) ctx.restore();
        ctx.globalAlpha = 1;
        var ufrk = b.ult || 0;
        if (ufrk > 0.62 || b.ultAct > 0) {
          var rdyk = b.ultAct > 0 || ufrk >= 0.999;
          ctx.beginPath();
          ctx.arc(x, y - rkLiftPx, r + 5.2, 0, Math.PI * 2);
          ctx.strokeStyle = rdyk ? rgba(pal, 0.95) : rgba(pal, 0.38);
          ctx.lineWidth = rdyk ? 2.2 : 1.3;
          ctx.stroke();
        }
        continue;
      }

      // 🪐 SATURN — the 18th fighter (2026-12-25): the warm sand-gold
      // sphere with two soft cloud belts, the shared face, the black rim and
      // the same gauge ring every ball wears (the Black Cube while GRAVITY
      // PULL casts). Its ring field is drawn under every body by
      // drawSaturnRingUnder() (see the SATURN block).
      if (b.ch.id === 'saturn') {
        drawSaturnSphere(x, y, r, b, side, pal);
        if (sq) ctx.restore();
        ctx.globalAlpha = 1;
        var ufsat = b.ult || 0;
        if (ufsat > 0.62 || b.ultAct > 0) {
          var rdySat = b.ultAct > 0 || ufsat >= 0.999;
          // 🪐 v3: the Black Cube form is bigger than the sphere (circumradius
          // SAT_CUBE_K * r), so the casting ring steps out just clear of it
          var ringSatR = satCubeOn(b) ? (r * SAT_CUBE_K + 3.5) : (r + 5.2);
          ctx.beginPath();
          ctx.arc(x, y, ringSatR, 0, Math.PI * 2);
          ctx.strokeStyle = rdySat ? rgba(pal, 0.95) : rgba(pal, 0.38);
          ctx.lineWidth = rdySat ? 2.2 : 1.3;
          ctx.stroke();
        }
        continue;
      }

      // ⏳ CHRONOS — the 19th fighter (2026-12-28 sample, v4 colours): ivory
      // dial sphere + muted metallic silver bezel / gear ticks / hourglass
      // emblem; the two clock hands are painted over the bodies
      if (b.ch.id === 'chronos') {
        drawChronosSphere(x, y, r, b, side, pal);
        if (sq) ctx.restore();
        ctx.globalAlpha = 1;
        var ufchr = b.ult || 0;
        if (ufchr > 0.62 || b.ultAct > 0) {
          var rdyChr = b.ultAct > 0 || ufchr >= 0.999;
          ctx.beginPath();
          ctx.arc(x, y, r + 5.2, 0, Math.PI * 2);
          ctx.strokeStyle = rdyChr ? rgba(pal, 0.95) : rgba(pal, 0.38);
          ctx.lineWidth = rdyChr ? 2.2 : 1.3;
          ctx.stroke();
        }
        continue;
      }

      // 🔺 PYRAMID — the fixed turret: truncated pyramid body + the detached
      // capstone with the all-seeing eye inside it (셋톡 #85, $1-bill layout).
      // No face, no weapon: the eye IS the face. Gauge ring as the balls wear.
      if (b.ch.id === 'pyramid') {
        drawPyramidBody(x, y, r, b, side, pal);
        if (sq) ctx.restore();
        ctx.globalAlpha = 1;
        var ufpyr = b.ult || 0;
        if (ufpyr > 0.62 || b.ultAct > 0) {
          ctx.beginPath();
          ctx.arc(x, y, r + 5.2, 0, Math.PI * 2);
          ctx.strokeStyle = ufpyr >= 0.999 ? 'rgba(250,204,21,.95)' : 'rgba(250,204,21,.38)';
          ctx.lineWidth = ufpyr >= 0.999 ? 2.2 : 1.3;
          ctx.stroke();
        }
        continue;
      }

      // 🌑 HOLLOW MOON — cratered sphere, then titanium core + gear ring
      if (b.ch.id === 'hollowmoon') {
        drawHollowMoonBody(x, y, r, b, side, pal);
        if (sq) ctx.restore();
        ctx.globalAlpha = 1;
        var ufhm = b.ult || 0;
        if (ufhm > 0.62 || b.ultAct > 0) {
          ctx.beginPath();
          ctx.arc(x, y, r + 8.2, 0, Math.PI * 2);
          ctx.strokeStyle = ufhm >= 0.999 ? 'rgba(165,243,252,.95)' : 'rgba(165,243,252,.38)';
          ctx.lineWidth = ufhm >= 0.999 ? 2.2 : 1.3;
          ctx.stroke();
        }
        continue;
      }

      if (b.ch.id === 'spider') {
        var spCast = S.st.boss && S.st.boss.cast;
        if (S.st.boss && S.st.boss.hidden && spCast && spCast.kind === 'tele') {
          var spProg = 1 - Math.max(0, spCast.t) / (spCast.dur || 1);
          if (spCast.stage === 1) {
            var spTop = AR.y + r * 0.55;
            y = spTop + (wy(spCast.y) - spTop) * spProg * spProg;
            ctx.globalAlpha = 0.55 + 0.45 * spProg;
          } else {
            ctx.globalAlpha = 0.35 * (1 - spProg) + 0.05;
          }
        } else if (S.st.boss && S.st.boss.hidden) ctx.globalAlpha = 0.35;
        spiderLegs(x, y, r, pal, S.st.boss ? S.st.boss.phase : 1,
                   Math.sqrt(b.vx * b.vx + b.vy * b.vy));
      }
      // the fighter's own hue as a MATTE surface — one velvet tone, a soft top
      // light and a soft bottom shade, nothing lit to a specular point and
      // nothing bleeding outside the circle
      matteBody(x, y, r, pal);

      // 🩸 THE BLEEDING BODY — the price is being squeezed out of it, on its own
      // skin, with the same clock as the bar and the two numbers
      if (b.ch.id === 'vampire' && b.ultAct > 0 && (S.bloodDrainUI[side] || 0) > 0)
        drawBleedBody(side, x, y, r);

      // 🦔 THORN — EIGHT SPIKES OUTSIDE THE BALL. Eight long spikes evenly
      // spaced, each one rooted inside the body and running PAST the white
      // hitbox ring to a sharp point at 1.36 r — so the silhouette is a spike
      // ball (mace / sea urchin) and not a star drawn inside a circle. The
      // body, its ring and its radius are untouched: the hitbox is still the
      // circle. Each spike sits in its own dark socket so it reads against the
      // ball's own fill, and the steel HEATS (the white core climbing with
      // `heat`) as the reflect share grows — that share is the number that
      // moves on this character, so the ball sharpens the more it has been
      // hit, without ever changing size or spike count.
      if (b.ch.id === 'thorn') {
        var nSp = b.ch.spikeCount || 8;
        var heat = Math.min(1, b.spikes / 26);
        var sRoot = 0.60 * r, sTip = 1.36 * r, sW = 0.135 * r;
        var spikePath = function (c0, s0, rad, wid, tp) {
          ctx.beginPath();
          ctx.moveTo(x + c0 * rad - s0 * wid, y + s0 * rad + c0 * wid);
          ctx.lineTo(x + c0 * tp, y + s0 * tp);
          ctx.lineTo(x + c0 * rad + s0 * wid, y + s0 * rad - c0 * wid);
          ctx.closePath();
        };
        // the light the ball's own gradient comes from (upper left), so every
        // cone is lit on the same side and the spikes sit in the same scene
        ctx.save();
        ctx.beginPath();
        ctx.rect(AR.x, AR.y, AR.s, AR.s);
        ctx.clip();   // a spike at the wall stops at the floor, not past it
        for (var si = 0; si < nSp; si++) {
          var sa = si * Math.PI * 2 / nSp - Math.PI / 2;
          var c0 = Math.cos(sa), s0 = Math.sin(sa);
          // 1 · the socket: the body's own dark tone, a short notch that reads
          //     on the ball's fill where the spike goes in
          spikePath(c0, s0, r * 0.44, sW * 1.55, r * 0.99);
          ctx.fillStyle = pal.dark; ctx.fill();
          // 2 · the steel cone: from inside the body to the point past the ring,
          //     a dark hairline round it so it cuts the background too
          spikePath(c0, s0, sRoot, sW, sTip);
          ctx.fillStyle = pal.main; ctx.fill();
          ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.1; ctx.stroke();
          // 3 · its lit half, toward the same upper-left light as the gradient
          var lit = (-s0 * -0.62 + c0 * -0.78) > 0 ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(x + c0 * sRoot - s0 * sW * lit, y + s0 * sRoot + c0 * sW * lit);
          ctx.lineTo(x + c0 * sTip, y + s0 * sTip);
          ctx.lineTo(x + c0 * sRoot, y + s0 * sRoot);
          ctx.closePath();
          ctx.fillStyle = pal.bright; ctx.fill();
          // 4 · the white-hot spur: the outer third of the cone, hotter and a
          //     little wider as the reflect share climbs
          var hotW = sW * (0.26 + 0.20 * heat);
          ctx.beginPath();
          ctx.moveTo(x + c0 * (r * 1.02) - s0 * hotW, y + s0 * (r * 1.02) + c0 * hotW);
          ctx.lineTo(x + c0 * (sTip - 0.6), y + s0 * (sTip - 0.6));
          ctx.lineTo(x + c0 * (r * 1.02) + s0 * hotW, y + s0 * (r * 1.02) - c0 * hotW);
          ctx.closePath();
          // the spur cools to the ball's own matte light instead of a white-hot
          // tip: still steel, no neon
          ctx.fillStyle = rgba(pal, (0.34 + 0.34 * heat).toFixed(3));
          ctx.fill();
        }
        ctx.restore();
      }

      // hit flash, clipped inside — the edge must stay razor sharp. A hard
      // white wash for the first frames, gone in ~0.15 s; capped at 0.45 so the
      // white face inside stays readable through it.
      if (b.flash > 0.02) {
        ctx.beginPath();
        ctx.arc(x, y, r - EDGE * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.26, b.flash * 0.40) + ')';
        ctx.fill();
      }

      // THE FACE — the body's mood, drawn where the HP number used to be, before
      // the ring so the lines can never spill over the hitbox
      paintFace(x, y, r * 0.96, b);

      // 🥊 3 frames of white on the ball that just took the blow, under the rim
      recoilFlash(S.hitrec[side], x, y, Math.max(1, r - EDGE * 0.5));

      // THE EDGE = the hitbox: one black rim whose outer radius is exactly b.r,
      // so the drawn circle and the collision circle are one and the same line.
      blackRim(x, y, r);
      teamRim(side, x, y, r);              // Phase 1 — 2v2 team rim (BLACK black ink + glint / SILVER steel)

      // ⚔️ PASSIVE ② — the awakened body's red aura (rings + hot rim) sits on
      // top of its own black edge, never outside the floor
      if (b.ch.id === 'berserker') drawBerserkAura(b, x, y, r);

      // 🎲 GAMBLER — the A-2 GOLD DASHED INNER RING (#FDE047) the user approved
      // (2026-12-18): a dashed gold ring just inside the black rim, replacing
      // the quiet identity hairline for this ball only
      if (b.ch.id === 'gambler') {
        ctx.save();
        var dsh = Math.max(3, r * 0.15);
        ctx.setLineDash([dsh, dsh * 0.85]);
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2, r - EDGE - Math.max(2.2, r * 0.085)), 0, Math.PI * 2);
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = Math.max(2.0, r * 0.085);
        ctx.stroke();
        ctx.restore();
      } else if (b.ch.id !== 'matador') {
        // the identity hairline just inside the rim: the black edge keeps the
        // silhouette, and this quiet line still says which character this is.
        // 🐂 MATADOR wears NO ring at all (단색 매트 볼 — 링·자수 없음)
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1, r - EDGE - 1.0), 0, Math.PI * 2);
        ctx.strokeStyle = pal.hair || rgba(pal, 0.55);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (sq) ctx.restore();        // the squash ends with the body, not the HUD

      ctx.globalAlpha = 1;

      // THE HP UNDER THE BALL lives in drawHpLabels() now — one pass after
      // every body is painted, so nothing can cover a number (2026-12-14)

      // ULTIMATE — a glowing ring on the ball says the gauge is filling (it
      // brightens over the last third) and a double pulsing ring says the
      // ultimate is running right now, so a look at the floor tells the state
      // without reading the card
      var uf = b.ult || 0;
      var uvRing = ultVis(b);
      if (uf > 0.62 || uvRing) {
        // MATTE gauge ring: one flat ring outside the black rim, no pulsing
        // bloom — the state still reads at a glance (faint while filling, its
        // own bright tone when the cast is due) without the ball glowing
        var ready = uvRing || uf >= 0.999;
        ctx.beginPath();
        ctx.arc(x, y, r + 5.2, 0, Math.PI * 2);
        ctx.strokeStyle = ready ? rgba(pal, 0.95) : rgba(pal, 0.38);
        ctx.lineWidth = ready ? 2.2 : 1.3;
        ctx.stroke();
      }

      // No motion blur / speed lines on a launched body: the user read the
      // afterimages as a dash skill firing ("맞는 공이 무슨 스킬을 쓴것 같아").
      // The flight itself carries the impact now — the ball keeps its speed
      // into the wall and bounces off it — while the hit flash, sparks and
      // screen shake stay exactly as they were.

    }
  }

  // Tinted steel: the blade is drawn straight from the engine's own hit shape
  // (E.wepParts), so the reach you see is the reach that registers.
  function paintParts(parts, color, grow, outline) {
    for (var k = 0; k < parts.length; k++) {
      var p = parts[k];
      if (p.t === 'cap') {
        ctx.beginPath();
        ctx.moveTo(wx(p.x1), wy(p.y1));
        ctx.lineTo(wx(p.x2), wy(p.y2));
        ctx.lineCap = 'round';
        ctx.lineWidth = p.r * 2 * unitPx + grow;
        ctx.strokeStyle = color;
        ctx.stroke();
      } else {
        ctx.beginPath();
        for (var i = 0; i < p.p.length; i += 2) {
          var X = wx(p.p[i]), Y = wy(p.p[i + 1]);
          if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
        }
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        if (outline) {
          ctx.lineJoin = 'round';
          ctx.lineWidth = grow;
          ctx.strokeStyle = color;
          ctx.stroke();
        }
      }
    }
  }

  // a bright spine down the middle of each blade
  function paintSpine(parts, color, w) {
    for (var k = 0; k < parts.length; k++) {
      var p = parts[k], ax, ay, bx, by;
      if (p.t === 'cap') {
        ax = p.x1; ay = p.y1; bx = p.x2; by = p.y2;
      } else {
        var n = p.p.length / 2;
        ax = (p.p[0] + p.p[(n - 1) * 2]) / 2;
        ay = (p.p[1] + p.p[(n - 1) * 2 + 1]) / 2;
        if (n % 2) { bx = p.p[(n - 1)]; by = p.p[n]; }
        else { bx = (p.p[(n / 2 - 1) * 2] + p.p[(n / 2) * 2]) / 2; by = (p.p[(n / 2 - 1) * 2 + 1] + p.p[(n / 2) * 2 + 1]) / 2; }
      }
      ctx.beginPath();
      ctx.moveTo(wx(ax), wy(ay));
      ctx.lineTo(wx(bx), wy(by));
      ctx.lineCap = 'round';
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }

  /* ---- 🗡️ the daggers: DNF ROGUE twin blades ------------------------------
     The pair wears the Rogue's trademark dagger: a sleek SINGLE-EDGED ice-cyan
     blade whose cutting edge carries a white-hot highlight while the back of
     the blade is a deep sapphire spine, a short black wrapped grip, a gold
     ring pommel and a flowing navy tassel trailing behind that ring. During
     SPINNING SLASH the same twin steel keeps its silhouette and gains the
     cyan-emerald vortex trails (drawUltFx). The blade reads its own size from
     the engine — ch.shape's w0/w1/tip + E.wepLen — so the reach you see is the
     reach that bites. Only the hilt sits OUTSIDE the engine's base: the body
     disc is painted after the weapon, so a pommel at the base would be buried.
     A mirror match keeps the gold ring and the tassel and turns the steel to a
     cool silver-crimson (violet spine light) so the two daggers stay apart. */
  function rogueCol(mir) {
    if (mir) return {
      o: 'rgba(3,6,12,.92)', e: '#FFF5F6', b0: '#FECDD3', b1: '#FB7185',
      b2: '#BE123C', b3: '#4C1D95', sp: '#1A0B2E', spHi: 'rgba(196,181,253,.58)',
      g0: '#A16207', g1: '#FACC15', g2: '#FEF9C3', gE: '#FFFBEB',
      k0: '#0B0B10', k1: '#26262E', wrap: '#3F3F4A',
      t0: '#0B2447', t1: '#1B4A78', t2: '#5EEAD4',
      glow: '#FB7185', glow2: '#C4B5FD'
    };
    return {
      o: 'rgba(3,6,12,.92)', e: '#E0F2FE', b0: '#7DD3FC', b1: '#38BDF8',
      b2: '#0EA5E9', b3: '#075985', sp: '#062A45', spHi: 'rgba(147,197,253,.60)',
      g0: '#A16207', g1: '#FACC15', g2: '#FEF9C3', gE: '#FFFBEB',
      k0: '#09090B', k1: '#27272A', wrap: '#3F3F4A',
      t0: '#0B2447', t1: '#1B4A78', t2: '#5EEAD4',
      glow: '#38BDF8', glow2: '#22D3EE'
    };
  }

  // a closed polygon from screen points
  function roguePath(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  // an open curve through screen points (quadratic midpoint smoothing)
  function rogueSmooth(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length - 1; i++) {
      var mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    var e = pts[pts.length - 1];
    ctx.lineTo(e[0], e[1]);
  }

  // one Rogue dagger along `ang`: blade + guard + grip + ring pommel + tassel
  function paintRogueDagger(b, ang, mir, ult) {
    var u = unitPx, col = rogueCol(mir), ch = b.ch;
    var uvD = ultVis(b);
    var sh = (uvD && ch.ultShape) ? ch.ultShape : ch.shape;
    if (!sh) return;
    var uw = (uvD && ch.ultW) ? ch.ultW : 1;
    var w0 = sh.w0 * uw * u, w1 = sh.w1 * uw * u, tp = (sh.tip || 0) * uw * u;
    var g = bladeGeom(b, ang);
    var r = g.r, L = (b.r + E.wepLen(b)) * u, baseA = r * 0.85;
    var ux = g.ux, uy = g.uy, px = g.px, py = g.py;
    function Q(a, c) { return [g.cx + ux * a + px * c, g.cy + uy * a + py * c]; }

    // the hilt rides just OUTSIDE the ball's edge (see the note above)
    var pA = r * 0.94 + 0.30 * u;                              // pommel end of the grip
    var pB = pA + 1.18 * u;                                    // the gold guard
    var pC = Math.min(pB + 0.46 * u, L - 1.7 * u);             // the blade's ricasso
    function wAt(a) {
      var f = Math.min(1, Math.max(0, (a - baseA) / Math.max(0.001, L - baseA)));
      return w0 + (w1 - w0) * f;
    }

    // ---- the steel: an edge side that swells a hair past midway (the cutting
    // curve) and a straighter, narrower spine — how a Rogue dagger reads
    var i, k, N = 5, edgeP = [], spineP = [], f, a, w;
    // a dagger taper, not a chisel: full at the ricasso, a slight belly at a
    // third, then a long slim run into the point — the engine's own tip is only
    // 0.6 units wide, so the steel has to be thin there to read as a point
    for (i = 0; i <= N; i++) {
      f = i / N; a = pC + (L - pC) * f; w = wAt(a);
      edgeP.push(Q(a, w * (0.88 - 0.46 * f + 0.10 * Math.sin(Math.PI * f))));
      spineP.push(Q(a, -w * (0.52 - 0.12 * f)));
    }
    var t0p = Q(L + tp * 0.36, w1 * 0.18);
    var tipP = Q(L + tp * 1.02, 0);
    var steel = edgeP.slice();
    steel.push(t0p); steel.push(tipP);
    for (k = N; k >= 0; k--) steel.push(spineP[k]);

    // 1 · the cold light under the steel — a whisper at rest, a vortex in the cast
    roguePath(steel);
    ctx.globalAlpha = ult ? 0.42 : 0.15;
    ctx.strokeStyle = ult ? col.glow2 : col.glow;
    ctx.lineWidth = ult ? 12 : 6;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 2 · a crisp dark silhouette, so two blades never melt into one shape
    roguePath(steel);
    ctx.strokeStyle = col.o; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();

    // 3 · the ice-cyan steel, brightest along the edge, falling into sapphire
    var eA = Q(L * 0.45, w0 * 1.25), eB = Q(L * 0.45, -w0 * 1.25);
    var sg = ctx.createLinearGradient(eA[0], eA[1], eB[0], eB[1]);
    sg.addColorStop(0.00, col.e);
    sg.addColorStop(0.09, col.b0);
    sg.addColorStop(0.24, col.b1);
    sg.addColorStop(0.42, col.b2);
    sg.addColorStop(0.62, col.b3);
    sg.addColorStop(0.78, col.sp);
    sg.addColorStop(1.00, '#020A13');
    roguePath(steel); ctx.fillStyle = sg; ctx.fill();

    // 4 · the spine band: the flat back of a single-edged blade, darker and a
    // touch narrower than the hit shape, with one fine lit line along it
    var band = [];
    for (i = 0; i <= N; i++) band.push(spineP[i]);
    for (i = N; i >= 0; i--) {
      var ab = pC + (L - pC) * (i / N);
      band.push(Q(ab, -wAt(ab) * 0.34));
    }
    roguePath(band);
    ctx.fillStyle = col.sp; ctx.globalAlpha = 0.82; ctx.fill(); ctx.globalAlpha = 1;
    rogueSmooth(spineP);
    ctx.strokeStyle = col.spHi; ctx.lineWidth = 0.9; ctx.stroke();

    // 5 · the cutting edge: a soft halo under a hot white-cyan line sitting on
    // the hit edge itself, and the point catching the light
    rogueSmooth(edgeP);
    ctx.strokeStyle = col.b0; ctx.globalAlpha = 0.50; ctx.lineWidth = 3.6; ctx.stroke();
    ctx.globalAlpha = 1;
    rogueSmooth(edgeP);
    ctx.strokeStyle = col.e; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(edgeP[N][0], edgeP[N][1]);
    ctx.lineTo(t0p[0], t0p[1]); ctx.lineTo(tipP[0], tipP[1]);
    ctx.strokeStyle = col.e; ctx.lineWidth = 1.2; ctx.stroke();
    // the fuller: one fine light line inside the cutting half
    ctx.beginPath();
    var fq = Q(pC + 0.55 * u, -wAt(pC) * 0.10);
    ctx.moveTo(fq[0], fq[1]);
    fq = Q(L - 1.3 * u, -w1 * 0.05);
    ctx.lineTo(fq[0], fq[1]);
    ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = 1.0; ctx.stroke();

    // 6 · the grip: black leather wrap, a gold ferrule where it meets the guard
    var gw = 0.42 * u;
    var grp = [Q(pA, -gw * 0.86), Q(pB, -gw), Q(pB, gw), Q(pA, gw * 0.86)];
    roguePath(grp);
    ctx.strokeStyle = col.o; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
    var gA = Q(pB, -gw * 1.1), gB = Q(pB, gw * 1.1);
    var kg = ctx.createLinearGradient(gA[0], gA[1], gB[0], gB[1]);
    kg.addColorStop(0.00, col.k0);
    kg.addColorStop(0.42, col.k1);
    kg.addColorStop(0.72, col.k0);
    kg.addColorStop(1.00, col.k1);
    roguePath(grp); ctx.fillStyle = kg; ctx.fill();
    for (var wi = 0; wi < 4; wi++) {
      var aw = pA + (pB - pA) * (wi + 0.5) / 4;
      var wp = Q(aw - 0.17 * u, -gw * 0.90), wq = Q(aw + 0.17 * u, gw * 0.90);
      ctx.beginPath(); ctx.moveTo(wp[0], wp[1]); ctx.lineTo(wq[0], wq[1]);
      ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = col.wrap; ctx.lineWidth = 0.6; ctx.stroke();
    }
    ctx.beginPath();
    var hp1 = Q(pA + 0.12 * u, gw * 0.66), hp2 = Q(pB - 0.10 * u, gw * 0.80);
    ctx.moveTo(hp1[0], hp1[1]); ctx.lineTo(hp2[0], hp2[1]);
    ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1.0; ctx.stroke();

    // 7 · the gold guard: a shallow V sweeping toward the blade, dark edge first
    var gp = [Q(pB - 0.06 * u, -1.22 * u), Q(pB + 0.22 * u, 0), Q(pB - 0.06 * u, 1.22 * u)];
    ctx.beginPath();
    ctx.moveTo(gp[0][0], gp[0][1]);
    ctx.lineTo(gp[1][0], gp[1][1]);
    ctx.lineTo(gp[2][0], gp[2][1]);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = col.o; ctx.lineWidth = 5.4; ctx.stroke();
    var ga = Q(pB, -1.2 * u), gb = Q(pB, 1.2 * u);
    var gg = ctx.createLinearGradient(ga[0], ga[1], gb[0], gb[1]);
    gg.addColorStop(0.00, col.g0);
    gg.addColorStop(0.24, col.g1);
    gg.addColorStop(0.50, col.g2);
    gg.addColorStop(0.76, col.g1);
    gg.addColorStop(1.00, col.g0);
    ctx.strokeStyle = gg; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.strokeStyle = col.gE; ctx.lineWidth = 0.95; ctx.stroke();
    // the collar that takes the blade, in gold
    var cp = Q(pC - 0.10 * u, -gw * 1.05), cq = Q(pC + 0.14 * u, gw * 1.05);
    ctx.beginPath(); ctx.moveTo(cp[0], cp[1]); ctx.lineTo(cq[0], cq[1]);
    ctx.strokeStyle = col.o; ctx.lineWidth = 4.0; ctx.stroke();
    ctx.strokeStyle = col.g1; ctx.lineWidth = 2.4; ctx.stroke();

    // 8 · the ring pommel: a gold loop hanging off the grip, lit on its upper arc
    var rc = Q(pA + 0.16 * u, -1.02 * u), rr = 0.52 * u;
    ctx.beginPath(); ctx.moveTo(Q(pA, -gw * 0.8)[0], Q(pA, -gw * 0.8)[1]);
    ctx.lineTo(rc[0], rc[1] + rr * 0.6);
    ctx.strokeStyle = col.o; ctx.lineWidth = 3.0; ctx.stroke();
    ctx.strokeStyle = col.g1; ctx.lineWidth = 1.7; ctx.stroke();
    ctx.beginPath(); ctx.arc(rc[0], rc[1], rr, 0, Math.PI * 2);
    ctx.strokeStyle = col.o; ctx.lineWidth = 3.0; ctx.stroke();
    var rg = ctx.createLinearGradient(rc[0] - rr, rc[1] - rr, rc[0] + rr, rc[1] + rr);
    rg.addColorStop(0.00, col.g2);
    rg.addColorStop(0.50, col.g1);
    rg.addColorStop(1.00, col.g0);
    ctx.strokeStyle = rg; ctx.lineWidth = 1.9; ctx.stroke();
    ctx.beginPath(); ctx.arc(rc[0], rc[1], rr, Math.PI * 1.02, Math.PI * 1.62);
    ctx.strokeStyle = col.gE; ctx.lineWidth = 0.9; ctx.stroke();

    // 9 · the tassel: two navy ribbons off the ring, sweeping back along the
    // rim behind the pommel, teal filament lit along the middle of each
    // a ribbon that thins toward its tip: three overlapping lengths of the same
    // curve, each shorter and narrower, so it flares at the ring and tapers out
    function strand(pts, wid, alpha) {
      var lifts = [[0, 1.00, 1.00], [0, 0.62, 0.55], [0, 0.40, 0.34]];
      for (var L2 = 0; L2 < lifts.length; L2++) {
        var cut = Math.max(2, Math.round(pts.length * lifts[L2][1]));
        var sub = pts.slice(0, cut);
        ctx.globalAlpha = alpha * lifts[L2][2] * 1.6;
        rogueSmooth(sub);
        ctx.strokeStyle = col.o; ctx.lineWidth = wid * lifts[L2][0] + 1.8; ctx.stroke();
        rogueSmooth(sub);
        ctx.strokeStyle = col.t0; ctx.lineWidth = wid * lifts[L2][0]; ctx.stroke();
      }
      ctx.globalAlpha = alpha * 0.55;
      rogueSmooth(pts.slice(0, 3));
      ctx.strokeStyle = col.t2; ctx.lineWidth = Math.max(0.7, wid * 0.30); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    var ts1 = [Q(pA + 0.34 * u, -1.52 * u), Q(r * 1.12, -2.48 * u),
               Q(r * 0.95, -3.20 * u), Q(r * 0.70, -3.74 * u)];
    strand(ts1, 4.6, 0.98);
    // the bead that ties the ring and the ribbon
    var bd = Q(pA + 0.34 * u, -1.55 * u);
    ctx.beginPath(); ctx.arc(bd[0], bd[1], 0.30 * u, 0, Math.PI * 2);
    ctx.fillStyle = col.g1; ctx.fill();
    ctx.strokeStyle = col.o; ctx.lineWidth = 1.2; ctx.stroke();

    // 10 · casting: a hot point on the tip and a thread of emerald along the edge
    if (ult) {
      ctx.beginPath();
      ctx.arc(tipP[0], tipP[1], 2.6 + 1.1 * Math.sin(S.now * 24 + ang * 3), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(224,242,254,.85)'; ctx.fill();
      rogueSmooth(edgeP);
      ctx.strokeStyle = 'rgba(52,211,153,.55)'; ctx.lineWidth = 2.2; ctx.stroke();
    }
  }

  function paintRogueDaggers(b, mir, ult) {
    var n = b.ch.blades || 1;
    for (var i = 0; i < n; i++) {
      paintRogueDagger(b, b.wep.ang + i * Math.PI * 2 / n, mir, ult);
    }
  }

  /* ---- ⛓️ THE CHAIN SCYTHE -------------------------------------------------
     The 14th fighter's weapon, drawn ON the engine's own parts (E.wepParts):
     the `link` parts are the chain and the `poly` ribbon is the sickle blade,
     so the steel on screen is exactly the steel that bites — and, because the
     engine refuses a link in partDist(), the chain that is painted here is
     also the chain that can never deal damage.

     v2.2 LOOK (2026-12-18, the user's reference 「이런 느낌의 투박한 사슬낫」):
     the spectral mint is gone. The weapon is now the reference's rough iron:
       · THE CHAIN — thick gunmetal links: dark iron body, a thin steel
         highlight on the lit shoulder, a hard black outline, alternating
         face-on and edge-on so a moving chain still reads as a chain.
       · THE HANDLE — a brown wooden grip at the chain's END (where the blade
         hangs), an iron butt cap toward the chain and a steel ferrule at the
         top, with the sickle bending out of it.
       · THE BLADE — a rough dark-iron sickle: charcoal body, a bright steel
         cutting edge along its inner curve, a forged dark spine, hammered
         scratches and one missing notch in the edge.
     Nothing about the shape or the hitbox changed — every station, edge and
     outline below is read from the same `segs`/`links` the engine walks.
     ------------------------------------------------------------------------ */
  function hookPal(mir) {
    return mir ?
      { iron: '#6E7786', ironLit: '#D2DBE8', ironDark: '#262C35',
        edge: '#F2F7FC', edgeDim: '#AAB5C4', steel: '#C2CCD9',
        wood: '#8E5A32', woodLit: '#C99460', woodDark: '#3F2413' } :
      { iron: '#3E4652', ironLit: '#9BA7B8', ironDark: '#191D24',
        edge: '#E4ECF4', edgeDim: '#93A0B0', steel: '#A7B3C2',
        wood: '#7C4B28', woodLit: '#B57E4A', woodDark: '#2E1A0C' };
  }

  // ONE LINK OF THE IRON CHAIN — a chunky oval ring: hard black outline,
  // gunmetal body, a shaded lower flank, and a thin steel glint along the
  // lit upper shoulder. `flat` is the face-on oval; the alternates are the
  // edge-on links (a narrow, nearly solid bar) so the chain reads as it turns.
  function paintHookLink(mx, my, ang, ll, lr, flat, pal) {
    var rx = ll * (flat ? 0.66 : 0.56);
    var ry = lr * (flat ? 0.82 : 0.30);
    var bw = Math.max(2.0, lr * (flat ? 0.78 : 0.54));
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(ang + (flat ? 0 : Math.PI * 0.5));
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#06080B'; ctx.lineWidth = bw + 2.8; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = pal.iron; ctx.lineWidth = bw; ctx.stroke();
    // the shaded lower/right flank of the ring
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, -0.10, Math.PI * 0.78);
    ctx.strokeStyle = pal.ironDark; ctx.lineWidth = Math.max(1.0, bw * 0.34);
    ctx.globalAlpha = 0.8; ctx.stroke();
    ctx.globalAlpha = 1;
    // the steel glint on the upper-left shoulder
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 1.04, Math.PI * 1.60);
    ctx.strokeStyle = hexA(pal.ironLit, flat ? 0.78 : 0.52);
    ctx.lineWidth = Math.max(0.9, bw * 0.26); ctx.stroke();
    ctx.restore();
  }

  // ⛓️ THE DENSE CHAIN (2026-12-18, the user: 「사슬 사거리가 늘어날때마다 체인이
  // 못생겨지는데 필살기 처럼 체인을 촘촘하게는 못해?」) — the resting chain is
  // no longer one huge ring per engine link: the engine's 8 link stations only
  // give the PATH (the Verlet chain the fist drags and the sweep whips), and
  // this walks it at the ultimate's own spec (drawHookChain — one chunky ring
  // per ~10 design px, lr = ln * 0.44, alternating flat/edge faces) so the
  // rings stay the same size and spacing at 14.6u, at 29.0u and while dragged.
  // Render-only: the engine's parts (and every hitbox) are untouched.
  function paintDenseHookChain(pts, pal) {
    var i, segL = [], total = 0;
    for (i = 1; i < pts.length; i++) {
      var sd = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      segL.push(sd); total += sd;
    }
    if (!(total > 1)) return;
    // same count rule as the ultimate's drawn chain (drawHookChain): ~10 design
    // px per ring, clamped 3..64 so the ring size never drifts with length
    var n = Math.max(3, Math.min(64, Math.round(total / 10)));
    function atS(s) {                    // point at arc-length s along the path
      if (s <= 0) return [pts[0][0], pts[0][1]];
      var acc = 0, k, f;
      for (k = 0; k < segL.length; k++) {
        if (acc + segL[k] >= s || k === segL.length - 1) {
          f = segL[k] > 1e-6 ? Math.max(0, Math.min(1, (s - acc) / segL[k])) : 0;
          return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f,
                  pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f];
        }
        acc += segL[k];
      }
      return [pts[pts.length - 1][0], pts[pts.length - 1][1]];
    }
    var prev = atS(0);
    for (i = 0; i < n; i++) {
      var cur = atS(total * (i + 1) / n);
      var mx = (prev[0] + cur[0]) / 2, my = (prev[1] + cur[1]) / 2;
      var ang = Math.atan2(cur[1] - prev[1], cur[0] - prev[0]);
      var ln = Math.max(2.0, Math.hypot(cur[0] - prev[0], cur[1] - prev[1]));
      var lr = Math.max(2.2, ln * 0.44);
      paintHookLink(mx, my, ang, ln, lr, (i % 2) === 0, pal);
      prev = cur;
    }
  }

  // `gripOnly` (2026-12-18) — the chain links are SKIPPED: the ANCHOR SLAM
  // plants this same weapon at the end of its own long chain, which drawHookChain
  // already paints along the line, so only the grip and the steel are wanted
  // there. Everything drawn is the same drawing: nothing about the weapon's
  // silhouette, colours or grain changes with the flag.
  function paintChainScythe(b, mir, ult, gripOnly) {
    var parts = E.wepParts(b, b.wep.ang);
    if (!parts.length) return;
    var pal = hookPal(mir);
    var links = [], segs = [], i, p;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      if (p.t === 'link') links.push(p);
      else if (p.t === 'poly') segs.push(p);
    }
    if (!links.length || !segs.length) return;
    var u = unitPx;

    // ---- ① THE CHAIN — the engine's link stations are only the PATH; the
    //      rings are resampled densely along it at the ultimate's own spec
    if (!gripOnly) {
      var cpts = [[wx(links[0].x1), wy(links[0].y1)]];
      for (i = 0; i < links.length; i++) cpts.push([wx(links[i].x2), wy(links[i].y2)]);
      paintDenseHookChain(cpts, pal);
    }

    // ---- the blade's own two edges, straight off the engine's quads:
    //      `edgeP` = the spine (+n side), `edgeM` = the cutting edge (-n side)
    var edgeP = [], edgeM = [];
    var s0 = segs[0].p;
    edgeP.push([wx(s0[0]), wy(s0[1])]);
    edgeM.push([wx(s0[6]), wy(s0[7])]);
    for (i = 0; i < segs.length; i++) {
      var q = segs[i].p;
      // the far station: average the two quads that meet here so the edge
      // reads as one smooth curve rather than five kinked pieces
      if (i < segs.length - 1) {
        var qn = segs[i + 1].p;
        edgeP.push([(wx(q[2]) + wx(qn[0])) / 2, (wy(q[3]) + wy(qn[1])) / 2]);
        edgeM.push([(wx(q[4]) + wx(qn[6])) / 2, (wy(q[5]) + wy(qn[7])) / 2]);
      } else {
        edgeP.push([wx(q[2]), wy(q[3])]);
        edgeM.push([wx(q[4]), wy(q[5])]);
      }
    }

    // ---- ② THE BLADE — a rough dark-iron sickle
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // one missing notch in the inner curve (the reference's chipped iron):
    // a small V bite at the 40 % station, cut INTO the silhouette itself
    var nk = Math.min(2, edgeP.length - 2);
    var inward = (function () {
      var dx = edgeM[nk][0] - edgeP[nk][0], dy = edgeM[nk][1] - edgeP[nk][1];
      var dl = Math.hypot(dx, dy) || 1;
      return [dx / dl, dy / dl, dl];
    })();
    var nA = [edgeP[nk - 1][0] + (edgeP[nk][0] - edgeP[nk - 1][0]) * 0.64,
              edgeP[nk - 1][1] + (edgeP[nk][1] - edgeP[nk - 1][1]) * 0.64];
    var nB = [edgeP[nk][0] + inward[0] * inward[2] * 0.46,
              edgeP[nk][1] + inward[1] * inward[2] * 0.46];
    var nC = [edgeP[nk][0] + (edgeP[nk + 1][0] - edgeP[nk][0]) * 0.36,
              edgeP[nk][1] + (edgeP[nk + 1][1] - edgeP[nk][1]) * 0.36];
    function bladePath() {
      ctx.beginPath();
      ctx.moveTo(edgeP[0][0], edgeP[0][1]);
      for (var k = 1; k < edgeP.length; k++) {
        if (k === nk) { ctx.lineTo(nA[0], nA[1]); ctx.lineTo(nB[0], nB[1]); ctx.lineTo(nC[0], nC[1]); }
        else ctx.lineTo(edgeP[k][0], edgeP[k][1]);
      }
      for (var j = edgeM.length - 1; j >= 0; j--) ctx.lineTo(edgeM[j][0], edgeM[j][1]);
      ctx.closePath();
    }
    var spMid = edgeP[Math.max(0, (edgeP.length / 2 | 0) - 1)];
    var edMid = edgeM[Math.max(0, (edgeM.length / 2 | 0) - 1)];
    var gb = ctx.createLinearGradient(spMid[0], spMid[1], edMid[0], edMid[1]);
    gb.addColorStop(0.00, '#2A3039');
    gb.addColorStop(0.42, '#353D49');
    gb.addColorStop(0.78, '#4A5463');
    gb.addColorStop(1.00, '#7C8797');
    bladePath();
    ctx.strokeStyle = '#06080B'; ctx.lineWidth = 5.2; ctx.stroke();     // hard outline
    bladePath();
    ctx.fillStyle = gb; ctx.fill();

    // everything below stays INSIDE the blade silhouette
    ctx.save();
    bladePath(); ctx.clip();
    // forged spine — a heavy dark line down the back
    ctx.beginPath();
    ctx.moveTo(edgeP[0][0], edgeP[0][1]);
    for (i = 1; i < edgeP.length; i++) ctx.lineTo(edgeP[i][0], edgeP[i][1]);
    ctx.strokeStyle = 'rgba(8,11,15,.9)'; ctx.lineWidth = Math.max(1.6, u * 0.22); ctx.stroke();
    // the cutting edge — a bright steel band along the inner curve
    ctx.beginPath();
    ctx.moveTo(edgeM[0][0], edgeM[0][1]);
    for (i = 1; i < edgeM.length; i++) ctx.lineTo(edgeM[i][0], edgeM[i][1]);
    ctx.strokeStyle = pal.edgeDim; ctx.lineWidth = Math.max(3.0, u * 0.44); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(edgeM[0][0], edgeM[0][1]);
    for (i = 1; i < edgeM.length; i++) ctx.lineTo(edgeM[i][0], edgeM[i][1]);
    ctx.strokeStyle = pal.edge; ctx.lineWidth = Math.max(1.2, u * 0.16); ctx.stroke();
    // hammered scratches — two short pale scuffs across the dark face
    ctx.strokeStyle = hexA(pal.ironLit, 0.30); ctx.lineWidth = 1.1;
    for (var sc = 0; sc < 2; sc++) {
      var fa = sc === 0 ? 0.30 : 0.62, fb = fa + 0.16;
      var ia = Math.min(edgeP.length - 1, Math.round(fa * (edgeP.length - 1)));
      var ib = Math.min(edgeP.length - 1, Math.round(fb * (edgeP.length - 1)));
      ctx.beginPath();
      ctx.moveTo(edgeP[ia][0] + (edgeM[ia][0] - edgeP[ia][0]) * 0.30,
                 edgeP[ia][1] + (edgeM[ia][1] - edgeP[ia][1]) * 0.30);
      ctx.lineTo(edgeP[ib][0] + (edgeM[ib][0] - edgeP[ib][0]) * 0.62,
                 edgeP[ib][1] + (edgeM[ib][1] - edgeP[ib][1]) * 0.62);
      ctx.stroke();
    }
    ctx.restore();

    // the ultimate's own tell: a cold steel glint along the edge (no colour)
    if (ult || b.ultAct > 0) {
      ctx.beginPath();
      ctx.moveTo(edgeM[0][0], edgeM[0][1]);
      for (i = 1; i < edgeM.length; i++) ctx.lineTo(edgeM[i][0], edgeM[i][1]);
      ctx.strokeStyle = hexA(pal.steel, 0.35 + 0.20 * Math.sin(S.now * 9));
      ctx.lineWidth = Math.max(1.4, u * 0.20); ctx.stroke();
    }
    ctx.restore();

    // ---- ③ THE HANDLE — brown wood at the chain's END (the joint the blade
    //      hangs from), iron butt cap toward the chain and a steel ferrule
    //      at the top; the sickle springs out from behind the ferrule.
    var lastL = links[links.length - 1];
    var jx = wx(lastL.x2), jy = wy(lastL.y2);
    var bux, buy;
    var owned = (b.swT >= 0) || (b.ultAct > 0 && (b.hkPhase | 0) >= 1 && (b.hkPhase | 0) <= 3);
    if (owned) { bux = Math.cos(b.wep.ang); buy = Math.sin(b.wep.ang); }
    else {
      var lx1 = wx(lastL.x1), ly1 = wy(lastL.y1);
      var dl = Math.hypot(jx - lx1, jy - ly1) || 1;
      bux = (jx - lx1) / dl; buy = (jy - ly1) / dl;
    }
    var ha = Math.atan2(buy, bux);
    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(ha);
    ctx.lineJoin = 'round';
    var hx0 = -3.40 * u, hx1 = 0.55 * u;      // from the butt cap to the ferrule's tip
    var hr = 0.40 * u;                         // half thickness of the grip
    // the wooden shaft
    awRR(hx0 + 0.14 * u, -hr, (hx1 - hx0) - 0.14 * u, hr * 2, hr * 0.85);
    var wg = ctx.createLinearGradient(0, -hr, 0, hr);
    wg.addColorStop(0.00, pal.woodLit);
    wg.addColorStop(0.26, pal.wood);
    wg.addColorStop(0.72, pal.woodDark);
    wg.addColorStop(1.00, '#1C0F06');
    ctx.strokeStyle = '#06080B'; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.fillStyle = wg; ctx.fill();
    // wood grain — two thin dark strokes along the shaft
    ctx.strokeStyle = 'rgba(28,14,6,.55)'; ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(hx0 + 0.62 * u, -hr * 0.36);
    ctx.quadraticCurveTo((hx0 + hx1) / 2, -hr * 0.52, hx1 - 0.62 * u, -hr * 0.30);
    ctx.moveTo(hx0 + 0.72 * u, hr * 0.26);
    ctx.quadraticCurveTo((hx0 + hx1) / 2, hr * 0.14, hx1 - 0.68 * u, hr * 0.34);
    ctx.stroke();
    // a thin lit edge along the top of the wood
    ctx.strokeStyle = hexA(pal.woodLit, 0.55); ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(hx0 + 0.66 * u, -hr * 0.70);
    ctx.lineTo(hx1 - 0.60 * u, -hr * 0.70);
    ctx.stroke();

    // the iron band helper: a rounded collar across the grip
    function ferrule(fx, fw) {
      awRR(fx, -hr * 1.18, fw, hr * 2.36, hr * 0.35);
      var fg = ctx.createLinearGradient(0, -hr * 1.18, 0, hr * 1.18);
      fg.addColorStop(0.00, pal.steel);
      fg.addColorStop(0.34, pal.iron);
      fg.addColorStop(1.00, '#1B1F26');
      ctx.strokeStyle = '#06080B'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = fg; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx + hr * 0.45, -hr * 0.80);
      ctx.lineTo(fx + fw - hr * 0.45, -hr * 0.80);
      ctx.strokeStyle = 'rgba(236,243,250,.62)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    ferrule(hx0, 0.44 * u);                    // the butt cap the chain enters
    ferrule(hx1 - 0.56 * u, 0.56 * u);         // the top ferrule the blade leaves
    // two small rivets on the ferrule top
    ctx.fillStyle = '#0B0E12';
    for (i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(hx1 - 0.40 * u + i * 0.22 * u, 0, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---- ⛓️ THE CHAIN SCYTHE, OVER THE BODIES -------------------------------
     The hook's blade bites at 13-17 world units — the distance the opponent
     fights at — so the weapon is painted after the bodies (the berserker's
     swinging-greatsword rule). While the grab's chain is OUT (hkPhase 1..3) the
     resting weapon is not drawn at all: the chain on screen is the thrown one.
     ------------------------------------------------------------------------ */
  function drawHookFront() {
    if (!S.st) return;
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!b || !b.ch || b.ch.id !== 'hook' || !(b.hp > 0)) continue;
      var ph = b.hkPhase | 0;
      if (b.ultAct > 0 && ph <= 2) continue;   // ⚓ the anchor-slam raise / descent / aftermath owns it
      paintChainScythe(b, P[side] === MIRROR, b.ultAct > 0);
    }
  }

  /* ---- ⛓️ THE GRAB — the thrown chain, the head, and the wall it brings ----
     Everything below is drawn from the ENGINE's live numbers (hkPhase,
     hkReach, hkAng, hkVic — the page runs the same step() in-process), so the
     chain on screen is the chain the hit test flew: nothing here is a replay
     of an event. The wall it cracks is the event's own point and normal.     */
  function hookChainPath(sx, sy, ex, ey, sag) {
    // a chain between two points: it hangs a little unless it is taut. One
    // link per ~10 design px keeps a cross-floor chain (v2.2: the hook now
    // flies the whole 65x65 floor) the same chunky links as the resting one.
    var dx = ex - sx, dy = ey - sy;
    var d = Math.sqrt(dx * dx + dy * dy) || 1;
    var px = -dy / d, py = dx / d;
    var n = Math.max(3, Math.min(64, Math.round(d / 10)));
    var pts = [], i, f, off;
    for (i = 0; i <= n; i++) {
      f = i / n;
      off = sag * Math.sin(Math.PI * f);
      pts.push([sx + dx * f + px * off, sy + dy * f + py * off]);
    }
    return pts;
  }

  // THE THROWN CHAIN — the same chunky gunmetal rings as the resting weapon
  // (no neon: v2.2's dark-iron look), one ring per step of the sagging path.
  function drawHookChain(sx, sy, ex, ey, sag) {
    var pts = hookChainPath(sx, sy, ex, ey, sag);
    var pal = hookPal(false);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var i = 1; i < pts.length; i++) {
      var a0 = pts[i - 1], a1 = pts[i];
      var mx = (a0[0] + a1[0]) / 2, my = (a0[1] + a1[1]) / 2;
      var ang = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]);
      var ln = Math.max(2.0, Math.hypot(a1[0] - a0[0], a1[1] - a0[1]));
      var lr = Math.max(2.2, ln * 0.44);
      paintHookLink(mx, my, ang, ln, lr, (i % 2) === 1, pal);
    }
    ctx.restore();
  }

  // the hook's head: a small rough-iron sickle head, planted or flying. Its
  // size is the ENGINE's own head radius (hkHeadR 1.5 world units) — the
  // steel that catches a body is the steel the eye sees catch it.
  function paintHookHead(x, y, ang, k, breathe) {
    var u = unitPx * (k || 1);
    var pal = hookPal(false);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // the head: a short curved dark-iron sickle point (+x = the flight line)
    function headPath() {
      ctx.beginPath();
      ctx.moveTo(-0.55 * u, -0.95 * u);
      ctx.quadraticCurveTo(0.95 * u, -1.60 * u, 2.45 * u, -0.10 * u);
      ctx.quadraticCurveTo(1.30 * u, -0.05 * u, 0.78 * u, 0.48 * u);
      ctx.quadraticCurveTo(0.30 * u, 1.05 * u, -0.55 * u, 0.95 * u);
      ctx.closePath();
    }
    var g = ctx.createLinearGradient(-0.55 * u, -1.0 * u, 2.2 * u, 0.4 * u);
    g.addColorStop(0.00, '#4E5867');
    g.addColorStop(0.45, '#333B46');
    g.addColorStop(1.00, '#1D2229');
    headPath();
    ctx.strokeStyle = '#06080B'; ctx.lineWidth = 4.6; ctx.stroke();
    headPath();
    ctx.fillStyle = g; ctx.fill();
    // the bright steel cutting edge along the inner curve (inside the shape)
    ctx.save();
    headPath(); ctx.clip();
    ctx.beginPath();
    ctx.moveTo(2.45 * u, -0.10 * u);
    ctx.quadraticCurveTo(1.30 * u, -0.05 * u, 0.78 * u, 0.48 * u);
    ctx.quadraticCurveTo(0.30 * u, 1.05 * u, -0.55 * u, 0.95 * u);
    ctx.strokeStyle = pal.edgeDim; ctx.lineWidth = Math.max(2.0, 0.34 * u); ctx.stroke();
    ctx.strokeStyle = pal.edge; ctx.lineWidth = Math.max(1.0, 0.14 * u); ctx.stroke();
    ctx.restore();
    // the iron socket at the heel where the chain holds it
    ctx.beginPath(); ctx.ellipse(-0.52 * u, 0, 0.26 * u, 0.92 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#434C5A'; ctx.fill();
    ctx.strokeStyle = '#06080B'; ctx.lineWidth = 2.0; ctx.stroke();
    ctx.restore();
  }

  function drawHookFx() {
    if (!S.st) return;
    // ③ THE SWING'S ARC — the soul the chain scythe cuts through the air. Like
    // the vampire's wash, the arc is taken from the event's own numbers (start,
    // swing direction, arc width, reach and its wind-up clock), so the picture
    // can never claim a sweep the hit test did not make: the band is empty while
    // the chain is cocking back and fills exactly as the steel travels.
    if (S.hookSwings.length) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      ctx.lineCap = 'round';
      for (var hh = 0; hh < S.hookSwings.length; hh++) {
        var hv = S.hookSwings[hh];
        tfxOn(hv.s);
        var hdelta = (hv.dir || 1) * (hv.arc || 2.7);
        var hwnd = hv.wind || 0, hdur = hv.dur || 0.17;
        var hft = hv.t - hwnd;                       // the SWEEP's own clock
        var hp = hwnd > 0 ? Math.max(0, Math.min(1, hft / hdur)) : Math.min(1, hv.t / hdur);
        var hfade = hft < hdur ? 1 : Math.max(0, 1 - (hft - hdur) / Math.max(0.01, hv.life - hdur - hwnd));
        if (hfade <= 0.02 || hp <= 0) continue;
        var hcx = wx(hv.x), hcy = wy(hv.y);
        var hR = hv.r * unitPx;
        // ⛓️ a FULL-LAP swing (v3's 360°) reads as a brighter ring than the
        // old three-quarter arc: the same wash, lifted so the lap is seen
        var lapK = (hv.arc || 2.7) > 5 ? 1.45 : 1;
        var hswept = hdelta * hp;
        var NS = 26, j, uu, aa, rr, t1, t2;
        function hTaper(f) {
          t1 = Math.min(1, f / 0.30); t2 = Math.min(1, (1 - f) / 0.34);
          t1 = t1 * t1 * (3 - 2 * t1); t2 = t2 * t2 * (3 - 2 * t2);
          return t1 * t2;
        }
        // ① the wash — a band at the steel's own end, mint fading to nothing at
        //    both rims and both tips (no drawn outline anywhere)
        var gA = ctx.createRadialGradient(hcx, hcy, hR * 0.46, hcx, hcy, hR * 1.02);
        gA.addColorStop(0.00, 'rgba(11,59,40,0)');
        gA.addColorStop(0.58, 'rgba(28,122,82,' + (0.10 * lapK * hfade).toFixed(3) + ')');
        gA.addColorStop(0.84, 'rgba(47,217,138,' + (0.26 * lapK * hfade).toFixed(3) + ')');
        gA.addColorStop(0.96, 'rgba(124,255,196,' + (0.15 * lapK * hfade).toFixed(3) + ')');
        gA.addColorStop(1.00, 'rgba(124,255,196,0)');
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        for (j = 0; j <= NS; j++) {
          uu = j / NS; aa = hv.a0 + hswept * uu;
          ctx.lineTo(hcx + Math.cos(aa) * hR * 1.00, hcy + Math.sin(aa) * hR * 1.00);
        }
        for (j = NS; j >= 0; j--) {
          uu = j / NS; aa = hv.a0 + hswept * uu;
          rr = hR * (1.00 - 0.36 * hTaper(uu));
          ctx.lineTo(hcx + Math.cos(aa) * rr, hcy + Math.sin(aa) * rr);
        }
        ctx.closePath();
        ctx.fillStyle = gA;
        ctx.fill();
        // v23.1.1 — BLACK ink wash: a thin steel rim on the outer and inner arc
        // of the band so the 360° sweep still reads on the slate floor
        // (SILVER keeps its additive light)
        var hblk = fxIsBlackSide(hv.s);
        if (hblk) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = 'rgba(226,232,240,' + (0.92 * hfade).toFixed(3) + ')';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          for (j = 0; j <= NS; j++) {
            uu = j / NS; aa = hv.a0 + hswept * uu;
            if (j === 0) ctx.moveTo(hcx + Math.cos(aa) * hR * 0.985, hcy + Math.sin(aa) * hR * 0.985);
            else ctx.lineTo(hcx + Math.cos(aa) * hR * 0.985, hcy + Math.sin(aa) * hR * 0.985);
          }
          ctx.stroke();
          ctx.strokeStyle = 'rgba(241,245,249,' + (0.85 * hfade).toFixed(3) + ')';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (j = 0; j <= NS; j++) {
            uu = j / NS; aa = hv.a0 + hswept * uu;
            rr = hR * (1.00 - 0.36 * hTaper(uu));
            if (j === 0) ctx.moveTo(hcx + Math.cos(aa) * rr, hcy + Math.sin(aa) * rr);
            else ctx.lineTo(hcx + Math.cos(aa) * rr, hcy + Math.sin(aa) * rr);
          }
          ctx.stroke();
        }
        // ② the links' own trace — two thin mint threads inside the band, so
        //    the arc reads as a CHAIN being swung and not as a fan of light
        for (var tr = 0; tr < 2; tr++) {
          var rTr = hR * (tr ? 0.86 : 0.70);
          ctx.beginPath();
          for (j = 0; j <= NS; j++) {
            uu = j / NS; aa = hv.a0 + hswept * uu;
            var rv = rTr * (tr ? 1 : 0.985);
            ctx.lineTo(hcx + Math.cos(aa) * rv, hcy + Math.sin(aa) * rv);
          }
          ctx.strokeStyle = hblk
            ? (tr ? ('rgba(203,213,225,' + (0.55 * hfade).toFixed(3) + ')')
                  : ('rgba(226,232,240,' + (0.80 * hfade).toFixed(3) + ')'))
            : hexA(tr ? ultCol('hook', hv.s).a : ultCol('hook', hv.s).b,
                   (tr ? 0.16 : 0.22) * hfade);
          ctx.lineWidth = tr ? 1.2 : 2.0;
          ctx.stroke();
        }
        // ③ the leading edge — the steel's own bite point at the head of the arc
        var htip = hv.a0 + hswept;
        ctx.beginPath();
        ctx.arc(hcx, hcy, hR * 0.93, htip - 0.10 * (hv.dir || 1), htip + 0.02 * (hv.dir || 1),
                (hv.dir || 1) < 0);
        ctx.strokeStyle = hblk ? ('rgba(241,245,249,' + (0.96 * hfade).toFixed(3) + ')')
                               : hexA(ultCol('hook', hv.s).hot, 0.62 * hfade);
        ctx.lineWidth = hblk ? 3.0 : 2.6;
        ctx.stroke();
      }
      ctx.restore();
    }
    tfxOff();
    // ① the chain that is OUT right now (live off the engine's own books)
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!b || !b.ch || b.ch.id !== 'hook' || !(b.hp > 0)) continue;
      // ⛓️ v3 — THE REEL'S AFTERIMAGE: a row of ghost bodies down the line the
      // caster is flying (drawn whatever the phase is, so the last frames of
      // the flight still read as speed)
      var tr = S.hookTrail[side];
      if (tr) {
        var tf = Math.min(1, tr.t / tr.life);
        var fade = 1 - tf;
        ctx.save();
        fxGCO(side);       // v23.1.1 — BLACK: ink afterimage (source-over) / SILVER: lighter
        ctx.lineCap = 'round';
        for (var gI = 1; gI <= 5; gI++) {
          var gf = gI / 6;
          var gx = tr.x0 + (b.x - tr.x0) * gf, gy = tr.y0 + (b.y - tr.y0) * gf;
          ctx.beginPath();
          ctx.arc(wx(gx), wy(gy), b.r * unitPx * (0.42 + 0.22 * gf), 0, Math.PI * 2);
          ctx.strokeStyle = hexA(ultCol('hook', side).a, (0.30 * fade * (1 - gf * 0.7)).toFixed(3));
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        // and three speed streaks down the same line
        for (var sI = -1; sI <= 1; sI++) {
          ctx.beginPath();
          var nx = -Math.sin(tr.a) * sI * b.r * unitPx * 0.62;
          var ny = Math.cos(tr.a) * sI * b.r * unitPx * 0.62;
          var tailX = wx(tr.x0) + nx, tailY = wy(tr.y0) + ny;
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(wx(b.x) + nx, wy(b.y) + ny);
          ctx.strokeStyle = hexA(ultCol('hook', side).hot, (0.30 * fade).toFixed(3));
          ctx.lineWidth = sI === 0 ? 4.4 : 2.4;
          ctx.stroke();
        }
        // …and the chain being reeled in: a taut mint line over the dark links
        ctx.beginPath();
        ctx.moveTo(wx(tr.x0), wy(tr.y0));
        ctx.lineTo(wx(b.x), wy(b.y));
        ctx.strokeStyle = hexA(ultCol('hook', side).a, (0.22 * fade).toFixed(3));
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.restore();
      }
      // (⚓ ANCHOR SLAM sample v5: the planted chain + scythe is drawn AFTER the
      // dust, at the end of this function, so the 후딜 pose stays crisp)
    }
    // ①b THE CLOSING CUT — one wide scythe arc thrown through the body. The
    // crescent is drawn from the CASTER's centre (the engine hands its own
    // position and the line it cut along) at the victim's own distance, so the
    // steel that the numbers were paid for is exactly the steel on screen: a
    // swept crescent that opens to just over a quarter turn, a white-hot
    // leading edge and the mint wake behind it.
    for (var hsI = 0; hsI < S.hookSlashes.length; hsI++) {
      var sl = S.hookSlashes[hsI];
      tfxOn(sl.s);
      var sp = Math.min(1, sl.t / sl.life);
      var sa = Math.pow(1 - sp, 0.75);
      if (sa <= 0.02) continue;
      var scx = wx(sl.x), scy = wy(sl.y), sR = sl.r * unitPx;
      var half = 0.85;                              // half the cut's span (~97°)
      var grow = Math.min(1, sp / 0.20);
      grow = grow * grow * (3 - 2 * grow);
      var a0 = sl.a - half, a1 = sl.a + half;
      var aNow = a0 + (a1 - a0) * grow;
      var rin = sR * 0.52;                          // a WIDE fan (the user's 넓은
                                                    // 슬래시 아크): it covers the body
                                                    // and the floor behind it
      var NS2 = 22, j2, uu2, aa2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // ① the body of the cut: a fat crescent between the near and far radii
      ctx.beginPath();
      for (j2 = 0; j2 <= NS2; j2++) {
        uu2 = j2 / NS2; aa2 = a0 + (aNow - a0) * uu2;
        ctx.lineTo(scx + Math.cos(aa2) * sR, scy + Math.sin(aa2) * sR);
      }
      for (j2 = NS2; j2 >= 0; j2--) {
        uu2 = j2 / NS2; aa2 = a0 + (aNow - a0) * uu2;
        var tp2 = Math.min(1, uu2 / 0.16) * Math.min(1, (1 - uu2) / 0.20);
        ctx.lineTo(scx + Math.cos(aa2) * (sR - (sR - rin) * (0.55 + 0.45 * tp2)),
                   scy + Math.sin(aa2) * (sR - (sR - rin) * (0.55 + 0.45 * tp2)));
      }
      ctx.closePath();
      var gSl = ctx.createRadialGradient(scx, scy, rin * 0.9, scx, scy, sR * 1.02);
      gSl.addColorStop(0.00, 'rgba(11,59,40,0)');
      gSl.addColorStop(0.55, 'rgba(47,217,138,' + (0.62 * sa).toFixed(3) + ')');
      gSl.addColorStop(0.90, 'rgba(124,255,196,' + (0.95 * sa).toFixed(3) + ')');
      gSl.addColorStop(1.00, 'rgba(234,255,246,0)');
      ctx.fillStyle = gSl;
      ctx.fill();
      // ② the leading edge — the steel's own bite, white-hot, at the head of
      // the sweep (and a second, thinner line just behind it)
      ctx.lineCap = 'round';
      var sblk = fxIsBlackSide(sl.s);   // v23.1.1 — BLACK closing cut: steel leading edge
      ctx.beginPath();
      ctx.arc(scx, scy, sR * 0.96, Math.max(a0, aNow - 0.30), aNow);
      ctx.strokeStyle = sblk ? ('rgba(241,245,249,' + (0.95 * sa).toFixed(3) + ')')
                             : hexA(ultCol('hook', sl.s).hot, (0.85 * sa).toFixed(3));
      ctx.lineWidth = Math.max(2.6, 5.2 * unitPx * 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(scx, scy, sR * 0.80, a0, aNow);
      ctx.strokeStyle = sblk ? ('rgba(203,213,225,' + (0.80 * sa).toFixed(3) + ')')
                             : hexA(ultCol('hook', sl.s).a, (0.30 * sa).toFixed(3));
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    }
    tfxOff();
    // ② the wall the slam left: a black crack with the soul still in it
    for (var i = S.hookCracks.length - 1; i >= 0; i--) {
      var c = S.hookCracks[i];
      c.t += DT * 0;                      // (advanced in update)
      var life = 1.55;
      var f = c.t / life;
      if (f >= 1) { S.hookCracks.splice(i, 1); continue; }
      var a = (1 - f) * (1 - f);
      ctx.save();
      ctx.translate(wx(c.x), wy(c.y));
      ctx.rotate(Math.atan2(c.ny, c.nx));
      ctx.lineCap = 'round';
      // the dent: a scorched patch the body's own width, under the seams
      ctx.beginPath();
      ctx.ellipse(1.6 * unitPx, 0, 4.6 * unitPx, 3.2 * unitPx, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(6,10,14,' + (0.62 * a).toFixed(3) + ')';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(1.6 * unitPx, 0, 4.6 * unitPx, 3.2 * unitPx, 0, 0, Math.PI * 2);
      ctx.strokeStyle = fxIsBlackSide(c.s || 0) ? ('rgba(203,213,225,' + (0.80 * a).toFixed(3) + ')')
                                                 : hexA(ultCol('hook', c.s || 0).b, (0.30 * a).toFixed(3));
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // the seams: five short cracks running IN from the wall, each with one
      // kink — two or three long straight rays would read as a starburst, and
      // five short kinked ones read as stone that broke
      for (var k = 0; k < 5; k++) {
        var j1 = ((k * 37) % 11) / 11 - 0.5;
        var j2 = ((k * 53) % 13) / 13 - 0.5;
        var len = (2.9 + 3.3 * Math.abs(j1) + 1.7 * Math.abs(j2)) * unitPx;
        var kx = (0.35 + 0.25 * Math.abs(j2)) * len;
        var ky = j1 * len * 0.55;
        ctx.beginPath();
        ctx.moveTo(0.6 * unitPx, j2 * 2.2 * unitPx);
        ctx.lineTo(kx, ky);
        ctx.lineTo(len, ky + j2 * len * 0.42);
        ctx.strokeStyle = 'rgba(2,5,8,' + (0.94 * a).toFixed(3) + ')';
        ctx.lineWidth = 6.4;
        ctx.lineJoin = 'miter';
        ctx.stroke();
        // v23.1.1 — BLACK wall cracks: the seam runs steel on ink (no white)
        var cblkW = fxIsBlackSide(c.s || 0);
        ctx.strokeStyle = cblkW ? ('rgba(241,245,249,' + (0.95 * a).toFixed(3) + ')')
                                : hexA(ultCol('hook', c.s || 0).a, (0.95 * a).toFixed(3));
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.strokeStyle = cblkW ? ('rgba(203,213,225,' + (0.85 * a).toFixed(3) + ')')
                                : 'rgba(246,255,252,' + (0.80 * a).toFixed(3) + ')';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
      ctx.restore();
    }
    // ⚓ ANCHOR SLAM (sample) — the line's crack/flash, then the dust and chips
    drawHookAnchors();
    drawHookDust();
    drawHookDebris();
    // …and ON TOP of the cloud the planted chain + anchor-scythe (v5): the
    // whole length sits on the floor from the hit frame and stays readable
    // through the 후딜 while the dust is still thick
    for (var hs = 0; hs < nSide(); hs++) {
      var hb = S.st.b[hs];
      if (!hb || !hb.ch || hb.ch.id !== 'hook' || !(hb.hp > 0)) continue;
      if (!(hb.ultAct > 0)) continue;
      var hph = hb.hkPhase | 0;
      if (hph <= 2) drawHookAnchorLive(hb, hph);
    }
  }

  /* ---- ⚓ ANCHOR SLAM (sample build, 2026-12-18) — the cast and its landing ---
     Read live off the engine's own books: hkAng / hkRaise / hkReach /
     hkSlamLenL / hkSlamT / ultT / ultWind on the caster, and the `hookanchor`
     event (origin, end, angle, half width) for the crack, flash, dust and
     debris along the whole line. Render-only. */

  // ⚓ THE PLANTED WEAPON — THE HOOK'S OWN CHAIN SCYTHE (2026-12-18, the user:
  // 「필살기 쓸때 낫이 전갈꼬리처럼 생겼는데 원래 무기 이미지로 해줘」). The slam
  // used to drive a special giant hook-head into the floor, and on screen it read
  // as a scorpion's tail rather than as the weapon. The cast now draws NO shape
  // of its own: the resting weapon's own routine paints it (paintChainScythe,
  // gripOnly — the same dark-iron ring chain, the same brown wooden grip with
  // its two iron ferrules, the same crude dark-iron sickle), under a canvas
  // transform that carries the weapon's OWN joint to the anchor and turns its
  // OWN axis onto the slam line. Silhouette, colours, grip and blade are the
  // weapon's image exactly — only its SIZE is raised (k) and a mint soul-glow
  // burns behind the steel on the impact frames.

  // the weapon's own geometry, read off the engine's resting weapon (E.wepParts):
  // the joint the chain ends on (the grip's origin), its axis, and how far the
  // blade's own tip reaches past that joint
  function anchorWeaponGeom(b) {
    var parts = E.wepParts(b, b.wep.ang);
    var lastL = null, segs = [], i, p;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      if (p.t === 'link') lastL = p;
      else if (p.t === 'poly') segs.push(p);
    }
    var g = { ok: false, jx: 0, jy: 0, ax: 1, ay: 0, tipD: 4.2 * unitPx };
    if (!lastL || !segs.length) return g;
    g.ok = true;
    g.jx = wx(lastL.x2); g.jy = wy(lastL.y2);
    g.ax = Math.cos(b.wep.ang); g.ay = Math.sin(b.wep.ang);
    var tipD = 0;
    for (i = 0; i < segs.length; i++) {
      var q = segs[i].p;
      for (var c = 0; c < 4; c++) {
        var pr = (wx(q[c * 2]) - g.jx) * g.ax + (wy(q[c * 2 + 1]) - g.jy) * g.ay;
        if (pr > tipD) tipD = pr;
      }
    }
    if (tipD > 0) g.tipD = tipD;
    return g;
  }

  // the weapon itself, planted: its joint at (jx, jy), its own axis turned onto
  // `ang`, scaled by k — the resting weapon's own drawing, nothing else
  function paintAnchorWeapon(b, mir, jx, jy, ang, k, tipD, glow) {
    var g = anchorWeaponGeom(b);
    if (!g.ok) return;
    if (glow > 0.01) {
      ctx.save();
      fxGCO(b.side);       // v23.1.1 — BLACK: source-over / SILVER: lighter
      var gx = jx + Math.cos(ang) * k * tipD * 0.58;
      var gy = jy + Math.sin(ang) * k * tipD * 0.58;
      var gr = 2.6 * unitPx * k;
      var grd = ctx.createRadialGradient(gx, gy, gr * 0.06, gx, gy, gr);
      grd.addColorStop(0.00, hexA(ultCol('hook', b.side).hot, (0.30 * glow).toFixed(3)));
      grd.addColorStop(0.45, hexA(ultCol('hook', b.side).a, (0.17 * glow).toFixed(3)));
      grd.addColorStop(1.00, hexA(ultCol('hook', b.side).a, '0'));
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(ang - b.wep.ang);
    ctx.scale(k, k);
    ctx.translate(-g.jx, -g.jy);
    paintChainScythe(b, mir, true, true);
    ctx.restore();
  }

  // the live cast — ⚓ ANCHOR SLAM (2026-12-18 v5 + the weapon fix).
  //   v5 (「바닥에 사슬들이 한번에 나타나야 할 것 같아」 + 「후딜을 좀 넣어줘」) —
  //   the 0→L DRIVE is GONE. The slam lands on the cast frame itself (engine
  //   ultBegin -> hookCutLine -> hookSlamHit), so the very first frame already
  //   shows the WHOLE chain (fist → grip → blade at the line's end) and the
  //   weapon planted at the end IN FULL LENGTH — stamped onto the floor from a
  //   hair above over 2 frames (the line NEVER grows from 0 to L), while the
  //   line's crack, the white-hot flash, the shockwave rings, the dust and the
  //   chips burst along its whole length at once (hookAnchorFx, same frame).
  //   The planted pose then holds through the 후딜 (hkAfter 0.32 s) and fades
  //   on its last ~0.12 s.
  function drawHookAnchorLive(b, ph) {
    var ang = b.hkAng || 0;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var u = unitPx;
    var pal = ultCol('hook', b.side);
    var cx = wx(b.x), cy = wy(b.y);
    var hfx = cx + ux * b.r * 0.85 * u, hfy = cy + uy * b.r * 0.85 * u;   // the fist
    var KB = 1.45;                 // the planted weapon's scale (the stamp's size)
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();

    // the line's end is the engine's own hkEx/hkEy — the weapon's own tip lands
    // exactly on it
    var ex2 = b.hkEx === undefined ? b.x + ux * (b.hkSlamLenL || 0) : b.hkEx;
    var ey2 = b.hkEy === undefined ? b.y + uy * (b.hkSlamLenL || 0) : b.hkEy;
    var tx2 = wx(ex2), ty2 = wy(ey2);

    // ⏱ THE STAMP CLOCK — the age of this side's newest anchor. (The anchor's
    // clock already took one tick in the update that spawned it, so sa = 0 is
    // the hit frame itself.) The steel and the chain are already at their full
    // length on the line; the clock only drives a last 1.1u DROP onto the
    // floor (2 frames) and the squash of the landing — never a horizontal run.
    var age = 9;
    for (var aI = S.hookAnchors.length - 1; aI >= 0; aI--) {
      if (S.hookAnchors[aI].s === b.side) { age = S.hookAnchors[aI].t; break; }
    }
    var sa = Math.max(0, age - 1 / 60);
    var stf = Math.min(1, sa / (2 / 60));                 // 0 → 1 over 2 frames
    var lift = (1 - stf) * (1 - stf) * 1.1 * u;           // 1.1u → 0 above the floor
    var press = sa >= 2 / 60 ? Math.max(0, 1 - (sa - 2 / 60) / (2 / 60)) : 0;

    // 🥌 후딜 — the planted weapon + chain stay SOLID through the recovery and
    // only fade on its last 0.12 s
    var fade2 = Math.max(0, Math.min(1, (b.ultAct || 0) / 0.12));
    if (fade2 <= 0.01) { ctx.restore(); return; }
    ctx.save();
    ctx.globalAlpha = fade2;

    // where the weapon's own joint sits: its tip on the line's end, lifted a
    // hair on the hit frame
    var wg = anchorWeaponGeom(b);
    var tipPx = wg.tipD * KB;
    var jx2 = tx2 - ux * tipPx;
    var jy2 = ty2 - uy * tipPx - lift;
    // the grip's butt cap (the wooden end the chain enters) — the chain stops there
    var buttX = jx2 - ux * 3.40 * u * KB;
    var buttY = jy2 - uy * 3.40 * u * KB;

    // ① THE WHOLE CHAIN, all at once — fist → the grip's butt, taut along the line
    drawHookChain(hfx, hfy, buttX, buttY, 0);

    // ② THE WEAPON ITSELF, planted at the line's end — the hook's own chain
    //    scythe, stamped down: lifted a hair on the hit frame, squashed flat
    //    into the floor as it lands
    var bkx = jx2 + ux * tipPx * 0.45, bky = jy2 + uy * tipPx * 0.45;
    if (press > 0.01) {
      ctx.save();
      ctx.translate(bkx, bky);
      ctx.scale(1 + 0.05 * press, 1 - 0.09 * press);
      ctx.translate(-bkx, -bky);
    }
    paintAnchorWeapon(b, P[b.side] === MIRROR, jx2, jy2, ang, KB, tipPx,
                      0.75 * fade2 + 0.25 * (1 - stf));
    if (press > 0.01) ctx.restore();

    // ③ THE STAMP'S OWN HOT KNOT — a short flare where the blade's tip bites the
    //    floor, gone in the first two frames (the line's flash belongs to
    //    drawHookAnchors)
    if (sa < 2 / 60) {
      ctx.save();
      fxGCO(b.side);       // v23.1.1 — BLACK: source-over / SILVER: lighter
      var hgr = (2.4 + 2.0 * (1 - stf)) * u;
      var hkY = ty2 - lift;
      var hg2 = ctx.createRadialGradient(tx2, hkY, hgr * 0.05, tx2, hkY, hgr);
      hg2.addColorStop(0.00, hexA(pal.hot, (0.55 * (1 - stf * 0.5)).toFixed(3)));
      hg2.addColorStop(0.45, hexA(pal.a, (0.30 * (1 - stf * 0.5)).toFixed(3)));
      hg2.addColorStop(1.00, hexA(pal.a, '0'));
      ctx.fillStyle = hg2;
      ctx.beginPath(); ctx.arc(tx2, hkY, hgr, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    ctx.restore();
  }

  // ⚓ ANCHOR SLAM's landing — the floor split along the WHOLE line: a jagged
  // black trench with a mint seam still burning inside it, branch cracks off
  // both flanks, and one white-hot flash over the whole cut (~0.17 s) — the
  // shockwave the line carries.
  function drawHookAnchors() {
    if (!S.hookAnchors.length) return;
    var pal;   // v23.1.0 — per-anchor team light (set in the loop)
    var sc = unitPx / 9.54;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var i = 0; i < S.hookAnchors.length; i++) {
      var A2 = S.hookAnchors[i];
      pal = ultCol('hook', A2.s);
      var p = A2.t / A2.life;
      if (p >= 1) continue;
      var x1 = wx(A2.x), y1 = wy(A2.y);
      var x2 = wx(A2.x2), y2 = wy(A2.y2);
      var dx = x2 - x1, dy = y2 - y1;
      var L = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / L, uy = dy / L, px = -uy, py = ux;
      var ca = Math.pow(1 - p, 1.3);

      // ① the shockwave flash — white-hot on the cut frame, gone in ~0.17 s
      var fl = Math.max(0, 1 - A2.t / 0.17);
      if (fl > 0.01) {
        ctx.save();
        fxGCO(A2.s);       // v23.1.1 — BLACK: source-over / SILVER: lighter
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.strokeStyle = hexA(pal.a, (0.42 * fl).toFixed(3));
        ctx.lineWidth = (10 + 34 * fl) * sc;
        ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.strokeStyle = hexA(pal.hot, (0.85 * fl).toFixed(3));
        ctx.lineWidth = (2 + 12 * fl) * sc;
        ctx.stroke();
        ctx.restore();
      }

      // ①b the shockwave: a row of rings bursting out along the whole line
      var wv = Math.max(0, 1 - A2.t / 0.36);
      if (wv > 0.01) {
        ctx.save();
        fxGCO(A2.s);       // v23.1.1 — BLACK: source-over / SILVER: lighter
        var e2 = 1 - Math.pow(1 - Math.min(1, A2.t / 0.36), 2.2);
        var nR = Math.max(3, Math.round(L / (unitPx * 4.2)));
        for (var rI = 0; rI <= nR; rI++) {
          var rf = rI / nR;
          var rcx = x1 + dx * rf, rcy = y1 + dy * rf;
          var rr0 = (rI === nR ? 14 : 8) * sc + e2 * (rI === nR ? 72 : 36) * sc;
          ctx.beginPath();
          ctx.arc(rcx, rcy, rr0, 0, Math.PI * 2);
          ctx.strokeStyle = hexA(pal.a, (0.52 * wv * wv).toFixed(3));
          ctx.lineWidth = (rI === nR ? 3.4 : 2.0) * sc;
          ctx.stroke();
        }
        ctx.restore();
      }

      // ② the trench: a jagged floor split over the whole line (stable kinks)
      var n = Math.max(6, Math.round(L / (unitPx * 1.35)));
      var jit = [], j;
      for (j = 0; j <= n; j++) jit.push((awHash(i * 31 + j * 7 + 3) - 0.5) * 2);
      var off2 = 4.5 * sc;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (j = 0; j <= n; j++) {
        var f = j / n, wob = jit[j] * unitPx * 0.42;
        if (j === 0) ctx.moveTo(x1 + dx * f + px * wob, y1 + dy * f + py * wob);
        else ctx.lineTo(x1 + dx * f + px * wob, y1 + dy * f + py * wob);
      }
      ctx.strokeStyle = 'rgba(3,6,10,' + (0.74 * ca).toFixed(3) + ')';
      ctx.lineWidth = 13 * sc; ctx.stroke();
      // a second split edge a little off the centre — the stone broke in two
      ctx.beginPath();
      for (j = 0; j <= n; j++) {
        var f3 = j / n, wob3 = jit[j] * unitPx * 0.34 + off2;
        if (j === 0) ctx.moveTo(x1 + dx * f3 + px * wob3, y1 + dy * f3 + py * wob3);
        else ctx.lineTo(x1 + dx * f3 + px * wob3, y1 + dy * f3 + py * wob3);
      }
      ctx.strokeStyle = 'rgba(3,6,10,' + (0.55 * ca).toFixed(3) + ')';
      ctx.lineWidth = 7 * sc; ctx.stroke();
      // the soul seam inside the crack: mint, white-hot on the early frames
      ctx.beginPath();
      for (j = 0; j <= n; j++) {
        var f4 = j / n, wob4 = jit[j] * unitPx * 0.42;
        if (j === 0) ctx.moveTo(x1 + dx * f4 + px * wob4, y1 + dy * f4 + py * wob4);
        else ctx.lineTo(x1 + dx * f4 + px * wob4, y1 + dy * f4 + py * wob4);
      }
      ctx.strokeStyle = hexA(pal.a, (0.88 * ca).toFixed(3));
      ctx.lineWidth = (2.6 + 0.9 * fl) * sc; ctx.stroke();
      ctx.strokeStyle = hexA(pal.hot, (0.80 * ca * (0.45 + 0.55 * fl)).toFixed(3));
      ctx.lineWidth = 1.1 * sc; ctx.stroke();
      ctx.restore();

      // ③ the branch cracks — short kinked splits running off both flanks of
      // the line, every ~3.2 u, alternating sides
      var nb = Math.max(3, Math.round(L / (unitPx * 3.2)));
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'miter';
      for (var bI = 0; bI < nb; bI++) {
        var bf = (bI + 0.5) / nb;
        var bx0 = x1 + dx * bf, by0 = y1 + dy * bf;
        var side = ((bI + i) & 1) ? 1 : -1;
        var hsh = awHash(i * 17 + bI * 5 + 1);
        var hsh2 = awHash(i * 23 + bI * 9 + 2);
        var blen = (13 + hsh * 24) * sc;
        var kx = bx0 + px * side * blen * 0.55 + ux * (hsh2 - 0.5) * 12;
        var ky = by0 + py * side * blen * 0.55 + uy * (hsh2 - 0.5) * 12;
        var exb = bx0 + px * side * blen + ux * (hsh - 0.5) * 22;
        var eyb = by0 + py * side * blen + uy * (hsh - 0.5) * 22;
        ctx.beginPath();
        ctx.moveTo(bx0, by0); ctx.lineTo(kx, ky); ctx.lineTo(exb, eyb);
        ctx.strokeStyle = 'rgba(2,5,8,' + (0.85 * ca).toFixed(3) + ')';
        ctx.lineWidth = 4.6 * sc; ctx.stroke();
        ctx.strokeStyle = hexA(pal.a, (0.72 * ca).toFixed(3));
        ctx.lineWidth = 1.5 * sc; ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // ⚓ the dust clouds: thick soft puffs rising along the whole line, spreading
  // out to both flanks, swelling and fading
  function drawHookDust() {
    if (!S.hookDust.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var i = 0; i < S.hookDust.length; i++) {
      var d = S.hookDust[i];
      var k = d.t / d.life;
      if (k >= 1) continue;
      var fade = k < 0.10 ? (k / 0.10) : Math.pow(1 - (k - 0.10) / 0.90, 1.5);
      var rr = d.r * (0.55 + (d.grow - 0.55) * (1 - Math.pow(1 - k, 2.2)));
      var al = d.a0 * fade;
      if (al <= 0.012) continue;
      var col = d.tone === 0 ? '216,207,190' : (d.tone === 1 ? '172,162,145' : '126,117,105');
      var g = ctx.createRadialGradient(d.x - rr * 0.22, d.y - rr * 0.30, rr * 0.05,
                                       d.x, d.y, rr);
      g.addColorStop(0.00, 'rgba(' + col + ',' + al.toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(' + col + ',' + (al * 0.66).toFixed(3) + ')');
      g.addColorStop(1.00, 'rgba(' + col + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(d.x, d.y, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ⚓ the rock chips the slam throws up: small jagged stone shards that fly
  // out and up, spin, fall under their own gravity and fade
  function drawHookDebris() {
    if (!S.hookDebris.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var i = 0; i < S.hookDebris.length; i++) {
      var d = S.hookDebris[i];
      var k = d.t / d.life;
      if (k >= 1) continue;
      var al = k < 0.62 ? 1 : (1 - (k - 0.62) / 0.38);
      if (al <= 0.01) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalAlpha = Math.min(1, al);
      var r = d.r;
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.55);
      ctx.lineTo(r * 0.15, -r);
      ctx.lineTo(r, -r * 0.15);
      ctx.lineTo(r * 0.55, r * 0.85);
      ctx.lineTo(-r * 0.75, r * 0.6);
      ctx.closePath();
      ctx.fillStyle = d.tone ? '#8C8579' : '#5F5A52';
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = 'rgba(12,14,18,.85)';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 0.38);
      ctx.lineTo(r * 0.1, -r * 0.70);
      ctx.lineTo(r * 0.52, -r * 0.24);
      ctx.strokeStyle = 'rgba(228,221,206,.55)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // ⚓ ANCHOR SLAM (sample build) — the landing. The engine has already paid
  // every body on the line (its `ult` blow event runs hitFeel + ultHitBurst on
  // its own frame). This is the line itself: one white-hot flash over the whole
  // cut, the floor crack, the shockwave rings, and the dust + rock chips rising
  // ALONG THE ENTIRE LINE (from HOOK's feet out to the chain's end).
  function hookAnchorFx(e) {
    var ang = e.a || 0, ux = Math.cos(ang), uy = Math.sin(ang);
    var L = e.d || 0;
    var x2 = e.x2 === undefined ? e.x + ux * L : e.x2;
    var y2 = e.y2 === undefined ? e.y + uy * L : e.y2;
    playSfx('ult_hook_chain', { x: e.x + ux * L * 0.5, y: e.y + uy * L * 0.5 });
    S.hookAnchors.push({ x: e.x, y: e.y, x2: x2, y2: y2, a: ang, d: L, s: e.s,
                         w: e.w || 3.4, t: 0, life: 0.95, hits: e.hits || 0 });
    if (S.hookAnchors.length > 4) S.hookAnchors.shift();
    // the slam's own weight: the heaviest hit-stop the hook owns
    if (S.freeze < 0.135) S.freeze = 0.135;
    zoomPunch(wx(e.x + ux * L * 0.55), wy(e.y + uy * L * 0.55), ZP_HEAVY);
    punch(ux, uy, 26);
    fineShake(3.2);
    S.hitFlash = 1;
    S.flash = Math.min(0.8, S.flash + 0.26);
    anchorDust(e, x2, y2);
  }

  // the dust cloud + rock chips of the line slam: spawned at stations down the
  // WHOLE line (not just the end) — every station throws 2-3 puffs to both
  // flanks and upward, and every other one a chip of broken floor.
  function anchorDust(e, x2, y2) {
    var ang = e.a || 0;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var px = -uy, py = ux;
    var L = e.d || 0;
    var sc = unitPx / 9.54;
    var n = Math.max(5, Math.round(L / 1.30));      // a station every ~1.3 u
    for (var i = 0; i <= n; i++) {
      var f = i / n;
      var cx = wx(e.x + ux * L * f), cy = wy(e.y + uy * L * f);
      var endK = f > 0.86 ? 1.4 : 1.0;
      var np = (i % 2 === 0) ? 4 : 3;
      for (var k = 0; k < np; k++) {
        var side = (k === 0) ? 1 : (k === 1 ? -1 : (Math.random() < 0.5 ? 1 : -1));
        var spd = (46 + Math.random() * 110) * endK;
        var up = (60 + Math.random() * 140) * endK;
        var along = (Math.random() - 0.35) * 80;
        S.hookDust.push({
          x: cx + px * side * (1.5 + Math.random() * 4) * unitPx + (Math.random() - 0.5) * 14 * sc,
          y: cy + py * side * (1.5 + Math.random() * 4) * unitPx + (Math.random() - 0.5) * 14 * sc - 5 * sc,
          vx: px * side * spd + ux * along,
          vy: py * side * spd + uy * along - up,
          r: (11 + Math.random() * 12) * sc * endK,
          grow: 2.3 + Math.random() * 0.9,
          life: 0.66 + Math.random() * 0.46,
          t: 0, a0: 0.50 + Math.random() * 0.22,
          tone: Math.floor(Math.random() * 3)
        });
      }
      if (i % 2 === 0 || f > 0.9) {
        var nd = (f > 0.9) ? 2 : 1;
        for (var d2 = 0; d2 < nd; d2++) {
          var sd = (Math.random() < 0.5) ? 1 : -1;
          var vs = 80 + Math.random() * 180;
          S.hookDebris.push({
            x: cx + (Math.random() - 0.5) * 8 * sc,
            y: cy + (Math.random() - 0.5) * 8 * sc,
            vx: px * sd * vs * (0.45 + Math.random() * 0.7) + ux * (Math.random() - 0.3) * 100,
            vy: -130 - Math.random() * 250 + py * sd * vs * 0.35,
            g: 600 + Math.random() * 180,
            r: (3.4 + Math.random() * 4.0) * sc,
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 22,
            life: 0.62 + Math.random() * 0.42,
            t: 0, tone: Math.floor(Math.random() * 2)
          });
        }
      }
    }
    // the end crash is the biggest burst: a few fat puffs right on the tip
    for (var q = 0; q < 10; q++) {
      var qa = Math.random() * Math.PI * 2;
      var qs = 40 + Math.random() * 100;
      S.hookDust.push({
        x: wx(x2) + (Math.random() - 0.5) * 8 * sc,
        y: wy(y2) + (Math.random() - 0.5) * 8 * sc,
        vx: Math.cos(qa) * qs, vy: Math.sin(qa) * qs * 0.6 - 70 - Math.random() * 80,
        r: (16 + Math.random() * 12) * sc, grow: 2.4 + Math.random() * 0.8,
        life: 0.72 + Math.random() * 0.42, t: 0, a0: 0.52 + Math.random() * 0.2,
        tone: Math.floor(Math.random() * 3)
      });
    }
    if (S.hookDust.length > 460) S.hookDust.splice(0, S.hookDust.length - 460);
    if (S.hookDebris.length > 140) S.hookDebris.splice(0, S.hookDebris.length - 140);
  }

  function hookSwingFx(e) {
    // ⛓️ ONE SWING — the engine threw the chain's ordinary arc: where it starts,
    // where it ends, how wide it is, how far the steel reaches and how long it
    // takes. The page keeps exactly those numbers for the wash (drawHookFx), so
    // the arc on screen is the arc the hit test swept.
    S.hookSwings.push({ x: e.x, y: e.y, s: e.s, a0: e.a0, a1: e.a1, dir: e.dir || 1,
                        aim: e.a, r: e.r || 19.2, t: 0, life: 0.55,
                        dur: e.dur || 0.17, wind: e.wind || 0.11, arc: e.arc || 2.7 });
    if (S.hookSwings.length > 5) S.hookSwings.shift();
    punch(Math.cos(e.a), Math.sin(e.a), 6.5);
  }

  function hookFireFx(e) {
    // the chain leaves the hand: a muzzle of soul light down its own line
    var b = S.st.b[e.s];
    if (!b) return;
    var hx = wx(b.x), hy = wy(b.y);
    if (e.slam) {
      // ⚓ ANCHOR SLAM — the chain is NOT fired down the line: the steel is
      // driven FLAT along the floor from the fist (see drawHookAnchorLive),
      // so the hand only gets a small snap of light, never a forward cone.
      ring(b.x, b.y, ultCol('hook', e.s).a, 3.0);
      spark(hx, hy, 8, ultCol('hook', e.s).a, 120);
      punch(Math.cos(e.a), Math.sin(e.a), 5);
    } else {
      sparkCone(hx, hy, Math.cos(e.a), Math.sin(e.a), 12, ultCol('hook', e.s).a, 240, 0.7);
      sparkCone(hx, hy, Math.cos(e.a), Math.sin(e.a), 6, ultCol('hook', e.s).hot, 170, 1.1);
      ring(b.x, b.y, ultCol('hook', e.s).a, 3.4);
      punch(Math.cos(e.a), Math.sin(e.a), 15);
    }
    var q = S.ultSfx[e.s];
    if (q && q.id === e.c) q.fired = true;      // this clip IS the strike
    // ⚓ v4 — the slam's voice is the CHAIN TAKE, and it rings on the IMPACT
    // frame (hookAnchorFx), not here: the cast is instant, so a clip on this
    // frame would sit 0.14 s ahead of the crash it belongs to. This frame only
    // keeps the armed charge closed.
    if (!e.slam) playSfx('ult_hook_throw', { x: b.x, y: b.y });
  }

  function hookCatchFx(e) {
    // ⛓️ THE PLANT — v3's second beat: the steel goes into the body and the
    // chain snaps taut. A planted CELL stops the cast right there (e.cell 1),
    // so it gets the same bite and nothing else.
    var v = S.st.b[e.v];
    if (!v) return;
    ring(v.x, v.y, ultCol('hook', e.s).a, 2.6);
    ring(v.x, v.y, ultCol('hook', e.s).hot, 1.2);
    spark(wx(v.x), wy(v.y), 12, ultCol('hook', e.s).a, 170);
    zoomPunch(wx(v.x), wy(v.y), ZP_LIGHT);
    if (S.freeze < 0.045) S.freeze = 0.045;
    playSfx('hit_hook', { x: v.x, y: v.y });   // the steel biting in
  }

  function hookDashFx(e) {
    // ⛓️ THE REEL — the caster is pulled down the taut chain: the line's own
    // start and angle are kept so drawHookFx can paint the afterimage of the
    // flight (a row of ghost bodies from the cast's feet to where it is now)
    var b = S.st.b[e.s];
    if (!b) return;
    S.hookTrail[e.s] = { t: 0, life: 0.30, x0: b.x, y0: b.y,
                         a: e.a || 0, d: e.d || 0 };
    playSfx('ult_hook_throw', { x: b.x, y: b.y });
    if (S.freeze < 0.030) S.freeze = 0.030;       // the yank's own beat
    punch(Math.cos(e.a || 0), Math.sin(e.a || 0), 14);
  }

  function hookSlashFx(e) {
    // THE CLOSING CUT — the loudest thing the hook owns. The body has already
    // taken its blow and its launch (the engine's `ult` event on this frame);
    // this is the STEEL's answer: one wide scythe arc, its own voice, the
    // shockwave, the sparks and a hard hit-stop (the user: 「경직도 빡세게」).
    playSfx('ult_hook_slam', { x: e.x, y: e.y });
    S.hookSlashes.push({ x: e.x, y: e.y, a: e.a || 0, r: e.r || 18, t: 0, life: 0.40, s: e.s });
    if (S.hookSlashes.length > 4) S.hookSlashes.shift();
    ring(e.x, e.y, ultCol('hook', e.s).a, 7.4);
    ring(e.x, e.y, ultCol('hook', e.s).hot, 3.0);
    ring(e.x, e.y, '#ffffff', 1.4);
    sparkCone(wx(e.x), wy(e.y), Math.cos(e.a || 0), Math.sin(e.a || 0),
              26, ultCol('hook', e.s).a, 330, 1.7);
    sparkCone(wx(e.x), wy(e.y), Math.cos(e.a || 0), Math.sin(e.a || 0),
              10, ultCol('hook', e.s).hot, 210, 2.3);
    punch(Math.cos(e.a || 0), Math.sin(e.a || 0), 24);
    zoomPunch(wx(e.x), wy(e.y), ZP_HEAVY);
    S.hitFlash = 1;
    S.flash = Math.min(0.8, S.flash + 0.26);
    if (S.freeze < 0.115) S.freeze = 0.115;        // 🥊 the hard stop
    impactRing(e.x, e.y, Math.cos(e.a || 0), Math.sin(e.a || 0), ultCol('hook', e.s).a, true);
  }

  function hookMissFx(e) {
    spark(wx(e.x), wy(e.y), 7, ultCol('hook', e.s).a, 90);
    ring(e.x, e.y, ultCol('hook', e.s).b, 1.4);
  }

  /* ---- 🧛 THE SOUL SCYTHE -------------------------------------------------
     The tenth fighter's weapon, drawn ON the engine's own hit shape: every
     stroke below follows E.wepParts(b, ang) — the slim shaft is the cap and the
     crescent is the ribbon of segment quads — so the steel on screen is exactly
     the steel that bites (the same rule the sword, the lance and Mjölnir
     follow).

       · the SHAFT ………………… silver, with a dark edge and a bright centre line
       · the BLADE ………………… black and crimson SAWTOOTH teeth along the back
                                edge, a white gloss down the cutting edge, and a
                                mechanical SOCKET EYE where it meets the shaft
       · WITCH HUNTER (ult) …… the same shape at ultLen 30 inside a crimson
                                aura, its teeth burning, with the red EYE RUNE
                                stamped on the blade
     A mirror match hands the right body the silver-white dye (the same rule
     every character follows), so two vampires still read as two fighters. */
  /* 🧛 THE REAPER SCYTHE (v5, 2026-12-14 — the user's reference image: "낫도
     그냥 이런게 더 담백하고 멋있다"). The SOUL-EATER build is gone: no socket
     eye, no red zigzag on a black blade, no silver spear-shaft. What is drawn
     now is the plain, quiet tool from the reference:

       · SHAFT — a slightly S-CURVED, thin, dark iron rod (a little thicker at
         the butt, blunt at the end), drawn over the engine's chain of caps so
         the curve on screen is the curve that is hit
       · JOINT — a small iron collar with two rivets, and the little half-RING
         hanging off its back (the one detail the reference has)
       · BLADE — long, slim, cold grey steel with a pointed tip: a darker spine
         band with TWO RIVET HOLES, a sharp pale highlight along the cutting
         edge, and a few restrained dark-red stains, nothing more

     The blade's ribbon quads and the shaft's caps are the engine's own hit
     shape, so nothing here can claim steel the hit test does not have. */
  function scythePal(mir) {
    if (mir) {
      return { o: 'rgba(3,6,12,.95)', shaft: '#4A5462', shaftLit: '#93A0B2',
               shaftDark: '#22282F', blade: '#333B47', bladeLit: '#A7B6C8',
               spine: '#101419', rivet: '#8A96A8', stain: 'rgba(118,12,28,.26)' };
    }
    return { o: 'rgba(3,6,12,.95)', shaft: '#39404B', shaftLit: '#77828F',
             shaftDark: '#181D23', blade: '#2E363F', bladeLit: '#9BA9BB',
             spine: '#0C1015', rivet: '#6C7788', stain: 'rgba(108,8,22,.30)' };
  }

  function paintScythe(b, mir, ult) {
    var parts = E.wepParts(b, b.wep.ang);
    if (!parts.length || parts[0].t !== 'cap') return;
    var pal = scythePal(mir);
    var caps = [], segs = [], i, p;
    for (i = 0; i < parts.length; i++) {
      if (parts[i].t === 'cap') caps.push(parts[i]);
      else if (parts[i].t === 'poly') segs.push(parts[i]);
    }
    if (!caps.length || !segs.length) return;
    var u = unitPx;

    // ---- the ultimate's aura (a blood cast keeps its steel dark; this only
    //      exists for a future lit form and is drawn UNDER everything)
    if (ult) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      var pulse = 0.62 + 0.38 * Math.sin(S.now * 13);
      paintParts(parts, 'rgba(140,13,36,' + (0.09 + 0.06 * pulse).toFixed(3) + ')', 13 * u * 0.5, true);
      ctx.restore();
    }

    // ---- ① THE SHAFT — one curved dark rod through the engine's cap chain
    function shaftPath() {
      ctx.beginPath();
      ctx.moveTo(wx(caps[0].x1), wy(caps[0].y1));
      for (var k = 0; k < caps.length; k++) ctx.lineTo(wx(caps[k].x2), wy(caps[k].y2));
    }
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var wpx = (caps[0].r || 0.5) * 2 * u;
    shaftPath();
    ctx.strokeStyle = pal.o; ctx.lineWidth = wpx + 3.4; ctx.stroke();
    shaftPath();
    ctx.strokeStyle = pal.shaft; ctx.lineWidth = wpx; ctx.stroke();
    // the lit side of the round rod (upper-left light) and its dark side
    ctx.save();
    ctx.translate(-wpx * 0.18, -wpx * 0.18);
    shaftPath();
    ctx.strokeStyle = hexA(pal.shaftLit, 0.55); ctx.lineWidth = Math.max(1, wpx * 0.30); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(wpx * 0.22, wpx * 0.20);
    shaftPath();
    ctx.strokeStyle = hexA(pal.shaftDark, 0.85); ctx.lineWidth = Math.max(1, wpx * 0.34); ctx.stroke();
    ctx.restore();
    // the BUTT — a blunt little iron ferrule, not a point
    var b0x = wx(caps[0].x1), b0y = wy(caps[0].y1);
    ctx.beginPath(); ctx.arc(b0x, b0y, wpx * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = pal.shaftDark; ctx.fill();
    ctx.strokeStyle = pal.o; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();

    // ---- ② THE BLADE — cold grey steel, dark spine, pale cutting edge
    var rootW = [(segs[0].p[0] + segs[0].p[6]) / 2, (segs[0].p[1] + segs[0].p[7]) / 2];
    var tipS = segs[segs.length - 1];
    var tipW = [(tipS.p[2] + tipS.p[4]) / 2, (tipS.p[3] + tipS.p[5]) / 2];
    var gbl = ctx.createLinearGradient(wx(rootW[0]), wy(rootW[1]), wx(tipW[0]), wy(tipW[1]));
    gbl.addColorStop(0.00, pal.blade);
    gbl.addColorStop(0.55, hexA(pal.bladeLit, 0.55));
    gbl.addColorStop(1.00, pal.blade);
    ctx.save();
    // the dark outline of the whole blade, one pass under the fills
    for (i = 0; i < segs.length; i++) {
      polyPath(segs[i].p);
      ctx.strokeStyle = pal.o; ctx.lineWidth = 4.2; ctx.lineJoin = 'round'; ctx.stroke();
    }
    for (i = 0; i < segs.length; i++) {
      polyPath(segs[i].p);
      ctx.fillStyle = gbl; ctx.fill();
    }
    // the SPINE — the thick back of the blade, a darker band along the outer rim
    ctx.beginPath();
    ctx.moveTo(wx(segs[0].p[0]), wy(segs[0].p[1]));
    for (i = 0; i < segs.length; i++) ctx.lineTo(wx(segs[i].p[2]), wy(segs[i].p[3]));
    ctx.strokeStyle = pal.spine;
    ctx.lineWidth = Math.max(2.0, 0.55 * u); ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = hexA(pal.bladeLit, 0.45);
    ctx.lineWidth = Math.max(0.8, 0.14 * u); ctx.stroke();
    // the CUTTING EDGE — one pale, sharp highlight down the inner rim
    ctx.beginPath();
    ctx.moveTo(wx(segs[0].p[6]), wy(segs[0].p[7]));
    for (i = 0; i < segs.length; i++) ctx.lineTo(wx(segs[i].p[4]), wy(segs[i].p[5]));
    ctx.strokeStyle = hexA(pal.bladeLit, 0.90);
    ctx.lineWidth = Math.max(1.0, 0.24 * u); ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.30)';
    ctx.lineWidth = Math.max(0.7, 0.10 * u); ctx.stroke();
    // a few restrained dark-red stains on the steel (the reference has exactly
    // that: an old blade, not a clean one) — deterministic, so they never crawl
    for (i = 2; i < segs.length - 1; i++) {
      if (i % 3 !== 2) continue;
      var q3 = segs[i];
      var mx0 = (q3.p[0] + q3.p[2] + q3.p[4] + q3.p[6]) / 4;
      var my0 = (q3.p[1] + q3.p[3] + q3.p[5] + q3.p[7]) / 4;
      var srad = Math.max(1.6, 0.42 * u);
      ctx.beginPath();
      ctx.ellipse(wx(mx0), wy(my0), srad * 1.5, srad * 0.62,
                  Math.atan2(wy(q3.p[3]) - wy(q3.p[1]), wx(q3.p[2]) - wx(q3.p[0])), 0, Math.PI * 2);
      ctx.fillStyle = pal.stain; ctx.fill();
    }
    // THE TWO RIVET HOLES on the spine (the reference's blade is bolted on)
    for (var rh = 0; rh < 2; rh++) {
      var si = 2 + rh * 3;
      if (si >= segs.length) break;
      var sq = segs[si];
      var hx0 = (sq.p[0] + sq.p[6]) / 2 * 0.55 + (sq.p[2] + sq.p[4]) / 2 * 0.45;
      var hy0 = (sq.p[1] + sq.p[7]) / 2 * 0.55 + (sq.p[3] + sq.p[5]) / 2 * 0.45;
      ctx.beginPath();
      ctx.arc(wx(hx0), wy(hy0), Math.max(1.1, 0.22 * u), 0, Math.PI * 2);
      ctx.fillStyle = pal.spine; ctx.fill();
      ctx.strokeStyle = hexA(pal.rivet, 0.75); ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();

    // ---- ③ THE JOINT — an iron collar with two rivets and the little half-ring
    var jx = wx(rootW[0]), jy = wy(rootW[1]);
    var ux2 = Math.cos(b.wep.ang), uy2 = Math.sin(b.wep.ang);
    var px2 = -uy2, py2 = ux2;
    var jr = Math.max(3.6, 1.15 * u);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(jx, jy, jr * 1.25, jr, b.wep.ang, 0, Math.PI * 2);
    ctx.fillStyle = pal.shaftDark; ctx.fill();
    ctx.strokeStyle = pal.o; ctx.lineWidth = 1.8; ctx.stroke();
    // two rivets across the collar
    for (var rv = 0; rv < 2; rv++) {
      var off0 = rv ? jr * 0.62 : -jr * 0.62;
      ctx.beginPath();
      ctx.arc(jx + px2 * off0, jy + py2 * off0, Math.max(0.9, jr * 0.20), 0, Math.PI * 2);
      ctx.fillStyle = hexA(pal.rivet, 0.9); ctx.fill();
      ctx.strokeStyle = pal.o; ctx.lineWidth = 0.9; ctx.stroke();
    }
    // the half-RING hanging off the back of the joint (design px, one arc)
    var ringR = Math.max(3.2, 0.95 * u);
    ctx.beginPath();
    ctx.arc(jx - ux2 * jr * 0.38 + px2 * jr * 1.05,
            jy - uy2 * jr * 0.38 + py2 * jr * 1.05,
            ringR, 0, Math.PI * 2);
    ctx.strokeStyle = hexA(pal.rivet, 0.95);
    ctx.lineWidth = Math.max(1.3, jr * 0.26); ctx.stroke();
    ctx.strokeStyle = 'rgba(6,9,15,.55)';
    ctx.lineWidth = Math.max(0.7, jr * 0.10); ctx.stroke();
    ctx.restore();
  }

  /* ============================================ ⚔️ THE GREATSWORD ══
     2026-12-15 — the 11th fighter's blade, ported straight from the design the
     user confirmed (tmp/berserk-preview/tryndamere.html,
     `drawTryndamereSword`):

       · a spiked iron pommel, a leather grip and a heavy barbarian guard
       · the blade — a thick BLACK IRON spine carrying TWO barbs, a wide SILVER
         single-edged belly sweeping up to the point, the jagged three-tooth
         hook near the guard and the tribal rune inlay down the spine
       · the CORE GEM just in front of the guard: dark iron at rest, red-hot
         when the fighter has awakened

     It is drawn at GS_SCALE x the body radius, BASED ON THE RIM (the design's
     blade base sits at 0.90r, its point at 3.62r) — the very stations the
     engine's `gsword` hit shape walks — so the steel on screen is the steel
     that bites. The page is the one that owns this weapon's transform, because
     the cast moves it: at rest it hangs in the hand at `wep.ang`; for the whole
     SELF IMPALE cast gsPose() hauls it overhead, flips it point-down and drives
     it through the fighter's own body. The weapon pass is painted BEFORE the
     bodies (see draw()), so the blade passes behind the ball and only the hilt
     above and the point underneath are seen — the impale reads without a single
     extra layer. */
  var GS_SCALE = 1.00;              // × the body radius (the design at 1:1)
  var GS_BASE = 0.90;               // r: where the hand is (the blade's base)
  var GS_TIP_D = 3.18;              // the design's own point, in its r units
  var GS_IMPALE_D = 1.80;           // r: how far past the centre the point comes out

  function gsPal(mir, awake) {
    if (mir) {
      return { iron0: '#3A4350', iron1: '#525D6C', iron2: '#6A7787',
               edge0: awake ? '#FFD9C4' : '#D2DBE6', edge1: awake ? '#FFFFFF' : '#FFFFFF',
               edge2: awake ? '#FF8A4A' : '#A8B4C4',
               guard: '#4E5866', grip: '#5A3830', gem: awake ? '#FF3300' : '#8A2314',
               rune: awake ? '#FF3B00' : '#6E7A8A', ink: '#0a0c10', pom: '#4E5866' };
    }
    // THE IRON — the design's own #1c2129..#3e4756 steel lifted a step brighter.
    // On the reference sheet's near-black panel the original read fine, but on
    // the arena's matte floor a blade that dark disappeared inside its own ink
    // line and only the silver edge was left visible (the fight looked like it
    // was holding a whip). The shape is the design's; only the value moved.
    return { iron0: '#36404D', iron1: '#4A5564', iron2: '#606D7C',
             edge0: awake ? '#FFC8A8' : '#C4CFDC', edge1: awake ? '#FFF0E6' : '#F4F8FC',
             edge2: awake ? '#FF6A2B' : '#9BA7B8',
             guard: '#454E5A', grip: '#4A2C24', gem: awake ? '#FF3300' : '#8A2314',
             rune: awake ? '#FF3B00' : '#5F6B7B', ink: '#0a0c10', pom: '#48515C' };
  }

  // THE BLADE'S SILHOUETTE — the design's own path, in body radii (local +x is
  // the edge, local -y is the black spine with its two barbs, +y the silver one)
  function gsBladePath() {
    ctx.beginPath();
    ctx.moveTo(-0.22, -0.20);
    ctx.lineTo(0.20, -0.22);
    ctx.lineTo(0.32, -0.38);            // barb 1 on the spine
    ctx.lineTo(0.56, -0.21);
    ctx.lineTo(0.86, -0.40);            // barb 2 on the spine
    ctx.lineTo(1.12, -0.22);
    ctx.quadraticCurveTo(2.15, -0.26, GS_TIP_D, -0.55);   // concave sweep to the point
    ctx.quadraticCurveTo(2.45, 0.25, 1.45, 0.36);              // the curved silver belly
    ctx.lineTo(1.18, 0.24);             // the three tooth hook near the guard
    ctx.lineTo(0.95, 0.40);
    ctx.lineTo(0.68, 0.25);
    ctx.lineTo(0.45, 0.38);
    ctx.lineTo(-0.22, 0.26);
    ctx.closePath();
  }

  // the blade in the CURRENT (already placed and scaled) transform, one local
  // unit = one body radius of the design
  function gsDrawBlade(pal, awake, hot) {
    // ① the awakened blade throws its own heat under the steel (never at rest)
    if (awake) {
      ctx.save();
      ctx.shadowColor = '#FF4500';
      if (!AUD.ios) ctx.shadowBlur = 18 * hot;   // v3: skip Gaussian blur on iOS WebKit
      gsBladePath();
      ctx.fillStyle = 'rgba(255,69,0,' + (0.22 + 0.16 * hot).toFixed(3) + ')';
      ctx.fill();
      ctx.restore();
    }
    // ② the dark iron body of the blade
    gsBladePath();
    var bg = ctx.createLinearGradient(0, -0.40, 0, 0.40);
    bg.addColorStop(0.0, pal.iron0);
    bg.addColorStop(0.55, pal.iron1);
    bg.addColorStop(1.0, pal.iron2);
    ctx.fillStyle = bg;
    ctx.fill();

    // ③ the WIDE SILVER CUTTING EDGE along +y, clipped to the blade
    ctx.save();
    gsBladePath();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(-0.22, 0.10);
    ctx.quadraticCurveTo(1.30, 0.16, GS_TIP_D, -0.55);
    ctx.lineTo(GS_TIP_D + 0.12, 0.50);
    ctx.lineTo(-0.25, 0.50);
    ctx.closePath();
    var eg = ctx.createLinearGradient(0, -0.10, 0, 0.42);
    eg.addColorStop(0.0, pal.edge0);
    eg.addColorStop(0.45, pal.edge1);
    eg.addColorStop(1.0, pal.edge2);
    ctx.fillStyle = eg;
    ctx.fill();
    // the bevel line that separates steel from steel
    ctx.beginPath();
    ctx.moveTo(-0.22, 0.10);
    ctx.quadraticCurveTo(1.30, 0.16, GS_TIP_D, -0.55);
    ctx.strokeStyle = awake ? '#FF5511' : '#535F70';
    ctx.lineWidth = 0.032;
    ctx.stroke();
    // ④ the tribal rune inlay down the dark spine
    ctx.beginPath();
    ctx.moveTo(0.05, -0.06);
    ctx.lineTo(0.45, -0.06);
    ctx.lineTo(0.62, -0.14);
    ctx.lineTo(1.05, -0.07);
    ctx.lineTo(1.55, -0.14);
    ctx.lineTo(2.25, -0.22);
    ctx.strokeStyle = pal.rune;
    ctx.lineWidth = awake ? 0.068 : 0.050;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (awake) { ctx.shadowColor = '#FF4500'; if (!AUD.ios) ctx.shadowBlur = 10; }
    ctx.stroke();
    if (awake) {
      // the rune's own molten core, so it reads as burning metal and not paint
      ctx.strokeStyle = '#FFD27D';
      ctx.lineWidth = 0.025;
      ctx.shadowBlur = 0;
      ctx.stroke();
    }
    ctx.restore();

    // ⑤ THE SPINE'S RIM LIGHT — a thin cool line along the back edge (the same
    //    upper-left light every ball is drawn with). It is what separates a
    //    BLACK IRON blade from a dark floor at phone size without lightening the
    //    iron itself, so the design's own value survives and the silhouette still
    //    reads.
    ctx.beginPath();
    ctx.moveTo(-0.22, -0.20);
    ctx.lineTo(0.20, -0.22);
    ctx.lineTo(0.32, -0.38);
    ctx.lineTo(0.56, -0.21);
    ctx.lineTo(0.86, -0.40);
    ctx.lineTo(1.12, -0.22);
    ctx.quadraticCurveTo(2.15, -0.26, GS_TIP_D, -0.55);
    ctx.strokeStyle = awake ? 'rgba(255,210,150,.55)' : 'rgba(188,212,240,.42)';
    ctx.lineWidth = 0.026;
    ctx.lineCap = 'round';
    ctx.stroke();

    // ⑥ the pen outline that makes it one sticker (the same ink as every face)
    gsBladePath();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 0.070;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // ⑥ the CORE GEM in front of the guard
    ctx.beginPath();
    ctx.moveTo(-0.10, 0.0);
    ctx.lineTo(0.06, -0.10);
    ctx.lineTo(0.22, 0.0);
    ctx.lineTo(0.06, 0.10);
    ctx.closePath();
    if (awake) { ctx.shadowColor = '#FF5500'; if (!AUD.ios) ctx.shadowBlur = 12; }
    ctx.fillStyle = pal.gem;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 0.03;
    ctx.stroke();
  }

  function gsDrawHilt(pal) {
    var ink = pal.ink;
    // the spiked pommel
    ctx.beginPath();
    ctx.moveTo(-1.05, 0);
    ctx.lineTo(-0.88, -0.18);
    ctx.lineTo(-0.74, 0);
    ctx.lineTo(-0.88, 0.18);
    ctx.closePath();
    ctx.fillStyle = pal.pom;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.047;
    ctx.stroke();
    // the grip
    awRR(-0.82, -0.10, 0.44, 0.20, 0.04);
    ctx.fillStyle = pal.grip;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.044;
    ctx.stroke();
    // the heavy barbarian guard
    ctx.beginPath();
    ctx.moveTo(-0.42, -0.34);
    ctx.lineTo(-0.18, -0.26);
    ctx.lineTo(-0.15, 0.34);
    ctx.lineTo(-0.44, 0.42);
    ctx.lineTo(-0.34, 0.02);
    ctx.closePath();
    ctx.fillStyle = pal.guard;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.055;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // THE POSE — where the blade's own axis points (bAng), which way the hilt sits
  // from the body's centre (oAng) and how far out it rides (rad, in radii). At
  // rest all three are the hand's: the sword hangs along `wep.ang`, based on the
  // rim. During SELF IMPALE the page animates the whole thing:
  //   · RAISE  — the hilt climbs from the hand to straight above the body while
  //              the blade turns from "out" to "pointing down" (one 180° flip)
  //   · PLUNGE — the hilt drives down 0.22r so the point sinks from 1.52r to
  //              1.74r below the centre: through the body and out the far side
  //   · HOLD   — it stays buried for the rest of the cast (endUlt hides it)
  /* ⚔️ WHERE THE POINT COMES OUT. The plunge is a greatsword driven through a
     1r ball, so one side of it needs 2.7r of room (the hilt) and the other only
     1.5r (the point). The pose therefore aims the POINT at the nearest wall and
     keeps the HILT toward the middle of the floor — with a bias that keeps it
     reading as the vertical overhead stab whenever there is room for it. A
     fighter pinned against the far wall would otherwise have its whole hilt
     buried under the HUD. */
  function gsImpaleDir(b) {
    var dx = b.x - E.W * 0.5, dy = b.y - E.H * 0.5;
    var m = Math.sqrt(dx * dx + dy * dy);
    var ux = 0, uy = -1;                        // at the middle: straight up
    if (m > 0.8) { ux = dx / m; uy = dy / m - 0.55; }
    var n = Math.sqrt(ux * ux + uy * uy) || 1;
    return Math.atan2(uy / n, ux / n);
  }

  // the two points the blood leaves from, in world units: where the steel enters
  // the body (the hilt's side) and where the point comes out
  function gsImpalePts(b) {
    var a = gsImpaleDir(b);
    return { ax: b.x - Math.cos(a) * b.r * 1.02, ay: b.y - Math.sin(a) * b.r * 1.02,
             bx: b.x + Math.cos(a) * b.r * GS_IMPALE_D,
             by: b.y + Math.sin(a) * b.r * GS_IMPALE_D };
  }

  function gsPose(b) {
    var ch = b.ch;
    var rest = { bAng: b.wep.ang, oAng: b.wep.ang, rad: GS_BASE + 0.22 * GS_SCALE };
    if (!(b.ultAct > 0) || ch.ultKind !== 'selfstab') return rest;
    var wind = ch.ultWind || 0, stab = ch.ultStab || 0.18;
    var t = b.ultT;
    var tipA = gsImpaleDir(b);
    var hiltA = tipA + Math.PI;                       // the hilt rides the other way
    var raiseR = GS_TIP_D * GS_SCALE + 2.35;          // blade tip pulled 1.35r clear outside the ball
    var plungeR = GS_TIP_D * GS_SCALE - GS_IMPALE_D - 0.22; // point driven 1.72r past centre
    var k = wind > 0 ? Math.min(1, t / wind) : 1;
    var e = k * k * (3 - 2 * k);                      // smooth haul back
    var pose = {
      bAng: mixA(rest.bAng, tipA, e),
      oAng: mixA(rest.oAng, hiltA, e),
      rad: rest.rad + (raiseR - rest.rad) * e
    };
    var k2 = stab > 0 ? Math.max(0, Math.min(1, (t - wind) / stab)) : 1;
    if (k2 > 0) {
      var e2 = k2 * k2 * k2;                          // fast accelerating plunge into the body
      pose.rad = raiseR + (plungeR - raiseR) * e2;
    }
    return pose;
  }

  // short-way interpolation of two angles (canvas radians)
  function mixA(a0, a1, f) {
    var d = a1 - a0;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a0 + d * f;
  }

  // ⚔️ is this body in the middle of its self-impale cast?
  function gsIsImpaling(b) {
    return !!(b && b.ch && b.ultAct > 0 && b.ch.ultKind === 'selfstab');
  }

  /* ⚔️ THE IMPALING BLADE — drawn OUTSIDE the mat's clip (see draw()): a 4.3r
     greatsword driven through a 1r ball needs 2.7r of hilt above it, and a
     fighter standing near the far wall would have that hilt chopped in half by
     the arena's own edge. Only the canvas can cut it. It is still painted UNDER
     the bodies, so the blade passes behind the fighter and only the hilt above
     and the point underneath are seen — which is the whole effect. */
  function drawGSImpale() {
    if (!S.st) return;
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!gsIsImpaling(b)) continue;
      paintGreatsword(b, P[side] === MIRROR, !!b.awake);
    }
  }

  /* ⚔️ THE SWINGING BLADE, OVER THE BODIES. Every other weapon in this build is
     painted under the fighters (drawWeapon runs first), which is right for a
     blade held at the body's own rim — but the greatsword is 4.3 body radii of
     steel and a fight happens at arm's length, so at the moment it CUTS, the
     whole blade was hidden behind the opponent's ball. Mid-swing it is drawn
     here instead (after the bodies, before their HP numbers), so the arc that
     actually bites is the arc the eye follows. Still clipped to the mat, exactly
     like every other weapon. */
  function drawGSFront() {
    if (!S.st) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side], ch = b.ch;
      if (!ch || ch.id !== 'berserker' || !(b.hp > 0)) continue;
      if (gsIsImpaling(b) || !(b.swT >= 0)) continue;
      paintGreatsword(b, P[side] === MIRROR, !!b.awake, 'blade');
    }
    ctx.restore();
  }

  function paintGreatsword(b, mir, awake, partMode) {
    if (!b.ch) return;
    var R = b.r * unitPx;
    if (R < 3) return;
    var pal = gsPal(mir, awake);
    var hot = 0.72 + 0.28 * Math.sin(S.now * 9.0 + b.side * 2.1);   // the awakened flicker
    var pose = gsPose(b);
    ctx.save();
    ctx.translate(wx(b.x), wy(b.y));
    ctx.rotate(pose.bAng);
    ctx.translate(pose.rad * R * Math.cos(pose.oAng - pose.bAng),
                  pose.rad * R * Math.sin(pose.oAng - pose.bAng));
    ctx.scale(GS_SCALE * R, GS_SCALE * R);
    if (partMode !== 'blade') gsDrawHilt(pal);
    if (partMode !== 'hilt') gsDrawBlade(pal, awake, hot);
    ctx.restore();
  }

  function drawWeapon() {
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side], ch = b.ch;
      if (!(b.hp > 0)) continue;
      var pal = P[side], tint = pal.main;
      // ⏳ CHRONOS — its TWO clock hands are painted OVER the bodies (they turn
      // on the centre hub: drawChronosFront, next to drawHookFront); nothing
      // here in the under-body weapon pass, and no generic branch below is
      // entered for this body
      if (ch.id === 'chronos') { }
      // THE ULTIMATE WEAPON — the three reworked casts are drawn as their own
      // weapon (golden greatsword / Mjölnir / crimson lance) on top of the
      // engine's hit shape, so the picture and the hitbox stay one thing
      else if (ultVis(b) && b.ultLen > 0 && ch.shape) {
        if (ch.id === 'sword') { paintExcalibur(b); }
        else if (ch.id === 'hammer') { paintMjolnir(b); }
        else if (ch.id === 'spear') { paintCrimsonSpear(b); }
        else if (ch.id === 'dagger') { paintRogueDaggers(b, pal === MIRROR, true); }
        // 🧛 v5 — the scythe stays its own black steel through the whole cast: the
        // ultimate is BLOOD, not a blade, so nothing on the weapon lights up
        else if (ch.id === 'vampire') { paintScythe(b, pal === MIRROR, false); }
        // ⛓️ the chain scythe is painted over the bodies (drawHookFront) through
        // its cast too — the ultimate is the CHAIN leaving the hand, not a
        // longer blade, so nothing here may paint its parts the generic way
        else if (ch.id === 'hook') { }
        // 🐂 the muleta is painted over the bodies (drawMatadorFront) from the
        // engine's own Verlet nodes — never through the generic blade painter
        else if (ch.id === 'matador') { }
        // ⚔️ the greatsword is the same blade for the whole SELF IMPALE cast —
        // it is the fighter turning its own steel on itself (gsPose moves it).
        // While it SWINGS the blade is drawn over the bodies instead (drawGSFront),
        // and while it IMPALES it is drawn unclipped (drawGSImpale): a 4.3r
        // greatsword hides completely behind an opponent standing point-blank and
        // gets chopped by the mat's edge near a wall.
        else if (ch.id === 'berserker') {
          if (!gsIsImpaling(b)) paintGreatsword(b, pal === MIRROR, !!b.awake, b.swT >= 0 ? 'hilt' : undefined);
        }
        else {
          var up = E.wepParts(b, b.wep.ang);
          paintParts(up, rgba(pal, 0.26 + 0.12 * Math.sin(S.now * 22)), 26, true);
          paintParts(up, 'rgba(3,6,12,.95)', 4.4, true);
          paintParts(up, '#e9f0fd', 0, false);
          paintSpine(up, 'rgba(255,255,255,.75)', 1.6);
          paintSpine(up, pal.bright, 3.4);
        }
      } else if (ch.shape) {
        // the two legends wear their own steel at rest too (Excalibur's hilt,
        // Gáe Bolg's thorns); everything else keeps the plain shard
        var vb = wepView(b);            // 🥊 stunned weapon-cast → resting geometry
        if (ch.id === 'sword') {
          paintExcaliburSword(vb, pal === MIRROR);
        } else if (ch.id === 'spear') {
          paintGaeBolgSpear(vb, pal === MIRROR);
        } else if (ch.id === 'hammer') {
          paintMjolnirBase(vb, pal === MIRROR);
        } else if (ch.id === 'dagger') {
          paintRogueDaggers(vb, pal === MIRROR, false);
        } else if (ch.id === 'vampire') {
          // 🧛 the scythe stays in the hand for the whole PIERCING BLOOD cast:
          // it is the fighter gathering its own blood, not a transformed animal
          paintScythe(b, pal === MIRROR, false);
        } else if (ch.id === 'hook') {
          // ⛓️ the chain scythe is painted OVER the bodies (drawHookFront, the
          // berserker's swinging-blade rule): its steel lands 13-17 units out,
          // which is exactly where the opponent stands, so a weapon pass under
          // the balls would hide the very thing that is biting.
        } else if (ch.id === 'matador') {
          // 🐂 the muleta is painted OVER the bodies (drawMatadorFront) from the
          // engine's own Verlet nodes — the same rule as the hook's chain
        } else if (ch.id === 'berserker') {
          // ⚔️ the single-edged greatsword (the user's confirmed design), hot
          // once the fighter has awakened. Same two passes as the cast branch
          // above: mid-swing hilt under bodies / blade over bodies, impaling unclipped.
          if (!gsIsImpaling(b)) paintGreatsword(b, pal === MIRROR, !!b.awake, b.swT >= 0 ? 'hilt' : undefined);
        } else {
          var blades = ch.blades || 1;
          for (var i = 0; i < blades; i++) {
            var ang = b.wep.ang + i * Math.PI * 2 / blades;
            var parts = E.wepParts(b, ang);
            if (b.ultAct > 0) {
              // an ultimate weapon glows: a wide halo in the character's own light
              // under the steel, so the colossal blade reads as energy, not paint
              paintParts(parts, rgba(pal, 0.26 + 0.12 * Math.sin(S.now * 22)), 26, true);
            }
            paintParts(parts, 'rgba(3,6,12,.95)', 4.4, true);   // crisp dark outline
            paintParts(parts, '#e9f0fd', 0, false);             // steel
            paintSpine(parts, 'rgba(255,255,255,.75)', 1.6);
            paintSpine(parts, b.ultAct > 0 ? pal.bright : tint, b.ultAct > 0 ? 3.4 : 1.0);
          }
        }
      }
      var cx = wx(b.x), cy = wy(b.y);
      var r = b.r * unitPx;
      if (ch.id === 'shooter') {
        // the gun tracks the aim: a DNF Gunner revolver at rest, a DNF
        // Launcher heavy rail cannon for MEGA LASER (no decorative ring around
        // the ball — the user had it removed)
        var aa = b.aim === undefined ? b.wep.ang : b.aim;
        if (b.ultAct > 0) aa = b.ultAim === undefined ? aa : b.ultAim;
        if (b.ultAct > 0) {
          if (b.ultT < (ch.ultWind || 0)) {
            // the launcher's charge: a hotter, longer glow while it locks on
            var chg = Math.min(1, b.ultT / (ch.ultWind || 0.36));
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(aa) * (r + 30 + 10 * chg), cy + Math.sin(aa) * (r + 30 + 10 * chg));
            ctx.strokeStyle = rgba(pal, 0.30 + 0.5 * chg);
            ctx.lineWidth = 14;
            ctx.lineCap = 'round';
            ctx.stroke();
          }
          paintDnfLauncher(b, aa, pal === MIRROR);
        } else {
          paintDnfRevolver(b, aa, pal === MIRROR);
        }
      }
      if (ch.id === 'speedy') {
        // speed streaks behind the body
        var vx = b.vx, vy = b.vy, vm = Math.sqrt(vx * vx + vy * vy) || 1;
        for (var k = 1; k <= 3; k++) {
          var off = k * 4.5 * unitPx;
          ctx.beginPath();
          ctx.moveTo(cx - vx / vm * off - vy / vm * (r * 0.55), cy - vy / vm * off + vx / vm * (r * 0.55));
          ctx.lineTo(cx - vx / vm * off + vy / vm * (r * 0.55), cy - vy / vm * off - vx / vm * (r * 0.55));
          ctx.strokeStyle = rgba(pal, (0.55 - k * 0.13).toFixed(2));
          ctx.lineWidth = 4.5 - k * 0.8;
          ctx.stroke();
        }
        // ⚡ OVERDRIVE — electric afterimages and lightning arcs while the burst
        // lasts (this is the ultimate that is READ as speed; the homerun launch
        // still has none, by the user's word)
        if (b.ultAct > 0) {
          var ux0 = vx / vm, uy0 = vy / vm;
          for (var gi = 1; gi <= 6; gi++) {
            var gx = cx - ux0 * gi * 15, gy = cy - uy0 * gi * 15;
            ctx.beginPath();
            ctx.arc(gx, gy, r * (1 - gi * 0.085), 0, Math.PI * 2);
            ctx.fillStyle = rgba(pal, 0.30 - gi * 0.042);
            ctx.fill();
            ctx.strokeStyle = rgba(pal, 0.55 - gi * 0.075);
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
          ctx.strokeStyle = rgba(pal, 0.75);
          ctx.lineWidth = 1.7;
          ctx.lineCap = 'round';
          for (var lz = 1; lz <= 2; lz++) {
            ctx.beginPath();
            ctx.moveTo(cx - ux0 * r, cy - uy0 * r);
            for (var st2 = 1; st2 <= 3; st2++) {
              var perp = (st2 % 2 ? 1 : -1) * (5 + Math.random() * 6);
              ctx.lineTo(cx - ux0 * (r + st2 * 15) - uy0 * perp,
                         cy - uy0 * (r + st2 * 15) + ux0 * perp);
            }
            ctx.stroke();
          }
        }
      }
    }
  }

  function drawClones() {
    var cl = S.st.clones;
    for (var i = 0; i < cl.length; i++) {
      var c = cl[i];
      if (c.dead || c.hp <= 0) continue;
      // every clone cell: same size as the fighter, its own face inside — and
      // the same 피격 리액션 (press + white flash) it took from the last chip
      var cxx = wx(c.x), cyy = wy(c.y), crr = c.r * unitPx;
      var sqc = squashBegin(c._rc, cxx, cyy);
      if (c.brood) spiderLegs(cxx, cyy, crr, P[c.side], 1,
                              Math.sqrt(c.vx * c.vx + c.vy * c.vy));
      paintCell(cxx, cyy, crr, P[c.side], c.hp, c.flash, c);
      recoilFlash(c._rc, cxx, cyy, Math.max(1, crr - EDGE * 0.5));
      if (sqc) ctx.restore();
      // its own HP number is written by drawHpLabels(), after all bodies, so a
      // neighbouring cell can never paint over it (2026-12-14)
    }
  }

  // 🔫 THE BLASTER BOLT IS A BEAM NOW (2026-12-11, the user's design): not a
  // round dot but a thin laser bolt stretched along its own flight path — a
  // long neon-orange glow, a hot orange body and a white core, with a white-hot
  // head. The HIT is untouched: the engine's circle (`b.r`, bR 1.9) is what the
  // bolt tests against, so the picture got sharper and nothing about the fight
  // moved. Everything is additive and three strokes per bolt, clipped to the
  // floor, so a full stream stays cheap.
  function drawBullets() {
    var bl = S.st.bullets;
    if (!bl.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = 0; i < bl.length; i++) {
      var b = bl[i];
      var x = wx(b.x), y = wy(b.y);
      var vm = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
      var ux = b.vx / vm, uy = b.vy / vm;
      var pal = P[b.side] || PAL.shooter;
      var len = 84 + Math.min(26, vm * 0.14);     // the bolt's own length
      var tx = x - ux * len, ty = y - uy * len;
      // v23.1.1 — 2v2 SHOOTER bolt. BLACK = source-over ink core inside a thin
      // gunmetal outline; SILVER = additive silver-white light. 1v1/FFA/RAID
      // keep the v23.1.0 pixels.
      if (team2v2()) ctx.globalCompositeOperation = (b.side < 2) ? 'source-over' : 'lighter';
      if (team2v2() && (b.side | 0) < 2) {
        // v23.2.0 — BLACK (흑섬) bolt: deep black core in a crisp silver-white rim
        // 1 · the SILVER-WHITE rim (holds the ink bolt off the slate mat)
        ctx.globalAlpha = 0.90;
        ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 10.5;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
        // 2 · the black body
        ctx.globalAlpha = 0.98;
        ctx.strokeStyle = '#050608'; ctx.lineWidth = 5.6;
        ctx.beginPath(); ctx.moveTo(tx + ux * len * 0.08, ty + uy * len * 0.08);
        ctx.lineTo(x, y); ctx.stroke();
        // 3 · the deep ink core + the head: ink disc ringed in silver-white
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#0D1017'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(tx + ux * len * 0.30, ty + uy * len * 0.30);
        ctx.lineTo(x, y); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#050608'; ctx.fill();
        ctx.strokeStyle = '#F1F5F9'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.globalAlpha = 0.70;
        ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.globalAlpha = 1;
        continue;
      }
      // 1 · the neon glow the bolt drags behind it
      ctx.globalAlpha = 0.30;
      ctx.strokeStyle = pal.main; ctx.lineWidth = 15;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
      // 2 · the body of the beam
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = pal.main; ctx.lineWidth = 5.6;
      ctx.beginPath(); ctx.moveTo(tx + ux * len * 0.10, ty + uy * len * 0.10);
      ctx.lineTo(x, y); ctx.stroke();
      // 3 · the white-hot core, and the head itself
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(tx + ux * len * 0.26, ty + uy * len * 0.26);
      ctx.lineTo(x, y); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.globalAlpha = 0.45;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = pal.main; ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* ==================================================== 🎲 GAMBLER — CHIPS & DIE
     Every chip on the floor is one object of the engine's own `st.chips`
     (engine.js chipsStep): the red-and-white DICE POKER CHIP the user picked —
     red base, 6 white edge blocks, black rim, inner dashed white ring — drawn
     at the engine's own radius (face 3 BIG / face 6 JACKPOT already doubled it
     in the engine), so the picture and the hitbox are one thing. An ARMED chip
     (dice activation live) wears a halo ring — gold, or pink-red on face 1
     (BUST, the self-homing face: it steers back at its caster and can hit
     only that caster) — and a homing chip its own trail identity: an ARMED
     chip leaves a smooth, tapered CURVED trail built from its recent-frame
     position history (`c._tr`, recorded by chipTrailTick) instead of a
     straight stick — gold #FDE047, or warning pink-red #FB7185 on face 1 —
     with a few small sparks shed along the way. While a homing chip
     (5 HOMING / 6 JACKPOT / 1 BUST) is armed, a rotating dashed LOCK-ON ring
     orbits its target: the enemy body / cells for 5·6 (gold), the caster
     itself for 1 BUST (pink-red). an unarmed chip is the plain 0-dmg chip. The die over the caster is read
     from b.ultT / b.diceVal / b.diceOn: it tumbles for `ultWind`, then shows
     the rolled face with the face's own name. Render only — nothing here ever
     writes an engine value. */
  var CHIP_RED = '#DC2626', CHIP_WHITE = '#F8FAFC', CHIP_INK = '#0a0c10';
  var CHIP_GOLD = '#FDE047', CHIP_PINK = '#FB7185';
  var CHIP_TRAIL_N = 16;
  var DIE_PIPS = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]]
  };

  function paintDiceChip(x, y, r, ang, armed, friendly) {
    ctx.save();
    ctx.translate(x, y);
    if (armed) {
      // the halo that says "this chip is LIVE now"
      var hr = r + Math.max(2.5, r * 0.24);
      ctx.beginPath(); ctx.arc(0, 0, hr, 0, Math.PI * 2);
      ctx.fillStyle = friendly ? 'rgba(251,113,133,.22)' : 'rgba(253,224,71,.20)';
      ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, hr, 0, Math.PI * 2);
      ctx.strokeStyle = friendly ? 'rgba(251,113,133,.95)' : 'rgba(253,224,71,.95)';
      ctx.lineWidth = Math.max(1.5, r * 0.13);
      ctx.stroke();
    }
    ctx.rotate(ang || 0);
    // red base
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = CHIP_RED; ctx.fill();
    // 6 white edge blocks (classic dice-chip rim)
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
    for (var i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate(i * Math.PI / 3);
      ctx.fillStyle = CHIP_WHITE;
      ctx.fillRect(-r * 0.22, -r - 1.5, r * 0.44, r * 0.36);
      ctx.restore();
    }
    ctx.restore();
    // outer black rim
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1.6, r * 0.20); ctx.strokeStyle = CHIP_INK; ctx.stroke();
    // clean solid center + inner dashed ring
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = CHIP_RED; ctx.fill();
    ctx.lineWidth = Math.max(1.1, r * 0.13); ctx.strokeStyle = CHIP_INK; ctx.stroke();
    ctx.save();
    ctx.setLineDash([Math.max(1.5, r * 0.18), Math.max(1.5, r * 0.18)]);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
    ctx.strokeStyle = CHIP_WHITE; ctx.lineWidth = Math.max(1.0, r * 0.11); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function chipTint(c) { return c && c.dice === 1 ? CHIP_PINK : CHIP_GOLD; }
  function chipTintRgb(c) { return (c && c.dice === 1) ? '251,113,133' : '253,224,71'; }

  // Render-only history tick: called once per update() after the engine step.
  // Each chip carries its own recent world positions (`_tr`, oldest -> newest,
  // capped at CHIP_TRAIL_N) so drawChips can stroke a smooth curve; armed
  // homing chips also shed small sparks along the way (Math.random, page-side
  // only — the engine's st.rng is never touched).
  function chipTrailTick(dt) {
    if (!S.st || !S.st.chips) return;
    var list = S.st.chips;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c._tr) c._tr = [];
      var tr = c._tr;
      var n = tr.length;
      if (!n || tr[n - 1][0] !== c.x || tr[n - 1][1] !== c.y) tr.push([c.x, c.y]);
      while (tr.length > CHIP_TRAIL_N) tr.shift();
      if (c.armed && c.homing) {
        var vm = Math.sqrt(c.vx * c.vx + c.vy * c.vy) || 1;
        var ux = c.vx / vm, uy = c.vy / vm;
        if (Math.random() < 0.14) {
          var spx = wx(c.x - ux * (c.r + 0.25)), spy = wy(c.y - uy * (c.r + 0.25));
          var sa = Math.random() * Math.PI * 2;
          var sv = 12 + Math.random() * 24;
          S.parts.push({ x: spx, y: spy,
                         vx: Math.cos(sa) * sv - ux * 12, vy: Math.sin(sa) * sv - uy * 12,
                         life: 0.16 + Math.random() * 0.20, max: 0.36,
                         col: chipTint(c), r: 1.0 + Math.random() * 1.3, st: 1 });
          if (S.parts.length > 210) S.parts.splice(0, S.parts.length - 210);
        }
      }
    }
  }

  // A smooth, tapered CURVED trail through the chip's recent positions: the
  // sample polyline is first rounded into a quadratic-midpoint spline (so a
  // homing turn reads as one smooth arc, not corners), then filled as a
  // ribbon whose width and alpha grow from the thin tail to the chip at the
  // head. A narrow bright core and a few glints sit on top.
  function drawChipTrail(c, rpx) {
    var tr = c._tr;
    var pts = [];
    if (tr && tr.length >= 2) {
      for (var t0 = 0; t0 < tr.length; t0++) pts.push([wx(tr[t0][0]), wy(tr[t0][1])]);
    } else {
      var vm = Math.sqrt(c.vx * c.vx + c.vy * c.vy) || 1;
      var ux = c.vx / vm, uy = c.vy / vm;
      var tl = Math.max(8, rpx * (c.homing ? 2.4 : 1.3));
      pts.push([wx(c.x) - ux * tl, wy(c.y) - uy * tl], [wx(c.x), wy(c.y)]);
    }
    var n = pts.length;
    if (n < 2) return;
    // sample a smooth quadratic-midpoint spline through the points
    var sm = [pts[0]];
    var cur = pts[0];
    var SUB = 4;
    for (var k = 1; k < n; k++) {
      var last = (k === n - 1);
      var endP = last ? pts[n - 1]
                      : [(pts[k][0] + pts[k + 1][0]) * 0.5, (pts[k][1] + pts[k + 1][1]) * 0.5];
      if (last) {
        for (var s1 = 1; s1 <= SUB; s1++) {
          var u = s1 / SUB;
          sm.push([cur[0] + (endP[0] - cur[0]) * u, cur[1] + (endP[1] - cur[1]) * u]);
        }
      } else {
        var ctrl = pts[k];
        for (var s2 = 1; s2 <= SUB; s2++) {
          var t = s2 / SUB, it = 1 - t;
          sm.push([it * it * cur[0] + 2 * it * t * ctrl[0] + t * t * endP[0],
                   it * it * cur[1] + 2 * it * t * ctrl[1] + t * t * endP[1]]);
        }
      }
      cur = endP;
    }
    var m = sm.length;
    if (m < 2) return;
    // tapered ribbon: half-width grows with the head fraction f
    var lp = [], rp = [];
    for (var i = 0; i < m; i++) {
      var a = sm[Math.max(0, i - 1)], b = sm[Math.min(m - 1, i + 1)];
      var dx = b[0] - a[0], dy = b[1] - a[1];
      var dl = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / dl, ny = dx / dl;
      var f = i / (m - 1);
      var hw = Math.max(0.6, rpx * (0.045 + 0.30 * Math.pow(f, 1.5)));
      lp.push([sm[i][0] + nx * hw, sm[i][1] + ny * hw]);
      rp.push([sm[i][0] - nx * hw, sm[i][1] - ny * hw]);
    }
    var rgb = chipTintRgb(c);
    var grad = ctx.createLinearGradient(sm[0][0], sm[0][1], sm[m - 1][0], sm[m - 1][1]);
    grad.addColorStop(0, 'rgba(' + rgb + ',0)');
    grad.addColorStop(0.40, 'rgba(' + rgb + ',0.14)');
    grad.addColorStop(0.80, 'rgba(' + rgb + ',0.38)');
    grad.addColorStop(1, 'rgba(' + rgb + ',0.60)');
    ctx.beginPath();
    ctx.moveTo(lp[0][0], lp[0][1]);
    for (var i1 = 1; i1 < m; i1++) ctx.lineTo(lp[i1][0], lp[i1][1]);
    for (var i2 = m - 1; i2 >= 0; i2--) ctx.lineTo(rp[i2][0], rp[i2][1]);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    // bright thin core running down the head half of the trail
    var h0 = Math.floor((m - 1) * 0.45);
    ctx.beginPath();
    ctx.moveTo(sm[h0][0], sm[h0][1]);
    for (var i3 = h0 + 1; i3 < m; i3++) ctx.lineTo(sm[i3][0], sm[i3][1]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.0, rpx * 0.085);
    ctx.strokeStyle = 'rgba(' + rgb + ',0.55)';
    ctx.stroke();
    // tiny glints along the head quarter of the trail
    for (var g = Math.max(1, m - 6); g < m; g += 2) {
      ctx.beginPath();
      ctx.arc(sm[g][0], sm[g][1], Math.max(0.7, rpx * 0.075), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + rgb + ',0.62)';
      ctx.fill();
    }
  }

  // Rotating dashed LOCK-ON ring around one homing target body/cell.
  function drawChipLockRing(t, tint) {
    var x = wx(t.x), y = wy(t.y);
    var r = Math.max(8, t.r * unitPx + 8.5);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(S.now * 1.9);
    ctx.strokeStyle = tint;
    ctx.lineWidth = Math.max(2.0, r * 0.085);
    ctx.setLineDash([Math.max(5, r * 0.36), Math.max(3.5, r * 0.24)]);
    ctx.lineDashOffset = -S.now * 26;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // four inward aim ticks orbiting with the ring
    ctx.lineWidth = Math.max(1.8, r * 0.075);
    for (var k = 0; k < 4; k++) {
      var a = k * Math.PI * 0.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 5), Math.sin(a) * (r + 5));
      ctx.lineTo(Math.cos(a) * (r - 3.5), Math.sin(a) * (r - 3.5));
      ctx.stroke();
    }
    // thin breathing inner ring
    ctx.globalAlpha = 0.34 + 0.26 * Math.sin(S.now * 13);
    ctx.lineWidth = Math.max(1.0, r * 0.05);
    ctx.beginPath(); ctx.arc(0, 0, Math.max(4, r - 5.5), 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // While homing chips are armed: 5 HOMING / 6 JACKPOT lock the enemy body
  // (or every living cell of a swarm) in gold; 1 BUST locks the caster itself
  // in warning pink-red. Read from the engine's own st.chips only.
  function drawChipLockOn() {
    var st = S.st;
    if (!st || !st.chips || !st.chips.length) return;
    var live = [], li0;
    for (li0 = 0; li0 < nSide(); li0++) live.push(0);
    for (var i = 0; i < st.chips.length; i++) {
      var c = st.chips[i];
      if (!c.armed || !c.homing) continue;
      if (c.dice === 1) live[c.side] |= 1;
      else if (c.dice === 5 || c.dice === 6) live[c.side] |= 2;
    }
    var anyLive = false;
    for (li0 = 0; li0 < nSide(); li0++) if (live[li0]) anyLive = true;
    if (!anyLive) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var s = 0; s < nSide(); s++) {
      if (!live[s]) continue;
      var b = st.b[s];
      if ((live[s] & 1) && b && b.hp > 0) drawChipLockRing(b, CHIP_PINK);
      if (live[s] & 2) {
        var e = foeBody(s);
        if (e && e.hp > 0) drawChipLockRing(e, CHIP_GOLD);
        if (e && e.id === 'clone') {
          for (var ci = 0; ci < st.clones.length; ci++) {
            var cl = st.clones[ci];
            if (cl.team === st.b[s].team || cl.dead || !(cl.hp > 0)) continue;
            drawChipLockRing(cl, CHIP_GOLD);
          }
        }
      }
    }
    ctx.restore();
  }

  function drawChips() {
    var cs = S.st && S.st.chips;
    if (!cs || !cs.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    var tt = S.st.t || 0;
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      var x = wx(c.x), y = wy(c.y);
      var rpx = Math.max(2.5, c.r * unitPx);
      if (c.armed) { tfxOn(c.side); drawChipTrail(c, rpx); tfxOff(); }
      paintDiceChip(x, y, rpx, c.ang + tt * 5.0, c.armed, c.friendly);
    }
    ctx.restore();
  }

  function paintDie(x, y, size, face, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    if (alpha !== undefined) ctx.globalAlpha *= alpha;
    var hs = size / 2, rad = Math.max(2.4, size * 0.16);
    awRR(-hs, -hs, size, size, rad);
    ctx.fillStyle = '#F8FAFC'; ctx.fill();
    ctx.lineWidth = Math.max(2.2, size * 0.085);
    ctx.strokeStyle = CHIP_INK; ctx.lineJoin = 'round'; ctx.stroke();
    var pips = DIE_PIPS[face] || DIE_PIPS[1];
    var px = hs * 0.50, py = hs * 0.50, pr = Math.max(1.5, size * 0.092);
    for (var i = 0; i < pips.length; i++) {
      ctx.beginPath();
      ctx.arc(pips[i][0] * px, pips[i][1] * py, pr, 0, Math.PI * 2);
      ctx.fillStyle = (face === 1 && pips.length === 1) ? '#DC2626' : CHIP_INK;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDiceFx() {
    if (!S.st) return;
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side], ch = b.ch;
      tfxOn(side);
      if (!ch || ch.id !== 'gambler' || !(b.hp > 0)) continue;
      if (!(b.ultAct > 0) || ch.ultKind !== 'dice') continue;
      var wind = ch.ultWind || 0;
      var rolling = b.ultT < wind;
      var r = b.r * unitPx;
      var cx = wx(b.x), cy = wy(b.y);
      var size = 58;
      // the die floats ABOVE the ball with its name tag; against the top wall
      // it stands BESIDE the ball instead (never on top of its face)
      var dxDes = cx, dyDes = cy - r - size * 1.05;
      if (dyDes < AR.y + size * 0.62 + 4) {
        dyDes = cy;
        dxDes = cx - r - size * 0.62 - 10;
        if (dxDes < AR.x + size * 0.62 + 2) dxDes = cx + r + size * 0.62 + 10;
      }
      var dx = Math.min(Math.max(AR.x + size * 0.62, dxDes), AR.x + AR.s - size * 0.62);
      var dy = Math.min(Math.max(AR.y + size * 0.62, dyDes), AR.y + AR.s - 74);
      var face, rot, pop = 1, alpha = 1;
      if (rolling) {
        face = 1 + (Math.floor(S.now * 20 + side * 2) % 6);
        rot = (S.now * 9.5 * (side ? -1 : 1)) % (Math.PI * 2);
      } else {
        face = b.diceVal || 1;
        var since = Math.max(0, b.ultT - wind);
        pop = 1 + 0.55 * Math.exp(-since * 11);
        rot = Math.sin(S.now * 19) * 0.06 * Math.exp(-since * 9);
        alpha = Math.min(1, Math.max(0.15, b.ultAct / 0.25));
      }
      var tag = rolling ? 'ROLLING…' : (face + ' · ' + (DICE_NAME[face] || ''));
      var col = (face === 1 && !rolling) ? '#FB7185' : '#FDE047';
      // v23.1.1 — the die is weapon/object ART: draw it with the tint scope
      // OFF so a BLACK team's die keeps its white face and black pips
      var tfSave = TFX; TFX = -1;
      paintDie(dx, dy, size * pop, face, rot, alpha);
      TFX = tfSave;
      var tagCol = (team2v2() && ((side | 0) < 2)) ? '#CBD5E1' : col;   // v23.2.0 — BLACK tag = silver-white rim
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 20px "Barlow Condensed","Pretendard",sans-serif';
      var tw = ctx.measureText(tag).width;
      var ty = dy + size * 0.62 + 13;
      awRR(dx - tw / 2 - 10, ty - 11, tw + 20, 22, 6);
      ctx.fillStyle = 'rgba(6,9,15,.82)'; ctx.fill();
      ctx.strokeStyle = tagCol; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = tagCol;
      ctx.fillText(tag, dx, ty + 0.5);
      ctx.restore();
    }
    tfxOff();
  }

  /* ==================================================== 🐂 MATADOR — MUELETA & EL TORO!
     The engine owns every matador rule (engine.js: matSwing / matSweep /
     capeStep / toroStep). The page only READS what it already decided:
       · THE MUELETA — the square crimson cloth is the engine's own Verlet
         chain (b.cape, the hand-pinned nodes capeStep integrates on the fixed
         step), painted here in the confirmed 1안 "classic square muleta"
         language: square mitered ends, 5 tone bands across the width
         (#FF6B7A highlight → #EF4353 → #9E1224 shade), crease lines and the
         thick ink outline. The hit fan matSweep walks is the same trapezoid.
       · THE BULL — b.toroOn / b.toroX/Y / b.toroAng are the live charge; the
         page paints the confirmed 3안 neo-cartoon bull (big horns, red eyes,
         gold nose ring, 2–3 flat tones, thick ink) at that point with speed
         lines trailing behind it. Nothing here writes an engine value.
       · OLÉ! — the 90 % graze pop, gold (#F5C542), and the 10 % self-hit is
         the same `ult` damage event with s === v (matadorBurst).
     ====================================================================== */
  function matSwingFx(e) {
    var wnd = e.wind === undefined ? 0.12 : e.wind;
    var durr = e.dur === undefined ? 0.20 : e.dur;
    S.matSwings.push({ x: e.x, y: e.y, s: e.s, a0: e.a0, a1: e.a1, dir: e.dir || 1,
                       aim: e.a, r: e.r || 13.4, t: 0, wind: wnd, dur: durr,
                       arc: e.arc || 1.75, life: wnd + durr + 0.22, whooshed: false });
    if (S.matSwings.length > 6) S.matSwings.shift();
  }

  // 🐂 the 90 % — the horns grazed past: a gold ring, a little spark and the
  // OLÉ! word (drawMatFx); no sound yet (the spec leaves the voice for later)
  function oleFx(e) {
    tfxOn(e.s);
    S.matOles.push({ x: e.x, y: e.y, s: e.s, t: 0, life: 0.66, a: e.a, d: e.d });
    if (S.matOles.length > 4) S.matOles.shift();
    ring(e.x, e.y, '#F5C542', 4.2);
    ring(e.x, e.y, '#FFFBEB', 1.8);
    spark(wx(e.x), wy(e.y), 10, '#F5C542', 160);
    tfxOff();
  }

  // 🐂 EL TORO! breaks out of the wall BEHIND the opponent (e.sx / e.sy is that
  // wall, 2026-12-21 reversal) and charges back at the matador along e.a: its
  // charge clip starts HELD and LOOPED (0.43 s gapless hoof gallop, closed the
  // frame the engine's toroOn ends — toroSndStep), dust and a hard kick down
  // the charge line
  function toroFireFx(e) {
    tfxOn(e.s);
    var side = e.s;
    if (S.toroSnd[side]) { sfxStop(S.toroSnd[side], 0.05); S.toroSnd[side] = null; }
    S.toroSnd[side] = sfxHold('matador_bull', 0, true);
    var ux = Math.cos(e.a || 0), uy = Math.sin(e.a || 0);
    var sx = wx(e.sx), sy = wy(e.sy);
    sparkCone(sx, sy, ux, uy, 12, '#E7D9C4', 170, 1.5);
    ring(e.sx, e.sy, '#F5C542', 3.2);
    ring(e.sx, e.sy, '#EF4353', 5.6);
    punch(ux, uy, 16);
    fineShake(2.2);
    S.flash = Math.min(0.6, S.flash + 0.10);
    zoomPunch(sx, sy, ZP_NORMAL);          // 🎥 the wall the bull broke out of
    tfxOff();
  }

  // every frame: the bull's gallop clip rides the engine's own toroOn — the
  // moment the bull leaves the floor (or its caster dies, or the match ends)
  // the held clip is faded out on that very frame
  function toroSndStep() {
    var fighting = !!(S.st && !S.st.over && S.phase === 'fight');
    for (var s = 0; s < nSide(); s++) {
      var h = S.toroSnd[s];
      if (!h) continue;
      var b = S.st && S.st.b ? S.st.b[s] : null;
      var live = !!(fighting && b && b.ch && b.ch.id === 'matador' && b.hp > 0 && b.toroOn);
      if (!live) { sfxStop(h, 0.06); S.toroSnd[s] = null; }
    }
  }

  // ♜ every frame: the CROSS SLAM landing take is the user's final pick —
  // 1.80 s full + 0.20 s fade-out = 2.00 s total. It is NOT tied to the cast
  // any more (ultAct is ignored: a 0.40 s linger would cut it at ~0.57 s);
  // only a death, the match end or a page reset stops it at once.
  function rkSlamSndStep() {
    var fighting = !!(S.st && !S.st.over && S.phase === 'fight');
    for (var s = 0; s < nSide(); s++) {
      var h = S.rkSlamSnd[s];
      if (!h) continue;
      var b = S.st && S.st.b ? S.st.b[s] : null;
      var live = !!(fighting && b && b.ch && b.ch.id === 'rook' && b.hp > 0);
      if (!live) { sfxStop(h, 0.06); S.rkSlamSnd[s] = null; }
      else if (S.now - S.rkSlamSndT[s] >= 1.80) { sfxStop(h, 0.20); S.rkSlamSnd[s] = null; }   // 2.00 s total: 1.80 s full + 0.20 s fade-out
    }
  }

  // ⏳ every frame: the TIME FREEZE tick loop (ult_chronos_tick) is HELD from
  // the cast frame for the field's 2.00 s — 1.80 s full + 0.20 s fade-out =
  // 2.00 s total, the CROSS SLAM rule above. The confirmed take is 3.963 s
  // (ticks at 0.04 / 1.04 / 2.04 / 3.04 s), so closing it on the 2.00 s
  // fence finishes it before the 3rd tick; a death, the match end or a
  // reset fades it at once.
  function tfSndStep() {
    var fighting = !!(S.st && !S.st.over && S.phase === 'fight');
    for (var s = 0; s < nSide(); s++) {
      var h = S.tfTickSnd[s];
      if (!h) continue;
      var b = S.st && S.st.b ? S.st.b[s] : null;
      var live = !!(fighting && b && b.ch && b.ch.id === 'chronos' && b.hp > 0);
      if (!live) { sfxStop(h, 0.06); S.tfTickSnd[s] = null; }
      else if (S.now - S.tfTickSndT[s] >= 1.80) { sfxStop(h, 0.20); S.tfTickSnd[s] = null; }   // 2.00 s total: 1.80 s full + 0.20 s fade-out
    }
  }

  // 🪐 SATURN — one RING SHRED tick landed: the cut record the renderer draws
  // (drawSaturnTicks), a crisp gold/white pop at the bite and the victim's own
  // hit flash (recoilHit → squash + white flash, plus the 0.10 s gold pulse in
  // the renderer). 2026-12-25 (김연후 님: 「피격 이펙트가 없어서 밋밋해」): the
  // tick used to be four dots and three shavings. It is now a real hit beat —
  // still NO hit-stop and no camera kick (a tick lands every 0.17 s, so the
  // clock must not stutter), just the pop the eye needs to count every bite.
  // Presentation only: the engine's event is read, never written.
  var SAT_TICK_FLASH = 0.10;        // s: the victim flash pulse on each tick
  function satRingTickFx(e) {
    tfxOn(e.s);
    var rec = S.satTicks;
    var vside = (e.v !== undefined) ? e.v : foeIdx(e.s);
    rec.push({ x: e.x, y: e.y, a: e.a || 0, t: S.now, side: vside, sside: e.s });
    if (rec.length > 32) rec.shift();
    var px = wx(e.x), py = wy(e.y);
    var ca = Math.cos(e.a || 0), sa = Math.sin(e.a || 0);
    var nx = -ca, ny = -sa;                 // contact -> victim centre (away from the saturn)

    // ① the victim answers: press + the shared white hit flash (recoilHit /
    // recoilFlash), a touch lighter than an ordinary blow — a tick is a bite,
    // not a hammer. A CLONE cell carries its own _rc, the same way hitFeel
    // stamps a struck cell.
    var vb = S.st && S.st.b ? S.st.b[vside] : null;
    var vcell = (vb && (vb.id === 'clone' || (vb.ch && vb.ch.id === 'clone'))) ? struckCell(e) : null;
    if (vcell) {
      vcell._rc = vcell._rc || { t: -9, nx: 1, ny: 0, mag: 0 };
      vcell._rc.t = S.now; vcell._rc.nx = nx; vcell._rc.ny = ny;
      vcell._rc.mag = Math.max(0.115, vcell._rc.mag * 0.55);
    } else if (vb) {
      recoilHit(vside, { x: nx, y: ny }, 0.115);
    }

    // ② the pop: a white-hot + sand-gold ring at the bite point, the
    // arena-clipped contact shockwave, and (in drawSaturnTicks) the body-sized
    // gold/white shock rings that open off the victim's rim
    ring(e.x, e.y, '#FFF8E6', 3.5);
    ring(e.x, e.y, '#F8E0A6', 6.5);
    impactRing(e.x, e.y, nx, ny, '#F8E0A6', false);

    // ③ the shavings, boosted: a gold burst off the body + a white-hot cone
    // thrown toward the ring that bit it
    spark(px, py, 10, '#F8E0A6', 200);
    spark(px, py, 5, '#FFF8E6', 140);
    sparkCone(px + ca * 30, py + sa * 30, ca, sa, 6, '#FFF8E6', 240, 0.85);
    tfxOff();
  }

  // 🪐 SATURN v13 (2026-12-26) — SUPERNOVA. The reworked SINGULARITY ends its
  // accretion pull with ONE radial blow and pushes `{k:'satnova', x, y, s, c,
  // d, r: burstR}` on that frame (the `ult` blow events ride the same frame);
  // the engine then fades `b.satBurst` 1 -> 0 over `ultLinger` 0.35 s.
  // The page answers with its own light storm (drawSatNovas /
  // drawSatBurstGlow):
  //   ① a deep-violet + white-gold radial shockwave, TWO rings, opening to
  //      burstR (20 u ≈ 191 design px — the radius the blow tested)
  //   ② a white-gold core flash at the blast centre + the arena's accent
  //   ③ ring-shard sparks thrown outward — the torn rim of the black hole
  //   ④ the HEAVY zoom punch, a short buzz and a 0.13 s stop (v14 — 8 frames
  //      at 60 fps: the supernova lands with real weight; page-side only)
  // Everything below is additive gradient / stroke light, NO shadowBlur (the
  // page's iOS WebKit rule — the same as every other SATURN layer).
  // Presentation only: the engine's event is read, never written.
  var SAT_NOVA_LIFE = 0.72;             // s: how long the shock rings + shards live
  var SAT_NOVA_VIOLET = '150,96,255';   // #9660FF — the violet arm
  var SAT_NOVA_DEEP   = '109,59,181';   // #6D3BB5 — the deep violet
  function satNovaFx(e) {
    tfxOn(e.s);
    var b = S.st && S.st.b ? S.st.b[e.s] : null;
    var br = e.r || (b && b.ch && b.ch.burstR) || 20;
    var R = br * unitPx;
    var cx = wx(e.x), cy = wy(e.y);
    // ① the record: centre, the radius the blow tested, its clock and the rim
    //    shards (angles fixed at the blast, speeds rolled with Math.random —
    //    page-side only, exactly like spark())
    var shards = [];
    var nSh = 30;
    for (var i = 0; i < nSh; i++) {
      var a = (i / nSh) * Math.PI * 2 + (Math.random() - 0.5) * 0.30;
      shards.push({
        a: a, sp: R * (0.95 + Math.random() * 0.70),
        len: 9 + Math.random() * 18, w: 1.6 + Math.random() * 2.4,
        r0: R * (0.10 + Math.random() * 0.16),
        life: 0.34 + Math.random() * 0.38,
        tone: i % 3
      });
    }
    S.satNovas.push({ x: e.x, y: e.y, cx: cx, cy: cy, R: R, t0: S.now,
                      side: e.s, hit: e.d || 0, shards: shards });
    if (S.satNovas.length > 4) S.satNovas.shift();
    // ② the screen answers: the white-gold flash + the 1-2 frame accent
    S.flash = Math.min(0.82, S.flash + 0.34);
    S.hitFlash = Math.max(S.hitFlash, 0.95);
    // ③ camera: the HEAVY zoom punch at the blast and the short fine buzz
    zoomPunch(cx, cy, ZP_HEAVY);
    fineShake(3.3);
    S.freeze = Math.max(S.freeze, 0.13);   // 🪐 v14 hit-stop: 0.13 s (7-9 frames at 60 fps, was 0.045)
    // ④ the shared kit: white-gold core sparks + violet embers + two rings
    spark(cx, cy, 24, '#FFF8E6', 380);
    spark(cx, cy, 18, '#F8E0A6', 320);
    spark(cx, cy, 14, '#9660FF', 290);
    spark(cx, cy, 8, '#6D3BB5', 230);
    ring(e.x, e.y, '#FFF8E6', 5.5);
    ring(e.x, e.y, '#C9A6FF', 8.5);
    // ⑤ one-shot voice: the generic blast clip (the saturn_pull loop fades out
    //    on its own when the cast clock ends — see satSndStep)
    playSfx('boom', { x: e.x, y: e.y });
    tfxOff();
  }

  // 🪐 every frame: the two held SATURN clips ride the engine's own state.
  //   · `saturn_ring` — the RING SHRED force-field hum, a LOOP held while the
  //     ring is biting (b.satRingOn) and faded out the frame the foe steps out
  //   · `saturn_pull` — the GRAVITY PULL vortex swirl, started held at the
  //     cast frame (ultCast) and faded out when the cast ends
  function satSndStep() {
    var fighting = !!(S.st && !S.st.over && S.phase === 'fight');
    for (var s = 0; s < nSide(); s++) {
      var b = S.st && S.st.b ? S.st.b[s] : null;
      var isSat = !!(fighting && b && b.ch && b.ch.id === 'saturn' && b.hp > 0);
      var hr = S.satRingSnd[s];
      var ron = !!(isSat && b.satRingOn);
      if (ron && !hr) S.satRingSnd[s] = sfxHold('saturn_ring', 0, true);
      else if (!ron && hr) { sfxStop(hr, 0.10); S.satRingSnd[s] = null; }
      var hp = S.satPullSnd[s];
      var pon = !!(isSat && b.ultAct > 0 && b.ch.ultKind === 'gravity');
      if (!pon && hp) { sfxStop(hp, 0.22); S.satPullSnd[s] = null; }
    }
  }

  // 🐂 EL TORO!'s blow — or the 10 % self-hit (e.s === e.v) — lands with the
  // very storm HAMMER's THUNDER SMASH owns: wide concentric rings, a hard white
  // cone and a crimson/gold return, a cut mark, the deepest flash + hit-stop
  // (0.52 s: 쩌저적 → 쾅 — `crack` now, `boom` when the freeze lifts via
  // S.boomArm) and the heaviest camera kick. hit_hammer rang from hitFeel.
  function matadorBurst(e) {
    tfxOn(e.s);
    var n = hitNormal(e), x = wx(e.x), y = wy(e.y);
    var pal = ultCol('matador', e.s);
    var i;
    for (i = 0; i < 4; i++) ring(e.x, e.y, i === 0 ? '#FFFFFF' : (i === 1 ? pal.hot : pal.a), 4 + i * 4.6);
    impactRing(e.x, e.y, n.x, n.y, pal.b, true);
    impactRing(e.x, e.y, -n.y, n.x, pal.a, true);
    sparkCone(x, y, n.x, n.y, 30, '#ffffff', 370, 1.9);
    sparkCone(x, y, -n.x, -n.y, 16, pal.b, 260, 2.4);
    spark(x, y, 24, pal.a, 280);
    spark(x, y, 14, pal.hot, 310);
    cutMark(e, '#FFF8E4', 195, 1.35);
    S.flash = Math.min(1, S.flash + 0.34);
    S.hitFlash = 1;
    S.freeze = Math.max(S.freeze, 0.52);   // 0.484 s crack + beat before boom
    S.boomArm = true;
    playSfx('crack');
    punch(n.x, n.y, 24);
    fineShake(3.0);
    zoomPunch(x, y, ZP_HEAVY);
    tfxOff();
  }

  // 🧣 THE MUELETA — painted from the engine's own Verlet nodes (b.cape). The
  // cloth is a square ribbon: at every node the tangent gives the across
  // direction, the half width runs w0 → w1 (the same numbers the hit trapezoid
  // uses), and five tone bands fill it from the lit edge to the deep shade.
  function drawMatadorFront() {
    if (!S.st) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!b || b.ch.id !== 'matador' || !(b.hp > 0)) continue;
      var cp = b.cape;
      if (!cp || !cp.pts || cp.pts.length < 3) continue;
      var pts = cp.pts, n = pts.length - 1;
      var sh = b.ch.shape || {};
      var w0 = (sh.w0 === undefined ? 2.3 : sh.w0) * unitPx;
      var w1 = (sh.w1 === undefined ? (sh.w0 === undefined ? 2.3 : sh.w0) : sh.w1) * unitPx;
      var mir = (P[side] === MIRROR);
      var tone = mir
        ? ['#FFC4CD', '#F59DAA', '#D96B7A', '#A94A5B', '#6E2632']
        : ['#FF6B7A', '#F85E70', '#EF4353', '#C23043', '#9E1224'];
      // keep the lit edge up: one sign for the whole cloth (the middle tangent)
      var mdx = pts[n].x - pts[0].x, mdy = pts[n].y - pts[0].y;
      var sgn = (-mdy) >= 0 ? 1 : -1;
      if (Math.abs(mdx) < 1e-6 && Math.abs(mdy) < 1e-6) sgn = 1;
      var top = [], bot = [];
      for (var i = 0; i <= n; i++) {
        var p = pts[i];
        var q0 = pts[Math.max(0, i - 1)], q1 = pts[Math.min(n, i + 1)];
        var dx = q1.x - q0.x, dy = q1.y - q0.y;
        var dl = Math.sqrt(dx * dx + dy * dy) || 1e-6;
        var nx = (-dy / dl) * sgn, ny = (dx / dl) * sgn;
        var u = i / n;
        var hw = w0 + (w1 - w0) * u;
        var mx = wx(p.x), my = wy(p.y);
        top.push([mx + nx * hw, my + ny * hw]);
        bot.push([mx - nx * hw, my - ny * hw]);
      }
      var rpx = b.r * unitPx;
      function matBand(f0, f1) {
        ctx.beginPath();
        for (var j = 0; j <= n; j++) {
          var tx = bot[j][0] + (top[j][0] - bot[j][0]) * f0;
          var ty = bot[j][1] + (top[j][1] - bot[j][1]) * f0;
          if (j === 0) ctx.moveTo(tx, ty); else ctx.lineTo(tx, ty);
        }
        for (var j2 = n; j2 >= 0; j2--) {
          var bx = bot[j2][0] + (top[j2][0] - bot[j2][0]) * f1;
          var by = bot[j2][1] + (top[j2][1] - bot[j2][1]) * f1;
          ctx.lineTo(bx, by);
        }
        ctx.closePath();
      }
      // base fill, then the tone bands across the width (bottom → top)
      matBand(0, 1); ctx.fillStyle = tone[2]; ctx.fill();
      ctx.fillStyle = tone[4]; matBand(0.00, 0.19); ctx.fill();
      ctx.fillStyle = tone[3]; matBand(0.19, 0.41); ctx.fill();
      ctx.fillStyle = tone[2]; matBand(0.41, 0.72); ctx.fill();
      ctx.fillStyle = tone[1]; matBand(0.72, 0.88); ctx.fill();
      ctx.fillStyle = tone[0]; matBand(0.88, 1.00); ctx.fill();
      // the lit top edge and the dark hem
      ctx.fillStyle = 'rgba(255,255,255,.16)'; matBand(0.94, 1.00); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.18)'; matBand(0.00, 0.07); ctx.fill();
      // the two crease lines along the cloth
      ctx.lineCap = 'round';
      for (var ci = 0; ci < 2; ci++) {
        var cf = ci === 0 ? 0.66 : 0.30;
        ctx.beginPath();
        for (var k = 0; k <= n; k++) {
          var px2 = bot[k][0] + (top[k][0] - bot[k][0]) * cf;
          var py2 = bot[k][1] + (top[k][1] - bot[k][1]) * cf;
          if (k === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
        }
        ctx.strokeStyle = 'rgba(10,12,16,' + (ci === 0 ? '0.30' : '0.24') + ')';
        ctx.lineWidth = Math.max(1.5, rpx * 0.066);
        ctx.stroke();
      }
      // the ink outline, square mitered corners
      ctx.beginPath();
      ctx.moveTo(top[0][0], top[0][1]);
      for (var a1 = 1; a1 <= n; a1++) ctx.lineTo(top[a1][0], top[a1][1]);
      for (var b1 = n; b1 >= 0; b1--) ctx.lineTo(bot[b1][0], bot[b1][1]);
      ctx.closePath();
      ctx.lineJoin = 'miter';
      ctx.miterLimit = 5;
      ctx.lineWidth = Math.max(3.4, rpx * 0.105);
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 🦬 THE CONFIRMED 3안 BULL — neo-cartoon minimal (head + shoulders, no legs
  // or tail), drawn in its own local units (head radius 41): 2–3 flat tones,
  // the biggest ink outline in the game, two huge horns, red eyes and the gold
  // nose ring. Straight from the approved bull sheet (drawBullNeo).
  function drawBullNeo() {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.rotate(-0.05);
    var HEAD = '#3A3F55', HEAD_HI = '#4E5472', SHO = '#23252F', MUZ = '#5A6078', GOLD = '#F5C542', EYE = '#FF3B4E';
    // the shoulder mass
    ctx.beginPath();
    ctx.moveTo(-62, 62);
    ctx.quadraticCurveTo(-70, 30, -46, 12);
    ctx.quadraticCurveTo(-24, 1, 2, 1);
    ctx.quadraticCurveTo(30, 1, 48, 14);
    ctx.quadraticCurveTo(70, 32, 62, 62);
    ctx.closePath();
    ctx.fillStyle = SHO; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 9.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-52, 32); ctx.quadraticCurveTo(-30, 16, 4, 16);
    ctx.quadraticCurveTo(34, 16, 54, 32);
    ctx.strokeStyle = 'rgba(110,120,150,0.42)'; ctx.lineWidth = 8; ctx.stroke();
    // the left horn (thick crescent, the bigger one)
    ctx.beginPath();
    ctx.moveTo(-34, -6);
    ctx.quadraticCurveTo(-66, -10, -90, -64);
    ctx.quadraticCurveTo(-44, -58, -6, -46);
    ctx.closePath();
    var hl = ctx.createLinearGradient(-30, -20, -86, -64);
    hl.addColorStop(0, '#E8B334'); hl.addColorStop(0.45, '#FFE9B0'); hl.addColorStop(1, '#FFFBF0');
    ctx.fillStyle = hl; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
    // the right horn (3/4 perspective, a little smaller)
    ctx.beginPath();
    ctx.moveTo(32, -6);
    ctx.quadraticCurveTo(56, -10, 78, -60);
    ctx.quadraticCurveTo(48, -52, 24, -36);
    ctx.closePath();
    var hr = ctx.createLinearGradient(36, -20, 74, -60);
    hr.addColorStop(0, '#E8B334'); hr.addColorStop(0.45, '#FFE9B0'); hr.addColorStop(1, '#FFFBF0');
    ctx.fillStyle = hr; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
    // the head — a big circle in two flat tones
    ctx.beginPath(); ctx.arc(4, -2, 41, 0, Math.PI * 2);
    ctx.fillStyle = HEAD; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.beginPath(); ctx.arc(4, -2, 41, Math.PI, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = HEAD_HI; ctx.fill();
    ctx.beginPath(); ctx.ellipse(-12, -25, 13, 5, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(4, -2, 41, 0, Math.PI * 2);
    ctx.strokeStyle = INK; ctx.lineWidth = 9.5; ctx.stroke();
    // the eyes — big, angry, red
    var eyes = [[-16, -6, -0.20], [22, -8, 0.20]];
    for (var ei = 0; ei < 2; ei++) {
      var ex = eyes[ei][0], ey = eyes[ei][1], er = eyes[ei][2];
      ctx.beginPath(); ctx.ellipse(ex, ey, 12, 7.5, er, 0, Math.PI * 2);
      ctx.fillStyle = EYE; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(ex - 3, ey - 2, 2.2, 0, Math.PI * 2); ctx.fillStyle = '#FFE4E6'; ctx.fill();
    }
    // the brows
    ctx.strokeStyle = INK; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-34, -22); ctx.lineTo(-5, -17); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(11, -19); ctx.lineTo(38, -25); ctx.stroke();
    // the muzzle
    ctx.beginPath(); ctx.ellipse(6, 21, 27, 17, 0, 0, Math.PI * 2);
    ctx.fillStyle = MUZ; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 7.5; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(2, 14, 18, 7, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fill();
    // the nostrils
    var ns = [[-3, 17, -0.15], [17, 17, 0.15]];
    for (var ni = 0; ni < 2; ni++) {
      ctx.beginPath(); ctx.ellipse(ns[ni][0], ns[ni][1], 4.4, 6.0, ns[ni][2], 0, Math.PI * 2);
      ctx.fillStyle = INK; ctx.fill();
    }
    // the gold nose ring (the impact point)
    ctx.beginPath(); ctx.arc(6, 32, 11, 0, Math.PI * 2);
    ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.stroke();
    ctx.beginPath(); ctx.arc(6, 32, 11, 0, Math.PI * 2);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 6.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(6, 32, 11, -2.4, -1.3);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();
    // the two snort puffs
    ctx.beginPath(); ctx.arc(44, 14, 3.8, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.fill();
    ctx.beginPath(); ctx.arc(54, 6, 3.0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.30)'; ctx.fill();
  }

  // 🦬 THE BULL ON THE FLOOR — read straight off the engine's toro state
  function drawToroBull() {
    if (!S.st) return;
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!b || b.ch.id !== 'matador' || !b.toroOn || !(b.hp > 0)) continue;
      var ang = b.toroAng || 0;
      var ux = Math.cos(ang), uy = Math.sin(ang);
      var cx = wx(b.toroX), cy = wy(b.toroY);
      var rB = (b.ch.toroR === undefined ? 4.5 : b.ch.toroR) * unitPx;
      var sc = rB / 44;                    // head (local r 41) ≒ the hit circle
      var fade = 1;
      if (b.toroHit) fade = Math.min(1, Math.max(0, b.ultAct || 0) / 0.10);
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      // the speed lines behind it (under the beast)
      ctx.lineCap = 'round';
      for (var k = 0; k < 6; k++) {
        var lat = (k - 2.5) * rB * 0.30;
        var ph = (S.now * 7.0 + k * 1.7) % 1;
        var len = rB * (1.15 + 0.70 * (((k * 37) % 5) / 5)) * (0.55 + 0.45 * ph);
        var bx = cx - ux * (rB * (1.15 + 0.5 * ph)) - uy * lat;
        var by = cy - uy * (rB * (1.15 + 0.5 * ph)) + ux * lat;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - ux * len, by - uy * len);
        ctx.strokeStyle = 'rgba(255,236,212,' + (0.30 * (1 - ph) * fade).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.6, rB * 0.055);
        ctx.stroke();
      }
      ctx.globalAlpha = fade;
      ctx.translate(cx, cy);
      // the sheet's bull is front-on: it stays upright like every ball, and it
      // is mirrored to face the side it is charging toward
      if (ux < -0.12) ctx.scale(-1, 1);
      ctx.scale(sc, sc);
      drawBullNeo();
      ctx.restore();
    }
  }

  // 🐂 EL TORO!'s telegraph (the planted wind-up's dashed charge line) + the
  // muleta's crimson sweep smear and the OLÉ! pop. Clipped to the mat.
  function drawMatFx() {
    if (!S.st) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    // ① the wind-up telegraph — a dashed gold line down the locked charge line
    for (var s2 = 0; s2 < nSide(); s2++) {
      var b2 = S.st.b[s2];
      tfxOn(s2);
      if (!b2 || b2.ch.id !== 'matador' || !(b2.hp > 0)) continue;
      if (!(b2.ultAct > 0) || b2.ch.ultKind !== 'toro' || b2.toroFire) continue;
      var wnd2 = b2.ch.ultWind || 0;
      var k2 = Math.min(1, (b2.ultT || 0) / Math.max(0.001, wnd2));
      var a2 = b2.toroAim || 0;
      var ux2 = Math.cos(a2), uy2 = Math.sin(a2);
      var cx2 = wx(b2.x), cy2 = wy(b2.y);
      var dF = rimDist(cx2, cy2, ux2, uy2), dB = rimDist(cx2, cy2, -ux2, -uy2);
      ctx.save();
      ctx.setLineDash([14, 10]);
      // the dashes crawl FROM the wall behind the opponent TOWARD the matador
      // (the charge's own direction — 2026-12-21 reversal; the path is drawn
      // from the wall behind the matador to the wall behind the opponent, so
      // a positive offset moves the pattern toward the path's start)
      ctx.lineDashOffset = S.now * 70;
      ctx.strokeStyle = 'rgba(245,197,66,' + (0.18 + 0.50 * k2).toFixed(3) + ')';
      ctx.lineWidth = 3 + 2.5 * k2;
      ctx.beginPath();
      ctx.moveTo(cx2 - ux2 * dB, cy2 - uy2 * dB);
      ctx.lineTo(cx2 + ux2 * dF, cy2 + uy2 * dF);
      ctx.stroke();
      ctx.restore();
    }
    // ② the muleta's sweep — a thin crimson band along the arc the engine tested
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = 0; i < S.matSwings.length; i++) {
      var m = S.matSwings[i];
      tfxOn(m.s);
      fxGCO(m.s);          // v23.1.1 — BLACK ink (source-over) / SILVER light (lighter)
      var delta = (m.dir || 1) * (m.arc || 1.75);
      var fT = m.t - m.wind;
      if (fT < 0) continue;
      var p = Math.min(1, fT / m.dur);
      if (p <= 0) continue;
      var fade = fT < m.dur ? 1 : Math.max(0, 1 - (fT - m.dur) / Math.max(0.001, m.life - m.wind - m.dur));
      if (fade <= 0.01) continue;
      var cx = wx(m.x), cy = wy(m.y);
      var R = m.r * unitPx;
      var ccw = delta < 0;
      var aNow = m.a0 + delta * p;
      var swept = delta * p;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.98, m.a0, aNow, ccw);
      ctx.arc(cx, cy, R * 0.34, aNow, m.a0, !ccw);
      ctx.closePath();
      var g = ctx.createRadialGradient(cx, cy, R * 0.34, cx, cy, R * 0.98);
      g.addColorStop(0.00, 'rgba(239,67,83,0)');
      g.addColorStop(0.50, 'rgba(239,67,83,' + (0.26 * fade).toFixed(3) + ')');
      g.addColorStop(0.86, 'rgba(255,107,122,' + (0.46 * fade).toFixed(3) + ')');
      g.addColorStop(1.00, 'rgba(255,107,122,0)');
      ctx.fillStyle = g;
      ctx.fill();
      // (2026-12-21) the bright cream outer tip line was removed at the user's
      // request — the crimson radial smear alone carries the sweep.
    }
    ctx.globalCompositeOperation = 'source-over';
    // ③ OLÉ! — the gold word popping off the matador who slipped the horns
    for (var j = 0; j < S.matOles.length; j++) {
      var o = S.matOles[j];
      tfxOn(o.s);
      var kk = o.t / o.life;
      if (kk >= 1) continue;
      var pop = 1 - Math.pow(1 - Math.min(1, o.t / 0.16), 3);
      var al = kk < 0.72 ? 1 : Math.max(0, 1 - (kk - 0.72) / 0.28);
      var ox = wx(o.x), oy = wy(o.y);
      ctx.save();
      ctx.globalAlpha = al;
      ctx.translate(ox, oy - 34 - 44 * pop);
      ctx.rotate(-0.12 + 0.05 * Math.sin(o.t * 20));
      var fs = 60 * (0.7 + 0.3 * pop);
      ctx.font = '900 ' + fs.toFixed(1) + 'px "Barlow Condensed","Pretendard",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(10,12,16,.92)';
      ctx.lineWidth = 9;
      ctx.strokeText('OLÉ!', 0, 0);
      // v23.1.1 — BLACK 2v2: steel lettering (a dark ink fill would vanish on the mat)
      ctx.fillStyle = (team2v2() && ((o.s | 0) < 2)) ? '#94A3B8' : '#F5C542';
      ctx.fillText('OLÉ!', 0, 0);
      ctx.restore();
    }
    ctx.restore();
    tfxOff();
  }

  /* ==================================================== ♜ ROOK — AXIS DASH & CROSS SLAM
     The engine owns every rook rule (engine.js: rookTick / rookStartDash /
     rookDashHit / rookDashWall / rookCrossSlamStep / rookCrossSlam). The page
     only READS what it decided:
       · THE TOWER — 1:1 classic rook (CH17 확정): 3-merlon crown 0.26h + body
         1.74h, W 2h x H 2h, royal indigo #383E94, the shared faceDef faces
         inside, the black ink rim exactly on the square's edge. During the
         CROSS SLAM cast it lifts by b.rkLift (drawn in drawBodies) over a floor
         shadow, and slams back with a short squash on the impact frame.
       · THE DASH — speed lines, chevrons and square afterimages while
         b.rkDashOn. When the charge hits the far wall (`rookwall`, rookWallFx)
         the page answers with a clean, loud impact (drawRkWalls / rookWallBurst):
         the contact shock rings and a wall-hugging flash bar, directional
         sparks, dust and stone chips, a heavy zoom punch, the kick and the
         damped wall quake (S.rkQ) — no zig-zag cracks.
       · THE CROSS SLAM — on `rookslam` a four-arm ground wave (rookSlamFx)
         spreads from the centre to the walls over ~0.16 s: a clean landing
         ring and bright wavefronts on each arm (drawRkSlams — the old dark
         zig-zag trench, seam and branch cracks are GONE, 2026-12-22), beige/
         slate dust (drawRkDust) and slate stone chips (drawRkDebris), over the
         rook's own indigo light — never the hook's mint.
     Nothing here writes an engine value. */
  function rookPath(h, cx, cy) {
    var mh = h * 0.26, top = cy - h + mh;
    var pts = [
      [cx - h, cy + h], [cx + h, cy + h],
      [cx + h, top - mh], [cx + 0.44 * h, top - mh], [cx + 0.44 * h, top], [cx + 0.24 * h, top],
      [cx + 0.24 * h, top - mh], [cx - 0.24 * h, top - mh], [cx - 0.24 * h, top], [cx - 0.44 * h, top],
      [cx - 0.44 * h, top - mh], [cx - h, top - mh]
    ];
    var n = pts.length, rr = h * 0.075, i;
    ctx.beginPath();
    ctx.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n];
      ctx.arcTo(p[0], p[1], q[0], q[1], rr);
    }
    ctx.closePath();
  }

  function drawRookTower(x, y, r, b, side) {
    var pal = P[side];
    var h = r;
    var mh = h * 0.26, top = y - h + mh;
    ctx.save();
    rookPath(h, x, y);
    ctx.clip();
    rookPath(h, x, y);
    ctx.fillStyle = pal.main; ctx.fill();
    var tl = ctx.createLinearGradient(0, y - h, 0, y + h * 0.22);
    tl.addColorStop(0, hexA(pal.bright, 0.60)); tl.addColorStop(1, hexA(pal.bright, 0));
    ctx.fillStyle = tl; ctx.fillRect(x - h * 1.5, y - h * 1.2, h * 3, h * 2.6);
    var sh = ctx.createLinearGradient(0, y + h * 0.10, 0, y + h);
    sh.addColorStop(0, hexA(pal.dark, 0)); sh.addColorStop(1, hexA(pal.dark, 0.95));
    ctx.fillStyle = sh; ctx.fillRect(x - h * 1.5, y - h * 1.2, h * 3, h * 2.6);
    // ① the three merlon top highlights
    var mer = [[x - h, x - 0.44 * h], [x - 0.24 * h, x + 0.24 * h], [x + 0.44 * h, x + h]];
    for (var mi = 0; mi < 3; mi++) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(mer[mi][0] + 0.035 * h, top - mh, mer[mi][1] - mer[mi][0] - 0.07 * h, 0.024 * h);
    }
    // ② the crown line — an engraved dark band + a light lip above it
    var yl = top + 0.30 * h;
    ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.fillRect(x - h, yl - h * 0.028, 2 * h, h * 0.056);
    ctx.fillStyle = 'rgba(255,255,255,0.17)'; ctx.fillRect(x - h, yl - h * 0.085, 2 * h, h * 0.035);
    // ③ the plinth band — the bottom 0.24h, dark, with a bright edge
    var yp = y + h - 0.24 * h;
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x - h, yp, 2 * h, h * 0.24);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x - h, yp - h * 0.022, 2 * h, h * 0.036);
    // ④ the two vertical stone seams
    ctx.strokeStyle = 'rgba(0,0,0,0.20)'; ctx.lineWidth = h * 0.035; ctx.lineCap = 'round';
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      ctx.beginPath();
      ctx.moveTo(x + sgn * 0.52 * h, yl + h * 0.04);
      ctx.lineTo(x + sgn * 0.52 * h, yp - h * 0.05);
      ctx.stroke();
    }
    // the hit flash, inside the silhouette (the same wash the balls wear)
    if (b.flash > 0.02) {
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.26, b.flash * 0.40) + ')';
      ctx.fillRect(x - h, y - h, 2 * h, 2 * h);
    }
    ctx.restore();
    // the shared faces (faceDef / hit / dizzy / ult / KO), sized to the sheet
    paintFace(x, y, r * 0.84, b);
    // the outer keyline and the black ink rim ON the square edge
    ctx.save();
    rookPath(h, x, y);
    ctx.strokeStyle = 'rgba(255,255,255,.12)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    rookPath(h, x, y);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = RIM;
    ctx.lineWidth = EDGE;
    ctx.stroke();
    ctx.restore();
  }

  function rookDashFx(e) {
    tfxOn(e.s);
    var b = S.st && S.st.b[e.s];
    var rpx = (b ? b.r : 4.6) * unitPx;
    var sx = wx(e.x) - (e.dx || 0) * rpx;
    var sy = wy(e.y) - (e.dy || 0) * rpx;
    sparkCone(sx, sy, -(e.dx || 0), -(e.dy || 0), 8, '#8A93B5', 130, 1.4);
    ring(e.x - (e.dx || 0) * (b ? b.r : 4.6), e.y - (e.dy || 0) * (b ? b.r : 4.6), ultCol('rook', e.s).a, 2.2);
    S.flash = Math.min(0.5, S.flash + 0.03);
    tfxOff();
  }

  // ♜ THE DASH HITS THE FAR WALL (`rookwall`). 2026-12-22, the user: 「돌진후
  // 벽에 부딪힐때 이펙트가 없어」 + 「그 흔들리는 이펙트」. The old version did run
  // (no error) but never read on screen: its rings were centred on the tower
  // and started at ~52 px — inside the 88 px square silhouette — and clipped
  // by the wall; its 3 crack lines were thin dark zig-zags on a dark mat under
  // the body; fineShake is capped at 3.4 and dies in ~2 frames (≈1 px), the
  // 11 px kick lasted 2 frames, and zoomPunch's LIGHT 5 % was dropped whenever
  // a zoom from the dash's own hit was still running. Now the crash is loud:
  // a record in S.rkWalls (drawRkWalls — rings, wall flash bar, core flash),
  // the contact shockwave, directional sparks thrown back off the wall, dust
  // and stone chips (rookWallBurst), and a camera that is really shaken
  // (kick + fine buzz + heavy zoom punch + the S.rkQ quake) with a 2-frame
  // hit-stop. Everything is page-side; no engine value moves.
  function rookWallFx(e) {
    tfxOn(e.s);
    var b = S.st && S.st.b[e.s];
    var br = b ? b.r : 4.6;
    var rpx = br * unitPx;
    var ux = e.dx || 0, uy = e.dy || 0;      // dash direction: into the wall
    var nx = -ux, ny = -uy;                  // the wall answers back inward
    var ix = wx(e.x) + ux * rpx, iy = wy(e.y) + uy * rpx;   // wall contact (design px)
    var cwx = e.x + ux * br, cwy = e.y + uy * br;           // same point, world units
    var heavy = !!e.ult;
    playSfx('rook_wall', { x: e.x, y: e.y });
    // ① the clean wall-impact record (clipped to the mat in drawRkWalls)
    S.rkWalls.push({ x: cwx, y: cwy, ux: ux, uy: uy, t: 0, s: e.s,
                     life: heavy ? 0.44 : 0.36, heavy: heavy, br: br });
    if (S.rkWalls.length > 6) S.rkWalls.shift();
    // ② the game's own arena-clipped contact shockwave, at the wall point
    impactRing(cwx, cwy, nx, ny, ultCol('rook', e.s).b, true);
    impactRing(cwx, cwy, nx, ny, '#FFFFFF', false);
    // ③ directional sparks thrown back off the wall: a white-hot core cone,
    // slate shards and rook-indigo embers + a burst of dots on the contact
    sparkCone(ix, iy, nx, ny, heavy ? 30 : 26, '#FFFFFF', heavy ? 370 : 330, 1.30);
    sparkCone(ix, iy, nx, ny, heavy ? 18 : 15, '#8A93B5', heavy ? 310 : 275, 1.85);
    sparkCone(ix, iy, nx, ny, heavy ? 10 : 9, ultCol('rook', e.s).a, heavy ? 250 : 215, 2.30);
    spark(ix, iy, heavy ? 22 : 18, '#6B78E8', heavy ? 300 : 260);
    // ④ dust thrown off both flanks of the wall and stone chips kicked inward
    rookWallBurst(ix, iy, ux, uy, heavy);
    // ⑤ the camera: the directional kick (a real jolt, not 11 px for one
    // frame), the fine buzz at its cap, the HEAVY zoom punch (never the LIGHT
    // one that the dash's own hit could swallow) and the damped wall quake
    punch(ux, uy, heavy ? 20 : 18);
    S.sk.amp = Math.min(24, Math.max(S.sk.amp, heavy ? 22 : 20));
    fineShake(3.4);
    zoomPunch(ix, iy, ZP_HEAVY);
    S.rkQ.t0 = S.now; S.rkQ.ph = Math.random() * Math.PI * 2;
    S.rkQ.amp = Math.max(S.rkQ.amp * 0.3, heavy ? 19 : 16);
    S.flash = Math.min(0.7, S.flash + (heavy ? 0.16 : 0.13));
    S.hitFlash = Math.max(S.hitFlash, heavy ? 0.85 : 0.7);
    if (S.freeze < 0.035) S.freeze = 0.035;  // a 2-frame stop on the crash
    tfxOff();
  }

  // ♜ THE DASH BLOW ON A BODY (`rook` event) — 2026-12-22, the user:
  // 「그리고 평타에 경직 이펙트좀 쎄게 걸어줘 타격감 있게」. Until now the charge's
  // hit went through the shared hitFeel(e,false) and read like a sword tap: a
  // 0.045 s stop (the `sword` fallback — `rook` had no MICRO_FREEZE entry), a
  // normal zoom punch and a ~1.6 px buzz. It now has its own feel, one notch
  // under the boxer uppercut:
  //   · hit-stop  MICRO_FREEZE.rook = 0.14 s (8-9 frames at 60 fps), raised
  //               with Math.max — one dash that lands on a CLONE swarm on the
  //               same frame stops the clock ONCE, never stacked
  //   · camera    HEAVY zoom punch (never swallowed by the zoom guard), a
  //               17 px kick along the charge, fineShake at its 3.4 cap,
  //               S.hitFlash 0.9 (1-2 frame white accent) and +0.12 flash
  //   · impact    the rookWallFx palette, CLEAN only (no zig-zag cracks):
  //               contact shock rings, a white / slate / indigo spark cone
  //               along the charge, a short speed streak and a small stone
  //               chip + dust burst (S.rkHits → drawRkHits, rookHitBurst)
  //   · voice     rook_hit, once (sfxImpact → hitSoundFor 'rook')
  // Presentation only: the engine's event is read, never written.
  function rookHitFeel(e) {
    tfxOn(e.s);
    var n = hitNormal(e);
    var hx = wx(e.x), hy = wy(e.y);
    var ab = S.st && S.st.b[e.s], vb = S.st && S.st.b[e.v];
    // the charge direction the blow was thrown along (the event carries no
    // axis; the dash body does while it is in flight)
    var ux = ab ? (ab.rkDashX || 0) : 0, uy = ab ? (ab.rkDashY || 0) : 0;
    if (!ux && !uy) {
      if (ab && vb) { ux = vb.x - ab.x; uy = vb.y - ab.y; }
      else { ux = n.x; uy = n.y; }
    }
    var um = Math.sqrt(ux * ux + uy * uy) || 1;
    ux /= um; uy /= um;

    // ① the stop — the kit's own weight (0.14 s), a cap: a second blow on the
    // same frame (a CLONE swarm) raises the same freeze, it never adds to it
    microStop(e, false);
    if (S.freeze < MICRO_FREEZE.rook) S.freeze = MICRO_FREEZE.rook;

    // ② the camera — the heavy zoom punch, a real directional kick along the
    // charge, the fine buzz at its 3.4 cap and the white accent
    zoomPunch(hx, hy, ZP_HEAVY);
    punch(ux, uy, 17);
    fineShake(3.4);
    S.hitFlash = Math.max(S.hitFlash, 0.9);
    S.flash = Math.min(0.55, S.flash + 0.12);

    // ③ the struck body presses in hard, flashes white and throws its own
    // colour spray (the paint splatter every hit pays)
    recoilHit(e.v, n, 0.21);
    paintSplat(e, true);

    // ④ the contact burst: the wall crash's palette (white-hot, slate, indigo)
    // thrown ALONG the charge, plus a small back splash — clean streaks only
    impactRing(e.x, e.y, n.x, n.y, ultCol('rook', e.s).b, true);
    impactRing(e.x, e.y, n.x, n.y, '#FFFFFF', false);
    sparkCone(hx, hy, ux, uy, 26, '#FFFFFF', 350, 1.22);
    sparkCone(hx, hy, ux, uy, 14, '#8A93B5', 285, 1.78);
    sparkCone(hx, hy, ux, uy, 9, ultCol('rook', e.s).a, 235, 2.25);
    sparkCone(hx, hy, -ux, -uy, 6, ultCol('rook', e.s).b, 150, 1.9);
    spark(hx, hy, 16, '#6B78E8', 250);

    // ⑤ the impact record (drawRkHits): the shock ring, the core flash, the
    // speed streaks — plus the short chip/dust burst, inside the mat
    S.rkHits.push({ x: e.x, y: e.y, ux: ux, uy: uy, t: 0, life: 0.30, s: e.s,
                    br: (vb ? vb.r : 4.6) });
    if (S.rkHits.length > 4) S.rkHits.shift();
    rookHitBurst(hx, hy, ux, uy);

    // ⑥ the blow's own voice — rook_hit, once (sfxImpact throttles and pays
    // from the shared token bucket, like every other hit)
    sfxImpact(e);
    tfxOff();
  }

  // the short chip + dust burst of a dash blow (rookHitBurst): a few puffs
  // thrown off both flanks of the charge and six slate chips kicked forward —
  // the wall crash's recipe (rookWallBurst) cut down to a body hit, in the
  // same S.rkDust / S.rkDebris the landing already uses (design px)
  function rookHitBurst(ix, iy, ux, uy) {
    var sc = unitPx / 9.54;
    var px = -uy, py = ux;                   // across the charge
    for (var k = 0; k < 6; k++) {
      var sd = (k % 2 === 0) ? 1 : -1;
      var flank = (24 + Math.random() * 82) * sc;
      S.rkDust.push({
        x: ix + px * (sd * (0.4 + Math.random() * 1.2) * unitPx) + ux * ((Math.random() - 0.4) * 14 * sc),
        y: iy + py * (sd * (0.4 + Math.random() * 1.2) * unitPx) + uy * ((Math.random() - 0.4) * 14 * sc),
        vx: px * sd * flank - ux * (14 + Math.random() * 54) * sc,
        vy: py * sd * flank - uy * (14 + Math.random() * 54) * sc - (26 + Math.random() * 52) * sc,
        r: (8 + Math.random() * 8) * sc,
        grow: 2.1 + Math.random() * 0.8,
        life: 0.34 + Math.random() * 0.22,
        t: 0, a0: 0.42 + Math.random() * 0.16,
        tone: Math.floor(Math.random() * 3)
      });
    }
    for (var d = 0; d < 6; d++) {
      var sdd = (Math.random() < 0.5) ? 1 : -1;
      var vs = (55 + Math.random() * 150) * sc;
      S.rkDebris.push({
        x: ix + px * ((Math.random() - 0.5) * 1.3 * unitPx) + ux * ((Math.random() - 0.5) * 0.8 * unitPx),
        y: iy + py * ((Math.random() - 0.5) * 1.3 * unitPx) + uy * ((Math.random() - 0.5) * 0.8 * unitPx),
        vx: ux * (60 + Math.random() * 150) * sc + px * sdd * vs * 0.7,
        vy: uy * (60 + Math.random() * 150) * sc + py * sdd * vs * 0.7 - (95 + Math.random() * 170) * sc,
        g: 620 + Math.random() * 180,
        r: (3.0 + Math.random() * 3.4) * sc,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 22,
        life: 0.42 + Math.random() * 0.30,
        t: 0, tone: Math.floor(Math.random() * 2)
      });
    }
    if (S.rkDust.length > 480) S.rkDust.splice(0, S.rkDust.length - 480);
    if (S.rkDebris.length > 160) S.rkDebris.splice(0, S.rkDebris.length - 160);
  }

  // the dust and stone chips a dash rips out of the wall: soft puffs off both
  // flanks of the contact point, pushed a little back into the room, plus
  // jagged slate chips kicked inward and up — the same rkDust / rkDebris
  // records the landing uses, only in design px around (ix, iy)
  function rookWallBurst(ix, iy, ux, uy, heavy) {
    var sc = unitPx / 9.54;
    var nx = -ux, ny = -uy;
    var px = -uy, py = ux;                   // along the wall face
    var n = heavy ? 16 : 12;
    for (var k = 0; k < n; k++) {
      var sd = (k % 2 === 0) ? 1 : -1;
      var flank = (26 + Math.random() * 96) * sc;
      S.rkDust.push({
        x: ix + px * (sd * (0.4 + Math.random() * 1.3) * unitPx) + nx * ((Math.random() - 0.3) * 18 * sc),
        y: iy + py * (sd * (0.4 + Math.random() * 1.3) * unitPx) + ny * ((Math.random() - 0.3) * 18 * sc),
        vx: px * sd * flank + nx * (18 + Math.random() * 70) * sc,
        vy: py * sd * flank + ny * (18 + Math.random() * 70) * sc - (34 + Math.random() * 70) * sc,
        r: (9 + Math.random() * 10) * sc * (heavy ? 1.2 : 1),
        grow: 2.1 + Math.random() * 0.9,
        life: 0.46 + Math.random() * 0.34,
        t: 0, a0: 0.46 + Math.random() * 0.20,
        tone: Math.floor(Math.random() * 3)
      });
    }
    var nd = heavy ? 16 : 12;
    for (var d = 0; d < nd; d++) {
      var sdd = (Math.random() < 0.5) ? 1 : -1;
      var vs = (60 + Math.random() * 170) * sc;
      S.rkDebris.push({
        x: ix + px * ((Math.random() - 0.5) * 1.6 * unitPx) + nx * (Math.random() * 0.5 * unitPx),
        y: iy + py * ((Math.random() - 0.5) * 1.6 * unitPx) + ny * (Math.random() * 0.5 * unitPx),
        vx: nx * (70 + Math.random() * 190) * sc + px * sdd * vs * 0.75,
        vy: ny * (70 + Math.random() * 190) * sc + py * sdd * vs * 0.75 - (110 + Math.random() * 210) * sc,
        g: 620 + Math.random() * 180,
        r: (3.2 + Math.random() * 3.8) * sc * (heavy ? 1.15 : 1),
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 22,
        life: 0.52 + Math.random() * 0.40,
        t: 0, tone: Math.floor(Math.random() * 2)
      });
    }
    if (S.rkDust.length > 480) S.rkDust.splice(0, S.rkDust.length - 480);
    if (S.rkDebris.length > 160) S.rkDebris.splice(0, S.rkDebris.length - 160);
  }

  // ♜ THE WALL IMPACT (drawn clipped to the mat, inside drawRookFx). Clean
  // layers only — the user's rule: ring / dust / debris / flash, no long
  // zig-zag cracks:
  //   ① the shock ring: a bright rook-indigo ring + white inner ring that
  //      opens from the contact point into the arena (half a ring shows on
  //      the mat, the rest is clipped by the wall — it reads as a wall burst)
  //   ② the first 0.13 s: a hot white flash bar pressed along the wall face
  //      (an indigo glow under a white core) and a round core flash
  //   ③ the first 0.10 s: short streaks thrown inward along the normal
  function drawRkWalls() {
    if (!S.rkWalls.length) return;
    var pal;   // v23.1.0 — per-record team light (set in the loop)
    var sc = unitPx / 9.54;
    for (var i = 0; i < S.rkWalls.length; i++) {
      var w = S.rkWalls[i];
      pal = ultCol('rook', w.s);
      var k = w.t / w.life;
      if (k >= 1) continue;
      var cx = wx(w.x), cy = wy(w.y);
      var ux = w.ux, uy = w.uy, nx = -ux, ny = -uy;
      var px = -uy, py = ux;
      var he = w.heavy ? 1.35 : 1;
      var env = 1 - k;
      var grow = 1 - Math.pow(1 - Math.min(1, w.t / 0.06), 2.0);
      // ① the expanding shock ring (fast out, then fades)
      var rk = 1 - Math.pow(1 - k, 2.8);
      var rad = (10 + 86 * rk) * sc * he;
      ctx.save();
      fxGCO(w.s);  // v23.1.1 — BLACK source-over / SILVER lighter
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.strokeStyle = hexA(pal.a, (0.80 * env * env).toFixed(3));
      ctx.lineWidth = Math.max(1.4, (6.4 - 4.6 * k) * sc * he);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, rad * 0.60, 0, Math.PI * 2);
      ctx.strokeStyle = hexA('#FFFFFF', (0.55 * env * env).toFixed(3));
      ctx.lineWidth = Math.max(1, (2.8 - 1.8 * k) * sc);
      ctx.stroke();
      ctx.restore();
      // ② the wall flash bar + the core flash (0.11 s)
      var fl = Math.max(0, 1 - w.t / 0.11);
      if (fl > 0.01) {
        var half = (w.br + 0.8 + 4.6 * grow) * unitPx * he;
        ctx.save();
        fxGCO(w.s);  // v23.1.1 — BLACK source-over / SILVER lighter
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx - px * half, cy - py * half); ctx.lineTo(cx + px * half, cy + py * half);
        ctx.strokeStyle = hexA(pal.b, (0.55 * fl).toFixed(3));
        ctx.lineWidth = (12 + 9 * fl) * sc * he;
        ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - px * half * 0.86, cy - py * half * 0.86); ctx.lineTo(cx + px * half * 0.86, cy + py * half * 0.86);
        ctx.strokeStyle = hexA('#FFFFFF', (0.90 * fl).toFixed(3));
        ctx.lineWidth = (2.4 + 4.0 * fl) * sc;
        ctx.stroke();
        var cr = (14 + 10 * grow) * sc * he;
        var cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, cr);
        cg.addColorStop(0, hexA('#FFFFFF', (0.95 * fl).toFixed(3)));
        cg.addColorStop(0.45, hexA(pal.a, (0.60 * fl).toFixed(3)));
        cg.addColorStop(1, hexA(pal.a, '0'));
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // ③ short inward streaks along the wall normal (0.10 s)
      var stf = Math.max(0, 1 - w.t / 0.10);
      if (stf > 0.01) {
        ctx.save();
        fxGCO(w.s);  // v23.1.1 — BLACK source-over / SILVER lighter
        ctx.lineCap = 'round';
        for (var s = 0; s < 5; s++) {
          var off = (s - 2) * 0.42 * unitPx;
          var len = (2.4 + 1.5 * (1 + (s & 1))) * unitPx * (0.4 + 0.6 * grow);
          var x0 = cx + px * off, y0 = cy + py * off;
          ctx.beginPath();
          ctx.moveTo(x0 + nx * (w.br * unitPx * 0.25), y0 + ny * (w.br * unitPx * 0.25));
          ctx.lineTo(x0 + nx * (w.br * unitPx * 0.25 + len), y0 + ny * (w.br * unitPx * 0.25 + len));
          ctx.strokeStyle = hexA((s & 1) ? pal.a : '#FFFFFF', (0.60 * stf).toFixed(3));
          ctx.lineWidth = (2.6 - 1.2 * (1 - stf)) * sc;
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // ♜ THE DASH BLOW's impact (drawn clipped to the mat, inside drawRookFx):
  // the wall crash's clean language — no zig-zag cracks.
  //   ① the shock ring: a bright rook-indigo ring + a white inner ring opening
  //      from the contact point (fast out, then a slow tail)
  //   ② the first 0.09 s: a round white-indigo core flash
  //   ③ the first 0.12 s: five short speed streaks thrown along the charge
  //      (white / point-indigo lines), straddling the body
  function drawRkHits() {
    if (!S.rkHits.length) return;
    var pal;   // v23.1.0 — per-record team light (set in the loop)
    var sc = unitPx / 9.54;
    for (var i = 0; i < S.rkHits.length; i++) {
      var w = S.rkHits[i];
      pal = ultCol('rook', w.s);
      var k = w.t / w.life;
      if (k >= 1) continue;
      var cx = wx(w.x), cy = wy(w.y);
      var ux = w.ux, uy = w.uy;
      var px = -uy, py = ux;
      var br = w.br || 4.6;
      var env = 1 - k;
      var rk = 1 - Math.pow(1 - k, 2.8);
      var rad = (br * 0.5 + 7.0 * rk) * unitPx;
      // ① shock ring (indigo) + white inner ring
      ctx.save();
      fxGCO(w.s);  // v23.1.1 — BLACK source-over / SILVER lighter
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.strokeStyle = hexA(pal.b, (0.82 * env * env).toFixed(3));
      ctx.lineWidth = Math.max(1.4, (5.6 - 4.0 * k) * sc);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, rad * 0.60, 0, Math.PI * 2);
      ctx.strokeStyle = hexA('#FFFFFF', (0.58 * env * env).toFixed(3));
      ctx.lineWidth = Math.max(1, (2.6 - 1.7 * k) * sc);
      ctx.stroke();
      ctx.restore();
      // ② core flash (0.09 s)
      var fl = Math.max(0, 1 - w.t / 0.09);
      if (fl > 0.01) {
        var grow = 1 - Math.pow(1 - Math.min(1, w.t / 0.05), 2.0);
        var cr = (br * 0.55 + 1.5 * grow) * unitPx;
        ctx.save();
        fxGCO(w.s);  // v23.1.1 — BLACK source-over / SILVER lighter
        var cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, cr);
        cg.addColorStop(0, hexA('#FFFFFF', (0.95 * fl).toFixed(3)));
        cg.addColorStop(0.45, hexA(pal.a, (0.62 * fl).toFixed(3)));
        cg.addColorStop(1, hexA(pal.b, '0'));
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // ③ speed streaks along the charge (0.12 s)
      var sf = Math.max(0, 1 - w.t / 0.12);
      if (sf > 0.01) {
        var sg = 1 - Math.pow(1 - Math.min(1, w.t / 0.05), 2.0);
        ctx.save();
        fxGCO(w.s);  // v23.1.1 — BLACK source-over / SILVER lighter
        ctx.lineCap = 'round';
        for (var s = 0; s < 5; s++) {
          var off = (s - 2) * 0.55 * unitPx;
          var len = (2.4 + 1.5 * (1 + (s & 1))) * unitPx * (0.35 + 0.65 * sg);
          var x0 = cx + px * off - ux * br * unitPx * 0.15;
          var y0 = cy + py * off - uy * br * unitPx * 0.15;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + ux * len, y0 + uy * len);
          ctx.strokeStyle = hexA((s & 1) ? pal.a : '#FFFFFF', (0.62 * sf).toFixed(3));
          ctx.lineWidth = (2.6 - 1.2 * (1 - sf)) * sc;
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // ♜ CROSS SLAM — the landing (`rookslam`): the four-arm ground shockwave.
  // The voice is the user's confirmed pick #3 `rook_crossslam` (CC0 raw, onset
  // 0 ms, peak 271 ms — it knocks on the impact frame itself and runs the
  // user's final 2.00 s: 1.80 s full + 0.20 s fade, see rkSlamSndStep). The engine has already paid the four
  // bands; this is the floor: the spread wave record, the dust/chips and the
  // camera stop.
  function rookSlamFx(e) {
    tfxOn(e.s);
    var pal = ultCol('rook', e.s);
    // THE LANDING VOICE — the user's pick #3 (rook_crossslam, onset 0 ms /
    // peak 271 ms): held in S.rkSlamSnd[side] and stopped at 2.00 s (1.80 s
    // full + 0.20 s fade), or at once on death / match end / reset (rkSlamSndStep)
    if (S.rkSlamSnd[e.s]) { sfxStop(S.rkSlamSnd[e.s], 0.05); S.rkSlamSnd[e.s] = null; }
    S.rkSlamSnd[e.s] = sfxHold('rook_crossslam', 0, false);
    S.rkSlamSndT[e.s] = S.now;
    if (S.freeze < 0.17) S.freeze = 0.17;       // the kit's heaviest hit-stop
    S.hitFlash = 1;
    S.flash = Math.min(0.85, S.flash + 0.24);
    zoomPunch(wx(e.x), wy(e.y), ZP_HEAVY);
    fineShake(4.0);
    punch(e.s === 0 ? 1 : -1, 0, 16);
    ring(e.x, e.y, pal.a, 4.6);
    ring(e.x, e.y, pal.b, 8.4);
    ring(e.x, e.y, '#FFFFFF', 2.0);
    var arms = [
      { ux: 1,  uy: 0, len: e.right || 0, next: 0, n: 0, done: false },   // +x
      { ux: -1, uy: 0, len: e.left  || 0, next: 0, n: 0, done: false },   // -x
      { ux: 0,  uy: 1, len: e.down  || 0, next: 0, n: 0, done: false },   // +y
      { ux: 0,  uy: -1, len: e.up   || 0, next: 0, n: 0, done: false }    // -y
    ];
    for (var ai = 0; ai < 4; ai++) arms[ai].n = Math.max(3, Math.round(arms[ai].len / 1.30));
    S.rkSlamSeq = (S.rkSlamSeq || 0) + 1;
    S.rkSlams.push({ x: e.x, y: e.y, s: e.s, w: e.w || 4.6, t: 0, dur: 0.16, life: 0.92,
                     arms: arms, seq: S.rkSlamSeq });
    if (S.rkSlams.length > 3) S.rkSlams.shift();
    // the centre blows out on the impact frame itself (4 directions, small)
    for (var ci = 0; ci < 4; ci++) rookSlamBurst(e.x, e.y, ci * Math.PI * 0.5, 1.25, 3, ci < 2 ? 1 : 0);
    tfxOff();
  }

  // one station of the cross shockwave, in world coords: dust puffs thrown to
  // both flanks of the arm and upward, plus jagged stone chips — the same
  // recipe as HOOK's anchorDust, in the rook's own stone/slate palette.
  function rookSlamBurst(gx, gy, ang, endK, np, nd) {
    var sc = unitPx / 9.54;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var px = -uy, py = ux;
    var cx = wx(gx), cy = wy(gy);
    for (var k = 0; k < np; k++) {
      var side = (k === 0) ? 1 : (k === 1 ? -1 : (Math.random() < 0.5 ? 1 : -1));
      var spd = (46 + Math.random() * 110) * endK;
      var up = (60 + Math.random() * 140) * endK;
      var along = (Math.random() - 0.35) * 80;
      S.rkDust.push({
        x: cx + px * side * (1.5 + Math.random() * 4) * unitPx + (Math.random() - 0.5) * 14 * sc,
        y: cy + py * side * (1.5 + Math.random() * 4) * unitPx + (Math.random() - 0.5) * 14 * sc - 5 * sc,
        vx: px * side * spd + ux * along,
        vy: py * side * spd + uy * along - up,
        r: (11 + Math.random() * 12) * sc * endK,
        grow: 2.3 + Math.random() * 0.9,
        life: 0.66 + Math.random() * 0.46,
        t: 0, a0: 0.50 + Math.random() * 0.22,
        tone: Math.floor(Math.random() * 3)
      });
    }
    for (var d = 0; d < (nd || 0); d++) {
      var sd = (Math.random() < 0.5) ? 1 : -1;
      var vs = 80 + Math.random() * 180;
      S.rkDebris.push({
        x: cx + (Math.random() - 0.5) * 8 * sc,
        y: cy + (Math.random() - 0.5) * 8 * sc,
        vx: px * sd * vs * (0.45 + Math.random() * 0.7) + ux * (Math.random() - 0.3) * 100,
        vy: -130 - Math.random() * 250 + py * sd * vs * 0.35,
        g: 600 + Math.random() * 180,
        r: (3.4 + Math.random() * 4.0) * sc,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 22,
        life: 0.62 + Math.random() * 0.42,
        t: 0, tone: Math.floor(Math.random() * 2)
      });
    }
    if (S.rkDust.length > 480) S.rkDust.splice(0, S.rkDust.length - 480);
    if (S.rkDebris.length > 160) S.rkDebris.splice(0, S.rkDebris.length - 160);
  }

  // ♜ CROSS SLAM — the landing wave, CLEAN (2026-12-22, the user: 「필살기에
  // 넉백 빼주고 덩굴같은거? 없애줘」): the dark zig-zag trench, the silver-blue
  // seam and the branch lines that used to run across the dust are GONE. What
  // is left is the shock itself: one clean landing ring opening from the spot
  // out to the walls, and a bright wavefront running down each of the four
  // arms over `dur` (0.16 s) — a smooth glow, no cracks, no branches. The dust
  // clouds (drawRkDust) and the stone chips (drawRkDebris) carry the rest.
  function drawRkSlams() {
    if (!S.rkSlams.length) return;
    var pal;   // v23.1.0 — per-record team light (set in the loop)
    var sc = unitPx / 9.54;
    for (var i = 0; i < S.rkSlams.length; i++) {
      var w = S.rkSlams[i];
      pal = ultCol('rook', w.s);
      var p = w.t / w.life;
      if (p >= 1) continue;
      var wk = Math.min(1, w.t / w.dur);
      var ef = 1 - Math.pow(1 - wk, 1.7);          // the wave's reach 0 -> 1
      var front = Math.pow(1 - wk, 1.2);            // wavefront light while it runs
      var x1 = wx(w.x), y1 = wy(w.y);
      var maxLen = 0;
      for (var ai = 0; ai < 4; ai++) if (w.arms[ai].len > maxLen) maxLen = w.arms[ai].len;
      // ① the landing ring — ONE clean circle opening from the landing spot to
      // the walls over the same 0.16 s, then easing out as it fades
      var rr = (5 + maxLen * ef) * unitPx;
      var ra = Math.pow(1 - p, 1.6);
      ctx.save();
      fxGCO(w.s);  // v23.1.1 — BLACK source-over / SILVER lighter
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x1, y1, rr, 0, Math.PI * 2);
      ctx.strokeStyle = hexA(pal.a, (0.70 * ra).toFixed(3));
      ctx.lineWidth = (6.5 - 4.5 * p) * sc;
      ctx.stroke();
      ctx.beginPath(); ctx.arc(x1, y1, Math.max(1, rr * 0.82), 0, Math.PI * 2);
      ctx.strokeStyle = hexA('#FFFFFF', (0.45 * ra * (0.35 + 0.65 * front)).toFixed(3));
      ctx.lineWidth = (2.4 - 1.4 * p) * sc;
      ctx.stroke();
      ctx.restore();
      // ② the four arm wavefronts — a soft glow trail and a bright head, only
      // while the shock is still running out to the wall
      if (front > 0.012) {
        for (var aj = 0; aj < 4; aj++) {
          var ar = w.arms[aj];
          var flen = ar.len * ef;
          if (flen <= 0.05) continue;
          var x2 = wx(w.x + ar.ux * flen), y2 = wy(w.y + ar.uy * flen);
          var g = ctx.createLinearGradient(x1, y1, x2, y2);
          g.addColorStop(0.00, hexA(pal.b, '0'));
          g.addColorStop(0.55, hexA(pal.b, (0.28 * front).toFixed(3)));
          g.addColorStop(0.92, hexA(pal.a, (0.60 * front).toFixed(3)));
          g.addColorStop(1.00, hexA('#FFFFFF', (0.85 * front).toFixed(3)));
          ctx.save();
          fxGCO(w.s);  // v23.1.1 — BLACK source-over / SILVER lighter
          ctx.lineCap = 'round';
          ctx.strokeStyle = g;
          ctx.lineWidth = (10 + 12 * front) * sc;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.beginPath(); ctx.arc(x2, y2, (5.5 + 5 * front) * sc, 0, Math.PI * 2);
          ctx.fillStyle = hexA('#FFFFFF', (0.55 * front).toFixed(3));
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  // the dust clouds: soft puffs rising along the cross, beige / warm gray /
  // slate (the rook's stone palette — the same soft cloud recipe as the hook's)
  function drawRkDust() {
    if (!S.rkDust.length) return;
    for (var i = 0; i < S.rkDust.length; i++) {
      var d = S.rkDust[i];
      var k = d.t / d.life;
      if (k >= 1) continue;
      var fade = k < 0.10 ? (k / 0.10) : Math.pow(1 - (k - 0.10) / 0.90, 1.5);
      var rr = d.r * (0.55 + (d.grow - 0.55) * (1 - Math.pow(1 - k, 2.2)));
      var al = d.a0 * fade;
      if (al <= 0.012) continue;
      var col = d.tone === 0 ? '222,214,199' : (d.tone === 1 ? '176,170,160' : '122,126,144');
      var g = ctx.createRadialGradient(d.x - rr * 0.22, d.y - rr * 0.30, rr * 0.05,
                                       d.x, d.y, rr);
      g.addColorStop(0.00, 'rgba(' + col + ',' + al.toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(' + col + ',' + (al * 0.66).toFixed(3) + ')');
      g.addColorStop(1.00, 'rgba(' + col + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(d.x, d.y, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // the stone chips the landing throws up — slate shards with a silver-blue lip
  function drawRkDebris() {
    if (!S.rkDebris.length) return;
    for (var i = 0; i < S.rkDebris.length; i++) {
      var d = S.rkDebris[i];
      var k = d.t / d.life;
      if (k >= 1) continue;
      var al = k < 0.62 ? 1 : (1 - (k - 0.62) / 0.38);
      if (al <= 0.01) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalAlpha = Math.min(1, al);
      var r = d.r;
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.55);
      ctx.lineTo(r * 0.15, -r);
      ctx.lineTo(r, -r * 0.15);
      ctx.lineTo(r * 0.55, r * 0.85);
      ctx.lineTo(-r * 0.75, r * 0.6);
      ctx.closePath();
      ctx.fillStyle = d.tone ? '#8C93A8' : '#565B72';
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = 'rgba(10,12,20,.85)';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 0.38);
      ctx.lineTo(r * 0.1, -r * 0.70);
      ctx.lineTo(r * 0.52, -r * 0.24);
      ctx.strokeStyle = 'rgba(216,222,250,.55)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    }
  }

  // CROSS SLAM's blow on a body (the k:'ult' event of the landing): the
  // THUNDER SMASH storm in the royal indigo point light
  function rookUltBurst(e) {
    tfxOn(e.s);
    var n = hitNormal(e), x = wx(e.x), y = wy(e.y);
    var pal = ultCol('rook', e.s), i;
    for (i = 0; i < 4; i++) ring(e.x, e.y, i === 0 ? '#FFFFFF' : (i === 1 ? pal.hot : pal.a), 4 + i * 4.6);
    impactRing(e.x, e.y, n.x, n.y, pal.b, true);
    impactRing(e.x, e.y, -n.y, n.x, pal.a, true);
    sparkCone(x, y, n.x, n.y, 30, '#ffffff', 370, 1.9);
    sparkCone(x, y, -n.x, -n.y, 16, pal.b, 260, 2.4);
    spark(x, y, 24, pal.a, 280);
    spark(x, y, 14, pal.hot, 310);
    cutMark(e, '#E8EBFF', 195, 1.35);
    S.flash = Math.min(1, S.flash + 0.34);
    S.hitFlash = 1;
    S.freeze = Math.max(S.freeze, 0.28);
    punch(n.x, n.y, 24);
    fineShake(3.0);
    zoomPunch(x, y, ZP_HEAVY);
    tfxOff();
  }

  function drawRookFx() {
    if (!S.st) return;
    var i, s, b, ch;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    // ① the wall impact a dash's rookwall leaves: shock rings, the wall flash
    // bar, the core flash and the inward streaks (clean — no zig-zag cracks)
    drawRkWalls();
    drawRkHits();            // ♜ and the dash blow's own indigo impact burst
    for (s = 0; s < nSide(); s++) {
      b = S.st.b[s]; ch = b ? b.ch : null;
      if (!b || !ch || ch.id !== 'rook' || !(b.hp > 0)) continue;
      tfxOn(s);
      // ② the dash's speed lines, afterimages and chevrons (CROSS SLAM has no
      // charge — its landing wave is drawn below as ④)
      var dashOn = b.rkDashOn;
      if (dashOn) {
        var dx = b.rkDashX, dy = b.rkDashY;
        var bx = wx(b.x), by = wy(b.y), rpx = b.r * unitPx;
        var ff = Math.min(1, b.rkDashD / Math.max(0.001, b.rkDashL));
        ctx.save();
        ctx.lineCap = 'round';
        for (var li = 0; li < 7; li++) {
          var lat = (li - 3) * rpx * 0.26;
          var ph = (S.now * 9 + li * 1.37) % 1;
          var len = rpx * (0.9 + 1.8 * ff) * (0.55 + 0.45 * ph);
          var x0 = bx - dx * (rpx * (1.05 + 0.5 * ph)) - dy * lat;
          var y0 = by - dy * (rpx * (1.05 + 0.5 * ph)) + dx * lat;
          ctx.beginPath();
          ctx.moveTo(x0, y0); ctx.lineTo(x0 - dx * len, y0 - dy * len);
          ctx.strokeStyle = 'rgba(200,207,245,' + ((0.16 + 0.40 * ff) * (1 - ph)).toFixed(3) + ')';
          ctx.lineWidth = Math.max(1.4, rpx * 0.06);
          ctx.stroke();
        }
        if (ff > 0.25) {
          for (var ai = 1; ai <= 3; ai++) {
            var off = rpx * (1.15 + ai * 0.85 + ff * 1.2);
            var ax = bx - dx * off, ay = by - dy * off;
            ctx.globalAlpha = Math.max(0, 0.22 - ai * 0.055) * ff;
            rookPath(rpx * (1 - ai * 0.05), ax, ay);
            ctx.fillStyle = rgba(P[s], 1);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
        var chN = 2 + Math.round(2 * ff);
        for (var ci = 0; ci < chN; ci++) {
          var offc = rpx * (1.25 + ci * 0.62 + ((S.now * 6) % 1) * 0.5);
          var cxx = bx + dx * offc, cyy = by + dy * offc;
          ctx.save();
          ctx.translate(cxx, cyy);
          ctx.rotate(Math.atan2(dy, dx));
          ctx.beginPath();
          ctx.moveTo(-rpx * 0.16, -rpx * 0.22); ctx.lineTo(rpx * 0.06, 0); ctx.lineTo(-rpx * 0.16, rpx * 0.22);
          ctx.strokeStyle = 'rgba(200,207,245,' + Math.max(0, 0.65 - ci * 0.13).toFixed(3) + ')';
          ctx.lineWidth = Math.max(2, rpx * 0.08); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }
    }
    // ④ CROSS SLAM — the clean landing ring + arm wavefronts, the dust and the chips
    drawRkSlams();
    drawRkDust();
    drawRkDebris();
    ctx.restore();
    tfxOff();
  }

  /* ==================================================== 💣 BOMBER — C4 & REMOTE
     The A option of tmp/bomber-preview/index.html (the user's pick, 2026-12-15),
     in the game's own matte/black-rim language:
       · IN HAND — a compact tactical detonator: stub antenna, big red arming
         button, an ARMED LED and grip ridges. The bomber holds it out toward the
         opponent and PUSHES the button through its cast's wind-up.
       · ON SCREEN — a rectangular polymer C4 pack: adhesive backing, two straps,
         the orange ARMED chip and one bright blinking red LED. Every pack drawn
         is one object of the engine's own `st.bombs`: a pack in flight tumbles
         along its velocity, a pack on a body is drawn at the offset it landed on
         (so it rides and turns with that body), a pack on a wall lies flat
         against that edge. The LED blinks faster as the owner's gauge fills and
         goes solid-strobe on the frame the remote is pressed.
     Nothing here is simulated: the packs' positions, their owners and the blast
     are all read from the engine.
     ====================================================================== */
  var C4 = { face:'#4A535F', face2:'#1A1F26', strap:'#2E3541', back:'#22262E',
             chip:'rgba(255,106,42,.92)', led:'#FF3B24' };

  function c4Led(x, y, r, lit, col) {
    // the halo is ONE cached sprite per colour, scaled — a per-frame radial
    // gradient for every pack on a forty-pack stack was most of this fighter's
    // draw cost (measured: 0.14 ms a pack)
    var spr = ledSprite(col);
    var gl = r * 5.2;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, lit));
    ctx.drawImage(spr, x - gl, y - gl, gl * 2, gl * 2);
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = lit > 0.42 ? col : hexA(col, 0.34); ctx.fill();
    ctx.strokeStyle = 'rgba(7,10,14,.92)'; ctx.lineWidth = Math.max(0.7, r * 0.36); ctx.stroke();
  }

  var LED_SPR = {};
  function ledSprite(col) {
    if (LED_SPR[col]) return LED_SPR[col];
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var g2 = c.getContext('2d');
    var g = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, hexA(col, 0.85));
    g.addColorStop(0.35, hexA(col, 0.30));
    g.addColorStop(1, hexA(col, 0));
    g2.fillStyle = g;
    g2.fillRect(0, 0, 64, 64);
    LED_SPR[col] = c;
    return c;
  }

  // the pack body's own light, built once at the one size every pack has
  var C4_GRAD = null, C4_GW = -1;
  function c4BodyGrad(w, h) {
    if (C4_GRAD && C4_GW === Math.round(w)) return C4_GRAD;
    var g = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
    g.addColorStop(0, C4.face); g.addColorStop(1, C4.face2);
    C4_GRAD = g; C4_GW = Math.round(w);
    return g;
  }

  // One C4 pack, screen px. `s` is its LONG side in px, `ang` its own heading.
  function paintC4Pack(x, y, s, ang, blink) {
    var w = s, h = s * 0.62;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang || 0);
    // the adhesive backing peeking out around the body
    awRR(-w * 0.55, -h * 0.57, w * 1.10, h * 1.02, Math.max(1.4, s * 0.07));
    ctx.fillStyle = C4.back; ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,13,.95)'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.stroke();
    // the polymer body
    awRR(-w * 0.5, -h * 0.5, w, h, Math.max(1.2, s * 0.06));
    ctx.fillStyle = c4BodyGrad(w, h); ctx.fill();
    ctx.strokeStyle = 'rgba(8,11,16,.95)'; ctx.lineWidth = Math.max(1, s * 0.055); ctx.stroke();
    // two straps across the putty
    for (var i = 0; i < 2; i++) {
      var sx = -w * 0.29 + i * w * 0.56;
      awRR(sx - w * 0.075, -h * 0.55, w * 0.15, h * 1.10, Math.max(0.8, s * 0.02));
      ctx.fillStyle = C4.strap; ctx.fill();
      ctx.strokeStyle = 'rgba(8,11,16,.9)'; ctx.lineWidth = Math.max(0.7, s * 0.03); ctx.stroke();
    }
    // the ARMED chip only reads on a pack with room to print it
    if (s > 15) {
      awRR(w * 0.03, h * 0.10, w * 0.40, h * 0.30, Math.max(0.8, s * 0.03));
      ctx.fillStyle = C4.chip; ctx.fill();
    }
    // the one tell: a bright blinking red LED
    c4Led(-w * 0.36, -h * 0.30, Math.max(1.5, s * 0.085), blink === undefined ? 1 : blink, C4.led);
    ctx.restore();
  }

  // The remote in the hand — drawn at the body's rim, antenna pointing the way
  // the arm does. `press` 0..1 pushes the button down and keeps the LED lit.
  function paintDetonator(x, y, s, ang, press) {
    var w = s * 0.60, h = s;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang || 0);
    // stub antenna
    ctx.beginPath(); ctx.moveTo(w * 0.16, -h * 0.46); ctx.lineTo(w * 0.34, -h * 1.02);
    ctx.strokeStyle = 'rgba(7,10,14,.95)'; ctx.lineWidth = Math.max(2.2, s * 0.14);
    ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.16, -h * 0.46); ctx.lineTo(w * 0.34, -h * 1.02);
    ctx.strokeStyle = '#9BA6B6'; ctx.lineWidth = Math.max(1.2, s * 0.075); ctx.stroke();
    ctx.beginPath(); ctx.arc(w * 0.34, -h * 1.02, s * 0.052, 0, Math.PI * 2);
    ctx.fillStyle = '#B9C4D2'; ctx.fill();
    ctx.strokeStyle = 'rgba(7,10,14,.9)'; ctx.lineWidth = Math.max(1, s * 0.04); ctx.stroke();
    // the body shell
    awRR(-w * 0.5, -h * 0.5, w, h, w * 0.26);
    var bg = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
    bg.addColorStop(0, '#525D6C'); bg.addColorStop(1, '#20242B');
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = 'rgba(7,10,14,.95)'; ctx.lineWidth = Math.max(1.4, s * 0.075); ctx.stroke();
    // the screen slit
    awRR(-w * 0.32, -h * 0.52, w * 0.64, h * 0.15, w * 0.09);
    ctx.fillStyle = '#171B22'; ctx.fill();
    // the big red arming button — pressed during the cast
    var pr = press || 0;
    ctx.beginPath(); ctx.arc(-w * 0.02, -h * 0.14, w * 0.235 * (1 - 0.12 * pr), 0, Math.PI * 2);
    ctx.fillStyle = '#1b1e24'; ctx.fill();
    ctx.beginPath(); ctx.arc(-w * 0.02, -h * 0.14, w * 0.165 * (1 - 0.16 * pr), 0, Math.PI * 2);
    var rg = ctx.createRadialGradient(-w * 0.08, -h * 0.20, 1, -w * 0.02, -h * 0.14, w * 0.19);
    rg.addColorStop(0, '#FF8A6E'); rg.addColorStop(0.55, '#E8412C'); rg.addColorStop(1, '#8E1D11');
    ctx.fillStyle = rg; ctx.fill();
    ctx.strokeStyle = 'rgba(7,10,14,.9)'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.stroke();
    // grip ridges
    for (var i = 0; i < 3; i++) {
      awRR(-w * 0.34, h * 0.24 + i * h * 0.055, w * 0.68, h * 0.026, 1);
      ctx.fillStyle = 'rgba(10,13,18,.85)'; ctx.fill();
    }
    // the ARMED LED: a slow armed blink, solid while the button is down
    var lit = 0.45 + 0.55 * (pr > 0.02 ? 1 : (0.5 + 0.5 * Math.sin(S.now * 9)));
    c4Led(w * 0.20, h * 0.115, Math.max(1, s * 0.030), lit, '#5BF0A0');
    ctx.restore();
  }

  // Where the remote sits: on the rim toward the same nearest-enemy target
  // bombTick aims at (for a CLONE swarm, the nearest living cell — ties go to
  // cloneCells() order), held out on the arm.
  function drawBomberRemote(b, side) {
    if (!(b.hp > 0)) return;
    var o = foeBody(side);
    var tgt = o;
    if (o && o.id === 'clone' && E && E.cloneCells) {
      var cs = E.cloneCells(S.st, o.side), bd = Infinity, best = null;
      for (var ti = 0; ti < cs.length; ti++) {
        var dx0 = cs[ti].x - b.x, dy0 = cs[ti].y - b.y;
        var d2 = dx0 * dx0 + dy0 * dy0;
        if (d2 < bd) { bd = d2; best = cs[ti]; }
      }
      if (best) tgt = best;
    }
    var ang = tgt ? Math.atan2(tgt.y - b.y, tgt.x - b.x) : (b.ang || 0);
    // the arm swings out toward the foe; the hand sits on the rim's edge
    var hx = wx(b.x + Math.cos(ang) * b.r * 1.02);
    var hy = wy(b.y + Math.sin(ang) * b.r * 1.02);
    var s = b.r * unitPx * 1.70;
    var press = 0;
    if (b.ultAct > 0) {
      var wd = (b.ch.ultWind || 0.20);
      press = Math.min(1, Math.max(0, b.ultT / Math.max(0.04, wd * 0.7)));
    }
    // the gloved forearm coming off the body's skin into the grip
    ctx.save();
    var ax0 = wx(b.x + Math.cos(ang) * b.r * 0.42), ay0 = wy(b.y + Math.sin(ang) * b.r * 0.42);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax0, ay0); ctx.lineTo(hx, hy);
    ctx.strokeStyle = 'rgba(6,9,13,.95)'; ctx.lineWidth = s * 0.34; ctx.stroke();
    ctx.strokeStyle = '#39424F'; ctx.lineWidth = s * 0.22; ctx.stroke();
    ctx.restore();
    paintDetonator(hx, hy, s, ang + Math.PI * 0.5, press);
  }

  // both seats, whoever is a bomber (a mirror match holds two remotes)
  function drawBomberRemotes() {
    for (var s = 0; s < nSide(); s++) {
      var b = S.st.b[s];
      if (!b || !b.ch || b.ch.id !== 'bomber') continue;
      drawBomberRemote(b, s);
    }
  }

  function drawBombs() {
    var bm = S.st && S.st.bombs;
    if (!bm || !bm.length) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    for (var i = 0; i < bm.length; i++) {
      var p = bm[i];
      var own = S.st.b[p.side];
      var u = own ? Math.max(0, Math.min(1, own.ult || 0)) : 0;
      var casting = !!(own && own.ultAct > 0);
      var bl;
      if (casting) bl = 0.55 + 0.45 * Math.sin(S.now * 47 + i * 0.8);
      else {
        // the stack's LEDs beat faster as the remote's gauge fills (5 -> 13 Hz)
        var hz = 5 + 8 * u;
        bl = 0.45 + 0.55 * Math.sin(S.now * hz * 6.2832 + i * 0.7);
      }
      var x = wx(p.x), y = wy(p.y);
      var s = p.r * 2 * unitPx * 1.12;
      var ang;
      if (p.stuck) {
        if (p.host) ang = (p.host.ang || 0) + (p.offA - p.hostA);
        else {
          // a wall pack lies flat against the edge, half a thickness inward
          ang = (p.ang || 0) + Math.PI * 0.5;
          x += (p.wall ? p.wall.nx : 0) * s * 0.30;
          y += (p.wall ? p.wall.ny : 0) * s * 0.30;
        }
      } else {
        // 💣 THE ARC IS DRAWN (2026-12-16) — a pack in flight leaves the last
        // 0.16 s of its own parabola behind it: six cold dots, each read back
        // off the physics the engine is running (x = p.x - vx·k, y = p.y -
        // vy·k + ½·bombGrav·k²), so a single frame shows a bomb FALLING along a
        // curve instead of a packet sliding down a line. Purely a picture: the
        // simulation has no trail.
        var bg = (E.STATS && E.STATS.bombGrav) || 110;
        for (var ti = 9; ti >= 1; ti--) {
          var kk = ti * 0.023;
          var tx1 = wx(p.x - p.vx * kk);
          var ty1 = wy(p.y - p.vy * kk + 0.5 * bg * kk * kk);
          var fk = 1 - ti / 10;
          ctx.globalAlpha = 0.10 + 0.46 * fk;
          ctx.fillStyle = ultCol('bomber', p.side).a;
          ctx.beginPath();
          ctx.arc(tx1, ty1, s * (0.07 + 0.17 * fk), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ang = (p.ang || 0) + S.now * 7.0;
      }
      paintC4Pack(x, y, s, ang, bl);
      // during the click every pack on the field wears the same hot ring, so the
      // stack the remote is about to spend is lit before it goes
      if (casting) {
        var pu = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(S.now * 38 + i * 0.9));
        ctx.beginPath(); ctx.arc(x, y, s * 0.82, 0, Math.PI * 2);
        ctx.strokeStyle = hexA(ultCol('bomber', p.side).b, 0.50 * pu);
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ============================================ 💣 THE ISAAC BLAST (2026-12-16)
     The user's word on the detonation: "바인딩 오브 아이작 폭탄 터지는 것처럼".
     Isaac's bomb is not a smooth fireball — it is a CLUSTER of fat rounded
     blobs: a white-hot centre, a ring of cream puffs, a warm yellow-orange
     belly behind them, a charcoal rim of smoke, and a black soot mark left on
     the floor once the light is gone.

     So one blast is drawn in four passes, all of them off ONE cached blob
     sprite per colour (a radial gradient built once per frame is what made the
     old fire cost 0.14 ms a pack, and a forty-pack DETONATE is one click):
       pass 1  CHARCOAL  — the dark puffs at the rim, drawn FIRST so every
                           bright blob sits on top of them
       pass 2  AMBER     — the warm belly (yellow-orange), a touch inside
       pass 3  CREAM     — the bright cream cluster, the body of the cloud
       pass 4  WHITE     — a fast white flash at the centre, gone in ~0.12 s
     Each blob grows out of its own start size, drifts outward and fades to
     nothing; the cluster is what reads as "폭발" at a glance, and because the
     puffs are round and hard-edged the blast keeps the cartoon weight Isaac's
     has instead of a soft glow.

     Nothing here is simulated: the blast points are the engine's own
     `bombblast` events, the size is the pack's own radius, and the soot is the
     same point again on the floor.
     ====================================================================== */
  var PUFF_SPR = {};
  function puffSprite(col) {
    if (PUFF_SPR[col]) return PUFF_SPR[col];
    var c = document.createElement('canvas');
    c.width = c.height = 96;
    var g2 = c.getContext('2d');
    var g = g2.createRadialGradient(48, 48, 0, 48, 48, 48);
    // flat to the very edge: a cartoon blob, not a lens glow
    g.addColorStop(0, hexA(col, 1));
    g.addColorStop(0.93, hexA(col, 1));
    g.addColorStop(0.985, hexA(col, 0.45));
    g.addColorStop(1, hexA(col, 0));
    g2.fillStyle = g;
    g2.fillRect(0, 0, 96, 96);
    PUFF_SPR[col] = c;
    return c;
  }

  var BOOM_COL = { core: '#FFFFFF', cream: '#FFF1B0', amber: '#FFB71C',
                   ember: '#FF6E08', char: '#231E19' };

  // one blast record: the four shells are built here once (angles, start radii,
  // drift, delays), then only drawn — a DETONATE can throw thirty of these in
  // one frame and none of them should cost a gradient
  function isaacBoom(x, y, r, big, side) {
    var life = big ? 0.94 : 0.78;
    // v23.1.2 — boom palette restored to original fire BOOM_COL in all modes
    var BCOL = BOOM_COL;
    var b = { x: x, y: y, t: 0, life: life, r: r, big: !!big,
              rings: [{ c: BCOL.char, n: big ? 12 : 10, d0: 0.86, d1: 1.55, r0: 0.26, r1: 0.50, del: 0.08, lf: 0.74, up: -0.72, ou: 0 },
                      { c: BCOL.ember, n: big ? 8 : 7, d0: 0.60, d1: 1.32, r0: 0.30, r1: 0.52, del: 0.04, lf: 0.56, up: -0.36, ou: 1 },
                      { c: BCOL.amber, n: big ? 8 : 7, d0: 0.42, d1: 1.10, r0: 0.30, r1: 0.52, del: 0.02, lf: 0.50, up: -0.24, ou: 1 },
                      { c: BCOL.cream, n: big ? 9 : 8, d0: 0.26, d1: 0.92, r0: 0.26, r1: 0.46, del: 0.00, lf: 0.42, up: -0.14, ou: 1 }],
              puffs: [], pal: BCOL };
    for (var ri = 0; ri < b.rings.length; ri++) {
      var R = b.rings[ri];
      for (var i = 0; i < R.n; i++) {
        var a = (i / R.n) * Math.PI * 2 + awHash(i * 7.3 + ri * 31.7) * 1.9;
        var d = R.d0 + awHash(i * 3.1 + ri * 17.3) * (R.d1 - R.d0);
        b.puffs.push({ sp: R.c, a: a, d: d * r, ou: R.ou,
                       r0: R.r0 * r, r1: R.r1 * r * (0.70 + awHash(i * 11.3) * 0.62),
                       del: R.del + awHash(i * 5.7 + ri) * 0.06,
                       lf: R.lf * (0.84 + awHash(i * 13.1 + ri * 3) * 0.34),
                       drift: R.up * r * (0.6 + awHash(i * 2.3) * 0.9) });
      }
    }
    S.booms.push(b);
    if (S.booms.length > 18) S.booms.shift();

    // the soot on the mat, and the debris the blast throws
    S.scorch.push({ x: x, y: y, r: r * 1.15, t: 0, life: 4.6,
                    seed: Math.floor(Math.random() * 9999) });
    if (S.scorch.length > 24) S.scorch.shift();
    var nAsh = big ? 12 : 7;
    for (var k = 0; k < nAsh; k++) {
      var aa = Math.random() * Math.PI * 2;
      var sp = (0.9 + Math.random() * 1.5) * r * uPX();
      S.ash.push({ x: wx(x), y: wy(y),
                   vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp * 0.75 - 42,
                   s: (0.9 + Math.random() * 1.5) * unitPx * 0.5,
                   rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 14,
                   t: 0, life: 0.42 + Math.random() * 0.34,
                   dark: Math.random() < 0.55 });
    }
    if (S.ash.length > 120) S.ash.splice(0, S.ash.length - 120);
  }

  // the soot the blast leaves on the FLOOR — drawn under every body, straight
  // onto the mat, so it reads as a mark on the ground and not as a sprite
  function drawScorch() {
    if (!S.scorch.length) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    for (var i = 0; i < S.scorch.length; i++) {
      var sc = S.scorch[i];
      var k = sc.t / sc.life;
      var a = 0.62 * Math.pow(1 - k, 1.5);
      if (a < 0.012) continue;
      var x = wx(sc.x), y = wy(sc.y);
      var rr = sc.r * unitPx * (0.85 + 0.35 * Math.min(1, k * 6));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#0B0A09';
      ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.82, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = a * 0.75;
      ctx.fillStyle = '#000000';
      for (var j = 0; j < 5; j++) {
        var ha = awHash(sc.seed + j * 5.1) * 6.2832;
        var hd = awHash(sc.seed + j * 9.7) * 0.55 * rr;
        var hr = rr * (0.20 + awHash(sc.seed + j * 3.3) * 0.24);
        ctx.beginPath();
        ctx.arc(x + Math.cos(ha) * hd, y + Math.sin(ha) * hd * 0.7, hr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // the blast itself, in the four passes above; `uPX()` is one world unit in
  // screen px (the same measure every other fx uses)
  function uPX() { return unitPx; }
  function drawBooms() {
    if (!S.booms.length) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    for (var i = 0; i < S.booms.length; i++) {
      var b = S.booms[i];
      var x = wx(b.x), y = wy(b.y);
      var T = b.t;
      var BC = b.pal || BOOM_COL;   // v23.1.0 — 2v2 team blast palette (resolved at spawn)
      // ① the light UNDER the cloud — a white-hot flash for the first frames and
      // a warm halo just outside it, drawn FIRST so the cartoon blobs sit
      // crisply in front of the light instead of drowning in it
      var fk = T / 0.17;
      if (fk < 1) {
        var fr = b.r * unitPx * (0.62 + 0.78 * Math.pow(fk, 0.38));
        ctx.globalAlpha = (1 - fk * fk) * 0.98;
        ctx.drawImage(puffSprite(BC.core), x - fr, y - fr, fr * 2, fr * 2);
        ctx.globalAlpha = (1 - fk) * 0.40;
        var fr2 = fr * 1.28;
        ctx.drawImage(puffSprite(BC.amber), x - fr2, y - fr2, fr2 * 2, fr2 * 2);
      }
      // ② the cluster on top of it: every blob grows out of its start size,
      // drifts out and fades — the dark rim first, the cream cluster last, so
      // the bright core is always on top of the smoke. The bright blobs (ou) are
      // what make it read as Isaac: each one is stamped with a slightly larger
      // CHARCOAL blob underneath first, so the cream blob has the dark cartoon
      // edge the reference's explosion has instead of a lens flare's glow.
      for (var p = 0; p < b.puffs.length; p++) {
        var pf = b.puffs[p];
        var tt = T - pf.del;
        if (tt <= 0) continue;
        var k = tt / pf.lf;
        if (k >= 1) continue;
        // the grow is front-loaded (a blast BLOOMS, it does not ease in) and
        // the fade is held at full for the first third, then drops away
        var e = Math.pow(k, 0.42);
        var rr = (pf.r0 + (pf.r1 - pf.r0) * e) * unitPx;
        var cx2 = x + Math.cos(pf.a) * pf.d * e * unitPx;
        var cy2 = y + Math.sin(pf.a) * pf.d * e * unitPx + pf.drift * e * unitPx;
        var al = pf.sp === BC.char ? 0.72 * Math.min(1, 2.2 * (1 - k))
                                        : Math.min(1, 3.2 * (1 - k));
        if (pf.ou) {
          // the cartoon edge: a charcoal blob a little larger underneath, then
          // the colour on top — the dark rim that is left showing is the line
          // the reference draws around every blob
          ctx.globalAlpha = al;
          ctx.drawImage(puffSprite(BC.char), cx2 - rr * 1.13, cy2 - rr * 1.13,
                        rr * 2.26, rr * 2.26);
          ctx.drawImage(puffSprite(pf.sp), cx2 - rr, cy2 - rr, rr * 2, rr * 2);
        } else {
          ctx.globalAlpha = al;
          ctx.drawImage(puffSprite(pf.sp), cx2 - rr, cy2 - rr, rr * 2, rr * 2);
        }
      }
      // ③ and the light lets go: the flash has burned out by now, so nothing
      // is drawn over the cluster while it cools
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // the ash and debris — small dark chips that fly out, fall and go out
  function drawAsh() {
    if (!S.ash.length) return;
    ctx.save();
    for (var i = 0; i < S.ash.length; i++) {
      var a = S.ash[i];
      var k = a.t / a.life;
      if (k >= 1) continue;
      ctx.globalAlpha = (1 - k) * (1 - k) * 0.95;
      ctx.fillStyle = a.dark ? '#211C17' : '#6B5B4A';
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot + a.vr * a.t);
      var s = a.s * (1 - 0.35 * k);
      ctx.fillRect(-s * 0.5, -s * 0.5, s, s * 0.8);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // 💣 one pack's own blast: the cluster above at the pack's size, with its own
  // soot and chips. No sound and no hit-stop — the `detonate` frame owns both,
  // so a thirty-pack stack is ONE 쾅, not thirty.
  function bombBlastFx(e) {
    isaacBoom(e.x, e.y, 9.2 + Math.random() * 0.8, false, e.s);
  }

  // 💣 a pack latching onto the wall: a small grey puff in the direction it met
  // the edge, one thin ring, and the stick's own "쩍" (throttled, so a full stack
  // of wall packs never machine-guns the speaker)
  function bombWallFx(e) {
    var x = wx(e.x), y = wy(e.y);
    sparkCone(x, y, Math.cos(e.a || 0), Math.sin(e.a || 0), 4, '#C3CEDC', 90, 0.9);
    ring(e.x, e.y, (P[e.s] || PAL.bomber).bright, 1.2);
    if (S.now - S.stickT > 0.055) {
      S.stickT = S.now;
      playSfx('stick_bomber', { x: e.x, y: e.y });
    }
  }

  /* ------------------------------------------------------------ ultimate fx */
  // The page's side of an ultimate: the beam a shooter fires, the spike ring a
  // thorn raises, the flare a swarm wears, the vortex a dagger turns into and
  // the hot line of a spear's lunge. Every drawing below READS the engine's own
  // state (ultT / ultAct / ultR / ultLen / ultAim), so the picture is the rule.
  function drawUltFx() {
    if (!S.st) return;
    var i, s, b, ch, pal, cx, cy, r;

    // ---- 🔱 THE CRIMSON WAKE : the straight line a FATE-SEALED dash cut. It is
    // drawn from the exact origin the engine named (`ultdash`) to where the body
    // is now, so it can only ever be the line the engine really flew. Once the
    // dash is over the line stays where it ended for 0.30 s and fades, which is
    // what makes the pass readable on a 60 fps frame grab.
    for (s = 0; s < nSide(); s++) {
      var DL = S.dashLine[s];
      if (!DL) continue;
      var dlb = S.st.b[s];
      var dlive = ultVis(dlb) && (dlb.ultT >= ((dlb.ch && dlb.ch.ultWind) || 0)) && dlb.ultDashOn;
      var x1 = wx(DL.x0), y1 = wy(DL.y0), x2, y2;
      if (dlive) { x2 = wx(dlb.x); y2 = wy(dlb.y); DL.x1 = dlb.x; DL.y1 = dlb.y; }
      else if (DL.x1 !== undefined) { x2 = wx(DL.x1); y2 = wy(DL.y1); }
      else { x2 = x1; y2 = y1; }
      var df = dlive ? 1 : Math.max(0, 1 - DL.t / 0.30);
      if (df <= 0.01) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      fxGCO(s);            // v23.1.1 — BLACK ink (source-over) / SILVER light (lighter)
      ctx.lineCap = 'round';
      // v23.2.0 — BLACK (흑섬): the ink beam wears a silver-white rim line
      var dlCore = fxIsBlackSide(s) ? '#E2E8F0' : '#FFFFFF';
      // the red glow the line leaves in the air
      ctx.globalAlpha = 0.20 * df;
      ctx.strokeStyle = ultCol('spear', s).b; ctx.lineWidth = 34;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      // the beam of the cut
      ctx.globalAlpha = 0.82 * df;
      ctx.strokeStyle = ultCol('spear', s).a; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      // white-hot core, thinner than the eye expects
      ctx.globalAlpha = 0.95 * df;
      ctx.strokeStyle = dlCore; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      // the tip, while the ghost is still moving
      if (dlive) {
        ctx.globalAlpha = 0.95;
        ctx.beginPath(); ctx.arc(x2, y2, 7, 0, Math.PI * 2);
        ctx.fillStyle = dlCore; ctx.fill();
        ctx.globalAlpha = 0.30;
        ctx.beginPath(); ctx.arc(x2, y2, 18, 0, Math.PI * 2);
        ctx.fillStyle = ultCol('spear', s).a; ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // ---- MEGA LASER : a thick ray from the muzzle to the far wall, clipped to
    // the floor so it never spills over the stat cards underneath
    if (S.beams.length) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      for (i = 0; i < S.beams.length; i++) {
        var bm = S.beams[i];
        var k = bm.t / bm.life;
        var bp = P[bm.side];
        var mblk = fxIsBlackSide(bm.side);   // v23.1.1 — BLACK mega laser = ink ray
        if (team2v2()) ctx.globalCompositeOperation = mblk ? 'source-over' : 'lighter';
        var x0 = wx(bm.x), y0 = wy(bm.y);
        var dx = Math.cos(bm.ang), dy = Math.sin(bm.ang);
        var L = 1900;
        var w0 = 30 * (1 - k * 0.5) + 7;
        ctx.lineCap = 'round';
        if (mblk) {
          // v23.2.0 — BLACK (흑섬) MEGA LASER: source-over.  A black ray wrapped
          // in a thin silver-white rim: CBD5E1 halo -> E2E8F0 edge -> #050608 body
          // -> #0D1017 ink core.  Never a white-hot core line.
          ctx.globalAlpha = Math.max(0, 1 - k) * 0.30;
          ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = w0 * 1.78;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * L, y0 + dy * L); ctx.stroke();
          ctx.globalAlpha = Math.min(1, Math.max(0, 1 - k) * 0.95);
          ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = w0 * 1.44;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * L, y0 + dy * L); ctx.stroke();
          ctx.globalAlpha = Math.min(1, Math.max(0, 1 - k) * 1.35);
          ctx.strokeStyle = '#050608'; ctx.lineWidth = w0 * 1.16;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * L, y0 + dy * L); ctx.stroke();
          ctx.globalAlpha = Math.min(1, Math.max(0, 1 - k) * 2.0);
          ctx.strokeStyle = '#0D1017'; ctx.lineWidth = w0 * 0.46;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * L, y0 + dy * L); ctx.stroke();
          // muzzle burst: ink disc inside a silver-white ring
          ctx.globalAlpha = Math.max(0, 1 - k * 1.6);
          if (i === S.beams.length - 1) {
            ctx.beginPath();
            ctx.arc(x0, y0, 22 + 40 * k, 0, Math.PI * 2);
            ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 4; ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(x0, y0, 12 + 22 * k, 0, Math.PI * 2);
          ctx.fillStyle = '#050608'; ctx.fill();
          ctx.strokeStyle = '#F1F5F9'; ctx.lineWidth = 2.4; ctx.stroke();
          ctx.globalAlpha = 1;
          continue;
        }
        // three layers: a soft halo, the body of the ray, and a white-hot core
        // — the brief's "blindingly bright" mega laser (SILVER: additive light)
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.22;
        ctx.strokeStyle = bp.main; ctx.lineWidth = w0 * 2.8;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * L, y0 + dy * L); ctx.stroke();
        ctx.globalAlpha = Math.min(1, Math.max(0, 1 - k) * 1.25);
        ctx.strokeStyle = bp.bright; ctx.lineWidth = w0 * 1.15;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * L, y0 + dy * L); ctx.stroke();
        ctx.globalAlpha = Math.min(1, Math.max(0, 1 - k) * 2.2);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w0 * 0.62;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * L, y0 + dy * L); ctx.stroke();
        // muzzle burst: white core inside a hot ring
        ctx.globalAlpha = Math.max(0, 1 - k * 1.6);
        if (i === S.beams.length - 1) {
          ctx.beginPath();
          ctx.arc(x0, y0, 22 + 40 * k, 0, Math.PI * 2);
          ctx.strokeStyle = bp.bright; ctx.lineWidth = 4; ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x0, y0, 12 + 22 * k, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    // ---- 🧛 PIERCING BLOOD : the thin high-pressure jet of blood (천혈, v5).
    //     One thread from the muzzle to the WALL, clipped to the floor. The v5
    //     rules the user gave live in this block:
    //       ① ONE THICKNESS — `bm.hw` is a FIXED thin half-width (1.22 u, half
    //          the shooter's MEGA LASER). The price no longer fattens the jet:
    //          it lengthens the pour (`bm.dur`), so width says "blood", time
    //          says "how much".
    //       ② DARK BLOOD — no pink, no fluorescence, no white-hot core: a
    //          near-black clotted rim, wine and blood-red body, and a DEEPER red
    //          down its heart (compressed blood reads dark, not bright).
    //       ③ IT MOVES — while the cast is live the angle and origin are
    //          re-read off the caster every frame (the engine's `ultAim` turns
    //          after the foe at 4.6 rad/s), so the stream CHASES the opponent
    //          and the wall it ends on travels with it.
    if (S.bbeams.length) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      for (i = 0; i < S.bbeams.length; i++) {
        var bm = S.bbeams[i];
        tfxOn(bm.side);
        // ③ THE CHASE — the caster owns the line for as long as its cast runs
        if (bm.live) {
          var lb = S.st && S.st.b[bm.side];
          if (lb && lb.ultAct > 0 && lb.ultAim !== undefined &&
              lb.ultT >= ((lb.ch.ultWind) || 0)) {
            bm.ang = lb.ultAim; bm.x = lb.x; bm.y = lb.y;
          } else {
            bm.live = false;
            bm.endT = bm.t;
          }
        }
        var bfade = bm.live ? 1 : Math.max(0, 1 - (bm.t - (bm.endT === undefined ? bm.dur : bm.endT)) / 0.32);
        if (bfade <= 0.004) continue;
        var x0 = wx(bm.x), y0 = wy(bm.y);
        var dx = Math.cos(bm.ang), dy = Math.sin(bm.ang);
        var nx = -dy, ny = dx;
        // the jet ends on the MAT'S EDGE — the same wall point the engine named
        // on every tick (bloodwall), so the picture and the splatter agree
        var txw = dx > 1e-6 ? (AR.x + AR.s - x0) / dx : (dx < -1e-6 ? (AR.x - x0) / dx : 1e9);
        var tyw = dy > 1e-6 ? (AR.y + AR.s - y0) / dy : (dy < -1e-6 ? (AR.y - y0) / dy : 1e9);
        var Lw = Math.max(10, Math.min(txw, tyw));
        var x1 = x0 + dx * Lw, y1 = y0 + dy * Lw;
        var W = Math.max(2.2, bm.hw * unitPx) * 2;      // the width it cuts with
        ctx.lineCap = 'round';
        var bblk = fxIsBlackSide(bm.side);   // v23.1.1 — 2v2: BLACK ink jet / SILVER silver light

        if (team2v2() && bblk) {
          // ================================================================
          // v23.2.0 — BLACK (흑섬) PIERCING BLOOD: the jet is INK (source-over)
          // wrapped in a thin SILVER-WHITE rim.  A soft CBD5E1 halo, a crisp
          // #E2E8F0 rim, then the black body runs #050608 -> #080A0F -> #0D1017
          // -> #080A0F -> #050608 across the flow; its heart is darkest ink.
          // ================================================================
          ctx.globalCompositeOperation = 'source-over';
          // ① the pressure aura — a wider silver-white haze behind the rim
          ctx.globalAlpha = bfade;
          ctx.strokeStyle = 'rgba(203,213,225,0.34)';
          ctx.lineWidth = W * 1.92;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          // ② the SILVER-WHITE rim — thin and crisp around the black jet
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = W * 1.40;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          // ③ the BODY — a gradient across the flow: deep black -> ink -> ink core
          var gjet = ctx.createLinearGradient(x0 + nx * W * 0.62, y0 + ny * W * 0.62,
                                              x0 - nx * W * 0.62, y0 - ny * W * 0.62);
          gjet.addColorStop(0.00, '#050608');
          gjet.addColorStop(0.24, '#080A0F');
          gjet.addColorStop(0.50, '#0D1017');
          gjet.addColorStop(0.74, '#080A0F');
          gjet.addColorStop(1.00, '#050608');
          ctx.globalAlpha = bfade;
          ctx.strokeStyle = gjet;
          ctx.lineWidth = W;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          //    ...the compressed heart, darker than the skin
          ctx.strokeStyle = 'rgba(5,6,8,' + (0.70 * bfade).toFixed(3) + ')';
          ctx.lineWidth = W * 0.34;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          ctx.globalAlpha = 1;
          // ③b OFF-THE-JET SPRAY — ink droplets flung clear of the flow
          for (var sj = 0; sj < 5; sj++) {
            var sq = (S.now * 1.9 + sj * 0.211) % 1;
            var ssgn = (sj % 2) ? 1 : -1;
            var srr = W * (0.55 + 0.85 * ((sj * 0.37) % 1));
            ctx.beginPath();
            ctx.arc(x0 + dx * Lw * sq + nx * ssgn * srr, y0 + dy * Lw * sq + ny * ssgn * srr,
                    Math.max(1.0, W * 0.075), 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(13,16,23,' + (0.90 * bfade).toFixed(3) + ')';
            ctx.fill();
            ctx.strokeStyle = 'rgba(226,232,240,' + (0.80 * bfade).toFixed(3) + ')';
            ctx.lineWidth = 1.0; ctx.stroke();
          }
          // ④ the HELICAL STRANDS — two gunmetal threads twisting round the ink
          for (var hs = 0; hs < 2; hs++) {
            var phase = hs * Math.PI + S.now * 15;
            ctx.beginPath();
            for (var q = 0; q <= 42; q++) {
              var qt = q / 42;
              var off = Math.sin(qt * 30 - phase) * W * 0.40;
              var qx = x0 + dx * Lw * qt + nx * off;
              var qy = y0 + dy * Lw * qt + ny * off;
              if (q === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
            }
            ctx.strokeStyle = hs ? 'rgba(241,245,249,' + (0.60 * bfade).toFixed(3) + ')'
                                 : 'rgba(203,213,225,' + (0.85 * bfade).toFixed(3) + ')';
            ctx.lineWidth = Math.max(1.1, W * (hs ? 0.05 : 0.09));
            ctx.stroke();
          }
          // ⑤ the PRESSURE BEATS — gunmetal rings running out along the jet
          for (var ri = 0; ri < 3; ri++) {
            var rp = (S.now * 1.5 + ri * 0.33) % 1;
            var rx0 = x0 + dx * Lw * 0.20 * ri;
            var ry0 = y0 + dy * Lw * 0.20 * ri;
            ctx.beginPath();
            ctx.ellipse(rx0, ry0, W * (0.75 + 1.5 * rp), W * (0.75 + 1.5 * rp) * 0.42,
                        bm.ang, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(226,232,240,' + (0.62 * (1 - rp) * bfade).toFixed(3) + ')';
            ctx.lineWidth = Math.max(1.0, W * 0.05 * (1 - rp));
            ctx.stroke();
          }
          // ⑥ the FOAM inside the flow — charcoal droplets swept toward the wall
          for (var dj = 0; dj < 7; dj++) {
            var dq = (S.now * 1.35 + dj * 0.143) % 1;
            var ddx = x0 + dx * Lw * dq;
            var ddy = y0 + dy * Lw * dq;
            var dsgn = (dj % 2) ? 1 : -1;
            ctx.beginPath();
            ctx.arc(ddx + nx * dsgn * W * 0.18, ddy + ny * dsgn * W * 0.18,
                    Math.max(1.0, W * (0.05 + 0.02 * Math.sin(dj * 1.7))), 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(226,232,240,' + (0.85 * bfade).toFixed(3) + ')';
            ctx.fill();
          }
          // ⑦ the MUZZLE — the ink bursting out of the body it came from
          var mg = ctx.createRadialGradient(x0, y0, W * 0.10, x0, y0, W * 3.0);
          mg.addColorStop(0, 'rgba(241,245,249,' + (0.80 * bfade).toFixed(3) + ')');
          mg.addColorStop(0.35, 'rgba(13,16,23,' + (0.80 * bfade).toFixed(3) + ')');
          mg.addColorStop(0.72, 'rgba(5,6,8,' + (0.42 * bfade).toFixed(3) + ')');
          mg.addColorStop(1, 'rgba(5,6,8,0)');
          ctx.fillStyle = mg;
          ctx.beginPath(); ctx.arc(x0, y0, W * 3.0, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
          continue;
        }
        if (team2v2()) {
          // ================================================================
          // v23.1.1 — SILVER PIERCING BLOOD: bright metallic silver / white
          // LIGHT (lighter).  The fixed v23.1.0 bug: the dark blood source
          // colours mapped down the ramp and the jet read as a dark gunmetal
          // bar.  Here SILVER runs the bright ramp #94A3B8 -> #CBD5E1 ->
          // #E2E8F0 -> #F8FAFC — a silver-white jet on the slate floor.
          // ================================================================
          // ① the AIR the jet pushes — a silver-slate halo
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(148,163,184,' + (0.30 * bfade).toFixed(3) + ')';
          ctx.lineWidth = W * 2.0;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          // ② the CLOTTED RIM — slate silver
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = W * 1.26;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          // ③ the BODY — bright silver across the flow, white-hot down the centre
          var gjet = ctx.createLinearGradient(x0 + nx * W * 0.62, y0 + ny * W * 0.62,
                                              x0 - nx * W * 0.62, y0 - ny * W * 0.62);
          gjet.addColorStop(0.00, '#94A3B8');
          gjet.addColorStop(0.24, '#CBD5E1');
          gjet.addColorStop(0.50, '#F8FAFC');
          gjet.addColorStop(0.74, '#CBD5E1');
          gjet.addColorStop(1.00, '#94A3B8');
          ctx.globalAlpha = bfade;
          ctx.strokeStyle = gjet;
          ctx.lineWidth = W;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          ctx.globalAlpha = 1;
          //    ...the compressed white heart down its middle
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(248,250,252,' + (0.70 * bfade).toFixed(3) + ')';
          ctx.lineWidth = W * 0.34;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          // ③b OFF-THE-JET SPRAY — silver droplets
          for (var sj = 0; sj < 5; sj++) {
            var sq = (S.now * 1.9 + sj * 0.211) % 1;
            var ssgn = (sj % 2) ? 1 : -1;
            var srr = W * (0.55 + 0.85 * ((sj * 0.37) % 1));
            ctx.beginPath();
            ctx.arc(x0 + dx * Lw * sq + nx * ssgn * srr, y0 + dy * Lw * sq + ny * ssgn * srr,
                    Math.max(1.0, W * 0.075), 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(203,213,225,' + (0.85 * bfade).toFixed(3) + ')';
            ctx.fill();
          }
          // ④ the HELICAL STRANDS — two white threads twisting round the flow
          for (var hs = 0; hs < 2; hs++) {
            var phase = hs * Math.PI + S.now * 15;
            ctx.beginPath();
            for (var q = 0; q <= 42; q++) {
              var qt = q / 42;
              var off = Math.sin(qt * 30 - phase) * W * 0.40;
              var qx = x0 + dx * Lw * qt + nx * off;
              var qy = y0 + dy * Lw * qt + ny * off;
              if (q === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
            }
            ctx.strokeStyle = hs ? 'rgba(248,250,252,' + (0.55 * bfade).toFixed(3) + ')'
                                 : 'rgba(148,163,184,' + (0.80 * bfade).toFixed(3) + ')';
            ctx.lineWidth = Math.max(1.1, W * (hs ? 0.05 : 0.09));
            ctx.stroke();
          }
          // ⑤ the PRESSURE BEATS — silver rings running out along the jet
          for (var ri = 0; ri < 3; ri++) {
            var rp = (S.now * 1.5 + ri * 0.33) % 1;
            var rx0 = x0 + dx * Lw * 0.20 * ri;
            var ry0 = y0 + dy * Lw * 0.20 * ri;
            ctx.beginPath();
            ctx.ellipse(rx0, ry0, W * (0.75 + 1.5 * rp), W * (0.75 + 1.5 * rp) * 0.42,
                        bm.ang, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(226,232,240,' + (0.50 * (1 - rp) * bfade).toFixed(3) + ')';
            ctx.lineWidth = Math.max(1.0, W * 0.05 * (1 - rp));
            ctx.stroke();
          }
          // ⑥ the FOAM inside the flow — bright droplets swept toward the wall
          for (var dj = 0; dj < 7; dj++) {
            var dq = (S.now * 1.35 + dj * 0.143) % 1;
            var ddx = x0 + dx * Lw * dq;
            var ddy = y0 + dy * Lw * dq;
            var dsgn = (dj % 2) ? 1 : -1;
            ctx.beginPath();
            ctx.arc(ddx + nx * dsgn * W * 0.18, ddy + ny * dsgn * W * 0.18,
                    Math.max(1.0, W * (0.05 + 0.02 * Math.sin(dj * 1.7))), 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(226,232,240,' + (0.80 * bfade).toFixed(3) + ')';
            ctx.fill();
          }
          // ⑦ the MUZZLE — silver-white light bursting out of the caster
          var mg = ctx.createRadialGradient(x0, y0, W * 0.10, x0, y0, W * 3.0);
          mg.addColorStop(0, 'rgba(248,250,252,' + (0.80 * bfade).toFixed(3) + ')');
          mg.addColorStop(0.35, 'rgba(203,213,225,' + (0.50 * bfade).toFixed(3) + ')');
          mg.addColorStop(1, 'rgba(148,163,184,0)');
          ctx.fillStyle = mg;
          ctx.beginPath(); ctx.arc(x0, y0, W * 3.0, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
          continue;
        }

        // ① the AIR the jet pushes — the one layer allowed to be wider than the
        //    flow (it is air); a faint dark pressure haze, never a glow
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(74,2,16,' + (0.34 * bfade).toFixed(3) + ')';
        ctx.lineWidth = W * 2.0;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();

        // ② the CLOTTED RIM — near-black crimson, just wider than the flow, so
        //    the jet has a hard edge on the floor instead of bleeding into it
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = '#1E0108';
        ctx.lineWidth = W * 1.26;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        // ③ the BODY — one stroke filled with a gradient ACROSS the flow
        //    (dark -> wine -> the lit face -> wine -> dark), which is what makes
        //    a flat line read as a round jet of liquid under pressure
        var gjet = ctx.createLinearGradient(x0 + nx * W * 0.62, y0 + ny * W * 0.62,
                                            x0 - nx * W * 0.62, y0 - ny * W * 0.62);
        gjet.addColorStop(0.00, '#3A0110');
        gjet.addColorStop(0.24, '#6B0116');
        gjet.addColorStop(0.50, '#9E1430');
        gjet.addColorStop(0.74, '#6B0116');
        gjet.addColorStop(1.00, '#2A010A');
        ctx.globalAlpha = bfade;
        ctx.strokeStyle = gjet;
        ctx.lineWidth = W;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.globalAlpha = 1;
        //    ...and the compressed, clotted heart down its middle (DARKER than
        //    the skin: the one shading the user asked to keep)
        ctx.strokeStyle = 'rgba(46,1,10,' + (0.55 * bfade).toFixed(3) + ')';
        ctx.lineWidth = W * 0.34;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();

        // ③b OFF-THE-JET SPRAY — a handful of droplets flung clear of the flow on
        //    their own clock, so the stream never reads as a printed bar
        for (var sj = 0; sj < 5; sj++) {
          var sq = (S.now * 1.9 + sj * 0.211) % 1;
          var ssgn = (sj % 2) ? 1 : -1;
          var srr = W * (0.55 + 0.85 * ((sj * 0.37) % 1));
          ctx.beginPath();
          ctx.arc(x0 + dx * Lw * sq + nx * ssgn * srr, y0 + dy * Lw * sq + ny * ssgn * srr,
                  Math.max(1.0, W * 0.075), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(122,8,28,' + (0.75 * bfade).toFixed(3) + ')';
          ctx.fill();
        }

        // ④ the HELICAL STRANDS — two threads twisting round the flow: what makes
        //    it read as liquid under pressure instead of a painted line
        for (var hs = 0; hs < 2; hs++) {
          var phase = hs * Math.PI + S.now * 15;
          ctx.beginPath();
          for (var q = 0; q <= 42; q++) {
            var qt = q / 42;
            var off = Math.sin(qt * 30 - phase) * W * 0.40;
            var qx = x0 + dx * Lw * qt + nx * off;
            var qy = y0 + dy * Lw * qt + ny * off;
            if (q === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
          }
          ctx.strokeStyle = hs ? 'rgba(150,32,48,' + (0.34 * bfade).toFixed(3) + ')'
                               : 'rgba(84,2,16,' + (0.62 * bfade).toFixed(3) + ')';
          ctx.lineWidth = Math.max(1.1, W * (hs ? 0.05 : 0.09));
          ctx.stroke();
        }

        // ⑤ the PRESSURE BEATS — rings running out along the jet, each one bigger
        //    than the last (dark crimson: no white in the water)
        for (var ri = 0; ri < 3; ri++) {
          var rp = (S.now * 1.5 + ri * 0.33) % 1;
          var rx0 = x0 + dx * Lw * 0.20 * ri;
          var ry0 = y0 + dy * Lw * 0.20 * ri;
          ctx.beginPath();
          ctx.ellipse(rx0, ry0, W * (0.75 + 1.5 * rp), W * (0.75 + 1.5 * rp) * 0.42,
                      bm.ang, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(150,22,44,' + (0.36 * (1 - rp) * bfade).toFixed(3) + ')';
          ctx.lineWidth = Math.max(1.0, W * 0.05 * (1 - rp));
          ctx.stroke();
        }

        // ⑥ the FOAM inside the flow — dark droplets swept toward the wall with it
        for (var dj = 0; dj < 7; dj++) {
          var dq = (S.now * 1.35 + dj * 0.143) % 1;
          var ddx = x0 + dx * Lw * dq;
          var ddy = y0 + dy * Lw * dq;
          var dsgn = (dj % 2) ? 1 : -1;
          ctx.beginPath();
          ctx.arc(ddx + nx * dsgn * W * 0.18, ddy + ny * dsgn * W * 0.18,
                  Math.max(1.0, W * (0.05 + 0.02 * Math.sin(dj * 1.7))), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(120,10,30,' + (0.70 * bfade).toFixed(3) + ')';
          ctx.fill();
        }

        // ⑦ the MUZZLE — the blood bursting out of the body it came from
        var mg = ctx.createRadialGradient(x0, y0, W * 0.10, x0, y0, W * 3.0);
        mg.addColorStop(0, 'rgba(140,13,36,' + (0.70 * bfade).toFixed(3) + ')');
        mg.addColorStop(0.35, 'rgba(74,2,16,' + (0.45 * bfade).toFixed(3) + ')');
        mg.addColorStop(1, 'rgba(74,2,16,0)');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(x0, y0, W * 3.0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    for (s = 0; s < nSide(); s++) {
      b = S.st.b[s]; ch = b.ch; pal = P[s];
      tfxOn(s);
      cx = wx(b.x); cy = wy(b.y);
      r = b.r * unitPx;
      if (!ultVis(b)) continue;
      var t = b.ultT, wind = ch.ultWind || 0;

      // the charge beat: every cast shows it, before anything else on that side
      drawUltCharge(b, s);
      // 🧛 PIERCING BLOOD's charge — the bead of its own blood compressed in
      // front of the body, its size the power the cast paid for (drawBloodCharge)
      if (ch.ultKind === 'blood') drawBloodCharge(b, s);
      // ⚔️ EXCALIBUR leaves one wide golden crescent across the swept arc
      if (b.id === 'sword') drawSwordCrescent(b);
      // 🐾 TOXIC BURST's charge: the venom gathers on three talon arcs pointed
      // down the locked line for the whole 0.50 s wind-up (there is no cut-in
      // covering it — the charge is the beat the arena shows)
      if (b.id === 'claw') drawClawCharge(b, s);

      if (ch.ultKind === 'aura' && b.ultR > 0.5) {
        // 🦔 SPIKE BARRIER — the shield reads as a MAGENTA energy barrier: the
        // eighteen teeth stand around the ball and breathe (a slow, faint
        // pulse — "지금 때리면 반사된다" without shouting), a hot rim holds the
        // ring, and the whole thing is drawn over the ball so a hit that
        // arrives is visibly arriving at the barrier. The cast has no motion:
        // this ring simply IS the ultimate while it stands.
        var R = b.ultR * unitPx, r0 = r * 0.92;
        var bpulse = 0.5 + 0.5 * Math.sin(S.now * 4.6);
        var MAG = '#ff4fd8', MAGH = '#ff9ae8';
        ctx.save();
        // soft magenta ground glow under the ring, breathing with the pulse
        ctx.globalAlpha = 0.10 + 0.06 * bpulse;
        ctx.beginPath(); ctx.arc(cx, cy, R + 10, 0, Math.PI * 2);
        ctx.fillStyle = MAG; ctx.fill();
        ctx.globalAlpha = 1;
        var n = 18;
        for (i = 0; i < n; i++) {
          var a2 = i / n * Math.PI * 2 + S.now * 0.55;
          var lk = 0.66 + 0.34 * Math.abs(Math.sin(i * 2.1 + S.now * 5.2)) * (0.55 + 0.45 * bpulse);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a2 - 0.12) * r0, cy + Math.sin(a2 - 0.12) * r0);
          ctx.lineTo(cx + Math.cos(a2) * R * lk, cy + Math.sin(a2) * R * lk);
          ctx.lineTo(cx + Math.cos(a2 + 0.12) * r0, cy + Math.sin(a2 + 0.12) * r0);
          ctx.closePath();
          ctx.fillStyle = 'rgba(255,79,216,' + (0.42 + 0.24 * bpulse).toFixed(3) + ')';
          ctx.fill();
          ctx.strokeStyle = MAGH; ctx.lineWidth = 1.4; ctx.stroke();
        }
        // the rim: a hot magenta line inside a wider, fainter one
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.strokeStyle = MAGH;
        ctx.globalAlpha = 0.65 + 0.30 * bpulse;
        ctx.lineWidth = 2.2; ctx.stroke();
        ctx.globalAlpha = 0.22 + 0.16 * bpulse;
        ctx.lineWidth = 6; ctx.stroke();
        ctx.globalAlpha = 1;
        // and the white-hot skin right on the ball, so the shield reads as ON
        ctx.beginPath(); ctx.arc(cx, cy, r0 + 1.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.20 + 0.22 * bpulse).toFixed(3) + ')';
        ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
      } else if (ch.ultKind === 'swarm') {
        // 🧬 SHADOW FRENZY — every cell wears a violet flare ring
        var cells = E.cloneCells(S.st, s);
        for (i = 0; i < cells.length; i++) {
          var cc = cells[i];
          var pk = 0.5 + 0.5 * Math.sin(S.now * 12 + i * 1.7);
          ctx.beginPath();
          ctx.arc(wx(cc.x), wy(cc.y), cc.r * unitPx + 3 + pk * 3, 0, Math.PI * 2);
          ctx.strokeStyle = rgba(pal, 0.34 + 0.40 * pk);
          ctx.lineWidth = 2.6; ctx.stroke();
        }
      } else if (b.id === 'dagger') {
        // 🗡️ SPINNING SLASH — the blades' own wake (drawDaggerTrail) IS the
        // vortex; the cast adds only the two hot edges of it: a white-cyan
        // streak riding just behind each point and the point's spark. Clipped
        // to the floor so a cast near a wall never spills onto the stat cards.
        ctx.save();
        ctx.beginPath();
        ctx.rect(AR.x, AR.y, AR.s, AR.s);
        ctx.clip();
        ctx.globalCompositeOperation = 'lighter';
        var tipR = (b.r + E.wepLen(b)) * unitPx;
        for (i = 0; i < 2; i++) {
          var ab = b.wep.ang + i * Math.PI;
          for (var g = 0; g < 6; g++) {
            var tail = 1 - g / 6;
            var a0 = ab - 0.62 * (g + 0.9) / 6, a1 = ab - 0.62 * g / 6;
            ctx.beginPath();
            ctx.arc(cx, cy, tipR * 0.95, a0, a1 + 0.008);
            ctx.strokeStyle = hexA(g > 2 ? '#22D3EE' : '#34D399', 0.55 * Math.pow(tail, 1.2));
            ctx.lineWidth = (1.0 + 3.4 * Math.pow(tail, 1.4));
            ctx.lineCap = 'round';
            ctx.stroke();
          }
          var tpx = cx + Math.cos(ab) * tipR * 0.98, tpy = cy + Math.sin(ab) * tipR * 0.98;
          ctx.beginPath();
          ctx.arc(tpx, tpy, 2.0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(224,242,254,.62)';
          ctx.fill();
        }
        ctx.restore();
      } else if (b.id === 'spear' && t > wind) {
        // 🔱 CRIMSON THRUST — the lance's own wake is drawn with the weapon
        // itself (spearShock: Mach cones + speed streaks); the old gold hot
        // line that used to sit here read as a second weapon
      } else if (ch.ultKind === 'beam' && t < wind) {
        // 🔫 MEGA LASER — the telegraph: a thin dashed line to the firing line
        var bu = b.ultAim === undefined ? 0 : b.ultAim;
        var bx2 = Math.cos(bu), by2 = Math.sin(bu);
        ctx.save();
        ctx.setLineDash([9, 9]);
        ctx.strokeStyle = rgba(pal, 0.55);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + bx2 * 1200, cy + by2 * 1200);
        ctx.stroke();
        ctx.restore();
      }
      // a pulsing halo where a colossal weapon is being built
      if (ch.ultKind === 'blade' && ch.shape) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * (1.5 + 0.12 * Math.sin(S.now * 9)), 0, Math.PI * 2);
        ctx.strokeStyle = rgba(pal, 0.34 + 0.20 * Math.sin(S.now * 18));
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }

    tfxOff();
    // 🔨 the lightning the smash throws (and its crackle) — drawn over the
    // fighters, inside the arena so it never reaches the stat cards
    if (S.bolts.length) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      drawBolts();
      ctx.restore();
    }

    // 🔱 the line CRIMSON THRUST locked onto, still burning for a moment
    if (S.lock) {
      var lk = S.lock, lf = 1 - lk.t / lk.life;
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      ctx.globalAlpha = Math.max(0, lf) * 0.6;
      ctx.setLineDash([18, 13]);
      ctx.lineDashOffset = -S.now * 110;
      ctx.beginPath();
      ctx.moveTo(lk.x, lk.y);
      ctx.lineTo(lk.x + Math.cos(lk.a) * 1500, lk.y + Math.sin(lk.a) * 1500);
      ctx.strokeStyle = ultCol('spear', lk.s).a;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // 🦔 REFLECT FX — see reflectStrike(): the attacker's body erupting in
  // spikes, and the flash/rings under it. Drawn over the bodies and clipped to
  // the floor, so a reflected blow never spills onto the stat cards underneath.
  // (The counter-beam and its zigzag arcs are gone — the spikes are the answer.)

  function drawReflectFx() {
    if (!S.refHits.length) return;
    var i, k, f, h, bar;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (i = 0; i < S.refHits.length; i++) {
      h = S.refHits[i];
      k = h.t / h.life;
      f = Math.max(0, 1 - k);
      bar = h.bar === 1;
      ctx.globalAlpha = 1;
      var R = h.r + (bar ? 250 : 24) * k + 8;
      var grd = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, R);
      if (bar) {
        grd.addColorStop(0, 'rgba(255,255,255,' + (0.95 * f).toFixed(3) + ')');
        grd.addColorStop(0.18, 'rgba(255,190,250,' + (0.60 * f).toFixed(3) + ')');
        grd.addColorStop(0.44, 'rgba(255,46,196,' + (0.34 * f).toFixed(3) + ')');
        grd.addColorStop(0.72, 'rgba(225,29,156,' + (0.16 * f).toFixed(3) + ')');
        grd.addColorStop(1, 'rgba(255,79,216,0)');
      } else {
        // an ordinary share keeps the old flash exactly
        grd.addColorStop(0, 'rgba(255,255,255,' + (0.80 * f).toFixed(3) + ')');
        grd.addColorStop(0.30, 'rgba(255,140,240,' + (0.42 * f).toFixed(3) + ')');
        grd.addColorStop(0.62, 'rgba(255,79,216,' + (0.18 * f).toFixed(3) + ')');
        grd.addColorStop(1, 'rgba(255,79,216,0)');
      }
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(h.x, h.y, R, 0, Math.PI * 2); ctx.fill();
      var e2 = 1 - Math.pow(1 - k, 2.2);
      if (bar) {
        // 🦔 THE 100 % HIT, three body-sized waves: deep magenta out front
        // (out to ~half the arena width), hot magenta behind it, a white wave
        // at the core — each on its own fast-out/slow-tail phase so they read
        // as three separate rings instead of one blur
        var waves = [
          [h.r * 0.92 + 300 * e2,                    '#e11d9c', 8.0, 1.15],
          [h.r * 0.92 + 240 * (1 - Math.pow(1 - Math.min(1, k * 1.22), 2.0)), '#ff2ec4', 5.6, 1.35],
          [h.r * 0.92 + 180 * (1 - Math.pow(1 - Math.min(1, k * 1.45), 1.9)), '#ffffff', 3.2, 1.20]
        ];
        for (var wi = 0; wi < waves.length; wi++) {
          ctx.globalAlpha = Math.min(1, (1 - k) * (1 - k) * waves[wi][3]);
          ctx.strokeStyle = waves[wi][1];
          ctx.lineWidth = waves[wi][2] * (1 - k * 0.5);
          ctx.beginPath(); ctx.arc(h.x, h.y, waves[wi][0], 0, Math.PI * 2); ctx.stroke();
        }
      } else {
        // THE MAGENTA SHOCKWAVE: the ring an ordinary share leaves ON the
        // attacker — fast out, then a slow tail
        var rad = h.r * 0.92 + 42 * e2;
        ctx.globalAlpha = Math.min(1, (1 - k) * (1 - k) * 1.05);
        ctx.strokeStyle = '#ff4fd8';
        ctx.lineWidth = 2.6 * (1 - k * 0.55);
        ctx.beginPath(); ctx.arc(h.x, h.y, rad, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ff9ae8';
        ctx.lineWidth = 1.2 * (1 - k * 0.55);
        ctx.beginPath(); ctx.arc(h.x, h.y, rad * 0.86, 0, Math.PI * 2); ctx.stroke();
      }
      // 🦔 the body itself pays: the spike bundle tears out through it
      drawRefSpikes(h, bar);
      // a hard white core on the first half of the flash only
      if (k < (bar ? 0.42 : 0.5)) {
        var kc = bar ? 0.42 : 0.5;
        ctx.globalAlpha = 1 - k / kc;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r * (bar ? 0.95 : 0.55) * (1 - k / kc) + 2, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // One spike of the bundle: a long fang whose tip is at r1, whose shoulders
  // bulge at rm and whose tail tapers back INSIDE the body at r0 — so the
  // shape reads as something that burst through the ball, not a sticker on it.
  // One spike of the bundle. The widest point sits a fifth of the way out and
  // both edges fall away toward the tip (a concave mid point) and toward the
  // tail inside the body, so it reads as a barbed thorn driven THROUGH the ball
  // rather than a petal lying on it. Everything is FILLED, never stroked: a
  // stroke would bevel a tip this sharp, and a bevel looks like a cut finger.
  function spikePath(h, ca, sa, r0, r1, wb) {
    var L = r1 - r0;
    var wm = wb * 0.34, wt = wb * 0.34;
    ctx.beginPath();
    ctx.moveTo(h.x + ca * r1, h.y + sa * r1);                              // tip
    ctx.lineTo(h.x + ca * (r0 + L * 0.62) - sa * wm,
               h.y + sa * (r0 + L * 0.62) + ca * wm);                     // mid +
    ctx.lineTo(h.x + ca * (r0 + L * 0.20) - sa * wb,
               h.y + sa * (r0 + L * 0.20) + ca * wb);                     // shoulder +
    ctx.lineTo(h.x + ca * r0 - sa * wt, h.y + sa * r0 + ca * wt);          // tail +
    ctx.lineTo(h.x + ca * r0 + sa * wt, h.y + sa * r0 - ca * wt);          // tail -
    ctx.lineTo(h.x + ca * (r0 + L * 0.20) + sa * wb,
               h.y + sa * (r0 + L * 0.20) - ca * wb);                     // shoulder -
    ctx.lineTo(h.x + ca * (r0 + L * 0.62) + sa * wm,
               h.y + sa * (r0 + L * 0.62) - ca * wm);                     // mid -
    ctx.closePath();
  }

  // 🦔 THE BODY ERUPTS — the reflection's answer, drawn where the blow landed.
  // The bundle rolled in makeRefSpikes() shoots out to full length in ~4 frames
  // (팍), holds, then pulls back into the body. Each spike is painted four
  // times, outside-in: a soft additive #ff2ec4 halo, a near-black magenta
  // CONTOUR in source-over (it cuts the silhouette out of the orange MEGA LASER
  // instead of dissolving in it), the hot magenta body also in source-over (so
  // the spike stays magenta over the ray, never pink), and a white-hot core
  // streak down the middle. All four are filled polygons, each a touch
  // narrower than the one under it, so every tip stays a needle point.
  function drawRefSpikes(h, bar) {
    var bn = h.spk;
    if (!bn) return;
    var sl = h.sl || h.life;
    if (h.t > sl) return;
    var growT = bar ? 0.07 : 0.045;      // full length in 4 / 3 frames
    var holdEnd = bar ? 0.24 : 0.085;    // ≈0.24 s of held spikes on a barrier
    var g = Math.min(1, h.t / growT);
    g = 1 - Math.pow(1 - g, 2.4);        // fast out, soft landing
    var sh = h.t <= holdEnd ? 1
           : Math.max(0, 1 - (h.t - holdEnd) / Math.max(0.01, sl - holdEnd));
    var ext = g * sh;                    // 0 → 1 (팍) → 0 (수축)
    if (ext <= 0.004) return;
    var al = Math.min(1, 0.20 + ext * 1.5);
    var pad = bar ? 3.6 : 1.8;           // how far the dark contour stands out
    var padL = bar ? 2.5 : 1.4;
    for (var i = 0; i < bn.length; i++) {
      var q = bn[i];
      var ca = Math.cos(q.a), sa = Math.sin(q.a);
      var r0 = q.r0;
      var r1 = q.r0 + q.len * ext;
      if (r1 <= r0 + 3) continue;
      var wb = q.wb * Math.min(1, 0.18 + ext * 2.4);
      // 1 · the additive halo, then 2 · the dark contour, both a size larger
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = al * 0.22;
      ctx.fillStyle = '#ff2ec4';
      spikePath(h, ca, sa, r0, r1 + padL * 2, wb + pad * 2.4); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = al;
      ctx.fillStyle = '#2a0230';
      spikePath(h, ca, sa, r0, r1 + padL, wb + pad); ctx.fill();
      // 3 · the hot magenta body
      ctx.fillStyle = '#ff2ec4';
      spikePath(h, ca, sa, r0, r1, wb); ctx.fill();
      // 4 · the white-hot core: a thin needle down the middle of the fang
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = Math.min(1, al * (bar ? 0.95 : 0.80));
      spikePath(h, ca, sa, r0 + q.len * ext * 0.16, r1 * 0.96,
                Math.max(1.0, (bar ? 1.7 : 1.0)) * Math.min(1, 0.35 + ext));
      ctx.fill();
    }
    // the bundle is the last thing this pass paints — hand the pen back
    ctx.globalCompositeOperation = 'lighter';
  }

  /* ------------------------------------------------------ 🐾 CLAW DRAW
     Three things, all read from the engine's own state:
       · the CUTS a swipe leaves — three thin swept arcs in ONE tone (poison
         violet, lime for a mirror's right body), gone in a quarter second
       · the POISON aura — a violet pulse and rising bubbles around every living
         body of a poisoned side, with a clean `POISON ×N` pill above the ball
       · the PAIR OF KNUCKLE CLAWS — see paintClawHand
     Everything is clipped to the arena and the pill is clamped inside it, so
     nothing is ever drawn over the HUD or the stat cards. */

  // ONE RAKE LINE — a lens of steel, needle at both ends, gently arched, with
  // the venom colour at the tips. Three of them across the body are the cut.
  function clawStreak(cx, cy, ang, len, wMax, alpha, mir, lift) {
    if (alpha <= 0.012 || len < 2) return;
    var dx = Math.cos(ang + Math.PI * 0.5), dy = Math.sin(ang + Math.PI * 0.5);
    var nx = Math.cos(ang), ny = Math.sin(ang);
    var bx = cx + nx * lift, by = cy + ny * lift;
    var N = 16, i, lp = [], rp = [];
    for (i = 0; i <= N; i++) {
      var t = i / N, s = (t - 0.5) * 2;
      var along = s * len * 0.5;
      var arch = (1 - s * s) * len * 0.075;
      var px = bx + dx * along + nx * arch;
      var py = by + dy * along + ny * arch;
      var w = wMax * Math.pow(1 - Math.abs(s), 0.62);
      lp.push([px - dy * w, py + dx * w]);
      rp.push([px + dy * w, py - dx * w]);
    }
    // ONE tone: the poison violet (the mirror's right body cuts in lime), with
    // only its own lighter step through the middle — no steel-white core and no
    // third hue (the user, 2026-12-13: "할퀴는 이펙트가 삼색인게 별로야").
    var vc = mir ? '122,232,56' : '168,85,247';
    var vh = mir ? '190,255,140' : '192,132,252';
    // v23.1.1 — BLACK 2v2: the rake is ink (graphite ramp — neutral RGB so the
    // tfxCol hook leaves it) with a thin steel rim that keeps it readable
    var cblk = (TFX >= 0 && TFX < 2 && team2v2());
    if (cblk) { vc = '5,6,8'; vh = '13,16,23'; }
    var g = ctx.createLinearGradient(lp[0][0], lp[0][1], lp[N][0], lp[N][1]);
    g.addColorStop(0.00, 'rgba(' + vc + ',' + (0.30 * alpha).toFixed(3) + ')');
    g.addColorStop(0.30, 'rgba(' + vh + ',' + (0.90 * alpha).toFixed(3) + ')');
    g.addColorStop(0.56, 'rgba(' + vh + ',' + alpha.toFixed(3) + ')');
    g.addColorStop(0.84, 'rgba(' + vh + ',' + (0.86 * alpha).toFixed(3) + ')');
    g.addColorStop(1.00, 'rgba(' + vc + ',' + (0.40 * alpha).toFixed(3) + ')');
    ctx.beginPath();
    ctx.moveTo(lp[0][0], lp[0][1]);
    for (i = 1; i <= N; i++) ctx.lineTo(lp[i][0], lp[i][1]);
    for (i = N; i >= 0; i--) ctx.lineTo(rp[i][0], rp[i][1]);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    if (cblk) {
      ctx.strokeStyle = 'rgba(226,232,240,' + (0.90 * alpha).toFixed(3) + ')';
      ctx.lineWidth = 1.5;
    } else {
      ctx.strokeStyle = 'rgba(10,14,20,' + (0.30 * alpha).toFixed(3) + ')';
      ctx.lineWidth = 1;
    }
    ctx.stroke();
  }

  // One crescent of a cut: a ribbon along an arc centred behind the cut, thick
  // in the middle and a needle at both ends, steel-white through the middle
  // with the venom colour at the tips. `lift` slides the arc sideways.
  function clawCrescent(cx, cy, ang, R, span, wMax, alpha, mir, lift) {
    if (alpha <= 0.012 || R < 0.6) return;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var ax = cx - ux * R - uy * lift, ay = cy - uy * R + ux * lift;
    var N = 18, i, outer = [], inner = [];
    for (i = 0; i <= N; i++) {
      var t = -0.5 + i / N, aa = ang + t * span;
      var w = wMax * Math.pow(Math.max(0, 1 - Math.abs(t) * 2), 0.5);
      var ca = Math.cos(aa), sa = Math.sin(aa);
      outer.push([ax + ca * (R + w), ay + sa * (R + w)]);
      inner.push([ax + ca * (R - w * 0.80), ay + sa * (R - w * 0.80)]);
    }
    var vc = mir ? '122,232,56' : '168,85,247';
    var vh = mir ? '190,255,140' : '192,132,252';
    // v23.1.1 — BLACK 2v2: ink ribbon + steel hairline
    var cblk = (TFX >= 0 && TFX < 2 && team2v2());
    if (cblk) { vc = '5,6,8'; vh = '13,16,23'; }
    var a0 = ang - span * 0.5, a1 = ang + span * 0.5;
    var g = ctx.createLinearGradient(ax + Math.cos(a0) * R, ay + Math.sin(a0) * R,
                                     ax + Math.cos(a1) * R, ay + Math.sin(a1) * R);
    g.addColorStop(0.00, 'rgba(' + vc + ',' + (0.26 * alpha).toFixed(3) + ')');
    g.addColorStop(0.34, 'rgba(' + vh + ',' + (0.92 * alpha).toFixed(3) + ')');
    g.addColorStop(0.62, 'rgba(' + vh + ',' + alpha.toFixed(3) + ')');
    g.addColorStop(1.00, 'rgba(' + vc + ',' + (0.66 * alpha).toFixed(3) + ')');
    ctx.beginPath();
    ctx.moveTo(outer[0][0], outer[0][1]);
    for (i = 1; i <= N; i++) ctx.lineTo(outer[i][0], outer[i][1]);
    for (i = N; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    if (cblk) {
      ctx.strokeStyle = 'rgba(226,232,240,' + (0.90 * alpha).toFixed(3) + ')';
      ctx.lineWidth = 1.5;
    } else {
      ctx.strokeStyle = 'rgba(12,16,22,' + (0.28 * alpha).toFixed(3) + ')';
      ctx.lineWidth = 1;
    }
    ctx.stroke();
    // the lighter hairline right down the cut (the same tone, one step up)
    ctx.beginPath();
    ctx.arc(ax, ay, R, a0 + span * 0.10, a1 - span * 0.10);
    ctx.strokeStyle = cblk ? ('rgba(241,245,249,' + (0.88 * alpha).toFixed(3) + ')')
                           : ('rgba(' + vh + ',' + (0.58 * alpha).toFixed(3) + ')');
    ctx.lineWidth = Math.max(0.9, wMax * 0.26);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  /* -------------------------------------------------- 🐾 ONE FIST (worn)
     The user's pick: WOLVERINE KNUCKLE CLAWS, not a green talon on a black
     collar. Every claw body now wears a PAIR of them, one at each side of the
     aim line, blades to the front like a boxer's guard:

       · a small, clean dark-metal knuckle mount clamped on the rim
       · three thin, sharply curved STEEL blades out of it, parallel, with a
         violet venom edge and bead on every point
       · the blade length is FIXED (CLAW_BLADE of the ball's radius) — a
         `clawswipe` only steps the throwing fist in and sweeps the blades
         through CLAW_FAN; the old rubber stretch is gone
       · a mirror match keeps the two sides apart: the right body's claws take
         the ALT dye and carry a lime edge instead of violet
     Nothing here is an engine value: the hit the picture shows is the hit the
     engine already resolved. */

  // A single blade: wide at the socket, a needle for the last third, bowed a
  // little so it reads as a claw and not a stick.
  function clawBlade(sx, sy, ang, len, wBase, bow, alpha, mir) {
    var a = Math.max(0, Math.min(1, alpha));
    if (a <= 0.02 || len < 1) return;
    var ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux;
    var N = 12, i, lp = [], rp = [], tx = sx, ty = sy;
    for (i = 0; i <= N; i++) {
      var t = i / N, bw = bow * Math.sin(Math.PI * t) * 0.75;
      var px = sx + ux * len * t + nx * bw, py = sy + uy * len * t + ny * bw;
      var w = wBase * Math.pow(1 - t, 0.85) * Math.min(1, 0.86 + t * 5);
      lp.push([px + nx * w, py + ny * w]);
      rp.push([px - nx * w * 0.55, py - ny * w * 0.55]);
      tx = px; ty = py;
    }
    function trace() {
      ctx.beginPath();
      ctx.moveTo(lp[0][0], lp[0][1]);
      for (var j = 1; j <= N; j++) ctx.lineTo(lp[j][0], lp[j][1]);
      for (j = N; j >= 0; j--) ctx.lineTo(rp[j][0], rp[j][1]);
      ctx.closePath();
    }
    trace();
    var g = ctx.createLinearGradient(sx + nx * wBase, sy + ny * wBase,
                                     sx - nx * wBase, sy - ny * wBase);
    g.addColorStop(0.00, 'rgba(250,253,255,' + (0.98 * a).toFixed(3) + ')');
    g.addColorStop(0.30, 'rgba(214,226,239,' + (0.96 * a).toFixed(3) + ')');
    g.addColorStop(0.62, 'rgba(146,161,176,' + (0.95 * a).toFixed(3) + ')');
    g.addColorStop(1.00, 'rgba(80,93,106,' + (0.92 * a).toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fill();
    // the ink outline that keeps a pale blade readable on a pale body
    trace();
    ctx.strokeStyle = 'rgba(8,12,16,' + (0.85 * a).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.8, wBase * 0.34);
    ctx.lineJoin = 'round';
    ctx.stroke();
    // a lit hairline down the cutting face
    ctx.beginPath();
    for (i = 1; i < N - 1; i++) {
      var hxp = lp[i][0] * 0.58 + ((lp[i][0] + rp[i][0]) * 0.5) * 0.42;
      var hyp = lp[i][1] * 0.58 + ((lp[i][1] + rp[i][1]) * 0.5) * 0.42;
      if (i === 1) ctx.moveTo(hxp, hyp); else ctx.lineTo(hxp, hyp);
    }
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.62 * a).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.7, wBase * 0.24);
    ctx.lineCap = 'round';
    ctx.stroke();
    // the shaded back edge: the blade is a wedge of steel, not a ribbon
    ctx.beginPath();
    for (i = 1; i < N - 1; i++) {
      var bxp = rp[i][0] * 0.86 + ((lp[i][0] + rp[i][0]) * 0.5) * 0.14;
      var byp = rp[i][1] * 0.86 + ((lp[i][1] + rp[i][1]) * 0.5) * 0.14;
      if (i === 1) ctx.moveTo(bxp, byp); else ctx.lineTo(bxp, byp);
    }
    ctx.strokeStyle = 'rgba(28,36,44,' + (0.55 * a).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.6, wBase * 0.20);
    ctx.stroke();
    // the venom that beads along the last third and on the point
    var vc = mir ? '182,255,90' : '168,85,247';
    var vh = mir ? '236,255,206' : '233,213,255';
    ctx.beginPath();
    ctx.moveTo(sx + ux * len * 0.70 + nx * (bow * 0.35), sy + uy * len * 0.70 + ny * (bow * 0.35));
    ctx.lineTo(tx, ty);
    ctx.strokeStyle = 'rgba(' + vc + ',' + (0.55 * a).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.8, wBase * 0.38);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx, ty, Math.max(1.1, wBase * 0.52), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(' + vc + ',' + (0.16 * a).toFixed(3) + ')';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tx, ty, Math.max(0.5, wBase * 0.17), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(' + vh + ',' + (0.90 * a).toFixed(3) + ')';
    ctx.fill();
  }

  // The mount: a compact dark plate on the rim with three sockets where the
  // blades leave — small and clean, never the old thick collar.
  function paintClawKnuckle(mx, my, head, r, alpha, mir, glow) {
    var a = Math.max(0, Math.min(1, alpha));
    var c = 'rgba(' + (mir ? '182,255,90' : '168,85,247') + ',';
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(head);
    var x0 = -r * 0.175, x1 = r * 0.100, y0 = -r * 0.185, y1 = r * 0.185, rad = r * 0.060;
    ctx.beginPath();
    ctx.moveTo(x0 + rad, y0);
    ctx.lineTo(x1 - rad, y0);
    ctx.quadraticCurveTo(x1, y0, x1, y0 + rad);
    ctx.lineTo(x1, y1 - rad);
    ctx.quadraticCurveTo(x1, y1, x1 - rad, y1);
    ctx.lineTo(x0 + rad, y1);
    ctx.quadraticCurveTo(x0, y1, x0, y1 - rad);
    ctx.lineTo(x0, y0 + rad);
    ctx.quadraticCurveTo(x0, y0, x0 + rad, y0);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0.00, 'rgba(78,90,101,' + (0.98 * a).toFixed(3) + ')');
    g.addColorStop(0.30, 'rgba(44,53,61,' + (0.98 * a).toFixed(3) + ')');
    g.addColorStop(0.68, 'rgba(20,26,31,' + (0.98 * a).toFixed(3) + ')');
    g.addColorStop(1.00, 'rgba(11,15,19,' + (0.98 * a).toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(5,8,11,' + (0.95 * a).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.0, r * 0.035);
    ctx.lineJoin = 'round';
    ctx.stroke();
    // the steel bevel along the top edge
    ctx.beginPath();
    ctx.moveTo(x0 + rad * 0.8, y0 + r * 0.032);
    ctx.lineTo(x1 - rad, y0 + r * 0.032);
    ctx.strokeStyle = 'rgba(196,212,228,' + (0.36 * a).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.8, r * 0.022);
    ctx.lineCap = 'round';
    ctx.stroke();
    // three sockets where the blades leave the hand
    for (var k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(x1 - r * 0.022, (k - 1) * r * 0.165, Math.max(0.9, r * 0.040), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8,12,16,' + (0.95 * a).toFixed(3) + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,168,185,' + (0.42 * a).toFixed(3) + ')';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    // the venom seam on the striking face (the only colour on the steel)
    ctx.beginPath();
    ctx.moveTo(x1 + r * 0.004, y0 + r * 0.048);
    ctx.lineTo(x1 + r * 0.004, y1 - r * 0.048);
    ctx.strokeStyle = c + (0.50 + 0.40 * (glow || 0)).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.9, r * 0.026);
    ctx.stroke();
    ctx.restore();
  }

  // 🐾 THE FOREARM — a tapered steel limb from just under the ball's rim out to
  // the knuckle mount, so a cut reads as an ARM REACHING rather than a hand
  // that teleported off the body. Only drawn while the fist is out: at rest the
  // body stays exactly the clean, bare ball the user asked for.
  function paintClawArm(cx, cy, r, ang, fwd, lat, punch, alpha, mir) {
    var a = Math.max(0, Math.min(1, alpha));
    if (a <= 0.02 || punch <= 0.15) return;
    var au = Math.cos(ang), av = Math.sin(ang);
    // shoulder: inside the silhouette, so the limb grows out of the body
    var sx = cx + au * r * 0.24 - av * lat * r * 0.62;
    var sy = cy + av * r * 0.24 + au * lat * r * 0.62;
    var ex = cx + au * fwd * r - av * lat * r;
    var ey = cy + av * fwd * r + au * lat * r;
    var dx = ex - sx, dy = ey - sy, L = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    var w0 = r * 0.20, w1 = r * 0.135;             // shoulder → wrist taper
    ctx.beginPath();
    ctx.moveTo(sx + nx * w0, sy + ny * w0);
    ctx.lineTo(ex + nx * w1, ey + ny * w1);
    ctx.lineTo(ex - nx * w1 * 0.92, ey - ny * w1 * 0.92);
    ctx.lineTo(sx - nx * w0 * 0.78, sy - ny * w0 * 0.78);
    ctx.closePath();
    var g = ctx.createLinearGradient(sx, sy, ex, ey);
    g.addColorStop(0.00, 'rgba(26,33,40,' + (0.98 * a).toFixed(3) + ')');
    g.addColorStop(0.45, 'rgba(58,70,82,' + (0.98 * a).toFixed(3) + ')');
    g.addColorStop(1.00, 'rgba(120,136,152,' + (0.98 * a).toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,13,' + (0.9 * a).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.0, r * 0.030);
    ctx.lineJoin = 'round';
    ctx.stroke();
    // the venom-lit seam down the cutting side: the same colour language as the
    // blades, so the limb belongs to the claw and not to the body
    var vc = mir ? '182,255,90' : '168,85,247';
    ctx.beginPath();
    ctx.moveTo(sx + nx * w0 * 0.82 - ux * r * 0.02, sy + ny * w0 * 0.82 - uy * r * 0.02);
    ctx.lineTo(ex + nx * w1 * 0.84, ey + ny * w1 * 0.84);
    ctx.strokeStyle = 'rgba(' + vc + ',' + (0.85 * a).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.1, r * 0.045 * (0.6 + 0.8 * punch));
    ctx.lineCap = 'round';
    ctx.stroke();
    // and a white-hot edge while the cut is at full stretch
    if (punch > 0.55) {
      var bw = Math.min(1, (punch - 0.55) / 0.45);
      ctx.beginPath();
      ctx.moveTo(sx - nx * w0 * 0.55, sy - ny * w0 * 0.55);
      ctx.lineTo(ex - nx * w1 * 0.55, ey - ny * w1 * 0.55);
      ctx.strokeStyle = 'rgba(246,255,232,' + (0.70 * bw * a).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.9, r * 0.028);
      ctx.stroke();
    }
  }

  // ONE fist in the world: mount + three blades, both read from clawHandPose.
  function paintClawHand(b, side, h, pose, alpha, mir) {
    var cx = wx(b.x), cy = wy(b.y), r = b.r * unitPx;
    var au = Math.cos(pose.aim), av = Math.sin(pose.aim);
    var mx = cx + au * pose.fwd * r - av * pose.lat * r;
    var my = cy + av * pose.fwd * r + au * pose.lat * r;
    var head = pose.head, hx = Math.cos(head), hy = Math.sin(head);
    var nx = -hy, ny = hx;
    var sgn = h ? 1 : -1;
    var len = r * CLAW_BLADE;
    var punch = Math.max(0, Math.min(1, pose.lunge));
    // the blade thickens (never lengthens) when the cut is at full stretch, so
    // the swipe gains weight on a phone without the "rubber blade" look
    var wBase = Math.max(2.0, r * 0.125) * (1 + 0.26 * punch);
    var a = Math.max(0, Math.min(1, alpha));

    // 0 · the forearm, out of the body and into the mount (only while out)
    paintClawArm(cx, cy, r, pose.aim, pose.fwd, pose.lat, punch, a, mir);

    // 0 · the venom light a loaded fist throws (a soft bloom behind the blades)
    if (pose.glow > 0.12) {
      var gx = mx + hx * len * 0.45, gy = my + hy * len * 0.45;
      var gr = r * (0.55 + 0.75 * pose.glow) + len * 0.30;
      var bg = ctx.createRadialGradient(gx, gy, r * 0.10, gx, gy, gr);
      bg.addColorStop(0, (mir ? 'rgba(190,255,140,' : 'rgba(192,132,252,')
                       + (0.26 * pose.glow * a).toFixed(3) + ')');
      bg.addColorStop(0.55, (mir ? 'rgba(122,232,56,' : 'rgba(168,85,247,')
                          + (0.12 * pose.glow * a).toFixed(3) + ')');
      bg.addColorStop(1, 'rgba(88,28,135,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 1 · the three blades out of the knuckle sockets — parallel, thin, curved
    for (var k = 0; k < 3; k++) {
      var off = (k - 1) * r * 0.165;
      var rx = mx + hx * r * 0.030 + nx * off;
      var ry = my + hy * r * 0.030 + ny * off;
      var bhead = head + (k - 1) * 0.035;      // the fan opens a hair
      clawBlade(rx, ry, bhead, len * (k === 1 ? 1.0 : 0.92),
                wBase * (k === 1 ? 1.06 : 0.90),
                sgn * r * (k === 1 ? 0.012 : 0.032), a, mir);
    }

    // 2 · the knuckle mount over the roots — small, dark, bolted on
    paintClawKnuckle(mx, my, head, r, a, mir, pose.glow);
  }

  function drawClawArms() {
    if (!S.st) return;
    var any = false;
    for (var s = 0; s < nSide(); s++) {
      var bb = S.st.b[s];
      if (bb && bb.ch && bb.ch.id === 'claw') any = true;
    }
    if (!any) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var i = 0; i < nSide(); i++) {
      var b = S.st.b[i];
      if (!b || !b.ch || b.ch.id !== 'claw' || !(b.hp > 0)) continue;
      var arm = S.clawArm[i];
      var a = (b.hp > 0 ? 1 : 0.30) * Math.max(0.02, arm.show);
      for (var h = 0; h < 2; h++) {
        paintClawHand(b, i, h, clawHandPose(arm, b, foeBody(i), h), a,
                      P[i] === MIRROR);
      }
    }
    ctx.restore();
  }

  // Where one fist of the pair is this frame. h = 0 is the fist left of the
  // aim line, h = 1 the right one; both point at the front. Nothing here
  // changes the blade's length — only where the fist rides, how far it steps
  // in and how far the blades turn.
  function clawHandPose(arm, b, o, h) {
    var reach = b.ch.clawReach || 13;
    var gap = reach * 1.6;
    if (o && o.hp > 0) {
      var dx = o.x - b.x, dy = o.y - b.y;
      gap = (Math.sqrt(dx * dx + dy * dy) || 1) - b.r - o.r;
    }
    var tense = 1 - Math.min(1, Math.max(0, gap / (reach * 1.10)));
    var aim = arm.ang === null || arm.ang === undefined ? b.ang : arm.ang;
    var sgn = h ? 1 : -1;
    // the two fists ride on either side of the aim line, blades to the front
    var lat = CLAW_HAND * (1 - 0.06 * tense) * sgn;
    var fwd = CLAW_FWD - 0.05 * tense;
    var head = aim - sgn * 0.06;                 // toes in toward the front
    var lunge = 0, sweep = 0, glow = 0.24 * tense;
    if (b.ultAct > 0 && !b.ultDone) {
      // 🐾 TOXIC BURST's pounce: BOTH fists thrown out on the charge line
      fwd = 0.66; lat = CLAW_HAND * 0.68 * sgn; head = aim; lunge = 0.92; glow = 1.0;
    } else {
      // the itme on THIS fist, read from its own clock
      var tt = clawHandClock(arm, h);
      var cut = tt < CLAW_RECOVER ? clawCutState(tt, h) : null;
      if (cut && cut.on) {
        // the throwing fist: one whole diagonal, out and across and back
        lunge = cut.lunge;
        sweep = cut.dir * cut.rel * CLAW_FAN;
        lat += cut.lat * sgn;
        fwd += 0.10 * Math.min(1, cut.lunge);       // the shoulder follows the step
        glow = 0.55 + 0.45 * (1 - cut.k);
      } else if (arm.t < CLAW_RECOVER) {
        // the other fist braces in the guard while its partner cuts
        lunge = 0.10 * Math.max(0, 1 - arm.t / 0.18);
        glow = 0.30;
      }
    }
    return { aim: aim, head: head + sweep, lat: lat, fwd: fwd + lunge * CLAW_LUNGE,
             lunge: lunge, sweep: sweep, glow: glow, tense: tense, blade: CLAW_BLADE };
  }

  // 🐾 ONE `POISON ×N` PILL — the count ONE BODY is carrying, hanging in the
  // venom violet just above that body. The shipped pill is cut for a fighter
  // (15 px type, 21 px tall, 26 px above the ball); a daughter cell scales the
  // same shape to its own radius, so a swarm shows a pill over EVERY cell that
  // carries stacks instead of one for the whole side. At a fighter's radius the
  // numbers below are exactly the shipped pill, so a 1v1 never changed.
  function drawPoisonPill(cx2, cy2, r2, n, pop) {
    // k = 1 on every shipped fighter (the smallest, SPEEDY, is 4.0 units), and
    // below 1 only for a body genuinely smaller than that
    var k = Math.max(0.60, Math.min(1, r2 / (4.0 * unitPx)));
    var fs = 15 * k;
    var txt = k >= 0.78 ? ('POISON ×' + n) : ('×' + n);
    var phh = Math.max(13, 21 * k);
    ctx.save();
    ctx.font = '800 ' + (Math.round(fs * 10) / 10)
             + 'px "Barlow Condensed","Pretendard",sans-serif';
    var tw = ctx.measureText(txt).width;
    var pw = tw + Math.max(9, 16 * k);
    var px = cx2 - pw / 2;
    var py = cy2 - r2 - Math.max(16, 26 * k);
    // never above the arena's top edge (and never into the stat cards below)
    py = Math.max(AR.y + 8, Math.min(AR.y + AR.s - phh - 40, py));
    px = Math.max(AR.x + 4, Math.min(AR.x + AR.s - pw - 4, px));
    var sc = 1 + 0.18 * pop;
    ctx.translate(cx2, py + phh / 2);
    ctx.scale(sc, sc);
    ctx.translate(-cx2, -(py + phh / 2));
    awRR(px, py, pw, phh, Math.max(3, 6 * k));
    ctx.fillStyle = 'rgba(59,7,100,.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(192,132,252,' + (0.85 + 0.15 * pop).toFixed(3) + ')';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#F5E9FF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, cx2, py + phh / 2 + 0.5);
    ctx.restore();
  }

  function drawClawFx() {
    if (!S.st) return;
    var i, s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();

    // ---- 0 · the pounce's own wake: three venom streaks behind a claw in its
    // TOXIC BURST dash (the generic speed trail read as a green club here)
    for (s = 0; s < nSide(); s++) {
      var pb = S.st.b[s];
      tfxOn(s);
      if (!pb || !pb.ch || pb.ch.id !== 'claw' || !(pb.ultAct > 0)) continue;
      var pw = pb.ch.ultWind || 0;
      if (pb.ultT < pw || pb.ultDone) continue;
      var paim = pb.ultAim === undefined ? pb.ang : pb.ultAim;
      var pux = Math.cos(paim), puy = Math.sin(paim);
      var pvx = -puy, pvy = pux;
      var pcx = wx(pb.x), pcy = wy(pb.y), pr = pb.r * unitPx;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var wkMir = P[s] === MIRROR;             // the mirror's right body
      for (var pk = -1; pk <= 1; pk++) {
        var ox = pvx * pk * pr * 0.58, oy = pvy * pk * pr * 0.58;
        var pg = ctx.createLinearGradient(pcx, pcy, pcx - pux * pr * 4.4, pcy - puy * pr * 4.4);
        pg.addColorStop(0, wkMir ? 'rgba(122,232,56,.55)' : 'rgba(168,85,247,.55)');
        pg.addColorStop(0.45, wkMir ? 'rgba(190,255,140,.42)' : 'rgba(192,132,252,.42)');
        pg.addColorStop(1, wkMir ? 'rgba(122,232,56,0)' : 'rgba(168,85,247,0)');
        ctx.beginPath();
        ctx.moveTo(pcx + ox, pcy + oy);
        ctx.lineTo(pcx - pux * pr * 4.4 + ox * 1.7, pcy - puy * pr * 4.4 + oy * 1.7);
        ctx.strokeStyle = pg;
        ctx.lineWidth = 7.8 - Math.abs(pk) * 2.4;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }

    tfxOff();
    // ---- 2 · POISON aura, one per poisoned side + ONE PILL PER POISONED BODY
    for (s = 0; s < nSide(); s++) {
      var v = S.st.venom ? S.st.venom[s] : null;
      if (!v || !(v.n > 0)) continue;
      var b = S.st.b[s];
      if (!b) continue;
      var swarm = null;              // every living body of a cloned side
      var pulse = 0.5 + 0.5 * Math.sin(S.now * 5.2 + s * 1.7);
      var pop = S.venomPulse[s] || 0;
      // 2026-12-13: the venom belongs to the BODIES it was cut into, so a
      // swarm's untouched cells stay clean — only a cell that carries stacks
      // gets its ring, and the aura + the count follow the body holding the
      // most (on a single fighter that is the fighter itself, as it always was)
      if (b.ch.id === 'clone') {
        var cells = E.cloneCells(S.st, s);
        swarm = cells;
        var most = (b.venom && b.venom.stacks) ? b.venom.stacks.length : 0;
        for (i = 0; i < cells.length; i++) {
          var cc = cells[i];
          if (cc === b) continue;
          var cn = (cc.venom && cc.venom.stacks) ? cc.venom.stacks.length : 0;
          if (!cn) continue;
          if (cn > most) { most = cn; b = cc; }
          ctx.beginPath();
          ctx.arc(wx(cc.x), wy(cc.y), cc.r * unitPx + 2.5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(168,85,247,' + (0.30 + 0.20 * pulse).toFixed(3) + ')';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
      var alive = b.hp > 0;
      if (alive) {
        var cx2 = wx(b.x), cy2 = wy(b.y), r2 = b.r * unitPx;
        // the ground glow under the body
        var gg = ctx.createRadialGradient(cx2, cy2, r2 * 0.6, cx2, cy2, r2 * 2.1);
        gg.addColorStop(0, 'rgba(168,85,247,' + (0.10 + 0.07 * pulse).toFixed(3) + ')');
        gg.addColorStop(1, 'rgba(88,28,135,0)');
        ctx.fillStyle = gg;
        ctx.beginPath(); ctx.arc(cx2, cy2, r2 * 2.1, 0, Math.PI * 2); ctx.fill();
        // the two venom rings
        ctx.beginPath();
        ctx.arc(cx2, cy2, r2 + 3.2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(192,132,252,' + (0.45 + 0.30 * pulse).toFixed(3) + ')';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx2, cy2, r2 + 7.4 + 2.0 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(168,85,247,' + (0.16 + 0.14 * pulse).toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // bubbles rising off the ball (an endless slow loop per bubble)
        var nBub = 7;
        for (i = 0; i < nBub; i++) {
          var ph = (S.now * 0.55 + i * 0.143) % 1;
          var ba = i * 1.9 + S.now * 0.7 + Math.sin(S.now * 2.4 + i) * 0.35;
          var br = r2 * (0.92 + 0.12 * Math.sin(S.now * 3.1 + i * 2.2));
          var bx = cx2 + Math.cos(ba) * br;
          var by = cy2 + Math.sin(ba) * br - ph * (r2 * 1.5 + 14);
          var brad = (2.0 + 3.2 * (1 - ph)) * (1 + 0.35 * pop);
          ctx.beginPath();
          ctx.arc(bx, by, brad, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(168,85,247,' + (0.66 * (1 - ph)).toFixed(3) + ')';
          ctx.fill();
          ctx.strokeStyle = 'rgba(216,180,254,' + (0.55 * (1 - ph)).toFixed(3) + ')';
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(bx - brad * 0.28, by - brad * 0.3, brad * 0.34, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(230,205,255,' + (0.72 * (1 - ph)).toFixed(3) + ')';
          ctx.fill();
        }
      }

      // ---- the clean POISON ×N pill, ONE PER BODY THAT CARRIES STACKS
      // 2026-12-13: the venom stands on the bodies it was cut into, so every
      // poisoned cell of a swarm states its OWN count over its own head — the
      // body-slot cell and each daughter alike. A fighter is the only body on
      // its side, so its pill is exactly the shipped one (same type, margin and
      // spot above the ball).
      var pillBodies = swarm || (alive ? [b] : []);
      for (i = 0; i < pillBodies.length; i++) {
        var pcb = pillBodies[i];
        if (!pcb || pcb.dead || !(pcb.hp > 0)) continue;
        var pn = (pcb.venom && pcb.venom.stacks) ? pcb.venom.stacks.length : 0;
        if (!(pn > 0)) continue;
        drawPoisonPill(wx(pcb.x), wy(pcb.y), pcb.r * unitPx, pn, pop);
      }
    }
    ctx.restore();
  }

  // 🐾 THE SWING ARC — the three blade tips dragged across the arena. Read off
  // the same clawCutState the fist uses, so the flash is exactly the path the
  // blades travel: it starts on the fist's own side, flashes out as the cut
  // crosses the aim line, and hangs for 0.14 s after the diagonal lands.
  // Three crescents (one per blade): violet under-glow, lime body, white core.
  // 🐾 one stroked piece of an arc — the arc FX is built out of these
  function clawArcLine(cx, cy, R, aS, aE, rgb, alpha, lw) {
    if (alpha <= 0.008 || R < 1) return;
    ctx.beginPath();
    ctx.arc(cx, cy, R, Math.min(aS, aE), Math.max(aS, aE));
    ctx.strokeStyle = 'rgba(' + rgb + ',' + Math.min(1, alpha).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.6, lw);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  function drawClawSwingArc() {
    if (!S.st) return;
    var any = false;
    for (var s0 = 0; s0 < nSide(); s0++) {
      var b0 = S.st.b[s0];
      if (b0 && b0.ch && b0.ch.id === 'claw') any = true;
    }
    if (!any) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var s = 0; s < nSide(); s++) {
      var b = S.st.b[s];
      tfxOn(s);
      if (!b || !b.ch || b.ch.id !== 'claw' || !(b.hp > 0)) continue;
      var arm = S.clawArm[s];
      // both fists can be live at once: the left is still coming back when the
      // right leaves, and each one drags its own crescent
      for (var h = 0; h < 2; h++) {
      var tk = clawHandClock(arm, h);
      if (tk >= CLAW_ARC_LIFE) continue;
      var cut = clawCutState(tk, h);
      // the flash only exists once the fist is coming across
      if (tk < CLAW_WIND) continue;
      var fade = tk < CLAW_SLASH
        ? Math.min(1, (tk - CLAW_WIND) / 0.05)
        : Math.max(0, 1 - (tk - CLAW_SLASH) / (CLAW_ARC_LIFE - CLAW_SLASH));
      // the fist still coming back from the previous beat is only an afterglow:
      // one bright 3-line cut at a time (2026-12-13 — three colours gone, and
      // the two beats must not stack into a purple mop)
      if (h !== arm.hand) fade *= 0.40;
      var reveal = cut.on ? Math.min(1, Math.max(0, cut.rel + 0.5)) : 1;
      if (fade <= 0.01 || reveal <= 0.02) continue;

      var aim = arm.ang === null || arm.ang === undefined ? b.ang : arm.ang;
      var center = (h ? -1 : 1);
      var rPx = b.r * unitPx;
      var cx = wx(b.x), cy = wy(b.y);
      // 🐾 THE CRESCENT GROWS OUT OF THE BLADES AND LANDS ON WHAT IT CUT. The
      // claw fights at ~4.8 r (clawReach 13), so a crescent that stayed at the
      // blade tips would tear empty air half a screen short of the victim: the
      // tail starts on the blades and the head unfurls to the body it opened.
      var R0 = rPx * (CLAW_FWD + 0.10 + CLAW_LUNGE + CLAW_BLADE * 0.97);
      var R1 = R0, opp = foeBody(s);
      if (opp && opp.hp > 0) {
        var dvx = opp.x - b.x, dvy = opp.y - b.y;
        var dPx = Math.sqrt(dvx * dvx + dvy * dvy) * unitPx;
        var reachPx = (b.r + (b.ch.clawReach || 0) + opp.r) * unitPx;
        if (dPx > R0 * 1.04 && dPx <= reachPx) {
          R1 = Math.min(dPx - opp.r * unitPx * 0.30, AR.s * 0.56);
        }
      }
      var span = CLAW_FAN * reveal;      // the part of the diagonal already cut
      var a0 = aim - center * CLAW_FAN * 0.5;
      var a1 = a0 + center * span;
      if (Math.abs(span) < 0.05) continue;
      var mirS = P[s] === MIRROR;
      var w = Math.max(3.0, rPx * 0.135);
      // 0 = the tail on the blades, 1 = the head on the body that was cut
      function radiusAt(f) {
        f = Math.max(0, Math.min(1, f));
        return R0 + (R1 - R0) * Math.pow(f, 0.9);
      }
      // 🐾 ONE PATH, THREE STROKES. The diagonal is a single polyline along the
      // radius curve, stroked three times (bloom · body · core) with a gradient
      // that fades in from the tail — the old 8-piece stroke showed as a beaded,
      // scalloped ribbon instead of a cut (2026-12-13).
      function arcPath(back) {
        ctx.beginPath();
        for (var sp = 0; sp <= 24; sp++) {
          var f = sp / 24, q = a0 + center * span * f, rr = radiusAt(f) - back;
          var px2 = cx + Math.cos(q) * rr, py2 = cy + Math.sin(q) * rr;
          if (sp === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
        }
      }
      function cutGrad(back, rgb, top) {
        var r0 = radiusAt(0) - back, r1 = radiusAt(1) - back;
        var gg = ctx.createLinearGradient(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0,
                                          cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1);
        gg.addColorStop(0.00, 'rgba(' + rgb + ',0)');
        gg.addColorStop(0.30, 'rgba(' + rgb + ',' + (0.62 * top).toFixed(3) + ')');
        gg.addColorStop(1.00, 'rgba(' + rgb + ',' + top.toFixed(3) + ')');
        return gg;
      }
      // ONE tone for all three rake lines (poison violet / mirror lime): the
      // middle line is simply the brighter step of the same hue, never white
      var cutCol = mirS ? '122,232,56' : '168,85,247';
      var cutHot = mirS ? '190,255,140' : '192,132,252';
      // v23.1.1 — BLACK 2v2: ink body with a thin steel spine/rim (neutral RGB
      // passes the tfxCol hook untouched); SILVER keeps the team light
      if (fxIsBlackSide(s)) { cutCol = '13,16,23'; cutHot = '241,245,249'; }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var k = 0; k < 3; k++) {
        var off = k * rPx * 0.215;                // three SEPARATE claws
        var lw = w * (k === 1 ? 0.62 : 0.52);     // thin: a cut, not a ribbon
        arcPath(off);
        // ① the wide bloom underneath (additive) — the cut's OWN tone
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineWidth = lw * 2.6;
        ctx.strokeStyle = cutGrad(off, cutCol, 0.16 * fade);
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        // ② the ink that keeps a pale arc readable on the floor
        ctx.lineWidth = lw * 1.34;
        ctx.strokeStyle = cutGrad(off, '9,13,18', 0.34 * fade);
        ctx.stroke();
        // ③ the body of the cut: one hue, thin and sharp
        ctx.lineWidth = lw;
        ctx.strokeStyle = cutGrad(off, cutCol, 0.96 * fade);
        ctx.stroke();
        // ④ the lighter spine of the same hue (never a white core)
        ctx.lineWidth = Math.max(0.8, lw * 0.28);
        ctx.strokeStyle = cutGrad(off, cutHot, 0.88 * fade);
        ctx.stroke();
      }

      // ③ the leading tip: a hot head where the blades are right now
      var Rh = radiusAt(reveal) - rPx * 0.165;
      var tx = cx + Math.cos(a1) * Rh,
          ty = cy + Math.sin(a1) * Rh;
      var cutCol2 = mirS ? '122,232,56' : '168,85,247';
      var cutHot2 = mirS ? '190,255,140' : '192,132,252';
      if (fxIsBlackSide(s)) { cutCol2 = '13,16,23'; cutHot2 = '241,245,249'; }
      var tg = ctx.createRadialGradient(tx, ty, 0, tx, ty, rPx * 0.62);
      tg.addColorStop(0, 'rgba(' + cutHot2 + ',' + (0.78 * fade).toFixed(3) + ')');
      tg.addColorStop(0.40, 'rgba(' + cutCol2 + ',' + (0.48 * fade).toFixed(3) + ')');
      tg.addColorStop(1, 'rgba(' + cutCol2 + ',0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(tx, ty, rPx * 0.62, 0, Math.PI * 2);
      ctx.fill();
      }                                  // ← per-fist loop
    }
    ctx.restore();
    tfxOff();
  }

  // 🐾 THE CUTS — the three steel crescents a swipe leaves, drawn in their own
  // pass above the bodies and the poison aura so the rake of the blades is the
  // brightest thing on the screen for its quarter second.
  function drawClawSlashes() {
    if (!S.st) return;
    drawClawSwingArc();
    if (!S.claws.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var i = 0; i < S.claws.length; i++) {
      var c = S.claws[i];
      tfxOn(c.s);
      var k = c.t / c.life;
      if (k >= 1) continue;
      var mirS = P[c.s] === MIRROR;
      var a = Math.pow(1 - k, 0.85) * (c.force ? 1.05 : 1.0);
      var cx = wx(c.x), cy = wy(c.y);
      var rB = (c.r0 || 4.4) * unitPx;
      var grow = Math.min(1, 0.55 + k * 3.0);       // the cut flashes out fast
      var ss, lift;
      if (c.short) {
        // the three marks the blades leave ON the body, across the cut
        for (ss = -1; ss <= 1; ss++) {
          lift = ss * rB * 0.28;
          clawCrescent(cx, cy, c.a, rB * 0.52, 0.85,
                       Math.max(0.9, rB * 0.038), a * 0.55, mirS, lift);
        }
        continue;
      }
      // the fist the cut came from gives the three rake lines their sideways bias
      var side = (c.hand === 2 ? 0 : (c.hand ? 1 : -1)) * rB * 0.26 * (1 - grow * 0.5);
      var len = rB * (1.55 + 0.70 * grow) * (c.force ? 1.30 : 1);
      var wmax = Math.max(1.4, rB * 0.105) * (c.force ? 1.35 : 1);
      // a soft bloom of the SAME violet under the cut so it reads on any body
      // colour, then the three rake lines themselves (2026-12-13: one tone —
      // a wide soft underlay merged the three lines into a brush, so it is
      // narrow now)
      for (ss = -1; ss <= 1; ss++) {
        clawStreak(cx, cy, c.a, len * 1.06, wmax * 1.30, a * 0.13,
                   mirS, (ss * rB * 0.44) + side);
      }
      for (ss = -1; ss <= 1; ss++) {
        clawStreak(cx, cy, c.a, len, wmax, a, mirS, (ss * rB * 0.44) + side);
      }
    }
    ctx.restore();
    tfxOff();
  }

  // 🐾 TOXIC BURST's venom bloom — drawn UNDER the fighters (the page calls it
  // before the bodies) so the explosion lights the floor without hiding the
  // two balls. One soft violet cloud with a lime core, two rings and a spray of
  // bubbles, all on the burst's own 0.55 s clock.
  function drawVenomBloom() {
    if (!S.bursts.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var i = 0; i < S.bursts.length; i++) {
      var bb = S.bursts[i], bk = bb.t / bb.life;
      tfxOn(bb.s);
      var ba = Math.max(0, 1 - bk);
      if (ba <= 0.01) continue;
      var bx2 = wx(bb.x), by2 = wy(bb.y);
      var brr = bb.r * unitPx * (1.5 + 5.4 * Math.pow(bk, 0.55));
      var bg = ctx.createRadialGradient(bx2, by2, brr * 0.15, bx2, by2, brr);
      bg.addColorStop(0, 'rgba(230,205,255,' + (0.42 * ba * ba).toFixed(3) + ')');
      bg.addColorStop(0.35, 'rgba(168,85,247,' + (0.40 * ba * ba).toFixed(3) + ')');
      bg.addColorStop(0.72, 'rgba(88,28,135,' + (0.26 * ba * ba).toFixed(3) + ')');
      bg.addColorStop(1, 'rgba(59,7,100,0)');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(bx2, by2, brr, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bx2, by2, brr * 0.86, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(192,132,252,' + (0.50 * ba * ba).toFixed(3) + ')';
      ctx.lineWidth = 2.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(bx2, by2, brr * 0.62, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(216,180,254,' + (0.34 * ba * ba).toFixed(3) + ')';
      ctx.lineWidth = 1.8; ctx.stroke();
      for (var bq = 0; bq < 12; bq++) {
        var an = bq * 2.39996 + 0.4;
        var rd = brr * (0.40 + 0.52 * awHash(bq + 9));
        var bxp = bx2 + Math.cos(an) * rd, byp = by2 + Math.sin(an) * rd;
        ctx.beginPath();
        ctx.arc(bxp, byp, 2.0 + 2.8 * (1 - bk), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(216,180,254,' + (0.55 * ba).toFixed(3) + ')';
        ctx.fill();
      }
    }
    ctx.restore();
    tfxOff();
  }

  // 🐾 the smoke of TOXIC BURST's hit, drawn in TWO passes off one array. The
  // puffs flagged `front` are drawn after the bodies at a reduced alpha, so the
  // fighter is visibly INSIDE the cloud while its HP digits still read through
  // it; the rest go under the bodies with the floor bloom, so the explosion
  // never turns the two balls into colour blocks.
  // One gradient per puff with a plateau profile (the tone holds almost flat to
  // 78 % of the radius and only then falls off) — a plain glow falls away from
  // the centre and reads as a bokeh dot instead of a puff.
  var VS_TONE = {
    0: ['206,158,255', '160,80,238', '92,30,166', '38,4,68'],     // MAIN violet
    1: ['240,214,255', '196,120,255', '140,60,220', '52,10,92'],    // HOT  crest
    2: ['150,90,220', '110,40,180', '62,16,110', '26,2,48'],        // DEEP fold
    3: ['208,255,150', '160,236,70', '96,158,20', '34,60,6']         // LIME twin
  };
  function drawVenomSmoke(front) {
    var any = false;
    for (var i = 0; i < S.venomSmoke.length; i++) {
      if (!!S.venomSmoke[i].front === !!front) { any = true; break; }
    }
    if (!any) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var p2 = 0; p2 < S.venomSmoke.length; p2++) {
      var q = S.venomSmoke[p2];
      tfxOn(q.s);
      if (!!q.front !== !!front) continue;
      var k = q.t / q.life;
      var grow = 1 - Math.pow(1 - k, 2.3);
      var rad = q.r0 + (q.r1 - q.r0) * grow;
      var a = Math.min(1, k / 0.10) * Math.pow(1 - k, 1.35) * q.a0;
      if (front) a *= 0.58;                 // the front veil never hides a body
      if (a <= 0.004) continue;
      var px2 = wx(q.sx + (q.ex - q.sx) * grow) + Math.sin(q.wob + k * 5.2) * rad * 0.06;
      var py2 = wy(q.sy + (q.ey - q.sy) * grow) + Math.cos(q.wob * 1.7 + k * 4.1) * rad * 0.06;
      var tone = VS_TONE[q.tone] || VS_TONE[0];
      var g = ctx.createRadialGradient(px2, py2, rad * 0.06, px2, py2, rad);
      g.addColorStop(0,    'rgba(' + tone[0] + ',' + (a * 0.94).toFixed(3) + ')');
      g.addColorStop(0.45, 'rgba(' + tone[1] + ',' + (a * 0.88).toFixed(3) + ')');
      g.addColorStop(0.78, 'rgba(' + tone[2] + ',' + (a * 0.80).toFixed(3) + ')');
      g.addColorStop(1,    'rgba(' + tone[3] + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px2, py2, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    tfxOff();
  }

  // 🐾 TOXIC BURST's landing washes the floor violet for ~0.22 s (the same
  // read as the thorn's magenta and Excalibur's gold tints).
  function drawVenomTint() {
    if (!(S.venomTint > 0.001)) return;
    var a = Math.min(1, S.venomTint / 0.22);
    a = a * a * (3 - 2 * a);
    ctx.fillStyle = 'rgba(168,85,247,' + (0.10 * a).toFixed(3) + ')';
    ctx.fillRect(AR.x, AR.y, AR.s, AR.s);
  }

  function drawParticles() {
    for (var i = 0; i < S.rings.length; i++) {
      var g = S.rings[i];
      var f = 1 - g.life / g.max;
      ctx.beginPath();
      ctx.arc(wx(g.x), wy(g.y), (g.r * unitPx * 0.5) + f * 30, 0, Math.PI * 2);
      if (isBlackFxCol(g.col)) {           // v23.2.0 — thin silver-white rim under the BLACK ink ring
        ctx.strokeStyle = 'rgba(226,232,240,' + ((1 - f) * 0.90).toFixed(3) + ')';
        ctx.globalAlpha = 1;
        ctx.lineWidth = 4.4;
        ctx.stroke();
      }
      ctx.strokeStyle = g.col;
      ctx.globalAlpha = (1 - f) * 0.7;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (var p = 0; p < S.parts.length; p++) {
      var q = S.parts[p];
      var a = Math.max(0, q.life / q.max);
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.fillStyle = q.col;
      var qblk = isBlackFxCol(q.col);     // v23.2.0 — BLACK ink spark gets a thin silver-white rim
      if (q.spk) {
        // a thorn spark: a dart pointing the way it was thrown, so the
        // reflection's shrapnel is unmistakably spiky
        var mvv = Math.sqrt(q.vx * q.vx + q.vy * q.vy) || 1;
        var ux2 = q.vx / mvv, uy2 = q.vy / mvv;
        var ln2 = q.r * (2.6 + 2.2 * a), wd2 = q.r * (0.48 + 0.36 * a);
        ctx.beginPath();
        ctx.moveTo(q.x + ux2 * ln2, q.y + uy2 * ln2);
        ctx.lineTo(q.x - ux2 * ln2 * 0.35 + uy2 * wd2, q.y - uy2 * ln2 * 0.35 - ux2 * wd2);
        ctx.lineTo(q.x - ux2 * ln2 * 0.35 - uy2 * wd2, q.y - uy2 * ln2 * 0.35 + ux2 * wd2);
        ctx.closePath();
        ctx.fill();
        if (qblk) {
          ctx.strokeStyle = 'rgba(226,232,240,' + (Math.min(1, a * 1.6) * 0.92).toFixed(3) + ')';
          ctx.lineWidth = 1.2; ctx.stroke();
        }
      } else if (q.st) {
        // a spark is a streak, not a dot: it keeps the direction it was thrown
        var tx = q.x - q.vx * 0.042 * (0.35 + a * 0.65);
        var ty = q.y - q.vy * 0.042 * (0.35 + a * 0.65);
        ctx.lineCap = 'round';
        if (qblk) {
          ctx.strokeStyle = 'rgba(226,232,240,' + (Math.min(1, a * 1.6) * 0.85).toFixed(3) + ')';
          ctx.lineWidth = Math.max(0.8, q.r * 0.95) + 1.8;
          ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(tx, ty); ctx.stroke();
        }
        ctx.strokeStyle = q.col;
        ctx.lineWidth = Math.max(0.8, q.r * 0.95);
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(tx, ty); ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(q.x, q.y, Math.max(0.7, q.r * a), 0, Math.PI * 2);
        ctx.fill();
        if (qblk) {
          ctx.strokeStyle = 'rgba(226,232,240,' + (Math.min(1, a * 1.6) * 0.88).toFixed(3) + ')';
          ctx.lineWidth = 1.2; ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // 🎨 the paint spray, drawn above the bodies and clipped to the arena rect so
  // a splash near an edge never paints across the stat cards underneath.
  function drawPaint() {
    if (!S.paint.length && !S.paintHalo.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var h = 0; h < S.paintHalo.length; h++) {
      var hl = S.paintHalo[h];
      var hk = hl.t / hl.life;
      var hr = hl.r0 + (hl.r1 - hl.r0) * (1 - Math.pow(1 - hk, 2.2));
      var ha = (1 - hk) * (1 - hk) * 0.46;
      var grad = ctx.createRadialGradient(hl.x, hl.y, hr * 0.14, hl.x, hl.y, hr);
      grad.addColorStop(0, 'rgba(' + hl.rgb + ',' + ha.toFixed(3) + ')');
      grad.addColorStop(0.62, 'rgba(' + hl.rgb + ',' + (ha * 0.52).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(' + hl.rgb + ',0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(hl.x, hl.y, hr, 0, Math.PI * 2); ctx.fill();
    }
    for (var i = 0; i < S.paint.length; i++) {
      var q = S.paint[i];
      var k = q.t / q.life;
      var a = k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5;      // solid, then it dries
      var rr = q.r * (1 - 0.45 * k * k);              // and it shrinks as it goes
      ctx.globalAlpha = Math.min(1, a);
      ctx.fillStyle = q.col;
      ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(0.6, rr), 0, Math.PI * 2); ctx.fill();
      var pblk = isBlackFxCol(q.col);                    // v23.2.0 — BLACK ink drop gets a thin silver-white rim
      if (pblk) {
        ctx.strokeStyle = 'rgba(226,232,240,' + (Math.min(1, a) * 0.90).toFixed(3) + ')';
        ctx.lineWidth = 1.3; ctx.stroke();
      }
      if (rr > 2.4) {                                  // a wet sheen on the fat drops
        ctx.globalAlpha = Math.min(1, a) * 0.34;
        ctx.fillStyle = pblk ? '#CBD5E1' : '#ffffff';
        ctx.beginPath();
        ctx.arc(q.x - rr * 0.30, q.y - rr * 0.32, rr * 0.30, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // The contact shockwave: thin, bright, in the striker's colour, and gone in a
  // fifth of a second. A shockwave belongs to the floor: clipped to the arena
  // so a blow near an edge never paints a ring across the stat cards underneath.
  function drawImpacts() {
    if (!S.impacts.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    for (var i = 0; i < S.impacts.length; i++) {
      var im = S.impacts[i];
      var k = im.t / im.life;
      var e = 1 - Math.pow(1 - k, 3);            // fast out, then a slow tail
      var px = wx(im.x), py = wy(im.y);
      var big = im.big === 1;
      // starts at the radius of the stricken ball and stays SMALL: the wave is
      // an accent on the contact, never a hoop around the fight
      var rad = (big ? 26 : 18) + e * (big ? 92 : 54);
      var al = (1 - k) * (1 - k);
      ctx.globalAlpha = Math.min(1, al * 1.05);
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      if (isBlackFxCol(im.col)) {          // v23.2.0 — thin silver-white rim under the BLACK ink shockwave
        ctx.strokeStyle = 'rgba(226,232,240,' + (Math.min(1, al * 1.05) * 0.90).toFixed(3) + ')';
        ctx.lineWidth = (big ? 2.0 : 1.4) + 2.4;
        ctx.stroke();
      }
      ctx.strokeStyle = im.col;
      ctx.lineWidth = big ? 2.0 : 1.4;
      ctx.stroke();
      if (big) {
        ctx.globalAlpha = Math.min(1, al * 0.55);
        ctx.beginPath();
        ctx.arc(px, py, rad * 0.58, 0, Math.PI * 2);
        ctx.strokeStyle = im.col;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // RETIRED: the rising damage number. Kept as a no-op so nothing that still
  // names it breaks; draw() no longer calls it and dmgFloat() pushes nothing.
  function drawFloats() { }

  // 🎯 MICRO WHITE FLASH — one or two frames of a short, mild white wash over
  // the ARENA only (never the cards or the HUD) at the instant an ultimate's
  // blow lands or a SPIKE BARRIER eats one. Peak 0.22 alpha, gone in ~0.09 s:
  // a highlight accent, not a strobe.
  // 🦔 BARRIER TINT — a 100 % SPIKE BARRIER answer washes the WHOLE arena
  // magenta then white for 0.16 s (S.barTint counts down in seconds). It is
  // painted on the arena's own backdrop, before the bodies / beam / sparks, so
  // the floor flashes magenta while everything that matters stays crisp on top.
  function drawBarTint() {
    if (!(S.barTint > 0.001)) return;
    var a = S.barTint / 0.16;
    a = a * a * (3 - 2 * a);                     // ease out, no hard cut at the end
    ctx.fillStyle = 'rgba(255,255,255,' + (0.14 * a).toFixed(3) + ')';
    ctx.fillRect(AR.x, AR.y, AR.s, AR.s);
    ctx.fillStyle = 'rgba(255,46,196,' + (0.30 * a).toFixed(3) + ')';
    ctx.fillRect(AR.x, AR.y, AR.s, AR.s);
    ctx.fillStyle = 'rgba(225,29,156,' + (0.16 * a).toFixed(3) + ')';
    ctx.fillRect(AR.x, AR.y, AR.s, AR.s);
  }

  // ⚔️ EXCALIBUR's landing washes the whole floor with a faint gold-and-white
  // light (0.20 s, eased out) — the screen itself answering the one blow, like
  // the thorn's magenta tint but in the greatsword's gold.
  function drawGoldTint() {
    if (!(S.goldTint > 0.001)) return;
    var a = Math.min(1, S.goldTint / 0.22);
    a = a * a * (3 - 2 * a);                     // ease out, no hard cut at the end
    ctx.fillStyle = 'rgba(255,251,235,' + (0.03 * a).toFixed(3) + ')';
    ctx.fillRect(AR.x, AR.y, AR.s, AR.s);
    ctx.fillStyle = 'rgba(253,224,71,' + (0.11 * a).toFixed(3) + ')';
    ctx.fillRect(AR.x, AR.y, AR.s, AR.s);
  }

  function drawHitFlash() {
    if (!(S.hitFlash > 0.01)) return;
    var a = Math.min(0.22, 0.22 * S.hitFlash);
    ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
    ctx.fillRect(AR.x, AR.y, AR.s, AR.s);
  }

  /* ================================================== 🩸 BLOOD DRAIN UI ══
     2026-12-14 — the user's brief: while PIERCING BLOOD fires, the vampire's
     health has to be SEEN being spent, "따다다다", not a bar that lost a fifth in
     one frame.

     The engine still charges the price in one go at the cast frame (payBlood →
     the `bloodpay` event, e.d = the HP taken). That number IS the fight and
     nothing here touches it. What the page does is hold the DISPLAYED HP at the
     pre-pay height and then spend that offset down while the jet pours:

       · `bloodpay`  → register the offset (rem = e.d). Through the 0.35 s charge
                       the bar, the top number and the ball's own number keep
                       the height they had, so the cast's first frame never jumps.
       · `bloodbeam` → bind the offset to the pour (`e.dur`) and start the beats:
                       ONE WHOLE HP PER BITE — the pour's length spread over
                       the price's whole HP (clamped to 40..90 ms a bite), so
                       the bar's width, the top number and the number under the
                       ball all lose exactly 1 at the same instant (따다다다),
                       the last bite taking the fractional rest so all three
                       land exactly on the engine's HP.
       · `ultend` / st.over / hp <= 0 / the cast gone
                     → settle the offset to 0 at once, so no frame can ever show
                       HP the fight does not hold.

     Render-only: no engine value, no match clock, no `st.rng` — the droplets are
     rolled with Math.random like every other decorative spray in the page. The
     page before this change is in backups/arena-battle-pre-blood-drain-ui/. */
  // 🩸 ONE WHOLE POINT A BITE — the count-down the user asked for (2026-12-14:
  // "체력이 1씩 빠르게 내려가는걸 말한거였어" / "그리고 체력바도 그렇게 하고 캐릭터
  // 밑에 숫자도 똑같이"). The old rhythm shared the price fractionally
  // (rem / left → 0.81 HP a bite at 100 HP), so the ceiled digits skipped
  // (…102, 101, 101, 99…) instead of counting. Now every bite takes EXACTLY
  // 1 HP, so the bar's width, the top number and the number under the ball lose
  // one on the very same frame — 따다다다.
  //
  //   · `left`  — how many whole HP are still owed
  //   · `step`  — the pour's own length spread over them (e.dur / left), held
  //               inside BLOOD_DRAIN_MIN..MAX so a 0.30 s spurt still reads as
  //               a count and a 2.40 s overhealed pour never crawls
  //   · the price can carry a fraction (an overhealed 101.65 HP pays 20.33);
  //               that rest rides the LAST bite so the display lands on the
  //               engine's HP at exactly 0.00
  var BLOOD_DRAIN_MIN = 0.04;         // fastest bite: 1 HP every 40 ms
  var BLOOD_DRAIN_MAX = 0.09;         // slowest bite: 1 HP every 90 ms

  function bloodDrainClear(side) {
    var d = S.bloodDrain[side];
    if (d) { d.rem = 0; d.delay = 0; d.t = 0; d.dur = 0; d.acc = 0; d.per = 0; d.left = 0;
             d.step = 0; d.pulse = 0; }
    S.bloodDrainUI[side] = 0;
  }

  // the price is paid: the bar KEEPS what it was showing, and the offset holds
  // the spent blood until the pour starts spending it
  function bloodDrainStart(side, amount, delay) {
    if (!(side === 0 || side === 1) || !(amount > 0)) return;
    var d = S.bloodDrain[side];
    d.rem = amount; d.delay = delay > 0 ? delay : 0;
    d.t = 0; d.dur = 0; d.acc = 0; d.per = 0; d.left = 0;
    d.step = 0; d.pulse = 0;
    S.bloodDrainUI[side] = amount;
  }

  // the jet opens: what is owed is spent over the pour, one whole HP a bite
  function bloodDrainArm(side, dur) {
    var d = S.bloodDrain[side];
    if (!d || !(d.rem > 0)) return;
    d.delay = 0; d.t = 0; d.acc = 0;
    d.dur = dur > 0 ? dur : 0.5;
    var n = Math.ceil(d.rem - 1e-6);       // whole HP owed; the fraction rides the last
    if (n < 1) n = 1;
    if (n > 600) n = 600;
    d.left = n;
    d.per = 1;                             // every bite but the last is exactly 1 HP
    d.step = Math.max(BLOOD_DRAIN_MIN, Math.min(BLOOD_DRAIN_MAX, d.dur / n));
  }

  // one frame of the count-down
  function bloodDrainStep(side, dt) {
    var d = S.bloodDrain[side];
    if (!d) return;
    // 🩸 the body's own strobe (drawBodies → drawBleedBody): the flash of the
    // last bite decays every frame, whether or not blood is still owed, so the
    // ball cools off instead of cutting to black on the cast's last frame
    if (d.pulse > 0) d.pulse = Math.max(0, d.pulse - dt * 7.0);
    if (!(d.rem > 0)) return;
    var b = S.st && S.st.b[side];
    // SAFETY — a settled fight, a dead body or a cast that is already over must
    // never leave HP on the screen that the engine does not hold
    if (!b || S.st.over || S.phase === 'over' || !(b.hp > 0) ||
        !(b.ultAct > 0) || !b.ch || b.ch.id !== 'vampire') { bloodDrainClear(side); return; }
    if (d.delay > 0) { d.delay -= dt; if (d.delay > 0) return; }
    // Wait for bloodbeam to arm d.dur before ticking or clearing
    if (!(d.dur > 0)) return;
    d.t += dt;
    d.acc += dt;
    var guard = 0;
    while (d.left > 0 && d.step > 0 && d.acc >= d.step && guard++ < 80) {
      d.acc -= d.step;
      d.left -= 1;
      // exactly one whole point a bite; the price's fraction rides the last one
      var take = d.left > 0 ? 1 : d.rem;
      if (take > d.rem) take = d.rem;
      d.rem = d.rem - take;                // exact 0 on the last bite (x - x)
      S.bloodDrainUI[side] = Math.max(0, d.rem);
      d.pulse = 1;                         // the body answers every single bite
      bloodSuckFx(side);
    }
    // the pour has run its length: nothing may be left on the bar
    if (d.t >= d.dur + d.step && d.rem > 0) bloodDrainClear(side);
  }

  // 🩸 the droplets pulled OUT of the body into the jet's mouth — small, dark
  // and fast, thrown from the ball's rim toward the muzzle the charge bead sits
  // at, with a little whirl so they read as sucked in rather than sprayed out.
  function bloodSuckFx(side) {
    var b = S.st && S.st.b[side];
    if (!b) return;
    tfxOn(side);
    var r = b.r * unitPx;
    var cx = wx(b.x), cy = wy(b.y);
    var aim = b.ultAim === undefined ? b.ang : b.ultAim;
    var mx = cx + Math.cos(aim) * r * 1.18, my = cy + Math.sin(aim) * r * 1.18;
    for (var i = 0; i < 2; i++) {
      var sa = Math.random() * Math.PI * 2;
      var sr = r * (0.45 + Math.random() * 0.62);
      var sx = cx + Math.cos(sa) * sr, sy = cy + Math.sin(sa) * sr;
      var dx = mx - sx, dy = my - sy;
      var m = Math.sqrt(dx * dx + dy * dy) || 1;
      var sp = 170 + Math.random() * 210;
      var sw = (Math.random() - 0.5) * 120;          // the whirl
      var q = Math.random();
      S.parts.push({ x: sx, y: sy,
                     vx: dx / m * sp - dy / m * sw, vy: dy / m * sp + dx / m * sw,
                     life: 0.12 + Math.random() * 0.12, max: 0.24,
                     col: tfxCol(q < 0.30 ? '#E11D48' : (q < 0.72 ? '#8C0D24' : '#5C0114')),
                     r: 1.0 + Math.random() * 1.3, st: 1 });
    }
    if (S.parts.length > 210) S.parts.splice(0, S.parts.length - 210);
    tfxOff();
  }

  /* ------------------------------------------------------------------- hud */
  function hpBar(side, hp, burn) {
    var w = 286, h = 16, y = 54;
    var x = side === 0 ? AR.x : AR.x + AR.s - w;
    var ghost = Math.max(0, S.hpGhost[side]);
    // 🩸 BLOOD DRAIN UI — `hp` is the DISPLAYED total (the engine's HP plus the
    // blood still burning off, see bloodDrainStep) and `burn` is that unspent
    // offset: `vReal` is where the engine's own HP sits, so the stretch between
    // the two is exactly the fifth this cast is eating right now. For every
    // other fighter `burn` is 0 and every line below draws what it always drew.
    var brn = Math.max(0, burn || 0);
    // a clone's pool grows with every split (100 -> 150 -> 225 ...), so the bar
    // FILLS at 100 and the number next to it keeps counting the real total: a
    // 16-cell swarm can hold 300 HP while the bar is simply full, which is the
    // read the fight needs — the bar says "alive", the number says "how much".
    var raw = Math.max(0, hp);
    var v = Math.min(100, raw);
    var gv = Math.min(100, ghost);
    var vReal = Math.min(100, Math.max(0, raw - brn));
    ctx.fillStyle = 'rgba(255,255,255,.06)';
    ctx.fillRect(x, y, w, h);
    // the trail bar: grey normally, but while the vampire burns its own blood it
    // is the crimson of that blood leaving, flashing on a fast pulse
    if (brn > 0.05) {
      var pl0 = 0.5 + 0.5 * Math.sin(S.now * 22);
      ctx.fillStyle = 'rgba(140,13,36,' + (0.30 + 0.34 * pl0).toFixed(3) + ')';
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.26)';
    }
    if (side === 0) ctx.fillRect(x, y, w * gv / 100, h);
    else ctx.fillRect(x + w - w * gv / 100, y, w * gv / 100, h);
    var pal = U[side];
    var col = pal.main;
    ctx.fillStyle = col;
    if (side === 0) ctx.fillRect(x, y, w * v / 100, h);
    else ctx.fillRect(x + w - w * v / 100, y, w * v / 100, h);
    ctx.fillStyle = hexA(pal.bright, .22);
    if (side === 0) ctx.fillRect(x, y, w * v / 100, 3);
    else ctx.fillRect(x + w - w * v / 100, y, w * v / 100, 3);
    // 🩸 THE BURNING STRETCH — the blood this cast is spending RIGHT NOW: the
    // part of the fill between the engine's real HP (`vReal`) and what the page
    // is still showing (`v`). Deep crimson under a bright, fast pulse, with dark
    // veins scrolling toward the eating edge and a hot leading line on the last
    // sliver — so the bar reads as being consumed, not as already consumed.
    if (brn > 0.05 && v - vReal > 0.01) {
      var bw = w * (v - vReal) / 100;
      var bx = side === 0 ? x + w * vReal / 100 : x + w - w * v / 100;
      var ex = side === 0 ? x + w * v / 100 : x + w - w * v / 100;
      // ① the hot bed — the blood still in the bar is cooling wine, the blood
      //    the jet is taking is hotter the closer it gets to leaving, so the
      //    stretch reads as lit from its leading edge
      var pulse = 0.5 + 0.5 * Math.sin(S.now * 24);
      var bgr;
      if (side === 0) {
        bgr = ctx.createLinearGradient(bx, y, ex, y);
        bgr.addColorStop(0, 'rgba(150,10,34,' + (0.86 + 0.10 * pulse).toFixed(3) + ')');
        bgr.addColorStop(1, 'rgba(236,38,76,' + (0.90 + 0.10 * pulse).toFixed(3) + ')');
      } else {
        bgr = ctx.createLinearGradient(ex, y, bx + bw, y);
        bgr.addColorStop(0, 'rgba(236,38,76,' + (0.90 + 0.10 * pulse).toFixed(3) + ')');
        bgr.addColorStop(1, 'rgba(150,10,34,' + (0.86 + 0.10 * pulse).toFixed(3) + ')');
      }
      ctx.fillStyle = bgr;
      ctx.fillRect(bx, y, bw, h);
      // ② the hatch — dark diagonal ribs scrolling toward the eating edge, so the
      //    stretch itself looks in motion (and cannot be mistaken for plain fill)
      ctx.save();
      ctx.beginPath(); ctx.rect(bx, y, bw, h); ctx.clip();
      ctx.strokeStyle = 'rgba(16,0,4,.60)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      var scan = (S.now * 46) % 8;
      for (var hi = -2; hi < bw / 8 + 2; hi++) {
        var hx0 = bx + hi * 8 + scan;
        ctx.moveTo(hx0, y + h);
        ctx.lineTo(hx0 + 7, y);
      }
      ctx.stroke();
      ctx.restore();
      // ③ the leading edge — the last sliver of blood the jet is taking, the
      //    one line that has to be seen at feed size
      ctx.fillStyle = 'rgba(255,104,130,' + (0.72 + 0.28 * pulse).toFixed(3) + ')';
      ctx.fillRect(side === 0 ? ex - 3 : ex, y, 2.6, h);
      // ④ the whole bar answers: a thin crimson rim that breathes with the same
      //    pulse, so the HUD itself says "this fighter is paying" at a glance
      ctx.strokeStyle = 'rgba(255,88,118,' + (0.16 + 0.24 * pulse).toFixed(3) + ')';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x - 1.4, y - 1.4, w + 2.8, h + 2.8);
    }
    // 🧛 OVERHEAL — the vampire's drain runs past a full bar, so a number above
    // 100 is a state the HUD has to show: the bar itself is full (it cannot be
    // more than full) and a white-hot band along the top of the filled part
    // states how far PAST 100 the body is (100 more HP = the whole width). The
    // digits below print the real total (112, 150 …), so nothing has to guess.
    var over = raw - 100;
    if (over > 0.5) {
      var ow = Math.min(1, over / 100) * w * v / 100;
      var ogx = side === 0 ? x : x + w - ow;
      var og = ctx.createLinearGradient(ogx, y, ogx + ow, y);
      og.addColorStop(0, 'rgba(255,228,230,.55)');
      og.addColorStop(1, 'rgba(255,255,255,.98)');
      ctx.fillStyle = og;
      ctx.fillRect(ogx, y + 1, ow, 4);
      ctx.strokeStyle = 'rgba(255,99,132,.95)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (side === 0) { ctx.moveTo(x + 0.8, y + 0.8); ctx.lineTo(x + w - 0.8, y + 0.8); }
      else { ctx.moveTo(x + w - 0.8, y + 0.8); ctx.lineTo(x + 0.8, y + 0.8); }
      ctx.stroke();
    }
    // ticks every 25 hp
    ctx.fillStyle = 'rgba(6,9,15,.55)';
    for (var i = 1; i < 4; i++) ctx.fillRect(x + w * i / 4 - 0.5, y, 1.5, h);
    ctx.strokeStyle = 'rgba(255,255,255,.20)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    // HP label at the outer edge of each bar
    ctx.font = '700 9px "Barlow Condensed",sans-serif';
    ctx.fillStyle = 'rgba(150,163,190,.65)';
    ctx.textAlign = side === 0 ? 'left' : 'right';
    ctx.fillText('HP', side === 0 ? x : x + w, y - 5);
    // 2026-12-23 HUD contrast/readability (isolated copy only): the HP total
    // reads "current / max" in 16px white, hung just under the bar's inner
    // end (baseline y+36 = 90). The band y 70..98 is empty — the bar ends at
    // 70, the arena frame starts at 98 — so the number sits on the dark page
    // instead of the coloured fill, stays clear of the name row above and
    // keeps ~6 design px clear of the arena border below.
    var hpMax = Math.ceil((S.st && S.st.b[side] && S.st.b[side].maxHp) || 100);
    var hpTxt = Math.ceil(raw) + ' / ' + hpMax;
    ctx.font = '700 16px "JetBrains Mono",monospace';
    ctx.textAlign = side === 0 ? 'right' : 'left';
    var htx = side === 0 ? x + w - 4 : x + 4;
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(6,9,15,.92)';
    ctx.strokeText(hpTxt, htx, y + 36);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(hpTxt, htx, y + 36);
  }

  /* ------------------------------------------------------------ live cards */
  // Earclacks cards: icon + English name, then ONE big number that is exactly
  // what the engine is using this frame, then one short line saying what feeds
  // it. Every mechanic in engine.js is uncapped, so there is no meter and no
  // cap tag — the number alone shows the growth.
  var CARD_FONT = '"Barlow Condensed","Pretendard",sans-serif';

  function cloneCount(side) {
    var n = 0, cl = S.st.clones;
    for (var i = 0; i < cl.length; i++) if (cl[i].side === side && !cl[i].dead && cl[i].hp > 0) n++;
    if (S.st.b[side].hp > 0) n++;         // the cell wearing the body slot
    return n;
  }

  // the HP a side still holds: a clone's pool is every living cell added up,
  // which is exactly what its top bar has to show
  function sideHp(side) {
    var b = S.st && S.st.b[side];
    if (!b) return 100;
    if (b.ch.id === 'clone') return E.hpTotal(S.st, side);
    return Math.max(0, b.hp);
  }

  // 🩸 what the HUD SHOWS: the engine's HP plus the blood the vampire is still
  // burning off (bloodDrainStep). For every other fighter the offset is 0, so
  // every other bar and every other number is exactly the engine's own value.
  function sideHpUI(side) {
    return sideHp(side) + Math.max(0, S.bloodDrainUI[side] || 0);
  }

  // Read from the same fields the engine's own hit / spawn / fire code reads,
  // so what the card says is what the next hit, swing or shot actually does.
  //
  // FLOAT DAMAGE IS BACK (2026-12-10, the user's rule): a blow is the engine's
  // continuous number again, not a whole one, so every `DMG` read-out below is
  // printed to ONE decimal (`4.8`, `1.4`, `MAX 12.1`) — the same value the bar
  // of the struck body actually loses. Rates keep their own decimals
  // (`1.9 / sec`, `×1.30`, `REF 20%`): they are rates, not damage.
  function fmtDmg(raw) {
    if (!(raw > 0) || !isFinite(raw)) return '0.0';
    return raw.toFixed(1);
  }

  // v23.0.0 (A안 · 클래식 슬림 카드) — ONE representative stat per fighter.
  // 2026-12-31: the card keeps 3 things only — ① ULT name + % / ACTIVE
  // ② the gauge bar ③ ONE big stat. Every rule line is gone. `liveStat`
  // returns { lab, val, unit, key }: `val` is the big number's text, `unit`
  // rides right after it as a small suffix, and there is exactly one stat:
  //   SWORD DMG · DAGGERS SPD(/s) · HAMMER DMG · SPEAR DMG · SPEEDY SPD(x) ·
  //   CLONE CELLS · THORN REF(%) · SHOOTER RATE(/s) · CLAW POISON(xN) ·
  //   VAMPIRE DMG · BERSERKER FURY(x) · BOMBER DMG · BOXER DMG ·
  //   HOOK RANGE (number only, no 'u') · GAMBLER DMG (??? / live dice dmg) ·
  //   MATADOR DMG · ROOK DMG · SATURN GRAV · CHRONOS DMG
  function liveStat(side) {
    var b = S.st.b[side], ch = b.ch;
    // exactly what hurt() will multiply by: the fixed global scale and this
    // fighter's own power. No clock enters this number any more.
    var mul = (E.STATS.globalDmg || 1) * (b.pw === undefined ? 1 : b.pw);
    // during a cast the card speaks for the ultimate, because that IS the next
    // blow the engine will land (one rule: the number says what happens next)
    var castUlt = b.ultAct > 0 && ch.ultDmg;
    if (ch.id === 'spider') {
      var bcfg = (S.st.boss && S.st.boss.cfg) || {};
      var bite = (bcfg.biteDmg || 6) * ((S.st.boss && S.st.boss.phase >= 2) ? (bcfg.biteMul2 || 1.25) : 1);
      return { lab: 'BITE', val: fmtDmg(bite * mul), unit: '',
               key: 'BITE' + fmtDmg(bite * mul) };
    }
    if (ch.id === 'pyramid') {
      var pcfg = (S.st.boss && S.st.boss.cfg) || {};
      return { lab: 'GAZE', val: fmtDmg((pcfg.gazeDmg || 11) * mul), unit: '',
               key: 'GAZE' + fmtDmg((pcfg.gazeDmg || 11) * mul) };
    }
    if (ch.id === 'hollowmoon') {
      var hcfg = (S.st.boss && S.st.boss.cfg) || {};
      return { lab: 'GEAR', val: fmtDmg((hcfg.gearDmg || 5) * mul), unit: '',
               key: 'GEAR' + fmtDmg((hcfg.gearDmg || 5) * mul) };
    }
    if (ch.id === 'sword') {
      var swd = castUlt ? ch.ultDmg : ch.dmg * (1 + ch.growDmg * b.hits);
      return { lab: 'DMG', val: fmtDmg(swd * mul), unit: '',
               key: 'DMG' + fmtDmg(swd * mul) };
    }
    if (ch.id === 'dagger') {
      // 1 / (cd / (1 + growCd * hits)) — the swing rate weapon() runs at
      var dr = ((1 + ch.growCd * b.hits) / ch.cd).toFixed(1);
      return { lab: 'SPD', val: dr, unit: '/s', key: 'SPD' + dr };
    }
    if (ch.id === 'hammer') {
      // the wind-up read-out: the blow this hammer would land right now
      var sMax = ch.spinMax || 2;
      var nowDmg = castUlt ? ch.ultDmg : b.maxDmg * b.spinMul / sMax;
      return { lab: 'DMG', val: fmtDmg(nowDmg * mul), unit: '',
               key: 'DMG' + fmtDmg(nowDmg * mul) };
    }
    if (ch.id === 'spear') {
      // the swing this spear would land this frame (grown by the streak)
      var sMul = 1 + ch.streakPct * b.streak;
      var spd0 = castUlt ? ch.ultDmg : ch.dmg * sMul;
      return { lab: 'DMG', val: fmtDmg(spd0 * mul), unit: '',
               key: 'DMG' + fmtDmg(spd0 * mul) };
    }
    if (ch.id === 'speedy') {
      // the speed the ball is actually flying at (wall bounces climb it)
      var boost = b.ultAct > 0 && ch.ultKind === 'contact';
      var spdMul = b.spdBoost * (boost ? ch.ultSpeed : 1);
      var sp = spdMul.toFixed(2) + 'x';
      return { lab: 'SPD', val: sp, unit: '', key: 'SPD' + sp };
    }
    if (ch.id === 'clone') {
      var cn = cloneCount(side);
      return { lab: 'CELLS', val: String(cn), unit: '', key: 'CELLS' + cn };
    }
    if (ch.id === 'thorn') {
      // the share of every hit the ball sends back (grows with hits taken)
      var ref = (ch.reflect + b.spikes * (ch.reflectGrow || 0)) * 100;
      var rf = Math.round(ref) + '%';
      return { lab: 'REF', val: rf, unit: '', key: 'REF' + rf };
    }
    if (ch.id === 'claw') {
      // the venom stacks standing on the other side right now
      var vn = (S.st.venom && S.st.venom[foeIdx(side)]) ? S.st.venom[foeIdx(side)].n : 0;
      return { lab: 'POISON', val: '×' + vn, unit: '', key: 'POISON' + vn };
    }
    if (ch.id === 'vampire') {
      // the blow this scythe would land RIGHT NOW (Bloodlust applied)
      var vmul = E.vampMul ? E.vampMul(b) : 1;
      if (b.ultAct > 0 && ch.ultKind === 'blood') {
        var paid = b.ultPaid || 0;
        // what the POUR takes in total (engine's own bloodTotal)
        var bd = E.bloodTotal ? E.bloodTotal(ch, paid) : 0;
        return { lab: 'DMG', val: fmtDmg(bd), unit: '', key: 'PIERCE' + fmtDmg(bd) };
      }
      var blow0 = ch.dmg * (1 + (ch.growDmg || 0) * b.hits);
      return { lab: 'DMG', val: fmtDmg(blow0 * vmul * mul), unit: '',
               key: 'DMG' + fmtDmg(blow0 * vmul * mul) };
    }
    if (ch.id === 'berserker') {
      // ⚔️ FURY — the Blood Fury multiplier the engine is using this frame
      var rage = E.berserkRage ? E.berserkRage(b) : 1;
      var fy = '×' + rage.toFixed(2);
      return { lab: 'FURY', val: fy, unit: '', key: 'FURY' + fy + (b.awake ? 'A' : '') };
    }
    if (ch.id === 'boxer') {
      // 🥊 the blow the NEXT punch of the chain lands right now
      var bxStage = b.bxC || 0;
      var bxNext = bxStage >= 4 ? 0 : bxStage;
      var bxRow = (ch.punch && ch.punch[bxNext]) ? ch.punch[bxNext] : { dmg: ch.dmg };
      var bxDMG = bxRow.dmg * (1 + (ch.growDmg || 0) * (b.hits || 0)) * mul;
      return { lab: 'DMG', val: fmtDmg(bxDMG), unit: '',
               key: 'DMG' + bxStage + '_' + fmtDmg(bxDMG) };
    }
    if (ch.id === 'bomber') {
      // 💣 ONE BOMB — what one stuck pack takes off
      if (b.ultAct > 0 && ch.ultKind === 'detonate') {
        var nOn = 0;
        var bombs0 = (S.st && S.st.bombs) || [];
        for (var bi3 = 0; bi3 < bombs0.length; bi3++) {
          var bm3 = bombs0[bi3];
          if (bm3.side === side && bm3.stuck && bm3.host) nOn++;
        }
        var bn = (b.blastN || 0) || nOn;
        var bdmg = (b.blastD || 0) || (nOn * ch.bombPer);
        return { lab: 'DMG', val: fmtDmg(bdmg * mul), unit: '',
                 key: 'DET' + bn + '_' + fmtDmg(bdmg * mul) };
      }
      return { lab: 'DMG', val: fmtDmg(ch.bombPer * mul), unit: '',
               key: 'DMG' + fmtDmg(ch.bombPer * mul) };
    }
    if (ch.id === 'hook') {
      // ⛓️ RANGE — how long the chain is NOW (len + growLen x hits, cap lenMax).
      // v23: the unit `u` is dropped — the number alone (`RANGE 29` / `RANGE 14.6`).
      var hkRange = Math.min(ch.lenMax === undefined ? 1e9 : ch.lenMax,
                             (ch.len || 0) + (ch.growLen || 0) * (b.hits || 0));
      var rv = Math.round(hkRange * 10) / 10;
      var rtxt = (rv % 1 === 0) ? String(rv) : rv.toFixed(1);
      return { lab: 'RANGE', val: rtxt, unit: '', key: 'RNG' + rv.toFixed(1) };
    }
    if (ch.id === 'gambler') {
      // 🎲 DMG — `???` at rest; while the rolled face is live (diceOn) the card
      // shows what ONE armed chip of that face takes off right now:
      // chipDmg x diceDmg[face] x globalDmg x pw (the number chipHurt() pays).
      if (b.ultAct > 0 && ch.ultKind === 'dice' && b.diceOn && (b.diceVal || 0) > 0) {
        var dv = b.diceVal || 0;
        var chipDmg = (ch.chipDmg || 0) * (ch.diceDmg ? (ch.diceDmg[dv] || 0) : dv) * mul;
        return { lab: 'DMG', val: fmtDmg(chipDmg), unit: '',
                 key: 'DICE' + dv + '_' + fmtDmg(chipDmg) };
      }
      return { lab: 'DMG', val: '???', unit: '', key: '???' };
    }
    if (ch.id === 'matador') {
      if (b.ultAct > 0 && ch.ultKind === 'toro') {
        return { lab: 'DMG', val: fmtDmg(ch.ultDmg * mul), unit: '',
                 key: 'TORO' + fmtDmg(ch.ultDmg * mul) };
      }
      var matBlow = ch.dmg * (1 + (ch.growDmg || 0) * b.hits);
      return { lab: 'DMG', val: fmtDmg(matBlow * mul), unit: '',
               key: 'DMG' + fmtDmg(matBlow * mul) + '/' + (b.hits || 0) };
    }
    if (ch.id === 'rook') {
      if (b.ultAct > 0 && ch.ultKind === 'crossslam') {
        return { lab: 'DMG', val: fmtDmg(ch.ultDmg * mul), unit: '',
                 key: 'ROOKULT' + fmtDmg(ch.ultDmg * mul) };
      }
      var rkBlow = (ch.dashDmg || 0) * (1 + (ch.growDmg || 0) * (b.hits || 0));
      return { lab: 'DMG', val: fmtDmg(rkBlow * mul), unit: '',
               key: 'DMG' + fmtDmg(rkBlow * mul) + '/' + (b.rkN || 0) };
    }
    if (ch.id === 'saturn') {
      // 🪐 GRAV — the passive field's pull speed right now (b.satGrav, u/s)
      var satGravV = (b.satGrav === undefined ? (ch.gravBase || 0) : b.satGrav);
      return { lab: 'GRAV', val: satGravV.toFixed(1), unit: '',
               key: 'GRAV' + satGravV.toFixed(1) };
    }
    if (ch.id === 'chronos') {
      // ⏳ the heavy HOUR hand's blow (the clock's headline hit)
      var chrHr = ch.hrDmg * mul;
      return { lab: 'DMG', val: fmtDmg(chrHr), unit: '', key: 'DMG' + fmtDmg(chrHr) };
    }
    // SHOOTER — 1 / (interval / (1 + rateGain * shots)) = the fire rate
    var rt = ((1 + ch.rateGain * b.shots) / ch.interval).toFixed(1);
    return { lab: 'RATE', val: rt, unit: '/s', key: 'RATE' + rt };
  }

  /* ------------------------------------------------------------------ text */
  // One icon + its English name, drawn as TWO plain left-aligned runs.
  // iOS WebKit mis-measures an emoji inside a right- or centre-aligned
  // fillText and slides the whole string towards the edge — on the right half
  // of the page that put "DAG GERS 🗡️" off the canvas. So every anchored
  // icon+name goes through here: each part is measured on its own and both are
  // painted from a computed left edge, whichever way the label is anchored.
  // `textFirst` keeps the mirrored order the HUD uses on the right (name, then
  // its weapon icon).
  function awLabel(icon, text, x, y, align, textFirst) {
    var sp = ctx.measureText(' ').width;
    var wi = icon ? ctx.measureText(icon).width : 0;
    var wt = text ? ctx.measureText(text).width : 0;
    var gap = (wi && wt) ? sp : 0;
    var total = wi + gap + wt;
    var start = align === 'right' ? x - total : (align === 'center' ? x - total / 2 : x);
    var prev = ctx.textAlign;
    ctx.textAlign = 'left';
    if (textFirst) {
      if (wt) ctx.fillText(text, start, y);
      if (wi) ctx.fillText(icon, start + wt + gap, y);
    } else {
      if (wi) ctx.fillText(icon, start, y);
      if (wt) ctx.fillText(text, start + wi + gap, y);
    }
    ctx.textAlign = prev;
  }

  // Phase 1 — 2v2 team slabs: two 298 x 168 cards (BLACK left / SILVER right),
  // each with two fighter rows (name · ULT gauge · live stat), same CARD box.
  /* 💧 WATERMARK — "blackpepper", burned into the frame itself. The recorder
     captures #cv pixels, so the mark is drawn on the canvas (a DOM label would
     never reach the footage). Same line for 1v1 and 2v2: it sits in the empty
     breath between the mat's bottom edge (AR.y + AR.s) and the card block
     (CARD.y), centred on both axes, so the arena rect — every body, weapon and
     HP number — keeps every pixel it had. Flat translucent white: no shadow,
     no blur. */
  // v23.0.0 (A안): moved INSIDE the arena — bottom centre, ~35px above the
  // mat bottom edge at 1080×1920 (design centre y = AR.y + AR.s - 31 → px 1308).
  var WM = { text: 'blackpepper', y: AR.y + AR.s - 31, px: 18, a: 0.30 };
  function drawWatermark() {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.font = '600 ' + WM.px + 'px "Helvetica Neue","Liberation Sans",Helvetica,Arial,"Noto Sans",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    var m = ctx.measureText(WM.text);
    var asc = m.actualBoundingBoxAscent || WM.px * 0.72;
    var desc = m.actualBoundingBoxDescent || 0;
    ctx.fillStyle = 'rgba(255,255,255,' + WM.a + ')';
    ctx.fillText(WM.text, DW / 2, WM.y + (asc - desc) / 2);
    ctx.restore();
  }

  /* ---- v23.0.0 (A안 · 클래식 슬림 카드) — 다인전 슬림 카드 한 장 ----------
     높이 70.67d (106px @1080×1920), 2줄:
       1줄: 이름(바깥쪽, 아이콘은 바깥) + 필살기 이름 + % / ACTIVE (안쪽)
       2줄: 대표 스탯 1개 (label + 큰 숫자) — 설명줄 없음
     사이: 게이지 바 5px (3.33d). kind:
       'black'  — 2v2 BLACK: #111318 바탕 + #4B5563 보더 + #9CA3AF 좌측 레일
       'silver' — 2v2 SILVER: #E2E8F0 바탕 + 어두운 잉크 (#111827) + #94A3B8 우측 레일
       'char'   — FFA·RAID: 캐릭터 컬러 1d 보더 + 2d(3px) 좌측 레일 ------------- */
  function drawSlimCard(i, x, ry, w, h, kind) {
    var b = S.st.b[i], ch = b.ch;
    var pal = U[i];
    var isLight = kind === 'silver';
    var ink = isLight ? '#111827' : '#F1F5FF';
    var sub = isLight ? 'rgba(17,24,39,.72)' : 'rgba(241,245,255,.68)';
    var pad = 11;
    if (kind === 'char') {
      ctx.fillStyle = 'rgba(255,255,255,.028)';
      ctx.fillRect(x, ry, w, h);
      ctx.strokeStyle = hexA(pal.main, 0.55);
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, ry + 0.5, w - 1, h - 1);
      ctx.fillStyle = pal.main;
      ctx.fillRect(x, ry, 2, h);
    } else if (isLight) {
      ctx.fillStyle = TEAM_SILVER.main;              // v23.1.0 SILVER slab #E2E8F0
      ctx.fillRect(x, ry, w, h);
      ctx.strokeStyle = 'rgba(7,11,20,.92)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 0.6, ry + 0.6, w - 1.2, h - 1.2);
      ctx.fillStyle = TEAM_SILVER.dark;              // team accent rail (outer/right edge)
      ctx.fillRect(x + w - 2, ry, 2, h);
    } else {
      ctx.fillStyle = '#111318';                    // v23.1.0 BLACK slab (not TEAM_BLACK.main — that is the charcoal BALL body #414858)
      ctx.fillRect(x, ry, w, h);
      ctx.strokeStyle = TEAM_BLACK.rim;              // gunmetal border #4B5563
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 0.6, ry + 0.6, w - 1.2, h - 1.2);
      ctx.fillStyle = TEAM_BLACK.accent;             // team accent rail (outer/left edge)
      ctx.fillRect(x, ry, 2, h);
    }
    var isR = isLight;                 // SILVER (right column) reads right-aligned
    var ko = !(b.hp > 0);
    ctx.globalAlpha = ko ? 0.45 : 1;
    ctx.textBaseline = 'alphabetic';
    var uf = Math.max(0, Math.min(1, b.ult || 0));
    var casting = b.ultAct > 0;
    var ready = uf >= 0.999 || casting;
    var ultTxt = casting ? (ch.ultName || 'ULT') + ' ACTIVE'
                         : (ch.ultName || 'ULT') + ' ' + Math.round(uf * 100) + '%';
    // fit name + ULT text into the slab (narrow 6P slabs shrink by measure)
    var nfs = 17, ufs = 10;
    var maxW = w - pad * 2;
    var nx = isR ? x + w - pad : x + pad;
    var nameW, ultW, sc;
    for (var pass = 0; pass < 4; pass++) {
      ctx.font = '900 ' + nfs.toFixed(1) + 'px ' + CARD_FONT;
      var iw = ch.icon ? ctx.measureText(ch.icon).width : 0;
      var tw = ctx.measureText(ch.en).width;
      nameW = iw + (iw && tw ? ctx.measureText(' ').width : 0) + tw;
      ctx.font = '800 ' + ufs.toFixed(1) + 'px ' + CARD_FONT;
      ultW = ctx.measureText(ultTxt).width;
      if (nameW + ultW + 8 <= maxW) break;
      sc = (maxW - 8) / (nameW + ultW);
      nfs = Math.max(11, nfs * sc);
      ufs = Math.max(7, ufs * sc);
    }
    // row 1 — name (outer side) + ULT text (inner side)
    ctx.font = '900 ' + nfs.toFixed(1) + 'px ' + CARD_FONT;
    ctx.fillStyle = ink;
    ctx.textAlign = isR ? 'right' : 'left';
    awLabel(ch.icon, ch.en, nx, ry + 20.7, isR ? 'right' : 'left', isR);
    ctx.font = '800 ' + ufs.toFixed(1) + 'px ' + CARD_FONT;
    ctx.fillStyle = casting ? (isLight ? '#b45309' : '#ffb703') : sub;
    ctx.textAlign = isR ? 'left' : 'right';
    ctx.fillText(ultTxt, isR ? x + pad : x + w - pad, ry + 20);
    // gauge — 5px (3.33 design px)
    var gx = x + pad, gw = w - pad * 2, gy = ry + 28, gh = 3.33;
    ctx.fillStyle = isLight ? 'rgba(17,24,39,.18)' : 'rgba(255,255,255,.14)';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.fillStyle = casting ? '#ffb703' : (uf >= 0.999 ? '#ffd24a' : (isLight ? '#64748B' : (kind === 'char' ? pal.main : TEAM_BLACK_UI.main)));
    if (isR) ctx.fillRect(gx + gw - gw * uf, gy, gw * uf, gh);
    else ctx.fillRect(gx, gy, gw * uf, gh);
    // row 2 — ONE representative stat (40px value / 19px label @1080)
    var o = liveStat(i);
    var vt = o.val + (o.unit || '');
    var vfs = 26.67, lfs = 12.67, vgap = 6;
    var vw, lw, pass2;
    for (pass2 = 0; pass2 < 4; pass2++) {
      ctx.font = '800 ' + lfs.toFixed(1) + 'px ' + CARD_FONT;
      lw = ctx.measureText(o.lab).width;
      ctx.font = '800 ' + vfs.toFixed(1) + 'px ' + CARD_FONT;
      vw = ctx.measureText(vt).width;
      if (lw + vgap + vw <= maxW) break;
      var room = maxW - lw - vgap - 0.5;
      if (room <= 1) { vfs = 13; break; }
      vfs = Math.max(13, vfs * (room / vw) * 0.99);
    }
    var baseY = ry + 60.7;
    var vcol = (kind === 'char') ? pal.bright : (isLight ? '#111827' : TEAM_BLACK_UI.main);   // v23.1.0 — BLACK point #CBD5E1
    if (isR) {
      var vleft = x + w - pad - vw;
      ctx.textAlign = 'left';
      ctx.font = '800 ' + vfs.toFixed(1) + 'px ' + CARD_FONT;
      ctx.fillStyle = vcol;
      ctx.fillText(vt, vleft, baseY);
      ctx.textAlign = 'right';
      ctx.font = '800 ' + lfs.toFixed(1) + 'px ' + CARD_FONT;
      ctx.fillStyle = sub;
      ctx.fillText(o.lab, vleft - vgap, baseY);
    } else {
      var tx = x + pad;
      ctx.textAlign = 'left';
      ctx.font = '800 ' + lfs.toFixed(1) + 'px ' + CARD_FONT;
      ctx.fillStyle = sub;
      ctx.fillText(o.lab, tx, baseY);
      ctx.font = '800 ' + vfs.toFixed(1) + 'px ' + CARD_FONT;
      ctx.fillStyle = vcol;
      ctx.fillText(vt, tx + lw + vgap, baseY);
    }
    ctx.globalAlpha = 1;
  }

  // Phase 1 — 2v2 TEAM: four slim slabs (BLACK left / SILVER right), two rows.
  function drawCards2() {
    if (!S.st) return;
    for (var i = 0; i < 4; i++) {
      var isR = i >= 2, row = i & 1;
      var x = isR ? AR.x + AR.s - CARD.w : AR.x;
      var ry = CARD.y + row * CARD_ROW;
      drawSlimCard(i, x, ry, CARD.w, CARD_H2, isR ? 'silver' : 'black');
    }
  }

  // v23.0.0 (A안) — 1v1: two mirrored slim cards (174px tall @1080×1920).
  // Line 1: ULT name + % / ACTIVE · gauge 8px · Line 2: ONE big stat (84px).
  function drawCards() {
    if (!S.st) return;
    if (S.st.multi) { drawCardsM(); return; }
    if (S.st.mode === '2v2') { drawCards2(); return; }
    var w = CARD.w, h = CARD.h, y = CARD.y, pad = 12;

    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side], ch = b.ch;
      var x = side === 0 ? AR.x : AR.x + AR.s - w;
      var pal = U[side];
      var col = pal.main;
      var ko = b.hp <= 0;
      var uf = Math.max(0, Math.min(1, b.ult || 0));
      var casting = b.ultAct > 0;
      var ready = uf >= 0.999 || casting;
      // the last stretch of the gauge: 90 %+ pulses the border + gauge
      var tense = !ko && !casting && uf >= 0.90;
      var tp = tense ? 0.5 + 0.5 * Math.sin(S.now * 15) : 0;

      // slab: flat fill, 1px character border, 2d (3px) side rail
      ctx.fillStyle = 'rgba(255,255,255,.028)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = tense ? hexA(pal.bright, (0.55 + 0.45 * tp).toFixed(3)) : hexA(col, 0.45);
      ctx.lineWidth = tense ? 1 + 0.5 * tp : 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.fillStyle = col;
      ctx.fillRect(side === 0 ? x : x + w - 2, y, 2, h);

      ctx.textAlign = side === 0 ? 'left' : 'right';
      ctx.textBaseline = 'alphabetic';
      var edge = side === 0 ? x + pad : x + w - pad;

      // line 1 — ULT name + % / ACTIVE (JetBrains Mono 20px @1080)
      var ultName = ch.ultName || ch.en;
      var ultTxt = ultName + ' ' + (casting ? 'ACTIVE' : (ready ? 'READY' : Math.floor(uf * 100) + '%'));
      var ufs = 13.33;
      ctx.font = '700 ' + ufs.toFixed(2) + 'px "JetBrains Mono",monospace';
      while (ufs > 9 && ctx.measureText(ultTxt).width > w - pad * 2) {
        ufs -= 0.5;
        ctx.font = '700 ' + ufs.toFixed(2) + 'px "JetBrains Mono",monospace';
      }
      ctx.fillStyle = casting ? '#ffb703' : (ready ? pal.bright : '#B3BFD6');
      ctx.fillText(ultTxt, edge, y + 27.3);

      // gauge — 8px (5.33 design px)
      var gx = x + pad, gw = w - pad * 2, gy = y + 36, gh = 5.33;
      ctx.fillStyle = 'rgba(255,255,255,.09)';
      ctx.fillRect(gx, gy, gw, gh);
      var fillW = gw * (casting ? 1 : uf);
      ctx.fillStyle = ready ? pal.bright : hexA(col, 0.92);
      if (side === 0) ctx.fillRect(gx, gy, fillW, gh);
      else ctx.fillRect(gx + gw - fillW, gy, fillW, gh);
      if (ready && !ko) {
        ctx.globalAlpha = 0.14 + 0.14 * Math.sin(S.now * 10);
        ctx.fillStyle = pal.bright;
        if (side === 0) ctx.fillRect(gx, gy - 1, fillW, gh + 2);
        else ctx.fillRect(gx + gw - fillW, gy - 1, fillW, gh + 2);
        ctx.globalAlpha = 1;
      } else if (tense) {
        ctx.globalAlpha = 0.45 + 0.55 * tp;
        ctx.fillStyle = pal.bright;
        if (side === 0) ctx.fillRect(gx, gy - 0.5, fillW, gh + 1);
        else ctx.fillRect(gx + gw - fillW, gy - 0.5, fillW, gh + 1);
        ctx.globalAlpha = 0.05 + 0.08 * tp;
        if (side === 0) ctx.fillRect(gx, gy - 3, fillW, gh + 6);
        else ctx.fillRect(gx + gw - fillW, gy - 3, fillW, gh + 6);
        ctx.globalAlpha = 1;
      }

      // line 2 — ONE representative stat, huge (84px @1080 / 17.3d label)
      var o = liveStat(side);
      // the card pulses when the number it brags about moves
      var key = o.key || (o.lab + '|' + o.val + '|' + o.unit);
      if (S.cardKey[side] !== null && S.cardKey[side] !== key) S.cardPulse[side] = 1;
      S.cardKey[side] = key;
      var pulse = S.cardPulse[side] || 0;
      var vt = o.val + (o.unit || '');
      var vsize = 56 + pulse * 2.5, lsize = 17.33, gap = 9;
      var maxW = w - pad * 2;
      var lw, vw, pass2;
      for (pass2 = 0; pass2 < 6; pass2++) {
        ctx.font = '800 ' + lsize.toFixed(2) + 'px "JetBrains Mono",monospace';
        lw = ctx.measureText(o.lab).width;
        ctx.font = '800 ' + vsize.toFixed(1) + 'px ' + CARD_FONT;
        vw = ctx.measureText(vt).width;
        if (lw + gap + vw <= maxW) break;
        var room = maxW - lw - gap - 0.5;
        if (room <= 1) { vsize = 14; break; }
        vsize = Math.max(14, vsize * (room / vw) * 0.99);
      }
      var baseY = y + 93.3;
      ctx.globalAlpha = ko ? 0.45 : 1;
      var fLab = '800 ' + lsize.toFixed(2) + 'px "JetBrains Mono",monospace';
      var fVal = '800 ' + vsize.toFixed(1) + 'px ' + CARD_FONT;
      if (side === 0) {
        ctx.textAlign = 'left';
        ctx.font = fLab; ctx.fillStyle = '#8F9CB5';
        ctx.fillText(o.lab, edge, baseY - 2);
        ctx.font = fVal; ctx.fillStyle = col;
        ctx.fillText(vt, edge + lw + gap, baseY);
      } else {
        var vleft = edge - vw;
        ctx.textAlign = 'left';
        ctx.font = fVal; ctx.fillStyle = col;
        ctx.fillText(vt, vleft, baseY);
        ctx.textAlign = 'right';
        ctx.font = fLab; ctx.fillStyle = '#8F9CB5';
        ctx.fillText(o.lab, vleft - gap, baseY - 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  /* ===================================================== ⏳ CHRONOS — 19th FIGHTER
     The page half of the CHRONOS confirmation sample (2026-12-28,
     work/chronos-sample/). Reads only what the engine already holds on the
     body: b.hrA / b.mnA (hand angles), b.ultAct / b.ultOn (cast clock),
     b.ts (time scale: 0.30 frozen enemy / 1.40 caster) and the CHARS numbers.
     · drawChronosSphere — v4 ivory matte dial (#F4F1EA) + muted metallic
       silver bezel / chapter ring / 12-hour ticks / hourglass emblem, shared
       black pen faceDef, black rim, silver inner rim (faceDef reads on ivory)
     · drawChronosHands  — OVER the bodies: the two pocket-watch filigree
       hands painted straight from the engine's own parts
       (E.chronosHandParts, bars + wire loops): dark steel body (#111827 /
       #1E293B) with a bright silver edge (#CBD5E1) — HOUR 3-loop clover +
       barbed needle, MINUTE base scroll loop chain + spear nose — on a
       plain dark steel hub with a silver pin (drawChronosFront)
     · drawTimeField     — the arena-wide translucent cool-silver time field
       (under the bodies) with the v4 GOTHIC CLOCK RING of the reference
       (2026-12-28 18:15): 24 silver markers on a thin ring line — 4 large
       concave diamonds with a radial oval eye (12/3/6/9), 8 medium ones
       (other hours), 12 small solid diamonds (half hours); no centre hand
     · drawChronosFx     — over the bodies: frost rings on every frozen
       hostile body, the caster's fast halo
     No shadowBlur anywhere; flat strokes and one radial gradient per frame.
     ====================================================================== */
  // v4 dial body tones live in PAL.chronos (#F4F1EA ivory / #FFFDF8 / #CFC5B2)
  var CHR_SILVER = '#CBD5E1', CHR_SILVER_HI = '#F1F5F9';        // muted metallic silver (bezel, emblem)
  var CHR_SILVER_MID = '#94A3B8', CHR_SILVER_DK = '#5B6B80';    // silver slate / dark lip, tick base
  var CHR_STEEL_EDGE = '#CBD5E1', CHR_STEEL_SLATE = '#94A3B8';   // bright silver / slate outline
  var CHR_STEEL_BLK = '#111827', CHR_STEEL_DK = '#1E293B';       // black / dark steel body

  function drawChronosSphere(x, y, r, b, side, pal) {
    // v4 — the IVORY dial: the off-white matte body (pal = ivory) wears the
    // pocket-watch reference's materials: a muted METALLIC SILVER bezel, the
    // silver gear/chapter ring, twelve turning silver hour ticks and the top
    // silver hourglass emblem. Values are kept a step below the ivory so the
    // markings never fight the black pen face (faceDef, INK #0a0c10) and the
    // dark steel filigree hands (#111827 / #1E293B) that cross the dial.
    matteBody(x, y, r, pal);
    var rd = r - EDGE;                       // dial edge, just inside the black pen
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, Math.max(1, r - EDGE * 0.5), 0, Math.PI * 2); ctx.clip();
    // the chapter ring (the watch's inner dial circle) behind the ticks
    ctx.beginPath(); ctx.arc(x, y, rd * 0.80, 0, Math.PI * 2);
    ctx.strokeStyle = hexA(CHR_SILVER_MID, 0.70); ctx.lineWidth = Math.max(1.4, r * 0.048); ctx.stroke();
    // twelve hour ticks, turning slowly with the hour hand: a muted silver
    // base with a pale brushed edge, 12 / 3 / 6 / 9 a size heavier
    for (var gi = 0; gi < 12; gi++) {
      var ga = (b.hrA || 0) * 0.35 + gi * Math.PI * 2 / 12;
      var cg = Math.cos(ga), sg = Math.sin(ga);
      var big = (gi % 3 === 0);
      var rg0 = rd * 0.80, rg1 = Math.min(rd, rd * (big ? 1.00 : 0.93));
      var tw = big ? Math.max(2.4, r * 0.105) : Math.max(1.6, r * 0.072);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + cg * rg0, y + sg * rg0);
      ctx.lineTo(x + cg * rg1, y + sg * rg1);
      ctx.strokeStyle = big ? CHR_SILVER_DK : CHR_SILVER_MID;
      ctx.lineWidth = tw; ctx.stroke();
      // the light edge of the metal: a thinner pale stroke riding the side
      // that faces the top-left key light
      var ox = sg * tw * 0.26, oy = -cg * tw * 0.26;
      ctx.beginPath();
      ctx.moveTo(x + cg * rg0 + ox, y + sg * rg0 + oy);
      ctx.lineTo(x + cg * rg1 + ox, y + sg * rg1 + oy);
      ctx.strokeStyle = hexA(CHR_SILVER_HI, big ? 0.88 : 0.60);
      ctx.lineWidth = tw * 0.40; ctx.stroke();
    }
    // the hourglass emblem (top centre, clear of the eyes under the face):
    // silver glass with the dark slate pen so it reads on the ivory dial
    var hy = y - r * 0.62, hw = r * 0.13, hh = r * 0.14;
    ctx.beginPath();
    ctx.moveTo(x - hw, hy - hh); ctx.lineTo(x + hw, hy - hh); ctx.lineTo(x, hy); ctx.closePath();
    ctx.moveTo(x - hw, hy + hh); ctx.lineTo(x + hw, hy + hh); ctx.lineTo(x, hy); ctx.closePath();
    ctx.fillStyle = CHR_SILVER; ctx.fill();
    ctx.strokeStyle = CHR_SILVER_DK; ctx.lineWidth = Math.max(1.4, r * 0.062); ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
    if (b.flash > 0.02) {
      ctx.beginPath(); ctx.arc(x, y, r - EDGE * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.26, b.flash * 0.40) + ')'; ctx.fill();
    }
    paintFace(x, y, r * 0.96, b);
    recoilFlash(S.hitrec[side], x, y, Math.max(1, r - EDGE * 0.5));
    blackRim(x, y, r);
    // the metallic silver bezel just inside the black pen: a band of muted
    // silver, a pale top-left highlight and a darker outer lip (brushed steel)
    var br = Math.max(1, r - EDGE - 1.4), bw = Math.max(2.2, r * 0.080);
    ctx.beginPath(); ctx.arc(x, y, br, 0, Math.PI * 2);
    ctx.strokeStyle = CHR_SILVER_MID; ctx.lineWidth = bw; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, br - bw * 0.30, Math.PI * 0.86, Math.PI * 1.66);
    ctx.strokeStyle = CHR_SILVER_HI; ctx.lineWidth = Math.max(1.0, bw * 0.40); ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, br + bw * 0.34, 0, Math.PI * 2);
    ctx.strokeStyle = hexA(CHR_SILVER_DK, 0.70); ctx.lineWidth = Math.max(0.8, bw * 0.24); ctx.stroke();
    ctx.lineCap = 'butt';
  }

  function drawChronosHands(b, side, pal) {
    var ch = b.ch;
    if (!E.chronosHandParts) return;
    var hr = E.chronosHandParts(b, b.hrA, ch.hrLen, ch.hrW0, ch.hrW1, ch.hrTip, ch.hrTipW, 'hr');
    var mn = E.chronosHandParts(b, b.mnA, ch.mnLen, ch.mnW0, ch.mnW1, ch.mnTip, ch.mnTipW, 'mn');
    var frz = b.ultAct > 0 && ch.ultKind === 'timefreeze';
    var glow = 'rgba(226,232,240,' + (0.30 + 0.10 * Math.sin(S.now * 22)).toFixed(3) + ')';
    var cx = wx(b.x), cy = wy(b.y), ur = b.r * unitPx;
    // each hand is the engine's own filigree parts (steel bars + wire loops):
    // the dark steel painted here IS the steel that bites. v3 — a bright
    // silver edge holds the black hand off the dark arena (#141824):
    // two passes, edge first (thick) then the dark steel core on top.
    // v4 — the same dark steel core also holds the hand against the ivory
    // dial (#F4F1EA) it crosses; the hands themselves are unchanged.

    // ---- MINUTE hand (long, slim, weak chip): black steel + bright edge
    if (frz) paintParts(mn, glow, 34, true);
    paintParts(mn, CHR_STEEL_EDGE, 2.8, true);
    paintParts(mn, CHR_STEEL_BLK, 0, false);

    // ---- HOUR hand (short, heavy blow): dark steel + bright edge
    if (frz) paintParts(hr, glow, 34, true);
    paintParts(hr, CHR_STEEL_EDGE, 3.0, true);
    paintParts(hr, CHR_STEEL_DK, 0, false);

    // ---- the centre hub: plain dark steel disc, slate inner ring and the
    // bright silver pin that joins both hands
    var rr = Math.max(3.0, ur * 0.20);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.fillStyle = CHR_STEEL_DK; ctx.fill();
    ctx.strokeStyle = CHR_STEEL_EDGE; ctx.lineWidth = Math.max(2.0, ur * 0.060); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, rr * 0.64, 0, Math.PI * 2);
    ctx.strokeStyle = hexA(CHR_STEEL_SLATE, 0.75); ctx.lineWidth = Math.max(1.4, ur * 0.042); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, rr * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = '#E2E8F0'; ctx.fill();
    ctx.strokeStyle = CHR_STEEL_BLK; ctx.lineWidth = Math.max(1.2, ur * 0.038); ctx.stroke();
    ctx.restore();
  }

  // ⏳ the two clock hands over the bodies (they start at the centre hub, 0.24 r,
  // so they must be painted after drawBodies; clipped to the mat like a blade)
  function drawChronosFront() {
    if (!S.st) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!b || !b.ch || b.ch.id !== 'chronos' || !(b.hp > 0)) continue;
      drawChronosHands(b, side, P[side]);
    }
    ctx.restore();
  }

  // ⏳ TIME FREEZE v4 — the GOTHIC CLOCK RING (김연후 님 reference image,
  // 2026-12-28 18:15): pure Canvas vectors, no shadowBlur, no image. 24
  // markers joined by one thin ring line, in the v4 cool silver / ivory light:
  //   · 12 / 3 / 6 / 9 o'clock — 4 LARGE concave four-cusp diamonds, long
  //     sharp outer cusp (1.37 Rr out, 0.745 Rr in), radial oval eye
  //   · the other 8 hours — 8 MEDIUM concave four-cusp diamonds, oval eye
  //   · the half hours (15 deg offset, every 30 deg) — 12 SMALL solid
  //     slim diamonds, no eye
  // The reference's centre hour hand is deliberately left out — only the
  // outer ring ornament is drawn. Clock angle a: 0 = 12 o'clock, clockwise.
  function gothMarker(px, py, a, ro, ri, wt, ck, hru, hrt) {
    // local axes: u = radial out, t = tangential; concave sides pull to the
    // centre by ck, the eye is a radial oval (even-odd hole when filled)
    var ux = Math.sin(a), uy = -Math.cos(a), tx = Math.cos(a), ty = Math.sin(a);
    var ax = px + ux * ro, ay = py + uy * ro;
    var bx = px + tx * wt, by = py + ty * wt;
    var dx = px - ux * ri, dy = py - uy * ri;
    var ex = px - tx * wt, ey = py - ty * wt;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(px + (ux * ro + tx * wt) * ck, py + (uy * ro + ty * wt) * ck, bx, by);
    ctx.quadraticCurveTo(px + (-ux * ri + tx * wt) * ck, py + (-uy * ri + ty * wt) * ck, dx, dy);
    ctx.quadraticCurveTo(px + (-ux * ri - tx * wt) * ck, py + (-uy * ri - ty * wt) * ck, ex, ey);
    ctx.quadraticCurveTo(px + (ux * ro - tx * wt) * ck, py + (uy * ro - ty * wt) * ck, ax, ay);
    ctx.closePath();
    if (hru > 0) {
      var rot = a - Math.PI / 2;
      ctx.moveTo(px + Math.cos(rot) * hru, py + Math.sin(rot) * hru);
      ctx.ellipse(px, py, hru, hrt, rot, 0, Math.PI * 2);
    }
  }

  function drawChronosGothicRing(Rr, k, rot) {
    var lw = Math.max(1.6, Rr * 0.013);
    // the thin ring line all 24 markers sit on (drawn first, behind them)
    ctx.beginPath(); ctx.arc(0, 0, Rr, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(203,213,225,' + (0.52 * k).toFixed(3) + ')';
    ctx.lineWidth = lw; ctx.stroke();
    ctx.lineJoin = 'round';
    for (var i = 0; i < 24; i++) {
      var a = rot + i * Math.PI / 12;          // 15 deg apart
      var px = Math.sin(a) * Rr, py = -Math.cos(a) * Rr;
      if (i % 2) {
        // half hour — small solid slim diamond, long axis radial
        gothMarker(px, py, a, Rr * 0.105, Rr * 0.115, Rr * 0.046, 0.12, 0, 0);
        ctx.strokeStyle = 'rgba(203,213,225,' + (0.20 * k).toFixed(3) + ')';
        ctx.lineWidth = Math.max(2.0, Rr * 0.030); ctx.stroke();
        ctx.fillStyle = 'rgba(203,213,225,' + (0.88 * k).toFixed(3) + ')';
        ctx.fill('evenodd');
      } else if ((i / 2) % 3 === 0) {
        // 12 / 3 / 6 / 9 — LARGE concave diamond with the radial oval eye
        gothMarker(px, py, a, Rr * 0.37, Rr * 0.255, Rr * 0.19, 0.30, Rr * 0.070, Rr * 0.040);
        ctx.strokeStyle = 'rgba(226,232,240,' + (0.22 * k).toFixed(3) + ')';
        ctx.lineWidth = Math.max(3.0, Rr * 0.040); ctx.stroke();
        ctx.fillStyle = 'rgba(241,245,249,' + (0.94 * k).toFixed(3) + ')';
        ctx.fill('evenodd');
      } else {
        // the other 8 hours — MEDIUM concave diamond with an oval eye
        gothMarker(px, py, a, Rr * 0.150, Rr * 0.155, Rr * 0.095, 0.26, Rr * 0.058, Rr * 0.031);
        ctx.strokeStyle = 'rgba(226,232,240,' + (0.20 * k).toFixed(3) + ')';
        ctx.lineWidth = Math.max(2.4, Rr * 0.030); ctx.stroke();
        ctx.fillStyle = 'rgba(226,232,240,' + (0.90 * k).toFixed(3) + ')';
        ctx.fill('evenodd');
      }
    }
  }

  // ⏳ TIME FREEZE — the arena-wide translucent cool-silver time field (UNDER
  // bodies) with the v4 gothic clock ring (drawChronosGothicRing)
  function drawTimeField() {
    if (!S.st || !S.st.b) return;
    for (var i = 0; i < nSide(); i++) {
      var b = S.st.b[i];
      if (!b || !b.ch || b.ch.ultKind !== 'timefreeze' || !(b.hp > 0)) continue;
      if (!(b.ultOn && b.ultAct > 0)) continue;
      tfxOn(i, 1);
      var ch = b.ch, dur = ch.ultDur || 1.2;
      var age = dur - b.ultAct;
      var k = Math.min(1, age / 0.10) * Math.min(1, b.ultAct / 0.16);
      if (k <= 0.01) continue;
      var cx = AR.x + AR.s / 2, cy = AR.y + AR.s / 2, R = AR.s * 0.5;
      ctx.save();
      ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
      var g = ctx.createRadialGradient(cx, cy, R * 0.08, cx, cy, R * 1.05);
      g.addColorStop(0, 'rgba(226,232,240,' + (0.20 * k).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(148,163,184,' + (0.15 * k).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(51,65,85,' + (0.42 * k).toFixed(3) + ')');
      ctx.fillStyle = g; ctx.fillRect(AR.x, AR.y, AR.s, AR.s);
      ctx.translate(cx, cy);
      // v4 — the gothic clock ring replaces the 60-tick dial: 24 silver
      // markers on one thin ring line, slowly turning (the 15 deg start
      // offset keeps the cast strap off a big diamond as the field opens)
      drawChronosGothicRing(R * 0.72, k, 0.261799 + age * 0.22);
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = 'rgba(226,232,240,' + (0.85 * k).toFixed(3) + ')';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(AR.x + 2, AR.y + 2, AR.s - 4, AR.s - 4);
      ctx.restore();
    }
    tfxOff();
  }

  // ⏳ TIME FREEZE — the top layer (over the bodies, with the other fx)
  function drawChronosFx() {
    if (!S.st || !S.st.b) return;
    var c = null;
    for (var i = 0; i < nSide(); i++) {
      var b = S.st.b[i];
      if (b && b.ch && b.ch.ultKind === 'timefreeze' && b.hp > 0 && b.ultOn && b.ultAct > 0) { c = b; break; }
    }
    if (!c) return;
    tfxOn(c.side, 1);
    var ch = c.ch, dur = ch.ultDur || 1.2;
    var age = dur - c.ultAct;
    var k = Math.min(1, age / 0.10) * Math.min(1, c.ultAct / 0.16);
    // frost ring + frozen ticks on every hostile body running on 0.3x time
    for (var j = 0; j < nSide(); j++) {
      var f = S.st.b[j];
      if (!f || !(f.hp > 0) || f === c) continue;
      if (!(f.ts < 1)) continue;
      var fx = wx(f.x), fy = wy(f.y), fr = f.r * unitPx;
      ctx.save();
      ctx.beginPath(); ctx.arc(fx, fy, fr + 4.5, 0, Math.PI * 2);
      ctx.setLineDash([5, 7]); ctx.lineDashOffset = -S.now * 26;
      ctx.strokeStyle = 'rgba(226,232,240,' + (0.88 * k).toFixed(3) + ')';
      ctx.lineWidth = 2.2; ctx.stroke();
      ctx.setLineDash([]);
      for (var q = 0; q < 4; q++) {
        var qa = S.now * 0.8 + q * Math.PI / 2;
        var qx = fx + Math.cos(qa) * (fr + 8.5), qy = fy + Math.sin(qa) * (fr + 8.5);
        ctx.beginPath(); ctx.moveTo(qx - 2.6, qy); ctx.lineTo(qx + 2.6, qy);
        ctx.moveTo(qx, qy - 2.6); ctx.lineTo(qx, qy + 2.6);
        ctx.strokeStyle = 'rgba(241,245,249,' + (0.78 * k).toFixed(3) + ')';
        ctx.lineWidth = 1.6; ctx.stroke();
      }
      ctx.restore();
    }
    // the caster: bright silver-white ring and a fast spin arc (1.4x speed)
    var cx = wx(c.x), cy = wy(c.y), cr = c.r * unitPx;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, cr + 6.5 + 1.5 * Math.sin(S.now * 24), 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(248,250,252,' + (0.92 * k).toFixed(3) + ')';
    ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, cr + 11, -S.now * 9, -S.now * 9 + Math.PI * 1.15);
    ctx.strokeStyle = 'rgba(203,213,225,' + (0.85 * k).toFixed(3) + ')';
    ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
    tfxOff();
  }

  /* ===================================================== 🪐 SATURN — 18th FIGHTER
     The page half of the SATURN kit (2026-12-25): the warm sand-gold sphere
     with its two cloud belts, the translucent DUST/ICE DOUBLE RING that IS
     the RING SHRED damage field (world radius ch.ringR = 16.5 u, the soft
     outer glow marks the judgment edge), the orbiting grains, the tick-cut
     marks, the GRAVITY PULL vortex (spiral arms, suction darts, contracting
     rings) and the BLACK CUBE the body becomes while the cast runs.
     Everything reads the engine's own fields — b.satRingHot, b.satPull,
     b.satGrav, b.ultAct, S.satTicks — nothing here writes an engine value. */
  var SAT = {
    sand:  '#F3D9A4',
    cream: '#FBEED3',
    gold:  '#D9A441',
    wood:  '#B9873C',
    deep:  '#7A5220',
    ink:   '#1A1207',
    hot:   '#FFF8E6'
  };

  // the ring's outer radius in design px (world units -> px)
  function satRingPx(b) {
    var ch = b && b.ch;
    return ((b && b.satRingR) || (ch && ch.ringR) || 16.5) * unitPx;
  }

  // 🪐 SATURN ring v2 (2026-12-25) — 김연후 님 피드백 "띠가 너무 메탈 느낌" 반영.
  //   v1의 금속 실선 테두리(ink edge·pale keyline)·황동 모자이크 블록·안쪽 삼각
  //   톱니를 모두 빼고, 반투명한 우주 먼지·얼음 입자 띠 + 얇은 궤도 스트릭 +
  //   부드러운 외곽 글로우로 다시 그린다. 반지름 R = ringR 16.5u 그대로 =
  //   RING SHRED 판정 경계. (모든 레이어는 'lighter' 가산광 — 잉크 외곽선 없음)

  // ONE translucent dust band: a radial gradient stroked along the mid radius,
  // feathered at the edges so there is no hard "metal" contour.
  // shape 0 = gentle centre peak · 1 = outer-edge weighted (with soft drop at R)
  // shape 2 = inner-edge weighted (C ring) · 3 = crisp-soft outer lip (A ring)
  function satDustBand(cx, cy, rIn, rOut, rgb, aPeak, hot, shape) {
    var mid = (rIn + rOut) * 0.5;
    var st = shape === 1
      ? [[0.00, 0.00], [0.22, 0.42], [0.55, 0.78], [0.80, 1.00], [0.94, 0.70], [1.00, 0.00]]
      : (shape === 2
        ? [[0.00, 0.00], [0.10, 0.66], [0.40, 1.00], [0.72, 0.62], [1.00, 0.00]]
        : (shape === 3
          ? [[0.00, 0.00], [0.16, 0.50], [0.52, 0.88], [0.86, 1.00], [0.97, 0.86], [1.00, 0.30]]
          : [[0.00, 0.00], [0.16, 0.55], [0.50, 1.00], [0.84, 0.55], [1.00, 0.00]]));
    var g = ctx.createRadialGradient(cx, cy, rIn, cx, cy, rOut);
    var k = 1 + 0.55 * hot;
    for (var i = 0; i < st.length; i++) {
      g.addColorStop(st[i][0], 'rgba(' + rgb + ',' + (aPeak * st[i][1] * k).toFixed(4) + ')');
    }
    ctx.beginPath();
    ctx.arc(cx, cy, mid, 0, Math.PI * 2);
    ctx.strokeStyle = g;
    ctx.lineWidth = rOut - rIn + 0.8;
    ctx.stroke();
  }

  // thin delicate orbital streaks: short slivers & long trails orbiting
  // prograde (all one way, inner faster — Kepler-ish). Round caps, low alpha.
  function satStreaks(cx, cy, R, bandIn, bandOut, n, seed, lwMin, lwMax, aMax, hot, t, sliversOnly) {
    ctx.lineCap = 'round';
    for (var i = 0; i < n; i++) {
      var h0 = awHash(i * 2.71 + 1.7 + seed);
      var h1 = awHash(i * 4.13 + 6.1 + seed * 1.3);
      var h2 = awHash(i * 6.37 + 0.9 + seed * 2.1);
      var h3 = awHash(i * 9.71 + 4.4 + seed * 0.7);
      var rr = (bandIn + (bandOut - bandIn) * h0) * R;
      var om = 0.42 * Math.pow(R / rr, 1.5);
      var a0 = h1 * Math.PI * 2 + t * om;
      var long = !sliversOnly && h2 > 0.34;
      var span = long ? (0.14 + 0.50 * h3) : ((sliversOnly ? 0.008 : 0.020) + (sliversOnly ? 0.050 : 0.110) * h3);
      var lw = lwMin + (lwMax - lwMin) * h2 * (long ? 1 : 0.72);
      var al = aMax * (0.42 + 0.58 * h3) * (0.86 + 0.30 * hot);
      var col = h2 > 0.74 ? '255,238,198' : (h2 > 0.42 ? '244,210,142' : (h2 > 0.16 ? '224,174,92' : '194,144,64'));
      ctx.beginPath();
      ctx.arc(cx, cy, rr, a0, a0 + span);
      ctx.strokeStyle = 'rgba(' + col + ',' + al.toFixed(3) + ')';
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  }

  // drifting ice & meteor grains. kind picks ice speck / champagne dust / gold
  // dust / ice shard / meteor pebble — all translucent light, no ink outline.
  function satGrains(cx, cy, R, bandIn, bandOut, n, seed, t, hot, small) {
    var glowK = 1 + 0.22 * hot;
    for (var j = 0; j < n; j++) {
      var h1 = awHash(j * 3.17 + 0.33 + seed);
      var h2 = awHash(j * 5.63 + 2.21 + seed * 1.7);
      var h3 = awHash(j * 8.29 + 4.07 + seed * 2.9);
      var h4 = awHash(j * 11.9 + 7.13 + seed * 0.6);
      var rr = (bandIn + (bandOut - bandIn) * h1) * R;
      var om = 0.42 * Math.pow(R / rr, 1.5) * (0.86 + 0.30 * h2);
      var pa = h2 * Math.PI * 2 + t * om;
      var drift = Math.sin(t * 1.9 + j * 1.37) * 0.006 * R;
      var px2 = cx + Math.cos(pa) * (rr + drift), py2 = cy + Math.sin(pa) * (rr + drift);
      var sz = (small ? 0.5 : 0.75) + (small ? 1.2 : 1.85) * h3;
      var kind = j % 13;
      ctx.save();
      ctx.translate(px2, py2);
      if (kind === 3 || kind === 9) {
        // ice shard: a tiny translucent sliver, soft halo beneath, no outline
        ctx.rotate(pa * 1.6 + j);
        var sh = sz * 1.55;
        var hg0 = ctx.createRadialGradient(0, 0, 0, 0, 0, sh * 2.4);
        hg0.addColorStop(0, 'rgba(255,246,224,' + (0.17 * glowK).toFixed(3) + ')');
        hg0.addColorStop(1, 'rgba(255,246,224,0)');
        ctx.fillStyle = hg0;
        ctx.beginPath(); ctx.arc(0, 0, sh * 2.4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -sh);
        ctx.lineTo(sh * 0.46, 0);
        ctx.lineTo(0, sh * 0.62);
        ctx.lineTo(-sh * 0.52, 0);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,250,238,' + Math.min(1, (0.42 + 0.40 * h4) * glowK).toFixed(3) + ')';
        ctx.fill();
      } else if (kind === 6 || kind === 11) {
        // meteor pebble: a small warm grain, low alpha
        ctx.rotate(pa * 2.1 + j * 0.7);
        var mr = sz * (0.85 + 0.35 * h4);
        ctx.beginPath();
        for (var q = 0; q < 5; q++) {
          var qa = q / 5 * Math.PI * 2;
          var qr = mr * (0.68 + 0.42 * awHash(j * 3.1 + q + seed));
          if (q === 0) ctx.moveTo(Math.cos(qa) * qr, Math.sin(qa) * qr);
          else ctx.lineTo(Math.cos(qa) * qr, Math.sin(qa) * qr);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(182,143,88,' + Math.min(1, (0.50 + 0.30 * h4) * glowK).toFixed(3) + ')';
        ctx.fill();
      } else {
        // ice speck / champagne dust / gold dust: soft halo + bright core
        var col2 = kind === 0 || kind === 5 || kind === 10 ? '255,246,224'
                 : (kind === 1 || kind === 4 || kind === 8 ? '246,220,170' : '222,178,100');
        var hg2 = ctx.createRadialGradient(0, 0, 0, 0, 0, sz * 3.0);
        hg2.addColorStop(0, 'rgba(' + col2 + ',' + ((0.11 + 0.07 * h4) * glowK).toFixed(3) + ')');
        hg2.addColorStop(1, 'rgba(' + col2 + ',0)');
        ctx.fillStyle = hg2;
        ctx.beginPath(); ctx.arc(0, 0, sz * 3.0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, sz, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + col2 + ',' + Math.min(1, (0.55 + 0.30 * h4) * glowK).toFixed(3) + ')';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // the ring field (v2), drawn UNDER the bodies (clipped to the mat)
  function drawSaturnRingUnder() {
    if (!S.st) return;
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!b || b.ch.id !== 'saturn' || !(b.hp > 0)) continue;
      tfxOn(side);
      var cx = wx(b.x), cy = wy(b.y);
      var R = satRingPx(b);
      var hot = Math.max(0, Math.min(1, b.satRingHot || 0));
      var t = S.now, u = unitPx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();

      // 0 · the field INSIDE the ring: a faint warm wash, strongest at the rim,
      //     so "inside the ring" reads as one zone at a glance (v1 그대로)
      var g0 = ctx.createRadialGradient(cx, cy, R * 0.30, cx, cy, R);
      g0.addColorStop(0, 'rgba(248,224,166,0)');
      g0.addColorStop(0.70, 'rgba(248,224,166,' + (0.045 + 0.035 * hot).toFixed(3) + ')');
      g0.addColorStop(1, 'rgba(248,224,166,' + (0.11 + 0.10 * hot).toFixed(3) + ')');
      ctx.fillStyle = g0;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

      // 0-b · SINGULARITY well (v13 2026-12-26) — deep-violet black-hole horizon.
      // The body and the foe stay bright on the layer above. The core is a near-
      // black indigo, its rim deep violet (#3B1E5A -> #6D3BB5), and the sand-gold
      // the saturn always wore stays as the outer lip light — the passive ring
      // outside it is still warm sand, so the two read apart at a glance.
      var gpU = Math.max(0, Math.min(1, b.satPull || 0));
      if (gpU > 0.01) {
        var ggU = ctx.createRadialGradient(cx, cy, R * 0.08, cx, cy, R * 1.95);
        ggU.addColorStop(0.00, 'rgba(7,3,18,' + (0.84 * gpU).toFixed(3) + ')');
        ggU.addColorStop(0.34, 'rgba(20,8,42,' + (0.66 * gpU).toFixed(3) + ')');
        ggU.addColorStop(0.58, 'rgba(59,30,90,' + (0.40 * gpU).toFixed(3) + ')');
        ggU.addColorStop(0.80, 'rgba(109,59,181,' + (0.18 * gpU).toFixed(3) + ')');
        ggU.addColorStop(0.92, 'rgba(248,224,166,' + (0.12 * gpU).toFixed(3) + ')');
        ggU.addColorStop(1.00, 'rgba(248,224,166,0)');
        ctx.fillStyle = ggU;
        ctx.beginPath(); ctx.arc(cx, cy, R * 1.95, 0, Math.PI * 2); ctx.fill();

        // 0-c · the event horizon itself: a near-black violet disc inside the
        // ring's inner lip (r < 0.46R — where the spiral arms stop), so the cast
        // reads as a black hole, not a gold well
        var ehr = R * 0.46;
        var ehg = ctx.createRadialGradient(cx, cy, ehr * 0.05, cx, cy, ehr);
        ehg.addColorStop(0.00, 'rgba(4,1,12,' + (0.90 * gpU).toFixed(3) + ')');
        ehg.addColorStop(0.55, 'rgba(16,6,36,' + (0.80 * gpU).toFixed(3) + ')');
        ehg.addColorStop(0.86, 'rgba(59,30,90,' + (0.52 * gpU).toFixed(3) + ')');
        ehg.addColorStop(1.00, 'rgba(109,59,181,0)');
        ctx.fillStyle = ehg;
        ctx.beginPath(); ctx.arc(cx, cy, ehr, 0, Math.PI * 2); ctx.fill();
      }

      // ——— from here on everything is LUMINOUS dust (additive), no solid ink ———
      ctx.globalCompositeOperation = 'lighter';

      // ① soft OUTER BOUNDARY GLOW — the judgment edge at ringR (16.5u): a
      //    feathered halo centred exactly on R so "inside the ring" stays
      //    readable when the foe steps in (RING SHRED). v2: 빛만, 실선 없음.
      var gl = ctx.createRadialGradient(cx, cy, R * 0.86, cx, cy, R * 1.13);
      gl.addColorStop(0.000, 'rgba(250,220,164,0)');
      gl.addColorStop(0.300, 'rgba(250,216,156,' + (0.024 + 0.024 * hot).toFixed(3) + ')');
      gl.addColorStop(0.500, 'rgba(253,224,168,' + (0.080 + 0.080 * hot).toFixed(3) + ')');
      gl.addColorStop(0.590, 'rgba(250,210,144,' + (0.052 + 0.064 * hot).toFixed(3) + ')');
      gl.addColorStop(0.750, 'rgba(240,200,132,' + (0.018 + 0.032 * hot).toFixed(3) + ')');
      gl.addColorStop(1.000, 'rgba(240,200,132,0)');
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.13, 0, Math.PI * 2); ctx.fill();

      // ①-b the event-horizon rim (v13) — a thin accretion ring on the well's
      //     inner lip: white-gold on the inside, violet on the outside, additive
      //     light only (no shadowBlur), plus two slow bright arcs turning on it
      if (gpU > 0.01) {
        var ehr2 = R * 0.46;
        var acr = ctx.createRadialGradient(cx, cy, ehr2 * 0.78, cx, cy, ehr2 * 1.24);
        acr.addColorStop(0.00, 'rgba(255,238,196,0)');
        acr.addColorStop(0.40, 'rgba(255,226,164,' + (0.44 * gpU).toFixed(3) + ')');
        acr.addColorStop(0.58, 'rgba(196,150,255,' + (0.34 * gpU).toFixed(3) + ')');
        acr.addColorStop(1.00, 'rgba(109,59,181,0)');
        ctx.fillStyle = acr;
        ctx.beginPath(); ctx.arc(cx, cy, ehr2 * 1.24, 0, Math.PI * 2); ctx.fill();
        for (var eha = 0; eha < 2; eha++) {
          var ea0 = t * (0.9 + 0.25 * eha) + eha * Math.PI;
          ctx.beginPath();
          ctx.arc(cx, cy, ehr2, ea0, ea0 + 1.05 + 0.35 * eha);
          ctx.strokeStyle = 'rgba(255,244,214,' + (0.62 * gpU).toFixed(3) + ')';
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx, cy, ehr2 * 1.05, ea0 + 0.9, ea0 + 1.55 + 0.35 * eha);
          ctx.strokeStyle = 'rgba(' + SAT_NOVA_VIOLET + ',' + (0.72 * gpU).toFixed(3) + ')';
          ctx.lineWidth = 2.0;
          ctx.stroke();
        }
      }

      // ② translucent dust bands — radii in R fractions (= world u / 16.5):
      //      inner haze    7.6u ..  9.4u   0.460R .. 0.570R
      //      inner C ring  9.4u .. 12.0u   0.570R .. 0.727R  cooler champagne
      //      Cassini gap  12.0u .. 13.2u   0.727R .. 0.800R  open — 거의 비어 있음
      //      outer B ring 13.2u .. 14.8u   0.800R .. 0.897R  warm cream
      //      Encke slit   14.8u .. 15.35u  0.897R .. 0.930R  thin opening
      //      outer A ring 15.35u .. 16.5u  0.930R .. 1.000R  brightest rim band
      satDustBand(cx, cy, R * 0.460, R * 0.570, '244,214,164', 0.028, hot, 0);  // inner haze
      satDustBand(cx, cy, R * 0.570, R * 0.727, '240,210,156', 0.086, hot, 2);  // C ring
      satDustBand(cx, cy, R * 0.727, R * 0.800, '226,190,136', 0.006, hot, 0);  // gap whisper
      satDustBand(cx, cy, R * 0.800, R * 0.897, '246,214,158', 0.100, hot, 0);  // B ring
      satDustBand(cx, cy, R * 0.930, R * 1.000, '253,230,176', 0.112, hot, 3);  // A ring (rim lip)

      // ③ fine continuous ringlets — thin low-alpha 'orbit lines' (r, lw, a)
      var ringlets = [
        [0.994, 1.30, 0.115], [0.978, 0.85, 0.085], [0.958, 1.05, 0.080], [0.936, 0.80, 0.062],
        [0.882, 1.05, 0.072], [0.853, 0.75, 0.050], [0.818, 0.95, 0.058],
        [0.722, 1.05, 0.082], [0.694, 0.75, 0.055], [0.660, 0.95, 0.060],
        [0.628, 0.75, 0.040], [0.596, 0.85, 0.045], [0.556, 0.75, 0.028]
      ];
      for (var rl = 0; rl < ringlets.length; rl++) {
        var rlR = ringlets[rl][0] * R, rlW = ringlets[rl][1], rlA = ringlets[rl][2] * (0.85 + 0.55 * hot);
        ctx.beginPath();
        ctx.arc(cx, cy, rlR, 0, Math.PI * 2);
        ctx.strokeStyle = (ringlets[rl][0] > 0.79 ? 'rgba(252,226,170,' : 'rgba(240,212,160,') + rlA.toFixed(3) + ')';
        ctx.lineWidth = rlW;
        ctx.stroke();
      }

      // ④ orbital streaks — thin delicate arcs, prograde, inner faster:
      //    soft wide dust threads first, then the fine slivers & long trails
      satStreaks(cx, cy, R, 0.930, 1.000, 10, 21.3, 2.0, 3.4, 0.055, hot, t, false);  // A threads
      satStreaks(cx, cy, R, 0.800, 0.897, 10, 25.9, 1.8, 3.0, 0.045, hot, t, false);  // B threads
      satStreaks(cx, cy, R, 0.570, 0.727, 8, 29.1, 1.7, 2.7, 0.035, hot, t, false);   // C threads
      satStreaks(cx, cy, R, 0.930, 1.000, 40, 1.1, 0.55, 1.50, 0.30, hot, t, false);   // A streaks
      satStreaks(cx, cy, R, 0.800, 0.897, 42, 4.7, 0.50, 1.30, 0.25, hot, t, false);   // B streaks
      satStreaks(cx, cy, R, 0.570, 0.727, 30, 8.3, 0.50, 1.15, 0.19, hot, t, false);   // C streaks
      satStreaks(cx, cy, R, 0.460, 0.570, 12, 11.9, 0.45, 0.90, 0.10, hot, t, false);  // haze wisps
      satStreaks(cx, cy, R, 0.730, 0.797, 10, 15.2, 0.45, 0.85, 0.085, hot, t, true);  // gap dust

      // ⑤ ice & meteor grains — in every band, a few drifting in the Cassini
      //    gap / inner haze between the rings
      satGrains(cx, cy, R, 0.930, 1.000, 46, 2.3, t, hot, false);   // A ring
      satGrains(cx, cy, R, 0.800, 0.897, 48, 5.9, t, hot, false);   // B ring
      satGrains(cx, cy, R, 0.570, 0.727, 34, 9.1, t, hot, false);   // C ring
      satGrains(cx, cy, R, 0.445, 0.570, 14, 13.4, t, hot, true);   // inner haze specks
      satGrains(cx, cy, R, 0.728, 0.798, 16, 17.7, t, hot, true);   // drifting in the Cassini gap

      // ⑥ hot state — while a foe is inside (RING SHRED biting) the boundary
      //    halo breathes brighter & wider (soft light only, never a line)
      if (hot > 0.01) {
        var pu = 0.5 + 0.5 * Math.sin(S.now * 13);
        var gh = ctx.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.16);
        gh.addColorStop(0.000, 'rgba(255,244,214,0)');
        gh.addColorStop(0.220, 'rgba(255,242,210,' + (0.10 * hot * (0.55 + 0.45 * pu)).toFixed(3) + ')');
        gh.addColorStop(0.450, 'rgba(255,236,194,' + (0.055 * hot * (0.55 + 0.45 * pu)).toFixed(3) + ')');
        gh.addColorStop(1.000, 'rgba(255,236,190,0)');
        ctx.fillStyle = gh;
        ctx.beginPath(); ctx.arc(cx, cy, R * 1.16, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    tfxOff();
  }

  // 🪐 SATURN v3 (2026-12-25) — BLACK CUBE form during GRAVITY PULL.
  // v4 (2026-12-25): 김연후 님 피드백 "큐브가 살짝 비뚤어 보인다" — v3의 -4.9°
  // 기울기(ctx.rotate(-0.085))를 0°로 되돌려 수직 중심축에 딱 맞춘 정대칭 등각
  // 정육각형으로 바로 세운다: T 12시(-90°) · B 6시(+90°) · 나머지 꼭짓점
  // -30° / +30° / +150° / -150°. Y자 와이어프레임(UL–C–UR, C–B)은 좌우 정확히 대칭.
  // While GRAVITY PULL is casting (b.ultAct > 0 — the engine's own cast clock)
  // the warm sand sphere is replaced by a smooth obsidian cube in isometric view:
  // hexagonal silhouette, three clean faces (top / left-front / right-front),
  // NO face or eyes at all. A thin gold / pale-cream rim highlight + subtle
  // 3-face shading + glossy obsidian reflections keep it from sinking into the
  // dark gravity well. Ring field, vortex, banner and cards are untouched;
  // the sand sphere returns the moment the cast ends.
  var SAT_CUBE_K = 1.13;             // cube circumradius = K * body radius r
  function satCubeOn(b) {
    if (!b || !b.ch || b.ch.id !== 'saturn') return false;
    return b.ultAct > 0 && b.ch.ultKind === 'gravity';
  }
  function drawSaturnCube(x, y, r, b, side, pal) {
    var R = r * SAT_CUBE_K;
    var hw = R * 0.8660254;
    ctx.save();
    // 🪐 v4 — upright isometric alignment: NO tilt (v3 leaned -4.9° here).
    // T = 12 o'clock (-90°), B = 6 o'clock (+90°), UR/LR at ∓30°, UL/LL at ∓150°:
    // the hexagon silhouette and the Y wireframe mirror left/right exactly.
    ctx.translate(x, y);
    ctx.rotate(0);
    // local vertices (0,0 = cube centre): hexagon T-UR-LR-B-LL-UL, near corner C
    var T = [0, -R], UR = [hw, -R * 0.5], LR = [hw, R * 0.5];
    var B = [0, R], LL = [-hw, R * 0.5], UL = [-hw, -R * 0.5], C = [0, 0];
    function poly(pts) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    }

    // 0 · back aura: a soft warm breath behind the monolith (the vortex light).
    // v13: the middle of the aura leans violet so the monolith sits inside a
    // black-hole cast, not a gold one (gold stays at the rim).
    var ga = ctx.createRadialGradient(0, 0, R * 0.30, 0, 0, R * 1.85);
    ga.addColorStop(0.00, 'rgba(248,224,166,0.26)');
    ga.addColorStop(0.42, 'rgba(124,77,205,0.17)');
    ga.addColorStop(0.72, 'rgba(217,164,65,0.06)');
    ga.addColorStop(1.00, 'rgba(109,59,181,0)');
    ctx.fillStyle = ga;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.85, 0, Math.PI * 2); ctx.fill();

    // 1 · the three faces — subtle 3-tone shading (top > left > right)
    // ---- TOP face: catches the light (lit obsidian slate)
    ctx.save();
    poly([T, UR, C, UL]); ctx.clip();
    var gt = ctx.createLinearGradient(-hw, -R, hw * 0.9, R * 0.15);
    gt.addColorStop(0.00, '#3C3F49');
    gt.addColorStop(0.38, '#2A2C35');
    gt.addColorStop(0.72, '#1B1D24');
    gt.addColorStop(1.00, '#121319');
    ctx.fillStyle = gt;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    // glassy sheen sweeping the top face
    var gs = ctx.createLinearGradient(-hw * 0.9, -R * 0.9, hw * 0.25, -R * 0.25);
    gs.addColorStop(0.00, 'rgba(255,244,220,0)');
    gs.addColorStop(0.34, 'rgba(255,242,214,0.10)');
    gs.addColorStop(0.48, 'rgba(255,248,232,0.20)');
    gs.addColorStop(0.60, 'rgba(255,242,214,0.06)');
    gs.addColorStop(0.80, 'rgba(255,242,214,0)');
    ctx.fillStyle = gs;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    // soft reflected ring-light caught near the front corner
    var gr = ctx.createRadialGradient(0, -R * 0.06, 1, 0, -R * 0.06, R * 0.62);
    gr.addColorStop(0, 'rgba(248,224,166,0.15)');
    gr.addColorStop(1, 'rgba(248,224,166,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();

    // ---- LEFT-FRONT face: mid tone
    ctx.save();
    poly([UL, C, B, LL]); ctx.clip();
    var gl = ctx.createLinearGradient(-hw, -R * 0.45, -hw * 0.25, R);
    gl.addColorStop(0.00, '#23252D');
    gl.addColorStop(0.45, '#15161C');
    gl.addColorStop(1.00, '#08090C');
    ctx.fillStyle = gl;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    // diagonal obsidian gloss streak
    var gd = ctx.createLinearGradient(hw * 0.05, -R * 0.55, -hw * 1.05, R * 0.62);
    gd.addColorStop(0.00, 'rgba(255,242,214,0)');
    gd.addColorStop(0.46, 'rgba(255,242,214,0)');
    gd.addColorStop(0.55, 'rgba(255,246,226,0.16)');
    gd.addColorStop(0.63, 'rgba(255,240,210,0.05)');
    gd.addColorStop(0.74, 'rgba(255,240,210,0)');
    gd.addColorStop(1.00, 'rgba(255,240,210,0)');
    ctx.fillStyle = gd;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    // warm bounce from the glowing ring field at the bottom
    var gb = ctx.createRadialGradient(-hw * 0.35, R * 0.95, 1, -hw * 0.35, R * 0.95, R * 0.72);
    gb.addColorStop(0, 'rgba(248,224,166,0.16)');
    gb.addColorStop(0.55, 'rgba(232,190,120,0.06)');
    gb.addColorStop(1, 'rgba(232,190,120,0)');
    ctx.fillStyle = gb;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();

    // ---- RIGHT-FRONT face: the darkest, turned away from the light
    ctx.save();
    poly([C, UR, LR, B]); ctx.clip();
    var grt = ctx.createLinearGradient(hw, -R * 0.5, hw * 0.05, R);
    grt.addColorStop(0.00, '#16171D');
    grt.addColorStop(0.50, '#0B0C10');
    grt.addColorStop(1.00, '#030406');
    ctx.fillStyle = grt;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    // faint cream rim reflection running down the outer edge
    var ge = ctx.createLinearGradient(hw, 0, hw * 0.62, 0);
    ge.addColorStop(0.00, 'rgba(255,238,202,0.13)');
    ge.addColorStop(0.55, 'rgba(255,238,202,0.04)');
    ge.addColorStop(1.00, 'rgba(255,238,202,0)');
    ctx.fillStyle = ge;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    // little warm bounce at the bottom corner
    var gb2 = ctx.createRadialGradient(hw * 0.30, R * 0.98, 1, hw * 0.30, R * 0.98, R * 0.66);
    gb2.addColorStop(0, 'rgba(248,224,166,0.11)');
    gb2.addColorStop(1, 'rgba(248,224,166,0)');
    ctx.fillStyle = gb2;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();

    // 2 · inner crease edges (the Y at the near corner) — thin pale-gold line
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var crease = function (a, c, w, al) {
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]);
      ctx.strokeStyle = 'rgba(252,232,188,' + al + ')';
      ctx.lineWidth = w;
      ctx.stroke();
    };
    // soft shadow under the top face's front edges to seat the top plane
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(UL[0], UL[1]); ctx.lineTo(C[0], C[1]); ctx.lineTo(UR[0], UR[1]); ctx.stroke();
    ctx.restore();
    crease(UL, C, 1.25, 0.80);
    crease(C, UR, 1.25, 0.70);
    crease(C, B, 1.15, 0.46);

    // 3 · outer rim highlight — thin gold / pale-cream edge glow
    var rimPts = [T, UR, LR, B, LL, UL];
    poly(rimPts);
    // 3a · wide soft halo (the edge light bleeding into the dark well)
    ctx.save();
    ctx.shadowColor = 'rgba(255,214,140,0.95)';
    if (!AUD.ios) ctx.shadowBlur = 16;   // v3: skip Gaussian blur on iOS WebKit
    ctx.strokeStyle = 'rgba(255,226,164,0.32)';
    ctx.lineWidth = 5.2;
    ctx.stroke();
    // 3b · crisp core line, gradient: cream at top-left → gold → umber at bottom
    var grim = ctx.createLinearGradient(-hw, -R, hw, R);
    grim.addColorStop(0.00, '#FFF9E8');
    grim.addColorStop(0.28, '#F8E2B4');
    grim.addColorStop(0.55, '#E3B460');
    grim.addColorStop(0.82, '#C08E3E');
    grim.addColorStop(1.00, '#9A6B2C');
    ctx.shadowColor = 'rgba(255,232,180,0.80)';
    if (!AUD.ios) ctx.shadowBlur = 5;   // v3: skip Gaussian blur on iOS WebKit
    ctx.strokeStyle = grim;
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.restore();
    // 3c · inner bevel: a hairline just inside the rim (glassy thickness)
    ctx.save();
    var kv = 0.945;
    poly([[T[0] * kv, T[1] * kv], [UR[0] * kv, UR[1] * kv], [LR[0] * kv, LR[1] * kv],
          [B[0] * kv, B[1] * kv], [LL[0] * kv, LL[1] * kv], [UL[0] * kv, UL[1] * kv]]);
    var gbev = ctx.createLinearGradient(-hw, -R, hw, R);
    gbev.addColorStop(0.00, 'rgba(255,248,230,0.42)');
    gbev.addColorStop(0.45, 'rgba(255,236,196,0.20)');
    gbev.addColorStop(1.00, 'rgba(255,236,196,0.07)');
    ctx.strokeStyle = gbev;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();

    // 4 · corner glints (touching the lit edges with a tiny star)
    var glint = function (px, py, rad, al) {
      var g = ctx.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0.00, 'rgba(255,251,238,' + al + ')');
      g.addColorStop(0.35, 'rgba(255,240,206,' + (al * 0.55) + ')');
      g.addColorStop(1.00, 'rgba(255,236,196,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill();
    };
    glint(T[0], T[1], R * 0.16, 0.85);
    glint(UL[0], UL[1], R * 0.12, 0.65);
    glint(UR[0], UR[1], R * 0.10, 0.45);
    glint(B[0], B[1], R * 0.09, 0.28);

    // 5 · a slim specular streak on the top face near the lit corner
    ctx.save();
    poly([T, UR, C, UL]); ctx.clip();
    ctx.strokeStyle = 'rgba(255,250,236,0.50)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.66, -R * 0.56);
    ctx.lineTo(-hw * 0.36, -R * 0.78);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,236,0.22)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.52, -R * 0.50);
    ctx.lineTo(-hw * 0.30, -R * 0.66);
    ctx.stroke();
    ctx.restore();

    // 6 · hit flash (white) still reads on the obsidian silhouette
    if (b.flash > 0.02) {
      poly(rimPts);
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.22, b.flash * 0.34).toFixed(3) + ')';
      ctx.fill();
    }
    ctx.restore();
  }

  // the saturn body (design px): sand-gold matte sphere + soft cloud belts,
  // white hit flash, the shared face, the black rim and the identity hairline
  function drawSaturnSphere(x, y, r, b, side, pal) {
    // 🪐 v3 — while GRAVITY PULL is casting the body becomes the Black Cube
    if (satCubeOn(b)) { drawSaturnCube(x, y, r, b, side, pal); return; }
    matteBody(x, y, r, pal);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, Math.max(1, r - EDGE * 0.5), 0, Math.PI * 2); ctx.clip();
    // two soft latitude belts, kept clear of the eyes / mouth in the middle
    ctx.fillStyle = hexA(pal.cream || '#FFE9BE', 0.26);
    ctx.beginPath(); ctx.ellipse(x, y - r * 0.52, r * 1.30, r * 0.11, -0.10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hexA(pal.dark, 0.30);
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.60, r * 1.30, r * 0.13, 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hexA(pal.bright, 0.32);
    ctx.beginPath(); ctx.ellipse(x, y - r * 0.74, r * 1.30, r * 0.08, -0.05, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (b.flash > 0.02) {
      ctx.beginPath(); ctx.arc(x, y, r - EDGE * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.26, b.flash * 0.40) + ')';
      ctx.fill();
    }
    paintFace(x, y, r * 0.96, b);
    recoilFlash(S.hitrec[side], x, y, Math.max(1, r - EDGE * 0.5));
    blackRim(x, y, r);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, r - EDGE - 1.0), 0, Math.PI * 2);
    ctx.strokeStyle = rgba(pal, 0.60);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // ---- GRAVITY PULL vortex — everything placed from the caster's
  //      own centre: spiral arms, inward pull streaks, contracting rings and
  //      the pulled foe's afterimages + drag lines.
  function drawSaturnVortex(cx, cy, R, b, side, gp) {
    var t = S.now;
    var vic = foeBody(side);
    var vpal = foePal(side);

    // (a) spiral arms — 6 arms winding INTO the planet; the arms STOP at the
    //     ring's inner lip (r1 = 0.46R) and fade out toward it, so the sand
    //     sphere, its face and the HP number under it stay clean
    var arms = 6;
    var r0 = R * 1.92, r1 = R * 0.46;
    var kSp = 0.026;
    var steps = 58;
    ctx.lineCap = 'round';
    for (var i = 0; i < arms; i++) {
      var ph = (i / arms) * Math.PI * 2 + t * 1.15;
      var prevX = 0, prevY = 0, prevF = 0;
      for (var s = 0; s <= steps; s++) {
        var f = s / steps;
        var rr = r0 + (r1 - r0) * f;
        var aa = ph + (r0 - rr) * kSp;
        var X = cx + Math.cos(aa) * rr, Y = cy + Math.sin(aa) * rr;
        if (s > 0) {
          var fm = (f + prevF) * 0.5;
          var af = Math.pow(fm, 1.15) * Math.min(1, (1 - fm) / 0.17);
          // v13 palette: outer arm deep violet -> gold -> white-gold at the
          // inner lip (the sand-gold six-arm swirl stays, now wrapped in the
          // black hole's violet)
          var armC = fm < 0.30 ? SAT_NOVA_VIOLET : (fm < 0.52 ? '217,164,65' : '248,224,166');
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(X, Y);
          ctx.strokeStyle = 'rgba(' + armC + ',' + (fm < 0.52 ? (0.06 + 0.52 * af * gp) : (0.08 + 0.78 * af * gp)).toFixed(3) + ')';
          ctx.lineWidth = (1.0 + 4.6 * af) * (0.7 + 0.3 * gp);
          ctx.stroke();
        }
        prevX = X; prevY = Y; prevF = f;
      }
    }

    // (c) inward pull streaks — tapered darts pointing at the planet
    for (var k = 0; k < 40; k++) {
      var h1 = awHash(k * 2.17 + 0.7), h2 = awHash(k * 4.73 + 2.1), h3 = awHash(k * 7.31 + 5.5);
      var ang = h1 * Math.PI * 2 + t * 0.10;
      var ro = R * (1.12 + 1.00 * h2);
      var len = R * (0.14 + 0.14 * h3);
      var ri = ro - len;
      var cA = Math.cos(ang), sA = Math.sin(ang);
      var wdt = 1.0 + 1.7 * h3;
      ctx.beginPath();
      ctx.moveTo(cx + cA * ro - sA * wdt, cy + sA * ro + cA * wdt);
      ctx.lineTo(cx + cA * ri, cy + sA * ri);
      ctx.lineTo(cx + cA * ro + sA * wdt, cy + sA * ro - cA * wdt);
      ctx.closePath();
      ctx.fillStyle = k % 3 === 2
        ? 'rgba(196,150,255,' + ((0.16 + 0.38 * h2) * gp).toFixed(3) + ')'
        : 'rgba(251,238,211,' + ((0.16 + 0.38 * h2) * gp).toFixed(3) + ')';
      ctx.fill();
    }

    // (d) contracting rings — two thin dashed rings + arrow ticks, pulled in
    //     (v13: the outer ring violet, the inner ring gold)
    for (var q = 0; q < 2; q++) {
      var pr2 = R * (1.28 + 0.42 * q) - R * 0.06 * (q + 1);
      ctx.beginPath();
      ctx.arc(cx, cy, pr2, 0, Math.PI * 2);
      ctx.setLineDash([10, 16]);
      ctx.lineDashOffset = -t * (38 + 14 * q);
      ctx.strokeStyle = q === 0
        ? 'rgba(' + SAT_NOVA_VIOLET + ',' + ((0.42 - 0.12 * q) * gp).toFixed(3) + ')'
        : 'rgba(248,224,166,' + ((0.42 - 0.12 * q) * gp).toFixed(3) + ')';
      ctx.lineWidth = 2.2 - 0.4 * q;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // (e) the pulled foe's afterimages + drag lines along the pull line
    if (vic && vic.hp > 0) {
      var vx = wx(vic.x), vy = wy(vic.y);
      var dx = cx - vx, dy = cy - vy;
      var dm = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / dm, uy = dy / dm;
      var vr = vic.r * unitPx;
      // afterimages: faint rings where the foe was a beat ago, out along the
      // pull line (an echo, never a second solid ball)
      for (var gi = 2; gi >= 1; gi--) {
        var gdist = (0.60 * gi + 0.22) * R;
        var gx = vx - ux * gdist, gy = vy - uy * gdist;
        ctx.beginPath();
        ctx.arc(gx, gy, vr * (1 + 0.04 * gi), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + vpal.rgb + ',' + (0.09 / gi + 0.02).toFixed(3) + ')';
        ctx.fill();
        ctx.strokeStyle = 'rgba(' + vpal.rgb + ',' + (0.30 / gi + 0.04).toFixed(3) + ')';
        ctx.setLineDash([7, 6]);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // speed streaks trailing behind the foe
      for (var sl = 0; sl < 16; sl++) {
        var hh1 = awHash(sl * 3.31 + 1.9), hh2 = awHash(sl * 6.13 + 4.4), hh3 = awHash(sl * 9.77 + 0.2);
        var off = (hh1 - 0.5) * vr * 2.06;
        var px0 = vx - uy * off, py0 = vy + ux * off;
        var l0 = vr * (0.25 + 0.35 * hh2);
        var l1 = l0 + vr * (0.9 + 1.4 * hh3) * (0.7 + 0.3 * gp);
        ctx.beginPath();
        ctx.moveTo(px0 - ux * l0, py0 - uy * l0);
        ctx.lineTo(px0 - ux * l1, py0 - uy * l1);
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(248,224,166,' + ((0.22 + 0.40 * hh2) * gp).toFixed(3) + ')';
        ctx.lineWidth = 1.2 + 2.0 * hh3;
        ctx.stroke();
      }
      // three pull threads from the foe into the planet, arrowed at the ring
      for (var th = -1; th <= 1; th++) {
        var offA = th * vr * 0.72;
        var sx0 = vx - uy * offA + ux * vr * 0.9;
        var sy0 = vy + ux * offA + uy * vr * 0.9;
        var ex0 = cx + uy * offA * 0.25 + ux * R * 0.30;
        var ey0 = cy - ux * offA * 0.25 + uy * R * 0.30;
        var mx0 = (sx0 + ex0) / 2 - uy * offA * 1.4;
        var my0 = (sy0 + ey0) / 2 + ux * offA * 1.4;
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.quadraticCurveTo(mx0, my0, ex0, ey0);
        ctx.strokeStyle = 'rgba(255,248,230,' + (0.50 * gp).toFixed(3) + ')';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }
  }

  // the tick cuts a RING SHRED tick leaves on the foe: S.satTicks is the
  // page's list of cut points (world coords) {x, y, a, t, side}, pushed by
  // satRingTickFx on every `satring` event the engine emits
  function drawSaturnTicks() {
    var tk = S.satTicks;
    if (!tk || !tk.length) return;
    for (var i = 0; i < tk.length; i++) {
      var c = tk[i];
      tfxOn(c.sside);
      var age = S.now - c.t;
      if (age < 0 || age > 0.34) continue;
      var kk = age / 0.34;
      var al = 1 - kk;
      var vx = wx(c.x), vy = wy(c.y);
      var b = S.st.b[c.side === undefined ? 1 : c.side];
      var vr = b ? b.r * unitPx : 44;
      // 💥 the tick's flash pulse (SAT_TICK_FLASH = 0.10 s): a brief gold-white
      // bloom over the bitten body, strongest on the first frames — the same
      // read an ordinary blow's white flash gives, in SATURN's sand-gold
      if (age < SAT_TICK_FLASH) {
        var ff = 1 - age / SAT_TICK_FLASH;
        var fr = vr * (1.02 + 0.30 * (1 - ff));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var fg = ctx.createRadialGradient(vx, vy, vr * 0.10, vx, vy, fr);
        fg.addColorStop(0, 'rgba(255,255,255,' + (0.88 * ff * ff).toFixed(3) + ')');
        fg.addColorStop(0.50, 'rgba(248,224,166,' + (0.58 * ff).toFixed(3) + ')');
        fg.addColorStop(1, 'rgba(217,164,65,0)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(vx, vy, fr, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // 💥 the pop ring (0.22 s): a gold shock ring + a white-hot inner ring
      // opening off the body's rim — body-scaled so every 0.17 s bite reads at
      // a glance (ring()'s fixed +30 px stays inside a 5-unit body)
      if (age < 0.22) {
        var rk = 1 - Math.pow(1 - age / 0.22, 2.6);
        var rEnv = 1 - age / 0.22;
        var sz = vr / 75;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.arc(vx, vy, vr + 6 + rk * vr * 0.95, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(248,224,166,' + (0.90 * rEnv * rEnv).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.4, 5.6 * (1 - 0.72 * rk) * sz);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(vx, vy, vr + 2 + rk * vr * 0.48, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,248,230,' + (0.78 * rEnv * rEnv).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, 3.0 * (1 - 0.7 * rk) * sz);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(vx, vy);
      ctx.rotate(c.a || 0);
      // three radial cut slashes off the rim toward the ring (the shred bite)
      for (var s = -1; s <= 1; s++) {
        var ang = s * 0.34;
        var ca = Math.cos(ang), sa = Math.sin(ang);
        var r0 = vr + 2.5 + kk * 5;
        var r1 = r0 + 10 + 8 * kk;
        ctx.beginPath();
        ctx.moveTo(ca * r0 - sa * 3.2, sa * r0 + ca * 3.2);
        ctx.lineTo(ca * r1, sa * r1);
        ctx.lineTo(ca * r0 + sa * 3.2, sa * r0 - ca * 3.2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,248,230,' + (0.85 * al).toFixed(3) + ')';
        ctx.fill();
        ctx.strokeStyle = 'rgba(122,82,32,' + (0.8 * al).toFixed(3) + ')';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      // the bite ring opening off the rim
      ctx.beginPath();
      ctx.arc(0, 0, vr + 6 + kk * 22, -0.55, 0.55);
      ctx.strokeStyle = 'rgba(248,224,166,' + (0.80 * al).toFixed(3) + ')';
      ctx.lineWidth = 2.6 * (1 - 0.5 * kk);
      ctx.stroke();
      ctx.restore();
    }
    tfxOff();
  }

  // 🪐 SATURN v13 — the supernova storm: two expanding shockwave rings (a
  // white-gold one leading, a deep-violet one behind it), a white-gold core
  // flash and the rim shards flying out. S.satNovas holds one record per
  // `satnova` event (satNovaFx). Additive light only — no shadowBlur.
  function drawSatNovas() {
    var ns = S.satNovas;
    if (!ns || !ns.length) return;
    for (var i = ns.length - 1; i >= 0; i--) {
      if (S.now - ns[i].t0 > SAT_NOVA_LIFE) ns.splice(i, 1);
    }
    if (!ns.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var n = 0; n < ns.length; n++) {
      var r = ns[n];
      tfxOn(r.side);
      fxGCO(r.side);       // v23.1.1 — BLACK ink (source-over) / SILVER light (lighter)
      var age = S.now - r.t0;
      if (age < 0) continue;
      var cx = r.cx, cy = r.cy, R = r.R;

      // ① ring pair — the white-gold shock ring leads (0.42 s to burstR),
      //    the violet one rides behind and opens a touch wider (0.56 s)
      var k1 = Math.min(1, age / 0.42);
      var e1 = 1 - Math.pow(1 - k1, 3);
      var rr1 = R * (0.12 + 0.98 * e1);
      var a1 = Math.pow(1 - k1, 1.6) * 0.95;
      ctx.beginPath(); ctx.arc(cx, cy, rr1, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,246,220,' + (0.90 * a1).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.2, R * 0.085 * (1 - 0.72 * e1));
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, rr1 * 0.86, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(248,224,166,' + (0.70 * a1).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.0, R * 0.045 * (1 - 0.7 * e1));
      ctx.stroke();

      var k2 = Math.min(1, age / 0.56);
      var e2 = 1 - Math.pow(1 - k2, 2.6);
      var rr2 = R * (0.16 + 1.06 * e2);
      var a2 = Math.pow(1 - k2, 1.5) * 0.95;
      ctx.beginPath(); ctx.arc(cx, cy, rr2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(' + SAT_NOVA_VIOLET + ',' + (0.82 * a2).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.4, R * 0.115 * (1 - 0.66 * e2));
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, rr2 * 1.03, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(' + SAT_NOVA_DEEP + ',' + (0.55 * a2).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.0, R * 0.05 * (1 - 0.6 * e2));
      ctx.stroke();

      // ② the core flash: a white-gold bloom opening from the centre (0.32 s)
      //    with a violet fringe at its rim
      var kc = Math.min(1, age / 0.32);
      var cf = 1 - kc;
      if (cf > 0.005) {
        var cr = R * (0.42 + 0.62 * (1 - Math.pow(1 - kc, 2)));
        var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
        g.addColorStop(0.00, 'rgba(255,255,246,' + (0.98 * cf).toFixed(3) + ')');
        g.addColorStop(0.22, 'rgba(255,244,206,' + (0.86 * cf).toFixed(3) + ')');
        g.addColorStop(0.50, 'rgba(248,214,140,' + (0.44 * cf).toFixed(3) + ')');
        g.addColorStop(0.78, 'rgba(' + SAT_NOVA_VIOLET + ',' + (0.26 * cf).toFixed(3) + ')');
        g.addColorStop(1.00, 'rgba(' + SAT_NOVA_DEEP + ',0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
      }

      // ③ the shards: the torn rim of the black hole flying outward, each one
      //    a short tapered streak with a hot head (white-gold / gold / violet)
      for (var s = 0; s < r.shards.length; s++) {
        var sh = r.shards[s];
        if (age > sh.life) continue;
        var ks = age / sh.life;
        var as = Math.pow(1 - ks, 1.4);
        var d0 = sh.r0 + sh.sp * age * (1 - 0.35 * ks);
        var px = cx + Math.cos(sh.a) * d0, py = cy + Math.sin(sh.a) * d0;
        var len = sh.len * (1 + 0.8 * ks);
        var ux = Math.cos(sh.a), uy = Math.sin(sh.a);
        var col = sh.tone === 0 ? '255,248,230' : (sh.tone === 1 ? '248,224,166' : SAT_NOVA_VIOLET);
        ctx.beginPath();
        ctx.moveTo(px - ux * len, py - uy * len);
        ctx.lineTo(px + ux * len * 0.25, py + uy * len * 0.25);
        ctx.strokeStyle = 'rgba(' + col + ',' + (0.82 * as).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.0, sh.w * (1 - 0.5 * ks));
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.2, sh.w * 1.15 * (1 - 0.35 * ks)), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,252,240,' + (0.90 * as).toFixed(3) + ')';
        ctx.fill();
      }
    }
    ctx.restore();
    tfxOff();
  }

  // 🪐 v13 — the engine's own `b.satBurst` (1 -> 0 over `ultLinger` 0.35 s): a
  // violet-gold afterglow that hugs the caster through the supernova's linger.
  // Drawn from the engine state, so the light is right even after the event
  // record has faded.
  function drawSatBurstGlow(cx, cy, ringPx, burstPx, sb) {
    var q = sb * sb;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, burstPx * 1.05);
    g.addColorStop(0.00, 'rgba(255,252,236,' + (0.42 * q).toFixed(3) + ')');
    g.addColorStop(0.18, 'rgba(255,232,170,' + (0.30 * q).toFixed(3) + ')');
    g.addColorStop(0.42, 'rgba(' + SAT_NOVA_VIOLET + ',' + (0.20 * q).toFixed(3) + ')');
    g.addColorStop(0.72, 'rgba(' + SAT_NOVA_DEEP + ',' + (0.10 * q).toFixed(3) + ')');
    g.addColorStop(1.00, 'rgba(' + SAT_NOVA_DEEP + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, burstPx * 1.05, 0, Math.PI * 2); ctx.fill();
    var rr = ringPx * (0.46 + 0.55 * sb);
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(190,150,255,' + (0.50 * q).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.0, 2.6 * sb + 0.6);
    ctx.stroke();
    ctx.restore();
  }

  // over the bodies: the vortex (while b.satPull is up), the supernova's
  // linger glow (b.satBurst), the shred tick cuts and the satnova storm
  function drawSaturnFx() {
    if (!S.st) return;
    for (var side = 0; side < nSide(); side++) {
      var b = S.st.b[side];
      if (!b || b.ch.id !== 'saturn' || !(b.hp > 0)) continue;
      tfxOn(side);
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      var gp = Math.max(0, Math.min(1, b.satPull || 0));
      if (gp > 0.01) drawSaturnVortex(wx(b.x), wy(b.y), satRingPx(b), b, side, gp);
      var sb = Math.max(0, Math.min(1, b.satBurst || 0));
      if (sb > 0.01) drawSatBurstGlow(wx(b.x), wy(b.y), satRingPx(b), (b.ch.burstR || 20) * unitPx, sb);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(AR.x, AR.y, AR.s, AR.s);
    ctx.clip();
    tfxOff();
    drawSaturnTicks();
    drawSatNovas();
    ctx.restore();
  }

  // Phase 1 — 2v2 HUD: two team blocks, two stacked bars per side (one row per
  // fighter), timer in the middle. Same 720 x 1280 design space and AR as 1v1.
  function hpBar2(i, x, y, w, h, hp, burn, alignRight) {
    var pal = U[i];
    var ghost = Math.max(0, S.hpGhost[i] === undefined ? 100 : S.hpGhost[i]);
    var raw = Math.max(0, hp), v = Math.min(100, raw), gv = Math.min(100, ghost);
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.26)';
    if (alignRight) ctx.fillRect(x + w - w * gv / 100, y, w * gv / 100, h);
    else ctx.fillRect(x, y, w * gv / 100, h);
    ctx.fillStyle = pal.main;
    if (alignRight) ctx.fillRect(x + w - w * v / 100, y, w * v / 100, h);
    else ctx.fillRect(x, y, w * v / 100, h);
    ctx.strokeStyle = 'rgba(7,11,20,.92)'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    ctx.font = '800 12px "Barlow Condensed","Pretendard",sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = alignRight ? 'left' : 'right';
    ctx.fillText(String(Math.max(0, Math.ceil(hp))), alignRight ? x + w + 4 : x - 4, y + h - 1);
  }

  // 2v2 HUD: BLACK/SILVER labels + 2 name rows per side. v23.0.1: the mode tag
  // and the timer are gone. The name block sits right above the arena top
  // (row 2 baseline 82 → 400px @1080, ~19px over the mat 424px).
  function drawHud2() {
    var st = S.st;
    ctx.textBaseline = 'alphabetic';
    // team labels (top corners, above row 1)
    ctx.textAlign = 'left';
    ctx.font = '900 10px "Barlow Condensed","Pretendard",sans-serif';
    ctx.fillStyle = TEAM_BLACK.accent;         // v23.1.0 — BLACK point grey
    ctx.fillText('BLACK', AR.x, 33);
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAM_SILVER.bright;        // v23.1.0 — SILVER glow
    ctx.fillText('SILVER', AR.x + AR.s, 33);
    for (var i = 0; i < 4; i++) {
      var b = st ? st.b[i] : null;
      var isR = i >= 2, row = i & 1;
      var ny = row ? 82 : 54;
      if (b) {
        ctx.font = '800 20px "Barlow Condensed","Pretendard",sans-serif';
        // v23.1.0 — team names (was the character's own UI palette):
        // BLACK #CBD5E1 light steel · SILVER #F8FAFC glow
        ctx.fillStyle = isR ? TEAM_SILVER.bright : TEAM_BLACK_UI.main;
        awLabel(b.ch.icon, b.ch.en, isR ? AR.x + AR.s : AR.x, ny, isR ? 'right' : 'left', isR);
      }
    }
  }

  // v23.0.1 — 1v1 top HUD: names (52px, 800) + vs only. Mode tag and timer are
  // gone. No HP bar / HP label / HP numbers: the names drop to sit right above
  // the arena's top edge (baseline 80.5 → 398px @1080, ~26px over the mat 424px).
  function drawHud() {
    if (S.st && S.st.multi) { drawHudM(); return; }
    if (S.st && S.st.mode === '2v2') { drawHud2(); return; }
    var L = charOf(S.L), R = charOf(S.R);
    ctx.textBaseline = 'alphabetic';
    ctx.font = '800 34.67px "Barlow Condensed","Pretendard",sans-serif';
    ctx.fillStyle = U[0].main;
    awLabel(L.icon, L.en, AR.x, 80.5, 'left', false);
    ctx.fillStyle = U[1].main;
    awLabel(R.icon, R.en, AR.x + AR.s, 80.5, 'right', true);
    ctx.textAlign = 'center';
    ctx.font = '800 20px "Barlow Condensed","Pretendard",sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,.30)';
    ctx.fillText('vs', DW / 2, 68);
  }

  function drawOverlays() {
    var by = AR.y + AR.s / 2;

    // no overdrive, no closing arena: the fight is decided purely by the
    // fighters' own damage. (The two footer lines that used to sit under the
    // cards are gone — that space is the bottom safe band now.)

    if (S.phase === 'count' && S.st) {
      var n = Math.max(1, S.count);
      var prog = 1 - (S.countT % 0.65) / 0.65;
      ctx.save();
      ctx.globalAlpha = 0.30 + 0.55 * prog;
      ctx.font = '900 150px "Barlow Condensed","Pretendard",sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n), DW / 2, by);
      ctx.restore();
      ctx.textBaseline = 'alphabetic';
    }

    if (S.phase === 'over' && S.st) {
      var ovT = S.now - S.overAt - 0.25;
      if (ovT > 0) {
        var k = Math.min(1, ovT / 0.25);
        if (S.st.multi) {
          // a simultaneous wipe (every fighter hp <= 0 on the same step) leaves
          // the engine with winner -1: show DRAW instead of a '? WINS' banner
          var wm2 = S.st.winner >= 0 ? S.st.b[S.st.winner] : null;
          var wtxt = S.st.boss
            ? (S.st.winnerTeam === 1
                ? S.st.b[S.st.boss.side].ch.en + ' WINS' : 'RAID CLEAR')
            : (wm2 ? wm2.ch.en + ' WINS' : 'DRAW');
          ctx.save(); ctx.globalAlpha = k * 0.96; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.88)';
          ctx.font = '900 46px -apple-system, BlinkMacSystemFont, "Segoe UI", "Liberation Sans", FreeSans, sans-serif';
          ctx.lineWidth = 7.5;
          ctx.strokeText(wtxt, DW / 2, by - 14);
          ctx.fillStyle = wm2 ? U[S.st.winner].bright : '#ffffff';
          ctx.fillText(wtxt, DW / 2, by - 14);
          ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Segoe UI", "Liberation Sans", FreeSans, sans-serif';
          ctx.lineWidth = 5;
          ctx.strokeText('Follow & Subscribe', DW / 2, by + 22);
          ctx.fillStyle = '#FBBF24';
          ctx.fillText('Follow & Subscribe', DW / 2, by + 22);
          ctx.restore(); ctx.textBaseline = 'alphabetic';
        } else if (S.st.mode === '2v2') {
          var kk2 = Math.min(1, ovT / 0.25);
          ctx.save(); ctx.globalAlpha = kk2 * 0.96; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.88)';
          ctx.font = '900 46px -apple-system, BlinkMacSystemFont, "Segoe UI", "Liberation Sans", FreeSans, sans-serif';
          ctx.lineWidth = 7.5;
          var wtw = (S.st.winner === 0 ? 'BLACK WINS' : 'SILVER WINS');
          ctx.strokeText(wtw, DW / 2, by);
          ctx.fillStyle = (S.st.winner === 0 ? TEAM_BLACK.bright : TEAM_SILVER.bright);
          ctx.fillText(wtw, DW / 2, by);
          ctx.restore(); ctx.textBaseline = 'alphabetic';
        } else {
        ctx.save();
        ctx.globalAlpha = k * 0.96;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(0,0,0,.88)';
        ctx.font = '900 40px -apple-system, BlinkMacSystemFont, "Segoe UI", "Liberation Sans", FreeSans, sans-serif';
        ctx.lineWidth = 7.5;
        ctx.strokeText('Follow & Subscribe', DW / 2, by - 14);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('Follow & Subscribe', DW / 2, by - 14);
        ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Segoe UI", "Liberation Sans", FreeSans, sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeText('Next fight in 6h', DW / 2, by + 22);
        ctx.fillStyle = '#FBBF24';
        ctx.fillText('Next fight in 6h', DW / 2, by + 22);
        ctx.restore();
        ctx.textBaseline = 'alphabetic';
        }
      }
    }

    if (S.rec && S.hintT > 0) {
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, S.hintT / 0.8) * 0.75;
      ctx.font = '700 15px "Barlow Condensed","Pretendard",sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('TAP TO REPLAY', DW / 2, CARD.y + CARD.h + 44);
      ctx.globalAlpha = 1;
    }

    if (S.ultBanner) {
      // the cast's own name: a slim broadcast strap pinned INSIDE the mat's top
      // edge. Above the mat there are only the HUD's 28 px breath now, so a
      // plate out there would sit on the HP bars; inside the mat every pixel is
      // clipped to the floor, so it can never reach the HUD, and it covers only
      // the empty strip of wall along the top for the cast's own second.
      var ub = S.ultBanner;
      var kk = ub.t / ub.dur;
      var ba = kk < 0.12 ? kk / 0.12 : Math.max(0, 1 - (kk - 0.12) / 0.88);
      var sc = 1 + Math.max(0, 0.20 - kk * 0.8) * 0.7;    // the slam, short and inside the strap
      var name = ub.name;
      var utc = ultCol(ub.cid, ub.side);
      var cy = AR.y + 30;                                  // strap centre, inside the mat
      ctx.save();
      ctx.beginPath();
      ctx.rect(AR.x, AR.y, AR.s, AR.s);
      ctx.clip();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var fs = 32 * sc;
      ctx.font = '900 ' + fs.toFixed(0) + 'px "Barlow Condensed","Pretendard",sans-serif';
      var tw = ctx.measureText(name).width;
      if (tw > AR.s - 40) {
        fs *= (AR.s - 40) / tw;
        ctx.font = '900 ' + fs.toFixed(0) + 'px "Barlow Condensed","Pretendard",sans-serif';
        tw = ctx.measureText(name).width;
      }
      ctx.globalAlpha = Math.min(1, ba) * (0.38 + 0.22 * Math.min(1, ba * 1.15));
      ctx.fillStyle = '#06090f';
      ctx.fillRect(DW / 2 - tw / 2 - 16, cy - 30, tw + 32, 60);
      ctx.globalAlpha = Math.min(1, ba * 1.15);
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(4,6,11,.92)';
      ctx.strokeText(name, DW / 2, cy);
      // v23.1.1 — 2v2: BLACK banner wears steel #CBD5E1 (readable on the #06090f
      // plate), SILVER keeps white-hot; 1v1/FFA/RAID unchanged
      ctx.fillStyle = utc ? (team2v2() ? (((ub.side | 0) < 2) ? '#CBD5E1' : utc.hot) : utc.a) : ub.pal.bright;
      ctx.fillText(name, DW / 2, cy);
      ctx.globalAlpha = Math.min(1, ba) * 0.9;
      ctx.fillStyle = utc ? (team2v2() ? (((ub.side | 0) < 2) ? '#CBD5E1' : utc.a) : utc.b) : ub.pal.main;
      ctx.fillRect(DW / 2 - tw / 2 - 16, cy + 24, tw + 32, 2);
      ctx.restore();
      ctx.textBaseline = 'alphabetic';
    }

    if (S.flash > 0.01) {
      ctx.fillStyle = 'rgba(255,255,255,' + (S.flash * 0.22) + ')';
      ctx.fillRect(0, 0, DW, DH);
    }
  }

  /* ------------------------------------------------------------------ loop */
  var lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.1) dt = 0.1;
    if (S.phase === 'idle') return;      // v6 — select screen is up: the arena is not running
    update(dt);
    draw();
  }

  /* --------------------------------------------------------------- controls */
  /* ======================================================================
     UI v6 — SELECT FIGHTERS (Option A · shared 6×3 grid)  ·  100% English
     ----------------------------------------------------------------------
     The page boots onto this select screen and never starts a match by itself.
     The 18 grid cells and the L vs R matchup cards wear the character's OWN
     emoji (engine `ch.icon`, the same icon the original bottom picker chips
     showed) as the hero of a cartoon arcade tile — no disc, no ring: the
     emoji itself is drawn large (72px preview / 34px grid) over a crisp
     two-tone face with a thick ink outline and a hard drop shadow (see .ico
     and .cell in the stylesheet). The fighter's palette (palOf(ch.id)) lives
     on the tile's colour border, bottom bar, tint and name instead.
     START / RANDOM START unlocks audio, hides every control and enters the
     9:16 REC battle view (body.rec). When the engine declares the match over
     (phase === 'over'), exactly 2 s later the page returns to this screen.
     ====================================================================== */
  var SEL = { side: 0, slot: 0, cells: {}, built: false };
  // ROOK ♜ is a plain chess glyph (not a colour emoji), so its icon carries
  // the `rook` class that gives it a bright ivory fill + indigo rim + glow
  var ICON_KIND = { rook: 1 };

  // paint an icon element: the character's own emoji in a plain span
  function paintIcon(el, ch, big) {
    el.className = 'ico' + (big ? ' big' : '') + (ICON_KIND[ch.id] ? ' ' + ch.id : '');
    el.innerHTML = '<span class="em">' + ch.icon + '</span>';
  }

  function buildSelect() {
    var grid = document.getElementById('grid');
    grid.innerHTML = '';
    SEL.cells = {};
    // ⏳ CHRONOS — the 19th cell adds a 4th grid row: switch the tile CSS on
    if (CHARS.length > 18) document.body.classList.add('v19');
    for (var i = 0; i < CHARS.length; i++) {
      (function (ch) {
        var b = document.createElement('button');
        b.className = 'cell';
        b.setAttribute('data-id', ch.id);
        b.setAttribute('aria-label', ch.en);
        var pal = palOf(ch.id);
        b.style.setProperty('--main', pal.main);
        b.style.setProperty('--bright', pal.bright);
        b.style.setProperty('--dark', pal.dark);
        b.style.setProperty('--rgb', pal.rgb);
        b.style.setProperty('--txt', uiPalOf(ch.id).bright);
        var ico = document.createElement('span');
        ico.setAttribute('aria-hidden', 'true');
        paintIcon(ico, ch, false);
        b.appendChild(ico);
        var nm = document.createElement('span');
        nm.className = 'nm';
        nm.textContent = ch.en;
        b.appendChild(nm);
        var bd = document.createElement('span');
        bd.className = 'badges';
        b.appendChild(bd);
        b.addEventListener('click', function () { pick((S.mode === '2v2' || isMulti()) ? SEL.slot : SEL.side, ch.id); }, false);
        grid.appendChild(b);
        SEL.cells[ch.id] = { el: b, ico: ico, bd: bd };
      })(CHARS[i]);
    }
    SEL.built = true;
  }

  function paintSideCard(isL) {
    var id = isL ? S.L : S.R;
    var ch = charOf(id);
    var p = palOf(id);
    var mirror = (S.L === S.R && !isL);                      // mirror match: right twin is silver
    var mp = mirror ? MIRROR : p;                            // the card's own colours (silver twin on mirror)
    var up = mirror ? MIRROR : uiPalOf(id);
    var sideEl = document.getElementById(isL ? 'sideL' : 'sideR');
    var active = (SEL.side === (isL ? 0 : 1));
    sideEl.style.setProperty('--rgb', mp.rgb);
    sideEl.style.setProperty('--main', mp.main);
    sideEl.style.setProperty('--bright', mp.bright);
    sideEl.style.setProperty('--dark', mp.dark);
    sideEl.style.setProperty('--txt', up.bright);
    sideEl.style.setProperty('--sc', isL ? '#38bdf8' : '#fb7185');
    sideEl.style.setProperty('--srgb', isL ? '56,189,248' : '251,113,133');
    sideEl.classList.toggle('on', active);
    document.getElementById(isL ? 'nameL' : 'nameR').textContent = ch.en;
    document.getElementById(isL ? 'barL2' : 'barR2').style.background = mp.main;
    var tag = document.getElementById(isL ? 'tagL' : 'tagR');
    tag.className = 'tag ' + (isL ? 'l' : 'r') + (active ? '' : ' ghost');
    var st = document.getElementById(isL ? 'stateL' : 'stateR');
    st.className = 'pstate ' + (active ? 'on' : 'off');
    st.innerHTML = active ? '<span class="dot"></span>PICKING' : 'TAP TO PICK';
    paintIcon(document.getElementById(isL ? 'icoL' : 'icoR'), ch, true);
  }

  // Phase 1 — 2v2 picker: 4 slots (BLACK 1/2, SILVER 1/2) on the match2 strip,
  // the active slot is the seg tab and the fighter grid paints B1/B2/S1/S2 badges
  function paintSelect2() {
    for (var i = 0; i < 4; i++) {
      var id = S.team[i < 2 ? 0 : 1][i & 1], ch = charOf(id);
      var el = document.getElementById('slot' + i);
      if (!el) continue;
      el.querySelector('.em').textContent = ch.icon;
      el.querySelector('.cname').textContent = ch.en;
      el.classList.toggle('on', SEL.slot === i);
      el.style.setProperty('--main', i < 2 ? '#C9D3E6' : '#D7DEEB');
      el.style.setProperty('--txt', '#F1F5FF');
    }
    var tabs = document.querySelectorAll('#seg2 .segbtn');
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].className = 'segbtn' + (t < 2 ? ' b' : ' s') + (SEL.slot === t ? ' on' : '');
    }
    var slotsTxt = ['BLACK 1', 'BLACK 2', 'SILVER 1', 'SILVER 2'];
    var mm = document.getElementById('micro');
    if (mm) mm.innerHTML = '<b>TAP A FIGHTER</b> TO SET ' + slotsTxt[SEL.slot];
    for (var k = 0; k < CHARS.length; k++) {
      var c2 = CHARS[k], cell = SEL.cells[c2.id];
      if (!cell) continue;
      var cls = 'cell', badges = '';
      for (var q = 0; q < 4; q++) {
        var sid = S.team[q < 2 ? 0 : 1][q & 1];
        if (sid === c2.id) {
          cls = 'cell ' + (q < 2 ? 'onB' : 'onS');
          badges += '<span class="badge wide ' + (q < 2 ? 'b' : 's') + '">' + (q === 0 ? 'B1' : q === 1 ? 'B2' : q === 2 ? 'S1' : 'S2') + '</span>';
        }
      }
      cell.el.className = cls;
      cell.bd.innerHTML = badges;
    }
    var si = document.getElementById('seedIn');
    if (si && document.activeElement !== si) si.value = S.seed;
  }

  function paintSelect() {
    if (isMulti()) { paintSelectM(); return; }
    if (S.mode === '2v2') { paintSelect2(); return; }
    paintSideCard(true);
    paintSideCard(false);
    // LEFT | RIGHT toggle
    var sgL = document.getElementById('segL'), sgR = document.getElementById('segR');
    sgL.className = 'segbtn' + (SEL.side === 0 ? ' on l' : '');
    sgR.className = 'segbtn' + (SEL.side === 1 ? ' on r' : '');
    document.getElementById('micro').innerHTML = '<b>TAP A FIGHTER</b> TO SET ' +
      (SEL.side === 0 ? 'LEFT' : 'RIGHT');
    // 18 shared cells: active-side ring + L / R badges
    for (var i = 0; i < CHARS.length; i++) {
      var ch = CHARS[i], c = SEL.cells[ch.id];
      if (!c) continue;
      var isL = ch.id === S.L, isR = ch.id === S.R;
      c.el.className = 'cell' + (isL ? ' onL' : (isR ? ' onR' : ''));
      c.bd.innerHTML = (isL ? '<span class="badge L">L</span>' : '') +
                       (isR ? '<span class="badge R">R</span>' : '');
    }
    var si = document.getElementById('seedIn');
    if (si && document.activeElement !== si) si.value = S.seed;
  }

  function pick(side, id) {
    if (S.mode === 'raid') {
      if (side < 0 || side > 2) side = 0;
      S.raid[side] = id;
      storeSet(KEY.raid, JSON.stringify(S.raid));
      SEL.slot = (side + 1) % 3;
      refreshPal(); paintSelect(); unlockAudio();
      return;
    }
    if (isMulti()) {
      var roster = multiRoster();
      if (side < 0 || side >= roster.length) side = 0;
      roster[side] = id;
      storeSet(KEY.ffa, JSON.stringify(roster));
      SEL.slot = (side + 1) % roster.length;
      refreshPal();
      paintSelect();
      unlockAudio();
      return;
    }
    if (S.mode === '2v2') {
      var tm = side < 2 ? 0 : 1, sl = side & 1;
      S.team[tm][sl] = id;
      storeSet(KEY.team, JSON.stringify(S.team));
      SEL.slot = (side + 1) % 4;            // advance to the next slot
      refreshPal();
      paintSelect();
      unlockAudio();
      return;
    }
    if (side === 0) S.L = id; else S.R = id;
    storeSet(side === 0 ? KEY.L : KEY.R, id);
    // 🔁 v17 (2026-12-26) — 1P ↔ 2P auto toggle, the same UX as 2v2's slot
    // advance: pick on 1P → focus moves to 2P; pick on 2P → focus returns to 1P
    SEL.side = side === 0 ? 1 : 0;
    refreshPal();
    paintSelect();
    unlockAudio();
  }

  // ---- Phase 1 · mode select screen --------------------------------------
  function showModeScreen() {
    if (S.rec) return;                      // never while a battle is running
    document.body.classList.remove('v2');
    document.body.classList.remove('vm');
    document.body.classList.add('mode');
    paintModeSel();
  }
  function enterMode(mode) {
    if (mode !== '1v1' && mode !== '2v2' && mode !== 'ffa' && mode !== 'raid') return;
    S.mode = mode;
    storeSet(KEY.mode, mode);
    document.body.classList.remove('mode');
    document.body.classList.toggle('v2', mode === '2v2');
    document.body.classList.toggle('vm', mode === 'ffa' || mode === 'raid');
    SEL.side = 0; SEL.slot = 0;
    if (mode === 'ffa' || mode === 'raid') buildMultiSelect();
    refreshPal();
    paintSelect();
    if (!S.rec) { layout(); }
  }
  function paintModeSel() {
    var cards = document.querySelectorAll('#modeSel .mstile');
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], m = c.getAttribute('data-mode');
      c.classList.toggle('on', m === S.mode);
    }
    var s1 = document.getElementById('st1v1'), s2 = document.getElementById('st2v2');
    var sF = document.getElementById('stFfa');
    var sR = document.getElementById('stRaid');
    if (sR) {
      if (S.mode === 'raid') { sR.className = 'msstate sel'; sR.textContent = 'SELECTED'; }
      else { sR.className = 'msstate phase'; sR.textContent = 'NEW · BOSS'; }
    }
    if (sF) {
      if (S.mode === 'ffa') { sF.className = 'msstate sel'; sF.textContent = 'SELECTED'; }
      else { sF.className = 'msstate phase'; sF.textContent = 'NEW · PHASE 2'; }
    }
    if (s1) {
      if (S.mode === '1v1') { s1.className = 'msstate sel'; s1.textContent = 'SELECTED'; }
      else { s1.className = 'msstate play'; s1.textContent = 'PLAY'; }
    }
    if (s2) {
      if (S.mode === '2v2') { s2.className = 'msstate sel'; s2.textContent = 'SELECTED'; }
      else { s2.className = 'msstate phase'; s2.textContent = 'NEW · PHASE 1'; }
    }
    var sum = document.getElementById('modeSum');
    var lab = document.getElementById('sumLab'), tt = document.getElementById('sumTitle'), dd = document.getElementById('sumDesc');
    var pips = document.getElementById('sumPips');
    if (sum && lab && tt && dd) {
      if (S.mode === 'raid') {
        var pyrSel = S.bossKind === 'pyramid', hmSel = S.bossKind === 'hollowmoon';
        sum.style.setProperty('--accent', hmSel ? '#A5F3FC' : pyrSel ? '#C9B26A' : '#7159A8');
        lab.textContent = 'SELECTED MODE · 4 OF 4';
        tt.innerHTML = 'RAID <em>BOSS</em>';
        dd.textContent = '3 fighters vs ' + (hmSel ? 'HOLLOW MOON' : pyrSel ? 'PYRAMID' : 'SPIDER') +
          ' · HP ' + ((hmSel ? SIMCFG.hollowmoonCfg.hp : pyrSel ? SIMCFG.pyramidCfg.hp : SIMCFG.bossCfg.hp) || 850);
      } else if (S.mode === 'ffa') {
        sum.style.setProperty('--accent', '#b471f5');
        lab.textContent = 'SELECTED MODE · 3 OF 4';
        tt.innerHTML = 'FREE-FOR-ALL';
        dd.textContent = '4 or 6 fighters · HP ' + SIMCFG.ffaHp + ' · last standing';
      } else if (S.mode === '2v2') {
        sum.style.setProperty('--accent', '#D7DEEB');
        lab.textContent = 'SELECTED MODE · 2 OF 4';
        tt.innerHTML = '2v2 <em>TEAM</em>';
        dd.textContent = 'Black vs Silver team battle · team elimination';
      } else {
        sum.style.setProperty('--accent', '#38bdf8');
        lab.textContent = 'SELECTED MODE · 1 OF 4';
        tt.innerHTML = '1v1 <em>DUEL</em>';
        dd.textContent = 'Classic 1 vs 1 arena battle · last ball standing';
      }
    }
    if (pips) {
      var kids = pips.querySelectorAll('i');
      var pipIx = S.mode === '2v2' ? 1 : S.mode === 'ffa' ? 2 : S.mode === 'raid' ? 3 : 0;
      for (var p = 0; p < kids.length; p++) kids[p].className = (pipIx === p) ? 'on' : '';
    }
    var chip = document.getElementById('modeChip');
    if (chip) chip.textContent = S.mode === 'ffa' ? 'FFA' : S.mode === 'raid' ? 'RAID' : S.mode;
  }

  function setSeed(v) {
    var n = parseInt(v, 10);
    if (!isFinite(n)) n = 1;
    n = Math.abs(n) % 100000000;
    S.seed = n;
    document.getElementById('seedIn').value = S.seed;
    storeSet(KEY.seed, String(S.seed));
  }

  // v10 — timers + latch for the back button. The K.O. auto-return itself is
  // loop-driven (update(): S.rec && elOv >= 2.0), so flipping S.rec/S.phase
  // back to idle cancels it on the very next frame; the only pending timers
  // are the two layout() kicks from startBattle and they are cleared here too.
  var layoutT1 = 0, layoutT2 = 0, backLatch = false;

  // v12 — the old top-bar dice moved into the bottom RANDOM SEED button: it
  // keeps the chosen LEFT / RIGHT fighters and only rolls a fresh seed (shown
  // in the SEED field + saved to ab.seed); it never starts a match.
  function rerollSeed() {
    if (S.phase !== 'idle') return;
    var ns = 1 + Math.floor(Math.random() * 99999);
    if (ns === S.seed) ns = 1 + (ns % 99999);   // never the same seed twice in a row
    setSeed(ns);
    paintSelect();
  }

  // START — enter the 9:16 REC battle view with the chosen L / R and seed
  function startBattle() {
    if (S.phase !== 'idle') return;
    backLatch = false;
    var si = document.getElementById('seedIn');
    var cur = parseInt(si.value, 10);
    if (isFinite(cur) && cur !== S.seed) setSeed(cur);
    var res = document.getElementById('result');
    if (res) res.classList.add('hide');
    unlockAudio();                        // stays inside the tap handler (iOS)
    S.rec = true;
    S.hintT = 0;
    document.body.classList.add('rec');
    layout();
    startMatch(S.seed);
    clearTimeout(layoutT1); clearTimeout(layoutT2);
    layoutT1 = setTimeout(layout, 30);
    layoutT2 = setTimeout(layout, 260);
  }

  // close every held/looping clip (bull, saturn hum, vampire charge/jet, rook slam, chronos tick, venom pool)
  // without touching the audio context itself (v5 iOS unlock stays intact)
  function stopHeldSfx(fade) {
    for (var i = 0; i < nSide(); i++) {
      if (S.toroSnd[i]) { sfxStop(S.toroSnd[i], fade); S.toroSnd[i] = null; }
      if (S.rkSlamSnd[i]) { sfxStop(S.rkSlamSnd[i], fade); S.rkSlamSnd[i] = null; }
      if (S.tfTickSnd[i]) { sfxStop(S.tfTickSnd[i], fade); S.tfTickSnd[i] = null; }
      if (S.satRingSnd[i]) { sfxStop(S.satRingSnd[i], fade); S.satRingSnd[i] = null; }
      if (S.satPullSnd[i]) { sfxStop(S.satPullSnd[i], fade); S.satPullSnd[i] = null; }
    }
    vampSndStop(0, fade); vampSndStop(1, fade);
    // 🕷️ v21.1 — the venom pool gurgle bed (S.poolSnds, one handle per `pool`
    // event) fades out on the same clock and the list is emptied
    poolSndsPrune();
    for (var pi = 0; pi < S.poolSnds.length; pi++) sfxStop(S.poolSnds[pi], fade);
    S.poolSnds.length = 0;
  }

  // K.O. + 2 s (or the v10 back button) — back to the select screen
  function returnToSelect() {
    clearTimeout(layoutT1); clearTimeout(layoutT2);   // cancel any pending match timers
    S.rec = false;
    S.phase = 'idle';
    S.hintT = 0;
    stopHeldSfx(0.03);                                // no loop rings on past the match
    document.body.classList.remove('rec');
    paintSelect();
  }

  function setMuted(m) {
    S.muted = m;
    var mbs = [document.getElementById('btnMute'), document.getElementById('btnMuteM')];
    for (var mi = 0; mi < mbs.length; mi++) {
      var mb = mbs[mi];
      if (!mb) continue;
      mb.innerHTML = m ? '<span class="ic">🔇</span>MUTE ON' : '<span class="ic">🔊</span>MUTE OFF';
      mb.className = 'pill' + (m ? ' muted' : '');
      mb.setAttribute('aria-pressed', m ? 'true' : 'false');
    }
    storeSet(KEY.muted, m ? '1' : '0');
    if (m) pauseAllSfx();     // silence right now, not just from the next hit
  }

  var busy = false;
  function rateTen() {
    if (busy) return;
    busy = true;
    var out = document.getElementById('result');
    out.classList.remove('hide');
    out.innerHTML = '<div class="rt">Simulating 10 fights…</div>';
    setTimeout(function () {
      var w = 0, dur = 0, i, r;
      var base = S.seed >>> 0;
      var simOne = function (sd) {
        if (isMulti()) {
          var mc = multiCfg(sd);
          var mr = E.simulateMulti({ fighters: mc.fighters, seed: sd, dmgMul: mc.dmgMul });
          var hpSum = [0, 0];
          mc.fighters.forEach(function (f, fi) { hpSum[f.team === 1 ? 1 : 0] += Math.max(0, mr.hp[fi]); });
          return { winner: mr.winner === 0 ? 0 : 1, t: mr.t, hp: hpSum, over: mr.over };
        }
        return (S.mode === '2v2') ? E.simulate({ mode: '2v2', L: S.team[0], R: S.team[1], seed: sd }) : E.simulate({ L: S.L, R: S.R, seed: sd });
      };
      for (i = 0; i < 10; i++) {
        r = simOne((base + i) >>> 0);
        if (r.winner === 0) w++;
        dur += r.t;
      }
      // hunt for the most photogenic seed around the current one
      var best = null;
      for (i = 0; i < 36; i++) {
        var sd = (base + 101 + i * 37) >>> 0;
        var rr = simOne(sd);
        if (!rr.over || rr.t < 14) continue;
        var gap = Math.abs(rr.hp[0] - rr.hp[1]);
        var sc = gap + Math.abs(rr.t - 24) * 0.5;
        if (!best || sc < best.sc) best = { seed: sd, gap: gap, t: rr.t, sc: sc };
      }
      var nm = S.mode === '2v2' ? 'BLACK' : S.mode === 'ffa' ? 'P1' : charOf(S.L).en,
          nn = S.mode === '2v2' ? 'SILVER' : S.mode === 'ffa' ? 'FIELD' : charOf(S.R).en;
      var line = '<div class="rt"><b>10-WIN · ' + nm + ' vs ' + nn + '</b> — LEFT <b>' + w +
                 '</b> : <b>' + (10 - w) + '</b> RIGHT · avg ' + (dur / 10).toFixed(1) + 's';
      if (best) line += '<br>Suggested seed <b>#' + best.seed + '</b> — ' + best.t.toFixed(1) +
                        's, HP gap ' + best.gap.toFixed(1);
      line += '</div><div class="rbtns">';
      if (best) line += '<button class="mini" id="btnUseSeed">USE SEED</button>';
      line += '<button class="mini" id="btnCloseRes">CLOSE</button></div>';
      out.innerHTML = line;
      var use = document.getElementById('btnUseSeed');
      if (use) use.addEventListener('click', function () {
        setSeed(best.seed);
        out.classList.add('hide');
        paintSelect();
      }, false);
      document.getElementById('btnCloseRes').addEventListener('click', function () {
        out.classList.add('hide');
      }, false);
      busy = false;
    }, 40);
  }

  /* ------------------------------------------------------------------ boot */
  function boot() {
    var l = storeGet(KEY.L), r = storeGet(KEY.R);
    if (l && E.BYID[l]) S.L = l;
    if (r && E.BYID[r]) S.R = r;
    var sd = parseInt(storeGet(KEY.seed), 10);
    if (isFinite(sd)) S.seed = Math.abs(sd) % 100000000;
    S.muted = storeGet(KEY.muted) === '1';
    var sm = storeGet(KEY.mode);
    if (sm === '1v1' || sm === '2v2' || sm === 'ffa' || sm === 'raid') S.mode = sm;
    var bk0 = storeGet(KEY.boss);
    if (bk0 === 'spider' || bk0 === 'pyramid' || bk0 === 'hollowmoon') S.bossKind = bk0;
    try {
      var rd0 = JSON.parse(storeGet(KEY.raid) || 'null');
      if (rd0 && rd0.length === 3 && rd0.every(function (id) { return E.BYID[id]; })) S.raid = rd0;
    } catch (e) {}
    try {
      var tm0 = JSON.parse(storeGet(KEY.team) || 'null');
      if (tm0 && tm0.length === 2 && tm0[0].length === 2 && tm0[1].length === 2 &&
          E.BYID[tm0[0][0]] && E.BYID[tm0[0][1]] && E.BYID[tm0[1][0]] && E.BYID[tm0[1][1]]) S.team = tm0;
    } catch (e) {}
    try {
      var ff0 = JSON.parse(storeGet(KEY.ffa) || 'null');
      if (ff0 && ff0.length === 6 && ff0.every(function (id) { return E.BYID[id]; })) S.fighters = ff0;
    } catch (e) {}
    var fn0 = parseInt(storeGet(KEY.ffaN), 10);
    if (fn0 === 4 || fn0 === 6) S.n = fn0;

    refreshPal();                       // colours before the first floor is drawn
    audioBoot();                        // pick the engine (see THE TWO ENGINES)
    // 2026-12-25 v4 — capture-phase global gesture listener: ANY tap anywhere
    // on the screen (not only the buttons wired below) retries the WebAudio
    // unlock until the context is running and unlocked.
    ['touchstart', 'touchend', 'pointerdown', 'click'].forEach(function (ev) {
      window.addEventListener(ev, function () {
        if (AUD.eng === 'webaudio' && (!AUD.ctx || !AUD._unlocked || AUD.ctx.state !== 'running')) {
          unlockAudio();
        }
      }, { capture: true, passive: true });
    });
    buildSelect();
    document.getElementById('seedIn').value = S.seed;
    setMuted(S.muted);
    S.phase = 'idle';                   // v6 — boot lands on the select screen, not a match
    S.rec = false;
    document.body.classList.remove('rec');

    document.getElementById('btnRate').addEventListener('click', function () {
      unlockAudio(); rateTen();
    }, false);

    document.getElementById('btnMute').addEventListener('click', function () {
      unlockAudio(); setMuted(!S.muted); if (!S.muted) playSfx('tick');
    }, false);

    document.getElementById('seedIn').addEventListener('change', function (e) {
      setSeed(e.target.value);
      paintSelect();
    }, false);

    document.getElementById('btnStart').addEventListener('click', function () {
      startBattle();
    }, false);

    // v10 — back button (only shown by CSS while body.rec): straight back to
    // the select screen; a short latch swallows any double tap / ghost click.
    document.getElementById('btnBack').addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!S.rec || backLatch) return;
      backLatch = true;
      returnToSelect();
      setTimeout(function () { backLatch = false; }, 350);
    }, false);

    // v12 — bottom-left RANDOM SEED: seed only, no match start (START does that)
    document.getElementById('btnRandom').addEventListener('click', function () {
      unlockAudio();
      rerollSeed();
    }, false);

    // LEFT | RIGHT toggle (segment tabs) and the two preview cards set the side
    ['sideL', 'segL'].forEach(function (idEl) {
      document.getElementById(idEl).addEventListener('click', function () {
        SEL.side = 0; paintSelect();
      }, false);
    });
    ['sideR', 'segR'].forEach(function (idEl) {
      document.getElementById(idEl).addEventListener('click', function () {
        SEL.side = 1; paintSelect();
      }, false);
    });

    cv.addEventListener('click', function () {
      unlockAudio();
      if (S.phase === 'over') returnToSelect();   // a tap during the K.O. hold returns early
    }, false);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        audioOn = false;                      // iOS locks the <audio> pool while backgrounded
        pauseAllSfx();                        // and no buffer keeps sounding behind the app
        // 2026-12-25 v5 — do NOT suspend the context: on the iOS PWA it came
        // back mute after a background trip. Mute cleanly through the master gain.
        if (AUD.master) { try { AUD.master.gain.value = 0; } catch (e) {} }
      } else {
        // 2026-12-25 v5 — back from the background: restore the gain, re-declare
        // the playback audio session, resume an interrupted context and force
        // the next gesture to run the full unlock again
        if (AUD.master) { try { AUD.master.gain.value = 1; } catch (e) {} }
        AUD._unlocked = false;
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
        if (AUD.ctx && (AUD.ctx.state === 'suspended' || AUD.ctx.state === 'interrupted')) {
          try { AUD.ctx.resume(); } catch (e) {}
        }
      }
      lastTs = 0;
    }, false);

    window.addEventListener('resize', function () {
      layout();
      if (S.phase === 'idle') paintSelect();   // v6 — re-rasterise the icons at the new DPR
    }, false);
    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { layout(); }).observe(stage); } catch (e) {}
    }
    window.addEventListener('orientationchange', function () {
      setTimeout(layout, 120); setTimeout(layout, 400);
    }, false);

    // Phase 1 — the app lands on the MODE SELECT screen (before fighter select)
    document.getElementById('btnModes').addEventListener('click', function () { showModeScreen(); }, false);
    document.getElementById('btnModeNext').addEventListener('click', function () { unlockAudio(); enterMode(S.mode); }, false);
    document.getElementById('btnMuteM').addEventListener('click', function () { unlockAudio(); setMuted(!S.muted); if (!S.muted) playSfx('tick'); }, false);
    var mcards = document.querySelectorAll('#modeSel .mstile');
    for (var mc = 0; mc < mcards.length; mc++) {
      (function (card) {
        if (card.disabled) return;
        card.addEventListener('click', function () {
          unlockAudio();
          var m = card.getAttribute('data-mode');
          S.mode = m;
          paintModeSel();
          enterMode(m);
        }, false);
      })(mcards[mc]);
    }
    var s2tabs = document.querySelectorAll('#seg2 .segbtn');
    for (var st2 = 0; st2 < s2tabs.length; st2++) {
      (function (tb) {
        tb.addEventListener('click', function () { SEL.slot = parseInt(tb.getAttribute('data-slot'), 10) || 0; paintSelect(); }, false);
      })(s2tabs[st2]);
    }
    for (var sl4 = 0; sl4 < 4; sl4++) {
      (function (ix) {
        var el4 = document.getElementById('slot' + ix);
        if (el4) el4.addEventListener('click', function () { SEL.slot = ix; paintSelect(); }, false);
      })(sl4);
    }

    layout();
    setTimeout(layout, 60);
    document.body.classList.toggle('v2', S.mode === '2v2');
    document.body.classList.toggle('vm', isMulti());
    if (isMulti()) buildMultiSelect();
    document.body.classList.add('mode');
    paintModeSel();
    paintSelect();
    loadSimCfg();
    applyQuery();
    requestAnimationFrame(frame);
  }


  /* ======================================================================
     FREE-FOR-ALL (v18) — the N-fighter mode on the same 1v1 physics.
     Engine: E.createMulti(multiCfg(seed)) / E.step / E.simulateMulti.
     Spec (user decision 2026-12-26): 4 or 6 fighters, HP 150, dmgMul 1.0
     for both counts, clone selectable with no FFA-only compensation, every
     seat its own team (last fighter standing wins).
     Picker: N slots on the match strip + P1..Pn seg tabs + 4P/6P toggle.
     Battle: bottom cards 2x2 (4P) / 3x2 (6P), top HUD in the same columns.
     ====================================================================== */
  var PAGE_MODE = window.PAGE_MODE || 'raid';
  var SIMCFG = {
    ffaHp: 150,
    dmgMul: { 4: 1.0, 6: 1.0 },
    // 🕷️ RAID tuning (sim.json boss.bossCfg; baked fallback, fetched live)
    bossCfg: {"hp": 320, "biteDmg": 6.8, "broodBite": 3.1, "webFirst": 0.8, "webCd": 5.5, "webCd2": 4.5, "webTele": 0.45, "webDur": 1.8, "webVuln": 1.25, "webSpeed": 88, "webProjR": 2.3, "webLife": 1.5, "broodFirst": 2.5, "broodCd": 10.5, "broodCd2": 8.5, "broodN": 3, "broodN2": 4, "broodCap": 6, "broodHp": 25, "broodTele": 0.5, "poolFirst": 4.5, "poolCd": 8.5, "poolCd2": 7, "poolTele": 0.6, "poolR": 21, "poolDur": 5, "poolDps": 4.0, "poolDps2": 5.5, "poolMax": 3, "teleFirst": 6.5, "teleCd": 11.5, "teleCd2": 9, "teleVanish": 0.4, "teleLand": 0.7, "teleR": 13.6, "teleDmg": 12.5, "teleKnock": 120, "teleStun": 0.5, "phaseAt": 0.5, "phaseR": 15.7, "phaseDmg": 12, "phaseKnock": 80, "speed2": 38, "biteMul2": 1.25, "hitCap": 7},
    bossDmgMul: 1.0,
    // 🔺 PYRAMID tuning (sim.json pyramid.pyramidCfg; baked fallback)
    pyramidCfg: {"hp": 520, "hitCap": 6, "webVuln": 1, "eyeY": -6.0, "pupilOff": 1.1, "sweepFirst": 4, "sweepCd": 8, "sweepCd2": 7, "sweepTele": 0.7, "sweepDur": 2.4, "sweepDmg": 4.57, "sweepKnock": 0, "sweepHalfW": 0.75, "sweepTick": 0.07, "gazeFirst": 1.0, "gazeCd": 4.2, "gazeCd2": 3.6, "gazeTele": 0.55, "gazeDur": 0.35, "gazeDmg": 11.04, "gazeKnock": 0, "gazeHalfW": 0.55, "barFirst": 6, "barCd": 7, "barCd2": 6, "barTele": 0.45, "barN": 5, "barN2": 7, "barSpeed": 42, "barR": 1.6, "barLife": 3.5, "barBounce": 2, "barDmg": 7.89, "barKnock": 35, "ringFirst": 3, "ringCd": 8, "ringCd2": 6.5, "ringTele": 0.6, "ringR0": 8, "ringRMax": 48, "ringSpeed": 65, "ringBand": 2.4, "ringDmg": 9.46, "ringKnock": 85, "pillarFirst": 5.5, "pillarCd": 9, "pillarCd2": 7.5, "pillarTele": 0.8, "pillarLock": 0.28, "pillarR": 5.4, "pillarR2": 6.0, "pillarDur": 0.42, "pillarDmg": 12.62, "pillarKnock": 75, "phaseAt": 0.5, "phaseR": 15.7, "phaseDmg": 9.46, "phaseKnock": 85},
    // 🌑 HOLLOW MOON v2 tuning (sim.json hollowmoon.hollowmoonCfg; baked fallback)
    hollowmoonCfg: {"hp": 325, "hitCap": 6, "webVuln": 1, "biteDmg": 3.8, "biteMul2": 1, "homeY": 15.5, "driftAmp": 6.5, "driftSpd": 0.22, "tideFirst": 2.5, "tideCd": 9, "tideTele": 0.7, "tidePull": 1.9, "tideSpd": 105, "tideHold": 6, "tideFling": 170, "tideWallDmg": 6.31, "mortarFirst": 4.5, "mortarCd": 9.5, "mortarTele": 0.85, "mortarLock": 0.28, "mortarR": 6, "mortarDmg": 11.04, "mortarKnock": 70, "rockR": 3, "rockDur": 6, "rockDmg": 4.73, "debrisN": 5, "debrisHp": 16, "debrisRespawn": 4, "debrisBonus": 6, "debrisDmg": 9.46, "debrisKnock": 0, "phaseAt": 0.5, "phaseR": 200, "phaseDmg": 6.31, "phaseKnock": 95, "crackDur": 1.1, "coreR": 8.5, "gearFirst": 3, "gearCd": 7, "gearTeeth": 10, "gearDmg": 5, "gearKnock": 0, "pullFirst": 5, "pullCd": 12, "pullTele": 0.7, "pullDur": 1.6, "pullSpd": 120, "novaDmg": 10, "novaKnock": 215, "novaWallDmg": 6.31, "invAt": 0.2, "invTele": 0.8, "invDur": 2.4, "invWallDmg": 7.89, "droneN": 4, "droneHp": 15, "droneRespawn": 6, "droneCd": 3.2, "droneTele": 0.5, "droneDmg": 5.52, "droneR": 2.4},
    watermark: 'blackpepper'
  };
  function isMulti() { return S.mode === 'ffa' || S.mode === 'raid'; }
  // how many seats the mode fields (RAID: party 3 + boss)
  function multiN() { return S.mode === 'raid' ? 4 : S.n; }
  // the roster the picker edits (RAID appends the boss seat; tapping it
  // switches SPIDER <-> PYRAMID)
  function multiRoster() { return S.mode === 'raid' ? S.raid.concat([S.bossKind]) : S.fighters; }
  function toggleBossKind() {
    S.bossKind = S.bossKind === 'spider' ? 'pyramid' : S.bossKind === 'pyramid' ? 'hollowmoon' : 'spider';
    storeSet(KEY.boss, S.bossKind);
    refreshPal(); paintModeSel(); paintSelect(); unlockAudio();
  }
  // createMulti config for the current selection
  function multiCfg(seed) {
    var i, fs = [];
    if (S.mode === 'raid') {
      for (i = 0; i < 3; i++) fs.push({ id: S.raid[i], team: 0, hp: 100 });
      fs.push({ id: S.bossKind, team: 1, boss: true });
      return { fighters: fs, seed: seed, dmgMul: SIMCFG.bossDmgMul,
               bossCfg: S.bossKind === 'pyramid' ? SIMCFG.pyramidCfg : S.bossKind === 'hollowmoon' ? SIMCFG.hollowmoonCfg : SIMCFG.bossCfg };
    }
    for (i = 0; i < S.n; i++) fs.push({ id: S.fighters[i], team: i, hp: SIMCFG.ffaHp });
    return { fighters: fs, seed: seed, dmgMul: SIMCFG.dmgMul[S.n] || 1 };
  }
  // sim.json carries the shipped tuning; the baked values above are the
  // file:// fallback. Fetched once at boot, before any match can start.
  function loadSimCfg() {
    try {
      fetch('sim.json').then(function (r) { return r.json(); }).then(function (j) {
        if (!j) return;
        if (j.freeForAll && j.freeForAll.hp > 0) SIMCFG.ffaHp = j.freeForAll.hp;
        if (j.boss && j.boss.bossCfg) SIMCFG.bossCfg = j.boss.bossCfg;
        if (j.boss && j.boss.dmgMul > 0) SIMCFG.bossDmgMul = j.boss.dmgMul;
        if (j.pyramid && j.pyramid.pyramidCfg) SIMCFG.pyramidCfg = j.pyramid.pyramidCfg;
        if (j.hollowmoon && j.hollowmoon.hollowmoonCfg) SIMCFG.hollowmoonCfg = j.hollowmoon.hollowmoonCfg;
        paintModeSel(); paintSelect();
      }).catch(function () {});
    } catch (e) {}
  }

  /* ---- multi picker: N slots on the match strip + P1..Pn seg tabs ------- */
  function buildMultiSelect() {
    var wrap = document.getElementById('mslots');
    var seg = document.getElementById('segM');
    if (!wrap || !seg) return;
    wrap.innerHTML = '';
    seg.innerHTML = '';
    var n = multiN(), i;
    for (i = 0; i < n; i++) {
      (function (ix) {
        var b = document.createElement('button');
        b.className = 'slot';
        b.id = 'mslot' + ix;
        b.type = 'button';
        var no = document.createElement('span');
        no.className = 'slotno';
        no.textContent = (S.mode === 'raid' && ix === 3) ? 'BOSS' : ('P' + (ix + 1));
        var ico = document.createElement('span');
        ico.className = 'ico';
        ico.setAttribute('aria-hidden', 'true');
        ico.innerHTML = '<span class="em"></span>';
        var nm = document.createElement('span');
        nm.className = 'cname';
        var bar = document.createElement('i');
        bar.className = 'cbar2';
        b.appendChild(no); b.appendChild(ico); b.appendChild(nm); b.appendChild(bar);
        b.addEventListener('click', function () {
          if (S.mode === 'raid' && ix === 3) { toggleBossKind(); return; }
          SEL.slot = ix; paintSelect();
        }, false);
        wrap.appendChild(b);
        var tb = document.createElement('button');
        tb.className = 'segbtn';
        tb.type = 'button';
        tb.textContent = (S.mode === 'raid' && ix === 3) ? 'BOSS' : ('P' + (ix + 1));
        tb.addEventListener('click', function () {
          if (S.mode === 'raid' && ix === 3) { toggleBossKind(); return; }
          SEL.slot = ix; paintSelect();
        }, false);
        seg.appendChild(tb);
      })(i);
    }
    (S.mode === 'raid' ? [] : [4, 6]).forEach(function (cnt) {
      var tb = document.createElement('button');
      tb.className = 'segbtn' + (S.n === cnt ? ' on' : '');
      tb.type = 'button';
      tb.textContent = cnt + 'P';
      tb.addEventListener('click', function () { setFfaN(cnt); }, false);
      seg.appendChild(tb);
    });
  }
  function setFfaN(cnt) {
    if (cnt !== 4 && cnt !== 6) return;
    S.n = cnt;
    if (SEL.slot >= cnt) SEL.slot = 0;
    storeSet(KEY.ffaN, String(cnt));
    buildMultiSelect();
    refreshPal();
    paintSelect();
  }
  function paintSelectM() {
    var roster = multiRoster(), n = multiN(), i;
    for (i = 0; i < n; i++) {
      var id = roster[i], ch = charOf(id);
      var el = document.getElementById('mslot' + i);
      if (!el) continue;
      el.querySelector('.em').textContent = ch.icon;
      var nmEl = el.querySelector('.cname');
      nmEl.textContent = ch.en;
      // 6P slots are narrow: measure the natural (un-capped) width and shrink
      // the font until the whole name sits inside the slot — no clipped/ellipsised names
      nmEl.style.fontSize = '';
      nmEl.style.maxWidth = 'none';
      var limitW = el.clientWidth - 4;            // .slot side padding 2 + 2
      var nfs = 10;
      while (nfs > 7 && nmEl.getBoundingClientRect().width > limitW) {
        nfs -= 0.5; nmEl.style.fontSize = nfs.toFixed(1) + 'px';
      }
      nmEl.style.maxWidth = '';
      el.className = 'slot' + (id === 'spider' ? ' boss'
        : id === 'pyramid' ? ' boss pyr'
        : id === 'hollowmoon' ? ' boss' : (SEL.slot === i ? ' on' : ''));
      el.style.setProperty('--main', palOf(id).main);
      el.style.setProperty('--txt', uiPalOf(id).bright);
    }
    var tabs = document.querySelectorAll('#segM .segbtn');
    for (var t = 0; t < tabs.length; t++) {
      var isCount = t >= S.n;
      tabs[t].className = 'segbtn' + (isCount
        ? ((t - S.n === 0 ? 4 : 6) === S.n ? ' on' : '')
        : (SEL.slot === t ? ' on' : ''));
    }
    var mm = document.getElementById('micro');
    if (mm) mm.innerHTML = S.mode === 'raid'
      ? '<b>TAP</b> P' + (SEL.slot + 1) + ' · PARTY HP 100 · ' +
        (S.bossKind === 'hollowmoon'
          ? 'HOLLOW MOON HP ' + (SIMCFG.hollowmoonCfg.hp || 370)
          : S.bossKind === 'pyramid'
          ? 'PYRAMID HP ' + (SIMCFG.pyramidCfg.hp || 520)
          : 'SPIDER HP ' + (SIMCFG.bossCfg.hp || 850)) +
        ' · <b>TAP BOSS</b> TO SWITCH'
      : '<b>TAP</b> P' + (SEL.slot + 1) + ' · HP ' + SIMCFG.ffaHp;
    for (var k = 0; k < CHARS.length; k++) {
      var c2 = CHARS[k], cell = SEL.cells[c2.id];
      if (!cell) continue;
      var badges = '', on = false;
      for (var q = 0; q < roster.length && q < n; q++) {
        if (roster[q] === c2.id) {
          on = true;
          badges += '<span class="badge wide m">P' + (q + 1) + '</span>';
        }
      }
      cell.el.className = 'cell' + (on ? ' onM' : '');
      cell.bd.innerHTML = badges;
    }
    var si = document.getElementById('seedIn');
    if (si && document.activeElement !== si) si.value = S.seed;
  }

  /* ---- multi bottom cards: the 2v2 slab grammar, two rows ----------------
     4 fighters: 298x68 slabs, 2x2 — the 2v2 metrics (rows at CARD.y+22 /
     +94, columns x=50 / 372, 24px gutter).
     6 fighters: 3x2, ONLY the width shrinks ((620-2*12)/3 = 198.67); the
     68px height, every font size and the 5px ULT gauge stay 2v2's.
     Colour is the fighter's own palette (no team solids), everything is
     left-aligned, and a rule line that would overflow its slab is shrunk
     by measure only as a last resort. */
  /* ---- v23.0.0 (A안) — multi bottom cards: slim slabs, two rows ----------
     4 fighters: 298 wide, 2 columns x 2 rows (CARD.y / CARD.y + CARD_ROW).
     6 fighters: 3 columns, width only shrinks ((620 - 2*12) / 3 = 198.67).
     Each slab: ONE representative stat + ULT name/% + gauge — no rule lines.
     Colour is the fighter's own palette (1px border + 3px side rail), all
     left-aligned, fonts shrink by measure only when a narrow slab needs it. */
  function drawCardsM() {
    if (!S.st) return;
    var n = S.st.b.length;
    var cols = n <= 4 ? 2 : 3;
    var gap = cols === 2 ? 24 : 12;
    var w = (AR.s - gap * (cols - 1)) / cols;      // 298 (4P) / 198.67 (6P)
    for (var i = 0; i < n; i++) {
      var ch = S.st.b[i].ch;
      if (ch.id === 'spider' || ch.id === 'pyramid' || ch.id === 'hollowmoon') continue;   // no bottom boss card
      var col = i % cols, row = Math.floor(i / cols);
      var x = AR.x + col * (w + gap);
      if (S.st.boss && i === 2) x = AR.x + (AR.s - w) / 2;   // centre 3rd party card
      var ry = CARD.y + row * CARD_ROW;
      drawSlimCard(i, x, ry, w, CARD_H2, 'char');
    }
  }

  /* ---- multi top HUD: drawHud2's grammar, 2 rows -------------------------
     4P: 2 columns of 250px bars. 6P: 3 columns, bar width only shrinks.
     HP ratio is against each fighter's own max (FFA 150). */
  function hpBarM(i, x, y, w, h, hp, maxHp) {
    var pal = U[i];
    var ghost = Math.max(0, S.hpGhost[i] === undefined ? maxHp : S.hpGhost[i]);
    var v = Math.max(0, Math.min(1, hp / maxHp));
    var gv = Math.max(0, Math.min(1, ghost / maxHp));
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.26)';
    ctx.fillRect(x, y, w * gv, h);
    ctx.fillStyle = pal.main;
    ctx.fillRect(x, y, w * v, h);
    ctx.strokeStyle = 'rgba(7,11,20,.92)'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    ctx.font = '800 12px "Barlow Condensed","Pretendard",sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';               // hpBar2's left-team number spot
    ctx.fillText(String(Math.max(0, Math.ceil(hp))), x - 4, y + h - 1);
  }

  /* ---- 🕷️ RAID (SPIDER BOSS) drawing — same matte/ink grammar -------------
     Legs are decoration (hitbox = body circle): 4 pairs of two-segment
     ink-pen strokes fanning to ~1.86r, gait phase from S.now and speed,
     faster in phase 2. Telegraphs reuse the dashed-line grammar; the
     venom pool is a flat acid-green disc with bubbles, no glow. */
  function spiderLegs(x, y, r, pal, phase, spd) {
    var gait = S.now * (phase >= 2 ? 13 : 8.5) * Math.min(1.4, 0.35 + spd / 42);
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      for (var i = 0; i < 4; i++) {
        var spread = -0.98 + i * 0.65;               // fan, front pair first
        var step = Math.sin(gait + i * 1.7 + (sgn > 0 ? Math.PI : 0)) * 0.10;
        var a0 = (sgn > 0 ? 0 : Math.PI) + spread * sgn + step;
        var hipX = x + Math.cos(a0) * r * 0.72, hipY = y + Math.sin(a0) * r * 0.72;
        var kneeA = a0 + sgn * 0.42;
        var kneeX = x + Math.cos(kneeA) * r * 1.42, kneeY = y + Math.sin(kneeA) * r * 1.42 - r * 0.16;
        var footA = a0 + sgn * 0.18 + step * 1.6;
        var footX = x + Math.cos(footA) * r * 1.86, footY = y + Math.sin(footA) * r * 1.86;
        var passes = [['#0a0c10', 0.30], [pal.main, 0.20], [pal.bright, 0.075]];
        for (var p = 0; p < 3; p++) {
          ctx.beginPath();
          ctx.moveTo(hipX, hipY);
          ctx.lineTo(kneeX, kneeY - (p === 2 ? r * 0.05 : 0));
          ctx.lineTo(footX, footY);
          ctx.strokeStyle = passes[p][0];
          ctx.lineWidth = Math.max(1.6, r * passes[p][1]);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  /* 🕷️ VENOM FANGS on the face (2026-12-27, user: 「거미 얼굴에 독니 추가.
     심플하게」) — the face itself stays the shared simple one (two chill
     eyes + `-` mouth); only two small white fangs hang under the mouth,
     same ink pen as every face (white fill, black outline, no glow).
     Drawn for the boss body and its brood alike, scaled by face radius. */
  function spiderFangs(x, y, R) {
    ctx.save();
    ctx.lineJoin = 'round';
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      var fx = x + sgn * 0.17 * R, fy = y + 0.30 * R;
      ctx.beginPath();
      ctx.moveTo(fx - 0.075 * R, fy);
      ctx.quadraticCurveTo(fx - 0.055 * R, fy + 0.20 * R, fx + sgn * 0.02 * R, fy + 0.30 * R);
      ctx.quadraticCurveTo(fx + 0.065 * R, fy + 0.18 * R, fx + 0.075 * R, fy);
      ctx.closePath();
      ctx.fillStyle = '#F4F6FF'; ctx.fill();
      ctx.strokeStyle = '#0a0c10'; ctx.lineWidth = Math.max(1.4, 0.035 * R); ctx.stroke();
    }
    ctx.restore();
  }
  /* 🕷️ BITE FX (2026-12-27, user: 「물리는 애한테 이빨에 물리는 이펙트」,
     v11: 「이빨이 위아래로 상대를 무는 모션」, v12: 「이빨이 위아래에서
     닫혀야지 앙 무는 모션」) — v11 closed in 0.1 s from just outside
     the body, so the open jaw never registered. Now the jaws start
     WIDE open (tips ~2.4 body-radii above/below the victim), open a
     touch wider in anticipation, then the upper teeth travel DOWN and
     the lower teeth travel UP over ~0.16 s and interlock past the
     centre — a clear 앙 chomp — hold shut, then fade by 0.75 s.
     Screen-vertical regardless of where the boss is. The mark rides
     the victim's live position, so the shove carries it.
     Page-side only: reads the event, touches no engine value. */
  var bossBites = [];
  function bossBiteFx(e) {
    var st = S.st;
    if (!st || !st.boss) return;
    bossBites.push({ v: e.v, x: e.x, y: e.y, t0: S.now,
                     cell: e.k === 'chip' });
    if (bossBites.length > 12) bossBites.shift();
  }
  function drawBossBites() {
    var st = S.st;
    for (var i = bossBites.length - 1; i >= 0; i--) {
      var bt = bossBites[i], age = S.now - bt.t0;
      if (age > 0.75) { bossBites.splice(i, 1); continue; }
      var vic = (!bt.cell && st) ? st.b[bt.v] : null;
      var cx = vic ? wx(vic.x) : wx(bt.x), cy = vic ? wy(vic.y) : wy(bt.y);
      var vr = (vic ? vic.r : 4.6) * unitPx;
      /* 앙 timeline — gap = tip-line distance from the victim centre:
         0.00–0.07  jaws wide open, opening a touch wider (anticipation)
         0.07–0.23  upper teeth dive DOWN, lower teeth rise UP, ease-in
                    so the snap accelerates into the chomp
         0.23–0.32  shut past centre (tips interlock), tiny settle back
         0.32–0.55  hold shut on the victim
         0.55–0.75  fade out, jaws easing back open a little          */
      var gap, close = 0;
      if (age < 0.07) {
        gap = vr * (2.35 + 0.25 * (age / 0.07));
      } else if (age < 0.23) {
        var p = (age - 0.07) / 0.16;
        close = p * p;                                // ease-in chomp
        gap = vr * (2.60 - 2.52 * close);             // 2.60 → 0.08 vr
      } else if (age < 0.32) {
        close = 1;
        gap = vr * (0.08 + 0.14 * ((age - 0.23) / 0.09));
      } else if (age < 0.55) {
        close = 1; gap = vr * 0.22;
      } else {
        close = 1;
        gap = vr * (0.22 + 0.55 * ((age - 0.55) / 0.20));
      }
      var alpha = age < 0.55 ? 1 : 1 - (age - 0.55) / 0.20;
      ctx.save();
      ctx.globalAlpha *= Math.max(0, alpha);
      ctx.translate(cx, cy);
      ctx.lineJoin = 'round';
      for (var sgn = -1; sgn <= 1; sgn += 2) {        // -1 upper, +1 lower
        var tipY = sgn * gap;
        var baseY = sgn * (gap + vr * 1.18);
        // solid gum band behind the teeth, so each side reads as a jaw
        ctx.beginPath();
        ctx.moveTo(-vr * 1.28, baseY + sgn * vr * 0.42);
        ctx.quadraticCurveTo(0, baseY + sgn * vr * 0.78, vr * 1.28, baseY + sgn * vr * 0.42);
        ctx.quadraticCurveTo(0, baseY - sgn * vr * 0.30, -vr * 1.28, baseY + sgn * vr * 0.42);
        ctx.closePath();
        ctx.fillStyle = '#241B33'; ctx.fill();
        ctx.strokeStyle = '#0a0c10'; ctx.lineWidth = Math.max(2.6, vr * 0.07); ctx.stroke();
        for (var ti = -1; ti <= 1; ti++) {
          // upper/lower teeth share the same x positions (centres aligned,
          // user 2026-12-27: 「이빨이 위아래 중앙이 안맞아」)
          var tx = ti * vr * 0.62;
          var len = vr * (ti === 0 ? 1.18 : 0.98);    // centre fang longest
          var ty = tipY + sgn * (vr * 1.18 - len);    // side tips sit higher
          var hw = vr * 0.27;                          // fang half-width
          ctx.beginPath();
          ctx.moveTo(tx - hw, baseY + sgn * vr * 0.18);
          ctx.quadraticCurveTo(tx - hw * 0.70, ty + sgn * len * 0.40,
                               tx - ti * vr * 0.04, ty);
          ctx.quadraticCurveTo(tx + hw * 0.70, ty + sgn * len * 0.40,
                               tx + hw, baseY + sgn * vr * 0.18);
          ctx.closePath();
          ctx.fillStyle = '#F4F6FF'; ctx.fill();
          ctx.strokeStyle = '#0a0c10'; ctx.lineWidth = Math.max(2.6, vr * 0.065); ctx.stroke();
          // puncture dot where the tip lands, once the jaw has shut
          if (close > 0.9) {
            ctx.beginPath();
            ctx.arc(tx - ti * vr * 0.04, ty, vr * 0.11, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(225,29,72,.9)'; ctx.fill();
          }
        }
      }
      // impact ticks either side at the moment the jaws slam shut
      if (age >= 0.23 && age < 0.40) {
        var ip = 1 - (age - 0.23) / 0.17;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * ip).toFixed(3) + ')';
        ctx.lineWidth = Math.max(2.6, vr * 0.08); ctx.lineCap = 'round';
        for (var sd = -1; sd <= 1; sd += 2) {
          for (var li = -1; li <= 1; li++) {
            var ly = li * vr * 0.55;
            ctx.beginPath();
            ctx.moveTo(sd * vr * 1.45, ly);
            ctx.lineTo(sd * vr * (1.45 + 0.45 * ip), ly + li * vr * 0.22);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }
  /* ---- 🔺 RAID (PYRAMID BOSS) drawing — same matte/ink grammar ----------
     The $1-bill layout (셋톡 #85), v3 proportions (user 2026-12-27):
     the WHOLE silhouette is an EQUILATERAL triangle — base 2.20r,
     height 2.20r * sqrt(3)/2 = 1.905r, so all three sides are equal.
     The capstone head sits ATTACHED on the body and the side edges run
     in a single straight line from apex to base corners; the eye is
     smaller and fully inside the capstone border. The
     eye is the face — its pupil tracks the cast target / sweep angle /
     nearest party member, and every laser leaves from the PUPIL (engine
     pyrPupil, same offset). Phase 2: red pupil, cracks split the body. */
  var PYR_GOLD = '#FACC15', PYR_EYE = '#F5F0DC', PYR_INK = '#0a0c10';
  function pyrEyeAim(st, B, boss) {
    var cast = B.cast;
    if (cast && cast.kind === 'gaze')
      return Math.atan2(cast.y - (boss.y + B.cfg.eyeY), cast.x - boss.x);
    if (cast && cast.kind === 'sweep') return cast.ang;
    var best = null, bd = 1e18, i;
    for (i = 0; i < st.b.length; i++) {
      var f = st.b[i];
      if (f.team === B.team || !(f.hp > 0)) continue;
      var d = (f.x - boss.x) * (f.x - boss.x) + (f.y - boss.y) * (f.y - boss.y);
      if (d < bd) { bd = d; best = f; }
    }
    if (best) return Math.atan2(best.y - (boss.y + B.cfg.eyeY), best.x - boss.x);
    return Math.PI / 2;
  }
  // pupil position in design px for a beam along ang (engine pyrPupil:
  // pupilOff 1.1u = 0.10 * boss.r, y squashed 0.72 — keep in sync)
  function pyrPupilPx(B, boss, ang) {
    var off = boss.r * unitPx * 0.10;
    return [wx(boss.x) + Math.cos(ang) * off,
            wy(boss.y + B.cfg.eyeY) + Math.sin(ang) * off * 0.72];
  }
  function pyrAlmond(cx, cy, w, h) {
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy);
    ctx.quadraticCurveTo(cx, cy - h, cx + w / 2, cy);
    ctx.quadraticCurveTo(cx, cy + h, cx - w / 2, cy);
    ctx.closePath();
  }
  function drawPyramidBody(x, y, r, b, side, pal) {
    var st = S.st, B = st.boss, phase2 = B && B.phase >= 2;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    ctx.lineJoin = 'round';
    // floor shadow
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.94, r * 1.12, r * 0.20, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(4,7,14,.5)'; ctx.fill();
    // v3 EQUILATERAL silhouette: base half-width 1.10r, total height
    // 2 * 1.10r * sqrt(3)/2; seam (cap base) at y-0.27r, its half-width
    // follows the same straight side edge (dx/dy = 1/sqrt(3)).
    var triHW = r * 1.10, triH = triHW * Math.sqrt(3);
    var bBaseY = y + r * 0.92, capApexY = bBaseY - triH;
    var bTopY = y - r * 0.27;
    var bBaseHW = triHW, bTopHW = (bTopY - capApexY) / Math.sqrt(3);
    // body: truncated pyramid, left face bright / right face main
    ctx.beginPath();
    ctx.moveTo(x - bTopHW, bTopY); ctx.lineTo(x, bTopY);
    ctx.lineTo(x, bBaseY); ctx.lineTo(x - bBaseHW, bBaseY);
    ctx.closePath();
    ctx.fillStyle = pal.bright; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, bTopY); ctx.lineTo(x + bTopHW, bTopY);
    ctx.lineTo(x + bBaseHW, bBaseY); ctx.lineTo(x, bBaseY);
    ctx.closePath();
    ctx.fillStyle = pal.main; ctx.fill();
    // bottom shade band
    ctx.beginPath();
    ctx.moveTo(x - bBaseHW, bBaseY);
    ctx.lineTo(x - bBaseHW + (bBaseHW - bTopHW) * 0.22, bBaseY - (bBaseY - bTopY) * 0.22);
    ctx.lineTo(x + bBaseHW - (bBaseHW - bTopHW) * 0.22, bBaseY - (bBaseY - bTopY) * 0.22);
    ctx.lineTo(x + bBaseHW, bBaseY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(61,51,25,.38)'; ctx.fill();
    // brick courses (3) + centre seam
    ctx.strokeStyle = 'rgba(61,51,25,.55)';
    ctx.lineWidth = 2;
    for (var ci = 1; ci <= 3; ci++) {
      var t = ci / 4, cy = bTopY + (bBaseY - bTopY) * t;
      var hw = bTopHW + (bBaseHW - bTopHW) * t;
      ctx.beginPath(); ctx.moveTo(x - hw, cy); ctx.lineTo(x + hw, cy); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(x, bTopY); ctx.lineTo(x, bBaseY); ctx.stroke();
    // phase-2 cracks
    if (phase2) {
      ctx.strokeStyle = 'rgba(10,12,16,.75)';
      ctx.lineWidth = 2.4;
      var cracks = [[-0.30, -0.10, -0.18, 0.22, -0.34, 0.52],
                    [0.26, -0.12, 0.38, 0.18, 0.24, 0.48],
                    [0.05, 0.30, -0.06, 0.55, 0.10, 0.78]];
      for (var ki = 0; ki < cracks.length; ki++) {
        var ck = cracks[ki];
        ctx.beginPath();
        ctx.moveTo(x + ck[0] * r, y + ck[1] * r);
        ctx.lineTo(x + ck[2] * r, y + ck[3] * r);
        ctx.lineTo(x + ck[4] * r, y + ck[5] * r);
        ctx.stroke();
      }
    }
    // body ink rim (white keyline + ink, the blackRim grammar on a polygon)
    ctx.beginPath();
    ctx.moveTo(x - bTopHW, bTopY); ctx.lineTo(x + bTopHW, bTopY);
    ctx.lineTo(x + bBaseHW, bBaseY); ctx.lineTo(x - bBaseHW, bBaseY);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = PYR_INK; ctx.lineWidth = 4.6; ctx.stroke();
    // golden rays around the capstone (the bill's light rays, matte)
    var capBaseY = bTopY, capHW = bTopHW;   // head attached, one equilateral silhouette
    var eyeX = x, eyeY = y + (B ? B.cfg.eyeY : -6) * unitPx;
    ctx.strokeStyle = PYR_GOLD;
    ctx.lineCap = 'round';
    for (var ri = 0; ri < 9; ri++) {
      var ra = Math.PI + (ri / 8) * Math.PI;      // upper fan, -180..0 deg
      var rIn = r * 0.42, rOut = r * (0.58 + 0.05 * Math.sin(S.now * 3 + ri));
      ctx.globalAlpha = 0.55 + 0.30 * Math.sin(S.now * 3 + ri * 1.3);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(eyeX + Math.cos(ra) * rIn, eyeY + Math.sin(ra) * rIn * 0.92);
      ctx.lineTo(eyeX + Math.cos(ra) * rOut, eyeY + Math.sin(ra) * rOut * 0.92);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // capstone head: attached triangle, two tones like the body
    ctx.beginPath();
    ctx.moveTo(x, capApexY); ctx.lineTo(x, capBaseY); ctx.lineTo(x - capHW, capBaseY);
    ctx.closePath();
    ctx.fillStyle = pal.bright; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, capApexY); ctx.lineTo(x + capHW, capBaseY); ctx.lineTo(x, capBaseY);
    ctx.closePath();
    ctx.fillStyle = pal.main; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, capApexY); ctx.lineTo(x + capHW, capBaseY); ctx.lineTo(x - capHW, capBaseY);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = PYR_INK; ctx.lineWidth = 4.6; ctx.stroke();
    // seam where head meets body (the bill's capstone line, now attached)
    ctx.beginPath(); ctx.moveTo(x - capHW, capBaseY); ctx.lineTo(x + capHW, capBaseY);
    ctx.strokeStyle = 'rgba(61,51,25,.65)'; ctx.lineWidth = 2.6; ctx.stroke();
    // the all-seeing eye inside the capstone — v3 smaller for the
    // equilateral cap, fully inside the border (cap half-width at eye
    // height ~0.254r; eye half 0.23r, phase-2 0.244r)
    var eyeW = r * 0.46 * (phase2 ? 1.06 : 1), eyeH = r * 0.24 * (phase2 ? 1.10 : 1);
    pyrAlmond(eyeX, eyeY, eyeW, eyeH);
    ctx.fillStyle = PYR_EYE; ctx.fill();
    ctx.strokeStyle = PYR_INK; ctx.lineWidth = 3.2; ctx.stroke();
    var aim = B ? pyrEyeAim(st, B, b) : Math.PI / 2;
    var pupR = r * 0.075, pupOff = r * 0.10;   // = engine pupilOff, lasers start here
    var pupX = eyeX + Math.cos(aim) * pupOff, pupY = eyeY + Math.sin(aim) * pupOff * 0.72;
    ctx.beginPath(); ctx.arc(pupX, pupY, pupR, 0, Math.PI * 2);
    ctx.fillStyle = phase2 ? '#E11D48' : PYR_INK; ctx.fill();
    ctx.beginPath();
    ctx.arc(pupX - pupR * 0.34, pupY - pupR * 0.36, pupR * 0.30, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    // hit flash over the whole silhouette
    if (b.flash > 0.02) {
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.26, b.flash * 0.40) + ')';
      ctx.beginPath();
      ctx.moveTo(x - bTopHW, bTopY); ctx.lineTo(x + bTopHW, bTopY);
      ctx.lineTo(x + bBaseHW, bBaseY); ctx.lineTo(x - bBaseHW, bBaseY);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, capApexY); ctx.lineTo(x + capHW, capBaseY); ctx.lineTo(x - capHW, capBaseY);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function pyrTriPath(cx, cy, sideU, ang) {
    var R = sideU / Math.sqrt(3) * unitPx, i;
    ctx.beginPath();
    for (i = 0; i < 3; i++) {
      var a = ang + i * Math.PI * 2 / 3;
      var px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function drawPyrFloor(st, B) {        // solar rings + telegraphs, under bodies
    var boss = st.b[B.side], i;
    var ex = wx(boss.x), ey = wy(boss.y + B.cfg.eyeY);
    for (i = 0; i < (B.rings || []).length; i++) {
      var ring = B.rings[i];
      var rr = ring.r * unitPx, band = B.cfg.ringBand * unitPx;
      var fade = Math.max(0, Math.min(1, (B.cfg.ringRMax - ring.r) / 10));
      // v5 flash afterimage: the 2.5x ring leaves bright ghost rings
      // trailing behind it, plus a white flash as it bursts out
      var flash = Math.max(0, 1 - (ring.r - B.cfg.ringR0) / 7);
      if (flash > 0) {
        ctx.beginPath(); ctx.arc(wx(boss.x), wy(boss.y), rr, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,251,235,' + (0.85 * flash).toFixed(3) + ')';
        ctx.lineWidth = band * (1.4 + 2.2 * flash); ctx.stroke();
        ctx.beginPath(); ctx.arc(wx(boss.x), wy(boss.y), Math.max(2, rr * 0.55), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,251,235,' + (0.20 * flash).toFixed(3) + ')'; ctx.fill();
      }
      for (var gi = 1; gi <= 4; gi++) {
        var gr = (ring.r - gi * 2.3) * unitPx;
        if (gr <= 2) continue;
        ctx.beginPath(); ctx.arc(wx(boss.x), wy(boss.y), gr, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(250,204,21,' + ((0.30 - gi * 0.06) * fade).toFixed(3) + ')';
        ctx.lineWidth = Math.max(2, band * (0.55 - gi * 0.09)); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(wx(boss.x), wy(boss.y), rr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250,204,21,' + (0.30 * fade).toFixed(3) + ')';
      ctx.lineWidth = band * 2.1; ctx.stroke();
      ctx.beginPath(); ctx.arc(wx(boss.x), wy(boss.y), rr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250,204,21,' + (0.95 * fade).toFixed(3) + ')';
      ctx.lineWidth = Math.max(3, band * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.arc(wx(boss.x), wy(boss.y), rr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,251,235,' + (0.9 * fade).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.6, band * 0.20); ctx.stroke();
      // sun ticks riding the ring
      ctx.strokeStyle = 'rgba(250,204,21,' + (0.8 * fade).toFixed(3) + ')';
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var ti = 0; ti < 12; ti++) {
        var ta = ti * Math.PI / 6 + S.now * 2.2;
        ctx.beginPath();
        ctx.moveTo(wx(boss.x) + Math.cos(ta) * (rr - band * 0.8),
                   wy(boss.y) + Math.sin(ta) * (rr - band * 0.8));
        ctx.lineTo(wx(boss.x) + Math.cos(ta) * (rr + band * 0.8),
                   wy(boss.y) + Math.sin(ta) * (rr + band * 0.8));
        ctx.stroke();
      }
    }
    var cast = B.cast;
    if (!cast) return;
    var prog = 1 - Math.max(0, cast.t) / (cast.dur || 1);
    if (cast.kind === 'gaze' && cast.stage === 0) {
      var tx = wx(cast.x), ty = wy(cast.y);
      var gp = pyrPupilPx(B, boss, Math.atan2(cast.y - (boss.y + B.cfg.eyeY), cast.x - boss.x));
      ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(gp[0], gp[1]); ctx.lineTo(tx, ty);
      ctx.strokeStyle = 'rgba(250,204,21,.75)'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.beginPath();
      ctx.arc(tx, ty, (st.b[cast.side] ? st.b[cast.side].r : 4.6) * unitPx + 9,
              0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250,204,21,' + (0.5 + 0.4 * Math.sin(S.now * 22)).toFixed(3) + ')';
      ctx.stroke(); ctx.setLineDash([]);
    } else if (cast.kind === 'sweep' && cast.stage === 0) {
      var beams = [cast.ang];   // one beam in both phases (호두 #94)
      for (i = 0; i < beams.length; i++) {
        var spp = pyrPupilPx(B, boss, beams[i]);
        ctx.setLineDash([10, 9]);
        ctx.beginPath(); ctx.moveTo(spp[0], spp[1]);
        ctx.lineTo(spp[0] + Math.cos(beams[i]) * 900, spp[1] + Math.sin(beams[i]) * 900);
        ctx.strokeStyle = 'rgba(250,204,21,.8)'; ctx.lineWidth = 2.6; ctx.stroke();
        ctx.setLineDash([]);
        // (v9, user 2026-12-27: no rotation-direction arrow before the
        // 360 sweep — the dashed start line alone is the telegraph)
      }
    } else if (cast.kind === 'barrage') {
      // prism charge: converging rings + spinning shards around the eye
      for (var cri = 0; cri < 3; cri++) {
        ctx.beginPath();
        ctx.arc(ex, ey, Math.max(3, 14 + 44 * prog - cri * 12), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(250,204,21,' + (0.95 - 0.28 * cri - 0.3 * prog).toFixed(3) + ')';
        ctx.lineWidth = 3.4 - cri * 0.7; ctx.stroke();
      }
      for (var shi = 0; shi < 8; shi++) {
        var sha = shi * Math.PI / 4 + S.now * 7;
        var shr = 58 - 34 * prog;
        var shx = ex + Math.cos(sha) * shr, shy = ey + Math.sin(sha) * shr;
        ctx.beginPath();
        ctx.moveTo(shx + Math.cos(sha) * 9, shy + Math.sin(sha) * 9);
        ctx.lineTo(shx - Math.sin(sha) * 4.5, shy + Math.cos(sha) * 4.5);
        ctx.lineTo(shx - Math.cos(sha) * 9, shy - Math.sin(sha) * 9);
        ctx.lineTo(shx + Math.sin(sha) * 4.5, shy - Math.cos(sha) * 4.5);
        ctx.closePath();
        ctx.fillStyle = 'rgba(250,204,21,.9)'; ctx.fill();
      }
    } else if (cast.kind === 'ring') {
      // v5 charge condensation: light rings and radial shards stream
      // inward and compress around the pyramid, core whitening as the
      // telegraph completes — then the ring bursts out at 2.5x speed
      var cr = (B.cfg.ringR0 * (0.55 + 0.45 * prog)) * unitPx;
      for (var ci = 0; ci < 4; ci++) {
        var cprog = (prog + ci * 0.25) % 1;
        var crr = (43 - 32 * cprog) * unitPx * 0.42;
        ctx.beginPath(); ctx.arc(wx(boss.x), wy(boss.y), crr, 0, Math.PI * 2);
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = 'rgba(250,204,21,' + (0.25 + 0.70 * cprog).toFixed(3) + ')';
        ctx.lineWidth = 2 + 2.4 * cprog; ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.lineCap = 'round';
      for (var si = 0; si < 16; si++) {
        var sa = si * Math.PI / 8 + S.now * 3.2;
        var sOut = (25 - 11 * prog) * unitPx * 0.42;
        var sIn = sOut - (10 + 22 * prog);
        ctx.beginPath();
        ctx.moveTo(wx(boss.x) + Math.cos(sa) * sOut, wy(boss.y) + Math.sin(sa) * sOut);
        ctx.lineTo(wx(boss.x) + Math.cos(sa) * Math.max(cr * 0.72, sIn),
                   wy(boss.y) + Math.sin(sa) * Math.max(cr * 0.72, sIn));
        ctx.strokeStyle = 'rgba(255,251,235,' + (0.35 + 0.60 * prog).toFixed(3) + ')';
        ctx.lineWidth = 2 + 2 * prog; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(wx(boss.x), wy(boss.y), cr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250,204,21,.95)'; ctx.lineWidth = 3.2 + 2.4 * prog; ctx.stroke();
      ctx.beginPath(); ctx.arc(wx(boss.x), wy(boss.y), cr * (0.35 + 0.45 * prog), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,251,235,' + (0.10 + 0.30 * prog).toFixed(3) + ')'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,251,235,.9)'; ctx.lineWidth = 2.2; ctx.stroke();
    } else if (cast.kind === 'pillar') {
      // judgment marks: tracking gold, locked red — the lock is the dodge cue
      var locked = cast.t <= B.cfg.pillarLock;
      var prPx = (B.phase >= 2 ? B.cfg.pillarR2 : B.cfg.pillarR) * unitPx;
      for (i = 0; i < cast.marks.length; i++) {
        var mkx = wx(cast.marks[i].x), mky = wy(cast.marks[i].y);
        ctx.beginPath(); ctx.arc(mkx, mky, prPx, 0, Math.PI * 2);
        ctx.fillStyle = locked ? 'rgba(225,29,72,.20)' : 'rgba(250,204,21,.13)';
        ctx.fill();
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = locked ? 'rgba(225,29,72,.95)' : 'rgba(250,204,21,.9)';
        ctx.lineWidth = locked ? 3.2 : 2.4; ctx.stroke(); ctx.setLineDash([]);
        // shrinking inner ring = time to impact
        ctx.beginPath(); ctx.arc(mkx, mky, prPx * Math.max(0, cast.t) / (cast.dur || 1), 0, Math.PI * 2);
        ctx.strokeStyle = locked ? 'rgba(225,29,72,.8)' : 'rgba(255,251,235,.75)';
        ctx.lineWidth = 2; ctx.stroke();
        // thin preview column from the arena top
        ctx.beginPath(); ctx.moveTo(mkx, AR.y); ctx.lineTo(mkx, mky);
        ctx.strokeStyle = locked ? 'rgba(225,29,72,.45)' : 'rgba(250,204,21,.30)';
        ctx.lineWidth = locked ? 3 : 2; ctx.stroke();
        pyrAlmond(mkx, mky, 30, 16);
        ctx.strokeStyle = locked ? 'rgba(225,29,72,.85)' : 'rgba(250,204,21,.8)';
        ctx.lineWidth = 2; ctx.stroke();
      }
    }
  }
  function pyrBeam(ex, ey, ang, width) {
    var x2 = ex + Math.cos(ang) * 950, y2 = ey + Math.sin(ang) * 950;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(x2, y2);
    ctx.strokeStyle = 'rgba(250,204,21,.28)'; ctx.lineWidth = width * 2.1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(x2, y2);
    ctx.strokeStyle = PYR_GOLD; ctx.lineWidth = width; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(x2, y2);
    ctx.strokeStyle = '#FFFBEB'; ctx.lineWidth = width * 0.36; ctx.stroke();
    ctx.beginPath(); ctx.arc(ex, ey, width * 0.95, 0, Math.PI * 2);
    ctx.fillStyle = PYR_GOLD; ctx.fill();
    ctx.beginPath(); ctx.arc(ex, ey, width * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFBEB'; ctx.fill();
  }
  function drawPyrFx(st, B) {           // beams (from the pupil) + prism orbs + pillars
    var boss = st.b[B.side], i;
    var ex = wx(boss.x), ey = wy(boss.y + B.cfg.eyeY);
    var cast = B.cast;
    if (cast && cast.kind === 'sweep' && cast.stage === 1) {
      var beams = [cast.ang];   // one beam in both phases (호두 #94)
      for (i = 0; i < beams.length; i++) {
        var bp = pyrPupilPx(B, boss, beams[i]);
        // golden afterglow wedge behind the beam
        for (var wi = 1; wi <= 3; wi++) {
          ctx.beginPath();
          ctx.moveTo(bp[0], bp[1]);
          ctx.arc(bp[0], bp[1], 900, beams[i] - cast.dir * 0.16 * wi,
                  beams[i] - cast.dir * 0.16 * (wi - 1), cast.dir < 0);
          ctx.closePath();
          ctx.fillStyle = 'rgba(250,204,21,' + (0.10 / wi).toFixed(3) + ')';
          ctx.fill();
        }
        pyrBeam(bp[0], bp[1], beams[i], 13);
      }
    }
    if (cast && cast.kind === 'gaze' && cast.stage === 1) {
      var gp3 = pyrPupilPx(B, boss, cast.ang);
      pyrBeam(gp3[0], gp3[1], cast.ang, 10);
    }
    for (i = 0; i < B.orbs.length; i++) {
      // v2 prism orb (user: 탄막이 너무 약해보여): halo + long streak trail
      // + spinning diamond prism + white-hot core + sparkle cross. Visual
      // only — engine orb radius/hit is unchanged.
      var orb = B.orbs[i], ox = wx(orb.x), oy = wy(orb.y), orr = orb.r * unitPx;
      var osp = Math.sqrt(orb.vx * orb.vx + orb.vy * orb.vy) || 1;
      var oux = orb.vx / osp, ouy = orb.vy / osp;
      ctx.lineCap = 'round';
      for (var tri = 3; tri >= 1; tri--) {
        ctx.beginPath();
        ctx.moveTo(ox - oux * orr * (1.2 + tri * 1.5), oy - ouy * orr * (1.2 + tri * 1.5));
        ctx.lineTo(ox, oy);
        ctx.strokeStyle = 'rgba(250,204,21,' + (0.16 + 0.13 * (3 - tri)).toFixed(2) + ')';
        ctx.lineWidth = orr * (0.55 + tri * 0.42); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(ox, oy, orr * 1.85, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250,204,21,.20)'; ctx.fill();
      ctx.beginPath(); ctx.arc(ox, oy, orr * 1.35, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250,204,21,.30)'; ctx.fill();
      var spin = S.now * 11 + i * 1.7;
      ctx.beginPath();
      for (var di = 0; di < 4; di++) {
        var da = spin + di * Math.PI / 2;
        var dr = di % 2 ? orr * 0.72 : orr * 1.42;
        var dxp = ox + Math.cos(da) * dr, dyp = oy + Math.sin(da) * dr;
        if (di === 0) ctx.moveTo(dxp, dyp); else ctx.lineTo(dxp, dyp);
      }
      ctx.closePath();
      ctx.fillStyle = PYR_GOLD; ctx.fill();
      ctx.strokeStyle = PYR_INK; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(ox, oy, orr * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFBEB'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,251,235,.9)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ox - orr * 1.9, oy); ctx.lineTo(ox + orr * 1.9, oy);
      ctx.moveTo(ox, oy - orr * 1.9); ctx.lineTo(ox, oy + orr * 1.9);
      ctx.stroke();
    }
    // judgment pillars in flight: solid light columns + impact ring
    for (i = 0; i < (B.pillars || []).length; i++) {
      var pil = B.pillars[i];
      var px2 = wx(pil.x), py2 = wy(pil.y), pr2 = pil.r * unitPx;
      var pfrac = Math.max(0, pil.t) / (pil.dur || 1);
      var pw2 = pr2 * (0.55 + 0.45 * pfrac);
      var grad = ctx.createLinearGradient(0, AR.y, 0, py2);
      grad.addColorStop(0, 'rgba(250,204,21,0)');
      grad.addColorStop(0.55, 'rgba(250,204,21,' + (0.30 * pfrac).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(255,251,235,' + (0.75 * pfrac).toFixed(3) + ')');
      ctx.fillStyle = grad;
      ctx.fillRect(px2 - pw2, AR.y, pw2 * 2, py2 - AR.y);
      ctx.fillStyle = 'rgba(255,251,235,' + (0.55 * pfrac).toFixed(3) + ')';
      ctx.fillRect(px2 - pw2 * 0.38, AR.y, pw2 * 0.76, py2 - AR.y);
      ctx.beginPath();
      ctx.ellipse(px2, py2, pr2 * (1.15 - 0.35 * pfrac), pr2 * 0.36 * (1.15 - 0.35 * pfrac), 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250,204,21,' + (0.9 * pfrac).toFixed(3) + ')';
      ctx.lineWidth = 3.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(px2, py2, pr2 * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,251,235,' + (0.65 * pfrac).toFixed(3) + ')'; ctx.fill();
    }
  }
  /* ---- 🌑 RAID (HOLLOW MOON BOSS) drawing — same matte/ink grammar -------
     Phase 1: cratered grey sphere (matte body + crater discs + ink rim).
     Transition: glowing cracks split the shell open (no fragments left
     behind, settok #136). Phase 2: titanium armor disc + machine core (concentric
     rings, spokes, pulsing cyan heart) inside a rotating gear-tooth ring
     whose gaps are the only full-damage angles (engine approximation). */
  function hmCrater(x, y, r) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(43,48,60,.55)'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.15, Math.PI * 1.05);
    ctx.strokeStyle = 'rgba(232,238,248,.75)'; ctx.lineWidth = Math.max(1.6, r * 0.16); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(43,48,60,.35)'; ctx.fill();
  }
  function hmCracks(x, y, r, glow) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var i = 0; i < 7; i++) {
      var a = i * Math.PI * 2 / 7 + 0.4;
      var px = x, py = y;
      ctx.beginPath(); ctx.moveTo(px, py);
      for (var seg = 1; seg <= 4; seg++) {
        var rr = r * seg / 4;
        var aa = a + (awHash(i * 13 + seg * 7) - 0.5) * 0.55;
        px = x + Math.cos(aa) * rr; py = y + Math.sin(aa) * rr;
        ctx.lineTo(px, py);
      }
      ctx.strokeStyle = glow ? 'rgba(34,211,238,.95)' : 'rgba(20,24,34,.8)';
      ctx.lineWidth = glow ? 3.2 : 2.2; ctx.stroke();
      if (glow) {
        ctx.strokeStyle = 'rgba(236,254,255,.85)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawHollowMoonBody(x, y, r, b, side, pal) {
    var st = S.st, B = st.boss;
    var phase2 = B && B.phase >= 2;
    var cracking = B && B.crackT > 0;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    ctx.lineJoin = 'round';
    // floor shadow (it floats: soft ellipse under the sphere)
    ctx.beginPath();
    ctx.ellipse(x, y + r * 1.12, r * 0.82, r * 0.20, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(4,7,14,.42)'; ctx.fill();
    if (!phase2 || cracking) {
      var mr = cracking ? r * 1.32 : r;   // shell still moon-sized while splitting
      matteBody(x, y, mr, pal);
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, mr, 0, Math.PI * 2); ctx.clip();
      var craters = [[-0.42,-0.30,0.20],[0.30,-0.48,0.15],[0.52,0.18,0.24],
                     [-0.18,0.42,0.17],[0.08,0.05,0.11],[-0.62,0.28,0.12],[0.62,-0.22,0.10]];
      for (var i = 0; i < craters.length; i++)
        hmCrater(x + craters[i][0] * mr, y + craters[i][1] * mr, craters[i][2] * mr);
      ctx.restore();
      blackRim(x, y, mr);
      var hpFrac = b.hp / (b.maxHp || 1);
      if (cracking || hpFrac < 0.68) hmCracks(x, y, mr * 0.96, cracking);
      if (cracking) {
        // the core heart already burning through the split
        var pulse = 0.30 + 0.08 * Math.sin(S.now * 14);
        ctx.beginPath(); ctx.arc(x, y, mr * pulse, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(34,211,238,.9)'; ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, mr * pulse * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = '#ECFEFF'; ctx.fill();
      }
    }
    if (phase2 && !cracking) {
      // gear-tooth ring (teeth = shield, gaps = full damage)
      var gearR = r + 2.6 * unitPx;
      var teeth = B.cfg.gearTeeth || 10, pitch = Math.PI * 2 / teeth;
      for (var ti = 0; ti < teeth; ti++) {
        var a0 = B.gearAng + ti * pitch, a1 = a0 + pitch * 0.55;
        var rIn = gearR - 1.5 * unitPx, rOut = gearR + 1.7 * unitPx;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a0) * rIn, y + Math.sin(a0) * rIn);
        ctx.lineTo(x + Math.cos(a0 + pitch * 0.08) * rOut, y + Math.sin(a0 + pitch * 0.08) * rOut);
        ctx.lineTo(x + Math.cos(a1 - pitch * 0.08) * rOut, y + Math.sin(a1 - pitch * 0.08) * rOut);
        ctx.lineTo(x + Math.cos(a1) * rIn, y + Math.sin(a1) * rIn);
        ctx.closePath();
        ctx.fillStyle = '#4B5568'; ctx.fill();
        ctx.strokeStyle = '#0a0c10'; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a0 + pitch * 0.10) * (rOut - 3), y + Math.sin(a0 + pitch * 0.10) * (rOut - 3));
        ctx.lineTo(x + Math.cos(a1 - pitch * 0.10) * (rOut - 3), y + Math.sin(a1 - pitch * 0.10) * (rOut - 3));
        ctx.strokeStyle = 'rgba(215,222,235,.65)'; ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(x, y, gearR - 1.5 * unitPx, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(75,85,104,.9)'; ctx.lineWidth = 3; ctx.stroke();
      // titanium armor disc
      matteBody(x, y, r, { main: '#5B6577', bright: '#9AA7BC', dark: '#232833', rgb: '91,101,119' });
      // armor plate seams
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
      for (var pi = 0; pi < 6; pi++) {
        var pa = pi * Math.PI / 3 + 0.35;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(pa) * r * 0.45, y + Math.sin(pa) * r * 0.45);
        ctx.lineTo(x + Math.cos(pa) * r, y + Math.sin(pa) * r);
        ctx.strokeStyle = 'rgba(16,20,28,.65)'; ctx.lineWidth = 2.4; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(16,20,28,.55)'; ctx.lineWidth = 2.4; ctx.stroke();
      // rivets
      for (var ri = 0; ri < 12; ri++) {
        var ra = ri * Math.PI / 6;
        ctx.beginPath();
        ctx.arc(x + Math.cos(ra) * r * 0.88, y + Math.sin(ra) * r * 0.88, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = '#C8D2E2'; ctx.fill();
      }
      ctx.restore();
      blackRim(x, y, r);
      // machine core: rings + spokes + pulsing heart (red in inversion)
      var inv = B.invT > 0 || (B.cast && B.cast.kind === 'inversion');
      var heart = inv ? '#E11D48' : '#22D3EE';
      ctx.beginPath(); ctx.arc(x, y, r * 0.52, 0, Math.PI * 2);
      ctx.fillStyle = '#141A24'; ctx.fill();
      ctx.strokeStyle = heart; ctx.lineWidth = 3; ctx.stroke();
      for (var si2 = 0; si2 < 6; si2++) {
        var sa2 = si2 * Math.PI / 3 + S.now * (inv ? -1.6 : 0.7);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(sa2) * r * 0.20, y + Math.sin(sa2) * r * 0.20);
        ctx.lineTo(x + Math.cos(sa2) * r * 0.50, y + Math.sin(sa2) * r * 0.50);
        ctx.strokeStyle = 'rgba(165,243,252,.8)'; ctx.lineWidth = 3; ctx.stroke();
      }
      var hp2 = r * (0.30 + 0.035 * Math.sin(S.now * 6));
      ctx.beginPath(); ctx.arc(x, y, hp2, 0, Math.PI * 2);
      ctx.fillStyle = heart; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, hp2 * 0.52, 0, Math.PI * 2);
      ctx.fillStyle = '#ECFEFF'; ctx.fill();
    }
    ctx.restore();
  }
  function hmRockDraw(x, y, r, seed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (var i = 0; i < 7; i++) {
      var a = i * Math.PI * 2 / 7 + seed;
      var rr = r * (0.78 + awHash(seed * 10 + i) * 0.34);
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = '#7C8698'; ctx.fill();
    ctx.strokeStyle = '#0a0c10'; ctx.lineWidth = 2.2; ctx.stroke();
    hmCrater(-r * 0.2, -r * 0.15, r * 0.34);
    ctx.restore();
  }
  // 🌑 CRATER MORTAR landing dust (settok #136): tan/grey puffs billow
  // outward and settle, leaving a fading crater stain. Page-side only.
  function hmDustBurst(x, y) {
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * Math.PI * 2;
      var v = 2.2 + Math.random() * 6.5;
      S.hmDust.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.62 - 1.6,
                      t0: S.now, life: 0.65 + Math.random() * 0.55,
                      r: 1.1 + Math.random() * 1.9,
                      col: i % 3 ? '196,178,150' : '150,158,172' });
    }
    S.hmDust.push({ x: x, y: y, vx: 0, vy: 0, t0: S.now, life: 2.6, r: 5.6,
                    col: '90,84,74', stain: 1 });
    if (S.hmDust.length > 220) S.hmDust.splice(0, S.hmDust.length - 220);
  }
  function drawHmDust() {
    for (var i = S.hmDust.length - 1; i >= 0; i--) {
      var d = S.hmDust[i], age = S.now - d.t0;
      if (age >= d.life) { S.hmDust.splice(i, 1); continue; }
      var p = age / d.life;
      if (d.stain) {
        ctx.beginPath();
        ctx.ellipse(wx(d.x), wy(d.y), d.r * unitPx, d.r * unitPx * 0.42, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + d.col + ',' + (0.34 * (1 - p)).toFixed(3) + ')';
        ctx.fill();
        continue;
      }
      var drag = 1 - Math.exp(-age * 3.2);
      var px = d.x + d.vx * drag / 3.2, py = d.y + d.vy * drag / 3.2 + age * age * 2.4;
      var rr = d.r * (0.55 + p * 1.5) * unitPx;
      ctx.beginPath(); ctx.arc(wx(px), wy(py), rr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + d.col + ',' + (0.42 * (1 - p) * Math.min(1, age * 9)).toFixed(3) + ')';
      ctx.fill();
    }
  }
  // 🌑 tide/nova burst: twin expanding shock rings + radial streaks
  function drawHmBursts() {
    for (var i = S.hmBursts.length - 1; i >= 0; i--) {
      var b = S.hmBursts[i], age = S.now - b.t0, life = b.big === 2 ? 1.15 : b.big ? 0.72 : 0.58;
      if (age >= life) { S.hmBursts.splice(i, 1); continue; }
      var p = age / life, ease = 1 - Math.pow(1 - p, 3);
      var cx = wx(b.x), cy = wy(b.y), R = (b.big === 2 ? 110 : b.big ? 46 : 34) * unitPx;
      for (var k = 0; k < 2; k++) {
        var rp = Math.max(0, Math.min(1, ease - k * 0.16));
        if (rp <= 0) continue;
        ctx.beginPath(); ctx.arc(cx, cy, R * rp, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(' + b.col + ',' + ((1 - p) * (k ? 0.45 : 0.9)).toFixed(3) + ')';
        ctx.lineWidth = (k ? 3 : 6) * (1 - p) + 1; ctx.stroke();
      }
      ctx.lineCap = 'round';
      for (var j = 0; j < 18; j++) {
        var a = j * Math.PI / 9 + (b.big ? 0.17 : 0);
        var r0 = R * ease * 0.82, r1 = R * ease;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.strokeStyle = 'rgba(236,254,255,' + ((1 - p) * 0.85).toFixed(3) + ')';
        ctx.lineWidth = 3.2 * (1 - p) + 0.8; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.30 * (1 - p), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(236,254,255,' + ((1 - p) * 0.8).toFixed(3) + ')'; ctx.fill();
    }
  }
  function drawHmFloor(st, B) {
    var boss = st.b[B.side], i;
    var cast = B.cast;
    drawHmDust();
    // rolling / arcing mortar rocks: shadow + body on the floor layer
    for (i = 0; i < B.rocks.length; i++) {
      var rk = B.rocks[i];
      if (rk.mode === 'arc') {
        var tx = wx(rk.tx), ty = wy(rk.ty);
        ctx.beginPath(); ctx.ellipse(tx, ty, rk.r * unitPx * 0.9, rk.r * unitPx * 0.36, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4,7,14,.5)'; ctx.fill();
      } else {
        var rx = wx(rk.x), ry = wy(rk.y), rr = rk.r * unitPx;
        ctx.beginPath(); ctx.ellipse(rx, ry + rr * 0.72, rr * 0.9, rr * 0.3, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4,7,14,.45)'; ctx.fill();
        hmRockDraw(rx, ry, rr, i * 1.7 + 0.6);
      }
    }
    if (B.invT > 0) {
      ctx.fillStyle = 'rgba(34,211,238,.07)';
      ctx.fillRect(AR.x, AR.y, AR.s, AR.s);
      ctx.strokeStyle = 'rgba(165,243,252,.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (i = 0; i < 7; i++) {
        var cx = AR.x + AR.s * (0.12 + i * 0.127);
        var cy = AR.y + AR.s - ((S.now * 260 + i * 97) % AR.s);
        ctx.beginPath();
        ctx.moveTo(cx - 13, cy + 10); ctx.lineTo(cx, cy - 8); ctx.lineTo(cx + 13, cy + 10);
        ctx.stroke();
      }
    }
    if (!cast) return;
    var prog = 1 - Math.max(0, cast.t) / (cast.dur || 1);
    var bx = wx(boss.x), by = wy(boss.y);
    if (cast.kind === 'mortar') {
      var locked = cast.t <= B.cfg.mortarLock;
      for (i = 0; i < cast.marks.length; i++) {
        var mkx = wx(cast.marks[i].x), mky = wy(cast.marks[i].y);
        var mr = B.cfg.mortarR * unitPx;
        ctx.beginPath(); ctx.arc(mkx, mky, mr, 0, Math.PI * 2);
        ctx.fillStyle = locked ? 'rgba(225,29,72,.20)' : 'rgba(165,243,252,.13)'; ctx.fill();
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = locked ? 'rgba(225,29,72,.95)' : 'rgba(165,243,252,.9)';
        ctx.lineWidth = locked ? 3.2 : 2.4; ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(mkx, mky, mr * Math.max(0, cast.t) / (cast.dur || 1), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.stroke();
      }
    } else if (cast.kind === 'tide' || cast.kind === 'pull') {
      var active = cast.stage === 1;
      var holdR = (boss.r + (cast.kind === 'pull' ? 5.5 : 11)) * unitPx;
      // SATURN SINGULARITY-grade vortex: converging rings + inward
      // streaks spiralling into the moon while the drag is active
      if (active) {
        for (var vr = 0; vr < 3; vr++) {
          var vp = ((S.now * 0.85 + vr / 3) % 1);
          var vrad = holdR + (1 - vp) * 30 * unitPx;
          ctx.beginPath(); ctx.arc(bx, by, vrad, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(165,243,252,' + (0.12 + vp * 0.55).toFixed(3) + ')';
          ctx.lineWidth = 2 + vp * 3.4; ctx.stroke();
        }
        ctx.lineCap = 'round';
        for (var vs = 0; vs < 36; vs++) {
          var sp = ((S.now * 1.15 + awHash(vs * 7 + 3)) % 1);
          var sr2 = holdR + (1 - sp) * 34 * unitPx;
          var sa3 = awHash(vs * 13 + 5) * Math.PI * 2 + S.now * 2.6 + sp * 1.9;
          var sx2 = bx + Math.cos(sa3) * sr2, sy2 = by + Math.sin(sa3) * sr2;
          var tx3 = -Math.sin(sa3) * 0.55 - Math.cos(sa3);
          var ty3 = Math.cos(sa3) * 0.55 - Math.sin(sa3);
          var sl = (10 + sp * 26);
          ctx.beginPath(); ctx.moveTo(sx2, sy2);
          ctx.lineTo(sx2 + tx3 * sl, sy2 + ty3 * sl);
          ctx.strokeStyle = 'rgba(207,250,254,' + (0.18 + sp * 0.62).toFixed(3) + ')';
          ctx.lineWidth = 1.6 + sp * 2.2; ctx.stroke();
        }
        // accretion glow tightening on the moon as the burst nears
        var glowR = boss.r * unitPx * (1.55 - prog * 0.45);
        var grad2 = ctx.createRadialGradient(bx, by, boss.r * unitPx * 0.4, bx, by, glowR);
        grad2.addColorStop(0, 'rgba(165,243,252,' + (0.20 + prog * 0.30).toFixed(3) + ')');
        grad2.addColorStop(1, 'rgba(165,243,252,0)');
        ctx.beginPath(); ctx.arc(bx, by, glowR, 0, Math.PI * 2);
        ctx.fillStyle = grad2; ctx.fill();
      }
      ctx.setLineDash(active ? [] : [12, 9]);
      ctx.beginPath(); ctx.arc(bx, by, holdR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(165,243,252,' + (active ? 0.9 : 0.45 + 0.35 * Math.sin(S.now * 18)).toFixed(3) + ')';
      ctx.lineWidth = active ? 3.6 : 2.6; ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(165,243,252,.9)'; ctx.fillStyle = 'rgba(165,243,252,.9)';
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (i = 0; i < 8; i++) {
        var aa = i * Math.PI / 4 + (active ? S.now * 3.2 : 0);
        var ax = bx + Math.cos(aa) * holdR * 1.22, ay = by + Math.sin(aa) * holdR * 1.22;
        var dirA = aa + Math.PI;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + Math.cos(dirA) * 22, ay + Math.sin(dirA) * 22);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ax + Math.cos(dirA) * 25, ay + Math.sin(dirA) * 25, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (cast.kind === 'inversion') {
      ctx.strokeStyle = 'rgba(225,29,72,' + (0.5 + 0.4 * Math.sin(S.now * 20)).toFixed(3) + ')';
      ctx.lineWidth = 4; ctx.setLineDash([16, 10]);
      ctx.strokeRect(AR.x + 6, AR.y + 6, AR.s - 12, AR.s - 12);
      ctx.setLineDash([]);
    }
  }
  function drawHmFx(st, B) {
    var boss = st.b[B.side], i;
    // debris orbit rocks (orbit only; respawn pops back in)
    for (i = 0; i < B.debris.length; i++) {
      var db = B.debris[i];
      if (db.state === 'gone') continue;
      var pop = db.spawnT > 0 ? 1 - db.spawnT / 0.45 : 1;
      if (pop < 1) {
        ctx.beginPath(); ctx.arc(wx(db.x), wy(db.y), db.r * unitPx * (1.7 - pop * 0.7), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(165,243,252,' + (0.75 * (1 - pop)).toFixed(3) + ')';
        ctx.lineWidth = 2.4; ctx.stroke();
      }
      hmRockDraw(wx(db.x), wy(db.y), db.r * unitPx * (0.35 + 0.65 * pop), i * 2.3 + 1.1);
    }
    // 🌑 v7 cursor drones: v1 ARMOR SHARDS boomerang silhouette +
    // machine eye; aim line telegraph, then the laser beam
    if (B.drones) for (i = 0; i < B.drones.length; i++) {
      var dr = B.drones[i];
      if (dr.state === 'gone') continue;
      var dx2 = wx(dr.x), dy2 = wy(dr.y), dr2 = dr.r * unitPx;
      var aiming = dr.aimT > 0;
      if (aiming || dr.laserT > 0) {
        ctx.beginPath(); ctx.moveTo(dx2, dy2);
        ctx.lineTo(wx(dr.lx), wy(dr.ly));
        if (dr.laserT > 0) {
          ctx.strokeStyle = 'rgba(34,211,238,.95)'; ctx.lineWidth = 5; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(dx2, dy2); ctx.lineTo(wx(dr.lx), wy(dr.ly));
          ctx.strokeStyle = 'rgba(236,254,255,.95)'; ctx.lineWidth = 2; ctx.stroke();
          ctx.beginPath(); ctx.arc(wx(dr.lx), wy(dr.ly), 10, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(165,243,252,.8)'; ctx.fill();
        } else {
          ctx.setLineDash([7, 7]);
          ctx.strokeStyle = 'rgba(225,29,72,' + (0.55 + 0.4 * Math.sin(S.now * 24)).toFixed(3) + ')';
          ctx.lineWidth = 2.2; ctx.stroke(); ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(wx(dr.lx), wy(dr.ly), 12, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(225,29,72,.9)'; ctx.lineWidth = 2.4; ctx.stroke();
        }
      }
      var dpop = dr.spawnT > 0 ? Math.max(0.2, 1 - dr.spawnT / 1.1) : 1;
      var da = aiming || dr.laserT > 0
        ? Math.atan2(wy(dr.ly) - dy2, wx(dr.lx) - dx2)
        : dr.ang + Math.PI / 2;
      ctx.save(); ctx.translate(dx2, dy2); ctx.rotate(da); ctx.scale(dpop, dpop);
      ctx.beginPath();
      ctx.moveTo(dr2 * 1.45, 0); ctx.lineTo(-dr2 * 0.8, dr2 * 0.95);
      ctx.lineTo(-dr2 * 0.4, 0); ctx.lineTo(-dr2 * 0.8, -dr2 * 0.95);
      ctx.closePath();
      ctx.fillStyle = '#9AA7BC'; ctx.fill();
      ctx.strokeStyle = '#0a0c10'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(dr2 * 1.15, 0); ctx.lineTo(-dr2 * 0.45, 0);
      ctx.strokeStyle = 'rgba(34,211,238,.9)'; ctx.lineWidth = 2.6; ctx.stroke();
      // machine eye
      ctx.beginPath(); ctx.arc(dr2 * 0.25, 0, dr2 * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#141A24'; ctx.fill();
      ctx.strokeStyle = aiming ? '#E11D48' : '#22D3EE'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(dr2 * 0.25, 0, dr2 * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = aiming ? '#E11D48' : '#22D3EE'; ctx.fill();
      ctx.restore();
      // drone HP pips
      if (dr.hp < (B.cfg.droneHp || 15)) {
        ctx.fillStyle = 'rgba(10,12,16,.65)';
        ctx.fillRect(dx2 - 16, dy2 - dr2 - 12, 32, 5);
        ctx.fillStyle = '#22D3EE';
        ctx.fillRect(dx2 - 16, dy2 - dr2 - 12, 32 * Math.max(0, dr.hp) / (B.cfg.droneHp || 15), 5);
      }
    }
    drawHmBursts();
    // arcing mortar rocks (lifted by z, with a short trail)
    for (i = 0; i < B.rocks.length; i++) {
      var rk = B.rocks[i];
      if (rk.mode !== 'arc' || rk.at < 0) continue;
      hmRockDraw(wx(rk.x), wy(rk.y) - (rk.z || 0) * unitPx, rk.r * unitPx * 1.05, i * 1.3 + 2.2);
    }
  }
  function drawBossFloor() {           // pools + telegraphs, under the bodies
    var st = S.st;
    if (!st || !st.boss) return;
    var B = st.boss, i;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    if (B.kind === 'pyramid') { drawPyrFloor(st, B); ctx.restore(); return; }
    if (B.kind === 'hollowmoon') { drawHmFloor(st, B); ctx.restore(); return; }
    for (i = 0; i < B.pools.length; i++) {
      var pool = B.pools[i], px = wx(pool.x), py = wy(pool.y), pr = pool.r * unitPx;
      var fade = Math.min(1, pool.t / 1.2);
      ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(163,230,53,' + (0.20 * fade).toFixed(3) + ')'; ctx.fill();
      ctx.setLineDash([9, 9]);
      ctx.strokeStyle = 'rgba(163,230,53,' + (0.75 * fade).toFixed(3) + ')';
      ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
      for (var bI = 0; bI < 9; bI++) {
        var ba = awHash(i * 31 + bI * 7) * Math.PI * 2;
        var bd = Math.sqrt(awHash(i * 17 + bI * 13)) * pr * 0.8;
        var br = 3 + awHash(bI * 3 + i) * 7 + Math.sin(S.now * 5 + bI * 2.1) * 1.6;
        ctx.beginPath();
        ctx.arc(px + Math.cos(ba) * bd, py + Math.sin(ba) * bd, Math.max(1.5, br), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(217,249,157,' + (0.35 * fade).toFixed(3) + ')'; ctx.fill();
      }
    }
    var cast = B.cast;
    if (cast) {
      var prog = 1 - Math.max(0, cast.t) / (cast.dur || 1);
      if (cast.kind === 'web') {
        var tx = wx(cast.x), ty = wy(cast.y);
        var tgt = st.b[cast.side];
        ctx.setLineDash([7, 7]);
        ctx.beginPath(); ctx.arc(tx, ty, (tgt ? tgt.r : 4.6) * unitPx + 10, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 + 0.45 * Math.sin(S.now * 22)).toFixed(3) + ')';
        ctx.lineWidth = 2.2; ctx.stroke();
        var boss = st.b[B.side];
        ctx.beginPath(); ctx.moveTo(wx(boss.x), wy(boss.y)); ctx.lineTo(tx, ty);
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.setLineDash([]);
      } else if (cast.kind === 'pool') {
        var qx = wx(cast.x), qy = wy(cast.y), qr = B.cfg.poolR * unitPx;
        ctx.beginPath(); ctx.arc(qx, qy, qr * prog, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(163,230,53,.22)'; ctx.fill();
        ctx.setLineDash([9, 9]);
        ctx.beginPath(); ctx.arc(qx, qy, qr, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(163,230,53,.85)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.setLineDash([]);
      } else if (cast.kind === 'tele' && cast.stage === 1) {
        var lx = wx(cast.x), ly = wy(cast.y), lr = B.cfg.teleR * unitPx;
        ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(225,29,72,.16)'; ctx.fill();
        ctx.setLineDash([14, 10]);
        ctx.strokeStyle = 'rgba(225,29,72,.9)'; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(lx, ly, lr * prog, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(225,29,72,.55)'; ctx.lineWidth = 3; ctx.stroke();
        // the thread it drops on + its shadow
        ctx.beginPath(); ctx.moveTo(lx, AR.y); ctx.lineTo(lx, ly);
        ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(lx, ly, st.b[B.side].r * unitPx * (0.4 + 0.6 * prog),
                    st.b[B.side].r * unitPx * 0.34 * (0.4 + 0.6 * prog), 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4,7,14,.5)'; ctx.fill();
      } else if (cast.kind === 'brood') {
        var ex = wx(cast.x), ey = wy(cast.y);
        var er = st.b[B.side].r * unitPx * (0.35 + 0.3 * prog);
        ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(241,245,255,.9)'; ctx.fill();
        ctx.strokeStyle = '#0a0c10'; ctx.lineWidth = 2.4; ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawBossFx() {              // web balls in flight + traps, over bodies
    var st = S.st;
    if (!st || !st.boss) return;
    var B = st.boss, boss = st.b[B.side], i;
    ctx.save();
    ctx.beginPath(); ctx.rect(AR.x, AR.y, AR.s, AR.s); ctx.clip();
    if (B.kind === 'pyramid') { drawPyrFx(st, B); ctx.restore(); return; }
    if (B.kind === 'hollowmoon') { drawHmFx(st, B); ctx.restore(); return; }
    if (B.hidden && B.cast && B.cast.kind === 'tele' && B.cast.stage === 0) {
      ctx.beginPath(); ctx.moveTo(wx(boss.x), AR.y); ctx.lineTo(wx(boss.x), wy(boss.y));
      ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    // fired web balls: a white silk ball with a short fading trail — it
    // flies on its own, nothing connects it back to the spider
    for (i = 0; i < (B.webs || []).length; i++) {
      var wb = B.webs[i], bx2 = wx(wb.x), by2 = wy(wb.y), br2 = wb.r * unitPx;
      var bsp = Math.sqrt(wb.vx * wb.vx + wb.vy * wb.vy) || 1;
      ctx.beginPath();
      ctx.moveTo(bx2 - wb.vx / bsp * br2 * 2.6, by2 - wb.vy / bsp * br2 * 2.6);
      ctx.lineTo(bx2, by2);
      ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = br2 * 0.9;
      ctx.lineCap = 'round'; ctx.stroke();
      ctx.beginPath(); ctx.arc(bx2, by2, br2, 0, Math.PI * 2);
      ctx.fillStyle = '#F4F6FF'; ctx.fill();
      ctx.strokeStyle = '#0a0c10'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx2, by2, br2 * 0.55, 0.4, Math.PI * 1.5);
      ctx.strokeStyle = 'rgba(113,89,168,.8)'; ctx.lineWidth = 1.8; ctx.stroke();
    }
    for (i = 0; i < st.b.length; i++) {
      var v = st.b[i];
      if (!(v.webT > 0) || !(v.hp > 0)) continue;
      var vx = wx(v.x), vy = wy(v.y), vr = v.r * unitPx;
      // trap cocoon only — the spider does NOT hold a thread to the victim
      for (var ringI = 0; ringI < 3; ringI++) {
        ctx.beginPath();
        ctx.ellipse(vx, vy + (ringI - 1) * vr * 0.42, vr * 1.04, vr * 0.4, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,.92)';
        ctx.lineWidth = 3.2; ctx.stroke();
      }
      for (var spoke = 0; spoke < 6; spoke++) {
        var sa = spoke * Math.PI / 3 + 0.4;
        ctx.beginPath();
        ctx.moveTo(vx + Math.cos(sa) * vr * 0.3, vy + Math.sin(sa) * vr * 0.3);
        ctx.lineTo(vx + Math.cos(sa) * vr * 1.25, vy + Math.sin(sa) * vr * 1.25);
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    drawBossBites();   // 🕷️ fangs snapping shut on the bitten victim
    ctx.restore();
  }
  /* ---- v23.1.0 — 🕷️ RAID top HUD (09:28 확정 스펙): party names are a
     VERTICAL three-row stack on the LEFT (CLONE / BERSERKER / DAGGERS) in the
     original 20px party font, the boss name a single roomy right-aligned line
     (HOLLOW MOON / SPIDER / PYRAMID) in the original 34.67px boss font — NO
     font auto-shrink and no gap squeezing. Every row sits in the band above
     the arena top (AR.y = 98 design → 424 px @1080) and below design y 0
     (screen 277 px), clear of the top hook pill (screen 104..178) and of the
     arena frame. S._hudRaid holds this frame's measured geometry. ---------- */
  function drawHudRaid() {
    var st = S.st, B = st.boss, boss = st.b[B.side];
    var FONT = '"Barlow Condensed","Pretendard",sans-serif';
    var PARTY_FS = 20, BOSS_FS = 34.67;     // original fonts — never shrunk
    var PITCH = 26;                         // line pitch of the 3-row party stack
    var baseY = 84;                         // bottom row baseline (as v23.0.1's single row)
    ctx.textBaseline = 'alphabetic';
    // ① measure: the party rows at their 20px font, the boss at its own 34.67px
    ctx.font = '800 ' + PARTY_FS + 'px ' + FONT;
    var spP = ctx.measureText(' ').width;
    var ws = [], partyW = 0, i;
    for (i = 0; i < 3; i++) {
      var ch = st.b[i].ch;
      var wi = ch.icon ? ctx.measureText(ch.icon).width : 0;
      var wt = ctx.measureText(ch.en).width;
      var w = wi + wt + ((wi && wt) ? spP : 0);
      ws.push(w); if (w > partyW) partyW = w;
    }
    ctx.font = '800 ' + BOSS_FS + 'px ' + FONT;
    var spB = ctx.measureText(' ').width;
    var bwi = boss.ch.icon ? ctx.measureText(boss.ch.icon).width : 0;
    var bwt = ctx.measureText(boss.ch.en).width;
    var bossW = bwi + bwt + ((bwi && bwt) ? spB : 0);
    var bossStart = AR.x + AR.s - bossW;
    // RIGHT: the boss name alone in its own 34.67px (phase 2 turns it crimson)
    ctx.fillStyle = B.phase >= 2 ? '#E11D48' : U[B.side].bright;
    awLabel(boss.ch.icon, boss.ch.en, AR.x + AR.s, baseY, 'right', true);
    // LEFT: the three party names stacked top → bottom (CLONE / BERSERKER / DAGGERS)
    ctx.font = '800 ' + PARTY_FS + 'px ' + FONT;
    for (i = 0; i < 3; i++) {
      var pb = st.b[i];
      ctx.globalAlpha = sideHpUI(i) > 0 ? 1 : 0.45;    // dead = dimmed
      ctx.fillStyle = U[i].main;
      awLabel(pb.ch.icon, pb.ch.en, AR.x, baseY - PITCH * (2 - i), 'left', false);
      ctx.globalAlpha = 1;
    }
    // the measured geometry of this frame (read by the verification probe):
    // rows 32 / 58 / 84; the 20px cap height ≈ 14.4 above the baseline, the
    // descender ≈ 4.4 below it.
    S._hudRaid = { partyFS: PARTY_FS, bossFS: BOSS_FS, pitch: PITCH,
                   rows: [baseY - PITCH * 2, baseY - PITCH, baseY],
                   partyTop: baseY - PITCH * 2 - PARTY_FS * 0.72,
                   partyBottom: baseY + PARTY_FS * 0.22,
                   partyRowW: ws, partyMaxW: partyW,
                   partyEnd: AR.x + partyW, bossStart: bossStart,
                   gap: bossStart - (AR.x + partyW),
                   arenaTop: AR.y, arenaClear: AR.y - (baseY + PARTY_FS * 0.22) };
  }

  // v23.0.1 — FFA top HUD: name rows only (no mode tag, no timer, no HP bars /
  // numbers). Names sit right above the arena top (row 1 60.5 · row 2 84).
  function drawHudM() {
    if (S.st && S.st.boss) { drawHudRaid(); return; }
    var st = S.st;
    if (!st) return;
    var n = st.b.length;
    var cols = n <= 4 ? 2 : 3;
    var gap = cols === 2 ? 24 : 12;
    var colW = (AR.s - gap * (cols - 1)) / cols;   // 298 (4P) / 198.67 (6P)
    ctx.textBaseline = 'alphabetic';
    for (var i = 0; i < n; i++) {
      var b = st.b[i];
      var col = i % cols, row = Math.floor(i / cols);
      var cx = AR.x + col * (colW + gap);
      // row 1 60.5 (→ 368px) · row 2 84 (→ 403px): row 2 sits right over the mat
      var ny = row ? 84 : 60.5;
      var hp = sideHpUI(i);
      ctx.globalAlpha = hp > 0 ? 1 : 0.45;
      ctx.textAlign = 'left';
      ctx.font = '800 17px "Barlow Condensed","Pretendard",sans-serif';
      ctx.fillStyle = U[i].main;
      awLabel(b.ch.icon, b.ch.en, cx, ny, 'left', false);
      ctx.globalAlpha = 1;
    }
  }

  /* ?mode=raid|ffa|1v1|2v2&chars=a,b,c&seed=123&autostart=1 (recordings);
     without a query the page boots into its own mode's select screen. */
  function applyQuery() {
    var qs;
    try { qs = new URLSearchParams(location.search || ''); } catch (e) { qs = null; }
    var mode = (qs && qs.get('mode')) || PAGE_MODE;
    if (mode && mode !== S.mode) { S.mode = mode; }
    var bossQ = qs && qs.get('boss');
    if (bossQ === 'spider' || bossQ === 'pyramid' || bossQ === 'hollowmoon') S.bossKind = bossQ;
    if (S.mode === 'ffa' || S.mode === 'raid') {
      document.body.classList.toggle('vm', true);
      buildMultiSelect();
    }
    var chars = qs && qs.get('chars');
    if (chars) {
      var ids = chars.split(',').filter(function (id) { return E.BYID[id]; });
      if (S.mode === 'raid' && ids.length >= 3) S.raid = ids.slice(0, 3);
      else if (S.mode === 'ffa' && ids.length >= 4) {
        S.n = ids.length >= 6 ? 6 : 4;
        for (var qi = 0; qi < S.n; qi++) S.fighters[qi] = ids[qi];
        buildMultiSelect();
      } else if (ids.length >= 2) { S.L = ids[0]; S.R = ids[1]; }
    }
    var seed = qs && parseInt(qs.get('seed'), 10);
    if (isFinite(seed)) S.seed = Math.abs(seed) % 100000000;
    refreshPal(); paintModeSel(); paintSelect();
    if (qs && qs.get('autostart') === '1') setTimeout(startBattle, 60);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') boot();
  else document.addEventListener('DOMContentLoaded', boot, false);

  window.__arena = { S: S, E: E, startMatch: startMatch, layout: layout, pick: pick,
                     SIMCFG: SIMCFG, isMulti: isMulti, multiCfg: multiCfg, MODE: PAGE_MODE,
                     drawCardsM: drawCardsM, drawHudM: drawHudM, setFfaN: setFfaN,
                     startBattle: startBattle, rerollSeed: rerollSeed, returnToSelect: returnToSelect,
                     SEL: SEL, paintSelect: paintSelect,
                     enterMode: enterMode, showModeScreen: showModeScreen, paintModeSel: paintModeSel,
                     nSide: nSide, foeIdx: foeIdx, foeBody: foeBody,
                     WM: WM, drawWatermark: drawWatermark,
                     update: update, draw: draw, AR: AR, CARD: CARD, DW: DW, DH: DH, YOFF: YOFF,
                     liveStat: liveStat,
                     banks: BANKS, hitSoundFor: hitSoundFor, sfxImpact: sfxImpact,
                     // 2026-12-12 audio engine — probes read the engine, not elements
                     audio: AUD, audioInfo: audioInfo, release: releaseVoices,
                     POOL_N: POOL_N, MAX_VOICES: MAX_VOICES, playSfx: playSfx,
                     sounds: S.sounds,
                     // 🧛 2026-12-14 the two held voices — a probe can see the
                     // handover (charge cut / jet held and closed on its pour)
                     sfxHold: sfxHold, sfxStop: sfxStop, vampSnd: vampSnd,
                     vampSndStep: vampSndStep, VAMP_CHARGE_OFF: VAMP_CHARGE_OFF,
                     // 2026-12-12 impact patch — the feel is testable headless
                     VOL: VOL, MICRO_FREEZE: MICRO_FREEZE, microStop: microStop,
                     microT: function () { return microT; },
                     squashAmt: squashAmt, recoilHit: recoilHit, fineShake: fineShake,
                     // 2026-12-13 worn knuckle-claw pair — poses are testable headless
                     clawHandPose: clawHandPose, clawArmSwing: clawArmSwing,
                     clawArmTick: clawArmTick, CLAW_SWING: CLAW_SWING,
                     CLAW_WIND: CLAW_WIND, CLAW_SLASH: CLAW_SLASH,
                     CLAW_RECOVER: CLAW_RECOVER, CLAW_ARC_LIFE: CLAW_ARC_LIFE,
                     CLAW_FAN: CLAW_FAN, CLAW_BLADE: CLAW_BLADE,
                     CLAW_LUNGE: CLAW_LUNGE, CLAW_HAND: CLAW_HAND, CLAW_FWD: CLAW_FWD,
                     clawCutState: clawCutState, drawClawSwingArc: drawClawSwingArc,
                     clawCombo: clawCombo, clawHandClock: clawHandClock,
                     CLAW_COMBO: CLAW_COMBO,
                     clawCrescent: clawCrescent, drawClawSlashes: drawClawSlashes,
                     drawClawArms: drawClawArms,
                     // 2026-12-13 hp under the ball — the label is testable headless
                     drawHpNum: drawHpNum,
                     // 🩸 2026-12-14 blood drain UI — the count-down is testable headless
                     bloodDrainStep: bloodDrainStep, bloodDrainArm: bloodDrainArm,
                     bloodDrainClear: bloodDrainClear,
                     BLOOD_DRAIN_MIN: BLOOD_DRAIN_MIN, BLOOD_DRAIN_MAX: BLOOD_DRAIN_MAX,
                     drawBleedBody: drawBleedBody,
                     sideHpUI: sideHpUI, hpBar: hpBar,
                     // 🎥 2026-12-14 zoom punch — the camera state is testable headless
                     zoomPunch: zoomPunch, zoomState: ZP,
                     zoom: function () { return { scale: 1 + ZP.mag * zoomEnv(), env: zoomEnv(),
                                                  mag: ZP.mag, dur: ZP.dur, x: ZP.x, y: ZP.y }; },
                     // ⚔️ 2026-12-15 the greatsword — its drawing and its two poses are
                     // testable headless (a design sheet, a pose check)
                     paintGreatsword: paintGreatsword, gsPose: gsPose, gsPal: gsPal,
                     GS_SCALE: GS_SCALE, GS_BASE: GS_BASE, GS_TIP_D: GS_TIP_D,
                     drawGSFx: drawGSFx, gsSwingFx: gsSwingFx, selfStabFx: selfStabFx,
                     drawBerserkAura: drawBerserkAura,
                     // 🥊 2026-12-16 the boxer — glove drawing is testable headless
                     // (2026-12-17 the headband was removed at the user's request)
                     paintBoxerGlove: paintBoxerGlove, boxerPunchPose: boxerPunchPose,
                     drawBoxerArms: drawBoxerArms, drawBoxerFx: drawBoxerFx,
                     // 🪐 SATURN — headless probes read the ring field / cube state
                     satRingPx: satRingPx, satCubeOn: satCubeOn, satSndStep: satSndStep };
})();
