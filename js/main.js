(function () {
  const startScreen = document.getElementById('start-screen');
  const gameOverScreen = document.getElementById('game-over');
  const startBtn = document.getElementById('start-btn');
  const restartBtn = document.getElementById('restart-btn');
  const finalScoreEl = document.getElementById('final-score');
  const countdownEl = document.getElementById('countdown-overlay');

  function showStart() {
    startScreen.classList.remove('hidden');
    gameOverScreen.classList.remove('visible');
  }

  function hideStart() {
    startScreen.classList.add('hidden');
  }

  function showGameOver(score) {
    if (window.AudioManager) window.AudioManager.stopBgMusic();
    finalScoreEl.textContent = score;
    gameOverScreen.classList.remove('hidden');
    gameOverScreen.classList.add('visible');
    PoseController.setOnClap(restart);
  }

  function hideGameOver() {
    gameOverScreen.classList.remove('visible');
    gameOverScreen.classList.add('hidden');
  }

  function runCountdown(seconds) {
    return new Promise(function (resolve) {
      countdownEl.classList.remove('hidden');
      var n = seconds;
      countdownEl.textContent = n;
      var t = setInterval(function () {
        n--;
        if (n > 0) {
          countdownEl.textContent = n;
        } else {
          clearInterval(t);
          countdownEl.classList.add('hidden');
          resolve();
        }
      }, 1000);
    });
  }

  function start() {
    PoseController.setOnClap(null);
    hideStart();
    hideGameOver();
    Game.stop();
    Game.resize();
    Game.setGameOverCallback(showGameOver);
    PoseController.setOnFlap(function () {
      Game.jump();
      if (window.AudioManager) window.AudioManager.playFlapSound();
    });
    var cameraReady = document.getElementById('camera').srcObject
      ? Promise.resolve()
      : PoseController.start().then(function () {
          return PoseController.initPose();
        });
    cameraReady
      .then(function () {
        return runCountdown(5);
      })
      .then(function () {
        Game.start();
        if (window.AudioManager) window.AudioManager.playBgMusic();
      })
      .catch(function (err) {
        console.error(err);
        alert('Could not start camera. Use HTTPS or localhost.');
        showStart();
        PoseController.setOnClap(start);
      });
  }

  function restart() {
    PoseController.setOnClap(null);
    hideGameOver();
    Game.stop();
    Game.resize();
    runCountdown(5)
      .then(function () {
        Game.start();
        if (window.AudioManager) window.AudioManager.playBgMusic();
      });
  }

  startBtn.addEventListener('click', start);
  restartBtn.addEventListener('click', restart);

  PoseController.start()
    .then(function () {
      return PoseController.initPose();
    })
    .then(function () {
      PoseController.setOnClap(start);
    })
    .catch(function () {});

  window.addEventListener('resize', function () {
    if (typeof Game !== 'undefined') Game.resize();
  });
})();
