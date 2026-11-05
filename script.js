// =====================================================
//  마음을 읽는 AI
//  사용자의 과거 수를 n-gram 표로 기록해 다음 수를 예측하고,
//  그 수를 이기는 손을 낸다.
// =====================================================

const NAMES = ["가위", "바위", "보"];
const EMOJI = ["✌️", "✊", "✋"];
const MAX_HP = 100;
const DAMAGE = 20;

// ----- 게임 상태 -----
let myHp, aiHp, myStreak, aiStreak, rounds, hits, busy;
let history;          // 사용자가 낸 손 기록
let counts1, counts2; // 직전 1수, 2수 뒤에 무엇을 냈는지 세는 표
let overall;          // 전체 빈도

function resetGame() {
  myHp = MAX_HP; aiHp = MAX_HP;
  myStreak = 0; aiStreak = 0;
  rounds = 0; hits = 0; busy = false;
  history = [];
  counts1 = {}; counts2 = {};
  overall = [0, 0, 0];
  renderHp();
  showPrediction([1 / 3, 1 / 3, 1 / 3]);
  $("rounds").textContent = "0";
  $("hitRate").textContent = "-";
  $("myStreak").textContent = "";
  $("aiStreak").textContent = "";
  setHands(1, 1);
  setCallout("준비", "");
  say("당신의 패턴, 금방 알아낼 수 있을 것 같네요.");
}

const $ = id => document.getElementById(id);

// ----- 예측 모델 -----
function predict() {
  // 라플라스 스무딩: 처음엔 모두 1부터 시작
  const score = [1, 1, 1];
  const n = history.length;

  const add = (table, weight) => {
    if (!table) return;
    const total = table[0] + table[1] + table[2];
    if (total === 0) return;
    for (let m = 0; m < 3; m++) score[m] += weight * (table[m] / total) * Math.min(total, 6);
  };

  add(overall, 1);                                          // 전체 습관
  if (n >= 1) add(counts1[history[n - 1]], 2);              // 직전 한 수 다음
  if (n >= 2) add(counts2[history[n - 2] + "" + history[n - 1]], 3); // 직전 두 수 다음

  const sum = score[0] + score[1] + score[2];
  return score.map(s => s / sum);
}

function learn(move) {
  const n = history.length;
  overall[move]++;
  if (n >= 1) {
    const k1 = history[n - 1];
    counts1[k1] = counts1[k1] || [0, 0, 0];
    counts1[k1][move]++;
  }
  if (n >= 2) {
    const k2 = history[n - 2] + "" + history[n - 1];
    counts2[k2] = counts2[k2] || [0, 0, 0];
    counts2[k2][move]++;
  }
  history.push(move);
}

// 확률에 비례해서 예상 수를 하나 뽑고, 그 수를 이기는 손을 낸다
function aiChoose(probs) {
  // 확률을 제곱해 가장 그럴듯한 수에 더 집중
  const sharp = probs.map(p => p * p);
  const total = sharp[0] + sharp[1] + sharp[2];
  let r = Math.random() * total;
  let guess = 0;
  for (let m = 0; m < 3; m++) {
    r -= sharp[m];
    if (r <= 0) { guess = m; break; }
  }
  return { guess, move: (guess + 1) % 3 };
}

// a가 b를 이기면 1, 지면 -1, 비기면 0
function judge(a, b) {
  if (a === b) return 0;
  return (a - b + 3) % 3 === 1 ? 1 : -1;
}

// ----- 한 판 진행 -----
const wait = ms => new Promise(res => setTimeout(res, ms));

async function play(move) {
  if (busy || myHp <= 0 || aiHp <= 0) return;
  busy = true;
  setButtons(false);

  // 1) 사용자의 선택을 보기 전에 AI가 먼저 결정
  const probs = predict();
  const { guess, move: aiMove } = aiChoose(probs);

  // 2) 가위! 바위! 보! 연출
  setHands(1, 1);
  for (let i = 0; i < 3; i++) {
    setCallout(NAMES[i] + "!", "");
    pump();
    beep(320 + i * 90, 0.08);
    await wait(260);
  }

  // 3) 공개와 판정
  setHands(move, aiMove);
  const result = judge(move, aiMove);
  rounds++;
  if (guess === move) hits++;

  if (result === 1) {
    aiHp -= DAMAGE; myStreak++; aiStreak = 0;
    setCallout("승리!", "win");
    markLoser("ai");
    beep(660, 0.12); setTimeout(() => beep(880, 0.15), 110);
    say(pick(lines.aiLost));
  } else if (result === -1) {
    myHp -= DAMAGE; aiStreak++; myStreak = 0;
    setCallout("패배!", "lose");
    markLoser("me");
    shake();
    beep(180, 0.25, "sawtooth");
    say(guess === move ? pick(lines.aiReadYou) : pick(lines.aiWon));
  } else {
    setCallout("비김", "");
    beep(440, 0.1);
    say(pick(lines.draw));
  }

  // 4) AI 속마음 공개 후 학습
  showPrediction(probs, move);
  learn(move);
  renderHp();
  $("rounds").textContent = rounds;
  $("hitRate").textContent = Math.round((hits / rounds) * 100) + "%";
  $("myStreak").textContent = myStreak >= 2 ? myStreak + "연승!" : "";
  $("aiStreak").textContent = aiStreak >= 2 ? aiStreak + "연승!" : "";

  await wait(500);
  if (myHp <= 0 || aiHp <= 0) {
    await wait(400);
    showResult();
  } else {
    busy = false;
    setButtons(true);
  }
}

