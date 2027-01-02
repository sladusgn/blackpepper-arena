/* ============================================================================
   SQUARE ARENA BALL BATTLE — engine
   ----------------------------------------------------------------------------
   One file, two runtimes:
     · the mini-app page (browser) renders the state returned by create()/step()
     · the balance simulator (dukpy) calls simulate() with the SAME step()
   so the win rates measured headlessly are the win rates the page plays.

   Every character has ONE universal stat line. Nothing in here reads the
   opponent's identity to change a number: the only matchup input is which two
   characters were chosen, and both fight with the same rules and the same
   arena. Tuning happens exclusively in the STATS / CHARS tables below.

   2026-12-14 MOON-GRAVITY BUILD — the physics of the 2026-12-13 pre-moon build
   (full-speed walls, full-speed body bounces, base speed kept for the whole
   match) plus ONE thing: a light downward gravity (STATS.grav 34 u/s²). The
   fall bends each body's line into an arc and the floor hands it back, but the
   SPEED ITSELF never changes: every frame the velocity is rescaled to the
   magnitude it entered with (see moonPull), so each fighter keeps its own base
   speed (a speedy keeps the multiple it has earned). The beyblade opening, the
   0.98/0.98/0.85 wall restitution and the body-to-body clashBoost of the
   2026-12-13 evening build are NOT part of this file.
   ========================================================================== */
(function (global) {
  'use strict';

  // The arena is a COMPACT square: 65 world units a side (100 -> 76 -> 65 on
  // 2026-12-10, -15 % each step). The bodies and weapons keep their world-unit
  // sizes, so every ball is a larger share of the floor and the two of them
  // meet far more often in the same second — the clash density is what the
  // page shows, because the drawn arena stays one fixed square on screen and
  // only the world units inside it get bigger. Nothing shrinks during a match:
  // the walls are fixed here for every frame of every fight.
  var W = 65, H = 65;            // arena in world units (square)
  var TAU = Math.PI * 2;
  var DT = 1 / 60;

  /* ------------------------------------------------------------------ rng */
  function imul(a, b) {
    var ah = (a >>> 16) & 0xffff, al = a & 0xffff;
    var bh = (b >>> 16) & 0xffff, bl = b & 0xffff;
    return ((al * bl) + (((ah * bl + al * bh) << 16) >>> 0)) | 0;
  }
  function mulberry32(a) {
    a = a | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = imul(a ^ (a >>> 15), 1 | a);
      t = (t + imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* --------------------------------------------------------- balance table
     globalDmg ......... one knob for match length (scales every character)
     pw ................ each character's own power multiplier — the only
                         per-character balance knob the tuner moves
     All values below are the same for every matchup.
     There is NO time-based damage ramp of any kind: the only things that can
     raise damage during a fight are the fighters' own hit-driven growth.
     There is also NO body-slam damage: a ball touching a ball only bounces.   */
  var STATS = {
    // 2026-12-10 (8-SPIKE THORN build): the full 10,240-match re-walk that
    // followed the thorn rework moved this scale one step up (0.75 -> 0.7859)
    // together with the whole `pw` row — the table it produced is in the
    // CHARS header below and in tools/arena-battle/README.md.
    // 2026-12-10: the arena went 76 -> 65 units, so the same second now holds
    // far more clashes; the per-hit damage came down with it (1.0982 -> 0.75,
    // -32 %) to keep the fight 32-38 s with the ultimates live. Measured over
    // 640 matches (8 x 8 x 10 seeds): mean 34.69 s, median 34.65 s, 0.63 %
    // timeouts, 1.46-2.16 ultimates per side per match.
    // 2026-12-10 (ONE-SHOT ULT build): the spear and shooter moved their whole
    // damage budget from the basic hit into the ultimate (see their CHARS
    // entries), so the 10,240-match walk re-read the scale once more
    // (0.7859 -> 0.8170) with the whole `pw` row: pooled 48.1-51.2 %, mean
    // 34.40 s, 0.459 % timeouts.
    // 2026-12-10 (MEGA LASER PIERCE build): the beam now hits every body on
    // its line, which is worth ~1.3 points to the shooter against the swarm;
    // only `pw` moved (shooter 0.8810 -> 0.8700, clone 2.1332 -> 2.1900 — the
    // scale itself stayed 0.8170): pooled 48.1-51.7 %, mean 34.42 s,
    // 0.459 % timeouts.
    // 2026-12-10 (GAUGE / FLOAT / BARRIER build): the ultimate gauge fills on
    // THREE channels (0.030 /s passive + 0.012 per HP dealt + 0.018 per HP
    // taken), every character moves 14-15 % faster, the thorn's SPIKE BARRIER
    // became a one-shot 100 % reflect shield, whole-point damage was reverted to
    // the continuous float numbers, and the scale came DOWN to pay for the
    // extra casts: 0.8170 -> 0.6800 (-17 %). 10,240 matches: pooled 49.5-50.5 %,
    // mean 33.79 s, median 33.82 s, 1.221 % timeouts.
    // 2026-12-11 (FATE-SEALED / THUNDER build — the one shipping now): the
    // spear's lunge is now a super-speed PIERCING ghost (ultDash 3.8 -> 9.0,
    // ultPierce / ultWallStop — see its CHARS entry). Nothing else in the engine
    // changed, so only the spear's row moved: the 10,240-match walk re-read the
    // scale once (0.6800 -> 0.6613, -2.8 %) and then the whole `pw` row.
    // 10,240 matches (4 bases x 40 seeds): pooled 48.7-51.2 %, mean 33.97 s,
    // median 33.54 s, 1.230 % timeouts.
    // 2026-12-14 (SPEED +18 % build — the one shipping now): every base speed
    // is 18 % higher (see the CHARS header), so every fight holds more clashes
    // per second and the same damage ended matches ~1.3 s sooner. The 9x9 walk
    // (72 pairings x 32 seeds x 4 bases = 9,216 matches, tmp/speed-up/eval.py)
    // re-read the scale once (0.6613 -> 0.6341, -4.1 %, which puts the mean
    // match back at 32.59 s) and then the whole `pw` row: sword 1.8794 ->
    // 1.8835, dagger 1.3880 -> 1.5151, hammer 1.6051 -> 1.6234, spear 0.9577
    // -> 0.9571, speedy 0.2600 -> 0.0689, clone 1.6600 -> 1.7162, thorn 0.8080
    // -> 0.8285, shooter 1.0775 -> 1.1180, claw 0.6900 -> 0.7114. Pooled
    // 47.9-53.2 % (spread 5.2), mean 32.59 s, median 32.4 s, 3 timeouts of
    // 9,216 (0.03 %). Two of the moves are large on purpose and both are the
    // speed change paying itself back: the DAGGERS' blades are no longer over
    // the target as long (the spin is in rad/s while the bodies pass faster),
    // so its damage per landed pass had to rise 9 %; the SPEEDY barely reads
    // `pw` at all (its ram is spdBoost-driven, measured 0.05 points per 1 % of
    // pw) and at 18 % more wall hits per second its growth outran the room it
    // had, so its base ram was cut to 0.0689 — its damage still climbs through
    // the match, it just starts lower.
    // 2026-12-15 (SPEEDY RAM RESTORE build — the one shipping now): the user's
    // report was "가속은 왜 이렇게 극단적으로 변했지? 원래 기본 데미지가 1에서
    // 시작이었는데". The 0.0689 above made the ram START at 0.14 (0.1 on the
    // card) and then climb through 1.0222^N, and because a faster body bounces
    // MORE often, speed and damage compounded twice over: a 30 s match ended
    // with the ball at ×2,273 its base speed landing 10+ HP rams. The start is
    // back at 1.00 (pw 0.4928) and the growth became a soft approach to
    // `boostMax` instead of an exponential — see the speedy's CHARS entry.
    // 2027-01-01 v23.6.7 (김연후 님 확정 「속도 상한 두지마」): that soft
    // approach and its 2.6 x ceiling are BOTH removed — every wall hit now adds
    // a flat `bounceAdd` 0.0182 to the multiple, with no limit of any kind (see
    // the speedy's CHARS entry).
    // Nothing else in the table moved: this is a one-character patch, so the
    // other ten rows keep the pw they were walked to.
    globalDmg: 0.6341,
    rest: 1.00,           // wall restitution (full speed kept, crisp bounce)
    knockDecay: 9.0,
    // the HAMMER launch (body.kHold) uses this gentler decay: a struck body
    // flies like a home run — fast all the way into a wall, bounces off it at
    // nearly full speed (STATS.rest), and only then settles back into normal
    // movement.
    launchDecay: 0.80,
    launchHold: 0.50,     // seconds a hammer blow keeps its launch speed
    bodyRest: 1.00,   // ball-to-ball restitution: a rigid, fully elastic bounce
    teamRest: 1.00,   // clone <-> own main body and clone <-> clone of the same
                      // team: a hard, fully elastic bounce (no damage at all),
                      // so a swarm can never stack or pass through itself
    // There is NO body-slam damage of any kind. Two bodies meeting only
    // bounce off each other with normal physics; damage comes from a
    // weapon (blade / spear / hammer), from bullets, or from a character's
    // own contact ability (speedy's ram, thorn's fixed bump, clone's swarm).
    // The cap is a safety net, not a rule: it only ends a fight neither side can
    // finish. 68 -> 76 with the 8-SPIKE THORN build, because a contact-only
    // thorn needs far longer to close a fight — its mirror is the one pairing
    // that legitimately runs past a minute, and the 68 s cut was handing about
    // 40 % of those fights to the HP tie-break.
    maxTime: 76,
    // NO CELL TAX (2026-12-10 GUNNER build). A clone cell used to take its own
    // share of a weapon / ability hit (`STATS.cellHit`, 2.40 at the end, with a
    // bolt's older 1.4 / 0.75 on top of it). That share is GONE: every hit on a
    // cell now goes through exactly the same scale as a hit on a body —
    // `STATS.globalDmg x pw` — so the DMG a card prints is the HP a cell loses.
    // What holds a swarm together is its pool (CHARS.clone.splitKeep), not a
    // hidden multiplier on the damage it takes.
    // The square arena is FIXED for the whole match: no walls close in.
    // The only bound a clone swarm has is its own mitosis cap (CHARS.clone.
    // splitCap = 16 cells): 1 -> 2 -> 4 -> 8 -> 16, then it stops dividing.
    // Nothing else is capped anywhere.
    cloneSafe: 16,
    // ULTIMATE gauge — every fighter fills its own 0..100 % charge from the
    // fight itself. DAMAGE TAKEN IS THE PRIMARY DRIVER (the user's rule): no
    // reward for dealing damage, so the gauge is a comeback meter — the fighter
    // who is losing the exchange reaches its ultimate first, and two fighters
    // with the same health do not cast at the same moment. On top of that a
    // SMALL passive drip (the user's 2026-12-10 rule) keeps a kiting character
    // — above all the shooter, which is rarely touched at range — able to cast
    // once inside a 32–38 s match.
    // 2026-12-10 (GAUGE build, the user's rule): the gauge fills from ALL THREE
    // channels at once — a passive 3 %/s (double the old drip, so even a fighter
    // nobody touches has its ultimate up in a little over half a minute), a
    // charge for the damage it DEALS (ultGain) and the old charge for the damage
    // it TAKES (ultTake, trimmed from 0.020 so the two directions together do
    // not flood the gauge). Two fighters therefore drift apart on their own:
    // the blows they trade are never equal, so one reaches 100 % a fraction of
    // a second before the other, and the pair almost never casts in the same
    // frame. Measured on the shipped build: first cast around 15–17 s, ~2.5
    // casts a fighter per match.
    ultRate: 0.030,       // passive charge / second (3 %/s)
    ultGain: 0.012,       // charge per point of damage DEALT
    ultTake: 0.018,       // charge per point of damage TAKEN
    ultBeam: 2.4,          // SHOOTER mega laser: half-width of the beam, world units

    /* 🌙 MOON GRAVITY (2026-12-14) — the one addition to the pre-moon physics.
       Gravity is a DIRECTION here, never a speed: moonPull() adds it to the
       body's own vy and then scales the velocity back to the magnitude it had
       one frame earlier, so a fighter falls in an arc at exactly the base
       speed it has always had (speedy keeps the multiple it has earned). No
       wall or body bounce loses anything (rest / bodyRest stay 1.00), and
       there is no clashBoost: a clash only redirects.
       A landing therefore cannot build a fall of its own (the rescale eats
       it), so the floor leaves with a minimum hop that is ALSO only a
       direction: hopLo..hopHi of the body's own speed upward, hopSide of it
       sideways (see moonHop). Nothing here is tuned per character. */
    grav: 34,             // u/s² downward (+y) — light, lunar
    // 💣 the C4's OWN fall (2026-12-16 lob build) — the pack is a thrown
    // object, not a bolt: it leaves the hand on a ballistic arc and this is
    // the pull that bends it. Heavier than the moon's 34 so a throw reads as a
    // lob at arena distances; the hand solves the arc for the landing point
    // (see bombThrow), so this is a FEEL dial, not an accuracy one.
    bombGrav: 110,
    hopLo: 0.34,          // a landing leaves at least this share of |v| upward…
    hopHi: 0.46,          // …randomised in this band, so no two hops phase-lock
    hopSide: 0.25         // …and at least this share of |v| sideways
  };

  /* --------------------------------------------------------- characters
     Every scaling value below is UNBOUNDED: no lenMax, dmgMax, bounceCap,
     spikeMax, streakMax, rateMin or hit-stack ceiling. Growth keeps going for
     as long as the match does. Where a formula could run away numerically it
     is written to approach its limit instead of being clipped (a cooldown is
     divided, never subtracted), so nothing has a hard ceiling.                */
  var CHARS = [
    // SPEED (2026-12-14 SPEED-UP build): every character's base `speed` is
    // raised another ~+18 % on the moon-gravity build (sword 46->54, daggers
    // 49->58, hammer 40->47, spear 45->53, speedy 56->66, clone 44->52 and its
    // cells 44->52, thorn 52->61, shooter 45->53, claw 50->59) — the user's ask
    // ("기본속력을 좀만 높혀줘도 좋을것 같아 ballthingsim영상을 보니 이속이
    // 우리보다 빠르더라고"). Only the base movers moved: every ramp, lunge and
    // ultimate is a MULTIPLE of `base`, so they scale with it, while the
    // absolute projectile speed (`bSpeed`) is unchanged. Balance is re-read
    // below (globalDmg + the `pw` row) so the fights keep the 32-36 s tempo.
    // SPEED (2026-12-10 GAUGE build): every character's base `speed` is 14-15 %
    // higher than the build before it (sword 40->46, daggers 43->49, hammer
    // 35->40, spear 39->45, speedy 49->56, clone 38->44 and its cells 38->44,
    // thorn 45->52, shooter 39->45). Movement is the tempo knob the user chose
    // ("전체적인 이동속도를 조금씩만 높리는게 낫지"): with more ultimates flying,
    // the fights had to stay the same length, and a faster floor buys back the
    // time without touching a single damage number. Every boost is a
    // multiplier on `base`, so the ramps and the ults scale with it.
    // ULT — EXCALIBUR: the blade becomes a radiant golden greatsword 39 world
    // units long (a 65-unit arena; every ultimate's reach was scaled by 65/76
    // with the floor, so the composition the user approved is unchanged),
    // winds up COCKED 90° off the line to the opponent for half a second, then
    // sweeps exactly half a turn (π) through it. One blow per cast: ultDmg is the whole blade's damage, the hit ends
    // the sweep's bite and the blade lingers (ultLinger) while the slash
    // crescent is still on screen.
    // REACH IS FIXED (2026-12-10): the blade starts long (len 12.5) and never
    // grows another unit — a landed hit only feeds damage (growDmg). growLen: 0
    // keeps wepLen() at ch.len for the whole match, so the reach the player
    // learns at 0:00 is the reach it has at 0:30.
    // ONE BLOW PER PASS (2026-12-13, the user's report: "한 번 휘두르고 스칠 때
    // 2~3방씩 연달아 들어간다"): `cd` 0.18 -> 0.45. The blade crosses a body once
    // per turn (omega 4.6 rad/s = 1.366 s a turn) and the body is under the arc
    // for at most ~0.23 s, so a 0.18 s swing cooldown let that single pass bite
    // two or three times (measured 1.30 blows per pass, 1.6 passes a match with
    // 2 blows and 0.6 with 3+). At 0.45 s the blade cannot bite again while it
    // is still over the same body: measured 1.00 blows per pass, 0 double-bite
    // and 0 triple-bite passes, shortest gap 0.45 s — and the blow count per
    // match is the same as at 0.55 s (11.8), so 0.45 is the smallest cooldown
    // that fixes it. The damage the lost second bite used to add is paid back in
    // the blow itself: dmg 3.55 -> 4.40 (a pass is 5.47 HP instead of 4.41),
    // which keeps the sword at 49-50 % over the 9-character table.
    //
    // 2026-12-14 (VAMPIRE BALANCE build) — pw 1.8835 -> 1.9500 (+3.5 %). The
    // vampire joined the 10-character table at ~50 % and it happens to hard-
    // counter this blade: the scythe's 3.8 rad sweep and its drain beat the
    // sword's one-blow-per-pass 12.5-unit arc, measured 82 % for the vampire
    // over 400 games. Two of the sword's twenty games are that pairing, so the
    // arrival alone costs it ~2 points and it fell to 44.5 %; the +3.5 % puts
    // it back at 50.1 % with every other pairing it plays unchanged.
    //
    // 2026-12-22 BALANCE PATCH (17-character full league, HAMMER/SWORD/CLONE):
    // omega 4.6 -> 5.3 (+15.2 %). The blade now turns a full circle in 1.186 s
    // instead of 1.366 s; cd 0.45 s still allows one blow per pass, the blade
    // simply reaches the opponent more often. Pooled 40.94 -> 49.61 % with the
    // three-character patch on the fresh 40-seed block 81000001 (see
    // work/balance3/REPORT.md). Every other sword number is untouched.
    // 2026-12-31 REWORK (v23.5.0, work/20261231-v23-5-0-mega-rework/REPORT.md):
    // EXCALIBUR reads the sword's CURRENT basic blow (growDmg x hits included)
    // x `ultMul` instead of a flat ultDmg — every hit the saber grows, the
    // greatsword grows with it (ultBladeDmg() in wepHit).
    { id: 'sword', en: 'SWORD', ko: '장검', icon: '⚔️', r: 4.7, speed: 54, pw: 1.9,
      omega: 5.3, len: 12.5, dmg: 4.4, cd: 0.45, knock: 7,
      growLen: 0, growDmg: 0.035,
      ultName: 'EXCALIBUR', ultKind: 'blade', ultOnce: true, ultW: 2.9,
      ultDur: 1.30, ultWind: 0.50, ultLen: 39, ultDmg: 7.92, ultKnock: 42,
      ultMul: 1.8,   // v23.5.0: EXCALIBUR = 현재 평타(raw, 히트 그로우 포함) x ultMul
      ultSweep: 0.42, ultLinger: 0.34,
      // SWARM COUNTER (2026-12-11, the user's design: "카운터 느낌으로"): the
      // half-turn is the one cast that is NOT spent by its first victim when
      // that victim is a CLONE. Every cell the greatsword sweeps through is
      // cut, once per cell per cast, and the cast keeps swinging to the end of
      // its π instead of collapsing into ultLinger (see wepHit). Against a
      // single body nothing changes: one blow, exactly as before.
      ultSweepCells: 1,
      // the ultimate is a WESTERN GREATSWORD: near-parallel edges and a long
      // point, not the tapered saber the normal swing uses
      ultShape: { kind: 'blade', w0: 1.20, w1: 1.00, tip: 1.9 },
      shape: { kind: 'blade', w0: 1.80, w1: 0.70, tip: 1.5 } },

    // ULT — SPINNING SLASH: the body becomes a twin-blade vortex (spin x3.4)
    // and dashes at the opponent, biting on its own fast ultimate cooldown for
    // the whole cast instead of one decisive blow.
    //
    // 2026-12-28 BALANCE PATCH (19-character full league on the CHRONOS v5 engine,
    // see work/balance-19-chronos-v5/REPORT.md):
    // pw 1.5030 -> 1.4750 — a -1.9 % cut of every DAGGER blow (the regular
    // twin daggers, SPINNING SLASH and the hit ramp all ride pw). On v5
    // DAGGERS read 53.82 % (block 2026122801) / 54.88 % (block 2026122901),
    // pooled 54.35 % — the block-2 ceiling-touching character; 1.4750 brings
    // it to ~52.8 %. blades 2, omega 10.5, len 6.2, dmg 2.20, cd 0.11,
    // growCd/growDmg/growSpin and the whole SPINNING SLASH kit are untouched.
    // 2026-12-31 REWORK (v23.5.0): SPINNING SLASH's per-blow damage IS the current
    // basic blow ch.dmg x (1 + growDmg x hits) (ultBladeDmg / daggerUltDmg), and
    // the vortex is sweeter: ultSpin/ultDash up, ultCd down. ultSpin is finally
    // applied in weapon() (the growSpin branch used to overwrite it every frame).
    { id: 'dagger', en: 'DAGGERS', ko: '쌍단검', icon: '🗡️', r: 4.5, speed: 58, pw: 0.895,
      blades: 2, omega: 10.5, len: 6.2, dmg: 2.20, cd: 0.11, knock: 3.2,
      // 2026-12-13 SPIN-GROWTH pass (the user's ask, "때릴수록 ... 칼 회전 속도
      // 자체도 같이 빨라지게"), kept in the 2026-12-14 moon build: growSpin /
      // growSpinMax turn the blades themselves faster on the same 0.021-a-hit
      // clock the swing rate takes — omega 10.5 -> 31.5 rad/s over 95 hits.
      growCd: 0.021, growDmg: 0.008, growSpin: 0.021, growSpinMax: 3.0,
      ultName: 'SPINNING SLASH', ultKind: 'blade', ultSpin: 3.4, ultDash: 2.8,
      ultDur: 0.95, ultWind: 0, ultDmg: 1.00, ultCd: 0.13,
      shape: { kind: 'blade', w0: 1.40, w1: 0.60, tip: 0.9 } },

    // HAMMER — wind-up weapon. omega0 = ch.omega is the rested spin; while it
    // does not connect the spin ramps LINEARLY up to spinMax x omega0 (3x)
    // over spinRamp seconds (8.0 s since the 2026-12-22 balance patch — it was
    // 10.4 s, i.e. HALF the old acceleration rate; a SHORTER spinRamp is a
    // FASTER wind-up: 0.5x per 2.0 s instead of per 2.6 s). Damage is proportional to the spin
    // across 1x..3x, and the ceiling is the hammer's own maxDmg: a rested
    // swing deals maxDmg/3, a fully wound 3x swing the whole maxDmg. Hitting
    // the enemy deals the current damage, raises maxDmg for the rest of the
    // match (uncapped) and resets the spin AND the damage to the rested value
    // — every blow has to be wound up again.
    // dmg = the damage of a fully rested (just-reset) swing = maxDmg0/spinMax.
    // knock is spent as an impulse on the body it hits (see wepHit): 165 is
    // roughly 3-4x a fighter's own top speed, so a landed swing THROWS the
    // opponent instead of nudging it, and the launch grows with the wind-up
    // (1.00x rested up to 1.80x at the full 3x spin). The flight keeps most of
    // its speed for launchHold seconds, so the victim leaves the hammer's reach
    // — that is why `pw` sits higher than the pre-home-run build.
    // ULT — THUNDER SMASH: the head is drawn back behind the line to the
    // opponent for half a second while electric arcs crackle around it (the
    // page's job), then the colossal head slams one blow with its own launch
    // impulse (ultKnock), so it reads as a homerun off a thunderclap.
    //
    // 2026-12-22 BALANCE PATCH (17-character full league, HAMMER/SWORD/CLONE):
    // r 5.4 -> 5.0 and spinRamp 10.4 -> 8.0 (the wind-up reaches 3x spin in
    // 8.0 s instead of 10.4 s — a higher rotation acceleration rate). Pooled
    // 40.62 -> 51.02 % with the three-character patch on the fresh 40-seed
    // block 81000001 (see work/balance3/REPORT.md). Every other hammer number
    // is untouched.
    // 2026-12-31 REWORK (v23.5.0): THUNDER SMASH = the CURRENT maxDmg (growMax x hits
    // included) x ultMul — the early 11.5 = 5.1 x 2.25 feel, grown with the hammer.
    { id: 'hammer', en: 'HAMMER', ko: '해머', icon: '🔨', r: 5.0, speed: 47, pw: 1.25,
      omega: 3.2, len: 8.6, dmg: 1.7, cd: 0.30, knock: 165,
      spinMax: 3, spinRamp: 8.0, maxDmg0: 5.1, growMax: 0.100, growKnock: 0.020,
      ultName: 'THUNDER SMASH', ultKind: 'blade', ultOnce: true, ultW: 1.7,
      ultDur: 1.00, ultWind: 0.50, ultLen: 21, ultDmg: 10.2, ultKnock: 300,
      ultMul: 2,   // v23.5.0: THUNDER SMASH = 현재 maxDmg x ultMul
      ultLinger: 0.30,
      shape: { kind: 'hammer', w0: 0.55, headW: 2.40, headL: 3.30 } },

    // ULT — CRIMSON THRUST: the spin STOPS the instant the cast starts, the
    // lance snaps onto the opponent's line (ultAlign), KEEPS TRACKING it until
    // ultLock (0.42 s of the 0.50 s wind-up), then lunges down that line at
    // ultDash x base speed with a 22-unit blade — one piercing blow. The old
    // build froze the aim at 0.12 s, so an opponent who simply walked sideways
    // for 0.38 s stepped out of the line before the dash began (41 % hits);
    // now the line only stops moving for the last 0.08 s, which is the lock-on
    // gleam, and the lunge is 3.8 x base speed so it catches a moving target.
    // `blades: 2` means BOTH
    // ends are lance (the hit test and the page both loop the two angles), and
    // 22 is the longest each end can be with its head still inside a 65-unit
    // floor when the body is central: reach = r 4.5 + 22 + tip 2.6 x ultW 1.7.
    // ONE-SHOT ULT (2026-12-10, the user's design): the spear is a counter-puncher
    // — `dmg` 3.60 -> 2.15 and `streakPct` 0.06 -> 0.045, so its swings only
    // whittle (a rested poke deals 1.44 HP instead of 2.23, a 10-hit combo 2.09
    // instead of 3.57), while CRIMSON THRUST goes 17 -> 44 raw and lands 29.6 HP
    // in ONE blow — close to a third of a full bar, the swing that flips a
    // losing exchange. The damage the character owns per match is unchanged
    // (85 HP, measured); only its shape moved from the poke to the thrust
    // (the thrust is 51 % of it, was 19 %).
    // FATE-SEALED DASH (2026-12-11, the user's design: "롤 요네 궁처럼 초고속
    // 관통 돌진"): the wind-up is unchanged, but the lunge itself is now
    // `ultDash` 9.0 x base speed (405 world units/s on a 65-unit floor, so the
    // lance crosses the whole arena in ~0.16 s) and it PIERCES: `ultPierce`
    // makes the body a ghost against the opponent and the enemy swarm for the
    // whole dash — no body separation, no bounce, no knock, no bend of the
    // locked line (see pierceDash / collide / the settle passes). The blade
    // still deals its one colossal blow as it goes through, and `ultWallStop`
    // ends the cast on the wall so the charge is one clean straight line
    // instead of a pinball.
    //
    // 2026-12-25 BALANCE PATCH (17-character full league, SPEAR): cd 0.20 -> 0.25
    // (+5 frames at 1/60 s between blade blows; len 19.0, omega 3.4, dmg 2.15,
    // streakPct 0.045 and the whole CRIMSON THRUST kit are untouched). The spear's
    // swing gate is frame-quantised (ceil(cd x 60)): cd 0.22 s (14 f) with the
    // other three patches together still read 54.74 % on the 120-seed block
    // 2026122501 — inside 0.3 %p of the 55 % ceiling — so the next step (15 f =
    // 0.25 s) was taken. Pooled 54.82 -> 50.70 % (block 2026122501) and 52.66 %
    // on the fresh block 2026122601 (see work/balance-17-patch/REPORT.md).
    // 2026-12-31 REWORK (v23.5.0): the streak combo (streakPct 0.045, reset when hit)
    // stays; EVERY landed hit now banks +ultGrow raw into CRIMSON THRUST forever
    // (a.spUltDmg, seated at ultDmg, never reset — not even when the spear is hit).
    { id: 'spear', en: 'SPEAR', ko: '창', icon: '🔱', r: 4.5, speed: 53, pw: 0.905,
      blades: 2, omega: 3.4, len: 19.0, dmg: 2.15, cd: 0.25, knock: 5.5,
      streakPct: 0.045,
      ultName: 'CRIMSON THRUST', ultKind: 'blade', ultOnce: true, ultW: 1.7, ultDash: 9.0,
      ultPierce: true, ultWallStop: true,
      ultDur: 1.08, ultWind: 0.50, ultLen: 22, ultDmg: 44, ultKnock: 48,
      ultGrow: 0.35,                       // v23.5.0 HIT GROW: 적중 1회마다 CRIMSON THRUST raw + (영구 · 리셋 없음)
      ultAlign: 0.12, ultLock: 0.42, ultLinger: 0.24,
      shape: { kind: 'spear', w0: 0.60, w1: 1.60, tip: 2.6 } },

    // ULT — OVERDRIVE: the ram goes to ultSpeed x its current speed and bites
    // on its own short ultimate cooldown, and the burst ends when it has spent
    // ultN contacts (walls or the opponent) or the duration runs out.
    // 2026-12-14 (VAMPIRE BALANCE build) — bounceGain 1.023 -> 1.0222. The
    // vampire arrived as a guaranteed LOSS (0 % over 400 games, at every
    // vampire setting tried), and two of the speedy's twenty games are that
    // pairing: it alone pushed the speedy to 55.8 %. Cutting the gain by
    // 0.08 % a bounce lands it at 52.8 % WITHOUT touching what makes it the
    // speedy (still the fastest body, still climbing every bounce).
    // RAM RESTORE (2026-12-15). The ram is now read as
    //     contactDmg x (1 + (spdBoost - 1) x boostK) x pw x globalDmg
    // with 3.2, 0.4928 and 0.6341 that is EXACTLY 1.00 HP on the first touch of
    // the match (the number the user remembers, and the number the card
    // prints), climbing to 3.5 / 4.8 / 5.6 HP after 30 / 60 / 100 wall bounces.
    // What makes it safe to start that high is the shape of the climb: a wall
    // hit used to MULTIPLY the speed (1.0222^N), and since a faster body hits
    // more walls per second the multiple ran away — ×146 inside one match, 10+
    // HP a ram at the end, so the fight was decided by who snowballed first.
    // `bounceGain` became the FRACTION OF THE REMAINING HEADROOM each wall hit
    // added, so the speed climbed toward `boostMax` and stopped (a soft limit,
    // not a clip: the multiple never stopped growing, it just approached 2.6 x).
    // — that rule was replaced by the v23.6.7 linear growth below.
    // `boostK` is how much of that speed the ram turns into damage — 3.2 is
    // what the 11-character walk chose for a 50 % pooled rate at the same 32 s
    // tempo (fast-bounce identity kept: still the fastest body by far, still
    // climbing on every wall).
    //
    // 2026-12-25 BALANCE PATCH (17-character full league, SPEEDY): contactDmg
    // 3.2 -> 3.0 — the first touch of the match is now 3.0 x 0.4928 x 0.6341 =
    // 0.9375 HP (was 1.00). Only the ram damage was cut: speed 66, bounceGain
    // 1.0222, boostMax 2.6, boostK 3.2, ultDmg 2.90 and pw 0.4928 are untouched,
    // so the speed/bounce identity is kept. Pooled 57.42 -> 53.23 % (block
    // 2026122501, with the other three patches) and 51.80 % on the fresh block
    // 2026122601 (see work/balance-17-patch/REPORT.md).
    //
    // 2027-01-01 v23.6.7 — UNLIMITED LINEAR GROWTH (김연후 님 확정 「속도 상한
    // 두지마」): the soft limit is gone completely. Every wall bounce now ADDS a
    // flat `bounceAdd` to `spdBoost` —
    //     spdBoost += bounceAdd      (no boostMax, no bounceCap, no maxMul)
    // — so the speed multiple, the speed itself and the ram damage
    //     contactDmg x (1 + (spdBoost - 1) x boostK) x pw x globalDmg
    // all climb LINEARLY with the wall-bounce count and never stop. In normal
    // play (380 SPEEDY games, 20 seeds) the multiple ends around 2.9 x (max
    // 3.86 x, old soft cap 2.57 x) and a 120 s / 2,700-bounce stress game
    // reaches 50 x with zero wall tunnelling (moveBody sub-steps every 0.45 r,
    // unchanged). `bounceAdd` 0.0182 was walked on the 20-character league:
    // 20-seed full league 7,600 games SPEEDY 50.53 % (every character 45-55 %,
    // 0 NaN), 100-seed SPEEDY cross-check 50.79 % / 50.97 %; boostK 3.2,
    // contactDmg 2.9, pw 0.4928 and the other 19 characters are untouched
    // (work/20270101-v23-6-7-speedy-linear/REPORT.md).
    { id: 'speedy', en: 'SPEEDY', ko: '가속', icon: '⚡', r: 4.0, speed: 66, pw: 0.4928,
      bounceAdd: 0.0182, boostK: 3.2,
      contactDmg: 2.9, contactCd: 0.34,
      ultName: 'OVERDRIVE', ultKind: 'contact', ultSpeed: 1.85, ultN: 7,
      ultDur: 1.30, ultDmg: 2.90, ultCd: 0.11 },

    // CLONE — MITOSIS. The fighter IS one cell and there is NO main body:
    // every splitInterval (5 s) each living cell divides in two, so the swarm
    // counts 1 -> 2 -> 4 -> 8 -> 16 (splitCap). A division follows the user's
    // rule (2026-12-09: "100이 분열하면 75 75"; 2026-12-10 GUNNER build: a cell
    // now takes the plain `globalDmg x pw`, so the pool is all a swarm leans on):
    // the cell that divides and the daughter it makes each keep splitKeep of the
    // parent's CURRENT hp. 0.50 makes a division HP-NEUTRAL — 100 -> 50 + 50, so
    // the pool is 100 at every cell count — which is what the 10,240-match walk
    // chose once the cell-hit tax (cellHit 2.40) was removed. All cells are the
    // same radius and the same kind of fighter: whichever cell survives is the
    // fighter, and the side only loses when its last cell pops. A cell splits
    // only while it holds more than minSplitHp.
    // ULT — SHADOW FRENZY: every living cell flares, swells to ultSize and
    // rushes the opponent together, biting faster (ultBite) and harder
    // (ultDmg) for the cast. One rule for the whole swarm.
    // FRENZY HEAL (2026-12-11, the user's brief): the cast TOPS THE POOL UP —
    // every living cell gains `frenzyHeal` of its own current hp (never above
    // its own maxHp), so the side's whole pool grows by that share once per
    // cast. This is the one place HP enters the game outside a division. Why
    // it exists: the 2026-12-11 knockback fix made every struck cell a body
    // that flies, so the swarm now spends far more of the match sliding away
    // from its prey and its pooled win rate dropped 49.8 % -> 47.7 % over
    // 6,720 matches. The heal is a share of what is LEFT, not a refill: 20 HP
    // of cells becomes 23, 60 becomes 69, so a mauled swarm still dies.
    //
    // 2026-12-22 BALANCE PATCH (17-character full league, HAMMER/SWORD/CLONE):
    // frenzyHeal 0.10 -> 0.16: the cast tops every cell up by 16 % of its
    // current hp instead of 10 %. Pooled 43.83 -> 49.84 % with the three-
    // character patch on the fresh 40-seed block 81000001 (see
    // work/balance3/REPORT.md). Every other clone number is untouched.
    { id: 'clone', en: 'CLONE', ko: '분열', icon: '🧬', r: 4.8, speed: 52, pw: 1.7162,
      splitInterval: 5.0, splitCap: 16, minSplitHp: 1.0, splitKeep: 0.50, cspeed: 52,
      cdmg: 1.500, growDmg: 0.010, ccd: 0.40, frenzyHeal: 0.22,
      ultName: 'SHADOW FRENZY', ultKind: 'swarm', ultSpeed: 1.45, ultSize: 1.16,
      ultDur: 1.30, ultDmg: 1.55, ultBite: 0.60 },

    // THORN — 8 SPIKES (2026-12-10). The ball itself is the weapon: the three
    // rotating blades are GONE (no `shape`, no `omega`, so wepHit() never runs
    // for this character), and the body is more compact — r 5.6 -> 4.3, a small
    // spiky ball instead of a wide one. What is left is exactly two ways to
    // deal damage, and the card shows both:
    //   1. the FIXED bump — `dmg` on every body contact, on contactCd. Nothing
    //      grows it: being hit does not make the ball hit harder.
    //   2. the REFLECT share — `reflect` + `reflectGrow` x hits TAKEN, sent
    //      back to whoever struck it (see hurt()). This is the number that
    //      climbs, so the longer the ring is hit the sharper it is to touch.
    // `spikeCount` is the 8 spikes on the rim (a design constant the page reads
    // to draw them, not a stack); the body's own `spikes` counter is how many
    // hits it has taken, which the reflect share grows from.
    // Two consequences the 10,240-match walk had to pay for: a smaller ball is
    // touched less often (straight billiard paths, ~0.26 contacts a second), so
    // the bump is one big number (6.0) per touch instead of a small one per
    // frame; and thorn's matches are the longest on the table (row mean ~42 s,
    // its mirror ~66 s) even at 50 %, because for a contact-only fighter the
    // damage per second IS the win rate. speed 37 -> 45 buys back some of the
    // touches the smaller radius lost.
    // ULT — SPIKE BARRIER (2026-12-10, the user's rule: "배리어가 생긴 뒤 첫
    // 피격은 무조건 데미지 100프로 반사"): the cast has NO wind-up, NO cast motion
    // and NO standing bite. The instant the gauge fills, a magenta spike
    // barrier is simply ON around the ball — it stays up for up to ultDur (4.8 s)
    // and the FIRST blow of any kind that reaches the thorn (a blade, a bump, a
    // swarm bite, a bolt, an enemy ultimate — everything) is eaten whole: the
    // thorn takes 0 and the attacker takes the blow's FULL value back. The
    // barrier breaks on that first blow, so a barrier is worth exactly one
    // answer, and a thorn that nobody touches keeps it until the clock runs out.
    //
    // 2026-12-28 BALANCE PATCH (19-character full league on the CHRONOS v5 engine,
    // see work/balance-19-chronos-v5/REPORT.md):
    // pw 0.8285 -> 0.8380 — a +1.1 % step on THORN's own power multiplier (the
    // contact bump and the reflected share alike). On v5 THORN sat on the 45 %
    // floor: 46.32 % (block 2026122801) / 45.21 % (2026122901), pooled 45.76 %,
    // the lowest block-2 reader after the GAMBLER breach; 0.8380 lifts it to
    // ~48.4 %. dmg 6.00, contactCd 0.30, reflect 0.20, reflectGrow 0.006,
    // spikeCount 8 and the whole SPIKE BARRIER kit are untouched.
    { id: 'thorn', en: 'THORN', ko: '가시', icon: '🦔', r: 4.3, speed: 61, pw: 0.8380,
      dmg: 6.00, contactCd: 0.30,
      reflect: 0.20, reflectGrow: 0.006, spikeCount: 8,
      ultName: 'SPIKE BARRIER', ultKind: 'aura', ultR: 10.7,
      ultDur: 4.80, ultWind: 0 },

    // ULT — MEGA LASER: the pistol becomes a heavy launcher, telegraphs its
    // aim for ultWind seconds, then fires one thick beam the whole width of the
    // arena; whatever is inside the beam takes ultDmg once.
    // ONE-SHOT ULT (2026-12-10, the user's design): the pistol is now a peashooter
    // and the LAUNCHER is the character. `bDmg` 2.00 -> 1.20 and `rateGain`
    // 0.010 -> 0.008 (a bolt does 0.86 HP instead of 1.09, and the per-shot fire
    // rate ramp is 20 % slower), so between casts the shooter only chips — while
    // MEGA LASER goes 22 -> 41 raw and lands 29.5 HP through a body in ONE beam,
    // the cast that turns a losing HP race around. Same owned damage per match,
    // moved from the stream of bolts into the one heavy shot (the beam is 51 %
    // of it, was 25 %).
    // PIERCE (2026-12-10): the beam is a RAY, not a bolt — it does not stop at
    // the first body. Every living enemy body its line crosses takes the same
    // blow in the same frame, so against 🧬 CLONE one cast can burn several
    // cells of the swarm at once (measured 1.67 cells per cast, 2+ on 51 % of
    // casts; a lone fighter is hit exactly as before).
    // 2026-12-31 REWORK (v23.5.0): the fire-rate ramp (rateGain 0.008) stays; every
    // landed BOLT (body or clone cell) now banks +ultGrow raw into MEGA LASER forever
    // (a.shUltDmg, seated at ultDmg, never reset — growHit from bulletsStep).
    { id: 'shooter', en: 'SHOOTER', ko: '슈터', icon: '🔫', r: 4.6, speed: 53, pw: 1.118,
      omega: 5.2, interval: 0.70, rateGain: 0.008, bSpeed: 74, bDmg: 1.20, bR: 1.9, bLife: 1.5,
      ultName: 'MEGA LASER', ultKind: 'beam',
      ultDur: 1.09, ultWind: 0.50, ultDmg: 41, ultGrow: 0.02 },   // v23.5.0 HIT GROW: 볼트 적중 1회마다 MEGA LASER raw +

    // CLAW — POISON CLAW (2026-12-12, the 9th fighter: the user's own design
    // from the Werewolf reference). The ball is a BARE BODY: there is no
    // `shape`, no `omega` and no blade of any kind, so weapon() never runs for
    // this character and nothing spins around it at rest. Its whole basic
    // attack is a 3-fanged swipe that only exists while something is inside
    // `clawReach`: the ball snaps to face the target, three lime/purple talon
    // trails flash across the gap, and every body the fan crosses takes the
    // swipe (the opponent, a clone's cells included). One swing per `cd`.
    //
    // POISON — a hit does not only deal damage: it puts venom on the BODY it
    // actually cut. 2026-12-13 (the user's spec): every stack is its OWN little
    // clock, there is NO ceiling on them, and the stacks belong to ONE BODY —
    // a split swarm is not one poisoned pool any more.
    //   · a swipe adds ONE stack; TOXIC BURST adds `ultAddStacks` at once
    //   · a stack bites `poisonTicks` (4) times, one bite every `poisonTick`
    //     (0.90 s), then falls off by itself — the last bite spends it
    //   · what a body takes is the SUM of the stacks standing on IT (the user:
    //     "독데미지는 중첩이 가능해야해"): N alive = N bites per beat
    //   · a daughter that was NOT touched stays clean, and a poisoned cell that
    //     divides hands a copy of its stacks to the daughter it makes
    // `poisonDps` is ONE stack's raw damage per second, so a single bite is
    // poisonDps x globalDmg x pw x poisonTick. The bites feed both ultimate
    // gauges through the same two channels a blow does and book their total
    // through the 'poison' event, so the DMG a match reports and the bar on
    // screen include the venom. The venom is a status, not a blow: a thorn's
    // SPIKE BARRIER keeps it out and is not spent by it.
    //
    // ULT — TOXIC BURST: the usual 0.50 s DNF cut-in and planted charge, then
    // FERAL POUNCE — a piercing lunge down the locked line at `ultDash` x base
    // speed. The first enemy body it reaches takes `ultDmg` and the bite leaves
    // `ultAddStacks` FRESH stacks on top of whatever stands there — since
    // 2026-12-13 the burst SPENDS and resets nothing: it feeds the DoT.
    // 2026-12-31 REWORK (v23.5.0): the SWIPE is fixed for the whole match (no growDmg);
    // the HIT GROW goes to the POISON instead — ONLY a landed swipe (body or clone
    // cell) raises a.poisCur by poisonGrow; a poison tick or the TOXIC BURST blow
    // never touches growHit. Every stack (ultAddStacks 4, poisonTicks 4 included)
    // bites with the live a.poisCur (see venomTick / venomTickMulti).
    { id: 'claw', en: 'CLAW', ko: '독클로', icon: '🐾', r: 4.4, speed: 59, pw: 0.7114,
      clawReach: 13.0, clawArc: 0.62, cd: 0.52, dmg: 0.96, knock: 9,
      poisonTicks: 4, poisonTick: 0.90, poisonDps: 0.90,
      poisonGrow: 0.02,                   // v23.5.0 HIT GROW: 평타 할퀴기 적중 1회마다 poisonDps raw/s + (영구 · 리셋 없음)
      ultName: 'TOXIC BURST', ultKind: 'claw', ultW: 1.35,
      ultPierce: true, ultWallStop: true, ultDash: 6.2,
      ultDur: 1.10, ultWind: 0.50, ultDmg: 10.0, ultAddStacks: 4,
      ultKnock: 26, ultLinger: 0.22 },

    // 🧛 VAMPIRE — SOUL SCYTHE (2026-12-14, the 10th fighter: the user's own
    // design). A melee weapon fighter whose whole identity is ONE loop: every
    // point of HP it cuts comes back as HP on its own bar, and the closer it is
    // to dying the harder it cuts and the deeper it drinks (Bloodlust).
    //
    // THE WEAPON is a soul-eater scythe — a slim silver shaft with a black and
    // red sawtooth CRESCENT blade on the end, built in wepParts() as a cap plus
    // a ribbon of segment polygons. The hit test walks exactly those parts, so
    // the reach the player sees is the reach that bites (the same rule as every
    // other weapon in this file). It never grows in length (growLen 0): a
    // landed blow only feeds damage (`growDmg`), so the reach learned at 0:00
    // is the reach at 0:30.
    //
    // LIFESTEAL — `lifesteal` of the HP a blow actually takes comes straight
    // back to the vampire (vampHeal). It is read off the damage `hurt()`
    // booked, so a hit on a main body and a hit on a clone cell pay the same.
    //
    // OVERHEAL — since 2026-12-14 v3 the drain is not capped at 100 HP: the
    // vampire can drink itself PAST a full bar (`overheal: true`), so a bar
    // reading 112, 140 or more is a real state and the whole point of the
    // character (the user: "필살기 ... 대신 체력이 100이상으로 갈수있게").
    // Bloodlust reads the MISSING HP, so above 100 it simply sits at 1.00x
    // (`vampLow()` clamps at 0) and the bonus only starts again below 100.
    // The extra HP is spent on the ultimate below.
    //
    // BLOODLUST — `vampMul()`: 1.0x at a full bar, climbing to `bloodMax` (1.65x)
    // at the edge of death, applied to BOTH the damage of every hit and the
    // share the drain returns. That is the drama the character was picked for:
    // a nearly-dead vampire that lands one cut drinks its way back into the
    // fight. `bloodCurve` 1 is a straight line in missing HP; a value above 1
    // would hold the multiplier back until the bar is really low.
    //
    // ANTI-STALL — a vampire that keeps healing can turn a 76 s cap into a
    // stalemate, so the drain FADES OUT late: full until `healFadeAt` (45 s),
    // then linearly to nothing by healFadeAt + healFadeDur (60 s), while the
    // damage side (bloodlust) already climbs as HP drops. The last quarter of a
    // match is therefore always decided by damage, never by regen.
    //
    // THE SWING — since 2026-12-14 v2 the scythe does NOT turn any more (the
    // user: "회전 공격보단 클로처럼 사정거리에 들어오면 휘두르는 방식이 좋겠어").
    // `omega` is 0, so weapon() never sweeps it: vampSwing() below IS the
    // attack. It keeps a natural rest pose (the body slowly faces the nearest
    // enemy body — a swarm's daughters included — while the blade sways a few
    // degrees), and the moment anything stands inside the crescent's reach it
    // cocks the blade behind the line for `swingWind` and then throws ONE arc
    // through it in `swingDur`, sweeping `swingArc` radians. Every body the
    // steel passes over is cut once that swing (the same partDist() the drawn
    // shape is built from), so the picture and the hitbox stay one thing.
    // `cd` is measured from swing START to the next swing: it is the attack
    // SPEED dial, and the only balance knob this fighter is tuned on (the user:
    // "공격력을 낮추기보다 공격속도를 낮춰서 맞쳐줘").
    //
    // ULT — PIERCING BLOOD (v5, 2026-12-14 — the user's own design,
    // "주술회전 쵸소우의 천혈": "필살기는 차라리 체력을 소모해서 레이저를 쏘는게
    // 좋겠다 슈터 레이저랑 비슷한 느낌으로" / "소모체력은 현재 체력의 20프로 ...
    // 소모한 체력에 비례한 데미지로"). No cut-in. The vampire PAYS 20 % of the
    // HP it is holding right now (`ultHpCostPct`, never below ultHpFloor 1.0 so
    // the price can never kill it), compresses that blood in front of it for
    // `ultWind` 0.35 s, and then pours a THIN high-pressure JET down the line
    // for as long as that blood lasts. Since v5 (the user: "천혈은 내가 봤을땐
    // 다단히트로 해서 데미지마다 레이저 굵기를 바꾸기 보다 지속시간이 줄어드는
    // 느낌이 좋겠어 그리고 얇은 피를 쏘는 느낌으로 바꿔줘 관통 공격이고") the
    // price no longer changes the stream's WIDTH — `ultBeam` 1.22 u is fixed,
    // half the shooter's MEGA LASER — it changes how LONG the stream runs:
    //   · `bloodBeamDur()` = cost x `ultDurPerHp` (0.075 s per HP, 0.30..2.40 s)
    //     so a 100 HP bar (cost 20) POURS A FULL 1.50 s (v6, the user: "나는
    //     레이저 지속이 1.5초는 되야한다고 봐"), a dying 20 HP vampire (cost 4)
    //     spurts for 0.30 s and an overhealed 150 HP bar (cost 30) runs 2.25 s;
    //   · every `ultTick` 0.07 s of that the jet cuts EVERY body on the line
    //     again for the same `bloodTickDmg()` (`ultTickDmg` 1.50 HP — constant).
    //     v5 paid 2.5 a tick over a 0.70 s window; v6 doubled the window, so the
    //     bite comes down to 1.50 to keep the payout from doubling with it — the
    //     20 HP price now lands ~21 ticks for ~31.5 HP (was 10 x 2.5 = 25), a
    //     quarter more in a stream twice as long, and nowhere near a one-shot.
    //     The full damage-per-HP balance is still the later balance patch's job.
    // While it pours the line CHASES the nearest enemy body (the user: "필살기
    // 발동 시간동안은 상대를 추격하는거야"). NO DRAIN rides the jet ("필살기
    // 적중시 흡혈도 빼") — the scythe is the only thing that drinks.
    // --- 2026-12-14 (VAMPIRE BALANCE build — the user: "뱀파이어 밸런스패치도
    // 한번에"). Shipped numbers were speed 51, cd 2.30, frail 1.45, which put
    // the character at 6.4-12 % over a 10x10 walk (20,000 games, 100 seeds a
    // pairing): it lost EVERY pairing except its own mirror. What moved, and
    // why (damage 6.20 and the whole ultimate are untouched — the user's rule
    // "공격력을 낮추기보다 공격속도를 낮춰서" and their own v5/v6 design of
    // PIERCING BLOOD):
    //   · speed 51 -> 59. The 2026-12-14 SPEED +18 % build raised every other
    //     base (sword 54, daggers 58, claw 59, …) and left this one behind, so
    //     the scythe was chasing the whole roster. 59 puts it on the same row
    //     (50 x 1.18 = 59).
    //   · frail 1.45 -> 0.98. This was the whole problem: the body took 45 %
    //     MORE damage than anyone else's while carrying the same 100 HP bar,
    //     so a 42 % drain could never pay for it (measured: the drain is worth
    //     almost nothing until the incoming multiplier reaches ~1.0 — at 1.45
    //     it healed 10 HP a match). At 0.98 the bar it drains into is finally
    //     a normal bar.
    //   · cd 2.30 -> 2.15. A small attack-SPEED step only (dmg stays 6.20, so
    //     per-blow damage and the drain that rides it do not move).
    // Measured on the shipped file, 10x10 x 200 seeds (40,000 games): vampire
    // 49.8 %, pooled 50.0 %, every character 46.8-53.0 %. Timeouts 0 % in
    // every pairing but the thorn mirror (57.5 % of those, which is the shipped
    // build's own long mirror — 54-59 % before this patch — and unchanged).
    //
    // 2026-12-28 BALANCE PATCH (19-character full league on the CHRONOS v5 engine,
    // see work/balance-19-chronos-v5/REPORT.md):
    // pw 0.9900 -> 0.9800 — a -1.0 % cut of every VAMPIRE blow (the scythe swing
    // and PIERCING BLOOD alike). On v5 VAMPIRE read 54.05 % (block 2026122801)
    // / 53.29 % (block 2026122901), pooled 53.67 % — the second ceiling-side
    // character; 0.9800 brings it to ~52.7 %. cd 2.15, dmg 6.20, lifesteal 0.42,
    // bloodMax 1.65, frail 0.98 and the whole PIERCING BLOOD kit are untouched.
    { id: 'vampire', en: 'VAMPIRE', ko: '흡혈', icon: '🧛', r: 4.6, speed: 59, pw: 0.9800,
      omega: 0, len: 12.0, dmg: 6.20, cd: 2.15, knock: 7,
      swingWind: 0.13, swingDur: 0.20, swingArc: 3.80, swingReach: 1.20,
      swingRest: 1.25,
      growLen: 0, growDmg: 0.020,
      lifesteal: 0.42, overheal: true, bloodMax: 1.65, bloodCurve: 1, bloodDrain: 0.35,
      frail: 0.98, healFadeAt: 45, healFadeDur: 15,
      ultName: 'PIERCING BLOOD', ultKind: 'blood',
      ultDur: 1.05, ultWind: 0.35, ultBeam: 1.22,
      ultHpCostPct: 0.20, ultHpFloor: 1.0, ultDmgPerHp: 1.25,
      ultDurPerHp: 0.075, ultDurMin: 0.30, ultDurMax: 2.40, ultTickDmg: 1.50,
      ultTick: 0.07, ultTrack: 4.60,
      // the shaft is the cap chain; the crescent's control points are fractions
      // of the blade length, so the same description describes every scythe this
      // file draws (there is no ultimate shape any more: the cast fires blood)
      shape: { kind: 'scythe', w0: 1.42, w1: 0.17, segs: 11,
               p1u: 1.22, p1v: 0.06, p2u: 1.02, p2v: 0.48, p3u: 0.42, p3v: 0.86,
               shaftR: 0.50, shaftBow: 1.05, shaftSegs: 4 } },

    // ⚔️ BERSERKER — SELF IMPALE / BLOOD FURY (2026-12-15, the 11th fighter:
    // the user's own design). A single-edged barbarian greatsword whose whole
    // kit is its own HP: the closer it is to dying the harder it cuts, the
    // faster it swings and the faster it walks, and its ultimate is a blade
    // driven through its own body to push it over that edge.
    //
    // THE WEAPON is the blade the user confirmed in
    // tmp/berserk-preview/tryndamere.html (`drawTryndamereSword`): a thick
    // black-iron spine carrying TWO barbs, a wide silver cutting edge sweeping
    // up to the point, the jagged hook near the guard and the core gem. The hit
    // shape below is that blade's own silhouette — a chain of quads walked
    // through its spine, the same rule the scythe's ribbon follows — so the
    // steel the page draws at those stations is the steel that bites.
    //
    // THE SWING — the user's ask, "뱀파이어식 사거리 스윙": `omega` is 0, so the
    // blade never spins. It rests COCKED off the line to the opponent (the
    // vampire's rest pose rule), and the instant anything is inside its reach
    // it throws ONE heavy arc (`swingArc` 2.95 rad ≈ 169°) that cuts every body
    // the steel passes over once. `cd` is start-to-start: it is this fighter's
    // attack SPEED dial, and `swingWind`/`swingDur`/`cd` are all divided by the
    // Fury's attack multiplier, so a dying berserker visibly swings faster.
    //
    // THE FULL-BAR HAND (2026-12-15, the user: "기본 공속이 너무 빨라" … "풀피랑
    // 딸피랑 차이가 드라마틱했으면 좋겠어"): on a full bar this is a GREATSWORD
    // — one blow every 1.95 s (`cd`), the wind-up 0.28 s and the sweep 0.32 s,
    // so the flat 100 HP fighter is a slow, heavy swing and nothing else. Every
    // number below the bar takes off that weight, and the awakening takes off
    // all of it: the SAME clock at HP ≤ 20 is 0.36 s a swing (×5.4), which is
    // the drama the user asked for — 평소엔 묵직한 대검, 딸피엔 초고속 광폭 연타.
    //
    // PASSIVE ① BLOOD FURY — `berserkRage()` / `berserkAtk()` / `berserkSpd()`:
    // one straight line in MISSING HP (0 at a full bar, 1 at 0 HP) over three
    // ceilings, so nothing diverges near death:
    //   · rageDmgMax 1.75 — the damage of every swing
    //   · rageAtkMax 1.45 — the swing clock (wind-up, sweep and cooldown)
    //   · rageSpdMax 1.18 — the body's own walking speed (berserkSpeed, the
    //     same "the speed is never below what it has earned" rule the speedy's
    //     keepSpeedySpeed follows, read off the bar instead of the walls)
    //
    // PASSIVE ② LAST STAND — at `awakeAt` (20) HP or below the fighter AWAKENS.
    // This is a CLIFF, not another step of the ramp: `awake` is stamped on the
    // body (the page reads it for the mad eyes, the red aura ring, the embers
    // and the burning runes) and the two awake ceilings multiply on top of
    // whatever the bar had already earned — `awakeAtkMax` 4.0 on the swing
    // clock and `awakeDmgMax` 1.40 on the blow — so the fighter turns into a
    // different animal on the frame it crosses 20 (a 0.36 s swing at 2.2x the
    // full-bar damage), while HP 21 is still the slow greatsword.
    //
    // `berserkChase()` — the pursuit: every frame the body is bent onto the
    // nearest enemy body at `chaseRate` 42 rad/s AND its velocity vector is
    // blended toward that line (`chaseSnap` 34 /s), so a 180° reversal is done
    // inside 0.10 s — the SHADOW FRENZY rule the user pointed at, not a 1-second
    // arc. Knockback is bled off at `chaseKnockDamp` 8 /s while awake, so a
    // wall bounce or a hammer launch no longer decides where it goes: it comes
    // back around and runs the opponent down, holding `chaseSpd` 1.55x base.
    //
    // ULT — SELF IMPALE (no cut-in, no beam, no blow): the greatsword is hauled
    // overhead and driven straight down through the fighter's own body (the
    // page's animation; the engine owns only the frame the point goes in). The
    // cast PAYS `ultHpCostPct` (20 %) of the HP the body is holding on that
    // frame — never the last `ultHpFloor` (1 HP), so a self-impale can never
    // kill — and that price IS the ultimate: it pushes the bar down into both
    // passives (a 25 HP berserker fires it and lands on 20, awake, with the
    // swing that much harder). No gauge is banked by a self-inflicted wound, no
    // drain rides it, and the opponent takes nothing from the cast itself; what
    // this cast is worth per HP is the later balance patch's question.
    //
    // 2026-12-22 BALANCE PATCH (17-character full league, BERSERKER nerf):
    // cd 2.70 -> 3.00 (+0.30 s between greatsword swings). Pooled 57.19 ->
    // 51.95-53.83 % over three fresh 40-seed blocks (91000001 / 92000001 /
    // 93000001, with the BOMBER patch). swingRest, rageAtkMax, awakeAtkMax
    // and every damage number are untouched (see work/balance4/REPORT.md).
    // 2026-12-22 BERSERKER SWINGWIND TEST (test copy only, master untouched):
    // swingWind 0.28 -> 0.13, dmg 9.40 -> 7.10 (work/berserker-swingwind-test/REPORT.md).
    { id: 'berserker', en: 'BERSERKER', ko: '광전사', icon: '🪓', r: 4.8, speed: 58, pw: 1.1000,
      omega: 0, len: 15.8, dmg: 7.10, cd: 3.00, knock: 15,
      swingWind: 0.13, swingDur: 0.32, swingArc: 2.95, swingReach: 0.86, swingRest: 1.15,
      growLen: 0, growDmg: 0.022,
      rageDmgMax: 1.75, rageAtkMax: 1.45, rageSpdMax: 1.18,
      awakeAt: 20, awakeAtkMax: 5.5, awakeDmgMax: 1.40,
      chaseRate: 42, chaseSnap: 34, chaseSpd: 1.55, chaseKnockDamp: 8,
      ultName: 'SELF IMPALE', ultKind: 'selfstab',
      ultDur: 1.20, ultWind: 0.46, ultStab: 0.18,
      ultHpCostPct: 0.20, ultHpFloor: 1.0,
      // the blade in RADII: [u along the grip line, centre across it, half
      // width] — 0.90r is the rim where the hand sits, 4.30r is the point
      // (len 15.8 on r 4.8), and the spine's rise toward -v is the curve that
      // makes it a single-edged sword rather than a symmetric slab. The three
      // first stations are the blade's belly (its widest part, 0.59r across
      // the body's radius), the last is the point.
      shape: { kind: 'gsword', st: [[0.90, 0.030, 0.230], [1.52, 0.050, 0.290],
                                    [1.90, 0.075, 0.295], [2.60, 0.048, 0.283],
                                    [3.30, -0.055, 0.255], [3.85, -0.200, 0.240],
                                    [4.30, -0.550, 0.020]] } },

    // 💣 BOMBER — STICKY C4 / DETONATE (2026-12-15, the 12th fighter: the
    // user's own design, and the one whose brief changed mid-build — the first
    // version capped the stack and made the packs collide, the shipped rule is
    // the user's second word: "무제한 C4 점착폭탄").
    //
    // THE HAND is a tactical detonator remote (the page draws it; the engine
    // owns no blade for this fighter, so `shape` and `omega` are absent and
    // weapon() never runs — the claw's rule).
    //
    // THE THROW — `bombTick` every `bombCd` seconds lobs ONE C4 pack at the
    // opponent, leading the target by a share of the flight time (the shooter's
    // bolt rule, in a slower and heavier hand: `bombSpeed` 64 against the
    // bolt's 74). THE LOB (2026-12-16) — the pack is a THROWN OBJECT, not a
    // bolt: it leaves the hand on a solved ballistic arc (STATS.bombGrav 110
    // pulls it down every frame, see bombThrow) and it is the arc that decides
    // whether the throw lands, so a body can be passed OVER. The pack is a
    // small circle in flight and it touches NOTHING on its way: not the other
    // packs (flying or already stuck), not its own body. The first thing it
    // reaches is what it becomes:
    //   · the OPPONENT'S BODY — the pack sticks to it (`bombStickBody`): the
    //     offset and the angle it landed at are kept, so the pack rides the
    //     body's own motion and turns with it (a spinning weapon turns the
    //     packs around the ball with it). A clone's cell takes a pack exactly
    //     like a fighter's body does, and the pack rides that cell.
    //   · the ARENA WALL — the pack sticks to the edge (`bombStickWall`) at the
    //     normal it met, and stays there.
    // A direct landing deals the light `bombHitDmg` (a touch, not a blow: it
    // is the STICK that lands, and the packs are the damage) and feeds both
    // gauges through the ordinary hurt() path. There is NO CAP on stuck packs
    // and no lifetime: the wall and the opponent can carry as many as the
    // match has seconds for. Nothing in this fighter ever reads the opponent's
    // identity — every rule below is the same for the whole roster.
    //
    // ULT — DETONATE: at 100 % the remote is clicked (`ultWind` 0.20 s of
    // anticipation — the page rings `click_bomber` on the cast frame), and on
    // the frame after it EVERY STUCK PACK goes off at once (`detonateAll`):
    //   · a pack on the opponent's body deals `bombPer` to that body
    //   · a pack on the wall deals `bombSplashDmg` to every enemy body inside
    //     `bombSplash` of it
    //   · a pack whose body has died since (a popped cell) is a wall pack at
    //     the place it fell
    // The blast is paid as ONE blow per victim (so the gauge, the bar and the
    // DMG report can never disagree with the packs on screen), and the packs it
    // spent are cleared: the next cast starts a new stack from zero. Packs
    // still IN FLIGHT when the remote is clicked are not stuck yet and are not
    // part of that cast — they land and wait for the next one.
    //
    // V2 — THE LOB (2026-12-16, the user's second word on this fighter):
    // "포물선으로 던지고, 한 발 한 발이 묵직하게". Three changes, all of them in
    // this fighter's own kit:
    //   · the throw is BALLISTIC (bombThrow solves the arc for the landing
    //     point under STATS.bombGrav), so a pack rises out of the hand and falls
    //     onto the spot — it can sail OVER a body that moved, and a miss lands
    //     on the floor as a splash pack
    //   · the hand is SLOWER (`bombCd` 0.82 -> 1.55: roughly half the packs),
    //     so every miss costs twice as much of the match
    //   · and every pack HITS TWICE AS HARD (`bombPer` 4.6 -> 8.6, the landing
    //     tap 1.15 -> 2.2, the wall splash 2.3 -> 4.3): two packs on a body are
    //     a quarter of a bar, four are half of it
    //
    // BALANCE (2026-12-15, the 12-character walk): `pw` 1.0000 was 57.5 % over
    // this fighter's own 22 pairings (3,520 matches: 4 bases x 40 seeds,
    // tmp/bomber/bbal.py). This kit reads `pw` very steeply — every point of a
    // match it wins by is the last packs of a cast — so 1.00 -> 0.85 alone was
    // 57.5 % -> 37.4 %, and the shipped value was read off that slope:
    // 0.92 measures 49.5 % pooled (48.4-50.7 % across three independent base
    // sets), mean match 36.2 s, 0 % timeouts. The shape of the kit is a hard
    // counter one way and the other, like the rest of the table: it beats the
    // slow bodies that give it a stack (hammer 72-77 %, spear 83-89 %) and
    // loses to the two fastest movers, which give it almost no pack on the
    // body (speedy 0 %, clone 0 % — the roster's own counters read the same).
    // V2 BALANCE (2026-12-16, the lob build): the new kit measures 50.2 % pooled
    // with `pw` 0.96 over its own 22 pairings (6,336 matches: three independent
    // 24-seed x 4-base sets — 50.5 / 50.2 / 49.9 %), mean match 36.0 s, 0 %
    // timeouts. The dial is just as steep as it was (`pw` 0.92 -> 43.6 %,
    // 0.95 -> 49.1 %, 1.00 -> 54.1 %), because every point of a match it wins
    // is the last packs of a cast. The SHAPE is unchanged and is this kit's own
    // character: it beats the slow bodies that give it a stack (hammer 71-78 %,
    // spear 77-81 %) and loses to the two fastest movers, which never stand
    // still long enough for a stuck pack (speedy 0-3 %, clone 0 % — the roster's
    // own counters read the same). Only this fighter's row was touched: every
    // non-bomber pairing is bit-identical to the pre-lob build (see
    // tmp/bomber/base_v1.json vs snap_v2.json).
    //
    // 2026-12-22 BALANCE PATCH (17-character full league, BOMBER buff):
    // bombSplash 5.60 -> 15.00. The wall/neighbour splash radius was too
    // short to ever catch a mover; this ONE number puts BOMBER at 46-47 %
    // on three fresh 40-seed blocks (43.44 -> 46.25 % on 91000001, see
    // work/balance4/REPORT.md). The value is kept modest so the hard-coded
    // blast FX in index.html (bombBlastFx r 6.2-6.8, which does not read
    // bombSplash) stays as close to the real splash as possible. Every
    // other bomber number is untouched.
    // 2026-12-31 REWORK (v23.5.0): every landed bomb blow — the stick impact
    // (bombHitDmg) and each detonation victim (bombPer body hit / bombSplashDmg
    // splash) — adds bombGrow raw to ALL THREE for the rest of the match
    // (a.bombHitCur / a.bombPerCur / a.bombSplCur, seated at create, never reset).
    { id: 'bomber', en: 'BOMBER', ko: '폭탄', icon: '💣', r: 4.5, speed: 55, pw: 0.93,
      bombCd: 1.55, bombSpeed: 64, bombR: 1.55, bombHitDmg: 2.2,
      // the lob's own numbers: the flight time the hand solves for (a fixed
      // horizontal speed, floored and capped) — see bombThrow
      bombTMin: 0.30, bombTMax: 0.85,
      bombPer: 8.6, bombSplash: 15.00, bombSplashDmg: 4.3,
      bombGrow: 0.04,                      // v23.5.0 HIT GROW: 폭탄 적중 1회마다 bombHitDmg/bombPer/bombSplashDmg raw + (영구 · 리셋 없음)
      ultName: 'DETONATE', ultKind: 'detonate',
      ultDur: 0.62, ultWind: 0.20 },

    // 🥊 BOXER — 4-HIT COMBO / WEAVE DASH (2026-12-16, the 13th fighter: the
    // user's own design). A bare body — no weapon shape, no omega: the two
    // red gloves the page draws ARE the weapon.
    //
    // THE COMBO — 4-HIT COMBINATION: every punch that lands advances the chain
    //   1 JAB → 2 CROSS → 3 HOOK → 4 UPPERCUT
    // The first three are fast, light blows (odd stages the lead hand, even the
    // rear hand) with a short recovery: `cd` of the stage that just landed is
    // the wait before the next punch may be thrown. The 4th is the FINISHER:
    // much heavier damage, a heavy STUN on the victim (`stun` 0.40 → victim.
    // stunT: the body neither swings, throws nor casts while it lasts, and its
    // own walk is damped to zero) and — since 2026-12-16, the user's
    // 「넉백은 아주 조금만 넣어줘」 — only a SLIGHT shove (`knock` 14, held
    // 0.10 s by `kHold`: a hair of displacement, not a flight) — then the
    // chain falls back to 0. `comboKeep` 2.0 s is the chain's
    // clock: after that long since the last landed punch with nothing to
    // follow, the count is back at 0 (the next punch is a JAB again).
    // The reach is a flat edge-to-edge band (`punchReach` from the two radii),
    // the claw's rule: the nearest enemy body inside the band is punched (the
    // fighter or a clone cell — the same rule for both sides of a mirror).
    //
    // WEAVE DASH — the ultimate is a COOLDOWN skill rather than a gauge: its
    // `ult` is a pure 2.0 s clock (`ultCd`), never filled by damage (chargeUlt
    // skips a weave). The moment the clock runs out the boxer is a GHOST for
    // the whole cast (`hurt()` lets every blow pass through, no knock moves
    // it — knockImmune) and dashes:
    //   · distance > (radii sum) x `ultFarK` 2.0 → dashes TOWARD the opponent
    //     down the line between them, stopping a body's width short,
    //   · otherwise → dashes PERPENDICULAR to that line (to the opponent's
    //     side), the side that keeps more room from the walls wins (inside
    //     first), so it slips the attack and takes the flank.
    // The cast is short (`ultDur` 0.18 s) and owns the body's motion; it deals
    // no damage — the dodge itself is what the cast is worth.
    // BALANCE (2026-12-16, the 13-character walk): pw 1.0000 was 58-59 % over
    // boxer's 24 pairings; 0.9450 reads pooled 50.6-51.8 % across three
    // independent base sets (1,440 games each = 4,320), mean 36.8 s, timeouts
    // 0.0-0.07 %, and the 13x13 walk puts boxer at 51.4 % with every character
    // pooled 42.8-54.8 %. Like the rest of the roster the kit has hard counters
    // one way and the other: it beats the fast close-in bodies whose damage
    // comes in small taps (speedy, dagger, thorn) and loses to the heavy
    // close-range burst/sustain trio (berserker, claw, vampire) — the same
    // shape sword/claw/vampire show against berserker and sword against speedy.
    { id: 'boxer', en: 'BOXER', ko: '복서', icon: '🥊', r: 4.6, speed: 57, pw: 1.1080,   // v23.7.0: 1.0600 -> 1.1080 (EGG super armor blanks the stun; 21-fighter 3-block 43.08% -> 50.08%)
      punchReach: 8.5, comboKeep: 2.0, growDmg: 0.010,
      // 🥊 the FINISHER's two own numbers (2026-12-16, the user: 「4타가 뭔가
      // 타격이 먼저 들어가고 모션이 나와」): `punchWind` is the COCK the 4th
      // straight is hauled back through before a single point of damage is
      // judged — 0.30 of the page's 0.46 s motion (= 0.138 s, the 9th frame at
      // 60 fps, which is the first frame the glove is past its cocked pose) —
      // and `windReachK` widens the reach the blow checks when it LANDS, so a
      // body that only drifted during the cock is still caught while one that
      // ran clear of the line is a clean miss. 2.25 is the straight's OWN
      // length, not a guess: the page throws that glove to 2.34 R against the
      // jab's 1.04 R, so the same proportion on the jab's 8.5 u reach is
      // 19.1 u, and a measured 90th percentile landing sits at 23.5 u of centre
      // distance — inside it, where a 17.7 u jab reach would have read as a
      // phantom miss at 60 % (see the note above boxerCock).
      //
      // `pw` 0.9450 -> 1.0600 is the PRICE of the cock. A blow that waits
      // 0.138 s loses the body it was thrown at in this arena (the roster
      // travels 10-27 u in that time), so the same table lands ~61 % of its
      // finishers where it used to land all of them: 24 pairings x 4 base sets
      // = 768 games read 20.7 % at the old pw and 54.9 % at 1.08. 1.06 puts
      // the pooled walk back on its old 50 %, and the table itself is left
      // exactly as it was tuned (2.1 / 2.6 / 3.3 / 9.0 · 0.26 / 0.26 / 0.30 /
      // 0.78 · knock 3 / 3.5 / 4.5 / 14 · kHold 0.10 · stun 0.40).
      punchWind: 0.138, windReachK: 2.25,
      punch: [
        { dmg: 2.10, cd: 0.26, knock: 3.0 },
        { dmg: 2.60, cd: 0.26, knock: 3.5 },
        { dmg: 3.30, cd: 0.30, knock: 4.5 },
        { dmg: 9.00, cd: 0.78, knock: 14, kHold: 0.10, stun: 0.40 }   // v23.6.9: v23.6.7 4th-hit stun 0.40 restored (no ult cancel)
      ],
      ultName: 'WEAVE DASH', ultKind: 'weave',
      ultDur: 0.18, ultWind: 0, ultCd: 2.0, ultSpeed: 1.25, ultDash: 1, ultFarK: 2.0 },

    // ⛓️ HOOK — CHAIN SCYTHE / WALL SLAM (2026-12-17, the 14th fighter · v2;
    // v2.1 2026-12-18: a ~40 % bigger crescent and a grab that throws on the
    // catch frame).
    // The user's design: a mid-range CHAIN SCYTHE, and an ultimate that THROWS
    // a hook down the line, takes the opponent where it stands and SLAMS it
    // into the wall BEHIND the caster.
    //
    // THE WEAPON (`shape.kind 'chain'`, see wepParts): a short iron grip, then
    // `links` chain links out to the blade, then a SPECTRAL SCYTHE crescent at
    // the far end. Only the crescent bites — every link is emitted as a part
    // partDist() refuses — so the reach that deals damage is the steel at the
    // end of the chain and nothing on the way to it (`len` is the whole reach,
    // 14.6 world units, and the blade itself is 6.8 of them since v2.1).
    // v3.2 (2026-12-18, 「평타 타격 범위 조금만 늘려줘 안쪽으로」): the wooden
    // HANDLE behind the crescent bites too — a capsule that reaches `biteIn`
    // 2.4 u inward from the blade's joint (the chain side), the outer reach
    // still `len`. It is a `cap` part, so paintChainScythe (which walks only
    // `link` and `poly`) draws nothing new: the grip that is already drawn is
    // what now connects.
    //
    // THE SWING (v2, 2026-12-17 — the user: 「뱀파이어 캐릭터의 평타 스윙
    // 메커니즘을 참고해 쿨타임 후 호를 그리며 확 휘두르는 스윙 평타로」):
    // `omega` is 0, so nothing whirls around the body any more. hookSwing() is
    // the whole ordinary attack and follows the vampire's pattern exactly: a
    // REST pose that faces the nearest enemy body, then — the moment anything
    // stands inside the chain's reach and `cd` has passed — a wind-up that cocks
    // the chain back over `swingWind` and ONE arc of `swingArc` radians thrown
    // through the target in `swingDur`. Every body the steel passes over is cut
    // once per swing (`ent.hkCut`), tested against the same wepParts() the page
    // paints. `cd` is start-to-start and is this fighter's attack-speed dial.
    //
    // THE CHAIN ITSELF (v2) is a real multi-joint body: `hookChainStep()`
    // integrates `shape.links + 1` nodes with Verlet, node 0 pinned in the fist
    // and (while a move owns it) node N pinned on the swing's own radius. So
    // the links carry inertia — they stream behind the walk, lag and overshoot
    // on a turn, and whip through the arc — while the STEEL that bites stays
    // exactly the arc and radius the engine tested (see the note on
    // hookChainStep). While the body only walks, the chain is dragged behind it
    // (`chainDrag`), which is the 「이동 중 뒤로 질질 끌려다니는」 feel.
    //
    // ULT — CHAIN DASH (`ultKind 'grab'`, see hookGrabStep): the gauge fills
    // like everyone else's, the 0.42 s charge aims the held scythe down the
    // line, then the hook flies out at `hkSpeed` for up to `hkLen`. The catch:
    //   · a weaving boxer is a GHOST — the hook goes straight through (0
    //     damage, no grab: the user's rule)
    //   · SUPER ARMOR (a lunging spear, an awakened berserker — see
    //     superArmor) takes the grab's own blow and KEEPS ITS GROUND: no pull,
    //     no wall, no stun (the user's rule)
    //   · a clone cell takes the grab's blow and nothing else — a cell is not a
    //     body to haul across the floor
    //   · a live SPIKE BARRIER eats the grab whole (the ordinary barrier rule)
    //   · everyone else is TAKEN ON THE SPOT and thrown at once — there is no
    //     haul any more (v2.1, 2026-12-18 — the user: 「잡자마자 바로 등 뒤로
    //     던지게」): from where the hook caught it the body flies OVER THE
    //     CASTER'S SHOULDER into the wall at its BACK (`hkThrow`), where the
    //     slam pays `ultDmg`, stuns for `hkStun` and bounces the body back into
    //     the fight. A caster standing on that wall slams the body against the
    //     face it is already touching — never outside the floor (see hookSlam).
    // --- 2026-12-17 v2 (the swing build). `pw` 1.6500 -> 0.8000 is the price
    // of the swing. The v1 hook was a WHIRL: its blade touched the foe only for
    // the slice of its 3.4 rad/s circle that happened to cross the body, so the
    // same 4.60 a blow landed rarely. The v2 attack is COMMITTED — the arc is
    // thrown through the target's own line every `cd`, so nearly every swing
    // lands where the whirl landed a fraction of them. Measured on the same
    // ordered walk (26 hook pairings x 8 seeds x 3 bases = 624 games per value):
    // pw 1.65 reads 91.7 %, 1.00 74.4 %, 0.85 62.2 %, 0.81 53.5 %, 0.79 49.8 %,
    // 0.70 30.8 %, 0.55 14.7 %. On the full walk (26 pairs x 12 seeds x 4 bases
    // = 1,248 games) 0.79 reads 50.1 % (bases 48.1-54.5 %) and 0.80 reads
    // 51.8 %.
    //
    // --- 2026-12-18 v2.1 (the bigger blade / no-haul grab). The crescent is
    // 4.80 -> 6.80 long and 0.98 -> 1.35 wide, and a caught body is thrown the
    // frame it is caught instead of being hauled in first, so the same pw wins
    // a lot more: 0.79 reads 68.6 % and 0.73 53.2 % where v2 read 52.6 % on the
    // same quick walk (3 seeds x 2 bases). The ordered walk (26 pairs x 6 seeds
    // x 3 bases = 468 games): 0.72 53.4 %, 0.71 50.4 % (bases 47.4-52.6 %),
    // 0.69 48.1 %. 0.71 is the shipped value — see the v2.1 build note above
    // for the 1,248-game re-check. It leaves the roster's shape alone: the hard
    // counters (an awakened berserker, the speedy, a lancing spear) still beat
    // it one way and the slow close-in bodies (sword, clone, hammer, boxer)
    // still lose to it the other.
    //
    // --- 2026-12-18 v2.2 (wall-to-wall range / overhand throw arc). The
    // hook's flight is no longer capped at 27 u (`hkLen` 110 >= the arena's
    // 91.9 diagonal), the cast budget grew with it (`ultDur` 1.70, and a catch
    // floors the act on hkThrow+ultLinger via Math.max), and the throw is now
    // an upward lobe (`-y`) that clamps to the floor box and slides along a
    // wall instead of bouncing. `pw` 0.7100 -> 0.6600 is the price of the
    // wall-to-wall reach: on the quick walk (3 seeds x 2 bases) v2.2 at 0.71
    // reads 58.3 % where v2.1 read 53.2 % at 0.73. On the 468-game ordered walk
    // (26 pairs x 6 seeds x 3 bases) 0.67 reads 53.4 % and 0.66 reads 49.8 %
    // (bases 49.4-51.3 %); the full 1,248-game walk at 0.66 (12 seeds x 4
    // bases) reads 49.0 % (bases 47.4-50.6 %). 0.66 is the shipped value.
    // 2026-12-31 REWORK (v23.5.0): (1) the 360° swing now also bites weakly with the
    // CHAIN LINKS themselves — chainPct x the blade blow, one hit per body per swing,
    // the blade winning when both touch; (2) the CHAIN PULL (ANCHOR SLAM) blow is
    // proportional to the chain's CURRENT reach (hookLen: len 14.6 -> lenMax 29.0)
    // instead of a flat value or the basic multiplier (hookUltDmg()).
    { id: 'hook', en: 'HOOK', ko: '사슬낫', icon: '⛓️', r: 4.6, speed: 58, pw: 0.355,   // v23.6.9: v23.6.7 value restored (stun restored; v23.6.8's 0.388 reverted)
      len: 14.6, dmg: 4.60, cd: 0.40, knock: 9,
      // --- 2026-12-18 v3 (the FULL TURN and the GROWING CHAIN). The user:
      // 「그리고 평타 휘두르는 각도도 360도로 해줘」 — `swingArc` 2.70 -> a whole
      // turn (TAU), and `swingDur` 0.17 -> 0.24 s so the lap is READ rather than
      // smeared into a blur: one swing now sweeps every body inside the chain's
      // reach on its way round (the sweep samples every 0.10 rad, so nothing
      // between two samples is stepped over). The chain's own Verlet joints are
      // pinned at the fist and at the swinging steel, so the centrifugal pull of
      // the lap lays the links straight out behind the blade.
      // 「때릴때마다 사거리가 늘어나고」 — `growLen` per LANDED scythe hit (the
      // same `a.hits` the blade's damage uses) up to `lenMax` 29 u: about
      // sixteen clean hits take the chain from 14.6 to its full length, which
      // is the whole growth curve of one match (see hookLen).
      swingWind: 0.12, swingDur: 0.24, swingArc: 6.2831853, swingReach: 1.00,
      swingRest: 1.05,
      growDmg: 0.020, growLen: 0.90, lenMax: 29.0,
      hkUltGrow: 0.05,                      // v23.6.4 ULT GROW: 적중 1회마다 ANCHOR SLAM raw + (무제한 · lenMax 29 유지)
      chainPct: 0.2,                        // v23.5.0: 사슬(링크) 몸통 약한 데미지 비율 (낫 날 = 1.0, 한 스윙 1회)
      // the chain: 8 links, a 0.54-radius link, a 6.8-long scythe crescent at
      // the end. v2.1 (2026-12-18) grew the blade ~40 % (4.80 -> 6.80 long,
      // 0.98 -> 1.35 wide) — the user: 「낫 날을 훨씬 시원하고 잘 보이게」. The
      // blade's share of the reach is `bladeLen * 0.62` (4.216 of the 14.6
      // units, 2.98 before), so the STEEL is longer and the LINKS between fist
      // and joint are shorter: the reach itself, and every hitbox with it, is
      // still `len` (see wepParts / hookChainLen). `sag` is the bow the sweep's
      // own picture leans by (the links on screen are the physics ones — see
      // hookChainStep), `chainDrag` how much of the body's motion the dragging
      // tail gives up per second, and `chainDamp` how long a node keeps its
      // speed between frames.
      shape: { kind: 'chain', links: 8, sag: 2.40, linkR: 0.54,
               bladeLen: 6.80, bladeW: 1.35,
               // ⛓️ v3.2 — the handle bites this far inward from the joint
               // (world units, the capsule's own end included) and this wide
               biteIn: 2.40, biteR: 0.55,
               chainDrag: 0.16, chainDamp: 0.955, chainDampSwing: 0.985,
               chainSlack: 0.12 },
      ultName: 'ANCHOR SLAM', ultKind: 'grab',
      // --- 2026-12-18 v2.2 (wall-to-wall range / overhand arc). `hkLen`
      // 27 -> 110: the hook now reaches the wall from anywhere on the 65x65
      // floor (its diagonal is 91.9 u), so the cast budget covers the longest
      // flight there is: 0.42 wind + 0.46 across the diagonal at hkSpeed 200 +
      // 0.38 throw + 0.14 linger = 1.40 s. `ultDur` 1.85 (v2.3) leaves the
      // throw about half a second of headroom, and hookCatch floors the act on
      // `hkThrow + ultLinger` (Math.max) so a catch can never be cut short
      // mid-air. The short-end of the old range is unchanged: the hook still
      // stops at the first wall it meets (`wl.d`).
      //
      // --- 2026-12-18 v2.3 (a visible upward throw arc). The user on live
      // test: 「호 안그리는데? 그냥 땡겨와」 — with `hkThrow` 0.20 s (12 frames)
      // and `te = tf*tf` the sin(π·te) apex fell in the last 3-4 frames, so the
      // throw read as a straight yank. Now `hkThrow` 0.38 s (~23 frames),
      // `ultDur` 1.85, the horizontal line eases `te = tf*(0.45+0.55*tf)` while
      // the lift is `sin(π·tf)` (apex exactly at the throw's midpoint tf 0.5),
      // and `arcH = clamp(throwD * 0.42, 12.0, 26.0)` — at least 12 u up on a
      // point-blank toss, up to 26 u on a cross-floor throw. The wall clamp
      // stays, so a high arc still slides along the top wall into the slam.
      // `pw` 0.6600 was the v2.3 price.
      //
      // --- 2026-12-18 v3 (WALL SLAM -> CHAIN DASH, the full turn, the growing
      // chain and the body ram). Everything above describes v2 and its numbers;
      // v3 replaces the ultimate and the swing, so the price was re-walked on
      // the same ordered walk (26 hook pairings x 12 seeds x 4 bases = 1,248
      // games, pooled, on the final cast): 0.6100 52.3 %, 0.6050 52.9 %,
      // 0.6000 52.8 %, 0.5900 51.4 %, 0.5850 49.1 % (the shipped value),
      // 0.5800 47.4 %, 0.5700 44.6 %. 0.5850 is the shipped value: the
      // 360-degree lap, the range growth and a 20-unit finisher are worth about
      // 7 % of the v2.3 price.
      // ⚓ SAMPLE BUILD (2026-12-18) — ANCHOR SLAM replaces the v3 CHAIN DASH.
      // Sample only (tmp/hook-anchor-sample); the live file is untouched.
      // v4 (2026-12-18, 「조준선 없애고 즉발로 하자」) — NO wind-up and NO aim beat:
      // ultWind 0, so the line is cut on the cast frame itself (ultBegin calls
      // hookCutLine).
      // v5 (2026-12-18, 「바닥에 사슬들이 한번에 나타나야 할 것 같아」 + 「후딜을
      // 좀 넣어줘」) — the 0.14 s DRIVE is GONE: the line is cut AND paid on the
      // same cast frame (hookCutLine -> hookSlamHit, 0-frame instant hit), and
      // the caster is then ROOTED for the recovery (hkAfter 0.32 s, 후딜) on the
      // planted scythe before endUlt hands its walk back. Everything on the line
      // takes `ultDmg` and a 0.55 s stun (no knockback) — the victim still
      // recovers 0.23 s AFTER the hook does; weave = miss, super armor = damage
      // only, spike barrier = blocked.
      ultDur: 0.80, ultWind: 0, ultLinger: 0.34,
      // ⚖️ BALANCE (2026-12-18, the ANCHOR SLAM + 4.5 s clock + no body ram,
      // the SAME ordered walk the v3 price used: 26 hook pairings x 12 seeds x
      // 4 bases = 1,248 games, pooled): the v3 numbers (pw 0.5850, ultDmg 32)
      // read 87.2 % with the clock — six slams a round instead of two is worth
      // two fifths of the win rate. pw 0.5000 + ultDmg 17.3 (≈ 5.5 HP a slam)
      // reads 49.9 % pooled (50.8 % on an independent 1,248-game base set); the
      // 13-character walk that HOOK is not part of is 0 diff.
      //
      // --- 2026-12-18 v3.2 (SLAM RANGE = THE CHAIN'S LIVE LENGTH, THE HANDLE
      // BITES). Two changes: the ANCHOR SLAM line is hookLen(a) (14.6 -> 29 u)
      // instead of the fixed 52 u, and the grip behind the blade bites 2.4 u
      // inward from the joint. The shorter slam alone drops pw 0.5000 from
      // 49.9 % to 43.5 %; the handle's inner reach wins some of it back. Re-
      // walked on the SAME 1,248-game ordered walk (26 pairings x 12 seeds x 4
      // bases, pooled, ultDmg 17.3 kept): pw 0.5200 46.9 %, 0.5250 48.6 %,
      // 0.5300 48.2 %, 0.5350 50.2 %, 0.5380 50.1 %, 0.5400 51.3 %,
      // 0.5410 50.7 % (shipped), 0.5600 58.5 %. 0.5410 also reads 50.6 % /
      // 49.6 % / 50.2 % on three more independent 1,248-game base sets.
      //
      // --- 2026-12-18 v3.3 (「필살기 롤백해줘 그게 낫다」 — 52 u SLAM LINE BACK,
      // HANDLE BITE KEPT). The slam line returns to the fixed hkSlamLen 52 u and
      // the grip's 2.4 u inward bite stays. Re-walked on the SAME 1,248-game
      // ordered walk (26 pairings x 12 seeds x 4 bases, pooled, ultDmg 17.3,
      // ultCd 4.5): pw 0.5400 70.2 %, 0.5000 63.8 %, 0.4900 59.4 %,
      // 0.4800 59.0 %, 0.4700 55.5 %, 0.4600 53.4 %, 0.4520 49.9 % (shipped),
      // 0.4500 50.4 %, 0.4460 49.4 %, 0.4400 46.6 %, 0.4300 43.0 %. 0.4520
      // also reads 51.4 % / 49.0 % / 49.9 % / 50.9 % / 48.9 % on five more
      // independent 1,248-game base sets (mean 50.0 % over all six sets).
      ultDmg: 14,          // the line slam's blow at len 14.6 (v23.5.0: scaled by hookLen(a)/len -> 사거리 비례)
      // ⛓️ v3.3 (2026-12-18, 「필살기 롤백해줘 그게 낫다」) — ROLLED BACK to the
      // fixed 52 u line: v3.2 tied the slam to hookLen(a) (14.6 -> 29.0 u) and
      // the user judged the old 52 u reach better. The slam's line is again
      // `hkSlamLen` 52 u, still stopped by the wall in front of HOOK
      // (Math.min(ch.hkSlamLen || 52, wl.d) in hookCutLine). The v3.2 handle
      // bite (shape.biteIn 2.40 / biteR 0.55) is KEPT.
      hkSlamLen: 52,         // the ANCHOR SLAM line length (world units) — v3.3
      hkSlamHalfW: 3.4,      // hit-strip half width beside the line
      hkSlamStun: 0.55,      // the stun left on the slammed body  (v23.6.9: restored from v23.6.7)
      hkSlamKnock: 0,        // NO knockback (2026-12-18: "경직은 냅두고 넉백을
                             // 빼줘") — the body is stunned where it stands
      hkSlamHold: 0,         // …so there is no launch hold either
      hkAfter: 0.32,         // 🥌 후딜 — post-slam recovery: the caster stays
                             // rooted on the planted scythe this long (0.55 s
                             // victim stun − 0.32 s = 0.23 s to close in first)
      hkGrabDmg: 4.00,       // the plant: a super-armored victim and a clone
                             // cell take this and nothing more
      hkSpeed: 240, hkLen: 110, hkHeadR: 1.5,
      hkPull: 0.16,          // (v2.1: no longer used — the haul is gone; kept
                             //  so an old balance patch still names a real key)
      hkPlant: 0.10,         // the head stays planted this long before the reel
      hkDashSpeed: 340,      // the caster's own flight down the chain: fast enough
                             // to read as a yank (a cross-floor reel is ~5 frames,
                             // i.e. ~0.08 s), slow enough that the afterimage and
                             // the shortening chain are actually SEEN
      hkStun: 0.55,          // 🥊 the closing slash's stun  (v23.6.9: restored from v23.6.7)
      hkSlashDur: 0.30,      // the slash's own beat before the cast's linger
      hkKnock: 150,          // 💥 and its launch (the hammer's own knock scale)
      hkKnockHold: 0.50,     // …kept alive for STATS.launchHold's flight
      hkWallK: 0.90,         // (v2: the speed a slammed body came back off the
                             //  wall with — kept so old balance keys still name a
                             //  real key; the wall slam is gone in v3)
      // 🥊 THE BODY RAM IS GONE (2026-12-18, the user: 「몸통박치기는 빼줘」) —
      // a HOOK body-to-body touch is an ordinary ball collision again: no
      // launch, no stun, no ram cooldown (bumpCd/bumpKnock/bumpStun dropped).
      //
      // ⛓️ A 4.5 s COOLDOWN ULTIMATE (2026-12-18, the user: 「사슬 필살기 쿨은 좀
      // 짧게 하고 싶어 스타일리쉬 하게」 → 「한 4-5초?」). The ANCHOR SLAM no
      // longer waits on a damage gauge: `ultCd` is a pure cast-to-cast clock the
      // same way the boxer's WEAVE DASH owns one (ultStep's grab branch), so the
      // chain drops every 4.5 s whatever the fight is doing — 3-5 slams a round.
      ultCd: 4.5 },

    // 🎲 GAMBLER — BET CHIPS / DICE ROLL (2026-12-18, the 15th fighter: the
    // user's own design, approved by 김연후 님 측 — nemo-arena/GAMBLER_SPEC.md).
    //
    // THE BODY is a bare matte ball (the page draws the deep-amber body, its
    // gold dashed ring and the dice-chip poker chips): `shape` is absent, so
    // wepHit() returns false immediately and GAMBLER never lands a melee blow.
    // `omega` is the SWORD's spin: weapon() keeps rotating `wep.ang` every
    // frame and the throw arm below reads that angle, so the chips leave the
    // hand in every direction as the body turns — 무차별 난사, no target read.
    //
    // THE BASIC ATTACK — chipTick() every `chipCd` seconds lobs ONE zero-damage
    // chip along the spinning arm at `chipSpeed` (the bomber's own throw speed,
    // 64). A chip has NO gravity, bounces off every wall at full speed, lives
    // forever, and passes straight through bodies while it is unarmed (0 dmg,
    // no removal). Each side holds at most `chipMax` (15) chips on the floor;
    // the 16th throw removes that side's OLDEST chip first (FIFO).
    //
    // THE GAUGE — PURE BETTING (v3): the ONLY thing that ever moves GAMBLER's
    // ultimate gauge is a chip throw made outside a running cast (`chipGain`
    // 0.10), so ten throws are exactly 100 %. Since v3 the average attack is
    // OFF for the whole DICE ROLL (ultAct > 0: the 0.50 s roll + the 1.50 s
    // active window) — chipTick freezes the throw clock and chipThrow returns
    // at its entry — so NO throw happens in the 2.00 s cast, the gauge sits at
    // 0 and the count restarts from the first throw after it ends. chargeUlt()
    // skips a `dice` fighter (no damage dealt, no damage taken) and ultStep's
    // dice branch never runs the passive drip.
    //
    // THE ULTIMATE — DICE ROLL (`ultKind 'dice'`). At 100 % the dice is rolled
    // ONCE with the shared deterministic PRNG (`1 + floor(rng() * 6)`) and the
    // roll is shown for `ultWind` 0.50 s; then EVERY chip of that side standing
    // on the arena is ARMED for the remaining `ultDur - ultWind` (1.50 s):
    //   · an armed chip deals `chipDmg x diceDmg[face]` (proportional to the
    //     rolled face, 6 = 폭딜) and is REMOVED the moment it hits a target;
    //   · when the active window ends, every armed chip that did not hit goes
    //     back to the 0-damage bouncing state and carries over to the next roll;
    //   · the face's own rule (GAMBLER_SPEC.md — the 확정 1~6 table):
    //       1 BUST     — SELF HOMING ONLY: armed chips steer back at the
    //                    caster and can hit ONLY the caster (never the enemy)
    //       2 SMALL    — plain damage activation
    //       3 BIG      — every armed chip grows to 2x size (radius x2)
    //       4 RUSH     — every armed chip moves at 2x speed
    //       5 HOMING   — armed chips steer toward the enemy (`chipTurn` rad/s)
    //       6 JACKPOT! — size 2x + homing + 폭딜 all at once
    // A chip keeps its wall bounce and its life through the cast; a chip thrown
    // AFTER the activation opened is NOT armed (the roll armed what was on the
    // floor at that instant — "아레나에 깔려 있던 칩들").
    //
    // BALANCE (2026-12-18 v3 — no average attack during DICE ROLL, re-walked):
    // v3 steering (커리쉴 님): 「주사위 들고 있는 동안에는 평타가 나가지 않게」 —
    // chipTick stops while ultAct > 0, so a cast cycle is ten counted throws
    // (4.2 s) + the 2.00 s DICE ROLL (no throws) = cast-to-cast about 7 s.
    // Removing ~5 throws per cast cut the chip damage, so `pw` was re-walked
    // from the v2 0.5300 to 0.6200: the fresh validation (480 new seeds x 28
    // pairings = 13,440 games, four 120-seed chunks untouched by tuning —
    // POOL offsets 350000..350480) reads 50.62 % pooled (6,803/13,440 —
    // 52.62 / 51.25 / 47.71 / 50.89 % per chunk), 0 timeouts, mean match
    // 28.87 s, L/R split even (gambler as L 3,413 vs as R 3,390). The tuning
    // probes: 0.57 → 46.56 % (80 seeds, off 200000), 0.60 → 50.27 % (same 80)
    // and 47.10 % (240 seeds, off 300000), 0.62 → 49.42 % (same 240 seeds).
    // NOTE: one seed fixes the dice face sequence for all 13 non-clone
    // pairings, so per-seed variance is high (chunk sd ≈ 4 % per 120 seeds):
    // a walk needs a few hundred seeds to read this kit (480 seeds = ±0.5–1.8 %
    // SE; 24 seeds scatters ±8 %).
    // The chip's raw hit is 1.60 x diceDmg[face] x globalDmg 0.6341 x pw 0.62
    // = 0.63 x diceDmg[face] HP. Fresh 480-seed per-opponent: hard counters are
    // clone 13.0 %, berserker 36.8 %, hook 46.6 %, shooter 47.9 %, boxer
    // 48.1 %, dagger 49.1 %; even are vampire 53.3 %, claw 53.5 %, spear
    // 55.3 %, speedy 56.5 %, bomber 57.2 %, thorn 59.8 %; it beats sword
    // 64.6 %, hammer 67.0 %. 1 BUST stays SELF HOMING ONLY (every armed chip
    // steers back at the caster and can hit only the caster, chipDmg x 1.0
    // each). The tuning dials above (chipCd 0.42 s, ultWind 0.50 s roll +
    // 1.50 s active window, chipDmg 1.60, diceDmg 1x..8x) were kept from the
    // v1 walk; every rule above is the same for both seats and never reads
    // the opponent's identity.
    //
    // 2026-12-28 BALANCE PATCH (19-character full league on the CHRONOS v5 engine,
    // see work/balance-19-chronos-v5/REPORT.md):
    // pw 0.6150 -> 0.6450 — a +4.9 % step on GAMBLER's own power multiplier
    // (every armed chip hit rides it: chipDmg x diceDmg[face] x globalDmg x pw).
    // On v5 GAMBLER was the ONLY out-of-range character: 47.27 % (block
    // 2026122801) / 42.82 % (2026122901), pooled 45.05 % — below the floor on
    // block 2. 0.6450 lifts it to ~49.9 %. omega 4.6, chipCd 0.42, chipSpeed 64,
    // chipR 1.45, chipMax 15, chipGain 0.10, chipTurn 6.5, chipDmg 1.60,
    // diceDmg 1x..8x and the whole DICE ROLL kit are untouched.
    // 2026-12-31 REWORK (v23.5.0): chipGain 0.10 stays; every landed chip hit raises the
    // JACKPOT (face 6, 8x) chance a.jackP by jackpotGrow, from 1/6 up to jackpotMax
    // (never reset); the remaining chance is split evenly over faces 1..5.
    // 2027-01-01 v23.6.4 (김연후 님 확정): jackpotGrow 0.01 -> 0.006 (a slower climb)
    // while jackpotMax 0.35 -> 1.00 lifts the ceiling all the way to 100 % for the
    // long fight; pw 0.51 and the dice multipliers are untouched.
    { id: 'gambler', en: 'GAMBLER', ko: '겜블러', icon: '🎲', r: 4.6, speed: 56, pw: 0.51,   // v23.6.9: v23.6.7 value restored (0.50 trim reverted)
      omega: 4.6,
      chipCd: 0.42, chipSpeed: 64, chipR: 1.45, chipMax: 15, chipGain: 0.10,
      chipTurn: 6.5, chipDmg: 1.60,
      jackpotGrow: 0.006, jackpotMax: 1.00,  // v23.6.4 HIT GROW: 칩 적중 1회마다 JACKPOT(6) 확률 +(성장폭 0.01→0.006 · 상한 35%→100% 해제)
      diceDmg: [0, 1.0, 2.0, 3.0, 4.0, 5.0, 8.0],
      ultName: 'DICE ROLL', ultKind: 'dice',
      ultDur: 2.00, ultWind: 0.50 },

    // 🐂 MATADOR — MUELETA SNAP / EL TORO! (2026-12-20, the 16th fighter: the
    // user's own design, approved by 김연후 님 측 — nemo-arena/MATADOR_SPEC.md).
    //
    // THE BODY is a bare charcoal-black matte ball (`shape` is the MUELETA, not
    // a blade — weapon() never spins it, `omega` is absent): the page draws the
    // bull horns and the red square cape, the engine owns only the reach.
    //
    // THE BASIC ATTACK — matSwing(): the vampire's committed-swing pattern in a
    // cloth hand. The body faces the nearest enemy body, the muleta rests cocked
    // `swingRest` off that line, and the moment anything stands inside the
    // cloth's reach and `cd` has passed, the matador winds up over `swingWind`
    // and throws ONE fan of `swingArc` (± half, 100° ≈ ±50°) through the target
    // in `swingDur`. One blow per body per swing (`ent.swCut`), the same 0.10 rad
    // sweep samples the vampire's scythe walks, tested against the very
    // trapezoid `shape` declares (kind 'cape': the cloth the page draws is the
    // area that bites). Reach: a.r + len (4.6 + 8.8 = 13.4 centre-to-centre +
    // the target's own r) — shorter than SWORD's 12.5 blade and CLAW's 13.0
    // clawReach, the "검보다 짧고 묵직한 천 스냅".
    //
    // THE CLOTH ITSELF is a real multi-joint body, the HOOK chain's own rule:
    // capeStep() integrates `shape.segs + 1` Verlet nodes pinned at the hand
    // (b.wep.ang), dragged by the body's motion and thrown by the swing, so the
    // square muleta streams behind the walk, lags on a turn and WHIPS through
    // the arc. It is pure engine state on a fixed dt and NEVER consumes rng —
    // the page only paints those nodes (drawMatadorFront).
    //
    // THE ULTIMATE — EL TORO! (`ultKind 'toro'`). At 100 % the matador plants
    // for the 0.50 s wind-up (the shared ult_charge sting), then a giant bull
    // breaks out of the wall BEHIND THE OPPONENT and charges straight back
    // down the locked line at the matador (2026-12-21, the user's reversal:
    // the cape baits the bull, so it comes FROM the far side TO the man who
    // waved it): spawn = the wall the ray from the matador through the
    // opponent's led position meets (aimAt solved for the bull's own flight
    // time), the line runs through the opponent, through the matador and on
    // to the wall BEHIND the matador, the bull runs at toroSpeed until that
    // far wall. The bull is a line of `toroR` beside it: the opponent in the
    // middle is struck FIRST — ONE blow a cast — hurt(kind 'ult', ultDmg) + a
    // `kHold` launch along the charge at ultKnock 300 ([[STATS.launchHold]]
    // 0.50 s, launchDecay 0.80, wall rest 1.00 — exactly HAMMER's THUNDER
    // SMASH blow, LAUNCH ALIGN included), its sound the same 쩌저적 → 쾅. The
    // cast is NOT cut short by that blow: the bull runs on to the matador and
    // out past the wall behind him.
    //
    // THE GAMBLE (the spec's 90 / 10): the bull then passes the man who let it
    // loose. One roll per cast, on the shared deterministic rng:
    //   · 90 % OLÉ! — a minimal side-step, out and back (toroDodge ≤ the body's
    //     own radius, toroDodgeDur 0.28 s), the horns grazing past. No blow, no
    //     knock: the matador is never in the bull's hit list.
    //   · 10 % — the matador is caught by his own bull: the same ultDmg, the
    //     same kHold / ultKnock launch along the charge (그는 같이 날아간다),
    //     and the bull goes on out behind him.
    //
    // BALANCE (2026-12-21, the REVERSED EL TORO! — the bull breaks out of the
    // wall behind the opponent and charges AT the matador): `pw` is this
    // kit's whole power multiplier (the muleta snap, the bull's ultDmg and
    // the 10 % self-hit all ride it, as hurt() multiplies every blow by
    // globalDmg x pw). The bull now reaches the opponent at once, so the old
    // 2.5000 of the launch-from-the-matador build read 56.75 % (120 seeds x
    // 30 ordered pairings = 3,600 games, firstSeed 2026122100); 2.4000 read
    // 51.00 % on the same set (2.3800 50.86 %). VALIDATION of the shipped
    // 2.4000 on 14,400 games (four 120-seed blocks, firstSeed 2026122100-
    // 2026122400, 30 ordered pairings each; the first block was the tuning
    // set): POOLED 50.76 % (7,310 / 14,400 — chunks 51.00 / 52.97 / 50.08 /
    // 49.00 %), as L 50.29 % / as R 51.24 %, mean match 32.3 s, timeouts 0.
    // EL TORO! books on the first block (3,600 games): 7,972 casts, 7,019
    // bull blows (88.0 % of casts — the opponent in the middle is reached
    // first), 6,373 OLÉ! grazes + 846 self-hits (90.6 % of casts reach the
    // matador; the rest K.O. on the horn blow); muleta swings 75,334, of
    // them 42,822 landed (56.9 %). The shape is the roster's usual hard
    // counters: beats clone ~83 %, boxer ~74 %, sword ~65 %, dagger ~62 %;
    // loses to speedy ~3 %, spear ~22 %, vampire ~31 %.
    //
    // 2026-12-25 BALANCE PATCH (17-character full league, MATADOR): toroSelfPct
    // 0.10 -> 0.15 — EL TORO! now catches its own matador on 15 % of casts
    // instead of 10 %. The OLÉ! side-step (toroDodge 4.2 / toroDodgeDur 0.28),
    // ultDmg 13.0, ultKnock 300, toroSpeed 120, toroR 4.5 and pw 2.4000 are
    // untouched. Pooled 51.85 -> 48.49 % (block 2026122501, with the other three
    // patches) and 48.23 % on the fresh block 2026122601 (see
    // work/balance-17-patch/REPORT.md). NOTE: index.html's in-cast rule text is
    // a fixed string 'EL TORO! · 90% OLÉ / 10% SELF' (the resting card reads
    // toroSelfPct), so the page needs a one-word update on that line.
    // 2026-12-31 BALANCE PATCH (v23.3.4, 20-character full league on the v23.3.3
    // engine, see work/20261231-v23-3-4-matador/REPORT.md): toroSelfPct 0.15 ->
    // 0.10 — EL TORO! now catches its own matador on 10 % of casts instead of
    // 15 % (one roll a cast, the same ultDmg + kHold knock). On v23.3.3 MATADOR
    // was 20th of 20 at 44.52 %; 0.10 reads 49.61 % (block 2026123101) /
    // 48.95 % (block 2027010101), pooled 49.28 %. Every other MATADOR number
    // (pw 2.4000, ultDmg 13.0, ultKnock 300, toroSpeed 120, toroR 4.5,
    // toroDodge 4.2, toroDodgeDur 0.28) is untouched. No UI text carries this %
    // any more (no fixed rule string in app.js / index.html since UI v6).
    // 2026-12-31 REWORK (v23.5.0): EL TORO! = the matador's CURRENT basic blow (growDmg x
    // hits included) x the high ultMul (~5.0x) — '투우사 한방' stays the one big hit.
    // 2027-01-01 BALANCE PATCH (v23.6.4): pw 2.29 -> 2.32 — the only compensation
    // outside the three reworked fighters: on the v23.6.3 20-seed block MATADOR was
    // 44.47 % (43.82 % after SATURN/HOOK rose), reading 47.5 % at 2.32; all other
    // MATADOR numbers untouched.
    { id: 'matador', en: 'MATADOR', ko: '투우사', icon: '🐂', r: 4.6, speed: 56, pw: 2.32,
      len: 8.8, dmg: 2.6, cd: 0.55, knock: 10,
      swingWind: 0.12, swingDur: 0.20, swingArc: 1.75, swingReach: 1.0, swingRest: 1.15,
      growLen: 0, growDmg: 0.012,
      // the muleta: w0/w1 = the cloth's half width at the hand / at the tip
      // (world units; the hit trapezoid and the drawn cloth share them), segs =
      // the number of Verlet joints, damp/dampSwing/drag = the cloth's feel
      shape: { kind: 'cape', w0: 2.3, w1: 3.0, segs: 5, damp: 0.93, dampSwing: 0.985, drag: 0.42 },
      ultName: 'EL TORO!', ultKind: 'toro',
      ultDur: 1.75, ultWind: 0.50, ultDmg: 13, ultKnock: 300, ultLinger: 0.30,
      ultMul: 5,                        // v23.5.0: EL TORO! = 현재 평타(raw) x 높은 배수 (~5.0x)
      toroSpeed: 120, toroR: 4.5, toroSelfPct: 0.10, toroDodge: 4.2, toroDodgeDur: 0.28 },

    // ♜ ROOK — AXIS DASH / CROSS SLAM (2026-12-22, the 17th fighter: the user's
    // own design, approved by 김연후 님 측 — nemo-arena/CH17_SPEC.md, final).
    //
    // THE BODY is a SQUARE classic rook tower (W 2h x H 2h = 2r x 2r, crown
    // 0.26h + body 1.74h) drawn by the page; the engine's hitbox is still its
    // circle r (the same 2r x 2r bounding square the sheet measured). No
    // weapon, no spin (`omega` absent).
    //
    // THE PHYSICS — zero gravity, four CARDINAL directions only, one LOCKED
    // axis (rkAxis 0 = x / 1 = y, rkSign ±1; rookMoveBody / rookTick): the
    // body walks FREELY along that axis at its own base speed (base x spdJit)
    // and the walls reflect it 180° (rkSign flips) — no lining up, no waiting
    // for the clock (2026-12-22, the user: 「돌진후에는 그냥 튕겨나오게 해줘
    // 이동중 출동처럼 룩이 적을 쫓아다니게 하지마」 / 「적한테 돌진할때를 제외하면
    // 절대 가로축 세로축을 바꾸지마」). A body-to-body bounce never turns the
    // axis; ONLY three things do: the dash locks its own charge axis, the WALL
    // TRAP cast locks the corridor axis, and a live knock (kvx/kvy : HAMMER /
    // MATADOR ... kHold launches included) turns it to the axis nearest to
    // (vx + kvx, vy + kvy) (|ktx| >= |kty| -> x; 「아냐 넉백은 날아간축으로
    // 바껴야해」), after which the rook keeps walking on that same axis.
    //
    // THE BASIC ATTACK — ACCEL DASH (`rookTick`). While the rook walks its row
    // or column, the moment the opponent crosses that line (within `dashAlign`
    // x r of it) and `dashCd` has passed, it winds up in place for `dashWind`
    // seconds (rkWindT, the axis and sign it locked) and then charges toward
    // it and BEYOND — the charge passes THROUGH every target it crosses
    // (`pierceDash`) and never stops until the far wall: speed runs the
    // accelerating curve v(s) = v0 + (vmax - v0)(s/L)^p from a heavy start
    // (v0 = base x dashV0) to a wall-fast finish (vmax = base x dashVmax), the
    // leg L being the distance from the start to that wall. One `rookwall`
    // event on the far wall, then the charge bounces straight back (180°) at
    // the free-walk speed — no standstill (rkRecover stays 0) — and the dash
    // clock restarts from the wall hit (`a.rkLast = st.t` in rookDashWall; the
    // user: 「평타 쿨타임은 벽에 부딪힌이후에 카운트돼?」 -> 「응」, 2026-12-22,
    // dashCd 1.60 / dashWind 0.20: 「지금 공속이 너무 빨라서 묵직함이 없어」).
    // ONE BLOW PER TARGET A DASH (2026-12-22 multi-hit patch): `dashDmg`
    // (grown by growDmg x hits like every other basic), kind 'rook', plus a
    // light shove along the charge — the enemy body AND every CLONE daughter
    // cell on the path are each struck once (`rkDashHits` / `rkHitTag`).
    //
    // THE ULTIMATE — CROSS SLAM (`ultKind 'crossslam'`, 2026-12-22). At 100 %
    // the rook plants in place for the 0.50 s rise (`ultWind`, holdUlt): it
    // lifts straight up (`rkLift` 0 -> 1, a short apex hover, then the drop),
    // and lands with a slam — ONE `rookslam` event (x, y, s, w and the four
    // arm lengths right / left / down / up to the walls) — on the impact frame.
    // The shockwave is a CROSS: four bands (half-width `slamW` = 4.6, the
    // rook's own size) running from the centre to the walls along +x, -x, +y,
    // -y. EVERY enemy body and clone cell standing in a band takes its one
    // blow a cast (ultDmg, kind 'ult') — NO LAUNCH (2026-12-22, the user:
    // 「필살기에 넉백 빼주고」: ultKnock 0, so no kvx/kvy and no kHold is dealt:
    // the blow stings, flashes and grows the hit, the foe keeps its footing)
    // and a 1.0 s STUN (2026-12-22, the user: 「CROSS SLAM 적중 시 1.0초
    // 스턴」: `stunT` 1.0 s, the engine's own stun field, on the body AND on
    // every CLONE cell — super armor (superArmor(v)) takes the blow only).
    // A weaving boxer is a ghost (dodge), a live SPIKE BARRIER eats it
    // (hurt)'s own rule). The rook itself does not move or turn: rkAxis /
    // rkSign are untouched, and when the landing delay (`ultLinger` 0.40 s)
    // runs out it walks its locked axis again. The dash wind-up is gone
    // (`dashWind: 0`, 2026-12-22: 「선딜은 없애자 그럼」): a ready rook with the
    // foe on its line starts the charge at once.
    //
    // BALANCE: `pw` is the kit's one power multiplier (dash blows, the cross
    // slam). The 0.9500 was validated on 15,360 games before the ultimate swap
    // and is kept UNCHANGED. 2026-12-22 dashDmg BALANCE PATCH 1 (dashDmg
    // alone, every other number untouched): the multi-hit dash + CROSS SLAM
    // build was 6.56 % pooled at dashDmg 7.5, so dashDmg was walked on 16
    // opponents x both seats — 14.65 -> 50.05 % on the 1,920-game tuning block
    // (see work/ch17-rook-dashpatch/). 2026-12-22 dashDmg BALANCE PATCH 2:
    // the CROSS SLAM 1.0 s stun was added and dashDmg alone walked again on
    // fresh blocks — 14.2 -> 50.60 % on the 3,840-game tuning block and the
    // fresh 3,840-game block below (see work/ch17-rook-slamstun/); every
    // other number (dashCd 1.60, dashWind 0, pw 0.9500, ultDmg 13.0,
    // ultKnock 0, growDmg 0.015 ...) is untouched.
    //
    // 2026-12-25 BALANCE PATCH (17-character full league, ROOK): dashDmg
    // 14.2 -> 14.25 after the dash contact fix left ROOK at 44.09 %. dashDmg is
    // a steep knob on block 2026122501 (14.2 -> 44.09 %, 14.25 -> 45.73 %,
    // 14.3 -> 47.01 %, 14.6 -> 53.72 %), so only +0.05 was taken; dashCd 1.60,
    // dashWind 0, ultDmg 13.0, ultKnock 0, pw 0.9500 and growDmg 0.015 are
    // untouched. Pooled 44.09 -> 46.54 % (block 2026122501, with the other three
    // patches) and 46.64 % on the fresh block 2026122601 (see
    // work/balance-17-patch/REPORT.md).
    //
    // 2026-12-28 BALANCE PATCH (19-character full league on the CHRONOS v5 engine,
    // see work/balance-19-chronos-v5/REPORT.md):
    // dashDmg 14.35 -> 14.52 — on v5 ROOK read 46.94 % (block 2026122801) /
    // 45.00 % (block 2026122901), pooled 45.97 % (exact floor touch on block 2);
    // 14.52 brings it to ~48.4 %. dashCd 1.60, dashKnock 16, dashV0/Vmax/Pow,
    // growDmg 0.015, pw 0.9500 and CROSS SLAM are untouched.
    // 2026-12-31 REWORK (v23.5.0): CROSS SLAM = the rook's CURRENT dash blow
    // (dashDmg x (1 + growDmg x hits)) x ultMul (rookUltDmg).
    { id: 'rook', en: 'ROOK', ko: '체스 룩', icon: '♜', r: 4.6, speed: 56, pw: 0.93,
      dashCd: 1.60, dashDmg: 14.52, dashKnock: 16, dashAlign: 0.5,
      dashV0: 1.20, dashVmax: 4.5, dashPow: 2.0, dashWind: 0, dashRecover: 0.18,
      growLen: 0, growDmg: 0.015,
      ultName: 'CROSS SLAM', ultKind: 'crossslam',
      ultDur: 0.90, ultWind: 0.50, ultDmg: 14.52, ultMul: 1, ultKnock: 0, ultLinger: 0.40,   // v23.5.0: CROSS SLAM = 현재 평타(raw) x ultMul
      slamW: 4.6 },

    // 🪐 SATURN — RING SHRED / SINGULARITY (18th fighter; 2026-12-25 added,
    // 2026-12-26 SINGULARITY rework — v14: work/saturn-singularity-v14/;
    // v16: work/saturn-v16/ — separate, wider gravity reach gravR;
    // v17: work/v17-merged/ — A안: GRAV 10 -> 20 (small growth) + lower RING DPS;
    // v19: work/saturn-v19/ — 0.17 s single-hit ring rollback + gravGrow speed
    //        compensation (keeps the v17 per-second Hit Grow curve) + RING DPS retune).
    // v21.4: work/saturn-v21-4/ — the ring bite is judged on the target's EDGE
    //        (centre distance <= ringR + body.r; ringR stays 16.5) + RING DPS
    //        retuned to keep the v21.3 1v1 win rate (~50%).
    //
    // THE BODY is a warm sand-gold banded sphere (the page draws it and its
    // ring field); the engine's hitbox is the plain circle r. No weapon and no
    // spin (`omega` absent): the ring itself is the weapon.
    //
    // THE RING — RING SHRED (satTick): a ZONE, not a swing. Every living enemy
    // body (the fighter, every cell of a CLONE swarm, or a RAID brood spider)
    // whose EDGE touches the ring — centre distance <= `ringR` 16.5 u + body.r
    // (v21.4: a 5.0 u fighter is bitten up to 21.5 u, the 10.0 u SPIDER boss
    // up to 26.5 u, a CLONE cell / brood up to 16.5 + c.r) — is bitten on the
    // ring's own clock: one tick every `ringTick` 0.17 s (v19 rollback of the
    // 0.07 s multi-hit; ~5.9 bites/s; the clock carries its remainder like
    // `ultTickT`, so the 60 Hz grid averages out to 0.17 s).
    // `ringTickDmg` 0.84 raw a tick = 4.94 raw/s x globalDmg 0.6341 x pw 2.6300 =
    // 8.2 HP/s, the FIXED RING DPS the card prints (`ringDps`). Each tick is
    // booked through hurt()/hurtCell() (kind 'ringshred'), so the barrier, the
    // reflect, the weave ghost and both ultimate gauges behave exactly as
    // everywhere else. No rng is consumed.
    //
    // PASSIVE — ALWAYS-ON GRAVITY FIELD (satFieldOne, inside satTick). v16:
    // the field REACHES `gravR` 26.0 u, a separate, wider radius than the
    // 16.5 u damage ring (the ring bites inside ringR; the gravity field
    // acts on every enemy BODY inside gravR and farther than
    // a.r + e.r + `gravGap` 2.0 u). It pulls the body toward the caster at
    // `satGrav` u/s AND bends its WALK: an inward acceleration
    // `satGrav x gravBend` (100 u/s² at full falloff, 200 at the cap) is added
    // to e.vx / e.vy and the velocity is rescaled back to its own magnitude
    // (a heading change only — the walk speed never changes, like moonPull),
    // so the foe visibly curves in. Rim falloff `gravFall` 9.5 u runs inward
    // from gravR: 0 at the 26.0 u boundary, full at 16.5 u and deeper (so the
    // whole damage ring is at full strength). ghosted (weave dash), superArmor
    // (spear thrust, awakened berserker, rook dash) and pinned bodies are not
    // moved or turned; projectiles (bullets, chips, packs) are never touched.
    // Inside the minimum contact distance the pull and the bend are ZERO (no
    // wall jam, no infinite lock). A ROOK rebuilds its cardinal axis every
    // frame, so only the positional pull reaches it.
    // HIT GROW — v19: `satGrav` starts at `gravBase` 10.0 u/s and every landed
    // hit (growHit: a ring tick included) adds `gravGrow` 0.38 u/s, capped at
    // `gravMax` 20.0 u/s (GRAV 10.0 -> 20.0). gravGrow is raised from 0.15 (x2.43
    // would be 0.36; v19 takes the top of 0.35-0.38) so the per-second Hit
    // Grow stays as close to v17 (0.15 / 0.07 s) as the 0.17 s tick allows.
    //
    // ULT SPD — v14 (2026-12-26): REMOVED. `ultSpdBase` 1.00 / `ultSpdMax` 1.00
    // / `ultSpdGain` 0 and no satUltSpd multiplier anywhere: the gauge charges
    // at the ordinary x1.00 rate like every other fighter (chargeUlt and the
    // passive drip in ultStep read no Saturn factor).
    //
    // THE ULTIMATE — SINGULARITY (`ultKind 'gravity'`, replacement for
    // GRAVITY PULL). At 100 % the cast runs a fixed 1.45 s clock while the
    // saturn KEEPS WALKING (2026-12-25: never held during the cast):
    //   · wind-up `ultWind` 0.30 s: the well opens (satPull 0 -> 1);
    //   · ACCRETION `ultDur - ultWind - ultLinger`: every enemy body inside
    //     `pullR` 30 u that is not in super armor / the weaving ghost / pinned
    //     is dragged toward the centre at `pullSpd` 120 u/s and compressed to
    //     `a.r + e.r + pullHold` 0.25 u — the ring keeps shredding inside it;
    //   · SUPERNOVA (the pull's last frame): ONE radial blow, `ultDmg` 5.2 raw
    //     (kind 'ult'), on every enemy body inside `burstR` 20 u (fighter and
    //     every CLONE cell alike), plus a hard `kHold` launch outward at
    //     `ultKnock` 240 with `burstHold` 0.50 s — the wall knockback that breaks
    //     the close scrum;
    //   · LINGER `ultLinger` 0.35 s: satPull and satBurst fade 1 -> 0.
    //
    // BALANCE — `pw` 2.6300. v19 tuned in work/saturn-v19/ (REPORT.md); v21.4
    // retuned the RING DPS only (ringTickDmg) in work/saturn-v21-4/ (REPORT.md).
    // The card's RING DPS = ringDps 4.94 x globalDmg 0.6341 x pw 2.6300 = 8.2.
    // 2027-01-01 v23.6.4 (김연후 님 확정): RING DPS GROW — every landed hit (a ring
    // tick or a SUPERNOVA blow) adds ringGrow 0.0005 raw to the ring tick with
    // NO ceiling; gravMax 20.0 still caps the pull speed only.
    { id: 'saturn', en: 'SATURN', ko: '토성', icon: '🪐', r: 5.0, speed: 52, pw: 2.6300,
      growLen: 0, growDmg: 0,
      ringR: 16.5, ringTick: 0.17, ringTickDmg: 0.84, ringDps: 4.94,
      ringGrow: 0.0005,                     // v23.6.4 RING DPS GROW: 적중(링 틱·초신성 포함) 1회마다 링 틱 raw + (무제한 · gravMax 20 유지)
      gravR: 26.0, gravBase: 10.0, gravGrow: 0.38, gravMax: 20.0, gravBend: 10.0, gravFall: 9.5, gravGap: 2.0,
      ultSpdBase: 1.00, ultSpdMax: 1.00, ultSpdGain: 0,
      ultName: 'SINGULARITY', ultKind: 'gravity',
      ultDur: 1.45, ultWind: 0.30, ultDmg: 5.2, ultKnock: 240, ultLinger: 0.35,
      pullSpd: 120, pullHold: 0.25, pullR: 30, burstR: 20, burstHold: 0.50 },

    // ⏳ CHRONOS — CLOCKHAND SLASH / TIME FREEZE (19th fighter; 2026-12-28
    // sample build v3, work/chronos-sample/). No single weapon and no `omega`:
    // the page draws a deep-indigo / gold-gear sphere and the engine turns
    // TWO pocket-watch clock hands of its own (chronosTick) — a short HOUR
    // hand with a 3-loop clover filigree and a long MINUTE hand with a base
    // scroll loop chain, both thin dark steel with a bright silver edge —
    // each with its own angle, spin, reach, blow, knock and cooldown clock.
    //
    // CLOCKHAND SLASH — the hands run at the REAL 12:1 clock ratio:
    // `hrOmega` 0.80 rad/s (a 7.85 s turn) and `mnOmega` = hrOmega x 12 =
    // 9.60 rad/s (a 0.65 s turn). The minute hand is the weak chip prick
    // (mnDmg 0.80 per touch); the hour hand is the heavy blow (hrDmg 9.80),
    // so a full minute turn only nicks while one slow hour pass lands hard.
    // Each hand is a filigree silhouette built by chronosHandParts() — the
    // very parts the page paints (thin steel bars + round wire loops):
    // HOUR reaches r + hrLen + hrTip = 4.8 + 7.2 + 2.7 = 14.7 u (clover
    // half-width hrTipW 2.10, needle half-width hrW1 0.42), MINUTE reaches
    // r + mnLen + mnTip = 4.8 + 13.5 + 2.3 = 20.6 u (base scroll half-width
    // mnW0 1.45, fishtail barb half-width mnTipW 1.15). Bites
    // independently: one blow per hand per cooldown — hrCd 1.10 s (longer
    // than a slow hour pass, so it bites once per pass), mnCd 0.30 s. Every
    // landed hand feeds the ultimate gauge by `hitUlt` 0.010 on top of the
    // usual damage share (hurt() already banks d x ultGain).
    //
    // TIME FREEZE (`ultKind 'timefreeze'`, instant, 2.00 s = 120 frames): the
    // arena-wide translucent blue time field of chronosScales() — every
    // living hostile body (1v1, 2v2, FFA, the RAID boss included) and every
    // hostile projectile / swarm cell / cast / cooldown / status clock runs
    // on 0.30x its own local time, while CHRONOS runs on 1.40x and hammers
    // both hands at that speed. The cast holds the clock itself; no wind-up,
    // no damage.
    //
    // BALANCE — `pw` 1.6600 (work/chronos-sample/REPORT.md carries the v3 walk;
    // two independent seed pools read ... in 48-52 %). The card's numbers are
    // hrDmg/mnDmg x globalDmg x pw = 9.37 / 0.8 HP at rest — the card now
    // reads HOUR DMG, the hour hand's live blow, which grows (v23.4.0 block below).
    // 2026-12-31 REWORK (v23.4.0, work/20261231-v23-4-0-rework/REPORT.md):
    // HIT GROW -> HOUR DMG. Every landed hand blow — the hour hand (chronoshr)
    // or the minute hand (chronos), on a body or on a clone cell — adds
    // `hrGrow` raw to the HOUR hand's damage for the rest of the match
    // (a.hrDmgCur, seated at `hrDmg` once in clkInit, never reset; fed by
    // growHit()). The MINUTE hand is the FIXED chip prick: mnDmg 0.80, no
    // growth. The 12:1 clock, reach, cooldowns, knock, hitUlt and TIME FREEZE
    // are untouched, and `growLen: 0, growDmg: 0` stay because CHRONOS never
    // runs the generic weapon() growth path — the growth lives on the body.
    { id: 'chronos', en: 'CHRONOS', ko: '크로노스', icon: '⏳', r: 4.8, speed: 55, pw: 1.6600,
      growLen: 0, growDmg: 0,
      hrLen: 7.2, hrW0: 0.50, hrW1: 0.42, hrTip: 2.7, hrTipW: 2.10, hrDmg: 8.9, hrCd: 1.10, hrKnock: 30, hrOmega: 0.80,
      mnLen: 13.5, mnW0: 1.45, mnW1: 0.38, mnTip: 2.3, mnTipW: 1.15, mnDmg: 0.80, mnCd: 0.30, mnKnock: 8, mnOmega: 9.60,
      hrGrow: 0.05,                            // v23.4.0 HIT GROW: 적중 1회마다 시침 raw +0.05 (영구 · 리셋 없음)
      hitUlt: 0.010,
      ultName: 'TIME FREEZE', ultKind: 'timefreeze',
      ultDur: 2.00, ultWind: 0, ultSlow: 0.30, ultFast: 1.40 },

    // ⚫ IRONBALL — HAMMER THROW (20th fighter; 2026-12-31 isolated sample,
    // work/20261231-ironball-sample/). No `omega` and no `shape`: the kit is
    // its own tick (ironballTick) and its own ball state on the body.
    //   · 기본기 — 쇠사슬 끝 철구를 잡고 회전(1회전 1.00x → 5회전 1.88x 가속).
    //     무게중심(CoM)은 캐릭터 중심에서 철구 방향으로 사슬 길이의 11 %:
    //     몸은 CoM 반대편을 작게 돌고 철구는 크게 돈다(1:9 공전).
    //   · 1회전 완료마다 ult +20 % (5회전 = 100 %).
    //   · 5회전 완료 즉시 HAMMER THROW: 철구를 상대 방향으로 투척(직선·관성).
    //     벽/적중 시 튕기지 않고 정지(사슬은 바닥에 펼쳐짐), 무장 해제.
    //   · 무장 해제 중 평타·게이지 충전 불가(0 % 고정), 철구 추격 이속 x1.20,
    //     접촉 시 자동 회수 → 1회전(0 %)부터 재시작.
    // `dmg` / `ultDmg` are RAW (hurt() multiplies by globalDmg 0.6341 x pw 0.75):
    //   v23.4.0 — 회전 평타 HP 5.56 (1~5회전 고정), 기본 투척 HP 12.37 (성장 전).
    //
    // 2026-12-31 BALANCE PATCH (20-character full league on the IRONBALL v3 engine,
    // see work/20261231-ironball-balance-v3/REPORT.md):
    // basic dmg 7.10/8.48/9.86/11.24/12.62 -> 8.875/10.60/12.325/14.05/15.775
    // (HP 4.5..8.0 -> 5.63..10.00, x1.25) and ultDmg 42.58 -> 26.02 (HP 27.0 ->
    // 16.50, x0.611). On the untouched v3 numbers IRONBALL read 60.87 % (480
    // seeds/pair, 18,240 games) with a 29.8 % (BERSERKER) .. 85.0 % (HAMMER)
    // spread; this basic-heavy cut lands the pooled 20-character league at
    // ~50 % and lifts the floor to ~32 % while the ceiling falls to ~75 %.
    //
    // 2026-12-31 REWORK (v23.4.0, work/20261231-v23-4-0-rework/REPORT.md):
    //   · 회전 평타 데미지 고정 — ib.dmg 는 이제 배열이 아니라 단일 값(scalar)이라
    //     1~5회전 어느 단계에서 맞아도 같은 데미지다. 회전 속도 커브(curve), 넉백
    //     knock[], 쿨다운 cd 는 그대로 — ibStage 는 속도·게이지·넉백에만 쓰인다.
    //   · HIT GROW -> HAMMER THROW — 철구가 적중할 때마다 투척 데미지가 `ultGrow`
    //     raw 만큼 영구히 오른다 (a.ibUltDmg: ironballInit 에서 ib.ultDmg 로 한 번
    //     세팅, growHit() 이 적중마다 가산, 투척·회수로 리셋되지 않고 판 끝까지 유지).
    //     '적중' = 데미지를 실제로 부른 철구 타격 한 번 — ① 회전 스윕이 몸에 닿음,
    //     ② 회전 스윕이 클론 세포에 닿음, ③ 투척한 철구가 몸/RAID 보스에 닿음,
    //     ④ 투척한 철구가 클론 세포에 닿음 (투척은 대상당 한 번, ibHitSet).
    //     스윕도 투척도 대상이 여럿이면 각각 한 번씩 센다. 회전 평타(ib.dmg)는 고정.
    // pw 1.0000, the 5-turn curve, knock/cd/throw/align/pickup/chaseBoost and
    // the whole HAMMER THROW mechanism are untouched.
    { id: 'ironball', en: 'IRONBALL', ko: '철구', icon: '⚫', r: 4.6, speed: 54, pw: 0.7500,   // v23.6.9: v23.6.7 value restored (stun restored; v23.6.8's 0.82 reverted)
      ultName: 'HAMMER THROW', ultKind: 'ironball', ultDur: 0, ultWind: 0,
      ib: {
        len: 15.0, comK: 0.11, ballR: 2.5, links: 10,
        spinBase: 6.2832,                       // 1회전 각속도 (2π / 1.00 s)
        curve: [1.00, 1.26, 1.42, 1.55, 1.88],  // 1~5회전 속도 배율 (세계육상 데이터 기반)
        dmg: 11.7,                          // v23.4.0: 회전 평타 raw — 1~5회전 고정 (HP 5.56 @pw 0.75)
        knock: [55, 60, 66, 72, 80],            // 평타 짧은 넉백
        cd: 0.33,                                // 같은 상대 중복 히트 쿨다운 (s)
        ultDmg: 26.02,                           // 필살기 기본 raw = HP 12.37 (@pw 0.75) — HIT GROW 시작값
        ultGrow: 0.25,                            // v23.4.0 HIT GROW: 철구 적중 1회마다 투척 raw +0.25 (영구 · 리셋 없음)
        ultPush: 150, ultPushDecay: 7.0,        // v2: (예비) 감쇠 밀어내기 — 캐리를 못 하는 면역 대상용
        carryMul: 1.00, carryStun: 0.40,        // v2: 벽까지 밀어내기 — 철구 속도 그대로 불도저 캐리, 캐리 중 최소 경직 유지 (v23.6.9: v23.6.7 값 복구)
        ultStun: 1.00,                           // 투척 직격 경직: ROOK CROSS SLAM 과 같은 stunT 1.0 s (v23.6.9: v23.6.7 값 복구)
        knockDecay: 8.0,                         // 평타 밀어내기 감쇠 (≈7–10 u)
        throwSpd: 120, throwDrag: 0.55, throwMax: 1.25, throwLead: 0.08,
        alignTol: 0.1396,                       // v2: 접선 릴리스 정렬 임계각 8° (0.1396 rad)
        alignTimeout: 1.50,                     // v2: 100 % 뒤 정렬 대기 최대 1.5 s (1.88× 로 1바퀴 0.53 s 안에 정렬됨)
        pickupPad: 1.6,                         // v3: 접촉 회수 여유 — 회수 판정 d ≤ 몸 r + 철구 r + pickupPad (8.7 u). 스티어링 없음
        chainR: 0.4,                            // v23.3.2: 사슬 링 반폭(그리기 0.3875 u) — 사슬 접촉 회수 판정 d ≤ 몸 r + pickupPad + chainR (6.6 u)
        chaseBoost: 1.20                        // v3: WEAPON OUT(rest) 이속 ×1.20 유지 — 방향은 자기 진행 방향 그대로(추격 없음)
      } },

    // 🥚 EGG — 3단계 진화형 (21번째 전사, v23.7.0 정식 통합 — #04 확정 외형).
    //   omega / shape 없음 — 무기 회전 없이 eggTick() 이 직접 판정한다.
    //   1단계 EGG   : 무공격 · 스타트 위치 완전 고정 · 슈퍼아머(스턴/끌기/필살기캔슬 면역).
    //                 표준 필살기 게이지(시간 + 피격) × evoCharge1 로 진화 게이지가 차면 부화(~12초).
    //   2단계 SNAKE : 탄성 이동. 머리 접촉 물기 = ATK x 1.0 직격 + 독 스택 +1.
    //                 독 틱 = 스택 수 x ATK x poisonMul (poisonTick 마다), 스택별 poisonDur.
    //                 물기 적중마다 ATK += hitGrow. 게이지는 × evoCharge2 로 차서 용 각성(~21~22초).
    //   3단계 DRAGON: 탄성 이동. 상시 불 브레스(breathTick 주기, 적 방향 콘 판정)
    //                 = ATK x breathMul, 적중마다 ATK += breathGrow. 게이지는 max 유지.
    //   ATK 는 raw — 모든 피해는 hurt() 가 globalDmg x pw 를 곱한다 (기존 캐릭터와 동일).
    //   v23.7.2: 진화 게이지를 단계별로 분리(evoCharge1 / evoCharge2)하고 3블록 21인 풀리그
    //            (25,200판) 45~55% 기준으로 재조율했다(REPORT.md).
    { id: 'egg', en: 'EGG', ko: '알', icon: '🥚', r: 4.2, speed: 54, pw: 1.0,
      egg: {
        hp: 100,            // 최대 HP (bodyOf)
        baseAtk: 3.63,       // 시작 ATK (raw)
        hitGrow: 0.075,      // 물기 적중 1회당 ATK 상승
        breathGrow: 0.0095,  // 브레스 적중 1회당 ATK 상승
        poisonMul: 0.16,    // 독 1스택 1틱 = ATK x poisonMul (raw)
        poisonDur: 4.0,     // 독 스택 1개의 지속 시간 (s) — 스택별 도트
        poisonTick: 0.5,    // 독 틱 주기 (s)
        biteCd: 0.55,       // 물기 중복 히트 쿨다운 (s)
        breathMul: 0.51,    // 브레스 1타 = ATK x breathMul (raw)
        breathShove: 3.00,  // v23.7.5: 적중 틱마다 aim 방향 넉백(경직) KV impulse — bloodTick 6.0(레이저) 대비 약한 브레스용 값
        breathShake: 0.018, // v23.7.5: 적중 틱마다 st.shake 미세 가산 (bloodTick 0.03 보다 약하게 — 카메라 쫀득한 흔들림)
        breathTick: 0.08,   // 브레스 발사 주기 (s) — 0.07~0.10
        breathRange: 20.0,  // 브레스 사거리 (u, 중심 거리 + 적 r)
        breathExitPad: 1.5, // v23.7.7: 사거리 경계 히스테리시스(u) — 발사 중에는 breathRange + 1.5 + 적 r 까지 유지(1프레임 깜빡임 방지). 재진입 문턱은 breathRange + 적 r 그대로
        breathArc: 0.50,    // 브레스 판정 반각 (rad)
        evoCharge1: 1.38,   // v23.7.2: 1단계(알) 진화 게이지 배율 — 부화 ~12초 유지
        evoCharge2: 0.95    // v23.7.2: 2단계(뱀) 진화 게이지 배율 — 용 각성 21~22초
      } },
  ];

  var BYID = {};
  for (var _i = 0; _i < CHARS.length; _i++) BYID[CHARS[_i].id] = CHARS[_i];

  function charOf(id) { return BYID[id] || CHARS[0]; }

  /* ------------------------------------------------------------- math bits */
  function len2(x, y) { return Math.sqrt(x * x + y * y); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // angles — a wrap-safe 0..2π form and a "turn toward" that never takes the
  // long way round (the ultimate wind-ups cock the weapon behind the opponent
  // and the spear snaps onto the opponent's line with this)
  function normA(a) { a = a % TAU; return a < 0 ? a + TAU : a; }
  function angTo(cur, target, step) {
    var d = target - cur;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    if (d > step) d = step; else if (d < -step) d = -step;
    return normA(cur + d);
  }

  // squared distance from point p to segment a-b, and the closest point
  function segHit(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var l2 = dx * dx + dy * dy;
    var t = l2 > 1e-9 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    var cx = x1 + dx * t, cy = y1 + dy * t;
    var ex = px - cx, ey = py - cy;
    return { d2: ex * ex + ey * ey, x: cx, y: cy, t: t };
  }

  // distance from a point to a convex polygon (0 when inside) + closest point
  function polyDist(px, py, p) {
    var n = p.length / 2, i, inside = true, sgn = 0, best = 1e18, bx = 0, by = 0;
    for (i = 0; i < n; i++) {
      var ax = p[i * 2], ay = p[i * 2 + 1];
      var qx = p[((i + 1) % n) * 2], qy = p[((i + 1) % n) * 2 + 1];
      var cr = (qx - ax) * (py - ay) - (qy - ay) * (px - ax);
      var s = cr >= 0 ? 1 : -1;
      if (i === 0) sgn = s; else if (s !== sgn) inside = false;
      var t = segHit(px, py, ax, ay, qx, qy);
      if (t.d2 < best) { best = t.d2; bx = t.x; by = t.y; }
    }
    if (inside) return { d: 0, x: px, y: py };
    return { d: Math.sqrt(best), x: bx, y: by };
  }


  // 🔺 PYRAMID triangle hitbox (셋톡 #114): screen silhouette is an
  // equilateral triangle, half-width r*1.10, base at y+r*0.92.
  function isPyrBody(b){ return !!(b && b.boss && b.id==='pyramid'); }
  function pyrVerts(b){ var hw=b.r*1.10, by=b.y+b.r*0.92, h=hw*Math.sqrt(3);
    return [b.x,by-h, b.x-hw,by, b.x+hw,by]; }
  function pyrClosestPt(px,py,b){ return polyDist(px,py,pyrVerts(b)); }
  function pyrDistToTri(px,py,b){ return pyrClosestPt(px,py,b).d; }
  // distance from point to body surface (pyramid: triangle; else circle)
  function bodySurfDist(px,py,ent){
    if(isPyrBody(ent)) return pyrDistToTri(px,py,ent);
    return len2(ent.x-px,ent.y-py)-ent.r;
  }
  // segment vs body: returns {d,x,y} d<=hw means hit (pyramid exact-ish via edges)
  function segBodyDist(ent,x1,y1,x2,y2){
    if(!isPyrBody(ent)){ var sg=segHit(ent.x,ent.y,x1,y1,x2,y2);
      return {d:Math.sqrt(sg.d2)-ent.r,x:sg.x,y:sg.y}; }
    var v=pyrVerts(ent), best=1e18,bx=ent.x,by=ent.y;
    // if either endpoint inside triangle, distance 0
    if(pyrDistToTri(x1,y1,ent)===0||pyrDistToTri(x2,y2,ent)===0)
      return {d:0,x:x1,y:y1};
    for(var i=0;i<3;i++){ var ax=v[i*2],ay=v[i*2+1],qx=v[((i+1)%3)*2],qy=v[((i+1)%3)*2+1];
      // sample both segments densely for segment-segment distance
      for(var t=0;t<=20;t++){ var px=ax+(qx-ax)*t/20, py=ay+(qy-ay)*t/20;
        var sg2=segHit(px,py,x1,y1,x2,y2);
        if(sg2.d2<best){best=sg2.d2;bx=sg2.x;by=sg2.y;} }
      for(var t2=0;t2<=20;t2++){ var px2=x1+(x2-x1)*t2/20, py2=y1+(y2-y1)*t2/20;
        var sg3=segHit(px2,py2,ax,ay,qx,qy);
        if(sg3.d2<best){best=sg3.d2;bx=px2;by=py2;} }
    }
    return {d:Math.sqrt(best),x:bx,y:by};
  }

  // A launch direction is fully random, but never within ~19° of a wall axis.
  // In a square, a body whose path is (nearly) parallel to a wall keeps that
  // lane for the whole match — the wall can only reverse it, never turn it —
  // and two bodies in separate lanes would miss each other forever. Nothing
  // here bends a path after the launch: it only chooses where the first shot
  // goes.
  function launchAngle(rng) {
    var q = Math.floor(rng() * 4) * (Math.PI / 2);   // quadrant, uniform
    var f = 0.208 + rng() * 0.584;                   // 0.208…0.792 of the quarter
    return q + f * (Math.PI / 2);
  }

  /* --------------------------------------------------------------- bodies */
  function bodyOf(side, ch) {
    return {
      side: side, team: side, idx: side, slot: 0, ch: ch, id: ch.id, pw: ch.pw,
      x: 0, y: 0, vx: 0, vy: 0, kvx: 0, kvy: 0,
      r: ch.r + (ch.spikeBase || 0),
      hp: (ch.egg && ch.egg.hp) || 100, maxHp: (ch.egg && ch.egg.hp) || 100,
      base: ch.speed, spdBoost: 1, spdJit: 1,
      ang: 0, wep: { ang: 0, angVel: ch.omega || 0, last: -9 },
      lastContact: -9, lastContactCl: -9,
      // hammer wind-up state (unused by everyone else)
      spinT: 0, spinMul: 1, maxDmg: ch.maxDmg0 || 0, jit: 1,
      // how long this body stays in LAUNCH: while it holds, a knock impulse
      // keeps its speed instead of dying in the first three frames
      kHold: 0,
      streak: 0, hits: 0, spikes: 0,
      // 🐾 CLAW — the last frame its own 3-fanged swipe landed (kept apart from
      // the contact cooldowns: the swipe is a ranged ability, not a body touch)
      clawLast: -9,
      // 🧛 VAMPIRE — the scythe's swing clock and the ultimate's own books.
      // `swT` is -1 while the blade rests, else the seconds since the swing
      // began; `swN` numbers the swings (the cut mark every body carries is
      // compared against it, so one swing never cuts the same body twice);
      // `restA` is the calm rest angle the blade sways around; `ultPaid` is the
      // HP the PIERCING BLOOD cast really spent, and `paid` the lifetime total
      // (the beam's damage and thickness are read off `ultPaid`).
      swT: -1, swLast: -9, swN: 0, swAim: 0, swFrom: 0, swTo: 0, swZero: 0, swSign: 1,
      restA: 0, restInit: false, ultPaid: 0, paid: 0,
      // ⚔️ BERSERKER — `awake` is PASSIVE ② as the body's own state (stamped
      // every frame off the bar, read by the page for the mad eyes, the aura
      // and the runes) and `stabbed` is the one frame of the SELF IMPALE cast
      // that pays the price (see selfStabStep)
      awake: false, stabbed: false,
      // v5 — the jet's own books: `ultBeamDur` is the fire phase the price
      // bought, `ultFireOn` says the stream has opened (so the start event and
      // its sound fire once), `ultTickT` is the clock of the next multi-hit
      ultFireOn: false, ultTickT: 0, ultBeamDur: 0,
      flash: 0, hitGlow: 0, shots: 0, fireT: 0, spawnT: 0,
      // clone mitosis clock (one clock per side, kept on the living cell that
      // wears the body slot) and the cell damage it deals on contact
      splitT: 0, dmg: 0,
      // ULTIMATE charge gauge and the cast it is running (0..1 -> a cast)
      ult: 0, ultAct: 0, ultT: 0, ultDone: false, ultHits: 0, ultTick: 0,
      ultCast: 0,
      ultAim: undefined, ultBack: undefined, ultSmash: false, ultLen: 0, ultR: 0, ultOn: false,
      // 🦔 SPIKE BARRIER: the one-shot 100 % reflect shield (set at the cast,
      // cleared by the first blow that reaches the thorn or by the clock)
      barrier: false,
      // CAST HOLD — a wind-up paws the body's own motion (see holdUlt)
      ultHeld: false, ultHoldVx: 0, ultHoldVy: 0, ultHoldSpd: 0,
      // 💣 BOMBER — the throw clock (`bombCd` seconds a pack, see bombTick);
      // the packs themselves live on the state, not on the body, because they
      // outlive the body they were stuck to (see bombsStep). `blastN`/`blastD`
      // are the last detonate's pack count and raw damage, kept for the card.
      bombT: 0, blastN: 0, blastD: 0,
      // 🥊 BOXER — the punch chain (`bxC` punches landed in the current chain
      // 0..3, `bxLast` when the last one landed, `bxNext` the earliest time the
      // next may be thrown, `bxAim` its line, `bxN` counts the punches), the
      // weave dash's own books (`ultCdT` cooldown clock, `wvA` its angle,
      // `wvMode` 1 far-toward / 2 close-side, `wvSpd` velocity, `bxDodged`
      // one dodge event a cast) and the STUN an uppercut leaves (`stunT`).
      bxC: 0, bxLast: -9, bxNext: -9, bxAim: 0, bxN: 0,
      // 🥊 the finisher's COCK in flight: `bxWind` is the time left before the
      // straight is judged (0 = no cock out), `bxWtgt` the body it was thrown
      // against (kept only as a hint — the blow re-reads the line when it
      // lands). Nothing is dealt while `bxWind > 0`.
      bxWind: 0, bxWtgt: null,
      ultCdT: -1, wvA: 0, wvMode: 0, wvSpd: 0, bxDodged: false, stunT: 0, rookStunT: 0,
      // ⛓️ HOOK — the cast's own books (see hookGrabStep / hookCatch / hookSlash).
      // `pin` (above) is the engine's hold; v3's cast never pins anything (the
      // victim keeps its own feet), but a hold still can never outlive its cast.
      //   hkPhase 0 resting / 1 the head is out / 2 the head is PLANTED in a
      //            body / 3 the caster is reeling down the chain / 5 spent (linger)
      //   hkReach  how far down `hkAng` the head has flown
      //   hkDashT  how long the reel has been running
      //   hkVic    the body being held (kept here so the page can draw the
      //            chain to it, and so the hold is released with the cast)
      hkPhase: 0, hkReach: 0, hkAng: 0, hkCx: 0, hkCy: 0, hkT: 0, hkDashT: 0,
      hkVic: null, pinBy: -1,
      // ⚓ ANCHOR SLAM (sample) — the raise clock (0..1), the descent clock and
      // the line's cut length (world units, 0 until the cast cuts it)
      hkRaise: 0, hkSlamT: 0, hkSlamLenL: 0,
      hkOx: 0, hkOy: 0, hkEx: 0, hkEy: 0,
      // ⛓️ HOOK v2 — THE CHAIN ITSELF. `chn` is the Verlet chain (its `pts`
      // keep each node's current and previous position), `handA` the line the
      // fist is held on this frame (eased, so the chain never jumps around the
      // body), `chDir` the line the steel lies on while it drags, and `chLead`
      // which side of the chain the crescent is thrown to.
      chn: null, handA: 0, handInit: false, chDir: 0, chLead: 1,
      // 🐾 POISON — this BODY's own venom: one independent list of stacks, each
      // with the bites it has left (`ticks`) and its clock inside the beat (`t`).
      // A daughter cell carries its own (`venom` on the cell object), and a
      // cloned body inherits a COPY of its parent's list (see mitosisTick).
      venom: { stacks: [], n: 0 },
      // 🎲 GAMBLER — the chip throw clock, the rolled face of the running
      // cast (`diceVal` 0 when no cast), whether the activation has opened
      // (`diceOn`), and how many armed chips have landed this cast (`diceHit`)
      chipT: 0, diceVal: 0, diceOn: false, diceHit: 0,
      // 🐂 MATADOR — `cape` is the muleta's Verlet chain (hand-pinned nodes,
      // see capeStep); the EL TORO! bull's books live beside it: toroOn while
      // the bull is on the floor, toroSx/Sy the wall it broke out of, toroAng
      // the locked line, toroDist/toroLen how far it has run / the whole line,
      // toroX/Y where it is now (what the page draws and the hit test reads),
      // toroHit the cast's one enemy blow is spent, toroGraze the 10 % roll is
      // spent, toroFail whether THIS cast is the 10 % self-hit, and the OLÉ!
      // side-step's own clock (toroDodgeT / Off / A / D).
      cape: null, toroOn: false, toroFire: 0, toroAng: 0, toroSx: 0, toroSy: 0,
      toroDist: 0, toroLen: 0, toroSelfD: 0, toroX: 0, toroY: 0,
      toroHit: false, toroGraze: false, toroFail: false, toroAim: 0,
      toroDodgeT: -1, toroDodgeOff: 0, toroDodgeA: 0, toroDodgeD: 0,
      // ♜ ROOK — the ACCEL DASH's books: rkDashOn while the charge runs, its
      // direction (rkDashX/Y, one cardinal axis), distance run / the whole leg
      // to the far wall (rkDashD/L), the targets this charge has already struck
      // (rkDashHits — one blow per enemy body and per CLONE cell along the path,
      // 2026-12-22 multi-hit patch), the dash number (rkDashSeq: every target
      // this dash struck carries it in rkHitTag, so the same physical cell is
      // never billed twice by one charge and a daughter promoted into the body
      // slot keeps its own tag), the dash cooldown stamp (rkLast), the
      // post-wall standstill (rkRecover) and the dash count. The CROSS SLAM's
      // books: rkLift is the rise progress the page lifts the tower by
      // (0 -> 1, apex, drop) and rkSlam flips on the impact frame (the
      // `rookslam` event and the four-arm blow are paid exactly once, there).
      rkDashOn: false, rkDashX: 0, rkDashY: 0, rkDashD: 0, rkDashL: 0, rkDashHits: [],
      rkDashSeq: 0, rkHitTag: 0,
      rkLast: -9, rkRecover: 0, rkN: 0,
      // ♜ the locked walk axis: rkAxis 0 = x / 1 = y, rkSign ±1 — the rook's
      // own movement axis (only a dash, a knock or a wall reflection on that
      // same axis turns it; the CROSS SLAM cast never does)
      rkAxis: 0, rkSign: 1,
      // ♜ the (optional) pre-dash wind-up books — dashWind is 0 since
      // 2026-12-22, so rkWindT stays 0 and the charge starts at once
      rkWindT: 0, rkWindAxis: 0, rkWindSign: 1,
      rkLift: 0, rkSlam: false,
      // 🪐 SATURN — RING SHRED's tick clock (`satRingT`), the visual heat the
      // ring field reads (`satRingHot` 0..1), whether the ring is biting this
      // frame (`satRingOn`), the tick count (`satRingN`), `satUltSpd` (v14:
      // fixed x1.00 — the growth axis is gone, the field stays 1 for any
      // reader), the SINGULARITY well's intensity (`satPull` 0..1) and its
      // supernova flash (`satBurst` 1 -> 0), and the passive gravity field's
      // current pull speed (`satGrav` u/s, raised by growHit; `satGravOn` = it
      // moved or turned a body this frame). All of them stay inert on every
      // other fighter.
      satRingT: 0, satRingHot: 0, satRingOn: false, satRingN: 0,
      satUltSpd: (ch && ch.ultSpdBase) || 1, satPull: 0,
      satGrav: (ch && ch.gravBase) || 0, satGravOn: false, satBurst: 0,
      // ⏳ CHRONOS — the two CLOCK HANDS (see chronosTick): hrA/mnA their own
      // angles, hrVel/mnVel their own spins, hrLast/mnLast their own hit
      // stamps on the body's local clock, hrN/mnN the blows each has landed
      // (`clkInit` lazily seats the hands on the random opening facing).
      // `lt` / `ts` are the body's LOCAL TIME and time scale: lt advances by
      // dt x ts every step (ts 1.00 for everyone unless a TIME FREEZE is up —
      // 0.30 for the frozen enemies, 1.40 for the caster) and lt is bit-for-
      // bit equal to st.t in every match no freeze has touched.
      hrA: 0, mnA: 0, hrVel: (ch && ch.hrOmega) || 0, mnVel: (ch && ch.mnOmega) || 0,
      hrLast: -9, mnLast: -9, hrN: 0, mnN: 0, clkInit: false,
      // ⏳ v23.4.0 HIT GROW — 시침의 현재 데미지(raw). clkInit 에서 ch.hrDmg 로 한 번
      // 세팅하고 growHit() 가 적중마다 ch.hrGrow 를 더한다 (판 끝까지 리셋 없음).
      hrDmgCur: 0,
      lt: 0, ts: 1, _tf: false,
      // ⚫ IRONBALL — 해머던지기 상태. ibState 'held'(회전) / 'fly'(투척) /
      // 'rest'(착탄 정지). ibStage 는 완료한 회전 수(투척 전 0..4), ibRot 은
      // 현재 회전의 누적 각도, ibAng 은 철구 방향, ibPx/ibPy 는 화면에 그릴
      // 캐릭터 중심(CoM 에서 반대편으로 rc 만큼), ibBallX/Y 는 철구 중심,
      // ibBvx/ibBvy 는 투척 속도, ibHist 는 철구 궤적(각도), ibChain 은 사슬
      // 노드(월드 좌표 평탄화), ibC 는 Verlet 노드, ibHitAt 은 이 몸이 상대
      // 철구에 마지막으로 맞은 시각(st.t). 다른 전사에게는 전부 무해한 값.
      ibInit: false, ibState: 'held', ibStage: 0, ibRot: 0, ibAng: 0, ibPrev: 0, ibW: 0,
      ibPx: 0, ibPy: 0, ibComX: 0, ibComY: 0, ibBallX: 0, ibBallY: 0, ibBallR: 2.5,
      // ⚫ v23.5.2 ENTRY GUARD: true once the flying ball is inside the arena
      // (br < x/y < W/H - br). A ball thrown from OUTSIDE the wall (free spin
      // past the mat) starts false so the wall-stop test is skipped until it
      // has come back in.
      ibEntered: true,
      ibBvx: 0, ibBvy: 0, ibFlyT: 0, ibWait: 0, ibTurns: 0, ibThrows: 0, ibPicks: 0,
      ibHist: [], ibChain: [], ibC: null, ibHitAt: -9,
      ibPvx: 0, ibPvy: 0, ibPvK: 0,           // ⚫ IRONBALL 밀어내기 채널(감쇠, 벽에서 반동 없음)
      ibReady: false, ibReadyT: 0, ibPrevErr: null, ibExtra: 0,   // v2: 5회전 완료(100 %) 후 접선 정렬 대기
      ibHitSet: [], ibCarry: [],              // v2: 투척 1회당 중복 데미지 방지 + 불도저 캐리 목록
      // ⚫ v23.4.0 HIT GROW — HAMMER THROW 의 현재 데미지(raw). ironballInit 에서 ib.ultDmg 로
      // 한 번 세팅하고 growHit() 가 철구 적중마다 ib.ultGrow 를 더한다 (투척·회수로 리셋 없음).
      ibUltDmg: 0,
      // v23.5.0 11-CHARACTER REWORK — the live HIT GROW fields, seated from ch
      // at create (so a runtime override of the ch table before create is the
      // same as baking it) and never reset inside a match:
      //   poisCur      CLAW    one stack's raw poison per second (poisonDps + poisonGrow x swipes)
      //   bombHitCur   BOMBER  stick-impact raw (bombHitDmg + bombGrow x bomb hits)
      //   bombPerCur   BOMBER  one body pack blast raw (bombPer + ...)
      //   bombSplCur   BOMBER  splash raw (bombSplashDmg + ...)
      //   jackP        GAMBLER JACKPOT (face 6) chance, starts at 1/6
      //   spUltDmg     SPEAR   CRIMSON THRUST raw (ultDmg + ultGrow x hits)
      //   shUltDmg     SHOOTER MEGA LASER raw (ultDmg + ultGrow x bolt hits)
      poisCur: (ch && ch.poisonDps) || 0,
      bombHitCur: (ch && ch.bombHitDmg) || 0,
      bombPerCur: (ch && ch.bombPer) || 0,
      bombSplCur: (ch && ch.bombSplashDmg) || 0,
      jackP: (ch && ch.id === 'gambler') ? (1 / 6) : 0,
      spUltDmg: (ch && ch.id === 'spear') ? ch.ultDmg : 0,
      shUltDmg: (ch && ch.id === 'shooter') ? ch.ultDmg : 0,
      // 🥚 EGG — 3단계 진화 상태(다른 전사에게는 전부 무해한 기본값).
      // eggStage 1 알 / 2 뱀 / 3 용. eggAtk 는 현재 ATK(raw, Hit Grow 로 상승).
      // eggSx/Sy 는 1단계 고정 좌표. eggDeal/eggTime 은 단계별 실측(DPS)용 누적,
      // eggTrail 은 2·3단계 몸통(분절·리본) 을 그리기 위한 머리 궤적(월드 좌표 평탄화,
      // 오래된 점 → 최신 점). eggPois 는 독에 걸린 피격자 쪽에 붙는 스택 목록.
      eggInit: false, eggStage: (ch && ch.id === 'egg') ? 1 : 0,
      eggAtk: (ch && ch.egg) ? ch.egg.baseAtk : 0,
      eggSx: undefined, eggSy: undefined, eggAim: 0, eggBreathT: 0, eggBreathOn: false,
      eggEvo1T: -1, eggEvo2T: -1, eggHpLossEgg: 0,
      eggDeal: null, eggTime: null, eggTrail: null,
      eggBiteN: 0, eggBreathN: 0, eggBreathHit: 0, eggPoisonN: 0,
      eggPois: null,
      killed: false
    };
  }

  function create(cfg) {
    cfg = cfg || {};
    if (cfg.mode === '2v2') return create2(cfg);
    var L = charOf(cfg.L || 'sword'), R = charOf(cfg.R || 'speedy');
    var seed = (cfg.seed === undefined ? 1 : cfg.seed) >>> 0;
    var st = {
      L: L.id, R: R.id,
      seed: seed, rng: mulberry32(seed),
      t: 0, over: false, winner: -1, quiet: !!cfg.quiet,
      ev: [], b: [], clones: [], bullets: [], tEnd: 0, order: 0,
      // 🐾 POISON — the venom standing on each SIDE (index 0/1 is the side that
      // is poisoned, not the claw that poisoned it). Since 2026-12-13 the
      // stacks belong to the BODY they were cut into (`b.venom` and every
      // daughter's own `venom`), and this object is the side's summary: `n` is
      // the number of live stacks across the side (the page draws it as
      // POISON ×N, and on a single fighter it is exactly that body's count),
      // `stacks` mirrors the body-slot cell's own list (so a reader that wants
      // the fighter's stacks — every 1v1 reader — still gets them). `acc` is
      // the damage banked for the next 'poison' event so the page and the DMG
      // totals get one number every fifth of a second instead of sixty
      // per second.
      venom: [{ n: 0, stacks: [], acc: 0, emitT: 0 },
              { n: 0, stacks: [], acc: 0, emitT: 0 }],
      // 💣 the C4 packs this match has thrown: one plain list for both sides,
      // in flight and stuck alike, never colliding with each other
      bombs: [],
      // 🎲 GAMBLER — every chip on the floor, both sides in one list in throw
      // order (so the cap drops the oldest of a side first)
      chips: [],
      ultN: [0, 0], ultAt: [[], []],
      koFlash: 0, shake: 0,
      // ⛓️ HOOK — 1 while a body (or a clone cell) is in the grab's hold, so
      // the hold's own sweep only runs in the matches that have one
      hkHold: 0
    };
    var rng = st.rng;
    var A = bodyOf(0, L), B = bodyOf(1, R);
    A.x = W * 0.30; A.y = W * 0.5 + (rng() - 0.5) * W * 0.08;
    B.x = W * 0.70; B.y = W * 0.5 + (rng() - 0.5) * W * 0.08;
    // zero gravity, no magnetism: each fighter leaves in a fully random
    // direction, so the opening rush is never the same twice. The opening
    // speed is a hair off nominal (±2 %) for both fighters by the same rule:
    // in a fixed square, two bodies at exactly equal speed can settle into a
    // measuring-stick orbit that never meets, and the jitter makes the two
    // periods incommensurate so the fight always resolves on its own.
    var a0 = launchAngle(rng);
    var a1 = launchAngle(rng);
    var j0 = 0.980 + rng() * 0.040;
    var j1 = 0.980 + rng() * 0.040;
    A.vx = Math.cos(a0) * A.base * j0; A.vy = Math.sin(a0) * A.base * j0;
    B.vx = Math.cos(a1) * B.base * j1; B.vy = Math.sin(a1) * B.base * j1;
    // a body's own launch magnitude factor: the reference speed the rest of the
    // fight scales from (only speedy reads it — see keepSpeedySpeed)
    A.spdJit = j0; B.spdJit = j1;
    // ♜ ROOK enters on a CARDINAL axis (무중력 4방향 직교 이동): its random
    // opening launch is snapped to the nearest axis, magnitude kept, and that
    // axis/sign becomes its locked walk state (rkAxis 0 = x / 1 = y, rkSign).
    // No extra rng draw — only a rook's own velocity is touched.
    if (L.id === 'rook') {
      var rsA = rookSnapAxis(A.vx, A.vy); A.vx = rsA.x; A.vy = rsA.y;
      A.rkAxis = rsA.x !== 0 ? 0 : 1;
      A.rkSign = rsA.x !== 0 ? (rsA.x >= 0 ? 1 : -1) : (rsA.y >= 0 ? 1 : -1);
    }
    if (R.id === 'rook') {
      var rsB = rookSnapAxis(B.vx, B.vy); B.vx = rsB.x; B.vy = rsB.y;
      B.rkAxis = rsB.x !== 0 ? 0 : 1;
      B.rkSign = rsB.x !== 0 ? (rsB.x >= 0 ? 1 : -1) : (rsB.y >= 0 ? 1 : -1);
    }
    A.wep.ang = rng() * TAU;
    B.wep.ang = rng() * TAU + Math.PI;
    // Each fighter spins within ±1.5 % of its weapon speed. Tiny, universal,
    // and it keeps two identical weapons from locking into the same phase
    // race for the whole match.
    A.wep.angVel = (L.omega || 0) * (0.985 + rng() * 0.03);
    B.wep.angVel = (R.omega || 0) * (0.985 + rng() * 0.03);
    // the jitter is kept as a per-body factor, because a ramping weapon (the
    // hammer) recomputes its angular speed every frame from its spin state
    A.jit = L.omega ? A.wep.angVel / L.omega : 1;
    B.jit = R.omega ? B.wep.angVel / R.omega : 1;
    A.ang = A.wep.ang; B.ang = B.wep.ang;
    // 🧛 the scythe rests where its body starts facing
    if (L.swingArc) { A.restA = A.wep.ang; A.restInit = true; }
    if (R.swingArc) { B.restA = B.wep.ang; B.restInit = true; }
    // a clone starts as ONE cell: its contact damage is the swarm's damage at
    // one cell, and the mitosis clock starts at zero
    if (L.id === 'clone') A.dmg = cellDmg(L, 1);
    if (R.id === 'clone') B.dmg = cellDmg(R, 1);
    st.b = [A, B];
    st.mode = '1v1'; st.fighters = st.b;
    return st;
  }

  /* ============================================================ 2v2 TEAM ====
     Phase 1 (2026-12-26) — the SAME engine, the SAME 1v1 physics and stats:
     four bodies in the same 65 x 65 arena. idx 0,1 = team 0 (BLACK),
     idx 2,3 = team 1 (SILVER). In 2v2 `side` IS the fighter index (0..3), so
     every per-side structure (st.b[], ultN[], ultAt[], venom[], clones[].side,
     cloneCells(side), hpTotal(side), chargeUlt(side) ...) is per fighter with
     no second physics anywhere. `team` (0/1) decides who may hurt whom:
     hostile(a, b) = a.team !== b.team.  Every body's opponent is
     foeOf(st, a) — the nearest living hostile body (ties -> lower idx, and it
     never draws from st.rng). The 1v1 path never enters this code. */
  function create2(cfg) {
    var Ls = cfg.L || ['sword', 'hammer'], Rs = cfg.R || ['speedy', 'dagger'];
    var ids = [Ls[0], Ls[1], Rs[0], Rs[1]];
    var seed = (cfg.seed === undefined ? 1 : cfg.seed) >>> 0;
    var st = {
      mode: '2v2', L: charOf(ids[0]).id, R: charOf(ids[2]).id,
      seed: seed, rng: mulberry32(seed),
      t: 0, over: false, winner: -1, quiet: !!cfg.quiet,
      ev: [], b: [], clones: [], bullets: [], tEnd: 0, order: 3,
      venom: [{ n: 0, stacks: [], acc: 0, emitT: 0 }, { n: 0, stacks: [], acc: 0, emitT: 0 },
              { n: 0, stacks: [], acc: 0, emitT: 0 }, { n: 0, stacks: [], acc: 0, emitT: 0 }],
      bombs: [], chips: [],
      ultN: [0, 0, 0, 0], ultAt: [[], [], [], []],
      koFlash: 0, shake: 0, hkHold: 0
    };
    var rng = st.rng, i;
    var F = [];
    for (i = 0; i < 4; i++) {
      var b = bodyOf(i, charOf(ids[i]));
      b.team = i < 2 ? 0 : 1; b.idx = i; b.slot = i & 1;
      F.push(b);
    }
    // spawn (mode layer): team 0 in the left lane, team 1 in the right lane,
    // slots mirrored top / bottom — the same 65 x 65 arena
    var spX = [W * 0.28, W * 0.28, W * 0.72, W * 0.72];
    var spY = [W * 0.34, W * 0.66, W * 0.34, W * 0.66];
    for (i = 0; i < 4; i++) { F[i].x = spX[i]; F[i].y = spY[i] + (rng() - 0.5) * W * 0.06; }
    // the opening launch: the 1v1 create() rules, once per fighter in idx order
    var angs = [];
    for (i = 0; i < 4; i++) angs.push(launchAngle(rng));
    for (i = 0; i < 4; i++) {
      var j = 0.980 + rng() * 0.040;
      F[i].vx = Math.cos(angs[i]) * F[i].base * j; F[i].vy = Math.sin(angs[i]) * F[i].base * j;
      F[i].spdJit = j;
      if (F[i].id === 'rook') {
        var rs = rookSnapAxis(F[i].vx, F[i].vy);
        F[i].vx = rs.x; F[i].vy = rs.y;
        F[i].rkAxis = rs.x !== 0 ? 0 : 1;
        F[i].rkSign = rs.x !== 0 ? (rs.x >= 0 ? 1 : -1) : (rs.y >= 0 ? 1 : -1);
      }
    }
    for (i = 0; i < 4; i++) F[i].wep.ang = rng() * TAU + (F[i].team ? Math.PI : 0);
    for (i = 0; i < 4; i++) F[i].wep.angVel = (F[i].ch.omega || 0) * (0.985 + rng() * 0.03);
    for (i = 0; i < 4; i++) {
      F[i].jit = F[i].ch.omega ? F[i].wep.angVel / F[i].ch.omega : 1;
      F[i].ang = F[i].wep.ang;
      if (F[i].ch.swingArc) { F[i].restA = F[i].wep.ang; F[i].restInit = true; }
      if (F[i].id === 'clone') F[i].dmg = cellDmg(F[i].ch, 1);
    }
    st.b = F; st.fighters = st.b;
    return st;
  }

  // the one opponent of a body (1v1: the other side, exactly as before;
  // 2v2: the nearest living hostile body, ties -> lower fighter index)
  function foeOf(st, a) {
    if (st.fighters.length === 2) return st.b[1 - a.side];
    var best = null, bd = Infinity, alt = null, ad = Infinity, F = st.fighters, i;
    for (i = 0; i < F.length; i++) {
      var f = F[i];
      if (f === a || f.team === a.team) continue;
      var dx = f.x - a.x, dy = f.y - a.y, d2 = dx * dx + dy * dy;
      if (f.hp > 0) { if (d2 < bd - 1e-9) { bd = d2; best = f; } }
      else if (d2 < ad - 1e-9) { ad = d2; alt = f; }
    }
    // like the 1v1 lookup (st.b[1 - side]) the fallback is the nearest hostile
    // body even when it is already down: the ending step still finishes its calls
    return best || alt;
  }

  // ♟️ v20 — MULTI-FIGHTER TARGET LIST (2v2 / FREE-FOR-ALL: st.fighters.length
  // > 2). Nine single-target skills used to build their hit list from the one
  // opponent `o` (+ enemy CLONE cells). In a multi-fighter match every living
  // hostile body in st.fighters is a target too: this appends them
  // (f !== a && !f.dead && f.hp > 0 && f.team !== a.team) to `cand`, after `o`
  // and before the CLONE cells (the caller's own clone loop follows).
  // In 1v1 (st.fighters.length === 2) it does nothing at all, so the old
  // single-target list stays bit-for-bit identical. No rng, no state change.
  function foePushAll(st, a, o, cand) {
    if (!(st.fighters.length > 2)) return cand;
    var F = st.fighters, i;
    for (i = 0; i < F.length; i++) {
      var f = F[i];
      if (f === a || f === o || f.dead || !(f.hp > 0) || f.team === a.team) continue;
      cand.push(f);
    }
    return cand;
  }

  function teamHp(st, team) {
    var t = 0, F = st.fighters, i;
    for (i = 0; i < F.length; i++) if (F[i].team === team) t += hpTotal(st, i);
    return t;
  }

  function teamAlive(st, team) {
    var F = st.fighters, i;
    for (i = 0; i < F.length; i++) if (F[i].team === team && F[i].hp > 0) return true;
    return false;
  }

  // Mode-only damage scale (createMulti({dmgMul}), values live in sim.json).
  // 1v1/2v2 states never carry it, so those paths multiply by exactly 1.
  // Applied once at the booking points (hurt / hurtCell / biteBody); self
  // prices paid straight off the bar (blood pay, self-impale) are HP
  // percentages and stay unscaled.
  function dmgScale(st) {
    return (st && st.multi && isFinite(st.dmgMul) && st.dmgMul > 0) ? st.dmgMul : 1;
  }

  /* --------------------------------------------------------------- damage */
  function pushEv(st, o) { if (!st.quiet) st.ev.push(o); }

  /* ------------------------------------------------------- spike barrier */
  // One blow meets a live SPIKE BARRIER: the shield breaks here, the thorn is
  // untouched, and the blow's own HP value `d` lands on the attacker in full.
  // A clone cell that bumped the barrier is booked like a cell hit (its own
  // pool), a body like a body, and the exchange feeds both ultimate gauges
  // exactly as a normal blow would — nothing about the gauge is free.
  function barrierBack(st, atk, vic, d, x, y) {
    vic.barrier = false;                       // one answer per cast
    vic.flash = 1; vic.hitGlow = 1;
    endUlt(st, vic);                           // the shield IS the cast: it ends here
    pushEv(st, { k: 'reflect', x: (x || vic.x), y: (y || vic.y), d: d,
                 s: vic.side, v: atk.side, c: 'thorn', bar: 1 });
    if (atk.id === 'clone' && atk !== st.b[atk.side]) {
      // hurtCell books the gauge for both sides itself
      hurtCell(st, atk, d / dmgScale(st), atk.x, atk.y, vic.side, 'reflect', 'thorn');
      return;
    }
    chargeUlt(st, vic.side, d * STATS.ultTake);
    chargeUlt(st, atk.side, d * STATS.ultGain);
    atk.hp -= d;                               // the full blow comes home
    atk.flash = 1; atk.hitGlow = 1;
    if (atk.id === 'spear') atk.streak = 0;
    st.shake = Math.min(1.2, st.shake + 0.45);
  }

  /* ------------------------------------------------- bloodlust & the drain
     🧛 ONE reading of the vampire's two rules, used by every path that deals
     its damage (a scythe blow on a body, the same blow on a swarm cell, the
     WITCH HUNTER crescent). Nothing here reads the opponent: the multiplier
     comes from the vampire's OWN bar.

       vampMul  — Bloodlust. 1.0x at a full bar, rising to bloodMax (1.65x) as
                  the bar empties (bloodCurve 1 = straight line in missing HP).
                  It multiplies the DAMAGE of every hit AND the share of that
                  damage the drain returns, which is the character's whole
                  comeback: a nearly dead vampire that lands a cut drinks its
                  way back in.
       vampHeal — the drain itself: `lifesteal` of the HP the blow actually
                  took (the same number hurt() booked), times the Bloodlust
                  multiplier, times the ultimate's own boost while WITCH HUNTER
                  is up, never above its own maxHp. It also fades out late
                  (healFadeAt 45 s -> nothing by 60 s) so regen can never turn
                  the 76 s cap into a stalemate.
     `d` on the event is the HP that came back, and x/y is the body it came
     from, so the page can fly the blood orbs along that line. */
  function vampLow(a) {
    var mx = a.maxHp || 100;
    if (!(mx > 0)) return 0;
    return clamp(1 - a.hp / mx, 0, 1);
  }

  function vampMul(a) {
    var ch = a.ch;
    if (!ch || !ch.bloodMax) return 1;
    return 1 + (ch.bloodMax - 1) * Math.pow(vampLow(a), ch.bloodCurve === undefined ? 1 : ch.bloodCurve);
  }

  function vampHeal(st, a, d, x, y) {
    var ch = a ? a.ch : null;
    if (!ch || !ch.lifesteal || !(d > 0) || !isFinite(d) || !(a.hp > 0)) return 0;
    var fade = 1;
    if (ch.healFadeAt) {
      fade = 1 - clamp((st.t - ch.healFadeAt) / (ch.healFadeDur || 15), 0, 1);
    }
    var ul = (a.ultAct > 0 && ch.ultLifesteal) ? ch.ultLifesteal : 1;
    // the drain EFFICIENCY follows Bloodlust too, but only a part of it: the
    // damage already carries the full vampMul, and the two compounded 1:1 would
    // hand a dying vampire more HP per blow than the blow takes (measured 114 %
    // of the damage dealt at 1 HP), which turned every fight into a 60 s grind.
    // bloodDrain shares how much of the multiplier rides on the heal.
    var eff = 1 + (vampMul(a) - 1) * (ch.bloodDrain === undefined ? 0.35 : ch.bloodDrain);
    var heal = d * ch.lifesteal * eff * ul * fade;
    // OVERHEAL — every other healer in this file stops at the body's own bar.
    // The vampire's drain does not (ch.overheal): the HP it drinks piles up
    // ABOVE 100, which is the resource its ultimate spends. No ceiling, only
    // the guard that a statement like this must never hand out a NaN/inf.
    if (!ch.overheal) {
      var room = (a.maxHp || 100) - a.hp;
      if (!(room > 0)) return 0;
      if (heal > room) heal = room;
    }
    if (!(heal > 0) || !isFinite(heal)) return 0;
    a.hp += heal;
    a.drank = (a.drank || 0) + heal;         // lifetime total (probes / card)
    pushEv(st, { k: 'drain', x: x === undefined ? a.x : x, y: y === undefined ? a.y : y,
                 tx: a.x, ty: a.y, s: a.side, d: heal });
    return heal;
  }

  /* 🧛 PIERCING BLOOD — the ONE reading of the ultimate's price and of what that
     price buys. Both are read from the body's OWN bar, so the card, the probe
     and the cast can never disagree about them (the user: "소모체력은 현재 체력의
     20프로 ... 소모한 체력에 비례한 데미지로").

       bloodCost — 20 % of the HP the vampire is holding at the cast (overheal
                   included: 150 HP spends 30, 20 HP spends 4), clipped so the
                   price can never take the last `ultHpFloor` (1.0) HP. A body
                   already at or under the floor pays nothing.
       bloodDmg  — `ultDmgPerHp` (1.25) HP of damage for every 1 HP spent — no
                   Bloodlust, no growth, no opponent in the formula: the beam is
                   exactly as strong as the blood that paid for it, which is why
                   overheal is worth hoarding and a nearly dead vampire fires a
                   nearly harmless stream. This is the NOMINAL worth of the
                   price; since v6 the stream collects it as ticks, so the card
                   and the bloodbeam event use `bloodTotal` (the one that adds
                   up to what the pour really takes). */
  function bloodCost(b) {
    var ch = b ? b.ch : null;
    if (!ch || ch.ultKind !== 'blood') return 0;
    var pct = ch.ultHpCostPct === undefined ? 0.20 : ch.ultHpCostPct;
    var keep = ch.ultHpFloor === undefined ? 1.0 : ch.ultHpFloor;
    var cost = b.hp * pct;
    if (cost > b.hp - keep) cost = b.hp - keep;
    if (!(cost > 0) || !isFinite(cost)) return 0;
    return cost;
  }

  function bloodDmg(b, cost) {
    var ch = b ? b.ch : null;
    if (!ch) return 0;
    var per = ch.ultDmgPerHp === undefined ? 1.25 : ch.ultDmgPerHp;
    var c = cost === undefined ? bloodCost(b) : cost;
    if (!(c > 0) || !isFinite(c)) return 0;
    return c * per;
  }

  /* 🧛 WHAT THE POUR REALLY TAKES (v6) — the fire phase holds `dur` seconds of
     `ultTick`-spaced hits at `bloodTickDmg` each, so the cast's own worth is
     `floor(dur / ultTick)` x that bite (21 x 1.50 = 31.5 HP for the 20 HP price
     at 100 HP, 32 x 1.50 = 48.0 for the overhealed 30). This is the number the
     card shows and the one the bloodbeam event carries, so a longer pour reads
     as more blood spent instead of the old flat 1.25 per HP that no longer
     matches what the bar loses. */
  function bloodTotal(ch, cost) {
    if (!ch) return 0;
    var dur = bloodBeamDur(ch, cost);
    var tick = ch.ultTick === undefined ? 0.07 : ch.ultTick;
    var bite = bloodTickDmg(ch);
    if (!(dur > 0) || !(tick > 0) || !(bite > 0)) return 0;
    var n = Math.floor(dur / tick + 1e-9);
    if (n < 1) n = 1;
    return n * bite;
  }

  /* how much BLOOD the stream is carrying, as one number 1.0 = a 100 HP bar's
     own 20 HP price. Since v5 this is NO LONGER the beam's thickness (the
     stream is one fixed thin jet, `ultBeam`): it is the size of the CHARGE bead
     the page compresses before the cast, which is the one place the price is
     still allowed to read as size. Clamped both ways — 0.45 so a weak cast is
     still a bead, 1.8 so a hoarded bar cannot swallow the body. */
  function bloodPower(b, cost) {
    var ch = b ? b.ch : null;
    if (!ch) return 1;
    var c = (cost === undefined) ? (b.ultPaid ? b.ultPaid : bloodCost(b)) : cost;
    if (!(c > 0) || !isFinite(c)) return 0.45;
    var ref = ch.ultCostRef === undefined ? 20 : ch.ultCostRef;
    return clamp(c / ref, 0.45, 1.8);
  }

  /* 🧛 THE STREAM'S TWO NEW DIALS (v5) — what the price buys is TIME, not width
     (the user: "레이저 굵기를 바꾸기 보다 지속시간이 줄어드는 느낌").

       bloodBeamDur — the fire phase in seconds: `ultDurPerHp` (0.075 s) for
                      every 1 HP the cast spent, held inside 0.30..2.40 s. So a
                      100 HP bar (cost 20) pours a FULL 1.50 s, a dying 20 HP
                      body (cost 4) spurts 0.30 s, and an overhealed 150 HP body
                      (cost 30) runs 2.25 s.
       bloodTickDmg — the SAME blow for every tick of every cast. v6 pins it
                      with `ultTickDmg` (1.50 HP): the window doubled, so the
                      bite is trimmed to stop the payout doubling with it. With
                      no `ultTickDmg` on the char it falls back to
                      `ultDmgPerHp` x `ultTick` / `ultDurPerHp`, the v5 reading
                      that keeps a constant damage per HP spent — that fallback
                      is what a new blood fighter inherits. */
  function bloodBeamDur(ch, cost) {
    var per = (ch && ch.ultDurPerHp !== undefined) ? ch.ultDurPerHp : 0.075;
    var lo = (ch && ch.ultDurMin !== undefined) ? ch.ultDurMin : 0.30;
    var hi = (ch && ch.ultDurMax !== undefined) ? ch.ultDurMax : 2.40;
    if (!(cost > 0) || !isFinite(cost)) return lo;
    return clamp(cost * per, lo, hi);
  }

  function bloodTickDmg(ch) {
    if (!ch) return 0;
    if (ch.ultTickDmg !== undefined && isFinite(ch.ultTickDmg) && ch.ultTickDmg > 0) {
      return ch.ultTickDmg;
    }
    var per = ch.ultDmgPerHp === undefined ? 1.25 : ch.ultDmgPerHp;
    var tick = ch.ultTick === undefined ? 0.07 : ch.ultTick;
    var perHp = ch.ultDurPerHp === undefined ? 0.075 : ch.ultDurPerHp;
    if (!(perHp > 0) || !(tick > 0)) return 0;
    return per * tick / perHp;
  }

  // the price itself, paid once at the cast frame: the bar drops, the page
  // throws the spent blood out of the body, and `ultPaid` keeps the amount so
  // the beam's damage and the card stay tied to the blood that was really paid
  function payBlood(st, a) {
    var cost = bloodCost(a);
    a.ultPaid = cost;
    if (!(cost > 0)) return 0;
    a.hp -= cost;
    a.paid = (a.paid || 0) + cost;
    pushEv(st, { k: 'bloodpay', x: a.x, y: a.y, s: a.side, c: a.id, d: cost });
    return cost;
  }

  /* ⚔️ BERSERKER — the two passives and the price of SELF IMPALE, each with ONE
     reading so the swing, the walk, the cast, the card and the page can never
     disagree.

       berserkLow    — the MISSING share of the bar, 0 at full to 1 at nothing
                       (the mirror of vampLow: the vampire reads what it has
                       lost to get STRONGER, and so does this one).
       berserkMul    — that share over one ceiling: 1 + (max - 1) x low. Every
                       multiplier in the kit is this shape, so all three of them
                       are 1.00x on a full bar and their own ceiling at 0 HP,
                       with no cliff and no divergence anywhere between.
       berserkRage   — the damage ceiling (rageDmgMax 1.75) x the awakening
                       ceiling (awakeDmgMax 1.40) while awake
       berserkAtk    — the swing-clock ceiling (rageAtkMax 1.45) x the awakening
                       ceiling (awakeAtkMax 4.0) while awake — 0.36 s a swing
       berserkSpdM   — the walking ceiling (rageSpdMax 1.18)
       berserkAwake  — PASSIVE ②'s condition, read off the bar alone:
                       hp > 0 and hp <= awakeAt (20)
       selfStabCost  — 20 % of the HP held at the stab frame, clipped so the
                       point can never take the last ultHpFloor (1 HP).

     The awake ceilings read `a.awake` — the flag berserkTick stamps at the top
     of every step, BEFORE the sword or the card is read — so the cliff happens
     on one frame and every reader (the sweep, the card's DMG, the page) sees
     the same number. */
  function berserkLow(a) {
    var mx = a ? (a.maxHp || 100) : 100;
    if (!(mx > 0)) return 0;
    return clamp(1 - a.hp / mx, 0, 1);
  }

  function berserkMul(a, key) {
    var ch = a ? a.ch : null;
    var mx = ch ? ch[key] : 0;
    if (!(mx > 1) || !isFinite(mx)) return 1;
    return 1 + (mx - 1) * berserkLow(a);
  }

  // the awakening cliff: one flat ceiling, only while `awake` (never divided by
  // the bar, so HP 21 and HP 20 are different characters)
  function berserkAwakeMul(a, key) {
    var ch = a ? a.ch : null;
    var mx = ch ? ch[key] : 0;
    if (!a || !a.awake || !(mx > 1) || !isFinite(mx)) return 1;
    return mx;
  }

  function berserkRage(a) {
    return berserkMul(a, 'rageDmgMax') * berserkAwakeMul(a, 'awakeDmgMax');
  }
  function berserkAtk(a) {
    return berserkMul(a, 'rageAtkMax') * berserkAwakeMul(a, 'awakeAtkMax');
  }
  function berserkSpdM(a) { return berserkMul(a, 'rageSpdMax'); }

  function berserkAwake(a) {
    var ch = a ? a.ch : null;
    if (!ch || !(ch.awakeAt > 0)) return false;
    return a.hp > 0 && a.hp <= ch.awakeAt;
  }

  function selfStabCost(b) {
    var ch = b ? b.ch : null;
    if (!ch || ch.ultKind !== 'selfstab') return 0;
    var pct = ch.ultHpCostPct === undefined ? 0.20 : ch.ultHpCostPct;
    var keep = ch.ultHpFloor === undefined ? 1.0 : ch.ultHpFloor;
    var cost = b.hp * pct;
    if (cost > b.hp - keep) cost = b.hp - keep;
    if (!(cost > 0) || !isFinite(cost)) return 0;
    return cost;
  }

  /* ⚔️ THE WALK — Blood Fury's speed ceiling, restored the way the speedy's is:
     the body's own magnitude is never below base x berserkSpdM(). A collision,
     a wall and the moon's fall all still decide the DIRECTION exactly as they
     always did; this only puts back the speed the fighter has earned by being
     hurt. Every other fighter has no rageSpdMax, so this returns at once. */
  function berserkSpeed(b) {
    var ch = b ? b.ch : null;
    if (!ch || !(ch.rageSpdMax > 1)) return;
    var want = b.base * berserkSpdM(b);
    var s = len2(b.vx, b.vy);
    if (!(s > 0) || s >= want) return;
    var f = want / s;
    b.vx *= f; b.vy *= f;
  }

  /* ⚔️ LAST STAND — PASSIVE ② as movement: an AWAKENED berserker only wants the
     opponent. Every frame the body turns toward the nearest enemy body — a
     clone's daughter counts as one, exactly as it does for the scythe and the
     jet — at chaseRate rad/s, and its speed is held at chaseSpd x base. A wall
     bounce or a knock therefore no longer decides where it ends up: it comes
     around and runs the foe down (the user: "벽 튕김 중에도 상대 방향으로 방향
     전환/가속 보정이 강하게"). Nothing here fires for any other fighter, and the
     cast owns the body while it runs (a planted self-impale is not steered).

     2026-12-15 — the user asked for the SWARM's rule, not a slow arc ("분열체처럼
     즉시 상대 방향으로 꺾여 달라붙어 추격", 0.1 s 이내). One steering rate alone
     cannot do a 180° in 0.10 s at 42 rad/s (π/42 = 0.075 s is only the ANGLE;
     the old body still travelled its old way while it turned). So the velocity
     VECTOR is blended toward the foe's line every frame as well — `chaseSnap`
     34 /s leaves 3.5 % of the error after 0.10 s whatever the angle was — and
     the magnitude is floored at chaseSpd x base. Knockback the body is carrying
     is bled at `chaseKnockDamp` 8 /s on the same frame, so a hammer launch or a
     wall bounce is turned into the chase instead of carrying it away: the sword
     is already coming back around before the body has crossed the arena. */
  function berserkChase(st, a, o, dt) {
    var ch = a ? a.ch : null;
    if (!ch || !(ch.awakeAt > 0)) return;
    if (!a.awake) return;
    if (a.ultAct > 0) return;                 // its own cast owns the body
    var tgt = bloodTarget(st, a, o);          // the nearest living enemy BODY
    if (!tgt) return;
    var want = Math.atan2(tgt.y - a.y, tgt.x - a.x);
    var s = len2(a.vx, a.vy);
    var cur = s > 1e-6 ? Math.atan2(a.vy, a.vx) : want;
    var ang = angTo(cur, want, (ch.chaseRate || 42) * dt);
    // the vector blend on top of the turn: even a body flung backwards is on
    // the foe's line in a couple of frames, not after a lazy orbit
    var f = 1 - Math.exp(-(ch.chaseSnap || 34) * dt);
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var dx = Math.cos(want), dy = Math.sin(want);
    ux += (dx - ux) * f; uy += (dy - uy) * f;
    var ul = len2(ux, uy);
    if (ul > 1e-6) { ux /= ul; uy /= ul; } else { ux = dx; uy = dy; }
    // WALL SLIDE — a body pressed into a wall does not keep throwing itself at
    // it: the outward share of the chase is dropped and the rest runs along the
    // wall. Without this the awakened fighter ground every frame against a wall
    // it was cornering its foe into (8 bounces a second, the wall's own sample
    // each time); It still reaches a foe behind it — the wall bounce turns it
    // and the next frame's chase takes over.
    var marg = a.r + 0.8;
    var pushed = false;
    if (a.x <= marg && ux < 0) { ux = 0; pushed = true; }
    if (a.x >= W - marg && ux > 0) { ux = 0; pushed = true; }
    if (a.y <= marg && uy < 0) { uy = 0; pushed = true; }
    if (a.y >= H - marg && uy > 0) { uy = 0; pushed = true; }
    if (pushed) {
      var pl = len2(ux, uy);
      if (pl > 1e-6) { ux /= pl; uy /= pl; } else { ux = dx; uy = dy; }
    }
    // a thrown body stops being thrown: the knock it is carrying is bled fast
    // so the chase owns the line, not whatever hit it last
    var kd = 1 - Math.min(1, (ch.chaseKnockDamp || 8) * dt);
    a.kvx *= kd; a.kvy *= kd;
    var floor = a.base * (ch.chaseSpd || 1.55);
    if (s < floor) s = floor;
    a.vx = ux * s;
    a.vy = uy * s;
  }

  // the state itself, stamped once per frame: `awake` is the body's own truth
  // and every reader (the page's face, aura and runes, the chase above) takes it
  // from here instead of re-deriving a threshold of its own
  function berserkTick(st, a) {
    var ch = a ? a.ch : null;
    if (!ch || !(ch.awakeAt > 0)) return;
    var was = a.awake;
    a.awake = berserkAwake(a);
    if (a.awake && !was) {
      pushEv(st, { k: 'awake', x: a.x, y: a.y, s: a.side, c: a.id,
                   d: a.hp, hp: a.hp });
    }
  }

  function hurt(st, atk, vic, amount, x, y, kind, isReflect, noDrain) {
    if (st.over) return;
    // 🧹 v17.1 — 2v2 only: a blow that reaches an already-DOWNED main body is
    // ignored whole (no damage, no THORN reflect, no gauge, no drain). In 1v1
    // the match ends at KO so this never fires; st.fighters.length === 2 here.
    if (st.fighters.length > 2 && vic === st.fighters[vic.side] && !(vic.hp > 0)) return;
    // MULTI (createMulti): a body already out of the match takes no further
    // blows, and teammates never damage each other (아군 오사 없음). A blow
    // whose attacker IS the victim (self prices booked through hurt) still
    // lands. 1v1/2v2 states never set st.multi, so this block is skipped
    // there and those paths are frame-for-frame the old ones.
    if (st.multi) {
      if (!vic || vic.hp <= 0) return;
      if (atk && atk !== vic && atk.team === vic.team) return;
      // 🕷️ RAID: the spider is untouchable while it drops on its thread
      // (teleport telegraphs); st.boss exists only in a boss match
      if (vic.boss && st.boss && st.boss.invuln > 0) return;
    }
    // 🥊 WEAVE DASH — for the length of the weave the boxer is a GHOST: every
    // blow that reaches it passes straight through (no damage, no gauge, no
    // hit event — the dodge event is the only trace, once per cast).
    // ONE EXCEPTION (2026-12-16, the user's rule): a thorn's REFLECT (kind
    // 'reflect') is the spike's own answer, not a blow arriving from outside —
    // it lands through the weave as DAMAGE only (hurt() never knocks; the
    // caller's knock is already refused by knockImmune → the dash line stays
    // whole). Poison ticks need no gate here: biteBody books them directly.
    if (ghosted(vic) && kind !== 'reflect') {
      if (!vic.bxDodged) {
        vic.bxDodged = true;
        pushEv(st, { k: 'dodge', x: vic.x, y: vic.y, s: vic.side, v: atk.side, c: atk.id, d: 0 });
      }
      return;
    }
    // damage = the attacker's own base stat x its own hit-driven growth x a
    // fixed global scale. No clock, no match phase, no opponent in the formula.
    var mul = STATS.globalDmg * (atk.pw === undefined ? 1 : atk.pw);
    var d = amount * mul * dmgScale(st);
    // 🧛 BLOOD THIN — the vampire's body is lighter than the roster's: every
    // blow that reaches it lands `frail` times as hard. It is what pays for the
    // drain: a fighter that heals 42 % of what it deals AND takes 100 % would
    // simply out-last everybody (measured: every match ran to 60 s), while a
    // frailer one trades bar-for-bar and reads as a real duel. Nothing else in
    // the table has the field, so every other fighter runs this line and moves
    // on.
    if (vic.ch && vic.ch.frail) d *= vic.ch.frail;
    // 🕷️ RAID: a web-bound fighter takes +20% (focus-fire window)
    if (vic.webT > 0 && st.boss) d *= st.boss.cfg.webVuln;
    // 🕷️ RAID shell: burst kits (hammer/dagger ults into a giant body) are
    // capped per blow so party composition does not decide the raid alone
    if (vic.boss && st.boss && st.boss.cfg.hitCap > 0 && d > st.boss.cfg.hitCap) d = st.boss.cfg.hitCap;
    // 🌑 HOLLOW MOON shield approximation: a blow whose hit point lands on a
    // gear tooth (phase 2) / orbiting debris rock (phase 1) is mostly
    // eaten; only the gaps bill full. Hit points at the core centre skip it.
    if (vic.boss && st.boss && st.boss.kind === 'hollowmoon' && x !== undefined) {
      var hdx = x - vic.x, hdy = y - vic.y, hd = len2(hdx, hdy);
      if (hd > 2.5) {
        var hang = Math.atan2(hdy, hdx), hmul = 1, hi2;
        if (st.boss.phase >= 2) {
          if (hmToothAt(st.boss, hang)) hmul = 0.35;
        } else {
          for (hi2 = 0; hi2 < st.boss.debris.length; hi2++) {
            var hdb = st.boss.debris[hi2];
            if (hdb.state === 'orbit' && Math.abs(hmAngDiff(hang, hdb.ang)) < 0.26) { hmul = 0.75; break; }
          }
        }
        d *= hmul;
      }
    }
    if (!(d > 0) || !isFinite(d)) return;
    // SPIKE BARRIER — the thorn's ultimate shield eats the FIRST blow whole
    // (any blow: a blade, a bump, a swarm bite, a bolt, an enemy ultimate) and
    // sends 100 % of it straight back at whoever threw it. The thorn takes 0,
    // the barrier breaks on that blow, and a reflected blow never feeds a
    // barrier of its own (a mirror cast cannot ping-pong).
    if (vic.barrier && !isReflect) {
      barrierBack(st, atk, vic, d, x, y);
      return;
    }
    // a clone's daughter cell is a cell, not a fighter: whatever reached it
    // through this path (a thorn's reflect, an enemy cell) books as a cell hit
    if (vic.id === 'clone' && vic !== st.b[vic.side]) {
      hurtCell(st, vic, d / dmgScale(st), x, y, atk.side, kind, atk.id);
      return;
    }
    vic.hp -= d;
    vic.flash = 1; vic.hitGlow = 1;
    // 🧛 THE DRAIN — a vampire heals off the HP its own blow just took, read
    // from the very number booked above (so a card, the bar and the drain can
    // never disagree). Only the vampire's own stat line carries `lifesteal`,
    // so every other fighter in the table runs this line and leaves. The
    // PIERCING BLOOD ray calls this with noDrain: the laser deals damage and
    // nothing else (see bloodBeamStep).
    if (atk.ch && atk.ch.lifesteal && !noDrain) vampHeal(st, atk, d, x, y);
    // the ultimate gauge is fed by the exchange itself, on both sides
    chargeUlt(st, atk.side, d * STATS.ultGain);
    chargeUlt(st, vic.side, d * STATS.ultTake);
    if (atk.side === 0 ? vic === st.b[1] : vic === st.b[0]) { /* always true for mains */ }
    if (vic.id === 'spear' && !isReflect) vic.streak = 0;
    // the attacker's own growth is NOT applied here: every landed hit — on a
    // main body or on a clone cell — goes through growHit() at the hit site,
    // so both paths grow exactly the same way
    if (vic.id === 'thorn') {
      // a hit taken sharpens the spikes: the share this ball sends back grows
      // with every hit it eats, and stays grown for the rest of the match
      vic.spikes = vic.spikes + 1;                        // no ceiling
      if (!isReflect && vic.ch.reflect > 0) {
        var rf = (kind === 'contact' || kind === 'clone') ? 0.55 : 1.0;
        var pct = vic.ch.reflect + vic.spikes * (vic.ch.reflectGrow || 0);   // grows forever
        hurt(st, vic, atk, amount * pct * rf, x, y, 'reflect', true);
      }
    }
    pushEv(st, { k: kind, x: x, y: y, d: d, s: atk.side, v: vic.side, c: atk.id });
    if (kind === 'hammer' || kind === 'ko') st.shake = Math.min(1.2, st.shake + 0.45);
    else st.shake = Math.min(1.2, st.shake + 0.06);
  }

  /* --------------------------------------------------------- hit growth
     ONE place for what a LANDED HIT does to the one who landed it. Since the
     clone has no main body any more, every blade, bolt and ability that reaches
     it ends up in hurtCell() — and that path used to skip the attacker's own
     growth, so a spear's combo and a hammer's MAX never moved in a whole match
     against a swarm (the bottom card sat still: "데미지도 안오르네"). A cell is
     a hit like any other: it feeds the same growth, once per hit.

     Growth is per HIT, and a swing can still only land on ONE cell (the weapon
     loop returns on the first cell it touches), so a swarm does not multiply
     the growth rate — it only makes the swing more likely to connect. */
  function growHit(a) {
    var ch = a.ch;
    a.hits++;
    if (a.id === 'spear') a.streak++;          // COMBO — +streakPct damage each
    // 🪐 SATURN — HIT GROW: every landed hit (a ring tick included)
    // raises the passive gravity field's pull speed by `gravGrow` u/s,
    // capped at `gravMax` (no-op for every other fighter).
    if (a.id === 'saturn' && ch.gravGrow) {
      var satCap = ch.gravMax === undefined ? (ch.gravBase || 0) : ch.gravMax;
      var satG0 = a.satGrav === undefined ? (ch.gravBase || 0) : a.satGrav;
      a.satGrav = Math.min(satCap, satG0 + ch.gravGrow);
    }
    // 🪐 SATURN — v23.6.4 RING DPS GROW: every landed hit (a ring tick and a
    // SUPERNOVA blow alike) raises the ring tick's raw damage by `ringGrow`,
    // with NO ceiling (gravMax still caps the pull at 20.0 u/s only).
    if (a.id === 'saturn' && ch.ringGrow) {
      var satR0 = a.satRingDmgCur === undefined
        ? (ch.ringTickDmg === undefined ? (ch.ringDps || 0) * (ch.ringTick === undefined ? 0.17 : ch.ringTick) : ch.ringTickDmg)
        : a.satRingDmgCur;
      var satRN = satR0 + ch.ringGrow;
      if (isFinite(satRN)) a.satRingDmgCur = satRN;
    }
    // ⛓️ HOOK — v23.6.4 ULT GROW: every landed scythe blow (the basic sweep —
    // growHit) adds `hkUltGrow` raw to the ANCHOR SLAM blow for the rest of the
    // match (a.hkUltCur, seated at ch.ultDmg once, never reset).
    if (a.id === 'hook' && ch.hkUltGrow) {
      var hk0 = a.hkUltCur === undefined ? (ch.ultDmg || 0) : a.hkUltCur;
      var hkN = hk0 + ch.hkUltGrow;
      if (isFinite(hkN)) a.hkUltCur = hkN;
    }
    // ⏳ CHRONOS — HIT GROW (v23.4.0): every landed hand blow — the hour hand
    // (chronoshr) or the minute hand (chronos), on a body or on a clone cell —
    // adds `hrGrow` raw to the HOUR hand's damage for the rest of the match.
    // a.hrDmgCur is seated once in chronosTick's clkInit and never reset; the
    // minute hand's mnDmg stays fixed (no growth).
    if (a.id === 'chronos' && ch.hrGrow) {
      a.hrDmgCur = (a.hrDmgCur === undefined ? ch.hrDmg : a.hrDmgCur) + ch.hrGrow;
    }
    // ⚫ IRONBALL — HIT GROW (v23.4.0): every landed iron ball blow — a turning
    // sweep on a body or a clone cell, or the thrown ball's impact on a body,
    // a RAID boss or a clone cell (once per victim a throw, ibHitSet) — adds
    // `ultGrow` raw to HAMMER THROW for the rest of the match. a.ibUltDmg is
    // seated once in ironballInit and is NOT reset by a throw or a pickup. The
    // turning blow itself stays the fixed ib.dmg.
    if (a.id === 'ironball' && ch.ib && ch.ib.ultGrow) {
      a.ibUltDmg = (a.ibUltDmg === undefined ? ch.ib.ultDmg : a.ibUltDmg) + ch.ib.ultGrow;
    }
    // 💣 BOMBER (v23.5.0) — every landed bomb blow (stick impact / detonation
    // victim) adds bombGrow raw to all three bomb numbers, for good.
    if (a.id === 'bomber' && ch.bombGrow) {
      a.bombHitCur += ch.bombGrow; a.bombPerCur += ch.bombGrow; a.bombSplCur += ch.bombGrow;
    }
    // 🐾 CLAW (v23.5.0) — ONLY this function is called from the swipe (clawSwipe);
    // a poison tick (biteBody) and the TOXIC BURST blow never call growHit, so
    // the poison can only grow on a landed swipe.
    if (a.id === 'claw' && ch.poisonGrow) {
      a.poisCur += ch.poisonGrow;
    }
    // 🎲 GAMBLER (v23.5.0) — every landed chip hit raises the JACKPOT chance.
    if (a.id === 'gambler' && ch.jackpotGrow) {
      a.jackP = Math.min(ch.jackpotMax === undefined ? 1 : ch.jackpotMax, a.jackP + ch.jackpotGrow);
    }
    // 🔱 SPEAR (v23.5.0) — every landed hit banks CRIMSON THRUST damage, never reset.
    if (a.id === 'spear' && ch.ultGrow) {
      a.spUltDmg += ch.ultGrow;
    }
    // 🔫 SHOOTER (v23.5.0) — every landed bolt banks MEGA LASER damage, never reset.
    if (a.id === 'shooter' && ch.ultGrow) {
      a.shUltDmg += ch.ultGrow;
    }
    if (ch.spinRamp) {
      // HAMMER — the ceiling grows for good and the wind-up starts over from
      // the rested spin, exactly as it does on a blow to a main body
      a.maxDmg *= 1 + ch.growMax;
      a.spinT = 0;
      a.spinMul = 1;
      a.wep.angVel = ch.omega * a.jit;
    }
  }

  // 🗡️ DAGGERS — the blades themselves wind up with every blow that lands: the
  // swing cooldown already shrinks by growCd a hit, and the SPIN grows by
  // growSpin a hit on top of it, capped at growSpinMax (3.0x the rested turn).
  // One reading of the rule for every place that has to hand the blades back:
  // weapon() every frame, and endUlt() when SPINNING SLASH finishes.
  function spinGrow(a) {
    var ch = a.ch;
    if (!ch || !ch.growSpin) return 1;
    return Math.min(ch.growSpinMax || 1, 1 + ch.growSpin * a.hits);
  }

  /* ------------------------------------------------------------- ⛓️ HOOK
     THE GRAB (`ultKind 'grab'`). One cast, three beats: the charge aims the
     held scythe down the line, the hook flies out along it, and the body it
     catches is THROWN that same instant — flipped over the caster's shoulder
     into the wall at its BACK, where it is slammed. v2.1 (2026-12-18) dropped
     the haul that used to drag the body to the caster's own hand first (the
     user: 「잡자마자 바로 등 뒤 벽으로 던지게」), so the throw starts from the
     very point the hook caught it. The user's rules for who the grab may move
     (2026-12-17):
       · a WEAVING BOXER is a ghost — the hook passes through it (no damage, no
         grab): the same rule every other blow follows (ghosted)
       · SUPER ARMOR — a body that refuses to be moved (a lunging CRIMSON
         THRUST, an awakened BERSERKER) takes the catch's own blow and keeps
         its ground: no pull, no wall, no stun
       · a clone CELL is not a body to haul: it takes the catch's blow
       · a live SPIKE BARRIER eats the grab whole (the ordinary barrier rule)
       · everyone else is grabbed and thrown — from its own feet, at once.
     A held body is `pin`ned (the engine's own hold: moveBody() leaves it where
     it is put), and the hold is released by endUlt(), by the caster's death and
     by hookPinSweep() — a fighter can never be left standing frozen.          */

  /* ⛓️ THE CHAIN ITSELF (v2) — a multi-joint body, simulated on the fighter.
     `chn.pts[0]` is the fist, `pts[links]` the blade's joint, and every node
     keeps its current and previous position, so the links carry INERTIA:

       · VERLET — each free node moves by its own last step (damped), so a hand
         that walks drags the chain behind it, a turn makes the tail swing wide
         of the hand, and a swing whips the whole length through the arc.
       · CONSTRAINTS — every neighbouring pair is pulled back to `seg` (half the
         error each, four to five passes), so the chain is a chain: it never
         stretches and never collapses, and the bow left by the hand's motion
         stays in the picture as the sway of a real chain.
       · THE DRAG — while the body only walks (no swing, no cast) a share of the
         body's own motion (`chainDrag`) is taken out of every node, so the whole
         chain leans BEHIND the walk and follows: 「이동 중 뒤로 질질 끌려다니는」
         as the user asked. The fist is also held at the rim AWAY from the
         motion (behind the back at a standstill), so the scythe is never laid
         out in front like a lance.
       · THE STEEL — while a move owns the chain (a swing, the grab's charge,
         the flight) the far node is PINNED on the move's own radius and line:
         the blade sits exactly where hookSweep() tested the steel, so the
         physics moves the LINKS while the hitbox stays the drawn arc. */
  // ⛓️ THE CHAIN'S OWN REACH — the chain GROWS with every landed scythe blow
  // (2026-12-18 v3, the user: 「때릴때마다 사거리가 늘어나고」). `len` is the
  // rested reach (14.6 u) and `growLen` is what one landed blow adds (0.90 u),
  // read off the same `a.hits` the blade's damage grows with, so the ONE number
  // here feeds the drawn chain, the blade's radius, the trigger's reach and the
  // bottom card's TIP figure — nothing can disagree about how long the chain is.
  // The ceiling is `lenMax` (29 u): a fight's worth of growth, never a chain that
  // wraps the whole floor.
  function hookLen(b) {
    var ch = b.ch;
    var base = ch.len || 14.6;
    var grown = base + (ch.growLen || 0) * (b.hits || 0);
    var cap = ch.lenMax === undefined ? grown : ch.lenMax;
    return Math.min(cap, grown);
  }

  // ⛓️ v23.5.0 — CHAIN PULL (ANCHOR SLAM) damage is proportional to the chain's
  // CURRENT reach: hookLen(a) runs 14.6 -> lenMax 29.0 with growLen x hits, and
  // the blow scales with it (ch.ultDmg is the raw AT the rested len 14.6).
  function hookUltDmg(a) {
    var ch = a.ch;
    var baseLen = ch.len || 14.6;
    // v23.6.4 ULT GROW — the slam's raw at the rested reach (a.hkUltCur, seated
    // at ch.ultDmg and raised by every landed hit through growHit, no ceiling),
    // still scaled by the chain's CURRENT reach (hookLen, capped at lenMax 29.0).
    var u0 = a.hkUltCur === undefined ? (ch.ultDmg || 0) : a.hkUltCur;
    if (!isFinite(u0)) u0 = ch.ultDmg || 0;
    var d = u0 * hookLen(a) / baseLen;
    return isFinite(d) ? d : 0;
  }

  function hookChainLen(b) {
    var ch = b.ch;
    var s = ch.shape || {};
    var L = hookLen(b);
    var HBL = s.bladeLen || 4.8;
    return Math.max(2.0, L - HBL * 0.62);
  }

  function hookChainInit(b, N, seg) {
    var dirx = Math.cos(b.ang || 0), diry = Math.sin(b.ang || 0);
    var ax = b.x - dirx * b.r * 0.85, ay = b.y - diry * b.r * 0.85;
    var pts = [], i;
    for (i = 0; i <= N; i++) {
      var x = ax - dirx * seg * i, y = ay - diry * seg * i;
      pts.push({ x: x, y: y, px: x, py: y });
    }
    b.chn = { n: N, seg: seg, pts: pts };
    if (!b.handInit) { b.handA = normA((b.ang || 0) + Math.PI); b.handInit = true; }
  }

  function hookChainStep(st, b, dt) {
    var ch = b.ch;
    if (!ch || ch.id !== 'hook') return;
    var s = ch.shape || {};
    var N = Math.max(2, s.links || 8);
    var L = hookChainLen(b);
    // SLACK — the links are a hair longer than the straight line to the blade
    // (12 %), so a chain pinned at both ends still has room to BOW. A taut
    // chain would be a straight rod: it is the slack that lets the links whip
    // and overshoot through a swing, and it is zeroed visually by nothing —
    // the joint itself stays exactly where the steel is tested.
    var slack = (s.chainSlack === undefined ? 0.12 : s.chainSlack);
    var seg = (L * (1 + slack)) / N;
    if (!b.chn || b.chn.n !== N) hookChainInit(b, N, seg);
    else if (Math.abs(b.chn.seg - seg) > 1e-6) b.chn.seg = seg;   // ⛓️ the chain GREW a
    //   blow (hookLen): the joints keep the places they had and the links relax
    //   into the new, longer chain — a re-init here would snap the chain straight
    //   on every hit of the growth passive
    var pts = b.chn.pts;
    var swinging = (b.swT >= 0);
    // ⚓ ANCHOR SLAM (sample, v5): the cast never dwells in phase 1 any more
    // (the line is cut and paid on the cast frame itself), so the engine's own
    // free chain runs from phase 2 on — the page paints the planted chain and
    // scythe from the anchor event for the whole 후딜.
    var grabbing = (b.ultAct > 0 && (b.hkPhase | 0) === 1 && ch.ultKind === 'grab');
    var aiming = (b.ultAct > 0 && (b.hkPhase | 0) === 0 && ch.ultKind === 'grab');   // v4: unreachable — kept so the chain code reads the same
    var owned = swinging || grabbing || aiming;

    // the line the fist is held on: the move's own angle, else the way the
    // chain should hang (behind the walk, behind the back at a standstill)
    var want;
    if (swinging) want = b.wep.ang;
    else if (grabbing) want = b.hkAng;
    else if (aiming) want = b.ultAim === undefined ? b.wep.ang : b.ultAim;
    else {
      var sp0 = len2(b.vx, b.vy);
      want = sp0 > 5 ? Math.atan2(-b.vy, -b.vx) : normA((b.ang || 0) + Math.PI);
      want = normA(want + 0.16 * Math.sin(st.t * 1.7 + b.side * 2.3));
    }
    if (!b.handInit) { b.handA = want; b.handInit = true; }
    // ⛓️ THE FIST IS THE SWING'S ANGLE WHILE IT CUTS — no easing here: the
    // anchor and the pinned steel then sit exactly `L` apart (the chain's own
    // length), so the links whip through the arc without ever being stretched.
    // Everywhere else the hand eases (a walk dragging the chain around the
    // body, a charge raising it), which leaves slack the links are free to
    // bow through.
    if (swinging) b.handA = b.wep.ang;
    else b.handA = angTo(b.handA, want, (owned ? 22 : 9) * dt);
    var ax = b.x + Math.cos(b.handA) * b.r * 0.85;
    var ay = b.y + Math.sin(b.handA) * b.r * 0.85;

    // the far end, while a move owns it: the very point the steel is tested at
    var ex = 0, ey = 0, pinAng = 0;
    if (owned) {
      pinAng = grabbing ? b.hkAng : (aiming ? want : b.wep.ang);
      // ⚓ the slam pins the far joint where the chain has reached this frame
      var reachLen = grabbing ? Math.max(2.0, b.hkReach || 0) : L;
      ex = b.x + Math.cos(pinAng) * (b.r * 0.85 + reachLen);
      ey = b.y + Math.sin(pinAng) * (b.r * 0.85 + reachLen);
    }

    // ── integrate the free nodes (Verlet)
    var damp = swinging ? (s.chainDampSwing === undefined ? 0.985 : s.chainDampSwing)
                        : (s.chainDamp === undefined ? 0.955 : s.chainDamp);
    var drag = (s.chainDrag === undefined ? 0.16 : s.chainDrag);
    var spd = len2(b.vx, b.vy);
    var i, p;
    for (i = 1; i < N; i++) {
      p = pts[i];
      var vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp;
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy;
      if (!owned && spd > 3) {
        var f = drag * (0.35 + 0.65 * (i / N));
        p.x -= b.vx * dt * f;
        p.y -= b.vy * dt * f;
      }
    }
    pts[0].x = ax; pts[0].y = ay; pts[0].px = ax; pts[0].py = ay;
    if (owned) {
      pts[N].px = pts[N].x; pts[N].py = pts[N].y;
      pts[N].x = ex; pts[N].y = ey;
    }

    // ── relax the links: the fist never moves, the steel never moves while a
    //    move owns it, every other node splits the error with its neighbour
    var iters = owned ? 24 : 10;
    for (var it = 0; it < iters; it++) {
      pts[0].x = ax; pts[0].y = ay;
      if (owned) { pts[N].x = ex; pts[N].y = ey; }
      for (i = 1; i <= N; i++) {
        var a = pts[i - 1], c = pts[i];
        var dx = c.x - a.x, dy = c.y - a.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
        var k = ((d - seg) / d) * 0.5;
        var mvx = dx * k, mvy = dy * k;
        if (i - 1 === 0) { c.x -= mvx * 2; c.y -= mvy * 2; }
        else if (i === N && owned) { a.x += mvx * 2; a.y += mvy * 2; }
        else { a.x += mvx; a.y += mvy; c.x -= mvx; c.y -= mvy; }
      }
    }
    // the blade's own line while it drags: the last link's direction
    b.chDir = owned ? pinAng : Math.atan2(pts[N].y - pts[N - 1].y, pts[N].x - pts[N - 1].x);
  }

  /* ⛓️ THE SWING (v2) — the vampire's pattern in a chain hand. The body faces
     the nearest enemy body (a swarm's daughter counts), the chain drags behind
     the walk, and the moment anything stands inside the chain's reach and `cd`
     has passed since the last swing STARTED, the hook cocks the chain back over
     `swingWind` and throws ONE arc of `swingArc` through the target in
     `swingDur`. Every enemy body the steel passes over is cut once per swing
     (`ent.hkCut` holds the swing number), tested against the same
     wepParts()/partDist() the page paints. The chain's own node physics is in
     hookChainStep(); the blade's joint during the arc is the swing's own
     radius, so the steel that bites and the steel that is drawn are one. */
  function hookSwing(st, a, o, dt) {
    var ch = a.ch;
    if (!ch || a.id !== 'hook') return;
    if (!(ch.swingArc > 0)) return;
    if (a.hp <= 0) return;
    if (a.pin && !(a.webT > 0)) return;                         // held by another hook's grab
    if (a.stunT > 0) return;                   // 🥊 stunned by the boxer's uppercut
    if (a.ultAct > 0) return;                  // the grab owns the body
    if (!a.restInit) { a.restA = a.ang; a.restInit = true; }
    var wind = ch.swingWind === undefined ? 0.11 : ch.swingWind;
    var dur = ch.swingDur === undefined ? 0.17 : ch.swingDur;

    if (a.swT >= 0) {
      a.swT += dt;
      var t = a.swT;
      a.ang = a.swAim;
      if (t < wind) {
        var f0 = wind > 0 ? t / wind : 1;
        a.wep.ang = lerpA(a.swZero, a.swFrom, 1 - (1 - f0) * (1 - f0));
      } else if (t < wind + dur) {
        var g = (t - wind) / dur;
        var e = 1 - Math.pow(1 - g, 3);          // a whip: fast, then settling
        var prev = a.wep.ang;
        // the arc is thrown along its own arm (swFrom + sign x swingArc,
        // unwrapped), never eased the short way round: a swing wider than a
        // half turn must keep its own direction
        a.wep.ang = normA(a.swFrom + a.swSign * ch.swingArc * e);
        hookSweep(st, a, o, prev, a.wep.ang);
        if (g >= 1) a.swT = -1;
      } else {
        a.swT = -1;
      }
      if (a.swT >= 0) return;                  // mid-swing: no rest pose yet
    }

    // REST POSE — the body keeps facing the nearest enemy body while the chain
    // is dragged behind it (the chain's own node physics holds the shape; the
    // weapon angle is only the body's line).
    var face = clawNear(st, a, o);
    var tgt = face ? Math.atan2(face.y - a.y, face.x - a.x)
                   : (len2(a.vx, a.vy) > 6 ? Math.atan2(a.vy, a.vx) : a.restA);
    a.restA = angTo(a.restA, tgt, 3.4 * dt);
    a.ang = a.restA;
    a.wep.ang = a.restA;
    a.wep.angVel = 0;

    // TRIGGER — anything inside the chain's reach, once `cd` has passed
    if (a.lt - a.swLast < (ch.cd || 0.4)) return;
    var reach = a.r + hookLen(a) * (ch.swingReach === undefined ? 1.0 : ch.swingReach);
    var pick = vampPick(st, a, o, reach);
    if (!pick) return;
    a.swLast = a.lt; a.swT = 0; a.swN = (a.swN || 0) + 1;
    a.swAim = Math.atan2(pick.y - a.y, pick.x - a.x);
    a.swSign = (a.swN & 1) ? 1 : -1;
    a.chLead = a.swSign;
    a.swZero = a.wep.ang;
    var half = ch.swingArc * 0.5;
    a.swFrom = normA(a.swAim - a.swSign * half);
    a.swTo = normA(a.swFrom + a.swSign * ch.swingArc);
    pushEv(st, { k: 'hookswing', x: a.x, y: a.y, s: a.side, c: 'hook',
                 a: a.swAim, a0: a.swFrom, a1: a.swTo, d: reach, dir: a.swSign,
                 r: a.r + hookLen(a), tx: pick.x, ty: pick.y,
                 wind: wind, dur: dur, arc: ch.swingArc });
  }

  // ⛓️ v23.5.0 — distance from a body to one CHAIN LINK capsule (the `link`
  // part wepParts emits: segment x1,y1 -> x2,y2, radius r). Same shape the page
  // draws, d <= 0 means the link touches the body.
  function linkBodyDist(part, ent) {
    if (!isPyrBody(ent)) {
      var s = segHit(ent.x, ent.y, part.x1, part.y1, part.x2, part.y2);
      return { d: Math.sqrt(s.d2) - part.r - ent.r, x: s.x, y: s.y };
    }
    var v = pyrVerts(ent), best = 1e18, bx = ent.x, by = ent.y, i, t;
    for (i = 0; i < 3; i++) {
      var ax = v[i * 2], ay = v[i * 2 + 1], qx = v[((i + 1) % 3) * 2], qy = v[((i + 1) % 3) * 2 + 1];
      for (t = 0; t <= 16; t++) {
        var px = ax + (qx - ax) * t / 16, py = ay + (qy - ay) * t / 16;
        var hs = segHit(px, py, part.x1, part.y1, part.x2, part.y2);
        var dd = Math.sqrt(hs.d2) - part.r;
        if (dd < best) { best = dd; bx = px; by = py; }
      }
    }
    return { d: best, x: bx, y: by };
  }

  // ONE SWING's cutting pass — the blade walks from a0 to a1 in ~0.10 rad
  // samples and every enemy body it is drawn over is cut once (`ent.hkCut`
  // holds the swing number; the hook's own mark, so a mirror match's two
  // fighters and a vampire's scythe can never spend each other's cuts).
  // v23.5.0 — the CHAIN LINKS bite too (약한 데미지, chainPct x base): per sample
  // the BLADE is tested first and wins when both touch (더 큰 쪽 1회 판정), and
  // ent.hkCut still allows only ONE hit per body per swing.
  function hookSweep(st, a, o, a0, a1) {
    var ch = a.ch;
    var base = ch.dmg * (1 + (ch.growDmg || 0) * a.hits);
    var chainPct = (ch.chainPct === undefined) ? 0 : ch.chainPct;
    var span = a1 - a0;
    while (span > Math.PI) span -= TAU;
    while (span < -Math.PI) span += TAU;
    var n = Math.max(1, Math.ceil(Math.abs(span) / 0.10));
    var cand = [];
    if (o && o.hp > 0) cand.push(o);
    foePushAll(st, a, o, cand);   // ♟️ v20 — 2v2 / FFA: every living hostile body
    for (var i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
      cand.push(c);
    }
    var kn = ch.knock || 0;
    for (var s = 0; s <= n; s++) {
      var ang = normA(a0 + span * (s / n));
      var parts = wepParts(a, ang);
      if (!parts.length) continue;
      for (var j = 0; j < cand.length; j++) {
        var ent = cand[j];
        if (ent.hkCut === a.swN || ent.dead || !(ent.hp > 0)) continue;
        var hit = null, linkHit = null;
        for (var k = 0; k < parts.length; k++) {
          if (parts[k].t === 'link') {
            if (!linkHit) { var hl = linkBodyDist(parts[k], ent); if (hl.d <= 0) linkHit = hl; }
            continue;                          // v23.5.0: links bite weakly (below)
          }
          var h = partBodyDist(parts[k], ent);
          if (h.d <= 0) { hit = h; break; }
        }
        if (!hit && !linkHit) continue;
        if (ghosted(ent)) continue;            // 🥊 the weaving boxer is a ghost
        ent.hkCut = a.swN;                     // one cut per body per swing
        // v23.5.0 — 더 큰 쪽 1회 판정: the blade (full base) wins whenever it touches
        // at this sample; only a pure chain-link touch takes the weak chainPct blow.
        var isChain = !hit;
        var swBase = isChain ? base * chainPct : base;
        var swKn = isChain ? kn * chainPct : kn;
        var hx = hit ? hit.x : linkHit.x, hy = hit ? hit.y : linkHit.y;
        var ux = ent.x - a.x, uy = ent.y - a.y;
        var ul = len2(ux, uy) || 1;
        ux /= ul; uy /= ul;
        var evN0 = st.ev.length;
        if (ent.ch && ent.ch.id === 'clone') {
          hurtCell(st, ent, swBase * STATS.globalDmg * a.pw, hx, hy, a.side, 'hook', a.id);
          ent.kvx += ux * swKn * 0.8; ent.kvy += uy * swKn * 0.8;
        } else {
          hurt(st, a, ent, swBase, hx, hy, 'hook', false);
          if (!knockImmune(ent)) { ent.kvx += ux * swKn; ent.kvy += uy * swKn; }
        }
        // v23.5.0 — 사슬 몸통 적중 표식 (hc: 1) — 낫 날 적중(hc 없음)과 구분한다 (별도 타격음/연출용).
        // (a popped clone cell pushes a 'pop' right after its chip, so scan everything pushed here)
        if (isChain) {
          for (var ei = evN0; ei < st.ev.length; ei++) {
            var lev = st.ev[ei];
            if (lev.k === 'hook' || (lev.k === 'chip' && lev.c === 'hook')) lev.hc = 1;
          }
        }
        growHit(a);
        a.wep.last = a.lt;
        if (a.hp <= 0) return;
      }
    }
  }


  // 🛡️ SUPER ARMOR — the states in which a body refuses to be MOVED by an
  // outside hand. Two exist in this build and both are the body's own feet:
  //   · the spear in its CRIMSON THRUST lunge (a knock-immune line)
  //   · the berserker past its awakening, whose rage plants it (the user's own
  //     example on 2026-12-17: "광전사 각성 ... 넉백/경직 면역 상태")
  // Only the hook's grab reads this, so no other fight changes.
  function superArmor(b) {
    if (!b || !(b.hp > 0)) return false;
    if (b.id === 'spear' && b.ultAct > 0 && b.ultT >= ((b.ch && b.ch.ultWind) || 0)) return true;
    if (b.id === 'berserker' && b.awake) return true;
    // ♜ ROOK — the ACCEL DASH charge is super-armored like the spear's lunge
    // (2026-12-22, the user: 「아 그리고 평타 돌진중일땐 슈퍼아머도 추가」):
    // HOOK's grab / anchor slam give it the blow only — no plant, no reel, no
    // stun, no launch.
    if (b.id === 'rook' && b.rkDashOn) return true;
    // 🥚 EGG 1단계 — 알은 스턴·끌어당김·필살기 캔슬에 면역(슈퍼아머). 피해만 받는다.
    if (b.id === 'egg' && b.eggStage < 2) return true;
    return false;
  }

  // the enemy body the cast aims at: the fighter, or the nearest living swarm
  // cell (the claw's rule — a cell is a body for every aim in the roster)
  function hookPick(st, a, o) {
    var best = null, bd = 0, i;
    if (o && o.hp > 0) { best = o; bd = len2(o.x - a.x, o.y - a.y); }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0)) continue;
      var cd = len2(c.x - a.x, c.y - a.y);
      if (!best || cd < bd) { best = c; bd = cd; }
    }
    return best;
  }

  // where a line from (x,y) along `ang` meets the arena wall: the distance, the
  // point, and the wall's own INWARD normal (the slam bounces along it)
  function hookWall(x, y, ang) {
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var tx = 1e9, ty = 1e9, nx = 0, ny = 0;
    if (ux > 1e-9) { tx = (W - x) / ux; nx = -1; }
    else if (ux < -1e-9) { tx = (0 - x) / ux; nx = 1; }
    if (uy > 1e-9) { ty = (H - y) / uy; ny = -1; }
    else if (uy < -1e-9) { ty = (0 - y) / uy; ny = 1; }
    if (ty < tx) { tx = ty; nx = 0; }   // the Y wall answers first
    else { ny = 0; }                    // the X wall answers first
    return { d: Math.max(0, tx), x: x + ux * tx, y: y + uy * tx, nx: nx, ny: ny };
  }

  // ONE blow of the grab on whatever it caught. A clone cell is a cell and books
  // through hurtCell with the value hurt() would have multiplied; a body goes
  // through hurt() so the gauges, the barrier and the reflect all see it.
  function hookBlow(st, a, v, raw, x, y, kind) {
    if (!v || v.dead || !(v.hp > 0)) return;
    var ch = a.ch;
    if (v.ch && v.ch.id === 'clone') {
      var amt = raw * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw);
      hurtCell(st, v, amt, x, y, a.side, kind, a.id, kind === 'ult');
      return;
    }
    hurt(st, a, v, raw, x, y, kind, false);
  }

  // THE PLANT — the hook reached a body. The rules above decide what it gets.
  // v3 (2026-12-18): a body that can be moved is PLANTED (a small blow) and the
  // caster is reeled in down the taut chain for the big slash; a body that
  // cannot is left exactly where it stands.
  function hookCatch(st, a, v, x, y) {
    var ch = a.ch;
    // 🦔 a live SPIKE BARRIER answers the cast itself (its first blow is its
    // whole rule), so the shield is spent by the plant and nothing follows
    if (v.barrier && !superArmor(v)) {
      hookBlow(st, a, v, hookUltDmg(a), x, y, 'ult');
      pushEv(st, { k: 'hookblock', x: x, y: y, s: a.side, v: v.side, c: a.id });
      a.hkPhase = 5;
      a.ultAct = Math.min(a.ultAct, ch.ultLinger || 0.14);
      return;
    }
    // 🛡️ SUPER ARMOR — the plant's blow lands, the ground does not move: no
    // reel, no stun, no launch (the user's step-② rule)
    if (superArmor(v)) {
      hookBlow(st, a, v, ch.hkGrabDmg || 4, x, y, 'hook');
      pushEv(st, { k: 'hookarmor', x: x, y: y, s: a.side, v: v.side, c: a.id });
      a.hkPhase = 5;
      a.ultAct = Math.min(a.ultAct, ch.ultLinger || 0.14);
      return;
    }
    // ② THE PLANT — the steel goes into the body and stays there: the plant's
    // own blow is paid now (the small number), and the head keeps following the
    // body it is stuck in for `hkPlant` while the chain goes taut.
    a.hkVic = v;
    a.hkCx = v.x; a.hkCy = v.y; a.hkT = 0; a.hkDashT = 0;
    a.hkPhase = 2;
    hookBlow(st, a, v, ch.hkGrabDmg || 4, x, y, 'hook');
    // 🧬 a CLONE CELL is not a body to chase: the plant is all it gets (its own
    // daughter/leader rule), exactly as a super-armored body does
    if (v.ch && v.ch.id === 'clone') {
      a.hkVic = null;
      a.hkPhase = 5;
      a.ultAct = Math.min(a.ultAct, ch.ultLinger || 0.14);
      pushEv(st, { k: 'hookcatch', x: x, y: y, s: a.side, v: v.side, c: a.id, cell: 1 });
      return;
    }
    // the reel and the slash can never be cut short by the cast's clock
    a.ultAct = Math.max(a.ultAct, (ch.hkPlant || 0.10) + 0.55 +
                                 (ch.hkSlashDur || 0.30) + (ch.ultLinger || 0.14));
    pushEv(st, { k: 'hookcatch', x: x, y: y, s: a.side, v: v.side, c: a.id, cell: 0 });
  }

  // ③④ THE REEL AND THE SLASH — the caster arrives on the body and the scythe
  // throws one wide cut. The victim is STUNNED and LAUNCHED like a hammer blow
  // (the user: 「몸통박치기 할때 망치평타처럼 날아가게」 / 「경직도 빡세게」), a
  // super-armored body keeps its ground and takes only the ultDmg.
  function hookSlash(st, a, v) {
    var ch = a.ch;
    var dx = v.x - a.x, dy = v.y - a.y;
    var d = len2(dx, dy) || 1;
    var ux = dx / d, uy = dy / d;
    var px = a.x + ux * a.r, py = a.y + uy * a.r;
    var ang = Math.atan2(uy, ux);
    // the steel is planted in the body's rim on this line, so the cut reads as
    // the scythe coming out of it
    hookBlow(st, a, v, hookUltDmg(a), v.x - ux * v.r, v.y - uy * v.r, 'ult');
    var armor = superArmor(v);
    if (v.hp > 0 && !armor) {
      v.stunT = Math.max(v.stunT || 0, ch.hkStun || 0.55);   // v23.6.9: v23.6.7 stun restored (no ult cancel)
      if (!knockImmune(v)) {
        var kn = ch.hkKnock || 150;
        v.kvx += ux * kn; v.kvy += uy * kn;
        v.kHold = ch.hkKnockHold === undefined ? STATS.launchHold : ch.hkKnockHold;
      }
    }
    v.flash = 1; v.hitGlow = 1;
    a.hkVic = null;
    a.hkPhase = 5;
    // the cut is the end of the cast's hold: the feet come back on this frame so
    // the hook steps away while the scythe's arc is still on screen
    if (a.ultHeld) releaseUlt(a);
    st.shake = Math.min(1.2, st.shake + 0.75);
    pushEv(st, { k: 'hookslash', x: a.x, y: a.y, s: a.side, v: v.side, c: a.id,
                 a: ang, r: d + v.r + 6.0, d: d, armor: armor ? 1 : 0 });
    a.ultAct = Math.min(a.ultAct, (ch.hkSlashDur || 0.30) + (ch.ultLinger || 0.14));
  }

  // the hold is given back: used by endUlt, by the caster's death and by the
  // step's own sweep. v3 plants nothing (the victim keeps its own feet), so
  // this only clears the books — and it still releases a `pin` left by an older
  // build's save if one ever appears, so no fighter can be frozen.
  function hookGrabEnd(st, a) {
    var v = a.hkVic;
    if (v && v.pin && v.pinBy === a.side) {
      v.pin = false; v.pinBy = -1;
      if (v.hp > 0) {
        var sp = (v.base || 50) * (v.spdBoost || 1);
        var ang = (v.ang === undefined ? a.hkAng : v.ang);
        v.vx = Math.cos(ang) * sp; v.vy = Math.sin(ang) * sp;
      }
    }
    a.hkVic = null; a.hkPhase = 0; a.hkReach = 0; a.hkT = 0; a.hkDashT = 0;
    a.hkCx = 0; a.hkCy = 0;
    a.hkRaise = 0; a.hkSlamT = 0; a.hkSlamLenL = 0;
    a.hkOx = 0; a.hkOy = 0; a.hkEx = 0; a.hkEy = 0;
  }

  // ⛓️ NO FROZEN FIGHTER: a pinned body is only held while the grab that holds
  // it is still alive. Runs every step but costs one test (no body in any other
  // fighter's match ever carries `pin`).
  function hookPinSweep(st) {
    var i, any = false, NH = st.fighters.length;
    for (i = 0; i < NH; i++) {
      var v = st.b[i];
      if (!v || !v.pin || v.webT > 0) continue;   // 🕷️ RAID web is the boss's hold
      var h = st.b[v.pinBy === undefined || v.pinBy < 0 ? (1 - i) : v.pinBy];
      if (!(h && h.hp > 0 && h.ultAct > 0 && h.ch && h.ch.ultKind === 'grab' && h.hkVic === v)) {
        v.pin = false; v.pinBy = -1;
      } else any = true;
    }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (!c || !c.pin) continue;
      var hc = st.b[c.pinBy === undefined || c.pinBy < 0 ? (1 - c.side) : c.pinBy];
      if (!(hc && hc.hp > 0 && hc.ultAct > 0 && hc.ch && hc.ch.ultKind === 'grab' && hc.hkVic === c)) {
        c.pin = false; c.pinBy = -1;
      } else any = true;
    }
    if (!any) st.hkHold = 0;
  }

  /* ⚓ ANCHOR SLAM — THE LINE (sample build, 2026-12-18).
     One blow for every enemy body standing on the straight line the chain came
     down: the victim takes `ultDmg` (through hurt(): globalDmg x pw) and is
     STUNNED for `hkSlamStun` (0.55 s) — and left where it stands: hkSlamKnock
     is 0 (2026-12-18: "경직은 냅두고 넉백을 빼줘"), so no launch is added.
     The roster's own rules hold:
       · a WEAVING boxer is a ghost — the line passes through it (no blow, the
         dodge event is the only trace)
       · SUPER ARMOR (an awakened berserker, a lancing spear) takes the damage
         only: no stun, no launch, it keeps its ground
       · a live SPIKE BARRIER eats the blow (its 100 % reflect answers) and the
         `hookblock` event marks the spot
       · a clone cell takes the cell blow and nothing else
     Then the `hookanchor` event carries the whole line (x, y, angle, d, half
     width w) so the page can paint the crack, the shockwave, the dust and the
     debris along every unit of it. */
  function hookSlamHit(st, a, o, ch) {
    var ang = a.hkAng;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    // the line is re-cut from where the caster ACTUALLY stands on the impact
    // frame (a knock can carry a planted body) and stops at the wall it meets
    var wlS = hookWall(a.x, a.y, ang);
    var L = Math.min(a.hkSlamLenL || 0, Math.max(0, wlS.d));
    var hw = ch.hkSlamHalfW === undefined ? 3.4 : ch.hkSlamHalfW;
    var ex = a.x + ux * L, ey = a.y + uy * L;
    a.hkSlamLenL = L; a.hkReach = L;
    a.hkOx = a.x; a.hkOy = a.y; a.hkEx = ex; a.hkEy = ey;
    var cand = [], i;
    if (o && !o.dead && o.hp > 0) cand.push(o);
    foePushAll(st, a, o, cand);   // ♟️ v20 — 2v2 / FFA: every living hostile body
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
      cand.push(c);
    }
    // nearest along the line first, so the blow events land in the line's order
    cand.sort(function (p, q) {
      return ((p.x - a.x) * ux + (p.y - a.y) * uy) - ((q.x - a.x) * ux + (q.y - a.y) * uy);
    });
    var nHit = 0, nArmor = 0, nBlock = 0, nDodge = 0;
    for (i = 0; i < cand.length; i++) {
      var v = cand[i];
      if (!v || v.dead || !(v.hp > 0)) continue;
      var sg = segHit(v.x, v.y, a.x, a.y, ex, ey);
      if (isPyrBody(v) ? (segBodyDist(v, a.x, a.y, ex, ey).d > hw) : (sg.d2 > Math.pow(v.r + hw, 2))) continue;
      if (ghosted(v)) {
        // 🥊 the weaving boxer is a GHOST: the slam passes straight through it
        if (!v.bxDodged) {
          v.bxDodged = true;
          pushEv(st, { k: 'dodge', x: v.x, y: v.y, s: v.side, v: a.side, c: a.id, d: 0 });
        }
        nDodge++;
        continue;
      }
      // 🦔 SPIKE BARRIER — the shield eats the whole blow (100 % reflect)
      if (v.barrier && !superArmor(v)) {
        hookBlow(st, a, v, hookUltDmg(a), sg.x, sg.y, 'ult');
        pushEv(st, { k: 'hookblock', x: sg.x, y: sg.y, s: a.side, v: v.side, c: a.id });
        nBlock++;
        if (st.fighters.length > 2 && !(a.hp > 0)) break;   // ♟️ v20 — dead hook stops the line
        continue;
      }
      // THE BLOW — damage on every body on the line (v23.5.0: reach-proportional)
      hookBlow(st, a, v, hookUltDmg(a), sg.x, sg.y, 'ult');
      nHit++;
      if (st.fighters.length > 2 && !(a.hp > 0)) break;     // ♟️ v20 — a reflected blow downed the hook
      if (!(v.hp > 0)) continue;
      var isCell = !!(v.ch && v.ch.id === 'clone');
      if (superArmor(v)) { nArmor++; continue; }   // 🛡️ damage only
      if (!isCell) v.stunT = Math.max(v.stunT || 0, ch.hkSlamStun || 0.55);   // v23.6.9: v23.6.7 stun restored (no ult cancel)
      // ⚓ no knockback in this build (hkSlamKnock 0): the blow leaves the body
      // standing in its stun. (`|| 170` would have turned the 0 back into a
      // launch, so the guard reads undefined explicitly and only fires on > 0.)
      var kn = ch.hkSlamKnock === undefined ? 170 : ch.hkSlamKnock;
      if (kn > 0 && !knockImmune(v)) {
        v.kvx += ux * kn; v.kvy += uy * kn;
        v.kHold = ch.hkSlamHold === undefined ? STATS.launchHold : ch.hkSlamHold;
      }
      v.flash = 1; v.hitGlow = 1;
    }
    // 🥌 v5 — THE SLAM LANDS ON THE CAST FRAME: hookCutLine is followed by this
    // call inside ultBegin (no DRIVE beat in between), so the books flip
    // straight to phase 2 here and the whole line is paid on frame 0.
    a.hkPhase = 2;
    // 🥌 후딜 — the caster is ROOTED for the recovery (hkAfter 0.32 s): the
    // scythe stays planted in the floor, the feet neither walk nor swing
    // (hookSwing is gated by `ultAct > 0`). holdUlt parks the walk it came in
    // with, so endUlt -> releaseUlt hands that same motion back the frame the
    // recovery ends — still 0.23 s before the 0.55 s stun wears off the victim.
    if (!a.ultHeld) holdUlt(a);
    st.shake = Math.min(1.2, st.shake + 0.95);
    pushEv(st, { k: 'hookanchor', x: a.x, y: a.y, x2: ex, y2: ey, s: a.side, c: a.id,
                 a: ang, d: L, w: hw, hits: nHit, armor: nArmor, block: nBlock,
                 dodge: nDodge });
    a.ultAct = Math.min(a.ultAct, ch.hkAfter === undefined ? 0.32 : ch.hkAfter);
  }

  // ⚓ ANCHOR SLAM — THE CAST (`ultKind 'grab'`, sample build v5).
  //   v4 (2026-12-18, 「조준선 없애고 즉발로 하자」) — the 0.32 s READY beat and the
  //   aim line it laid are GONE: a grab cast with no wind-up (ultWind 0) has its
  //   line cut on the cast frame itself (ultBegin -> hookCutLine).
  //   v5 (2026-12-18, 「바닥에 사슬들이 한번에 나타나야 할 것 같아」 + 「후딜을 좀
  //   넣어줘」) — the 0.14 s DRIVE is GONE TOO: the line is cut AND the whole
  //   length is paid on the SAME frame (ultBegin calls hookCutLine and then
  //   hookSlamHit right away). The cast then only runs out its recovery (후딜,
  //   hkAfter 0.32 s) with the caster rooted on the planted scythe, and endUlt()
  //   clears the books through hookGrabEnd() and gives the walk back.
  //   phase 0  (wound-up builds only) ready
  //   phase 1  the cut exists (transient — never dwells in an instant cast)
  //   phase 2  the SLAM is paid and the 후딜 holds the cast until ultAct = 0
  // THE CUT — the line is fixed ONCE, where the foe will be when the blade
  // arrives (aimAt lead 0.07 s), clamped by the wall in front of HOOK. Called
  // from ultBegin for an instant cast, so the cast frame already owns its angle,
  // its end point and its `hookthrow` event; hookGrabStep keeps the same call as
  // the safety net for a wound-up build.
  function hookCutLine(st, a, o) {
    var ch = a.ch;
    a.hkPhase = 1;
    var pk1 = hookPick(st, a, o);
    a.hkAng = aimAt(a, pk1 || o, 0.07);            // where the foe will be at impact
    var wl = hookWall(a.x, a.y, a.hkAng);
    // ⛓️ v3.3 (2026-12-18, 「필살기 롤백해줘 그게 낫다」) — the line is the
    // fixed `hkSlamLen` 52 u again (v3.2's hookLen(a) is rolled back), and the
    // wall in front of HOOK still stops it.
    a.hkSlamLenL = Math.min(ch.hkSlamLen || 52, Math.max(0, wl.d));
    a.hkOx = a.x; a.hkOy = a.y;
    a.hkEx = a.x + Math.cos(a.hkAng) * a.hkSlamLenL;
    a.hkEy = a.y + Math.sin(a.hkAng) * a.hkSlamLenL;
    a.hkSlamT = 0;
    a.hkReach = 0;
    a.hkRaise = 0;
    a.wep.angVel = 0;
    a.wep.ang = a.hkAng;
    pushEv(st, { k: 'hookthrow', x: a.x, y: a.y, s: a.side, c: a.id,
                 a: a.hkAng, d: a.hkSlamLenL, slam: 1 });
  }

  function hookGrabStep(st, a, o, dt, t, wind) {
    var ch = a.ch;
    // ── ① THE LINE IS CUT — once. The instant cast already cut it AND landed
    //     the whole line in ultBegin (hookCutLine -> hookSlamHit); this is only
    //     the safety net for a wound-up build.
    if ((a.hkPhase | 0) === 0) {
      hookCutLine(st, a, o);
      hookSlamHit(st, a, o, ch);
      return;
    }
    //     (v5: an instant cast never dwells in phase 1 — the slam lands inside
    //     the same ultBegin call; this stays as the same one-line safety net)
    if ((a.hkPhase | 0) === 1) { hookSlamHit(st, a, o, ch); return; }

    // ── ② THE AFTERMATH = 🥌 후딜: the caster stays ROOTED on the planted
    //     scythe while the recovery clock runs out (ultAct = hkAfter). The walk
    //     it came in with is parked in holdUlt (hookSlamHit), so endUlt ->
    //     releaseUlt hands it back the frame ultAct reaches 0. No swing either:
    //     hookSwing() returns on `ultAct > 0`.
    if (a.ultAct > 0) {
      if (!a.ultHeld) holdUlt(a);
      a.vx = 0; a.vy = 0;
    }
  }

  /* ------------------------------------------------------- movement */
  // Two circles, rigidly separated: nothing here may overlap another circle,
  // and the closing speed is handed back elastically (equal mass).
  function separatePair(A, B, wa, wb, rest) {
    var dx = B.x - A.x, dy = B.y - A.y;
    var m = A.r + B.r;
    var d2 = dx * dx + dy * dy;
    if (d2 > m * m) return false;
    var d = Math.sqrt(d2), nx, ny;
    if (d < 1e-6) { nx = 1; ny = 0; d = 0; } else { nx = dx / d; ny = dy / d; }
    var ov = (m - d) + 0.02;
    // 🥚 EGG 1단계 — 고정 알은 분리에서 절대 밀리지 않는다: 상대가 전부 가져간다.
    if (A.id === 'egg' && A.eggStage < 2) { wa = 0; if (!(B.id === 'egg' && B.eggStage < 2)) wb = 1; }
    else if (B.id === 'egg' && B.eggStage < 2) { wb = 0; wa = 1; }
    A.x -= nx * ov * wa; A.y -= ny * ov * wa;
    B.x += nx * ov * wb; B.y += ny * ov * wb;
    // wa / wb double as the inverse masses: 0.5 / 0.5 is the equal-mass bounce
    // the two main bodies use, and a heavy body against a light one hands most
    // of the closing speed back to the light one (clone vs its own main body).
    var vn = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
    if (vn < 0 && rest > 0) {
      var j = -(1 + rest) * vn / (wa + wb);
      A.vx -= j * wa * nx; A.vy -= j * wa * ny;
      B.vx += j * wb * nx; B.vy += j * wb * ny;
    }
    return true;
  }

  // a separation must never push a circle through a wall
  function clampInside(b) {
    var lo = b.r, hi = W - b.r;
    if (b.x < lo) b.x = lo; else if (b.x > hi) b.x = hi;
    if (b.y < lo) b.y = lo; else if (b.y > hi) b.y = hi;
  }

  // a circle sitting on the arena edge cannot be pushed any further out, so a
  // neighbour has to be resolved against it by giving way itself
  function onWall(b) {
    return b.x <= b.r + 0.6 || b.x >= W - b.r - 0.6 ||
           b.y <= b.r + 0.6 || b.y >= H - b.r - 0.6;
  }

  function clampSpeed(b) {
    // a caster PLANTED in an ultimate's wind-up owns zero speed: the min-speed
    // floor must not spin it back up while it is charging. The strike phase
    // hands the motion back (releaseUlt), so the bypass never outlives the cast.
    if (b.ultHeld) return;
    // 🥊 a STUNNED body (a boxer uppercut) keeps no min-speed floor: its walk
    // is damped to zero for the stun and the floor comes back when it ends
    if (b.stunT > 0) return;
    var s = len2(b.vx, b.vy);
    // a body never sits dead in the water: if its ordinary velocity was ever
    // parked and not handed back (a hold that ended with the cast), it leaves
    // along its weapon the moment the clamp touches it
    if (!(s > 0)) {
      var wa = b.wep ? b.wep.ang : (b.ang || 0);
      b.vx = Math.cos(wa) * b.base;
      b.vy = Math.sin(wa) * b.base;
      return;
    }
    // speedy's speed is allowed to grow without limit; the rest keep the
    // rigid elastic range they can ever reach (collisions conserve speed).
    if (b.ch.id === 'speedy') return;
    // a body in an ultimate LUNGE owns its own speed for the cast
    if (b.ultAct > 0 && b.ch.ultDash) return;
    // a clone cell in SHADOW FRENZY keeps the speed the surge gave it
    if (b.surge) return;
    var hi = b.base * 1.28;
    var lo = b.base * 0.86;
    if (s > hi) { var f = hi / s; b.vx *= f; b.vy *= f; }
    else if (s < lo) { var g = lo / s; b.vx *= g; b.vy *= g; }
  }

  function onBounce(st, b) {
    // a lance that reaches the wall has spent its line: the cast ends there
    // with a clean straight cut instead of ricocheting around the floor
    if (b.ultAct > 0 && b.ch && b.ch.ultWallStop &&
        b.ultT >= ((b.ch.ultWind) || 0)) {
      pushEv(st, { k: 'ultwall', x: b.x, y: b.y, s: b.side, c: b.id, d: 0 });
      endUlt(st, b);
    }
    if (b.id === 'speedy') {
      // v23.6.7 — every wall hit adds a FLAT `bounceAdd` to the speed multiple
      // for good: linear and unlimited — no bounceCap, no boostMax, no maxMul
      // (김연후 님 「속도 상한 두지마」). The body's own velocity is scaled by
      // exactly the same ratio (new / old), so the speed it flies at and the
      // speed the card prints never disagree.
      var was = b.spdBoost;
      b.spdBoost = b.spdBoost + (b.ch.bounceAdd || 0);
      var fg = b.spdBoost / was;
      b.vx *= fg; b.vy *= fg;
      // an OVERDRIVE wall is one of the N contacts the burst is allowed
      if (b.ultAct > 0 && b.ch.ultKind === 'contact') {
        b.ultHits++;
        if (b.ultHits >= (b.ch.ultN || 6)) endUlt(st, b);
      }
    }
    pushEv(st, { k: 'bounce', x: b.x, y: b.y, s: b.side, sp: b.spdBoost, c: b.id });
  }

  // SPEEDY — the ram is its whole character, so the speed it has EARNED is not
  // something an opponent may take away. That is what used to happen: a
  // ball-to-ball bounce hands the closing speed to the other body (equal mass,
  // a swap of the normal components) and that body's own clampSpeed() keeps
  // only 0.86..1.28 x its base, so most of speedy's accumulated magnitude was
  // simply thrown away — after a handful of touches a 3x speedy flew at 1x and
  // never got its ramp back. The bounce still decides the DIRECTION exactly as
  // the elastic impulse left it; only the magnitude is restored, and only when
  // the collision dropped it below what speedy is carrying. Knock velocity
  // (kvx/kvy — the hammer's launch) is a separate channel and is untouched.
  // `spdJit` is the ±2 % launch jitter the body started with, so a body that
  // began a hair slow keeps that hair for the whole match.
  function keepSpeedySpeed(b) {
    if (b.id !== 'speedy') return;
    var want = b.base * b.spdBoost * (b.spdJit || 1);
    var s = len2(b.vx, b.vy);
    if (!(s > 0) || s >= want) return;
    var f = want / s;
    b.vx *= f; b.vy *= f;
  }

  // CRIMSON THRUST OWNS ITS LINE. From the frame the lunge leaves (ultT >=
  // ultWind) to the end of the cast, no knock channel may move the spear: the
  // hammer's launch, a bolt's shove and every radial impulse are dropped at
  // the source, and the knock velocity it may have been carrying is parked, so
  // a blow that lands mid-thrust cannot pull the lance off the line it cut. The
  // hit still deals its damage — only the shove is gone.
  // 🥊 a boxer in its WEAVE DASH: a ghost, nothing that arrives connects
  function ghosted(b) {
    return !!(b && b.ch && b.ch.ultKind === 'weave' && b.ultAct > 0);
  }

  function knockImmune(b) {
    if (!b) return false;
    // 🥊 while weaving the boxer is a ghost: no impulse may move the dodge
    if (ghosted(b)) return true;
    // ♜ ROOK — the ACCEL DASH's charge has SUPER ARMOR (2026-12-22, the user:
    // 「아 그리고 평타 돌진중일땐 슈퍼아머도 추가」): while rkDashOn no knock
    // (kvx/kvy), no launch (kHold) and no stun may bend or stop the charge;
    // the blow still pays its damage (hurt() is not gated by this). The dash
    // ends only on the far wall (rookDashWall).
    if (b.id === 'rook' && b.rkDashOn) return true;
    // 🥚 EGG 1단계 — 넉백·런치·밀어내기 완전 면역 (스타트 위치 고정)
    if (b.id === 'egg' && b.eggStage < 2) return true;
    if (b.id !== 'spear') return false;
    return b.ultAct > 0 && b.ultT >= ((b.ch && b.ch.ultWind) || 0);
  }

  // FATE-SEALED DASH — while the lance is in its lunge the body is a GHOST:
  // it may pass straight through the opponent and through the enemy swarm
  // without a separation push, an elastic impulse or a bounce, so the locked
  // line is never bent and nothing can stop the thrust. Only the walls keep
  // it inside the arena (and they end the cast — see onBounce).
  function pierceDash(b, other) {
    if (!b) return false;
    // ♜ ROOK — the ACCEL DASH passes THROUGH the body it hits (무중력 축
    // 돌진: 중간에 멈추지 않는다 — the charge stops on the far wall only)
    if (b.id === 'rook' && b.rkDashOn) {
      if (other && other.team === b.team) return false;
      return true;
    }
    if (!(b.ultAct > 0) || !b.ch || !b.ch.ultPierce) return false;
    if (b.ultT < ((b.ch.ultWind) || 0)) return false;
    // own team is never pierced (a swarm's own cells still separate)
    if (other && other.team === b.team) return false;
    return true;
  }

  // the one way an ability pushes a body: a lance in its lunge is never pushed
  function shove(o, kx, ky) {
    if (knockImmune(o)) return;
    o.kvx += kx; o.kvy += ky;
  }

  /* ---------------------------------------------------------- 🌙 moon gravity
     THE ONE NEW RULE OF THIS BUILD (2026-12-14). Gravity is a DIRECTION, not a
     speed:

       · moonPull() adds STATS.grav to the body's own vy and then rescales the
         velocity to the magnitude it entered the call with. The line therefore
         bends downward into a real arc, while |v| is EXACTLY what it was — the
         base speed the character has always fought at, or a speedy's earned
         multiple. Nothing is slowed by a fall, nothing is speed up by one.
       · moonHop() gives the floor a minimum hop for the same reason: with the
         rescale in place a flat landing could never build a fall of its own,
         so the ball would skim the floor. A landing leaves at hopLo..hopHi of
         its own speed upward and hopSide of it sideways, and the pair is then
         scaled back to the speed it landed with — again a direction only.

     A planted cast keeps its feet (ultHeld), and a lunge that owns its line
     (ultDash, e.g. the spear's piercing thrust) is not bent by the fall. The
     knock channel (kvx/kvy) is a separate one and carries no gravity either. */
  function moonPull(b, sdt) {
    var s0 = len2(b.vx, b.vy);
    b.vy += STATS.grav * sdt;
    if (s0 > 0) {
      var s1 = len2(b.vx, b.vy);
      if (s1 > 1e-9) { var f = s0 / s1; b.vx *= f; b.vy *= f; }
    }
  }

  function moonOff(b) {
    if (b.ultHeld) return true;                              // a planted cast
    if (b.id === 'rook') return true;                         // ♜ 무중력
    if (b.id === 'timebomb') return true;                     // 💣 v23.6.3 — TIME BOMB RAID boss: 무중력 (floats across the whole arena)
    if (b.ultAct > 0 && b.ch && b.ch.ultDash) return true;    // a lunge owns its line
    return false;
  }

  function moonHop(st, b) {
    var sp = len2(b.vx, b.vy);
    if (!(sp > 0)) return;
    // a low-discrepancy walk per body: varied hops, no dice taken from the
    // match's own stream (an identical seed still plays an identical match)
    b.hopN = (b.hopN || 0) + 1;
    var ph = (b.hopN * 0.6180339887) % 1;
    var up = sp * (STATS.hopLo + ph * (STATS.hopHi - STATS.hopLo));
    if (-b.vy < up) b.vy = -up;
    var side = sp * STATS.hopSide;
    if (Math.abs(b.vx) < side) b.vx = (b.vx > 0 ? 1 : (b.vx < 0 ? -1 : 1)) * side;
    var s2 = len2(b.vx, b.vy);
    if (s2 > 1e-9) { var f = sp / s2; b.vx *= f; b.vy *= f; }
  }

  // Movement is split into sub-steps whose length is under half a radius, so a
  // fighter that has grown its speed can never tunnel through a wall.
  function moveBody(st, b, dt) {
    // 🥚 EGG 1단계 — 알은 스타트 위치에 완전 고정: 속도·넉백·중력·호핑 없음.
    // (2·3단계 뱀/용은 평범한 탄성 이동을 그대로 쓴다)
    if (b.id === 'egg' && b.eggStage < 2) {
      b.vx = 0; b.vy = 0; b.kvx = 0; b.kvy = 0; b.kHold = 0;
      if (b.eggSx !== undefined) { b.x = b.eggSx; b.y = b.eggSy; }
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 6.4);
      if (b.hitGlow > 0) b.hitGlow = Math.max(0, b.hitGlow - dt * 2.6);
      return;
    }
    // a body CLAMPED by an ability is HELD: it does not move, it is not pushed
    // by a wall or a neighbour, and its own clamp cannot spin it back up. No
    // cast in this build holds a body (the vampire's ultimate is a fired ray,
    // not a grip), so `pin` is false for every fighter every frame — the branch
    // stays as the one rule any future grip has to follow.
    if (b.pin) {
      b.vx = 0; b.vy = 0; b.kvx = 0; b.kvy = 0;
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 6.4);
      if (b.hitGlow > 0) b.hitGlow = Math.max(0, b.hitGlow - dt * 2.6);
      return;
    }
    // 🔺 RAID PYRAMID — a FIXED boss (st.boss.fixed, pyramid only): no
    // velocity, no knock channel, no moon gravity ever moves it. st.boss
    // exists only in a boss match, so 1v1/2v2/FFA never take this branch.
    if (st.boss && st.boss.fixed && b.boss) {
      b.vx = 0; b.vy = 0; b.kvx = 0; b.kvy = 0; b.kHold = 0;
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 6.4);
      if (b.hitGlow > 0) b.hitGlow = Math.max(0, b.hitGlow - dt * 2.6);
      return;
    }
    // ♜ ROOK — 무중력 + 4방향 직교 이동: its own integration (no moon gravity,
    // no floor hop, the knock snapped to the nearest cardinal axis)
    if (b.id === 'rook') { rookMoveBody(st, b, dt); return; }
    // a caster charging its ultimate does not move under its own power: the
    // hold owns the velocity (whatever a body contact handed it since the last
    // frame is dropped here, before it can move the body a single unit)
    if (b.ultHeld) { b.vx = 0; b.vy = 0; }
    // ...and a lance in its lunge is not shoved at all (see knockImmune)
    if (knockImmune(b)) { b.kvx = 0; b.kvy = 0; b.kHold = 0; }
    // ⚫ IRONBALL — its damped shove channel rides beside vx / kv (zero for everyone else)
    var ipx = b.ibPvx || 0, ipy = b.ibPvy || 0;
    var vx = b.vx + b.kvx + ipx, vy = b.vy + b.kvy + ipy;
    var dist = Math.sqrt(vx * vx + vy * vy) * dt;
    var n = dist > b.r * 0.45 ? Math.ceil(dist / (b.r * 0.45)) : 1;
    var sdt = dt / n;
    // LAUNCH — a body thrown by a hammer blow keeps its knock speed through
    // the first kHold seconds of the flight and only then falls back to the
    // ordinary knock decay, so the blow reads as a launch across the floor
    // instead of a nudge that dies inside three frames. kHold is 0 for every
    // other hit in the game.
    var launchHeld = b.kHold > 0;
    var kd = launchHeld ? STATS.launchDecay : STATS.knockDecay;
    if (b.kHold > 0) b.kHold = Math.max(0, b.kHold - dt);
    var hit = false;
    for (var i = 0; i < n; i++) {
      // 🌙 MOON — the fall bends the line; the speed stays exactly what it was
      if (!moonOff(b)) moonPull(b, sdt);
      b.x += (b.vx + b.kvx + ipx) * sdt;
      b.y += (b.vy + b.kvy + ipy) * sdt;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * STATS.rest; b.kvx = Math.abs(b.kvx); hit = true; ipx = 0; b.ibPvx = 0; }
      else if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * STATS.rest; b.kvx = -Math.abs(b.kvx); hit = true; ipx = 0; b.ibPvx = 0; }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * STATS.rest; b.kvy = Math.abs(b.kvy); hit = true; ipy = 0; b.ibPvy = 0; }
      else if (b.y > H - b.r) {
        b.y = H - b.r;
        b.vy = -Math.abs(b.vy) * STATS.rest;
        b.kvy = -Math.abs(b.kvy);
        ipy = 0; b.ibPvy = 0;
        if (b.id !== 'timebomb') moonHop(st, b);   // 💣 v23.6.3 — TIME BOMB: zero gravity, plain wall bounce (no floor hop)
        hit = true;
      }
    }
    b.kvx *= 1 - Math.min(1, kd * dt);
    b.kvy *= 1 - Math.min(1, kd * dt);
    // ⚫ IRONBALL — the heavy push decays smoothly and stops (≤ 0.5 u/s); a wall
    // already zeroed it above, so a pushed body never rebounds
    if (ipx || ipy) {
      var ibk = Math.max(0, 1 - (b.ibPvK || 7.0) * dt);
      ipx *= ibk; ipy *= ibk;
      b.ibPvx = Math.abs(ipx) < 0.5 ? 0 : ipx;
      b.ibPvy = Math.abs(ipy) < 0.5 ? 0 : ipy;
    }
    if (hit) onBounce(st, b);
    clampSpeed(b);
    // 🔨 LAUNCH ALIGN — a body in a launch (`kHold`: a hammer blow, the hook's
    // closing slash) is really travelling along (vx + kvx, vy + kvy). Gravity
    // bends only (vx, vy), so its own velocity drifts off that heading in
    // flight, and when kHold runs out and the knock fades the body snapped to
    // the drifted direction (a visible corner 0.5 s after the blow). Every
    // launch frame, point (vx, vy) along the line the body is actually flying
    // (its own speed kept), so a wall bounce that flips both channels carries
    // (vx, vy) with it and the hand-over to normal movement is seamless. Only
    // a launch reads this line — every other hit and pairing is untouched.
    if (launchHeld && !b.ultHeld && !knockImmune(b)) {
      var tx = b.vx + b.kvx, ty = b.vy + b.kvy;
      var tl = Math.sqrt(tx * tx + ty * ty);
      if (tl > 1e-9) {
        var sv = len2(b.vx, b.vy);
        b.vx = (tx / tl) * sv;
        b.vy = (ty / tl) * sv;
      }
    }
    // ⚔️ BLOOD FURY's walk — a hurt berserker's own speed floor (no-op for
    // every other fighter: see berserkSpeed)
    berserkSpeed(b);
    // hard, short read-out of a hit: the white pop is over in ~0.15 s so the
    // border is never hidden for long (purely visual, no rule reads it)
    if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 6.4);
    if (b.hitGlow > 0) b.hitGlow = Math.max(0, b.hitGlow - dt * 2.6);
    // 🥊 STUN — the boxer's uppercut plants the victim for a beat: its own
    // velocity dies fast and its attacks/casts are gated by `stunT` (purely
    // this fighter's rule; every other body runs this line with stunT 0)
    if (b.stunT > 0) {
      b.stunT = Math.max(0, b.stunT - dt);
      if (b.rookStunT > 0) b.rookStunT = Math.max(0, b.rookStunT - dt);   // v23.6.9 — ROOK CROSS SLAM stun share
      var stf = 1 - Math.min(1, dt * 7);
      b.vx *= stf; b.vy *= stf;
      // 🥊 STUN OVER — the clamp above returned on every stunned frame, so the
      // speedy's own velocity was damped to ~5 % of its earned speed with no
      // floor to bring it back: it crawled until a collision happened to call
      // keepSpeedySpeed(). The frame the stun ends, hand that earned speed
      // back (base * spdBoost * spdJit — the same magnitude the body bounce
      // restores, direction untouched). Only a stunned body runs this line, so
      // every match without the boxer is unchanged.
      if (b.stunT === 0) keepSpeedySpeed(b);
    }
  }

  /* ------------------------------------------------- body-to-body contact */
  // A collision is PURE PHYSICS: separate the two circles and hand the closing
  // speed back elastically. No damage is dealt here for any character — the
  // only damage a body can deal on contact is its own declared ability, and
  // only speedy / thorn / the clone swarm declare one (see contact()).
  function collide(st, A, B, dt) {
    // a lance in its lunge passes THROUGH — no separation, no impulse, no touch;
    // so does the weaving boxer (a ghost for the whole cast: super armor — no
    // collision may bend the dash line)
    if (ghosted(A) || ghosted(B)) return;
    var pdA = pierceDash(A, B), pdB = pierceDash(B, A);
    if (pdA || pdB) {
      // ♜ ROOK — ACCEL DASH contact (2026-12-25, the user: 「룩 돌진할때 스피디
      // 공격이 씹히더라」). The charge still passes THROUGH the body exactly as
      // before — no separation, no impulse, no bounce, no keepSpeedySpeed, so
      // its line is never bent — but its super armor only means the rook cannot
      // be MOVED: a body-contact blow the OTHER fighter declares (SPEEDY's ram,
      // THORN's bump, the CLONE leader's bite) still pays its damage. Only a
      // rook's own dash opens this door: any other pierce (SPEAR / CLAW
      // ultPierce) or a hook's pin returns untouched, and the dashing rook
      // itself declares no contact ability (contact() returns on it).
      var rookDash = (A.id === 'rook' && A.rkDashOn) || (B.id === 'rook' && B.rkDashOn);
      var otherPierce = (pdA && !(A.id === 'rook' && A.rkDashOn)) ||
                        (pdB && !(B.id === 'rook' && B.rkDashOn));
      if (!rookDash || otherPierce || A.pin || B.pin) return;
      var rdx = B.x - A.x, rdy = B.y - A.y;
      var rMinD = A.r + B.r;
      if (rdx * rdx + rdy * rdy > rMinD * rMinD) return;
      // contact abilities only — same alternating order as the ordinary touch
      if (st.order === 0) { contact(st, A, B); contact(st, B, A); }
      else { contact(st, B, A); contact(st, A, B); }
      return;
    }
    // ⛓️ a body in the hook's hold is placed by the CAST, not by the floor:
    // the throw carries it straight over the caster's own shoulder, so the two
    // balls must not shove each other while that flight lasts
    if (A.pin || B.pin) return;
    // 🥚 EGG 1단계 — 알은 고정 벽: 상대가 분리와 반발을 전부 가져가고 알은 꿈쩍도 하지
    // 않는다 (RAID 고정 보스와 같은 규칙). 접촉 능력(상대의 램·가시·복서 등)은 양방향
    // 으로 그대로 발동한다.
    var eggFixA = (A.id === 'egg' && A.eggStage < 2);
    var eggFixB = (B.id === 'egg' && B.eggStage < 2);
    if (eggFixA || eggFixB) {
      var eFix = eggFixA ? A : B, eOth = eggFixA ? B : A;
      var edx = eOth.x - eFix.x, edy = eOth.y - eFix.y;
      var eMin = eFix.r + eOth.r, ed2 = edx * edx + edy * edy;
      if (ed2 > eMin * eMin) return;
      var ed = Math.sqrt(ed2), enx, eny;
      if (ed < 1e-6) { enx = 0; eny = -1; } else { enx = edx / ed; eny = edy / ed; }
      eOth.x = eFix.x + enx * (eMin + 0.02);
      eOth.y = eFix.y + eny * (eMin + 0.02);
      clampInside(eOth);
      var evn = eOth.vx * enx + eOth.vy * eny;
      if (evn < 0) {
        eOth.vx -= (1 + STATS.bodyRest) * evn * enx;
        eOth.vy -= (1 + STATS.bodyRest) * evn * eny;
      }
      keepSpeedySpeed(eOth);
      if ((st.order & 1) === 0) { contact(st, A, B); contact(st, B, A); }
      else { contact(st, B, A); contact(st, A, B); }
      return;
    }
    // 🔺 RAID PYRAMID — the fixed boss is a wall: the other body takes the
    // whole separation and the whole elastic bounce, the pyramid takes
    // neither. Contact abilities still fire both ways (a speedy ram hurts
    // the boss; the pyramid itself declares no contact damage).
    if (st.boss && st.boss.fixed && (A.boss || B.boss)) {
      var fBoss = A.boss ? A : B, fOth = A.boss ? B : A;
      var fnx, fny;
      if (isPyrBody(fBoss)) {
        var cp = pyrClosestPt(fOth.x, fOth.y, fBoss);
        if (cp.d > fOth.r) return;
        var cdx = fOth.x - cp.x, cdy = fOth.y - cp.y, cd = len2(cdx, cdy);
        if (cd < 1e-6) { // centre inside triangle: push out nearest edge
          var vv = pyrVerts(fBoss), bd2 = 1e18, bx2 = cp.x, by2 = cp.y;
          for (var ei = 0; ei < 3; ei++) { var sgE = segHit(fOth.x, fOth.y, vv[ei*2], vv[ei*2+1], vv[((ei+1)%3)*2], vv[((ei+1)%3)*2+1]);
            if (sgE.d2 < bd2) { bd2 = sgE.d2; bx2 = sgE.x; by2 = sgE.y; } }
          cdx = bx2 - fOth.x; cdy = by2 - fOth.y; cd = len2(cdx, cdy) || 1;
          fnx = cdx / cd; fny = cdy / cd;
          fOth.x = bx2 + fnx * (fOth.r + 0.02); fOth.y = by2 + fny * (fOth.r + 0.02);
        } else {
          fnx = cdx / cd; fny = cdy / cd;
          fOth.x = cp.x + fnx * (fOth.r + 0.02); fOth.y = cp.y + fny * (fOth.r + 0.02);
        }
      } else {
      var fdx = fOth.x - fBoss.x, fdy = fOth.y - fBoss.y;
      var fMin = fBoss.r + fOth.r, fd2 = fdx * fdx + fdy * fdy;
      if (fd2 > fMin * fMin) return;
      var fd = Math.sqrt(fd2);
      if (fd < 1e-6) { fnx = 0; fny = -1; } else { fnx = fdx / fd; fny = fdy / fd; }
      fOth.x = fBoss.x + fnx * (fMin + 0.02);
      fOth.y = fBoss.y + fny * (fMin + 0.02);
      }
      clampInside(fOth);
      var fvn = fOth.vx * fnx + fOth.vy * fny;
      if (fvn < 0) {
        fOth.vx -= (1 + STATS.bodyRest) * fvn * fnx;
        fOth.vy -= (1 + STATS.bodyRest) * fvn * fny;
      }
      keepSpeedySpeed(fOth);
      if ((st.order & 1) === 0) { contact(st, A, B); contact(st, B, A); }
      else { contact(st, B, A); contact(st, A, B); }
      return;
    }
    var dx = B.x - A.x, dy = B.y - A.y;
    var minD = A.r + B.r;
    var d2 = dx * dx + dy * dy;
    if (d2 > minD * minD) return;
    var d = Math.sqrt(d2), nx, ny;
    if (d < 1e-6) { nx = 1; ny = 0; d = 0; } else { nx = dx / d; ny = dy / d; }
    // full separation + a hair of slop: the two edges can touch, never cross.
    // A body pinned on a wall cannot give way — the wall clamp would hand back
    // its half of the push on the next frame — so the free body takes the whole
    // separation. That is what keeps a home-run body slamming into a cornered
    // opponent from trading the last units of overlap with the wall.
    var ov = (minD - d) + 0.02;
    var wa = 0.5, wb = 0.5;
    if (onWall(A) && !onWall(B)) { wa = 0; wb = 1; }
    else if (onWall(B) && !onWall(A)) { wa = 1; wb = 0; }
    A.x -= nx * ov * wa; A.y -= ny * ov * wa;
    B.x += nx * ov * wb; B.y += ny * ov * wb;
    clampInside(A); clampInside(B);

    var rvx = B.vx - A.vx, rvy = B.vy - A.vy;
    var vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      var j = -(1 + STATS.bodyRest) * vn / 2;
      A.vx -= j * nx; A.vy -= j * ny;
      B.vx += j * nx; B.vy += j * ny;
    }
    // the bounce may bend a speedy's path, never slow it down for good
    keepSpeedySpeed(A); keepSpeedySpeed(B);
    // contact abilities (universal mechanic; the amount comes from the
    // attacker's own stat line only) — same alternating order as weapons
    if ((st.order & 1) === 0) { contact(st, A, B); contact(st, B, A); }
    else { contact(st, B, A); contact(st, A, B); }
  }

  // 2v2 TEAM — two team mates touching: the same elastic bounce their own
  // clone cells use (STATS.teamRest), and NO contact ability can fire between
  // them (no friendly damage). The same collide() rules guard ghost/pierce/pin.
  function collideTeam(st, A, B, dt) {
    if (ghosted(A) || ghosted(B)) return;
    if (pierceDash(A, B) || pierceDash(B, A)) return;
    if (A.pin || B.pin) return;
    var dx = B.x - A.x, dy = B.y - A.y;
    var minD = A.r + B.r;
    if (dx * dx + dy * dy > minD * minD) return;
    separatePair(A, B, 0.5, 0.5, STATS.teamRest);
    clampInside(A); clampInside(B);
    keepSpeedySpeed(A); keepSpeedySpeed(B);
  }

  // A body-to-body touch only deals damage when the attacker declares a
  // contact ability. CLONE is one of them: every cell of the swarm — the one
  // wearing the body slot included — bites with its own cell damage on the
  // swarm's own cooldown.
  function contact(st, a, o) {
    var ch = a.ch, amt, cd;
    // 🥚 EGG — 2단계 뱀의 머리 접촉 물기: ATK x 1.0 직격 + 독 스택 +1, 적중 시 ATK += hitGrow.
    // 1단계 알은 접촉 공격 없음, 3단계 용은 브레스만 쓴다(둘 다 여기서 끝).
    if (a.id === 'egg') {
      if (a.eggStage !== 2 || !(a.hp > 0) || a.stunT > 0) return;
      if (!o || !(o.hp > 0) || o.dead) return;
      var ech = a.ch.egg || {};
      var bcd = ech.biteCd === undefined ? 0.55 : ech.biteCd;
      if (a.lt - a.lastContact < bcd) return;
      if (ghosted(o)) return;
      a.lastContact = a.lt;
      var bdx = o.x - a.x, bdy = o.y - a.y, bd = len2(bdx, bdy) || 1;
      var bpx = a.x + bdx / bd * a.r, bpy = a.y + bdy / bd * a.r;
      var atk0 = a.eggAtk;
      var hp0b = o.hp;
      if (o.id === 'clone') {
        hurtCell(st, o, atk0 * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw), bpx, bpy, a.side, 'contact', 'egg');
      } else {
        hurt(st, a, o, atk0, bpx, bpy, 'contact', false);
      }
      var bookedB = Math.max(0, hp0b - Math.max(0, o.hp));
      if (a.eggDeal) a.eggDeal[2] += bookedB;
      a.eggAtk += (ech.hitGrow || 0);
      a.eggBiteN = (a.eggBiteN || 0) + 1;
      eggAddPoison(a, o, 1);
      pushEv(st, { k: 'eggbite', x: bpx, y: bpy, s: a.side, v: o.side, a: Math.atan2(bdy, bdx),
                   n: (o.eggPois && o.eggPois.n) || 1, d: bookedB });
      return;
    }
    // ⛓️ HOOK — THE BODY RAM (2026-12-18 v3, the user: 「그리고 몸통박치기 할때
    // 망치평타처럼 날아가게 해줘」 / 「경직도 빡세게 넣고」). The chain hand's own
    // body is a blunt weapon: a touch LAUNCHES the other body the way a hammer
    // blow does (the knock channel + `kHold`, so the flight is kept for
    // STATS.launchHold) and STUNS it. Only a HOOK ever reaches this branch, so
    // every other pairing's collision is exactly the pure bounce it always was
    // — the 13-character regression walks the same numbers it always did.
    // ⛓️ (2026-12-18: the HOOK's own body ram was removed — the user「몸통박치기는
    // 빼줘」 — so a hook touch falls through to the plain bounce like everyone
    // else's: HOOK declares no contact damage, so this returns below.)
    if (a.id === 'clone') { amt = a.dmg || cellDmg(ch, 1); cd = ch.ccd; }
    // THORN's bump is its `dmg` — a fixed number that nothing grows (the only
    // thing that climbs on a thorn is the share it reflects, below)
    else if (a.id === 'thorn') { amt = ch.dmg; cd = ch.contactCd; }
    else if (ch.contactDmg) { amt = ch.contactDmg; cd = ch.contactCd; }
    else return;                     // no ability → a body touch deals nothing
    // 🕷️ RAID: the spider's fang bite — phase 2 bites 25% harder, and the
    // landing stun (teleport recovery) really does stop the bite
    if (a.boss && st.boss) {
      if (st.boss.invuln > 0 || a.stunT > 0) return;
      amt = st.boss.cfg.biteDmg;
      if (st.boss.phase >= 2) amt *= st.boss.cfg.biteMul2;
    }
    // OVERDRIVE — while the ultimate is up the ram bites harder and far more
    // often, and the burst is spent after ultN contacts
    var ultRam = a.ultAct > 0 && ch.ultKind === 'contact';
    if (ultRam) { amt = ch.ultDmg; cd = ch.ultCd; }
    if (a.lt - a.lastContact < cd) return;
    a.lastContact = a.lt;
    // the ram rides the speed it has earned (boostK is the speedy's own share —
    // see its CHARS entry); OVERDRIVE reads the same line, so the burst's ticks
    // grow with the wall count exactly like the plain ram does
    if (a.id === 'speedy') amt *= 1 + (a.spdBoost - 1) * a.ch.boostK;
    if (ultRam) {
      a.ultHits++;
      // the burst's own marker is a FEEL event only: the blow's damage number
      // is the one the hurt()/hurtCell() call below emits, with the value it
      // actually takes, so an OVERDRIVE ram cannot pop a second number of its own
      pushEv(st, { k: 'ultram', x: o.x, y: o.y, s: a.side, c: a.id, d: 0 });
    }
    var d = len2(o.x - a.x, o.y - a.y) || 1;
    var px = a.x + (o.x - a.x) / d * a.r, py = a.y + (o.y - a.y) / d * a.r;
    if (o.id === 'clone') {
      // a clone cell takes exactly what a body takes: `amount x globalDmg x pw`,
      // the same scale hurt() applies (another clone's cell too, so a mirror
      // match stays symmetrical)
      hurtCell(st, o, amt * a.pw * STATS.globalDmg, px, py, a.side, a.id === 'clone' ? 'clone' : 'contact');
    } else {
      hurt(st, a, o, amt, px, py, a.id === 'clone' ? 'clone' : 'contact', false);
      // 🕷️ RAID: the bite shoves its victim toward the webs / venom
      if (a.boss && st.boss) shove(o, (o.x - a.x) / d * (ch.knock || 40),
                                     (o.y - a.y) / d * (ch.knock || 40));
    }
  }

  /* ⛓️ THE BODY RAM — REMOVED (2026-12-18, the user: 「몸통박치기는 빼줘」).
     A HOOK body-to-body touch was a hammer-style launch (knock 132, launchHold
     0.50, stun 0.48) while every other pairing only bounced; the user took it
     out, so the hook's collision is the ordinary ball bounce again and nothing
     here fires (`hookbump` is never pushed — the page's handler is gone too). */

  /* ------------------------------------------------------------- 🐾 CLAW
     No weapon, no spin: the ninth fighter keeps its body bare and only cuts
     when something walks into `clawReach`. The swipe is its own universal
     ability (the same code runs for both seats in a mirror), and it is the
     ONLY source of venom in the game. */
  // WHO THE FAN LOOKS AT — the fighter itself and every living daughter of an
  // enemy swarm are the same kind of target. A clone's leader is only the cell
  // that happens to wear the body slot, so it can stand across the floor while
  // its daughters wrap around the claw: the swipe looks at BOTH and cuts the
  // nearest one inside the reach. (2026-12-13 fix — the old gate measured the
  // leader's distance alone, so a swarm whose leader had drifted away was never
  // cut at all. For the eight non-claw opponents this is the single body it
  // always measured, so their fights are untouched.)
  function clawPick(st, a, o) {
    var ch = a.ch, best = null, bd = 0, i;
    if (o && o.hp > 0) {
      var dx = o.x - a.x, dy = o.y - a.y;
      var d = len2(dx, dy) || 1;
      if (bodySurfDist(a.x, a.y, o) <= a.r + ch.clawReach) { best = o; bd = d; }
    }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0)) continue;
      var cdx = c.x - a.x, cdy = c.y - a.y;
      var cd = len2(cdx, cdy) || 1;
      if (cd > a.r + c.r + ch.clawReach) continue;
      if (!best || cd < bd) { best = c; bd = cd; }
    }
    return best ? { t: best, d: bd } : null;
  }

  // the nearest enemy body AT ALL (no reach gate) — the TOXIC BURST aims at it
  // while it charges, so the pounce always goes at something it can reach
  function clawNear(st, a, o) {
    var best = (o && o.hp > 0) ? o : null;
    var bd = best ? len2(best.x - a.x, best.y - a.y) : 0;
    for (var i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0)) continue;
      var d = len2(c.x - a.x, c.y - a.y);
      if (!best || d < bd) { best = c; bd = d; }
    }
    return best;
  }

  function clawTick(st, a, o, dt) {
    var ch = a.ch;
    if (!ch.clawReach) return;                 // not the claw
    if (a.hp <= 0) return;
    if (a.pin && !(a.webT > 0)) return;                         // ⛓️ held by the hook's grab
    if (a.stunT > 0) return;                   // 🥊 stunned by the boxer's uppercut
    // the ultimate IS the strike while it runs: no free swipe on top of a
    // pounce, and none during its planted charge
    if (a.ultAct > 0) return;
    var cd = (ch.cd || 0.5) / (1 + (ch.growCd || 0) * a.hits);
    if (a.lt - a.clawLast < cd) return;
    // OUT OF REACH = NO WEAPON AT ALL. The drawn ball simply stays bare; the
    // talon trails only ever exist on a frame something is inside the reach.
    var pick = clawPick(st, a, o);
    if (!pick) return;
    a.clawLast = a.lt;
    clawSwipe(st, a, pick.t, pick.d, o);
  }

  // ONE 3-FANGED SWIPE. The fan is aimed at whatever it was thrown at (the
  // fighter, or the swarm cell that walked into the reach — the ball turns to
  // face THAT), bites every enemy body inside the same fan, and leaves ONE
  // stack of venom on EACH BODY IT ACTUALLY CUT (2026-12-13: a split swarm is
  // not one poisoned pool — a daughter that was never touched stays clean).
  // The event carries the aim and the body it was aimed at so the page can
  // draw the three talon trails from the same angle the engine cut, on the
  // body it cut.
  function clawSwipe(st, a, tgt, dist, o) {
    var ch = a.ch;
    var aim = Math.atan2(tgt.y - a.y, tgt.x - a.x);
    a.ang = aim; a.wep.ang = aim;
    // v23.5.0 — the swipe is FIXED for the whole match (no growDmg on the
    // claw): the hit growth goes to the POISON (a.poisCur, see growHit).
    var base = ch.dmg;
    var hits = 0;
    var reach = a.r + ch.clawReach;
    // 1 · the fighter itself (a clone's leader is a cell and goes through
    // hurtCell exactly as any other cell hit does). Aimed at itself its angle
    // is exactly the aim, so this pass is the old body gate and nothing more.
    if (o && o.hp > 0) {
      var dx = o.x - a.x, dy = o.y - a.y;
      var d = len2(dx, dy) || 1;
      var da0 = Math.atan2(dy, dx) - aim;
      while (da0 > Math.PI) da0 -= TAU;
      while (da0 < -Math.PI) da0 += TAU;
      if (bodySurfDist(a.x, a.y, o) <= a.r + ch.clawReach && da0 <= ch.clawArc && da0 >= -ch.clawArc && !ghosted(o)) {
        var ux = dx / (d || 1), uy = dy / (d || 1);
        var hx = a.x + ux * (a.r + 2), hy = a.y + uy * (a.r + 2);
        if (o.id === 'clone') {
          hurtCell(st, o, base * STATS.globalDmg * a.pw, hx, hy, a.side, 'claw', 'claw');
        } else {
          hurt(st, a, o, base, hx, hy, 'claw', false);
        }
        if (!knockImmune(o)) { o.kvx += ux * (ch.knock || 0); o.kvy += uy * (ch.knock || 0); }
        growHit(a); hits++;
        addVenomBody(st, o, 1, a);           // the body that was CUT is poisoned
      }
    }
    // 2 · every enemy swarm cell inside the same fan
    for (var i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0)) continue;
      var ddx = c.x - a.x, ddy = c.y - a.y;
      var dd = len2(ddx, ddy) || 1;
      if (dd > reach + c.r) continue;
      var da = Math.atan2(ddy, ddx) - aim;
      while (da > Math.PI) da -= TAU;
      while (da < -Math.PI) da += TAU;
      if (da > ch.clawArc || da < -ch.clawArc) continue;
      var ux2 = ddx / dd, uy2 = ddy / dd;
      hurtCell(st, c, base * STATS.globalDmg * a.pw, a.x + ux2 * (a.r + 1),
               a.y + uy2 * (a.r + 1), a.side, 'claw', 'claw');
      c.kvx += ux2 * (ch.knock || 0) * 0.6;
      c.kvy += uy2 * (ch.knock || 0) * 0.6;
      growHit(a);                            // v23.5.0: a cut cell is a swipe hit too → poison grows
      hits++;
      addVenomBody(st, c, 1, a);             // ...and so is every cell it cut
    }
    if (!hits) return;                         // nothing cut = no venom
    // VENOM — +1 stack on each body the fan opened. Since 2026-12-13 there is
    // no ceiling: a stack is its own clock and falls off after its four bites.
    var vv = (o && o.side !== undefined) ? o.side : (1 - a.side);
    var v = syncVenom(st, vv);
    pushEv(st, { k: 'venom', x: tgt.x, y: tgt.y, s: a.side, v: vv, n: v ? v.n : 0, d: 0 });
    // the fan the page draws: origin, aim angle, victims cut, and the body the
    // fan was aimed at (the rake is stamped on the body it opened)
    pushEv(st, { k: 'clawswipe', x: a.x, y: a.y, s: a.side, c: 'claw',
                 a: aim, d: dist, n: hits, tx: tgt.x, ty: tgt.y, tr: tgt.r });
  }

  /* 🐾 VENOM — one stack pushed onto ONE BODY. Every stack is INDEPENDENT and
     belongs to the body it was cut into (the user, 2026-12-13:
     "독데미지는 중첩이 가능해야해" and, the same day, only the bodies that were
     actually struck are poisoned): it is born with `poisonTicks` (4) bites
     left and its own clock, bites on the poisoner's `poisonTick` (0.90 s)
     beat, and falls off when the last bite is spent. There is NO ceiling — the
     only limit is how fast the claw can lay them down. */
  function addVenomBody(st, ent, k, srcBody) {
    if (!ent || !(k > 0)) return 0;
    var src = srcBody || st.b[1 - ent.side];
    var ticks = (src && src.ch && src.ch.poisonTicks) || 4;
    if (!ent.venom) ent.venom = { stacks: [], n: 0 };
    for (var j = 0; j < k; j++) ent.venom.stacks.push({ ticks: ticks, t: 0, src: src ? src.side : undefined });
    ent.venom.n = ent.venom.stacks.length;
    return ent.venom.n;
  }

  // every live stack standing on a SIDE — the sum over the body in the slot and
  // every living daughter (a popped cell's venom dies with it)
  function venomCount(st, side) {
    var b = st.b[side], n = 0, i;
    if (b && b.venom) n += b.venom.stacks.length;
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.side === side && !c.dead && c.hp > 0 && c.venom) n += c.venom.stacks.length;
    }
    return n;
  }

  // the side summary the page and the checks read: `n` = every live stack of
  // the side, `stacks` = the body-slot cell's own list (on a single fighter
  // both are exactly that body's numbers, as they always were)
  function syncVenom(st, side) {
    var p = st.venom[side];
    if (!p) return null;
    var b = st.b[side];
    p.n = venomCount(st, side);
    if (b && b.venom) p.stacks = b.venom.stacks;
    return p;
  }

  // a cell that divides hands its daughter a COPY of its own stacks — the
  // remaining bites and the elapsed part of the beat included, so the two
  // halves are poisoned exactly alike
  function copyVenom(v) {
    var out = { stacks: [], n: 0 };
    if (!v || !v.stacks) return out;
    for (var i = 0; i < v.stacks.length; i++) {
      out.stacks.push({ ticks: v.stacks[i].ticks, t: v.stacks[i].t, src: v.stacks[i].src });
    }
    out.n = out.stacks.length;
    return out;
  }

  // the old side-level entry point (the engine's public API and every 1v1
  // reader): push k stacks onto the side's body-slot cell
  function addVenom(st, side, k) {
    var b = st.b[side];
    if (!b) return 0;
    addVenomBody(st, b, k, st.b[1 - side]);
    var p = syncVenom(st, side);
    return p ? p.n : 0;
  }

  /* POISON DoT — every live stack bites on the poisoner's own beat, and what a
     body loses is the SUM of the stacks standing ON IT: N stacks alive = N
     bites on each beat. A stack that has bitten `poisonTicks` times leaves the
     list, so a lull drains the venom away one stack at a time instead of
     holding it for the whole match. The same two gauge channels a blow feeds
     are fed here (dealt / taken), and the damage is banked and reported on a
     0.20 s beat so the page gets a readable number instead of sixty per
     second. It is a STATUS, not a strike: a thorn's one-shot SPIKE BARRIER is
     a shield, so venom does not spend it — the cloud simply cannot get through
     while the barrier stands, and the stacks wait (their clocks do not run
     out) until it falls.

     A SWARM IS MANY BODIES, AND EACH ONE IS POISONED ON ITS OWN (2026-12-13).
     A bite lands on the body that carries the stack — the fighter for a single
     opponent, and on a swarm the cells that were actually cut (each daughter
     has its own list; see addVenomBody). The old wide cloud that bit every
     daughter of the side for `venomCloud` of the damage is gone: an untouched
     cell stays clean. On a single body this is exactly the one bar it always
     was, tick for tick. */
  function venomTick(st, dt) {
    if (st.multi) { venomTickMulti(st, dt); return; }
    var NV = st.fighters.length;
    for (var v = 0; v < NV; v++) {
      var p = st.venom[v];
      if (!p) continue;
      var vic = st.b[v];
      // the side summary first, so POISON ×N is right on every frame
      var total = venomCount(st, v);
      p.n = total;
      if (vic && vic.venom) p.stacks = vic.venom.stacks;
      if (!total) continue;
      var sk0 = vic && vic.venom && vic.venom.stacks && vic.venom.stacks[0];
      var src = (sk0 && sk0.src !== undefined && st.b[sk0.src]) ? st.b[sk0.src]
                : (NV === 2 ? st.b[1 - v] : foeOf(st, vic));
      var ch = src && src.ch;
      // nobody to bite, or no living claw to bite for: the stacks just wait
      if (!vic || !(vic.hp > 0) || !src || !ch || !(ch.poisonDps > 0) || !(src.hp > 0)) continue;
      var interval = ch.poisonTick || 0.90;
      // v23.5.0 — the bite reads the claw's LIVE poison (a.poisCur, raised by
      // swipe hits only); a poison tick itself never calls growHit.
      var pDps = (src.poisCur === undefined ? ch.poisonDps : src.poisCur);
      var bite = pDps * STATS.globalDmg * src.pw * interval;
      if (!(bite > 0) || !isFinite(bite)) continue;
      // a standing barrier keeps the cloud out (and is not spent by it) — the
      // side's stacks simply wait behind it
      if (vic.barrier) continue;
      // the body in the slot first (the only one in a 1v1), then every living
      // daughter of the swarm, each on its own stacks
      // ⏳ CHRONOS — the poisoned side's own local clock
      var vdt = dt * ((vic && vic.ts) || 1);
      var tot = venomOn(st, v, vic, bite, interval, vdt), i;
      for (i = 0; i < st.clones.length; i++) {
        var c = st.clones[i];
        if (c.side !== v || c === vic || c.dead || !(c.hp > 0)) continue;
        tot += venomOn(st, v, c, bite, interval, vdt);
      }
      p.n = venomCount(st, v);
      var snum = src ? src.side : (NV === 2 ? 1 - v : v);
      chargeUlt(st, snum, tot * STATS.ultGain);
      chargeUlt(st, v, tot * STATS.ultTake);
      p.acc += tot; p.emitT += vdt;
      if (p.emitT >= 0.20 || vic.hp <= 0) {
        // the bubbles rise off the body carrying the most venom (on a single
        // fighter that is the fighter itself, as it always was)
        var at = venomWorst(st, v, vic);
        pushEv(st, { k: 'poison', x: at.x, y: at.y, s: snum, v: v, d: p.acc });
        p.acc = 0; p.emitT = 0;
      }
    }
  }

  // ONE BODY's own stacks, walked backwards so the ones that fall off are
  // spliced out. Returns the HP they took off THIS body so the gauge and the
  // 'poison' bank get the real number. A body with a standing barrier keeps
  // its stacks (and their clocks) waiting.
  function venomOn(st, v, ent, bite, interval, dt) {
    if (!ent || ent.dead || !(ent.hp > 0)) return 0;
    if (ent.barrier) return 0;
    var list = ent.venom && ent.venom.stacks;
    if (!list || !list.length) return 0;
    var tot = 0, i;
    for (i = list.length - 1; i >= 0; i--) {
      var sk = list[i];
      sk.t += dt;
      while (sk.ticks > 0 && sk.t >= interval) {
        sk.t -= interval; sk.ticks--;
        tot += biteBody(st, v, ent, bite);
      }
      if (sk.ticks <= 0) list.splice(i, 1);
    }
    if (ent.venom) ent.venom.n = list.length;
    return tot;
  }

  // ONE BITE on the body that carries the stack — nobody else takes it
  function biteBody(st, v, ent, bite) {
    if (!(ent.hp > 0)) return 0;
    if (ent.boss && st.boss && st.boss.invuln > 0) return 0;   // 🕷️ RAID thread-drop
    if (ent.webT > 0 && st.boss) bite *= st.boss.cfg.webVuln;  // 🕷️ RAID web-bound
    // 🧛 BLOOD THIN covers the venom too: a body that takes `frail` times every
    // blow takes it from a bite as well (a status is still damage, and without
    // this line the claw's whole DoT walked straight past the one weakness the
    // vampire has).
    if (ent.ch && ent.ch.frail) bite *= ent.ch.frail;
    bite *= dmgScale(st);
    ent.hp -= bite;
    if (ent.hp <= 0) {
      if (ent.id === 'clone') {
        // the cell in the body slot: it pops here, step() hands the slot on
        pushEv(st, { k: 'pop', x: ent.x, y: ent.y, s: v, d: 0 });
        ent.hp = Math.min(ent.hp, 0);
      } else if (!ent.id) {
        popClone(st, ent);                    // a daughter pops
      }
    }
    return bite;
  }

  // the body of a side carrying the most stacks (the 'poison' event's home)
  function venomWorst(st, v, vic) {
    var best = vic, bn = (vic && vic.venom) ? vic.venom.stacks.length : 0, i;
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.side !== v || c.dead || !(c.hp > 0) || !c.venom) continue;
      if (c.venom.stacks.length > bn) { best = c; bn = c.venom.stacks.length; }
    }
    return best || vic;
  }

  /* ------------------------------------------------------------- 🧛 VAMPIRE
     THE SWING (2026-12-14 v2). The scythe no longer turns: it rests, and it
     cuts. This is the fighter's whole ordinary attack, so it follows the CLAW's
     pattern (pick a body inside a reach, then commit to one strike) instead of
     the spinning weapons' (a blade dragged round by the clock).

       · REST — the body turns slowly toward the nearest enemy BODY (a swarm's
         daughter counts as a body, exactly as it does for the claw) and the
         blade sways a few degrees around that line. A resting blade cuts
         nothing at all.
       · TRIGGER — the moment anything stands inside the crescent's reach and
         `cd` has passed since the last swing STARTED, the swing is thrown down
         that body's line.
       · WIND — `swingWind` (0.10 s) cocking the blade behind the line, the
         short way round.
       · SWING — `swingDur` (0.15 s) sweeping `swingArc` (2.30 rad) through it,
         eased like a whip. Every enemy body the steel passes over is cut ONCE
         per swing (the `swN` cut mark each body carries), tested against the
         very same wepParts()/partDist() the page draws.
       · then the blade drifts back to its rest angle while the clock waits out
         `cd`. `cd` is the ATTACK SPEED and the only knob this build balances
         on (the user: 공격력을 낮추기보다 공격속도를 낮춰서).

     What a cut is worth is the roster's own line: `dmg x (1 + growDmg x hits)
     x vampMul`, put through hurt()/hurtCell() with globalDmg x pw, and the
     drain is read off the HP that was actually booked (vampHeal). */
  function lerpA(a0, a1, f) {                 // always the short way round
    var d = a1 - a0;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    return normA(a0 + d * f);
  }

  // the nearest enemy body whose circle is inside `reach` (the leader and every
  // living daughter are the same kind of target — see clawPick)
  function vampPick(st, a, o, reach) {
    var best = null, bd = 0, i;
    if (o && o.hp > 0) {
      var d = len2(o.x - a.x, o.y - a.y);
      if (d <= reach + o.r) { best = o; bd = d; }
    }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0)) continue;
      var cd2 = len2(c.x - a.x, c.y - a.y);
      if (cd2 > reach + c.r) continue;
      if (!best || cd2 < bd) { best = c; bd = cd2; }
    }
    return best;
  }

  function vampSwing(st, a, o, dt) {
    var ch = a.ch;
    if (a.id !== 'vampire') return;            // ⚔️ the berserker has its own swing
    if (!(ch.swingArc > 0)) return;            // not the vampire
    if (a.hp <= 0) return;
    if (a.pin && !(a.webT > 0)) return;                         // ⛓️ held by the hook's grab
    if (a.stunT > 0) return;                   // 🥊 stunned by the boxer's uppercut
    if (a.ultAct > 0) return;                  // the bat owns the body
    if (!a.restInit) { a.restA = a.wep.ang; a.restInit = true; }
    var wind = ch.swingWind === undefined ? 0.10 : ch.swingWind;
    var dur = ch.swingDur === undefined ? 0.15 : ch.swingDur;

    if (a.swT >= 0) {
      a.swT += dt;
      var t = a.swT;
      a.wep.angVel = 0;
      a.ang = a.swAim;
      if (t < wind) {
        var f = wind > 0 ? t / wind : 1;
        a.wep.ang = lerpA(a.swZero, a.swFrom, 1 - (1 - f) * (1 - f));
      } else if (t < wind + dur) {
        var g = (t - wind) / dur;
        var e = 1 - Math.pow(1 - g, 3);          // a whip: fast, then settling
        var prev = a.wep.ang;
        // 🧛 THE SWEEP IS THE FULL ARC — since v3 the scythe throws 3.80 rad,
        // which is WIDER than half a turn, so the angle may never be eased the
        // "short way round" (that would quietly fold a 218° swing back into a
        // 142° one in the opposite direction). It steps along the arm it was
        // thrown with: swFrom + sign x swingArc, unwrapped, then normalised.
        a.wep.ang = normA(a.swFrom + a.swSign * ch.swingArc * e);
        vampSweep(st, a, o, prev, a.wep.ang);
        if (g >= 1) a.swT = -1;
      } else {
        a.swT = -1;
      }
      if (a.swT >= 0) return;                  // mid-swing: no rest pose yet
    }

    // REST POSE (v4, 2026-12-14 — the user: "낫이 상대방을 가르키지 않았으면
    // 좋겠어 베는 준비를 하는거니깐 상대의 옆을 향하게 해야할듯") — the BODY
    // keeps facing the nearest enemy body, but the scythe is no longer held down
    // that line: it is cocked `swingRest` (1.25 rad ≈ 72°) off it, out to the
    // side the NEXT swing will wind up from. So the blade reads as "cocked to
    // cut", never as a lance pointed at the opponent — and because the side
    // alternates with the swing number, the wind-up is always the short 0.65 rad
    // pull from the rest pose back to `swFrom`, and the recovery after a cut
    // relaxes forward from `swTo` on the SAME side instead of snapping across.
    // (`swingRest` is 1.15..1.35 rad: past a quarter turn so it clearly is not
    // aimed, short of a right angle so it never reads as a blade behind the
    // back — where the sweep cannot reach.)
    var face = clawNear(st, a, o);
    var tgt = face ? Math.atan2(face.y - a.y, face.x - a.x)
                   : (len2(a.vx, a.vy) > 6 ? Math.atan2(a.vy, a.vx) : a.restA);
    a.restA = angTo(a.restA, tgt, 3.4 * dt);
    a.ang = a.restA;
    var restOff = ch.swingRest === undefined ? 1.25 : ch.swingRest;
    var nextSign = (((a.swN || 0) + 1) & 1) ? 1 : -1;
    a.wep.ang = normA(a.restA - nextSign * restOff
                      + 0.085 * Math.sin(st.t * 1.55 + a.side * 2.1));
    a.wep.angVel = 0;

    // TRIGGER — anything inside the crescent's reach, once `cd` has passed
    if (a.lt - a.swLast < (ch.cd || 0.5)) return;
    var reach = a.r + (ch.len || 0) * (ch.swingReach === undefined ? 1.2 : ch.swingReach);
    var pick = vampPick(st, a, o, reach);
    if (!pick) return;
    a.swLast = a.lt; a.swT = 0; a.swN = (a.swN || 0) + 1;
    a.swAim = Math.atan2(pick.y - a.y, pick.x - a.x);
    a.swSign = (a.swN & 1) ? 1 : -1;
    a.swZero = a.wep.ang;
    var half = ch.swingArc * 0.5;
    a.swFrom = normA(a.swAim - a.swSign * half);
    a.swTo = normA(a.swFrom + a.swSign * ch.swingArc);   // unwrapped from swFrom
    // the sweep the page draws: where it starts, where it ends, how far the
    // steel reaches and which body it was aimed at
    pushEv(st, { k: 'vampswing', x: a.x, y: a.y, s: a.side, c: 'vampire',
                 a: a.swAim, a0: a.swFrom, a1: a.swTo, d: reach, dir: a.swSign,
                 r: a.r + (ch.len || 0), tx: pick.x, ty: pick.y,
                 wind: wind, dur: dur, arc: ch.swingArc });
  }

  // ONE SWING's cutting pass: the blade walks from a0 to a1 and every enemy
  // body it is drawn over is cut (once — `ent.swCut` holds the swing number).
  function vampSweep(st, a, o, a0, a1) {
    var ch = a.ch;
    var base = ch.dmg * (1 + (ch.growDmg || 0) * a.hits);
    if (ch.bloodMax) base *= vampMul(a);
    var span = a1 - a0;
    while (span > Math.PI) span -= TAU;
    while (span < -Math.PI) span += TAU;
    // ~0.10 rad a sample: the blade walks ~0.25 rad a frame and a body is ~4.5
    // units across, so two or three samples make the sweep continuous for the
    // hit test exactly as it is for the eye
    var n = Math.max(1, Math.ceil(Math.abs(span) / 0.10));
    var cand = [];
    if (o && o.hp > 0) cand.push(o);
    foePushAll(st, a, o, cand);   // ♟️ v20 — 2v2 / FFA: every living hostile body
    for (var i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
      cand.push(c);
    }
    var kn = ch.knock || 0;
    for (var s = 0; s <= n; s++) {
      var ang = normA(a0 + span * (s / n));
      var parts = wepParts(a, ang);
      if (!parts.length) continue;
      for (var j = 0; j < cand.length; j++) {
        var ent = cand[j];
        if (ent.swCut === a.swN || ent.dead || !(ent.hp > 0)) continue;
        var hit = null;
        for (var k = 0; k < parts.length; k++) {
          var h = partBodyDist(parts[k], ent);
          if (h.d <= 0) { hit = h; break; }
        }
        if (!hit) continue;
        if (ghosted(ent)) continue;            // 🥊 the weaving boxer is a ghost
        ent.swCut = a.swN;                     // one cut per body per swing
        var ux = ent.x - a.x, uy = ent.y - a.y;
        var ul = len2(ux, uy) || 1;
        ux /= ul; uy /= ul;
        if (ent.ch && ent.ch.id === 'clone') {
          var amt = base * STATS.globalDmg * a.pw;
          if (hurtCell(st, ent, amt, hit.x, hit.y, a.side, 'sword', a.id) && ch.lifesteal) {
            vampHeal(st, a, amt * dmgScale(st), hit.x, hit.y);      // a cell pays the drain too
          }
          ent.kvx += ux * kn * 0.8; ent.kvy += uy * kn * 0.8;
        } else {
          hurt(st, a, ent, base, hit.x, hit.y, 'sword', false);
          if (!knockImmune(ent)) { ent.kvx += ux * kn; ent.kvy += uy * kn; }
        }
        growHit(a);
        a.wep.last = a.lt;
        if (a.hp <= 0) return;
      }
    }
  }

  /* ⚔️ THE GREATSWORD'S SWING — the vampire's pattern, in a heavier hand (the
     user's ask: "뱀파이어식 사거리 스윙"). `omega` is 0, so nothing spins: the
     blade keeps a rest pose cocked off the line to the opponent and, the moment
     anything stands inside its reach, it cocks back over swingWind and throws
     ONE arc of swingArc radians through it in swingDur. Every body the steel is
     drawn over is cut once that swing (the same wepParts silhouette the page
     paints), so the picture and the hitbox stay one thing. The whole clock —
     wind-up, sweep AND cooldown — is divided by the Fury's attack multiplier,
     so a dying berserker visibly swings faster while each blow stays the same
     length of steel. */
  function greatSwing(st, a, o, dt) {
    var ch = a.ch;
    if (!ch || ch.id !== 'berserker') return;
    if (!(ch.swingArc > 0)) return;
    if (a.hp <= 0) return;
    if (a.pin && !(a.webT > 0)) return;                         // ⛓️ held by the hook's grab
    if (a.stunT > 0) return;                   // 🥊 stunned by the boxer's uppercut
    if (a.ultAct > 0) return;                  // the self-impale owns the body
    if (!a.restInit) { a.restA = a.wep.ang; a.restInit = true; }
    var atk = berserkAtk(a);
    var wind = (ch.swingWind === undefined ? 0.10 : ch.swingWind) / atk;
    var dur = (ch.swingDur === undefined ? 0.15 : ch.swingDur) / atk;

    if (a.swT >= 0) {
      a.swT += dt;
      var t = a.swT;
      a.wep.angVel = 0;
      a.ang = a.swAim;
      if (t < wind) {
        var f = wind > 0 ? t / wind : 1;
        a.wep.ang = lerpA(a.swZero, a.swFrom, 1 - (1 - f) * (1 - f));
      } else if (t < wind + dur) {
        var g = (t - wind) / dur;
        var e = 1 - Math.pow(1 - g, 3);          // a heavy whip: fast, then settling
        var prev = a.wep.ang;
        // the arc is WIDER than a half turn? no — 2.95 rad is just under π, but
        // it is still thrown along its own arm (swFrom + sign x arc, unwrapped)
        // rather than eased "the short way", so the two directions stay distinct
        a.wep.ang = normA(a.swFrom + a.swSign * ch.swingArc * e);
        greatSweep(st, a, o, prev, a.wep.ang);
        if (g >= 1) a.swT = -1;
      } else {
        a.swT = -1;
      }
      if (a.swT >= 0) return;                  // mid-swing: no rest pose yet
    }

    // REST POSE — the body keeps facing the nearest enemy body while the
    // greatsword is held COCKED swingRest (1.15 rad ≈ 66°) off that line, out
    // to the side the next swing will wind up from. So the blade reads as a
    // sword carried on the shoulder to cut with, never as a lance pointed at the
    // foe, and the side alternates with the swing number so the wind-up is
    // always the short pull back to swFrom and the recovery never snaps across.
    var face = clawNear(st, a, o);
    var tgt = face ? Math.atan2(face.y - a.y, face.x - a.x)
                   : (len2(a.vx, a.vy) > 6 ? Math.atan2(a.vy, a.vx) : a.restA);
    a.restA = angTo(a.restA, tgt, 3.4 * dt);
    a.ang = a.restA;
    var restOff = ch.swingRest === undefined ? 1.15 : ch.swingRest;
    var nextSign = (((a.swN || 0) + 1) & 1) ? 1 : -1;
    a.wep.ang = normA(a.restA - nextSign * restOff
                      + 0.055 * Math.sin(st.t * 1.35 + a.side * 2.1));
    a.wep.angVel = 0;

    // TRIGGER — anything inside the blade's reach, once `cd` (Fury-adjusted) has
    // passed. The reach is the drawn point: a.r + len x swingReach.
    if (a.lt - a.swLast < (ch.cd || 0.5) / atk) return;
    var reach = a.r + (ch.len || 0) * (ch.swingReach === undefined ? 1.0 : ch.swingReach);
    var pick = vampPick(st, a, o, reach);
    if (!pick) return;
    a.swLast = a.lt; a.swT = 0; a.swN = (a.swN || 0) + 1;
    a.swAim = Math.atan2(pick.y - a.y, pick.x - a.x);
    a.swSign = (a.swN & 1) ? 1 : -1;
    a.swZero = a.wep.ang;
    var half = ch.swingArc * 0.5;
    a.swFrom = normA(a.swAim - a.swSign * half);
    a.swTo = normA(a.swFrom + a.swSign * ch.swingArc);
    pushEv(st, { k: 'bserkswing', x: a.x, y: a.y, s: a.side, c: 'berserker',
                 a: a.swAim, a0: a.swFrom, a1: a.swTo, d: reach, dir: a.swSign,
                 r: a.r + (ch.len || 0), tx: pick.x, ty: pick.y,
                 wind: wind, dur: dur, arc: ch.swingArc, rage: berserkRage(a),
                 awake: a.awake ? 1 : 0 });
  }

  // ONE SWING's cutting pass — identical in shape to the scythe's: the blade
  // walks from a0 to a1 in ~0.10 rad samples, and every enemy body it is drawn
  // over is cut once (`ent.swCut` holds the swing number). The blow carries the
  // fighter's own growth and Blood Fury, and it books as its own damage kind
  // ('berserk') so the hit plays THIS fighter's steel and not the sword's.
  function greatSweep(st, a, o, a0, a1) {
    var ch = a.ch;
    var base = ch.dmg * (1 + (ch.growDmg || 0) * a.hits) * berserkRage(a);
    var span = a1 - a0;
    while (span > Math.PI) span -= TAU;
    while (span < -Math.PI) span += TAU;
    var n = Math.max(1, Math.ceil(Math.abs(span) / 0.10));
    var cand = [];
    if (o && o.hp > 0) cand.push(o);
    foePushAll(st, a, o, cand);   // ♟️ v20 — 2v2 / FFA: every living hostile body
    for (var i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
      cand.push(c);
    }
    var kn = ch.knock || 0;
    for (var s = 0; s <= n; s++) {
      var ang = normA(a0 + span * (s / n));
      var parts = wepParts(a, ang);
      if (!parts.length) continue;
      for (var j = 0; j < cand.length; j++) {
        var ent = cand[j];
        if (ent.swCut === a.swN || ent.dead || !(ent.hp > 0)) continue;
        var hit = null;
        for (var k = 0; k < parts.length; k++) {
          var h = partBodyDist(parts[k], ent);
          if (h.d <= 0) { hit = h; break; }
        }
        if (!hit) continue;
        if (ghosted(ent)) continue;            // 🥊 the weaving boxer is a ghost
        ent.swCut = a.swN;                     // one cut per body per swing
        var ux = ent.x - a.x, uy = ent.y - a.y;
        var ul = len2(ux, uy) || 1;
        ux /= ul; uy /= ul;
        if (ent.ch && ent.ch.id === 'clone') {
          var amt = base * STATS.globalDmg * a.pw;
          if (hurtCell(st, ent, amt, hit.x, hit.y, a.side, 'berserk', a.id)) {
            shove(ent, ux * kn * 0.8, uy * kn * 0.8);
          }
        } else {
          hurt(st, a, ent, base, hit.x, hit.y, 'berserk', false);
          if (!knockImmune(ent)) { ent.kvx += ux * kn; ent.kvy += uy * kn; }
        }
        growHit(a);
        a.wep.last = a.lt;
        if (a.hp <= 0) return;
      }
    }
  }

  /* 🧛 PIERCING BLOOD — the ultimate (v5, 2026-12-14; the user's own design:
     "필살기는 차라리 체력을 소모해서 레이저를 쏘는게 좋겠다 슈터 레이저랑 비슷한
     느낌으로", with 주술회전 쵸소우의 천혈 as the picture, plus v5's two orders:
     "다단히트 ... 지속시간이 줄어드는 느낌 ... 얇은 피를 쏘는 느낌으로 ...
     관통 공격이고" and "필살기 발동 시간동안은 상대를 추격하는거야").

       CHARGE (ultWind 0.35 s) — planted. The blood the cast already paid for
                  (payBlood, at the cast frame) is compressed in front of the
                  body, and the firing line follows the nearest enemy BODY — a
                  swarm's daughter included — with a short lead.
       FIRE      — ONE THIN high-pressure JET, half the width of the shooter's
                  MEGA LASER and the SAME width whatever the cast paid
                  (`ultBeam` 1.22 u): a RAY, so every enemy body whose circle
                  the line crosses is cut (a swarm loses every cell on it).
                  While it pours the line TURNS after the nearest enemy body at
                  `ultTrack` 4.6 rad/s — the foe is chased, and the wall the
                  stream ends on travels with it.
       TICKS     — not one blow but MANY: every `ultTick` 0.07 s of the fire
                  phase the jet cuts every body on the line again for the same
                  `bloodTickDmg()` (1.50 HP since v6). The length of the fire
                  phase is what the blood paid for (`bloodBeamDur`), so a longer
                  stream simply lands more of them.

     What the whole cast is worth still comes from the PRICE, not from the
     roster's damage dials: since v6 the pour collects `bloodTotal()` — the
     ticks the bought time allows x `bloodTickDmg()` (21 x 1.50 = 31.5 HP for
     the 20 HP price). Nothing rides the jet back: no drain, no Bloodlust, no
     growth (the
     user: "필살기 적중시 흡혈도 빼", "저체력 Bloodlust 배수를 곱하지 말고 ...
     소모한 체력에만 비례"). */

  // the nearest living enemy BODY (a swarm's daughter counts as one, exactly as
  // it does for the scythe) — what the stream chases while it fires
  function bloodTarget(st, a, o) {
    var best = null, bd = 0, i;
    if (o && !o.dead && o.hp > 0) { best = o; bd = len2(o.x - a.x, o.y - a.y); }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c === o || c.team === a.team || c.dead || !(c.hp > 0)) continue;
      var d = len2(c.x - a.x, c.y - a.y);
      if (!best || d < bd) { best = c; bd = d; }
    }
    return best;
  }

  // where a ray from (x, y) down `ang` meets the arena WALL — the point the
  // stream ends on, and where the page throws its splatter
  function beamWall(x, y, ang) {
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var tx = ux > 1e-9 ? (W - x) / ux : (ux < -1e-9 ? (0 - x) / ux : 1e9);
    var ty = uy > 1e-9 ? (H - y) / uy : (uy < -1e-9 ? (0 - y) / uy : 1e9);
    var t = Math.min(tx, ty);
    if (!(t > 0) || !isFinite(t)) t = 0;
    return { x: x + ux * t, y: y + uy * t, t: t };
  }

  // ONE TICK of the stream: every enemy body whose circle the ray crosses takes
  // the same constant blow in this instant, and the point the jet ends on the
  // wall is named on the event so the page's splatter sits where blood hits stone
  function bloodTick(st, a, dmg, half) {
    var bu = a.ultAim === undefined ? a.ang : a.ultAim;
    var bux = Math.cos(bu), buy = Math.sin(bu);
    var mul = STATS.globalDmg * (a.pw === undefined ? 1 : a.pw);
    var list = [], li0, F0 = st.fighters;
    for (li0 = 0; li0 < F0.length; li0++) if (li0 !== a.side && F0[li0].team !== a.team) list.push(F0[li0]);
    for (li0 = 0; li0 < st.clones.length; li0++) if (st.clones[li0].team !== a.team) list.push(st.clones[li0]);
    var i, b2;
    for (i = 0; i < list.length; i++) {
      b2 = list[i];
      if (!b2 || b2 === a || b2.dead || !(b2.hp > 0)) continue;
      if (b2.team === a.team) continue;
      var ray = rayDist(b2.x, b2.y, a.x, a.y, bux, buy);
      if (isPyrBody(b2) ? (segBodyDist(b2, a.x, a.y, a.x + bux * 200, a.y + buy * 200).d > half) : (ray.d > b2.r + half)) continue;
      // the near face of the body — where the jet enters it (the splatter's home)
      var back = Math.sqrt(Math.max(0, b2.r * b2.r - ray.d * ray.d));
      var ht = Math.max(0, ray.t - back);
      var hx = a.x + bux * ht, hy = a.y + buy * ht;
      if (b2.ch && b2.ch.id === 'clone') {
        // a cell is a cell: the same HP a body would take, booked through the
        // cell path (and never a drain — the jet drinks nothing)
        if (hurtCell(st, b2, dmg, hx, hy, a.side, 'blood', a.id)) {
          shove(b2, bux * 6, buy * 6);
        }
      } else {
        if (ghosted(b2)) continue;             // 🥊 the jet passes through the ghost
        // hurt() books amount x globalDmg x pw, so the amount handed over is
        // the wanted tick divided back out — the bar loses exactly `dmg`
        hurt(st, a, b2, mul > 0 ? dmg / mul : dmg, hx, hy, 'blood', false, true);
        shove(b2, bux * 6, buy * 6);
      }
    }
    var wall = beamWall(a.x, a.y, bu);
    pushEv(st, { k: 'bloodwall', x: wall.x, y: wall.y, a: bu, hw: half, s: a.side });
    st.shake = Math.min(1.2, st.shake + 0.03);
  }

  function bloodBeamStep(st, a, o, dt, t, wind) {
    var ch = a.ch;
    // 🧛 PLANTED FOR THE WHOLE CAST (2026-12-14, the user: "필살기 쏘는동안은
    // 제자리에 있게 해줘") — not just the 0.35 s charge: the vampire stands
    // still for the charge AND for the pour (1.50 s at 100 HP, up to 2.40 s
    // overhealed), the shooter's MEGA LASER pose. The feet are re-asserted on
    // every frame of the cast, so a bounce, a knock or a body pressed into it
    // cannot slide it off the spot, and `releaseUlt` hands the walk back on the
    // frame the pour ends (endUlt). `ultHeld` is what keeps its own walk off.
    if (a.ultHeld && a.ultPinX !== undefined) {
      a.x = a.ultPinX; a.y = a.ultPinY;
      a.vx = 0; a.vy = 0;
      a.kvx = 0; a.kvy = 0; a.kHold = 0;
    }
    if (t < wind) {
      var who0 = bloodTarget(st, a, o);
      if (who0) a.ultAim = aimAt(a, who0, 0.20 * (wind - t));   // a short lead while it gathers
      else if (a.ultAim === undefined) a.ultAim = a.ang;
      a.ang = a.ultAim; a.wep.ang = a.ultAim; a.wep.angVel = 0;
      return;
    }
    var half = ch.ultBeam === undefined ? 1.22 : ch.ultBeam;
    var cost = a.ultPaid === undefined ? 0 : a.ultPaid;
    var tick = ch.ultTick === undefined ? 0.07 : ch.ultTick;
    var tdm = bloodTickDmg(ch);
    if (!a.ultFireOn) {
      a.ultFireOn = true;
      if (a.ultAim === undefined) a.ultAim = aimAt(a, o, 0);
      a.ultTickT = 0;                          // the first cut lands one `ultTick` in
      // the event the page opens the stream with: where it leaves, which way,
      // how thick it is, how long it will pour, and what it cost. The width is
      // the very number the hit test below uses, so they can never disagree.
      pushEv(st, { k: 'bloodbeam', x: a.x, y: a.y, s: a.side, c: a.id, a: a.ultAim,
                   hw: half, cost: cost, dur: a.ultBeamDur || 0, tick: tick,
                   per: tdm, d: bloodTotal(ch, cost) });
      st.shake = Math.min(1.2, st.shake + 0.26);
    }
    // THE CHASE — every frame the line turns toward the nearest enemy body at
    // `ultTrack` rad/s (a short lead, so a body that walks is answered rather
    // than left behind). A body that never moves therefore holds the line, and
    // one that strafes is followed: the stream is a hose, not a locked laser.
    var who = bloodTarget(st, a, o);
    if (who) {
      // a SHORT lead only (0.05 s): the stream should read as cutting through
      // the body, not as shooting past it — the turning rate carries the rest
      var want = aimAt(a, who, 0.05);
      a.ultAim = angTo(a.ultAim, want, (ch.ultTrack || 4.6) * dt);
    }
    a.ang = a.ultAim; a.wep.ang = a.ultAim; a.wep.angVel = 0;
    // THE TICKS — the stream cuts on its own clock, for as long as the price
    // bought. Every body on the line takes the same blow on every one of them.
    a.ultTickT = (a.ultTickT || 0) + dt;
    while (a.ultTickT >= tick) {
      a.ultTickT -= tick;
      bloodTick(st, a, tdm, half);
    }
  }

  /* ⚔️ SELF IMPALE — the berserker's one cast (2026-12-15, the user's design:
     "대검을 들어올려 자기 자신을 직접 찌르는 모션으로 자해"). NO cut-in, no
     beam, no blow on the opponent — the whole cast is the fighter turning its
     own blade on itself, and the engine owns exactly the beat the price lands.

       RAISE (ultWind 0.46 s) — planted. The page hauls the greatsword off its
              shoulder and turns the point down over the body.
       PLUNGE (ultStab 0.18 s) — the blade is driven down THROUGH the body (the
              page draws the hilt above and the point coming out underneath,
              behind the ball). On the frame the plunge lands the price is paid:
              `selfStabCost()` — 20 % of the HP held right now, never the last
              1 HP — and the 'selfstab' event carries the amount the bar lost.
       HOLD (the rest of ultDur 1.20 s) — the blade stays buried, the body
              planted, and the bar it just spent starts feeding both passives
              (Blood Fury rises with the missing HP, and if the price crossed
              `awakeAt` the fighter is already awake).

     No ultimate gauge is banked by a self-inflicted wound (chargeUlt is never
     called), nothing is drained, and the released feet come back on the frame
     the plunge ends. If the bar is already at the floor the price is 0 and the
     cast is simply refused a payout — it can never kill its own fighter. */
  function selfStabStep(st, a, o, dt, t, wind) {
    var ch = a.ch;
    var stab = ch.ultStab || 0.18;
    if (t < wind) return;                     // ① the raise: the page animates it
    if (t < wind + stab) return;              // ② the plunge, on its way in
    if (!a.stabbed) {
      // ③ THE POINT GOES IN — one frame pays the whole price
      a.stabbed = true;
      var cost = selfStabCost(a);
      a.ultPaid = cost;
      if (cost > 0) {
        a.hp -= cost;
        a.paid = (a.paid || 0) + cost;
      }
      pushEv(st, { k: 'selfstab', x: a.x, y: a.y, s: a.side, c: a.id,
                   d: cost, hp: a.hp, awake: a.awake ? 1 : 0 });
      st.shake = Math.min(1.2, st.shake + 0.55);
      // the feet are handed back on the frame the sword is already in
      if (a.ultHeld) releaseUlt(a);
    }
  }

  /* -------------------------------------------------------------- weapons */
  // The ONE description of a weapon's shape, in world units. The hit test and
  // the page's renderer both read it, so what is drawn is exactly what is hit.
  function wepLen(b) {
    var ch = b.ch;
    // ⛓️ the hook's chain grows with its landed blows (see hookLen) — and its
    // ultimate is the chain itself, never a colossal blade, so this answers
    // first: `ultLen` (set on every cast) must not freeze the grown chain
    if (ch.id === 'hook') return hookLen(b);
    // an ultimate blade (Excalibur's greatsword, the thunder head, the crimson
    // lance) IS the weapon while it is up, so the drawn length and the hit test
    // stay one shape
    if (b.ultAct > 0 && b.ultLen > 0) return b.ultLen;
    return ch.len + (ch.growLen ? ch.growLen * b.hits : 0);   // no lenMax
  }

  function wepParts(b, ang) {
    var ch = b.ch;
    // a colossal weapon can have its own silhouette (Excalibur's greatsword is
    // parallel-edged where the normal saber tapers); the hit test and the
    // renderer both read whichever one is up
    var s = (b.ultAct > 0 && ch.ultShape) ? ch.ultShape : ch.shape;
    if (!s) return [];
    // an ultimate grows the blade in BOTH directions — longer and wider — and
    // this is still the one shape the hit test and the renderer share
    var uw = (b.ultAct > 0 && ch.ultW) ? ch.ultW : 1;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var px = -uy, py = ux;
    var x1 = b.x + ux * b.r * 0.85, y1 = b.y + uy * b.r * 0.85;
    var L = wepLen(b);
    var x2 = b.x + ux * (b.r + L), y2 = b.y + uy * (b.r + L);
    var out = [];
    if (s.kind === 'blade') {
      var w0 = s.w0 * uw, w1 = s.w1 * uw, tip = (s.tip || 0) * uw;
      out.push({ t: 'poly', p: [
        x1 + px * w0, y1 + py * w0,
        x2 + px * w1, y2 + py * w1,
        x2 + ux * tip, y2 + uy * tip,
        x2 - px * w1, y2 - py * w1,
        x1 - px * w0, y1 - py * w0
      ] });
    } else if (s.kind === 'spear') {
      out.push({ t: 'cap', x1: x1, y1: y1, x2: x2, y2: y2, r: s.w0 * uw });
      out.push({ t: 'poly', p: [
        x2 + px * s.w1 * uw, y2 + py * s.w1 * uw,
        x2 + ux * s.tip * uw, y2 + uy * s.tip * uw,
        x2 - px * s.w1 * uw, y2 - py * s.w1 * uw
      ] });
      out.push({ t: 'poly', p: [
        x1 + px * s.w1 * uw, y1 + py * s.w1 * uw,
        x1 - ux * s.tip * uw, y1 - uy * s.tip * uw,
        x1 - px * s.w1 * uw, y1 - py * s.w1 * uw
      ] });
    } else if (s.kind === 'scythe') {
      // 🧛 REAPER SCYTHE (v5, 2026-12-14 — the user's reference: "낫도 그냥
      // 이런게 더 담백하고 멋있다", a plain classic scythe). Two pieces, and
      // the hit test and the page both walk these very parts, so the steel on
      // screen and the steel that bites are one shape:
      //
      //   · THE SHAFT — a slightly S-curved dark rod, emitted as a CHAIN of
      //     short caps (`shaftSegs`) that follow the bow. A curve drawn as one
      //     straight cap would put the rod outside the shape that is hit; a
      //     chain keeps the picture and the hitbox the same curve.
      //   · THE BLADE — one cubic curve in (u along the shaft, v across it),
      //     every control point a FRACTION of the blade length L, swept into a
      //     ribbon of `segs` convex quads whose half-width tapers from w0 at the
      //     joint to w1 at the point (long, slim, sharp — the reference).
      var SN = s.shaftSegs || 4;
      var bow = s.shaftBow === undefined ? 0.78 : s.shaftBow;
      var sr0 = (s.shaftR === undefined ? 0.52 : s.shaftR) * uw;
      var prevP = null, sn, sf0, boff, du0, dx0, dy0;
      for (sn = 0; sn <= SN; sn++) {
        sf0 = sn / SN;
        // 0 at the fist and 0 at the top, with the S phase riding on the bow
        boff = (Math.sin(sf0 * Math.PI) * bow + Math.sin(sf0 * Math.PI * 2) * bow * 0.34);
        du0 = b.r * 0.85 + L * sf0;
        dx0 = b.x + ux * du0 + px * boff;
        dy0 = b.y + uy * du0 + py * boff;
        if (prevP) {
          out.push({ t: 'cap', x1: prevP[0], y1: prevP[1], x2: dx0, y2: dy0,
                     r: sr0 * (1 - 0.16 * sf0), seg: sf0 });
        }
        prevP = [dx0, dy0];
      }
      var SG = s.segs || 9;
      var loc = [], si, sf;
      for (si = 0; si <= SG; si++) {
        sf = si / SG;
        var gf = 1 - sf;
        // B(f) = g³P0 + 3g²fP1 + 3gf²P2 + f³P3 (P0 sits on the shaft's line)
        var bu = gf * gf * gf * 0.92 + 3 * gf * gf * sf * s.p1u +
                 3 * gf * sf * sf * s.p2u + sf * sf * sf * s.p3u;
        var bv = 3 * gf * gf * sf * s.p1v + 3 * gf * sf * sf * s.p2v +
                 sf * sf * sf * s.p3v;
        loc.push([b.r + bu * L, bv * L]);
      }
      for (si = 0; si < SG; si++) {
        var A = loc[si], B = loc[si + 1];
        var du = B[0] - A[0], dv = B[1] - A[1];
        var dl = Math.sqrt(du * du + dv * dv) || 1;
        var nu = -dv / dl, nv = du / dl;              // the ribbon's own normal
        var wa = (s.w0 + (s.w1 - s.w0) * (si / SG)) * uw;
        var wb = (s.w0 + (s.w1 - s.w0) * ((si + 1) / SG)) * uw;
        var quad = [];
        var corners = [[A[0] + nu * wa, A[1] + nv * wa],
                       [B[0] + nu * wb, B[1] + nv * wb],
                       [B[0] - nu * wb, B[1] - nv * wb],
                       [A[0] - nu * wa, A[1] - nv * wa]];
        for (var qi = 0; qi < 4; qi++) {
          var lu = corners[qi][0], lv = corners[qi][1];
          quad.push(b.x + ux * lu + px * lv, b.y + uy * lu + py * lv);
        }
        out.push({ t: 'poly', p: quad, seg: si / SG });
      }
    } else if (s.kind === 'chain') {
      // ⛓️ HOOK v2 — THE CHAIN SCYTHE. Three pieces, and the page paints the
      // very parts this hit test walks:
      //
      //   · THE CHAIN — `links` rings walked as `link` parts. Since v2 their
      //     stations are the BODY'S OWN CHAIN (`b.chn`, see hookChainStep), so
      //     the links on screen are a simulated multi-joint chain: they stream
      //     behind the walk and whip through a swing instead of standing out
      //     like a rod. A `link` part is refused by partDist(), so the chain is
      //     silhouette only — the damage is the crescent at the end.
      //   · THE SWEEP'S OWN SHAPE — while the engine samples a swing (`ang`
      //     differs from the live `wep.ang`) the chain is laid along the
      //     sampled line with the lag's own bow, and its joint is the exact
      //     point the live chain is pinned to on that angle, so the blade the
      //     hit test walks is the blade the eye sees on that frame.
      //   · THE SCYTHE — one crescent hanging off the joint, swept to the side
      //     the swing travels, as a ribbon of convex quads down a curved
      //     centreline with the half width tapering to the point. Same
      //     construction as the vampire's scythe: the drawn steel and the
      //     biting steel are one.
      var HN = Math.max(2, s.links || 8);
      var HBL = s.bladeLen || 4.8;
      var HTIP = HBL * 0.62;                        // how much of `len` the blade owns
      var HLR = Math.max(0.8, L - HTIP);             // the chain's own length
      var hLR = (s.linkR === undefined ? 0.54 : s.linkR) * uw;
      var hLead = b.chLead >= 0 ? 1 : -1;
      var hPts = [], hi2, hf, hq;
      var hLive = !!(b.chn && b.chn.pts && ang === b.wep.ang);
      if (hLive) {
        for (hi2 = 0; hi2 <= HN; hi2++) {
          var hn = b.chn.pts[hi2];
          hPts.push([hn.x, hn.y]);
        }
      } else {
        var hSg = (s.sag === undefined ? 2.4 : s.sag) * -hLead;
        for (hi2 = 0; hi2 <= HN; hi2++) {
          hf = hi2 / HN;
          var hOff = hSg * Math.sin(Math.PI * hf) * (1 - 0.22 * hf);
          hPts.push([b.x + ux * (b.r * 0.85 + HLR * hf) + px * hOff,
                     b.y + uy * (b.r * 0.85 + HLR * hf) + py * hOff]);
        }
      }
      for (hi2 = 1; hi2 <= HN; hi2++) {
        out.push({ t: 'link', x1: hPts[hi2 - 1][0], y1: hPts[hi2 - 1][1],
                   x2: hPts[hi2][0], y2: hPts[hi2][1],
                   r: hLR, i: hi2 - 1, n: HN });
      }
      // the joint the blade hangs from = the chain's last station
      var jx = hPts[HN][0], jy = hPts[HN][1];
      // the blade's own axis: the swing's radial while a move owns it (the very
      // line the sweep samples), the last link's line while the chain drags
      var bux = ux, buy = uy;
      var hOwned = (b.swT >= 0) || (b.ultAct > 0 && b.hkPhase >= 1 && b.hkPhase <= 3);
      if (hLive && !hOwned) {
        var bdx = hPts[HN][0] - hPts[HN - 1][0], bdy = hPts[HN][1] - hPts[HN - 1][1];
        var bdl = Math.sqrt(bdx * bdx + bdy * bdy) || 1;
        bux = bdx / bdl; buy = bdy / bdl;
      }
      var bpx = -buy, bpy = bux;
      var hW = s.bladeW === undefined ? 0.98 : s.bladeW;
      // the centreline, in (u along the chain, v across it toward the lead)
      var c0 = [0, 0];
      var c1 = [HTIP * 0.72, hLead * HBL * 0.10];
      var c2 = [HTIP * 1.00, hLead * HBL * 0.90];
      var HS = 5, hsI;
      var pts2 = [];
      for (hsI = 0; hsI <= HS; hsI++) {
        hf = hsI / HS;
        var g2 = 1 - hf;
        pts2.push([
          g2 * g2 * c0[0] + 2 * g2 * hf * c1[0] + hf * hf * c2[0],
          g2 * g2 * c0[1] + 2 * g2 * hf * c1[1] + hf * hf * c2[1]
        ]);
      }
      for (hsI = 0; hsI < HS; hsI++) {
        var a0 = pts2[hsI], a1 = pts2[hsI + 1];
        var ddu = a1[0] - a0[0], ddv = a1[1] - a0[1];
        var ddl = Math.sqrt(ddu * ddu + ddv * ddv) || 1;
        var nu = -ddv / ddl, nv = ddu / ddl;         // the ribbon's own normal
        // the crescent's width: slim where it meets the chain, widest a third
        // of the way out, and a point at the end — a swung blade, not a leaf
        var wa = hW * (0.40 + 0.60 * Math.sin(Math.PI * 0.94 * (hsI / HS)));
        var wb = hW * (0.40 + 0.60 * Math.sin(Math.PI * 0.94 * ((hsI + 1) / HS)));
        var quad = [];
        var qs = [[a0[0] + nu * wa, a0[1] + nv * wa],
                  [a1[0] + nu * wb, a1[1] + nv * wb],
                  [a1[0] - nu * wb, a1[1] - nv * wb],
                  [a0[0] - nu * wa, a0[1] - nv * wa]];
        for (var qi2 = 0; qi2 < 4; qi2++) {
          quad.push(jx + bux * qs[qi2][0] + bpx * qs[qi2][1],
                    jy + buy * qs[qi2][0] + bpy * qs[qi2][1]);
        }
        out.push({ t: 'poly', p: quad, seg: hsI / HS });
      }
      // ⛓️ v3.2 — THE HANDLE BITES (2026-12-18, 「평타 타격 범위 조금만 늘려줘
      // 안쪽으로」): the crescent used to start exactly at the joint, so every
      // part of the chain side of the steel was refused. The wooden grip that
      // is DRAWN running 3.40 u back from the joint now also deals the blow for
      // its first `biteIn` (2.4 u) — a capsule from the joint inward along the
      // grip's axis, its far end at joint - biteIn. It is a `cap`: the page's
      // paintChainScythe walks only `link` and `poly`, so the silhouette is
      // unchanged; the outer reach (hookLen) is untouched, the inner edge of
      // the biting ring simply comes 2.4 u closer to the body — not the whole
      // chain, just the grip.
      var hBite = s.biteIn === undefined ? 2.40 : s.biteIn;
      var hBiteR = (s.biteR === undefined ? 0.55 : s.biteR) * uw;
      if (hBite > 0) {
        var hBiteL = Math.max(0.05, hBite - hBiteR);
        out.push({ t: 'cap',
                   x1: jx, y1: jy,
                   x2: jx - bux * hBiteL, y2: jy - buy * hBiteL,
                   r: hBiteR, bite: 1 });
      }
    } else if (s.kind === 'gsword') {
      // ⚔️ THE SINGLE-EDGED GREATSWORD — the blade's own silhouette, walked as a
      // chain of convex quads through its spine (the scythe's ribbon rule):
      // `st` holds [u along the grip line, centre across it, half width], every
      // number a fraction of the body's own radius, so the page draws the very
      // stations this hit test walks. Nothing here grows with the ultimate: the
      // berserker's cast is its own body, not a longer blade.
      var GS = s.st || [], gi2, qi2;
      for (gi2 = 0; gi2 < GS.length - 1; gi2++) {
        var G0 = GS[gi2], G1 = GS[gi2 + 1];
        var gs0 = [G0[0] * b.r, (G0[1] + G0[2]) * b.r];
        var gs1 = [G1[0] * b.r, (G1[1] + G1[2]) * b.r];
        var gs2 = [G1[0] * b.r, (G1[1] - G1[2]) * b.r];
        var gs3 = [G0[0] * b.r, (G0[1] - G0[2]) * b.r];
        var gq = [];
        var gcs = [gs0, gs1, gs2, gs3];
        for (qi2 = 0; qi2 < 4; qi2++) {
          gq.push(b.x + ux * gcs[qi2][0] + px * gcs[qi2][1],
                  b.y + uy * gcs[qi2][0] + py * gcs[qi2][1]);
        }
        out.push({ t: 'poly', p: gq, seg: gi2 / (GS.length - 1) });
      }
    } else if (s.kind === 'cape') {
      // 🐂 MATADOR — THE MUELETA: one trapezoid from the hand to the cloth's tip
      // (half width w0 at the hand, w1 at the tip, world units × ultW) — the
      // same cloth the page paints around the Verlet chain, so the cloth that
      // sweeps is the cloth that bites. matSweep() walks it across the fan.
      var cw0 = s.w0 * uw, cw1 = (s.w1 === undefined ? s.w0 : s.w1) * uw;
      out.push({ t: 'poly', p: [
        x1 + px * cw0, y1 + py * cw0,
        x2 + px * cw1, y2 + py * cw1,
        x2 - px * cw1, y2 - py * cw1,
        x1 - px * cw0, y1 - py * cw0
      ] });
    } else if (s.kind === 'hammer') {
      out.push({ t: 'cap', x1: x1, y1: y1, x2: x2, y2: y2, r: s.w0 * uw });
      out.push({ t: 'poly', p: [
        x2 + px * s.headW * uw - ux * s.headL * uw, y2 + py * s.headW * uw - uy * s.headL * uw,
        x2 + px * s.headW * uw + ux * s.headL * uw, y2 + py * s.headW * uw + uy * s.headL * uw,
        x2 - px * s.headW * uw + ux * s.headL * uw, y2 - py * s.headW * uw + uy * s.headL * uw,
        x2 - px * s.headW * uw - ux * s.headL * uw, y2 - py * s.headW * uw - uy * s.headL * uw
      ] });
    }
    return out;
  }

  function partDist(part, px, py) {
    if (part.t === 'cap') {
      var s = segHit(px, py, part.x1, part.y1, part.x2, part.y2);
      return { d: Math.sqrt(s.d2) - part.r, x: s.x, y: s.y };
    }
    // ⛓️ HOOK — a CHAIN LINK never bites (the user's spec: "끝의 낟 날에만 타결
    // 판정"): it is a part so the page and the hit test walk one shape, and
    // partDist refuses it, so the steel that deals damage is the crescent at
    // the end of the chain and nothing on the way there.
    if (part.t === 'link') return { d: 1e9, x: part.x2, y: part.y2 };
    return polyDist(px, py, part.p);
  }
  // weapon part vs body: d<=0 hit. Pyramid: min over triangle perimeter samples.
  function partBodyDist(part, ent){
    if(!isPyrBody(ent)){ var h=partDist(part,ent.x,ent.y); return {d:h.d-ent.r,x:h.x,y:h.y}; }
    var hc=partDist(part,ent.x,ent.y);
    if(hc.d>ent.r*1.30) return {d:hc.d-ent.r,x:hc.x,y:hc.y}; // far: no triangle point can reach
    var v=pyrVerts(ent), best=1e18,bx=ent.x,by=ent.y;
    for(var i=0;i<3;i++){ var ax=v[i*2],ay=v[i*2+1],qx=v[((i+1)%3)*2],qy=v[((i+1)%3)*2+1];
      for(var t=0;t<=16;t++){ var px=ax+(qx-ax)*t/16, py=ay+(qy-ay)*t/16;
        var hh=partDist(part,px,py);
        if(hh.d<best){best=hh.d;bx=px;by=py;} } }
    // part centre inside triangle also counts (polyDist inside=0 via sample may miss)
    return {d:best,x:bx,y:by};
  }

  // ♟️ v20 — EXCALIBUR against several hostile bodies (2v2 / FREE-FOR-ALL).
  // The π sweep cuts EVERY living hostile body whose circle a blade part is
  // drawn over, once per body per cast (`ent.ultCut === a.ultCast` — the same
  // per-cast mark the CLONE cells have always carried), plus every enemy CLONE
  // cell on the old terms. The sweep is NOT spent by its first victim: it runs
  // to the end of its π (a.ultDone is never set here), exactly like the
  // ultimate's swarm counter does in 1v1. Called only from wepHit() when
  // st.fighters.length > 2 and the sword's EXCALIBUR is up; the 1v1 path is
  // untouched. A reflected blow (THORN) that downs the sword stops the sweep.
  function swordSweepMulti(st, a, base, kn) {
    var ch = a.ch;
    var blades = ch.blades || 1;
    var cut = a.ultCast;
    var hitAny = false, i, k, j;
    var bodies = [], F = st.fighters;
    for (i = 0; i < F.length; i++) {
      var f = F[i];
      if (f === a || f.dead || !(f.hp > 0) || f.team === a.team) continue;
      bodies.push(f);
    }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0)) continue;
      bodies.push(c);
    }
    for (i = 0; i < blades; i++) {
      var ang = a.wep.ang + (i * TAU / blades);
      var ux = Math.cos(ang), uy = Math.sin(ang);
      var parts = wepParts(a, ang);
      for (k = 0; k < parts.length; k++) {
        for (j = 0; j < bodies.length; j++) {
          var ent = bodies[j];
          if (ent.dead || !(ent.hp > 0) || ent.ultCut === cut) continue;
          if (ghosted(ent)) continue;
          var h = partBodyDist(parts[k], ent);
          if (h.d > 0) continue;
          // 🕷️ RAID: brood spiders ride st.clones like clone cells, so the
          // sweep books them through hurtCell too (pop event + dead flag on
          // death) — ent.brood is only ever set in a boss match, so 1v1/2v2/
          // FFA behaviour is unchanged. This is what lets one EXCALIBUR π
          // sweep cut brood + spider body together (셋톡 #61).
          if ((ent.ch && ent.ch.id === 'clone') || ent.brood) {
            var amt = base * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw);
            hurtCell(st, ent, amt, h.x, h.y, a.side, 'ult', a.id, true);
            if (ch.lifesteal) vampHeal(st, a, amt, h.x, h.y);
            ent.kvx += ux * kn; ent.kvy += uy * kn;
          } else {
            hurt(st, a, ent, base, h.x, h.y, 'ult', false);
            if (!knockImmune(ent)) { ent.kvx += ux * kn; ent.kvy += uy * kn; }
          }
          ent.ultCut = cut;
          a.wep.last = a.lt;
          growHit(a);
          hitAny = true;
          if (!(a.hp > 0)) return true;        // a reflected blow downed the sword
        }
      }
    }
    return hitAny;
  }

  // ⚔️ v23.5.0 — LIVE ultimate blade damage (the blade ultimates are no longer a
  // flat ch.ultDmg):
  //   DAGGERS  SPINNING SLASH : the CURRENT basic blow  ch.dmg x (1 + growDmg x hits)
  //   SWORD    EXCALIBUR      : current basic blow x ultMul
  //   HAMMER   THUNDER SMASH  : current maxDmg x ultMul
  //   SPEAR    CRIMSON THRUST : a.spUltDmg (seated at ultDmg, + ultGrow a hit)
  function daggerUltDmg(a) {
    var ch = a.ch;
    return ch.dmg * (1 + (ch.growDmg || 0) * a.hits);
  }
  function ultBladeDmg(a) {
    var ch = a.ch;
    if (a.id === 'dagger') return daggerUltDmg(a);
    if (a.id === 'sword') return ch.dmg * (1 + (ch.growDmg || 0) * a.hits) * (ch.ultMul || 1);
    if (a.id === 'hammer') return a.maxDmg * (ch.ultMul || 1);
    if (a.id === 'spear') return (a.spUltDmg === undefined ? ch.ultDmg : a.spUltDmg);
    return ch.ultDmg;
  }

  function wepHit(st, a, o) {
    var ch = a.ch;
    if (!ch.shape) return false;
    // ONE BLOW PER CAST — a one-shot ultimate that has already landed can never
    // bite again while its blade lingers on screen
    if (a.ultAct > 0 && ch.ultOnce && a.ultDone) return false;
    var blades = ch.blades || 1;
    // one grown damage number for the whole swing — nothing clipped anywhere
    var base;
    if (a.ultAct > 0 && ch.ultKind === 'blade' && ch.ultDmg) {
      // the ultimate IS the blade while it is up: one colossal blow for the
      // one-shot ultimates, the flurry's own bite for the spinning slash
      // (v23.5.0 — read LIVE through ultBladeDmg)
      base = ultBladeDmg(a);
    } else if (ch.spinRamp) {
      // HAMMER: damage is proportional to the spin it has wound up to, and the
      // hammer's own maxDmg is the ceiling (spinMul is 1..spinMax=3, so a
      // rested swing deals maxDmg/3 and the full 3x spin the whole maxDmg).
      var sMax = ch.spinMax || 2;
      base = Math.min(a.maxDmg, a.maxDmg * a.spinMul / sMax);
    } else {
      base = ch.dmg;
      if (ch.growDmg) base *= 1 + ch.growDmg * a.hits;
      if (a.id === 'spear') base *= 1 + ch.streakPct * a.streak;
    }
    // 🧛 BLOODLUST — the vampire's own bar scales the blow (and the ultimate's
    // blow with it): 1.0x at 100 HP, up to bloodMax at the edge of death.
    // Nothing about WHO it hits enters this line (see vampMul).
    if (ch.bloodMax) base *= vampMul(a);
    // KNOCKBACK — the impulse handed to whatever the swing connects with. The
    // hammer's launch is the weapon: a big base value, grown by its own hits,
    // and scaled by the wind-up (1.00x at the rested spin up to 1.80x at 3x),
    // so a rested tap shoves while a fully wound swing sends the opponent
    // flying most of the way across the floor.
    var kn = (ch.knock || 0) * (1 + (ch.growKnock || 0) * a.hits);
    if (ch.spinRamp) kn *= 0.60 + 0.40 * a.spinMul;
    if (a.ultAct > 0 && ch.ultKnock) kn = ch.ultKnock;
    // ♟️ v20 — EXCALIBUR in a multi-fighter match (2v2 / FREE-FOR-ALL): the
    // π sweep cuts every living hostile body it crosses (once per body per
    // cast) instead of stopping at the first one. 1v1 never enters here.
    if (st.fighters.length > 2 && a.id === 'sword' && a.ultAct > 0 && ch.ultSweepCells) {
      return swordSweepMulti(st, a, base, kn);
    }
    for (var i = 0; i < blades; i++) {
      var ang = a.wep.ang + (i * TAU / blades);
      var ux = Math.cos(ang), uy = Math.sin(ang);
      var parts = wepParts(a, ang);
      for (var k = 0; k < parts.length; k++) {
        // the enemy is a CLONE: it has no main body, only cells — the one in the
        // body slot included. Every one of them is chipped through the same
        // path, so which cell the blade lands on never changes what it deals.
        if (o.id === 'clone') {
          var cs = cloneCells(st, o.side);
          // EXCALIBUR vs A SWARM — the COUNTER (2026-12-11, the user's design).
          // The one-shot ultimate is not spent by the first cell it reaches:
          // it cuts every cell this half-turn sweeps through, at most once per
          // cell per cast (the cell keeps the cast number it was cut by), and
          // the π sweep runs to its end instead of collapsing into the linger.
          // A single body stays one blow per cast — that path is below and
          // still sets ultDone on the first connect.
          var sweepCut = (a.ultAct > 0 && ch.ultSweepCells) ? a.ultCast : 0;
          var swept = false;
          for (var ci = 0; ci < cs.length; ci++) {
            var cc = cs[ci];
            if (sweepCut && cc.ultCut === sweepCut) continue;   // already cut this cast
            var hc = partDist(parts[k], cc.x, cc.y);
            if (hc.d <= cc.r) {
              // a blow thrown by an ultimate (a.ultAct > 0) lands on the cell as
              // the ultimate's own hit event, exactly as it does on a main body
              var uc = a.ultAct > 0;
              hurtCell(st, cc, base * STATS.globalDmg * a.pw, hc.x, hc.y, a.side,
                       uc ? 'ult' : a.id, uc ? a.id : undefined, uc);
              if (ch.lifesteal) vampHeal(st, a, base * STATS.globalDmg * a.pw * dmgScale(st), hc.x, hc.y);
              a.wep.last = a.lt;
              growHit(a);                     // a cell hit is a real hit
              // A CELL IS A BODY: it takes the same knock a main body would
              // (it used to be the one victim with no launch at all, so a
              // hammer blow on a clone barely moved it). The hammer throws it
              // ALONG THE SWING (tangential, kHold keeps the flight alive),
              // every other weapon shoves it radially.
              if (ch.spinRamp) {
                var sgnC = a.wep.angVel >= 0 ? 1 : -1;
                cc.kvx += -uy * sgnC * kn;
                cc.kvy += ux * sgnC * kn;
                cc.kHold = STATS.launchHold;
              } else {
                cc.kvx += ux * kn;
                cc.kvy += uy * kn;
              }
              if (sweepCut) {
                cc.ultCut = sweepCut;
                swept = true;
                continue;                     // the sweep keeps cutting
              }
              if (a.ultAct > 0 && ch.ultOnce) { a.ultDone = true; a.ultAct = Math.min(a.ultAct, ch.ultLinger || 0.14); }
              return true;
            }
          }
          if (swept) return true;
          continue;
        }
        var hit = partBodyDist(parts[k], o);
        if (hit.d <= 0) {
          // 🥊 a weaving boxer is a ghost: the blade passes through — no blow,
          // no growth, no shove (the edge simply misses the body)
          if (ghosted(o)) continue;
          var kind = a.id === 'hammer' ? 'hammer' : (a.id === 'dagger' ? 'dagger' : (a.id === 'spear' ? 'spear' : (a.id === 'hook' ? 'hook' : 'sword')));
          if (a.ultAct > 0) kind = 'ult';
          hurt(st, a, o, base, hit.x, hit.y, kind, false);
          growHit(a);
          // ONE BLOW PER CAST. A one-shot ultimate that has landed never bites
          // again: usually the cast is also cut down to its linger (the blade
          // stops biting while it is still drawn), but a PIERCING dash is the
          // exception — it has already gone THROUGH the body and keeps flying
          // down its line to the wall, so the thrust reads as a pass-through
          // instead of a poke that stops half way.
          if (a.ultAct > 0 && ch.ultOnce) {
            a.ultDone = true;
            if (!ch.ultPierce) a.ultAct = Math.min(a.ultAct, ch.ultLinger || 0.14);
          }
          if (ch.spinRamp) {
            // HAMMER — the blow throws the body ALONG THE SWING, not away from
            // the hammer: the impulse is the tangential of the rotation at the
            // contact (perpendicular to the blade's radial), flipped with the
            // spin's sign, so the victim leaves in the direction the head is
            // already travelling. Every other weapon keeps the radial shove.
            // A spear in its CRIMSON THRUST dash is immune (knockImmune).
            if (!knockImmune(o)) {
              var sgn = a.wep.angVel >= 0 ? 1 : -1;
              o.kvx += -uy * sgn * kn;
              o.kvy += ux * sgn * kn;
              o.kHold = STATS.launchHold;
            }
          } else if (!knockImmune(o)) {
            o.kvx += ux * kn;
            o.kvy += uy * kn;
          }
          a.wep.last = a.lt;
          return true;
        }
        // the opponent's clones: chipped down, never a wind-up hit for the
        // hammer (a swarm must not hand out free MAX growth)
        for (var c = 0; c < st.clones.length; c++) {
          var cl = st.clones[c];
          if (cl.team === a.team) continue;
          var h2 = partDist(parts[k], cl.x, cl.y);
          if (h2.d <= cl.r) {
            // a daughter cell takes an ultimate's blow as the same k:'ult'
            // landing event the body-slot cell and a main body get
            var ud = a.ultAct > 0;
            hurtCell(st, cl, base * STATS.globalDmg * a.pw, h2.x, h2.y, a.side,
                     ud ? 'ult' : a.id, ud ? a.id : undefined, ud);
            if (ch.lifesteal) vampHeal(st, a, base * STATS.globalDmg * a.pw * dmgScale(st), h2.x, h2.y);
            a.wep.last = a.lt;
            growHit(a);
            // same knock as any body (see the leader-cell branch above): a
            // daughter cell is thrown exactly as far as the cell in the slot
            if (ch.spinRamp) {
              var sgnD = a.wep.angVel >= 0 ? 1 : -1;
              cl.kvx += -uy * sgnD * kn;
              cl.kvy += ux * sgnD * kn;
              cl.kHold = STATS.launchHold;
            } else {
              cl.kvx += ux * kn;
              cl.kvy += uy * kn;
            }
            // ONE BLOW PER CAST — the same rule the body-slot loop above applies:
            // a one-shot ultimate that landed on a daughter cell sets ultDone and
            // collapses to its linger, so one cast lands only one ultimate blow
            if (a.ultAct > 0 && ch.ultOnce) { a.ultDone = true; a.ultAct = Math.min(a.ultAct, ch.ultLinger || 0.14); }
            return true;
          }
        }
      }
    }
    return false;
  }

  function weapon(st, a, o, dt) {
    var ch = a.ch;
    // 🧹 v17 — 2v2: a downed fighter's weapon stops the step the body goes down
    if (st.fighters.length > 2 && !(a.hp > 0)) return;
    if (!ch.omega) return;
    // 🥊 STUN — a stunned body neither swings nor casts. 🗡️ v23.5.10 EXCEPTION:
    // SPINNING SLASH is not gated by `stunT` in ultStep — the cast keeps its
    // dash and its bites running for its whole 0.95 s while the dagger is
    // stunned. So its vortex blades keep TURNING on the cast's own clock too
    // (only the blows wait below): the picture no longer freezes the spin and
    // drops the trail while the body still dashes on its own.
    if (a.stunT > 0) {
      if (a.id === 'dagger' && a.ultAct > 0 && ch.ultSpin) {
        a.wep.angVel = ch.omega * ch.ultSpin * a.jit;
        a.wep.ang = (a.wep.ang + a.wep.angVel * dt) % TAU;
        a.ang = a.wep.ang;
      }
      return;                                // 🥊 stunned by the boxer's uppercut
    }
    if (a.pin && !(a.webT > 0)) return;                     // ⛓️ held by the hook's grab
      if (ch.spinRamp) {
      // wind up to spinMax (3x) the rested spin — linearly, over spinRamp
      // seconds, at half the old acceleration rate — and fall straight back to
      // the rested spin whenever a blow connects
      a.spinT += dt;
      a.spinMul = 1 + ((ch.spinMax || 2) - 1) * Math.min(1, a.spinT / ch.spinRamp);
      a.wep.angVel = ch.omega * a.spinMul * a.jit;
      if (a.ultAct > 0 && ch.ultKind === 'blade') {
        // THUNDER SMASH owns the head: a slow wind-up, then the slam
        a.wep.angVel = (a.ultT < (ch.ultWind || 0) ? 1.1 : 22) * a.jit;
      }
    } else if (ch.growSpin) {
      // 🗡️ DAGGERS — the blades themselves wind up: every landed blow raises the
      // spin by growSpin (capped at growSpinMax), so the same hit that shortens
      // the swing cooldown also turns the weapon faster. The sign of the current
      // spin is kept (a reflected spin stays reflected), and a SPINNING SLASH
      // overrides this line in ultStep with its own x ultSpin for the cast.
      // v23.5.0: SPINNING SLASH (ultAct > 0, blade) really spins at `ultSpin` x
      // omega now — this line used to overwrite the ult's angVel from ultStep
      // with spinGrow() before the angle was integrated, so ultSpin never
      // reached the blades. The ult reads max(spinGrow, ultSpin).
      var sgnG = a.wep.angVel >= 0 ? 1 : -1;
      a.spinMul = spinGrow(a);
      var spinK = a.spinMul;
      if (a.ultAct > 0 && ch.ultKind === 'blade' && ch.ultSpin && ch.ultSpin > spinK) spinK = ch.ultSpin;
      a.wep.angVel = sgnG * ch.omega * spinK * a.jit;
    }
    a.wep.ang = (a.wep.ang + a.wep.angVel * dt) % TAU;
    a.ang = a.wep.ang;
    // A ONE-SHOT ULTIMATE'S WIND-UP IS A CHARGE, NOT A SWING: the weapon cannot
    // chip during the 0.5 s telegraph, otherwise a chance poke would spend the
    // whole cast before the real blow (the spear's lunge never even started).
    if (a.ultAct > 0 && ch.ultOnce && (a.ultT < (ch.ultWind || 0))) return;
    // swing cooldown shrinks with every landed hit and can never reach zero
    var cd = (ch.cd || 0.2) / (1 + (ch.growCd || 0) * a.hits);
    // ...but the EXCALIBUR sweep is its own blade: during the half-turn it
    // tests every frame, because a 0.18 s swing cooldown would skip more than
    // a third of the π between two bites and a cell the blade crossed would
    // never be cut (the per-cell `ultCut` mark already stops repeats)
    var sweeping = a.ultAct > 0 && ch.ultSweepCells &&
                   (a.ultT - (ch.ultWind || 0)) < (ch.ultSweep || 0.42);
    if (!sweeping && a.lt - a.wep.last < cd) return;
    wepHit(st, a, o);
  }

  /* 🥊 BOXER — the weave's room and the 4-hit combo (see the CHARS entry).
     Everything here runs only for a boxer: the other twelve fighters never
     enter any of these functions, so their fights keep the exact frame-for-
     frame path they had. */
  // how far a circle at b can travel along `ang` before it touches the wall
  // (a hair of margin kept), in world units — the side step's own bound
  function weaveRoom(b, ang) {
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var tx = 1e9, ty = 1e9;
    if (ux > 1e-9) tx = (W - b.r - 0.6 - b.x) / ux;
    else if (ux < -1e-9) tx = (b.r + 0.6 - b.x) / ux;
    if (uy > 1e-9) ty = (H - b.r - 0.6 - b.y) / uy;
    else if (uy < -1e-9) ty = (b.r + 0.6 - b.y) / uy;
    return Math.max(0, Math.min(tx, ty));
  }

  // the nearest enemy body inside the punch reach (edge to edge, like the
  // claw: the fighter or a clone cell are the same kind of target)
  function boxerPick(st, a, o) {
    var ch = a.ch, reach = ch.punchReach || 8.5, best = null, bd = 0, i;
    if (o && o.hp > 0) {
      var d = len2(o.x - a.x, o.y - a.y) || 1;
      if (bodySurfDist(a.x, a.y, o) <= a.r + reach) { best = o; bd = d; }
    }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0)) continue;
      var cd = len2(c.x - a.x, c.y - a.y) || 1;
      if (cd > a.r + c.r + reach) continue;
      if (!best || cd < bd) { best = c; bd = cd; }
    }
    return best ? { t: best, d: bd } : null;
  }

  // ONE PUNCH — the next stage of the boxer's chain is thrown the moment the
  // target is inside the reach and the last punch's recovery has passed.
  // Stages 1-3 resolve on this very frame. The FINISHER (4) is thrown in TWO
  // halves instead (2026-12-16): `boxerCock` starts the motion and books
  // nothing at all, and `boxerWindLand` judges the blow when the glove is
  // already on its way down the line — see the pair below.
  function boxerPunch(st, a, tgt, dist) {
    var ch = a.ch;
    var stg = a.bxC + 1;                        // 1..4 (4 = the uppercut)
    if (stg > 4) stg = 4;
    if (stg >= 4) { boxerCock(st, a, tgt, dist); return; }
    var P0 = (ch.punch && ch.punch[stg - 1]) || { dmg: 2, cd: 0.3, knock: 3 };
    var aim = Math.atan2(tgt.y - a.y, tgt.x - a.x);
    a.ang = aim; a.wep.ang = aim; a.bxAim = aim;
    a.bxN = (a.bxN || 0) + 1;
    var ux = Math.cos(aim), uy = Math.sin(aim);
    // the contact point sits on the edge of the body that is hit
    var cx = tgt.x - ux * tgt.r, cy = tgt.y - uy * tgt.r;
    var base = P0.dmg * (1 + (ch.growDmg || 0) * a.hits);
    // (the finisher never reaches this line any more: it has its own two-part
    // path below — every punch here is a 1-3 jab/hook on `boxerjab`)
    var kind = 'boxerjab';
    var isClone = !!(tgt.ch && tgt.ch.id === 'clone');
    // 🥊 the weave of the other side: the punch passes through, no number,
    // no knock — the ghost's own `dodge` event is the only trace
    var dodged = !!(tgt.ch && tgt.ch.ultKind === 'weave' && tgt.ultAct > 0);
    pushEv(st, { k: 'boxerpunch', x: a.x, y: a.y, s: a.side, c: 'boxer',
                 st: stg, a: aim, tx: tgt.x, ty: tgt.y, tr: tgt.r, d: dist,
                 hand: (stg & 1) ? -1 : 1, ev: dodged ? 0 : 1,
                 w: P0.dmg * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw) });
    if (!dodged) {
      if (isClone) {
        hurtCell(st, tgt, base * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw),
                 cx, cy, a.side, kind, a.id);
      } else {
        hurt(st, a, tgt, base, cx, cy, kind, false);
      }
      // knockback: small taps on the first three, the finisher launches
      var kn = P0.knock || 0;
      if (isClone) {
        tgt.kvx += ux * kn * 0.6; tgt.kvy += uy * kn * 0.6;
      } else if (!knockImmune(tgt)) {
        tgt.kvx += ux * kn; tgt.kvy += uy * kn;
        if (P0.kHold) {
          tgt.kHold = Math.max(tgt.kHold || 0, P0.kHold);
          tgt.stunT = Math.max(tgt.stunT || 0, P0.stun || 0.30);   // 🥊 STUN (v23.6.9: restored, no ult cancel)
        }
      }
      growHit(a);
      a.bxC = stg;
      a.bxLast = a.lt;
    }
    a.bxNext = a.lt + (P0.cd || 0.30);
  }

  /* 🥊 THE FINISHER, IN TWO HALVES (2026-12-16, the user: 「4타가 뭔가 타격이
     먼저 들어가고 모션이 나와」 — the blow was booked on the same frame the
     cock STARTED, so damage, stun, hit-stop, sound and the burst ring all
     landed about 0.14 s before the glove had even come back from behind the
     shoulder). Split at the page's own beat:

       boxerCock      p = 0.00-0.30 of the 0.46 s straight (0.138 s): the rear
                      glove is hauled back, the body turns onto the line, the
                      motion event (`boxerpunch` st 4) goes out — and NOTHING
                      is judged: no damage, no knock, no stun, no hit-stop, no
                      sound, not one HP on the bar.
       boxerWindLand  the first frame the glove is past its cocked pose: the
                      blow is judged here, so the damage, the `boxerupper`
                      event (0.15 s hit-stop, `hit_boxer_upper.mp3`, the lane
                      and the burst ring), the knock and the 0.40 s stun all
                      break on the exact frame the glove starts down the line.

     A cock is a PROMISE, not a blow: a boxer that dies, is stunned, or slips
     into its own weave while the glove is back drops it on that frame, so no
     ghost hit can come out of a body that no longer holds the punch. */
  function boxerCock(st, a, tgt, dist) {
    var ch = a.ch;
    var P0 = (ch.punch && ch.punch[3]) || { dmg: 2, cd: 0.78, knock: 3 };
    var wind = ch.punchWind || 0.138;
    var aim = Math.atan2(tgt.y - a.y, tgt.x - a.x);
    a.ang = aim; a.wep.ang = aim; a.bxAim = aim;
    a.bxN = (a.bxN || 0) + 1;
    a.bxWind = wind;
    a.bxWtgt = tgt;
    // the recovery runs from the THROW, so the cock is not free time: the
    // glove is back on guard a full `cd` after the blow that lands at the end
    // of this wind (strike-to-strike cadence stays the table's 0.78 s)
    a.bxNext = a.lt + wind + (P0.cd || 0.78);
    pushEv(st, { k: 'boxerpunch', x: a.x, y: a.y, s: a.side, c: 'boxer',
                 st: 4, a: aim, tx: tgt.x, ty: tgt.y, tr: tgt.r, d: dist,
                 hand: 1, ev: 1,
                 w: P0.dmg * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw) });
  }

  // the cock's own frame: hold it while nothing has taken the hand away, then
  // hand the blow to boxerWindLand the moment the wind is spent
  function boxerWindStep(st, a, o, dt) {
    if (!(a.hp > 0) || a.stunT > 0 || a.ultAct > 0) {
      a.bxWind = 0; a.bxWtgt = null;            // the hand let go of it
      return;
    }
    a.bxWind -= dt;
    if (a.bxWind > 0) return;
    a.bxWind = 0;
    boxerWindLand(st, a, o);
  }

  // who the cocked straight can still reach when the glove arrives: the kit's
  // own pick (the nearest enemy body or cell), read again on the LANDING frame
  // with `windReachK` of extra reach. That is the whole allowance a wind-up
  // needs: the glove is thrown at ONE body, but 0.138 s in this arena is a
  // stride — a body that only drifted inside the widened reach is still
  // caught, while one that broke clear of it is a clean miss. The body the
  // glove was cocked against keeps first claim while it is still inside.
  function boxerWindTarget(st, a, o) {
    var ch = a.ch, reach = (ch.punchReach || 8.5) * (ch.windReachK || 1.30);
    var best = null, bd = 0, i, d;
    var held = a.bxWtgt;
    if (held && !held.dead && held.hp > 0 && held.team !== a.team) {
      d = len2(held.x - a.x, held.y - a.y) || 1;
      if (d <= a.r + held.r + reach) { best = held; bd = d; }
    }
    var list = [o];
    for (i = 0; i < st.clones.length; i++) list.push(st.clones[i]);
    for (i = 0; i < list.length; i++) {
      var t = list[i];
      if (!t || t.dead || !(t.hp > 0) || t.team === a.team) continue;
      d = len2(t.x - a.x, t.y - a.y) || 1;
      if (d > a.r + t.r + reach) continue;
      if (!best || d < bd) { best = t; bd = d; }
    }
    return best;
  }

  // the blow itself — the frame the glove starts down the line
  function boxerWindLand(st, a, o) {
    var ch = a.ch;
    var P0 = (ch.punch && ch.punch[3]) || { dmg: 2, cd: 0.78, knock: 3 };
    a.bxWtgt = null;
    var tgt = boxerWindTarget(st, a, o);
    if (!tgt) return;                           // ran clear: the straight cuts air
    // the line is the one the glove is on NOW (the page's own guard turns to
    // the nearest body while the glove is cocked), not the line it left on
    var aim = Math.atan2(tgt.y - a.y, tgt.x - a.x);
    a.ang = aim; a.wep.ang = aim; a.bxAim = aim;
    var ux = Math.cos(aim), uy = Math.sin(aim);
    var cx = tgt.x - ux * tgt.r, cy = tgt.y - uy * tgt.r;
    var base = P0.dmg * (1 + (ch.growDmg || 0) * a.hits);
    var isClone = !!(tgt.ch && tgt.ch.id === 'clone');
    var dodged = !!(tgt.ch && tgt.ch.ultKind === 'weave' && tgt.ultAct > 0);
    if (!dodged) {
      if (isClone) {
        hurtCell(st, tgt, base * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw),
                 cx, cy, a.side, 'boxerupper', a.id);
      } else {
        hurt(st, a, tgt, base, cx, cy, 'boxerupper', false);
      }
      // the finisher launches: a short shove and the 0.40 s STUN
      var kn = P0.knock || 0;
      if (isClone) {
        tgt.kvx += ux * kn * 0.6; tgt.kvy += uy * kn * 0.6;
      } else if (!knockImmune(tgt)) {
        tgt.kvx += ux * kn; tgt.kvy += uy * kn;
        if (P0.kHold) {
          tgt.kHold = Math.max(tgt.kHold || 0, P0.kHold);
          tgt.stunT = Math.max(tgt.stunT || 0, P0.stun || 0.30);   // 🥊 STUN (v23.6.9: restored, no ult cancel)
        }
      }
      growHit(a);
      a.bxC = 0;                                // the finisher spends the chain
      a.bxLast = a.lt;
    }
  }

  function boxerTick(st, a, o, dt) {
    var ch = a.ch;
    if (!ch || ch.id !== 'boxer') return;
    // 🥊 the finisher's cock in flight owns the hand: it is stepped (and can be
    // dropped) here before anything else may be thrown
    if (a.bxWind > 0) { boxerWindStep(st, a, o, dt); return; }
    if (a.hp <= 0) return;
    if (a.pin && !(a.webT > 0)) return;                         // ⛓️ held by the hook's grab
    // the chain's own clock: 2.0 s after the last landed punch with no
    // follow-up and the count is back at 0 (the next punch is a JAB)
    if (a.bxC > 0 && a.lt - a.bxLast > (ch.comboKeep || 2.0)) a.bxC = 0;
    if (a.stunT > 0) return;                   // 🥊 stunned by the other boxer
    if (a.ultAct > 0) return;                  // the weave owns the body
    if (a.lt < a.bxNext) return;               // recovery of the last punch
    var pick = boxerPick(st, a, o);
    if (!pick) return;
    boxerPunch(st, a, pick.t, pick.d);
  }

  /* ------------------------------------------------------- frenzy heal
     SHADOW FRENZY tops the side's pool up at the cast: every LIVING cell gains
     `frenzyHeal` of its own CURRENT hp, the cell in the body slot included,
     clamped by its own maxHp so no cell is ever driven over a full bar. It is
     deliberately a share of what is left instead of a flat refill — the swarm
     that has been chewed to a fifth is not handed a new health bar. The one
     event per cast carries the exact HP gained, so a check can see it even
     though the page draws nothing for it. */
  function frenzyHeal(st, a) {
    var h = a.ch.frenzyHeal || 0;
    if (!(h > 0)) return;
    var cells = cloneCells(st, a.side), gained = 0;
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      if (!(c.hp > 0)) continue;
      var cap = c.maxHp || 100;
      var add = Math.min(c.hp * h, Math.max(0, cap - c.hp));
      if (!(add > 0)) continue;
      c.hp = Math.min(cap, c.hp + add);
      gained += add;
    }
    pushEv(st, { k: 'mend', x: a.x, y: a.y, s: a.side, d: gained });
  }

  /* --------------------------------------------------------------- clones
     MITOSIS. A clone cell is a BODY WITH ITS OWN HP, and it is not a free hit
     for either side: it pops when its HP reaches 0. There is no main body —
     the leader slot is just whichever cell is currently wearing it, so a hit on
     any cell is the same hit (see hurtCell / promotion in step()). */
  function cellDmg(ch, n) {
    // a cell's contact bite, grown a little by the size of its own swarm
    return ch.cdmg * (1 + (ch.growDmg || 0) * Math.max(0, n - 1));
  }

  // every living cell of a clone side, the one in the body slot first
  function cloneCells(st, side) {
    var out = [];
    var b = st.b[side];
    if (b && b.id === 'clone' && b.hp > 0) out.push(b);
    for (var i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.side === side && !c.dead && c.hp > 0) out.push(c);
    }
    return out;
  }

  // the HP a side still has: one body for everyone, every living cell for a
  // clone (so the HUD bar and the timeout tie-break read the real pool)
  function hpTotal(st, side) {
    var b = st.b[side];
    // 🕷️ RAID: brood cells ride st.clones for targeting, but they are not
    // the boss's HP pool — the raid ends when the spider itself falls
    if (st.boss && b && b.boss) return Math.max(0, b.hp);
    var t = b ? Math.max(0, b.hp) : 0;
    for (var i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.side === side && !c.dead && c.hp > 0) t += c.hp;
    }
    return t;
  }

  function popClone(st, cl) {
    pushEv(st, { k: 'pop', x: cl.x, y: cl.y, s: cl.side, d: 0 });
    cl.hp = -999;
    cl.dead = true;
  }

  // Every hit a clone cell takes goes through here — the cell in the body slot
  // included, because it is a cell like any other. `amt` is already final (the
  // attacker's value x its pw, no globalDmg): a cell is a cell for every
  // character in the table. hp down, one 'chip' event for the page, and the pop
  // the moment its own HP runs out.
  //
  // `ultHit` (2026-12-17): the blow is an ULTIMATE landing on the cell (the
  // hammer's THUNDER SMASH and the other `a.ultAct > 0` weapon blows — see
  // wepHit). A main body books such a blow through hurt() as k:'ult', which is
  // what makes the page fire the ultimate's own storm (thunderBurst, 0.52 s
  // freeze, crack/boom); a cell used to get only the k:'chip' event, so the
  // same blow showed nothing but a chip. `ultHit` makes the cell emit the SAME
  // landing event a body would (`u: 0` — not a cast), with `c` the attacker.
  function hurtCell(st, cl, amt, x, y, side, kind, atkId, ultHit) {
    if (!cl || cl.dead || cl.hp <= 0) return false;
    // MULTI: no friendly fire on a teammate's cells either (see hurt()).
    if (st.multi && side !== cl.side) {
      var atkB = st.b[side];
      if (atkB && atkB.team === cl.team) return false;
    }
    if (!(amt > 0) || !isFinite(amt)) return false;
    if (st.boss && st.b[cl.side] && st.b[cl.side].webT > 0) amt *= st.boss.cfg.webVuln;
    amt *= dmgScale(st);
    cl.hp -= amt;
    cl.flash = 1;
    chargeUlt(st, side, amt * STATS.ultGain);
    chargeUlt(st, cl.side, amt * STATS.ultTake);
    if (ultHit) pushEv(st, { k: 'ult', u: 0, x: x, y: y, d: amt, s: side, v: cl.side, c: atkId });
    else pushEv(st, { k: 'chip', x: x, y: y, d: amt, s: side, v: cl.side, c: kind, w: atkId });
    if (cl.hp <= 0) {
      if (cl === st.b[cl.side]) {
        // the cell in the body slot died: it pops here and step() hands the
        // slot to a living cell (or ends the match when there is none)
        pushEv(st, { k: 'pop', x: cl.x, y: cl.y, s: cl.side, d: 0 });
        cl.hp = Math.min(cl.hp, 0);
      } else {
        popClone(st, cl);
      }
    }
    return true;
  }

  // One place for "damage the enemy" from a body's own contact: a clone leader
  // is damaged as the cell it is, everyone else through hurt().
  function hurtBody(st, atk, o, amount, x, y, kind) {
    if (o.id === 'clone') {
      hurtCell(st, o, amount * STATS.globalDmg * (atk.pw === undefined ? 1 : atk.pw), x, y, atk.side, kind, atk.id);
    } else {
      hurt(st, atk, o, amount, x, y, kind, false);
    }
  }

  // The cell in the body slot died: whichever living cell has the most HP takes
  // the slot over, so the fight simply continues with one cell fewer. When no
  // cell is left the slot stays empty and the side has lost — the match ends
  // only when ALL of a clone's cells are gone.
  function promote(st, side) {
    var b = st.b[side];
    if (b.id !== 'clone' || b.hp > 0) return;
    var best = null;
    for (var i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.side !== side || c.dead || c.hp <= 0) continue;
      if (!best || c.hp > best.hp) best = c;
    }
    if (!best) { b.hp = Math.min(b.hp, 0); return; }
    b.x = best.x; b.y = best.y;
    b.vx = best.vx; b.vy = best.vy;
    b.kvx = best.kvx; b.kvy = best.kvy; b.kHold = best.kHold || 0;
    // the promoted cell keeps the cast it was last cut by, so a killer
    // Excalibur cannot cut the same physical cell twice by handing it the
    // body slot in the middle of the sweep
    b.ultCut = best.ultCut;
    // ♜ and the ROOK dash tag: a cell a charge has just struck carries that
    // dash number into the body slot, so the same cell is not billed twice
    b.rkHitTag = best.rkHitTag;
    // ♜ the CROSS SLAM stun the cell was left in stays on the physical cell
    // that takes the body slot (0 for every cell no CROSS SLAM has struck)
    b.stunT = best.stunT || 0;
    b.rookStunT = best.rookStunT || 0;   // v23.6.9 — the ROOK share of that stun (other stuns never gate / break a cast)
    // ...and it keeps its own venom: the stacks belong to the cells, so the
    // one that takes the slot carries them into it (2026-12-13)
    b.venom = best.venom;
    b.hp = best.hp; b.maxHp = best.maxHp; b.flash = best.flash;
    // ♜ v23.6.8 — a ROOK-stunned body holds no cast: the leader died before the
    // CROSS SLAM hit frame could cut its SHADOW FRENZY (v.hp <= 0), so a
    // stunned cell promoted into the slot ends that cast here (never fires
    // outside ROOK's stun; the promoted body is alive, so the check runs
    // after hp is handed over). v23.6.9: only a ROOK stun (rookStunT > 0) —
    // an IRONBALL / HOOK / BOXER stun never breaks a cast.
    if (b.stunT > 0 && b.rookStunT > 0 && (b.ultAct || 0) > 0) rookStunCancel(st, b);
    best.hp = -999; best.dead = true;
    for (var j = st.clones.length - 1; j >= 0; j--) if (st.clones[j] === best) st.clones.splice(j, 1);
    b.dmg = cellDmg(b.ch, cloneCells(st, side).length);
    syncVenom(st, side);
    pushEv(st, { k: 'promote', x: b.x, y: b.y, s: side, d: 0 });
  }

  /* --------------------------------------------------------------- mitosis
     Cell division on one clock per side: every `splitInterval` (5 s) EVERY
     living cell divides in two, so the swarm is 1 -> 2 -> 4 -> 8 -> 16 cells
     (splitCap) — the powers of two, on the clock, like a dividing cell.
     The division is HP-NEUTRAL: each daughter takes exactly half of its
     parent's current hp, nothing is added and nothing is taken away, so the
     pool never grows or shrinks by dividing — it is only spread thinner, and a
     cell that is already down to minSplitHp stops dividing. */
  function mitosisTick(st, a, dt) {
    var ch = a.ch;
    a.splitT += dt;
    if (a.splitT < ch.splitInterval) return;
    a.splitT -= ch.splitInterval;
    if (a.splitT > ch.splitInterval) a.splitT = 0;      // never bank two divisions
    var cells = cloneCells(st, a.side);
    var cap = ch.splitCap || 16, floorHp = ch.minSplitHp || 1;
    var room = cap - cells.length;
    if (room <= 0) return;
    for (var i = 0; i < cells.length && room > 0; i++) {
      var c = cells[i];
      if (!(c.hp > floorHp)) continue;
      // SPLIT KEEP — the user's rule: a cell divides and the two halves it makes
      // keep splitKeep of its CURRENT hp each (0.50 since the GUNNER build, when
      // the swarm's cell-hit tax was removed). At 0.50 a division is exactly
      // HP-neutral (100 -> 50 + 50), so the pool never grows: a bigger swarm is
      // the same pool in more, smaller pieces.
      var keep = c.hp * clamp(ch.splitKeep === undefined ? 0.50 : ch.splitKeep, 0.5, 1.0);
      c.hp = keep;
      var ang = st.rng() * TAU;
      var ux = Math.cos(ang), uy = Math.sin(ang);
      var child = {
        side: c.side, team: c.team, x: c.x + ux * c.r * 1.15, y: c.y + uy * c.r * 1.15,
        vx: c.vx * 0.5 + ux * ch.cspeed * 0.55,
        vy: c.vy * 0.5 + uy * ch.cspeed * 0.55,
        // the daughter is born at its BASE radius (ch.r), never at the swelled
        // radius a SHADOW FRENZY cell carries: r0 is first read from this r by
        // clonesStep, so a copy of c.r locked the swell in after the cast ended
        // (2026-12-20)
        kvx: 0, kvy: 0, kHold: 0, r: c.ch.r, hp: keep, maxHp: c.maxHp,
        base: ch.cspeed, lastContact: -9, lastContactCl: -9, flash: 0, hitGlow: 0,
        born: st.t, ch: ch, pw: ch.pw, dmg: cellDmg(ch, cells.length + 1),
        // a poisoned cell hands its daughter a COPY of its stacks (remaining
        // bites and the elapsed part of the beat included): the two halves of
        // a division are poisoned exactly alike, and only a cell that carries
        // venom can pass it on (2026-12-13)
        venom: copyVenom(c.venom),
        dead: false
      };
      clampInside(child);
      st.clones.push(child);
      // the two daughters push apart, so a division reads as a split
      c.vx -= ux * ch.cspeed * 0.25;
      c.vy -= uy * ch.cspeed * 0.25;
      // `d` is the daughter's HP: a spawn event is the only place the
      // division's own numbers are visible (the page ignores it, the physics
      // invariant checks it)
      pushEv(st, { k: 'spawn', x: child.x, y: child.y, s: c.side, d: keep });
      room--;
    }
  }

  function clonesStep(st, dt) {
    // how many cells each side holds — a cell's contact bite grows with the
    // swarm it belongs to, and the cell in the body slot counts like any other
    var NCS = st.fighters.length, zcn;
    var count = [];
    for (zcn = 0; zcn < NCS; zcn++) count.push(0);
    // SHADOW FRENZY — a clone side whose ultimate is up swells its cells and
    // sends the whole swarm at the enemy together. One switch for the side,
    // read by every cell below.
    var surge = [];
    for (zcn = 0; zcn < NCS; zcn++) surge.push(false);
    for (var sg0 = 0; sg0 < NCS; sg0++) {
      var sgb = st.b[sg0];
      if (sgb.ch.ultKind === 'swarm' && sgb.ultAct > 0 && sgb.hp > 0) surge[sg0] = true;
    }
    for (var i0 = 0; i0 < st.clones.length; i0++) {
      var c0 = st.clones[i0];
      if (!c0.dead && c0.hp > 0) count[c0.side]++;
    }
    for (var s0 = 0; s0 < NCS; s0++) {
      var lb = st.b[s0];
      if (lb.id !== 'clone') continue;
      if (lb.hp > 0) count[s0]++;
      lb.dmg = cellDmg(lb.ch, Math.max(1, count[s0])) * (surge[s0] ? lb.ch.ultDmg : 1);
      lb.surge = surge[s0];
      var swb = surge[s0] ? Math.min(1, lb.ultT / 0.20) : 0;
      lb.r = lb.ch.r * (1 + (lb.ch.ultSize - 1) * swb);
      // SHADOW FRENZY is the WHOLE side, not only the daughters: the cell
      // wearing the body slot rushes the opponent on the same speed and the
      // same homing the other cells get. Before this it kept its old path
      // while the swarm swarmed, so the big ball sat still in the middle of
      // its own frenzy (the user's report).
      if (surge[s0] && lb.hp > 0) {
        var lo = foeOf(st, lb);
        if (lo) {
          var lx = lo.x - lb.x, ly = lo.y - lb.y, ll = len2(lx, ly) || 1;
          var lwant = lb.ch.cspeed * lb.ch.ultSpeed;
          lb.vx = lb.vx * 0.35 + (lx / ll) * lwant * 0.65;
          lb.vy = lb.vy * 0.35 + (ly / ll) * lwant * 0.65;
        }
      }
    }
    var mul = STATS.globalDmg;
    var alive = [];
    for (var i = 0; i < st.clones.length; i++) {
      var cl = st.clones[i];
      if (cl.dead || cl.hp <= 0) continue;
      // 🧛 a cell in the bat's claws is held exactly as a body is (see
      // moveBody): its own clock, venom and flash are all that still runs
      if (cl.pin) {
        cl.vx = 0; cl.vy = 0; cl.kvx = 0; cl.kvy = 0;
        if (cl.flash > 0) cl.flash = Math.max(0, cl.flash - dt * 4);
        continue;
      }
      var o = foeOf(st, cl);
      // ⏳ CHRONOS — a swarm cell runs on its own side's local clock
      // (st.b[cl.side].ts: 0.30 while a TIME FREEZE has it frozen)
      var clt = (st.b[cl.side] && st.b[cl.side].lt !== undefined) ? st.b[cl.side].lt : st.t;
      var dz = dt * ((st.b[cl.side] && st.b[cl.side].ts) || 1);
      var srg = surge[cl.side];
      cl.surge = srg;
      cl.dmg = cellDmg(cl.ch, Math.max(1, count[cl.side])) * (srg ? cl.ch.ultDmg : 1);
      if (cl.brood && cl.broodDmg) cl.dmg = cl.broodDmg;   // 🕷️ RAID brood bite (cfg)
      // the swell RAMPS in over the first fifth of a second: a cell that is
      // already touching its neighbour must not grow through it in one frame
      if (!cl.r0) cl.r0 = cl.r;
      var sw = srg ? Math.min(1, st.b[cl.side].ultT / 0.20) : 0;
      cl.r = cl.r0 * (1 + (cl.ch.ultSize - 1) * sw);
      // the surge is a coordinated rush: every cell turns on the enemy
      if (srg) {
        var rx = o.x - cl.x, ry = o.y - cl.y, rl = len2(rx, ry) || 1;
        var want = cl.ch.cspeed * cl.ch.ultSpeed;
        cl.vx = cl.vx * 0.35 + (rx / rl) * want * 0.65;
        cl.vy = cl.vy * 0.35 + (ry / rl) * want * 0.65;
      }
      // LAUNCH — a cell thrown by a hammer blow keeps its knock speed through
      // the first kHold seconds and only then falls back to the ordinary knock
      // decay, exactly as moveBody does for a main body, so a struck cell flies
      // and bounces off the walls instead of sliding a couple of units. kHold
      // is 0 for every other hit in the game.
      var ckd = cl.kHold > 0 ? STATS.launchDecay : STATS.knockDecay;
      if (cl.kHold > 0) cl.kHold = Math.max(0, cl.kHold - dz);
      // ♜ STUN — a CLONE cell struck by the CROSS SLAM carries the same
      // `stunT` a body does (1.0 s): the line moveBody runs for a stunned body
      // — the clock drains, the cell's own velocity dies fast (factor 1 - 7 dz).
      // Every cell no CROSS SLAM has hit carries no stunT (undefined > 0 is
      // false), so no other match changes a single frame.
      if (cl.stunT > 0) {
        cl.stunT = Math.max(0, cl.stunT - dz);
        if (cl.rookStunT > 0) cl.rookStunT = Math.max(0, cl.rookStunT - dz);   // v23.6.9 — ROOK stun share
        var stfC = 1 - Math.min(1, dz * 7);
        cl.vx *= stfC; cl.vy *= stfC;
      }
      // 🌙 a cell is a body like any other: the same fall, the same rule that
      // it bends the line and never the speed
      moonPull(cl, dz);
      // ⚫ IRONBALL — the damped push channel on a cell too (zero for every other hit)
      var cpx = cl.ibPvx || 0, cpy = cl.ibPvy || 0;
      cl.x += (cl.vx + cl.kvx + cpx) * dz;
      cl.y += (cl.vy + cl.kvy + cpy) * dz;
      cl.kvx *= 1 - Math.min(1, ckd * dz);
      cl.kvy *= 1 - Math.min(1, ckd * dz);
      if (cpx || cpy) {
        var cbk = Math.max(0, 1 - (cl.ibPvK || 7.0) * dz);
        cpx *= cbk; cpy *= cbk;
        cl.ibPvx = Math.abs(cpx) < 0.5 ? 0 : cpx;
        cl.ibPvy = Math.abs(cpy) < 0.5 ? 0 : cpy;
      }
      // the walls reflect the knock channel too, at full speed (STATS.rest is
      // 1.00), so a launched cell ricochets like a launched body — and the
      // clamp itself keeps a fast cell inside the arena. The ⚫ push stops at a wall.
      var e2 = 0;
      if (cl.x < e2 + cl.r) { cl.x = e2 + cl.r; cl.vx = Math.abs(cl.vx); cl.kvx = Math.abs(cl.kvx); cl.ibPvx = 0; }
      else if (cl.x > W - e2 - cl.r) { cl.x = W - e2 - cl.r; cl.vx = -Math.abs(cl.vx); cl.kvx = -Math.abs(cl.kvx); cl.ibPvx = 0; }
      if (cl.y < e2 + cl.r) { cl.y = e2 + cl.r; cl.vy = Math.abs(cl.vy); cl.kvy = Math.abs(cl.kvy); cl.ibPvy = 0; }
      else if (cl.y > H - e2 - cl.r) {
        cl.y = H - e2 - cl.r;
        cl.vy = -Math.abs(cl.vy);
        cl.kvy = -Math.abs(cl.kvy);
        cl.ibPvy = 0;
        moonHop(st, cl);               // 🌙 the floor hands back a real hop
      }
      // a cell obeys exactly the speed rule its own leader does: one rule for
      // every body, so no cell is secretly faster than the fighter
      clampSpeed(cl);
      if (cl.flash > 0) cl.flash = Math.max(0, cl.flash - dz * 4);

      // the enemy: its leader cell, or its main body (which may have a weapon)
      var dd = len2(o.x - cl.x, o.y - cl.y);
      if (dd < cl.r + o.r) {
        // a lance in its lunge goes through a cell as it goes through a body;
        // a weaving boxer's ghost is not pushed by a swarm cell either
        if (!pierceDash(o, cl) && !ghosted(o)) separatePair(cl, o, 0.82, 0.18, 0.9);
        // a cell pushing a speedy around is a contact like any other: it bends
        // the path, it does not spend the speed speedy built up
        keepSpeedySpeed(o);
        // a swarm pinned against a wall still needs a way out: nudge it clear
        var nx2 = (cl.x - o.x) / (dd || 1), ny2 = (cl.y - o.y) / (dd || 1);
        cl.vx += nx2 * 2.2; cl.vy += ny2 * 2.2;
        var px = cl.x + (o.x - cl.x) / (dd || 1) * cl.r;
        var py = cl.y + (o.y - cl.y) / (dd || 1) * cl.r;
        if (o.id === 'clone') {
          // the enemy leader is a cell too: its own contact bites this cell, on
          // the same cooldown the leader uses against a main body
          if (o.hp > 0 && o.lt - o.lastContact >= o.ch.ccd) {
            o.lastContact = o.lt;
            hurtCell(st, cl, (o.dmg || cellDmg(o.ch, count[o.side])) * mul * o.pw, px, py, o.side, 'clone');
          }
        } else if ((st.fighters.length <= 2 || o.hp > 0) &&
                   (o.ch.contactDmg || o.id === 'thorn') &&
                   o.lt - o.lastContactCl >= o.ch.contactCd) {
          // the enemy's own contact ability bites the cell (speedy's ram,
          // thorn's fixed spike bump) — its cooldown is kept apart from its
          // body one. 🧹 v17.1 — 2v2 only: a DOWNED body no longer bumps a
          // cell (a dead THORN's contact was the last line of dead damage).
          o.lastContactCl = o.lt;
          var cAmt = o.id === 'thorn' ? o.ch.dmg : o.ch.contactDmg;
          if (o.id === 'speedy') cAmt *= 1 + (o.spdBoost - 1) * o.ch.boostK;
          hurtCell(st, cl, cAmt * o.pw * STATS.globalDmg, cl.x, cl.y, o.side, o.id);
        }
        // ...and the cell bites back
        var biteCd = cl.ch.ccd * (srg ? (cl.ch.ultBite || 1) : 1);
        if (clt - cl.lastContact >= biteCd) {
          cl.lastContact = clt;
          hurtBody(st, cl, o, cl.dmg, px, py, 'clone');
          shove(o, (o.x - cl.x) / (dd || 1) * 2, (o.y - cl.y) / (dd || 1) * 2);
        }
      }
      // never stacked on its own body — and it BOUNCES off it: the swarm and
      // the cell wearing the body slot are a hard elastic pair, no damage
      separatePair(cl, st.b[cl.side], 0.9, 0.1, STATS.teamRest);
      alive.push(cl);
    }
    st.clones = alive;
    for (var a1 = 0; a1 < alive.length; a1++) {
      for (var b1 = a1 + 1; b1 < alive.length; b1++) {
        var A2 = alive[a1], B2 = alive[b1];
        if (A2.dead || A2.hp <= 0 || B2.dead || B2.hp <= 0) continue;
        if (A2.team === B2.team) {
          // same team: an elastic bounce that also separates them, so a swarm
          // can never stack into one dot
          separatePair(A2, B2, 0.5, 0.5, STATS.teamRest);
        } else {
          // two swarms meeting: pure physics between the cells, and each cell
          // bites the other's on its own contact cooldown (a mirror match is
          // decided by cells eating cells)
          var touch = len2(B2.x - A2.x, B2.y - A2.y) <= A2.r + B2.r;
          separatePair(A2, B2, 0.5, 0.5, 0.9);
          if (touch) {
            var mx = (A2.x + B2.x) / 2, my = (A2.y + B2.y) / 2;
            var A2t = (st.b[A2.side] && st.b[A2.side].lt !== undefined) ? st.b[A2.side].lt : st.t;
            var B2t = (st.b[B2.side] && st.b[B2.side].lt !== undefined) ? st.b[B2.side].lt : st.t;
            if (A2t - A2.lastContact >= A2.ch.ccd) {
              A2.lastContact = A2t;
              hurtCell(st, B2, A2.dmg * mul * A2.pw, mx, my, A2.side, 'clone');
            }
            if (B2t - B2.lastContact >= B2.ch.ccd) {
              B2.lastContact = B2t;
              hurtCell(st, A2, B2.dmg * mul * B2.pw, mx, my, B2.side, 'clone');
            }
          }
        }
      }
    }
  }

  /* ------------------------------------------------------------- 💣 BOMBER
     One C4 pack is ONE small circle with three states (see the CHARS entry):
     in flight, stuck to an enemy body, or stuck to the wall. Nothing here
     reads the opponent's identity and nothing is capped — the only limits are
     the throw clock and, at the detonate, the packs the fight has produced.
     A pack is the one thing in the match that does NOT collide: two packs
     land on the same spot and both stay (the user's rule, "무제한 C4 점착폭탄"),
     so the stack on a body or a wall is a pile and not a queue.
     ------------------------------------------------------------------------ */
  function bombThrow(st, a, o) {
    var ch = a.ch;
    var dx = o.x - a.x, dy = o.y - a.y;
    var dist = len2(dx, dy) || 1;
    // THE LOB (2026-12-16) — a pack is a thrown object now, so the throw is a
    // ballistic solution rather than a heading:
    //   1 · the flight time the throw is worth is read off the distance it has
    //       to cover (a fixed horizontal `bombSpeed`, floored at `bombTMin` so a
    //       point-blank pack is not thrown flat, capped at `bombTMax` so a long
    //       throw does not hang in the air for a second and a half)
    //   2 · the landing point leads the target by 0.55 of that flight time (the
    //       blaster's rule) and takes the same small hand error (±0.05 rad of
    //       aim, rotated about the bomber), so a body running across the line
    //       is met where it is going
    //   3 · the hand then gives the pack exactly the vertical speed that lands
    //       it on that point in that time under STATS.bombGrav — so the pack
    //       RISES out of the hand and FALLS onto the spot. It is a parabola:
    //       the same throw at the same distance always draws the same arc, and
    //       a body that steps in under the apex is passed OVER (the pack flies
    //       on and sticks to the floor as a splash pack), which is exactly the
    //       "harder to land, heavier when it lands" the brief asked for
    var t0 = clamp(dist / ch.bombSpeed, ch.bombTMin, ch.bombTMax);
    var lead = 0.55 * t0;
    var tx = o.x + (o.vx || 0) * lead, ty = o.y + (o.vy || 0) * lead;
    var err = (st.rng() - 0.5) * 0.10;
    var ca = Math.cos(err), sa = Math.sin(err);
    var rx = tx - a.x, ry = ty - a.y;
    tx = a.x + rx * ca - ry * sa;
    ty = a.y + rx * sa + ry * ca;
    var ang = Math.atan2(ty - a.y, tx - a.x);
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var bx = a.x + ux * (a.r + ch.bombR + 0.55);
    var by = a.y + uy * (a.r + ch.bombR + 0.55);
    var tof = clamp(len2(tx - bx, ty - by) / ch.bombSpeed, ch.bombTMin, ch.bombTMax);
    var g = STATS.bombGrav;
    st.bombs.push({ x: bx, y: by,
                    vx: (tx - bx) / tof,
                    vy: (ty - by) / tof - 0.5 * g * tof,
                    r: ch.bombR, side: a.side, ch: ch, ang: ang,
                    stuck: false, host: null, offR: 0, offA: 0, hostA: 0,
                    wall: null, n: 0, tof: tof });
    pushEv(st, { k: 'bombthrow', x: bx, y: by, s: a.side, a: ang, d: 0 });
  }

  // The basic attack's clock — the shooter's fireTick in a heavier hand: one
  // pack a `bombCd`, never a burst, and the clock only runs while alive.
  function bombTick(st, a, o, dt) {
    var ch = a.ch;
    if (!ch.bombCd || !(a.hp > 0)) return;
    if (a.pin && !(a.webT > 0)) return;                         // ⛓️ held by the hook's grab
    if (a.stunT > 0) return;                   // 🥊 stunned by the boxer's uppercut
    a.bombT += dt;
    if (a.bombT < ch.bombCd) return;
    a.bombT = 0;
    // 💣 TARGETING TEST (2026-12-22, test copy only) — aim at the NEAREST
    // living enemy: the body `o`, or for a CLONE swarm any living cell
    // (`cloneCells` lists the body-slot cell first while it is alive). No
    // extra rng() is drawn, and every non-clone opponent falls through with
    // `tgt === o`, so those matchups are frame-for-frame unchanged.
    var tgt = o;
    if (o && o.id === 'clone') {
      var cs = cloneCells(st, o.side), bd = Infinity, best = null;
      for (var ti = 0; ti < cs.length; ti++) {
        var tx0 = cs[ti].x - a.x, ty0 = cs[ti].y - a.y;
        var td2 = tx0 * tx0 + ty0 * ty0;
        if (td2 < bd) { bd = td2; best = cs[ti]; }
      }
      if (best) tgt = best;
    }
    bombThrow(st, a, tgt);
  }

  function bombStickBody(st, bm, host) {
    var atk = st.b[bm.side];
    bm.stuck = true;
    bm.host = host;
    var dx = bm.x - host.x, dy = bm.y - host.y;
    // it lies ON the surface it met, not out in the air past it: the offset is
    // the radius it touched at, never more than the body's own skin
    bm.offR = Math.min(len2(dx, dy) || host.r, host.r * 0.94);
    bm.offA = Math.atan2(dy, dx);
    bm.hostA = host.ang || 0;
    bm.wall = null;
    bm.x = host.x + Math.cos(bm.offA) * bm.offR;
    bm.y = host.y + Math.sin(bm.offA) * bm.offR;
    // the light impact of a pack landing on a body — the STICK is the event
    // (its clip is the stick), and it feeds both bars like any other hit
    // v23.5.0 — the stick impact reads the bomber's LIVE bombHitDmg (atk.bombHitCur)
    // and feeds growHit() once it has landed.
    var stickD = (atk && atk.bombHitCur !== undefined) ? atk.bombHitCur : bm.ch.bombHitDmg;
    if (stickD > 0) {
      if (host.id === 'clone') {
        hurtCell(st, host, stickD * STATS.globalDmg * (atk.pw === undefined ? 1 : atk.pw),
                 bm.x, bm.y, atk.side, 'bomb', 'bomber');
      } else {
        hurt(st, atk, host, stickD, bm.x, bm.y, 'bomb', false);
      }
      if (atk) growHit(atk);                // v23.5.0 HIT GROW
    }
  }

  function bombStickWall(st, bm, nx, ny) {
    bm.stuck = true;
    bm.host = null;
    bm.wall = { nx: nx, ny: ny };
    bm.ang = Math.atan2(ny, nx);
    pushEv(st, { k: 'bombwall', x: bm.x, y: bm.y, s: bm.side, a: bm.ang, d: 0 });
  }

  function bombsStep(st, dt) {
    var keep = [];
    for (var i = 0; i < st.bombs.length; i++) {
      var bm = st.bombs[i];
      // 🧹 v17 — 2v2: a downed bomber's C4 pack leaves the floor with it
      if (st.fighters.length > 2 && !(st.b[bm.side] && st.b[bm.side].hp > 0)) continue;
      // ⏳ CHRONOS — a hostile pack runs on its owner's time scale
      var mdt = dt * ((st.b[bm.side] && st.b[bm.side].ts) || 1);
      if (bm.stuck) {
        if (bm.host) {
          var h = bm.host;
          if (h.dead || !(h.hp > 0)) {
            // the body (or the cell) it was stuck to is gone: the pack drops
            // where it stood and becomes a wall pack there
            bm.host = null;
            bm.wall = { nx: 0, ny: 0 };
          } else {
            // it rides the body: the same offset, turned by however far the
            // body's own facing has turned since the pack landed
            var da = (h.ang || 0) - bm.hostA;
            var aa = bm.offA + da;
            bm.x = h.x + Math.cos(aa) * bm.offR;
            bm.y = h.y + Math.sin(aa) * bm.offR;
          }
        }
        bm.n += mdt;
        keep.push(bm);
        continue;
      }
      // 💣 THE FALL (2026-12-16) — the pack is not a bolt: the same downward
      // pull the arena gives a body (STATS.bombGrav, heavier than the moon's)
      // bends its path every frame, which is what makes the throw an arc. No
      // drag, no spin, no bounce: a pack that reaches a wall or a body still
      // sticks there for good (the user's rule: 무제한 점착, no bomb-vs-bomb
      // collision)
      bm.vy += STATS.bombGrav * mdt;
      bm.x += bm.vx * mdt;
      bm.y += bm.vy * mdt;
      // 1 · an enemy body on the way — the fighter, or any living cell of a
      //     swarm (a pack sticks to the cell it actually met)
      var bpF = st.fighters, bpAtk = st.b[bm.side];
      var bpList = [];
      if (bpF.length === 2) { if (bpF[1 - bm.side]) bpList.push(bpF[1 - bm.side]); }
      else { for (var bpI = 0; bpI < bpF.length; bpI++) if (bpF[bpI].team !== bpAtk.team) bpList.push(bpF[bpI]); }
      var got = null;
      for (var bpJ = 0; bpJ < bpList.length && !got; bpJ++) {
        var o = bpList[bpJ];
        if (!(o && o.hp > 0 && !o.dead)) continue;
        if (o.id === 'clone') {
          var cs = cloneCells(st, o.side);
          for (var ci = 0; ci < cs.length; ci++) {
            var cc = cs[ci];
            var cdx = cc.x - bm.x, cdy = cc.y - bm.y, crr = bm.r + cc.r;
            if (cdx * cdx + cdy * cdy < crr * crr) { got = cc; break; }
          }
        } else {
          var ddx = o.x - bm.x, ddy = o.y - bm.y, rr = bm.r + o.r;
          if ((isPyrBody(o) ? (pyrDistToTri(bm.x, bm.y, o) < bm.r) : (ddx * ddx + ddy * ddy < rr * rr)) && !ghosted(o)) got = o;
        }
      }
      if (got) { bombStickBody(st, bm, got); keep.push(bm); continue; }
      // 2 · the wall it reaches first — the pack is fixed to that edge
      var pad = bm.r, hitW = null;
      if (bm.x < pad) { bm.x = pad; hitW = [1, 0]; }
      else if (bm.x > W - pad) { bm.x = W - pad; hitW = [-1, 0]; }
      if (bm.y < pad) { bm.y = pad; hitW = [0, 1]; }
      else if (bm.y > H - pad) { bm.y = H - pad; hitW = [0, -1]; }
      if (hitW) { bombStickWall(st, bm, hitW[0], hitW[1]); keep.push(bm); continue; }
      keep.push(bm);
    }
    st.bombs = keep;
  }

  // DETONATE — every STUCK pack at once (packs still in flight are not part of
  // the cast). One blow is paid per victim, so the bar, the gauge and the DMG
  // report read one number each, and one `bombblast` event per pack tells the
  // page where to put the fire.
  function detonateAll(st, a, o) {
    var ch = a.ch;
    var mul = STATS.globalDmg * (a.pw === undefined ? 1 : a.pw);
    // v23.5.0 — LIVE bomb damage (a.bombPerCur / a.bombSplCur, raised by growHit)
    var bomPer = (a.bombPerCur === undefined) ? ch.bombPer : a.bombPerCur;
    var bomSpl = (a.bombSplCur === undefined) ? ch.bombSplashDmg : a.bombSplCur;
    var n = 0;
    var victims = [];
    function pay(ent, amt) {
      if (!ent || ent.dead || !(ent.hp > 0) || !(amt > 0)) return;
      for (var v = 0; v < victims.length; v++) {
        if (victims[v].ent === ent) { victims[v].amt += amt; return; }
      }
      victims.push({ ent: ent, amt: amt });
    }
    // every enemy body a wall pack can reach
    var live = [];
    if (st.fighters.length === 2) {
      if (o && o.hp > 0 && !o.dead) live.push(o);
      if (o && o.id === 'clone') {
        var cs = cloneCells(st, o.side);
        for (var ci = 0; ci < cs.length; ci++) if (live.indexOf(cs[ci]) < 0) live.push(cs[ci]);
      }
    } else {
      for (var lvI = 0; lvI < st.fighters.length; lvI++) {
        var lvB = st.fighters[lvI];
        if (lvB.team === a.team || !(lvB.hp > 0) || lvB.dead) continue;
        if (lvB.id === 'clone') {
          var cs2 = cloneCells(st, lvB.side);
          for (var ci2 = 0; ci2 < cs2.length; ci2++) if (live.indexOf(cs2[ci2]) < 0) live.push(cs2[ci2]);
        } else if (live.indexOf(lvB) < 0) live.push(lvB);
      }
    }
    var keep = [];
    for (var i = 0; i < st.bombs.length; i++) {
      var bm = st.bombs[i];
      // a mirror match holds two bombers: the other one's packs are not mine to
      // blow, and MY packs still in flight are not stuck yet — both stay
      if (bm.side !== a.side || !bm.stuck) { keep.push(bm); continue; }
      n++;
      if (bm.host && !bm.host.dead && bm.host.hp > 0) {
        // a pack on the body: its own blow lands on that body, and splashes any
        // other nearby enemy bodies (such as Clone's cells) inside blast radius
        pay(bm.host, bomPer);
        for (var li = 0; li < live.length; li++) {
          var lb = live[li];
          if (lb === bm.host) continue;
          var gl = len2(lb.x - bm.x, lb.y - bm.y);
          if (isPyrBody(lb) ? (pyrDistToTri(bm.x, bm.y, lb) <= ch.bombSplash) : (gl <= ch.bombSplash + lb.r)) pay(lb, bomSpl);
        }
        pushEv(st, { k: 'bombblast', x: bm.x, y: bm.y, s: a.side, on: 1, d: bomPer });
      } else {
        // a pack on the wall (or one whose body died): splash to every enemy
        // body inside the blast radius
        var spl = 0;
        for (var li = 0; li < live.length; li++) {
          var lb = live[li];
          var gl = len2(lb.x - bm.x, lb.y - bm.y);
          if (isPyrBody(lb) ? (pyrDistToTri(bm.x, bm.y, lb) <= ch.bombSplash) : (gl <= ch.bombSplash + lb.r)) { pay(lb, bomSpl); spl = 1; }
        }
        pushEv(st, { k: 'bombblast', x: bm.x, y: bm.y, s: a.side, on: 0, d: spl ? bomSpl : 0 });
      }
    }
    st.bombs = keep;
    // what the cast was worth, kept on the body for the page's own card (the
    // packs it spent are gone from the field the frame they go off)
    a.blastN = n;
    a.blastD = 0;
    for (var v0 = 0; v0 < victims.length; v0++) a.blastD += victims[v0].amt;
    pushEv(st, { k: 'detonate', x: a.x, y: a.y, s: a.side, c: 'bomber', n: n,
                 d: 0, v: o ? o.side : 1 - a.side });
    for (var v2 = 0; v2 < victims.length; v2++) {
      var vc = victims[v2];
      var vcGhost = ghosted(vc.ent);      // 🥊 a weaving boxer is a ghost: the blow passes, no growth
      if (vc.ent.id === 'clone') {
        hurtCell(st, vc.ent, vc.amt * mul, vc.ent.x, vc.ent.y, a.side, 'ult', 'bomber');
      } else {
        hurt(st, a, vc.ent, vc.amt, vc.ent.x, vc.ent.y, 'ult', false);
      }
      if (!vcGhost) growHit(a);            // v23.5.0 HIT GROW: 폭발 피해 1인마다 폭탄 데미지 상승
    }
    // the blast throws the bodies it caught
    for (var v3 = 0; v3 < victims.length; v3++) {
      var ve = victims[v3].ent;
      var rvx = ve.x - a.x, rvy = Math.min(0, ve.y - a.y);
      var rl = len2(rvx, rvy) || 1;
      shove(ve, rvx / rl * 6, rvy / rl * 6 - 4);
    }
  }

  /* ------------------------------------------------------------- 🎲 GAMBLER
     The 15th fighter (see the CHARS entry for the rules). Everything here runs
     ONLY for a gambler: chipTick returns on the first line for any other
     character and chipsStep returns on an empty `st.chips`, so every match of
     the original 14 is the exact frame-for-frame path it always was.
     ------------------------------------------------------------------------ */
  // 평타 — one 0-damage chip along the spinning throw arm every `chipCd`.
  // No target is read: the arm is `a.wep.ang`, which weapon() turns at omega,
  // so the throws fan out in every direction as the body spins (SWORD's spin,
  // no blade: wepHit() refuses a gambler because it has no `shape`).
  function chipThrow(st, a) {
    // 🎲 v3 steering (커리쉴 님, 2026-12-18): 「주사위 들고 있는 동안에는 평타가
    // 나가지 않게」 — while DICE ROLL is running (ultAct > 0: the 0.50 s roll
    // AND the 1.50 s active window) no chip leaves the hand at all. The caller
    // chipTick already skips the throw clock in that window; this entry guard
    // keeps every other path honest too. With no throw in the cast, the gauge
    // (which only a throw charges) stays 0 for the whole 2.00 s.
    if (a.ultAct > 0) return;
    var ch = a.ch;
    var ang = a.wep.ang;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var r = ch.chipR;
    var bx = clamp(a.x + ux * (a.r + r + 0.4), r, W - r);
    var by = clamp(a.y + uy * (a.r + r + 0.4), r, H - r);
    var sp = ch.chipSpeed;
    // 아레나 최대 칩 상한 (per side, 15): the oldest chip of THIS side dies
    // first. The list is in throw order, so the first index of the side is it.
    var list = st.chips;
    var own = 0, oldest = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].side === a.side) { own++; if (oldest < 0) oldest = i; }
    }
    if (own >= (ch.chipMax || 15) && oldest >= 0) {
      pushEv(st, { k: 'chipexpire', x: list[oldest].x, y: list[oldest].y, s: a.side, d: 0 });
      list.splice(oldest, 1);
    }
    list.push({
      x: bx, y: by, vx: ux * sp, vy: uy * sp,
      r: r, r0: r, side: a.side, ch: ch, ang: ang,
      armed: false, dice: 0, dmg: 0, homing: false, friendly: false,
      szK: 1, spdK: 1
    });
    // THE GAUGE — the one and only charge (+10 % a throw, 10 throws = 100 %)
    // (rounded to 1/1000 so the 10th throw lands on exactly 1 — a bare float
    // sum of 0.1 ten times stops at 0.9999999999999999 and would wait for an
    // 11th throw)
    // ONLY OUTSIDE A RUNNING CAST (`!(a.ultAct > 0)`): v3 has no throw inside
    // the cast at all (see the entry guard), so every throw that gets here
    // banks its +10 %; the guard stays as the invariant's second lock — the
    // gauge stays at 0 through the whole 2.00 s and the next charge restarts
    // from the first throw after it ends.
    if (!(a.ultAct > 0)) {
      a.ult = Math.min(1, Math.round((a.ult + (ch.chipGain || 0.10)) * 1000) / 1000);
    }
    pushEv(st, { k: 'chipthrow', x: bx, y: by, s: a.side, a: ang, d: 0 });
  }

  function chipTick(st, a, o, dt) {
    if (a.id !== 'gambler' || !(a.hp > 0)) return;
    if (a.pin && !(a.webT > 0)) return;                         // ⛓️ held by the hook's grab
    if (a.stunT > 0) return;                   // 🥊 stunned by the boxer
    // 🎲 v3 steering (커리쉴 님): the dice are in the hand for the whole cast
    // (`ultAct > 0`, 2.00 s) — the average attack is OFF and the throw clock
    // is frozen with it, so the first throw after the cast comes one full
    // `chipCd` later and starts the next 0 → 10 % → … → 100 % count
    if (a.ultAct > 0) return;
    var ch = a.ch;
    a.chipT += dt;
    if (a.chipT < ch.chipCd) return;
    a.chipT = 0;
    chipThrow(st, a);
  }

  // the living bodies a side puts on the floor (a clone is only cells)
  function chipVictims(st, side) {
    var b = st.b[side];
    if (!b) return [];
    if (b.id === 'clone') return cloneCells(st, side);
    return b.hp > 0 ? [b] : [];
  }

  // 2v2: the bodies a chip of fighter `side` may hit — every living body on
  // the OTHER team (a clone is only cells); equals chipVictims(1 - side) in 1v1
  function chipFoes(st, side) {
    if (st.fighters.length === 2) return chipVictims(st, 1 - side);
    var b0 = st.b[side], out = [], F = st.fighters, i;
    var myTeam = b0 ? b0.team : 0;
    for (i = 0; i < F.length; i++) {
      var f = F[i];
      if (f.team === myTeam || !(f.hp > 0)) continue;
      if (f.id === 'clone') {
        var cs = cloneCells(st, i);
        for (var j = 0; j < cs.length; j++) out.push(cs[j]);
      } else out.push(f);
    }
    return out;
  }

  // the living bodies a side puts on the floor (a clone is only cells)
  // the nearest enemy body an armed HOMING chip steers at (the fighter, or
  // the nearest living cell of a swarm — the same target rule as the claw)
  function chipTarget(st, c) {
    var es = chipFoes(st, c.side);
    var best = null, bd = 1e18;
    for (var i = 0; i < es.length; i++) {
      var e = es[i];
      var dx = e.x - c.x, dy = e.y - c.y, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = e; }
    }
    return best;
  }

  // DICE activation — every chip of this side standing on the arena at this
  // instant is armed with the rolled face (GAMBLER_SPEC.md 1~6):
  //   1 BUST (SELF HOMING ONLY: steers back at the caster, hits ONLY the
  //     caster — never the enemy) · 2 SMALL · 3 BIG (size x2) · 4 RUSH
  //     (speed x2) · 5 HOMING (enemy) · 6 JACKPOT! (size x2 + homing + 폭딜)
  function diceArmAll(st, a) {
    var ch = a.ch, v = a.diceVal;
    var list = st.chips;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.side !== a.side || c.armed) continue;
      c.armed = true; c.dice = v;
      c.dmg = (ch.chipDmg || 0) * (ch.diceDmg ? ch.diceDmg[v] : v);
      c.friendly = (v === 1);
      if (v === 3 || v === 6) { c.szK = 2; c.r = c.r0 * 2; }
      if (v === 4) { c.spdK = 2; c.vx *= 2; c.vy *= 2; }
      // 5 and 6 chase the enemy; 1 BUST chases the caster itself (see the
      // homing block in chipsStep — its target is st.b[c.side], and its hit
      // list is that same own body only)
      if (v === 5 || v === 6 || v === 1) { c.homing = true; }
    }
  }

  // the active window ends: everything that did not hit returns to 0 dmg and
  // carries over to the next roll (size / speed / homing undone)
  function diceEnd(st, a) {
    var list = st.chips;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.side !== a.side || !c.armed) continue;
      c.armed = false; c.dice = 0; c.dmg = 0; c.homing = false; c.friendly = false;
      if (c.szK > 1) { c.r = c.r0; c.szK = 1; }
      if (c.spdK > 1) { c.vx /= c.spdK; c.vy /= c.spdK; c.spdK = 1; }
    }
    a.diceOn = false;
  }

  // one armed chip landing on a body: the gambler's own damage scale (globalDmg
  // x pw, through hurt() on a body and hurtCell() on a swarm cell), then the
  // chip is spent — chipsStep drops it from the list.
  function chipHurt(st, c, ent) {
    var atk = st.b[c.side];
    if (!atk) return;
    if (ent.ch && ent.ch.id === 'clone') {
      var amt = c.dmg * STATS.globalDmg * (atk.pw === undefined ? 1 : atk.pw);
      hurtCell(st, ent, amt, c.x, c.y, c.side, 'gambler', 'gambler');
    } else {
      hurt(st, atk, ent, c.dmg, c.x, c.y, 'chipdmg', false);
    }
    atk.diceHit = (atk.diceHit || 0) + 1;
    growHit(atk);                          // v23.5.0 HIT GROW: 칩 적중 1회 → JACKPOT 확률 상승
  }

  function chipsStep(st, dt) {
    var list = st.chips;
    if (!list.length) return;
    var keep = [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var ch = c.ch;
      // 🧹 v17 — 2v2: a downed gambler's chips leave the floor with it
      if (st.fighters.length > 2 && !(st.b[c.side] && st.b[c.side].hp > 0)) continue;
      // ⏳ CHRONOS — a hostile chip runs on its owner's time scale
      var cdt = dt * ((st.b[c.side] && st.b[c.side].ts) || 1);
      // HOMING — the velocity direction turns toward the target at
      // `chipTurn` rad/s, the speed magnitude kept as it is. 5 / 6 chase the
      // enemy; 1 BUST chases the CASTER ITSELF (self homing only).
      if (c.armed && c.homing) {
        var tg = (c.dice === 1) ? st.b[c.side] : chipTarget(st, c);
        if (tg && tg.hp > 0) {
          var ta = Math.atan2(tg.y - c.y, tg.x - c.x);
          var ca = Math.atan2(c.vy, c.vx);
          var da = ta - ca;
          while (da > Math.PI) da -= TAU;
          while (da < -Math.PI) da += TAU;
          var mt = (ch.chipTurn || 6.5) * cdt;
          if (da > mt) da = mt; else if (da < -mt) da = -mt;
          var na = ca + da;
          var sp = len2(c.vx, c.vy) || ch.chipSpeed;
          c.vx = Math.cos(na) * sp; c.vy = Math.sin(na) * sp;
        }
      }
      c.x += c.vx * cdt; c.y += c.vy * cdt;
      // NO GRAVITY — straight lines that reflect off every wall forever
      var bounced = false;
      if (c.x < c.r) { c.x = c.r; c.vx = Math.abs(c.vx); bounced = true; }
      else if (c.x > W - c.r) { c.x = W - c.r; c.vx = -Math.abs(c.vx); bounced = true; }
      if (c.y < c.r) { c.y = c.r; c.vy = Math.abs(c.vy); bounced = true; }
      else if (c.y > H - c.r) { c.y = H - c.r; c.vy = -Math.abs(c.vy); bounced = true; }
      if (bounced) pushEv(st, { k: 'chipbounce', x: c.x, y: c.y, s: c.side, d: 0 });
      if (c.armed) {
        // enemy bodies; 1 BUST is SELF HOMING ONLY — it can hit the caster's
        // own body and nothing else (the enemy is never in its list)
        var es = (c.dice === 1) ? (st.fighters.length <= 2 ? chipVictims(st, c.side) : [st.b[c.side]]) : chipFoes(st, c.side);
        var got = null;
        for (var j = 0; j < es.length; j++) {
          var ent = es[j];
          if (!ent || ent.dead || !(ent.hp > 0) || ghosted(ent)) continue;
          var dx = ent.x - c.x, dy = ent.y - c.y, rr = c.r + ent.r;
          if (isPyrBody(ent) ? (pyrDistToTri(c.x, c.y, ent) < c.r) : (dx * dx + dy * dy < rr * rr)) { got = ent; break; }
        }
        if (got) { chipHurt(st, c, got); continue; }   // the chip is spent
      }
      keep.push(c);
    }
    st.chips = keep;
  }

  /* ------------------------------------------------ 🐂 MATADOR — MUELETA
     The 16th fighter's whole kit (see the CHARS entry). Every function here
     returns on its first line for a body that is not a matador, and the
     cape's chain is simulated on the fixed step — no rng is ever taken here,
     so every match of the original 15 is the exact frame-for-frame path it
     always was.
     ------------------------------------------------------------------------ */
  // 🧣 THE MUELETA'S OWN CLOTH — a multi-joint Verlet chain, the HOOK chain's
  // rule: node 0 is the hand (pinned on b.wep.ang at the body's rim), the rest
  // carry inertia. While the body only walks each free node is dragged behind
  // the walk (`drag`) and drifts on a deterministic flutter wave, so the square
  // cloth streams behind the ball and breathes at rest; while the swing owns
  // the hand (`swT >= 0`) the rod is damped like the chain's own swing and the
  // nodes whip after it. The cloth is drawn from these very nodes by the page
  // (drawMatadorFront); the basic attack's hit test is the fan matSweep()
  // walks, whose trapezoid `shape` has the same size (w0..w1, len).
  function capeInit(b, N, seg) {
    var ang = b.wep ? b.wep.ang : 0;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var hx = b.x + ux * b.r * 0.85, hy = b.y + uy * b.r * 0.85;
    var pts = [], i;
    for (i = 0; i <= N; i++) {
      var x = hx + ux * seg * i, y = hy + uy * seg * i;
      pts.push({ x: x, y: y, px: x, py: y });
    }
    b.cape = { n: N, seg: seg, pts: pts };
  }

  function capeStep(st, b, dt) {
    var ch = b.ch;
    if (!ch || ch.id !== 'matador') return;
    if (!(b.hp > 0)) return;
    var s = ch.shape || {};
    var N = Math.max(2, s.segs || 5);
    // the cloth runs from the hand (0.85 r out) to the tip the hit box reaches
    // (r + len) — so a straight cloth and the trapezoid have the same length
    // SLACK — the cloth's nodes are a little longer than the straight span
    // (the HOOK chain's own chainSlack trick): a taut line cannot bow, and it
    // is the slack that lets the cloth carry its S-wave at rest and through the
    // sweep. It is zeroed visually by nothing: the pinned tip stays exactly on
    // the radius matSweep tested.
    var natural = (ch.len || 0) + b.r * 0.15;
    var slack = s.slack === undefined ? 0.10 : s.slack;
    var seg = natural * (1 + slack) / N;
    if (!b.cape || b.cape.n !== N) capeInit(b, N, seg);
    else b.cape.seg = seg;
    var pts = b.cape.pts;
    var ux = Math.cos(b.wep.ang), uy = Math.sin(b.wep.ang);
    var ax = b.x + ux * b.r * 0.85, ay = b.y + uy * b.r * 0.85;
    var swinging = (b.swT >= 0);
    // OWNED — THE SWEEP: while the cloth flies through the fan the tip is
    // pinned on the TRAILING side of the hand's line (lagging `0.40 x swingArc`
    // at the start, shortening to zero as the arc completes, the pin radius
    // growing to the full reach). The chain therefore bows behind the hand and
    // SNAPS out straight on the last frame — the HOOK chain's own pinned-tip
    // trick (hookChainStep), and the very `wep.ang` the fan was tested on.
    var wind0 = ch.swingWind === undefined ? 0.12 : ch.swingWind;
    var dur0 = ch.swingDur === undefined ? 0.20 : ch.swingDur;
    var owned = false, ex = 0, ey = 0;
    if (swinging && b.swT >= wind0) {
      var g = Math.min(1, (b.swT - wind0) / dur0);
      var e = 1 - Math.pow(1 - g, 3);
      var arc0 = ch.swingArc === undefined ? 1.75 : ch.swingArc;
      var lag = arc0 * 0.40 * (1 - e);
      var pa = b.wep.ang - (b.swSign || 1) * lag;
      var rp = b.r * 0.85 + natural * (0.80 + 0.20 * e);
      ex = b.x + Math.cos(pa) * rp;
      ey = b.y + Math.sin(pa) * rp;
      owned = true;
    }
    var damp = (swinging || owned) ? (s.dampSwing === undefined ? 0.985 : s.dampSwing)
                                   : (s.damp === undefined ? 0.945 : s.damp);
    var drag = (s.drag === undefined ? 0.32 : s.drag);
    var bvx = b.vx + b.kvx, bvy = b.vy + b.kvy;
    var spd = len2(bvx, bvy);
    var i, p;
    var freeN = owned ? N - 1 : N;             // the tip is pinned while owned
    for (i = 1; i <= freeN; i++) {
      p = pts[i];
      var vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp;
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy;
      if (!swinging) {
        if (spd > 3) {
          var f = drag * (0.30 + 0.70 * (i / N));
          p.x -= bvx * dt * f;
          p.y -= bvy * dt * f;
        }
        // the travelling flutter wave: a deterministic (time + node only, no
        // dice) ripple that grows toward the tip — the cloth breathes at rest
        var fa = b.wep.ang + Math.PI * 0.5;
        var wv = Math.sin(st.t * 7.4 - i * 1.15 + b.side * 2.1) * 0.42
               + Math.sin(st.t * 12.1 + i * 0.70 + b.side * 0.9) * 0.12;
        var wa2 = wv * Math.pow(i / N, 1.15);
        p.x += Math.cos(fa) * wa2;
        p.y += Math.sin(fa) * wa2;
      }
    }
    if (owned) {
      pts[N].px = pts[N].x; pts[N].py = pts[N].y;
      pts[N].x = ex; pts[N].y = ey;
    }
    pts[0].x = ax; pts[0].y = ay; pts[0].px = ax; pts[0].py = ay;
    var iters = owned ? 14 : 10;
    for (var it = 0; it < iters; it++) {
      pts[0].x = ax; pts[0].y = ay;
      if (owned) { pts[N].x = ex; pts[N].y = ey; }
      for (i = 1; i <= N; i++) {
        var a0 = pts[i - 1], c0 = pts[i];
        var dx = c0.x - a0.x, dy = c0.y - a0.y;
        var dl = Math.sqrt(dx * dx + dy * dy) || 1e-6;
        var k = (dl - seg) / dl;
        if (i === 1) { c0.x -= dx * k; c0.y -= dy * k; }
        else if (i === N && owned) { a0.x += dx * k; a0.y += dy * k; }
        else {
          a0.x += dx * k * 0.5; a0.y += dy * k * 0.5;
          c0.x -= dx * k * 0.5; c0.y -= dy * k * 0.5;
        }
      }
    }
  }

  // 🐂 THE BASIC ATTACK — matSwing(). The vampire's committed-swing pattern:
  // REST facing the nearest enemy body, one fan thrown through the target when
  // anything is inside the cloth's reach and `cd` has passed, one blow per
  // body per swing (`ent.swCut`), sampled across the arc exactly as the scythe
  // is. `cd` is start-to-start and is this fighter's attack-speed dial.
  function matSwing(st, a, o, dt) {
    var ch = a.ch;
    if (!ch || a.id !== 'matador') return;
    if (!(ch.swingArc > 0)) return;
    if (a.hp <= 0) return;
    if (a.pin && !(a.webT > 0)) return;                         // ⛓️ held by the hook's grab
    if (a.stunT > 0) return;                   // 🥊 stunned by the boxer's uppercut
    if (a.ultAct > 0) return;                  // EL TORO! owns the body
    if (!a.restInit) { a.restA = a.wep.ang; a.restInit = true; }
    var wind = ch.swingWind === undefined ? 0.12 : ch.swingWind;
    var dur = ch.swingDur === undefined ? 0.20 : ch.swingDur;

    if (a.swT >= 0) {
      a.swT += dt;
      var t = a.swT;
      a.wep.angVel = 0;
      a.ang = a.swAim;
      if (t < wind) {
        var f0 = wind > 0 ? t / wind : 1;
        a.wep.ang = lerpA(a.swZero, a.swFrom, 1 - (1 - f0) * (1 - f0));
      } else if (t < wind + dur) {
        var g = (t - wind) / dur;
        var e = 1 - Math.pow(1 - g, 3);          // a whip: fast, then settling
        var prev = a.wep.ang;
        a.wep.ang = normA(a.swFrom + a.swSign * ch.swingArc * e);
        matSweep(st, a, o, prev, a.wep.ang);
        if (g >= 1) a.swT = -1;
      } else {
        a.swT = -1;
      }
      if (a.swT >= 0) return;                  // mid-swing: no rest pose yet
    }

    // REST POSE — the body keeps facing the nearest enemy body, the muleta
    // cocked `swingRest` off that line to the side the next swing winds up
    // from (the scythe's rule), with a short sway so the cloth breathes.
    var face = clawNear(st, a, o);
    var tgt = face ? Math.atan2(face.y - a.y, face.x - a.x)
                   : (len2(a.vx, a.vy) > 6 ? Math.atan2(a.vy, a.vx) : a.restA);
    a.restA = angTo(a.restA, tgt, 3.4 * dt);
    a.ang = a.restA;
    var restOff = ch.swingRest === undefined ? 1.15 : ch.swingRest;
    var nextSign = (((a.swN || 0) + 1) & 1) ? 1 : -1;
    a.wep.ang = normA(a.restA - nextSign * restOff
                      + 0.085 * Math.sin(st.t * 1.55 + a.side * 2.1));
    a.wep.angVel = 0;

    // TRIGGER — anything inside the cloth's reach, once `cd` has passed
    if (a.lt - a.swLast < (ch.cd || 0.55)) return;
    var reach = a.r + (ch.len || 0) * (ch.swingReach === undefined ? 1.0 : ch.swingReach);
    var pick = vampPick(st, a, o, reach);
    if (!pick) return;
    a.swLast = a.lt; a.swT = 0; a.swN = (a.swN || 0) + 1;
    a.swAim = Math.atan2(pick.y - a.y, pick.x - a.x);
    a.swSign = (a.swN & 1) ? 1 : -1;
    a.swZero = a.wep.ang;
    var half = ch.swingArc * 0.5;
    a.swFrom = normA(a.swAim - a.swSign * half);
    a.swTo = normA(a.swFrom + a.swSign * ch.swingArc);
    pushEv(st, { k: 'matoswing', x: a.x, y: a.y, s: a.side, c: 'matador',
                 a: a.swAim, a0: a.swFrom, a1: a.swTo, d: reach, dir: a.swSign,
                 r: a.r + (ch.len || 0), tx: pick.x, ty: pick.y,
                 wind: wind, dur: dur, arc: ch.swingArc });
  }

  // ONE SWING's cutting pass — the vampire's sweep in a cloth hand: the cloth
  // walks the fan in ~0.10 rad samples and every enemy body it is drawn over
  // is cut once (`ent.swCut` holds the swing number). The blow's damage kind
  // is 'matador' (no saber — the page owns the snap's own voice).
  function matSweep(st, a, o, a0, a1) {
    var ch = a.ch;
    var base = ch.dmg * (1 + (ch.growDmg || 0) * a.hits);
    var span = a1 - a0;
    while (span > Math.PI) span -= TAU;
    while (span < -Math.PI) span += TAU;
    var n = Math.max(1, Math.ceil(Math.abs(span) / 0.10));
    var cand = [];
    if (o && o.hp > 0) cand.push(o);
    foePushAll(st, a, o, cand);   // ♟️ v20 — 2v2 / FFA: every living hostile body
    for (var i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
      cand.push(c);
    }
    var kn = ch.knock || 0;
    for (var s = 0; s <= n; s++) {
      var ang = normA(a0 + span * (s / n));
      var parts = wepParts(a, ang);
      if (!parts.length) continue;
      for (var j = 0; j < cand.length; j++) {
        var ent = cand[j];
        if (ent.swCut === a.swN || ent.dead || !(ent.hp > 0)) continue;
        var hit = null;
        for (var k = 0; k < parts.length; k++) {
          var h = partBodyDist(parts[k], ent);
          if (h.d <= 0) { hit = h; break; }
        }
        if (!hit) continue;
        if (ghosted(ent)) continue;            // 🥊 the weaving boxer is a ghost
        ent.swCut = a.swN;                     // one cut per body per swing
        var ux = ent.x - a.x, uy = ent.y - a.y;
        var ul = len2(ux, uy) || 1;
        ux /= ul; uy /= ul;
        if (ent.ch && ent.ch.id === 'clone') {
          hurtCell(st, ent, base * STATS.globalDmg * a.pw, hit.x, hit.y, a.side, 'matador', a.id);
          ent.kvx += ux * kn * 0.8; ent.kvy += uy * kn * 0.8;
        } else {
          hurt(st, a, ent, base, hit.x, hit.y, 'matador', false);
          if (!knockImmune(ent)) { ent.kvx += ux * kn; ent.kvy += uy * kn; }
        }
        growHit(a);
        a.wep.last = a.lt;
        if (a.hp <= 0) return;
      }
    }
  }

  // 🐂 EL TORO! — THE RELEASE. The cape has baited the bull: it breaks out of
  // the wall BEHIND THE OPPONENT and charges back down the line straight at
  // the matador. The line is the ray from the matador through the opponent's
  // led position (three passes of the same fixed point for the bull's own
  // short flight time to reach that led place); the spawn is where that ray
  // meets the far wall, the bull travels the opposite way (toroAng = dir + π),
  // so it crosses the opponent, then the matador (toroSelfD), and runs out at
  // the wall BEHIND the matador (hookWall's own ray-cast — pure geometry, no
  // dice). One event carries the line so the page can cut the dust/speed
  // lines; the bull itself is read off the body every frame afterwards.
  // 🐂 v23.5.0 — EL TORO! = the live muleta blow x the high ultMul (~5.0x)
  function matUltDmg(a) {
    var ch = a.ch;
    return ch.dmg * (1 + (ch.growDmg || 0) * a.hits) * (ch.ultMul === undefined ? 1 : ch.ultMul);
  }
  function toroRelease(st, a, o) {
    var ch = a.ch;
    var pk = hookPick(st, a, o);
    if (!pk || !(pk.hp > 0)) {
      a.toroFire = 1; a.toroOn = false;
      a.ultAct = Math.min(a.ultAct, ch.ultLinger || 0.30);
      return;
    }
    var spd = ch.toroSpeed || 120;
    var lead = 0.20, ang = 0, wall = 0, it;
    for (it = 0; it < 3; it++) {
      ang = aimAt(a, pk, lead);
      wall = hookWall(a.x, a.y, ang).d;          // wall behind the opponent
      var px = pk.x + (pk.vx || 0) * lead - a.x;
      var py = pk.y + (pk.vy || 0) * lead - a.y;
      lead = Math.max(0, (wall - len2(px, py)) / spd);   // spawn → opponent
    }
    var dir = aimAt(a, pk, lead);              // matador → opponent's led place
    var fw = hookWall(a.x, a.y, dir);          // the wall BEHIND the opponent
    a.toroAng = normA(dir + Math.PI);          // the charge comes back at the matador
    a.toroSx = a.x + Math.cos(dir) * fw.d;     // the bull breaks out here
    a.toroSy = a.y + Math.sin(dir) * fw.d;
    var bw = hookWall(a.x, a.y, a.toroAng);    // the wall behind the matador
    a.toroSelfD = fw.d;                        // where the matador stands on the line
    a.toroLen = fw.d + bw.d;                   // spawn → opponent → matador → far wall
    a.toroDist = 0;
    a.toroX = a.toroSx; a.toroY = a.toroSy;
    a.toroOn = true; a.toroFire = 1; a.toroHit = false; a.toroGraze = false;
    pushEv(st, { k: 'toro', x: a.x, y: a.y, s: a.side, c: 'matador',
                 a: a.toroAng, sx: a.toroSx, sy: a.toroSy, d: a.toroLen,
                 px: pk.x, py: pk.y });
  }

  // 🐂 EL TORO! — ONE FRAME OF THE CHARGE. `t` is the cast clock, `wind` the
  // planted 0.50 s charge before the bull breaks out.
  //   · wind-up — the feet are planted (holdUlt from ultBegin), the aim line
  //     tracks the nearest enemy body (a.toroAim, the page's telegraph).
  //   · release — toroRelease() solves the line once; the bull then runs it,
  //     FROM the wall behind the opponent TOWARD the matador.
  //   · the HORN — the bull's own segment sweep meets the first enemy body on
  //     the line (the opponent in the middle is reached FIRST): ONE blow a
  //     cast (ultDmg, kind 'ult'), then the same launch HAMMER's THUNDER SMASH
  //     hands out: kv += along the charge × ultKnock, kHold =
  //     STATS.launchHold (0.50 s; moveBody's LAUNCH ALIGN carries it),
  //     launchDecay 0.80, wall rest 1.00. ghosted (a weaving boxer) takes
  //     nothing — the dodge event is the only trace, the barrier/reflect are
  //     hurt()'s own rules (a live SPIKE BARRIER answers the cast home). The
  //     blow does NOT end the run: the bull keeps charging at the matador.
  //   · the GRAZE — when the bull reaches the matador's place on the line one
  //     roll (taken at the cast on st.rng) decides: 90 % a minimal side-step
  //     out and back (OLÉ!, toroDodge ≤ the body's radius), 10 % the matador is
  //     caught — the same ultDmg and the same kHold launch the opponent gets.
  //   · the far wall — the bull runs out behind the matador, leaves the floor
  //     and the cast folds to linger.
  function toroStep(st, a, o, dt, t, wind) {
    var ch = a.ch;
    if (t < wind) {
      var pk0 = hookPick(st, a, o);
      if (pk0) a.toroAim = aimAt(a, pk0, 0.05);
      return;
    }
    if (!a.toroFire) toroRelease(st, a, o);
    if (!a.toroOn) return;
    var spd = ch.toroSpeed || 120;
    var ux = Math.cos(a.toroAng), uy = Math.sin(a.toroAng);
    var prevD = a.toroDist;
    a.toroDist = Math.min(a.toroLen, a.toroDist + spd * dt);
    a.toroX = a.toroSx + ux * a.toroDist;
    a.toroY = a.toroSy + uy * a.toroDist;
    var rB = ch.toroR === undefined ? 4.5 : ch.toroR;

    // ① THE MATADOR'S OWN GRAZE — the bull reaches the man who let it loose
    if (!a.toroGraze) {
      var dDur = ch.toroDodgeDur === undefined ? 0.28 : ch.toroDodgeDur;
      // 90 % OLÉ! steps off 0.14 s early to meet the passing horns; the 10 %
      // self-hit fires on the real CONTACT (bull edge meets the matador body).
      var trig = a.toroFail ? a.toroSelfD - a.r - rB
                            : a.toroSelfD - spd * dDur * 0.5 - rB;
      if (a.toroDist >= trig) {
        a.toroGraze = true;
        if (a.toroFail) {
          // 10 % — caught by his own bull: 같은 피해 + 같은 kHold 넉백
          var sx0 = a.x - ux * a.r, sy0 = a.y - uy * a.r;
          hurt(st, a, a, matUltDmg(a), sx0, sy0, 'ult', false);
          if (a.hp > 0 && !knockImmune(a)) {
            var knS = ch.ultKnock || 300;
            a.kvx += ux * knS; a.kvy += uy * knS;
            a.kHold = STATS.launchHold;
          }
          pushEv(st, { k: 'torohit', x: a.x, y: a.y, s: a.side, v: a.side, c: 'matador', self: 1 });
        } else {
          // 90 % — OLÉ!: the smallest step that lets the horns graze past,
          // out to the side with more room from the walls (inside first)
          var s1 = a.toroAng + Math.PI * 0.5, s2 = a.toroAng - Math.PI * 0.5;
          var r1 = weaveRoom(a, s1), r2 = weaveRoom(a, s2);
          var pick1;
          if (Math.abs(r1 - r2) > 0.5) pick1 = r1 > r2;
          else pick1 = a.side === 0;
          var wa = pick1 ? s1 : s2;
          var wd = Math.min(ch.toroDodge === undefined ? 4.2 : ch.toroDodge, Math.max(0, pick1 ? r1 : r2));
          a.toroDodgeT = 0; a.toroDodgeOff = 0; a.toroDodgeA = wa; a.toroDodgeD = wd;
          pushEv(st, { k: 'ole', x: a.x, y: a.y, s: a.side, v: o ? o.side : 1 - a.side, c: 'matador',
                       a: wa, d: wd });
        }
      }
    }
    // the side-step itself: out and back on a sine (제자리 최소 거리 — he ends
    // where he began), applied as a per-frame delta so the body's own walk is
    // untouched
    if (a.toroDodgeT >= 0) {
      a.toroDodgeT += dt;
      var dDur2 = ch.toroDodgeDur === undefined ? 0.28 : ch.toroDodgeDur;
      var df = Math.min(1, a.toroDodgeT / dDur2);
      var off = Math.sin(Math.PI * df) * a.toroDodgeD;
      var doff = off - a.toroDodgeOff;
      a.toroDodgeOff = off;
      a.x += Math.cos(a.toroDodgeA) * doff;
      a.y += Math.sin(a.toroDodgeA) * doff;
      if (df >= 1) { a.toroDodgeT = -1; a.toroDodgeOff = 0; }
    }

    // ② THE HORN — the bull's segment this frame, against every enemy body on
    // the line; the nearest along the segment is the one it hits (one a cast)
    if (!a.toroHit) {
      var p0x = a.toroSx + ux * prevD, p0y = a.toroSy + uy * prevD;
      var cand = [];
      if (o && !o.dead && o.hp > 0) cand.push(o);
      for (var i = 0; i < st.clones.length; i++) {
        var c = st.clones[i];
        if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
        cand.push(c);
      }
      var best = null, bT = 1e9, bX = 0, bY = 0;
      for (var j = 0; j < cand.length; j++) {
        var v = cand[j];
        var sg = segHit(v.x, v.y, p0x, p0y, a.toroX, a.toroY);
        if (sg.d2 > Math.pow(v.r + rB, 2)) continue;
        if (sg.t < bT) { bT = sg.t; best = v; bX = sg.x; bY = sg.y; }
      }
      if (best) {
        if (ghosted(best)) {
          if (!best.bxDodged) {
            best.bxDodged = true;
            pushEv(st, { k: 'dodge', x: best.x, y: best.y, s: best.side, v: a.side, c: a.id, d: 0 });
          }
        } else {
          a.toroHit = true;
          if (best.id === 'clone' && best !== st.b[best.side]) {
            // (the cast goes on: the bull still has the matador to reach)
            // a swarm's daughter cell is a cell, not a fighter: hurtCell's
            // ultHit flag books it as the ultimate's OWN hit (kind 'ult' on
            // that cell — the hammer's own rule), and it takes the same launch
            var mulT = STATS.globalDmg * (a.pw === undefined ? 1 : a.pw);
            hurtCell(st, best, matUltDmg(a) * mulT, bX, bY, a.side, 'ult', a.id, true);
            if (best.hp > 0 && !knockImmune(best)) {
              var knC = ch.ultKnock || 300;
              best.kvx += ux * knC; best.kvy += uy * knC;
              best.kHold = STATS.launchHold;
            }
          } else {
            hurt(st, a, best, matUltDmg(a), bX, bY, 'ult', false);
            if (best.hp > 0 && !knockImmune(best)) {
              var kn = ch.ultKnock || 300;
              best.kvx += ux * kn; best.kvy += uy * kn;
              best.kHold = STATS.launchHold;        // 🔨 the hammer's 0.50 s launch
            }
          }
          // the horn blow spends the one enemy hit but NOT the cast: the bull
          // still has to reach the matador and run out behind him (2026-12-21)
        }
      }
    }
    // ③ THE FAR WALL — the bull has crossed the floor (spawn → opponent →
    // matador → wall behind the matador): it leaves and the cast folds to linger
    if (a.toroDist >= a.toroLen - 1e-6) {
      a.toroOn = false;
      a.ultAct = Math.min(a.ultAct, ch.ultLinger || 0.30);
    }
  }

  /* ------------------------------------------------------- ♜ ROOK — AXIS DASH
     The 17th fighter's whole kit (see the CHARS entry). Every function here
     returns on its first line for a body that is not a rook, takes no rng
     draw of its own and runs on the fixed dt — so every match of the original
     16 is the exact frame-for-frame path it always was.
     ------------------------------------------------------------------------ */
  // the axis nearest to a velocity vector, magnitude kept (|vx| >= |vy| -> x)
  function rookSnapAxis(vx, vy) {
    var m = Math.sqrt(vx * vx + vy * vy);
    if (!(m > 1e-9)) return { x: 0, y: 0 };
    if (Math.abs(vx) >= Math.abs(vy)) return { x: vx >= 0 ? m : -m, y: 0 };
    return { x: 0, y: vy >= 0 ? m : -m };
  }

  // the dash's damage at this hit count (the usual base x (1 + growDmg x hits))
  function rookDashDmg(a) {
    var ch = a.ch;
    return ch.dashDmg * (1 + (ch.growDmg || 0) * a.hits);
  }
  // ♜ v23.5.0 — CROSS SLAM = the live dash blow x ultMul (read once per slam)
  function rookUltDmg(a) {
    var ch = a.ch;
    return rookDashDmg(a) * (ch.ultMul === undefined ? 1 : ch.ultMul);
  }

  // ♜ ROOK's OWN INTEGRATION (moveBody's branch for a rook): zero gravity, no
  // moon hop, one LOCKED cardinal axis. The walk velocity is rebuilt from
  // rkAxis / rkSign every frame (base x spdJit), so a body-to-body bounce can
  // never bend or turn it; a wall reflects the walk 180° (rkSign flips). The
  // knock channel (kvx, kvy) is folded onto the axis nearest to (vx + kvx,
  // vy + kvy) and — 2026-12-22 — a live knock turns the walk axis to the axis
  // it throws the stone along (the user: 「아냐 넉백은 날아간축으로 바껴야해」).
  // The dash ends with `rookwall` + the same 180° bounce at the walk speed.
  function rookAxisVel(b) {
    var spd = b.base * (b.spdJit || 1);
    if (b.rkAxis === 1) { b.vx = 0; b.vy = (b.rkSign >= 0 ? 1 : -1) * spd; }
    else { b.vx = (b.rkSign >= 0 ? 1 : -1) * spd; b.vy = 0; }
  }

  function rookMoveBody(st, b, dt) {
    if (b.ultHeld) { b.vx = 0; b.vy = 0; }
    // the pre-dash wind-up (only when dashWind > 0) plants the body: the walk
    // is held at zero even if a body contact bent vx/vy after last frame's
    // tick (the knock channel still moves a hit rook)
    if (b.rkWindT > 0) { b.vx = 0; b.vy = 0; }
    // ♜ SUPER ARMOR OF THE CHARGE (knockImmune): while rkDashOn no knock
    // channel may move the stone or turn its axis — a blow still pays its
    // damage, but kvx/kvy/kHold are parked at the door, the same way moveBody
    // parks the knock of a lancing spear. The charge ends only on the far wall
    // (rookDashWall), and rookStartDash already clears the channel on the
    // frame the charge leaves.
    if (b.rkDashOn) { b.kvx = 0; b.kvy = 0; b.kHold = 0; }
    // THE LOCKED WALK — rebuild the free-walk velocity along rkAxis / rkSign
    // first, so a body-to-body elastic impulse (which edits vx/vy in collide)
    // is discarded and can never turn or bend the rook's own movement. Skipped
    // while dashing (v(s) owns vx/vy), while CROSS SLAM owns the body (the
    // planted rise / landing), while planted in the wind-up, and while
    // stunned (the stun damps the velocity).
    var lockedWalk = !b.rkDashOn && !(b.ultAct > 0) && !(b.rkWindT > 0) && !(b.stunT > 0);
    if (lockedWalk) rookAxisVel(b);
    // THE KNOCK SNAP — (vx + kvx, vy + kvy) onto the nearer axis. A live knock
    // (|kv| above the decay floor) also sets rkAxis / rkSign to the axis and
    // sign it throws the stone along, so after the flight the rook keeps
    // walking on that axis; a residual (decayed) knock does nothing.
    var km = Math.sqrt(b.kvx * b.kvx + b.kvy * b.kvy);
    if (km > 1e-4) {
      var ktx = b.vx + b.kvx, kty = b.vy + b.kvy;
      if (Math.abs(ktx) >= Math.abs(kty)) {
        b.vy = 0; b.kvy = 0;
        b.rkAxis = 0; b.rkSign = ktx >= 0 ? 1 : -1;
      } else {
        b.vx = 0; b.kvx = 0;
        b.rkAxis = 1; b.rkSign = kty >= 0 ? 1 : -1;
      }
      if (lockedWalk) rookAxisVel(b);
    } else if (km > 0) { b.kvx = 0; b.kvy = 0; }
    // ⚫ IRONBALL — the damped shove channel on the rook too (zero for everyone else)
    var ripX = b.ibPvx || 0, ripY = b.ibPvy || 0;
    var vx = b.vx + b.kvx + ripX, vy = b.vy + b.kvy + ripY;
    var dist = Math.sqrt(vx * vx + vy * vy) * dt;
    var n = dist > b.r * 0.45 ? Math.ceil(dist / (b.r * 0.45)) : 1;
    var sdt = dt / n;
    var launchHeld = b.kHold > 0;
    var kd = launchHeld ? STATS.launchDecay : STATS.knockDecay;
    if (b.kHold > 0) b.kHold = Math.max(0, b.kHold - dt);
    var hit = false;
    for (var i = 0; i < n; i++) {
      b.x += (b.vx + b.kvx + ripX) * sdt;
      b.y += (b.vy + b.kvy + ripY) * sdt;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * STATS.rest; b.kvx = Math.abs(b.kvx); hit = true; ripX = 0; b.ibPvx = 0; }
      else if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * STATS.rest; b.kvx = -Math.abs(b.kvx); hit = true; ripX = 0; b.ibPvx = 0; }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * STATS.rest; b.kvy = Math.abs(b.kvy); hit = true; ripY = 0; b.ibPvy = 0; }
      else if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * STATS.rest; b.kvy = -Math.abs(b.kvy); hit = true; ripY = 0; b.ibPvy = 0; }
    }
    b.kvx *= 1 - Math.min(1, kd * dt);
    b.kvy *= 1 - Math.min(1, kd * dt);
    if (ripX || ripY) {
      var rbk = Math.max(0, 1 - (b.ibPvK || 7.0) * dt);
      ripX *= rbk; ripY *= rbk;
      b.ibPvx = Math.abs(ripX) < 0.5 ? 0 : ripX;
      b.ibPvy = Math.abs(ripY) < 0.5 ? 0 : ripY;
    }
    if (hit) {
      if (b.rkDashOn) rookDashWall(st, b);
      else {
        // a walk (or knock flight) wall hit: the 180° bounce already flipped
        // vx / vy in the loop — take that sign into the locked walk axis
        // (while a cast holds the body the walk axis is not touched)
        if (!(b.ultAct > 0)) {
          if (b.rkAxis === 0) b.rkSign = b.vx >= 0 ? 1 : -1;
          else b.rkSign = b.vy >= 0 ? 1 : -1;
        }
        onBounce(st, b);
      }
    }
    if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 6.4);
    if (b.hitGlow > 0) b.hitGlow = Math.max(0, b.hitGlow - dt * 2.6);
    if (b.stunT > 0) {
      b.stunT = Math.max(0, b.stunT - dt);
      if (b.rookStunT > 0) b.rookStunT = Math.max(0, b.rookStunT - dt);   // v23.6.9 — ROOK CROSS SLAM stun share
      var stf = 1 - Math.min(1, dt * 7);
      b.vx *= stf; b.vy *= stf;
    }
  }

  // ♜ THE WALK, THE ALIGN AND THE ACCEL DASH — called once a step, after
  // moveBody (so the body has already moved on this frame's velocity).
  function rookTick(st, a, o, dt) {
    var ch = a.ch;
    if (!ch || ch.id !== 'rook') return;
    if (!(a.hp > 0)) { a.rkWindT = 0; return; }
    if (a.pin && !(a.webT > 0)) { a.rkWindT = 0; return; }     // ⛓️ held by the hook's grab
    if (a.ultAct > 0) { a.rkWindT = 0; return; } // CROSS SLAM owns the body
    if (a.stunT > 0) { a.rkWindT = 0; return; }  // 🥊 stunned by the boxer's uppercut
    if (a.rkDashOn) {
      // ---- THE ACCEL DASH IN FLIGHT: v(s) = v0 + (vmax - v0)(s/L)^p
      var v0 = a.base * (ch.dashV0 === undefined ? 1.2 : ch.dashV0);
      var vmax = a.base * (ch.dashVmax === undefined ? 4.5 : ch.dashVmax);
      var pw = ch.dashPow === undefined ? 2.0 : ch.dashPow;
      var fr = a.rkDashL > 1e-6 ? Math.min(1, a.rkDashD / a.rkDashL) : 1;
      var v = v0 + (vmax - v0) * Math.pow(fr, pw);
      a.vx = a.rkDashX * v; a.vy = a.rkDashY * v;
      a.rkDashD += v * dt;
      // ONE BLOW PER TARGET A DASH (2026-12-22 multi-hit patch) — every enemy
      // body and every CLONE cell this charge crosses takes its own one blow:
      // a body and its cells, or several cells at once, are all struck on the
      // same pass. rkHitTag === rkDashSeq marks the physical target already
      // billed by THIS dash, so a target in reach for several frames is hit
      // once and only once.
      var cand = [];
      if (o && !o.dead && o.hp > 0) cand.push(o);
      foePushAll(st, a, o, cand);   // ♟️ v20 — 2v2 / FFA: every living hostile body
      for (var i = 0; i < st.clones.length; i++) {
        var c = st.clones[i];
        if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
        cand.push(c);
      }
      for (var j = 0; j < cand.length; j++) {
        var e = cand[j];
        if (e.rkHitTag === a.rkDashSeq) continue;   // already struck by this dash
        if (ghosted(e)) continue;                   // 🥊 the weaving boxer is a ghost
        var d = len2(e.x - a.x, e.y - a.y);
        if (isPyrBody(e) ? (pyrDistToTri(a.x, a.y, e) <= a.r + 0.6) : (d <= a.r + e.r + 0.6)) {
          rookDashHit(st, a, e);
          if (st.fighters.length > 2 && !(a.hp > 0)) return;   // ♟️ v20 — dead rook stops the dash
        }
      }
      return;
    }
    if (a.rkWindT > 0) {
      // ---- THE WIND-UP (dashWind): the rook plants in place for the beat,
      // then leaves on the axis/sign it locked when the beat ends.
      a.rkWindT = Math.max(0, a.rkWindT - dt);
      a.vx = 0; a.vy = 0;
      if (a.rkWindT <= 0) {
        a.rkWindT = 0;
        rookStartDash(st, a, a.rkWindAxis, a.rkWindSign);
      }
      return;
    }
    // NO ALIGN WALK, NO WAIT (2026-12-22): the rook is a free walker — one
    // cardinal axis, constant base speed, 180° wall reflection (rookMoveBody
    // normalises |v| to base x spdJit every frame). This tick only adds the
    // dash: whenever the opponent is on this rook's row or column and the
    // dash clock is ready, the charge starts at once.
    if (!o || o.dead || !(o.hp > 0)) { rookKeepWalk(a); return; }
    var dx = o.x - a.x, dy = o.y - a.y;
    var adx = Math.abs(dx), ady = Math.abs(dy);
    var tol = (ch.dashAlign === undefined ? 0.5 : ch.dashAlign) * a.r;
    var cd = ch.dashCd === undefined ? 1.05 : ch.dashCd;
    var ready = (a.lt - a.rkLast) >= cd;
    // THE ALIGNED CHARGE — the opponent stands on this rook's row or column:
    // lock that axis/sign and start the dash at once. The old 0.20 s wind-up
    // (`dashWind`) is 0 since 2026-12-22 (「선딜은 없애자 그럼」): the charge
    // leaves on this very tick. A positive dashWind still plants for that beat
    // first (the path is kept for a tuned build).
    var wind = ch.dashWind === undefined ? 0.20 : ch.dashWind;
    if (ready && isPyrBody(o)) {
      var pv = pyrVerts(o), apexY = pv[1], baseY = pv[3], hwP = o.r * 1.10;
      if (a.y >= apexY - a.r && a.y <= baseY + a.r && adx > 0.05) {
        if (wind > 0) { a.rkWindT = wind; a.rkWindAxis = 0; a.rkWindSign = dx >= 0 ? 1 : -1; a.vx = 0; a.vy = 0; return; }
        rookStartDash(st, a, 0, dx >= 0 ? 1 : -1); return;
      }
      if (a.x >= o.x - hwP - a.r && a.x <= o.x + hwP + a.r && ady > 0.05) {
        if (wind > 0) { a.rkWindT = wind; a.rkWindAxis = 1; a.rkWindSign = dy >= 0 ? 1 : -1; a.vx = 0; a.vy = 0; return; }
        rookStartDash(st, a, 1, dy >= 0 ? 1 : -1); return;
      }
      rookKeepWalk(a); return;
    }
    if (ready && ady <= tol && adx > 0.05) {
      if (wind > 0) { a.rkWindT = wind; a.rkWindAxis = 0; a.rkWindSign = dx >= 0 ? 1 : -1; a.vx = 0; a.vy = 0; return; }
      rookStartDash(st, a, 0, dx >= 0 ? 1 : -1); return;
    }
    if (ready && adx <= tol && ady > 0.05) {
      if (wind > 0) { a.rkWindT = wind; a.rkWindAxis = 1; a.rkWindSign = dy >= 0 ? 1 : -1; a.vx = 0; a.vy = 0; return; }
      rookStartDash(st, a, 1, dy >= 0 ? 1 : -1); return;
    }
    rookKeepWalk(a);
  }

  // ♜ THE FREE WALK — the walk velocity follows rkAxis / rkSign at base x
  // spdJit. Called once a tick after the dash check: a pin (hook grab), the
  // CROSS SLAM cast, a stun or the ult end may have parked the body at zero
  // velocity, and a plain body-to-body bounce in collide may have bent vx/vy;
  // this puts the stone back on its locked axis at full walk speed.
  function rookKeepWalk(a) {
    rookAxisVel(a);
  }

  function rookStartDash(st, a, axis, sign) {
    var ch = a.ch;
    var dx = axis === 0 ? sign : 0, dy = axis === 1 ? sign : 0;
    var L;
    if (axis === 0) L = sign > 0 ? (W - a.r - a.x) : (a.x - a.r);
    else L = sign > 0 ? (H - a.r - a.y) : (a.y - a.r);
    // THE DASH LOCKS ITS AXIS (the one time the walk axis may turn without a
    // knock): the charge axis and sign become rkAxis / rkSign
    a.rkAxis = axis === 1 ? 1 : 0; a.rkSign = sign >= 0 ? 1 : -1;
    a.rkDashOn = true; a.rkDashHits = [];
    a.rkDashSeq = (a.rkDashSeq || 0) + 1;
    a.rkDashX = dx; a.rkDashY = dy;
    a.rkDashD = 0; a.rkDashL = Math.max(0.001, L);
    // ♜ the charge leaves with a clean knock channel (SUPER ARMOR, see
    // knockImmune): a shove taken on the frame before cannot ride along
    a.kvx = 0; a.kvy = 0; a.kHold = 0;
    a.rkLast = a.lt; a.rkN = (a.rkN || 0) + 1;
    var v0 = a.base * (ch.dashV0 === undefined ? 1.2 : ch.dashV0);
    a.vx = dx * v0; a.vy = dy * v0;
    pushEv(st, { k: 'rookdash', x: a.x, y: a.y, s: a.side, c: 'rook',
                 ax: axis, dx: dx, dy: dy, d: L, v0: v0,
                 vmax: a.base * (ch.dashVmax === undefined ? 4.5 : ch.dashVmax) });
  }

  // ONE BLOW of the charge on ONE target: the usual hurt() / hurtCell() path
  // (kind 'rook'), the attacker's hit growth, and a light shove along the
  // charge direction. The same physical target is only billed once per dash
  // (rkHitTag === rkDashSeq); rkDashHits keeps the list of what this dash has
  // already struck.
  function rookDashHit(st, a, ent) {
    var ch = a.ch;
    if (!ent || ent.dead || !(ent.hp > 0) || ent.rkHitTag === a.rkDashSeq) return;
    if (ghosted(ent)) return;
    ent.rkHitTag = a.rkDashSeq;
    a.rkDashHits.push(ent);
    var kn = ch.dashKnock === undefined ? 16 : ch.dashKnock;
    var hx = (a.x + ent.x) * 0.5, hy = (a.y + ent.y) * 0.5;
    if (ent.ch && ent.ch.id === 'clone') {
      hurtCell(st, ent, rookDashDmg(a) * STATS.globalDmg * a.pw, hx, hy, a.side, 'rook', a.id);
      ent.kvx += a.rkDashX * kn * 0.8; ent.kvy += a.rkDashY * kn * 0.8;
    } else {
      hurt(st, a, ent, rookDashDmg(a), hx, hy, 'rook', false);
      if (!knockImmune(ent)) { ent.kvx += a.rkDashX * kn; ent.kvy += a.rkDashY * kn; }
    }
    growHit(a);
    st.shake = Math.min(1.2, st.shake + 0.30);
  }

  // the charge reached the far wall: one `rookwall` event, then the stone
  // bounces straight back (180°) at its free-walk speed — the knock channel is
  // cleared and there is no standstill (`rkRecover` stays 0), so the walk goes
  // on from the very next frame, heading away from the wall. The dash clock
  // restarts here (`a.rkLast = st.t`): the 1.60 s cooldown counts from the
  // wall hit, not from the launch.
  function rookDashWall(st, a) {
    if (!a.rkDashOn) return;
    a.rkDashOn = false;
    var spd = a.base * (a.spdJit || 1);
    a.vx = -a.rkDashX * spd; a.vy = -a.rkDashY * spd;
    // the bounce keeps the dash axis and flips its sign (rkAxis / rkSign)
    a.rkAxis = a.rkDashX !== 0 ? 0 : 1;
    a.rkSign = -1 * (a.rkAxis === 0 ? (a.rkDashX >= 0 ? 1 : -1) : (a.rkDashY >= 0 ? 1 : -1));
    a.kvx = 0; a.kvy = 0; a.kHold = 0;
    a.rkRecover = 0;
    a.rkLast = a.lt;
    st.shake = Math.min(1.2, st.shake + 0.55);
    pushEv(st, { k: 'rookwall', x: a.x, y: a.y, s: a.side, c: 'rook',
                 dx: a.rkDashX, dy: a.rkDashY, ult: 0 });
  }

  // ♜ v23.6.8 / v23.6.9 — CROSS SLAM IS THE ONE CAST-BREAKER. IRONBALL / HOOK /
  // BOXER keep their own stuns again (v23.6.7 physics restored, no cast break),
  // and only ROOK's 1.0 s stun (rookStunT) holds or ends a cast; a body the
  // cross lands on that was in the middle of an
  // ultimate (ultAct > 0) has that cast ENDED on the same frame: endUlt() is
  // the one close-out every cast already goes through at its own end, so the
  // cut runs each kind's own books (releaseUlt hands the feet back,
  // ultOn / ultAct / ultT / ultDone / ultDashOn / barrier / surge cleared, the
  // grab hold, the bull, the well, the time field and the dice window closed,
  // DAGGER's blades handed back to their earned spinGrow value, and the
  // `ultend` event sent so the page drops the beam sound and the blood display
  // at once). The body is SUPER ARMOR checked BEFORE this call (SPEAR's lunge,
  // BERSERKER's awakening, ROOK's own dash keep their cast untouched), and a
  // target whose SPIKE BARRIER answered the blow never reaches it either.
  //   · the cooldown ults (HOOK's ANCHOR SLAM, BOXER's WEAVE DASH) keep their
  //     running `ultCdT`: it counted through the cast and simply resumes from
  //     where the cut left it — no instant re-cast, no reset to a full clock;
  //   · THE DASH STOPS HERE: a lunge that was propelling the body (SPINNING
  //     SLASH x2.8, FERAL POUNCE x6.2, OVERDRIVE x1.85) is cut to the body's
  //     own speed on the hit frame, so the stunned body does not ride the
  //     old dash velocity across the floor — the stun then damps that walk as
  //     it damps any other (SPEEDY keeps the speed its bounces have earned).
  function rookStunCancel(st, v) {
    if (!v || !(v.hp > 0) || !(v.ultAct > 0)) return false;
    if (v.ultOn) endUlt(st, v);              // every kind's own close-out
    if (v.ultAct > 0) {                      // a cast endUlt could not see (ultOn false)
      if (v.ultHeld) releaseUlt(v);
      v.ultAct = 0; v.ultT = 0; v.ultDone = false; v.ultDashOn = false;
      v.barrier = false;
    }
    var own = (v.base || 0) * (v.spdBoost || 1) * (v.spdJit || 1);
    var cap = v.id === 'speedy' ? own : own * 1.28;   // clampSpeed's own walk ceiling
    var sp = len2(v.vx, v.vy);
    if (sp > cap && sp > 0) { var f = cap / sp; v.vx *= f; v.vy *= f; }
    return true;
  }

  // ♜ CROSS SLAM — THE IMPACT (the `rookslam` event). The rook has just landed
  // on its own spot: the shockwave is a CROSS, four bands of half-width `hw`
  // (`slamW`, the rook's own size) running from (a.x, a.y) to the arena walls
  // along +x (right), -x (left), +y (down) and -y (up). Every enemy body and
  // every enemy clone cell standing in one of them takes ITS ONE blow a cast
  // (ultDmg, kind 'ult', through hurt()/hurtCell so the barrier, the reflect,
  // the weaving ghost and the gauges all work as everywhere else). NO KNOCKBACK
  // (2026-12-22, the user: 「필살기에 넉백 빼주고」): ultKnock is 0 and the
  // impact deals no kvx/kvy / kHold launch — only the blow (damage, the hit
  // event, the flash), the 1.0 s STUN (`stunT`, 2026-12-22, the user: 「CROSS
  // SLAM 적중 시 1.0초 스턴」 — body and CLONE cell alike, skipped for a body
  // in super armor via superArmor(v)), growHit and the shake. The rook itself
  // is NOT moved and its rkAxis / rkSign are NOT touched: after the landing
  // delay (ultLinger) it walks its locked axis on.
  function rookCrossSlam(st, a, o, ch) {
    var hw = ch.slamW === undefined ? a.r : ch.slamW;
    var right = W - a.x, left = a.x, down = H - a.y, up = a.y;
    var arms = [
      { ux: 1, uy: 0, len: right },
      { ux: -1, uy: 0, len: left },
      { ux: 0, uy: 1, len: down },
      { ux: 0, uy: -1, len: up }
    ];
    var cand = [], i;
    if (o && !o.dead && o.hp > 0) cand.push(o);
    foePushAll(st, a, o, cand);   // ♟️ v20 — 2v2 / FFA: every living hostile body
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
      cand.push(c);
    }
    var nHit = 0, nBlock = 0, nDodge = 0;
    // v23.5.0 — ONE blow for the whole slam, read once before any growHit
    var rkU = rookUltDmg(a);
    for (i = 0; i < cand.length; i++) {
      var v = cand[i];
      if (!v || v.dead || !(v.hp > 0)) continue;
      var best = -1, bd2 = 1e18, bx = 0, by = 0, k;
      for (k = 0; k < 4; k++) {
        var ar = arms[k];
        var sg = segHit(v.x, v.y, a.x, a.y, a.x + ar.ux * ar.len, a.y + ar.uy * ar.len);
        if (sg.d2 < bd2) { bd2 = sg.d2; best = k; bx = sg.x; by = sg.y; }
      }
      if (best < 0) continue;
      var lim = v.r + hw;
      if (bd2 > lim * lim) continue;
      if (ghosted(v)) {                       // 🥊 the weaving boxer is a ghost
        if (!v.bxDodged) {
          v.bxDodged = true;
          pushEv(st, { k: 'dodge', x: v.x, y: v.y, s: v.side, v: a.side, c: a.id, d: 0 });
        }
        nDodge++;
        continue;
      }
      var hadBarrier = !!v.barrier;
      if (v.ch && v.ch.id === 'clone' && v !== st.b[v.side]) {
        hurtCell(st, v, rkU * STATS.globalDmg * a.pw, bx, by, a.side, 'ult', a.id, true);
      } else {
        hurt(st, a, v, rkU, bx, by, 'ult', false);
      }
      if (st.fighters.length > 2 && !(a.hp > 0)) break;   // ♟️ v20 — a reflected blow downed the rook
      if (hadBarrier) { nBlock++; continue; }  // 🦔 the shield answered it: no launch
      // NO LAUNCH (2026-12-22, the user: 「필살기에 넉백 빼주고」): the arm's
      // impulse (ultKnock 300 -> 0) and its kHold flight are gone. The blow is
      // the damage above, the hit event hurt()/hurtCell pushed, the flash, the
      // hit growth and the shake — the target keeps its spot and footing.
      // ♜ 1.0 s STUN (2026-12-22, the user: 「CROSS SLAM 적중 시 1.0초 스턴」):
      // every living target the cross reaches — the enemy body AND every CLONE
      // cell alike — is left in the engine's own stun field `stunT` for 1.0 s
      // (max with any stun already on it, as every other stun in the build
      // books it). A body in SUPER ARMOR (superArmor(v): a lancing spear, an
      // awakened berserker, a dashing rook) takes the blow ONLY, the same rule
      // the hook's slam/slash follow. ultKnock stays 0: the stun is the whole
      // of the extra — no kvx/kvy and no kHold launch is added.
      if (v.hp > 0 && !superArmor(v)) {
        v.stunT = Math.max(v.stunT || 0, 1.0);
        v.rookStunT = Math.max(v.rookStunT || 0, 1.0);   // v23.6.9 — only the ROOK stun holds casts / breaks a cast
        rookStunCancel(st, v);   // v23.6.8 — the stun also ends an active cast (ultAct > 0)
      }
      v.flash = 1; v.hitGlow = 1;
      growHit(a);
      nHit++;
    }
    st.shake = Math.min(1.2, st.shake + 0.95);
    pushEv(st, { k: 'rookslam', x: a.x, y: a.y, s: a.side, c: 'rook', w: hw,
                 right: right, left: left, down: down, up: up,
                 hits: nHit, block: nBlock, dodge: nDodge });
  }

  // ♜ CROSS SLAM — one frame of the cast (`t` the cast clock, `wind` ultWind).
  //   · the RISE (t < wind): the body is planted (ultHeld) and rkLift climbs
  //     0 -> 1 with an ease-out, hovers a short beat at the apex, then drops
  //     back to 0 right before the impact frame — the page lifts the tower by
  //     rkLift and draws the floor shadow under it.
  //   · the IMPACT (the first frame t >= wind): rkLift = 0, rkSlam = true,
  //     rookCrossSlam() pays the four bands and emits `rookslam`.
  //   · the LINGER: the rook stays planted on the landing spot until ultAct
  //     runs out (ultLinger 0.40 s) and endUlt hands its original walk back.
  function rookCrossSlamStep(st, a, o, dt, t, wind) {
    var ch = a.ch;
    if (!a.rkSlam) {
      if (t + 1e-9 < wind) {
        var riseDur = wind * 0.68, holdEnd = wind * 0.82, lf;
        if (t <= riseDur) { lf = t / riseDur; lf = 1 - Math.pow(1 - lf, 2.4); }
        else if (t <= holdEnd) lf = 1;
        else lf = Math.max(0, 1 - (t - holdEnd) / Math.max(1e-4, wind - holdEnd));
        a.rkLift = lf;
        a.vx = 0; a.vy = 0;
        return;
      }
      a.rkLift = 0; a.rkSlam = true;
      a.vx = 0; a.vy = 0;
      rookCrossSlam(st, a, o, ch);
      return;
    }
    a.rkLift = 0;
    a.vx = 0; a.vy = 0;
  }

  /* ------------------------------------------------------------- 🪐 SATURN
     The 18th fighter's whole kit (see the CHARS entry). The ring field is the
     basic attack and the ultimate is the well that drags the foe into it.
     Every function here is a no-op unless the body is a saturn, consumes no
     rng and reads no opponent identity. */

  // THE RING'S CLOCK + THE RING SHRED TICK. Called once a step for each side
  // (after rookTick, on the same alternating order as the other kits).
  //   · any enemy body whose EDGE touches ringR counts as "bitten" —
  //     centre distance <= ringR + body.r (v21.4: a 5.0 u fighter 21.5 u,
  //     the 10.0 u spider boss 26.5 u, a CLONE cell / brood 16.5 + c.r);
  //   · satRingT accumulates while at least one is in, and resets to 0 when
  //     the ring is empty (the first tick lands ringTick after a foe steps in);
  //     a tick takes only `tick` off the clock (the remainder carries, like
  //     the vampire's ultTickT) so `ringTick` s averages 1/ringTick bites/s
  //     on the 60 Hz grid (v19: 0.17 s -> ~5.9/s);
  //   · PASSIVE: while the ring is up every enemy body inside gravR (v16:
  //     26.0 u — a separate, wider reach than the 16.5 u damage ring) is also
  //     nudged toward the centre at `satGrav` u/s (satFieldOne — never inside
  //     a.r + e.r + gravGap, and never a ghosted / superArmor / pinned body);
  //   · every `ringTick` seconds every body in is hit once: hurt() for a
  //     fighter, hurtCell() for a clone cell, kind 'ringshred' (no knock, no
  //     special beat); v14: no gauge-charge growth (satUltSpd is fixed x1.00);
  //   · the page gets one `satring` event per bitten body (the tick cut mark).
  function satTick(st, a, o, dt) {
    var ch = a.ch;
    if (!ch || ch.id !== 'saturn') return;
    if (!(a.hp > 0)) { a.satRingOn = false; a.satRingHot = 0; a.satRingT = 0; a.satGravOn = false; return; }
    var R = ch.ringR === undefined ? 16.5 : ch.ringR;
    // 🪐 v16 — the gravity field reaches `gravR` (26.0 u), separate from the
    // damage ring `ringR` (16.5 u): `ins` is the ring's bite list (ringR),
    // `gins` is the gravity field's body list (gravR). Order inside each list:
    // hostile fighters in st.fighters order, then living CLONE cells.
    var GR = ch.gravR === undefined ? R : ch.gravR;
    var GR2 = GR * GR;
    // 🪐 v19 — MULTIPLAYER (2v2 / free-for-all, st.fighters.length > 2): the
    // ring list `ins` and the gravity list `gins` take EVERY living hostile
    // fighter in st.fighters, not only the nearest one `o` (in 1v1 st.fighters
    // is the same two bodies, so the list is the same single enemy as before).
    // 🪐 v21.4 — RING SHRED bites on the TARGET'S EDGE, not its centre: a
    // body is inside the ring when the distance between centres is at most
    // ringR + body.r (the ring boundary drawn at ringR u touches the body).
    // A 5.0 u fighter: 21.5 u; the 10.0 u SPIDER boss: 26.5 u; a CLONE
    // cell / brood spider: 16.5 + c.r. (the gravity field `gins` keeps its
    // own centre-based gravR reach — unchanged.)
    var ins = [], gins = [], i, F = st.fighters;
    for (i = 0; i < F.length; i++) {
      var f = F[i];
      if (f === a || f.dead || !(f.hp > 0) || f.team === a.team) continue;
      var dx0 = f.x - a.x, dy0 = f.y - a.y;
      var d2o = dx0 * dx0 + dy0 * dy0;
      if (d2o <= GR2) gins.push(f);
      var rr0 = R + f.r;
      if (isPyrBody(f) ? (pyrDistToTri(a.x, a.y, f) <= R) : (d2o <= rr0 * rr0)) ins.push(f);
    }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
      var dx1 = c.x - a.x, dy1 = c.y - a.y;
      var d2c = dx1 * dx1 + dy1 * dy1;
      if (d2c <= GR2) gins.push(c);
      var rr1 = R + c.r;
      if (d2c <= rr1 * rr1) ins.push(c);
    }
    // 🪐 PASSIVE GRAVITY FIELD — the always-on pull of the well (Hit Grow
    // raises satGrav on every landed hit, see growHit). v16: only bodies in
    // `gins` (living hostile fighters, living CLONE cells inside gravR) are ever
    // pulled — bullets, chips and packs are not bodies in this list and are
    // never touched.
    var gv = a.satGrav === undefined ? (ch.gravBase || 0) : a.satGrav;
    var gOn = false;
    if (gv > 0) {
      for (i = 0; i < gins.length; i++) {
        if (satFieldOne(a, gins[i], dt, gv)) gOn = true;
      }
    }
    a.satGravOn = gOn;
    var on = ins.length > 0;
    a.satRingOn = on;
    if (on) a.satRingHot = Math.min(1, (a.satRingHot || 0) + dt * 6.0);
    else a.satRingHot = Math.max(0, (a.satRingHot || 0) - dt * 2.4);
    if (!on) { a.satRingT = 0; return; }
    a.satRingT = (a.satRingT || 0) + dt;
    var tick = ch.ringTick === undefined ? 0.17 : ch.ringTick;
    if (a.satRingT + 1e-9 < tick) return;
    a.satRingT = Math.max(0, a.satRingT - tick);
    // v23.6.4 RING DPS GROW — the live tick raw (seated at ringTickDmg, raised
    // by every landed hit through growHit, no ceiling); a bad value falls back
    // to the rested ringTickDmg so the ring can never go NaN.
    var raw = a.satRingDmgCur === undefined ? (ch.ringTickDmg === undefined ? (ch.ringDps || 0) * tick : ch.ringTickDmg) : a.satRingDmgCur;
    if (!(raw > 0) || !isFinite(raw)) raw = ch.ringTickDmg === undefined ? (ch.ringDps || 0) * tick : ch.ringTickDmg;
    var did = 0;
    for (i = 0; i < ins.length; i++) {
      var v = ins[i];
      if (!v || v.dead || !(v.hp > 0)) continue;
      if (ghosted(v) || v.pin) continue;   // the weave ghost dodges; a held body is already caught
      var dd = len2(v.x - a.x, v.y - a.y) || 1;
      var px = v.x - (v.x - a.x) / dd * v.r, py = v.y - (v.y - a.y) / dd * v.r;
      var hp0 = v.hp;
      if (v.ch && v.ch.id === 'clone') {
        hurtCell(st, v, raw * STATS.globalDmg * a.pw, px, py, a.side, 'ringshred', a.id);
      } else {
        hurt(st, a, v, raw, px, py, 'ringshred', false);
      }
      did++;
      growHit(a);
      // the HP the page's tick record books (a killed CLONE cell jumps to
      // -999 in popClone, so the delta is clamped to what the bar really lost)
      var booked = Math.max(0, hp0 - Math.max(0, v.hp));
      pushEv(st, { k: 'satring', x: v.x, y: v.y, s: a.side, v: v.side, c: 'saturn',
                   d: booked, a: Math.atan2(a.y - v.y, a.x - v.x) });
    }
    // 🪐 v14 — no ULT SPD growth: the ring's landed hits no longer touch the
    // gauge-charge rate (satUltSpd stays at ultSpdBase 1.00 for the whole match)
    if (did > 0) a.satRingN = (a.satRingN || 0) + did;
  }

  // ONE enemy body inside the PASSIVE GRAVITY FIELD: nudged toward the ring's
  // centre by `speed` u/s (rim falloff `gravFall` u, so the pull is 0 at the
  // gravity boundary `gravR` — v16: 26.0 u, NOT the 16.5 u damage ring),
  // never closer than a.r + e.r + gravGap (zero pull inside — no wall jam, no
  // infinite lock). 🪐 v14: the field ALSO bends the body's
  // WALK — an inward acceleration `speed x gravBend` (u/s²) is added to
  // e.vx / e.vy and the velocity is rescaled to the magnitude it entered with
  // (a heading change only, the same rule moonPull follows: the walk speed is
  // never altered), so a foe inside the ring visibly curves in instead of
  // leaving on a straight line. ghosted / superArmor / pinned bodies are not
  // moved or turned (the hook's own rule). Returns true when the body moved
  // or its heading changed.
  function satFieldOne(a, e, dt, speed) {
    var ch = a.ch;
    if (!e || e.dead || !(e.hp > 0) || e.pin) return false;
    if (ghosted(e) || superArmor(e)) return false;
    var dx = a.x - e.x, dy = a.y - e.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (!(d > 1e-6)) return false;
    // 🪐 v16 — the field's reach is `gravR` (26.0 u), NOT `ringR` (16.5 u);
    // the rim falloff `gravFall` runs inward from gravR.
    var R = ch.gravR === undefined ? (ch.ringR === undefined ? 16.5 : ch.ringR) : ch.gravR;
    if (d > R) return false;
    var near = a.r + e.r + (ch.gravGap === undefined ? 2.0 : ch.gravGap);
    if (d <= near) return false;
    var fall = ch.gravFall === undefined ? 4.0 : ch.gravFall;
    var k = fall > 0 ? Math.min(1, (R - d) / fall) : 1;
    var step = Math.min(d - near, speed * k * dt);
    if (!(step > 0)) return false;
    var ux = dx / d, uy = dy / d;
    e.x += ux * step; e.y += uy * step;
    // 🪐 v14 — velocity-direction bend: inward acceleration on (e.vx, e.vy)
    var bend = ch.gravBend === undefined ? 0 : ch.gravBend;
    if (bend > 0) {
      var sv = Math.sqrt(e.vx * e.vx + e.vy * e.vy);
      if (sv > 1e-6) {
        var ac = speed * bend * k * dt;
        var bx = e.vx + ux * ac, by = e.vy + uy * ac;
        var sv2 = Math.sqrt(bx * bx + by * by);
        if (sv2 > 1e-9) { e.vx = bx / sv2 * sv; e.vy = by / sv2 * sv; }
      }
    }
    return true;
  }

  // ONE enemy body dragged toward the saturn during SINGULARITY: its position
  // steps toward the centre at `speed` u/s (never past the hold radius), its
  // own walk is folded onto the pull line while it is on the way, and once
  // inside the hold radius the outward share of its velocity is removed so it
  // stays caught. Super armor, the weave ghost and a pinned body are not moved
  // (the hook's own rule) — the ring may still bite them if they stand inside.
  function satPullOne(st, a, e, dt, speed) {
    if (!e || e.dead || !(e.hp > 0) || e.pin) return false;
    if (ghosted(e) || superArmor(e)) return false;
    var ch = a.ch;
    var hold = a.r + e.r + (ch.pullHold === undefined ? 0.55 : ch.pullHold);
    var dx = a.x - e.x, dy = a.y - e.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (!(d > 1e-6)) return false;
    var ux = dx / d, uy = dy / d;
    if (d > hold) {
      var step = Math.min(d - hold, speed * dt);
      e.x += ux * step; e.y += uy * step;
      e.vx = ux * speed * 0.80; e.vy = uy * speed * 0.80;
    } else {
      var vr = e.vx * ux + e.vy * uy;            // > 0 = walking toward the saturn
      if (vr < 0) { e.vx -= vr * ux; e.vy -= vr * uy; }
    }
    return true;
  }

  // 🪐 SINGULARITY — one frame of the cast (`t` the cast clock, `wind` ultWind).
  // The caster KEEPS WALKING for the whole cast (2026-12-25: no holdUlt, no
  // forced vx/vy = 0 — see ultStep's gravity exemption).
  //   · WIND-UP   (0 <= t < wind)       : the well opens, satPull 0 -> 1
  //   · ACCRETION (wind <= t < pullEnd) : every enemy body inside `pullR` that is
  //     not in super armor / the weaving ghost / pinned is dragged toward the
  //     centre at `pullSpd` u/s and compressed to `a.r + e.r + pullHold` (the
  //     ring keeps shredding inside it at ringTick 0.17 s)
  //   · SUPERNOVA (the pullEnd frame)   : ONE radial blow (`ultDmg`, kind 'ult')
  //     on every enemy body inside `burstR` (fighter and every CLONE cell), plus
  //     a hard kHold launch outward (`ultKnock`, `burstHold`) — the wall knock
  //     that breaks the close scrum
  //   · LINGER    (pullEnd <= t < dur)  : satPull / satBurst fade 1 -> 0
  // endUlt() clears satPull and satBurst.
  function satGravityStep(st, a, o, dt, t, wind) {
    var ch = a.ch;
    var dur = ch.ultDur || 1.6;
    var linger = ch.ultLinger === undefined ? 0.30 : ch.ultLinger;
    var pullEnd = Math.max(wind, dur - linger);
    var speed = ch.pullSpd === undefined ? 88 : ch.pullSpd;
    if (t < wind) {
      a.satPull = Math.max(0, Math.min(1, t / Math.max(1e-4, wind)));
      return;
    }
    if (t < pullEnd) {
      a.satPull = 1;
      var pullR = ch.pullR === undefined ? (ch.ringR === undefined ? 16.5 : ch.ringR) : ch.pullR;
      var pr2 = pullR * pullR;
      // 🪐 v19 — multiplayer: pull EVERY living hostile fighter inside pullR
      // (in 1v1 the same single enemy as before).
      var Fg = st.fighters;
      for (var fi = 0; fi < Fg.length; fi++) {
        var ff = Fg[fi];
        if (ff === a || ff.dead || !(ff.hp > 0) || ff.team === a.team) continue;
        var odx = ff.x - a.x, ody = ff.y - a.y;
        if (odx * odx + ody * ody <= pr2) satPullOne(st, a, ff, dt, speed);
      }
      for (var i = 0; i < st.clones.length; i++) {
        var c = st.clones[i];
        if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
        var cdx = c.x - a.x, cdy = c.y - a.y;
        if (cdx * cdx + cdy * cdy <= pr2) satPullOne(st, a, c, dt, speed);
      }
      return;
    }
    if (!a.ultDone) {
      a.ultDone = true;
      satSupernova(st, a, o, ch);
    }
    var fade = Math.max(0, 1 - (t - pullEnd) / Math.max(1e-4, linger));
    a.satBurst = fade;
    a.satPull = fade;
  }

  // 🪐 SUPERNOVA — the SINGULARITY's blast at the end of the pull: ONE radial
  // blow on every enemy body (the fighter and every CLONE cell) whose centre is
  // inside burstR, then a hard kHold launch straight outward from the caster.
  // A body in super armor / the weaving ghost / pinned takes no launch (the
  // pull's own rule); the blow itself books through hurt()/hurtCell() so the
  // barrier, the reflect, the weave ghost and the gauge all behave as
  // everywhere else. No rng is consumed.
  function satSupernova(st, a, o, ch) {
    var R = ch.burstR === undefined ? (ch.ringR === undefined ? 16.5 : ch.ringR) : ch.burstR;
    var R2 = R * R;
    var dmg = ch.ultDmg || 0;
    var knock = ch.ultKnock || 0;
    var hold = ch.burstHold === undefined ? STATS.launchHold : ch.burstHold;
    var bodies = [], i, Fsn = st.fighters;
    // 🪐 v19 — multiplayer: the blast books EVERY living hostile fighter
    // (in 1v1 the same single enemy as before), then every living CLONE cell.
    for (i = 0; i < Fsn.length; i++) {
      var fs = Fsn[i];
      if (fs === a || fs.dead || !(fs.hp > 0) || fs.team === a.team) continue;
      bodies.push(fs);
    }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.team === a.team || c.dead || !(c.hp > 0) || c === o) continue;
      bodies.push(c);
    }
    var hit = 0;
    for (i = 0; i < bodies.length; i++) {
      var v = bodies[i];
      var dx = v.x - a.x, dy = v.y - a.y;
      var d2 = dx * dx + dy * dy;
      if (d2 > R2) continue;
      var d = Math.sqrt(d2);
      var ux, uy;
      if (d > 1e-6) { ux = dx / d; uy = dy / d; }
      else {
        var aa = a.wep ? a.wep.ang : (a.ang || 0);
        ux = Math.cos(aa); uy = Math.sin(aa);
      }
      var px = v.x - ux * v.r, py = v.y - uy * v.r;
      if (dmg > 0) {
        if (v.ch && v.ch.id === 'clone') {
          hurtCell(st, v, dmg * STATS.globalDmg * a.pw, px, py, a.side, 'ult', 'saturn', true);
        } else {
          hurt(st, a, v, dmg, px, py, 'ult', false);
        }
        growHit(a);
      }
      if (knock > 0 && !v.pin && !ghosted(v) && !superArmor(v) && !knockImmune(v)) {
        v.kvx += ux * knock; v.kvy += uy * knock;
        v.kHold = Math.max(v.kHold || 0, hold);
      }
      hit++;
    }
    pushEv(st, { k: 'satnova', x: a.x, y: a.y, s: a.side, c: 'saturn', d: hit, r: R });
  }

  /* ------------------------------------------------------------ projectiles */

  /* --------------------------------------------------------- ⏳ CHRONOS
     The 19th fighter (sample build 2026-12-28 — work/chronos-sample/). The
     whole kit lives here and in chronosScales(); every function returns on
     its first line for a body that is not a chronos, so every match without
     one is the exact frame-for-frame path it always was.
     ------------------------------------------------------------------------ */
  // TIME SCALES — who runs on what clock this step. Nobody is scaled (b.ts
  // stays exactly 1, so dt x ts === dt and b.lt === st.t bit for bit) unless a
  // TIME FREEZE cast is up: then the caster runs at ultFast 1.40 and every
  // living hostile body runs at ultSlow 0.30 for the rest of the 2.00 s. A
  // caster that is itself frozen by an enemy chronos keeps its own 1.40x
  // (its own field beats the slow); teammates are never touched.
  function chronosScales(st) {
    var F = st.fighters || st.b, i, j, any = false;
    if (!F) return;
    for (i = 0; i < F.length; i++) {
      var b = F[i];
      if (!b) continue;
      b.ts = 1; b._tf = false;
      if (b.ch && b.ch.ultKind === 'timefreeze' && b.ultOn && b.ultAct > 0 && b.hp > 0) {
        b._tf = true; any = true;
      }
    }
    if (!any) return;
    for (i = 0; i < F.length; i++) {
      var f = F[i];
      if (f && f._tf) f.ts = f.ch.ultFast || 1.4;
    }
    for (i = 0; i < F.length; i++) {
      var c = F[i];
      if (!c || !c._tf) continue;
      for (j = 0; j < F.length; j++) {
        var e = F[j];
        if (!e || e === c || e._tf || !(e.hp > 0)) continue;
        if (e.team === c.team) continue;
        e.ts = c.ch.ultSlow || 0.3;
      }
    }
  }

  // one clock hand — the SAME parts the page paints (exported as
  // ArenaEngine.chronosHandParts), so the steel on screen is the steel that
  // bites. v3: the filigree hands of a silver pocket watch, laid along the
  // hand's unit vector u (side p) from the centre hub out to r + len + tip:
  //   · HOUR   (kind 'hr')  stem -> base curl -> 3-loop clover (a long
  //            centre loop + two side loops whose outer edge is tipW) ->
  //            collar knob -> swept barbs -> long thin needle to the point
  //   · MINUTE (kind 'mn')  stem -> base scroll loop (+ inner curl) -> cloud
  //            loop -> oval loop -> fishtail barbs (half-width tipW) ->
  //            neck -> collar -> slim spear point
  // Every part is a convex polygon ('poly') or a round wire capsule ('cap'),
  // so polyDist / partDist read them exactly (no approximation) and
  // partDist / partBodyDist need no special case. The returned array also
  // carries the hand's envelope — r0 / r1 along the hand, hw across — so
  // chronosHandHit() drops a far target in one axis test before it walks
  // the parts.
  function chronosHandParts(a, ang, len, w0, w1, tip, tipW, kind) {
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var px = -uy, py = ux;
    var s0 = a.r * 0.15, s1 = a.r + len, s2 = s1 + tip;
    var tw = (tipW === undefined ? w1 : tipW);
    var hr = (kind === 'hr') || (kind === undefined && len < 9);
    function at(d, w) { return [a.x + ux * d + px * w, a.y + uy * d + py * w]; }
    var out = [];
    function bar(d0, wa, d1, wb) {
      var A = at(d0, wa), B = at(d1, wb), C = at(d1, -wb), D = at(d0, -wa);
      out.push({ t: 'poly', p: [A[0], A[1], B[0], B[1], C[0], C[1], D[0], D[1]] });
    }
    function tri(p0, p1, p2) {
      var A = at(p0[0], p0[1]), B = at(p1[0], p1[1]), C = at(p2[0], p2[1]);
      out.push({ t: 'poly', p: [A[0], A[1], B[0], B[1], C[0], C[1]] });
    }
    function hex6(q) {                       // convex hexagon from six [d, w]
      var o = [], i, P;
      for (i = 0; i < 6; i++) { P = at(q[i][0], q[i][1]); o.push(P[0], P[1]); }
      out.push({ t: 'poly', p: o });
    }
    function loop(cd, rl, rp, rb, n, ph, off) {   // one round wire loop
      var i, o0 = off || 0;
      for (i = 0; i < n; i++) {
        var t0 = ph + i * TAU / n, t1 = ph + (i + 1) * TAU / n;
        var A = at(cd + Math.cos(t0) * rl, o0 + Math.sin(t0) * rp);
        var B = at(cd + Math.cos(t1) * rl, o0 + Math.sin(t1) * rp);
        out.push({ t: 'cap', x1: A[0], y1: A[1], x2: B[0], y2: B[1], r: rb });
      }
    }
    if (hr) {
      // ---- HOUR: short hand — stem, 3-loop clover filigree, barbed needle
      bar(s0, w0 * 1.05, 2.30, w0 * 0.92);                    // stem
      loop(1.72, 0.58, 0.46, 0.15, 8, 0.25, 0);               // base curl
      loop(5.25, 2.85, 0.98, 0.18, 14, 0, 0);                 // centre long loop
      var rho = 0.86, off = tw - rho - 0.18;                  // side loops: outer edge = tipW
      loop(4.95, rho, rho, 0.18, 10, 0, off);
      loop(4.95, rho, rho, 0.18, 10, 0, -off);
      hex6([[8.02, 0.40], [8.34, 0.70], [8.72, 0.44], [8.72, -0.44], [8.34, -0.70], [8.02, -0.40]]);   // collar knob
      tri([8.72, 0.30], [9.22, 1.52], [10.12, 0.34]);         // swept barbs
      tri([8.72, -0.30], [9.22, -1.52], [10.12, -0.34]);
      tri([8.72, w1], [s2, 0], [8.72, -w1]);                  // long thin needle to the point
    } else {
      // ---- MINUTE: long hand — base scroll loop chain, fishtail, spear nose
      bar(s0, w1 * 0.95, 2.05, w1 * 0.85);                    // stem
      loop(4.40, 2.60, w0 - 0.17, 0.17, 14, 0, 0);            // base scroll loop
      loop(3.30, 1.05, 0.60, 0.14, 9, 0.35, 0);               // inner curl
      loop(8.75, 2.25, 1.10, 0.16, 12, 0, 0);                 // cloud loop
      loop(12.35, 1.20, 0.64, 0.15, 10, 0, 0);                // oval loop
      tri([13.65, 0.30], [14.15, tw], [15.05, 0.34]);         // fishtail barbs
      tri([13.65, -0.30], [14.15, -tw], [15.05, -0.34]);
      bar(14.85, w1, s1 - 0.10, w1 * 0.90);                   // neck
      hex6([[s1 - 0.28, 0.34], [s1 + 0.05, 0.80], [s1 + 0.36, 0.34], [s1 + 0.36, -0.34], [s1 + 0.05, -0.80], [s1 - 0.28, -0.34]]);   // nose collar
      tri([s1, 0.82], [s2, 0], [s1, -0.82]);                  // slim spear nose
    }
    out.r0 = s0; out.r1 = s2;
    out.hw = hr ? Math.max(tw, 1.52, w0 * 1.05) : Math.max(w0, tw, 0.82);
    return out;
  }

  // nearest point of a hand (any of its parts) to (x, y) — the hand is shaft +
  // tip, so every touch test walks all parts and keeps the closest.
  function chronosPartsNear(parts, x, y) {
    var best = null, i;
    for (i = 0; i < parts.length; i++) {
      var h = partDist(parts[i], x, y);
      if (!best || h.d < best.d) best = h;
    }
    return best;
  }

  // the hand's envelope without building its parts (r0 / r1 along the hand,
  // hw across): chronosTick gates the parts build on this axis box.
  function chronosHandEnv(a, len, tip, w0, w1, tipW, kind) {
    var hr = (kind === 'hr') || (kind === undefined && len < 9);
    var tw = (tipW === undefined ? w1 : tipW);
    return [a.r * 0.15, a.r + len + tip, hr ? Math.max(tw, 1.52, w0 * 1.05) : Math.max(w0, tw, 0.82)];
  }

  // true when a body at (ex, ey) with radius er can touch the hand's envelope
  function chronosInBox(a, ux, uy, env, ex, ey, er) {
    var dx = ex - a.x, dy = ey - a.y;
    var al = dx * ux + dy * uy, pe = dy * ux - dx * uy;
    return al + er >= env[0] && al - er <= env[1] && pe <= env[2] + er && pe >= -env[2] - er;
  }

  // does ANY target of this hand (the opponent, a CLONE's cells, the hostile
  // swarm / RAID brood on the floor) sit inside the hand's envelope this
  // frame? A filigree hand is ~40 parts, so nothing is built or walked until
  // one of them is in its box.
  function chronosHandAny(st, a, o, ang, env) {
    var ux = Math.cos(ang), uy = Math.sin(ang), i;
    if (o && o.hp > 0) {
      if (o.id === 'clone') {
        var cs = cloneCells(st, o.side);
        for (i = 0; i < cs.length; i++) if (chronosInBox(a, ux, uy, env, cs[i].x, cs[i].y, cs[i].r)) return true;
        return false;
      }
      if (chronosInBox(a, ux, uy, env, o.x, o.y, isPyrBody(o) ? o.r * 1.25 : o.r)) return true;
    }
    for (i = 0; i < st.clones.length; i++) {
      var cl = st.clones[i];
      if (cl.team === a.team || cl.dead || !(cl.hp > 0)) continue;
      if (chronosInBox(a, ux, uy, env, cl.x, cl.y, cl.r)) return true;
    }
    return false;
  }

  // one axis test against the built hand (parts.r0 / r1 / hw): true when a
  // body at (ex, ey) with radius er can touch any of its parts at all.
  function chronosHandNear(a, ux, uy, parts, ex, ey, er) {
    var dx = ex - a.x, dy = ey - a.y;
    var al = dx * ux + dy * uy, pe = dy * ux - dx * uy;
    return al + er >= parts.r0 && al - er <= parts.r1 && pe <= parts.hw + er && pe >= -parts.hw - er;
  }

  // ONE HAND's bite for this frame. Tests the opponent body `o` (a CLONE is
  // only its cells), then every hostile swarm cell / RAID brood on the floor —
  // the exact target set wepHit() walks — and books through hurt()/hurtCell()
  // with the hand's own kind ('chronoshr' hour / 'chronos' minute), so the
  // barrier, the reflect, both gauges and the page's hit feel behave as
  // everywhere else. Returns the contact point when it landed, else null.
  function chronosHandHit(st, a, o, hand, ang, parts, base, kn) {
    var ux = Math.cos(ang), uy = Math.sin(ang), i;
    if (o && o.hp > 0) {
      if (o.id === 'clone') {
        var cs = cloneCells(st, o.side);
        for (i = 0; i < cs.length; i++) {
          var cc = cs[i];
          if (!chronosHandNear(a, ux, uy, parts, cc.x, cc.y, cc.r)) continue;
          var hc = chronosPartsNear(parts, cc.x, cc.y);
          if (hc.d <= cc.r) {
            hurtCell(st, cc, base * STATS.globalDmg * a.pw, hc.x, hc.y, a.side, hand, 'chronos');
            cc.kvx += ux * kn; cc.kvy += uy * kn;
            return hc;
          }
        }
        return null;
      }
      if (chronosHandNear(a, ux, uy, parts, o.x, o.y, isPyrBody(o) ? o.r * 1.25 : o.r)) {
        var hit = null, k;
        for (k = 0; k < parts.length; k++) {
          var pb = partBodyDist(parts[k], o);
          if (!hit || pb.d < hit.d) hit = pb;
        }
        if (hit.d <= 0) {
          if (ghosted(o)) return null;
          hurt(st, a, o, base, hit.x, hit.y, hand, false);
          if (!knockImmune(o)) { o.kvx += ux * kn; o.kvy += uy * kn; }
          return hit;
        }
      }
    }
    for (i = 0; i < st.clones.length; i++) {
      var cl = st.clones[i];
      if (cl.team === a.team || cl.dead || !(cl.hp > 0)) continue;
      if (!chronosHandNear(a, ux, uy, parts, cl.x, cl.y, cl.r)) continue;
      var h2 = chronosPartsNear(parts, cl.x, cl.y);
      if (h2.d <= cl.r) {
        hurtCell(st, cl, base * STATS.globalDmg * a.pw, h2.x, h2.y, a.side, hand, 'chronos');
        cl.kvx += ux * kn; cl.kvy += uy * kn;
        return h2;
      }
    }
    return null;
  }

  // CLOCKHAND SLASH — the two hands turn independently on the body's own clock
  // (`a.lt`, which runs at 1.40x during the chronos's TIME FREEZE), each with
  // its own cooldown stamp: the hour hand heavy and slow, the minute hand
  // light and quick. A landed hand stamps its own clock and banks `hitUlt` on
  // the ultimate gauge beside the damage share hurt() already takes.
  function chronosTick(st, a, o, dt) {
    var ch = a.ch;
    if (ch.id !== 'chronos') return;
    if (!(a.hp > 0)) return;
    if (a.stunT > 0) return;                    // 🥊 stunned by the boxer's uppercut
    if (a.pin && !(a.webT > 0)) return;         // ⛓️ held by the hook's grab
    if (!a.clkInit) {
      // seat the hands on the random opening facing (no rng drawn: the ±4 %
      // spin jitter is a deterministic function of that facing, and it is ONE
      // factor for both hands so the clock stays exactly 12:1 — mnVel = 12 x
      // hrVel on every step, in and out of TIME FREEZE)
      a.clkInit = true;
      a.hrA = normA(a.wep.ang);
      a.mnA = normA(a.wep.ang + Math.PI * 0.5);
      var jit = 1 + 0.04 * Math.sin(a.wep.ang * 3.7 + 0.3);
      a.hrVel = ch.hrOmega * jit;
      a.mnVel = ch.mnOmega * jit;
      a.hrLast = -9; a.mnLast = -9;
      a.hrDmgCur = ch.hrDmg;          // ⏳ v23.4.0 HIT GROW: 판당 한 번만 시침 시작값 세팅
    }
    a.hrA = normA(a.hrA + a.hrVel * dt);
    a.mnA = normA(a.mnA + a.mnVel * dt);
    // the body faces its hour hand (the page's shared face reads a.ang)
    a.wep.ang = a.hrA; a.ang = a.hrA;
    // HOUR hand — short, heavy, slow: the clover filigree + needle.
    // v23.4.0 HIT GROW: the blow is the body's own live number a.hrDmgCur
    // (seated at ch.hrDmg in clkInit, raised by growHit() on every landed hit).
    if (a.lt - a.hrLast >= ch.hrCd) {
      var hEnv = chronosHandEnv(a, ch.hrLen, ch.hrTip, ch.hrW0, ch.hrW1, ch.hrTipW, 'hr');
      if (chronosHandAny(st, a, o, a.hrA, hEnv)) {
        var hp1 = chronosHandParts(a, a.hrA, ch.hrLen, ch.hrW0, ch.hrW1, ch.hrTip, ch.hrTipW, 'hr');
        var hrNow = a.hrDmgCur === undefined ? ch.hrDmg : a.hrDmgCur;
        if (chronosHandHit(st, a, o, 'chronoshr', a.hrA, hp1, hrNow, ch.hrKnock || 0)) {
          a.hrLast = a.lt; a.hrN++; growHit(a);
          if (ch.hitUlt) chargeUlt(st, a.side, ch.hitUlt);
        }
      }
    }
    // MINUTE hand — long, light, quick: the scroll loop chain + spear nose
    if (a.lt - a.mnLast >= ch.mnCd) {
      var mEnv = chronosHandEnv(a, ch.mnLen, ch.mnTip, ch.mnW0, ch.mnW1, ch.mnTipW, 'mn');
      if (chronosHandAny(st, a, o, a.mnA, mEnv)) {
        var hp2 = chronosHandParts(a, a.mnA, ch.mnLen, ch.mnW0, ch.mnW1, ch.mnTip, ch.mnTipW, 'mn');
        if (chronosHandHit(st, a, o, 'chronos', a.mnA, hp2, ch.mnDmg, ch.mnKnock || 0)) {
          a.mnLast = a.lt; a.mnN++; growHit(a);      // v23.4.0: 분침 적중도 시침 성장(hrGrow)을 먹인다
          if (ch.hitUlt) chargeUlt(st, a.side, ch.hitUlt);
        }
      }
    }
  }

  /* ---------------------------------------------------------- ⚫ IRONBALL
     The 20th fighter (2026-12-31 isolated sample — work/20261231-ironball-
     sample/). Every function below answers on its first line for a body that
     is not an ironball, so every match without one is frame-for-frame the
     same build.

     HELD ('held') — the fighter grips the chain and the iron ball turns around
     the CENTRE OF MASS, which sits `comK` 0.11 of the chain length from the
     body's own centre toward the ball:
        · the ANCHOR (b.x, b.y — the engine's physics circle, walls, collisions)
          is that centre of mass;
        · the body is drawn at  anchor - dir x rc   (small, heavy counter-circle)
        · the ball is drawn at  anchor + dir x (L - rc)   (big circle)
     Turn 1 spins at `spinBase` rad/s; every completed turn multiplies it by
     `curve` (1.00 / 1.26 / 1.42 / 1.55 / 1.88) and banks +20 % of the gauge.
     The ball sweeps the arc between last frame's angle and this frame's and
     bites any hostile body it touches, once per `cd` seconds, for `dmg[stage]`
     and a short tangential knock (`knock[stage]`).

     THROW ('fly') — the instant the 5th turn completes (gauge 100 %) the ball
     is released toward the opponent as a straight, inertial projectile
     (`throwSpd`, light `throwDrag`): the chain is unpinned from the hand and
     Verlet-simulates behind the ball. ONE blow (`ultDmg`, `ultKnock`, launch
     `ultHold`) on a hostile body or cell; a wall or a body STOPS the ball
     dead (no bounce) and the chain slumps to the floor ('rest').

     DISARMED ('rest') — the fighter has no weapon: the gauge stays 0 %, no
     basic blow is possible, and (v3) it does NOT chase the ball — no steering,
     no homing: it keeps its own ordinary ball-battle bounce at x chaseBoost
     (x1.20 speed). Touching the resting ball by chance picks it up
     automatically → turn 1 (0 %) again.

     v23.5.2 — FREE SPIN OUTSIDE THE MAT: while HELD the ball keeps the full
     chain length L from the body with NO wall clamp, so spinning next to a
     wall swings the ball out past the wall line and back. A throw released
     out there carries the ENTRY GUARD (ibEntered): the wall-stop test is
     skipped until the ball has fully come back into the arena (otherwise the
     first sub-step would pin it to the wall rim and it would stop dead right
     at the hand). A ball that never comes in (timeout, landed = 3) is clamped
     back inside the wall rim when it goes to 'rest' so it stays pickable. */
  function ironballInit(a, ib) {
    a.ibInit = true;
    a.ibState = 'held'; a.ibStage = 0; a.ibRot = 0; a.ult = 0;
    a.ibUltDmg = ib.ultDmg;                    // ⚫ v23.4.0 HIT GROW: 판당 한 번만 투척 시작값 세팅
    a.ibAng = a.wep.ang || 0; a.ibPrev = a.ibAng;
    a.ibBallR = ib.ballR;
    a.ibEntered = true;                        // v23.5.2: held 는 항상 '진입됨' — 투척 순간 발사 위치로 다시 판정한다
    a.ibReady = false; a.ibReadyT = 0; a.ibPrevErr = null; a.ibExtra = 0;
    a.ibHitSet = []; a.ibCarry = [];
    a.ibHist.length = 0;
    var N = ib.links + 1, i;
    a.ibC = { n: N, x: [], y: [], px: [], py: [] };
    for (i = 0; i < N; i++) { a.ibC.x.push(a.x); a.ibC.y.push(a.y); a.ibC.px.push(a.x); a.ibC.py.push(a.y); }
    ironballGeom(a, ib);
    ironballChainHeld(a, ib);
  }

  // where the body and the ball sit this frame (world units)
  // ⚫ v3 — a.x/a.y IS the drawn body centre (the fighter's ordinary circle: hit
  // tests, boxer aim, wall bounce and body separation all read a.x/a.y, so they
  // match the picture exactly). The centre of mass is the anchor point rc from
  // the body toward the chain: ibCom = a.x/a.y + dir(ibAng) x rc (1.65 u), and
  // the iron ball swings around that CoM at L - rc (13.35 u) — i.e. L (15 u)
  // from the body. Same 1:9 orbit as v2, only the anchor moved to the body.
  function ironballGeom(a, ib) {
    var L = ib.len, rc = L * ib.comK;
    if (a.ibState === 'held') {
      var ca = Math.cos(a.ibAng), sa = Math.sin(a.ibAng);
      a.ibPx = a.x; a.ibPy = a.y;
      a.ibComX = a.x + ca * rc; a.ibComY = a.y + sa * rc;
      // ⚫ v23.5.2 FREE SPIN: no wall clamp on the held ball — it hangs the full
      // chain length L from the body even when that puts its centre outside
      // the arena (the wall only stops bodies; a spinning ball swings past
      // the wall line and back in).
      a.ibBallX = a.x + ca * L; a.ibBallY = a.y + sa * L;
    } else {
      a.ibComX = a.x; a.ibComY = a.y;
      a.ibPx = a.x; a.ibPy = a.y;
    }
  }

  // HELD: the chain runs taut from the hand to the ball with a small lag bow
  // against the turn; `ibChain` is the flat world-coordinate node list the
  // page paints (and the starting pose when the chain is released).
  function ironballChainHeld(a, ib) {
    var N = ib.links, C = a.ibC, i;
    var ca = Math.cos(a.ibAng), sa = Math.sin(a.ibAng);
    var hx = a.ibPx + ca * a.r * 0.85, hy = a.ibPy + sa * a.r * 0.85;
    var bx = a.ibBallX, by = a.ibBallY;
    var tx = -sa, ty = ca;                       // tangent (the direction it travels)
    var lag = 0.22 * (1 + a.ibStage * 0.42);     // world units of bow
    var ch = a.ibChain; ch.length = (N + 1) * 2;
    for (i = 0; i <= N; i++) {
      var f = i / N;
      var bow = -Math.sin(Math.PI * f) * lag;
      var x = hx + (bx - hx) * f + tx * bow;
      var y = hy + (by - hy) * f + ty * bow;
      ch[i * 2] = x; ch[i * 2 + 1] = y;
      C.x[i] = x; C.y[i] = y; C.px[i] = x; C.py[i] = y;
    }
  }

  // FLY / REST: the released chain trails the ball like a dragged rope — the
  // head node IS the ball and every link keeps its own length pointing back
  // where it was, so the chain bends along the flight path and lies in a
  // natural curve on the floor where the ball stopped.
  function ironballChainFollow(a, ib) {
    var N = ib.links, C = a.ibC, i;
    var seg = (ib.len - a.r * 0.85) / N;
    C.x[N] = a.ibBallX; C.y[N] = a.ibBallY;
    for (i = N - 1; i >= 0; i--) {
      var dx = C.x[i] - C.x[i + 1], dy = C.y[i] - C.y[i + 1];
      var d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
      var nx = C.x[i + 1] + dx / d * seg, ny = C.y[i + 1] + dy / d * seg;
      // ⚫ v23.5.2: no arena clamp on the chain either — a ball thrown from
      // outside the mat drags its chain in from outside (the held chain was
      // never clamped); clamping here would bunch the links on the wall rim
      // and stretch the last link across the wall.
      C.x[i] = nx; C.y[i] = ny;
    }
    var ch = a.ibChain; ch.length = (N + 1) * 2;
    for (i = 0; i <= N; i++) { ch[i * 2] = C.x[i]; ch[i * 2 + 1] = C.y[i]; }
  }

  // ⚫ the heavy shove: a low, damped push velocity in its own channel (moveBody
  // / clonesStep integrate it and ZERO it at a wall — no hammer-style launch,
  // no rebound). A basic blow pushes a few units, the thrown ball ≈21 u.
  function ironballPush(ent, vx, vy, decay) {
    ent.ibPvx = (ent.ibPvx || 0) + vx; ent.ibPvy = (ent.ibPvy || 0) + vy;
    ent.ibPvK = decay;
  }

  // one sweep sample of the turning ball at (bx, by): bites hostile bodies and
  // hostile clone cells, at most once per `cd` per victim
  function ironballSwingHit(st, a, o, ib, bx, by, ang, stage) {
    var i, br = ib.ballR, si = Math.min(4, stage);
    var tx = -Math.sin(ang), ty = Math.cos(ang);     // the way the ball is travelling
    if (o && o.hp > 0 && o.team !== a.team && !ghosted(o)) {
      var dx = o.x - bx, dy = o.y - by, rsum = br + o.r;
      if (dx * dx + dy * dy <= rsum * rsum && st.t - (o.ibHitAt === undefined ? -9 : o.ibHitAt) >= ib.cd) {
        hurt(st, a, o, ib.dmg, bx, by, 'ibhit', false);       // v23.4.0: 회전 평타 고정값
        growHit(a);                           // v23.4.0 HIT GROW: 스윕 적중 → HAMMER THROW 성장
        if (!knockImmune(o)) ironballPush(o, tx * ib.knock[si], ty * ib.knock[si], ib.knockDecay);
        o.ibHitAt = st.t;
      }
    }
    for (i = 0; i < st.clones.length; i++) {
      var cl = st.clones[i];
      if (cl.team === a.team || cl.dead || cl.hp <= 0) continue;
      var cdx = cl.x - bx, cdy = cl.y - by, cr = br + cl.r;
      if (cdx * cdx + cdy * cdy <= cr * cr && st.t - (cl.ibHitAt === undefined ? -9 : cl.ibHitAt) >= ib.cd) {
        var cdm = ib.dmg * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw) * dmgScale(st);
        hurtCell(st, cl, cdm, bx, by, a.side, 'ibhit', 'ironball');
        growHit(a);                           // v23.4.0 HIT GROW: 클론 세포 적중도 한 번의 적중
        if (!knockImmune(cl)) ironballPush(cl, tx * ib.knock[si] * 0.85, ty * ib.knock[si] * 0.85, ib.knockDecay);
        cl.ibHitAt = st.t;
      }
    }
  }

  // v2 — the flying ball meets a hostile body / cell: it does NOT stop. The
  // victim takes ONE heavy blow per throw (a.ibHitSet, no double billing), is
  // stunned (ROOK 1.0 s stunT) and is then CARRIED along the ball's own heading
  // (dir = normalize(ball.vx, ball.vy)) at the ball's speed — a low bulldozer
  // push that runs all the way to the wall. The ONE exception is a RAID boss
  // (o.boss): the ball stops dead in front of it and never passes behind.
  // Returns 1 only when the ball is stopped (boss).
  function ironballProbeHit(st, a, o, ib, ux, uy, sp) {
    var br = ib.ballR, i;
    var bx = a.ibBallX, by = a.ibBallY;
    // ⚫ v23.4.0 HIT GROW: this impact's blow is the throw damage banked so far
    // (a.ibUltDmg, seated at ib.ultDmg, raised by every landed iron ball hit);
    // the impact itself then feeds the NEXT throw through growHit().
    var ud = a.ibUltDmg === undefined ? ib.ultDmg : a.ibUltDmg;
    if (o && o.hp > 0 && o.team !== a.team && !ghosted(o)) {
      var dx = o.x - bx, dy = o.y - by, rsum = br + o.r;
      if (dx * dx + dy * dy <= rsum * rsum) {
        if (o.boss) {
          if (a.ibHitSet.indexOf(o) < 0) {
            a.ibHitSet.push(o);
            hurt(st, a, o, ud, bx, by, 'ult', false);
            growHit(a);
            if (o.hp > 0 && !superArmor(o)) o.stunT = Math.max(o.stunT || 0, ib.ultStun);   // v23.6.9: v23.6.7 stun restored
          }
          return 1;                          // 보스 몸체 앞에서 그대로 정지 (v1 규칙 유지)
        }
        if (a.ibHitSet.indexOf(o) < 0) {
          a.ibHitSet.push(o);
          hurt(st, a, o, ud, bx, by, 'ult', false);
          growHit(a);                        // v23.4.0 HIT GROW: 투척 적중 → 다음 투척 성장
          // v2: 관통(계속 비행) + 불도저 캐리 시작 — 방향은 오직 철구 진행 방향
          if (!knockImmune(o)) {
            ironballPush(o, ux * sp * ib.carryMul, uy * sp * ib.carryMul, 0);
            if (o.hp > 0) a.ibCarry.push(o);
          }
          // 묵직한 경직: ROOK CROSS SLAM 과 같은 1.0 s stunT (superArmor 대상은 타격만) — v23.6.9: v23.6.7 stun restored (no ult cancel)
          if (o.hp > 0 && !superArmor(o)) o.stunT = Math.max(o.stunT || 0, ib.ultStun);
        }
      }
    }
    for (i = 0; i < st.clones.length; i++) {
      var cl = st.clones[i];
      if (cl.team === a.team || cl.dead || cl.hp <= 0) continue;
      var cdx = cl.x - bx, cdy = cl.y - by, cr = br + cl.r;
      if (cdx * cdx + cdy * cdy <= cr * cr) {
        if (a.ibHitSet.indexOf(cl) < 0) {
          a.ibHitSet.push(cl);
          var cdm = ud * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw) * dmgScale(st);
          hurtCell(st, cl, cdm, bx, by, a.side, 'ult', 'ironball', true);
          growHit(a);                        // v23.4.0 HIT GROW: 클론 세포 적중도 한 번의 적중
          // 클론 세포도 같은 속도로 불도저 캐리 — 둘러싸여도 진행 방향으로 길이 뚫린다
          if (!knockImmune(cl)) {
            ironballPush(cl, ux * sp * ib.carryMul, uy * sp * ib.carryMul, 0);
            if (cl.hp > 0) a.ibCarry.push(cl);
          }
          if (cl.hp > 0 && !superArmor(cl)) cl.stunT = Math.max(cl.stunT || 0, ib.ultStun);   // v23.6.9: v23.6.7 stun restored
        }
      }
    }
    return 0;
  }

  // v2 — the bulldozer: every victim the flying ball has hit rides ahead of it
  // at the ball's own speed along (ux, uy). Reaching the wall plants them
  // there — the push channel is zeroed (no rebound) and an `ibcwall` event
  // throws dust at their own feet. A dead / knock-immune victim is dropped.
  function ironballCarryTick(st, a, ib, ux, uy, sp) {
    var list = a.ibCarry;
    if (!list || !list.length) return;
    var spd = sp * ib.carryMul;
    for (var i = list.length - 1; i >= 0; i--) {
      var v = list[i];
      if (!(v.hp > 0) || knockImmune(v)) {
        v.ibPvx = 0; v.ibPvy = 0; v.ibPvK = 0;
        list.splice(i, 1);
        continue;
      }
      var atWall = (ux < -1e-6 && v.x <= v.r + 0.02) || (ux > 1e-6 && v.x >= W - v.r - 0.02) ||
                   (uy < -1e-6 && v.y <= v.r + 0.02) || (uy > 1e-6 && v.y >= H - v.r - 0.02);
      if (atWall) {
        v.ibPvx = 0; v.ibPvy = 0; v.ibPvK = 0;
        list.splice(i, 1);
        pushEv(st, { k: 'ibcwall', x: v.x, y: v.y, s: a.side, a: Math.atan2(uy, ux), d: 0 });
        continue;
      }
      v.ibPvx = ux * spd; v.ibPvy = uy * spd; v.ibPvK = 0;    // 0 = 캐리 중 감쇠 없음 (매 프레임 철구 속도로 재설정)
      if (!superArmor(v)) v.stunT = Math.max(v.stunT || 0, ib.carryStun);   // v23.6.9: v23.6.7 carryStun restored
    }
  }

  // v2 — release angle: the ball leaves along the TANGENT of the turn it is
  // already spinning in (no snap toward the opponent). `ang` is the ball's
  // angle around the CoM (always increasing), so the tangent (direction of
  // travel) is (-sin ang, cos ang). Returns the signed angle from that tangent
  // to the target (`err`, rad; 0 = dead on) or null when there is no target.
  function ironballAlign(a, st, ib, ang, bx, by) {
    var F = st.fighters && st.fighters.length ? st.fighters : st.b;
    var best = null, bd = 1e9, i;
    for (i = 0; i < F.length; i++) {
      var f = F[i];
      if (!f || f === a || f.team === a.team || !(f.hp > 0) || ghosted(f)) continue;
      var tx = f.x + (f.vx || 0) * ib.throwLead - bx, ty = f.y + (f.vy || 0) * ib.throwLead - by;
      var d2 = tx * tx + ty * ty;
      if (d2 < bd) { bd = d2; best = f; }
    }
    if (!best) return null;
    var dx = best.x + (best.vx || 0) * ib.throwLead - bx, dy = best.y + (best.vy || 0) * ib.throwLead - by;
    var dd = Math.sqrt(dx * dx + dy * dy);
    if (dd < 1e-6) return null;
    var tX = -Math.sin(ang), tY = Math.cos(ang);
    var toX = dx / dd, toY = dy / dd;
    var cross = tX * toY - tY * toX, dot = tX * toX + tY * toY;
    return Math.atan2(cross, dot);
  }

  // the release: the ball leaves along the tangent it is already turning in
  // (`dir` = tangent angle). `errDeg` is how far that tangent was from the
  // target at release (the alignment proof), `extra` the turns past the 5th.
  function ironballThrow(st, a, o, ib, dir, errDeg, extra) {
    var bx = a.ibBallX, by = a.ibBallY;
    var wt = a.ibReadyT || 0;                    // 100 % 도달 뒤 정렬을 기다린 시간 (s)
    // ⚫ v23.5.2 ENTRY GUARD: launched already inside the mat → the wall-stop
    // test applies from the first sub-step as before. Launched from OUTSIDE
    // (free spin past a wall) → ibEntered = false, the fly loop waits until
    // the ball has fully re-entered the arena.
    a.ibEntered = (bx > ib.ballR && bx < W - ib.ballR && by > ib.ballR && by < H - ib.ballR);
    a.ibState = 'fly'; a.ibFlyT = 0;
    a.ibBvx = Math.cos(dir) * ib.throwSpd; a.ibBvy = Math.sin(dir) * ib.throwSpd;
    a.ibStage = 0; a.ibRot = 0; a.ult = 0;
    a.ibReady = false; a.ibReadyT = 0; a.ibPrevErr = null; a.ibExtra = 0;
    a.ibHitSet = []; a.ibCarry = [];
    // ⚫ v23.4.0: a.ibUltDmg (HIT GROW) is deliberately NOT reset here.
    a.ibThrows++;
    a.ibHist.length = 0;
    // the chain is released from the hand: its Verlet nodes start from the
    // held pose and the last node is pinned to the ball from now on
    pushEv(st, { k: 'ult', x: bx, y: by, s: a.side, c: 'ironball', d: 0, cast: 1 });
    pushEv(st, { k: 'ibthrow', x: bx, y: by, s: a.side, a: dir, d: 0,
                 err: errDeg, extra: extra || 0, wait: Math.round(wt * 1000) / 1000 });
    st.shake = Math.min(1.2, st.shake + 0.30);
  }

  function ironballTick(st, a, o, dt) {
    var ch = a.ch;
    if (ch.id !== 'ironball') return;
    if (!(a.hp > 0)) return;
    var ib = ch.ib;
    if (!a.ibInit) ironballInit(a, ib);
    var L = ib.len, rc = L * ib.comK, br = ib.ballR, TAU2 = Math.PI * 2;

    if (a.ibState === 'held') {
      // ① the turn: angle, speed curve, gauge
      var si = Math.min(4, a.ibStage);
      var w = ib.spinBase * ib.curve[si];
      var dA = w * dt;
      a.ibPrev = a.ibAng;
      a.ibAng += dA;
      a.ibW = w;
      a.ibRot += dA;
      a.ibHist.push(a.ibPrev);
      while (a.ibHist.length > 40) a.ibHist.shift();
      // v3 — no CoM wall margin any more: a.x/a.y is the drawn body, so the
      // ordinary moveBody wall clamp (b.x at r .. W - r) bounces it on the
      // exact frame the body's rim reaches the wall. (v2 bounced the CoM at
      // r + rc + 0.05, up to 3.3 u before the body touched anything.)
      ironballGeom(a, ib);
      // ② the swept arc: the ball bites whatever it touches (circle around the CoM)
      var swCx = a.ibComX, swCy = a.ibComY;
      var steps = Math.max(1, Math.ceil(dA / 0.05));
      for (var s = 1; s <= steps; s++) {
        var ang = a.ibPrev + dA * s / steps;
        // v23.5.2: the sweep sample is the ball's REAL arc position — no wall
        // clamp — so a ball swinging outside the mat only bites what its own
        // circle actually overlaps (no phantom hits through the wall rim).
        var bx = swCx + Math.cos(ang) * (L - rc), by = swCy + Math.sin(ang) * (L - rc);
        ironballSwingHit(st, a, o, ib, bx, by, ang, si);
        if (st.over) break;
      }
      if (!st.over) {
        a.ult = Math.min(1, a.ibStage / 5);
        if (a.ibRot >= TAU2) {
          a.ibRot -= TAU2;
          a.ibTurns++;
          if (a.ibStage >= 5) a.ibExtra++;
          if (a.ibStage < 5) {
            a.ibStage++;
            a.ult = a.ibStage / 5;
            pushEv(st, { k: 'ibrot', x: a.x, y: a.y, s: a.side, n: a.ibStage, d: 0 });
            if (a.ibStage >= 5) {
              // v2: 100 % — 더 이상 순간 방향전환(스냅)하지 않는다. 1.88× 최고 속도
              // 그대로 계속 돌며 접선이 목표와 정렬되는 순간을 기다린다(readyToRelease).
              a.ibReady = true; a.ibReadyT = 0; a.ibPrevErr = null; a.ult = 1;
              pushEv(st, { k: 'ibready', x: a.ibBallX, y: a.ibBallY, s: a.side, d: 0 });
            }
          }
        }
        if (a.ibState === 'held' && a.ibReady) {
          // v2: 접선 릴리스 — 철구의 실제 회전 접선(-sin, cos)과 목표 방향의 각도
          // 오차가 임계각(alignTol 12°) 안에 들거나 직전→현재 프레임에 부호가
          // 교차하면, 그 접선(회전 관성) 방향 그대로 릴리스한다.
          a.ibReadyT += dt;
          var rbx = a.ibBallX, rby = a.ibBallY;
          var err = ironballAlign(a, st, ib, a.ibAng, rbx, rby);
          var tol = ib.alignTol, timeUp = a.ibReadyT >= ib.alignTimeout;
          var doRel = false, relAng = a.ibAng, relErrDeg = 0;
          if (err !== null && a.ibPrevErr !== null && (err < 0) !== (a.ibPrevErr < 0) &&
              Math.abs(err) < 0.70 && Math.abs(a.ibPrevErr) < 0.70) {
            // 직전→현재 프레임에 오차 부호가 교차(±180° 가지가 아니라 진짜 0 교차):
            // 두 표본을 선형 보간해 접선이 목표를 정확히 스치는 교차 각도를 잡는다.
            var cf = a.ibPrevErr / (a.ibPrevErr - err);
            if (cf < 0) cf = 0; else if (cf > 1) cf = 1;
            relAng = a.ibAng - dA * (1 - cf);
            // 그 교차 순간의 철구 위치에서 실제 정렬 오차를 잰다 (검증용 기록)
            var orbC = L - rc;
            // v23.5.2: measure the error at the ball's real crossing position
            // (no wall clamp — the ball may legitimately be outside the mat).
            var bxC = swCx + Math.cos(relAng) * orbC, byC = swCy + Math.sin(relAng) * orbC;
            var ec = ironballAlign(a, st, ib, relAng, bxC, byC);
            relErrDeg = ec === null ? 0 : ec * 180 / Math.PI;
            doRel = true;
          } else if (err !== null && Math.abs(err) <= tol) {
            relErrDeg = err * 180 / Math.PI;
            doRel = true;
          } else if (timeUp) {
            relErrDeg = err === null ? 999 : err * 180 / Math.PI;   // 안전 타임아웃: 그래도 접선 방향 그대로
            doRel = true;
          }
          if (doRel) {
            var tdir = relAng + Math.PI / 2;           // 접선(회전 관성) 방향 그대로
            ironballThrow(st, a, o, ib, tdir, Math.round(relErrDeg * 100) / 100, a.ibExtra);
          } else {
            a.ibPrevErr = err;
          }
        }
      }
      if (a.ibState === 'held') {
        ironballGeom(a, ib);
        ironballChainHeld(a, ib);
        return;
      }
    }

    if (a.ibState === 'fly') {
      a.ibFlyT += dt;
      var dr = Math.max(0, 1 - ib.throwDrag * dt);
      a.ibBvx *= dr; a.ibBvy *= dr;
      var sp = len2(a.ibBvx, a.ibBvy) || 1;
      var ux = a.ibBvx / sp, uy = a.ibBvy / sp;
      var sub = 3, landed = 0;
      for (var q = 0; q < sub && !landed; q++) {
        a.ibBallX += a.ibBvx * dt / sub; a.ibBallY += a.ibBvy * dt / sub;
        // ⚫ v23.5.2 ENTRY GUARD: while the ball is still coming in from outside
        // the mat (ibEntered === false) there is NO wall-stop test; the moment
        // its centre is fully inside (br < x/y < W/H - br) the flag flips and
        // every later sub-step uses the normal wall stop.
        if (!a.ibEntered) {
          if (a.ibBallX > br && a.ibBallX < W - br && a.ibBallY > br && a.ibBallY < H - br) a.ibEntered = true;
        } else {
          // a wall stops the ball dead — no bounce
          if (a.ibBallX <= br) { a.ibBallX = br; landed = 2; }
          else if (a.ibBallX >= W - br) { a.ibBallX = W - br; landed = 2; }
          if (!landed) {
            if (a.ibBallY <= br) { a.ibBallY = br; landed = 2; }
            else if (a.ibBallY >= H - br) { a.ibBallY = H - br; landed = 2; }
          }
        }
        // v2: 일반 적·클론 세포를 만나도 멈추지 않는다 — 보스(o.boss)만 막는다 (landed = 1)
        if (!landed) landed = ironballProbeHit(st, a, o, ib, ux, uy, sp);
      }
      // v2: 불도저 캐리 — 맞은 적은 철구 진행 방향 그대로 벽까지 함께 밀려난다
      if (!landed) ironballCarryTick(st, a, ib, ux, uy, sp);
      if (!landed && a.ibFlyT >= ib.throwMax) landed = 3;
      if (landed) {
        // ⚫ v23.5.2 SAFETY: a stop outside the mat (a timeout ball that never
        // entered, landed = 3) would sit beyond the wall where its owner can
        // never reach it — pull the rest position back inside the wall rim so
        // it always stays pickable. (Wall stops already sit exactly on br.)
        if (a.ibBallX < br) a.ibBallX = br; else if (a.ibBallX > W - br) a.ibBallX = W - br;
        if (a.ibBallY < br) a.ibBallY = br; else if (a.ibBallY > H - br) a.ibBallY = H - br;
        a.ibState = 'rest';
        a.ibBvx = 0; a.ibBvy = 0; a.ibWait = 0;
        // v2: 철구가 멈추면 캐리 중인 적도 그 자리에서 멈춘다 (벽 반동 없음)
        for (var ci = 0; ci < a.ibCarry.length; ci++) {
          var cv = a.ibCarry[ci];
          cv.ibPvx = 0; cv.ibPvy = 0; cv.ibPvK = 0;
        }
        a.ibCarry.length = 0;
        pushEv(st, { k: 'ibland', x: a.ibBallX, y: a.ibBallY, s: a.side, hit: landed,
                     a: Math.atan2(uy, ux), n: a.ibHitSet.length, d: 0 });
      }
      a.ibPx = a.x; a.ibPy = a.y;
      ironballChainFollow(a, ib);
      return;
    }

    // 'rest' — disarmed (WEAPON OUT): gauge locked at 0 %, no basic blow, and
    // v3: NO chase. No steering toward the ball, no homing — but the WEAPON OUT
    // speed buff stays: the body keeps its OWN heading and travels at
    // base x chaseBoost (x1.20, 54 → 64.8 u/s) while disarmed (stunned frames
    // keep the stun's own damping). It only gets the ball back by luck: the
    // moment its body touches the resting ball (contact radius d ≤ body r +
    // ball r + pickupPad) it picks it up → turn 1 (0 %) again. If nobody ever
    // touches it, it stays disarmed.
    // v23.3.2 — CHAIN CONTACT: the resting chain (a.ibChain, the node list the
    // page paints) counts as the weapon too. Touching ANY link segment i-1 → i
    // within body r + pickupPad + chainR is the same pickup as touching the ball.
    a.ult = 0;
    a.ibWait += dt;
    var dx = a.ibBallX - a.x, dy = a.ibBallY - a.y;
    var d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
    if (!(a.stunT > 0)) {
      var vs = len2(a.vx, a.vy);
      if (vs > 0.5) {
        var want = a.base * ib.chaseBoost * (a.spdJit || 1);
        var bf = want / vs;
        a.vx *= bf; a.vy *= bf;            // direction = its own travel, magnitude = x1.20
      }
    }
    var chainTouch = false;
    if (d > a.r + br + ib.pickupPad && a.ibChain && a.ibChain.length >= 4) {
      var chn = a.ibChain, cn = chn.length >> 1;
      var cr = a.r + ib.pickupPad + ib.chainR, cr2 = cr * cr;
      for (var csi = 1; csi < cn; csi++) {
        var sg = segHit(a.x, a.y, chn[(csi - 1) * 2], chn[(csi - 1) * 2 + 1], chn[csi * 2], chn[csi * 2 + 1]);
        if (sg.d2 <= cr2) { chainTouch = true; break; }
      }
    }
    if (d <= a.r + br + ib.pickupPad || chainTouch) {
      // ⚫ v23.4.0: a.ibUltDmg (HIT GROW) survives the pickup — no reset here.
      a.ibState = 'held'; a.ibStage = 0; a.ibRot = 0; a.ult = 0;
      a.ibEntered = true;                        // v23.5.2: back in hand → next throw re-judges at launch
      a.ibReady = false; a.ibReadyT = 0; a.ibPrevErr = null; a.ibExtra = 0; a.ibHitSet = []; a.ibCarry = [];
      a.ibAng = Math.atan2(dy, dx); a.ibPrev = a.ibAng;
      a.ibPicks++;
      a.ibHist.length = 0;
      pushEv(st, { k: 'ibpick', x: a.ibBallX, y: a.ibBallY, s: a.side, d: 0 });
      ironballGeom(a, ib);
      ironballChainHeld(a, ib);
      return;
    }
    a.ibPx = a.x; a.ibPy = a.y;
    ironballChainFollow(a, ib);
  }

  function fireTick(st, a, o, dt) {
    var ch = a.ch;
    // 🧹 v17 — 2v2: a downed shooter fires nothing
    if (st.fighters.length > 2 && !(a.hp > 0)) return;
    if (a.stunT > 0) return;                   // 🥊 stunned by the boxer's uppercut
    if (a.pin && !(a.webT > 0)) return;                         // ⛓️ held by the hook's grab
    a.fireT += dt;
    // fire interval shrinks with every shot and never reaches zero
    var iv = ch.interval / (1 + (ch.rateGain || 0) * a.shots);
    if (a.fireT < iv) return;
    a.fireT = 0;
    a.shots++;
    var dx = o.x - a.x, dy = o.y - a.y;
    var dist = len2(dx, dy) || 1;
    var lead = 0.6 * dist / ch.bSpeed;
    var tx = o.x + o.vx * lead - a.x, ty = o.y + o.vy * lead - a.y;
    var ang = Math.atan2(ty, tx) + (st.rng() - 0.5) * 0.16;
    a.aim = ang;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var bx = a.x + ux * (a.r + 1.2), by = a.y + uy * (a.r + 1.2);
    st.bullets.push({
      x: bx, y: by, vx: ux * ch.bSpeed + a.vx * 0.12, vy: uy * ch.bSpeed + a.vy * 0.12,
      r: ch.bR, life: ch.bLife, side: a.side, ch: ch, flash: 0
    });
    pushEv(st, { k: 'shoot', x: bx, y: by, s: a.side, d: 0, a: ang });
  }

  function bulletsStep(st, dt) {
    var keep = [];
    for (var i = 0; i < st.bullets.length; i++) {
      var bl = st.bullets[i];
      // ⏳ CHRONOS — a hostile bolt runs on its owner's time scale
      var bdt = dt * ((st.b[bl.side] && st.b[bl.side].ts) || 1);
      bl.x += bl.vx * bdt; bl.y += bl.vy * bdt;
      bl.life -= bdt;
      var dead = bl.life <= 0;
      var e3 = 0;
      if (bl.x < e3 + bl.r || bl.x > W - e3 - bl.r || bl.y < e3 + bl.r || bl.y > H - e3 - bl.r) dead = true;
      if (!dead) {
        var atk = st.b[bl.side];
        // 🧹 v17 — 2v2: a downed shooter's bolt is gone (no flight, no damage)
        if (st.fighters.length > 2 && !(atk && atk.hp > 0)) dead = true;
        var blF = st.fighters, blList = [], blI;
        if (blF.length === 2) { if (blF[1 - bl.side]) blList.push(blF[1 - bl.side]); }
        else { for (blI = 0; blI < blF.length; blI++) if (blF[blI].team !== atk.team) blList.push(blF[blI]); }
        for (blI = 0; blI < blList.length && !dead; blI++) {
          var o = blList[blI];
          if (!o) continue;
          if (o.id === 'clone') {
            // a clone enemy is only cells: the bolt hits whichever cell it meets
            var cs = cloneCells(st, o.side);
            for (var ci = 0; ci < cs.length; ci++) {
              var cc = cs[ci];
              var cdx = cc.x - bl.x, cdy = cc.y - bl.y;
              var crr = bl.r + cc.r;
              if (cdx * cdx + cdy * cdy < crr * crr) {
                hurtCell(st, cc, bl.ch.bDmg * STATS.globalDmg * atk.pw, bl.x, bl.y, bl.side, 'shooter');
                growHit(atk);                    // v23.5.0 HIT GROW: 볼트 적중 → MEGA LASER 상승
                dead = true;
                break;
              }
            }
          } else {
            var dx = o.x - bl.x, dy = o.y - bl.y;
            var rr = bl.r + o.r;
            if ((isPyrBody(o) ? (pyrDistToTri(bl.x, bl.y, o) < bl.r) : (dx * dx + dy * dy < rr * rr)) && !ghosted(o)) {
              var d = len2(dx, dy) || 1;
              hurt(st, atk, o, bl.ch.bDmg, bl.x, bl.y, 'bullet', false);
              growHit(atk);                      // v23.5.0 HIT GROW: 볼트 적중 → MEGA LASER 상승
              shove(o, (dx / d) * 3.5, (dy / d) * 3.5);
              dead = true;
            }
          }
        }
      }
      if (!dead) keep.push(bl);
    }
    st.bullets = keep;
  }

  /* ------------------------------------------------------------ ULTIMATES
     One gauge per fighter, 0 → 100 %, filled by the fight itself: a small
     passive drip, a share of every point of damage it lands and of every point
     it takes. At 100 % the character's own ultimate casts, the gauge empties,
     and it starts filling again — so a fight of this length sees one or two
     of them per side.

     Every ultimate is ONE mechanic with the same rules for both sides and no
     knowledge of who the opponent is:
       blade   — the weapon itself becomes colossal for the cast and ONE blow
                 (sword / hammer / spear) or a fast flurry (dagger) lands
       contact — the ram flies faster, bites on a short cooldown, and spends
                 itself after N contacts (speedy)
       beam    — a telegraphed straight beam the whole width of the arena that
                 PIERCES: every body on its line is struck (shooter)
       swarm   — every cell swells, speeds up and bites harder (clone)
       aura    — an expanding spike ring that eats bolts and bites (thorn)
     ------------------------------------------------------------------------ */
  function chargeUlt(st, side, amt) {
    var b = st.b[side];
    if (!b || b.hp <= 0 || !(amt > 0)) return;
    // 🥊 the boxer's ultimate is a 2.0 s cooldown, not a gauge: damage never
    // feeds it (see ultStep's weave branch)
    if (b.ch && b.ch.ultKind === 'weave') return;
    // ⛓️ the HOOK's ANCHOR SLAM is a 4.5 s cooldown too (2026-12-18) — a pure
    // clock, never the damage gauge (see ultStep's grab branch)
    if (b.ch && b.ch.ultKind === 'grab' && (b.ch.ultCd || 0) > 0) return;
    // 🎲 GAMBLER — a pure betting gauge: chip throws are the ONLY source, so
    // damage dealt / taken (and every other caller) never charges it
    if (b.ch && b.ch.ultKind === 'dice') return;
    // ⚫ IRONBALL — the gauge IS its rotation counter (20 % a turn): the damage
    // channels never feed it, so every other caller is refused here
    if (b.ch && b.ch.ultKind === 'ironball') return;
    // 🥚 EGG (v23.7.2) — 표준 게이지 채널(피해를 준/받은 양)에 단계별 진화 배율을
    // 곱한다: 알(1단계)은 evoCharge1, 뱀(2단계)은 evoCharge2 — 뱀 구간의 게이지를
    // 따로 늦춰 용 각성이 21~22초에 오게 한다. 3단계(용)에 도달하면 게이지는 max 로 비활성.
    if (b.ch && b.ch.egg && b.eggStage < 3) {
      var evoEgg = b.ch.egg;
      var evoMul = (b.eggStage === 2) ? evoEgg.evoCharge2 : evoEgg.evoCharge1;
      amt *= (evoMul === undefined ? 1 : evoMul);
    }
    if (b.ultAct > 0) return;               // nothing banks during a cast
    if (b.ult >= 1) return;
    // 🪐 SATURN v14 — the ULT SPD multiplier is gone: every fighter, SATURN
    // included, banks the plain x1.00 amount
    b.ult = Math.min(1, b.ult + amt);
  }

  function endUlt(st, a) {
    if (!a.ultOn) return;
    a.ultOn = false;
    var ch = a.ch;
    if (a.ultHeld) releaseUlt(a);        // a cast cut short still leaves moving
    a.ultAct = 0; a.ultT = 0; a.ultLen = 0; a.ultR = 0; a.ultDone = false;
    a.barrier = false;
    a.ultBack = undefined; a.ultSmash = false; a.ultAimLock = undefined;
    a.ultDashOn = false;
    // 🧛 PIERCING BLOOD leaves nothing behind but the bar it spent: the cast
    // is one thin jet poured for as long as the blood buys, so there is no hold
    // to release and nothing to keep draining
    a.ultPaid = 0;
    a.ultFireOn = false; a.ultTickT = 0; a.ultBeamDur = 0;
    a.stabbed = false;                                 // ⚔️ SELF IMPALE's one frame
    a.ultPinX = undefined; a.ultPinY = undefined;      // 🧛 the feet are free again
    if (a.id === 'sword') a.wep.angVel = (ch.omega || 0) * (a.jit || 1);
    // DAGGERS come back to the spin their landed blows have EARNED, not to the
    // rested omega — restoring the base here would wipe a whole match's wind-up
    // the moment a SPINNING SLASH ends (sign kept, as everywhere else).
    if (a.id === 'dagger') a.wep.angVel = (a.wep.angVel >= 0 ? 1 : -1) * (ch.omega || 0) * spinGrow(a) * (a.jit || 1);
    if (a.id === 'spear') a.wep.angVel = (ch.omega || 0) * (a.jit || 1);
    if (a.id === 'hammer') a.wep.angVel = (ch.omega || 0) * (a.jit || 1);
    if (a.id === 'vampire') a.wep.angVel = (ch.omega || 0) * (a.jit || 1);
    if (a.id === 'clone') { a.r = ch.r; a.surge = false; }
    if (ch.ultKind === 'grab') hookGrabEnd(st, a);
    // 🐂 EL TORO! — the bull leaves the floor with the cast
    if (ch.ultKind === 'toro') {
      a.toroOn = false; a.toroFire = 0; a.toroDodgeT = -1; a.toroDodgeOff = 0;
    }
    // ♜ CROSS SLAM — the landing books end with the cast (no walls left)
    if (ch.ultKind === 'crossslam') {
      a.rkLift = 0; a.rkSlam = false;
    }
    // 🪐 SINGULARITY — the well closes and the sand sphere comes back
    if (ch.ultKind === 'gravity') {
      a.satPull = 0; a.satBurst = 0; a.satGravOn = false;
    }
    // ⏳ TIME FREEZE — the field closes with the cast (chronosScales reads
    // ultOn false on the next step: every body is back on x1.00 time)
    if (ch.ultKind === 'timefreeze') { a.ts = 1; a._tf = false; }
    // 🎲 DICE ROLL — the active window is over: every chip that did not hit
    // goes back to the 0-damage bouncing state (size / speed / homing undone)
    if (ch.ultKind === 'dice' && a.diceOn) diceEnd(st, a);
    pushEv(st, { k: 'ultend', x: a.x, y: a.y, s: a.side, c: a.id, d: 0 });
  }

  function ultBegin(st, a, o) {
    var ch = a.ch;
    a.ult = 0; a.ultAct = ch.ultDur; a.ultT = 0; a.ultDone = false; a.ultOn = true;
    // every cast gets its own number: a clone cell remembers the cast it was
    // last cut by (cc.ultCut), so EXCALIBUR cuts each cell once per cast and
    // a new cast starts with a clean slate (see wepHit)
    a.ultHits = 0; a.ultTick = 0; a.ultR = 0; a.ultLen = ch.len || 0;
    // 🧛 PIERCING BLOOD — the price is paid at the cast frame, out of the
    // vampire's own bar (20 % of what it holds, never the last 1 HP). The scythe
    // stays in its hand: the stream is blood, not a blade, but the fighter is
    // still the fighter while it gathers. Since v5 the price also sets how LONG
    // the cast runs: the fire phase is `ultDurPerHp` seconds per HP spent, so
    // the whole cast is wind-up + that pour.
    if (ch.ultKind === 'blood') {
      payBlood(st, a);
      a.ultBeamDur = bloodBeamDur(ch, a.ultPaid || 0);
      a.ultAct = (ch.ultWind || 0) + a.ultBeamDur;
      a.ultFireOn = false;
      a.ultTickT = 0;
      // 🧛 the feet are SET for the whole cast (charge + pour) — see bloodBeamStep
      a.ultPinX = a.x; a.ultPinY = a.y;
    }
    a.ultCast = (a.ultCast || 0) + 1;
    a.ultAim = undefined;
    a.ultAimLock = undefined;
    a.ultBack = undefined; a.ultSmash = false; a.ultDashOn = false;
    // ⚔️ SELF IMPALE — the cast is its own body: no aim, no gauge banked, and
    // the one price is paid inside the plunge (selfStabStep), so the cast opens
    // with just its clock and its planted feet
    if (ch.ultKind === 'selfstab') a.stabbed = false;
    // 💣 DETONATE — the last blast's books clear here, so the card reads the
    // stack standing on the foe during the click (see the page's liveStat)
    if (ch.ultKind === 'detonate') { a.blastN = 0; a.blastD = 0; }
    // 🎲 DICE ROLL — the face is rolled ONCE on the cast frame with the shared
    // deterministic PRNG (1..6); the activation itself opens after `ultWind`
    if (ch.ultKind === 'dice') {
      // v23.5.0 HIT GROW — JACKPOT (face 6) chance a.jackP starts at 1/6 and
      // climbs with every landed chip (growHit, capped at jackpotMax). One
      // uniform draw: [0, jackP) -> 6; the rest is split EVENLY over 1..5.
      var jpP = (a.jackP === undefined || !(a.jackP > 0)) ? (1 / 6) : Math.min(1, a.jackP);
      var jr = st.rng();
      if (jr < jpP) a.diceVal = 6;
      else a.diceVal = 1 + Math.min(4, Math.floor((jr - jpP) / (1 - jpP) * 5));
      a.diceOn = false;
      a.diceHit = 0;
    }
    // 🐂 EL TORO! — the gamble is rolled ONCE on the cast frame with the shared
    // deterministic PRNG (10 % self-hit); any swing still in the air is dropped
    if (ch.ultKind === 'toro') {
      a.toroFail = st.rng() < (ch.toroSelfPct === undefined ? 0.10 : ch.toroSelfPct);
      a.toroOn = false; a.toroFire = 0; a.toroHit = false; a.toroGraze = false;
      a.toroDodgeT = -1; a.toroDodgeOff = 0; a.toroDist = 0; a.toroLen = 0;
      a.toroAim = aimAt(a, o, 0);
      a.swT = -1;
    }
    // ♜ CROSS SLAM — a fresh cast: any dash in the air and any dash wind-up
    // are dropped, the rise book starts at 0 and the impact has not paid yet.
    // rkAxis / rkSign are NOT touched (the cast is in place).
    if (ch.ultKind === 'crossslam') {
      a.rkDashOn = false; a.rkDashHits = []; a.rkRecover = 0; a.rkWindT = 0;
      a.rkLift = 0; a.rkSlam = false;
    }
    st.ultN[a.side]++;
    st.ultAt[a.side].push(st.t);
    // the cast itself is the one instant the page gets a name to flash
    // (cast: 1 tells the cast-start apart from the damage event of the same kind)
    pushEv(st, { k: 'ult', x: a.x, y: a.y, s: a.side, c: a.id, d: ch.ultDur, cast: 1 });
    // ⚓ ANCHOR SLAM fires INSTANT (v5, ultWind 0): the line is cut AND the
    // whole length is PAID on the cast frame itself — no ready beat, no aim
    // line, no 0→L drive: hookCutLine cuts it, hookSlamHit lands every body on
    // it right here (0-frame instant hit), and the cast then holds the 후딜.
    if (ch.ultKind === 'grab' && !((ch.ultWind || 0) > 0)) {
      hookCutLine(st, a, o);
      hookSlamHit(st, a, o, ch);
    }
    // CRIMSON THRUST — the spin stops the instant the cast starts: the lance is
    // about to snap onto the opponent's line, so no free rotation may fight it
    if (ch.ultKind === 'blade' && ch.ultOnce && ch.ultAlign) a.wep.angVel = 0;
    if (ch.ultKind === 'contact') {
      // OVERDRIVE leaves in the opponent's direction: the burst is a charge,
      // not a lap of the arena
      var u = aimAt(a, o, 0);
      var want = a.base * a.spdBoost * ch.ultSpeed;
      a.vx = Math.cos(u) * want; a.vy = Math.sin(u) * want;
    }
    if (ch.ultKind === 'swarm') {
      a.surge = true;
      frenzyHeal(st, a);          // the swarm's pool gains its share (see CHARS)
    }
    // SPIKE BARRIER exists from the cast frame: no wind-up, no planted feet,
    // no motion — the ring is simply up around a thorn that keeps moving.
    if (ch.ultKind === 'aura') a.barrier = true;
    // a cast with a wind-up opens PLANTED — the charge happens on set feet
    // (🪐 GRAVITY PULL is the exception: the saturn keeps walking through it)
    if ((ch.ultWind || 0) > 0 && ch.ultKind !== 'gravity') holdUlt(a);
    // 🥊 WEAVE DASH — the evasive step: mode and line are cut on the cast frame
    // (far → toward the opponent, stopping short; close → perpendicular to the
    // side with more room from the walls), and the velocity is set here so the
    // dash moves on the very next frame. `ultCdT` restarts now: the next cast
    // is exactly `ultCd` seconds after this one (it keeps counting during it).
    if (ch.ultKind === 'weave') {
      a.ultCdT = ch.ultCd || 2.0;
      a.bxDodged = false;
      var wn = clawNear(st, a, o);
      var wtx = wn ? wn.x : (o ? o.x : a.x + 1);
      var wty = wn ? wn.y : (o ? o.y : a.y);
      var wdx = wtx - a.x, wdy = wty - a.y;
      var wdist = len2(wdx, wdy) || 1;
      var wr = a.r + (wn ? wn.r : (o ? o.r : 4.6));
      var wdur = ch.ultDur || 0.18;
      var wmax = a.base * (ch.ultSpeed || 1) * wdur;
      var wang = Math.atan2(wdy, wdx);
      var wlen = wmax, wmode = 0;
      if (wdist > wr * (ch.ultFarK === undefined ? 2.0 : ch.ultFarK)) {
        // FAR — close the gap down the line, stopping a body's width short
        wmode = 1;
        wlen = Math.min(wmax, Math.max(0, wdist - wr - 1.6), weaveRoom(a, wang));
      } else {
        // CLOSE — step off the line: perpendicular, to whichever side leaves
        // more room from the walls (inside first), then nearer the middle,
        // and a fixed seat sign on an exact tie
        wmode = 2;
        var s1 = wang + Math.PI * 0.5, s2 = wang - Math.PI * 0.5;
        var r1 = weaveRoom(a, s1), r2 = weaveRoom(a, s2);
        var l1x = a.x + Math.cos(s1) * Math.min(wmax, r1), l1y = a.y + Math.sin(s1) * Math.min(wmax, r1);
        var l2x = a.x + Math.cos(s2) * Math.min(wmax, r2), l2y = a.y + Math.sin(s2) * Math.min(wmax, r2);
        var d1 = len2(l1x - W * 0.5, l1y - H * 0.5), d2 = len2(l2x - W * 0.5, l2y - H * 0.5);
        var pick1;
        if (Math.abs(r1 - r2) > wmax * 0.25) pick1 = r1 > r2;
        else if (Math.abs(d1 - d2) > 0.5) pick1 = d1 < d2;
        else pick1 = a.side === 0;
        wang = pick1 ? s1 : s2;
        wlen = Math.min(wmax, pick1 ? r1 : r2);
      }
      a.wvA = wang;
      a.wvMode = wmode;
      a.wvSpd = wdur > 0 ? wlen / wdur : 0;
      a.vx = Math.cos(wang) * a.wvSpd;
      a.vy = Math.sin(wang) * a.wvSpd;
      pushEv(st, { k: 'weave', x: a.x, y: a.y, s: a.side, c: 'boxer',
                   a: wang, m: wmode, d: wlen, dur: wdur });
    }
  }

  /* ---------------------------------------------------------- cast hold
     An ultimate with a wind-up (ultWind > 0: EXCALIBUR, THUNDER SMASH,
     CRIMSON THRUST, MEGA LASER) plants the caster where it stands for the whole
     charge. The body's ordinary velocity is parked here, clampSpeed's min-speed
     floor is bypassed while the hold lasts, and releaseUlt() hands the exact
     motion back the instant the strike phase begins — so a charge reads as the
     fighter setting its feet to swing, not as a drift that keeps sliding while
     the weapon winds up. The knock channel (kvx/kvy) is a separate one and is
     NOT parked: a blow that lands during a charge still throws the body. */
  function holdUlt(a) {
    a.ultHoldVx = a.vx; a.ultHoldVy = a.vy;
    a.ultHoldSpd = len2(a.vx, a.vy);
    a.ultHeld = true;
    a.vx = 0; a.vy = 0;
  }

  function releaseUlt(a) {
    a.ultHeld = false;
    var hx = a.ultHoldVx || 0, hy = a.ultHoldVy || 0;
    var hs = len2(hx, hy);
    if (!(hs > 0)) {                       // parked from a standstill: leave along the weapon
      var wa = a.wep ? a.wep.ang : (a.ang || 0);
      hx = Math.cos(wa); hy = Math.sin(wa); hs = 1;
    }
    // never hand back less than the clamp's own floor, so the release cannot
    // read as a slow-down on the very frame the strike begins
    var sp = a.ultHoldSpd > 0 ? a.ultHoldSpd : a.base;
    var lo = a.base * 0.86;
    if (sp < lo) sp = lo;
    a.vx = hx / hs * sp;
    a.vy = hy / hs * sp;
  }

  function aimAt(a, o, lead) {
    var dx = o.x - a.x + (o.vx || 0) * (lead || 0);
    var dy = o.y - a.y + (o.vy || 0) * (lead || 0);
    return Math.atan2(dy, dx);
  }

  // distance from a point to the ray a + u*t with t >= 0
  function rayDist(px, py, ax, ay, ux, uy) {
    var dx = px - ax, dy = py - ay;
    var t = dx * ux + dy * uy;
    if (t < 0) t = 0;
    var cx = ax + ux * t, cy = ay + uy * t;
    return { d: len2(px - cx, py - cy), t: t };
  }

  function ultStep(st, a, o, dt) {
    var ch = a.ch;
    if (!ch.ultDur) return;
    // ⛓️ a body in the hook's hold runs nothing of its own while it is being
    // thrown: its feet, its weapon and its cast all belong to the throw
    if (a.pin && !(a.webT > 0)) { if (a.ultHeld) releaseUlt(a); return; }
    if (a.hp <= 0) {
      if (a.ultHeld) releaseUlt(a);
      if (ch.ultKind === 'grab') hookGrabEnd(st, a);
      if (ch.ultKind === 'crossslam') { a.rkLift = 0; a.rkSlam = false; }
      if (ch.ultKind === 'gravity') { a.satPull = 0; a.satBurst = 0; a.satGravOn = false; }
      return;
    }
    // 🎲 DICE ROLL — the gauge is pure betting: NO passive fill here (the only
    // source is chipTick's +chipGain a throw). The cast runs the roll for
    // `ultWind` and then arms every chip on the floor for the active window.
    if (ch.ultKind === 'dice') {
      if (a.ultAct <= 0) {
        if (a.ult >= 1 && !(a.stunT > 0 && a.rookStunT > 0)) { ultBegin(st, a, o); }   // v23.6.9: only a ROOK CROSS SLAM stun holds the cast
        return;
      }
      a.ultT += dt;
      a.ultAct = Math.max(0, a.ultAct - dt);
      var diceWind = ch.ultWind || 0;
      if (!a.diceOn && a.ultT >= diceWind) {
        a.diceOn = true;
        diceArmAll(st, a);
        pushEv(st, { k: 'dice', x: a.x, y: a.y, s: a.side, c: 'gambler',
                     v: a.diceVal, d: Math.max(0, ch.ultDur - diceWind) });
      }
      if (a.ultAct <= 0) endUlt(st, a);
      return;
    }
    // ⛓️ ANCHOR SLAM — A 4.5 s COOLDOWN SKILL (2026-12-18, the user:
    // 「사슬 필살기 쿨은 좀 짧게 하고 싶어 스타일리쉬 하게」 → 「한 4-5초?」).
    // Exactly the boxer's rule (see the weave branch below): `ult` is not a
    // damage gauge any more but the clock's own fill (chargeUlt skips a grab),
    // and the cast fires the instant the clock runs out — cast-to-cast every
    // `ultCd` 4.5 s, the 0.80 s cast counting inside that period, so the chain
    // drops 3-5 times a round.
    if (ch.ultKind === 'grab' && (ch.ultCd || 0) > 0) {
      if (a.ultCdT === undefined || a.ultCdT < 0) a.ultCdT = ch.ultCd;
      if (a.ultAct <= 0) {
        a.ultCdT = Math.max(0, a.ultCdT - dt);
        a.ult = clamp(1 - a.ultCdT / ch.ultCd, 0, 1);
        if (a.ultCdT <= 1e-9 && !(a.stunT > 0 && a.rookStunT > 0)) {   // v23.6.9: only a ROOK stun holds the cast
          a.ultCdT = ch.ultCd; a.ult = 0;
          ultBegin(st, a, o);
        }
        return;
      }
      // the clock keeps counting through the cast, so the next slam is exactly
      // `ultCd` after this one (the same read the weave dash uses)
      a.ultT += dt;
      a.ultCdT = Math.max(0, a.ultCdT - dt);
      a.ultAct = Math.max(0, a.ultAct - dt);
      hookGrabStep(st, a, o, dt, a.ultT, ch.ultWind || 0);
      if (a.ultAct <= 0) endUlt(st, a);
      return;
    }
    // 🥊 WEAVE DASH — a pure cooldown skill: its `ult` (0..1) is the 2.0 s
    // clock the card reads, never the damage gauge (chargeUlt skips a weave).
    if (ch.ultKind === 'weave') {
      if (a.ultCdT === undefined || a.ultCdT < 0) a.ultCdT = ch.ultCd || 2.0;
      if (a.ultAct <= 0) {
        a.ultCdT = Math.max(0, a.ultCdT - dt);
        a.ult = clamp(1 - a.ultCdT / (ch.ultCd || 2.0), 0, 1);
        if (a.ultCdT <= 1e-9 && !(a.stunT > 0 && a.rookStunT > 0)) {   // v23.6.9: only a ROOK stun holds the cast
          a.ultCdT = ch.ultCd || 2.0; a.ult = 0;
          ultBegin(st, a, o);
        }
        return;
      }
      // the dash owns the body for its whole length: the line is re-asserted
      // every frame so no collision can bend it (weave is a straight step).
      // The cooldown keeps counting during the cast, so casts land exactly
      // every `ultCd` seconds (cast-to-cast, not cast-end-to-cast).
      a.ultT += dt;
      a.ultCdT = Math.max(0, a.ultCdT - dt);
      a.ultAct = Math.max(0, a.ultAct - dt);
      a.vx = Math.cos(a.wvA) * a.wvSpd;
      a.vy = Math.sin(a.wvA) * a.wvSpd;
      if (a.ultAct <= 0) {
        endUlt(st, a);
        // the step is over: the boxer keeps its ordinary speed along that line
        a.vx = Math.cos(a.wvA) * a.base;
        a.vy = Math.sin(a.wvA) * a.base;
      }
      return;
    }
    if (a.ultAct <= 0) {
      if (ch.ultKind === 'selfstab' && a.awake) return;
      // v23.6.8/v23.6.9: a body held by a ROOK stun keeps a full gauge (>= 1)
      // and opens the cast on the first frame that stun is over; an IRONBALL /
      // HOOK / BOXER stun (v23.6.7 behaviour restored) does not hold the cast
      if (a.ult >= 1) { if (!(a.stunT > 0 && a.rookStunT > 0)) { ultBegin(st, a, o); } return; }
      a.ult = Math.min(1, a.ult + STATS.ultRate * dt);
      return;
    }
    // ⏳ TIME FREEZE — the 2.00 s field is measured in REAL time: the caster's
    // own 1.40x clock must not eat its own cast, so the cast clock runs on dt / ts
    // (exactly 120 steps of the 60 Hz step whatever the scale). The snap to 0
    // inside 1e-6 s drops the float residue of 120 subtractions of 1/60, so the
    // field closes ON the 120th scaled frame (not one frame later).
    if (ch.ultKind === 'timefreeze') dt = dt / ((a.ts || 1) || 1);
    a.ultT += dt;
    a.ultAct = Math.max(0, a.ultAct - dt);
    if (ch.ultKind === 'timefreeze' && a.ultAct < 1e-6) a.ultAct = 0;
    var t = a.ultT, wind = ch.ultWind || 0;

    // THE CHARGE IS A STANDSTILL — for the whole wind-up the caster stays
    // planted (whatever velocity a bounce or a body contact handed it during
    // this frame is dropped here, after moveBody/collide ran), and the first
    // frame of the strike phase hands back the motion it came in with.
    // 🪐 GRAVITY PULL is exempt from the standstill: the saturn keeps walking
    // through its wind-up and its pull (2026-12-25).
    if (wind > 0) {
      if (t < wind && ch.ultKind !== 'gravity') { a.vx = 0; a.vy = 0; }
      // 🧛 PIERCING BLOOD keeps the hold through the POUR as well: the blood cast
      // is planted for its whole length and bloodBeamStep re-asserts the spot;
      // every other charged cast hands the walk back the frame it strikes.
      // ⚔️ SELF IMPALE holds its feet through the PLUNGE too (selfStabStep hands
      // them back on the frame the blade is buried), never at the end of the
      // wind-up — the point has to go in before the fighter can move.
      // 🐂 EL TORO! — the cape keeps the matador planted while the bull is on
      // its way TO him (2026-12-21 reversal: the bull now comes from the
      // opponent's back wall, so the charge takes the whole line): the walk
      // comes back the frame the bull reaches his place (the graze roll,
      // toroGraze) — the OLÉ! side-step is its own sine offset.
      // ♜ CROSS SLAM keeps its feet for the WHOLE cast (rise, landing and
      // the 0.40 s linger) — endUlt hands the walk back after the landing.
      else if (a.ultHeld && ch.ultKind !== 'blood' && ch.ultKind !== 'selfstab' &&
               ch.ultKind !== 'grab' && ch.ultKind !== 'crossslam') {
        if (ch.ultKind === 'toro' && !a.toroGraze) { a.vx = 0; a.vy = 0; }
        else releaseUlt(a);
      }
    }

    if (ch.ultKind === 'blade') {
      if (a.id === 'dagger') {
        // SPINNING SLASH — a twin-blade vortex that dashes at the opponent and
        // bites on its own fast ultimate cooldown while it lasts
        a.wep.angVel = ch.omega * ch.ultSpin * a.jit;
        var du = aimAt(a, o, 0.05);
        a.vx = Math.cos(du) * ch.speed * ch.ultDash;
        a.vy = Math.sin(du) * ch.speed * ch.ultDash;
        if (a.lt - a.ultTick >= ch.ultCd) {
          a.ultTick = a.lt;
          var ddx = o.x - a.x, ddy = o.y - a.y, dl = len2(ddx, ddy) || 1;
          if (dl <= a.r + o.r + 2.2) {
            hurtBody(st, a, o, daggerUltDmg(a), a.x + ddx / dl * a.r, a.y + ddy / dl * a.r, 'ult');   // v23.5.0: 현재 평타 데미지
            shove(o, ddx / dl * 16, ddy / dl * 16);
          }
        }
      } else if (a.id === 'sword') {
        // ⚔️ EXCALIBUR — half a second of wind-up with the greatsword cocked
        // 90° off the line to the opponent, then EXACTLY half a turn (π)
        // sweeping through that line. One blow; the blade lingers afterwards
        // while the golden crescent is still fading.
        if (t < wind) {
          var sf = wind > 0 ? Math.min(1, t / wind) : 1;
          var se = 1 - (1 - sf) * (1 - sf);                 // ease-out growth
          a.ultLen = ch.len + (ch.ultLen - ch.len) * se;
          a.ultAim = aimAt(a, o, 0.05);                     // tracks while charging
          a.ultBack = normA(a.ultAim - Math.PI * 0.5);      // cocked behind the line
          a.wep.ang = angTo(a.wep.ang, a.ultBack, 16 * dt);
          a.wep.angVel = 0;
        } else {
          a.ultLen = ch.ultLen;
          if (a.ultBack === undefined) a.ultBack = normA(a.wep.ang);
          var swT = ch.ultSweep || 0.42;
          var spn = Math.min(swT, t - wind);
          a.wep.ang = normA(a.ultBack + Math.PI * (spn / swT));   // the π sweep
          a.wep.angVel = spn < swT ? Math.PI / swT : 0;
        }
      } else if (a.id === 'hammer') {
        // 🔨 THUNDER SMASH — the head is drawn back behind the line for the
        // wind-up (the page crackles electric arcs around it), then weapon()
        // hands it the 22 rad/s slam and the blow's own launch impulse.
        if (t < wind) {
          var hf = wind > 0 ? Math.min(1, t / wind) : 1;
          var he = 1 - (1 - hf) * (1 - hf);
          a.ultLen = ch.len + (ch.ultLen - ch.len) * he;
          a.ultAim = aimAt(a, o, 0.05);
          a.ultBack = normA(a.ultAim - 2.2);                // cocked well behind
          a.wep.ang = angTo(a.wep.ang, a.ultBack, 12 * dt);
        } else {
          a.ultLen = ch.ultLen;
          if (!a.ultSmash) {
            a.ultSmash = true;
            pushEv(st, { k: 'ultstrike', x: a.x, y: a.y, s: a.side, c: a.id, d: 0 });
          }
        }
      } else if (a.id === 'spear') {
        // 🔱 CRIMSON THRUST — spin stops, lance snaps onto the opponent's line
        // in ultAlign seconds, KEEPS TRACKING that line until ultLock (0.42 s),
        // then holds the last 0.08 s still as a lock-on gleam and lunges.
        var lockT = Math.min(ch.ultLock === undefined ? wind : ch.ultLock, wind);
        if (t < wind) {
          var pf = Math.min(1, t / Math.min(ch.ultAlign || 0.12, wind));
          a.ultLen = ch.len + (ch.ultLen - ch.len) * (0.25 + 0.75 * pf);
          a.wep.angVel = 0;
          if (t < (ch.ultAlign || 0.12)) {
            a.ultAim = aimAt(a, o, 0.08);                   // aiming, not locked yet
            a.wep.ang = angTo(a.wep.ang, a.ultAim, 30 * dt);
          } else if (t < lockT) {
            // STILL TRACKING — the line follows the opponent's walk with a
            // short lead, so a sidestep during the charge cannot leave it
            a.ultAim = aimAt(a, o, 0.08);
            a.wep.ang = angTo(a.wep.ang, a.ultAim, 22 * dt);
          } else {
            // FINAL LOCK — the line is cut once, where the lunge will actually
            // meet the opponent (their flight time as the lead), and stays cut
            // for the gleam; a last-frame re-aim is what makes the thrust read
            if (a.ultAimLock === undefined) {
              var tl = len2(o.x - a.x, o.y - a.y) / Math.max(1, ch.speed * (ch.ultDash || 1));
              a.ultAimLock = aimAt(a, o, Math.min(0.40, tl));
            }
            a.ultAim = a.ultAimLock;
            a.wep.ang = angTo(a.wep.ang, a.ultAim, 14 * dt);  // settled: the gleam
          }
          if (!a.ultSmash && t >= lockT) {
            a.ultSmash = true;
            pushEv(st, { k: 'ultlock', x: a.x, y: a.y, s: a.side, c: a.id, d: 0 });
          }
        } else {
          a.ultLen = ch.ultLen;
          var su = a.ultAim === undefined ? aimAt(a, o, 0) : a.ultAim;
          a.wep.ang = su;                                   // locked line, no drift
          a.wep.angVel = 0;
          a.vx = Math.cos(su) * ch.speed * ch.ultDash;
          a.vy = Math.sin(su) * ch.speed * ch.ultDash;
          // THE LINE LEAVES — one event at the first frame of the dash, so the
          // page can cut the crimson streak from exactly where the ghost began
          if (!a.ultDashOn) {
            a.ultDashOn = true;
            pushEv(st, { k: 'ultdash', x: a.x, y: a.y, s: a.side, c: a.id, a: su, d: 0 });
          }
        }
      } else if (t < wind) {
        // wind-up: the weapon grows into its ultimate shape
        var f = wind > 0 ? t / wind : 1;
        a.ultLen = ch.len + (ch.ultLen - ch.len) * f;
        if (a.id === 'sword') a.wep.angVel = 2.2 * a.jit;
        if (a.id === 'spear') a.ultAim = aimAt(a, o, 0.10);
      } else {
        a.ultLen = ch.ultLen;
        if (a.id === 'sword') a.wep.angVel = 17 * a.jit;   // the great sweep
        if (a.id === 'spear') {
          // CRIMSON THRUST — locked at the end of the wind-up, then a straight
          // supersonic line across the floor
          var su = a.ultAim === undefined ? aimAt(a, o, 0) : a.ultAim;
          a.vx = Math.cos(su) * ch.speed * ch.ultDash;
          a.vy = Math.sin(su) * ch.speed * ch.ultDash;
        }
      }
    } else if (ch.ultKind === 'blood') {
      // 🧛 PIERCING BLOOD — the charge and the one ray live in bloodBeamStep();
      // the cast is its own kind, not a blade
      bloodBeamStep(st, a, o, dt, t, wind);
    } else if (ch.ultKind === 'selfstab') {
      // ⚔️ SELF IMPALE — the raise, the plunge and the price (selfStabStep)
      selfStabStep(st, a, o, dt, t, wind);
    } else if (ch.ultKind === 'grab') {
      // ⛓️ WALL SLAM — the hook's flight and the throw to the wall
      hookGrabStep(st, a, o, dt, t, wind);
    } else if (ch.ultKind === 'detonate') {
      // 💣 DETONATE — the remote is clicked on the cast frame (`ultWind` of
      // planted anticipation, the page's own clock and voice), and the frame
      // after it every stuck pack goes off together. Packs still in flight are
      // not stuck: they land and wait for the next cast.
      if (t >= wind && !a.ultDone) {
        a.ultDone = true;
        detonateAll(st, a, o);
      }
    } else if (ch.ultKind === 'contact') {
      // OVERDRIVE — the ram holds its burst speed and slowly bears down on the
      // opponent (the bounce itself decides where it actually goes)
      var sv = len2(a.vx, a.vy) || 1;
      var ux = a.vx / sv, uy = a.vy / sv;
      var ex = o.x - a.x, ey = o.y - a.y, el = len2(ex, ey) || 1;
      ux = ux * 0.97 + (ex / el) * 0.03;
      uy = uy * 0.97 + (ey / el) * 0.03;
      var un = len2(ux, uy) || 1;
      var want = a.base * a.spdBoost * ch.ultSpeed;
      a.vx = (ux / un) * want; a.vy = (uy / un) * want;
    } else if (ch.ultKind === 'beam') {
      if (t < wind) {
        a.ultAim = aimAt(a, o, 0.30 * (wind - t));
      } else if (!a.ultDone) {
        a.ultDone = true;
        // v23.5.0 — the laser's blow is the LIVE MEGA LASER (a.shUltDmg, seated
        // at ultDmg and raised by every bullet hit through growHit).
        var shUD = (a.shUltDmg === undefined ? ch.ultDmg : a.shUltDmg);
        var bu = a.ultAim === undefined ? aimAt(a, o, 0) : a.ultAim;
        var bux = Math.cos(bu), buy = Math.sin(bu);
        var ray = rayDist(o.x, o.y, a.x, a.y, bux, buy);
        pushEv(st, { k: 'beam', x: a.x, y: a.y, s: a.side, c: a.id, a: bu, d: ray.d, t: ray.t });
        // PIERCE — the laser is a RAY, not a bolt: it does not stop at the
        // first body it meets. Every living enemy body whose circle the line
        // crosses takes the same full blow in the same frame, so a swarm loses
        // the cells standing in the beam (several at once) while a lone
        // fighter is still hit exactly as before. `o` may itself be one of
        // those bodies (a clone's body-slot cell) — it is listed once.
        var lnBodies = [o];
        // ♟️ v20 — 2v2 / FREE-FOR-ALL: every living hostile body on the line
        foePushAll(st, a, o, lnBodies);
        for (var lnI = 0; lnI < st.clones.length; lnI++) {
          var lnC = st.clones[lnI];
          if (lnC.team !== a.team && !lnC.dead && lnC.hp > 0) lnBodies.push(lnC);
        }
        for (var lnJ = 0; lnJ < lnBodies.length; lnJ++) {
          var lnB = lnBodies[lnJ];
          if (!lnB || lnB.dead || !(lnB.hp > 0)) continue;
          var lnR = lnB === o ? ray : rayDist(lnB.x, lnB.y, a.x, a.y, bux, buy);
          if (isPyrBody(lnB) ? (segBodyDist(lnB, a.x, a.y, a.x + bux * 200, a.y + buy * 200).d <= STATS.ultBeam) : (lnR.d <= lnB.r + STATS.ultBeam)) {
            var lnX = a.x + bux * lnR.t, lnY = a.y + buy * lnR.t;
            // a cell is a cell: the blow books through hurtCell, exactly as the
            // two bodies' own damage does (a daughter carries no `id`, so it
            // must not go through hurtBody — that would book it as a main body)
            var lnCell = !!(lnB.ch && lnB.ch.id === 'clone');
            if (lnCell) {
              var lnAmt = shUD * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw);
              if (hurtCell(st, lnB, lnAmt, lnX, lnY, a.side, 'ult', a.id)) {
                shove(lnB, bux * 24, buy * 24);
              }
            } else {
              hurtBody(st, a, lnB, shUD, lnX, lnY, 'ult');
              shove(lnB, bux * 24, buy * 24);
            }
            // ♟️ v20 — 2v2: a reflected blow (THORN) can down the shooter
            // mid-beam; a dead attacker stops the rest of the line.
            if (st.fighters.length > 2 && !(a.hp > 0)) break;
          }
        }
      }
    } else if (ch.ultKind === 'aura') {
      // SPIKE BARRIER — no cast motion, no standing bite, no bolt eating: the
      // whole ultimate is the one-shot reflect shield (see `barrier` in
      // hurt()). The ring is only the shield's own silhouette, so it opens
      // over a fifth of a second and closes with the cast's last frames.
      var g = Math.min(1, t / 0.22);
      var fade = a.ultAct < 0.30 ? Math.max(0.15, a.ultAct / 0.30) : 1;
      a.ultR = ch.ultR * g * fade;
    } else if (ch.ultKind === 'claw') {
      // 🐾 TOXIC BURST — FERAL POUNCE. The charge is the usual planted 0.50 s
      // (the cut-in covers it), the aim keeps tracking until the last wind
      // frame, then the body is a GHOST down that locked line at ultDash x its
      // own speed (ultPierce) and the wall ends the cast (ultWallStop). The
      // first enemy body on the line — the fighter or a swarm cell — takes
      // `ultDmg`, and since 2026-12-13 the bite SPENDS nothing: it leaves
      // `ultAddStacks` fresh stacks on top of the venom already standing there,
      // so the burst feeds the DoT instead of cashing it in.
      if (t < wind) {
        // the pounce is aimed at the nearest enemy BODY — the fighter or the
        // swarm cell standing closest (2026-12-13: a leader that wandered off
        // no longer drags the aim away from the daughters on top of us). For a
        // single opponent this is the body it always aimed at.
        var pk = clawPick(st, a, o);
        if (!pk) {
          var cn = clawNear(st, a, o);
          pk = cn ? { t: cn } : null;
        }
        a.ultAim = aimAt(a, pk ? pk.t : o, 0.05);
        a.ultLen = 0;
      } else {
        if (!a.ultDashOn) {
          a.ultDashOn = true;
          pushEv(st, { k: 'ultstrike', x: a.x, y: a.y, s: a.side, c: 'claw', d: 0 });
        }
        if (a.ultAim === undefined) a.ultAim = aimAt(a, o, 0);
        a.ang = a.ultAim; a.wep.ang = a.ultAim;
        if (!a.ultDone) {
          var cu = a.ultAim;
          a.vx = Math.cos(cu) * ch.speed * ch.ultDash;
          a.vy = Math.sin(cu) * ch.speed * ch.ultDash;
          // the first enemy body the pounce reaches (the opponent, or one of
          // the swarm's cells — the same rule for both sides of a mirror), and
          // the NEAREST one when several are inside the strike ring
          var cBodies = [o];
          for (var cbI = 0; cbI < st.clones.length; cbI++) {
            var cbC = st.clones[cbI];
            if (cbC.team !== a.team && !cbC.dead && cbC.hp > 0) cBodies.push(cbC);
          }
          var got = null, gd = 0;
          for (var cbJ = 0; cbJ < cBodies.length; cbJ++) {
            var cbB = cBodies[cbJ];
            if (!cbB || cbB.dead || !(cbB.hp > 0)) continue;
            if (ghosted(cbB)) continue;        // 🥊 the pounce passes through the weave
            var gl = len2(cbB.x - a.x, cbB.y - a.y);
            if (gl <= a.r + cbB.r + 3.0 && (!got || gl < gd)) { got = cbB; gd = gl; }
          }
          if (got) {
            var vv = (got && got.side !== undefined) ? got.side : (1 - a.side);
            var bx = got.x, by = got.y;
            if (got.id === 'clone') {
              hurtCell(st, got, ch.ultDmg * STATS.globalDmg * a.pw, bx, by, a.side, 'ult', 'claw');
            } else {
              hurt(st, a, got, ch.ultDmg, bx, by, 'ult', false);
            }
            // the bite ADDS venom (no stack is spent any more): ultAddStacks
            // fresh ones ON THE BODY IT BIT, on top of whatever already stands
            // there
            addVenomBody(st, got, ch.ultAddStacks || 4, a);
            var vn = syncVenom(st, vv) ? st.venom[vv].n : 0;
            pushEv(st, { k: 'venom', x: bx, y: by, s: a.side, v: vv, n: vn,
                         d: ch.ultAddStacks || 4, force: 1 });
            shove(got, Math.cos(cu) * (ch.ultKnock || 0), Math.sin(cu) * (ch.ultKnock || 0));
            a.ultDone = true;
            a.ultAct = Math.min(a.ultAct, ch.ultLinger || 0.22);
          }
        } else {
          // the burst is spent: the pounce only coasts out its own linger
          a.vx *= 0.94; a.vy *= 0.94;
        }
      }
    } else if (ch.ultKind === 'toro') {
      // 🐂 EL TORO! — the planted 0.50 s wind-up, the release and the bull's
      // charge (toroStep: the OLÉ! graze, the one horn blow, the far wall)
      toroStep(st, a, o, dt, t, wind);
    } else if (ch.ultKind === 'crossslam') {
      // ♜ CROSS SLAM — the in-place rise, the landing and the four-arm shockwave
      rookCrossSlamStep(st, a, o, dt, t, wind);
    } else if (ch.ultKind === 'gravity') {
      // 🪐 SINGULARITY — accretion pull, then the supernova burst
      satGravityStep(st, a, o, dt, t, wind);
    } else if (ch.ultKind === 'timefreeze') {
      // ⏳ TIME FREEZE — the field IS the cast clock: chronosScales() reads
      // ultOn + ultAct > 0 and runs the caster at `ultFast` 1.40, every
      // living hostile body and its projectiles at `ultSlow` 0.30 for the
      // whole 2.00 s. No wind-up and no blow of its own — the caster's two
      // hands (sped to 1.40x) do the damage. The cast ends at ultAct 0.
    }
    if (a.ultAct <= 0) endUlt(st, a);
  }

  /* ================================================================== 🥚 EGG
     The 21st fighter (v23.7.0 official integration).
     Every entry point answers on its first line for a body that is not an egg,
     so the 20-character roster runs the identical build.

       STAGE 1 · EGG    — no weapon, no attack, pinned at its spawn spot
         (x = eggSx, y = eggSy; velocity, knock, gravity and hop never move it).
         Super armor: superArmor()/knockImmune()/the fixed collider refuse
         stun, pull, grab, launch and knockback; hurt() still takes the blows.
         The standard ultimate gauge (passive ultRate + damage dealt/taken via
         chargeUlt) fills, scaled by the current stage's multiplier: evoCharge1
         on stage 1 (hatch) and evoCharge2 on stage 2 (awakening); at 100 % it
         evolves to the next stage.
       STAGE 2 · SNAKE  — ordinary elastic mover. The head contact bites for
         ATK x 1.0 raw and adds 1 poison stack (contact()). Each stack is its
         own DoT: it lasts poisonDur seconds and every poisonTick the victim
         takes stacks x ATK x poisonMul. A landed bite raises ATK by hitGrow.
         v23.7.8: every stack on a body keeps its own clock and expires in
         time AFTER the snake evolves or is KO'd (eggPoisonSweep in step /
         stepN — not inside eggTick's stage-2 branch any more).
       STAGE 3 · DRAGON — ordinary elastic mover. Fire breath toward the foe
         every breathTick seconds, ONLY while a valid hostile body is within
         breathRange (+ its r; + breathExitPad exit hysteresis once burning —
         v23.7.7, b.eggBreathOn): in the forward cone (breathRange / breathArc)
         the target takes ATK x breathMul, and every landed breath raises ATK
         by breathGrow. The gauge stays at max (inactive).
     ------------------------------------------------------------------------ */
  function eggEnsure(a) {
    if (a.eggInit) return;
    var ch = a.ch, e = ch.egg || {};
    a.eggInit = true;
    if (!(a.eggStage >= 1)) a.eggStage = 1;
    if (a.eggSx === undefined) { a.eggSx = a.x; a.eggSy = a.y; }
    if (!(a.eggAtk > 0)) a.eggAtk = e.baseAtk || 0;
    a.eggDeal = [0, 0, 0, 0];
    a.eggTime = [0, 0, 0, 0];
    a.eggTrail = [];
    a.eggEvo1T = -1; a.eggEvo2T = -1; a.eggHpLossEgg = 0;
    a.eggBreathT = 0; a.eggAim = 0; a.eggBreathOn = false;
    a.eggBiteN = 0; a.eggBreathN = 0; a.eggBreathHit = 0; a.eggPoisonN = 0;
  }

  // one poison stack list sitting on the VICTIM (each stack its own clock)
  function eggAddPoison(a, ent, k) {
    if (!ent || ent.dead || !(ent.hp > 0)) return 0;
    var e = a.ch.egg || {};
    var dur = e.poisonDur === undefined ? 4.0 : e.poisonDur;
    if (!ent.eggPois) ent.eggPois = { stacks: [], n: 0, t: 0, src: a.side };
    if (ent.eggPois.src !== a.side) { ent.eggPois.stacks.length = 0; ent.eggPois.t = 0; ent.eggPois.src = a.side; }
    for (var i = 0; i < k; i++) ent.eggPois.stacks.push({ t: dur });
    ent.eggPois.n = ent.eggPois.stacks.length;
    return ent.eggPois.n;
  }

  // one poison tick on one victim: direct status damage (like the roster's venom,
  // it is not a strike — no barrier spend, no thorn reflect, no hit-stop)
  function eggDeal(st, a, ent, raw, kind, stacks) {
    if (!ent || ent.dead || !(ent.hp > 0)) return 0;
    if (ent.barrier) return 0;
    var d = raw * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw) * dmgScale(st);
    if (ent.ch && ent.ch.frail) d *= ent.ch.frail;
    if (!(d > 0) || !isFinite(d)) return 0;
    var hp0 = ent.hp;
    ent.hp -= d;
    ent.flash = Math.max(ent.flash || 0, 0.45);
    if (ent.hp <= 0) {
      if (ent.id === 'clone') { pushEv(st, { k: 'pop', x: ent.x, y: ent.y, s: ent.side, d: 0 }); ent.hp = Math.min(ent.hp, 0); }
    }
    chargeUlt(st, a.side, d * STATS.ultGain);
    chargeUlt(st, ent.side, d * STATS.ultTake);
    var booked = Math.max(0, hp0 - Math.max(0, ent.hp));
    pushEv(st, { k: kind, x: ent.x, y: ent.y, d: d, s: a.side, v: ent.side, c: 'egg', n: stacks || 0 });
    return booked;
  }

  function eggPoisonOn(st, a, ent, dt) {
    if (!ent || ent.dead || !(ent.hp > 0)) return 0;
    var p = ent.eggPois;
    if (!p || !p.stacks || !p.stacks.length) return 0;
    if (p.src !== a.side) return 0;
    var e = a.ch.egg || {}, i;
    for (i = p.stacks.length - 1; i >= 0; i--) {
      p.stacks[i].t -= dt;
      if (p.stacks[i].t <= 0) p.stacks.splice(i, 1);
    }
    p.n = p.stacks.length;
    if (!p.n) return 0;
    var tick = e.poisonTick === undefined ? 0.5 : e.poisonTick;
    p.t += dt;
    var dealt = 0, guard = 0;
    while (p.t + 1e-9 >= tick && guard < 8) {
      p.t -= tick; guard++;
      var raw = p.n * a.eggAtk * (e.poisonMul || 0);
      if (raw > 0 && isFinite(raw)) {
        var b = eggDeal(st, a, ent, raw, 'eggpoison', p.n);
        dealt += b;
        if (b > 0) a.eggPoisonN = (a.eggPoisonN || 0) + 1;
      }
    }
    return dealt;
  }

  // 🥚 v23.7.8 — 독 스택 정리: 이 독 스택을 걸고 있는 몸들의 ent.eggPois 를 비운다
  // (side 를 주면 그 side 의 EGG 가 건 스택만). 스택·개수·틱 타이머를 모두 0 으로.
  function eggPoisonClear(st, side) {
    var i, ent, p;
    for (i = 0; i < st.b.length + st.clones.length; i++) {
      ent = i < st.b.length ? st.b[i] : st.clones[i - st.b.length];
      if (!ent || !ent.eggPois) continue;
      p = ent.eggPois;
      if (side !== undefined && p.src !== side) continue;
      p.stacks.length = 0; p.n = 0; p.t = 0;
    }
  }

  // 🥚 v23.7.8 — EGG 독 스택은 '독을 건 뱀'이 아니라 '맞은 몸'에 붙어 스스로의 시계로
  // 만료된다(버그: 예전에는 eggTick stage 2 안에서만 eggPoisonTick 이 돌아서, SNAKE 가
  // DRAGON 으로 진화하거나 KO 되면 stacks 의 t 가 멈추고 n 과 app.js POISON 배지가
  // 판 끝까지 남았다). step()/stepN() 의 venomTick 바로 옆에서 모든 모드(1v1·2v2·FFA·
  // RAID)가 매 스텝 한 번씩 훑는다: st.b 전사 + st.clones 셀 중 eggPois 를 가진 몸마다
  // 출처 EGG(st.b[p.src]) 를 찾아 남은 시간만큼 정상 틱(eggPoisonOn)을 진행하므로
  // DRAGON 진화 후에도 이미 걸린 스택은 남은 4.0 s 를 다 채우고 0 이 되어 깔끔히 사라진다.
  //  · KO 된 EGG: CLAW venom 과 같은 관례 — 죽은 독니는 물지 않는다(도트 킬 방지).
  //    남은 스택은 같은 스텝에 즉시 정리한다(배지 잔상 0; 0 피해로 시간만 흘려 보내는
  //    '빈 독 배지'도 남기지 않는다).
  //  · 맞은 몸이 이미 죽었으면 스택만 치운다(배지 조건 vb.hp > 0 와 무관하게 상태 정돈).
  //  · 출처 EGG 의 local clock(a.ts)을 그대로 쓴다 — 예전 eggTick 호출의 dt 배율과 동일.
  function eggPoisonSweep(st, dt) {
    var i, ent, p, src, nb = st.b.length, nc = st.clones.length;
    for (i = 0; i < nb + nc; i++) {
      ent = i < nb ? st.b[i] : st.clones[i - nb];
      if (!ent || !ent.eggPois) continue;
      p = ent.eggPois;
      if (!p.stacks || !p.stacks.length) { p.n = 0; continue; }
      if (ent.dead || !(ent.hp > 0)) { p.stacks.length = 0; p.n = 0; p.t = 0; continue; }
      src = st.b[p.src];
      if (!src || !src.ch || src.ch.id !== 'egg' || !(src.hp > 0)) { p.stacks.length = 0; p.n = 0; p.t = 0; continue; }
      var got = eggPoisonOn(st, src, ent, dt * (src.ts || 1));
      if (got > 0 && src.eggDeal) src.eggDeal[2] += got;   // 독 피해 누적은 예전 eggPoisonTick 과 같은 자리(eggDeal[2])
    }
  }

  // 🐉 v23.7.7 — 브레스 사거리 감지(커리쉴: 「브레스는 상시말고 범위에 들어올때만 쏘자」).
  // 발사 게이트는 eggBreathTick 이 실제로 맞힐 수 있는 적 집합 — 상대 o, 2v2/FFA 의
  // 다른 편 팀 전사, 적 CLONE 셀, RAID 보스 — 중 하나라도 중심 거리
  // d <= breathRange + pad + 그 몸의 r 안에 있으면 true. 이 거리식은 eggInCone()
  // 의 적중 거리 판정(d <= range + v.r)과 정확히 같은 식이고, pad 는 발사 중일
  // 때만 붙는 짧은 exit 히스테리시스(breathExitPad)다. ghosted(복서 회피)처럼
  // eggBreathHitOne 이 0 을 돌려주는 대상은 게이트에서도 제외한다.
  function eggBreathNear(a, v, lim) {
    if (!v || v === a || v.dead || !(v.hp > 0) || ghosted(v)) return false;
    var rr = lim + (v.r || 0), dx = v.x - a.x, dy = v.y - a.y;
    return dx * dx + dy * dy <= rr * rr;
  }

  function eggBreathInRange(st, a, o, range, pad) {
    var lim = range + (pad || 0), i, v;
    if (eggBreathNear(a, o, lim)) return true;
    if (st.fighters.length > 2) {
      for (i = 0; i < st.fighters.length; i++) {
        v = st.fighters[i];
        if (v === a || v === o || v.team === a.team) continue;
        if (eggBreathNear(a, v, lim)) return true;
      }
    }
    for (i = 0; i < st.clones.length; i++) {
      v = st.clones[i];
      if (v === o || v.side === a.side) continue;
      if (eggBreathNear(a, v, lim)) return true;
    }
    return false;
  }

  // forward cone test for the dragon's breath: the target's CENTRE angle within
  // breathArc and its centre distance within breathRange + target.r
  function eggInCone(a, v, range, arc) {
    var dx = v.x - a.x, dy = v.y - a.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > range + v.r) return false;
    var da = Math.atan2(dy, dx) - a.eggAim;
    while (da > Math.PI) da -= TAU;
    while (da < -Math.PI) da += TAU;
    if (Math.abs(da) <= arc) return true;
    if (d > 1e-6) {
      // a wide body can still dip into the cone with its rim
      var edge = Math.asin(Math.min(1, v.r / d));
      if (Math.abs(da) <= arc + edge) return true;
    }
    return false;
  }

  function eggBreathHitOne(st, a, v, raw, aim) {
    if (!v || v.dead || !(v.hp > 0) || ghosted(v)) return 0;
    var e = a.ch.egg || {};
    var hx = v.x - Math.cos(aim) * Math.min(v.r * 0.5, 2.4);
    var hy = v.y - Math.sin(aim) * Math.min(v.r * 0.5, 2.4);
    var hp0 = v.hp;
    if (v.id === 'clone') {
      hurtCell(st, v, raw * STATS.globalDmg * (a.pw === undefined ? 1 : a.pw), hx, hy, a.side, 'eggbreath', 'egg');
    } else {
      hurt(st, a, v, raw, hx, hy, 'eggbreath', false);
    }
    var booked = Math.max(0, hp0 - Math.max(0, v.hp));
    if (a.eggDeal) a.eggDeal[3] += booked;
    // 🐉 v23.7.5 — 타격감: 적중 틱마다 뱀파이어 PIERCING BLOOD(bloodTick)처럼
    // aim 방향으로 밀어내는 방향성 shove(경직/넉백)와 미세 카메라 흔들림
    // (st.shake)을 준다. 피해가 실제로 들어간 틱(booked > 0 — 배리어·고스트는
    // 0)만 — shove 는 knockImmune(슈퍼아머·돌진 등)을 스스로 거른다.
    var bshove = e.breathShove === undefined ? 0 : e.breathShove;
    if (booked > 0 && bshove > 0) {
      shove(v, Math.cos(aim) * bshove, Math.sin(aim) * bshove);
      var bshake = e.breathShake === undefined ? 0 : e.breathShake;
      if (bshake > 0) st.shake = Math.min(1.2, st.shake + bshake);
    }
    a.eggAtk += (e.breathGrow || 0);
    a.eggBreathHit = (a.eggBreathHit || 0) + 1;
    return booked;
  }

  function eggBreathTick(st, a, o, dt) {
    var e = a.ch.egg || {};
    var period = e.breathTick === undefined ? 0.08 : e.breathTick;
    a.eggBreathT += dt;
    if (a.eggBreathT + 1e-9 < period) return;
    var guard = 0;
    while (a.eggBreathT + 1e-9 >= period && guard < 6) { a.eggBreathT -= period; guard++; }
    if (a.eggBreathT > period) a.eggBreathT = 0;
    var raw = a.eggAtk * (e.breathMul || 0);
    if (!(raw > 0) || !isFinite(raw)) return;
    var range = e.breathRange === undefined ? 26 : e.breathRange;
    var arc = e.breathArc === undefined ? 0.50 : e.breathArc;
    var aim = a.eggAim, i, did = 0;
    a.eggBreathN = (a.eggBreathN || 0) + 1;
    if (o && eggInCone(a, o, range, arc)) did += eggBreathHitOne(st, a, o, raw, aim);
    if (st.fighters.length > 2) {
      for (i = 0; i < st.fighters.length; i++) {
        var f = st.fighters[i];
        if (f === a || f === o || f.team === a.team || !(f.hp > 0)) continue;
        if (eggInCone(a, f, range, arc)) did += eggBreathHitOne(st, a, f, raw, aim);
      }
    }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.side === a.side || c === o || c.dead || !(c.hp > 0)) continue;
      if (eggInCone(a, c, range, arc)) did += eggBreathHitOne(st, a, c, raw, aim);
    }
    return did;
  }

  function eggTrailPush(a) {
    if (!a.eggTrail) a.eggTrail = [];
    var tr = a.eggTrail;
    var n = tr.length;
    if (n < 2) { tr.push(a.x, a.y); return; }
    var lx = tr[n - 2], ly = tr[n - 1];
    var dx = a.x - lx, dy = a.y - ly;
    if (dx * dx + dy * dy > 0.25) {
      tr.push(a.x, a.y);
      if (tr.length > 96) tr.splice(0, tr.length - 96);
    }
  }

  function eggEvolve(st, a, o, to) {
    var e = a.ch.egg || {};
    a.eggStage = to;
    if (to === 2) {
      a.eggEvo1T = st.t;
      a.eggHpLossEgg = Math.max(0, a.maxHp - Math.max(0, a.hp));
      a.ult = 0;
      var ang = o ? Math.atan2(o.y - a.y, o.x - a.x) : 0;
      a.vx = Math.cos(ang) * a.base; a.vy = Math.sin(ang) * a.base;
      a.kvx = 0; a.kvy = 0; a.kHold = 0;
      // seed the trail behind the head so the 4-part body starts coiled on the egg spot
      a.eggTrail = [];
      for (var i = 15; i >= 0; i--) a.eggTrail.push(a.eggSx - Math.cos(ang) * i * 0.6, a.eggSy - Math.sin(ang) * i * 0.6);
      a.eggTrail.push(a.eggSx, a.eggSy);
    } else if (to === 3) {
      a.eggEvo2T = st.t;
      a.ult = 1;
      a.eggTrail.push(a.x, a.y);
      a.eggBreathT = (e.breathTick === undefined ? 0.08 : e.breathTick);   // breathe on the hatch frame
    }
    pushEv(st, { k: 'eggevo', x: a.x, y: a.y, s: a.side, c: 'egg', stage: to, d: 0 });
  }

  function eggTick(st, a, o, dt) {
    var ch = a.ch;
    if (!ch || ch.id !== 'egg') return;
    if (!(a.hp > 0)) return;
    eggEnsure(a);
    var e = ch.egg || {};
    var stage = a.eggStage || 1;
    // v23.7.2 — 단계별 진화 게이지 배율: 알은 evoCharge1, 뱀은 evoCharge2
    var evo = (stage === 2) ? (e.evoCharge2 === undefined ? 1 : e.evoCharge2)
                            : (e.evoCharge1 === undefined ? 1 : e.evoCharge1);
    if (stage === 1) {
      // pinned at spawn: no movement, no speed, no knockback, super armor
      a.x = a.eggSx; a.y = a.eggSy;
      a.vx = 0; a.vy = 0; a.kvx = 0; a.kvy = 0; a.kHold = 0;
      a.stunT = 0; a.rookStunT = 0;
      a.eggTime[1] += dt;
      if (a.ult < 1) a.ult = Math.min(1, a.ult + STATS.ultRate * dt * evo);
      if (a.ult >= 1) eggEvolve(st, a, o, 2);
      return;
    }
    if (o) a.eggAim = Math.atan2(o.y - a.y, o.x - a.x);
    eggTrailPush(a);
    if (stage === 2) {
      a.eggTime[2] += dt;
      if (a.ult < 1) a.ult = Math.min(1, a.ult + STATS.ultRate * dt * evo);
      // 🥚 v23.7.8 — 독 틱은 여기(stage 2)가 아니라 eggPoisonSweep 이 step/stepN 에서 진행한다
      if (a.ult >= 1) eggEvolve(st, a, o, 3);
      return;
    }
    if (stage === 3) {
      a.eggTime[3] += dt;
      a.ult = 1;                                     // gauge max / inactive
      // 🐉 v23.7.7 — 상시 분사 → 사거리 안에 유효 타깃이 들어와 있을 때만 발사.
      //   재진입 문턱 = breathRange + 대상 r (적중 판정과 같은 식)
      //   발사 중 이탈 문턱 = + breathExitPad (1.5 u) — 경계 1프레임 깜빡임 방지
      var brange = e.breathRange === undefined ? 26 : e.breathRange;
      var bpad = a.eggBreathOn ? (e.breathExitPad === undefined ? 0 : e.breathExitPad) : 0;
      if (eggBreathInRange(st, a, o, brange, bpad)) {
        a.eggBreathOn = true;
        eggBreathTick(st, a, o, dt);
      } else {
        a.eggBreathOn = false;
        // 타이머 안전 정리: 범위 밖에서는 타이머가 흐르지 않는다(발사 중 이탈하면 남은
        // 시간 그대로 멈춤 → 재진입 때 남은 만큼만 기다려 같은 리듬). 꽉 찬 타이머
        // (용 부화 프레임에 범위 밖이었던 경우)만 버려서 재진입 즉발을 막는다.
        var bper = e.breathTick === undefined ? 0.08 : e.breathTick;
        if (!(a.eggBreathT >= 0) || a.eggBreathT >= bper) a.eggBreathT = 0;
      }
    }
  }

  /* ------------------------------------------------------------------ step */

  /* ============================================================ 2v2 STEP ====
     The SAME 1v1 orchestration (same functions, same call list, same order
     inside a block, same 1/60 s step), looped over st.fighters (4) instead of
     the two seats. Every fighter fights `foeOf(st, a)` — the nearest living
     hostile body — with its unchanged 1v1 skill code; a team mate is never a
     target and only bounces off it (collideTeam: STATS.teamRest, no damage).
     st.order rotates the first word through all four fighters, one per step. */
  // 🧹 v17 — 2v2 KO CLEANUP. A downed fighter leaves nothing behind: the step
  // its hp reaches 0 its cast ends (endUlt closes the barrier, the bull, the
  // CROSS SLAM, the SATURN well, the dice window and any grab hold), its dash
  // and weave flags drop, its velocity is zeroed (it no longer drifts or
  // bounces) and everything it owns on the floor — shooter bolts, C4 packs,
  // gambler chips — is removed. 1v1 never calls this: the match ends on the
  // same step as the KO.
  function koClear2(st, a) {
    if (a.koCleared) return;
    a.koCleared = true;
    if (a.ultOn) endUlt(st, a);
    a.ultAct = 0; a.ultT = 0; a.ultHeld = false; a.ultFireOn = false; a.ultDashOn = false;
    a.ultPaid = 0; a.ultBeamDur = 0; a.ultTickT = 0; a.stabbed = false;
    a.barrier = false;
    a.toroOn = false; a.toroFire = 0;
    a.rkDashOn = false; a.rkWindT = 0; a.rkLift = 0; a.rkSlam = false;
    a.satRingOn = false; a.satRingHot = 0; a.satRingT = 0; a.satGravOn = false;
    a.satPull = 0; a.satBurst = 0;
    a.surge = false; a.awake = false; a.diceOn = false;
    a.wvMode = 0;
    a.eggBreathOn = false; a.eggBreathT = 0;   // 🐉 v23.7.7 — a downed dragon stops breathing
    if (a.ch && a.ch.id === 'egg') eggPoisonClear(st, a.side);   // 🥚 v23.7.8 — a downed snake's poison is cleared at once
    // ⚫ IRONBALL — a downed fighter's ball stops where it is (no more blows)
    if (a.id === 'ironball') { a.ibState = 'rest'; a.ibBvx = 0; a.ibBvy = 0; a.ibStage = 0; a.ult = 0;
      a.ibReady = false; a.ibReadyT = 0; a.ibPrevErr = null;
      if (a.ibCarry) { for (var kc = 0; kc < a.ibCarry.length; kc++) { a.ibCarry[kc].ibPvx = 0; a.ibCarry[kc].ibPvy = 0; } a.ibCarry.length = 0; }
      a.ibHitSet = []; a.ibCarry = []; }
    a.pin = false; a.pinBy = -1;
    a.stunT = 0; a.rookStunT = 0;
    a.vx = 0; a.vy = 0; a.kvx = 0; a.kvy = 0; a.kHold = 0;
    // the poison stacks standing on the downed body go with it (no aura, no pill)
    if (a.venom) { a.venom.stacks.length = 0; a.venom.n = 0; }
    if (st.venom && st.venom[a.side]) { st.venom[a.side].n = 0; st.venom[a.side].acc = 0; st.venom[a.side].stacks = a.venom ? a.venom.stacks : []; }
    if (a.hkVic) hookGrabEnd(st, a);
    for (var i = st.bullets.length - 1; i >= 0; i--) if (st.bullets[i].side === a.side) st.bullets.splice(i, 1);
    for (var j = st.bombs.length - 1; j >= 0; j--) if (st.bombs[j].side === a.side) st.bombs.splice(j, 1);
    for (var k = st.chips.length - 1; k >= 0; k--) if (st.chips[k].side === a.side) st.chips.splice(k, 1);
  }

  function step2(st, dt) { stepN(st, dt, false); }

  function stepN(st, dt, multi) {
    if (st.over) return;
    if (dt === undefined) dt = DT;
    st.t += dt;
    var F = st.fighters, N = F.length, i, j, k, a, o;
    // ⏳ CHRONOS — the local clocks: b.lt += dt x b.ts (1.00 for everyone
    // unless a TIME FREEZE is up — see chronosScales)
    chronosScales(st);
    for (i = 0; i < N; i++) { if (F[i]) F[i].lt += dt * (F[i].ts || 1); }
    if (multi) promoteAllMulti(st);
    st.order = (st.order + 1) % N;
    var start = st.order;
    // 🧹 v17 — 2v2: a downed body no longer walks, drifts or bounces
    for (i = 0; i < N; i++) if (F[i].hp > 0) moveBody(st, F[i], dt * (F[i].ts || 1));
    for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
      var A0 = F[i], B0 = F[j];
      if (!(A0.hp > 0) || !(B0.hp > 0)) continue;
      if (A0.team === B0.team) collideTeam(st, A0, B0, dt);
      else collide(st, A0, B0, dt);
    }
    if (multi) { cleanupDeadMulti(st); if (checkMultiEnd(st)) return; }
    for (i = 0; i < N; i++) berserkTick(st, F[i]);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) berserkChase(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) weapon(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) clawTick(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) vampSwing(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) greatSwing(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) hookSwing(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) matSwing(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) rookTick(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) satTick(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) chronosTick(st, a, o, dt * (a.ts || 1)); }
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) ironballTick(st, a, o, dt * (a.ts || 1)); }
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) eggTick(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) bombTick(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) boxerTick(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) chipTick(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (k = 0; k < N; k++) { a = F[(start + k) % N]; o = foeOf(st, a); if (o && (!multi || a.hp > 0)) ultStep(st, a, o, dt * (a.ts || 1)); }
    if (multi) promoteAllMulti(st);
    for (i = 0; i < N; i++) if (F[i].id === 'hook' && (!multi || F[i].hp > 0)) hookChainStep(st, F[i], dt * (F[i].ts || 1));
    for (i = 0; i < N; i++) if (F[i].id === 'matador' && (!multi || F[i].hp > 0)) capeStep(st, F[i], dt * (F[i].ts || 1));
    for (i = 0; i < N; i++) if (F[i].id === 'clone' && (!multi || F[i].hp > 0)) mitosisTick(st, F[i], dt * (F[i].ts || 1));
    for (i = 0; i < N; i++) if (F[i].id === 'shooter' && (!multi || F[i].hp > 0)) { o = foeOf(st, F[i]); if (o) fireTick(st, F[i], o, dt * (F[i].ts || 1)); }
    clonesStep(st, dt);
    bulletsStep(st, dt);
    bombsStep(st, dt);
    chipsStep(st, dt);
    if (multi) promoteAllMulti(st);
    var surgeAny = false;
    for (i = 0; i < N; i++) if (F[i].surge) surgeAny = true;
    var passes = surgeAny ? 14 : 8;
    for (var it = 0; it < passes; it++) {
      for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
        var A1 = F[i], B1 = F[j];
        if (!(A1.hp > 0) || !(B1.hp > 0)) continue;     // 🧹 v17 — 2v2: a downed body is no obstacle
        if (!pierceDash(A1, B1) && !pierceDash(B1, A1) && !ghosted(A1) && !ghosted(B1) && !A1.pin && !B1.pin) separatePair(A1, B1, 0.5, 0.5, 0);
      }
      for (var cj = 0; cj < st.clones.length; cj++) {
        var c2 = st.clones[cj];
        if (multi && (c2.dead || c2.hp <= 0)) continue;
        for (i = 0; i < N; i++) {
          var ec = F[i];
          if (!(ec.hp > 0)) continue;                   // 🧹 v17 — 2v2: a downed body is no obstacle
          if (ec === st.b[c2.side]) continue;           // own body: the cw line below
          if (ec.team === c2.team) {
            // 2v2 leaves a team mate's cells alone; multi keeps them from
            // stacking, exactly like a swarm's own cells
            if (multi && !c2.pin && !ec.pin) separatePair(c2, ec, 0.5, 0.5, STATS.teamRest);
            continue;
          }
          if (!pierceDash(ec, c2) && !ghosted(ec) && !ghosted(c2) && !c2.pin && !ec.pin) separatePair(c2, ec, 0.85, 0.15, 0);
        }
        var cw = onWall(c2) ? 0.15 : 0.92;
        separatePair(c2, st.b[c2.side], cw, 1 - cw, 0);
        for (var ck = cj + 1; ck < st.clones.length; ck++) {
          var e2c = st.clones[ck];
          if (multi && (e2c.dead || e2c.hp <= 0)) continue;
          var cwa = 0.5, cwb = 0.5;
          if (onWall(c2) && !onWall(e2c)) { cwa = 0; cwb = 1; }
          else if (onWall(e2c) && !onWall(c2)) { cwa = 1; cwb = 0; }
          separatePair(c2, e2c, cwa, cwb, 0);
        }
      }
      for (i = 0; i < N; i++) if (!multi || F[i].hp > 0) clampInside(F[i]);
      for (var cm = 0; cm < st.clones.length; cm++) clampInside(st.clones[cm]);
    }
    for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
      var A2 = F[i], B2 = F[j];
      if (!(A2.hp > 0) || !(B2.hp > 0)) continue;     // 🧹 v17 — 2v2: a downed body is no obstacle
      if (!pierceDash(A2, B2) && !pierceDash(B2, A2) && !ghosted(A2) && !ghosted(B2) && !A2.pin && !B2.pin) separatePair(A2, B2, 0.5, 0.5, 0);
    }
    for (i = 0; i < N; i++) if (!multi || F[i].hp > 0) clampInside(F[i]);
    for (i = 0; i < N; i++) if (F[i].ultHeld) { F[i].vx = 0; F[i].vy = 0; }
    if (st.hkHold) hookPinSweep(st);
    venomTick(st, dt);
    eggPoisonSweep(st, dt);   // 🥚 v23.7.8 — EGG 독 스택은 진화·KO 와 무관하게 남은 시간만큼 만료
    if (st.shake > 0) st.shake = Math.max(0, st.shake - dt * 3.5);
    for (i = 0; i < N; i++) {
      var pbf = F[i];
      if (pbf.id === 'clone' && pbf.hp <= 0) promote(st, i);
    }
    // 🧹 v17 — every fighter down for good (a clone with no cell left stays
    // down after promote) drops its leftover effects before the win check
    for (i = 0; i < N; i++) if (!(F[i].hp > 0)) koClear2(st, F[i]);
    if (multi) { checkMultiEnd(st); return; }
    // 2v2 win check (mode layer): a team is out when every body on it is down
    var a0 = teamAlive(st, 0), a1 = teamAlive(st, 1);
    var endKo = (!a0 || !a1), endTime = !endKo && st.t >= STATS.maxTime;
    if (endKo || endTime) {
      for (i = 0; i < N; i++) F[i].pin = false;
      for (var pk = 0; pk < st.clones.length; pk++) st.clones[pk].pin = false;
      st.hkHold = 0;
    }
    if (endKo) {
      st.over = true; st.tEnd = st.t;
      var e0 = teamHp(st, 0), e1 = teamHp(st, 1);
      if (!a0 && !a1) st.winner = e0 > e1 ? 0 : (e1 > e0 ? 1 : (st.rng() < 0.5 ? 0 : 1));
      else st.winner = a0 ? 0 : 1;
      for (i = 0; i < N; i++) if (F[i].team !== st.winner) F[i].hp = Math.min(F[i].hp, 0);
      pushEv(st, { k: 'ko', x: 0, y: 0, s: st.winner, d: 0 });
    } else if (endTime) {
      st.over = true; st.tEnd = st.t;
      var t0 = teamHp(st, 0), t1 = teamHp(st, 1);
      if (t0 > t1 + 0.01) st.winner = 0;
      else if (t1 > t0 + 0.01) st.winner = 1;
      else st.winner = st.rng() < 0.5 ? 0 : 1;
      pushEv(st, { k: 'timeout', x: 0, y: 0, s: st.winner, d: 0 });
    }
    if (st.over) { for (i = 0; i < N; i++) F[i].eggBreathOn = false; eggPoisonClear(st); }   // 🐉 v23.7.7 flame · 🥚 v23.7.8 egg poison die with the match
  }

  function step(st, dt) {
    if (st.over) return;
    if (st.multi) { stepMulti(st, dt); return; }
    if (st.mode === '2v2') { step2(st, dt); return; }
    if (dt === undefined) dt = DT;
    st.t += dt;
    var A = st.b[0], B = st.b[1];
    // ⏳ CHRONOS — the local clocks (see chronosScales)
    chronosScales(st);
    A.lt += dt * (A.ts || 1); B.lt += dt * (B.ts || 1);

    // Both fighters are identical in a mirror match, so whichever one is
    // resolved first in a frame would always win the race for a simultaneous
    // hit. The order alternates every step; neither side owns the first swing.
    st.order = (st.order + 1) & 1;
    var first = st.order === 0 ? A : B;
    var second = st.order === 0 ? B : A;
    moveBody(st, A, dt * (A.ts || 1));
    moveBody(st, B, dt * (B.ts || 1));
    collide(st, A, B, dt);

    // ⚔️ BERSERKER — PASSIVE ② is stamped off the bar first, then its pursuit
    // runs the same frame (a body that just crossed awakeAt already chases)
    berserkTick(st, A);
    berserkTick(st, B);
    berserkChase(st, A, B, dt * (A.ts || 1));
    berserkChase(st, B, A, dt * (B.ts || 1));

    weapon(st, first, second, dt * (first.ts || 1));
    weapon(st, second, first, dt * (second.ts || 1));

    // 🐾 CLAW's own 3-fanged swipe: a ranged ability on the same alternating
    // order as the weapons, so neither seat owns the first cut
    clawTick(st, first, second, dt * (first.ts || 1));
    clawTick(st, second, first, dt * (second.ts || 1));

    // 🧛 the vampire's scythe: a rest pose and one committed swing at a time
    // (the claw's pattern, on the same alternating order)
    vampSwing(st, first, second, dt * (first.ts || 1));
    vampSwing(st, second, first, dt * (second.ts || 1));

    // ⚔️ the berserker's greatsword: the same pattern in a heavier hand
    greatSwing(st, first, second, dt * (first.ts || 1));
    greatSwing(st, second, first, dt * (second.ts || 1));

    // ⛓️ the hook's chain scythe: a rest pose and one committed swing at a
    // time, the vampire's pattern in a chain hand (v2)
    hookSwing(st, first, second, dt * (first.ts || 1));
    hookSwing(st, second, first, dt * (second.ts || 1));

    // 🐂 the matador's muleta: the same committed swing in a cloth hand
    matSwing(st, first, second, dt * (first.ts || 1));
    matSwing(st, second, first, dt * (second.ts || 1));

    // ♜ the rook's axis walk and the aligned ACCEL DASH
    rookTick(st, first, second, dt * (first.ts || 1));
    rookTick(st, second, first, dt * (second.ts || 1));

    // 🪐 the saturn's ring field and its RING SHRED ticks
    satTick(st, first, second, dt * (first.ts || 1));
    satTick(st, second, first, dt * (second.ts || 1));

    // ⏳ the chronos's two clock hands (a no-op for every other fighter)
    chronosTick(st, first, second, dt * (first.ts || 1));
    chronosTick(st, second, first, dt * (second.ts || 1));

    // ⚫ the ironball's hammer throw (a no-op for every other fighter)
    ironballTick(st, first, second, dt * (first.ts || 1));
    ironballTick(st, second, first, dt * (second.ts || 1));

    // 🥚 the egg's evolution gauge / snake poison / dragon breath (no-op for every other fighter)
    eggTick(st, first, second, dt * (first.ts || 1));
    eggTick(st, second, first, dt * (second.ts || 1));

    // 💣 the bomber's throw clock: one C4 pack a `bombCd` (the blaster's
    // fireTick in a heavier hand, on the same alternating order)
    bombTick(st, first, second, dt * (first.ts || 1));
    bombTick(st, second, first, dt * (second.ts || 1));

    // 🥊 the boxer's 4-hit combo: one punch at a time on the alternating order
    boxerTick(st, first, second, dt * (first.ts || 1));
    boxerTick(st, second, first, dt * (second.ts || 1));

    // 🎲 the gambler's chip throw clock: one chip along the spinning arm every
    // `chipCd` (a no-op for every other fighter)
    chipTick(st, first, second, dt * (first.ts || 1));
    chipTick(st, second, first, dt * (second.ts || 1));

    // ULTIMATES — the gauge and whatever cast it is running, one per side
    ultStep(st, A, B, dt * (A.ts || 1));
    ultStep(st, B, A, dt * (B.ts || 1));

    // ⛓️ the hook's chain moves AFTER the frame's swing / grab wrote its own
    // angle, so the fist and the pinned steel are always this frame's numbers
    if (A.id === 'hook') hookChainStep(st, A, dt * (A.ts || 1));
    if (B.id === 'hook') hookChainStep(st, B, dt * (B.ts || 1));

    // 🐂 the matador's cloth moves after the frame's swing / cast wrote its
    // hand angle (fixed step, no rng — the page paints these nodes)
    if (A.id === 'matador') capeStep(st, A, dt * (A.ts || 1));
    if (B.id === 'matador') capeStep(st, B, dt * (B.ts || 1));

    if (A.id === 'clone') mitosisTick(st, A, dt * (A.ts || 1));
    if (B.id === 'clone') mitosisTick(st, B, dt * (B.ts || 1));
    if (A.id === 'shooter') fireTick(st, A, B, dt * (A.ts || 1));
    if (B.id === 'shooter') fireTick(st, B, A, dt * (B.ts || 1));

    clonesStep(st, dt);
    bulletsStep(st, dt);
    bombsStep(st, dt);
    chipsStep(st, dt);

    // a separation push must never leave a circle outside the closing walls,
    // and a wall clamp must never squeeze two circles back together: settle.
    // Six passes, because a compact floor packs both bodies and a clone swarm
    // into a much smaller box than before.
    // a SWARM SURGE moves sixteen cells at once and also swells them, so the
    // settle budget is raised for those frames only — every other frame of
    // every match keeps exactly the eight passes this build was tuned on
    var passes = (A.surge || B.surge) ? 14 : 8;
    for (var it = 0; it < passes; it++) {
      // a lance in its lunge is not separated from its enemy here either: the
      // eight settle passes would shove it off the line just as a collide()
      // would (see pierceDash) — nor is the weaving boxer's ghost
      if (!pierceDash(A, B) && !pierceDash(B, A) && !ghosted(A) && !ghosted(B) && !A.pin && !B.pin) separatePair(A, B, 0.5, 0.5, 0);
      for (var cj = 0; cj < st.clones.length; cj++) {
        var c2 = st.clones[cj];
        var cE = st.b[1 - c2.side];
        // ⛓️ a held body (a fighter or a clone cell in the hook's grab) is
        // placed by the cast, so the settle never fights the throw
        if (!pierceDash(cE, c2) && !ghosted(cE) && !c2.pin && !cE.pin) separatePair(c2, cE, 0.85, 0.15, 0);
        // a clone squeezed between its own body and a wall pushes the BODY out
        var cw = onWall(c2) ? 0.15 : 0.92;
        separatePair(c2, st.b[c2.side], cw, 1 - cw, 0);
        for (var ck = cj + 1; ck < st.clones.length; ck++) {
          // a cell pinned on a wall cannot give way — the wall clamp would hand
          // its half of the push straight back — so the free cell takes the
          // whole correction (same rule collide() uses for the two fighters)
          var e2c = st.clones[ck];
          var cwa = 0.5, cwb = 0.5;
          if (onWall(c2) && !onWall(e2c)) { cwa = 0; cwb = 1; }
          else if (onWall(e2c) && !onWall(c2)) { cwa = 1; cwb = 0; }
          separatePair(c2, e2c, cwa, cwb, 0);
        }
      }
      clampInside(A);
      clampInside(B);
      for (var cm = 0; cm < st.clones.length; cm++) clampInside(st.clones[cm]);
    }
    // the main pair gets the last word in a step: the sixth pass can end on a
    // clone push (or any wall clamp) that re-overlaps the two fighters, and one
    // more separation with nothing after it leaves the step clean.
    if (!pierceDash(A, B) && !pierceDash(B, A) && !ghosted(A) && !ghosted(B) && !A.pin && !B.pin) separatePair(A, B, 0.5, 0.5, 0);
    clampInside(A); clampInside(B);

    // ...and a caster charging its ultimate leaves the step PLANTED: a cell or
    // the opponent that bounced off it during the settle passes took its own
    // reaction, but the charger itself keeps zero ordinary velocity until the
    // strike phase hands its motion back (releaseUlt)
    if (A.ultHeld) { A.vx = 0; A.vy = 0; }
    if (B.ultHeld) { B.vx = 0; B.vy = 0; }

    // ⛓️ the hook's hold never outlives the cast that made it
    if (st.hkHold) hookPinSweep(st);

    // 🐾 the venom on either side drains HP here, after the bodies have settled
    // and before the promotion/win checks below (so a poisoned cell that dies
    // is replaced in this very step)
    venomTick(st, dt);
    eggPoisonSweep(st, dt);   // 🥚 v23.7.8 — EGG 독 스택은 진화·KO 와 무관하게 남은 시간만큼 만료

    if (st.shake > 0) st.shake = Math.max(0, st.shake - dt * 3.5);

    // a clone's body slot never stays empty while a cell is alive: the fight
    // goes on with one cell fewer, and only a side with NO cell left has lost
    for (var ps = 0; ps < 2; ps++) {
      var pb = st.b[ps];
      if (pb.id === 'clone' && pb.hp <= 0) promote(st, ps);
    }

    // ⛓️ a fight that ends inside the hook's hold leaves nobody pinned — on a
    // KO and on the clock alike (a pin can only ever be the hook's own). This
    // runs ONLY on the ending step: a hold in a fight that is still going is
    // the hook's own and is released by hookSlam/hookGrabEnd.
    if ((A.hp <= 0 || B.hp <= 0 || st.t >= STATS.maxTime) && (st.hkHold || A.pin || B.pin)) {
      A.pin = false; B.pin = false;
      for (var pk = 0; pk < st.clones.length; pk++) st.clones[pk].pin = false;
      st.hkHold = 0;
    }
    if (A.hp <= 0 || B.hp <= 0) {
      st.over = true; st.tEnd = st.t;
      var ta = hpTotal(st, 0), tb = hpTotal(st, 1);
      if (A.hp <= 0 && B.hp <= 0) st.winner = ta > tb ? 0 : (tb > ta ? 1 : (st.rng() < 0.5 ? 0 : 1));
      else st.winner = A.hp <= 0 ? 1 : 0;
      if (st.winner === 0) B.hp = Math.min(B.hp, 0); else A.hp = Math.min(A.hp, 0);
      pushEv(st, { k: 'ko', x: 0, y: 0, s: st.winner, d: 0 });
    } else if (st.t >= STATS.maxTime) {
      st.over = true; st.tEnd = st.t;
      var ha = hpTotal(st, 0), hb = hpTotal(st, 1);
      if (ha > hb + 0.01) st.winner = 0;
      else if (hb > ha + 0.01) st.winner = 1;
      else st.winner = st.rng() < 0.5 ? 0 : 1;
      pushEv(st, { k: 'timeout', x: 0, y: 0, s: st.winner, d: 0 });
    }
    if (st.over) { A.eggBreathOn = false; B.eggBreathOn = false; eggPoisonClear(st); }   // 🐉 v23.7.7 flame · 🥚 v23.7.8 egg poison die with the match
  }

  /* ========================================================================
     MULTI — FREE-FOR-ALL (3-6) and team modes (3 vs boss)
     ------------------------------------------------------------------------
     createMulti()/stepMulti() seat N fighters on main's fighters/team
     structure: side is the fighter's own index (0..N-1, so st.b[side] and
     every per-side array keep working), team says who is friendly, and
     foeOf() picks each fighter's nearest living hostile. stepMulti is
     step2's N-fighter loop (stepN with multi=true) plus the bookkeeping a
     match that outlives its first death needs:
       · a fighter is out when its HP pool is gone (a clone: when its last
         cell is gone); the order is recorded in st.elim / st.out
       · the match ends when one TEAM remains (winner = that team's first
         living fighter, winnerTeam = its team), or on the same maxTime
         clock, decided by remaining team HP (st.timeout)
       · dmgMul is the mode-only damage scale (sim.json), booked once in
         hurt()/hurtCell()/biteBody() via dmgScale(); 1v1/2v2 never carry it
     ====================================================================== */
  function fighterAlive(st, b) {
    return !!b && hpTotal(st, b.side) > 0;
  }

  function promoteAllMulti(st) {
    for (var i = 0; i < st.b.length; i++) {
      var b = st.b[i];
      if (b.id === 'clone' && b.hp <= 0) promote(st, b.side);
    }
  }

  // one-time death cleanup + elimination bookkeeping (multi only)
  function cleanupDeadMulti(st) {
    promoteAllMulti(st);
    for (var i = 0; i < st.b.length; i++) {
      var b = st.b[i];
      if (st.out[b.side]) continue;
      if (fighterAlive(st, b)) continue;
      st.out[b.side] = true;
      st.elim.push(b.side);
      if (b.ultOn) endUlt(st, b);
      if (b.ch && b.ch.ultKind === 'grab') hookGrabEnd(st, b);
      b.barrier = false; b.pin = false; b.pinBy = -1; b.webT = 0;
      b.vx = 0; b.vy = 0; b.kvx = 0; b.kvy = 0; b.ultHeld = false;
      b.surge = false; b.rkDashOn = false; b.swT = -1;
      b.eggBreathOn = false; b.eggBreathT = 0;   // 🐉 v23.7.7 — an eliminated dragon stops breathing
      if (b.ch && b.ch.id === 'egg') eggPoisonClear(st, b.side);   // 🥚 v23.7.8 — an eliminated snake's poison is cleared at once
      pushEv(st, { k: 'elim', x: b.x, y: b.y, s: b.side, c: b.id, d: 0 });
    }
  }

  function checkMultiEnd(st) {
    cleanupDeadMulti(st);
    var teams = {}, aliveTeams = 0, lastTeam = -1, i, b;
    for (i = 0; i < st.b.length; i++) {
      b = st.b[i];
      if (!fighterAlive(st, b)) continue;
      if (!teams[b.team]) { teams[b.team] = true; aliveTeams++; lastTeam = b.team; }
    }
    var limitT = st.maxT || STATS.maxTime;   // 💣 TIME BOMB: 60.0 s (every other mode: STATS.maxTime)
    if (aliveTeams > 1 && st.t < limitT) return false;
    // the ending step leaves nobody pinned (the 2v2 rule, generalised)
    for (i = 0; i < st.b.length; i++) st.b[i].pin = false;
    for (i = 0; i < st.clones.length; i++) st.clones[i].pin = false;
    st.hkHold = 0;
    st.over = true; st.tEnd = st.t;
    for (i = 0; i < st.b.length; i++) st.b[i].eggBreathOn = false;   // 🐉 v23.7.7 — the flame dies with the match
    eggPoisonClear(st);   // 🥚 v23.7.8 — no egg poison stack outlives the match
    if (aliveTeams <= 1) {
      st.winnerTeam = lastTeam;
      st.winner = -1;
      for (i = 0; i < st.b.length; i++) {
        if (st.b[i].team === lastTeam && fighterAlive(st, st.b[i])) { st.winner = st.b[i].side; break; }
      }
      if (st.boss && st.boss.kind === 'timebomb' && lastTeam === 0) {
        // 💣 DEFUSED — the bomb's HP was spent inside the 60.0 s: the party
        // clears the raid and the `defused` event carries the bomb's spot
        st.defused = true;
        var tbD = st.b[st.boss.side];
        pushEv(st, { k: 'defused', x: tbD.x, y: tbD.y, s: st.winner, d: 0 });
      }
      pushEv(st, { k: 'ko', x: 0, y: 0, s: st.winner, d: 0 });
      return true;
    }
    if (st.boss && st.boss.kind === 'timebomb') {
      // 💣 BOOM — the 60.0 s countdown ran out with the bomb still armed: the
      // blast wipes the party (every party body HP 0) and the bomb wins.
      var tbE = st.b[st.boss.side];
      st.boom = true;
      for (i = 0; i < st.b.length; i++) {
        if (st.b[i].team !== st.boss.team) st.b[i].hp = Math.min(st.b[i].hp, 0);
      }
      st.winnerTeam = st.boss.team; st.winner = st.boss.side;
      pushEv(st, { k: 'boom', x: tbE.x, y: tbE.y, s: st.boss.side, d: 0 });
      return true;
    }
    st.timeout = true;
    var teamHpSum = {}, best = -1, bestHp = -1;
    for (i = 0; i < st.b.length; i++) {
      b = st.b[i];
      teamHpSum[b.team] = (teamHpSum[b.team] || 0) + Math.max(0, hpTotal(st, b.side));
    }
    for (var tk in teamHpSum) {
      if (teamHpSum[tk] > bestHp + 0.01) { bestHp = teamHpSum[tk]; best = +tk; }
    }
    st.winnerTeam = best;
    st.winner = -1; var bw = -1;
    for (i = 0; i < st.b.length; i++) {
      b = st.b[i];
      if (b.team === best && hpTotal(st, b.side) > bw) { bw = hpTotal(st, b.side); st.winner = b.side; }
    }
    pushEv(st, { k: 'timeout', x: 0, y: 0, s: st.winner, d: 0 });
    return true;
  }

  // venom with several claws on the floor: every stack remembers its source
  // (addVenomBody's src) and bites on that claw's own beat/scale; a stack
  // whose claw is out waits, exactly as the 1v1 rule waits for a dead claw.
  // (main's venomTick reads only the first stack's source — right for 2v2's
  // one claw per team, wrong when two claws poison the same fighter.)
  function venomTickMulti(st, dt) {
    for (var v = 0; v < st.b.length; v++) {
      var p = st.venom[v];
      if (!p) continue;
      var vic = st.b[v];
      var total = venomCount(st, v);
      p.n = total;
      if (vic && vic.venom) p.stacks = vic.venom.stacks;
      if (!total || !fighterAlive(st, vic)) continue;
      var ents = [vic], i;
      for (i = 0; i < st.clones.length; i++) {
        var c = st.clones[i];
        if (c.side === v && !c.dead && c.hp > 0) ents.push(c);
      }
      var totBySrc = {}, tot = 0, lastSrc = -1;
      for (var ei = 0; ei < ents.length; ei++) {
        var ent = ents[ei];
        if (!ent || ent.dead || !(ent.hp > 0) || ent.barrier) continue;
        var list = ent.venom && ent.venom.stacks;
        if (!list || !list.length) continue;
        for (var si = list.length - 1; si >= 0; si--) {
          var sk = list[si];
          var src = st.b[sk.src];
          if (!src || !src.ch || !(src.ch.poisonDps > 0) || !(src.hp > 0)) continue;
          var interval = src.ch.poisonTick || 0.90;
          var pDpsM = (src.poisCur === undefined ? src.ch.poisonDps : src.poisCur);   // v23.5.0 live poison
          var bite = pDpsM * STATS.globalDmg * src.pw * interval;
          if (!(bite > 0) || !isFinite(bite)) continue;
          sk.t += dt * ((vic && vic.ts) || 1);   // ⏳ CHRONOS — the poisoned side's clock
          while (sk.ticks > 0 && sk.t >= interval) {
            sk.t -= interval; sk.ticks--;
            var dealt = biteBody(st, v, ent, bite);
            tot += dealt;
            totBySrc[src.side] = (totBySrc[src.side] || 0) + dealt;
            lastSrc = src.side;
          }
          if (sk.ticks <= 0) list.splice(si, 1);
        }
        if (ent.venom) ent.venom.n = list.length;
      }
      p.n = venomCount(st, v);
      for (var sk2 in totBySrc) chargeUlt(st, +sk2, totBySrc[sk2] * STATS.ultGain);
      chargeUlt(st, v, tot * STATS.ultTake);
      p.acc += tot; p.emitT += dt * ((vic && vic.ts) || 1);
      if (tot > 0 && (p.emitT >= 0.20 || !fighterAlive(st, vic))) {
        var at = venomWorst(st, v, vic);
        pushEv(st, { k: 'poison', x: at.x, y: at.y, s: lastSrc, v: v, d: p.acc });
        p.acc = 0; p.emitT = 0;
      }
    }
  }

  /* ========================================================================
     RAID — SPIDER BOSS (3 vs boss)
     ------------------------------------------------------------------------
     The spider is NOT in the 18-fighter roster: it exists only when
     createMulti seats a fighter with { id:'spider', boss:true }, which
     builds st.boss and runs bossTick() from stepMulti(). 1v1 / 2v2 / FFA
     states never carry st.boss, so every boss branch below is inert there.
     The boss has no ultimate gauge — a pattern scheduler drives it, and
     patterns never overlap (one telegraph/cast at a time; the fang bite
     is a plain contact ability and keeps running between patterns).
     Pattern damage books through hurt()/biteBody() so friendly-fire and
     downed-body guards are the roster's own. Brood spiders ride st.clones
     (side/team = the boss's) so weapons and abilities target them exactly
     like clone cells, while hpTotal() keeps them out of the boss HP pool.
     Tuning: BOSS_CFG defaults, overridable per match via
     createMulti({ bossCfg: {...} }) — sim.json carries the shipped values.
     ====================================================================== */
  var SPIDER_CH = {
    id: 'spider', en: 'SPIDER', ko: '거미', icon: '🕷️',
    r: 10.0, speed: 30, pw: 1.0,
    contactDmg: 6.0, contactCd: 1.2, knock: 40,   // fang bite ≈ 3.8 HP a touch
    ultName: 'WEB PATTERNS', ultKind: 'boss'      // no ultDur: ultStep no-ops
  };
  var BROOD_CH = {
    id: 'brood', en: 'BROOD', ko: '새끼 거미', icon: '🕷️',
    r: 2.6, speed: 55, pw: 1.0, cspeed: 55,
    cdmg: 2.37, growDmg: 0, ccd: 0.6,            // bite ≈ 1.5 HP / 0.6 s
    ultSize: 1, ultSpeed: 1, ultDmg: 1, ultBite: 1
  };
  var BOSS_CFG = {
    // v3 (2026-12-27, user feedback): WEB DROP is an attack (lands on the
    // party), first casts come early so the opening is not free damage
    hp: 320, biteDmg: 6.8, broodBite: 3.1,   // raw, x globalDmg = HP taken
    hitCap: 7,   // shell: one blow never takes more than this (burst flattening)
    // 1 WEB SHOT — a fired web ball: whoever it touches is trapped where
    // they stand (pin state, attack still allowed, +25% taken) while the
    // spider stays free to move and bite. No thread is held.
    webFirst: 0.8, webCd: 5.5, webCd2: 4.5, webTele: 0.45, webDur: 1.8,
    webVuln: 1.25, webSpeed: 88, webProjR: 2.3, webLife: 1.5,
    // 2 SPAWN BROOD
    broodFirst: 2.5, broodCd: 10.5, broodCd2: 8.5, broodN: 3, broodN2: 4,
    broodCap: 6, broodHp: 25, broodTele: 0.5,
    // 3 VENOM POOL (radius/durations in world units; 65 u = 620 px arena)
    poolFirst: 4.5, poolCd: 8.5, poolCd2: 7, poolTele: 0.6,
    poolR: 21, poolDur: 5, poolDps: 4.0, poolDps2: 5.5, poolMax: 3,
    // 4 WEB DROP — vanish + landing telegraph (invulnerable), shockwave
    // hits EVERY party member in radius; raw dmg x globalDmg = HP taken
    teleFirst: 6.5, teleCd: 11.5, teleCd2: 9, teleVanish: 0.4, teleLand: 0.7,
    teleR: 13.6, teleDmg: 12.5, teleKnock: 120, teleStun: 0.5,   // landing ≈ 10.1 HP
    // 5 PHASE 2 at <= 50% HP: face unchanged, HP bar turns red (page),
    // patterns tighten, bite +25%, one entry shockwave
    phaseAt: 0.5, phaseR: 15.7, phaseDmg: 12, phaseKnock: 80,   // entry ≈ 7.6 HP
    speed2: 38, biteMul2: 1.25
  };

  function bossParty(st) {           // living non-boss-team fighters
    var out = [], i;
    for (i = 0; i < st.b.length; i++) {
      var b = st.b[i];
      if (b.team !== st.boss.team && fighterAlive(st, b)) out.push(b);
    }
    return out;
  }
  function broodAlive(st) {
    var n = 0, i;
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.brood && !c.dead && c.hp > 0) n++;
    }
    return n;
  }
  // radial shockwave: every party fighter (and clone cell) inside r takes
  // the blow — the confirmed RAID semantics, not nearest-only
  function bossShock(st, x, y, r, rawDmg, knock, kind, noHold) {
    var boss = st.b[st.boss.side], party = bossParty(st), i, hits = 0;
    for (i = 0; i < party.length; i++) {
      var v = party[i], dx = v.x - x, dy = v.y - y, d = len2(dx, dy);
      if (d > r + v.r * 0.5) continue;
      var hp0 = v.hp;
      hurt(st, boss, v, rawDmg, v.x, v.y, kind, false);
      if (v.hp < hp0) hits++;
      if (d > 0.01 && !v.pin) {
        v.kvx += dx / d * knock; v.kvy += dy / d * knock;
        // v10: pyramid phase-2 shock keeps knockback, no kHold/dizzy (빙글눈)
        if (!noHold) v.kHold = Math.max(v.kHold || 0, STATS.launchHold);
      }
    }
    for (i = 0; i < st.clones.length; i++) {
      var c = st.clones[i];
      if (c.brood || c.dead || !(c.hp > 0) || c.team === st.boss.team) continue;
      var cx = c.x - x, cy = c.y - y, cd = len2(cx, cy);
      if (cd > r + c.r * 0.5) continue;
      hurtCell(st, c, rawDmg * STATS.globalDmg * boss.pw, c.x, c.y,
               boss.side, kind, boss.id);
      if (cd > 0.01 && !c.pin) { c.kvx += cx / cd * knock; c.kvy += cy / cd * knock; }
    }
    return hits;
  }
  function bossCd(st, kind) {        // phase-aware cooldown for a pattern
    var c = st.boss.cfg, p2 = st.boss.phase >= 2;
    if (kind === 'web') return p2 ? c.webCd2 : c.webCd;
    if (kind === 'brood') return p2 ? c.broodCd2 : c.broodCd;
    if (kind === 'pool') return p2 ? c.poolCd2 : c.poolCd;
    return p2 ? c.teleCd2 : c.teleCd;
  }
  function bossCastStart(st, kind) {
    var B = st.boss, c = B.cfg, boss = st.b[B.side], party = bossParty(st), i;
    if (!party.length) return false;
    if (kind === 'web') {
      // bind whoever is healthiest — break the party's damage rhythm
      var tgt = null, best = -1;
      for (i = 0; i < party.length; i++) {
        var frac = hpTotal(st, party[i].side) / (party[i].maxHp || 100);
        if (frac > best) { best = frac; tgt = party[i]; }
      }
      // the shot leads the target's line by telegraph + flight time (a
      // wall bounce off that line is the dodge the telegraph promises)
      var flight = len2(tgt.x - boss.x, tgt.y - boss.y) / (c.webSpeed || 88);
      var lead = (c.webTele + flight) * 0.82;
      B.cast = { kind: kind, t: c.webTele, dur: c.webTele, side: tgt.side,
                 x: tgt.x + tgt.vx * lead,
                 y: tgt.y + tgt.vy * lead };
      pushEv(st, { k: 'webtele', x: tgt.x, y: tgt.y, s: B.side, v: tgt.side, c: 'spider', d: 0 });
    } else if (kind === 'brood') {
      B.cast = { kind: kind, t: c.broodTele, dur: c.broodTele, x: boss.x, y: boss.y };
      pushEv(st, { k: 'broodtele', x: boss.x, y: boss.y, s: B.side, c: 'spider', d: 0 });
    } else if (kind === 'pool') {
      // under the bound fighter if there is one, else the party centroid
      var px = 0, py = 0, bound = null;
      for (i = 0; i < party.length; i++) {
        px += party[i].x; py += party[i].y;
        if (party[i].webT > 0) bound = party[i];
      }
      px /= party.length; py /= party.length;
      if (bound) { px = bound.x; py = bound.y; }
      px = clamp(px, c.poolR * 0.55, W - c.poolR * 0.55);
      py = clamp(py, c.poolR * 0.55, H - c.poolR * 0.55);
      B.cast = { kind: kind, t: c.poolTele, dur: c.poolTele, x: px, y: py };
      pushEv(st, { k: 'pooltele', x: px, y: py, s: B.side, c: 'spider', d: 0 });
    } else {                          // tele: WEB DROP (attack)
      // crash onto ONE party fighter — the healthiest (same target rule as
      // the web shot), leading their drift through vanish + telegraph
      var tgt2 = null, best2 = -1;
      for (i = 0; i < party.length; i++) {
        var frac2 = hpTotal(st, party[i].side) / (party[i].maxHp || 100);
        if (frac2 > best2) { best2 = frac2; tgt2 = party[i]; }
      }
      var leadT = (c.teleVanish + c.teleLand) * 0.55;
      var inset = boss.r + 1.5;
      B.cast = { kind: kind, stage: 0, t: c.teleVanish, dur: c.teleVanish,
                 side: tgt2.side,
                 x: clamp(tgt2.x + tgt2.vx * leadT, inset, W - inset),
                 y: clamp(tgt2.y + tgt2.vy * leadT, inset, H - inset) };
      B.invuln = c.teleVanish + c.teleLand;
      B.hidden = true;
      boss.pin = true; boss.pinBy = B.side;    // held by its own thread
      pushEv(st, { k: 'televanish', x: boss.x, y: boss.y, s: B.side, c: 'spider', d: 0 });
    }
    B.stats.cast[kind]++;
    return true;
  }
  function bossCastResolve(st) {
    var B = st.boss, c = B.cfg, boss = st.b[B.side], cast = B.cast;
    B.cast = null;
    B.cds[cast.kind] = bossCd(st, cast.kind);
    if (cast.kind === 'web') {
      // fire the web ball and let go: it flies on its own, traps the first
      // party fighter it touches where they stand, and the spider is free
      // the instant it leaves (no held thread, scheduler unblocked)
      var dx = cast.x - boss.x, dy = cast.y - boss.y, dd = len2(dx, dy) || 1;
      var spd = c.webSpeed || 88;
      B.webs.push({ x: boss.x + dx / dd * (boss.r * 0.7),
                    y: boss.y + dy / dd * (boss.r * 0.7),
                    vx: dx / dd * spd, vy: dy / dd * spd,
                    r: c.webProjR || 2.3, t: c.webLife || 1.5, side: cast.side });
      pushEv(st, { k: 'webshot', x: boss.x, y: boss.y, s: B.side, v: cast.side, c: 'spider', d: 0 });
    } else if (cast.kind === 'brood') {
      var party = bossParty(st), cx = 0, cy = 0, i;
      for (i = 0; i < party.length; i++) { cx += party[i].x; cy += party[i].y; }
      if (party.length) { cx /= party.length; cy /= party.length; }
      var away = Math.atan2(boss.y - cy, boss.x - cx);
      var want = Math.min(B.phase >= 2 ? c.broodN2 : c.broodN, c.broodCap - broodAlive(st));
      for (i = 0; i < want; i++) {
        var ang = away + (i - (want - 1) / 2) * 0.85 + (st.rng() - 0.5) * 0.3;
        var cell = {
          side: B.side, team: B.team, brood: true, id: 'brood', ch: BROOD_CH,
          x: boss.x + Math.cos(ang) * (boss.r + BROOD_CH.r + 0.6),
          y: boss.y + Math.sin(ang) * (boss.r + BROOD_CH.r + 0.6),
          vx: Math.cos(ang) * BROOD_CH.cspeed, vy: Math.sin(ang) * BROOD_CH.cspeed,
          kvx: 0, kvy: 0, kHold: 0, r: BROOD_CH.r, r0: BROOD_CH.r,
          hp: c.broodHp, maxHp: c.broodHp, base: BROOD_CH.cspeed,
          lastContact: -9, lastContactCl: -9, flash: 0, hitGlow: 0,
          born: st.t, pw: 1, dmg: c.broodBite, broodDmg: c.broodBite,
          venom: { stacks: [], n: 0 }, dead: false, pin: false, pinBy: -1
        };
        clampInside(cell);
        st.clones.push(cell);
      }
      B.stats.broodSpawned += Math.max(0, want);
      pushEv(st, { k: 'brood', x: boss.x, y: boss.y, s: B.side, c: 'spider', d: want });
    } else if (cast.kind === 'pool') {
      if (B.pools.length < c.poolMax) {
        B.pools.push({ x: cast.x, y: cast.y, r: c.poolR, t: c.poolDur, dur: c.poolDur });
      }
      pushEv(st, { k: 'pool', x: cast.x, y: cast.y, s: B.side, c: 'spider', d: 0 });
    } else {                          // tele landing
      boss.pin = false; boss.pinBy = -1;
      B.hidden = false; B.invuln = 0;
      var hits = bossShock(st, boss.x, boss.y, c.teleR, c.teleDmg, c.teleKnock, 'teleland');
      B.stats.teleHits += hits;
      boss.stunT = Math.max(boss.stunT || 0, c.teleStun);   // recovery window
      var ca = Math.atan2(H / 2 - boss.y, W / 2 - boss.x);
      boss.vx = Math.cos(ca) * boss.base; boss.vy = Math.sin(ca) * boss.base;
      pushEv(st, { k: 'teleland', x: boss.x, y: boss.y, s: B.side, c: 'spider', d: hits });
    }
  }
  function bossTick(st, dt) {
    var B = st.boss, c = B.cfg, boss = st.b[B.side], i;
    // ⏳ CHRONOS — the boss's own clock (its ts: 0.30 while a TIME FREEZE
    // of the party is up): casts, webs, pools, cooldowns and its crawl
    // all run on the scaled dt; the party's own web timers keep real time
    var dtR = dt;
    dt = dt * ((boss && boss.ts) || 1);
    if (B.invuln > 0) B.invuln = Math.max(0, B.invuln - dt);
    // web balls in flight: straight line, wall bounce, first party fighter
    // touched is trapped on the spot (the spider holds nothing)
    for (i = B.webs.length - 1; i >= 0; i--) {
      var wb2 = B.webs[i];
      wb2.t -= dt;
      wb2.x += wb2.vx * dt; wb2.y += wb2.vy * dt;
      if (wb2.x < wb2.r) { wb2.x = wb2.r; wb2.vx = Math.abs(wb2.vx); }
      if (wb2.x > W - wb2.r) { wb2.x = W - wb2.r; wb2.vx = -Math.abs(wb2.vx); }
      if (wb2.y < wb2.r) { wb2.y = wb2.r; wb2.vy = Math.abs(wb2.vy); }
      if (wb2.y > H - wb2.r) { wb2.y = H - wb2.r; wb2.vy = -Math.abs(wb2.vy); }
      var hitV = null, partyW = bossParty(st), jw;
      for (jw = 0; jw < partyW.length; jw++) {
        var pv = partyW[jw];
        if (pv.webT > 0) continue;
        if (len2(pv.x - wb2.x, pv.y - wb2.y) <= pv.r + wb2.r) { hitV = pv; break; }
      }
      if (hitV) {
        hitV.pin = true; hitV.pinBy = B.side; hitV.webT = c.webDur;
        hitV.vx = 0; hitV.vy = 0; hitV.kvx = 0; hitV.kvy = 0;
        B.stats.webHit++;
        pushEv(st, { k: 'webbind', x: hitV.x, y: hitV.y, s: B.side, v: hitV.side, c: 'spider', d: 0 });
        B.webs.splice(i, 1);
      } else if (wb2.t <= 0) {
        pushEv(st, { k: 'webmiss', x: wb2.x, y: wb2.y, s: B.side, v: wb2.side, c: 'spider', d: 0 });
        B.webs.splice(i, 1);
      }
    }
    // web timers (the bind is the boss's pin; expiry hands the feet back)
    for (i = 0; i < st.b.length; i++) {
      var f = st.b[i];
      if (!(f.webT > 0)) continue;
      f.webT -= dtR;
      if (f.webT <= 0) {
        f.webT = 0;
        if (f.pin && f.pinBy === B.side) {
          f.pin = false; f.pinBy = -1;
          if (f.hp > 0) {
            var sp = (f.base || 50) * (f.spdBoost || 1) * (f.spdJit || 1);
            var fa = (f.ang === undefined ? 0 : f.ang);
            f.vx = Math.cos(fa) * sp; f.vy = Math.sin(fa) * sp;
          }
        }
        pushEv(st, { k: 'webfree', x: f.x, y: f.y, s: B.side, v: f.side, c: 'spider', d: 0 });
      }
    }
    if (!(boss.hp > 0)) {             // spider down: webs and pools dissolve
      for (i = 0; i < st.b.length; i++) {
        if (st.b[i].webT > 0) { st.b[i].webT = 0; st.b[i].pin = false; st.b[i].pinBy = -1; }
      }
      B.pools.length = 0; B.webs.length = 0; B.cast = null; B.hidden = false; B.invuln = 0;
      return;
    }
    // phase 2 — once, at half HP: roar shockwave + tighter patterns
    if (B.phase === 1 && boss.hp <= boss.maxHp * c.phaseAt) {
      B.phase = 2; B.phaseAt = st.t;
      boss.base = c.speed2;
      var bs = len2(boss.vx, boss.vy) || 1;
      boss.vx = boss.vx / bs * c.speed2; boss.vy = boss.vy / bs * c.speed2;
      for (var pk in B.cds) B.cds[pk] *= 0.85;
      bossShock(st, boss.x, boss.y, c.phaseR, c.phaseDmg, c.phaseKnock, 'phase2hit', true);
      pushEv(st, { k: 'phase2', x: boss.x, y: boss.y, s: B.side, c: 'spider', d: 0 });
    }
    // venom pools tick
    for (i = B.pools.length - 1; i >= 0; i--) {
      var pool = B.pools[i];
      pool.t -= dt;
      if (pool.t <= 0) { B.pools.splice(i, 1); continue; }
      var dps = B.phase >= 2 ? c.poolDps2 : c.poolDps;
      var party = bossParty(st), j;
      for (j = 0; j < party.length; j++) {
        var v = party[j];
        if (len2(v.x - pool.x, v.y - pool.y) <= pool.r) {
          var dealt = biteBody(st, v.side, v, dps * dt);
          if (dealt > 0) {
            B.stats.poolDmg += dealt;
            chargeUlt(st, v.side, dealt * STATS.ultTake);
          }
        }
      }
      for (j = 0; j < st.clones.length; j++) {
        var cell = st.clones[j];
        if (cell.brood || cell.dead || !(cell.hp > 0) || cell.team === B.team) continue;
        if (len2(cell.x - pool.x, cell.y - pool.y) <= pool.r) {
          B.stats.poolDmg += biteBody(st, cell.side, cell, dps * dt);
        }
      }
    }
    // brood homing (a light version of the clone surge steer)
    var party2 = bossParty(st);
    for (i = 0; i < st.clones.length; i++) {
      var bc = st.clones[i];
      if (!bc.brood || bc.dead || !(bc.hp > 0) || !party2.length) continue;
      var bt = null, bd = 1e18;
      for (var j2 = 0; j2 < party2.length; j2++) {
        var dd2 = len2(party2[j2].x - bc.x, party2[j2].y - bc.y);
        if (dd2 < bd) { bd = dd2; bt = party2[j2]; }
      }
      if (bt && bd > 0.01) {
        bc.vx = bc.vx * 0.96 + (bt.x - bc.x) / bd * BROOD_CH.cspeed * 0.04;
        bc.vy = bc.vy * 0.96 + (bt.y - bc.y) / bd * BROOD_CH.cspeed * 0.04;
      }
    }
    // the spider crawls toward the nearest party member (slow, relentless);
    // position plays belong to WEB DROP
    if (!B.hidden && !(boss.stunT > 0) && party2.length) {
      var nt = null, nd = 1e18;
      for (i = 0; i < party2.length; i++) {
        var d3 = len2(party2[i].x - boss.x, party2[i].y - boss.y);
        if (d3 < nd) { nd = d3; nt = party2[i]; }
      }
      if (nt && nd > boss.r + nt.r + 1) {
        var cur = Math.atan2(boss.vy, boss.vx);
        var want2 = Math.atan2(nt.y - boss.y, nt.x - boss.x);
        var diff = want2 - cur;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        var turn = clamp(diff, -0.55 * dt, 0.55 * dt);
        var spd = len2(boss.vx, boss.vy) || boss.base;
        boss.vx = Math.cos(cur + turn) * spd;
        boss.vy = Math.sin(cur + turn) * spd;
      }
      boss.ang = Math.atan2(boss.vy, boss.vx);
    }
    // pattern scheduler — one cast at a time, most-overdue ready pattern;
    // cooldowns keep ticking during a cast so patterns chain without gaps
    var kinds0 = ['web', 'brood', 'pool', 'tele'];
    for (i = 0; i < kinds0.length; i++) B.cds[kinds0[i]] -= dt;
    if (B.cast) {
      var cast = B.cast;
      cast.t -= dt;
      if (cast.kind === 'tele' && cast.stage === 0 && cast.t <= 0) {
        cast.stage = 1; cast.t = c.teleLand; cast.dur = c.teleLand;
        boss.x = cast.x; boss.y = cast.y; clampInside(boss);
        boss.vx = 0; boss.vy = 0;
        pushEv(st, { k: 'telewarn', x: cast.x, y: cast.y, s: B.side, c: 'spider', d: 0 });
      } else if (cast.t <= 0) {
        bossCastResolve(st);
      }
      return;
    }
    var kinds = ['web', 'brood', 'pool', 'tele'], ready = null, overdue = 1e18;
    for (i = 0; i < kinds.length; i++) {
      var k = kinds[i];
      if (B.cds[k] > 0) continue;
      if (k === 'brood' && broodAlive(st) >= c.broodCap) continue;
      if (k === 'pool' && B.pools.length >= c.poolMax) continue;
      if (k === 'web' && party2.every(function (p) { return p.webT > 0; })) continue;
      if (B.cds[k] < overdue) { overdue = B.cds[k]; ready = k; }
    }
    // surrounded: drop early (only once the cooldown is at least half spent)
    if (ready !== 'tele' && B.cds.tele <= bossCd(st, 'tele') * 0.5 && party2.length >= 2) {
      var allClose = party2.every(function (p) {
        return len2(p.x - boss.x, p.y - boss.y) <= 15 + boss.r;
      });
      if (allClose) ready = 'tele';
    }
    if (ready) bossCastStart(st, ready);
    // card gauge: fill toward the next pattern
    var nextIn = 1e18, nextCd = 1;
    for (i = 0; i < kinds.length; i++) {
      if (B.cds[kinds[i]] < nextIn) { nextIn = B.cds[kinds[i]]; nextCd = bossCd(st, kinds[i]); }
    }
    boss.ult = B.cast ? 1 : clamp(1 - Math.max(0, nextIn) / nextCd, 0, 1);
  }

  /* ========================================================================
     RAID — PYRAMID BOSS (3 vs boss, settok #85 spec / #86 confirm)
     ------------------------------------------------------------------------
     The pyramid is NOT in the 18-fighter roster either: it exists only
     when createMulti seats { id:'pyramid', boss:true }, which builds
     st.boss (kind 'pyramid', fixed true) and runs pyrTick() from
     stepMulti(). It is a FIXED turret at the arena centre — speed 0,
     knockback/pin/pull ignored (moveBody/collide fixed branches above,
     position re-seated every tick) — with no basic attack: a pattern
     scheduler drives six patterns, never overlapping (one cast at a
     time; rings/orbs/pillars already placed keep running). Pattern
     damage books through hurt()/hurtCell()/biteBody() exactly like the
     spider's, so friendly-fire and downed-body guards are the roster's
     own. v2 (user 2026-12-27): the watcher summon is gone — JUDGMENT
     PILLARS drop light columns on tracked marks instead. Every laser
     leaves from the PUPIL (eye centre + pupilOff along the beam), not
     the eye centre.
     Damage numbers: cfg dmg fields are RAW (x globalDmg 0.6341 = HP
     taken, the spider convention); comments give the 실차감. 
     Tuning: PYRAMID_CFG defaults, overridable per match via
     createMulti({ bossCfg: {...} }) — sim.json pyramidCfg carries the
     shipped values.
     ====================================================================== */
  var PYRAMID_CH = {
    id: 'pyramid', en: 'PYRAMID', ko: '피라미드', icon: '🔺',
    r: 11.0, speed: 0, pw: 1.0, knock: 55,        // no contactDmg: no basic attack
    ultName: 'ALL-SEEING', ultKind: 'boss'        // no ultDur: ultStep no-ops
  };
  var PYRAMID_CFG = {
    hp: 520, hitCap: 6, webVuln: 1,               // shell cap (spider 7; fixed target eats every ult, so 6)
    eyeY: -6.0, pupilOff: 1.1,                   // eye centre / pupil offset (u) along the beam — lasers fire FROM the pupil
    // 1 ALL-SEEING SWEEP — 360° laser, direction alternates each cast;
    // phase 2: two beams (opposite) at once, tighter cooldown
    sweepFirst: 4, sweepCd: 8, sweepCd2: 7, sweepTele: 0.7,
    sweepDur: 2.4, sweepDmg: 4.57, sweepKnock: 0, sweepHalfW: 0.75, // v5: knock removed (호두 #97/#98; kHold untouched), 실차감 2.9/tick
    sweepTick: 0.07,   // v4 (호두 #94): multi-hit — re-bills every 0.07 s in the beam; phase 2 stays ONE beam
    // 2 GAZE — aimed laser at the healthiest party member (the basic attack)
    gazeFirst: 1.0, gazeCd: 4.2, gazeCd2: 3.6, gazeTele: 0.55,
    gazeDur: 0.35, gazeDmg: 11.04, gazeKnock: 0, gazeHalfW: 0.55,    // 실차감 7
    // 3 PRISM BARRAGE — light orbs, wall-reflecting twice
    barFirst: 6, barCd: 7, barCd2: 6, barTele: 0.45,
    barN: 5, barN2: 7, barSpeed: 42, barR: 1.6, barLife: 3.5,
    barBounce: 2, barDmg: 7.89, barKnock: 35,                          // 실차감 5
    // 4 SOLAR RING (v4, 호두 #94 C 확정 — replaces TRIANGLE SEAL):
    // an expanding ring of light from the pyramid; the band bills once
    // per cast and shoves outward. No jump in this game, so the dodge
    // is radial position vs the telegraph.
    ringFirst: 3, ringCd: 8, ringCd2: 6.5, ringTele: 0.6,
    ringR0: 8, ringRMax: 48, ringSpeed: 65, ringBand: 2.4, // v5: 2.5x speed (26 -> 65)
    ringDmg: 9.46, ringKnock: 85,                                      // 실차감 6
    // 5 JUDGMENT PILLARS — light columns drop on every party member:
    // marks track through the telegraph, lock for the last pillarLock
    // seconds (the dodge window), then slam. Replaces the v1 watcher
    // summon (user: 소환 패턴은 별로야).
    pillarFirst: 5.5, pillarCd: 9, pillarCd2: 7.5, pillarTele: 0.8,
    pillarLock: 0.28, pillarR: 5.4, pillarR2: 6.0, pillarDur: 0.42,
    pillarDmg: 12.62, pillarKnock: 75,                                  // 실차감 8
    // 6 PHASE 2 at <= 50% HP: entry shockwave (150px), pupil/HP bar red
    // (page), patterns tighten per the *Cd2 / *N2 fields above
    phaseAt: 0.5, phaseR: 15.7, phaseDmg: 9.46, phaseKnock: 85         // 실차감 6
  };

  // the pupil: where every laser actually leaves from (page draws the
  // pupil at the same offset: 0.10*r px, y squashed 0.72 — keep in sync)
  function pyrPupil(boss, c, ang) {
    return { x: boss.x + Math.cos(ang) * c.pupilOff,
             y: boss.y + c.eyeY + Math.sin(ang) * c.pupilOff * 0.72 };
  }
  function pyrCd(st, kind) {         // phase-aware cooldown for a pattern
    var c = st.boss.cfg, p2 = st.boss.phase >= 2;
    if (kind === 'sweep') return p2 ? c.sweepCd2 : c.sweepCd;
    if (kind === 'gaze') return p2 ? c.gazeCd2 : c.gazeCd;
    if (kind === 'barrage') return p2 ? c.barCd2 : c.barCd;
    if (kind === 'ring') return p2 ? c.ringCd2 : c.ringCd;
    return p2 ? c.pillarCd2 : c.pillarCd;
  }
  // where a ray from (x,y) along ang leaves the arena
  function pyrRayEnd(x, y, ang) {
    var dx = Math.cos(ang), dy = Math.sin(ang), t = 1e9;
    if (dx > 1e-9) t = Math.min(t, (W - x) / dx);
    else if (dx < -1e-9) t = Math.min(t, -x / dx);
    if (dy > 1e-9) t = Math.min(t, (H - y) / dy);
    else if (dy < -1e-9) t = Math.min(t, -y / dy);
    return { x: x + dx * t, y: y + dy * t };
  }
  // distance from point to segment
  function pyrSegDist(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    var t = l2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = clamp(t, 0, 1);
    return len2(px - (x1 + dx * t), py - (y1 + dy * t));
  }
  // one beam (eye -> wall) against the whole party + their clone cells;
  // `hit` remembers who this cast already billed (once per cast)
  function pyrBeamHit(st, ex, ey, ang, halfW, rawDmg, knock, kind, hit, tangDir, rehit) {
    var B = st.boss, boss = st.b[B.side], end = pyrRayEnd(ex, ey, ang);
    var party = bossParty(st), i, hits = 0;
    for (i = 0; i < party.length; i++) {
      var v = party[i];
      if (hit[v.side] !== undefined && (!rehit || st.t - hit[v.side] < rehit)) continue;
      if (pyrSegDist(v.x, v.y, ex, ey, end.x, end.y) > halfW + v.r * 0.55) continue;
      hit[v.side] = st.t; hits++;
      var hp0 = v.hp;
      hurt(st, boss, v, rawDmg, v.x, v.y, kind, false);
      if (v.hp < hp0 && !v.pin && knock > 0) {   // 호두 #107: knock 0 (sweep) deals damage only — no kvx/kvy, no kHold (빙글눈 제거)
        var kx, ky;
        if (tangDir) { kx = -Math.sin(ang) * tangDir; ky = Math.cos(ang) * tangDir; }
        else { kx = Math.cos(ang); ky = Math.sin(ang); }
        v.kvx += kx * knock; v.kvy += ky * knock;
        // v10 (user 2026-12-27): no kHold on pyramid beams — gaze keeps its
        // knockback push but no launch/dizzy (빙글눈) face, same as sweep
      }
    }
    for (i = 0; i < st.clones.length; i++) {
      var cl = st.clones[i];
      if (cl.brood || cl.dead || !(cl.hp > 0) || cl.team === B.team) continue;
      if (cl._pyrHit === hit && (!rehit || st.t - (cl._pyrHitT || -9) < rehit)) continue;
      if (pyrSegDist(cl.x, cl.y, ex, ey, end.x, end.y) > halfW + cl.r * 0.55) continue;
      cl._pyrHit = hit; cl._pyrHitT = st.t; hits++;
      hurtCell(st, cl, rawDmg * STATS.globalDmg * boss.pw, cl.x, cl.y,
               B.side, kind, 'pyramid');
    }
    return hits;
  }
  function pyrCastStart(st, kind) {
    var B = st.boss, c = B.cfg, boss = st.b[B.side], party = bossParty(st), i;
    if (!party.length) return false;
    if (kind === 'gaze') {
      // the Eye watches whoever is healthiest; the aim follows them through
      // the telegraph and locks the instant the beam fires (a hard wall
      // bounce inside the telegraph is the dodge)
      var tgt = null, best = -1;
      for (i = 0; i < party.length; i++) {
        var frac = hpTotal(st, party[i].side) / (party[i].maxHp || 100);
        if (frac > best) { best = frac; tgt = party[i]; }
      }
      B.cast = { kind: kind, stage: 0, t: c.gazeTele, dur: c.gazeTele,
                 side: tgt.side, x: tgt.x, y: tgt.y };
      pushEv(st, { k: 'gazetele', x: tgt.x, y: tgt.y, s: B.side, v: tgt.side, c: 'pyramid', d: 0 });
    } else if (kind === 'sweep') {
      var dir = B.sweepDir; B.sweepDir = -dir;   // alternate every cast
      B.cast = { kind: kind, stage: 0, t: c.sweepTele, dur: c.sweepTele,
                 ang: st.rng() * TAU, dir: dir };
      pushEv(st, { k: 'sweeptele', x: boss.x, y: boss.y + c.eyeY, s: B.side, c: 'pyramid', d: dir });
    } else if (kind === 'barrage') {
      B.cast = { kind: kind, stage: 0, t: c.barTele, dur: c.barTele,
                 x: boss.x, y: boss.y + c.eyeY };
      pushEv(st, { k: 'bartele', x: boss.x, y: boss.y + c.eyeY, s: B.side, c: 'pyramid', d: 0 });
    } else if (kind === 'ring') {
      B.cast = { kind: kind, stage: 0, t: c.ringTele, dur: c.ringTele,
                 x: boss.x, y: boss.y };
      pushEv(st, { k: 'ringtele', x: boss.x, y: boss.y + c.eyeY, s: B.side, c: 'pyramid', d: 0 });
    } else {                          // pillar: a mark under every party member
      var marks = [];
      for (i = 0; i < party.length; i++)
        marks.push({ side: party[i].side, x: party[i].x, y: party[i].y });
      B.cast = { kind: kind, stage: 0, t: c.pillarTele, dur: c.pillarTele,
                 x: boss.x, y: boss.y, marks: marks };
      pushEv(st, { k: 'pillartele', x: boss.x, y: boss.y + c.eyeY, s: B.side, c: 'pyramid', d: marks.length });
    }
    B.stats.cast[kind]++;
    return true;
  }
  // barrage / ring / pillar resolve at the end of their telegraph;
  // gaze / sweep turn into their active stage instead (see pyrTick)
  function pyrCastResolve(st) {
    var B = st.boss, c = B.cfg, boss = st.b[B.side], cast = B.cast, i;
    B.cast = null;
    B.cds[cast.kind] = pyrCd(st, cast.kind);
    if (cast.kind === 'barrage') {
      var n = B.phase >= 2 ? c.barN2 : c.barN;
      var off = st.rng() * TAU;
      for (i = 0; i < n; i++) {
        var ang = off + i * TAU / n;
        var pup = pyrPupil(boss, c, ang);
        B.orbs.push({ x: pup.x + Math.cos(ang) * 1.6,
                      y: pup.y + Math.sin(ang) * 1.6,
                      vx: Math.cos(ang) * c.barSpeed,
                      vy: Math.sin(ang) * c.barSpeed,
                      r: c.barR, t: c.barLife, bounces: 0 });
      }
      pushEv(st, { k: 'barrage', x: boss.x, y: boss.y + c.eyeY, s: B.side, c: 'pyramid', d: n });
    } else if (cast.kind === 'ring') {
      B.rings.push({ r: c.ringR0, hit: {} });
      pushEv(st, { k: 'ring', x: boss.x, y: boss.y + c.eyeY, s: B.side, c: 'pyramid', d: 0 });
    } else if (cast.kind === 'pillar') {
      var pr = B.phase >= 2 ? c.pillarR2 : c.pillarR;
      var party2 = bossParty(st), hits = 0, billed = {};
      for (i = 0; i < cast.marks.length; i++) {
        var mk = cast.marks[i];
        B.pillars.push({ x: mk.x, y: mk.y, r: pr, t: c.pillarDur, dur: c.pillarDur });
        for (var pj = 0; pj < party2.length; pj++) {
          var pv2 = party2[pj];
          if (billed[pv2.side]) continue;
          var pdx2 = pv2.x - mk.x, pdy2 = pv2.y - mk.y;
          var pd2 = len2(pdx2, pdy2);
          if (pd2 > pr + pv2.r * 0.55) continue;
          billed[pv2.side] = true; hits++;
          var php = pv2.hp;
          hurt(st, boss, pv2, c.pillarDmg, mk.x, mk.y, 'pillarhit', false);
          if (pv2.hp < php && !pv2.pin && pd2 > 0.01) {
            pv2.kvx += pdx2 / pd2 * c.pillarKnock;
            pv2.kvy += pdy2 / pd2 * c.pillarKnock;
            pv2.kHold = Math.max(pv2.kHold || 0, STATS.launchHold * 0.7);
          }
        }
        for (var pc = 0; pc < st.clones.length; pc++) {
          var pcl = st.clones[pc];
          if (pcl.brood || pcl.dead || !(pcl.hp > 0) || pcl.team === B.team) continue;
          if (len2(pcl.x - mk.x, pcl.y - mk.y) > pr + pcl.r * 0.55) continue;
          hurtCell(st, pcl, c.pillarDmg * STATS.globalDmg * boss.pw, mk.x, mk.y,
                   B.side, 'pillarhit', 'pyramid');
        }
      }
      B.stats.pillarHits += hits;
      pushEv(st, { k: 'pillar', x: boss.x, y: boss.y + c.eyeY, s: B.side, c: 'pyramid', d: hits });
    }
  }
  function pyrTick(st, dt) {
    var B = st.boss, c = B.cfg, boss = st.b[B.side], i, j;
    // ⏳ CHRONOS — the fixed pyramid's own clock (see bossTick)
    dt = dt * ((boss && boss.ts) || 1);
    // FIXED: re-seat the pyramid dead centre every tick — knockback, pin,
    // pull, stun and throws all die here (position plays do not exist)
    boss.x = W * 0.5; boss.y = H * 0.5;
    boss.vx = 0; boss.vy = 0; boss.kvx = 0; boss.kvy = 0; boss.kHold = 0;
    boss.pin = false; boss.pinBy = -1; boss.stunT = 0; boss.webT = 0;
    boss.ang = -Math.PI / 2;
    if (!(boss.hp > 0)) {             // pyramid down: patterns dissolve
      B.rings.length = 0; B.orbs.length = 0; B.pillars.length = 0; B.cast = null;
      return;
    }
    var party = bossParty(st);
    // phase 2 — once, at half HP: entry shockwave + tighter patterns
    if (B.phase === 1 && boss.hp <= boss.maxHp * c.phaseAt) {
      B.phase = 2; B.phaseAt = st.t;
      for (var pk in B.cds) B.cds[pk] *= 0.85;
      bossShock(st, boss.x, boss.y, c.phaseR, c.phaseDmg, c.phaseKnock, 'phase2hit', true);
      pushEv(st, { k: 'phase2', x: boss.x, y: boss.y, s: B.side, c: 'pyramid', d: 0 });
    }
    // contact shove: no damage, the body simply refuses company
    for (i = 0; i < party.length; i++) {
      var pv = party[i], pdx = pv.x - boss.x, pdy = pv.y - boss.y;
      var pd = len2(pdx, pdy);
      if (pd > 0.01 && pd < boss.r + pv.r + 0.4 && !pv.pin &&
          st.t - (B.touchCd[pv.side] || -9) >= 0.5) {
        B.touchCd[pv.side] = st.t;
        pv.kvx += pdx / pd * 42; pv.kvy += pdy / pd * 42;
      }
    }
    // prism orbs in flight: straight line, two wall reflections, then gone
    for (i = B.orbs.length - 1; i >= 0; i--) {
      var orb = B.orbs[i];
      orb.t -= dt;
      orb.x += orb.vx * dt; orb.y += orb.vy * dt;
      var bounced = false;
      if (orb.x < orb.r) { orb.x = orb.r; orb.vx = Math.abs(orb.vx); bounced = true; }
      else if (orb.x > W - orb.r) { orb.x = W - orb.r; orb.vx = -Math.abs(orb.vx); bounced = true; }
      if (orb.y < orb.r) { orb.y = orb.r; orb.vy = Math.abs(orb.vy); bounced = true; }
      else if (orb.y > H - orb.r) { orb.y = H - orb.r; orb.vy = -Math.abs(orb.vy); bounced = true; }
      if (bounced) {
        orb.bounces++;
        pushEv(st, { k: 'orbbounce', x: orb.x, y: orb.y, s: B.side, c: 'pyramid', d: orb.bounces });
        if (orb.bounces > c.barBounce) { B.orbs.splice(i, 1); continue; }
      }
      var orbHit = false;
      for (j = 0; j < party.length && !orbHit; j++) {
        var ov = party[j];
        if (len2(ov.x - orb.x, ov.y - orb.y) > ov.r + orb.r) continue;
        orbHit = true;
        if (st.t - (B.barImmune[ov.side] || -9) >= 0.5) {
          B.barImmune[ov.side] = st.t;
          var ohp = ov.hp, osp = len2(orb.vx, orb.vy) || 1;
          hurt(st, boss, ov, c.barDmg, orb.x, orb.y, 'barragehit', false);
          if (ov.hp < ohp) {
            B.stats.barHits++;
            if (!ov.pin) {
              ov.kvx += orb.vx / osp * c.barKnock;
              ov.kvy += orb.vy / osp * c.barKnock;
            }
          }
        }
      }
      for (j = 0; j < st.clones.length && !orbHit; j++) {
        var oc = st.clones[j];
        if (oc.brood || oc.dead || !(oc.hp > 0) || oc.team === B.team) continue;
        if (len2(oc.x - orb.x, oc.y - orb.y) > oc.r + orb.r) continue;
        orbHit = true;
        hurtCell(st, oc, c.barDmg * STATS.globalDmg * boss.pw, orb.x, orb.y,
                 B.side, 'barragehit', 'pyramid');
      }
      if (orbHit || orb.t <= 0) B.orbs.splice(i, 1);
    }
    // solar rings expand; the band bills each body once per cast
    for (i = B.rings.length - 1; i >= 0; i--) {
      var ring = B.rings[i];
      ring.r += c.ringSpeed * dt;
      if (ring.r > c.ringRMax) { B.rings.splice(i, 1); continue; }
      for (j = 0; j < party.length; j++) {
        var rv = party[j];
        if (ring.hit[rv.side]) continue;
        var rdx = rv.x - boss.x, rdy = rv.y - boss.y;
        var rd = len2(rdx, rdy);
        if (Math.abs(rd - ring.r) > c.ringBand * 0.5 + rv.r * 0.55) continue;
        ring.hit[rv.side] = true;
        var rhp = rv.hp;
        hurt(st, boss, rv, c.ringDmg, rv.x, rv.y, 'ringhit', false);
        if (rv.hp < rhp) {
          B.stats.ringHits++;
          if (!rv.pin && rd > 0.01) {
            rv.kvx += rdx / rd * c.ringKnock;
            rv.kvy += rdy / rd * c.ringKnock;
            rv.kHold = Math.max(rv.kHold || 0, STATS.launchHold * 0.7);
          }
        }
      }
      for (j = 0; j < st.clones.length; j++) {
        var rc = st.clones[j];
        if (rc.brood || rc.dead || !(rc.hp > 0) || rc.team === B.team) continue;
        if (rc._pyrRing === ring) continue;
        if (Math.abs(len2(rc.x - boss.x, rc.y - boss.y) - ring.r) >
            c.ringBand * 0.5 + rc.r * 0.55) continue;
        rc._pyrRing = ring;
        hurtCell(st, rc, c.ringDmg * STATS.globalDmg * boss.pw, rc.x, rc.y,
                 B.side, 'ringhit', 'pyramid');
      }
    }
    // judgment pillars: the columns linger briefly for the page, then go
    for (i = B.pillars.length - 1; i >= 0; i--) {
      B.pillars[i].t -= dt;
      if (B.pillars[i].t <= 0) B.pillars.splice(i, 1);
    }
    // pattern scheduler — one cast at a time, most-overdue ready pattern;
    // cooldowns keep ticking during a cast so patterns chain without gaps
    var kinds = ['gaze', 'ring', 'sweep', 'barrage', 'pillar'];
    for (i = 0; i < kinds.length; i++) B.cds[kinds[i]] -= dt;
    var ex = boss.x, ey = boss.y + c.eyeY;   // eye centre; beams offset to the pupil below
    if (B.cast) {
      var cast = B.cast;
      cast.t -= dt;
      if (cast.kind === 'gaze' && cast.stage === 0) {
        var gv = st.b[cast.side];
        if (gv && gv.hp > 0) { cast.x = gv.x; cast.y = gv.y; }
        if (cast.t <= 0) {
          cast.stage = 1; cast.t = c.gazeDur; cast.dur = c.gazeDur;
          cast.ang = Math.atan2(cast.y - ey, cast.x - ex);
          cast.hit = {};
          B.cds.gaze = pyrCd(st, 'gaze');
          var gp = pyrPupil(boss, c, cast.ang);
          pushEv(st, { k: 'gaze', x: gp.x, y: gp.y, s: B.side, v: cast.side, c: 'pyramid', d: 0 });
        }
      } else if (cast.kind === 'gaze') {
        var gp2 = pyrPupil(boss, c, cast.ang);
        B.stats.gazeHits += pyrBeamHit(st, gp2.x, gp2.y, cast.ang, c.gazeHalfW,
                                       c.gazeDmg, c.gazeKnock, 'gazehit',
                                       cast.hit, 0);
        if (cast.t <= 0) B.cast = null;
      } else if (cast.kind === 'sweep' && cast.stage === 0) {
        if (cast.t <= 0) {
          cast.stage = 1; cast.t = c.sweepDur; cast.dur = c.sweepDur;
          cast.hit = {};
          B.cds.sweep = pyrCd(st, 'sweep');
          var sp0 = pyrPupil(boss, c, cast.ang);
          pushEv(st, { k: 'sweep', x: sp0.x, y: sp0.y, s: B.side, c: 'pyramid', d: cast.dir });
        }
      } else if (cast.kind === 'sweep') {
        // ONE beam in both phases (호두 #94); multi-hit every sweepTick
        cast.ang += cast.dir * TAU / c.sweepDur * dt;
        var sp1 = pyrPupil(boss, c, cast.ang);
        B.stats.sweepHits += pyrBeamHit(st, sp1.x, sp1.y, cast.ang, c.sweepHalfW,
                                        c.sweepDmg, c.sweepKnock, 'sweephit',
                                        cast.hit, cast.dir, c.sweepTick);
        if (cast.t <= 0) B.cast = null;
      } else if (cast.kind === 'pillar') {
        // marks track their party member (slight lead) until the lock
        // window, then freeze — the last pillarLock seconds are the dodge
        if (cast.t > c.pillarLock) {
          for (i = 0; i < cast.marks.length; i++) {
            var mv = st.b[cast.marks[i].side];
            if (mv && mv.hp > 0) {
              cast.marks[i].x = clamp(mv.x + mv.vx * 0.10, 4, W - 4);
              cast.marks[i].y = clamp(mv.y + mv.vy * 0.10, 4, H - 4);
            }
          }
        }
        if (cast.t <= 0) pyrCastResolve(st);
      } else if (cast.t <= 0) {
        pyrCastResolve(st);
      }
    } else {
      var ready = null, overdue = 1e18;
      for (i = 0; i < kinds.length; i++) {
        var k = kinds[i];
        if (B.cds[k] > 0) continue;
        if (B.cds[k] < overdue) { overdue = B.cds[k]; ready = k; }
      }
      if (ready) pyrCastStart(st, ready);
    }
    // card gauge: fill toward the next pattern
    var nextIn = 1e18, nextCd = 1;
    for (i = 0; i < kinds.length; i++) {
      if (B.cds[kinds[i]] < nextIn) { nextIn = B.cds[kinds[i]]; nextCd = pyrCd(st, kinds[i]); }
    }
    boss.ult = B.cast ? 1 : clamp(1 - Math.max(0, nextIn) / nextCd, 0, 1);
  }


  /* ========================================================================
     RAID — HOLLOW MOON BOSS (3 vs boss, settok #132/#136, isolated sample v2)
     ------------------------------------------------------------------------
     A cratered moon sphere drifting slowly at the top centre; at 50% HP
     the shell cracks (bell, no shell fragments left behind) and a
     titanium armor / gear ring / machine core is exposed. Phase 1:
     GRAVITY TIDE, CRATER MORTAR, DEBRIS ORBIT (orbit only, respawns).
     Phase 2: GEAR SAW (always-on ring; cast reverses + spins up),
     CORE PULL -> OVERLOAD NOVA. No armor shards / fragments in phase 2
     (settok #136). HP<=20%: GRAVITY
     INVERSION once. fixed:true reuses the pyramid wall-collision branch;
     hmTick re-seats the drifting position every tick. Damage cfg fields
     are RAW (x globalDmg), the spider/pyramid convention.
     Tuning: HOLLOWMOON_CFG, overridable via createMulti({bossCfg}).
     ====================================================================== */
  var HOLLOWMOON_CH = {
    id: 'hollowmoon', en: 'HOLLOW MOON', ko: '할로우 문', icon: '🌑',
    r: 11.5, speed: 0, pw: 1.0,
    contactDmg: 5.0, contactCd: 1.0, knock: 45,
    ultName: 'GRAVITY PATTERNS', ultKind: 'boss'
  };
  var HOLLOWMOON_CFG = {
    hp: 325, hitCap: 6, webVuln: 1, biteDmg: 3.8, biteMul2: 1.0,   // v8: HP 370 -> 325 (cursor drones added)
    homeY: 15.5, driftAmp: 6.5, driftSpd: 0.22,
    // 1 GRAVITY TIDE — SATURN-ult grade drag (positional, tideSpd u/s)
    //    into a tight hold ring, then a radial burst fling; wall = dmg
    tideFirst: 2.5, tideCd: 9, tideTele: 0.7, tidePull: 1.9,
    tideSpd: 105, tideHold: 6.0,
    tideFling: 170, tideWallDmg: 6.31,                 // 실차감 4
    // 2 CRATER MORTAR — telegraphed arcs, rocks stay as rolling obstacles
    mortarFirst: 4.5, mortarCd: 9.5, mortarTele: 0.85, mortarLock: 0.28,
    mortarR: 6.0, mortarDmg: 11.04, mortarKnock: 70,   // 실차감 7
    rockR: 3.0, rockDur: 6, rockDmg: 4.73,             // 실차감 3
    // 3 DEBRIS ORBIT — orbiting shield rocks only (settok #136: no
    //    launch); breaking a rock bills the boss bonus damage (direct
    //    HP) and it respawns into orbit after debrisRespawn seconds
    debrisN: 5, debrisHp: 16, debrisRespawn: 4.0,
    debrisBonus: 6, debrisDmg: 9.46, debrisKnock: 0,   // v3: contact knock removed (user 2026-12-28)
    // transition at 50%: crack + bell + shell split, brief invuln, shock
    phaseAt: 0.5, phaseR: 200, phaseDmg: 6.31, phaseKnock: 95, crackDur: 1.1, // v4: 맵 전체 (아레나 65x65 대각선 91.9 초과)
    coreR: 8.5,
    // 4 GEAR SAW — always-on rotating tooth ring in phase 2; cast reverses
    //    and spins it up; teeth eat blows (hurt() gap approximation)
    gearFirst: 3, gearCd: 7, gearTeeth: 10, gearDmg: 5.0, gearKnock: 0, // v3: tooth knock removed
    // 5 CORE PULL -> OVERLOAD NOVA — SATURN-ult grade drag (pullSpd,
    //    same 120 u/s as SINGULARITY) onto the core, then radial blast
    pullFirst: 5, pullCd: 12, pullTele: 0.7, pullDur: 1.6, pullSpd: 120,
    novaDmg: 10.0, novaKnock: 215, novaWallDmg: 6.31,  // 실차감 6.3 / 4
    // 발악 HP<=20%: GRAVITY INVERSION once — party falls to the ceiling
    invAt: 0.20, invTele: 0.8, invDur: 2.4, invWallDmg: 7.89,
    // 6 CURSOR DRONES (v7 user idea 2026-12-29): at the shell split the
    //    phase-1 debris becomes 4 cursor-shaped machine drones orbiting
    //    the core; each aims (droneTele telegraph line) at its nearest
    //    party member and fires a laser (no knock). Destructible.
    droneN: 4, droneHp: 15, droneRespawn: 6.0, droneCd: 3.2,
    droneTele: 0.5, droneDmg: 5.52, droneR: 2.4   // 실차감 3.5
  };
  function hmAngDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    return d;
  }
  function hmToothAt(B, ang) {
    var pitch = TAU / (B.cfg.gearTeeth || 10);
    var f = ((ang - B.gearAng) % pitch + pitch) % pitch;
    return f < pitch * 0.55;
  }
  function hmWallArm(st, v, rawDmg) {
    st.boss.wall[v.side] = { t: st.t + 1.6, armAt: st.t + 0.15, dmg: rawDmg };
  }
  function hmFling(st, v, dx, dy, power, wallRaw) {
    if (v.pin || knockImmune(v)) return;
    var d = len2(dx, dy) || 1;
    v.kvx += dx / d * power; v.kvy += dy / d * power;
    v.kHold = Math.max(v.kHold || 0, 0.55);
    if (wallRaw > 0) hmWallArm(st, v, wallRaw);
  }
  // SATURN SINGULARITY-grade drag (satPullOne's rule, boss centre):
  // position steps toward (cx,cy) at spd u/s, never past hold radius;
  // walk velocity folds onto the pull line (+ optional swirl share);
  // inside the hold ring the outward velocity share is removed so the
  // body stays caught. Super armor / ghost / pin / knock-immune exempt.
  function hmDrag(st, v, cx, cy, hold, spd, swirl, dt) {
    if (!v || v.dead || !(v.hp > 0) || v.pin) return false;
    if (ghosted(v) || superArmor(v) || knockImmune(v)) return false;
    var dx = cx - v.x, dy = cy - v.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (!(d > 1e-6)) return false;
    var ux = dx / d, uy = dy / d;
    if (d > hold) {
      var step = Math.min(d - hold, spd * dt);
      v.x += ux * step; v.y += uy * step;
      v.vx = (ux - uy * swirl) * spd * 0.80;
      v.vy = (uy + ux * swirl) * spd * 0.80;
    } else {
      var vr = v.vx * ux + v.vy * uy;
      if (vr < 0) { v.vx -= vr * ux; v.vy -= vr * uy; }
      v.vx += -uy * swirl * spd * 0.35 * dt * 3;
      v.vy += ux * swirl * spd * 0.35 * dt * 3;
    }
    return true;
  }
  function hmCastStart(st, kind) {
    var B = st.boss, c = B.cfg, boss = st.b[B.side], party = bossParty(st), i;
    if (!party.length) return false;
    if (kind === 'tide') {
      B.cast = { kind: kind, stage: 0, t: c.tideTele, dur: c.tideTele, x: boss.x, y: boss.y };
      pushEv(st, { k: 'tidetele', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 0 });
    } else if (kind === 'mortar') {
      var marks = [];
      for (i = 0; i < party.length; i++)
        marks.push({ side: party[i].side, x: party[i].x, y: party[i].y });
      B.cast = { kind: kind, stage: 0, t: c.mortarTele, dur: c.mortarTele,
                 x: boss.x, y: boss.y, marks: marks };
      pushEv(st, { k: 'mortartele', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: marks.length });
    } else if (kind === 'gear') {
      B.cast = { kind: kind, stage: 0, t: 0.5, dur: 0.5, x: boss.x, y: boss.y };
      pushEv(st, { k: 'geartele', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: B.gearDir });
    } else if (kind === 'pull') {
      B.cast = { kind: kind, stage: 0, t: c.pullTele, dur: c.pullTele, x: boss.x, y: boss.y };
      pushEv(st, { k: 'pulltele', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 0 });
    } else if (kind === 'inversion') {
      B.cast = { kind: kind, stage: 0, t: c.invTele, dur: c.invTele, x: boss.x, y: boss.y };
      pushEv(st, { k: 'invtele', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 0 });
    }
    B.stats.cast[kind]++;
    return true;
  }
  function hmTick(st, dt) {
    var B = st.boss, c = B.cfg, boss = st.b[B.side], i, j;
    // slow drift at the top centre; fixed branch keeps knock/pin out
    boss.x = W * 0.5 + Math.sin(st.t * c.driftSpd * TAU * 0.16 + B.driftPh) * c.driftAmp;
    boss.y = c.homeY + Math.sin(st.t * 0.55 + B.driftPh) * 1.1;
    boss.vx = 0; boss.vy = 0; boss.kvx = 0; boss.kvy = 0; boss.kHold = 0;
    boss.pin = false; boss.pinBy = -1; boss.stunT = 0; boss.webT = 0;
    if (B.invuln > 0) B.invuln = Math.max(0, B.invuln - dt);
    if (B.crackT > 0) B.crackT = Math.max(0, B.crackT - dt);
    // v6 (settok #148/#149): the phase-2 shockwave fires when the shell
    // finishes splitting into the machine (crackT ends), not at HP50%
    if (B.phaseShockPending && B.crackT <= 0 && boss.hp > 0) {
      B.phaseShockPending = false;
      var pparty = bossParty(st);
      bossShock(st, boss.x, boss.y, c.phaseR, c.phaseDmg, c.phaseKnock, 'phase2hit', true);
      for (i = 0; i < pparty.length; i++) hmWallArm(st, pparty[i], c.tideWallDmg * 0.7);
      pushEv(st, { k: 'phase2', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 0 });
      pushEv(st, { k: 'hmbell', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 0 });
    }
    if (!(boss.hp > 0)) {
      B.cast = null; B.debris.length = 0; B.rocks.length = 0; if (B.drones) B.drones.length = 0;
      return;
    }
    var party = bossParty(st);
    // ---- phase 2 transition: crack -> bell -> shell split (no fragments)
    if (B.phase === 1 && boss.hp <= boss.maxHp * c.phaseAt) {
      B.phase = 2; B.phaseAt = st.t; B.crackT = c.crackDur; B.invuln = c.crackDur;
      B.cast = null;
      for (var pk in B.cds) B.cds[pk] = Math.max(B.cds[pk], 1.2);
      B.cds.gear = Math.min(B.cds.gear, 2.5);
      // v7 (user 2026-12-29): the shell debris does not vanish — it
      // transforms into cursor-shaped machine drones (v1 ARMOR SHARDS
      // boomerang silhouette) that orbit the core and laser the party
      // v8 (user 2026-12-29): drones keep fixed orbit slots 90deg apart
      // (shared base angle + slot offset, like phase-1 debris spacing).
      // Inheriting debris angles (5 rocks, 72deg) and freezing a broken
      // drone's angle made drones overlap, incl. after respawn.
      B.droneAng = B.debris[0] ? B.debris[0].ang : 0;
      B.drones = [];
      for (var dni = 0; dni < c.droneN; dni++) {
        var dang = B.droneAng + dni * TAU / c.droneN;
        var drR0 = c.coreR + 7.5;
        B.drones.push({ slot: dni, ang: dang,
                        x: boss.x + Math.cos(dang) * drR0,
                        y: boss.y + Math.sin(dang) * drR0, hp: c.droneHp,
                        state: 'orbit', t: 0, r: c.droneR, hitCd: 0,
                        spawnT: c.crackDur, cd: 1.2 + dni * 0.8,
                        aimT: 0, aimSide: -1, laserT: 0, lx: 0, ly: 0 });
      }
      B.debris.length = 0;
      pushEv(st, { k: 'dronespawn', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: c.droneN });
      boss.r = c.coreR;
      // v6: shock + bell deferred to transform completion (above)
      B.phaseShockPending = true;
      pushEv(st, { k: 'hmcrack', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 0 });
    }
    // ---- 발악: gravity inversion once at HP<=20% (preempts scheduler)
    if (B.phase >= 2 && !B.invUsed && boss.hp <= boss.maxHp * c.invAt &&
        B.crackT <= 0 && (!B.cast || B.cast.kind !== 'inversion')) {
      B.invUsed = true;
      hmCastStart(st, 'inversion');
    }
    // ---- wall-slam billing for flings / nova / inversion
    for (var wk in B.wall) {
      var wf = B.wall[wk], wv = st.b[+wk];
      if (!wv || !(wv.hp > 0) || st.t > wf.t) { delete B.wall[wk]; continue; }
      if (st.t < wf.armAt) continue;
      var atWall = wv.x <= wv.r + 0.35 || wv.x >= W - wv.r - 0.35 ||
                   wv.y <= wv.r + 0.35 || wv.y >= H - wv.r - 0.35;
      if (atWall) {
        delete B.wall[wk];
        B.stats.wallHits++;
        hurt(st, boss, wv, wf.dmg, wv.x, wv.y, 'hmwall', false);
        pushEv(st, { k: 'hmwallfx', x: wv.x, y: wv.y, s: B.side, v: wv.side, c: 'hollowmoon', d: wf.dmg });
      }
    }
    // ---- debris orbit (phase 1 only; orbit + respawn, never launched)
    var orbitSpd = 0.65;
    for (i = B.debris.length - 1; i >= 0; i--) {
      var db = B.debris[i];
      if (db.state === 'orbit') {
        if (db.spawnT > 0) db.spawnT -= dt;
        db.ang += orbitSpd * dt;
        db.x = boss.x + Math.cos(db.ang) * (boss.r + 3.6);
        db.y = boss.y + Math.sin(db.ang) * (boss.r + 3.6);
        if (db.hitCd > 0) db.hitCd -= dt;
        // party bodies / bullets breaking the rock -> boss bonus damage
        var broke = false;
        for (j = 0; j < party.length && !broke; j++) {
          var pv = party[j];
          if (len2(pv.x - db.x, pv.y - db.y) < pv.r + db.r && db.hitCd <= 0) {
            db.hitCd = 0.45; db.hp -= 8;
            hurt(st, boss, pv, 3.15, db.x, db.y, 'debrishit', false);
            pushEv(st, { k: 'debrischip', x: db.x, y: db.y, s: B.side, v: pv.side, c: 'hollowmoon', d: db.hp });
            if (db.hp <= 0) broke = true;
          }
        }
        for (j = 0; j < st.bullets.length && !broke; j++) {
          var bl = st.bullets[j];
          if (bl && len2(bl.x - db.x, bl.y - db.y) < db.r + 1) {
            db.hp -= 8; bl.dead = true;
            if (db.hp <= 0) broke = true;
          }
        }
        if (broke) {
          B.stats.debrisBroken++;
          boss.hp = Math.max(0, boss.hp - c.debrisBonus);
          boss.flash = 1;
          pushEv(st, { k: 'debrisbreak', x: db.x, y: db.y, s: B.side, c: 'hollowmoon', d: c.debrisBonus });
          db.state = 'gone'; db.t = c.debrisRespawn; db.hp = c.debrisHp;
        }
      } else { // gone: respawn into orbit
        db.t -= dt;
        if (db.t <= 0 && B.phase === 1) { db.state = 'orbit'; db.hp = c.debrisHp; db.spawnT = 0.45; }
      }
    }
    // ---- mortar rocks: arc in, then roll as obstacles
    for (i = B.rocks.length - 1; i >= 0; i--) {
      var rk = B.rocks[i];
      if (rk.mode === 'arc') {
        rk.at += dt;
        var rp = clamp(rk.at / rk.adur, 0, 1);
        rk.x = rk.sx + (rk.tx - rk.sx) * rp;
        rk.y = rk.sy + (rk.ty - rk.sy) * rp;
        rk.z = Math.sin(rp * Math.PI) * 14;
        if (rp >= 1) {
          rk.mode = 'roll'; rk.z = 0; rk.t = c.rockDur;
          rk.vx = (rk.tx - rk.sx) * 0.55; rk.vy = (rk.ty - rk.sy) * 0.55 + 14;
          B.stats.mortarHits += bossShock(st, rk.x, rk.y, c.mortarR,
                                           c.mortarDmg, c.mortarKnock, 'mortarhit', false);
          pushEv(st, { k: 'mortarland', x: rk.x, y: rk.y, s: B.side, c: 'hollowmoon', d: 0 });
        }
      } else {
        rk.t -= dt;
        rk.x += rk.vx * dt; rk.y += rk.vy * dt;
        rk.vx *= 1 - 0.55 * dt; rk.vy *= 1 - 0.55 * dt;
        if (rk.x < rk.r) { rk.x = rk.r; rk.vx = Math.abs(rk.vx) * 0.85; }
        else if (rk.x > W - rk.r) { rk.x = W - rk.r; rk.vx = -Math.abs(rk.vx) * 0.85; }
        if (rk.y < rk.r) { rk.y = rk.r; rk.vy = Math.abs(rk.vy) * 0.85; }
        else if (rk.y > H - rk.r) { rk.y = H - rk.r; rk.vy = -Math.abs(rk.vy) * 0.85; }
        for (j = 0; j < party.length; j++) {
          var rv = party[j];
          var rdx = rv.x - rk.x, rdy = rv.y - rk.y, rd = len2(rdx, rdy);
          if (rd > 0.01 && rd < rv.r + rk.r) {
            rv.x = rk.x + rdx / rd * (rv.r + rk.r + 0.02);
            rv.y = rk.y + rdy / rd * (rv.r + rk.r + 0.02);
            clampInside(rv);
            var rsp = len2(rk.vx, rk.vy);
            if (rsp > 12 && st.t - (rk.hitCd[rv.side] || -9) >= 0.7) {
              rk.hitCd[rv.side] = st.t; B.stats.rockHits++;
              hurt(st, boss, rv, c.rockDmg, rk.x, rk.y, 'rockhit', false);
            }
            rk.vx -= rdx / rd * 10; rk.vy -= rdy / rd * 10;
          }
        }
        if (rk.t <= 0) B.rocks.splice(i, 1);
      }
    }
    // ---- cursor drones (phase 2): orbit the core, aim, laser
    if (B.phase >= 2 && B.drones) {
      B.droneAng = (B.droneAng || 0) + 0.55 * dt;
      for (i = B.drones.length - 1; i >= 0; i--) {
        var dr = B.drones[i];
        // slot phase always derived from the shared base angle, so a
        // respawning drone returns to its own empty slot (v8)
        dr.ang = B.droneAng + (dr.slot || 0) * TAU / c.droneN;
        if (dr.state === 'gone') {
          dr.t -= dt;
          if (dr.t <= 0) { dr.state = 'orbit'; dr.hp = c.droneHp; dr.spawnT = 0.45; dr.cd = 1.0; dr.aimT = 0; }
          continue;
        }
        if (dr.spawnT > 0) dr.spawnT -= dt;
        if (dr.hitCd > 0) dr.hitCd -= dt;
        if (dr.laserT > 0) dr.laserT -= dt;
        var drR = boss.r + 7.5;
        dr.x = boss.x + Math.cos(dr.ang) * drR;
        dr.y = boss.y + Math.sin(dr.ang) * drR;
        // party bodies / bullets breaking the drone (no boss bonus)
        var drBroke = false;
        for (j = 0; j < party.length && !drBroke; j++) {
          var dv = party[j];
          if (len2(dv.x - dr.x, dv.y - dr.y) < dv.r + dr.r && dr.hitCd <= 0) {
            dr.hitCd = 0.45; dr.hp -= 8;
            pushEv(st, { k: 'dronechip', x: dr.x, y: dr.y, s: B.side, v: dv.side, c: 'hollowmoon', d: dr.hp });
            if (dr.hp <= 0) drBroke = true;
          }
        }
        for (j = 0; j < st.bullets.length && !drBroke; j++) {
          var dbl = st.bullets[j];
          if (dbl && dbl.team !== B.team && len2(dbl.x - dr.x, dbl.y - dr.y) < dr.r + 1) {
            dr.hp -= 8; dbl.dead = true;
            if (dr.hp <= 0) drBroke = true;
          }
        }
        if (drBroke) {
          B.stats.droneBroken++;
          pushEv(st, { k: 'dronebreak', x: dr.x, y: dr.y, s: B.side, c: 'hollowmoon', d: 0 });
          dr.state = 'gone'; dr.t = c.droneRespawn; dr.hp = c.droneHp; dr.aimT = 0;
          continue;
        }
        if (B.crackT > 0 || !party.length) continue;
        if (dr.aimT > 0) {
          dr.aimT -= dt;
          var at = st.b[dr.aimSide];
          if (at && at.hp > 0) { dr.lx = at.x; dr.ly = at.y; }
          if (dr.aimT <= 0 && at && at.hp > 0) {
            dr.laserT = 0.18; dr.cd = c.droneCd;
            B.stats.droneShots++;
            hurt(st, boss, at, c.droneDmg, at.x, at.y, 'dronelaser', false);
            pushEv(st, { k: 'dronelaser', x: dr.x, y: dr.y, s: B.side, v: at.side, c: 'hollowmoon', d: 0 });
          } else if (dr.aimT <= 0) dr.cd = 0.6;
        } else {
          dr.cd -= dt;
          if (dr.cd <= 0) {
            var best = null, bd = 1e18;
            for (j = 0; j < party.length; j++) {
              var dd = len2(party[j].x - dr.x, party[j].y - dr.y);
              if (dd < bd) { bd = dd; best = party[j]; }
            }
            if (best) {
              dr.aimSide = best.side; dr.aimT = c.droneTele;
              dr.lx = best.x; dr.ly = best.y;
              pushEv(st, { k: 'dronetele', x: dr.x, y: dr.y, s: B.side, v: best.side, c: 'hollowmoon', d: 0 });
            } else dr.cd = 0.6;
          }
        }
      }
    }
    // ---- gear ring (phase 2): rotation, tooth contact, gap = safe
    if (B.phase >= 2) {
      B.gearAng += B.gearDir * B.gearSpd * dt;
      B.gearSpd += (0.9 - B.gearSpd) * Math.min(1, dt * 0.8);
      var gearR = boss.r + 2.6;
      for (i = 0; i < party.length; i++) {
        var gv = party[i];
        var gdx = gv.x - boss.x, gdy = gv.y - boss.y, gd = len2(gdx, gdy);
        if (gd < gearR + gv.r * 0.55 && gd > boss.r * 0.55 &&
            hmToothAt(B, Math.atan2(gdy, gdx)) &&
            st.t - (B.gearCd[gv.side] || -9) >= 1.3) {
          B.gearCd[gv.side] = st.t; B.stats.gearHits++;
          hurt(st, boss, gv, c.gearDmg, gv.x, gv.y, 'gearhit', false);
        }
      }
    }
    // ---- gravity inversion active: the party falls UP
    if (B.invT > 0) {
      B.invT -= dt;
      for (i = 0; i < party.length; i++) {
        var iv = party[i];
        if (iv.pin || knockImmune(iv)) continue;
        iv.vy -= 230 * dt;
        iv.kvy -= 60 * dt;
      }
      if (B.invT <= 0) {
        pushEv(st, { k: 'invend', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 0 });
        for (i = 0; i < party.length; i++)
          hmFling(st, party[i], 0, 1, 55, 0);
      }
    }
    // ---- pattern scheduler (one cast at a time)
    var kinds = B.phase >= 2 ? ['gear', 'pull'] : ['tide', 'mortar'];
    var allKinds = ['tide', 'mortar', 'gear', 'pull'];
    for (i = 0; i < allKinds.length; i++) B.cds[allKinds[i]] -= dt;
    if (B.cast) {
      var cast = B.cast;
      cast.t -= dt;
      if (cast.kind === 'tide' && cast.stage === 1) {
        // 쭉 빨아들이기: positional drag onto the hold ring (clones too),
        // then 터뜨리기: radial burst fling + wall billing
        for (i = 0; i < party.length; i++)
          hmDrag(st, party[i], boss.x, boss.y,
                 boss.r + party[i].r + c.tideHold, c.tideSpd, 0.35, dt);
        for (i = 0; i < st.clones.length; i++) {
          var tcl = st.clones[i];
          if (tcl.team !== B.team && !tcl.dead && tcl.hp > 0)
            hmDrag(st, tcl, boss.x, boss.y,
                   boss.r + tcl.r + c.tideHold, c.tideSpd, 0.35, dt);
        }
        if (cast.t <= 0) {
          B.cast = null; B.cds.tide = c.tideCd;
          for (i = 0; i < party.length; i++) {
            var fv2 = party[i];
            var fdx = fv2.x - boss.x, fdy = fv2.y - boss.y, fd = len2(fdx, fdy) || 1;
            hmFling(st, fv2, fdx / fd + (-fdy / fd) * 0.35,
                    fdy / fd + (fdx / fd) * 0.35, c.tideFling, c.tideWallDmg);
          }
          pushEv(st, { k: 'tidefling', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: party.length });
        }
      } else if (cast.kind === 'pull' && cast.stage === 1) {
        // 토성 필살기급 흡인: 120 u/s positional drag onto the core
        // surface (clones too), then OVERLOAD NOVA radial blast
        for (i = 0; i < party.length; i++)
          hmDrag(st, party[i], boss.x, boss.y,
                 boss.r + party[i].r + 0.5, c.pullSpd, 0.18, dt);
        for (i = 0; i < st.clones.length; i++) {
          var pcl = st.clones[i];
          if (pcl.team !== B.team && !pcl.dead && pcl.hp > 0)
            hmDrag(st, pcl, boss.x, boss.y,
                   boss.r + pcl.r + 0.5, c.pullSpd, 0.18, dt);
        }
        if (cast.t <= 0) {
          B.cast = null; B.cds.pull = c.pullCd;
          B.stats.novaHits += bossShock(st, boss.x, boss.y, 46,
                                        c.novaDmg, c.novaKnock, 'novahit', false);
          for (i = 0; i < party.length; i++) {
            party[i].kHold = Math.max(party[i].kHold || 0, 0.6);
            hmWallArm(st, party[i], c.novaWallDmg);
          }
          pushEv(st, { k: 'nova', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: party.length });
        }
      } else if (cast.kind === 'mortar' && cast.stage === 0) {
        if (cast.t > c.mortarLock) {
          for (i = 0; i < cast.marks.length; i++) {
            var mv = st.b[cast.marks[i].side];
            if (mv && mv.hp > 0) {
              cast.marks[i].x = clamp(mv.x + mv.vx * 0.10, 5, W - 5);
              cast.marks[i].y = clamp(mv.y + mv.vy * 0.10, 5, H - 5);
            }
          }
        }
        if (cast.t <= 0) {
          B.cast = null; B.cds.mortar = c.mortarCd;
          for (i = 0; i < cast.marks.length; i++) {
            B.rocks.push({ mode: 'arc', sx: boss.x, sy: boss.y + boss.r * 0.5,
                           tx: cast.marks[i].x, ty: cast.marks[i].y,
                           x: boss.x, y: boss.y, z: 0, at: -i * 0.16,
                           adur: 0.85, r: c.rockR, t: c.rockDur,
                           vx: 0, vy: 0, hitCd: {} });
          }
          pushEv(st, { k: 'mortar', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: cast.marks.length });
        }
      } else if (cast.t <= 0) {
        var kind0 = cast.kind;
        B.cast = null;
        if (kind0 === 'tide') {
          cast.stage = 1; cast.t = c.tidePull; cast.dur = c.tidePull;
          B.cast = cast;
          pushEv(st, { k: 'tide', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 0 });
        } else if (kind0 === 'pull') {
          cast.stage = 1; cast.t = c.pullDur; cast.dur = c.pullDur;
          B.cast = cast;
          pushEv(st, { k: 'corepull', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 0 });
        } else if (kind0 === 'gear') {
          B.cds.gear = c.gearCd;
          B.gearDir = -B.gearDir; B.gearSpd = 2.6;
          pushEv(st, { k: 'gearsaw', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: B.gearDir });
        } else if (kind0 === 'inversion') {
          B.invT = c.invDur;
          for (i = 0; i < party.length; i++) hmWallArm(st, party[i], c.invWallDmg);
          pushEv(st, { k: 'inversion', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 0 });
          pushEv(st, { k: 'hmbell', x: boss.x, y: boss.y, s: B.side, c: 'hollowmoon', d: 1 });
        }
      }
    } else if (B.crackT <= 0 && B.invT <= 0) {
      var ready = null, overdue = 1e18;
      for (i = 0; i < kinds.length; i++) {
        var k2 = kinds[i];
        if (B.cds[k2] > 0) continue;
        if (B.cds[k2] < overdue) { overdue = B.cds[k2]; ready = k2; }
      }
      if (ready) hmCastStart(st, ready);
    }
    var nextIn = 1e18;
    for (i = 0; i < kinds.length; i++)
      if (B.cds[kinds[i]] < nextIn) nextIn = B.cds[kinds[i]];
    boss.ult = B.cast ? 1 : clamp(1 - Math.max(0, nextIn) / 8, 0, 1);
  }

  /* ========================================================================
     RAID — TIME BOMB BOSS (3 vs boss) · v23.6.3
     ------------------------------------------------------------------------
     A classic cartoon time bomb seated like every other RAID boss
     ({ id:'timebomb', boss:true }): a big (r 14.4 -> 1.5x the old sandbag),
     weightless (moonOff, no floor hop) charcoal ball drifting at its own slow
     speed (11 u/s) and bouncing off all four walls. It has NO attack of any
     kind — no weapon (no omega), no contactDmg, no ultimate (no ultDur), no
     pattern tick — so a party member can never be hurt by it (damage 0; hit
     knockback / flash / sfx on the bomb itself all stay the ordinary ones).
       · HP .......... cfg.hp (TIMEBOMB_CFG.hp, 1,000..1,500 range)
       · countdown ... cfg.time = 60.0 s (st.maxT, the match clock)
       · DEFUSED ..... the bomb's HP is spent inside the 60.0 s -> the party
                       wins (st.defused = true, `defused` event, party clears)
       · BOOM ........ the 60.0 s clock runs out with the bomb alive -> the
                       blast wipes the party (every party body HP 0, team 1 =
                       the bomb wins: st.boom = true, `boom` event)
     Every other RAID boss (spider / pyramid / hollowmoon) never enters these
     branches: st.boss.kind is checked everywhere. 1v1 / 2v2 / FFA never carry
     st.boss at all.
     ====================================================================== */
  var TIMEBOMB_CH = {
    id: 'timebomb', en: 'TIME BOMB', ko: '시한폭탄', icon: '💣',
    r: 14.4, speed: 11, pw: 0,     // 1.5x sandbag size, slow drift, deals no damage
    ultName: 'TIME BOMB', ultKind: 'boss'   // no ultDur: ultStep no-ops
  };
  var TIMEBOMB_CFG = {
    // v23.6.3 — HP picked by the V8 random 3-party sweep (500 games across the
    // 1,000..1,500 range): 1,300 -> 150 clears / 500 = 30.2 % clear (bomb wins
    // 69.8 %) — the closest to the confirmed 70 % bomb / 30 % clear target.
    hp: 1300,
    time: 60.0,      // the countdown (st.maxT): 60.0 s to defuse
    hitCap: 0        // no shell: every point of damage lands on the bomb
  };

  function createMulti(cfg) {
    cfg = cfg || {};
    var fighters = cfg.fighters || [];
    var seed = (cfg.seed === undefined ? 1 : cfg.seed) >>> 0;
    var n = fighters.length;
    var st = {
      mode: 'multi', multi: true, seed: seed, rng: mulberry32(seed),
      L: fighters[0] ? charOf(fighters[0].id || 'sword').id : 'sword',
      R: fighters[1] ? charOf(fighters[1].id || 'speedy').id : 'speedy',
      dmgMul: (isFinite(cfg.dmgMul) && cfg.dmgMul > 0) ? cfg.dmgMul : 1,
      t: 0, over: false, winner: -1, winnerTeam: -1, timeout: false,
      quiet: !!cfg.quiet, ev: [], b: [], clones: [], bullets: [],
      bombs: [], chips: [], tEnd: 0, order: 0,
      koFlash: 0, shake: 0, hkHold: 0,
      venom: [], ultN: [], ultAt: [], elim: [], out: [],
      defused: false, boom: false     // 💣 TIME BOMB ending flags (consumed by the page / simulateMulti)
    };
    var rng = st.rng, i;
    for (i = 0; i < n; i++) {
      st.venom.push({ n: 0, stacks: [], acc: 0, emitT: 0 });
      st.ultN.push(0); st.ultAt.push([]); st.out.push(false);
    }
    for (i = 0; i < n; i++) {
      var f = fighters[i] || {};
      // 🕷️ RAID: the boss seat builds from its own stat line, never CHARS
      var ch = (f.boss && f.id === 'spider') ? SPIDER_CH
             : (f.boss && f.id === 'pyramid') ? PYRAMID_CH
             : (f.boss && f.id === 'hollowmoon') ? HOLLOWMOON_CH
             : (f.boss && f.id === 'timebomb') ? TIMEBOMB_CH
             : charOf(f.id || 'sword');
      var b = bodyOf(i, ch);
      b.team = (f.team === undefined) ? i : f.team;
      b.idx = i; b.slot = i;
      // per-fighter sequence offsets: two vampires / swords / rooks on the
      // floor must never share a cut-mark number (swN / ultCast / rkDashSeq
      // are compared for equality against marks on victims)
      b.swN = i * 1000000; b.ultCast = i * 1000000; b.rkDashSeq = i * 1000000;
      // explicit, opt-in overrides (FFA HP, boss skeleton): never read by
      // the 1v1/2v2 paths
      if (f.hp !== undefined) { b.hp = f.hp; b.maxHp = f.maxHp === undefined ? f.hp : f.maxHp; }
      if (f.r !== undefined) b.r = f.r;
      if (f.pw !== undefined) b.pw = f.pw;
      if (f.boss) b.boss = true;
      if (b.boss && (b.id === 'spider' || b.id === 'pyramid' || b.id === 'hollowmoon' || b.id === 'timebomb')) {
        var isPyr = b.id === 'pyramid', isHm = b.id === 'hollowmoon', isTb = b.id === 'timebomb';
        var bcfg = {}, bk, baseCfg = isPyr ? PYRAMID_CFG : isHm ? HOLLOWMOON_CFG : isTb ? TIMEBOMB_CFG : BOSS_CFG;
        for (bk in baseCfg) bcfg[bk] = baseCfg[bk];
        if (cfg.bossCfg) for (bk in cfg.bossCfg) bcfg[bk] = cfg.bossCfg[bk];
        if (f.hp === undefined) { b.hp = bcfg.hp; b.maxHp = bcfg.hp; }
        st.boss = isTb ? {
          side: i, team: b.team, cfg: bcfg, phase: 1, phaseAt: -1,
          kind: 'timebomb', fixed: false,
          cast: null, pools: [], webs: [], invuln: 0, hidden: false,
          cds: {}, stats: { cast: {} }
        } : isHm ? {
          side: i, team: b.team, cfg: bcfg, phase: 1, phaseAt: -1,
          kind: 'hollowmoon', fixed: true,
          cast: null, pools: [], webs: [], debris: [], drones: [],
          rocks: [], wall: {}, gearCd: {},
          invuln: 0, hidden: false, crackT: 0, invUsed: false, invT: 0,
          gearAng: 0, gearDir: 1, gearSpd: 0.9, droneAng: 0, driftPh: rng() * TAU,
          cds: { tide: bcfg.tideFirst, mortar: bcfg.mortarFirst,
                 gear: bcfg.gearFirst, pull: bcfg.pullFirst },
          stats: { cast: { tide: 0, mortar: 0, gear: 0,
                           pull: 0, inversion: 0 },
                   wallHits: 0, mortarHits: 0, rockHits: 0,
                   debrisBroken: 0, gearHits: 0, novaHits: 0,
                   droneShots: 0, droneBroken: 0 }
        } : isPyr ? {
          side: i, team: b.team, cfg: bcfg, phase: 1, phaseAt: -1,
          kind: 'pyramid', fixed: true,
          cast: null, pools: [], webs: [], rings: [], orbs: [], pillars: [],
          invuln: 0, hidden: false, sweepDir: 1,
          touchCd: {}, barImmune: {},
          cds: { gaze: bcfg.gazeFirst, ring: bcfg.ringFirst,
                 sweep: bcfg.sweepFirst, barrage: bcfg.barFirst,
                 pillar: bcfg.pillarFirst },
          stats: { cast: { gaze: 0, ring: 0, sweep: 0, barrage: 0, pillar: 0 },
                   gazeHits: 0, sweepHits: 0, barHits: 0, ringHits: 0,
                   pillarHits: 0 }
        } : {
          side: i, team: b.team, cfg: bcfg, phase: 1, phaseAt: -1,
          kind: 'spider', fixed: false,
          cast: null, pools: [], webs: [], invuln: 0, hidden: false,
          cds: { web: bcfg.webFirst, brood: bcfg.broodFirst,
                 pool: bcfg.poolFirst, tele: bcfg.teleFirst },
          stats: { cast: { web: 0, brood: 0, pool: 0, tele: 0 },
                   webHit: 0, broodSpawned: 0, poolDmg: 0, teleHits: 0 }
        };
        b.webT = 0;
        // 💣 TIME BOMB — the match clock IS the countdown (st.maxT), every
        // other mode keeps reading STATS.maxTime
        if (isTb) st.maxT = bcfg.time || 60.0;
      }
      // ring spawn, one seat per fighter, same launch rules as 1v1
      var ang = -Math.PI / 2 + (i * TAU / Math.max(1, n)) + (rng() - 0.5) * 0.20;
      var rad = W * (n <= 2 ? 0.20 : 0.31);
      b.x = f.x === undefined ? W * 0.5 + Math.cos(ang) * rad : f.x;
      b.y = f.y === undefined ? H * 0.5 + Math.sin(ang) * rad : f.y;
      if (b.boss && f.x === undefined) { b.x = W * 0.5; b.y = H * 0.5; }
      if (b.boss && b.id === 'hollowmoon' && f.y === undefined) {
        b.y = bcfg.homeY;
        for (var di = 0; di < bcfg.debrisN; di++)
          st.boss.debris.push({ ang: di * TAU / bcfg.debrisN, state: 'orbit',
                                x: b.x, y: b.y, vx: 0, vy: 0, t: 0,
                                hp: bcfg.debrisHp, hitCd: 0, r: 2.2, spawnT: 0 });
        // party starts in the lower arena, under the moon
        var pxs = [0.24, 0.5, 0.76];
        for (var pi = 0; pi < st.b.length; pi++) {
          if (st.b[pi].boss) continue;
          st.b[pi].x = W * pxs[pi % 3];
          st.b[pi].y = H * 0.78;
        }
      }
      clampInside(b);
      var a0 = launchAngle(rng);
      var jit = 0.980 + rng() * 0.040;
      b.vx = Math.cos(a0) * b.base * jit;
      b.vy = Math.sin(a0) * b.base * jit;
      b.spdJit = jit;
      if (b.id === 'rook') {
        var rs = rookSnapAxis(b.vx, b.vy); b.vx = rs.x; b.vy = rs.y;
        b.rkAxis = rs.x !== 0 ? 0 : 1;
        b.rkSign = rs.x !== 0 ? (rs.x >= 0 ? 1 : -1) : (rs.y >= 0 ? 1 : -1);
      }
      b.wep.ang = rng() * TAU;
      b.wep.angVel = (ch.omega || 0) * (0.985 + rng() * 0.03);
      b.jit = ch.omega ? b.wep.angVel / ch.omega : 1;
      b.ang = b.wep.ang;
      if (ch.swingArc) { b.restA = b.wep.ang; b.restInit = true; }
      if (b.id === 'clone') b.dmg = cellDmg(ch, 1);
      st.b.push(b);
    }
    st.fighters = st.b;
    // 💣 TIME BOMB — the bomb opens dead centre and the party in the lower
    // arena, all ≥ 23 u from the bomb centre (bomb r 14.4 + roster r ≤ 7 ->
    // ≥ 2 u air on every wall) and ≥ 19 u apart: zero opening overlap for
    // every 3-fighter party. The ordinary ring spawn above already drew its
    // rng values, so every other boss keeps its exact old opening layout.
    if (st.boss && st.boss.kind === 'timebomb') {
      var tbB = st.b[st.boss.side];
      tbB.x = W * 0.5; tbB.y = H * 0.5;
      var tbPx = [0.20, 0.50, 0.80], tbPk = 0;
      for (var tbi = 0; tbi < st.b.length; tbi++) {
        if (tbi === st.boss.side) continue;
        st.b[tbi].x = W * tbPx[tbPk % 3];
        st.b[tbi].y = H * 0.86;
        tbPk++;
      }
      for (var tbi2 = 0; tbi2 < st.b.length; tbi2++) clampInside(st.b[tbi2]);
    }
    return st;
  }

  function stepMulti(st, dt) {
    if (dt === undefined) dt = DT;
    if (!st.over) chronosScales(st);   // ⏳ CHRONOS — the boss tick reads boss.ts
    if (st.boss && !st.over) {
      if (st.boss.kind === 'pyramid') pyrTick(st, dt);
      else if (st.boss.kind === 'hollowmoon') hmTick(st, dt);
      else if (st.boss.kind === 'spider') bossTick(st, dt);
      // 💣 timebomb: no pattern tick — a pure weightless sandbag with a clock
    }
    stepN(st, dt, true);
  }

  function simulateMulti(cfg) {
    cfg = cfg || {};
    var st = createMulti({ fighters: cfg.fighters, seed: cfg.seed, quiet: true, dmgMul: cfg.dmgMul, bossCfg: cfg.bossCfg });
    var maxT = cfg.maxT || STATS.maxTime;
    var guard = Math.ceil(maxT / DT) + 8;
    while (!st.over && guard-- > 0) stepMulti(st, DT);
    var hp = [], placement = [], i;
    for (i = 0; i < st.b.length; i++) hp.push(hpTotal(st, i));
    // placement: winner team first (by remaining HP), then reverse elim order
    var ranked = [];
    for (i = 0; i < st.b.length; i++) {
      if (st.elim.indexOf(i) < 0) ranked.push(i);
    }
    ranked.sort(function (x, y) { return hp[y] - hp[x]; });
    for (i = st.elim.length - 1; i >= 0; i--) ranked.push(st.elim[i]);
    for (i = 0; i < ranked.length; i++) placement[ranked[i]] = i + 1;
    return {
      winner: st.over ? st.winner : -1,
      winnerTeam: st.over ? st.winnerTeam : -1,
      t: st.tEnd || st.t, hp: hp, elim: st.elim.slice(),
      placement: placement, ultras: st.ultN.slice(),
      timeout: !!st.timeout, over: st.over, seed: st.seed,
      tEnd: st.tEnd, defused: !!st.defused, boom: !!st.boom,
      bossHp: st.boss ? Math.max(0, st.b[st.boss.side].hp) : 0,
      boss: st.boss ? { phase: st.boss.phase, phaseAt: st.boss.phaseAt,
                        stats: st.boss.stats } : null
    };
  }

  // Post-match coast: after st.over is set, keep the surviving fighter(s)
  // moving and bouncing with the exact arena physics (moonPull + moonHop +
  // sub-stepped wall bounce), while clearing any active pin/ultHeld lock.
  function coastWinner(st, dt) {
    if (!st || !st.over) return;
    if (dt === undefined) dt = DT;
    if (st.multi) {
      // 💣 TIME BOMB's blast consumes the bomb and the whole party: nobody coasts
      if (st.boss && st.boss.kind === 'timebomb' && st.boom) return;
      for (var mi = 0; mi < st.fighters.length; mi++) {
        var mf = st.fighters[mi];
        if (mf.team === st.winnerTeam && mf.hp > 0) coastBody(st, mf, dt);
      }
      return;
    }
    if (st.mode === '2v2') {
      for (var ci = 0; ci < st.fighters.length; ci++) {
        var cf = st.fighters[ci];
        if (cf.team === st.winner && cf.hp > 0) coastBody(st, cf, dt);
      }
      return;
    }
    if (st.winner !== 0 && st.winner !== 1) return;
    var wb = st.b[st.winner];
    if (!wb || !(wb.hp > 0)) return;
    coastBody(st, wb, dt);
  }

  // one surviving body coasts with the arena's own physics (the 1v1 code,
  // unchanged — coastWinner calls it with the winner for 1v1, and with every
  // surviving member of the winning team for 2v2)
  function coastBody(st, wb, dt) {
    if (wb.ultHeld) {
      wb.ultHeld = false;
      var spd = wb.base * (wb.spdBoost || 1) * (wb.spdJit || 1);
      wb.vx = Math.cos(wb.ang || 0) * spd;
      wb.vy = Math.sin(wb.ang || 0) * spd;
    }
    wb.pin = false;
    var cur = len2(wb.vx, wb.vy);
    var want = wb.base * (wb.spdBoost || 1) * (wb.spdJit || 1);
    if (cur < 1) {
      wb.vx = Math.cos(wb.ang || 0.7) * want;
      wb.vy = Math.sin(wb.ang || 0.7) * want;
    }
    moveBody(st, wb, dt);
    if (wb.id === 'matador') capeStep(st, wb, dt);   // 🐂 the coat keeps flowing
    if (wb.wep && wb.wep.angVel) {
      wb.wep.ang = (wb.wep.ang + wb.wep.angVel * dt) % TAU;
      wb.ang = wb.wep.ang;
    }
    if (wb.id === 'clone' && st.clones) {
      for (var i = 0; i < st.clones.length; i++) {
        var cl = st.clones[i];
        if (cl && cl.hp > 0) {
          cl.pin = false; cl.ultHeld = false;
          moveBody(st, cl, dt);
        }
      }
    }
  }

  /* ------------------------------------------------------- headless match */
  function simulate(cfg) {
    cfg = cfg || {};
    var st = create({ mode: cfg.mode, L: cfg.L, R: cfg.R, seed: cfg.seed, quiet: true });
    var maxT = cfg.maxT || STATS.maxTime;
    var guard = Math.ceil(maxT / DT) + 8;
    while (!st.over && guard-- > 0) step(st, DT);
    var hpOut = st.mode === '2v2' ? [teamHp(st, 0), teamHp(st, 1)] : [hpTotal(st, 0), hpTotal(st, 1)];
    return {
      winner: st.over ? st.winner : -1,
      t: st.tEnd || st.t,
      hp: hpOut,
      L: st.L, R: st.R, seed: st.seed,
      ultras: st.ultN, ultAt: st.ultAt,
      over: st.over
    };
  }

  /* ------------------------------------------------------- balance patching */
  function setBalance(json) {
    var cfg = typeof json === 'string' ? JSON.parse(json) : json;
    if (!cfg) return;
    for (var k in cfg) {
      if (!Object.prototype.hasOwnProperty.call(cfg, k)) continue;
      if (Object.prototype.hasOwnProperty.call(STATS, k)) {
        STATS[k] = cfg[k];
      } else if (BYID[k] && cfg[k] && typeof cfg[k] === 'object') {
        for (var p in cfg[k]) {
          if (Object.prototype.hasOwnProperty.call(cfg[k], p)) BYID[k][p] = cfg[k][p];
        }
      } else if (BYID[k] && typeof cfg[k] === 'number') {
        BYID[k].pw = cfg[k];
      }
    }
  }

  function balanceSnapshot() {
    var o = { globalDmg: STATS.globalDmg };
    for (var i = 0; i < CHARS.length; i++) o[CHARS[i].id] = CHARS[i].pw;
    return o;
  }

  // round-robin aggregation, all in JS so only a small summary crosses over
  function runPairs(pairs, seeds, firstSeed) {
    var out = [];
    for (var p = 0; p < pairs.length; p++) {
      var A = pairs[p][0], B = pairs[p][1];
      var pa = 0, pb = 0;
      for (var q = 0; q < CHARS.length; q++) {
        if (CHARS[q].id === A) pa = q;
        if (CHARS[q].id === B) pb = q;
      }
      var rec = { a: A, b: B, wins: 0, games: 0, dur: 0, minD: 1e9, maxD: 0, close: 0, to: 0, hpDiff: 0 };
      for (var s = 0; s < seeds; s++) {
        var seed = (firstSeed + s * 7919 + (pa * 8 + pb) * 104729) >>> 0;
        var r = simulate({ L: A, R: B, seed: seed });
        if (!r.over) continue;
        rec.games++;
        if (r.winner === 0) rec.wins++;
        rec.dur += r.t;
        rec.hpDiff += Math.abs(r.hp[0] - r.hp[1]);
        if (r.t < rec.minD) rec.minD = r.t;
        if (r.t > rec.maxD) rec.maxD = r.t;
        if (r.t >= STATS.maxTime - 0.05) rec.to++;
        if (Math.abs(r.hp[0] - r.hp[1]) < 12) rec.close++;
      }
      out.push(rec);
    }
    return out;
  }

  function runRound(seeds, firstSeed) {
    var ids = [], pairs = [];
    for (var i = 0; i < CHARS.length; i++) ids.push(CHARS[i].id);
    for (var a = 0; a < ids.length; a++)
      for (var b = 0; b < ids.length; b++) pairs.push([ids[a], ids[b]]);
    return runPairs(pairs, seeds, firstSeed);
  }

  var API = {
    W: W, H: H, DT: DT,
    STATS: STATS, CHARS: CHARS, BYID: BYID,
    eggTick: eggTick, eggAddPoison: eggAddPoison,
    charOf: charOf, create: create, step: step, simulate: simulate, coastWinner: coastWinner,
    foeOf: foeOf, teamHp: teamHp, teamAlive: teamAlive,
    createMulti: createMulti, stepMulti: stepMulti, simulateMulti: simulateMulti,
    BOSS_CFG: BOSS_CFG, SPIDER_CH: SPIDER_CH, BROOD_CH: BROOD_CH,
    PYRAMID_CFG: PYRAMID_CFG, PYRAMID_CH: PYRAMID_CH,
    HOLLOWMOON_CFG: HOLLOWMOON_CFG, HOLLOWMOON_CH: HOLLOWMOON_CH,
    TIMEBOMB_CFG: TIMEBOMB_CFG, TIMEBOMB_CH: TIMEBOMB_CH,
    setBalance: setBalance, balanceSnapshot: balanceSnapshot, addVenom: addVenom,
    addVenomBody: addVenomBody, venomCount: venomCount,
    vampMul: vampMul, vampLow: vampLow,
    berserkRage: berserkRage, berserkAtk: berserkAtk, berserkSpdM: berserkSpdM,
    berserkLow: berserkLow, berserkAwake: berserkAwake, selfStabCost: selfStabCost,
    bloodCost: bloodCost, bloodDmg: bloodDmg, bloodTotal: bloodTotal, bloodPower: bloodPower,
    bloodBeamDur: bloodBeamDur, bloodTickDmg: bloodTickDmg, beamWall: beamWall,
    runRound: runRound, runPairs: runPairs,
    wepParts: wepParts, wepLen: wepLen,
    chronosHandParts: chronosHandParts, chronosScales: chronosScales,
    cloneCells: cloneCells, hpTotal: hpTotal, cellDmg: cellDmg
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.ArenaEngine = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
