(function () {
  const video = document.getElementById('camera');
  const overlay = document.getElementById('pose-overlay');

  const POSE_CONNECTIONS = [
    [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
    [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
    [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5], [5, 6], [6, 8],
    [9, 10]
  ];

  const FLAP_COOLDOWN_MS = 360;
  const WRIST_ABOVE_SHOULDER = 0.05;
  const WRIST_BELOW_SHOULDER = 0.10;
  const MIN_FLAP_DISTANCE = 0.05;

  const CLAP_DISTANCE = 0.12;
  const CLAP_COOLDOWN_MS = 800;

  let pose = null;
  let lastFlapTime = 0;
  let armsWereUp = false;
  let lastUpWristY = null;
  let onFlapCallback = null;
  let onClapCallback = null;
  let lastClapTime = 0;
  let handsWereApart = true;

  function setPoseOverlaySize() {
    const rect = video.getBoundingClientRect();
    if (rect.width && rect.height) {
      overlay.width = video.videoWidth;
      overlay.height = video.videoHeight;
    }
  }

  function checkClap(landmarks) {
    if (!onClapCallback) return;
    const leftWrist = landmarks[15];
    const rightWrist = landmarks[16];
    if (!leftWrist || !rightWrist || (leftWrist.visibility || 0) <= 0.5 || (rightWrist.visibility || 0) <= 0.5) {
      handsWereApart = true;
      return;
    }
    const dx = rightWrist.x - leftWrist.x;
    const dy = rightWrist.y - leftWrist.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > CLAP_DISTANCE * 1.5) {
      handsWereApart = true;
    } else if (dist <= CLAP_DISTANCE && handsWereApart) {
      const now = Date.now();
      if (now - lastClapTime >= CLAP_COOLDOWN_MS) {
        lastClapTime = now;
        handsWereApart = false;
        onClapCallback();
      }
    }
  }

  function drawStickFigure(landmarks) {
    const ctx = overlay.getContext('2d');
    overlay.width = video.videoWidth;
    overlay.height = video.videoHeight;
    ctx.clearRect(0, 0, overlay.width, overlay.height);

    const scaleX = overlay.width;
    const scaleY = overlay.height;

    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 3;

    POSE_CONNECTIONS.forEach(function (pair) {
      const a = landmarks[pair[0]];
      const b = landmarks[pair[1]];
      if (a && b && a.visibility > 0.5 && b.visibility > 0.5) {
        ctx.beginPath();
        ctx.moveTo(a.x * scaleX, a.y * scaleY);
        ctx.lineTo(b.x * scaleX, b.y * scaleY);
        ctx.stroke();
      }
    });

    ctx.fillStyle = '#00ff88';
    landmarks.forEach(function (lm) {
      if (lm.visibility > 0.5) {
        ctx.beginPath();
        ctx.arc(lm.x * scaleX, lm.y * scaleY, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  function checkFlap(landmarks) {
    const now = Date.now();
    if (now - lastFlapTime < FLAP_COOLDOWN_MS) return;

    const leftShoulder = landmarks[11];
    const rightShoulder = landmarks[12];
    const leftWrist = landmarks[15];
    const rightWrist = landmarks[16];

    if (!leftShoulder || !rightShoulder) return;
    const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
    const leftVis = leftWrist && (leftWrist.visibility || 0) > 0.3;
    const rightVis = rightWrist && (rightWrist.visibility || 0) > 0.3;
    if (!leftVis && !rightVis) return;

    const avgWristY = leftVis && rightVis
      ? (leftWrist.y + rightWrist.y) / 2
      : leftVis ? leftWrist.y : rightWrist.y;
    const leftAbove = leftVis && leftWrist.y < shoulderY + WRIST_ABOVE_SHOULDER;
    const rightAbove = rightVis && rightWrist.y < shoulderY + WRIST_ABOVE_SHOULDER;
    const leftBelow = leftVis && leftWrist.y > shoulderY + WRIST_BELOW_SHOULDER;
    const rightBelow = rightVis && rightWrist.y > shoulderY + WRIST_BELOW_SHOULDER;
    const anyAbove = leftAbove || rightAbove;
    const anyBelow = leftBelow || rightBelow;

    if (anyAbove) {
      armsWereUp = true;
      lastUpWristY = avgWristY;
    }
    if (armsWereUp && anyBelow) {
      const moved = lastUpWristY != null ? (avgWristY - lastUpWristY) >= MIN_FLAP_DISTANCE : true;
      if (moved) {
        lastFlapTime = now;
        if (onFlapCallback) onFlapCallback();
      }
      armsWereUp = false;
      lastUpWristY = null;
    }
    if (anyBelow) armsWereUp = false;
  }

  function onResults(results) {
    if (results.poseLandmarks) {
      drawStickFigure(results.poseLandmarks);
      checkFlap(results.poseLandmarks);
      checkClap(results.poseLandmarks);
    } else {
      const ctx = overlay.getContext('2d');
      ctx.clearRect(0, 0, overlay.width, overlay.height);
    }
  }

  function nextFrame() {
    if (!pose || !video.videoWidth) {
      requestAnimationFrame(nextFrame);
      return;
    }
    pose.send({ image: video }).then(function () {
      requestAnimationFrame(nextFrame);
    });
  }

  window.PoseController = {
    setOnFlap: function (cb) {
      onFlapCallback = cb;
    },
    setOnClap: function (cb) {
      onClapCallback = cb;
    },
    start: function () {
      return new Promise(function (resolve, reject) {
        if (video.srcObject) {
          resolve();
          return;
        }
        navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } })
          .then(function (stream) {
            video.srcObject = stream;
            video.onloadedmetadata = function () {
              video.play();
              setPoseOverlaySize();
              resolve();
            };
          })
          .catch(reject);
      });
    },
    initPose: function () {
      return new Promise(function (resolve) {
        if (typeof Pose === 'undefined') {
          setTimeout(function () { window.PoseController.initPose().then(resolve); }, 100);
          return;
        }
        pose = new Pose({
          locateFile: function (file) {
            return 'https://cdn.jsdelivr.net/npm/@mediapipe/pose/' + file;
          }
        });
        pose.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
        pose.onResults(onResults);
        pose.initialize().then(function () {
          nextFrame();
          resolve();
        });
      });
    }
  };
})();
