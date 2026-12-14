const models = require('../models');

const { Prompt, Score, Account } = models;

const buildAnswerOptions = (rawAnswers) => {
    const total = rawAnswers.length;
    return rawAnswers.map((text, index) => {
        const rank = index + 1;
        const ratio = rank / total;
        let tier = 'Common';
        if (ratio > 0.75) {
            tier = 'Abyssal';
        } else if (ratio > 0.5) {
            tier = 'Rare';
        } else if (ratio > 0.25) {
            tier = 'Uncommon';
        }
        const points = Math.round((rank / total) * 100);
        return {
            text: text.trim(),
            rank,
            tier,
            points,
            pickCount: 0,
        };
    });
};

const seedStarterPrompts = async (ownerId) => {
    const starters = [
        {
            question: 'Name a planet in our solar system',
            category: 'Astronomy',
            isPrivate: false,
            answers: buildAnswerOptions([
                'Earth', 'Mars', 'Jupiter', 'Saturn', 'Venus', 'Mercury', 'Uranus', 'Neptune',
            ]),
            owner: ownerId,
        },
        {
            question: 'Name a standard chess piece',
            category: 'Games',
            isPrivate: false,
            answers: buildAnswerOptions([
                'Pawn', 'Queen', 'King', 'Knight', 'Rook', 'Bishop',
            ]),
            owner: ownerId,
        },
        {
            question: 'Name a color in the classic rainbow',
            category: 'General',
            isPrivate: false,
            answers: buildAnswerOptions([
                'Red', 'Blue', 'Green', 'Yellow', 'Orange', 'Violet', 'Indigo',
            ]),
            owner: ownerId,
        },
        {
            question: 'Name a noble gas on the periodic table',
            category: 'Science',
            isPrivate: false,
            answers: buildAnswerOptions([
                'Helium', 'Neon', 'Argon', 'Krypton', 'Xenon', 'Radon', 'Oganesson',
            ]),
            owner: ownerId,
        },
    ];

    await Prompt.insertMany(starters);
};

const gamePage = (req, res) => res.render('app');

const getPrompts = async (req, res) => {
    try {
        const publicCount = await Prompt.countDocuments({ isPrivate: false }).exec();
        if (publicCount === 0) {
            await seedStarterPrompts(req.session.account._id);
        }

        const query = {
            $or: [
                { isPrivate: false },
                { owner: req.session.account._id },
            ],
        };

        const docs = await Prompt.find(query).sort({ createdDate: -1 }).lean().exec();
        const prompts = docs.map((doc) => ({
            _id: doc._id,
            question: doc.question,
            category: doc.category,
            isPrivate: doc.isPrivate,
            answerCount: doc.answers.length,
            isOwner: `${doc.owner}` === `${req.session.account._id}`,
        }));

        return res.json({ prompts });
    } catch (err) {
        console.log(err);
        return res.status(500).json({ error: 'Error retrieving prompts!' });
    }
};

const createPrompt = async (req, res) => {
    const question = req.body.question ? `${req.body.question}`.trim() : '';
    const category = req.body.category ? `${req.body.category}`.trim() : 'General';
    const answersText = req.body.answersText ? `${req.body.answersText}` : '';
    const isPrivate = Boolean(req.body.isPrivate);

    if (!question || !answersText) {
        return res.status(400).json({ error: 'Question and answers are required!' });
    }

    const parsedAnswers = answersText
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0);

    const uniqueAnswers = [...new Set(parsedAnswers)];

    if (uniqueAnswers.length < 3) {
        return res.status(400).json({ error: 'Enter at least 3 comma-separated answers (most common to rarest)!' });
    }

    try {
        const newPrompt = new Prompt({
            question,
            category: category || 'General',
            isPrivate,
            answers: buildAnswerOptions(uniqueAnswers),
            owner: req.session.account._id,
        });

        await newPrompt.save();
        return res.status(201).json({ prompt: Prompt.toAPI(newPrompt) });
    } catch (err) {
        console.log(err);
        return res.status(500).json({ error: 'Error creating prompt!' });
    }
};

const recalculateRarities = (answers) => {
    const sorted = [...answers].sort((a, b) => {
        if (b.pickCount !== a.pickCount) {
            return b.pickCount - a.pickCount;
        }
        return a.rank - b.rank;
    });

    const total = sorted.length;

    sorted.forEach((ans, index) => {
        const rank = index + 1;
        const ratio = rank / total;

        let tier = 'Common';
        if (ratio > 0.75) {
            tier = 'Abyssal';
        } else if (ratio > 0.5) {
            tier = 'Rare';
        } else if (ratio > 0.25) {
            tier = 'Uncommon';
        }

        ans.rank = rank;
        ans.tier = tier;
        ans.points = Math.max(10, Math.round(ratio * 100));
    });
};


