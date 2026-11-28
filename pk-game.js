/**
 * SHARKS FC — PENALTY SHOOTOUT MINI-GAME
 * Works on both Mobile (tap or swipe from ball) and Desktop (click or drag).
 */
(function () {
  const STORAGE_KEY = "sharksfc_pk_best_streak";

  // Logical coordinate system (scales cleanly to any screen size)
  const W = 640;
  const H = 440;

  // Goal geometry in logical coordinates
  const GOAL = {
    left: 128,
    right: 512,
    top: 76,
    bottom: 224,
    get width() { return this.right - this.left; },
    get height() { return this.bottom - this.top; },
    get cx() { return (this.left + this.right) / 2; }
  };

  const SPOT = { x: W / 2, y: 378 };

  // State
  let canvas, ctx;
  let rafId = null;
  let isOpen = false;
  let soundEnabled = true;
  let audioCtx = null;

  let mode = "shootout"; // "shootout" (5 kicks) | "streak" (endless)
  let bestStreak = Number(localStorage.getItem(STORAGE_KEY) || 0);
  let currentStreak = 0;
  let kickResults = []; // array of 'goal' | 'miss'
  let kicksTaken = 0;
  let roundOver = false;

  // Shot & Animation state
  let phase = "ready"; // "ready" | "flying" | "result"
  let resultText = "";
  let resultSubtext = "";
  let resultColor = "#ffe047";
  let resultTimer = 0;
  let netRipple = 0;
  let netImpactX = GOAL.cx;
  let netImpactY = GOAL.top + 60;

  // Ball state
  const ball = {
    x: SPOT.x,
    y: SPOT.y,
    z: 0, // height above ground for shadow/arc
    r: 17,
    startX: SPOT.x,
    startY: SPOT.y,
    targetX: GOAL.cx,
    targetY: GOAL.top + 60,
    curve: 0,
    t: 0,
    duration: 0.48,
    spin: 0,
    reboundVx: 0,
    reboundVy: 0,
    rebounding: false
  };

  // Keeper state
  const keeper = {
    x: GOAL.cx,
    y: GOAL.bottom - 38,
    targetX: GOAL.cx,
    targetY: GOAL.bottom - 38,
    angle: 0,
    targetAngle: 0,
    reach: 34,
    idlePhase: 0
  };

  // Pointer / aiming state
  let pointerDown = false;
  let pointerStart = null;
  let pointerCurrent = null;
  let hoverPos = null;
  let dragFromBall = false;

  // Confetti particles
  let confetti = [];

  // ---------------------------------------------------------
  // WEB AUDIO SOUND EFFECTS (zero external files)
  // ---------------------------------------------------------
  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSound(type) {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;

    if (type === "kick") {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain).connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === "goal") {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.06);
        gain.gain.setValueAtTime(0.14, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.28);
        osc.connect(gain).connect(ac.destination);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.3);
      });
    } else if (type === "post") {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(175, now + 0.22);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (type === "save") {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.22);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  }

  // ---------------------------------------------------------
  // GAME LOGIC
  // ---------------------------------------------------------
  function resetBallAndKeeper() {
    phase = "ready";
    ball.x = SPOT.x;
    ball.y = SPOT.y;
    ball.z = 0;
    ball.r = 17;
    ball.t = 0;
    ball.rebounding = false;
    keeper.x = GOAL.cx;
    keeper.y = GOAL.bottom - 38;
    keeper.targetX = GOAL.cx;
    keeper.targetY = GOAL.bottom - 38;
    keeper.angle = 0;
    keeper.targetAngle = 0;
    resultText = "";
    resultSubtext = "";
  }

  function resetGame() {
    kickResults = [];
    kicksTaken = 0;
    currentStreak = 0;
    roundOver = false;
    confetti = [];
    resetBallAndKeeper();
    updateHud();
  }

  function spawnConfetti() {
    const colors = ["#ffe047", "#2596ff", "#ffffff", "#22c55e"];
    for (let i = 0; i < 48; i++) {
      confetti.push({
        x: GOAL.cx + (Math.random() - 0.5) * 240,
        y: GOAL.top + 30 + Math.random() * 60,
        vx: (Math.random() - 0.5) * 280,
        vy: -120 - Math.random() * 180,
        size: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        life: 1.4 + Math.random() * 0.6
      });
    }
  }

  function takeShot(targetX, targetY, curve = 0) {
    if (phase !== "ready" || roundOver) return;

    // Slight natural inaccuracy if aiming wildly outside or super high
    const jitter = 6;
    ball.startX = SPOT.x;
    ball.startY = SPOT.y;
    ball.targetX = targetX + (Math.random() - 0.5) * jitter;
    ball.targetY = targetY + (Math.random() - 0.5) * jitter;
    ball.curve = Math.max(-75, Math.min(75, curve));
    ball.t = 0;
    ball.duration = 0.44;
    ball.rebounding = false;
    phase = "flying";

    // Keeper AI: picks left, center, or right, with slight smart-read chance
    // that increases modestly as streak grows
    const smartChance = Math.min(0.42, 0.2 + currentStreak * 0.025);
    let diveDir; // -1 left, 0 center, 1 right
    if (Math.random() < smartChance) {
      if (ball.targetX < GOAL.cx - 45) diveDir = -1;
      else if (ball.targetX > GOAL.cx + 45) diveDir = 1;
      else diveDir = 0;
    } else {
      diveDir = [-1, 0, 1][Math.floor(Math.random() * 3)];
    }

    if (diveDir === -1) {
      keeper.targetX = GOAL.left + 68 + Math.random() * 30;
      keeper.targetY = GOAL.bottom - (Math.random() > 0.45 ? 58 : 30);
      keeper.targetAngle = -1.1;
    } else if (diveDir === 1) {
      keeper.targetX = GOAL.right - 68 - Math.random() * 30;
      keeper.targetY = GOAL.bottom - (Math.random() > 0.45 ? 58 : 30);
      keeper.targetAngle = 1.1;
    } else {
      keeper.targetX = GOAL.cx + (Math.random() - 0.5) * 32;
      keeper.targetY = GOAL.bottom - 52;
      keeper.targetAngle = 0;
    }

    playSound("kick");
  }

  function evaluateShot() {
    const bx = ball.targetX;
    const by = ball.targetY;
    const postThickness = 9;

    // 1. Check crossbar or posts
    const hitLeftPost = Math.abs(bx - GOAL.left) < postThickness && by >= GOAL.top - 6 && by <= GOAL.bottom;
    const hitRightPost = Math.abs(bx - GOAL.right) < postThickness && by >= GOAL.top - 6 && by <= GOAL.bottom;
    const hitCrossbar = Math.abs(by - GOAL.top) < postThickness && bx >= GOAL.left - 6 && bx <= GOAL.right + 6;

    // 2. Check completely wide or over the bar
    const isOutside = bx < GOAL.left + 4 || bx > GOAL.right - 4 || by < GOAL.top + 4 || by > GOAL.bottom + 8;

    // 3. Check keeper save (distance from keeper torso/gloves)
    const dx = bx - keeper.targetX;
    const dy = by - keeper.targetY;
    const distToKeeper = Math.hypot(dx * 0.85, dy * 1.05);
    const saved = !isOutside && !hitLeftPost && !hitRightPost && !hitCrossbar && distToKeeper < 44;

    let scored = false;

    if (hitLeftPost || hitRightPost || hitCrossbar) {
      resultText = hitCrossbar ? "OFF THE CROSSBAR!" : "OFF THE POST!";
      resultSubtext = "So close!";
      resultColor = "#f97316";
      ball.rebounding = true;
      ball.reboundVx = (bx < GOAL.cx ? -1 : 1) * (120 + Math.random() * 80);
      ball.reboundVy = hitCrossbar ? -130 : 90;
      playSound("post");
    } else if (isOutside) {
      resultText = by < GOAL.top ? "OVER THE BAR!" : "WIDE!";
      resultSubtext = "Keep it on frame!";
      resultColor = "#ef4444";
      playSound("save");
    } else if (saved) {
      resultText = "SAVED BY THE KEEPER!";
      resultSubtext = "Great dive!";
      resultColor = "#ef4444";
      ball.rebounding = true;
      ball.reboundVx = (bx < GOAL.cx ? -1 : 1) * 140;
      ball.reboundVy = 110;
      playSound("save");
    } else {
      scored = true;
      const topBins = by < GOAL.top + 42 && (bx < GOAL.left + 72 || bx > GOAL.right - 72);
      resultText = topBins ? "TOP BINS! 🔥" : "GOAL!! ⚽";
      resultSubtext = topBins ? "Unstoppable strike!" : "Sharks FC score!";
      resultColor = "#22c55e";
      netRipple = 1.0;
      netImpactX = bx;
      netImpactY = by;
      spawnConfetti();
      playSound("goal");
    }

    kicksTaken++;
    if (scored) {
      currentStreak++;
      if (currentStreak > bestStreak) {
        bestStreak = currentStreak;
        localStorage.setItem(STORAGE_KEY, String(bestStreak));
        updateExternalBestBadge();
      }
      kickResults.push("goal");
    } else {
      kickResults.push("miss");
      if (mode === "streak") {
        roundOver = true;
        resultSubtext = `Final Streak: ${currentStreak} • Tap Play Again!`;
      } else {
        currentStreak = 0;
      }
    }

    if (mode === "shootout" && kicksTaken >= 5) {
      roundOver = true;
      const goals = kickResults.filter((r) => r === "goal").length;
      resultSubtext = `Shootout Complete: ${goals} / 5 Goals!`;
    }

    phase = "result";
    resultTimer = roundOver ? 999 : 1.35;
    updateHud();
  }

  // ---------------------------------------------------------
  // DRAWING
  // ---------------------------------------------------------
  function drawPitchAndStadium() {
    // Night sky / dome roof gradient
    const sky = ctx.createLinearGradient(0, 0, 0, GOAL.bottom);
    sky.addColorStop(0, "#05122e");
    sky.addColorStop(0.65, "#112f75");
    sky.addColorStop(1, "#1a4294");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, GOAL.bottom);

    // Subtle stadium floodlight glows
    [130, 510].forEach((lx) => {
      const glow = ctx.createRadialGradient(lx, 26, 4, lx, 26, 115);
      glow.addColorStop(0, "rgba(255, 240, 175, 0.45)");
      glow.addColorStop(1, "rgba(255, 240, 175, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(lx - 120, 0, 240, 150);
    });

    // Advertising boards behind goal
    ctx.fillStyle = "#081942";
    ctx.fillRect(0, GOAL.bottom - 26, W, 26);
    ctx.fillStyle = "#ffe047";
    ctx.font = "900 11px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SHARKS FC  •  OTTAWA FOOTY SEVENS  •  DIVISION 5  •  WINTER 2026", W / 2, GOAL.bottom - 9);

    // Grass pitch with alternating stripes
    const pitchH = H - GOAL.bottom;
    const stripeCount = 7;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#187a35" : "#1d8c3e";
      ctx.fillRect(0, GOAL.bottom + (i * pitchH) / stripeCount, W, pitchH / stripeCount + 1);
    }

    // Perspective penalty box lines
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, GOAL.bottom);
    ctx.lineTo(W, GOAL.bottom);
    // 18-yard / 6-yard trapezoid
    ctx.moveTo(80, GOAL.bottom);
    ctx.lineTo(18, H);
    ctx.moveTo(W - 80, GOAL.bottom);
    ctx.lineTo(W - 18, H);
    ctx.stroke();

    // Penalty spot
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(SPOT.x, SPOT.y + 8, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGoal() {
    // Inner net shadow
    ctx.fillStyle = "rgba(3, 12, 26, 0.42)";
    ctx.fillRect(GOAL.left, GOAL.top, GOAL.width, GOAL.height);

    // Net grid with ripple distortion
    ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
    ctx.lineWidth = 1.2;
    const cols = 16;
    const rows = 8;

    for (let i = 1; i < cols; i++) {
      const baseX = GOAL.left + (GOAL.width * i) / cols;
      ctx.beginPath();
      for (let j = 0; j <= rows; j++) {
        const baseY = GOAL.top + (GOAL.height * j) / rows;
        let dx = 0;
        if (netRipple > 0.01) {
          const d = Math.hypot(baseX - netImpactX, baseY - netImpactY);
          dx = Math.sin(d * 0.12 - netRipple * 14) * netRipple * 10 * Math.max(0, 1 - d / 160);
        }
        if (j === 0) ctx.moveTo(baseX + dx, baseY);
        else ctx.lineTo(baseX + dx, baseY);
      }
      ctx.stroke();
    }

    for (let j = 1; j < rows; j++) {
      const baseY = GOAL.top + (GOAL.height * j) / rows;
      ctx.beginPath();
      for (let i = 0; i <= cols; i++) {
        const baseX = GOAL.left + (GOAL.width * i) / cols;
        let dy = 0;
        if (netRipple > 0.01) {
          const d = Math.hypot(baseX - netImpactX, baseY - netImpactY);
          dy = Math.cos(d * 0.12 - netRipple * 14) * netRipple * 8 * Math.max(0, 1 - d / 160);
        }
        if (i === 0) ctx.moveTo(baseX, baseY + dy);
        else ctx.lineTo(baseX, baseY + dy);
      }
      ctx.stroke();
    }

    // Crisp white goalposts + crossbar
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 8;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(GOAL.left, GOAL.bottom);
    ctx.lineTo(GOAL.left, GOAL.top);
    ctx.lineTo(GOAL.right, GOAL.top);
    ctx.lineTo(GOAL.right, GOAL.bottom);
    ctx.stroke();
  }

  function drawKeeper() {
    ctx.save();
    const bob = phase === "ready" ? Math.sin(keeper.idlePhase) * 3 : 0;
    ctx.translate(keeper.x, keeper.y + bob);
    ctx.rotate(keeper.angle);

    // Shadow on grass
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 34, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Legs
    ctx.strokeStyle = "#0b1938";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-7, 10);
    ctx.lineTo(-12, 32);
    ctx.moveTo(7, 10);
    ctx.lineTo(12, 32);
    ctx.stroke();

    // Jersey (bright orange/red contrasting kit)
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.roundRect(-14, -18, 28, 30, 7);
    ctx.fill();

    // Arms stretched out
    ctx.strokeStyle = "#fb923c";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-13, -10);
    ctx.lineTo(-30, -24);
    ctx.moveTo(13, -10);
    ctx.lineTo(30, -24);
    ctx.stroke();

    // Keeper Gloves (bright neon yellow)
    ctx.fillStyle = "#ffe047";
    ctx.beginPath();
    ctx.arc(-32, -26, 7.5, 0, Math.PI * 2);
    ctx.arc(32, -26, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = "#f4cfa5";
    ctx.beginPath();
    ctx.arc(0, -28, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawBall() {
    // Ground shadow
    const shadowScale = Math.max(0.4, 1 - ball.z / 160);
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + ball.r * 0.75 + ball.z * 0.35, ball.r * 0.9 * shadowScale, ball.r * 0.4 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ball body
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.spin);

    const grad = ctx.createRadialGradient(-ball.r * 0.3, -ball.r * 0.3, 2, 0, 0, ball.r);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.75, "#e6edf7");
    grad.addColorStop(1, "#94a3b8");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
    ctx.fill();

    // Soccer pentagon patches
    ctx.fillStyle = "#0b2265";
    ctx.beginPath();
    ctx.arc(0, 0, ball.r * 0.34, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * ball.r * 0.78, Math.sin(a) * ball.r * 0.78, ball.r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawAimHints() {
    if (phase !== "ready" || roundOver) return;

    // Desktop hover reticle inside goal area
    if (hoverPos && !pointerDown && hoverPos.y < GOAL.bottom + 30) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 224, 71, 0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hoverPos.x, hoverPos.y, 14, 0, Math.PI * 2);
      ctx.moveTo(hoverPos.x - 20, hoverPos.y);
      ctx.lineTo(hoverPos.x + 20, hoverPos.y);
      ctx.moveTo(hoverPos.x, hoverPos.y - 20);
      ctx.lineTo(hoverPos.x, hoverPos.y + 20);
      ctx.stroke();
      ctx.restore();
    }

    // Swipe / drag preview arrow
    if (pointerDown && dragFromBall && pointerCurrent) {
      const target = computeSwipeTarget(pointerStart, pointerCurrent);
      ctx.save();
      ctx.strokeStyle = "rgba(255, 224, 71, 0.9)";
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(SPOT.x, SPOT.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#ffe047";
      ctx.beginPath();
      ctx.arc(target.x, target.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle prompt at bottom
    if (kicksTaken === 0 && !pointerDown) {
      ctx.fillStyle = "rgba(7, 23, 57, 0.72)";
      ctx.beginPath();
      ctx.roundRect(W / 2 - 155, H - 36, 310, 26, 13);
      ctx.fill();
      ctx.fillStyle = "#ffe047";
      ctx.font = "700 12px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("TAP / CLICK THE NET  •  OR SWIPE UP FROM THE BALL", W / 2, H - 19);
    }
  }

  function drawOverlay() {
    // Confetti
    confetti.forEach((p) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      ctx.restore();
    });

    if (phase === "result" && resultText) {
      ctx.save();
      ctx.fillStyle = "rgba(7, 23, 57, 0.84)";
      ctx.beginPath();
      ctx.roundRect(W / 2 - 195, 244, 390, 74, 14);
      ctx.fill();
      ctx.strokeStyle = resultColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = resultColor;
      ctx.font = "900 26px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(resultText, W / 2, 278);

      ctx.fillStyle = "#f5f8ff";
      ctx.font = "700 13.5px Inter, sans-serif";
      ctx.fillText(resultSubtext, W / 2, 302);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------
  // LOOP
  // ---------------------------------------------------------
  let lastTime = 0;
  function tick(ts) {
    if (!isOpen) return;
    const dt = Math.min(0.05, (ts - lastTime) / 1000 || 0.016);
    lastTime = ts;

    keeper.idlePhase += dt * 4.2;
    if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);

    // Update confetti
    confetti = confetti.filter((p) => {
      p.life -= dt;
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      return p.life > 0;
    });

    if (phase === "flying") {
      ball.t += dt / ball.duration;
      const p = Math.min(1, ball.t);
      // Ease-out flight with curve & parabolic loft
      const ease = 1 - Math.pow(1 - p, 2);
      const curveOffset = Math.sin(p * Math.PI) * ball.curve;
      ball.x = ball.startX + (ball.targetX - ball.startX) * ease + curveOffset;
      ball.y = ball.startY + (ball.targetY - ball.startY) * ease - Math.sin(p * Math.PI) * 34;
      ball.z = Math.sin(p * Math.PI) * 65;
      ball.r = 17 - 7.5 * p;
      ball.spin += dt * 16;

      // Keeper dives smoothly toward target
      const diveLerp = Math.min(1, p * 1.35);
      keeper.x = GOAL.cx + (keeper.targetX - GOAL.cx) * diveLerp;
      keeper.y = GOAL.bottom - 38 + (keeper.targetY - (GOAL.bottom - 38)) * diveLerp;
      keeper.angle = keeper.targetAngle * diveLerp;

      if (p >= 1) {
        evaluateShot();
      }
    } else if (phase === "result") {
      if (ball.rebounding) {
        ball.x += ball.reboundVx * dt;
        ball.y += ball.reboundVy * dt;
        ball.reboundVy += 320 * dt;
        ball.spin += dt * 10;
      }
      if (!roundOver) {
        resultTimer -= dt;
        if (resultTimer <= 0) {
          resetBallAndKeeper();
        }
      }
    }

    // Render frame
    ctx.clearRect(0, 0, W, H);
    drawPitchAndStadium();
    drawGoal();
    drawKeeper();
    drawBall();
    drawAimHints();
    drawOverlay();

    rafId = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------
  // POINTER / TOUCH INPUT
  // ---------------------------------------------------------
  function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H
    };
  }

  function computeSwipeTarget(start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const tx = Math.max(GOAL.left - 35, Math.min(GOAL.right + 35, SPOT.x + dx * 2.1));
    const power = Math.min(1, Math.max(0.15, -dy / 160));
    const ty = GOAL.bottom - 12 - power * (GOAL.height + 16);
    return { x: tx, y: ty, curve: dx * 0.25 };
  }

  function handlePointerDown(e) {
    e.preventDefault();
    if (roundOver) {
      resetGame();
      return;
    }
    if (phase !== "ready") return;
    ensureAudio();

    const pos = getCanvasCoords(e);
    pointerDown = true;
    pointerStart = pos;
    pointerCurrent = pos;

    // If user starts near the ball, treat as swipe-to-shoot
    dragFromBall = Math.hypot(pos.x - SPOT.x, pos.y - SPOT.y) < 70;
  }

  function handlePointerMove(e) {
    const pos = getCanvasCoords(e);
    hoverPos = pos;
    if (pointerDown) {
      e.preventDefault();
      pointerCurrent = pos;
    }
  }

  function handlePointerUp(e) {
    if (!pointerDown) return;
    e.preventDefault();
    pointerDown = false;

    const endPos = pointerCurrent || pointerStart;
    if (dragFromBall) {
      const dist = Math.hypot(endPos.x - pointerStart.x, endPos.y - pointerStart.y);
      if (dist > 22 && endPos.y < pointerStart.y - 10) {
        const target = computeSwipeTarget(pointerStart, endPos);
        takeShot(target.x, target.y, target.curve);
      }
    } else if (endPos.y < GOAL.bottom + 40) {
      // Direct tap / click on goal area
      takeShot(endPos.x, endPos.y, (endPos.x - GOAL.cx) * 0.14);
    }
    dragFromBall = false;
  }

  // ---------------------------------------------------------
  // HUD & MODAL WIRING
  // ---------------------------------------------------------
  function updateExternalBestBadge() {
    const el = document.getElementById("bestStreakValue");
    if (el) el.textContent = String(bestStreak);
  }

  function updateHud() {
    const dotsEl = document.getElementById("pkDots");
    const scoreTextEl = document.getElementById("pkScoreText");
    if (!dotsEl || !scoreTextEl) return;

    if (mode === "shootout") {
      dotsEl.style.display = "flex";
      dotsEl.innerHTML = "";
      for (let i = 0; i < 5; i++) {
        const dot = document.createElement("span");
        dot.className = "pk-dot" + (kickResults[i] ? ` ${kickResults[i]}` : "");
        dotsEl.appendChild(dot);
      }
      const goals = kickResults.filter((r) => r === "goal").length;
      scoreTextEl.textContent = `${goals} / ${kicksTaken}`;
    } else {
      dotsEl.style.display = "none";
      scoreTextEl.textContent = `Streak: ${currentStreak}  •  Best: ${bestStreak}`;
    }
  }

  function openModal() {
    const backdrop = document.getElementById("pkModalBackdrop");
    if (!backdrop) return;
    backdrop.hidden = false;
    isOpen = true;
    resetGame();
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function closeModal() {
    const backdrop = document.getElementById("pkModalBackdrop");
    if (!backdrop) return;
    backdrop.hidden = true;
    isOpen = false;
    if (rafId) cancelAnimationFrame(rafId);
  }

  function init() {
    canvas = document.getElementById("pkCanvas");
    if (!canvas) return;
    ctx = canvas.getContext("2d");
    canvas.width = W;
    canvas.height = H;

    updateExternalBestBadge();

    // Pointer events (handles both mouse & touch)
    canvas.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", handlePointerUp);

    canvas.addEventListener("touchstart", handlePointerDown, { passive: false });
    canvas.addEventListener("touchmove", handlePointerMove, { passive: false });
    canvas.addEventListener("touchend", handlePointerUp, { passive: false });

    // Launch buttons
    document.querySelectorAll("[data-open-pk]").forEach((btn) => {
      btn.addEventListener("click", openModal);
    });

    // Close modal
    const closeBtn = document.getElementById("pkCloseBtn");
    const backdrop = document.getElementById("pkModalBackdrop");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    if (backdrop) {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal();
      });
    }
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isOpen) closeModal();
    });

    // Sound toggle
    const soundBtn = document.getElementById("pkSoundBtn");
    if (soundBtn) {
      soundBtn.addEventListener("click", () => {
        soundEnabled = !soundEnabled;
        soundBtn.textContent = soundEnabled ? "🔊 Sound" : "🔇 Muted";
      });
    }

    // Mode tabs
    document.querySelectorAll("[data-pk-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.getAttribute("data-pk-mode");
        document.querySelectorAll("[data-pk-mode]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        resetGame();
      });
    });

    // Restart button
    const restartBtn = document.getElementById("pkRestartBtn");
    if (restartBtn) restartBtn.addEventListener("click", resetGame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
