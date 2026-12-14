const React = require('react');
const { useState, useEffect } = React;

const StreakMode = ({ onAccountUpdate }) => {
    const [streak, setStreak] = useState(null);
    const [prompt, setPrompt] = useState(null);
    const [answer, setAnswer] = useState('');
    const [secondsLeft, setSecondsLeft] = useState(0);
    const [feedback, setFeedback] = useState(null);
    const [gameOver, setGameOver] = useState(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!streak || !streak.expiresAt) return undefined;

        const tick = () => {
            const remaining = Math.max(0, Math.ceil((streak.expiresAt - Date.now()) / 1000));
            setSecondsLeft(remaining);

            if (remaining === 0) {
                setFeedback(null);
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
                setFeedback(null);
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
        <div className="card">
            <h2 style={{ marginBottom: '0.4rem' }}>Timed Streak Dive</h2>
            <p style={{ marginBottom: '1rem', color: '#bcccdc', fontSize: '0.9rem' }}>
                Answer each prompt within 30 seconds. Rarer answers + longer streaks = up to 2.5x points.
            </p>

            {!streak && (
                <div>
                    {gameOver && (
                        <div className="resultBox miss" style={{ marginBottom: '1rem' }}>
                            <h4>Streak Ended</h4>
                            <p>{gameOver.reason}</p>
                            <p>
                                <strong>Final Streak:</strong> {gameOver.finalStreak} &nbsp;|&nbsp;
                                <strong>Run Score:</strong> {gameOver.finalRunPoints} pts
                            </p>
                        </div>
                    )}
                    <button type="button" className="btnPrimary" onClick={handleStart} disabled={loading}>
                        {gameOver ? 'Play Another Streak' : 'Start 30s Streak Run'}
                    </button>
                </div>
            )}

            {streak && prompt && (
                <div>
                    <div style={{ marginBottom: '0.75rem' }}>
                        <span className="badge">Time Left: {secondsLeft}s</span>
                        <span className="badge">Streak: {streak.count}</span>
                        <span className="badge">Multiplier: {streak.multiplier}x</span>
                        <span className="badge">Run Score: {streak.totalRunPoints} pts</span>
                    </div>

                    <div style={{ marginBottom: '0.5rem' }}>
                        <span className="badge">{prompt.category}</span>
                        <span className="badge">{prompt.answerCount} valid answers</span>
                    </div>
                    <h3 style={{ marginBottom: '1rem' }}>{prompt.question}</h3>

                    <form onSubmit={handleSubmit} className="stackForm">
                        <label htmlFor="streakAnswerInput">Your Answer:</label>
                        <input
                            id="streakAnswerInput"
                            type="text"
                            value={answer}
                            onChange={(e) => setAnswer(e.target.value)}
                            placeholder="Type a rare answer fast..."
                            autoFocus
                        />
                        <button type="submit" className="btnPrimary" disabled={loading || secondsLeft === 0}>
                            Dive!
                        </button>
                    </form>
                </div>
            )}

            {feedback && (
                <div className={`resultBox ${feedback.type === 'error' ? 'miss' : ''}`}>
                    <p>{feedback.text}</p>
                </div>
            )}
        </div>
    );
};

module.exports = StreakMode;