const submitAnswer = async (req, res) => {
    const promptId = req.body.promptId ? `${req.body.promptId}`.trim() : '';
    const rawAnswer = req.body.answer ? `${req.body.answer}`.trim() : '';

    if (!promptId || !rawAnswer) {
        return res.status(400).json({ error: 'Please select a prompt and enter an answer!' });
    }

    try {
        const prompt = await Prompt.findById(promptId).exec();
        if (!prompt) {
            return res.status(404).json({ error: 'Prompt not found!' });
        }

        if (prompt.isPrivate && `${prompt.owner}` !== `${req.session.account._id}`) {
            return res.status(403).json({ error: 'You do not have access to this private prompt!' });
        }

        const normalized = rawAnswer.toLowerCase();
        const matchedOption = prompt.answers.find(
            (opt) => opt.text.toLowerCase() === normalized,
        );

        if (!matchedOption) {
            return res.json({
                valid: false,
                submittedAnswer: rawAnswer,
                message: `"${rawAnswer}" did not match any valid answers for this prompt. Try again!`,
            });
        }

        
        const alreadyPlayedPrompt = await Score.exists({
            owner: req.session.account._id,
            promptId: prompt._id,
        }).exec();

        if (alreadyPlayedPrompt) {
            return res.status(400).json({
                error: 'You have already completed this prompt! Try another question.',
            });
        }

        matchedOption.pickCount += 1;

        const earnedPoints = matchedOption.points;
        const earnedTier = matchedOption.tier;
        const earnedRank = matchedOption.rank;

        recalculateRarities(prompt.answers);
        prompt.markModified('answers');

        await prompt.save();

        const newScore = new Score({
            owner: req.session.account._id,
            username: req.session.account.username,
            promptId: prompt._id,
            question: prompt.question,
            submittedAnswer: matchedOption.text,
            tier: earnedTier,
            points: earnedPoints,
        });
        await newScore.save();

        const updatedAccount = await Account.findByIdAndUpdate(
            req.session.account._id,
            { $inc: { totalScore: earnedPoints, gamesPlayed: 1 } },
            { new: true },
        ).exec();

        if (updatedAccount) {
            req.session.account = Account.toAPI(updatedAccount);
        }

        return res.status(201).json({
            valid: true,
            matchedAnswer: matchedOption.text,
            rank: earnedRank,
            totalOptions: prompt.answers.length,
            tier: earnedTier,
            points: earnedPoints,
            pickCount: matchedOption.pickCount,
            account: req.session.account,
        });
    } catch (err) {
        console.log(err);
        return res.status(500).json({ error: 'Error evaluating answer!' });
    }
};

const getLeaderboard = async (req, res) => {
    try {
        const topPlayers = await Account.find({})
            .sort({ totalScore: -1 })
            .limit(10)
            .select('username totalScore gamesPlayed isPremium')
            .lean()
            .exec();

        const recentFinds = await Score.find({ owner: req.session.account._id })
            .sort({ createdDate: -1 })
            .limit(8)
            .select('question submittedAnswer tier points createdDate')
            .lean()
            .exec();

        return res.json({ topPlayers, recentFinds });
    } catch (err) {
        console.log(err);
        return res.status(500).json({ error: 'Error loading leaderboard!' });
    }
};


const ROUND_DURATION_MS = 30 * 1000; // 30 seconds per prompt

const getStreakMultiplier = (streakCount) => {
    // 1st hit = 1.0x, 2nd = 1.25x, 3rd = 1.5x ... capped at 2.5x
    return Math.min(2.5, 1 + Math.max(0, streakCount - 1) * 0.25);
};

const pickNextStreakPrompt = async (excludePromptIds = []) => {
    const filter = { isPrivate: false };
    if (excludePromptIds.length > 0) {
        filter._id = { $nin: excludePromptIds };
    }

    const candidates = await Prompt.find(filter).lean().exec();
    if (candidates.length === 0) {
        return null;
    }

    const randomIndex = Math.floor(Math.random() * candidates.length);
    return candidates[randomIndex];
};

const startStreak = async (req, res) => {
    try {
        const publicCount = await Prompt.countDocuments({ isPrivate: false }).exec();
        if (publicCount === 0) {
            await seedStarterPrompts(req.session.account._id);
        }

        const nextPrompt = await pickNextStreakPrompt();
        if (!nextPrompt) {
            return res.status(404).json({ error: 'No public prompts available for Streak Mode!' });
        }

        const now = Date.now();
        req.session.streak = {
            active: true,
            count: 0,
            totalRunPoints: 0,
            currentPromptId: `${nextPrompt._id}`,
            seenPromptIds: [`${nextPrompt._id}`],
            expiresAt: now + ROUND_DURATION_MS,
        };

        return res.json({
            prompt: {
                _id: nextPrompt._id,
                question: nextPrompt.question,
                category: nextPrompt.category,
                answerCount: nextPrompt.answers.length,
            },
            streak: {
                count: 0,
                multiplier: 1,
                totalRunPoints: 0,
                expiresAt: req.session.streak.expiresAt,
                durationMs: ROUND_DURATION_MS,
            },
        });
    } catch (err) {
        console.log(err);
        return res.status(500).json({ error: 'Error starting timed streak!' });
    }
};

