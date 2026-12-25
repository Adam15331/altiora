/* Altiora — resume.js (landing page). A student with a plan saved on this device carries on with it: the same
 * button and the same page, with words that say so. Reads only whether a plan exists. Nothing is written or sent,
 * and nothing from the plan is shown here, because other people may use the same device. */
(function () {
  var saved;
  try { saved = JSON.parse(localStorage.getItem('altiora_state_v1') || 'null'); } catch { return; }   // storage is off, or the save can't be read: app.html says so and helps
  var p = saved && saved.profile, any = function (l) { return !!l && l.length > 0; };
  if (!p || !(any(p.subjects) || any(p.candidateFields) || any(p.likes) || any(saved.shortlist) || any(saved.planItems) || p.yearsUntilApplication != null)) return;
  var words = { startBtn: 'Continue', startNote: 'Your answers are saved on this device.', navStart: 'Continue' };
  // Straight back to where they were: app.html opens the plan, or the last question they hadn't finished.
  ['startBtn', 'navStart'].forEach(function (id) { var a = document.getElementById(id); if (a) a.setAttribute('href', 'app.html'); });
  Object.keys(words).forEach(function (id) { var el = document.getElementById(id); if (el) el.textContent = words[id]; });
})();