// ----- AI 대사 -----
const lines = {
  aiReadYou: [
    "그럴 줄 알았어요.",
    "패턴이 보이기 시작했습니다.",
    "방금 그 수, 이미 계산해 뒀어요.",
    "당신의 습관이 다 기록되고 있어요."
  ],
  aiWon: [
    "운도 실력이죠.",
    "이번엔 제가 가져갑니다.",
    "아직 몸풀기 중입니다."
  ],
  aiLost: [
    "...계산 오류.",
    "흥미로운 선택이네요. 기억해 두겠습니다.",
    "이번 판은 데이터로 쓰겠습니다.",
    "방심했네요. 다음엔 안 집니다."
  ],
  draw: [
    "생각이 통했네요.",
    "비겼지만 저는 배우는 중입니다.",
    "흠, 다시."
  ]
};

const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// ----- 화면 갱신 -----
function setHands(me, ai) {
  $("myHand").textContent = EMOJI[me];
  $("aiHand").textContent = EMOJI[ai];
  $("myHand").classList.remove("lose");
  $("aiHand").classList.remove("lose");
}

function markLoser(who) {
  $(who === "me" ? "myHand" : "aiHand").classList.add("lose");
}

function pump() {
  ["myHand", "aiHand"].forEach(id => {
    const el = $(id);
    el.classList.remove("pump");
    void el.offsetWidth; // 애니메이션 다시 시작
    el.classList.add("pump");
  });
}

function setCallout(text, type) {
  const el = $("callout");
  el.textContent = text;
  el.className = "callout " + type;
  void el.offsetWidth;
  el.classList.add("pop");
}

function say(text) { $("speech").textContent = text; }

function shake() {
  const arena = $("arena");
  arena.classList.remove("shake");
  void arena.offsetWidth;
  arena.classList.add("shake");
}

function renderHp() {
  const set = (id, hp) => {
    const el = $(id);
    el.style.width = Math.max(0, hp) + "%";
    el.classList.toggle("low", hp > 0 && hp <= 40);
  };
  set("myHp", myHp);
  set("aiHp", aiHp);
}

function showPrediction(probs, actual) {
  const top = probs.indexOf(Math.max(...probs));
  for (let m = 0; m < 3; m++) {
    $("p" + m).style.width = Math.round(probs[m] * 100) + "%";
    $("t" + m).textContent = Math.round(probs[m] * 100) + "%";
    $("p" + m).closest(".pred").classList.toggle("best", m === top && actual !== undefined);
  }
}

function setButtons(enabled) {
  document.querySelectorAll(".move").forEach(b => (b.disabled = !enabled));
}

function showResult() {
  const iWon = aiHp <= 0;
  $("resultSub").textContent = iWon ? "축하합니다" : "게임 오버";
  $("resultTitle").textContent = iWon ? "AI를 이겼습니다!" : "마음을 읽혔습니다";
  $("resultText").textContent = iWon
    ? "패턴을 잘 숨기셨네요. 한 번 더 해도 이길 수 있을까요?"
    : "생각보다 습관이 뚜렷했어요. 이번엔 의식해서 섞어 내 보세요.";
  $("rRounds").textContent = rounds + "판";
  $("rHit").textContent = Math.round((hits / rounds) * 100) + "%";
  const fav = overall.indexOf(Math.max(...overall));
  $("rFav").textContent = NAMES[fav];
  $("resultScreen").hidden = false;
  $("retryBtn").focus();
  if (iWon) { beep(523, 0.15); setTimeout(() => beep(659, 0.15), 150); setTimeout(() => beep(784, 0.3), 300); }
}

// ----- 효과음 (Web Audio) -----
let audioCtx = null;
let muted = false;

function beep(freq, dur, type = "square") {
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch (e) {
    // 소리를 지원하지 않는 환경이면 조용히 넘어감
  }
}

$("muteBtn").addEventListener("click", () => {
  muted = !muted;
  $("muteBtn").textContent = muted ? "소리 꺼짐" : "소리 켜짐";
  $("muteBtn").setAttribute("aria-pressed", muted);
});

// ----- 입력 -----
document.querySelectorAll(".move").forEach(btn => {
  btn.addEventListener("click", () => play(Number(btn.dataset.move)));
});

document.addEventListener("keydown", e => {
  if (!$("startScreen").hidden || !$("resultScreen").hidden) return;
  const idx = ["1", "2", "3"].indexOf(e.key);
  if (idx === -1) return;
  const btn = document.querySelector(`.move[data-move="${idx}"]`);
  btn.classList.add("pressed");
  setTimeout(() => btn.classList.remove("pressed"), 120);
  play(idx);
});

$("startBtn").addEventListener("click", () => {
  $("startScreen").hidden = true;
  beep(523, 0.1);
});

$("retryBtn").addEventListener("click", () => {
  $("resultScreen").hidden = true;
  resetGame();
  setButtons(true);
});

// ----- 시작 -----
resetGame();
