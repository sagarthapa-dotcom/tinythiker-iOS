/**
 * Teeny-tiny Thinkers — Reading path engine. Pure logic, no DOM, no network: everything runs on the device.
 *
 * Three parts:
 *  1. UnitSessionEngine — the three-state adaptive machine for one unit (10 questions):
 *       GREEN  (standard)          4 picture choices. 2 mistakes in the last 4 GREEN questions → BLUE.
 *       BLUE   (guided practice)   2 choices (the answer + the item's guided distractor). 3 right in a row → GREEN.
 *                                  2 mistakes in BLUE → YELLOW.
 *       YELLOW (direct instruction) play stops; Pip teaches the rule and walks through 2 worked examples,
 *                                  then the child goes back to BLUE.
 *     Entering YELLOW twice on the same unit (across tries) sets needsSkillBuilder, which the grown-ups
 *     page shows with a printable practice sheet. A unit is COMPLETED when a run of 10 ends with ≥ 90%.
 *  2. Progress rules — unit status, Set A / Set B gating, level unlocking, the 60-second warm-up every
 *     4 hours of reading, weekly minutes targets and the daily streak.
 *  3. Speech helpers — phonemes are written /b/, /sh/ … in prompts. When a recorded phoneme clip exists
 *     the page plays it (never text-to-speech, which adds a "uh"); otherwise a written-out sound is used.
 *
 * Pattern: Reducer / finite state machine — every action returns a NEW state, and the page only renders
 * the state it holds. Telemetry events are appended to state.events for the page to store locally.
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTReading = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------------------------

  /** The three adaptive states. */
  const FSM = Object.freeze({ GREEN: 'GREEN', BLUE: 'BLUE', YELLOW: 'YELLOW' });
  /** Unit statuses, as stored in the child's progress. */
  const STATUS = Object.freeze({ LOCKED: 'LOCKED', IN_PROGRESS: 'IN_PROGRESS', STRUGGLING: 'STRUGGLING', COMPLETED: 'COMPLETED' });
  /** Telemetry event types. */
  const EVENT = Object.freeze({ ITEM_ANSWERED: 'ITEM_ANSWERED', STATE_TRANSITION: 'STATE_TRANSITION', UNIT_COMPLETED: 'UNIT_COMPLETED' });

  /** The tuning of the state machine; units can override any of these in masteryConfig. */
  const DEFAULT_MASTERY = Object.freeze({
    itemsPerUnit: 10,
    passAccuracy: 0.9, // ≥ 90% right in a run completes the unit
    greenWindow: 4, // look at the last 4 GREEN answers…
    greenErrorsToBlue: 2, // …2 mistakes among them → BLUE
    blueStreakToGreen: 3, // 3 right in a row in BLUE → back to GREEN
    blueErrorsToYellow: 2, // 2 mistakes in BLUE → YELLOW
    yellowForSkillBuilder: 2 // YELLOW twice on one unit → skill builder flag
  });

  /** Steps of the YELLOW lesson: the rule, then the two worked examples. */
  const LESSON_STEPS = 3;

  /** Minutes of reading between mandatory 60-second warm-ups (4 hours). */
  const WARMUP_EVERY_MIN = 240;
  /** How long a warm-up lasts, in seconds. */
  const WARMUP_SECONDS = 60;
  /** Weekly reading targets, in minutes, by grade band. */
  const WEEKLY_TARGET_MIN = Object.freeze({ PRE_K: 40, K_2: 60, G3_5: 80 });

  // ---------------------------------------------------------------------------------------------
  // 1. UnitSessionEngine
  // ---------------------------------------------------------------------------------------------

  /**
   * Starts a run through one unit.
   * @param {object} unit a curriculum unit ({ _id, items[], masteryConfig? })
   * @param {object} [progress] the child's saved progress for this unit (carries yellowStateEntries across runs)
   * @param {number} [now] start time in ms (tests pass a fixed clock)
   * @returns {object} session state
   */
  function newSession(unit, progress, now) {
    const cfg = Object.assign({}, DEFAULT_MASTERY, unit.masteryConfig || {});
    const m = (progress && progress.metrics) || {};
    return {
      unitId: unit._id,
      cfg,
      total: Math.min(cfg.itemsPerUnit, unit.items.length),
      index: 0, // the question being asked (0-based)
      fsm: FSM.GREEN,
      greenRecent: [], // last GREEN answers, true = right, newest last
      blueStreak: 0,
      blueErrors: 0,
      lessonStep: 0, // 0..LESSON_STEPS-1 while in YELLOW
      attempts: 0,
      correct: 0,
      blueEntries: m.blueStateEntries || 0,
      yellowEntries: m.yellowStateEntries || 0, // across runs, so the second YELLOW on a unit can raise the flag
      needsSkillBuilder: !!(progress && progress.interventionFlag && progress.interventionFlag.needsSkillBuilder),
      startedAt: now || 0,
      done: false,
      passed: false,
      events: []
    };
  }

  /**
   * Builds a telemetry event.
   * @param {string} type one of EVENT
   * @param {object} s the state it describes
   * @param {number} now timestamp in ms
   * @param {object} data extra fields
   */
  const event = (type, s, now, data) => ({ type, timestamp: now, meta: { unitId: s.unitId }, ...data });

  /**
   * Moves the machine to a new state and records the transition.
   * @param {object} s current state (already copied)
   * @param {string} to target FSM state
   * @param {number} now timestamp
   * @returns {object} new state
   */
  function moveTo(s, to, now) {
    const from = s.fsm;
    const next = { ...s, fsm: to, events: [...s.events, event(EVENT.STATE_TRANSITION, s, now, { from, to })] };
    if (to === FSM.BLUE) {
      next.blueStreak = 0;
      next.blueErrors = 0;
      if (from === FSM.GREEN) next.blueEntries = s.blueEntries + 1;
    }
    if (to === FSM.GREEN) next.greenRecent = [];
    if (to === FSM.YELLOW) {
      next.lessonStep = 0;
      next.yellowEntries = s.yellowEntries + 1;
      if (next.yellowEntries >= s.cfg.yellowForSkillBuilder) next.needsSkillBuilder = true;
    }
    return next;
  }

  /**
   * Ends the run when every question has been answered and no lesson is showing.
   * @param {object} s state after an answer or a finished lesson
   * @param {number} now timestamp
   */
  function maybeFinish(s, now) {
    if (s.index < s.total || s.fsm === FSM.YELLOW) return s;
    const accuracy = s.attempts ? s.correct / s.attempts : 0;
    const passed = accuracy >= s.cfg.passAccuracy;
    const events = passed ? [...s.events, event(EVENT.UNIT_COMPLETED, s, now, { accuracy })] : s.events;
    return { ...s, done: true, passed, events };
  }

  /**
   * Records one answer and applies the GREEN / BLUE / YELLOW rules.
   * Answers are ignored while a YELLOW lesson is showing or after the run has ended.
   * @param {object} s session state
   * @param {boolean} isRight whether the child picked the right answer
   * @param {number} [responseTimeMs] how long they took
   * @param {number} [now] timestamp in ms
   * @returns {object} new state
   */
  function answer(s, isRight, responseTimeMs, now) {
    if (s.done || s.fsm === FSM.YELLOW) return s;
    const t = now || 0;
    let n = {
      ...s,
      index: s.index + 1,
      attempts: s.attempts + 1,
      correct: s.correct + (isRight ? 1 : 0),
      events: [...s.events, event(EVENT.ITEM_ANSWERED, s, t, { itemIndex: s.index, correct: !!isRight, fsm: s.fsm, responseTimeMs: responseTimeMs || 0 })]
    };
    if (s.fsm === FSM.GREEN) {
      n.greenRecent = [...s.greenRecent, !!isRight].slice(-s.cfg.greenWindow);
      const errors = n.greenRecent.filter((r) => !r).length;
      if (errors >= s.cfg.greenErrorsToBlue) n = moveTo(n, FSM.BLUE, t);
    } else if (isRight) {
      n.blueStreak = s.blueStreak + 1;
      if (n.blueStreak >= s.cfg.blueStreakToGreen) n = moveTo(n, FSM.GREEN, t);
    } else {
      n.blueStreak = 0;
      n.blueErrors = s.blueErrors + 1;
      if (n.blueErrors >= s.cfg.blueErrorsToYellow) n = moveTo(n, FSM.YELLOW, t);
    }
    return maybeFinish(n, t);
  }

  /**
   * Moves the YELLOW lesson forward: rule → example 1 → example 2 → back to BLUE.
   * @param {object} s session state
   * @param {number} [now] timestamp
   * @returns {object} new state (unchanged outside YELLOW)
   */
  function lessonNext(s, now) {
    if (s.fsm !== FSM.YELLOW) return s;
    if (s.lessonStep < LESSON_STEPS - 1) return { ...s, lessonStep: s.lessonStep + 1 };
    return maybeFinish(moveTo(s, FSM.BLUE, now || 0), now || 0);
  }

  /**
   * The options the child sees for an item in the current state: all 4 in GREEN, and in BLUE only the
   * answer and the distractor marked isGuidedDistractor (kept in their original order).
   * @param {object} s session state
   * @param {object} item { options[], correctOptionId }
   */
  function visibleOptions(s, item) {
    if (s.fsm !== FSM.BLUE) return item.options;
    return item.options.filter((o) => o.id === item.correctOptionId || o.isGuidedDistractor);
  }

  /**
   * Folds a finished (or abandoned) run into the saved progress record for the unit.
   * @param {object|undefined} prev saved progress
   * @param {object} s the session state
   * @param {number} seconds time spent in this run
   * @returns {object} new progress record
   */
  function mergeProgress(prev, s, seconds) {
    const p = prev || {};
    const m = p.metrics || {};
    const attemptsTotal = (m.attemptsTotal || 0) + s.attempts;
    const correctTotal = (m.correctTotal || 0) + s.correct;
    const completed = p.status === STATUS.COMPLETED || (s.done && s.passed);
    // Struggling: a full run ended under 90%, a lesson was needed, or they left while in BLUE/YELLOW.
    const struggling = !completed && ((s.done && !s.passed) || s.yellowEntries > 0 || s.fsm !== FSM.GREEN);
    return {
      unitId: s.unitId,
      status: completed ? STATUS.COMPLETED : struggling ? STATUS.STRUGGLING : STATUS.IN_PROGRESS,
      currentFsmState: s.done ? FSM.GREEN : s.fsm,
      metrics: {
        attemptsTotal,
        correctTotal,
        accuracy: attemptsTotal ? Math.round((correctTotal / attemptsTotal) * 100) / 100 : 0,
        timeSpentSeconds: (m.timeSpentSeconds || 0) + Math.max(0, Math.round(seconds || 0)),
        blueStateEntries: s.blueEntries,
        yellowStateEntries: s.yellowEntries
      },
      interventionFlag: {
        needsSkillBuilder: s.needsSkillBuilder,
        // A grown-up's "done" mark stays only for a flag that was already raised; a new flag starts unmarked.
        teacherAcknowledged: !!(p.interventionFlag && p.interventionFlag.needsSkillBuilder && p.interventionFlag.teacherAcknowledged)
      }
    };
  }

  /**
   * Marks a unit's skill builder as practised at home (the "Mark done" box on the grown-ups page).
   * @param {object} progress the unit's progress record
   * @param {boolean} done ticked or not
   */
  function acknowledgeSkillBuilder(progress, done) {
    const f = progress.interventionFlag || {};
    return { ...progress, interventionFlag: { ...f, teacherAcknowledged: !!done } };
  }

  // ---------------------------------------------------------------------------------------------
  // 2. Progress rules
  // ---------------------------------------------------------------------------------------------

  /**
   * Status of every unit in a level, applying the Set B rule: Set B units of ALL activities stay
   * locked until every Set A unit of the level is COMPLETED.
   * @param {object} level { activities: [{ units: [{ _id, unitSet }] }] }
   * @param {object} progress map unitId → progress record
   * @returns {object} map unitId → status
   */
  function unitStatuses(level, progress) {
    const all = level.activities.flatMap((a) => a.units);
    const saved = (u) => (progress[u._id] && progress[u._id].status) || STATUS.IN_PROGRESS;
    const setADone = all.filter((u) => u.unitSet === 'A').every((u) => saved(u) === STATUS.COMPLETED);
    const out = {};
    for (const u of all) out[u._id] = u.unitSet === 'B' && !setADone ? STATUS.LOCKED : saved(u);
    return out;
  }

  /**
   * The next unit to play in an activity: the first one not COMPLETED and not LOCKED.
   * @returns {object|null} the unit, or null when the activity is finished (or only locked units remain)
   */
  function nextUnit(activity, statuses) {
    return activity.units.find((u) => statuses[u._id] !== STATUS.COMPLETED && statuses[u._id] !== STATUS.LOCKED) || null;
  }

  /** True when every unit of the level is COMPLETED. */
  function levelComplete(level, progress) {
    return level.activities.every((a) => a.units.every((u) => progress[u._id] && progress[u._id].status === STATUS.COMPLETED));
  }

  /**
   * Counts of completed units per set, for the dual-arc medallions (Set A on top, Set B below).
   * @returns {{ a: {done, total}, b: {done, total} }}
   */
  function setCounts(activity, statuses) {
    const count = (set) => {
      const us = activity.units.filter((u) => u.unitSet === set);
      return { done: us.filter((u) => statuses[u._id] === STATUS.COMPLETED).length, total: us.length };
    };
    return { a: count('A'), b: count('B') };
  }

  /**
   * Which levels are open: the starting level for the child's age and below, plus one past the last
   * completed level. Levels without content yet (playable false) are never open.
   * @param {Array} levels the 21 levels
   * @param {object} progress map unitId → progress
   * @param {number} startLevel first level for the child's age
   * @returns {Set<number>} open level numbers
   */
  function openLevels(levels, progress, startLevel) {
    const open = new Set();
    for (const lv of levels) {
      if (!lv.playable) continue;
      const prev = levels.find((l) => l.levelNumber === lv.levelNumber - 1);
      if (lv.levelNumber <= startLevel || (prev && prev.playable && levelComplete(prev, progress))) open.add(lv.levelNumber);
    }
    return open;
  }

  /**
   * True when a warm-up is due: once every WARMUP_EVERY_MIN minutes of reading.
   * @param {{ totalUsageMinutes: number, lastWarmupAtMinutes?: number }} ls learning state
   */
  function warmupDue(ls) {
    const total = ls.totalUsageMinutes || 0;
    const last = ls.lastWarmupAtMinutes || 0;
    return total - last >= WARMUP_EVERY_MIN;
  }

  /** Weekly target for a grade band: 'PRE_K', 'K_2' or 'G3_5'. */
  const weeklyTarget = (band) => WEEKLY_TARGET_MIN[band] || WEEKLY_TARGET_MIN.K_2;

  /** Grade band for a grade (0 = kindergarten, -1 = pre-K). */
  const bandForGrade = (grade) => (grade < 0 ? 'PRE_K' : grade <= 2 ? 'K_2' : 'G3_5');

  /** Local date key (YYYY-MM-DD) for a time in ms. */
  function dayKey(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Monday-based week key for a time in ms (the Monday's day key). */
  function weekKey(ms) {
    const d = new Date(ms);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return dayKey(d.getTime());
  }

  /**
   * Adds reading time to the learning state: total, this week's minutes and the daily streak.
   * @param {object} ls { totalUsageMinutes, weekKey, weeklyUsageMinutes, lastDay, streakDays, lastWarmupAtMinutes }
   * @param {number} minutes minutes to add (fractions allowed)
   * @param {number} now time in ms
   * @returns {object} new learning state
   */
  function addUsage(ls, minutes, now) {
    const s = Object.assign({ totalUsageMinutes: 0, weeklyUsageMinutes: 0, streakDays: 0, lastWarmupAtMinutes: 0 }, ls);
    const wk = weekKey(now), day = dayKey(now);
    const weekly = s.weekKey === wk ? s.weeklyUsageMinutes : 0;
    let streak = s.streakDays;
    if (s.lastDay !== day) {
      const yesterday = dayKey(now - 864e5);
      streak = s.lastDay === yesterday ? streak + 1 : 1;
    }
    return { ...s, totalUsageMinutes: s.totalUsageMinutes + minutes, weekKey: wk, weeklyUsageMinutes: weekly + minutes, lastDay: day, streakDays: streak };
  }

  /** Records that a warm-up was played now. */
  const warmupDone = (ls) => ({ ...ls, lastWarmupAtMinutes: ls.totalUsageMinutes || 0 });

  // ---------------------------------------------------------------------------------------------
  // 3. Speech helpers
  // ---------------------------------------------------------------------------------------------

  /**
   * How each phoneme is written out for the device voice when no recording exists. Stop sounds get a
   * short "uh" (unavoidable with text-to-speech); continuous sounds are held, which has no "uh".
   */
  const SOUND_TEXT = Object.freeze({
    a: 'ah', b: 'buh', c: 'kuh', k: 'kuh', d: 'duh', e: 'eh', f: 'fff', g: 'guh', h: 'hh', i: 'ih', j: 'juh',
    l: 'lll', m: 'mmm', n: 'nnn', o: 'aw', p: 'puh', r: 'rrr', s: 'sss', t: 'tuh', u: 'uh', v: 'vvv', w: 'wuh',
    y: 'yuh', z: 'zzz', sh: 'shh', ch: 'chuh', th: 'thh', oo: 'oo', ks: 'ks', ai: 'ay', ee: 'ee', ie: 'eye', oa: 'oh',
    ow: 'ow', aw: 'aw', ar: 'ar', air: 'air'
  });

  /** Matches a phoneme token such as /b/, /sh/ or /ă/ in a prompt. */
  const PHONEME_RE = /\/([a-zăĕĭŏŭ]{1,3})\//gi;
  /** Short-vowel marks → plain letter keys. */
  const PLAIN = { ă: 'a', ĕ: 'e', ĭ: 'i', ŏ: 'o', ŭ: 'u' };
  /** Phoneme key for a token's inside ("ă" → "a"). */
  const phKey = (p) => p.toLowerCase().split('').map((c) => PLAIN[c] || c).join('');

  /**
   * Splits a prompt into speech segments: text for the voice, and phoneme clips.
   * "Find the picture that starts with /sh/." → [{say:'Find the picture that starts with'}, {ph:'sh'}, {say:'.'}]
   * @param {string} text
   * @returns {Array<{say?: string, ph?: string}>}
   */
  function segments(text) {
    const out = [];
    let last = 0;
    String(text).replace(PHONEME_RE, (m, p, at) => {
      const before = text.slice(last, at).trim();
      if (before) out.push({ say: before });
      out.push({ ph: phKey(p) });
      last = at + m.length;
      return m;
    });
    const rest = text.slice(last).trim();
    if (rest) out.push({ say: rest });
    return out;
  }

  /**
   * The prompt as plain text for the device voice, phonemes written out ("/b/" → "buh").
   * Used when a phoneme has no recorded clip.
   */
  function speakable(text) {
    return String(text).replace(PHONEME_RE, (m, p) => SOUND_TEXT[phKey(p)] || phKey(p)).replace(/\s+([.,!?])/g, '$1');
  }

  return {
    FSM, STATUS, EVENT, DEFAULT_MASTERY, LESSON_STEPS, WARMUP_EVERY_MIN, WARMUP_SECONDS, WEEKLY_TARGET_MIN, SOUND_TEXT,
    newSession, answer, lessonNext, visibleOptions, mergeProgress, acknowledgeSkillBuilder,
    unitStatuses, nextUnit, levelComplete, setCounts, openLevels, warmupDue, warmupDone, weeklyTarget, bandForGrade,
    dayKey, weekKey, addUsage,
    segments, speakable, phKey
  };
});
