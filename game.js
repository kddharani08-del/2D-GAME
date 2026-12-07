(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const ui = document.getElementById("ui-root");
  const W = 1280;
  const H = 720;

  const C = {
    parchment: "#e8d8b5",
    ink: "#26180f",
    gold: "#b7924a",
    cyan: "#72d8e8",
    red: "#9c3d34",
    green: "#5d8060",
    jade: "#5b9a72"
  };

  const oreStyles = {
    gold: { color: "#d3a93d", density: 1.15, name: "Gilded Ore" },
    crimson: { color: "#9b3f38", density: 0.82, name: "Crimson Ore" },
    azure: { color: "#477fa0", density: 1.55, name: "Azure Ore" },
    jade: { color: "#6e9a72", density: 1.05, name: "Jade Ore" }
  };

  let state = "MAIN_MENU";
  let levelIndex = 0;
  let level = null;
  let lastTime = performance.now();
  let elapsed = 0;
  let score = 0;
  let batteryA = 100;
  let batteryB = 100;
  let dash = false;
  let dashUsed = 0;
  let selectedLane = 0;
  let particles = [];
  let effects = [];
  let notifications = [];
  let rotationHeld = 0;
  let keys = {};
  let mouseDragging = false;
  let gameFailures = 0;
  let lowEnergyTime = 0;
  let accuracyHits = 0;
  let accuracyAttempts = 0;
  let inkHits = 0;
  let muted = false;
  let shake = 0;
  let tutorialStep = 0;
  let tutorialTimer = 0;
  let laneEnergyDrag = 0;
  let inkCooldown = 0;

  let audioContext = null;
  const ensureAudio = () => {
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === "suspended") audioContext.resume();
  };

  function tone(freq, duration = 0.08, type = "sine", volume = 0.035) {
    if (muted) return;
    ensureAudio();
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioContext.currentTime);
    gain.gain.setValueAtTime(volume, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    osc.connect(gain).connect(audioContext.destination);
    osc.start();
    osc.stop(audioContext.currentTime + duration);
  }

  function notify(text, color = "#392318", duration = 2) {
    notifications.push({ text, color, life: duration, max: duration });
  }

  function clearUI() { ui.innerHTML = ""; }

  function button(label, className = "") {
    const b = document.createElement("button");
    b.className = `ui-button ${className}`;
    b.textContent = label;
    b.addEventListener("click", () => tone(420, 0.06, "triangle", 0.025));
    return b;
  }

  function showMenu() {
    state = "MAIN_MENU";
    clearUI();
    const screen = document.createElement("div");
    screen.className = "screen";
    screen.innerHTML = `
      <div class="menu-card">
        <h1 class="game-title">CALLIGRAPHY<br>CENTRIFUGE</h1>
        <div class="game-subtitle">Master the Art of Spinning Separation</div>
        <div id="menu-actions"></div>
      </div>`;
    ui.appendChild(screen);
    const actions = screen.querySelector("#menu-actions");
    const play = button("PLAY GAME");
    play.onclick = () => { tone(520, .08); startLevel(0); };
    actions.appendChild(play);
    const select = button("LEVEL SELECTION", "secondary");
    select.onclick = () => { tone(480, .08); showLevelSelect(); };
    actions.appendChild(select);
    const help = button("HOW TO PLAY", "secondary");
    help.onclick = () => { tone(480, .08); showTutorial(); };
    actions.appendChild(help);
    const row = document.createElement("div");
    row.className = "menu-row";
    const sound = button(muted ? "SOUND OFF" : "SOUND ON", "secondary");
    sound.onclick = () => { muted = !muted; sound.textContent = muted ? "SOUND OFF" : "SOUND ON"; };
    const exit = button("GAME ID G0906", "secondary");
    row.appendChild(sound);
    row.appendChild(exit);
    actions.appendChild(row);
  }

  function showLevelSelect() {
    state = "LEVEL_SELECTION";
    clearUI();
    const screen = document.createElement("div");
    screen.className = "screen";
    screen.innerHTML = `<div class="overlay-panel"><h1>Choose a Scroll</h1><div class="level-grid"></div></div>`;
    const grid = screen.querySelector(".level-grid");
    Levels.forEach((l, i) => {
      const card = document.createElement("div");
      card.className = "level-card";
      card.innerHTML = `<span>LEVEL ${l.id}</span><h3>${l.name}</h3><p>${l.difficulty}<br>${l.lanes.length} centrifuge lane${l.lanes.length > 1 ? "s" : ""}</p>`;
      card.onclick = () => { tone(500, .08); startLevel(i); };
      grid.appendChild(card);
    });
    const back = button("BACK", "secondary");
    back.style.marginTop = "8px";
    back.onclick = showMenu;
    screen.querySelector(".overlay-panel").appendChild(back);
    ui.appendChild(screen);
  }

  function showTutorial() {
    state = "TUTORIAL";
    clearUI();
    const screen = document.createElement("div");
    screen.className = "screen";
    const panel = document.createElement("div");
    panel.className = "overlay-panel";
    panel.style.width = "620px";
    panel.innerHTML = `
      <h1>THE SPINNER'S ART</h1>
      <p><b>A / ←</b> and <b>D / →</b> rotate the selected centrifuge.</p>
      <p><b>W / ↑</b> and <b>S / ↓</b> raise or lower rotation speed.</p>
      <p><b>SPACE</b> activates the dash; battery B refills when idle.</p>
      <p><b>Click a drum</b> to select it in Level 2. Collect ores in matching colored rings.</p>
      <p><b>R</b> restarts. <b>ESC</b> pauses. Avoid ink blots.</p>`;
    const back = button("BEGIN TRAINING");
    back.onclick = () => { tutorialStep = 0; tutorialTimer = 0; startLevel(0, true); };
    panel.appendChild(back);
    screen.appendChild(panel);
    ui.appendChild(screen);
  }

  function createOres(l) {
    const output = [];
    l.lanes.forEach((lane, laneIndex) => {
      const laneTypes = Object.keys(l.oreCounts);
      const startCount = laneIndex === 0 ? l.oreCounts : l.oreCounts;
      const types = [];
      laneTypes.forEach(type => {
        const count = startCount[type] || 0;
        const laneCount = l.lanes.length === 1 ? count : Math.ceil(count / l.lanes.length);
        for (let i = 0; i < laneCount; i++) types.push(type);
      });
      types.forEach((type, i) => {
        const angle = (i / types.length) * Math.PI * 2 + lane.phase + Math.random() * 0.4;
        const radius = 18 + Math.random() * Math.max(25, lane.drumRadius * 0.42);
        output.push({
          type,
          lane: laneIndex,
          x: lane.cx + Math.cos(angle) * radius,
          y: lane.cy + Math.sin(angle) * radius,
          vx: (Math.random() - .5) * 20,
          vy: (Math.random() - .5) * 20,
          r: 7,
          mass: 1,
          density: oreStyles[type].density,
          collected: false
        });
      });
    });
    return output;
  }

  function startLevel(index, training = false) {
    levelIndex = index;
    level = Levels[index];
    state = "PLAYING";
    elapsed = 0;
    score = 0;
    batteryA = 100;
    batteryB = 100;
    dashUsed = 0;
    selectedLane = 0;
    particles = createOres(level);
    effects = [];
    notifications = [];
    gameFailures = 0;
    lowEnergyTime = 0;
    accuracyHits = 0;
    accuracyAttempts = 0;
    inkHits = 0;
    laneEnergyDrag = 0;
    level.lanes.forEach((lane, i) => {
      lane.angle = lane.phase || 0;
      lane.speed = i === 0 ? 1.4 : 1.1;
      lane.targetAngle = i * Math.PI * 2 / (Object.keys(level.oreCounts).length);
    });
    tutorialStep = training ? 0 : -1;
    tutorialTimer = 0;
    buildGameHUD();
  }

  function buildGameHUD() {
    clearUI();
    const hud = document.createElement("div");
    hud.style.pointerEvents = "none";
    hud.innerHTML = `
      <div id="hud-left" style="position:absolute;left:24px;top:18px;color:#392318;"></div>
      <div id="hud-center" style="position:absolute;left:50%;top:16px;width:300px;transform:translateX(-50%);text-align:center;color:#392318;"></div>
      <div id="hud-right" style="position:absolute;right:24px;top:14px;display:flex;gap:8px;"></div>
      <div id="hud-bottom-left" style="position:absolute;left:24px;bottom:18px;width:220px;color:#392318;"></div>
      <div id="hud-bottom-center" style="position:absolute;left:50%;bottom:18px;width:300px;transform:translateX(-50%);text-align:center;color:#392318;"></div>
      <div id="hud-bottom-right" style="position:absolute;right:24px;bottom:18px;width:220px;text-align:right;color:#392318;"></div>`;
    ui.appendChild(hud);

    const right = hud.querySelector("#hud-right");
    const pause = document.createElement("button");
    pause.className = "hud-button"; pause.textContent = "Ⅱ"; pause.onclick = pauseGame;
    const restart = document.createElement("button");
    restart.className = "hud-button"; restart.textContent = "↻"; restart.onclick = () => startLevel(levelIndex);
    const sound = document.createElement("button");
    sound.className = "hud-button"; sound.textContent = "♪"; sound.onclick = () => { muted = !muted; sound.textContent = muted ? "×" : "♪"; };
    right.append(pause, restart, sound);
  }

  function pauseGame() {
    if (state !== "PLAYING") return;
    state = "PAUSED";
    clearUI();
    const screen = document.createElement("div");
    screen.className = "screen";
    screen.innerHTML = `<div class="overlay-panel"><h1>PAUSED</h1><p>The spinning scroll rests in stillness.</p></div>`;
    const actions = document.createElement("div");
    actions.className = "overlay-actions";
    const resume = button("RESUME");
    resume.onclick = () => { state = "PLAYING"; buildGameHUD(); };
    const restart = button("RESTART", "secondary");
    restart.onclick = () => startLevel(levelIndex);
    const menu = button("MAIN MENU", "danger");
    menu.onclick = showMenu;
    actions.append(resume, restart, menu);
    screen.querySelector(".overlay-panel").appendChild(actions);
    ui.appendChild(screen);
  }

  function typeIndex(type) {
    const types = level ? Object.keys(level.oreCounts) : ["gold", "crimson", "azure"];
    return types.indexOf(type);
  }

  function sectorForLane(lane, laneIndex) {
    const types = Object.keys(level.oreCounts);
    const count = types.length;
    return (lane.angle % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  }

  function updateHUD() {
    if (!level) return;
    const total = particles.length;
    const collected = particles.filter(p => p.collected).length;
    const progress = total ? collected / total * 100 : 100;
    const lane = level.lanes[selectedLane];
    const alignment = lane ? 100 - Math.min(100, Math.abs(normalizeAngle(lane.angle - lane.targetAngle)) / Math.PI * 50) : 100;
    const hudLeft = document.getElementById("hud-left");
    if (hudLeft) {
      document.getElementById("hud-left").innerHTML =
        `<b>LEVEL ${level.id}</b><br>${level.name}<br>Time ${formatTime(Math.max(0, level.timeLimit - elapsed))}`;
      document.getElementById("hud-center").innerHTML =
        `<b>SEPARATION</b><br><div style="height:10px;border:1px solid #80602d;background:#d8caac;margin-top:5px;"><div style="width:${progress}%;height:100%;background:#6e9a72;"></div></div>${Math.round(progress)}%`;
      document.getElementById("hud-bottom-left").innerHTML =
        batteryBar("A", "ROTATION", batteryA, "#477fa0") + batteryBar("B", "DASH", batteryB, "#72d8e8");
      document.getElementById("hud-bottom-center").innerHTML =
        `<b>SPEED</b> ${Math.abs(lane.speed).toFixed(1)}x<br><b>ALIGNMENT</b> ${Math.round(alignment)}%`;
      const controls = level.lanes.length > 1 ? "A/D: rotate lane  |  W/S: speed  |  SPACE: dash" : "A/D: rotate  |  W/S: speed  |  SPACE: dash";
      document.getElementById("hud-bottom-right").innerHTML =
        `<b>${selectedLane === 0 ? "LANE I" : "LANE II"}</b><br>${controls}<br>R restart · ESC pause`;
    }
  }

  function batteryBar(label, name, value, color) {
    return `<div style="display:grid;grid-template-columns:26px 1fr 32px;gap:5px;align-items:center;margin:4px 0;font-size:12px;">
      <b>${label}</b><div style="height:12px;border:1px solid #80602d;background:#d8caac;"><div style="width:${value}%;height:100%;background:${color};"></div></div><b>${Math.round(value)}%</b>
    </div><div style="font-size:11px;margin-left:31px;">${name}</div>`;
  }

  function formatTime(seconds) {
    const s = Math.ceil(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function update(dt) {
    if (state !== "PLAYING") return;
    elapsed += dt;
    tutorialTimer += dt;

    if (level.timeLimit && elapsed >= level.timeLimit) {
      gameOver("The scroll's time has run out.");
      return;
    }

    if (level.lanes.length === 1) selectedLane = 0;

    const selected = level.lanes[selectedLane];
    const direction = (keys.ArrowLeft || keys.a ? -1 : 0) + (keys.ArrowRight || keys.d ? 1 : 0);
    const speedDirection = (keys.ArrowUp || keys.w ? 1 : 0) + (keys.ArrowDown || keys.s ? -1 : 0);

    if (batteryA > 0) {
      if (direction !== 0) {
        selected.angle += direction * selected.speed * 1.9 * dt;
        batteryA -= 4.2 * dt;
        laneEnergyDrag += dt;
      }
      if (speedDirection !== 0) {
        selected.speed = Physics.clamp(selected.speed + speedDirection * 0.55 * dt, 0.35, 3.2);
        batteryA -= 1.8 * dt;
      }
      if (direction === 0 && speedDirection === 0) batteryA = Physics.clamp(batteryA + 3.4 * dt, 0, 100);
    } else {
      batteryA = Physics.clamp(batteryA + 3.4 * dt, 0, 100);
      lowEnergyTime += dt;
      if (lowEnergyTime > 8) gameOver("The centrifuge has exhausted all energy.");
    }

    if (dash && batteryB > 0) {
      batteryB -= 28 * dt;
      dashUsed += dt;
      shake = 4;
      if (batteryB <= 0) dash = false;
    } else {
      dash = false;
      batteryB = Physics.clamp(batteryB + 7.5 * dt, 0, 100);
    }

    level.lanes.forEach((lane, laneIndex) => {
      lane.angle += lane.speed * dt * 0.38;
    });

    if (tutorialStep >= 0) updateTutorial(dt);

    const spills = updateHazards(dt);
    for (const lane of level.lanes) {
      laneParticles = particles.filter(p => p.lane === level.lanes.indexOf(lane) && !p.collected);
      Physics.stepParticles(laneParticles, lane, dt, dash ? lane.speed * 7.5 : lane.speed * 4.2, lane.drumRadius, spills);
    }
    inkCooldown = Math.max(0, inkCooldown - dt);
    for (const p of particles) {
      if (p.collected) continue;
      for (const spill of spills) {
        if (spill.active && Physics.circleCircle(p, spill)) {
          if (inkCooldown <= 0) {
            inkCooldown = 1.5;
            inkHits++;
            gameFailures++;
            batteryA = Physics.clamp(batteryA - 10, 0, 100);
            batteryB = Physics.clamp(batteryB - 8, 0, 100);
            level.lanes[p.lane].speed *= 0.55;
            effects.push({ type: "splash", x: p.x, y: p.y, life: .8, max: .8, color: "#241c1a" });
            notify("Ink Spill!", "#9c3d34");
            tone(110, .16, "square", .03);
          }
        }
      }
    }
    for (const p of particles) {
      if (p.attemptCooldown > 0) p.attemptCooldown -= dt;
    }

    collectOres();
    updateEffects(dt);

    if (batteryA < 15 && !notifications.some(n => n.text === "Low Energy!")) notify("Low Energy!", "#9c3d34");

    const remaining = particles.filter(p => !p.collected).length;
    if (remaining === 0) levelComplete();
  }

  let laneParticles;

  function updateHazards(dt) {
    const spills = [];
    level.hazards.concat(level.movingHazards || []).forEach((h, i) => {
      let cx = h.cx;
      let cy = h.cy;
      if (h.axis === "x") cx += Math.sin(elapsed * h.speed + h.start) * h.range;
      const cycle = (elapsed - h.start + h.period) % h.period;
      h.warning = cycle > h.period - 3 && cycle < h.period;
      h.active = cycle >= 0 && cycle < h.activeTime;
      h.growth = h.active ? 1 : (h.warning ? 0.45 : 0);
      h.hit = false;
      spills.push({ cx, cy, r: h.r * h.growth, active: h.active });
    });
    return spills;
  }

  function collectOres() {
    for (const p of particles) {
      if (p.collected) continue;
      const lane = level.lanes[p.lane];
      const d = Physics.distance(p, lane);
      const outer = lane.ringRadius;
      if (d > lane.drumRadius + 18 && d < outer + 25) {
        const angle = (Math.atan2(p.y - lane.cy, p.x - lane.cx) + Math.PI * 2) % (Math.PI * 2);
        const types = Object.keys(level.oreCounts);
        const typeCount = types.length;
        const sector = Math.floor(angle / (Math.PI * 2 / typeCount));
        const targetIndex = types.indexOf(p.type);
        const targetAngle = targetIndex * Math.PI * 2 / typeCount;
        const aligned = Math.abs(normalizeAngle(lane.angle - targetAngle)) < 0.38;
        if (aligned && p.attemptCooldown > 0) continue;
        accuracyAttempts++;
        p.attemptCooldown = .8;
        if (sector === targetIndex && aligned) {
          p.collected = true;
          accuracyHits++;
          score += 250 + Math.round(batteryA + batteryB);
          effects.push({ type: "collect", x: p.x, y: p.y, life: 1, max: 1, color: oreStyles[p.type].color });
          notify("Ore Collected!", "#4d7651");
          tone(620 + targetIndex * 70, .12, "triangle", .04);
        } else {
          score = Math.max(0, score - 35);
          gameFailures++;
          accuracyAttempts++;
          p.vx *= -0.8;
          p.vy *= -0.8;
          effects.push({ type: "splash", x: p.x, y: p.y, life: .7, max: .7, color: "#9c3d34" });
          notify("Incorrect Alignment!", "#9c3d34");
          tone(140, .14, "sawtooth", .025);
          if (gameFailures >= 12) gameOver("Too many failed separations.");
        }
      }
    }
  }

  function updateEffects(dt) {
    for (const e of effects) e.life -= dt;
    effects = effects.filter(e => e.life > 0);
    for (const n of notifications) n.life -= dt;
    notifications = notifications.filter(n => n.life > 0);
  }

  function activateDash() {
    if (state !== "PLAYING") return;
    if (batteryB >= 18) {
      dash = true;
      notify("Dash Activated!", "#477fa0", 1);
      tone(180, .18, "sawtooth", .055);
    } else {
      notify("Dash Unavailable", "#9c3d34", 1.2);
    }
  }

  function updateTutorial(dt) {
    const thresholds = [0, 3, 7, 12];
    tutorialStep = tutorialTimer < thresholds[1] ? 0 : tutorialTimer < thresholds[2] ? 1 : tutorialTimer < thresholds[3] ? 2 : 3;
    if (tutorialTimer > 12 && levelIndex === 0) tutorialStep = -1;
  }

  function levelComplete() {
    if (state !== "PLAYING") return;
    state = "LEVEL_COMPLETED";
    const remaining = level.timeLimit - elapsed;
    score += Math.max(0, Math.round(remaining * 20)) + Math.round((batteryA + batteryB) * 3);
    const accuracy = accuracyAttempts ? Math.round(accuracyHits / accuracyAttempts * 100) : 100;
    const stars = accuracy >= 80 && batteryA > 35 && batteryB > 20 ? 3 : (accuracy >= 55 ? 2 : 1);
    if (levelIndex === 0) {
      clearUI();
      const screen = document.createElement("div");
      screen.className = "screen";
      screen.innerHTML = `<div class="overlay-panel"><h1>LEVEL COMPLETED!</h1><p><b>The First Spin</b></p><p>Score: ${score}</p><p>Time: ${formatTime(elapsed)}</p><p>Accuracy: ${accuracy}%</p><p style="font-size:28px;color:#b7924a;">${"★".repeat(stars)}${"☆".repeat(3-stars)}</p></div>`;
      const actions = document.createElement("div");
      actions.className = "overlay-actions";
      const next = button("NEXT LEVEL");
      next.onclick = () => startLevel(1);
      const retry = button("RETRY", "secondary");
      retry.onclick = () => startLevel(levelIndex);
      actions.append(retry, next);
      screen.querySelector(".overlay-panel").appendChild(actions);
      ui.appendChild(screen);
      tone(880, .35, "triangle", .05);
    } else {
      showVictory(score, elapsed, accuracy, stars);
    }
  }

  function showVictory(finalScore, time, accuracy, stars) {
    state = "VICTORY";
    clearUI();
    const screen = document.createElement("div");
    screen.className = "screen";
    screen.innerHTML = `<div class="overlay-panel"><h1>SCROLL MASTERED!</h1><p>Both centrifuge lanes stand complete.</p><p>Final Score: ${finalScore}</p><p>Time: ${formatTime(time)}</p><p>Accuracy: ${accuracy}%</p><p style="font-size:28px;color:#b7924a;">${"★".repeat(stars)}${"☆".repeat(3-stars)}</p></div>`;
    const actions = document.createElement("div");
    actions.className = "overlay-actions";
    const menu = button("MAIN MENU");
    menu.onclick = showMenu;
    const again = button("PLAY AGAIN", "secondary");
    again.onclick = () => startLevel(0);
    actions.append(menu, again);
    screen.querySelector(".overlay-panel").appendChild(actions);
    ui.appendChild(screen);
    tone(980, .5, "triangle", .05);
  }

  function gameOver(reason) {
    if (state !== "PLAYING") return;
    state = "GAME_OVER";
    clearUI();
    const screen = document.createElement("div");
    screen.className = "screen";
    screen.innerHTML = `<div class="overlay-panel"><h1>GAME OVER</h1><p>${reason}</p><p>Score: ${score}</p></div>`;
    const actions = document.createElement("div");
    actions.className = "overlay-actions";
    const retry = button("RETRY");
    retry.onclick = () => startLevel(levelIndex);
    const menu = button("MAIN MENU", "secondary");
    menu.onclick = showMenu;
    actions.append(retry, menu);
    screen.querySelector(".overlay-panel").appendChild(actions);
    ui.appendChild(screen);
    tone(100, .5, "sawtooth", .035);
  }

  function draw() {
    ctx.save();
    if (shake > 0) {
      ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
      shake *= .88;
      if (shake < .2) shake = 0;
    }

    drawParchment();
    if (state !== "MAIN_MENU" && state !== "LEVEL_SELECTION" && state !== "TUTORIAL") {
      drawStudio();
    } else {
      drawMenuScene();
    }

    drawNotifications();
    ctx.restore();
  }

  function drawParchment() {
    ctx.fillStyle = C.parchment;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.globalAlpha = .12;
    ctx.strokeStyle = "#8a6c42";
    ctx.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const y = (i * 83 + 20) % H;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(300, y + 30, 900, y - 30, W, y + 10); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#80602d";
    ctx.lineWidth = 14;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.lineWidth = 2;
    ctx.strokeRect(38, 38, W - 76, H - 76);
  }

  function drawMenuScene() {
    const t = performance.now() / 1000;
    ctx.save();
    ctx.translate(980, 400);
    ctx.rotate(t * .55);
    ctx.strokeStyle = "#80602d";
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(0, 0, 150, 0, Math.PI * 2); ctx.stroke();
    ctx.rotate(-t * 1.1);
    ctx.lineWidth = 5;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(128, 0); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = .7;
    ctx.fillStyle = "#4a3424";
    for (let i = 0; i < 22; i++) {
      const x = (i * 173 + t * (10 + i % 4)) % W;
      const y = (i * 97 + Math.sin(t + i) * 25) % H;
      ctx.beginPath(); ctx.arc(x, y, 2 + i % 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawStudio() {
    level.lanes.forEach((lane, i) => drawLane(lane, i));
    drawHazards();
    for (const p of particles) drawOre(p);
    for (const e of effects) drawEffect(e);
  }

  function drawLane(lane, index) {
    ctx.save();
    ctx.translate(lane.cx, lane.cy);

    ctx.strokeStyle = selectedLane === index ? "#477fa0" : "#80602d";
    ctx.lineWidth = selectedLane === index ? 8 : 5;
    ctx.beginPath(); ctx.arc(0, 0, lane.ringRadius, 0, Math.PI * 2); ctx.stroke();

    const types = Object.keys(level.oreCounts);
    types.forEach((type, i) => {
      const start = i * Math.PI * 2 / types.length;
      const end = (i + 1) * Math.PI * 2 / types.length;
      ctx.fillStyle = oreStyles[type].color;
      ctx.globalAlpha = .16;
      ctx.beginPath();
      ctx.arc(0, 0, lane.ringRadius - 8, start, end);
      ctx.arc(0, 0, lane.ringRadius - 30, end, start, true);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = oreStyles[type].color;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, lane.ringRadius - 19, start + .05, end - .05); ctx.stroke();
    });

    ctx.fillStyle = "#9d7d45";
    ctx.strokeStyle = "#4d3824";
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, 0, lane.drumRadius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#c9ae75";
    ctx.beginPath(); ctx.arc(0, 0, lane.drumRadius - 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#80602d";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, lane.drumRadius - 36, 0, Math.PI * 2); ctx.stroke();
    ctx.rotate(lane.angle);
    ctx.strokeStyle = "#4d3824";
    ctx.lineWidth = 8;
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(28, 0); ctx.lineTo(lane.drumRadius - 22, 0); ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = "#392318";
    ctx.font = "bold 16px Georgia";
    ctx.textAlign = "center";
    ctx.fillText(level.lanes.length > 1 ? `LANE ${index === 0 ? "I" : "II"}` : "DENSITY DRUM", lane.cx, lane.cy + lane.drumRadius + 28);
  }

  function drawOre(p) {
    if (p.collected) return;
    ctx.save();
    ctx.shadowColor = oreStyles[p.type].color;
    ctx.shadowBlur = dash ? 12 : 4;
    ctx.fillStyle = oreStyles[p.type].color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(38,24,15,.7)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawHazards() {
    updateHazards(0);
    level.hazards.concat(level.movingHazards || []).forEach(h => {
      let cx = h.cx;
      if (h.axis === "x") cx += Math.sin(elapsed * h.speed + h.start) * h.range;
      const growth = h.active ? 1 : h.warning ? .45 : 0;
      if (growth > 0) {
        ctx.save();
        ctx.fillStyle = h.active ? "rgba(28,24,30,.82)" : "rgba(156,61,52,.22)";
        ctx.strokeStyle = h.active ? "#241c1a" : "#9c3d34";
        ctx.setLineDash(h.active ? [] : [8, 6]);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, h.cy, h.r * growth, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);
        if (h.warning) {
          ctx.fillStyle = "#9c3d34";
          ctx.font = "bold 14px Georgia";
          ctx.textAlign = "center";
          ctx.fillText("INK!", cx, h.cy - h.r - 8);
        }
        ctx.restore();
      }
    });
  }

  function drawEffect(e) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, e.life / e.max);
    ctx.fillStyle = e.color;
    ctx.strokeStyle = e.color;
    if (e.type === "collect") {
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(e.x, e.y, (1 - e.life / e.max) * 45 + 10, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * (20 + (1 - e.life) * 20), e.y + Math.sin(a) * (20 + (1 - e.life) * 20), 4, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.beginPath(); ctx.arc(e.x, e.y, 18 + (1 - e.life) * 15, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawNotifications() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 18px Georgia";
    notifications.forEach((n, i) => {
      ctx.globalAlpha = Math.min(1, n.life);
      ctx.fillStyle = "rgba(238,223,188,.92)";
      ctx.fillRect(W / 2 - 135, 82 + i * 34, 270, 28);
      ctx.fillStyle = n.color;
      ctx.fillText(n.text, W / 2, 101 + i * 34);
    });
    ctx.restore();
    if (tutorialStep >= 0 && level) {
      const text = [
        "Step 1: Use A / D to rotate the centrifuge.",
        "Step 2: Use W / S to control rotation speed.",
        "Step 3: Wait for ores to reach matching colored rings.",
        "Step 4: Use SPACE for a dash and avoid ink spills."
      ][tutorialStep];
      ctx.fillStyle = "rgba(38,24,15,.82)";
      ctx.fillRect(W / 2 - 230, 630, 460, 42);
      ctx.fillStyle = "#f3e2b7";
      ctx.font = "bold 16px Georgia";
      ctx.textAlign = "center";
      ctx.fillText(text, W / 2, 657);
    }
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * W / rect.width,
      y: (event.clientY - rect.top) * H / rect.height
    };
  }

  canvas.addEventListener("pointerdown", event => {
    if (state !== "PLAYING" || !level) return;
    const p = canvasPoint(event);
    level.lanes.forEach((lane, i) => {
      if (Physics.distance(p, lane) < lane.drumRadius) {
        selectedLane = i;
        notify(`LANE ${i === 0 ? "I" : "II"} selected`, "#392318", 1);
      }
    });
    const lane = level.lanes[selectedLane];
    if (lane) mouseDragging = true;
  });

  canvas.addEventListener("pointermove", event => {
    if (!mouseDragging || state !== "PLAYING" || !level) return;
    const p = canvasPoint(event);
    const lane = level.lanes[selectedLane];
    if (!lane) return;
    const target = Math.atan2(p.y - lane.cy, p.x - lane.cx);
    lane.angle = target;
    batteryA = Physics.clamp(batteryA - .08, 0, 100);
  });
  canvas.addEventListener("pointerup", () => mouseDragging = false);
  canvas.addEventListener("pointerleave", () => mouseDragging = false);

  window.addEventListener("keydown", event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys[key] = true;
    if (event.code === "Space") { event.preventDefault(); activateDash(); }
    if (key === "r" && level) startLevel(levelIndex);
    if (key === "Escape") {
      if (state === "PLAYING") pauseGame();
      else if (state === "PAUSED") { state = "PLAYING"; buildGameHUD(); }
    }
  });
  window.addEventListener("keyup", event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys[key] = false;
  });

  function loop(now) {
    const dt = Math.min(.033, (now - lastTime) / 1000 || 0);
    lastTime = now;
    update(dt);
    draw();
    updateHUD();
    requestAnimationFrame(loop);
  }

  showMenu();
  requestAnimationFrame(loop);
})();