const submitStreakAnswer = async (req, res) => {
    const rawAnswer = req.body.answer ? `${req.body.answer}`.trim() : '';
    const streakState = req.session.streak;

    if (!streakState || !streakState.active || !streakState.currentPromptId) {
        return res.status(400).json({ error: 'No active streak! Start a new streak run first.' });
    }

    if (!rawAnswer) {
        return res.status(400).json({ error: 'Enter an answer before time runs out!' });
    }

    const now = Date.now();
    if (now > streakState.expiresAt) {
        const finalStreak = streakState.count;
        const finalRunPoints = streakState.totalRunPoints;
        req.session.streak = null;

        return res.json({
            valid: false,
            expired: true,
            streakBroken: true,
            finalStreak,
            finalRunPoints,
            message: `Time's up! Your streak ended at ${finalStreak} (${finalRunPoints} pts).`,
        });
    }

    try {
        const prompt = await Prompt.findById(streakState.currentPromptId).exec();
        if (!prompt) {
            req.session.streak = null;
            return res.status(404).json({ error: 'Prompt not found! Streak reset.' });
        }

        const normalized = rawAnswer.toLowerCase();
        const matchedOption = prompt.answers.find(
            (opt) => opt.text.toLowerCase() === normalized,
        );

        if (!matchedOption) {
            const finalStreak = streakState.count;
            const finalRunPoints = streakState.totalRunPoints;
            req.session.streak = null;

            return res.json({
                valid: false,
                streakBroken: true,
                submittedAnswer: rawAnswer,
                finalStreak,
                finalRunPoints,
                message: `"${rawAnswer}" is not on the list! Streak ended at ${finalStreak}.`,
            });
        }

        // Update pick count & dynamic rarities
        matchedOption.pickCount += 1;
        const basePoints = matchedOption.points;
        const earnedTier = matchedOption.tier;
        const earnedRank = matchedOption.rank;

        recalculateRarities(prompt.answers);
        prompt.markModified('answers');
        await prompt.save();

        // Advance streak & calculate multiplied score
        const newStreakCount = streakState.count + 1;
        const multiplier = getStreakMultiplier(newStreakCount);
        const earnedPoints = Math.round(basePoints * multiplier);

        const newScore = new Score({
            owner: req.session.account._id,
            username: req.session.account.username,
            promptId: prompt._id,
            question: prompt.question,
            submittedAnswer: matchedOption.text,
            tier: earnedTier,
            points: earnedPoints,
        });
        await newScore.save();

        const updatedAccount = await Account.findByIdAndUpdate(
            req.session.account._id,
            { $inc: { totalScore: earnedPoints, gamesPlayed: 1 } },
            { new: true },
        ).exec();

        if (updatedAccount) {
            req.session.account = Account.toAPI(updatedAccount);
        }

        // Load next unseen prompt (or reset seen list if player cycled through all prompts)
        let nextPrompt = await pickNextStreakPrompt(streakState.seenPromptIds);
        let updatedSeenIds = [...streakState.seenPromptIds];

        if (!nextPrompt) {
            updatedSeenIds = [];
            nextPrompt = await pickNextStreakPrompt([]);
        }

        updatedSeenIds.push(`${nextPrompt._id}`);
        const nextExpiresAt = Date.now() + ROUND_DURATION_MS;

        req.session.streak = {
            active: true,
            count: newStreakCount,
            totalRunPoints: streakState.totalRunPoints + earnedPoints,
            currentPromptId: `${nextPrompt._id}`,
            seenPromptIds: updatedSeenIds,
            expiresAt: nextExpiresAt,
        };

        return res.status(201).json({
            valid: true,
            matchedAnswer: matchedOption.text,
            rank: earnedRank,
            totalOptions: prompt.answers.length,
            tier: earnedTier,
            basePoints,
            multiplier,
            points: earnedPoints,
            account: req.session.account,
            streak: {
                count: newStreakCount,
                multiplier,
                totalRunPoints: req.session.streak.totalRunPoints,
                expiresAt: nextExpiresAt,
                durationMs: ROUND_DURATION_MS,
            },
            nextPrompt: {
                _id: nextPrompt._id,
                question: nextPrompt.question,
                category: nextPrompt.category,
                answerCount: nextPrompt.answers.length,
            },
        });
    } catch (err) {
        console.log(err);
        return res.status(500).json({ error: 'Error evaluating streak answer!' });
    }
};


module.exports = {
    gamePage,
    getPrompts,
    createPrompt,
    submitAnswer,
    getLeaderboard,
    startStreak,
    submitStreakAnswer,
};