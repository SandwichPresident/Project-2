import React, { useState, useEffect } from 'react';

const StreakMode = ({ onAccountUpdate }) => {
    const [streak, setStreak] = useState(null);
    const [prompt, setPrompt] = useState(null);
    const [answer, setAnswer] = useState('');
    const [secondsLeft, setSecondsLeft] = useState(0);
    const [feedback, setFeedback] = useState(null);
    const [gameOver, setGameOver] = useState(null);
    const [loading, setLoading] = useState(false);

    // Live countdown synced to server expiresAt timestamp
    useEffect(() => {
        if (!streak || !streak.expiresAt) return undefined;

        const tick = () => {
            const remaining = Math.max(0, Math.ceil((streak.expiresAt - Date.now()) / 1000));
            setSecondsLeft(remaining);

            if (remaining === 0) {
                setGameOver({
                    finalStreak: streak.count,
                    finalRunPoints: streak.totalRunPoints,
                    reason: "Time's up!",
                });
                setStreak(null);
                setPrompt(null);
            }
        };

        tick();
        const interval = setInterval(tick, 250);
        return () => clearInterval(interval);
    }, [streak]);

    const handleStart = async () => {
        setLoading(true);
        setFeedback(null);
        setGameOver(null);
        setAnswer('');

        try {
            const res = await fetch('/startStreak', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
            });
            const data = await res.json();
            if (data.error) {
                setFeedback({ type: 'error', text: data.error });
            } else {
                setPrompt(data.prompt);
                setStreak(data.streak);
            }
        } catch (err) {
            setFeedback({ type: 'error', text: 'Failed to start streak mode.' });
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!answer.trim() || loading) return;

        setLoading(true);
        try {
            const res = await fetch('/submitStreakAnswer', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ answer }),
            });
            const data = await res.json();

            if (data.error) {
                setFeedback({ type: 'error', text: data.error });
            } else if (data.streakBroken) {
                setGameOver({
                    finalStreak: data.finalStreak,
                    finalRunPoints: data.finalRunPoints,
                    reason: data.message,
                });
                setStreak(null);
                setPrompt(null);
            } else if (data.valid) {
                setFeedback({
                    type: 'success',
                    text: `${data.matchedAnswer} (${data.tier}) — ${data.basePoints} × ${data.multiplier}x = +${data.points} pts!`,
                });
                setStreak(data.streak);
                setPrompt(data.nextPrompt);
                setAnswer('');
                if (data.account && onAccountUpdate) {
                    onAccountUpdate(data.account);
                }
            }
        } catch (err) {
            setFeedback({ type: 'error', text: 'Error submitting answer.' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="streak-panel">
            <div className="streak-header">
                <h3>Timed Streak Dive</h3>
                <p>Answer each prompt within 30 seconds. Rarer answers + longer streaks = up to 2.5x points.</p>
            </div>

            {!streak && (
                <div className="streak-start-box">
                    {gameOver && (
                        <div className="streak-summary">
                            <h4>Streak Ended</h4>
                            <p>{gameOver.reason}</p>
                            <p>
                                <strong>Final Streak:</strong> {gameOver.finalStreak} &nbsp;|&nbsp;
                                <strong>Run Score:</strong> {gameOver.finalRunPoints} pts
                            </p>
                        </div>
                    )}
                    <button type="button" onClick={handleStart} disabled={loading}>
                        {gameOver ? 'Play Another Streak' : 'Start 30s Streak Run'}
                    </button>
                </div>
            )}

            {streak && prompt && (
                <div className="streak-active-box">
                    <div className="streak-hud">
                        <span><strong>Timer:</strong> {secondsLeft}s</span>
                        <span><strong>Streak:</strong> {streak.count}</span>
                        <span><strong>Multiplier:</strong> {streak.multiplier}x</span>
                        <span><strong>Run Pts:</strong> {streak.totalRunPoints}</span>
                    </div>

                    <div className="prompt-card">
                        <span className="category-badge">{prompt.category}</span>
                        <h4>{prompt.question}</h4>
                        <small>{prompt.answerCount} valid answers in the depths</small>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <input
                            type="text"
                            value={answer}
                            onChange={(e) => setAnswer(e.target.value)}
                            placeholder="Type a rare answer fast..."
                            autoFocus
                        />
                        <button type="submit" disabled={loading || secondsLeft === 0}>
                            Dive!
                        </button>
                    </form>
                </div>
            )}

            {feedback && (
                <div className={`feedback-banner ${feedback.type}`}>
                    {feedback.text}
                </div>
            )}
        </div>
    );
};

export default StreakMode;