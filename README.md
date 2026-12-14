Abyssal Dive

Abyssal Dive is a full-stack MERN (MongoDB, Express, React, Node.js) trivia web application built for IGME 430 (Rich Media Web App Dev II). Players dive for rare but valid answers across community-created prompts, climb the global depth leaderboard, and test their speed in a 30-second Timed Streak mode.

Live Application: https://project-2-abyssaldive-220a139fd99c.herokuapp.com/

Key Features

1. Dynamic Rarity & Tier Scoring

Prompts contain multiple valid answers ranked across four rarity tiers: Common, Uncommon, Rare, and Abyssal (ranging up to 100 base points).

Real-Time Rarity Recalculation: Every time a player submits a valid answer, the answer's pickCount increments and the prompt dynamically re-sorts all answers by popularity, updating ranks, rarity tiers, and point values in real time.

Duplicate Submission Guard: Prevents players from farming points by re-submitting prompts they have already completed.

2. Timed Streak Mode

Server-Enforced 30-Second Timer: Each round gives the player 30 seconds (ROUND_DURATION_MS = 30000) enforced on the server via session timestamps (req.session.streak) to prevent client-side clock manipulation.

Consecutive Multiplier Scaling: Consecutive valid answers build a score multiplier starting at 1.0x and increasing by +0.25x per hit (capped at 2.5x).

Auto-Cycling Prompts: Automatically serves unseen public prompts on each successful dive and resets the run if the timer expires or an invalid answer is entered.

3. Custom Prompt Creator (Public & Private)

Authenticated users can create custom trivia prompts with a question, category, and comma-separated answers ordered from most common to rarest (minimum 3 unique answers).

Visibility Controls: Prompts can be published publicly for all players or marked Private so they are only accessible to the creator's account.

4. Global Leaderboard & Account Management

Leaderboard: Displays the top 10 players ranked by total depth score alongside the logged-in user's recent submissions.

Account & Freemium Profit Model Demo: Includes secure user registration, login/logout via Redis-backed sessions, password updates, and a demo Abyssal Dive Premium toggle that hides sponsored ad banners.

Tech Stack

Frontend: React 19, Webpack 5, Babel, Handlebars (.handlebars views), Custom CSS

Backend: Node.js, Express

Database & Sessions: MongoDB (Mongoose ODM), Redis (connect-redis session store)

Deployment: Heroku

Project Structure

├── client/                 # React frontend source (game.jsx, StreakMode.jsx, login.jsx, helper.js)

├── hosted/                 # Compiled Webpack bundles & CSS assets

├── server/

│   ├── controllers/        # Account and Game route handlers (rarity logic, streak mode)

│   ├── middleware/         # Authentication & HTTPS enforcement middleware

│   ├── models/             # Mongoose schemas (Account, Prompt, Score)

│   ├── app.js              # Express & Redis session configuration

│   └── router.js           # Application endpoints

├── views/                  # Handlebars templates

├── package.json

└── webpack.config.js


Local Setup & Installation

Clone the repository:
git clone <your-github-repo-url>
cd <repo-folder>


Install dependencies:
npm install


Configure environment variables:
Create a .env file in the root directory with the following variables:

MONGODB_URI=<your-mongodb-connection-string>
REDISCLOUD_URL=<your-redis-connection-string>
SECRET=<your-session-secret>
PORT=3000


Build the client bundle & start the server:
npm run build
npm start


Open http://localhost:3000 in your browser.

Known Limitations & Future Improvements

All-Time Best Streak Tracking: Currently, streak runs calculate and award multiplied points to the player's total score, while the leaderboard ranks players exclusively by totalScore. Adding a persistent bestStreak field to the Account model would allow a dedicated streak leaderboard.

Prompt Editing/Deletion: Prompt creators can currently publish public or private prompts, but editing or deleting existing prompts is not yet supported in the UI.

HTML Entity Decoding on Custom Prompts: Special characters (such as apostrophes) entered into custom prompts are sanitized on the server and could be unescaped on the client for cleaner display.
