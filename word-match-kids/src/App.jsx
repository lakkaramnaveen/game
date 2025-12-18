import React, { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { CATEGORIES, ENCOURAGEMENT } from "./data.js";

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function formatTime(ms) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function vibrate(pattern) {
  try {
    if (!("vibrate" in navigator)) return;
    navigator.vibrate(pattern);
  } catch {
    // ignore
  }
}

function speak(text) {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    u.pitch = 1.2;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

export default function App() {
  const categoryNames = useMemo(() => Object.keys(CATEGORIES), []);
  const [category, setCategory] = useState(categoryNames[0]);
  const [pairsCount, setPairsCount] = useState(6);

  const [deck, setDeck] = useState([]);
  const [flipped, setFlipped] = useState([]); // ids (max 2)
  const [matched, setMatched] = useState(() => new Set());
  const [moves, setMoves] = useState(0);
  const [message, setMessage] = useState("Tap two cards to match!");
  const [gameDone, setGameDone] = useState(false);

  const [elapsedMs, setElapsedMs] = useState(0);
  const startTimeRef = useRef(null);
  const timerRef = useRef(null);

  // New: sound/voice toggles
  const [soundOn, setSoundOn] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);

  // New: rainbow pulse + toy car “ride”
  const [rainbowPulse, setRainbowPulse] = useState(false);
  const [rideMode, setRideMode] = useState(false);

  const totalPairs = useMemo(
    () => Math.min(pairsCount, CATEGORIES[category].length),
    [pairsCount, category]
  );
  const totalCards = totalPairs * 2;

  // Preload audio (you supply the files under /public/audio)
  const sounds = useMemo(() => {
    const mk = (src, vol = 0.8) => {
      const a = new Audio(src);
      a.preload = "auto";
      a.volume = vol;
      return a;
    };

    return {
      click: mk("/audio/click.wav", 0.6),
      match: mk("/audio/match.mp3", 0.85),
      win: mk("/audio/win.mp3", 0.75),
    };
  }, []);

  async function playSound(key) {
    if (!soundOn) return;
    const a = sounds[key];
    if (!a) return;
    try {
      a.currentTime = 0;
      await a.play();
    } catch {
      // autoplay policies, missing file, etc. -> ignore
    }
  }

  function startTimerIfNeeded() {
    if (startTimeRef.current) return;
    startTimeRef.current = Date.now();
    timerRef.current = setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
    }, 200);
  }

  function buildDeck() {
    const words = CATEGORIES[category].slice(0, totalPairs);
    const cards = shuffle(
      words.flatMap((w) => [
        { id: crypto.randomUUID(), value: w },
        { id: crypto.randomUUID(), value: w },
      ])
    );
    setDeck(cards);
    setFlipped([]);
    setMatched(new Set());
    setMoves(0);
    setMessage("Tap two cards to match!");
    setGameDone(false);
    setElapsedMs(0);
    setRideMode(false);
    setRainbowPulse(false);

    startTimeRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }

  useEffect(() => {
    buildDeck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, pairsCount]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const matchedCount = matched.size / 2;
  const progressPct =
    totalPairs === 0 ? 0 : Math.round((matchedCount / totalPairs) * 100);

  function firePoppers() {
    // “Poppers” = confetti bursts
    try {
      const base = { origin: { y: 0.65 } };
      confetti({ ...base, particleCount: 120, spread: 75 });
      setTimeout(
        () => confetti({ ...base, particleCount: 90, spread: 95 }),
        220
      );
      setTimeout(
        () => confetti({ ...base, particleCount: 110, spread: 110 }),
        520
      );
    } catch {
      // ignore if blocked
    }
  }

  function onCardClick(card) {
    if (gameDone) return;
    if (matched.has(card.id)) return;
    if (flipped.includes(card.id)) return;
    if (flipped.length === 2) return;

    startTimerIfNeeded();
    vibrate(10);
    playSound("click");

    const nextFlipped = [...flipped, card.id];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      setMoves((m) => m + 1);

      const [id1, id2] = nextFlipped;
      const c1 = deck.find((c) => c.id === id1);
      const c2 = deck.find((c) => c.id === id2);

      if (c1 && c2 && c1.value === c2.value) {
        setMessage("Match! Great job!");
        vibrate([25, 20, 25]);

        // Rainbow pulse effect on the whole UI
        setRainbowPulse(true);
        setTimeout(() => setRainbowPulse(false), 450);

        // Your match music (you provide the file)
        playSound("match");

        setMatched((prev) => {
          const n = new Set(prev);
          n.add(id1);
          n.add(id2);
          return n;
        });

        setTimeout(() => setFlipped([]), 350);
      } else {
        setMessage(pickRandom(ENCOURAGEMENT));
        vibrate([60, 25, 60]);

        // “Try again” voice (built-in, no file needed)
        if (voiceOn) speak("Try again!");

        setTimeout(() => setFlipped([]), 750);
      }
    } else {
      setMessage("Now pick another card!");
    }
  }

  useEffect(() => {
    if (deck.length === 0) return;
    if (matched.size === totalCards && totalCards > 0) {
      setGameDone(true);
      setMessage("You did it!");

      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;

      vibrate([90, 60, 90, 60, 120]);
      firePoppers();

      // Optional win music (if you add /public/audio/win.mp3)
      playSound("win");
    }
  }, [matched, deck, totalCards]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`app ${rainbowPulse ? "rainbowPulse" : ""}`}>
      <header className="topbar">
        <div className="brand">
          <div className="logo" aria-hidden="true">
            ★
          </div>
          <div>
            <div className="title">Word Match</div>
            <div className="subtitle">Find the matching words!</div>
          </div>
        </div>

        <div className="stats">
          <div className="pill">
            <span className="pillLabel">Moves</span> <b>{moves}</b>
          </div>
          <div className="pill">
            <span className="pillLabel">Time</span>{" "}
            <b>{formatTime(elapsedMs)}</b>
          </div>

          <button
            className={`btn ghost ${soundOn ? "on" : ""}`}
            onClick={() => setSoundOn((s) => !s)}
            type="button"
          >
            Sound: {soundOn ? "On" : "Off"}
          </button>
          <button
            className={`btn ghost ${voiceOn ? "on" : ""}`}
            onClick={() => setVoiceOn((v) => !v)}
            type="button"
          >
            Voice: {voiceOn ? "On" : "Off"}
          </button>

          <button className="btn" onClick={buildDeck} type="button">
            New Game
          </button>
        </div>
      </header>

      <section className="panel">
        <div className="controls">
          <label className="control">
            <span>Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categoryNames.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="control">
            <span>Pairs</span>
            <select
              value={pairsCount}
              onChange={(e) => setPairsCount(Number(e.target.value))}
            >
              {[4, 6, 16].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>

          <div className="message" role="status" aria-live="polite">
            {message}
          </div>
        </div>

        <div className="progressWrap" aria-label="Progress">
          <div className="progressMeta">
            <span>Progress</span>
            <b>{progressPct}%</b>
          </div>
          <div
            className="progressBar"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div
              className="progressFill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </section>

      <main className="board" aria-label="Game board">
        {deck.map((card) => {
          const isUp = flipped.includes(card.id) || matched.has(card.id);
          const isMatched = matched.has(card.id);

          return (
            <button
              key={card.id}
              className={`card ${isUp ? "up" : ""} ${
                isMatched ? "matched rainbow" : ""
              }`}
              onClick={() => onCardClick(card)}
              type="button"
              aria-pressed={isUp}
              aria-label={isUp ? `Card showing ${card.value}` : "Hidden card"}
            >
              <div className="cardInner">
                <div className="cardFace cardBack" aria-hidden="true">
                  ?
                </div>
                <div className="cardFace cardFront">{card.value}</div>
              </div>
            </button>
          );
        })}
      </main>

      {gameDone && (
        <div
          className="winOverlay"
          role="dialog"
          aria-modal="true"
          aria-label="You win"
        >
          <div className="winCard">
            <div className="winStars" aria-hidden="true">
              <span>✦</span>
              <span>✦</span>
              <span>✦</span>
            </div>
            <h2>You Win!</h2>
            <p>
              Moves: <b>{moves}</b> · Time: <b>{formatTime(elapsedMs)}</b>
            </p>

            <div className="giftWrap" aria-hidden="true">
              <div className={`giftBox ${rideMode ? "open" : ""}`}>
                <div className="giftLid" />
                <div className="giftBow">🎀</div>
                <div className="giftBody" />
              </div>

              <div className={`toyRoad ${rideMode ? "ride" : ""}`}>
                <div className="toyCar" title="Toy car">
                  🚗
                </div>
              </div>
            </div>

            <div className="winActions">
              <button
                className="btn big"
                onClick={() => {
                  firePoppers();
                  setRideMode(true);
                  vibrate([60, 40, 60]);
                }}
                type="button"
              >
                Pop Poppers + Open Gift
              </button>
              <button className="btn big" onClick={buildDeck} type="button">
                Play Again
              </button>
            </div>

            <div className="confetti" aria-hidden="true" />
          </div>
        </div>
      )}

      <footer className="footer">
        Tip: Android supports vibration best; iOS may ignore vibrate().
      </footer>
    </div>
  );
}
