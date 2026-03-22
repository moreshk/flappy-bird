(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const GRAVITY = 0.065;
  const JUMP = -5.2;
  const PIPE_GAP = 320;
  const PIPE_WIDTH = 60;
  const PIPE_SPEED = 1.05;
  const PIPE_SPAWN_INTERVAL = 280;
  const BIRD_RADIUS = 18;
  const HEAD_START_FRAMES = 180;
  const BOSS_PIPES_INTERVAL = 6;
  const BOSS_DURATION_FRAMES = 3600;
  const BOSS_ATTACK_INTERVAL = 90;
  const BOSS_PROJECTILE_SPEED = 2.0;
  const BOSS_LASER_DURATION = 90;

  let width = 320;
  let height = 480;
  const LIVES = 5;
  const INVINCIBLE_FRAMES = 100;

  let bird = { x: 0, y: 0, vy: 0 };
  let pipes = [];
  let score = 0;
  let frameCount = 0;
  let running = false;
  let lives = LIVES;
  let invincibleFrames = 0;
  let gameOverCallback = null;
  let stars = [];
  let galaxyStars = [];
  let bossActive = false;
  let bossFramesLeft = 0;
  let bossX = 0;
  let bossY = 0;
  let lastScoreWhenBossEnded = -1;
  let bossAttackCooldown = 0;
  let bossProjectiles = [];
  let bossLasers = [];
  let bossSweepY = 0;
  let bossSweepDir = 1;
  let respawnCountdown = 0;
  let respawnCountdownFrames = 0;
  const RESPAWN_STEP_FRAMES = 50;
  const BOSS_EYE_OFFSET = 35;

  function initStars() {
    stars = [];
    for (let i = 0; i < 120; i++) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.2 + 0.2,
        twinkle: Math.random() * Math.PI * 2
      });
    }
  }

  function initGalaxy() {
    galaxyStars = [];
    var cx = width * 0.5;
    var cy = height * 0.55;
    for (var arm = 0; arm < 3; arm++) {
      var baseAngle = (arm / 3) * Math.PI * 2;
      for (var t = 0; t < 180; t += 2) {
        var r = 25 + t * 0.9;
        var angle = baseAngle + t * 0.032;
        var px = cx + Math.cos(angle) * r * (width / 200);
        var py = cy + Math.sin(angle) * r * (height / 280);
        if (px >= 0 && px <= width && py >= 0 && py <= height) {
          galaxyStars.push({
            x: px, y: py,
            r: 0.4 + (1 - t / 180) * 1.2,
            bright: 0.3 + Math.random() * 0.6
          });
        }
      }
    }
  }

  function resize() {
    const panel = canvas.parentElement;
    const w = panel.clientWidth;
    const h = panel.clientHeight;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
    if (stars.length === 0) initStars();
    if (galaxyStars.length === 0) initGalaxy();
    if (running) return;
    bird.x = width * 0.3;
    bird.y = height / 2;
    bird.vy = 0;
  }

  function reset() {
    bird.x = width * 0.3;
    bird.y = height / 2;
    bird.vy = -5;
    pipes = [];
    score = 0;
    frameCount = 0;
    lives = LIVES;
    invincibleFrames = 0;
    running = true;
    bossActive = false;
    bossFramesLeft = 0;
    bossProjectiles = [];
    bossLasers = [];
    lastScoreWhenBossEnded = -1;
    respawnCountdown = 0;
    respawnCountdownFrames = 0;
  }

  function startBoss() {
    pipes = [];
    bossActive = true;
    bossFramesLeft = BOSS_DURATION_FRAMES;
    bossX = width * 0.78;
    bossY = height / 2;
    bossAttackCooldown = 60;
    bossProjectiles = [];
    bossLasers = [];
    bossSweepY = height / 2;
    bossSweepDir = 1;
  }

  function hitCircleCircle(x1, y1, r1, x2, y2, r2) {
    var dx = x2 - x1, dy = y2 - y1;
    return (dx * dx + dy * dy) <= (r1 + r2) * (r1 + r2);
  }

  function spawnBossAttack() {
    var choice = Math.floor(Math.random() * 4);
    if (choice === 0) {
      var spread = 0.35;
      for (var i = -1; i <= 1; i++) {
        bossProjectiles.push({
          x: bossX - 40,
          y: bossY + i * 25,
          vx: -BOSS_PROJECTILE_SPEED,
          vy: i * 0.6,
          r: 8
        });
      }
    } else if (choice === 1) {
      bossLasers.push({
        type: 'horizontal',
        y: bossY + (Math.random() - 0.5) * height * 0.4,
        height: 14,
        framesLeft: BOSS_LASER_DURATION,
        fromEye: true
      });
    } else if (choice === 2) {
      bossLasers.push({
        type: 'sweep',
        y: bossSweepY,
        height: 18,
        framesLeft: 120,
        vy: 2.2 * bossSweepDir,
        fromEye: true
      });
      bossSweepDir *= -1;
    } else {
      var ty = bird.y + (Math.random() - 0.5) * 80;
      var dx = bird.x - bossX, dy = ty - bossY;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      bossProjectiles.push({
        x: bossX - 35,
        y: bossY,
        vx: (-BOSS_PROJECTILE_SPEED * dx) / len,
        vy: (-BOSS_PROJECTILE_SPEED * dy) / len,
        r: 10
      });
    }
  }

  function loseLife() {
    lives--;
    if (lives <= 0) {
      running = false;
      if (gameOverCallback) gameOverCallback(score);
      return;
    }
    respawnCountdown = 4;
    respawnCountdownFrames = RESPAWN_STEP_FRAMES;
  }

  function jump() {
    if (!running || respawnCountdown > 0) return;
    bird.vy = JUMP;
  }

  function addPipe() {
    const minTop = 80;
    const maxTop = height - PIPE_GAP - 80;
    const topHeight = minTop + Math.random() * (maxTop - minTop);
    pipes.push({
      x: width + PIPE_WIDTH,
      top: 0,
      topHeight: topHeight,
      bottom: topHeight + PIPE_GAP,
      bottomHeight: height - topHeight - PIPE_GAP,
      scored: false
    });
  }

  function hitPipe(p) {
    const cx = bird.x;
    const cy = bird.y;
    if (cx + BIRD_RADIUS < p.x || cx - BIRD_RADIUS > p.x + PIPE_WIDTH) return false;
    if (cy - BIRD_RADIUS < p.topHeight) return true;
    if (cy + BIRD_RADIUS > p.topHeight + PIPE_GAP) return true;
    return false;
  }

  function update() {
    if (!running) return;

    if (respawnCountdown > 0) {
      respawnCountdownFrames--;
      if (respawnCountdownFrames <= 0) {
        respawnCountdownFrames = RESPAWN_STEP_FRAMES;
        respawnCountdown--;
        if (respawnCountdown === 0) {
          bird.x = width * 0.3;
          bird.y = height / 2;
          bird.vy = -4;
          invincibleFrames = INVINCIBLE_FRAMES;
        }
      }
      return;
    }

    bird.vy += GRAVITY;
    bird.y += bird.vy;

    if (invincibleFrames > 0) invincibleFrames--;

    if (bird.y - BIRD_RADIUS <= 0 || bird.y + BIRD_RADIUS >= height) {
      if (invincibleFrames > 0) return;
      loseLife();
      return;
    }

    frameCount++;
    if (!bossActive && frameCount >= HEAD_START_FRAMES && (frameCount - HEAD_START_FRAMES) % PIPE_SPAWN_INTERVAL === 0) addPipe();

    for (let i = pipes.length - 1; i >= 0; i--) {
      const p = pipes[i];
      p.x -= PIPE_SPEED;

      if (!p.scored && p.x + PIPE_WIDTH < bird.x) {
        p.scored = true;
        score++;
        if (score > 0 && score % BOSS_PIPES_INTERVAL === 0 && score > lastScoreWhenBossEnded) startBoss();
      }
      if (hitPipe(p)) {
        if (invincibleFrames > 0) continue;
        loseLife();
        return;
      }
      if (p.x + PIPE_WIDTH < 0) pipes.splice(i, 1);
    }

    if (bossActive) {
      bossFramesLeft--;
      bossY = height / 2 + Math.sin(frameCount * 0.03) * 45;
      if (bossFramesLeft <= 0) {
        bossActive = false;
        lastScoreWhenBossEnded = score;
        bossProjectiles = [];
        bossLasers = [];
        return;
      }
      if (bossAttackCooldown > 0) bossAttackCooldown--;
      else {
        spawnBossAttack();
        bossAttackCooldown = BOSS_ATTACK_INTERVAL + Math.floor(Math.random() * 30);
      }
      for (var pi = bossProjectiles.length - 1; pi >= 0; pi--) {
        var proj = bossProjectiles[pi];
        proj.x += proj.vx;
        proj.y += proj.vy;
        if (proj.x < -50 || proj.y < -20 || proj.y > height + 20) {
          bossProjectiles.splice(pi, 1);
          continue;
        }
        if (invincibleFrames <= 0 && hitCircleCircle(bird.x, bird.y, BIRD_RADIUS, proj.x, proj.y, proj.r)) {
          loseLife();
          return;
        }
      }
      for (var li = bossLasers.length - 1; li >= 0; li--) {
        var laser = bossLasers[li];
        laser.framesLeft--;
        if (laser.type === 'sweep') {
          laser.y += laser.vy;
          if (laser.y <= 20) laser.vy = Math.abs(laser.vy);
          if (laser.y >= height - 20) laser.vy = -Math.abs(laser.vy);
        }
        if (laser.framesLeft <= 0) {
          bossLasers.splice(li, 1);
          continue;
        }
        var ly = laser.y, lh = laser.height || 14;
        var eyeX = bossX - BOSS_EYE_OFFSET;
        var inLaserY = bird.y + BIRD_RADIUS >= ly - lh / 2 && bird.y - BIRD_RADIUS <= ly + lh / 2;
        var inLaserX = bird.x >= 0 && bird.x <= eyeX;
        if (invincibleFrames <= 0 && inLaserY && inLaserX) {
          loseLife();
          return;
        }
      }
    }
  }

  function draw() {
    if (respawnCountdown > 0) {
      ctx.fillStyle = 'rgba(5,5,20,0.92)';
      ctx.fillRect(0, 0, width, height);
      var text = respawnCountdown === 4 ? '3' : respawnCountdown === 3 ? '2' : respawnCountdown === 2 ? '1' : 'Go';
      ctx.fillStyle = 'rgba(255,255,255,0.98)';
      ctx.font = 'bold 72px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, width / 2, height / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      return;
    }

    var grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#050510');
    grad.addColorStop(0.5, '#0a0820');
    grad.addColorStop(1, '#080618');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    var cx = width * 0.5;
    var cy = height * 0.55;
    var coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, width * 0.45);
    coreGrad.addColorStop(0, 'rgba(180,160,255,0.5)');
    coreGrad.addColorStop(0.15, 'rgba(120,80,200,0.25)');
    coreGrad.addColorStop(0.4, 'rgba(60,40,120,0.08)');
    coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(0, 0, width, height);

    if (galaxyStars.length === 0) initGalaxy();
    var t = frameCount * 0.02;
    galaxyStars.forEach(function (s) {
      var b = s.bright * (0.6 + 0.4 * Math.max(0, Math.sin(t + s.x * 0.02)));
      ctx.fillStyle = 'rgba(220,220,255,' + b + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    stars.forEach(function (s) {
      var brightness = 0.4 + 0.6 * Math.max(0, Math.sin(t + s.twinkle));
      ctx.fillStyle = 'rgba(255,255,255,' + brightness + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = 'rgba(20,15,50,0.5)';
    ctx.fillRect(0, height * 0.85, width, height * 0.15);

    var beamPhase = (frameCount * 2) % 100;
    pipes.forEach(function (p, idx) {
      var phase = (frameCount + idx * 20) % 120;
      var beamW = PIPE_WIDTH;
      var beamW2 = PIPE_WIDTH * 0.65;

      ctx.save();
      var topY0 = 0, topY1 = p.topHeight;
      var botY0 = p.topHeight + PIPE_GAP, botY1 = height;
      var px = p.x + PIPE_WIDTH / 2;
      var ufoW = 44;
      var ufoH = 14;

      function drawUFO(centerX, centerY, flip) {
        var dir = flip ? 1 : -1;
        ctx.fillStyle = '#2a2a3a';
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, ufoW / 2, ufoH / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5a7a9a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#3d4a5c';
        ctx.beginPath();
        ctx.ellipse(centerX, centerY + dir * 3, ufoW * 0.4, ufoH * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6a8aaa';
        ctx.beginPath();
        ctx.ellipse(centerX, centerY - dir * 4, ufoW * 0.28, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      drawUFO(px, ufoH + 2, false);
      var beamGradTop = ctx.createLinearGradient(px, topY0, px, topY1);
      beamGradTop.addColorStop(0, 'rgba(100,255,220,0.08)');
      beamGradTop.addColorStop(0.3, 'rgba(80,220,255,0.25)');
      beamGradTop.addColorStop(0.7, 'rgba(60,200,255,0.35)');
      beamGradTop.addColorStop(1, 'rgba(40,180,255,0.2)');
      ctx.fillStyle = beamGradTop;
      ctx.beginPath();
      ctx.moveTo(p.x + (PIPE_WIDTH - beamW) / 2, topY0);
      ctx.lineTo(p.x + (PIPE_WIDTH + beamW) / 2, topY0);
      ctx.lineTo(p.x + (PIPE_WIDTH + beamW2) / 2, topY1);
      ctx.lineTo(p.x + (PIPE_WIDTH - beamW2) / 2, topY1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,255,255,0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();

      var scanY = topY0 + (phase / 120) * (topY1 - topY0);
      ctx.strokeStyle = 'rgba(200,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + (PIPE_WIDTH - beamW) / 2 + (beamW * (scanY - topY0) / (topY1 - topY0)), scanY);
      ctx.lineTo(p.x + (PIPE_WIDTH + beamW) / 2 - (beamW * (scanY - topY0) / (topY1 - topY0)), scanY);
      ctx.stroke();

      var beamGradBot = ctx.createLinearGradient(px, botY0, px, botY1);
      beamGradBot.addColorStop(0, 'rgba(40,180,255,0.2)');
      beamGradBot.addColorStop(0.3, 'rgba(60,200,255,0.35)');
      beamGradBot.addColorStop(0.7, 'rgba(80,220,255,0.25)');
      beamGradBot.addColorStop(1, 'rgba(100,255,220,0.08)');
      ctx.fillStyle = beamGradBot;
      ctx.beginPath();
      ctx.moveTo(p.x + (PIPE_WIDTH - beamW2) / 2, botY0);
      ctx.lineTo(p.x + (PIPE_WIDTH + beamW2) / 2, botY0);
      ctx.lineTo(p.x + (PIPE_WIDTH + beamW) / 2, botY1);
      ctx.lineTo(p.x + (PIPE_WIDTH - beamW) / 2, botY1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,255,255,0.4)';
      ctx.stroke();

      var scanY2 = botY0 + (phase / 120) * (botY1 - botY0);
      ctx.strokeStyle = 'rgba(200,255,255,0.6)';
      ctx.beginPath();
      var frac = (scanY2 - botY0) / (botY1 - botY0);
      ctx.moveTo(p.x + (PIPE_WIDTH - beamW2) / 2 + (beamW2 + (beamW - beamW2) * frac) / 2, scanY2);
      ctx.lineTo(p.x + (PIPE_WIDTH + beamW2) / 2 - (beamW2 + (beamW - beamW2) * frac) / 2, scanY2);
      ctx.stroke();

      drawUFO(px, height - ufoH / 2 - 2, true);
      ctx.restore();
    });

    if (bossActive) {
      ctx.save();
      var bx = bossX, by = bossY;
      var bw = 70, bh = 50;
      var pulse = 0.85 + 0.15 * Math.sin(frameCount * 0.12);

      ctx.shadowColor = 'rgba(100,180,255,0.5)';
      ctx.shadowBlur = 25;
      ctx.beginPath();
      ctx.ellipse(bx, by, bw * 0.52, bh * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#0d0d1a';
      ctx.fill();
      ctx.shadowBlur = 0;

      var hullGrad = ctx.createRadialGradient(bx - 15, by, 0, bx, by, bw * 0.55);
      hullGrad.addColorStop(0, '#2a2a4a');
      hullGrad.addColorStop(0.4, '#1a1a32');
      hullGrad.addColorStop(0.8, '#12122a');
      hullGrad.addColorStop(1, '#0a0a18');
      ctx.fillStyle = hullGrad;
      ctx.beginPath();
      ctx.ellipse(bx, by, bw * 0.5, bh * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(80,140,220,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = 'rgba(30,45,80,0.9)';
      ctx.beginPath();
      ctx.ellipse(bx - 18, by - 10, 14, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(bx - 18, by + 10, 14, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,120,200,0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(bx - 18, by - 10, 14, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(bx - 18, by + 10, 14, 12, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(50,70,110,0.8)';
      ctx.beginPath();
      ctx.ellipse(bx + 22, by - 18, 10, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(bx + 22, by + 18, 10, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,150,230,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.shadowColor = 'rgba(255,120,80,0.9)';
      ctx.shadowBlur = 12 * pulse;
      ctx.fillStyle = 'rgba(255,90,60,' + (0.85 * pulse) + ')';
      ctx.beginPath();
      ctx.ellipse(bx - bw * 0.45, by, 10, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,180,140,0.8)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,220,180,' + (0.95 * pulse) + ')';
      ctx.beginPath();
      ctx.ellipse(bx - bw * 0.5, by, 6, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.ellipse(bx - bw * 0.52, by - 2, 3, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      var exhaustPulse = 0.7 + 0.3 * Math.sin(frameCount * 0.2);
      ctx.fillStyle = 'rgba(80,200,255,' + (0.25 * exhaustPulse) + ')';
      ctx.beginPath();
      ctx.ellipse(bx + bw * 0.48, by - 12, 6, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(bx + bw * 0.48, by + 12, 6, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(120,220,255,' + (0.5 * exhaustPulse) + ')';
      ctx.beginPath();
      ctx.ellipse(bx + bw * 0.48, by - 12, 3, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(bx + bw * 0.48, by + 12, 3, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      bossProjectiles.forEach(function (proj) {
        ctx.fillStyle = 'rgba(255,100,80,0.95)';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,200,180,0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });
      var eyeX = bossX - BOSS_EYE_OFFSET;
      bossLasers.forEach(function (laser) {
        var ly = laser.y, lh = laser.height || 14;
        var g = ctx.createLinearGradient(0, ly - lh, 0, ly + lh);
        g.addColorStop(0, 'rgba(80,200,255,0.15)');
        g.addColorStop(0.5, 'rgba(120,220,255,0.55)');
        g.addColorStop(1, 'rgba(80,200,255,0.15)');
        ctx.fillStyle = g;
        ctx.fillRect(0, ly - lh / 2, eyeX, lh);
        ctx.strokeStyle = 'rgba(180,240,255,0.7)';
        ctx.lineWidth = 1;
        ctx.strokeRect(0, ly - lh / 2, eyeX, lh);
      });
    }

    var bob = Math.sin(frameCount * 0.18) * 1.5;
    ctx.save();
    ctx.translate(bird.x + bob, bird.y);
    const tilt = Math.max(-0.5, Math.min(0.5, bird.vy * 0.05));
    ctx.rotate(tilt);
    var R = BIRD_RADIUS;

    var bodyGrad = ctx.createLinearGradient(R, -R, -R, R);
    bodyGrad.addColorStop(0, '#6aa8e8');
    bodyGrad.addColorStop(0.35, '#4a90d9');
    bodyGrad.addColorStop(0.6, '#2d6bb5');
    bodyGrad.addColorStop(1, '#5a9ad4');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(R * 0.95, 0);
    ctx.lineTo(-R * 0.75, R * 0.55);
    ctx.lineTo(-R * 0.5, R * 0.5);
    ctx.lineTo(-R * 0.5, -R * 0.5);
    ctx.lineTo(-R * 0.75, -R * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8ac8ff';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#3d7ab5';
    ctx.beginPath();
    ctx.moveTo(R * 0.95, 0);
    ctx.lineTo(R * 0.4, R * 0.35);
    ctx.lineTo(R * 0.4, -R * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5a9ad4';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.fillStyle = '#1a3a5a';
    ctx.beginPath();
    ctx.arc(R * 0.35, 0, R * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a7aa8';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = 'rgba(180,220,255,0.7)';
    ctx.beginPath();
    ctx.arc(R * 0.32, -R * 0.04, R * 0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2d5a8a';
    ctx.beginPath();
    ctx.moveTo(-R * 0.5, R * 0.5);
    ctx.lineTo(-R * 0.85, R * 0.75);
    ctx.lineTo(-R * 0.5, R * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-R * 0.5, -R * 0.5);
    ctx.lineTo(-R * 0.85, -R * 0.75);
    ctx.lineTo(-R * 0.5, -R * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-R * 0.55, 0);
    ctx.lineTo(-R * 0.9, R * 0.2);
    ctx.lineTo(-R * 0.9, -R * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4a7ab5';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    var flameH = 8 + Math.abs(bird.vy) * 1 + Math.sin(frameCount * 0.5) * 4;
    var flameW = 6 + Math.sin(frameCount * 0.4) * 2.5;
    ctx.fillStyle = 'rgba(255,80,40,0.5)';
    ctx.beginPath();
    ctx.moveTo(-R * 0.4, flameW);
    ctx.lineTo(-R - flameH * 1.4, 0);
    ctx.lineTo(-R * 0.4, -flameW);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = bird.vy < 0 ? 'rgba(255,180,60,0.9)' : 'rgba(255,120,40,0.9)';
    ctx.beginPath();
    ctx.moveTo(-R * 0.35, flameW * 0.7);
    ctx.lineTo(-R - flameH, 0);
    ctx.lineTo(-R * 0.35, -flameW * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,200,0.85)';
    ctx.beginPath();
    ctx.moveTo(-R * 0.25, flameW * 0.35);
    ctx.lineTo(-R - flameH * 0.5, 0);
    ctx.lineTo(-R * 0.25, -flameW * 0.35);
    ctx.closePath();
    ctx.fill();
    var spark = Math.sin(frameCount * 0.7) * 2 + 3;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(-R - flameH * 0.3 + Math.sin(frameCount * 0.3) * 2, 0, spark, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '22px system-ui';
    ctx.fillText('Score: ' + score, 12, 32);
    ctx.fillText('Lives: ' + lives, 12, 56);
    if (bossActive) {
      var secs = Math.ceil(bossFramesLeft / 60);
      ctx.fillStyle = 'rgba(255,180,80,0.95)';
      ctx.fillText('Boss: ' + Math.floor(secs / 60) + ':' + (secs % 60 < 10 ? '0' : '') + (secs % 60), width - 90, 32);
    }
  }

  function loop() {
    update();
    draw();
    if (running) requestAnimationFrame(loop);
  }

  window.Game = {
    setGameOverCallback: function (cb) {
      gameOverCallback = cb;
    },
    jump: jump,
    start: function () {
      resize();
      reset();
      loop();
    },
    stop: function () {
      running = false;
    },
    resize: resize
  };
})();
