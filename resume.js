/* Altiora — resume.js (landing page). A student with a plan saved on this device carries on with it: the same
 * button and the same page, with words that say so. Reads only whether a plan exists. Nothing is written or sent,
 * and nothing from the plan is shown here, because other people may use the same device. */
(function () {
  var saved;
  try { saved = JSON.parse(localStorage.getItem('altiora_state_v1') || 'null'); } catch { return; }   // storage is off, or the save can't be read: app.html says so and helps
  if (!saved || !saved.profile || !saved.profile.qualificationSystem || saved.profile.yearsUntilApplication == null) return;
  var words = { startBtn: 'Continue my journey', startNote: 'Welcome back. Your plan is saved on this device.', navStart: 'My journey', footStart: 'Continue my journey' };
  var nav = document.getElementById('navStart');
  if (nav) nav.setAttribute('href', 'app.html');   // for a new visitor it goes to the sample plan further down
  Object.keys(words).forEach(function (id) { var el = document.getElementById(id); if (el) el.textContent = words[id]; });
})();
