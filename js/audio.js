(function () {
  var ctx = null;
  var bgInterval = null;
  var bgGain = null;

  function getContext() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    return ctx;
  }

  function playFlapSound() {
    var c = getContext();
    var now = c.currentTime;
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.connect(gain);
    gain.connect(c.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.08);
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  function playBgChord() {
    if (!bgGain) return;
    var c = getContext();
    var now = c.currentTime;
    var root = 220;
    var chord = [root, root * 1.25, root * 1.5];
    chord.forEach(function (freq) {
      var osc = c.createOscillator();
      var env = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(env);
      env.connect(bgGain);
      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(0.08, now + 0.08);
      env.gain.linearRampToValueAtTime(0.04, now + 0.4);
      env.gain.linearRampToValueAtTime(0, now + 0.5);
      osc.start(now);
      osc.stop(now + 0.5);
    });
  }

  function playBgMusic() {
    if (bgInterval) return;
    var c = getContext();
    bgGain = c.createGain();
    bgGain.gain.value = 0.5;
    bgGain.connect(c.destination);
    playBgChord();
    bgInterval = setInterval(playBgChord, 1500);
  }

  function stopBgMusic() {
    if (bgInterval) {
      clearInterval(bgInterval);
      bgInterval = null;
    }
    if (bgGain) {
      var c = getContext();
      bgGain.gain.linearRampToValueAtTime(0, c.currentTime + 0.25);
      setTimeout(function () {
        try { bgGain.disconnect(); } catch (e) {}
        bgGain = null;
      }, 300);
    }
  }

  window.AudioManager = {
    playFlapSound: playFlapSound,
    playBgMusic: playBgMusic,
    stopBgMusic: stopBgMusic
  };
})();
